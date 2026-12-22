import {
  createPublicOAuthClient,
  relayPublicOAuthPopupCode,
  type PublicOAuthClient,
  type PublicOAuthIdentity,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readRuntimeOAuthConfig } from '../runtimeConfig'

const PLATFORM_KEY = 'tianxuan'
export const TIANQUAN_TOKEN_KEY = 'stellar.tianquan.access_token'
export const AGENT_OBSERVATION_PAGE_CODE = 'tianxuan.page.agent-observations'
export const AGENT_OBSERVATION_CONTENT_ACTION = 'tianxuan:agent:content'
const TIANQUAN_SESSION_HINT_KEY = 'stellar.tianquan.session_active'
const CSRF_HEADER = 'X-Tianquan-Requested-By'
const CSRF_HEADER_VALUE = 'stellar-web'

interface StellarTianquanAuthBridge {
  readonly getAccessToken: () => string | null
  readonly ensureFreshAccessToken: (signal?: AbortSignal) => Promise<string | null>
  readonly getTenantCode: () => string
}

interface HostAwareWindow extends Window {
  __STELLAR_TIANQUAN_AUTH__?: StellarTianquanAuthBridge
  __WUJIE_RAW_WINDOW__?: HostAwareWindow
}

export const LOGIN_CALLBACK = '/auth/oidc/callback/:registrationId'
export const POPUP_CALLBACK = '/auth/oidc/popup/:registrationId'

export interface TianquanSessionProfile {
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly username: string
  readonly displayName: string
  readonly subscribedApps: readonly string[]
  readonly pageCodes?: readonly string[]
  readonly actionCodes?: readonly string[]
  readonly canAccessAgentObservations: boolean
  readonly canReadAgentObservationContent: boolean
}

let cachedClient: PublicOAuthClient | null | undefined

export function isEmbeddedInPortal(): boolean {
  return window.__POWERED_BY_WUJIE__ === true || window.$wujie?.props?.embedded === true
}

let standaloneAccessToken: string | null = null
let standaloneExpiresAtMs: number | null = null
let standaloneRefreshInFlight: Promise<string | null> | null = null

function parseJwtExpMs(token: string): number | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const parsed = JSON.parse(atob(padded)) as { exp?: unknown }
    return typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp * 1000 : null
  } catch {
    return null
  }
}

function findHostBridge(): StellarTianquanAuthBridge | null {
  if (typeof window === 'undefined') return null
  const win = window as HostAwareWindow
  if (win.__STELLAR_TIANQUAN_AUTH__) return win.__STELLAR_TIANQUAN_AUTH__
  try {
    if (win.parent && win.parent !== window) {
      const parentBridge = (win.parent as HostAwareWindow).__STELLAR_TIANQUAN_AUTH__
      if (parentBridge) return parentBridge
    }
  } catch {
    // Ignore cross-origin parent restrictions
  }
  try {
    const rawParent = win.__WUJIE_RAW_WINDOW__?.parent as HostAwareWindow | undefined
    if (rawParent?.__STELLAR_TIANQUAN_AUTH__) return rawParent.__STELLAR_TIANQUAN_AUTH__
  } catch {
    // Ignore sandbox restrictions
  }
  return null
}

function setStandaloneToken(token: string, expiresInSec?: number): void {
  standaloneAccessToken = token
  standaloneExpiresAtMs =
    parseJwtExpMs(token) ?? (typeof expiresInSec === 'number' && expiresInSec > 0 ? Date.now() + expiresInSec * 1000 : null)
  try {
    localStorage.removeItem(TIANQUAN_TOKEN_KEY)
    localStorage.setItem(TIANQUAN_SESSION_HINT_KEY, '1')
  } catch {
    // Ignore storage access restrictions
  }
}

