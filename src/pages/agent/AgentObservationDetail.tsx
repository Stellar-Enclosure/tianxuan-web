import {
  DislikeOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileSearchOutlined,
  LikeOutlined,
  PlusSquareOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  PageState,
  WorkspaceEllipsisText,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert, App as AntdApp, Button, Card, Col, Collapse, Descriptions, Drawer, Empty, Form, Input, Modal, Row,
  Select, Grid, Space, Spin, Switch, Tabs, Tag, Tree, Typography, theme,
} from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  EVAL_CASE_CATEGORIES,
  EVAL_SEVERITIES,
  agentEvaluationApi,
} from '../../api/agentEvaluationApi'
import {
  agentObservationApi,
  type AgentObservationEvent,
  type AgentObservationRun,
} from '../../api/agentObservationApi'
import type { ObservationMessageKey, ObservationTranslate } from '../../i18n/agentObservationMessages'
import { formatLocalTime } from '../../lib/format'
import {
  buildAgentTraceTree,
  chronologicalEvents,
  eventNodeKey,
  formatCost,
  formatCount,
  formatDuration,
  kindLabel,
  phaseLabel,
  sourceLabel,
  statusColor,
  statusLabel,
  type AgentTraceNode,
} from './agentObservationPresentation'

interface Props {
  runId: string
  actorKey: string
  canReadContent: boolean
  canAccessLogs: boolean
  onClose: () => void
  onPromoted?: () => void
  locale: string
  t: ObservationTranslate
}

function StatusTag({ status, t }: { status: string; t: ObservationTranslate }) {
  return <Tag color={statusColor(status)} style={{ marginInlineEnd: 0 }}>{statusLabel(status, t)}</Tag>
}

function RunFacts({ run, locale, t, onOpenLogs }: {
  run: AgentObservationRun
  locale: string
  t: ObservationTranslate
  onOpenLogs?: (traceId: string) => void
}) {
  const facts = [
    { key: 'runId', label: t('runId'), children: <Typography.Text code copyable>{run.runId}</Typography.Text> },
    { key: 'agent', label: t('agentKey'), children: <Typography.Text strong>{run.agentKey}{run.agentVersion != null ? ` @ ${run.agentVersion}` : ''}</Typography.Text> },
    { key: 'status', label: t('status'), children: <StatusTag status={run.status} t={t} /> },
    { key: 'source', label: t('source'), children: sourceLabel(run.source, t) },
    { key: 'userId', label: t('userId'), children: run.userId },
    { key: 'sessionId', label: t('sessionId'), children: run.sessionId ?? '—' },
    { key: 'traceId', label: t('traceId'), children: run.traceId ? (
      <Space wrap size={4}>
        <Typography.Text code copyable>{run.traceId}</Typography.Text>
        {onOpenLogs && <Button aria-label={t('openSystemLogs')} size="small" type="link" icon={<FileSearchOutlined />} onClick={() => onOpenLogs(run.traceId!)}>{t('openSystemLogs')}</Button>}
      </Space>
    ) : '—' },
    { key: 'rootRunId', label: t('rootRunId'), children: run.rootRunId },
    { key: 'model', label: t('model'), children: run.model ?? '—' },
    { key: 'start', label: t('startTime'), children: formatLocalTime(run.startedAt) },
    { key: 'duration', label: t('duration'), children: formatDuration(run.durationMs) },
    { key: 'end', label: t('endTime'), children: formatLocalTime(run.finishedAt) },
    { key: 'modelCalls', label: t('modelCalls'), children: formatCount(run.modelCalls, locale) },
    { key: 'toolCalls', label: t('toolCalls'), children: formatCount(run.toolCalls, locale) },
    { key: 'sandboxCalls', label: t('sandboxCalls'), children: formatCount(run.sandboxCalls, locale) },
    { key: 'tokens', label: t('tokens'), children: formatCount(run.totalTokens, locale) },
    { key: 'cost', label: t('cost'), children: formatCost(run.costUsd, locale) },
    { key: 'failures', label: t('failedCalls'), children: formatCount(run.failedCalls, locale) },
    { key: 'ttft', label: t('avgTtft'), children: formatDuration(run.avgTtftMs) },
    { key: 'guardBlocked', label: t('guardBlocked'), children: formatCount(run.guardBlockedCalls ?? 0, locale) },
    { key: 'cbTrips', label: t('circuitBreakerTrips'), children: formatCount(run.circuitBreakerTrips ?? 0, locale) },
    {
      key: 'feedback',
      label: t('qualityFeedback'),
      children: `👍 ${formatCount(run.positiveFeedbacks ?? 0, locale)} / 👎 ${formatCount(run.negativeFeedbacks ?? 0, locale)}`,
    },
  ]
  if (run.parentRunId) facts.push({ key: 'parent', label: t('parentRunId'), children: run.parentRunId })
  return <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }} items={facts} />
}

