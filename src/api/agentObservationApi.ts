import { ApiError } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { tianxuanRequestJson } from './dtpApi'

export const OBSERVATION_STATUSES = [
  'RUNNING', 'COMPLETED', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'TIMED_OUT',
  'REJECTED', 'UNKNOWN', 'WAITING', 'SUSPENDED',
] as const

export const OBSERVATION_KINDS = [
  'RUN', 'MODEL', 'TOOL', 'SANDBOX', 'SKILL', 'RAG', 'MCP', 'WEB', 'SUB_AGENT',
  'ARTIFACT', 'CITATION', 'CONTEXT', 'MEMORY', 'APPROVAL', 'INSTALL', 'WORKSPACE',
  'GUARD', 'CIRCUIT_BREAKER', 'FEEDBACK', 'INTENT',
] as const

export interface AgentObservationFilters {
  sessionId?: string
  agentKey?: string
  userId?: string
  status?: string
  traceId?: string
  runId?: string
  from?: string
  to?: string
  kind?: string
  model?: string
  toolName?: string
}

export interface AgentObservationRun {
  runId: string
  rootRunId: string
  parentRunId?: string | null
  sessionId?: string | null
  turnId: string
  userId: string
  agentKey: string
  agentVersion?: number | null
  source: string
  model?: string | null
  status: string
  traceId?: string | null
  startedAt: string
  finishedAt?: string | null
  durationMs?: number | null
  modelCalls: number
  toolCalls: number
  sandboxCalls: number
  failedCalls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  costUsd?: number | null
  eventCount: number
  avgTtftMs?: number | null
  guardBlockedCalls?: number
  circuitBreakerTrips?: number
  positiveFeedbacks?: number
  negativeFeedbacks?: number
}

export interface AgentObservationPage {
  success: boolean
  records: AgentObservationRun[]
  page: {
    total: number
    pageNo: number
    pageSize: number
  }
}

export interface AgentObservationBreakdown {
  name: string
  calls: number
  failedCalls: number
  totalTokens: number
  durationMs: number
}

export interface AgentObservationSummary {
  totalRuns: number
  completedRuns: number
  failedRuns: number
  runningRuns: number
  cancelledRuns: number
  activeUsers: number
  modelCalls: number
  toolCalls: number
  sandboxCalls: number
  failedCalls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  avgDurationMs?: number | null
  p95DurationMs?: number | null
  costUsd?: number | null
  avgSteps?: number | null
  avgTtftMs?: number | null
  p95TtftMs?: number | null
  failedToolCalls?: number
  guardBlockedCalls?: number
  guardWarnedCalls?: number
  circuitBreakerTrips?: number
  approvalRejections?: number
  positiveFeedbacks?: number
  negativeFeedbacks?: number
  models: AgentObservationBreakdown[]
  tools: AgentObservationBreakdown[]
  guards?: AgentObservationBreakdown[]
}

export interface AgentObservationEvent {
  schemaVersion: number
  eventId: string
  tenantId: string
  userId: string
  orgId?: string | null
  deptId?: string | null
  sessionId?: string | null
  turnId: string
  runId: string
  parentRunId?: string | null
  rootRunId: string
  traceId?: string | null
  sequence: number
  occurredAt: string
  agentKey: string
  agentVersion?: number | null
  source: string
  kind: string
  phase: string
  name: string
  status: string
  callId?: string | null
  parentCallId?: string | null
  model?: string | null
  durationMs?: number | null
  inputTokens?: number | null
  outputTokens?: number | null
  totalTokens?: number | null
  costUsd?: number | null
  errorCode?: string | null
  content?: Record<string, unknown> | null
  ttftMs?: number | null
  stepIndex?: number | null
}

export interface AgentObservationDetailResult {
  run: AgentObservationRun
  events: AgentObservationEvent[]
  contentIncluded: boolean
  truncated: boolean
}

export interface AgentSecurityTrendBucket {
  bucketStart: string
  totalRuns: number
  failedRuns: number
  guardBlocked: number
  guardWarned: number
  indirectInjections: number
  circuitBreakerTrips: number
  avgTtftMs?: number | null
  avgDurationMs?: number | null
}

export interface AgentIntentBreakdown {
  intent: string
  total: number
  highRisk: number
  mediumRisk: number
  blocked: number
}

export interface AgentSecurityEventItem {
  eventId: string
  occurredAt: string
  runId: string
  traceId?: string | null
  agentKey: string
  userId: string
  kind: string
  name: string
  status: string
  errorCode?: string | null
}

export interface AgentActiveAlert {
  code: string
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | string
  title: string
  detail: string
  observedValue: number
  threshold: number
}

