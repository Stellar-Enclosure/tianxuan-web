import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { TianshuLocaleHost } from '../runtimeConfig'

export type TianxuanLocale = 'zh-CN' | 'en-US'

export const SUPPORTED_LOCALES: readonly TianxuanLocale[] = ['zh-CN', 'en-US']
export const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'
export const LOCALE_CHANGE_EVENT = 'stellar:locale-change'
export const TIANXUAN_APP_CODE = 'tianxuan'
export const TIANXUAN_RUNTIME_PAGE_CODES: readonly string[] = ['common', 'tianxuan.common']

const RUNTIME_CACHE_TTL_MS = 30_000

export interface TianshuRuntimePagesPayload {
  readonly locale: string
  readonly defaultLocale: string
  readonly pages: Readonly<Record<string, Readonly<Record<string, string>>>>
  readonly elements: Readonly<Record<string, string>>
}

interface CachedRuntimePages {
  readonly data: TianshuRuntimePagesPayload
  readonly expiresAt: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function normalizeTianxuanLocale(raw: unknown): TianxuanLocale {
  if (typeof raw === 'string') {
    return raw.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
  }
  if (isRecord(raw) && typeof raw.locale === 'string') {
    return raw.locale.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
  }
  return 'zh-CN'
}

export function getPortalTianshuLocaleHost(): TianshuLocaleHost | undefined {
  if (typeof window === 'undefined') return undefined
  return window.$wujie?.props?.tianshuLocaleHost
}

function resolveAccessToken(): string | null {
  const keys = ['stellar.tianquan.access_token', 'tianquan_access_token', 'access_token']
  for (const key of keys) {
    try {
      const value = window.sessionStorage.getItem(key) || window.localStorage.getItem(key)
      if (value && value.trim()) return value.trim()
    } catch {
      // ignore storage errors
    }
  }
  return null
}

export function readStoredLocale(): TianxuanLocale {
  const hostPref = getPortalTianshuLocaleHost()?.getPreferredLocale()
  if (hostPref) return normalizeTianxuanLocale(hostPref)
  try {
    const own = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (own) return normalizeTianxuanLocale(own)
  } catch {
    // ignore storage errors
  }
  try {
    if (window.parent && window.parent !== window) {
      const parentVal = window.parent.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (parentVal) return normalizeTianxuanLocale(parentVal)
    }
  } catch {
    // cross-origin parent ignored safely
  }
  return 'zh-CN'
}

const runtimePagesCache = new Map<string, CachedRuntimePages>()
const inflightRuntimePages = new Map<string, Promise<TianshuRuntimePagesPayload>>()
const runtimeElementsByLocale = new Map<TianxuanLocale, Readonly<Record<string, string>>>()

let activeLocale: TianxuanLocale =
  typeof window !== 'undefined' ? readStoredLocale() : 'zh-CN'
let runtimeOverlayRevision = 0
const subscribers = new Set<() => void>()

function notifySubscribers(): void {
  for (const fn of subscribers) fn()
}

function subscribeStore(listener: () => void): () => void {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

function getSnapshotKey(): string {
  return `${activeLocale}:${runtimeOverlayRevision}`
}

function extractCleanStringMap(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v
    }
  }
  return out
}

