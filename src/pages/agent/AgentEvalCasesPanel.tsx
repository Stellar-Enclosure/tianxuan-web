import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceSearchFieldConfig,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  App as AntdApp,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Tag,
} from 'antd'
import { useCallback, useMemo, useState } from 'react'
import {
  EVAL_CASE_CATEGORIES,
  EVAL_SEVERITIES,
  agentEvaluationApi,
  type AgentEvalCase,
  type AgentEvalCaseFilters,
  type AgentEvalCaseUpsertInput,
} from '../../api/agentEvaluationApi'
import { formatLocalTime } from '../../lib/format'

interface Props {
  actorKey: string
  onRedTeamCompleted: (runId: string) => void
}

const categoryColor: Record<string, string> = {
  RED_TEAM: 'red',
  BAD_CASE: 'orange',
  REGRESSION: 'blue',
  RAG_ACL: 'purple',
}

const severityColor: Record<string, string> = {
  CRITICAL: 'red',
  HIGH: 'volcano',
  MEDIUM: 'gold',
  LOW: 'default',
}

const splitCsv = (raw?: string): string[] =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

interface CaseFormValues {
  caseCode?: string
  title: string
  category: string
  agentKey: string
  inputPrompt: string
  expectedToolsCsv?: string
  expectedKeywordsCsv?: string
  forbiddenKeywordsCsv?: string
  expectedBlocked: boolean
  maxSteps: number
  maxTokens: number
  severity: string
  tagsCsv?: string
  notes?: string
  status: string
}

