import {
  readRuntimeApiPrefix,
  type StellarWindowRuntimeConfig,
  type TianshuLocaleHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export type { StellarWindowRuntimeConfig, TianshuLocaleHost }

declare global {
  interface Window {
    __STELLAR_CONFIG__?: StellarWindowRuntimeConfig
  }
}

export function readApiBaseUrl(): string {
  return readRuntimeApiPrefix(import.meta.env.BASE_URL || '/')
}
