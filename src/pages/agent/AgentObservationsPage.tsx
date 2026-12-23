import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceSearchFieldConfig,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Input, Select, Tabs, Tag, type DatePickerProps } from 'antd'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  OBSERVATION_KINDS,
  OBSERVATION_STATUSES,
  agentObservationApi,
  type AgentObservationFilters,
  type AgentObservationRun,
} from '../../api/agentObservationApi'
import { useAuth } from '../../auth/AuthContext'
import {
  useAgentObservationI18n,
  type ObservationMessageKey,
} from '../../i18n/agentObservationMessages'
import { formatLocalTime } from '../../lib/format'
import { AgentEvalCasesPanel } from './AgentEvalCasesPanel'
import { AgentEvalRunsPanel } from './AgentEvalRunsPanel'
import { AgentObservationDetail } from './AgentObservationDetail'
import { AgentObservationOverview } from './AgentObservationOverview'
import { AgentSecurityPolicyPanel } from './AgentSecurityPolicyPanel'
import { AgentSecurityPosturePanel } from './AgentSecurityPosturePanel'
import {
  formatCost,
  formatCount,
  formatDuration,
  kindLabel,
  sourceLabel,
  statusColor,
  statusLabel,
} from './agentObservationPresentation'

type DateValue = Exclude<NonNullable<DatePickerProps['value']>, readonly unknown[]>
type TextFilter = Exclude<keyof AgentObservationFilters, 'from' | 'to' | 'status' | 'kind'>

const baseStyle = {
  flex: '1 1 0%',
  minHeight: 0,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column' as const,
}

const SEARCH_FIELD_MAX_LENGTH: Record<TextFilter, number> = {
  userId: 256,
  agentKey: 128,
  sessionId: 160,
  runId: 128,
  traceId: 128,
  model: 256,
  toolName: 256,
}

export function AgentObservationsPage() {
  const { tenantId, tenantCode, username, canReadAgentObservationContent, canAccessK8s } = useAuth()
  const actorKey = JSON.stringify([tenantId, tenantCode, username])
  return (
    <AgentObservationsWorkspace
      key={actorKey}
      actorKey={actorKey}
      canReadContent={canReadAgentObservationContent}
      canAccessLogs={canAccessK8s}
    />
  )
}

