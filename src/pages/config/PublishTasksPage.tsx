import { ReloadOutlined, UndoOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Input, Select, Space, Table, Tag, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { tianshuConfigApi, type TianshuPublishTask } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  emptyTianshuScope,
  TianshuScopeFilter,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

export function PublishTasksPage() {
  const { embedded } = useEmbeddedWorkbench()
  const { tenantId } = useAuth()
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
  const [page, setPage] = useState({ pageNo: 1, pageSize: 10 })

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

  const columns: ColumnsType<TianshuPublishTask> = [
    {
      title: '发布单号 (changeId)',
      dataIndex: 'changeId',
      key: 'changeId',
      render: (v: string) => (
        <Typography.Text code copyable={{ text: v }}>
          {v}
        </Typography.Text>
      ),
    },
    {
      title: '目标作用域',
      key: 'scope',
      render: (_, r) => (
        <Typography.Text code>
          {r.bizCode} / {r.env} / {r.appCode}
        </Typography.Text>
      ),
    },
    {
      title: '目标版本',
      dataIndex: 'targetVersion',
      key: 'targetVersion',
      width: 95,
      render: (v: number) => <Tag color="blue">v{v}</Tag>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (s: string) => <Tag color={statusColor(s)}>{s}</Tag>,
    },
    {
      title: '回执统计 (成功/目标/失败)',
      key: 'counts',
      width: 175,
      render: (_, r) =>
        `${r.ackCount ?? 0} / ${r.targetCount ?? 0} (失败 ${(r.failedCount ?? 0) + (r.timeoutCount ?? 0)})`,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_, r) =>
        r.status === 'FAILED' || r.status === 'TIMEOUT' || r.status === 'PARTIAL_SUCCESS' ? (
          <Button
            size="small"
            icon={<UndoOutlined />}
            loading={retryMutation.isPending}
            onClick={() => retryMutation.mutate(r.changeId)}
          >
            重试
          </Button>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      {contextHolder}
      <WorkspaceList
        ariaLabel="配置发布任务"
        filters={
          <Space wrap>
            <TianshuScopeFilter
              value={draftScope}
              onChange={setDraftScope}
              includeNamespace={false}
            />
            <Select
              allowClear
              style={{ width: 140 }}
              placeholder="发布状态"
              value={draftStatus || undefined}
              onChange={(v) => setDraftStatus(v ?? '')}
              options={[
                { label: 'SUCCESS', value: 'SUCCESS' },
                { label: 'PUBLISHING', value: 'PUBLISHING' },
                { label: 'FAILED', value: 'FAILED' },
                { label: 'TIMEOUT', value: 'TIMEOUT' },
              ]}
            />
            <Input
              allowClear
              style={{ width: 190 }}
              placeholder="按 changeId 查询"
              value={draftChangeId}
              onChange={(e) => setDraftChangeId(e.target.value)}
            />
            <Button
              type="primary"
              onClick={() => {
                setSubmitted({
                  ...draftScope,
                  status: draftStatus,
                  changeId: draftChangeId.trim(),
                })
                setPage((p) => ({ ...p, pageNo: 1 }))
              }}
            >
              查询
            </Button>
            <Button
              icon={<ReloadOutlined />}
              loading={tasksQuery.isFetching}
              onClick={() => void tasksQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {tasksQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="加载配置发布任务失败"
                description={tasksQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey="changeId"
              loading={tasksQuery.isLoading}
              columns={columns}
              dataSource={tasksQuery.data?.records ?? []}
              scroll={{ x: 'max-content' }}
              pagination={false}
            />
          </>
        }
        pagination={{
          mode: 'page',
          current: tasksQuery.data?.page.pageNo ?? page.pageNo,
          pageSize: tasksQuery.data?.page.pageSize ?? page.pageSize,
          total: tasksQuery.data?.page.total ?? 0,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50],
          onChange: (pageNo, pageSize) => setPage({ pageNo, pageSize }),
        }}
      />
    </div>
  )
}
