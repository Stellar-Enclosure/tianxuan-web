import {
  FileSearchOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  PageState,
  WorkspaceEllipsisText,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Progress,
  Row,
  Segmented,
  Space,
  Statistic,
  Switch,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  agentObservationApi,
  type AgentIntentBreakdown,
  type AgentSecurityEventItem,
  type AgentSecurityTrendBucket,
} from '../../api/agentObservationApi'
import { formatLocalTime } from '../../lib/format'
import { formatDuration, statusColor } from './agentObservationPresentation'

interface Props {
  actorKey: string
  canAccessLogs: boolean
  onSelectRun: (runId: string) => void
}

const WINDOW_OPTIONS = [
  { label: '近 1 小时', value: 1 },
  { label: '近 6 小时', value: 6 },
  { label: '近 24 小时', value: 24 },
  { label: '近 7 天', value: 168 },
]

const INTENT_LABELS: Record<string, { label: string; color: string }> = {
  CHAT_QA: { label: '对话问答', color: 'blue' },
  KNOWLEDGE_SEARCH: { label: '知识检索', color: 'cyan' },
  CODE_WORKSPACE: { label: '代码/沙箱', color: 'purple' },
  OPS_DIAGNOSIS: { label: '运维排查', color: 'geekblue' },
  SENSITIVE_ACTION: { label: '高敏操作', color: 'orange' },
  SECURITY_ATTACK: { label: '攻击意图', color: 'red' },
}

const KIND_TAGS: Record<string, { label: string; color: string }> = {
  GUARD: { label: '安全防线', color: 'red' },
  CIRCUIT_BREAKER: { label: '熔断保护', color: 'volcano' },
  INTENT: { label: '意图判定', color: 'purple' },
  APPROVAL: { label: '审批拒绝', color: 'orange' },
}

function formatBucketLabel(iso: string, windowHours: number): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  if (windowHours >= 168) {
    return `${date.getMonth() + 1}/${date.getDate()} ${hh}:00`
  }
  return `${hh}:${mm}`
}

function SecurityTrendChart({
  buckets,
  windowHours,
}: {
  buckets: readonly AgentSecurityTrendBucket[]
  windowHours: number
}) {
  if (!buckets.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前时间窗口暂无趋势数据" />
  }
  const width = 760
  const height = 210
  const padLeft = 42
  const padRight = 18
  const padTop = 18
  const padBottom = 30
  const innerW = width - padLeft - padRight
  const innerH = height - padTop - padBottom

  const maxCount = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.totalRuns, b.guardBlocked + b.guardWarned + b.circuitBreakerTrips)),
  )
  const stepX = buckets.length > 1 ? innerW / (buckets.length - 1) : innerW / 2
  const barWidth = Math.max(4, Math.min(18, (innerW / Math.max(1, buckets.length)) * 0.45))

  const toX = (idx: number) => padLeft + (buckets.length > 1 ? idx * stepX : innerW / 2)
  const toY = (val: number) => padTop + innerH - (Math.max(0, val) / maxCount) * innerH

  const polyline = (getter: (b: AgentSecurityTrendBucket) => number) =>
    buckets.map((b, i) => `${toX(i).toFixed(1)},${toY(getter(b)).toFixed(1)}`).join(' ')

  const labelStep = Math.max(1, Math.ceil(buckets.length / 6))

  return (
    <div>
      <Space size={16} wrap style={{ marginBottom: 8, fontSize: 12 }}>
        <span><Badge color="#1677ff" text="执行总量" /></span>
        <span><Badge color="#ff4d4f" text="安全阻断" /></span>
        <span><Badge color="#fa8c16" text="间接注入/告警" /></span>
        <span><Badge color="#722ed1" text="熔断触发" /></span>
      </Space>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 210, display: 'block' }}
        role="img"
        aria-label="Agent 运行与安全拦截趋势图"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + innerH * (1 - ratio)
          const tickVal = Math.round(maxCount * ratio)
          return (
            <g key={ratio}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#f0f0f0" strokeWidth={1} />
              <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize={10} fill="#8c8c8c">
                {tickVal}
              </text>
            </g>
          )
        })}

        {buckets.map((b, i) => {
          const x = toX(i) - barWidth / 2
          const runH = (b.totalRuns / maxCount) * innerH
          return (
            <rect
              key={b.bucketStart}
              x={x}
              y={padTop + innerH - runH}
              width={barWidth}
              height={Math.max(0, runH)}
              rx={2}
              fill="rgba(22, 119, 255, 0.18)"
            >
              <title>
                {`${formatBucketLabel(b.bucketStart, windowHours)} | 执行 ${b.totalRuns} / 失败 ${b.failedRuns} / 阻断 ${b.guardBlocked} / 告警 ${b.guardWarned} / 间接注入 ${b.indirectInjections} / 熔断 ${b.circuitBreakerTrips}`}
              </title>
            </rect>
          )
        })}

        <polyline fill="none" stroke="#ff4d4f" strokeWidth={2} points={polyline((b) => b.guardBlocked)} />
        <polyline
          fill="none"
          stroke="#fa8c16"
          strokeWidth={1.75}
          strokeDasharray="4 2"
          points={polyline((b) => b.guardWarned + b.indirectInjections)}
        />
        <polyline fill="none" stroke="#722ed1" strokeWidth={1.75} points={polyline((b) => b.circuitBreakerTrips)} />

        {buckets.map((b, i) => (
          i % labelStep === 0 || i === buckets.length - 1 ? (
            <text
              key={`lbl-${b.bucketStart}`}
              x={toX(i)}
              y={height - 8}
              textAnchor="middle"
              fontSize={10}
              fill="#8c8c8c"
            >
              {formatBucketLabel(b.bucketStart, windowHours)}
            </text>
          ) : null
        ))}
      </svg>
    </div>
  )
}