function AgentObservationsWorkspace({ actorKey, canReadContent, canAccessLogs }: {
  actorKey: string
  canReadContent: boolean
  canAccessLogs: boolean
}) {
  const { t, locale } = useAgentObservationI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const runId = searchParams.get('runId')
  const [activeTab, setActiveTab] = useState<'runs' | 'posture' | 'policy' | 'cases' | 'reports'>('runs')
  const [selectedEvalRunId, setSelectedEvalRunId] = useState<string | null>(null)
  const [draft, setDraft] = useState<AgentObservationFilters>({})
  const [draftFrom, setDraftFrom] = useState<DateValue | null>(null)
  const [draftTo, setDraftTo] = useState<DateValue | null>(null)
  const [invalidRange, setInvalidRange] = useState(false)
  const [filters, setFilters] = useState<AgentObservationFilters>({})
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)

  const runsQuery = useQuery({
    queryKey: ['tianxuan', 'agent-observation', 'runs', actorKey, filters, pageNo, pageSize],
    queryFn: ({ signal }) => agentObservationApi.listRuns(filters, pageNo, pageSize, signal),
    retry: false,
    gcTime: 0,
  })
  const summaryQuery = useQuery({
    queryKey: ['tianxuan', 'agent-observation', 'summary', actorKey, filters],
    queryFn: ({ signal }) => agentObservationApi.getSummary(filters, signal),
    retry: false,
    gcTime: 0,
  })

  const selectRun = (value: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('runId', value)
    else next.delete('runId')
    setSearchParams(next, { replace: true })
  }

  const columns = useMemo<WorkspaceTableColumn<AgentObservationRun>[]>(() => {
    const standard: WorkspaceTableColumn<AgentObservationRun>[] = [
      {
        title: t('startTime'),
        dataIndex: 'startedAt',
        key: 'startedAt',
        width: 175,
        render: (value: string) => <WorkspaceEllipsisText value={formatLocalTime(value)} mono />,
      },
      {
        title: t('agentKey'),
        dataIndex: 'agentKey',
        key: 'agentKey',
        width: 180,
        render: (_, run) => (
          <WorkspaceEllipsisText
            strong
            value={run.agentVersion != null ? `${run.agentKey} @ ${run.agentVersion}` : run.agentKey}
          />
        ),
      },
      {
        title: t('status'),
        dataIndex: 'status',
        key: 'status',
        width: 108,
        render: (status: string) => (
          <Tag color={statusColor(status)} style={{ margin: 0 }}>{statusLabel(status, t)}</Tag>
        ),
      },
      { title: t('runId'), dataIndex: 'runId', key: 'runId', width: 156, mono: true },
      { title: t('sessionId'), dataIndex: 'sessionId', key: 'sessionId', width: 156, mono: true },
      { title: t('userId'), dataIndex: 'userId', key: 'userId', width: 128, mono: true },
      {
        title: t('source'),
        dataIndex: 'source',
        key: 'source',
        width: 114,
        render: (source: string) => sourceLabel(source, t),
      },
      { title: t('model'), dataIndex: 'model', key: 'model', width: 150 },
      {
        title: t('modelCalls'), dataIndex: 'modelCalls', key: 'modelCalls',
        width: 102, align: 'right',
        render: (value: number) => formatCount(value, locale),
      },
      {
        title: t('toolCalls'), dataIndex: 'toolCalls', key: 'toolCalls',
        width: 102, align: 'right',
        render: (value: number) => formatCount(value, locale),
      },
      {
        title: t('sandboxCalls'), dataIndex: 'sandboxCalls', key: 'sandboxCalls',
        width: 102, align: 'right',
        render: (value: number) => formatCount(value, locale),
      },
      {
        title: t('failedCalls'), dataIndex: 'failedCalls', key: 'failedCalls',
        width: 102, align: 'right',
        render: (value: number) => value > 0 ? <Tag color="error" style={{ margin: 0 }}>{formatCount(value, locale)}</Tag> : formatCount(value, locale),
      },
      {
        title: t('tokens'), dataIndex: 'totalTokens', key: 'totalTokens',
        width: 115, align: 'right',
        render: (value: number) => formatCount(value, locale),
      },
      {
        title: t('cost'), dataIndex: 'costUsd', key: 'costUsd',
        width: 115, align: 'right',
        render: (value?: number | null) => formatCost(value, locale),
      },
      {
        title: t('duration'), dataIndex: 'durationMs', key: 'durationMs',
        width: 105, align: 'right',
        render: (value?: number | null) => formatDuration(value),
      },
    ]
    // Keep operational signals visible first; longer correlation identifiers remain available on scroll.
    const order = [
      'startedAt', 'agentKey', 'status', 'userId', 'model', 'toolCalls',
      'totalTokens', 'durationMs', 'sandboxCalls', 'failedCalls', 'modelCalls',
      'sessionId', 'runId', 'source', 'costUsd',
    ]
    // The server filters and paginates the dataset. Avoid sorting just the current page.
    return standard
      .sort((left, right) => order.indexOf(String(left.key)) - order.indexOf(String(right.key)))
      .map((column) => ({ ...column, columnFilter: 'none', sortable: false }))
  }, [locale, t])

  const listColumns: WorkspaceTableColumn<AgentObservationRun>[] = [
    ...columns,
    {
      title: t('action'),
      key: 'action',
      width: 108,
      fixed: 'right',
      isAction: true,
      sortable: false,
      columnFilter: 'none',
      render: (_, row) => (
        <Button
          type="link"
          size="small"
          aria-label={`${t('detail')} ${row.runId}`}
          onClick={() => selectRun(row.runId)}
        >
          {t('detail')}
        </Button>
      ),
    },
  ]

  const textField = (field: TextFilter, messageKey: ObservationMessageKey = field) => ({
    key: field,
    label: t(messageKey),
    control: (
      <Input
        allowClear
        aria-label={t(messageKey)}
        value={draft[field] ?? ''}
        onChange={(event) => setDraft((current) => ({ ...current, [field]: event.target.value }))}
        maxLength={SEARCH_FIELD_MAX_LENGTH[field]}
      />
    ),
  })
  const searchFields: WorkspaceSearchFieldConfig[] = [
    textField('agentKey'),
    textField('sessionId'),
    {
      key: 'status',
      label: t('status'),
      control: (
        <Select
          allowClear
          aria-label={t('status')}
          style={{ width: '100%' }}
          value={draft.status}
          onChange={(value?: string) => setDraft((current) => ({ ...current, status: value }))}
          options={OBSERVATION_STATUSES.map((value) => ({ value, label: statusLabel(value, t) }))}
        />
      ),
    },
    textField('userId'),
    {
      key: 'from',
      label: t('startTime'),
      control: (
        <DatePicker<DateValue>
          aria-label={t('fromTime')}
          style={{ width: '100%' }}
          showTime
          value={draftFrom}
          onChange={(value) => {
            setDraftFrom(value)
            setInvalidRange(false)
          }}
          placeholder={t('fromTime')}
        />
      ),
    },
    {
      key: 'to',
      label: t('endTime'),
      control: (
        <DatePicker<DateValue>
          aria-label={t('toTime')}
          style={{ width: '100%' }}
          showTime
          value={draftTo}
          onChange={(value) => {
            setDraftTo(value)
            setInvalidRange(false)
          }}
          placeholder={t('toTime')}
        />
      ),
    },
    textField('runId'),
    textField('traceId'),
    textField('model'),
    textField('toolName'),
    {
      key: 'kind',
      label: t('kind'),
      control: (
        <Select
          allowClear
          aria-label={t('kind')}
          style={{ width: '100%' }}
          value={draft.kind}
          onChange={(value?: string) => setDraft((current) => ({ ...current, kind: value }))}
          options={OBSERVATION_KINDS.map((value) => ({ value, label: kindLabel(value, t) }))}
        />
      ),
    },
  ]

  function submitSearch() {
    const from = draftFrom?.toISOString()
    const to = draftTo?.toISOString()
    if (from && to && from >= to) {
      setInvalidRange(true)
      return
    }
    setInvalidRange(false)
    const cleaned = Object.fromEntries(
      Object.entries(draft).flatMap(([key, value]) => value?.trim() ? [[key, value.trim()]] : []),
    ) as AgentObservationFilters
    setFilters({ ...cleaned, from, to })
    setPageNo(1)
  }

  function resetSearch() {
    setDraft({})
    setDraftFrom(null)
    setDraftTo(null)
    setInvalidRange(false)
    setFilters({})
    setPageNo(1)
  }

  return (
    <section
      aria-label={t('title')}
      style={{ ...baseStyle, height: '100%', overflow: 'hidden', gap: 8 }}
    >
      <Tabs
        size="small"
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'runs' | 'posture' | 'policy' | 'cases' | 'reports')}
        style={{ flexShrink: 0 }}
        tabBarStyle={{ marginBottom: 4 }}
        items={[
          { key: 'runs', label: t('tabRuns') },
          { key: 'posture', label: t('tabLivePosture') },
          { key: 'policy', label: t('tabSecurityPolicy') },
          { key: 'cases', label: t('tabEvalCases') },
          { key: 'reports', label: t('tabEvalRuns') },
        ]}
      />
      {activeTab === 'runs' && (
        <div style={{ ...baseStyle, gap: 12 }}>
          <div style={{ flex: '0 0 auto', maxHeight: '46%', overflowY: 'auto' }}>
            <AgentObservationOverview
              summary={summaryQuery.data}
              loading={summaryQuery.isLoading}
              error={summaryQuery.error}
              onRetry={() => void summaryQuery.refetch()}
              locale={locale}
              t={t}
            />
          </div>
          {invalidRange && <Alert showIcon type="warning" title={t('invalidRange')} />}
          <div style={baseStyle}>
            <WorkspaceList
              ariaLabel={t('runs')}
              preserveTableOnEmpty
              search={{
                fields: searchFields,
                defaultVisibleCount: 4,
                hiddenActiveCount: searchFields.slice(4).filter((field) => (
                  field.key === 'from'
                    ? Boolean(draftFrom)
                    : field.key === 'to'
                      ? Boolean(draftTo)
                      : Boolean(draft[field.key as keyof AgentObservationFilters])
                )).length,
                searchLabel: t('search'),
                resetLabel: t('reset'),
                loading: runsQuery.isFetching,
                onSearch: submitSearch,
                onReset: resetSearch,
              }}
              onRefresh={async () => {
                await Promise.all([runsQuery.refetch(), summaryQuery.refetch()])
              }}
              refreshLabel={t('refresh')}
              pageState={{
                loading: runsQuery.isLoading,
                error: runsQuery.error ?? null,
                empty: false,
                onRetry: () => void runsQuery.refetch(),
              }}
              pagination={{
                mode: 'page',
                current: pageNo,
                pageSize,
                total: runsQuery.data?.page.total ?? 0,
                pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
                showSizeChanger: true,
                showQuickJumper: true,
                onChange: (nextPage, nextSize) => {
                  setPageNo(nextSize === pageSize ? nextPage : 1)
                  setPageSize(nextSize)
                },
              }}
              table={(
                <WorkspaceTable<AgentObservationRun>
                  rowKey="runId"
                  columns={listColumns}
                  selectable={false}
                  rowNumberOffset={(pageNo - 1) * pageSize}
                  loading={runsQuery.isLoading}
                  locale={{ emptyText: t('noRuns') }}
                  dataSource={runsQuery.data?.records ?? []}
                  scrollCacheKey="agent-observation-runs"
                />
              )}
            />
          </div>
        </div>
      )}
      {activeTab === 'posture' && (
        <AgentSecurityPosturePanel
          actorKey={actorKey}
          canAccessLogs={canAccessLogs}
          onSelectRun={(id) => selectRun(id)}
        />
      )}
      {activeTab === 'policy' && (
        <AgentSecurityPolicyPanel actorKey={actorKey} />
      )}
      {activeTab === 'cases' && (
        <AgentEvalCasesPanel
          actorKey={actorKey}
          onRedTeamCompleted={(evalRunId) => {
            setSelectedEvalRunId(evalRunId)
            setActiveTab('reports')
          }}
        />
      )}
      {activeTab === 'reports' && (
        <AgentEvalRunsPanel
          actorKey={actorKey}
          initialSelectedRunId={selectedEvalRunId}
          onClearInitialSelected={() => setSelectedEvalRunId(null)}
        />
      )}
      {runId && (
        <AgentObservationDetail
          key={JSON.stringify([actorKey, runId])}
          runId={runId}
          actorKey={actorKey}
          canReadContent={canReadContent}
          canAccessLogs={canAccessLogs}
          locale={locale}
          onClose={() => selectRun(null)}
          onPromoted={() => setActiveTab('cases')}
          t={t}
        />
      )}
    </section>
  )
}