export async function fetchTianshuRuntimePages(options: {
  readonly locale: TianxuanLocale
  readonly pageCodes?: readonly string[]
  readonly appCode?: string
  readonly signal?: AbortSignal
  readonly force?: boolean
}): Promise<TianshuRuntimePagesPayload> {
  const locale = normalizeTianxuanLocale(options.locale)
  const appCode = (options.appCode ?? TIANXUAN_APP_CODE).trim()
  const codes = [
    ...new Set(
      (options.pageCodes ?? TIANXUAN_RUNTIME_PAGE_CODES).map((c) => c.trim()).filter(Boolean),
    ),
  ]
  if (codes.length === 0 || typeof globalThis.fetch !== 'function') {
    return { locale, defaultLocale: 'zh-CN', pages: {}, elements: {} }
  }

  const cacheKey = `${appCode}|${locale}|${codes.join(',')}`
  const now = Date.now()
  if (!options.force) {
    const cached = runtimePagesCache.get(cacheKey)
    if (cached && cached.expiresAt > now) {
      return cached.data
    }
    const inflight = inflightRuntimePages.get(cacheKey)
    if (inflight) {
      return inflight
    }
  }

  const query = `pageCodes=${codes.map((c) => encodeURIComponent(c)).join(',')}&locale=${encodeURIComponent(locale)}&appCode=${encodeURIComponent(appCode)}`
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
  }
  const token = resolveAccessToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const req = globalThis
    .fetch(`/tianshu/api/v1/tianshu/i18n/runtime/pages?${query}`, {
      method: 'GET',
      headers,
      credentials: 'same-origin',
      signal: options.signal,
    })
    .then(async (resp) => {
      if (!resp.ok) {
        throw new Error(`Tianshu runtime i18n failed (${resp.status})`)
      }
      const raw: unknown = await resp.json()
      if (!isRecord(raw) || raw.success === false || !isRecord(raw.data)) {
        throw new Error('Invalid Tianshu runtime i18n payload')
      }
      const data = raw.data
      const pages: Record<string, Record<string, string>> = {}
      if (isRecord(data.pages)) {
        for (const [pageCode, entries] of Object.entries(data.pages)) {
          const clean = extractCleanStringMap(entries)
          if (Object.keys(clean).length > 0) {
            pages[pageCode] = clean
          }
        }
      }
      const elements = extractCleanStringMap(data.elements)
      const result: TianshuRuntimePagesPayload = {
        locale: typeof data.locale === 'string' ? data.locale : locale,
        defaultLocale: typeof data.defaultLocale === 'string' ? data.defaultLocale : 'zh-CN',
        pages,
        elements,
      }
      runtimePagesCache.set(cacheKey, { data: result, expiresAt: Date.now() + RUNTIME_CACHE_TTL_MS })
      return result
    })
    .finally(() => {
      inflightRuntimePages.delete(cacheKey)
    })

  inflightRuntimePages.set(cacheKey, req)
  return req
}

export async function applyTianxuanRuntimeOverlay(
  locale: TianxuanLocale,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const payload = await fetchTianshuRuntimePages({
      locale,
      pageCodes: TIANXUAN_RUNTIME_PAGE_CODES,
      appCode: TIANXUAN_APP_CODE,
      signal,
    })
    const merged: Record<string, string> = {
      ...(runtimeElementsByLocale.get(locale) ?? {}),
      ...payload.elements,
    }
    for (const entries of Object.values(payload.pages)) {
      Object.assign(merged, entries)
    }
    if (Object.keys(merged).length > 0) {
      runtimeElementsByLocale.set(locale, merged)
      runtimeOverlayRevision += 1
      notifySubscribers()
    }
  } catch {
    // Silent non-blocking fallback to bundled ZH/EN labels
  }
}

export function resetTianxuanRuntimeI18nCacheForTests(): void {
  runtimePagesCache.clear()
  inflightRuntimePages.clear()
  runtimeElementsByLocale.clear()
  runtimeOverlayRevision = 0
}

function setActiveLocaleInternal(next: TianxuanLocale): void {
  const normalized = normalizeTianxuanLocale(next)
  const changed = activeLocale !== normalized
  activeLocale = normalized
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized
  }
  if (changed) {
    notifySubscribers()
  }
  void applyTianxuanRuntimeOverlay(normalized)
}

export function applyStoredLocale(next: TianxuanLocale): void {
  const normalized = normalizeTianxuanLocale(next)
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
  } catch {
    // ignore
  }
  setActiveLocaleInternal(normalized)
  try {
    window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
  } catch {
    // ignore
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
      window.parent.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
    }
  } catch {
    // cross-origin parent ignored safely
  }
}

let bridgeConsumers = 0
let bridgeCleanup: (() => void) | undefined

