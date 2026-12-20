import { ApiError, DEFAULT_WORKSPACE_PAGE_SIZE } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readApiBaseUrl } from '../runtimeConfig'
import { buildAuthHeaders, getOAuthClient } from '../auth/tianxuanAuth'

export interface DtpExecutorSnapshot {
  appName: string
  instanceId: string
  executorName: string
  executorKind: string
  virtual: boolean
  resizable: boolean
  corePoolSize?: number | null
  maximumPoolSize?: number | null
  keepAliveSeconds?: number | null
  allowCoreThreadTimeOut?: boolean | null
  largestPoolSize?: number | null
  activeCount?: number | null
  poolSize?: number | null
  taskCount?: number | null
  completedTaskCount?: number | null
  queueType?: string | null
  queueSize?: number | null
  remainingCapacity?: number | null
  queueCapacity?: number | null
  queueResizable?: boolean | null
  rejectedHandlerType?: string | null
  concurrencyLimit?: number | null
  runningTasks?: number | null
  availablePermits?: number | null
  submittedTasks?: number | null
  failedTasks?: number | null
  rejectedTasks?: number | null
  reportTime?: string | null
}

export interface DtpAppReportItem {
  appName: string
  instanceCount: number
  executorCount: number
  virtualExecutorCount: number
  activeThreads: number
  poolSize: number
  queuedTasks: number
  completedTasks: number
  rejectedTasks: number
  failedTasks: number
  maxThreadUtilizationPercent: number
  maxQueueUtilizationPercent: number
}

export interface DtpHotExecutorItem {
  appName: string
  instanceId: string
  executorName: string
  executorKind: string
  virtual: boolean
  activeCount: number
  maxCapacity: number
  threadUtilizationPercent: number
  queueSize: number
  queueCapacity: number
  queueUtilizationPercent: number
  rejectedTasks: number
  failedTasks: number
}

export interface DtpOverviewReport {
  observedAt: string
  totalApps: number
  totalInstances: number
  totalExecutors: number
  platformExecutors: number
  virtualExecutors: number
  resizableExecutors: number
  totalActiveThreads: number
  totalPoolSize: number
  totalCoreThreads: number
  totalMaxThreads: number
  totalQueuedTasks: number
  totalCompletedTasks: number
  totalRejectedTasks: number
  totalFailedTasks: number
  appSummaries: DtpAppReportItem[]
  hotExecutors: DtpHotExecutorItem[]
  recentAudits: DtpAuditRecord[]
}

export interface DtpMetricPoint {
  timestamp: string
  value: number
}

export interface DtpMetricSeries {
  metricKey: string
  metricName: string
  labels?: Record<string, string>
  points: DtpMetricPoint[]
}

export interface DtpPublishOutcome {
  eventId: string
  traceId?: string
  appName: string
  instanceId?: string
  executorName: string
  subscriberCount: number
  targetInstances: number
  published: boolean
}

export interface DtpAuditRecord {
  id?: number
  eventId?: string
  traceId?: string
  requestId?: string
  appName: string
  instanceId?: string
  executorName: string
  executorKind?: string
  operator?: string
  operationType: string
  payloadJson?: string
  beforeSnapshotJson?: string
  afterSnapshotJson?: string
  subscriberCount?: number
  success: boolean
  errorMessage?: string
  occurredAt?: string
  traceUrl?: string
}

export interface DtpAuditPage {
  total: number
  page: number
  size: number
  records: DtpAuditRecord[]
}

export interface ResizeExecutorRequest {
  executorKind: string
  corePoolSize: number
  maximumPoolSize: number
  keepAliveSeconds?: number
  allowCoreThreadTimeOut?: boolean
  queueCapacity?: number | null
  operator?: string
}

export interface UpdateVirtualLimitRequest {
  concurrencyLimit: number
  operator?: string
}

export function unwrapApiPayload<T>(payload: unknown): T {
  if (
    payload !== null &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    'data' in payload &&
    ('success' in payload || 'code' in payload)
  ) {
    const envelope = payload as { success?: boolean; message?: string; data: T }
    if (envelope.success === false) {
      throw new Error(envelope.message || 'Request failed')
    }
    return envelope.data
  }
  return payload as T
}

