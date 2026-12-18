import type { PublicOAuthRegistration } from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface TianshuLocaleHost {
  readonly getPreferredLocale: () => string | undefined
  readonly connect: (options: {
    readonly locale: string
    readonly locales: readonly string[]
    readonly changeLocale: (locale: string) => Promise<boolean>
  }) => () => void
}

export interface TianxuanRegistration extends PublicOAuthRegistration {
  readonly embeddedPopupRedirectUri?: string
}

export interface TianxuanOAuthConfig {
  readonly webOrigin: string
  readonly embeddedOrigin?: string
  readonly resource: string
  readonly apiBaseUrl: string
  readonly activeResource: string
  readonly registrations: readonly TianxuanRegistration[]
}

declare global {
  interface Window {
    __STELLAR_CONFIG__?: {
      readonly oauthConfig?: TianxuanOAuthConfig | string
      readonly apiBaseUrl?: string
      readonly permissionEnvironment?: string
      readonly permissionNamespace?: string
    }
    __POWERED_BY_WUJIE__?: boolean
    $wujie?: {
      props?: {
        embedded?: boolean
        tianshuLocaleHost?: TianshuLocaleHost
      }
    }
  }
}

export function readRuntimeOAuthConfig(): TianxuanOAuthConfig | undefined {
  const configured = window.__STELLAR_CONFIG__?.oauthConfig
  if (!configured) return undefined
  if (typeof configured === 'string') {
    const trimmed = configured.trim()
    if (!trimmed) return undefined
    return JSON.parse(trimmed) as TianxuanOAuthConfig
  }
  return configured
}

export function readApiBaseUrl(): string {
  const oauth = readRuntimeOAuthConfig()
  if (oauth?.apiBaseUrl) {
    return oauth.apiBaseUrl.replace(/\/$/, '')
  }
  const explicit = window.__STELLAR_CONFIG__?.apiBaseUrl
  if (explicit) {
    return explicit.replace(/\/$/, '')
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  return base
}