function attachGlobalLocaleBridge(): () => void {
  bridgeConsumers += 1
  if (bridgeConsumers === 1) {
    setActiveLocaleInternal(readStoredLocale())

    const syncFromStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === LOCALE_STORAGE_KEY) {
        setActiveLocaleInternal(readStoredLocale())
      }
    }
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail
      setActiveLocaleInternal(detail ? normalizeTianxuanLocale(detail) : readStoredLocale())
    }

    window.addEventListener('storage', syncFromStorage)
    window.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)

    let removeParentListener: (() => void) | undefined
    try {
      if (window.parent && window.parent !== window) {
        const parentWin = window.parent
        parentWin.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)
        removeParentListener = () =>
          parentWin.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      }
    } catch {
      // ignore cross-origin parent
    }

    const host = getPortalTianshuLocaleHost()
    const disconnectHost = host?.connect({
      locale: activeLocale,
      locales: SUPPORTED_LOCALES,
      changeLocale: async (incoming: string) => {
        const next = normalizeTianxuanLocale(incoming)
        try {
          window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
        } catch {
          // ignore
        }
        setActiveLocaleInternal(next)
        return true
      },
    })

    bridgeCleanup = () => {
      window.removeEventListener('storage', syncFromStorage)
      window.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      removeParentListener?.()
      disconnectHost?.()
    }
  }

  return () => {
    bridgeConsumers = Math.max(0, bridgeConsumers - 1)
    if (bridgeConsumers === 0) {
      bridgeCleanup?.()
      bridgeCleanup = undefined
    }
  }
}

const EMPTY_ELEMENTS: Readonly<Record<string, string>> = {}

export function useTianxuanLocale() {
  const snapshotKey = useSyncExternalStore(subscribeStore, getSnapshotKey, getSnapshotKey)
  const locale = (snapshotKey.split(':')[0] || activeLocale) as TianxuanLocale
  const isEn = locale === 'en-US'
  const elements = runtimeElementsByLocale.get(locale) ?? EMPTY_ELEMENTS

  useEffect(() => attachGlobalLocaleBridge(), [])

  const setLocale = useCallback((next: TianxuanLocale) => {
    applyStoredLocale(next)
  }, [])

  const toggleLocale = useCallback(() => {
    const next: TianxuanLocale = activeLocale === 'en-US' ? 'zh-CN' : 'en-US'
    applyStoredLocale(next)
  }, [])

  const t = useCallback(
    (key: string, fallbackZh: string, fallbackEn?: string): string => {
      const remote = elements[key]
      if (remote) return remote
      return isEn ? (fallbackEn ?? fallbackZh) : fallbackZh
    },
    [elements, isEn],
  )

  return {
    locale,
    isEn,
    setLocale,
    toggleLocale,
    elements,
    t,
  }
}

export function useTianxuanPageI18n(
  pageCodes: readonly string[] = TIANXUAN_RUNTIME_PAGE_CODES,
  specificPage?: string,
) {
  const { locale, isEn, setLocale, toggleLocale } = useTianxuanLocale()
  const codesKey = pageCodes.join(',')
  const [overlay, setOverlay] = useState<{
    locale: TianxuanLocale
    codesKey: string
    page?: string
    elements: Readonly<Record<string, string>>
  }>()
  const elements = overlay?.locale === locale
    && overlay.codesKey === codesKey
    && overlay.page === specificPage
    ? overlay.elements
    : EMPTY_ELEMENTS

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const codes = codesKey.split(',').filter(Boolean)
    void fetchTianshuRuntimePages({
      locale,
      pageCodes: codes,
      appCode: TIANXUAN_APP_CODE,
      signal: controller.signal,
    })
      .then((payload) => {
        if (active) setOverlay({
          locale,
          codesKey,
          page: specificPage,
          elements: specificPage ? payload.pages[specificPage] ?? EMPTY_ELEMENTS : payload.elements,
        })
      })
      .catch(() => {
        if (active) setOverlay({ locale, codesKey, page: specificPage, elements: EMPTY_ELEMENTS })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [locale, codesKey, specificPage])

  const t = useCallback(
    (key: string, fallbackZh: string, fallbackEn?: string): string =>
      elements[key] ?? (isEn ? (fallbackEn ?? fallbackZh) : fallbackZh),
    [elements, isEn],
  )

  return useMemo(
    () => ({ locale, isEn, setLocale, toggleLocale, elements, t }),
    [locale, isEn, setLocale, toggleLocale, elements, t],
  )
}
