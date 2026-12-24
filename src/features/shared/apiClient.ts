import {
  createStellarApiClient,
  type StellarQueryParams,
  type StellarQueryParamValue,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { tianxuanI18n } from '../../i18n'
import { TIANXUAN_APP_CODE } from '../../permissions/codes'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function unwrapApiPayload<T>(payload: unknown): T {
  if (
    isRecord(payload) &&
    'data' in payload &&
    ('success' in payload || 'code' in payload)
  ) {
    if (payload.success === false) {
      throw new Error(typeof payload.message === 'string' && payload.message ? payload.message : 'Request failed')
    }
    return payload.data as T
  }
  return payload as T
}

export async function colaPageAwareFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const resp = await globalThis.fetch(input, init)
  if (!resp.ok || resp.status === 204) {
    return resp
  }
  const text = await resp.text()
  if (!text.trim()) {
    return new Response(text, {
      status: resp.status,
      statusText: resp.statusText,
      headers: resp.headers,
    })
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (
      isRecord(parsed) &&
      'success' in parsed &&
      parsed.success !== false &&
      !('data' in parsed) &&
      ('records' in parsed || 'page' in parsed)
    ) {
      return new Response(JSON.stringify({ ...parsed, data: parsed }), {
        status: resp.status,
        statusText: resp.statusText,
        headers: resp.headers,
      })
    }
  } catch {
    // Non-JSON payload handled downstream by stellarApiClient
  }
  return new Response(text, {
    status: resp.status,
    statusText: resp.statusText,
    headers: resp.headers,
  })
}

function createCrossServiceFetch(
  serviceBasePath: string,
  apiPathPrefix: string,
): typeof globalThis.fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    const idx = rawUrl.indexOf(apiPathPrefix)
    const targetUrl = idx >= 0 ? `${serviceBasePath}${rawUrl.slice(idx)}` : rawUrl
    return colaPageAwareFetch(targetUrl, init)
  }
}

export function cleanQueryParams(
  params: Readonly<Record<string, StellarQueryParamValue>>,
  options: { readonly omitAll?: boolean } = {},
): StellarQueryParams {
  const out: Record<string, StellarQueryParamValue> = {}
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null) continue
    if (typeof val === 'string') {
      const trimmed = val.trim()
      if (!trimmed || (options.omitAll && trimmed === 'ALL')) continue
      out[key] = trimmed
    } else {
      out[key] = val
    }
  }
  return out
}

export const tianxuanApiClient = createStellarApiClient({
  defaultBasePath: import.meta.env.BASE_URL || '/',
  apiPathPrefix: '/api/v1/tianxuan',
  appCode: TIANXUAN_APP_CODE,
  getLocale: () => tianxuanI18n.getLocale(),
  fetch: colaPageAwareFetch,
})

export const tianshuApiClient = createStellarApiClient({
  defaultBasePath: '/tianshu',
  apiPathPrefix: '/api/v1/tianshu',
  appCode: TIANXUAN_APP_CODE,
  getLocale: () => tianxuanI18n.getLocale(),
  fetch: createCrossServiceFetch('/tianshu', '/api/v1/tianshu'),
})

export const tianquanScopeClient = createStellarApiClient({
  defaultBasePath: '/tianquan',
  apiPathPrefix: '/api/v1/tianquan',
  appCode: TIANXUAN_APP_CODE,
  getLocale: () => tianxuanI18n.getLocale(),
  fetch: createCrossServiceFetch('/tianquan', '/api/v1/tianquan'),
})