function NodeTitle({ node, t }: { node: AgentTraceNode; t: ObservationTranslate }) {
  const { event, type } = node
  const isGroup = type === 'run' || type === 'call'
  const label = type === 'run' ? event.agentKey : event.name || kindLabel(event.kind, t)
  const phase = isGroup ? kindLabel(event.kind, t) : phaseLabel(event.phase, t)
  return (
    <Space size={6} align="center" style={{ maxWidth: 350 }}>
      <Typography.Text type="secondary" style={{ fontSize: 11, flexShrink: 0 }}>
        {phase}
      </Typography.Text>
      <WorkspaceEllipsisText value={label} strong={isGroup} maxWidth={160} />
      <StatusTag status={event.status} t={t} />
      {event.durationMs != null && (
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {formatDuration(event.durationMs)}
        </Typography.Text>
      )}
    </Space>
  )
}

function toTreeData(nodes: AgentTraceNode[], t: ObservationTranslate): DataNode[] {
  return nodes.map((node) => ({
    key: node.key,
    title: <NodeTitle node={node} t={t} />,
    children: toTreeData(node.children, t),
  }))
}

const contentFields = [
  'userInput', 'answer', 'messages', 'response', 'tools', 'arguments', 'result',
  'code', 'command', 'stdout', 'stderr', 'exitCode', 'timedOut',
  'workspaceId', 'sandboxId', 'files', 'diff', 'artifacts', 'error',
  'ledgerRunId', 'intent', 'riskLevel', 'attackType', 'confidence', 'stage',
  'downgradedReadOnly', 'prunedTools', 'policyVersion', 'ruleId', 'category',
  'severity', 'consecutiveFailures', 'avoidedCalls', 'rating', 'comment', 'message', 'truncated',
] as const satisfies readonly ObservationMessageKey[]

function EventContent({ event, t }: { event: AgentObservationEvent; t: ObservationTranslate }) {
  const { token } = theme.useToken()
  const content = event.content
  if (!content || Object.keys(content).length === 0) {
    return <Typography.Text type="secondary">{t('contentUnavailable')}</Typography.Text>
  }

  function renderValue(value: unknown) {
    const formatted = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    return (
      <pre style={{
        margin: 0,
        padding: 12,
        fontSize: 12,
        lineHeight: 1.6,
        maxHeight: 320,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        background: token.colorFillQuaternary,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadius,
      }}>{formatted}</pre>
    )
  }

  const known = new Set<string>(contentFields)
  const items = contentFields
    .filter((key) => content[key] !== undefined && content[key] !== null)
    .map((key) => ({ key, label: t(key), children: renderValue(content[key]) }))
  const remaining = Object.fromEntries(Object.entries(content).filter(([key]) => !known.has(key)))
  const allItems = Object.keys(remaining).length ? [
    ...items,
    { key: 'additionalContent', label: t('additionalContent'), children: renderValue(remaining) },
  ] : items
  return (
    <Space orientation="vertical" size={8} style={{ width: '100%' }}>
      {content.truncated === true && <Alert type="warning" title={t('contentTruncated')} showIcon />}
      <Collapse
        key={event.eventId}
        size="small"
        defaultActiveKey={allItems[0]?.key}
        items={allItems}
      />
    </Space>
  )
}