export interface AgentSecurityPosture {
  windowHours: number
  bucketMinutes: number
  activeRunningRuns: number
  trends: AgentSecurityTrendBucket[]
  intents: AgentIntentBreakdown[]
  recentAlerts: AgentSecurityEventItem[]
  activeAlerts: AgentActiveAlert[]
}

export type SemanticGuardMode = 'OFF' | 'ADAPTIVE' | 'ALWAYS'

export interface AgentSecurityPolicy {
  enabled: boolean
  inputInjectionGuardEnabled: boolean
  blockOnHighRiskInjection: boolean
  semanticIntentGuardEnabled: boolean
  semanticMode: SemanticGuardMode
  semanticBlockOnHighRisk: boolean
  semanticDowngradeMediumToReadOnly: boolean
  intentToolPruningEnabled: boolean
  semanticTimeoutMs: number
  indirectInjectionGuardEnabled: boolean
  blockIndirectInjectionOutput: boolean
  toolArgumentGuardEnabled: boolean
  blockSecretExfiltrationInTools: boolean
  outputSecretRedactionEnabled: boolean
  outputPiiRedactionEnabled: boolean
  killSwitchEnabled: boolean
  killSwitchAgents: string[]
  blockedTools: string[]
  customBlockedPatterns: string[]
  toolMaxRepeatedCalls: number
  toolMaxConsecutiveFailures: number
  policyVersion: number
  updatedBy?: string | null
  updatedAt?: string | null
  redisSynced: boolean
}

export type AgentSecurityPolicyUpdatePayload = Omit<
  AgentSecurityPolicy,
  'policyVersion' | 'updatedBy' | 'updatedAt' | 'redisSynced'
>

const path = '/api/v1/tianxuan/agent-observations'

function queryString(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim() !== '') {
      query.set(key, String(value).trim())
    }
  }
  return query.size ? `?${query.toString()}` : ''
}

export const agentObservationApi = {
  async listRuns(
    filters: AgentObservationFilters,
    pageNo: number,
    pageSize: number,
    signal?: AbortSignal,
  ): Promise<AgentObservationPage> {
    const result = await tianxuanRequestJson<AgentObservationPage>(
      `${path}/runs${queryString({ ...filters, pageNo, pageSize })}`,
      { signal, cache: 'no-store' },
    )
    if (!result?.success || !Array.isArray(result.records) || !result.page) {
      throw new ApiError('Invalid Agent observation page', 502, 'INVALID_AGENT_OBSERVATION_PAGE')
    }
    return result
  },

  getSummary(filters: AgentObservationFilters, signal?: AbortSignal) {
    return tianxuanRequestJson<AgentObservationSummary>(
      `${path}/summary${queryString({ ...filters })}`,
      { signal, cache: 'no-store' },
    )
  },

  async getRun(runId: string, includeContent: boolean, signal?: AbortSignal): Promise<AgentObservationDetailResult> {
    const result = await tianxuanRequestJson<AgentObservationDetailResult>(
      `${path}/runs/${encodeURIComponent(runId)}?includeContent=${String(includeContent)}`,
      { signal, cache: 'no-store' },
    )
    if (result?.run?.runId !== runId || !Array.isArray(result.events)) {
      throw new ApiError('Invalid Agent observation detail', 502, 'INVALID_AGENT_OBSERVATION_DETAIL')
    }
    // The metadata cache must never retain content, even if an unexpected response includes it.
    if (!includeContent || result.contentIncluded !== true) {
      return {
        ...result,
        contentIncluded: false,
        events: result.events.map((event) => {
          const { content, ...metadata } = event
          void content
          return metadata
        }),
      }
    }
    return result
  },

  async submitFeedback(
    runId: string,
    payload: { rating: 'UP' | 'DOWN'; category?: string; comment?: string },
  ): Promise<void> {
    await tianxuanRequestJson<void>(`${path}/runs/${encodeURIComponent(runId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getPosture(windowHours = 24, agentKey?: string, signal?: AbortSignal): Promise<AgentSecurityPosture> {
    return tianxuanRequestJson<AgentSecurityPosture>(
      `${path}/posture${queryString({ windowHours, agentKey })}`,
      { signal, cache: 'no-store' },
    )
  },

  getSecurityPolicy(signal?: AbortSignal): Promise<AgentSecurityPolicy> {
    return tianxuanRequestJson<AgentSecurityPolicy>(`${path}/security-policy`, {
      signal,
      cache: 'no-store',
    })
  },

  updateSecurityPolicy(payload: AgentSecurityPolicyUpdatePayload): Promise<AgentSecurityPolicy> {
    return tianxuanRequestJson<AgentSecurityPolicy>(`${path}/security-policy`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
}