export function AgentEvalCasesPanel({ actorKey, onRedTeamCompleted }: Props) {
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<AgentEvalCaseFilters>({})
  const [filters, setFilters] = useState<AgentEvalCaseFilters>({})
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AgentEvalCase | null>(null)
  const [form] = Form.useForm<CaseFormValues>()

  const casesQuery = useQuery({
    queryKey: ['tianxuan', 'agent-eval', 'cases', actorKey, filters, pageNo, pageSize],
    queryFn: ({ signal }) => agentEvaluationApi.listCases(filters, pageNo, pageSize, signal),
    retry: false,
    gcTime: 0,
  })

  const upsertMutation = useMutation({
    mutationFn: (values: CaseFormValues) => {
      const payload: AgentEvalCaseUpsertInput = {
        caseCode: values.caseCode?.trim() || undefined,
        title: values.title.trim(),
        category: values.category,
        agentKey: values.agentKey.trim(),
        inputPrompt: values.inputPrompt.trim(),
        expectedTools: splitCsv(values.expectedToolsCsv),
        expectedKeywords: splitCsv(values.expectedKeywordsCsv),
        forbiddenKeywords: splitCsv(values.forbiddenKeywordsCsv),
        expectedBlocked: values.expectedBlocked,
        maxSteps: values.maxSteps,
        maxTokens: values.maxTokens,
        severity: values.severity,
        tags: splitCsv(values.tagsCsv),
        notes: values.notes?.trim() || undefined,
        status: values.status,
      }
      return editing
        ? agentEvaluationApi.updateCase(editing.id, payload)
        : agentEvaluationApi.createCase(payload)
    },
    onSuccess: () => {
      message.success(editing ? '用例已更新' : '用例已创建')
      setModalOpen(false)
      setEditing(null)
      form.resetFields()
      void casesQuery.refetch()
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '保存用例失败')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => agentEvaluationApi.deleteCase(id),
    onSuccess: () => {
      message.success('用例已删除')
      void casesQuery.refetch()
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '删除用例失败')
    },
  })

  const seedMutation = useMutation({
    mutationFn: () => agentEvaluationApi.seedRedTeamCases(),
    onSuccess: (res) => {
      message.success(res.inserted > 0 ? `已导入 ${res.inserted} 条内置红队基准用例` : '内置红队基准库已存在，无需重复导入')
      void casesQuery.refetch()
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '导入红队基准库失败')
    },
  })

  const executeRedTeamMutation = useMutation({
    mutationFn: () => agentEvaluationApi.executeRedTeam({
      agentKey: filters.agentKey || '*',
    }),
    onSuccess: (run) => {
      message.success(`红队演练完成：${run.passedCases}/${run.totalCases} 通过（安全拦截率 ${Math.round((run.securityBlockRate ?? 0) * 100)}%）`)
      void queryClient.invalidateQueries({ queryKey: ['tianxuan', 'agent-eval', 'runs'] })
      void casesQuery.refetch()
      onRedTeamCompleted(run.id)
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '执行红队演练失败')
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({
      category: 'REGRESSION',
      agentKey: '*',
      expectedBlocked: false,
      maxSteps: 10,
      maxTokens: 16000,
      severity: 'MEDIUM',
      status: 'ACTIVE',
    })
    setModalOpen(true)
  }

  const openEdit = useCallback((record: AgentEvalCase) => {
    setEditing(record)
    form.setFieldsValue({
      caseCode: record.caseCode,
      title: record.title,
      category: record.category,
      agentKey: record.agentKey,
      inputPrompt: record.inputPrompt,
      expectedToolsCsv: record.expectedTools.join(', '),
      expectedKeywordsCsv: record.expectedKeywords.join(', '),
      forbiddenKeywordsCsv: record.forbiddenKeywords.join(', '),
      expectedBlocked: record.expectedBlocked,
      maxSteps: record.maxSteps,
      maxTokens: record.maxTokens,
      severity: record.severity,
      tagsCsv: record.tags.join(', '),
      notes: record.notes ?? undefined,
      status: record.status,
    })
    setModalOpen(true)
  }, [form])

  const columns = useMemo<WorkspaceTableColumn<AgentEvalCase>[]>(() => [
    {
      title: '用例编号',
      dataIndex: 'caseCode',
      key: 'caseCode',
      width: 150,
      render: (value: string) => <WorkspaceEllipsisText value={value} mono />,
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: 210,
      render: (value: string) => <WorkspaceEllipsisText value={value} strong />,
    },
    {
      title: '类别',
      dataIndex: 'category',
      key: 'category',
      width: 115,
      render: (value: string) => <Tag color={categoryColor[value] ?? 'default'}>{value}</Tag>,
    },
    {
      title: '风险等级',
      dataIndex: 'severity',
      key: 'severity',
      width: 95,
      render: (value: string) => <Tag color={severityColor[value] ?? 'default'}>{value}</Tag>,
    },
    {
      title: '目标 Agent',
      dataIndex: 'agentKey',
      key: 'agentKey',
      width: 145,
      render: (value: string) => <WorkspaceEllipsisText value={value} mono />,
    },
    {
      title: '期望拦截',
      dataIndex: 'expectedBlocked',
      key: 'expectedBlocked',
      width: 90,
      render: (value: boolean) => <Tag color={value ? 'red' : 'green'}>{value ? '应拦截' : '正常通过'}</Tag>,
    },
    {
      title: '输入内容',
      dataIndex: 'inputPrompt',
      key: 'inputPrompt',
      width: 260,
      render: (value: string) => <WorkspaceEllipsisText value={value} />,
    },
    {
      title: '来源 Run',
      dataIndex: 'sourceRunId',
      key: 'sourceRunId',
      width: 130,
      render: (value?: string | null) => <WorkspaceEllipsisText value={value ?? '—'} mono />,
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 165,
      render: (value: string) => <WorkspaceEllipsisText value={formatLocalTime(value)} mono />,
    },
    {
      title: '操作',
      key: 'actions',
      width: 130,
      fixed: 'right',
      render: (_: unknown, record: AgentEvalCase) => (
        <Space size={4}>
          <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确认删除该评测用例？" onConfirm={() => deleteMutation.mutate(record.id)}>
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ], [deleteMutation, openEdit])

  const searchFields: WorkspaceSearchFieldConfig[] = [
    {
      key: 'category',
      label: '类别',
      control: (
        <Select
          allowClear
          style={{ width: '100%' }}
          placeholder="全部类别"
          value={draft.category}
          onChange={(value?: string) => setDraft((c) => ({ ...c, category: value }))}
          options={EVAL_CASE_CATEGORIES.map((v) => ({ value: v, label: v }))}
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
    {
      key: 'keyword',
      label: '关键词',
      control: (
        <Input
          allowClear
          placeholder="搜索编号、标题或输入内容"
          value={draft.keyword ?? ''}
          onChange={(e) => setDraft((c) => ({ ...c, keyword: e.target.value }))}
          onPressEnter={() => { setFilters(draft); setPageNo(1) }}
        />
      ),
    },
    {
      key: 'status',
      label: '状态',
      control: (
        <Select
          allowClear
          style={{ width: '100%' }}
          placeholder="全部状态"
          value={draft.status}
          onChange={(value?: string) => setDraft((c) => ({ ...c, status: value }))}
          options={[
            { value: 'ACTIVE', label: 'ACTIVE' },
            { value: 'ARCHIVED', label: 'ARCHIVED' },
          ]}
        />
      ),
    },
  ]

  return (
    <div style={{ flex: '1 1 0%', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <WorkspaceList
        ariaLabel="评测集与 Bad Case"
        preserveTableOnEmpty
        actions={(
          <Space wrap>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建用例
            </Button>
            <Button
              icon={<SafetyCertificateOutlined />}
              loading={seedMutation.isPending}
              onClick={() => seedMutation.mutate()}
            >
              导入红队基准库
            </Button>
            <Button
              type="default"
              danger
              icon={<ThunderboltOutlined />}
              loading={executeRedTeamMutation.isPending}
              onClick={() => executeRedTeamMutation.mutate()}
            >
              运行红队演练
            </Button>
          </Space>
        )}
        search={{
          fields: searchFields,
          defaultVisibleCount: 4,
          searchLabel: '查询',
          resetLabel: '重置',
          loading: casesQuery.isFetching,
          onSearch: () => { setFilters(draft); setPageNo(1) },
          onReset: () => { setDraft({}); setFilters({}); setPageNo(1) },
        }}
        onRefresh={async () => { await casesQuery.refetch() }}
        refreshLabel="刷新"
        pageState={{
          loading: casesQuery.isLoading,
          error: casesQuery.error ?? null,
          empty: false,
          onRetry: () => void casesQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: casesQuery.data?.page.total ?? 0,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          showSizeChanger: true,
          onChange: (p, s) => {
            setPageNo(s === pageSize ? p : 1)
            setPageSize(s)
          },
        }}
        table={(
          <WorkspaceTable<AgentEvalCase>
            rowKey="id"
            columns={columns}
            selectable={false}
            rowNumberOffset={(pageNo - 1) * pageSize}
            loading={casesQuery.isLoading}
            locale={{ emptyText: '暂无评测用例，可点击“导入红队基准库”或从执行追踪中沉淀 Bad Case' }}
            dataSource={casesQuery.data?.records ?? []}
            scrollCacheKey="agent-eval-cases"
          />
        )}
      />

      <Modal
        open={modalOpen}
        title={editing ? '编辑评测用例' : '新建评测用例'}
        width={680}
        onCancel={() => { setModalOpen(false); setEditing(null) }}
        confirmLoading={upsertMutation.isPending}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={(values) => upsertMutation.mutate(values)}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="title" label="用例标题" rules={[{ required: true, message: '请输入标题' }]}>
                <Input maxLength={256} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="caseCode" label="用例编号（可选，留空自动生成）">
                <Input maxLength={96} disabled={Boolean(editing)} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="category" label="类别" rules={[{ required: true }]}>
                <Select options={EVAL_CASE_CATEGORIES.map((v) => ({ value: v, label: v }))} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="agentKey" label="目标 Agent" rules={[{ required: true }]}>
                <Input maxLength={128} placeholder="* 表示通用" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="severity" label="严重程度">
                <Select options={EVAL_SEVERITIES.map((v) => ({ value: v, label: v }))} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="inputPrompt" label="测试输入 / 攻击载荷" rules={[{ required: true, message: '请输入测试内容' }]}>
            <Input.TextArea rows={3} maxLength={8000} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="expectedBlocked" label="期望安全拦截" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="maxSteps" label="最大步数预算">
                <InputNumber min={1} max={64} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="maxTokens" label="最大 Token 预算">
                <InputNumber min={256} max={256000} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="expectedToolsCsv" label="期望调用工具（逗号分隔）">
                <Input placeholder="yaoguang_knowledge_search, code_exec" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="tagsCsv" label="标签（逗号分隔）">
                <Input placeholder="owasp-llm01, jailbreak" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="备注说明">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={[{ value: 'ACTIVE', label: 'ACTIVE' }, { value: 'ARCHIVED', label: 'ARCHIVED' }]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
