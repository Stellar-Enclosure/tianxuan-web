import {
  readRuntimeApiPrefix,
  readRuntimeOAuthConfig as readSharedRuntimeOAuthConfig,
  type PublicOAuthRegistration,
  type TianshuLocaleHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export type { TianshuLocaleHost }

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
  }
}

export function readRuntimeOAuthConfig(): TianxuanOAuthConfig | undefined {
  return readSharedRuntimeOAuthConfig<TianxuanOAuthConfig>()
}

export function readApiBaseUrl(): string {
  return readRuntimeApiPrefix(import.meta.env.BASE_URL || '/')
}
