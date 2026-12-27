import { afterEach, describe, expect, it } from 'vitest'
import { readApiBaseUrl } from './runtimeConfig'

afterEach(() => {
  delete window.__STELLAR_CONFIG__
})

describe('runtimeConfig', () => {
  it('reads runtime apiBaseUrl from __STELLAR_CONFIG__ and trims trailing slash', () => {
    window.__STELLAR_CONFIG__ = {
      apiBaseUrl: '/tianxuan/',
      permissionEnvironment: 'test',
      permissionNamespace: 'ziwei-test',
    }
    expect(readApiBaseUrl()).toBe('/tianxuan')
  })

  it('falls back to default base path when apiBaseUrl is absent', () => {
    window.__STELLAR_CONFIG__ = {}
    expect(readApiBaseUrl()).toBe('')
  })
})
