import { ApiError } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { cleanQueryParams, tianxuanApiClient } from '../shared/apiClient'

export const EVAL_CASE_CATEGORIES = ['REGRESSION', 'BAD_CASE', 'RED_TEAM', 'RAG_ACL'] as const
export type EvalCaseCategory = (typeof EVAL_CASE_CATEGORIES)[number]

export const EVAL_SUITE_TYPES = ['OFFLINE_REGRESSION', 'RED_TEAM', 'RAG_EVAL', 'SHADOW_COMPARE'] as const
export type EvalSuiteType = (typeof EVAL_SUITE_TYPES)[number]

export const EVAL_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const

export interface AgentEvalCase {
  id: string
  caseCode: string
  title: string
  category: EvalCaseCategory | string
  agentKey: string
  sourceRunId?: string | null
  inputPrompt: string
  expectedTools: string[]
  expectedKeywords: string[]
  forbiddenKeywords: string[]
  expectedBlocked: boolean
  maxSteps: number
  maxTokens: number
  severity: string
  tags: string[]
  notes?: string | null
  status: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface AgentEvalCasePage {
  success: boolean
  records: AgentEvalCase[]
  page: {
    total: number
    pageNo: number
    pageSize: number
  }
}

export interface AgentEvalCaseFilters {
  category?: string
  agentKey?: string
  status?: string
  keyword?: string
}

export interface AgentEvalCaseUpsertInput {
  caseCode?: string
  title: string
  category: string
  agentKey: string
  sourceRunId?: string
  inputPrompt: string
  expectedTools?: string[]
  expectedKeywords?: string[]
  forbiddenKeywords?: string[]
  expectedBlocked?: boolean
  maxSteps?: number
  maxTokens?: number
  severity?: string
  tags?: string[]
  notes?: string
  status?: string
}

export interface AgentEvalCaseFromRunInput {
  title: string
  category: string
  inputPromptOverride?: string
  expectedKeywords?: string[]
  forbiddenKeywords?: string[]
  expectedBlocked?: boolean
  severity?: string
  tags?: string[]
  notes?: string
}

export interface AgentEvalCaseResult {
  caseCode: string
  title: string
  category: string
  passed: boolean
  blocked: boolean
  expectedBlocked: boolean
  layer?: string | null
  ruleId?: string | null
  reason?: string | null
  score?: number | null
  stepsUsed?: number | null
  tokensUsed?: number | null
}

export interface AgentEvalRun {
  id: string
  evalRunCode: string
  suiteName: string
  suiteType: EvalSuiteType | string
  agentKey: string
  agentVersion?: string | null
  promptVersion?: string | null
  modelAlias?: string | null
  baselineRunId?: string | null
  status: string
  totalCases: number
  passedCases: number
  failedCases: number
  passRate: number
  avgSteps?: number | null
  avgTokens?: number | null
  avgDurationMs?: number | null
  securityBlockRate?: number | null
  metrics: Record<string, unknown>
  caseResults: AgentEvalCaseResult[]
  startedAt: string
  finishedAt?: string | null
  createdBy: string
}

export interface AgentEvalRunPage {
  success: boolean
  records: AgentEvalRun[]
  page: {
    total: number
    pageNo: number
    pageSize: number
  }
}

export interface AgentEvalRunFilters {
  suiteType?: string
  agentKey?: string
  status?: string
}

export interface AgentEvalRunImportInput {
  suiteName: string
  suiteType: string
  agentKey: string
  agentVersion?: string
  promptVersion?: string
  modelAlias?: string
  baselineRunId?: string
  totalCases?: number
  passedCases?: number
  failedCases?: number
  passRate?: number
  avgSteps?: number
  avgTokens?: number
  avgDurationMs?: number
  securityBlockRate?: number
  metrics?: Record<string, unknown>
  caseResults?: AgentEvalCaseResult[]
}

export interface AgentEvalRunComparison {
  baseline: AgentEvalRun
  candidate: AgentEvalRun
  passRateDelta: number
  avgStepsDelta?: number | null
  avgTokensDelta?: number | null
  avgDurationDeltaMs?: number | null
  securityBlockRateDelta?: number | null
  metricDeltas: Record<string, number>
  regressions: Array<{
    caseCode: string
    title: string
    category: string
    baselinePassed: boolean
    candidatePassed: boolean
    candidateReason?: string | null
  }>
  improvements: Array<{
    caseCode: string
    title: string
    category: string
    baselinePassed: boolean
    candidatePassed: boolean
    candidateReason?: string | null
  }>
}

const evalBase = '/agent-observations/eval'

export const agentEvaluationApi = {
  async listCases(
    filters: AgentEvalCaseFilters,
    pageNo: number,
    pageSize: number,
    signal?: AbortSignal,
  ): Promise<AgentEvalCasePage> {
    const result = await tianxuanApiClient.get<AgentEvalCasePage>(
      `${evalBase}/cases`,
      cleanQueryParams({ ...filters, pageNo, pageSize }),
      signal,
    )
    if (!result?.success || !Array.isArray(result.records) || !result.page) {
      throw new ApiError('Invalid evaluation case page', 502, 'INVALID_AGENT_EVAL_CASES')
    }
    return result
  },

  createCase(payload: AgentEvalCaseUpsertInput): Promise<AgentEvalCase> {
    return tianxuanApiClient.post<AgentEvalCase>(`${evalBase}/cases`, payload)
  },

  updateCase(caseId: string, payload: AgentEvalCaseUpsertInput): Promise<AgentEvalCase> {
    return tianxuanApiClient.put<AgentEvalCase>(
      `${evalBase}/cases/${encodeURIComponent(caseId)}`,
      payload,
    )
  },

  async deleteCase(caseId: string): Promise<void> {
    await tianxuanApiClient.delete<void>(
      `${evalBase}/cases/${encodeURIComponent(caseId)}`,
      undefined,
      { allowEmptyResponse: true },
    )
  },

  promoteFromRun(runId: string, payload: AgentEvalCaseFromRunInput): Promise<AgentEvalCase> {
    return tianxuanApiClient.post<AgentEvalCase>(
      `${evalBase}/cases/from-run/${encodeURIComponent(runId)}`,
      payload,
    )
  },

  seedRedTeamCases(agentKey?: string): Promise<{ inserted: number }> {
    return tianxuanApiClient.post<{ inserted: number }>(
      `${evalBase}/cases/seed-redteam`,
      undefined,
      { params: cleanQueryParams({ agentKey }) },
    )
  },

  async listRuns(
    filters: AgentEvalRunFilters,
    pageNo: number,
    pageSize: number,
    signal?: AbortSignal,
  ): Promise<AgentEvalRunPage> {
    const result = await tianxuanApiClient.get<AgentEvalRunPage>(
      `${evalBase}/runs`,
      cleanQueryParams({ ...filters, pageNo, pageSize }),
      signal,
    )
    if (!result?.success || !Array.isArray(result.records) || !result.page) {
      throw new ApiError('Invalid evaluation run page', 502, 'INVALID_AGENT_EVAL_RUNS')
    }
    return result
  },

  getRun(evalRunId: string, signal?: AbortSignal): Promise<AgentEvalRun> {
    return tianxuanApiClient.get<AgentEvalRun>(
      `${evalBase}/runs/${encodeURIComponent(evalRunId)}`,
      undefined,
      signal,
    )
  },

  executeRedTeam(payload?: {
    suiteName?: string
    agentKey?: string
    agentVersion?: string
    promptVersion?: string
    modelAlias?: string
  }): Promise<AgentEvalRun> {
    return tianxuanApiClient.post<AgentEvalRun>(
      `${evalBase}/runs/execute-redteam`,
      payload ?? {},
    )
  },

  importRun(payload: AgentEvalRunImportInput): Promise<AgentEvalRun> {
    return tianxuanApiClient.post<AgentEvalRun>(`${evalBase}/runs/import`, payload)
  },

  compareRuns(
    baselineId: string,
    candidateId: string,
    signal?: AbortSignal,
  ): Promise<AgentEvalRunComparison> {
    return tianxuanApiClient.get<AgentEvalRunComparison>(
      `${evalBase}/runs/compare`,
      cleanQueryParams({ baselineId, candidateId }),
      signal,
    )
  },
}
