import { useCallback, useEffect, useState } from 'react'

export type TianxuanLocale = 'zh-CN' | 'en-US'

export const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'
export const LOCALE_CHANGE_EVENT = 'stellar:locale-change'

function normalizeLocale(raw: unknown): TianxuanLocale {
  return typeof raw === 'string' && raw.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

export function readStoredLocale(): TianxuanLocale {
  try {
    const own = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (own) return normalizeLocale(own)
  } catch {
    // ignore storage errors
  }
  try {
    if (window.parent && window.parent !== window) {
      const parentVal = window.parent.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (parentVal) return normalizeLocale(parentVal)
    }
  } catch {
    // cross-origin parent ignored safely
  }
  return 'zh-CN'
}

export function applyStoredLocale(next: TianxuanLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
  } catch {
    // ignore
  }
  try {
    document.documentElement.lang = next
    window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: next }))
  } catch {
    // ignore
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.localStorage.setItem(LOCALE_STORAGE_KEY, next)
      window.parent.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: next }))
    }
  } catch {
    // cross-origin parent ignored safely
  }
}

export function useTianxuanLocale() {
  const [locale, setLocaleState] = useState<TianxuanLocale>(() => readStoredLocale())

  useEffect(() => {
    const syncFromStorage = () => {
      setLocaleState(readStoredLocale())
    }
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail
      setLocaleState(detail ? normalizeLocale(detail) : readStoredLocale())
    }

    window.addEventListener('storage', syncFromStorage)
    window.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)

    let removeParentListener: (() => void) | undefined
    try {
      if (window.parent && window.parent !== window) {
        const parentWin = window.parent
        parentWin.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)
        removeParentListener = () => parentWin.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      }
    } catch {
      // ignore cross-origin parent
    }

    return () => {
      window.removeEventListener('storage', syncFromStorage)
      window.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      removeParentListener?.()
    }
  }, [])

  const setLocale = useCallback((next: TianxuanLocale) => {
    setLocaleState(next)
    applyStoredLocale(next)
  }, [])

  const toggleLocale = useCallback(() => {
    const next: TianxuanLocale = locale === 'en-US' ? 'zh-CN' : 'en-US'
    setLocale(next)
  }, [locale, setLocale])

  return {
    locale,
    isEn: locale === 'en-US',
    setLocale,
    toggleLocale,
  }
}
