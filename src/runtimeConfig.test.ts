import { afterEach, describe, expect, it } from 'vitest'
import { readApiBaseUrl, readRuntimeOAuthConfig } from './runtimeConfig'

afterEach(() => {
  delete window.__STELLAR_CONFIG__
})

describe('runtimeConfig', () => {
  it('reads runtime oauthConfig object and derives apiBaseUrl', () => {
    window.__STELLAR_CONFIG__ = {
      oauthConfig: {
        activeResource: 'tianxuan-path-v1',
        webOrigin: 'https://control.stellar.k8s.internal.egon.top',
        resource: 'https://control.stellar.k8s.internal.egon.top/tianxuan/api',
        apiBaseUrl: 'https://control.stellar.k8s.internal.egon.top/tianxuan/',
        registrations: [],
      },
    }
    expect(readRuntimeOAuthConfig()?.activeResource).toBe('tianxuan-path-v1')
    expect(readApiBaseUrl()).toBe('https://control.stellar.k8s.internal.egon.top/tianxuan')
  })

  it('returns undefined when oauthConfig is absent', () => {
    window.__STELLAR_CONFIG__ = {}
    expect(readRuntimeOAuthConfig()).toBeUndefined()
  })
})