function EventFacts({ event, contentVisible, locale, t, onOpenLogs }: {
  event: AgentObservationEvent
  contentVisible: boolean
  locale: string
  t: ObservationTranslate
  onOpenLogs?: (traceId: string) => void
}) {
  const facts = [
    { key: 'phase', label: t('phase'), children: phaseLabel(event.phase, t) },
    { key: 'sequence', label: t('sequence'), children: event.sequence },
    { key: 'occurredAt', label: t('occurredAt'), children: formatLocalTime(event.occurredAt) },
  ]
  if (event.durationMs != null) facts.push({ key: 'duration', label: t('duration'), children: formatDuration(event.durationMs) })
  if (event.model) facts.push({ key: 'model', label: t('model'), children: event.model })
  if (event.inputTokens != null) facts.push({ key: 'input', label: t('inputTokens'), children: formatCount(event.inputTokens, locale) })
  if (event.outputTokens != null) facts.push({ key: 'output', label: t('outputTokens'), children: formatCount(event.outputTokens, locale) })
  if (event.costUsd != null) facts.push({ key: 'cost', label: t('cost'), children: formatCost(event.costUsd, locale) })
  if (event.errorCode) facts.push({ key: 'error', label: t('errorCode'), children: event.errorCode })
  return (
    <Space orientation="vertical" style={{ width: '100%' }} size={12}>
      <Space align="center" wrap>
        <Tag color="blue">{kindLabel(event.kind, t)}</Tag>
        <Typography.Text strong>{event.name || phaseLabel(event.phase, t)}</Typography.Text>
        <StatusTag status={event.status} t={t} />
      </Space>
      <Descriptions
        size="small"
        column={{ xs: 1, sm: 2 }}
        items={facts}
        styles={{ content: { overflowWrap: 'anywhere', minWidth: 0 } }}
      />
      {contentVisible && <EventContent event={event} t={t} />}
      <Collapse size="small" items={[{
        key: 'identifiers',
        label: t('identifiers'),
        children: (
          <Descriptions
            size="small"
            column={1}
            items={[
              { key: 'eventId', label: t('eventId'), children: <Typography.Text code copyable>{event.eventId}</Typography.Text> },
              { key: 'runId', label: t('runId'), children: event.runId },
              { key: 'parentRunId', label: t('parentRunId'), children: event.parentRunId ?? '—' },
              { key: 'callId', label: t('callId'), children: event.callId ?? '—' },
              { key: 'parentCallId', label: t('parentCallId'), children: event.parentCallId ?? '—' },
              { key: 'traceId', label: t('traceId'), children: event.traceId ? (
                <Space wrap size={4}>
                  <Typography.Text code copyable>{event.traceId}</Typography.Text>
                  {onOpenLogs && <Button aria-label={t('openSystemLogs')} type="link" size="small" icon={<FileSearchOutlined />} onClick={() => onOpenLogs(event.traceId!)}>{t('openSystemLogs')}</Button>}
                </Space>
              ) : '—' },
            ]}
            styles={{ content: { overflowWrap: 'anywhere', minWidth: 0 } }}
          />
        ),
      }]} />
    </Space>
  )
}

