import { afterEach, describe, expect, it, vi } from 'vitest'
import { dtpApi, unwrapApiPayload } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('unwrapApiPayload & dtpApi client', () => {
  it('unwraps standard EgonCola envelope', () => {
    expect(unwrapApiPayload<string[]>({ success: true, code: 10000, data: ['tianshu-admin'] })).toEqual([
      'tianshu-admin',
    ])
  })

  it('throws on failed envelope', () => {
    expect(() => unwrapApiPayload({ success: false, code: 50000, message: 'boom', data: null })).toThrow(
      'boom',
    )
  })

  it('passes through raw JSON arrays and objects', () => {
    expect(unwrapApiPayload<string[]>(['tianshu-admin', 'tianxuan-service'])).toEqual([
      'tianshu-admin',
      'tianxuan-service',
    ])
  })

  it('unwraps envelope via createStellarApiClient in dtpApi.listApps', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ success: true, code: 200, data: ['tianshu-admin', 'tianxuan-service'] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    await expect(dtpApi.listApps()).resolves.toEqual(['tianshu-admin', 'tianxuan-service'])
  })
})
