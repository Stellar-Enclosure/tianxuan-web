import { ReloadOutlined, UndoOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input, Select, Space, Tag, Typography, message } from 'antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { tianshuConfigApi, type TianshuPublishTask } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  TianshuScopeErrorAlert,
  emptyTianshuScope,
  useTianshuScopeState,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

const PUBLISH_STATUS_OPTIONS = [
  { label: 'SUCCESS', value: 'SUCCESS' },
  { label: 'PUBLISHING', value: 'PUBLISHING' },
  { label: 'PENDING', value: 'PENDING' },
  { label: 'DISPATCHED', value: 'DISPATCHED' },
  { label: 'PARTIAL_SUCCESS', value: 'PARTIAL_SUCCESS' },
  { label: 'FAILED', value: 'FAILED' },
  { label: 'TIMEOUT', value: 'TIMEOUT' },
] as const

export function PublishTasksPage() {
  const { tenantId, allowsAction } = useAuth()
  const canPublish = allowsAction('tianxuan.page.config.items', 'tianxuan:config:publish')
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()

  const initialChangeId = searchParams.get('changeId') || ''
  const [draftScope, setDraftScope] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [draftStatus, setDraftStatus] = useState<string>('')
  const [draftChangeId, setDraftChangeId] = useState<string>(initialChangeId)

  const [submitted, setSubmitted] = useState({
    ...emptyTianshuScope,
    status: '',
    changeId: initialChangeId,
  })
  const [page, setPage] = useState({ pageNo: 1, pageSize: DEFAULT_WORKSPACE_PAGE_SIZE })

  const scopeState = useTianshuScopeState({
    value: draftScope,
    onChange: setDraftScope,
    includeNamespace: false,
  })

  const tasksQuery = useQuery({
    queryKey: ['tianxuan', 'tianshu-publish-tasks', tenantId, submitted, page],
    queryFn: ({ signal }) =>
      tianshuConfigApi.pagePublishTasks(
        tenantId,
        {
          bizCode: submitted.bizCode || undefined,
          env: submitted.env || undefined,
          appCode: submitted.appCode || undefined,
          status: submitted.status || undefined,
          changeId: submitted.changeId || undefined,
          pageNo: page.pageNo,
          pageSize: page.pageSize,
        },
        signal,
      ),
  })

  const retryMutation = useMutation({
    mutationFn: (changeId: string) => tianshuConfigApi.retryPublishTask(tenantId, changeId),
    onSuccess: async () => {
      messageApi.success('发布任务已触发重试')
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-publish-tasks'] })
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '重试发布任务失败')
    },
  })

  const statusColor = (s: string) => {
    if (s === 'SUCCESS') return 'success'
    if (s === 'FAILED' || s === 'TIMEOUT') return 'error'
    if (s === 'PENDING' || s === 'DISPATCHED' || s === 'PUBLISHING') return 'processing'
    return 'default'
  }

  const columns: WorkspaceTableColumn<TianshuPublishTask>[] = [
      {
        title: '发布单号 (changeId)',
        dataIndex: 'changeId',
        key: 'changeId',
        fieldType: 'text',
        width: 240,
        render: (v: string) => (
          <Typography.Text code copyable={{ text: v }}>
            {v}
          </Typography.Text>
        ),
      },
      {
        title: '目标作用域',
        key: 'scope',
        fieldType: 'text',
        width: 220,
        filterValue: (r) => `${r.bizCode} / ${r.env} / ${r.appCode}`,
        sortValue: (r) => `${r.bizCode}/${r.env}/${r.appCode}`,
        render: (_, r) => (
          <WorkspaceEllipsisText value={`${r.bizCode} / ${r.env} / ${r.appCode}`} code />
        ),
      },
      {
        title: '目标版本',
        dataIndex: 'targetVersion',
        key: 'targetVersion',
        fieldType: 'number',
        align: 'right',
        width: 100,
        render: (v: number) => (
          <Tag color="blue" style={{ margin: 0 }}>
            v{v}
          </Tag>
        ),
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        fieldType: 'enum',
        filterOptions: PUBLISH_STATUS_OPTIONS,
        width: 140,
        render: (s: string) => (
          <Tag color={statusColor(s)} style={{ margin: 0 }}>
            {s}
          </Tag>
        ),
      },
      {
        title: '回执统计 (成功/目标/失败)',
        key: 'counts',
        fieldType: 'number',
        align: 'right',
        width: 195,
        sortValue: (r) => r.ackCount ?? 0,
        filterValue: (r) => r.ackCount ?? 0,
        render: (_, r) => (
          <WorkspaceEllipsisText
            value={`${r.ackCount ?? 0} / ${r.targetCount ?? 0} (失败 ${(r.failedCount ?? 0) + (r.timeoutCount ?? 0)})`}
            mono
          />
        ),
      },
      {
        title: '创建时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        fieldType: 'datetime',
        width: 175,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 100,
        render: (_, r) =>
          r.status === 'FAILED' || r.status === 'TIMEOUT' || r.status === 'PARTIAL_SUCCESS' ? (
            <Button
              size="small"
              icon={<UndoOutlined />}
              disabled={!canPublish}
              loading={retryMutation.isPending}
              onClick={() => { if (canPublish) retryMutation.mutate(r.changeId) }}
            >
              重试
            </Button>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
  ]

  return (
    <div
      style={{
        flex: '1 1 0%',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {contextHolder}
      <TianshuScopeErrorAlert scopeState={scopeState} />
      <WorkspaceList
        ariaLabel="配置发布任务"
        preserveTableOnEmpty
        search={{
          fields: [
            ...scopeState.fields,
            {
              key: 'status',
              label: '发布状态',
              control: (
                <Select
                  aria-label="发布状态"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftStatus || undefined}
                  onChange={(v) => setDraftStatus(v ?? '')}
                  options={[...PUBLISH_STATUS_OPTIONS]}
                />
              ),
            },
            {
              key: 'changeId',
              label: '变更 ID',
              control: (
                <Input
                  aria-label="变更 ID"
                  allowClear
                  placeholder="请输入"
                  value={draftChangeId}
                  onChange={(e) => setDraftChangeId(e.target.value)}
                />
              ),
            },
          ],
          hiddenActiveCount: draftChangeId.trim() ? 1 : 0,
          loading: tasksQuery.isFetching,
          onSearch: () => {
            setSubmitted({
              ...draftScope,
              status: draftStatus,
              changeId: draftChangeId.trim(),
            })
            setPage((p) => ({ ...p, pageNo: 1 }))
          },
          onReset: () => {
            setDraftScope({ ...emptyTianshuScope })
            setDraftStatus('')
            setDraftChangeId('')
            setSubmitted({ ...emptyTianshuScope, status: '', changeId: '' })
            setPage((p) => ({ pageNo: 1, pageSize: p.pageSize }))
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={tasksQuery.isFetching}
              onClick={() => void tasksQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{
          loading: tasksQuery.isLoading,
          error: tasksQuery.error ?? null,
          empty: false,
          onRetry: () => void tasksQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: tasksQuery.data?.page.pageNo ?? page.pageNo,
          pageSize: tasksQuery.data?.page.pageSize ?? page.pageSize,
          total: tasksQuery.data?.page.total ?? 0,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (pageNo, pageSize) =>
            setPage((prev) => ({
              pageNo: pageSize !== prev.pageSize ? 1 : pageNo,
              pageSize,
            })),
        }}
        table={
          <WorkspaceTable<TianshuPublishTask>
            rowKey="changeId"
            loading={tasksQuery.isLoading}
            locale={{ emptyText: '暂无配置发布任务' }}
            columns={columns}
            dataSource={tasksQuery.data?.records ?? []}
          />
        }
      />
    </div>
  )
}
