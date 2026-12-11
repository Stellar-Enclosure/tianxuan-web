import { describe, expect, it } from 'vitest'
import { unwrapApiPayload } from './dtpApi'

describe('unwrapApiPayload', () => {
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
})