export async function tianxuanRequestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = readApiBaseUrl()
  const authHeaders = await buildAuthHeaders(init?.signal ?? undefined)
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...authHeaders,
  }
  let resp = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  })
  const client = getOAuthClient()
  if (resp.status === 401 && client && !authHeaders.Authorization?.startsWith('Bearer ')) {
    try {
      await client.authorizeSilently(undefined, init?.signal ?? undefined)
      const renewedHeader = client.authority().authorizationHeader()
      if (renewedHeader) {
        resp = await fetch(`${base}${path}`, {
          ...init,
          credentials: 'same-origin',
          headers: {
            ...headers,
            Authorization: renewedHeader,
            ...(init?.headers as Record<string, string> | undefined),
          },
        })
      }
    } catch {
      // Fall through
    }
  }
  if (!resp.ok) {
    const text = await resp.text().catch(() => '')
    type ErrorEnvelope = { message?: unknown; code?: unknown; decisionId?: unknown }
    let parsed: ErrorEnvelope | null = null
    try {
      const raw: unknown = text ? JSON.parse(text) : null
      if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
        parsed = raw as ErrorEnvelope
      }
    } catch {
      // HTTP status still classifies non-JSON failures.
    }
    const code = typeof parsed?.code === 'string' ? parsed.code : `HTTP_${resp.status}`
    throw new ApiError(
      typeof parsed?.message === 'string' ? parsed.message : `HTTP ${resp.status}`,
      resp.status,
      code,
      { decisionId: typeof parsed?.decisionId === 'string' ? parsed.decisionId : undefined },
    )
  }
  const raw = await resp.json()
  return unwrapApiPayload<T>(raw)
}

export const dtpApi = {
  getOverview: (signal?: AbortSignal) =>
    tianxuanRequestJson<DtpOverviewReport>('/api/v1/tianxuan/dtp/overview', { signal }),

  listApps: () => tianxuanRequestJson<string[]>('/api/v1/tianxuan/dtp/apps'),

  listInstances: (appName: string) =>
    tianxuanRequestJson<string[]>(`/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/instances`),

  listExecutors: (appName: string, instanceId: string) =>
    tianxuanRequestJson<DtpExecutorSnapshot[]>(
      `/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors`,
    ),

  queryMetrics: (
    appName: string,
    executorName: string,
    params: { instanceId?: string; range?: string; step?: string },
  ) => {
    const qs = new URLSearchParams()
    if (params.instanceId) qs.set('instanceId', params.instanceId)
    if (params.range) qs.set('range', params.range)
    if (params.step) qs.set('step', params.step)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return tianxuanRequestJson<DtpMetricSeries[]>(
      `/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/executors/${encodeURIComponent(executorName)}/metrics${suffix}`,
    )
  },

  resizeExecutor: (
    appName: string,
    instanceId: string,
    executorName: string,
    body: ResizeExecutorRequest,
  ) =>
    tianxuanRequestJson<DtpPublishOutcome>(
      `/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors/${encodeURIComponent(executorName)}/resize`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  batchResizeExecutor: (appName: string, executorName: string, body: ResizeExecutorRequest) =>
    tianxuanRequestJson<DtpPublishOutcome>(
      `/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/executors/${encodeURIComponent(executorName)}/resize`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  updateVirtualLimit: (
    appName: string,
    instanceId: string,
    executorName: string,
    body: UpdateVirtualLimitRequest,
  ) =>
    tianxuanRequestJson<DtpPublishOutcome>(
      `/api/v1/tianxuan/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors/${encodeURIComponent(executorName)}/virtual-limit`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  queryAuditEvents: (params: {
    appName?: string
    instanceId?: string
    executorName?: string
    operator?: string
    page?: number
    size?: number
  }) => {
    const qs = new URLSearchParams()
    if (params.appName) qs.set('appName', params.appName)
    if (params.instanceId) qs.set('instanceId', params.instanceId)
    if (params.executorName) qs.set('executorName', params.executorName)
    if (params.operator) qs.set('operator', params.operator)
    qs.set('page', String(params.page ?? 1))
    qs.set('size', String(params.size ?? DEFAULT_WORKSPACE_PAGE_SIZE))
    return tianxuanRequestJson<DtpAuditPage>(`/api/v1/tianxuan/dtp/audit-events?${qs.toString()}`)
  },

  queryRedisEvents: (appName: string, date: string) => {
    const qs = new URLSearchParams({ appName, date })
    return tianxuanRequestJson<DtpAuditRecord[]>(`/api/v1/tianxuan/dtp/redis-events?${qs.toString()}`)
  },
}
