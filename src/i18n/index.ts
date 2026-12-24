import {
  createStellarAppI18n,
  useTianshuPageI18n,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useCallback } from 'react'
import { AGENT_OBSERVATION_PAGE_CODE, TIANXUAN_APP_CODE } from '../permissions/codes'
import {
  agentObservationFallback,
  tianxuanCatalogs,
  type ObservationMessageKey,
} from './catalogs'

export type { ObservationMessageKey }
export type ObservationTranslate = (key: ObservationMessageKey) => string

export const TIANXUAN_RUNTIME_PAGE_CODES = ['common', 'tianxuan.common'] as const
const AGENT_OBSERVATION_RUNTIME_CODES = [
  ...TIANXUAN_RUNTIME_PAGE_CODES,
  AGENT_OBSERVATION_PAGE_CODE,
] as const

export const tianxuanI18n = createStellarAppI18n({
  appCode: TIANXUAN_APP_CODE,
  catalogs: tianxuanCatalogs,
  runtimePageCodes: TIANXUAN_RUNTIME_PAGE_CODES,
})

export function useAgentObservationI18n() {
  const { locale, isEn, t: runtimeT } = useTianshuPageI18n(AGENT_OBSERVATION_RUNTIME_CODES, {
    appCode: TIANXUAN_APP_CODE,
    fallback: agentObservationFallback,
  })
  const t = useCallback<ObservationTranslate>((key) => runtimeT(key), [runtimeT])
  return { locale, isEn, t }
}

export { tianxuanCatalogs }
