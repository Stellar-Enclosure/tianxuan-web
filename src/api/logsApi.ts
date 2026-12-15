import { tianxuanRequestJson } from './dtpApi'

export type SystemLogCategory = 'PODS' | 'PLATFORM' | 'CEPH' | 'OS'
export type PlatformSourceScope = 'ALL' | 'HOST_VM' | 'K8S_MIDDLEWARE'
export type OsSourceScope = 'ALL' | 'K8S_NODE' | 'EXTERNAL_HOST'
export type SystemLogLevel = 'ALL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG'

export interface SystemLogFacetSnapshot {
  lokiConnected: boolean
  statusMessage: string
  observedAt: string
  namespaces: string[]
  pods: string[]
  containers: string[]
  hosts: string[]
  platformServices: string[]
  middlewareNamespaces: string[]
  cephNodes: string[]
  cephDaemons: string[]
  osK8sNodes: string[]
  osExternalHosts: string[]
  osUnits: string[]
}

export interface SystemLogEntrySnapshot {
  timestampNs: string
  timestamp: string
  level: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'TRACE' | 'UNKNOWN' | string
  category: string
  sourceLabel: string
  message: string
  rawLine: string
  traceId?: string | null
  spanId?: string | null
  requestId?: string | null
  tenantId?: string | null
  logger?: string | null
  thread?: string | null
  stackTrace?: string | null
  labels: Record<string, string>
}

export interface SystemLogVolumeBucket {
  bucketStart: string
  totalCount: number
  errorCount: number
  warnCount: number
}

export interface SystemLogQueryReport {
  lokiConnected: boolean
  statusMessage: string
  category: string
  executedLogQl: string
  startTime: string
  endTime: string
  limit: number
  returnedCount: number
  windowTotalCount: number
  windowErrorCount: number
  windowWarnCount: number
  truncated: boolean
  observedAt: string
  volumeBuckets: SystemLogVolumeBucket[]
  entries: SystemLogEntrySnapshot[]
}

export interface SystemLogQueryParams {
  category: SystemLogCategory
  platformSource?: PlatformSourceScope
  osSource?: OsSourceScope
  namespace?: string
  pod?: string
  container?: string
  host?: string
  service?: string
  node?: string
  unit?: string
  cephDaemon?: string
  level?: SystemLogLevel
  traceId?: string
  keyword?: string
  startTime?: string
  endTime?: string
  lookbackMinutes?: number
  limit?: number
  direction?: 'BACKWARD' | 'FORWARD'
}

export interface SystemLogContextParams {
  anchorTimestampNs: string
  windowSeconds?: number
  limit?: number
  streamLabels: Record<string, string>
}

function buildLogQs(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'ALL') {
      qs.set(k, String(v))
    }
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export const logsApi = {
  getFacets: (params?: { namespace?: string; pod?: string }, signal?: AbortSignal) =>
    tianxuanRequestJson<SystemLogFacetSnapshot>(
      `/api/v1/tianxuan/logs/facets${buildLogQs(params ?? {})}`,
      { signal },
    ),

  queryLogs: (params: SystemLogQueryParams, signal?: AbortSignal) =>
    tianxuanRequestJson<SystemLogQueryReport>(
      `/api/v1/tianxuan/logs/query${buildLogQs({ ...params })}`,
      { signal },
    ),

  queryContext: (payload: SystemLogContextParams, signal?: AbortSignal) =>
    tianxuanRequestJson<SystemLogQueryReport>('/api/v1/tianxuan/logs/context', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    }),
}
