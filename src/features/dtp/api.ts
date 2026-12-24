import { DEFAULT_WORKSPACE_PAGE_SIZE } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { cleanQueryParams, tianxuanApiClient, unwrapApiPayload } from '../shared/apiClient'

export { unwrapApiPayload }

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

export const dtpApi = {
  getOverview: (signal?: AbortSignal) =>
    tianxuanApiClient.get<DtpOverviewReport>('/dtp/overview', undefined, signal),

  listApps: () => tianxuanApiClient.get<string[]>('/dtp/apps'),

  listInstances: (appName: string) =>
    tianxuanApiClient.get<string[]>(`/dtp/apps/${encodeURIComponent(appName)}/instances`),

  listExecutors: (appName: string, instanceId: string) =>
    tianxuanApiClient.get<DtpExecutorSnapshot[]>(
      `/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors`,
    ),

  queryMetrics: (
    appName: string,
    executorName: string,
    params: { instanceId?: string; range?: string; step?: string },
  ) =>
    tianxuanApiClient.get<DtpMetricSeries[]>(
      `/dtp/apps/${encodeURIComponent(appName)}/executors/${encodeURIComponent(executorName)}/metrics`,
      cleanQueryParams(params),
    ),

  resizeExecutor: (
    appName: string,
    instanceId: string,
    executorName: string,
    body: ResizeExecutorRequest,
  ) =>
    tianxuanApiClient.post<DtpPublishOutcome>(
      `/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors/${encodeURIComponent(executorName)}/resize`,
      body,
    ),

  batchResizeExecutor: (appName: string, executorName: string, body: ResizeExecutorRequest) =>
    tianxuanApiClient.post<DtpPublishOutcome>(
      `/dtp/apps/${encodeURIComponent(appName)}/executors/${encodeURIComponent(executorName)}/resize`,
      body,
    ),

  updateVirtualLimit: (
    appName: string,
    instanceId: string,
    executorName: string,
    body: UpdateVirtualLimitRequest,
  ) =>
    tianxuanApiClient.post<DtpPublishOutcome>(
      `/dtp/apps/${encodeURIComponent(appName)}/instances/${encodeURIComponent(instanceId)}/executors/${encodeURIComponent(executorName)}/virtual-limit`,
      body,
    ),

  queryAuditEvents: (params: {
    appName?: string
    instanceId?: string
    executorName?: string
    operator?: string
    page?: number
    size?: number
  }) =>
    tianxuanApiClient.get<DtpAuditPage>(
      '/dtp/audit-events',
      cleanQueryParams({
        appName: params.appName,
        instanceId: params.instanceId,
        executorName: params.executorName,
        operator: params.operator,
        page: params.page ?? 1,
        size: params.size ?? DEFAULT_WORKSPACE_PAGE_SIZE,
      }),
    ),

  queryRedisEvents: (appName: string, date: string) =>
    tianxuanApiClient.get<DtpAuditRecord[]>('/dtp/redis-events', { appName, date }),
}
