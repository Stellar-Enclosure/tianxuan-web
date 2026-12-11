import {
  createPublicOAuthClient,
  relayPublicOAuthPopupCode,
  type PublicOAuthClient,
  type PublicOAuthIdentity,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readRuntimeOAuthConfig } from '../runtimeConfig'

const PLATFORM_KEY = 'tianxuan'

export const LOGIN_CALLBACK = '/auth/oidc/callback/:registrationId'
export const POPUP_CALLBACK = '/auth/oidc/popup/:registrationId'

let cachedClient: PublicOAuthClient | null | undefined

export function isEmbeddedInPortal(): boolean {
  return window.__POWERED_BY_WUJIE__ === true || window.$wujie?.props?.embedded === true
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
  cachedClient = createPublicOAuthClient({
    activeResource: config.activeResource,
    registrations,
    fetch: (...args) => globalThis.fetch(...args),
    replaceLocation: (url) => window.history.replaceState(window.history.state, '', url),
  })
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

export function relayPopupCallback(registrationId: string): void {
  const config = readRuntimeOAuthConfig()
  const reg = config?.registrations.find((item) => item.id === registrationId)
  const redirectUri = reg?.popupRedirectUri ?? `${window.location.origin}${window.location.pathname}`
  relayPublicOAuthPopupCode(redirectUri, window)
}
