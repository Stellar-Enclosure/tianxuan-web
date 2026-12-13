import { readTianquanAccessToken } from '../auth/tianxuanAuth'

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
  resourceName: string
  content: string
  format: string
  version: number
  checksum: string
  description?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface TianshuConfigVersion {
  id: string
  configId: string
  version: number
  content: string
  format: string
  checksum: string
  changeType: string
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
  bizCode: string
  env: string
  appCode: string
  resourceName: string
  dbVersion?: number | null
  cacheVersion?: number | null
  dbChecksum?: string | null
  cacheChecksum?: string | null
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

function buildQs(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v))
    }
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

async function requestTianshuEnvelope(
  path: string,
  tenantId: string,
  init?: RequestInit,
): Promise<Record<string, unknown>> {
  const token = readTianquanAccessToken()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Egon-Tianshu-Tenant': encodeURIComponent(tenantId || '1'),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
  }
  const resp = await globalThis.fetch(`/tianshu${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  })
  const text = await resp.text()
  const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  if (!resp.ok || parsed.success === false) {
    throw new Error(String(parsed.message ?? parsed.code ?? `HTTP ${resp.status}`))
  }
  return parsed
}

export const tianshuConfigApi = {
  listBizs: async (tenantId: string, signal?: AbortSignal): Promise<TianshuBizOption[]> => {
    const res = await requestTianshuEnvelope('/api/v1/tianshu/bizs', tenantId, { signal })
    return Array.isArray(res.data) ? (res.data as TianshuBizOption[]) : []
  },

  listEnvs: async (tenantId: string, signal?: AbortSignal): Promise<TianshuEnvOption[]> => {
    const res = await requestTianshuEnvelope('/api/v1/tianshu/envs', tenantId, { signal })
    return Array.isArray(res.data) ? (res.data as TianshuEnvOption[]) : []
  },

  listApps: async (
    tenantId: string,
    bizCode?: string,
    signal?: AbortSignal,
  ): Promise<TianshuAppOption[]> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/apps${buildQs({ bizCode })}`,
      tenantId,
      { signal },
    )
    return Array.isArray(res.data) ? (res.data as TianshuAppOption[]) : []
  },

  listNamespaces: async (
    tenantId: string,
    bizCode?: string,
    signal?: AbortSignal,
  ): Promise<TianshuNamespaceOption[]> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/namespaces${buildQs({ bizCode })}`,
      tenantId,
      { signal },
    )
    return Array.isArray(res.data) ? (res.data as TianshuNamespaceOption[]) : []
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/page${buildQs(params)}`,
      tenantId,
      { signal },
    )
    return {
      records: Array.isArray(res.records) ? (res.records as TianshuConfigItem[]) : [],
      page: (res.page as TianshuPageMeta) ?? {
        total: 0,
        pageNo: params.pageNo,
        pageSize: params.pageSize,
        pages: 0,
        hasNext: false,
        hasPrevious: false,
      },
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
    const res = await requestTianshuEnvelope('/api/v1/tianshu/configs', tenantId, {
      method: 'POST',
      body: JSON.stringify(body),
    })
    return res.data as TianshuConfigItem
  },

  updateConfig: async (
    tenantId: string,
    id: string,
    expectedVersion: number,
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(id)}${buildQs({ expectedVersion })}`,
      tenantId,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    )
    return res.data as TianshuConfigItem
  },

  deleteConfig: async (tenantId: string, id: string, expectedVersion: number): Promise<void> => {
    await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(id)}${buildQs({ expectedVersion })}`,
      tenantId,
      { method: 'DELETE' },
    )
  },

  pageConfigVersions: async (
    tenantId: string,
    configId: string,
    pageNo: number,
    pageSize: number,
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuConfigVersion>> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(configId)}/versions/page${buildQs({ pageNo, pageSize })}`,
      tenantId,
      { signal },
    )
    return {
      records: Array.isArray(res.records) ? (res.records as TianshuConfigVersion[]) : [],
      page: (res.page as TianshuPageMeta) ?? {
        total: 0,
        pageNo,
        pageSize,
        pages: 0,
        hasNext: false,
        hasPrevious: false,
      },
    }
  },

  rollbackConfig: async (
    tenantId: string,
    configId: string,
    targetVersion: number,
    expectedVersion: number,
  ): Promise<TianshuConfigItem> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(configId)}/rollback`,
      tenantId,
      {
        method: 'POST',
        body: JSON.stringify({ targetVersion, expectedVersion }),
      },
    )
    return res.data as TianshuConfigItem
  },

  publishConfig: async (
    tenantId: string,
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
    const res = await requestTianshuEnvelope('/api/v1/tianshu/publishes', tenantId, {
      method: 'POST',
      body: JSON.stringify(body),
    })
    return (res.data as Record<string, unknown>) ?? {}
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/publishes/page${buildQs(params)}`,
      tenantId,
      { signal },
    )
    return {
      records: Array.isArray(res.records) ? (res.records as TianshuPublishTask[]) : [],
      page: (res.page as TianshuPageMeta) ?? {
        total: 0,
        pageNo: params.pageNo,
        pageSize: params.pageSize,
        pages: 0,
        hasNext: false,
        hasPrevious: false,
      },
    }
  },

  retryPublishTask: async (tenantId: string, changeId: string): Promise<void> => {
    await requestTianshuEnvelope(
      `/api/v1/tianshu/publishes/${encodeURIComponent(changeId)}/retry`,
      tenantId,
      { method: 'POST' },
    )
  },

  pageInstances: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string; pageNo: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuWorkloadObservation>> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/instances/page${buildQs(params)}`,
      tenantId,
      { signal },
    )
    return {
      records: Array.isArray(res.records) ? (res.records as TianshuWorkloadObservation[]) : [],
      page: (res.page as TianshuPageMeta) ?? {
        total: 0,
        pageNo: params.pageNo,
        pageSize: params.pageSize,
        pages: 0,
        hasNext: false,
        hasPrevious: false,
      },
    }
  },

  pageCacheChecks: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string; pageNo: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<TianshuPageResult<TianshuCacheCheckRow>> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/cache/check/page${buildQs(params)}`,
      tenantId,
      { signal },
    )
    return {
      records: Array.isArray(res.records) ? (res.records as TianshuCacheCheckRow[]) : [],
      page: (res.page as TianshuPageMeta) ?? {
        total: 0,
        pageNo: params.pageNo,
        pageSize: params.pageSize,
        pages: 0,
        hasNext: false,
        hasPrevious: false,
      },
    }
  },

  rebuildCache: async (
    tenantId: string,
    params: { bizCode: string; env: string; appCode: string },
  ): Promise<number> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/cache/rebuild${buildQs(params)}`,
      tenantId,
      { method: 'POST' },
    )
    return Number(res.data ?? 0)
  },

  pageOperationLogs: async (
    tenantId: string,
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ): Promise<TianshuOperationLogCursorPage> => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/operation-logs/page${buildQs({ limit: 50, timeZone, ...params })}`,
      tenantId,
      { signal },
    )
    const data = (res.data as Record<string, unknown> | undefined) ?? res
    return {
      records: Array.isArray(data.records)
        ? (data.records as TianshuOperationLogSummary[])
        : [],
      from: typeof data.from === 'string' ? data.from : undefined,
      to: typeof data.to === 'string' ? data.to : undefined,
      nextCursor: (data.nextCursor as Record<string, string> | null | undefined) ?? null,
    }
  },
}
