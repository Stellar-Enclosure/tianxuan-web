import type { StellarRequestOptions } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { cleanQueryParams, tianshuApiClient } from '../shared/apiClient'

export interface TianshuPageMeta {
  total: number
  pageNo: number
  pageSize: number
  pages: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface TianshuPageResult<T> {
  records: T[]
  page: TianshuPageMeta
}

export interface TianshuBizOption {
  id: string
  bizCode: string
  bizName: string
  enabled: boolean
}

export interface TianshuEnvOption {
  id: string
  envCode: string
  envName: string
  enabled: boolean
}

export interface TianshuAppOption {
  id: string
  bizCode: string
  appCode: string
  appName: string
  enabled: boolean
}

export interface TianshuNamespaceOption {
  id: string
  bizCode: string
  namespaceCode: string
  namespace: string
  enabled: boolean
}

export interface TianshuConfigItem {
  id: string
  bizCode: string
  env: string
  appCode: string
  namespaceCode?: string
  visibleNamespaces?: string[]
  resourceName: string
  content: string
  format: string
  version: number
  currentVersion?: number
  checksum?: string
  description?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface TianshuConfigVersion {
  id: string
  configId: string
  version: number
  resourceName?: string
  oldContent?: string | null
  newContent?: string | null
  content: string
  format?: string
  checksum?: string
  changeType: string
  changeReason?: string | null
  operator?: string | null
  createdAt?: string | null
}

export interface TianshuPublishTask {
  id: string
  changeId: string
  configId?: string
  bizCode: string
  appCode: string
  env: string
  resourceName?: string
  targetVersion: number
  publishMode?: string
  status: string
  targetCount?: number
  ackCount?: number
  failedCount?: number
  timeoutCount?: number
  operator?: string
  errorMessage?: string | null
  createdAt?: string | null
  completedAt?: string | null
}

export interface TianshuWorkloadObservation {
  targetBindingId: string
  targetRevision: number
  clusterId: string
  k8sNamespace: string
  workloadUid: string
  status: string
  reasonCode?: string | null
  desiredReplicas?: number | null
  observedAt?: string | null
  validUntil?: string | null
  pods?: Array<{
    podUid: string
    podName: string
    phase: string
    ready: boolean
    containerName: string
    restartCount: number
  }>
}

export interface TianshuCacheCheckRow {
  resourceName: string
  databaseValue?: string | null
  redisValue?: string | null
  databaseVersion?: number | null
  redisVersion?: number | null
  matched: boolean
}

export interface TianshuOperationLogSummary {
  eventId: string
  operationId: string
  occurredAt: string
  actionCode: string
  actorId: string
  outcome: string
  resourceType?: string | null
  resourceId?: string | null
  bizCode?: string | null
  env?: string | null
  appCode?: string | null
}

export interface TianshuOperationLogCursorPage {
  records: TianshuOperationLogSummary[]
  from?: string
  to?: string
  nextCursor?: Record<string, string> | null
}

interface RawPagePayload {
  readonly records?: unknown
  readonly page?: unknown
}

function tenantHeaders(tenantId: string): Readonly<Record<string, string>> {
  return {
    'X-Egon-Tianshu-Tenant': encodeURIComponent(tenantId || '1'),
  }
}

function requestTianshu<T>(
  path: string,
  tenantId: string,
  options: StellarRequestOptions = {},
): Promise<T> {
  return tianshuApiClient.request<T>(path, {
    ...options,
    headers: {
      ...tenantHeaders(tenantId),
      ...options.headers,
    },
  })
}

function defaultPageMeta(pageNo: number, pageSize: number): TianshuPageMeta {
  return {
    total: 0,
    pageNo,
    pageSize,
    pages: 0,
    hasNext: false,
    hasPrevious: false,
  }
}

function normalizeConfigItem(raw: Record<string, unknown>): TianshuConfigItem {
  const visible = Array.isArray(raw.visibleNamespaces)
    ? raw.visibleNamespaces.filter((v): v is string => typeof v === 'string')
    : undefined
  const ver =
    typeof raw.version === 'number'
      ? raw.version
      : typeof raw.currentVersion === 'number'
        ? raw.currentVersion
        : 1
  return {
    ...(raw as unknown as TianshuConfigItem),
    version: ver,
    namespaceCode:
      typeof raw.namespaceCode === 'string' && raw.namespaceCode
        ? raw.namespaceCode
        : visible?.[0] ?? 'default',
  }
}

export const tianshuConfigApi = {
  listBizs: async (tenantId: string, signal?: AbortSignal): Promise<TianshuBizOption[]> => {
    const res = await requestTianshu<unknown>('/bizs', tenantId, { signal })
    return Array.isArray(res) ? (res as TianshuBizOption[]) : []
  },

  listEnvs: async (
    tenantId: string,
    paramsOrSignal?: { bizCode?: string; namespaceCode?: string } | AbortSignal,
    maybeSignal?: AbortSignal,
  ): Promise<TianshuEnvOption[]> => {
    const isSignal =
      typeof paramsOrSignal === 'object' &&
      paramsOrSignal !== null &&
      'aborted' in paramsOrSignal
    const params = isSignal ? undefined : (paramsOrSignal as { bizCode?: string; namespaceCode?: string } | undefined)
    const signal = isSignal ? (paramsOrSignal as AbortSignal) : maybeSignal
    const res = await requestTianshu<unknown>('/envs', tenantId, {
      params: params ? cleanQueryParams(params) : undefined,
      signal,
    })
    return Array.isArray(res) ? (res as TianshuEnvOption[]) : []
  },

  listApps: async (
    tenantId: string,
    bizCodeOrParams?: string | { bizCode?: string; namespaceCode?: string; env?: string },
    signal?: AbortSignal,
  ): Promise<TianshuAppOption[]> => {
    const params =
      typeof bizCodeOrParams === 'string'
        ? { bizCode: bizCodeOrParams }
        : (bizCodeOrParams ?? {})
    const res = await requestTianshu<unknown>('/apps', tenantId, {
      params: cleanQueryParams(params),
      signal,
    })
    return Array.isArray(res) ? (res as TianshuAppOption[]) : []
  },

  listNamespaces: async (
    tenantId: string,
    bizCode?: string,
    signal?: AbortSignal,
  ): Promise<TianshuNamespaceOption[]> => {
    const res = await requestTianshu<unknown>('/namespaces', tenantId, {
      params: cleanQueryParams({ bizCode }),
      signal,
    })
    return Array.isArray(res) ? (res as TianshuNamespaceOption[]) : []
  },

  pageConfigs: async (
    tenantId: string,
    params: {
      bizCode?: string
      namespaceCode?: string
      env?: string
      appCode?: string
      pageNo: number
      pageSize: number
    },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuConfigItem>> => {
    const res = await requestTianshu<RawPagePayload>('/configs/page', tenantId, {
      params: cleanQueryParams(params),
      signal,
    })
    const rawRecords = Array.isArray(res?.records)
      ? (res.records as Record<string, unknown>[])
      : []
    return {
      records: rawRecords.map(normalizeConfigItem),
      page: (res?.page as TianshuPageMeta) ?? defaultPageMeta(params.pageNo, params.pageSize),
    }
  },

  createConfig: async (
    tenantId: string,
    body: {
      bizCode: string
      env: string
      appCode: string
      namespaceCode?: string
      resourceName: string
      content: string
      format: string
      description?: string
    },
  ): Promise<TianshuConfigItem> => {
    const res = await requestTianshu<Record<string, unknown>>('/configs', tenantId, {
      method: 'POST',
      body,
    })
    return normalizeConfigItem(res ?? {})
  },

  updateConfig: async (
    tenantId: string,
    id: string,
    body: {
      content: string
      changeReason?: string
      currentVersion?: number
    },
  ): Promise<TianshuConfigItem> => {
    const res = await requestTianshu<Record<string, unknown>>(
      `/configs/${encodeURIComponent(id)}`,
      tenantId,
      {
        method: 'PUT',
        body: {
          id,
          content: body.content,
          changeReason: body.changeReason,
          currentVersion: body.currentVersion,
        },
      },
    )
    return normalizeConfigItem(res ?? {})
  },

  deleteConfig: async (tenantId: string, id: string, reason = 'delete config'): Promise<void> => {
    await requestTianshu<void>(`/configs/${encodeURIComponent(id)}`, tenantId, {
      method: 'DELETE',
      params: cleanQueryParams({ reason }),
      allowEmptyResponse: true,
    })
  },

  pageConfigVersions: async (
    tenantId: string,
    configId: string,
    pageNo: number,
    pageSize: number,
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuConfigVersion>> => {
    const res = await requestTianshu<RawPagePayload>(
      `/configs/${encodeURIComponent(configId)}/versions/page`,
      tenantId,
      {
        params: { pageNo, pageSize },
        signal,
      },
    )
    const rawRecords = Array.isArray(res?.records)
      ? (res.records as Record<string, unknown>[])
      : []
    return {
      records: rawRecords.map((raw) => {
        const newContent = typeof raw.newContent === 'string' ? raw.newContent : undefined
        const legacyContent = typeof raw.content === 'string' ? raw.content : undefined
        return {
          ...(raw as unknown as TianshuConfigVersion),
          newContent: newContent ?? null,
          content: newContent ?? legacyContent ?? '',
        }
      }),
      page: (res?.page as TianshuPageMeta) ?? defaultPageMeta(pageNo, pageSize),
    }
  },

  rollbackConfig: async (
    tenantId: string,
    configId: string,
    version: number,
    reason?: string,
  ): Promise<TianshuConfigItem> => {
    const res = await requestTianshu<Record<string, unknown>>(
      `/configs/${encodeURIComponent(configId)}/rollback`,
      tenantId,
      {
        method: 'POST',
        body: { configId, version, reason },
      },
    )
    return normalizeConfigItem(res ?? {})
  },

  publishConfig: async (
    tenantId: string,
    configId: string,
    body: {
      changeId: string
      bizCode: string
      env: string
      appCode: string
      resourceName: string
      content: string
      format: string
      expectedVersion: number
    },
  ): Promise<Record<string, unknown>> => {
    const res = await requestTianshu<Record<string, unknown>>(
      `/configs/${encodeURIComponent(configId)}/publish`,
      tenantId,
      {
        method: 'POST',
        body,
        allowEmptyResponse: true,
      },
    )
    return res ?? {}
  },

  pagePublishTasks: async (
    tenantId: string,
    params: {
      bizCode?: string
      env?: string
      appCode?: string
      status?: string
      changeId?: string
      pageNo: number
      pageSize: number
    },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuPublishTask>> => {
    const res = await requestTianshu<RawPagePayload>('/publish-tasks/page', tenantId, {
      params: cleanQueryParams(params),
      signal,
    })
    return {
      records: Array.isArray(res?.records) ? (res.records as TianshuPublishTask[]) : [],
      page: (res?.page as TianshuPageMeta) ?? defaultPageMeta(params.pageNo, params.pageSize),
    }
  },

  retryPublishTask: async (tenantId: string, changeId: string): Promise<void> => {
    await requestTianshu<void>(
      `/publish-tasks/${encodeURIComponent(changeId)}/retry`,
      tenantId,
      {
        method: 'POST',
        allowEmptyResponse: true,
      },
    )
  },

  pageInstances: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string; pageNo: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuWorkloadObservation>> => {
    const res = await requestTianshu<RawPagePayload>('/instances/page', tenantId, {
      params: cleanQueryParams(params),
      signal,
    })
    return {
      records: Array.isArray(res?.records) ? (res.records as TianshuWorkloadObservation[]) : [],
      page: (res?.page as TianshuPageMeta) ?? defaultPageMeta(params.pageNo, params.pageSize),
    }
  },

  pageCacheChecks: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string; pageNo: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuCacheCheckRow>> => {
    const res = await requestTianshu<RawPagePayload>('/cache/check/page', tenantId, {
      params: cleanQueryParams(params),
      signal,
    })
    return {
      records: Array.isArray(res?.records) ? (res.records as TianshuCacheCheckRow[]) : [],
      page: (res?.page as TianshuPageMeta) ?? defaultPageMeta(params.pageNo, params.pageSize),
    }
  },

  rebuildCache: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string },
  ): Promise<number> => {
    const res = await requestTianshu<unknown>('/cache/rebuild', tenantId, {
      method: 'POST',
      params: cleanQueryParams(params),
      allowEmptyResponse: true,
    })
    return Number(res ?? 0)
  },

  pageOperationLogs: async (
    tenantId: string,
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ): Promise<TianshuOperationLogCursorPage> => {
    const res = await requestTianshu<Record<string, unknown>>('/operation-logs/page', tenantId, {
      params: cleanQueryParams({ limit: 50, ...params }),
      signal,
    })
    const payload = res ?? {}
    return {
      records: Array.isArray(payload.records)
        ? (payload.records as TianshuOperationLogSummary[])
        : [],
      from: typeof payload.from === 'string' ? payload.from : undefined,
      to: typeof payload.to === 'string' ? payload.to : undefined,
      nextCursor: (payload.nextCursor as Record<string, string> | null | undefined) ?? null,
    }
  },
}