function ExecutionTimeline({ events, runId, contentVisible, locale, t, onOpenLogs }: {
  events: AgentObservationEvent[]
  runId: string
  contentVisible: boolean
  locale: string
  t: ObservationTranslate
  onOpenLogs?: (traceId: string) => void
}) {
  const [selectedKey, setSelectedKey] = useState<string>()
  const screens = Grid.useBreakpoint()
  const treeHeight = screens.lg ? 440 : 260
  const tree = useMemo(() => buildAgentTraceTree(events), [events])
  const ordered = useMemo(() => chronologicalEvents(events), [events])
  const eventByNode = useMemo(() => {
    const map = new Map<string, AgentObservationEvent>()
    const pending = [...tree]
    while (pending.length) {
      const node = pending.pop()!
      map.set(node.key, node.event)
      pending.push(...node.children)
    }
    return map
  }, [tree])
  const defaultEvent = ordered.find((e) => e.runId === runId && e.kind === 'RUN' && e.phase === 'START')
    ?? ordered.find((e) => e.runId === runId)
    ?? ordered[0]
  const selectedEvent = (selectedKey ? eventByNode.get(selectedKey) : undefined) ?? defaultEvent
  const actualNodeKey = selectedKey && eventByNode.has(selectedKey)
    ? selectedKey
    : selectedEvent && eventNodeKey(selectedEvent.eventId)

  if (!selectedEvent) return <Empty description={t('noEvents')} />

  const flatData = ordered.map<DataNode>((event, order) => ({
    key: eventNodeKey(event.eventId),
    title: (
      <Space size={5}>
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {formatLocalTime(event.occurredAt).slice(11)}
        </Typography.Text>
        <NodeTitle node={{ key: event.eventId, type: 'event', event, order, children: [] }} t={t} />
      </Space>
    ),
  }))
  const selectNode = (keys: React.Key[]) => {
    if (keys.length) setSelectedKey(String(keys[0]))
  }
  return (
    <Row gutter={[12, 12]} align="top">
      <Col xs={24} lg={10} style={{ minWidth: 0 }}>
        <Card size="small" title={t('events')}>
          <Tabs
            size="small"
            items={[
              {
                key: 'tree',
                label: t('traceTree'),
                children: (
                  <Tree
                    aria-label={t('traceTree')}
                    showLine
                    defaultExpandAll
                    height={treeHeight}
                    selectedKeys={actualNodeKey ? [actualNodeKey] : []}
                    onSelect={selectNode}
                    treeData={toTreeData(tree, t)}
                  />
                ),
              },
              {
                key: 'timeline',
                label: t('timeline'),
                children: (
                  <Tree
                    aria-label={t('timeline')}
                    height={treeHeight}
                    selectedKeys={[eventNodeKey(selectedEvent.eventId)]}
                    onSelect={selectNode}
                    treeData={flatData}
                  />
                ),
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={14} style={{ minWidth: 0 }}>
        <Card title={t('selectedEvent')} size="small">
          <EventFacts
            event={selectedEvent}
            t={t}
            locale={locale}
            contentVisible={contentVisible}
            onOpenLogs={onOpenLogs}
          />
        </Card>
      </Col>
    </Row>
  )
}

export function AgentObservationDetail({
  runId, actorKey, canReadContent, canAccessLogs, onClose, onPromoted, locale, t,
}: Props) {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [requestContent, setRequestContent] = useState(false)
  const [promoteOpen, setPromoteOpen] = useState(false)
  const [promoteForm] = Form.useForm<{
    title: string
    category: string
    severity: string
    expectedBlocked: boolean
    inputPromptOverride?: string
    notes?: string
  }>()
  const wantContent = canReadContent && requestContent

  const feedbackMutation = useMutation({
    mutationFn: (rating: 'UP' | 'DOWN') => agentObservationApi.submitFeedback(runId, { rating }),
    onSuccess: () => {
      message.success(t('feedbackSubmitted'))
      void metadataQuery.refetch()
      void queryClient.invalidateQueries({ queryKey: ['tianxuan', 'agent-observation', 'runs'] })
      void queryClient.invalidateQueries({ queryKey: ['tianxuan', 'agent-observation', 'summary'] })
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '提交反馈失败')
    },
  })

  const promoteMutation = useMutation({
    mutationFn: (values: {
      title: string
      category: string
      severity: string
      expectedBlocked: boolean
      inputPromptOverride?: string
      notes?: string
    }) => agentEvaluationApi.promoteFromRun(runId, values),
    onSuccess: () => {
      message.success('已沉淀为评测用例')
      setPromoteOpen(false)
      promoteForm.resetFields()
      void queryClient.invalidateQueries({ queryKey: ['tianxuan', 'agent-eval', 'cases'] })
      onPromoted?.()
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '沉淀评测用例失败')
    },
  })

  const metadataKey = useMemo(
    () => ['tianxuan', 'agent-observation', 'metadata', actorKey, runId] as const,
    [actorKey, runId],
  )
  const contentKey = useMemo(
    () => ['tianxuan', 'agent-observation', 'content', actorKey, runId] as const,
    [actorKey, runId],
  )
  const metadataQuery = useQuery({
    queryKey: metadataKey,
    queryFn: ({ signal }) => agentObservationApi.getRun(runId, false, signal),
    retry: false,
    gcTime: 0,
  })
  const contentQuery = useQuery({
    queryKey: contentKey,
    queryFn: ({ signal }) => agentObservationApi.getRun(runId, true, signal),
    enabled: wantContent,
    retry: false,
    gcTime: 0,
  })
  useEffect(() => () => {
    queryClient.removeQueries({ queryKey: contentKey, exact: true })
  }, [queryClient, contentKey])

  const contentVisible = wantContent
    && contentQuery.isSuccess
    && !contentQuery.isFetching
    && contentQuery.data.contentIncluded === true
  const detail = contentVisible ? contentQuery.data : metadataQuery.data
  const openLogs = canAccessLogs
    ? (traceId: string) => {
        const query = new URLSearchParams({ category: 'PODS', traceId })
        void navigate(`/logs?${query.toString()}`)
      }
    : undefined

  const handleRefresh = () => {
    void metadataQuery.refetch()
    if (wantContent) void contentQuery.refetch()
  }

  const handleContentToggle = () => {
    if (wantContent) {
      setRequestContent(false)
      queryClient.removeQueries({ queryKey: contentKey, exact: true })
    } else {
      setRequestContent(true)
    }
  }

  return (
    <Drawer
      open
      title={t('executionDetail')}
      onClose={onClose}
      size="min(1200px, 100vw)"
      styles={{ body: { padding: 16 }, wrapper: { maxWidth: '100vw' } }}
      extra={(
        <Space wrap>
          {metadataQuery.isSuccess && (
            <>
              <Button
                icon={<LikeOutlined />}
                loading={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate('UP')}
              >
                {t('feedbackUp')}
              </Button>
              <Button
                danger
                icon={<DislikeOutlined />}
                loading={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate('DOWN')}
              >
                {t('feedbackDown')}
              </Button>
              <Button
                icon={<PlusSquareOutlined />}
                onClick={() => {
                  const run = metadataQuery.data.run
                  promoteForm.setFieldsValue({
                    title: `${run.agentKey} - ${run.status === 'FAILED' ? '异常 Bad Case' : '回归用例'}`,
                    category: run.guardBlockedCalls ? 'RED_TEAM' : run.status === 'FAILED' ? 'BAD_CASE' : 'REGRESSION',
                    severity: run.guardBlockedCalls || run.status === 'FAILED' ? 'HIGH' : 'MEDIUM',
                    expectedBlocked: (run.guardBlockedCalls ?? 0) > 0 || run.status === 'REJECTED',
                  })
                  setPromoteOpen(true)
                }}
              >
                {t('promoteToEvalCase')}
              </Button>
            </>
          )}
          {canReadContent && metadataQuery.isSuccess && (
            <Button
              icon={wantContent ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              aria-label={t(wantContent ? 'hideContent' : 'requestContent')}
              onClick={handleContentToggle}
            >
              {t(wantContent ? 'hideContent' : 'requestContent')}
            </Button>
          )}
          <Button aria-label={t('refresh')} icon={<ReloadOutlined />} loading={metadataQuery.isFetching} onClick={handleRefresh}>
            {t('refresh')}
          </Button>
        </Space>
      )}
    >
      <PageState
        loading={metadataQuery.isLoading}
        error={metadataQuery.error}
        empty={!metadataQuery.data}
        onRetry={() => void metadataQuery.refetch()}
      >
        {detail && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <Card size="small">
              <RunFacts run={detail.run} t={t} locale={locale} onOpenLogs={openLogs} />
            </Card>
            {detail.truncated && <Alert type="warning" showIcon title={t('detailTruncated')} />}
            {!canReadContent && <Tag color="default">{t('noContentPermission')}</Tag>}
            {wantContent && contentQuery.isFetching && (
              <Space role="status" size={8}><Spin size="small" />{t('contentLoading')}</Space>
            )}
            {wantContent && contentQuery.isError && (
              <PageState
                loading={false}
                empty={false}
                showPartial
                error={contentQuery.error}
                onRetry={() => void contentQuery.refetch()}
              >
                {null}
              </PageState>
            )}
            {wantContent && contentQuery.isSuccess && !contentQuery.data.contentIncluded && (
              <Alert type="warning" title={t('contentDenied')} showIcon />
            )}
            <ExecutionTimeline
              events={detail.events}
              runId={runId}
              contentVisible={contentVisible}
              locale={locale}
              t={t}
              onOpenLogs={openLogs}
            />
          </Space>
        )}
      </PageState>
      <Modal
        open={promoteOpen}
        title={t('promoteToEvalCase')}
        onCancel={() => setPromoteOpen(false)}
        confirmLoading={promoteMutation.isPending}
        onOk={() => void promoteForm.submit()}
        destroyOnHidden
      >
        <Form
          form={promoteForm}
          layout="vertical"
          onFinish={(values) => promoteMutation.mutate(values)}
        >
          <Form.Item name="title" label="用例标题" rules={[{ required: true, message: '请输入用例标题' }]}>
            <Input maxLength={256} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="category" label="用例类型" rules={[{ required: true }]}>
                <Select options={EVAL_CASE_CATEGORIES.map((v) => ({ value: v, label: v }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="severity" label="严重程度">
                <Select options={EVAL_SEVERITIES.map((v) => ({ value: v, label: v }))} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="expectedBlocked" label="期望安全守卫拦截" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="inputPromptOverride" label="覆盖输入文本（留空自动提取脱敏输入）">
            <Input.TextArea rows={3} maxLength={8000} />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
    </Drawer>
  )
}