export function readTianquanAccessToken(): string | null {
  const bridge = findHostBridge()
  if (bridge) {
    const hostToken = bridge.getAccessToken()
    if (hostToken && hostToken.trim()) return hostToken.trim()
  }
  try {
    const direct = localStorage.getItem(TIANQUAN_TOKEN_KEY)
    if (direct && direct.trim()) {
      setStandaloneToken(direct.trim())
      return standaloneAccessToken
    }
  } catch {
    // Ignore storage access restrictions
  }
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const parentToken = window.parent.localStorage.getItem(TIANQUAN_TOKEN_KEY)
      if (parentToken && parentToken.trim()) {
        window.parent.localStorage.removeItem(TIANQUAN_TOKEN_KEY)
        setStandaloneToken(parentToken.trim())
        return standaloneAccessToken
      }
    }
  } catch {
    // Ignore cross-origin parent restrictions
  }
  try {
    if (localStorage.getItem(TIANQUAN_SESSION_HINT_KEY) !== '1') {
      standaloneAccessToken = null
      standaloneExpiresAtMs = null
      return null
    }
  } catch {
    // Ignore storage restrictions
  }
  return standaloneAccessToken
}

export async function ensureTianquanAccessToken(signal?: AbortSignal): Promise<string | null> {
  const bridge = findHostBridge()
  if (bridge) {
    const fresh = await bridge.ensureFreshAccessToken(signal)
    if (fresh) return fresh
  }
  const current = readTianquanAccessToken()
  if (current && (!standaloneExpiresAtMs || standaloneExpiresAtMs - Date.now() > 30_000)) {
    return current
  }
  if (isEmbeddedInPortal()) return current
  let hasHint = Boolean(current)
  if (!hasHint) {
    try {
      hasHint = localStorage.getItem(TIANQUAN_SESSION_HINT_KEY) === '1'
    } catch {
      hasHint = false
    }
  }
  if (!hasHint) return null
  if (standaloneRefreshInFlight) return standaloneRefreshInFlight
  const p = (async (): Promise<string | null> => {
    try {
      const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          [CSRF_HEADER]: CSRF_HEADER_VALUE,
        },
        signal,
      })
      if (!resp.ok) {
        if (resp.status === 401 || resp.status === 403) {
          standaloneAccessToken = null
          standaloneExpiresAtMs = null
          try {
            localStorage.removeItem(TIANQUAN_TOKEN_KEY)
            localStorage.removeItem(TIANQUAN_SESSION_HINT_KEY)
          } catch {
            // Ignore
          }
        }
        return null
      }
      const json = (await resp.json()) as {
        success?: boolean
        data?: { accessToken?: string; expiresIn?: number }
      }
      const nextToken = json.data?.accessToken?.trim()
      if (!json.success || !nextToken) return null
      setStandaloneToken(nextToken, json.data?.expiresIn)
      return nextToken
    } catch {
      return current
    }
  })().finally(() => {
    if (standaloneRefreshInFlight === p) standaloneRefreshInFlight = null
  })
  standaloneRefreshInFlight = p
  return p
}

export async function loadTianquanSessionProfile(
  signal?: AbortSignal,
): Promise<TianquanSessionProfile | null> {
  const token = await ensureTianquanAccessToken(signal)
  if (!token) return null
  const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/me/permissions', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    credentials: 'same-origin',
    signal,
  })
  if (!resp.ok) return null
  const json = (await resp.json()) as {
    success?: boolean
    data?: {
      tenantId?: number
      tenantCode?: string
      superAdmin?: boolean
      username?: string
      realName?: string
      subscribedApps?: string[]
    }
  }
  const me = json.data
  if (!json.success || !me || !me.tenantId) return null
  const subscribedApps = Array.isArray(me.subscribedApps) ? me.subscribedApps : []
  const superAdmin = Boolean(me.superAdmin)
  if (!superAdmin && !subscribedApps.includes('tianxuan')) {
    return null
  }
  const username = (me.username || 'admin').trim()
  const displayName = (me.realName || me.username || '系统用户').trim()
  const agentPermissions = superAdmin
    ? { canAccessAgentObservations: true, canReadAgentObservationContent: true }
    : await loadTianxuanPermissions(token, String(me.tenantId), username, signal)

  return {
    tenantId: String(me.tenantId),
    tenantCode: (me.tenantCode || '').trim(),
    superAdmin,
    username,
    displayName,
    subscribedApps,
    ...agentPermissions,
  }
}

