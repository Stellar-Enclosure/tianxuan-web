import {
  inspectTianquanSessionProfile,
  TianquanSessionProvider,
  useTianquanSession,
  type TianquanLocalDevFallbackProfile,
  type TianquanSessionProfile,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { OPS_PANELS } from '../features/ops/opsPanels'
import { tianquanScopeClient } from '../features/shared/apiClient'
import {
  AGENT_OBSERVATION_CONTENT_ACTION,
  AGENT_OBSERVATION_PAGE_CODE,
  TIANXUAN_ACTION_CODES,
  TIANXUAN_APP_CODE,
  TIANXUAN_PAGE_CODES,
} from '../permissions/codes'

interface RawTianxuanDataScope {
  readonly tenantId?: number | string
  readonly username?: string
  readonly pageCodes?: readonly string[]
  readonly actionCodes?: readonly string[]
}

export interface TianxuanResolvedScope {
  readonly pageCodes: readonly string[]
  readonly actionCodes: readonly string[]
  readonly canAccessAgentObservations: boolean
  readonly canReadAgentObservationContent: boolean
}

export interface TianxuanScopedProfile extends TianquanSessionProfile {
  readonly canAccessAgentObservations: boolean
  readonly canReadAgentObservationContent: boolean
}

export interface TianxuanAccessValue {
  readonly loading: boolean
  readonly authorized: boolean
  readonly status: ReturnType<typeof useTianquanSession>['status']
  readonly identity: string
  readonly username: string
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly pageCodes?: readonly string[]
  readonly actionCodes?: readonly string[]
  readonly allowsAction: (pageCode: string, actionCode: string) => boolean
  readonly canAccessK8s: boolean
  readonly canAccessAgentObservations: boolean
  readonly canReadAgentObservationContent: boolean
  readonly error?: string
  readonly login: (returnTo?: string) => Promise<void>
  readonly logout: () => Promise<void>
  readonly refresh: () => Promise<void>
}

const LOCAL_DEV_FALLBACK_STAFF_ID = '__tianxuan_local_dev_fallback__'

export const TIANXUAN_LOCAL_DEV_FALLBACK_PROFILE: TianquanLocalDevFallbackProfile = {
  tenantId: '1',
  tenantCode: 'control',
  superAdmin: true,
  staffId: LOCAL_DEV_FALLBACK_STAFF_ID,
  username: 'local-dev',
  displayName: '本地运维用户',
  subscribedApps: [TIANXUAN_APP_CODE],
  pageCodes: [
    ...Object.values(TIANXUAN_PAGE_CODES),
    ...OPS_PANELS.map((p) => p.pageId),
  ],
  actionCodes: Object.values(TIANXUAN_ACTION_CODES),
  permissions: Object.values(TIANXUAN_ACTION_CODES),
}

const DENIED_SCOPE: TianxuanResolvedScope = {
  pageCodes: [],
  actionCodes: [],
  canAccessAgentObservations: false,
  canReadAgentObservationContent: false,
}

export async function fetchTianxuanDataScope(
  expectedTenantId: string,
  expectedUsername: string,
  signal?: AbortSignal,
): Promise<TianxuanResolvedScope> {
  try {
    const scope = await tianquanScopeClient.get<RawTianxuanDataScope>(
      '/me/data-scope',
      { appCode: TIANXUAN_APP_CODE },
      signal,
    )
    if (
      !scope ||
      String(scope.tenantId) !== expectedTenantId ||
      scope.username !== expectedUsername ||
      !Array.isArray(scope.pageCodes)
    ) {
      return DENIED_SCOPE
    }
    const pageCodes = scope.pageCodes
    const actionCodes = Array.isArray(scope.actionCodes) ? scope.actionCodes : []
    const canAccessAgentObservations = pageCodes.includes(AGENT_OBSERVATION_PAGE_CODE)
    return {
      pageCodes,
      actionCodes,
      canAccessAgentObservations,
      canReadAgentObservationContent:
        canAccessAgentObservations && actionCodes.includes(AGENT_OBSERVATION_CONTENT_ACTION),
    }
  } catch {
    return DENIED_SCOPE
  }
}

export async function loadTianxuanScopedProfile(
  signal?: AbortSignal,
): Promise<TianxuanScopedProfile | null> {
  const inspected = await inspectTianquanSessionProfile({
    appCode: TIANXUAN_APP_CODE,
    signal,
  })
  if (inspected.status !== 'ok' || !inspected.profile) {
    return null
  }
  const scope = await fetchTianxuanDataScope(
    inspected.profile.tenantId,
    inspected.profile.username,
    signal,
  )
  return {
    ...inspected.profile,
    pageCodes: scope.pageCodes,
    actionCodes: scope.actionCodes,
    permissions: scope.actionCodes,
    canAccessAgentObservations: scope.canAccessAgentObservations,
    canReadAgentObservationContent: scope.canReadAgentObservationContent,
  }
}

const TianxuanAccessContext = createContext<TianxuanAccessValue | null>(null)

function TianxuanScopeBridge({ children }: { readonly children: ReactNode }) {
  const session = useTianquanSession()
  const isLocalDevFallback = session.profile?.staffId === LOCAL_DEV_FALLBACK_STAFF_ID
  const needsScopeLookup =
    session.authenticated && Boolean(session.profile) && !isLocalDevFallback

  const scopeQuery = useQuery({
    enabled: needsScopeLookup,
    queryKey: ['tianxuan', 'me-data-scope', session.tenantId, session.username],
    queryFn: ({ signal }) =>
      fetchTianxuanDataScope(session.tenantId, session.username, signal),
    retry: false,
    staleTime: 30_000,
  })

  const loading = session.loading || (needsScopeLookup && scopeQuery.isPending)
  const authorized = session.authenticated && (!needsScopeLookup || !scopeQuery.isPending)

  const pageCodes =
    loading || !authorized
      ? DENIED_SCOPE.pageCodes
      : needsScopeLookup
        ? (scopeQuery.data?.pageCodes ?? DENIED_SCOPE.pageCodes)
        : undefined
  const actionCodes =
    loading || !authorized
      ? DENIED_SCOPE.actionCodes
      : needsScopeLookup
        ? (scopeQuery.data?.actionCodes ?? DENIED_SCOPE.actionCodes)
        : undefined

  const canAccessK8s = authorized && session.tenantId === '1' && session.superAdmin
  const canAccessAgentObservations =
    authorized &&
    (needsScopeLookup
      ? Boolean(scopeQuery.data?.canAccessAgentObservations)
      : session.superAdmin)
  const canReadAgentObservationContent =
    canAccessAgentObservations &&
    (needsScopeLookup
      ? Boolean(scopeQuery.data?.canReadAgentObservationContent)
      : session.superAdmin)

  const allowsAction = useCallback(
    (pageCode: string, actionCode: string): boolean =>
      authorized &&
      ((pageCodes === undefined && actionCodes === undefined) ||
        (Boolean(pageCodes?.includes(pageCode)) &&
          Boolean(actionCodes?.includes(actionCode)))),
    [actionCodes, authorized, pageCodes],
  )

  const refresh = useCallback(async () => {
    await session.refresh()
    if (needsScopeLookup) {
      await scopeQuery.refetch()
    }
  }, [needsScopeLookup, scopeQuery, session])

  const value = useMemo<TianxuanAccessValue>(
    () => ({
      loading,
      authorized,
      status: session.status,
      identity: session.identity,
      username: session.username,
      tenantId: session.tenantId,
      tenantCode: session.tenantCode,
      superAdmin: session.superAdmin,
      pageCodes,
      actionCodes,
      allowsAction,
      canAccessK8s,
      canAccessAgentObservations,
      canReadAgentObservationContent,
      error: session.error,
      login: session.login,
      logout: session.logout,
      refresh,
    }),
    [
      actionCodes,
      allowsAction,
      authorized,
      canAccessAgentObservations,
      canAccessK8s,
      canReadAgentObservationContent,
      loading,
      pageCodes,
      refresh,
      session.error,
      session.identity,
      session.login,
      session.logout,
      session.status,
      session.superAdmin,
      session.tenantCode,
      session.tenantId,
      session.username,
    ],
  )

  return (
    <TianxuanAccessContext.Provider value={value}>
      {children}
    </TianxuanAccessContext.Provider>
  )
}

export function TianxuanSessionProvider({ children }: { readonly children: ReactNode }) {
  return (
    <TianquanSessionProvider
      appCode={TIANXUAN_APP_CODE}
      localDevFallbackProfile={TIANXUAN_LOCAL_DEV_FALLBACK_PROFILE}
    >
      <TianxuanScopeBridge>{children}</TianxuanScopeBridge>
    </TianquanSessionProvider>
  )
}

export function useTianxuanAccess(): TianxuanAccessValue {
  const ctx = useContext(TianxuanAccessContext)
  if (!ctx) {
    throw new Error('useTianxuanAccess must be used within TianxuanSessionProvider')
  }
  return ctx
}
