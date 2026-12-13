import {
  createPublicOAuthClient,
  relayPublicOAuthPopupCode,
  type PublicOAuthClient,
  type PublicOAuthIdentity,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readRuntimeOAuthConfig } from '../runtimeConfig'

const PLATFORM_KEY = 'tianxuan'
export const TIANQUAN_TOKEN_KEY = 'stellar.tianquan.access_token'

export const LOGIN_CALLBACK = '/auth/oidc/callback/:registrationId'
export const POPUP_CALLBACK = '/auth/oidc/popup/:registrationId'

export interface TianquanSessionProfile {
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly username: string
  readonly displayName: string
  readonly subscribedApps: readonly string[]
}

let cachedClient: PublicOAuthClient | null | undefined

export function isEmbeddedInPortal(): boolean {
  return window.__POWERED_BY_WUJIE__ === true || window.$wujie?.props?.embedded === true
}

export function readTianquanAccessToken(): string | null {
  try {
    const direct = localStorage.getItem(TIANQUAN_TOKEN_KEY)
    if (direct && direct.trim()) return direct.trim()
  } catch {
    // Ignore storage access restrictions
  }
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const parentToken = window.parent.localStorage.getItem(TIANQUAN_TOKEN_KEY)
      if (parentToken && parentToken.trim()) return parentToken.trim()
    }
  } catch {
    // Ignore cross-origin parent restrictions
  }
  return null
}

export async function loadTianquanSessionProfile(
  signal?: AbortSignal,
): Promise<TianquanSessionProfile | null> {
  const token = readTianquanAccessToken()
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
  return {
    tenantId: String(me.tenantId),
    tenantCode: (me.tenantCode || '').trim(),
    superAdmin,
    username,
    displayName,
    subscribedApps,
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
  const tianquanToken = readTianquanAccessToken()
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