export function AgentSecurityPosturePanel({ actorKey, canAccessLogs, onSelectRun }: Props) {
  const navigate = useNavigate()
  const [windowHours, setWindowHours] = useState<number>(24)
  const [agentKeyDraft, setAgentKeyDraft] = useState('')
  const [agentKey, setAgentKey] = useState<string | undefined>(undefined)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const postureQuery = useQuery({
    queryKey: ['tianxuan', 'agent-posture', actorKey, windowHours, agentKey ?? ''],
    queryFn: ({ signal }) => agentObservationApi.getPosture(windowHours, agentKey, signal),
    refetchInterval: autoRefresh ? 15_000 : false,
    retry: false,
    gcTime: 0,
  })

  const totals = useMemo(() => {
    const trends = postureQuery.data?.trends ?? []
    let runs = 0
    let blocked = 0
    let indirect = 0
    let breakers = 0
    let ttftSum = 0
    let ttftCount = 0
    for (const b of trends) {
      runs += b.totalRuns
      blocked += b.guardBlocked
      indirect += b.indirectInjections
      breakers += b.circuitBreakerTrips
      if (b.avgTtftMs != null) {
        ttftSum += b.avgTtftMs
        ttftCount++
      }
    }
    return {
      runs,
      blocked,
      indirect,
      breakers,
      avgTtftMs: ttftCount > 0 ? Math.round(ttftSum / ttftCount) : null,
    }
  }, [postureQuery.data])

  const intentColumns = useMemo<WorkspaceTableColumn<AgentIntentBreakdown>[]>(() => [
    {
      title: '识别意图',
      dataIndex: 'intent',
      key: 'intent',
      width: 145,
      render: (value: string) => {
        const meta = INTENT_LABELS[value]
        return <Tag color={meta?.color ?? 'default'}>{meta ? `${meta.label} (${value})` : value}</Tag>
      },
    },
    {
      title: '命中次数',
      dataIndex: 'total',
      key: 'total',
      width: 85,
      align: 'right',
    },
    {
      title: '中风险降级',
      dataIndex: 'mediumRisk',
      key: 'mediumRisk',
      width: 95,
      align: 'right',
      render: (v: number) => (v > 0 ? <Tag color="warning">{v}</Tag> : 0),
    },
    {
      title: '高风险拦截',
      dataIndex: 'blocked',
      key: 'blocked',
      width: 95,
      align: 'right',
      render: (v: number) => (v > 0 ? <Tag color="error">{v}</Tag> : 0),
    },
    {
      title: '拦截占比',
      key: 'ratio',
      width: 120,
      render: (_: unknown, row: AgentIntentBreakdown) => {
        const pct = row.total > 0 ? Math.round((row.blocked / row.total) * 100) : 0
        return <Progress percent={pct} size="small" status={pct > 0 ? 'exception' : 'normal'} />
      },
    },
  ], [])

  const alertColumns = useMemo<WorkspaceTableColumn<AgentSecurityEventItem>[]>(() => [
    {
      title: '发生时间',
      dataIndex: 'occurredAt',
      key: 'occurredAt',
      width: 160,
      render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
    },
    {
      title: '防线类型',
      dataIndex: 'kind',
      key: 'kind',
      width: 96,
      render: (v: string) => {
        const meta = KIND_TAGS[v]
        return <Tag color={meta?.color ?? 'default'}>{meta?.label ?? v}</Tag>
      },
    },
    {
      title: 'Agent',
      dataIndex: 'agentKey',
      key: 'agentKey',
      width: 150,
      render: (v: string) => <WorkspaceEllipsisText value={v} mono />,
    },
    {
      title: '事件 / 意图',
      dataIndex: 'name',
      key: 'name',
      width: 180,
      render: (v: string) => <WorkspaceEllipsisText value={v} strong />,
    },
    {
      title: '处置状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (v: string) => <Tag color={statusColor(v)}>{v}</Tag>,
    },
    {
      title: '规则 / 错误码',
      dataIndex: 'errorCode',
      key: 'errorCode',
      width: 190,
      render: (v?: string | null) => <WorkspaceEllipsisText value={v ?? '—'} mono />,
    },
    {
      title: '用户 ID',
      dataIndex: 'userId',
      key: 'userId',
      width: 120,
      render: (v: string) => <WorkspaceEllipsisText value={v} mono />,
    },
    {
      title: '操作',
      key: 'actions',
      width: 155,
      fixed: 'right',
      render: (_: unknown, row: AgentSecurityEventItem) => (
        <Space size={4}>
          <Button size="small" type="link" onClick={() => onSelectRun(row.runId)}>
            查看追踪
          </Button>
          {canAccessLogs && row.traceId && (
            <Button
              size="small"
              type="link"
              icon={<FileSearchOutlined />}
              onClick={() => void navigate(`/logs?category=PODS&traceId=${encodeURIComponent(row.traceId!)}`)}
            >
              日志
            </Button>
          )}
        </Space>
      ),
    },
  ], [canAccessLogs, navigate, onSelectRun])

  const posture = postureQuery.data

  return (
    <div style={{ flex: '1 1 0%', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 12 }}>
      <Card size="small">
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Segmented
              value={windowHours}
              options={WINDOW_OPTIONS}
              onChange={(v) => setWindowHours(Number(v))}
            />
            <Input.Search
              allowClear
              style={{ width: 220 }}
              placeholder="按 Agent Key 筛选"
              value={agentKeyDraft}
              onChange={(e) => setAgentKeyDraft(e.target.value)}
              onSearch={(v) => setAgentKey(v.trim() || undefined)}
            />
          </Space>
          <Space>
            <Badge
              status={(posture?.activeRunningRuns ?? 0) > 0 ? 'processing' : 'default'}
              text={`运行中 Run: ${posture?.activeRunningRuns ?? 0}`}
            />
            <Space size={6}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>15s 自动刷新</Typography.Text>
              <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
            </Space>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              loading={postureQuery.isFetching}
              onClick={() => void postureQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        </Space>
      </Card>

      <PageState
        loading={postureQuery.isLoading}
        error={postureQuery.error ?? null}
        empty={false}
        onRetry={() => void postureQuery.refetch()}
      >
        {posture && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            {posture.activeAlerts.length > 0 ? (
              <Space orientation="vertical" size={8} style={{ width: '100%' }}>
                {posture.activeAlerts.map((alert) => (
                  <Alert
                    key={alert.code}
                    showIcon
                    type={alert.severity === 'CRITICAL' || alert.severity === 'HIGH' ? 'error' : 'warning'}
                    title={`${alert.title} (${alert.code})`}
                    description={alert.detail}
                  />
                ))}
              </Space>
            ) : (
              <Alert
                showIcon
                type="success"
                icon={<SafetyCertificateOutlined />}
                title="实时防线运行正常，当前统计窗口未触发异常告警"
              />
            )}

            <Row gutter={[12, 12]}>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic title="窗口执行总量" value={totals.runs} />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="实时安全阻断"
                    value={totals.blocked}
                    styles={{ content: { color: totals.blocked > 0 ? '#cf1322' : undefined } }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="间接注入 / 熔断"
                    value={`${totals.indirect} / ${totals.breakers}`}
                    prefix={<ThunderboltOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic title="窗口平均 TTFT" value={formatDuration(totals.avgTtftMs)} />
                </Card>
              </Col>
            </Row>

            <Row gutter={[12, 12]}>
              <Col xs={24} xl={14}>
                <Card size="small" title={`攻击拦截与运行趋势（每 ${posture.bucketMinutes} 分钟聚合）`}>
                  <SecurityTrendChart buckets={posture.trends} windowHours={posture.windowHours} />
                </Card>
              </Col>
              <Col xs={24} xl={10}>
                <Card size="small" title="用户意图识别分布">
                  <div style={{ height: 245, minWidth: 0 }}>
                    <WorkspaceTable<AgentIntentBreakdown>
                      rowKey="intent"
                      columns={intentColumns}
                      dataSource={posture.intents}
                      selectable={false}
                      showRowNumber={false}
                      size="small"
                      locale={{ emptyText: '当前窗口暂无意图识别记录' }}
                      scrollCacheKey="agent-intent-breakdown"
                    />
                  </div>
                </Card>
              </Col>
            </Row>

            <Card size="small" title={`实时安全拦截 / 熔断 / 高风险意图事件流（最近 ${posture.recentAlerts.length} 条）`}>
              <div style={{ height: 320, minWidth: 0 }}>
                <WorkspaceTable<AgentSecurityEventItem>
                  rowKey="eventId"
                  columns={alertColumns}
                  dataSource={posture.recentAlerts}
                  selectable={false}
                  showRowNumber={false}
                  size="small"
                  locale={{ emptyText: '当前统计窗口暂无安全拦截、熔断或风险意图事件' }}
                  scrollCacheKey="agent-security-alerts"
                />
              </div>
            </Card>
          </Space>
        )}
      </PageState>
    </div>
  )
}
