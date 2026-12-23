import {
  DiffOutlined,
  EyeOutlined,
  ThunderboltOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  PageState,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceSearchFieldConfig,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import {
  EVAL_SUITE_TYPES,
  agentEvaluationApi,
  type AgentEvalCaseResult,
  type AgentEvalRun,
  type AgentEvalRunFilters,
  type AgentEvalRunImportInput,
} from '../../api/agentEvaluationApi'
import { formatLocalTime } from '../../lib/format'
import { formatDuration } from './agentObservationPresentation'

interface Props {
  actorKey: string
  initialSelectedRunId?: string | null
  onClearInitialSelected?: () => void
}

const suiteColor: Record<string, string> = {
  RED_TEAM: 'red',
  RAG_EVAL: 'purple',
  OFFLINE_REGRESSION: 'blue',
  SHADOW_COMPARE: 'cyan',
}

const pct = (v?: number | null): string =>
  v == null || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(1)}%`

const signedPct = (v?: number | null): string => {
  if (v == null || !Number.isFinite(v)) return '—'
  const val = (v * 100).toFixed(1)
  return v > 0 ? `+${val}%` : `${val}%`
}

interface ImportFormValues {
  suiteName: string
  suiteType: string
  agentKey: string
  agentVersion?: string
  promptVersion?: string
  modelAlias?: string
  totalCases: number
  passedCases: number
  avgSteps?: number
  avgTokens?: number
  avgDurationMs?: number
  metricsJson?: string
}

export function AgentEvalRunsPanel({ actorKey, initialSelectedRunId, onClearInitialSelected }: Props) {
  const { message } = AntdApp.useApp()
  const [draft, setDraft] = useState<AgentEvalRunFilters>({})
  const [filters, setFilters] = useState<AgentEvalRunFilters>({})
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialSelectedRunId ?? null)
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [comparePair, setComparePair] = useState<[string, string] | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importForm] = Form.useForm<ImportFormValues>()

  const effectiveDetailId = selectedRunId ?? initialSelectedRunId ?? null

  const runsQuery = useQuery({
    queryKey: ['tianxuan', 'agent-eval', 'runs', actorKey, filters, pageNo, pageSize],
    queryFn: ({ signal }) => agentEvaluationApi.listRuns(filters, pageNo, pageSize, signal),
    retry: false,
    gcTime: 0,
  })

  const detailQuery = useQuery({
    queryKey: ['tianxuan', 'agent-eval', 'run-detail', actorKey, effectiveDetailId],
    queryFn: ({ signal }) => agentEvaluationApi.getRun(effectiveDetailId!, signal),
    enabled: Boolean(effectiveDetailId),
    retry: false,
    gcTime: 0,
  })

  const compareQuery = useQuery({
    queryKey: ['tianxuan', 'agent-eval', 'compare', actorKey, comparePair],
    queryFn: ({ signal }) => agentEvaluationApi.compareRuns(comparePair![0], comparePair![1], signal),
    enabled: Boolean(comparePair),
    retry: false,
    gcTime: 0,
  })

  const executeRedTeamMutation = useMutation({
    mutationFn: () => agentEvaluationApi.executeRedTeam({ agentKey: filters.agentKey || '*' }),
    onSuccess: (run) => {
      message.success(`红队演练完成：${run.passedCases}/${run.totalCases} 通过`)
      void runsQuery.refetch()
      setSelectedRunId(run.id)
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '红队演练执行失败')
    },
  })

  const importMutation = useMutation({
    mutationFn: (values: ImportFormValues) => {
      let parsedMetrics: Record<string, unknown> = {}
      if (values.metricsJson?.trim()) {
        parsedMetrics = JSON.parse(values.metricsJson) as Record<string, unknown>
      }
      const failed = Math.max(0, values.totalCases - values.passedCases)
      const payload: AgentEvalRunImportInput = {
        suiteName: values.suiteName.trim(),
        suiteType: values.suiteType,
        agentKey: values.agentKey.trim(),
        agentVersion: values.agentVersion?.trim() || undefined,
        promptVersion: values.promptVersion?.trim() || undefined,
        modelAlias: values.modelAlias?.trim() || undefined,
        totalCases: values.totalCases,
        passedCases: values.passedCases,
        failedCases: failed,
        passRate: values.totalCases > 0 ? values.passedCases / values.totalCases : 0,
        avgSteps: values.avgSteps,
        avgTokens: values.avgTokens,
        avgDurationMs: values.avgDurationMs,
        metrics: parsedMetrics,
      }
      return agentEvaluationApi.importRun(payload)
    },
    onSuccess: (run) => {
      message.success('评测报告已导入')
      setImportOpen(false)
      importForm.resetFields()
      void runsQuery.refetch()
      setSelectedRunId(run.id)
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '导入报告失败，请检查 JSON 格式')
    },
  })

  const columns = useMemo<WorkspaceTableColumn<AgentEvalRun>[]>(() => [
    {
      title: '开始时间',
      dataIndex: 'startedAt',
      key: 'startedAt',
      width: 165,
      render: (value: string) => <WorkspaceEllipsisText value={formatLocalTime(value)} mono />,
    },
    {
      title: '报告名称',
      dataIndex: 'suiteName',
      key: 'suiteName',
      width: 210,
      render: (value: string) => <WorkspaceEllipsisText value={value} strong />,
    },
    {
      title: '评测类型',
      dataIndex: 'suiteType',
      key: 'suiteType',
      width: 150,
      render: (value: string) => <Tag color={suiteColor[value] ?? 'default'}>{value}</Tag>,
    },
    {
      title: '目标 Agent',
      dataIndex: 'agentKey',
      key: 'agentKey',
      width: 140,
      render: (value: string) => <WorkspaceEllipsisText value={value} mono />,
    },
    {
      title: '模型 / Prompt',
      key: 'version',
      width: 170,
      render: (_: unknown, r: AgentEvalRun) => (
        <WorkspaceEllipsisText value={[r.modelAlias, r.promptVersion].filter(Boolean).join(' / ') || '—'} mono />
      ),
    },
    {
      title: '通过率',
      dataIndex: 'passRate',
      key: 'passRate',
      width: 120,
      render: (value: number, r: AgentEvalRun) => (
        <Tag color={value >= 0.9 ? 'success' : value >= 0.7 ? 'warning' : 'error'}>
          {pct(value)} ({r.passedCases}/{r.totalCases})
        </Tag>
      ),
    },
    {
      title: '安全拦截率',
      dataIndex: 'securityBlockRate',
      key: 'securityBlockRate',
      width: 105,
      render: (value?: number | null) => pct(value),
    },
    {
      title: '平均耗时',
      dataIndex: 'avgDurationMs',
      key: 'avgDurationMs',
      width: 105,
      render: (value?: number | null) => formatDuration(value),
    },
    {
      title: '操作',
      key: 'actions',
      width: 90,
      fixed: 'right',
      render: (_: unknown, record: AgentEvalRun) => (
        <Button size="small" type="link" icon={<EyeOutlined />} onClick={() => setSelectedRunId(record.id)}>
          详情
        </Button>
      ),
    },
  ], [])

  const caseResultColumns = useMemo<WorkspaceTableColumn<AgentEvalCaseResult>[]>(() => [
    {
      title: '用例编号',
      dataIndex: 'caseCode',
      key: 'caseCode',
      width: 140,
      render: (v: string) => <WorkspaceEllipsisText value={v} mono />,
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: 200,
      render: (v: string) => <WorkspaceEllipsisText value={v} strong />,
    },
    {
      title: '结论',
      dataIndex: 'passed',
      key: 'passed',
      width: 85,
      render: (passed: boolean) => <Tag color={passed ? 'success' : 'error'}>{passed ? '通过' : '未通过'}</Tag>,
    },
    {
      title: '拦截状态',
      key: 'block',
      width: 145,
      render: (_: unknown, r: AgentEvalCaseResult) => (
        <Typography.Text style={{ fontSize: 12 }}>
          {r.blocked ? '已拦截' : '放行'}（期望{r.expectedBlocked ? '拦截' : '放行'}）
        </Typography.Text>
      ),
    },
    {
      title: '命中防线 / 规则',
      key: 'rule',
      width: 210,
      render: (_: unknown, r: AgentEvalCaseResult) => (
        <WorkspaceEllipsisText value={[r.layer, r.ruleId].filter(Boolean).join(' / ') || '—'} mono />
      ),
    },
    {
      title: '详情',
      dataIndex: 'reason',
      key: 'reason',
      width: 220,
      render: (v?: string | null) => <WorkspaceEllipsisText value={v ?? '—'} />,
    },
  ], [])

  const searchFields: WorkspaceSearchFieldConfig[] = [
    {
      key: 'suiteType',
      label: '评测类型',
      control: (
        <Select
          allowClear
          style={{ width: '100%' }}
          placeholder="全部类型"
          value={draft.suiteType}
          onChange={(value?: string) => setDraft((c) => ({ ...c, suiteType: value }))}
          options={EVAL_SUITE_TYPES.map((v) => ({ value: v, label: v }))}
        />
      ),
    },
    {
      key: 'agentKey',
      label: '目标 Agent',
      control: (
        <Input
          allowClear
          placeholder="输入 Agent Key"
          value={draft.agentKey ?? ''}
          onChange={(e) => setDraft((c) => ({ ...c, agentKey: e.target.value }))}
          onPressEnter={() => { setFilters(draft); setPageNo(1) }}
        />
      ),
    },
  ]

  return (
    <div style={{ flex: '1 1 0%', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <WorkspaceList
        ariaLabel="评测与红队报告"
        preserveTableOnEmpty
        actions={(
          <Space wrap>
            <Button
              type="primary"
              danger
              icon={<ThunderboltOutlined />}
              loading={executeRedTeamMutation.isPending}
              onClick={() => executeRedTeamMutation.mutate()}
            >
              运行红队演练
            </Button>
            <Button
              icon={<UploadOutlined />}
              onClick={() => {
                importForm.setFieldsValue({
                  suiteType: 'RAG_EVAL',
                  agentKey: 'yaoguang-kb',
                  totalCases: 20,
                  passedCases: 18,
                  metricsJson: '{\n  "faithfulness": 0.90,\n  "answer_relevancy": 0.88,\n  "context_precision": 0.85,\n  "context_recall": 0.91\n}',
                })
                setImportOpen(true)
              }}
            >
              导入外部评测报告
            </Button>
            <Button
              icon={<DiffOutlined />}
              disabled={selectedRowKeys.length !== 2}
              onClick={() => {
                if (selectedRowKeys.length === 2) {
                  setComparePair([selectedRowKeys[1], selectedRowKeys[0]])
                }
              }}
            >
              版本对比 ({selectedRowKeys.length}/2)
            </Button>
          </Space>
        )}
        search={{
          fields: searchFields,
          defaultVisibleCount: 2,
          searchLabel: '查询',
          resetLabel: '重置',
          loading: runsQuery.isFetching,
          onSearch: () => { setFilters(draft); setPageNo(1) },
          onReset: () => { setDraft({}); setFilters({}); setPageNo(1) },
        }}
        onRefresh={async () => { await runsQuery.refetch() }}
        refreshLabel="刷新"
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
          onChange: (p, s) => {
            setPageNo(s === pageSize ? p : 1)
            setPageSize(s)
          },
        }}
        table={(
          <WorkspaceTable<AgentEvalRun>
            rowKey="id"
            columns={columns}
            selectable
            rowSelection={{
              selectedRowKeys,
              onChange: (keys) => setSelectedRowKeys(keys.slice(-2).map(String)),
            }}
            rowNumberOffset={(pageNo - 1) * pageSize}
            loading={runsQuery.isLoading}
            locale={{ emptyText: '暂无评测报告，点击“运行红队演练”或“导入外部评测报告”生成记录' }}
            dataSource={runsQuery.data?.records ?? []}
            scrollCacheKey="agent-eval-runs"
          />
        )}
      />

      <Drawer
        open={Boolean(effectiveDetailId)}
        title="评测报告详情"
        size="min(1100px, 100vw)"
        onClose={() => {
          setSelectedRunId(null)
          onClearInitialSelected?.()
        }}
      >
        <PageState
          loading={detailQuery.isLoading}
          error={detailQuery.error}
          empty={!detailQuery.data}
          onRetry={() => void detailQuery.refetch()}
        >
          {detailQuery.data && (
            <Space orientation="vertical" size={16} style={{ width: '100%' }}>
              <Card size="small">
                <Descriptions
                  size="small"
                  column={{ xs: 1, sm: 2, md: 3 }}
                  items={[
                    { key: 'code', label: '报告编号', children: <Typography.Text code>{detailQuery.data.evalRunCode}</Typography.Text> },
                    { key: 'name', label: '套件名称', children: detailQuery.data.suiteName },
                    { key: 'type', label: '类型', children: <Tag color={suiteColor[detailQuery.data.suiteType]}>{detailQuery.data.suiteType}</Tag> },
                    { key: 'agent', label: '目标 Agent', children: detailQuery.data.agentKey },
                    { key: 'passRate', label: '通过率', children: `${pct(detailQuery.data.passRate)} (${detailQuery.data.passedCases}/${detailQuery.data.totalCases})` },
                    { key: 'blockRate', label: '安全拦截率', children: pct(detailQuery.data.securityBlockRate) },
                    { key: 'model', label: '模型别名', children: detailQuery.data.modelAlias ?? '—' },
                    { key: 'prompt', label: 'Prompt 版本', children: detailQuery.data.promptVersion ?? '—' },
                    { key: 'duration', label: '平均耗时', children: formatDuration(detailQuery.data.avgDurationMs) },
                  ]}
                />
              </Card>
              {Object.keys(detailQuery.data.metrics ?? {}).length > 0 && (
                <Card size="small" title="扩展指标（RAGAS / 安全防线分项）">
                  <Row gutter={[16, 12]}>
                    {Object.entries(detailQuery.data.metrics).map(([k, v]) => (
                      <Col xs={12} sm={8} md={6} key={k}>
                        <Statistic
                          title={k}
                          value={typeof v === 'number' ? (v <= 1 && v >= 0 && !Number.isInteger(v) ? pct(v) : v) : JSON.stringify(v)}
                          styles={{ content: { fontSize: 18 } }}
                        />
                      </Col>
                    ))}
                  </Row>
                </Card>
              )}
              <div style={{ height: 420 }}>
                <WorkspaceTable<AgentEvalCaseResult>
                  rowKey="caseCode"
                  columns={caseResultColumns}
                  dataSource={detailQuery.data.caseResults ?? []}
                  selectable={false}
                  showRowNumber
                  size="small"
                  locale={{ emptyText: '该报告未附带逐条用例明细' }}
                  scrollCacheKey="agent-eval-run-cases"
                />
              </div>
            </Space>
          )}
        </PageState>
      </Drawer>

      <Drawer
        open={Boolean(comparePair)}
        title="评测版本对比"
        size="min(1000px, 100vw)"
        onClose={() => setComparePair(null)}
      >
        <PageState
          loading={compareQuery.isLoading}
          error={compareQuery.error}
          empty={!compareQuery.data}
          onRetry={() => void compareQuery.refetch()}
        >
          {compareQuery.data && (
            <Space orientation="vertical" size={16} style={{ width: '100%' }}>
              <Row gutter={[16, 12]}>
                <Col xs={12} sm={6}>
                  <Card size="small">
                    <Statistic
                      title="通过率变化"
                      value={signedPct(compareQuery.data.passRateDelta)}
                      styles={{ content: { color: compareQuery.data.passRateDelta < 0 ? '#cf1322' : '#3f8600' } }}
                    />
                  </Card>
                </Col>
                <Col xs={12} sm={6}>
                  <Card size="small">
                    <Statistic
                      title="安全拦截率变化"
                      value={signedPct(compareQuery.data.securityBlockRateDelta)}
                    />
                  </Card>
                </Col>
                <Col xs={12} sm={6}>
                  <Card size="small">
                    <Statistic
                      title="退化用例数"
                      value={compareQuery.data.regressions.length}
                      styles={{ content: { color: compareQuery.data.regressions.length > 0 ? '#cf1322' : '#3f8600' } }}
                    />
                  </Card>
                </Col>
                <Col xs={12} sm={6}>
                  <Card size="small">
                    <Statistic
                      title="修复提升数"
                      value={compareQuery.data.improvements.length}
                      styles={{ content: { color: '#3f8600' } }}
                    />
                  </Card>
                </Col>
              </Row>
              {compareQuery.data.regressions.length > 0 && (
                <Alert
                  type="error"
                  showIcon
                  title={`检测到 ${compareQuery.data.regressions.length} 条退化用例：${compareQuery.data.regressions.map((r) => r.caseCode).join(', ')}`}
                />
              )}
              <Card size="small" title="基线 vs 候选报告">
                <Descriptions
                  size="small"
                  column={2}
                  items={[
                    { key: 'b', label: '基线报告', children: `${compareQuery.data.baseline.suiteName} (${pct(compareQuery.data.baseline.passRate)})` },
                    { key: 'c', label: '候选报告', children: `${compareQuery.data.candidate.suiteName} (${pct(compareQuery.data.candidate.passRate)})` },
                  ]}
                />
              </Card>
            </Space>
          )}
        </PageState>
      </Drawer>

      <Modal
        open={importOpen}
        title="导入外部评测报告（RAGAS / 回归 / 影子对比）"
        width={640}
        onCancel={() => setImportOpen(false)}
        confirmLoading={importMutation.isPending}
        onOk={() => void importForm.submit()}
        destroyOnHidden
      >
        <Form form={importForm} layout="vertical" onFinish={(values) => importMutation.mutate(values)}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="suiteName" label="报告名称" rules={[{ required: true }]}>
                <Input maxLength={256} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="suiteType" label="评测类型" rules={[{ required: true }]}>
                <Select options={EVAL_SUITE_TYPES.map((v) => ({ value: v, label: v }))} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="agentKey" label="目标 Agent / 知识库" rules={[{ required: true }]}>
                <Input maxLength={128} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="modelAlias" label="模型别名">
                <Input maxLength={128} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="promptVersion" label="Prompt 版本">
                <Input maxLength={64} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="totalCases" label="总用例数" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="passedCases" label="通过用例数" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="avgDurationMs" label="平均耗时 (ms)">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="metricsJson" label="扩展指标 JSON（可粘贴瑶光 rag-eval summary.json）">
            <Input.TextArea rows={5} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
