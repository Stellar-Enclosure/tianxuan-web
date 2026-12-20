import {
  OBSERVATION_KINDS,
  OBSERVATION_STATUSES,
  type AgentObservationEvent,
} from '../../api/agentObservationApi'
import type { ObservationMessageKey, ObservationTranslate } from '../../i18n/agentObservationMessages'

const statusColors: Record<string, string> = {
  COMPLETED: 'success',
  SUCCEEDED: 'success',
  FAILED: 'error',
  REJECTED: 'error',
  TIMED_OUT: 'error',
  RUNNING: 'processing',
  WAITING: 'warning',
  SUSPENDED: 'warning',
  CANCELLED: 'default',
  UNKNOWN: 'default',
}

export const statusColor = (status: string): string => statusColors[status] ?? 'default'

export function statusLabel(status: string, t: ObservationTranslate): string {
  return OBSERVATION_STATUSES.some((value) => value === status)
    ? t(`status_${status}` as ObservationMessageKey)
    : status
}

export function kindLabel(kind: string, t: ObservationTranslate): string {
  return OBSERVATION_KINDS.some((value) => value === kind)
    ? t(`kind_${kind}` as ObservationMessageKey)
    : kind
}

export function phaseLabel(phase: string, t: ObservationTranslate): string {
  return ['START', 'END', 'POINT'].includes(phase) ? t(`phase_${phase}` as ObservationMessageKey) : phase
}

export function sourceLabel(source: string, t: ObservationTranslate): string {
  return ['CHAT', 'EXECUTE_SI', 'PROCESS', 'RUNTIME_V2'].includes(source)
    ? t(`source_${source}` as ObservationMessageKey)
    : source
}

export function formatDuration(ms?: number | null): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  if (ms < 1_000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1_000).toFixed(2)} s`
  return `${Math.floor(ms / 60_000)} min ${Math.round(ms % 60_000 / 1_000)} s`
}

export function formatCount(count: number | null | undefined, locale: string): string {
  return count == null || !Number.isFinite(count) ? '—' : count.toLocaleString(locale)
}

export function formatCost(cost: number | null | undefined, locale: string): string {
  if (cost == null || !Number.isFinite(cost)) return '—'
  return cost.toLocaleString(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })
}

export interface AgentTraceNode {
  key: string
  type: 'run' | 'call' | 'event'
  event: AgentObservationEvent
  order: number
  children: AgentTraceNode[]
}

export const eventNodeKey = (eventId: string): string => JSON.stringify(['event', eventId])
const runNodeKey = (runId: string): string => JSON.stringify(['run', runId])
const callNodeKey = (runId: string, callId: string): string => JSON.stringify(['call', runId, callId])

export function chronologicalEvents(events: readonly AgentObservationEvent[]): AgentObservationEvent[] {
  return [...events].sort((left, right) => {
    const timeDifference = Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
    if (Number.isFinite(timeDifference) && timeDifference !== 0) return timeDifference
    return left.runId.localeCompare(right.runId)
      || left.sequence - right.sequence
      || left.eventId.localeCompare(right.eventId)
  })
}

export function buildAgentTraceTree(events: readonly AgentObservationEvent[]): AgentTraceNode[] {
  const nodes = new Map<string, AgentTraceNode>()
  const parents = new Map<string, string>()

  // Every visible run and call yields a group node while preserving the actual event nodes.
  for (const [order, event] of chronologicalEvents(events).entries()) {
    const runKey = runNodeKey(event.runId)
    const run = nodes.get(runKey)
    if (!run) {
      nodes.set(runKey, { key: runKey, type: 'run', event, order, children: [] })
    } else if (event.kind === 'RUN' && event.phase === 'END') {
      run.event = event
    }

    let eventParent = runKey
    if (event.callId) {
      const callKey = callNodeKey(event.runId, event.callId)
      const call = nodes.get(callKey)
      if (!call) {
        nodes.set(callKey, { key: callKey, type: 'call', event, order, children: [] })
      } else if (event.phase === 'END') {
        call.event = event
      }
      const parentCall = event.parentCallId && event.parentCallId !== event.callId
        ? callNodeKey(event.runId, event.parentCallId)
        : runKey
      if (!parents.has(callKey) || parents.get(callKey) === runKey) {
        parents.set(callKey, parentCall)
      }
      eventParent = callKey
    }

    const eventKey = eventNodeKey(event.eventId)
    nodes.set(eventKey, { key: eventKey, type: 'event', event, order, children: [] })
    parents.set(eventKey, eventParent)

    if (event.parentRunId && event.parentRunId !== event.runId && !parents.has(runKey)) {
      parents.set(runKey, runNodeKey(event.parentRunId))
    }
  }

  // A parent might be absent due to permissions or the server's event limit.
  const roots: AgentTraceNode[] = []
  const canAttach = (key: string, parent: string): boolean => {
    const visited = new Set([key])
    let current: string | undefined = parent
    while (current) {
      if (visited.has(current)) return false
      visited.add(current)
      current = parents.get(current)
    }
    return nodes.has(parent)
  }

  for (const node of nodes.values()) {
    let parent = parents.get(node.key)
    if (parent && !nodes.has(parent) && node.type === 'call') {
      parent = runNodeKey(node.event.runId)
    }
    if (parent && canAttach(node.key, parent)) {
      nodes.get(parent)?.children.push(node)
    } else {
      roots.push(node)
    }
  }

  const sortByOrder = (left: AgentTraceNode, right: AgentTraceNode) => left.order - right.order
  for (const node of nodes.values()) node.children.sort(sortByOrder)
  return roots.sort(sortByOrder)
}
