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

function normalizeConfigItem(raw: Record<string, unknown>): TianshuConfigItem {
  const visible = Array.isArray(raw.visibleNamespaces)
    ? (raw.visibleNamespaces.filter((v): v is string => typeof v === 'string'))
    : undefined
  const ver = typeof raw.version === 'number'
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
    const res = await requestTianshuEnvelope('/api/v1/tianshu/bizs', tenantId, { signal })
    return Array.isArray(res.data) ? (res.data as TianshuBizOption[]) : []
  },

  listEnvs: async (
    tenantId: string,
    paramsOrSignal?: { bizCode?: string; namespaceCode?: string } | AbortSignal,
    maybeSignal?: AbortSignal,
  ): Promise<TianshuEnvOption[]> => {
    const isSignal = typeof AbortSignal !== 'undefined' && paramsOrSignal instanceof AbortSignal
    const params =
      isSignal || paramsOrSignal instanceof AbortSignal ? undefined : paramsOrSignal
    const signal =
      isSignal || paramsOrSignal instanceof AbortSignal ? paramsOrSignal : maybeSignal
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/envs${params ? buildQs(params) : ''}`,
      tenantId,
      { signal },
    )
    return Array.isArray(res.data) ? (res.data as TianshuEnvOption[]) : []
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/apps${buildQs(params)}`,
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
    const rawRecords = Array.isArray(res.records) ? (res.records as Record<string, unknown>[]) : []
    return {
      records: rawRecords.map(normalizeConfigItem),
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
    return normalizeConfigItem((res.data ?? {}) as Record<string, unknown>)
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(id)}`,
      tenantId,
      {
        method: 'PUT',
        body: JSON.stringify({
          id,
          content: body.content,
          changeReason: body.changeReason,
          currentVersion: body.currentVersion,
        }),
      },
    )
    return normalizeConfigItem((res.data ?? {}) as Record<string, unknown>)
  },

  deleteConfig: async (tenantId: string, id: string, reason = 'delete config'): Promise<void> => {
    await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(id)}${buildQs({ reason })}`,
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
    const rawRecords = Array.isArray(res.records) ? (res.records as Record<string, unknown>[]) : []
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
    version: number,
    reason?: string,
  ): Promise<TianshuConfigItem> => {
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(configId)}/rollback`,
      tenantId,
      {
        method: 'POST',
        body: JSON.stringify({ configId, version, reason }),
      },
    )
    return normalizeConfigItem((res.data ?? {}) as Record<string, unknown>)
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/configs/${encodeURIComponent(configId)}/publish`,
      tenantId,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    )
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
      `/api/v1/tianshu/publish-tasks/page${buildQs(params)}`,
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
      `/api/v1/tianshu/publish-tasks/${encodeURIComponent(changeId)}/retry`,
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
    const res = await requestTianshuEnvelope(
      `/api/v1/tianshu/operation-logs/page${buildQs({ limit: 50, ...params })}`,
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