async function loadTianxuanPermissions(
  token: string,
  tenantId: string,
  username: string,
  signal?: AbortSignal,
): Promise<Pick<TianquanSessionProfile, 'pageCodes' | 'actionCodes' | 'canAccessAgentObservations' | 'canReadAgentObservationContent'>> {
  const denied = { pageCodes: [], actionCodes: [], canAccessAgentObservations: false, canReadAgentObservationContent: false }
  try {
    const response = await globalThis.fetch('/tianquan/api/v1/tianquan/me/data-scope?appCode=tianxuan', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      credentials: 'same-origin',
      signal,
    })
    if (!response.ok || signal?.aborted) return denied
    const result = (await response.json()) as {
      success?: boolean
      data?: { tenantId?: number | string; username?: string; pageCodes?: string[]; actionCodes?: string[] }
    }
    const scope = result.data
    if (
      !result.success || !scope ||
      String(scope.tenantId) !== tenantId || scope.username !== username ||
      !Array.isArray(scope.pageCodes)
    ) return denied
    const canAccessAgentObservations = scope.pageCodes.includes(AGENT_OBSERVATION_PAGE_CODE)
    return {
      pageCodes: scope.pageCodes,
      actionCodes: Array.isArray(scope.actionCodes) ? scope.actionCodes : [],
      canAccessAgentObservations,
      canReadAgentObservationContent: canAccessAgentObservations
        && Array.isArray(scope.actionCodes)
        && scope.actionCodes.includes(AGENT_OBSERVATION_CONTENT_ACTION),
    }
  } catch {
    // A failed scope lookup grants no Tianquan page or action.
    return denied
  }
}

export function getOAuthClient(): PublicOAuthClient | null {
  if (cachedClient !== undefined) return cachedClient
  const config = readRuntimeOAuthConfig()
  if (!config || !Array.isArray(config.registrations) || config.registrations.length === 0) {
    cachedClient = null
    return null
  }
  const usePortalSession = Boolean(
    config.embeddedOrigin && isEmbeddedInPortal() && window.origin === config.embeddedOrigin,
  )
  const registrations = config.registrations.map((reg) => {
    const { embeddedPopupRedirectUri, ...baseReg } = reg
    if (usePortalSession && embeddedPopupRedirectUri && config.embeddedOrigin) {
      return {
        ...baseReg,
        redirectUri: `${config.embeddedOrigin}/auth/oidc/child-callback/${PLATFORM_KEY}/${encodeURIComponent(reg.id)}`,
        popupRedirectUri: embeddedPopupRedirectUri,
      }
    }
    return baseReg
  })
  try {
    cachedClient = createPublicOAuthClient({
      activeResource: config.activeResource,
      registrations,
      fetch: (...args) => globalThis.fetch(...args),
      replaceLocation: (url) => window.history.replaceState(window.history.state, '', url),
    })
  } catch {
    cachedClient = null
  }
  return cachedClient
}

export async function restoreAuthSession(): Promise<PublicOAuthIdentity | null> {
  const client = getOAuthClient()
  if (!client) return null
  const existing = client.identity()
  if (existing) return existing
  try {
    return await client.authorizeSilently()
  } catch {
    return null
  }
}

export async function buildAuthHeaders(signal?: AbortSignal): Promise<Record<string, string>> {
  const tianquanToken = await ensureTianquanAccessToken(signal)
  if (tianquanToken) {
    return { Authorization: `Bearer ${tianquanToken}` }
  }
  const client = getOAuthClient()
  if (!client) return {}
  try {
    const authority = client.authority()
    if (authority.beforeRequest) {
      await authority.beforeRequest(signal ?? new AbortController().signal)
    }
    if (client.identity()) {
      const authHeader = authority.authorizationHeader()
      if (authHeader) {
        return { Authorization: authHeader }
      }
    }
  } catch {
    // Allow fallback when local/dev environment runs without mandatory bearer
  }
  return {}
}

export function relayPopupCallback(registrationId: string): void {
  const config = readRuntimeOAuthConfig()
  const reg = config?.registrations.find((item) => item.id === registrationId)
  const redirectUri = reg?.popupRedirectUri ?? `${window.location.origin}${window.location.pathname}`
  relayPublicOAuthPopupCode(redirectUri, window)
}

export function resetCachedAuthClient(): void {
  cachedClient = undefined
}
