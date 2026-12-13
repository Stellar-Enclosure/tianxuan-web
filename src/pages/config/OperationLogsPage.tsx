import { ReloadOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Input, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { tianshuConfigApi, type TianshuOperationLogSummary } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import { formatLocalTime } from '../../lib/format'

export function OperationLogsPage() {
  const { embedded } = useEmbeddedWorkbench()
  const { tenantId } = useAuth()
  const [actionCode, setActionCode] = useState('')
  const [actorId, setActorId] = useState('')
  const [outcome, setOutcome] = useState('')
  const [submitted, setSubmitted] = useState<Record<string, string | undefined>>({})

  const logsQuery = useQuery({
    queryKey: ['tianxuan', 'tianshu-operation-logs', tenantId, submitted],
    queryFn: ({ signal }) => tianshuConfigApi.pageOperationLogs(tenantId, submitted, signal),
  })

  const columns: ColumnsType<TianshuOperationLogSummary> = [
    {
      title: '发生时间',
      dataIndex: 'occurredAt',
      width: 175,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '动作编码',
      dataIndex: 'actionCode',
      width: 200,
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: '资源对象',
      render: (_, r) => [r.resourceType, r.resourceId].filter(Boolean).join(' / ') || '—',
    },
    {
      title: '作用域',
      render: (_, r) => [r.bizCode, r.env, r.appCode].filter(Boolean).join(' / ') || '—',
    },
    {
      title: '操作者',
      dataIndex: 'actorId',
      width: 160,
    },
    {
      title: '结果',
      dataIndex: 'outcome',
      width: 110,
      render: (v: string) => (
        <Tag color={v === 'SUCCESS' ? 'success' : 'error'}>{v}</Tag>
      ),
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="运行操作审计日志"
        filters={
          <Space wrap>
            <Input
              allowClear
              style={{ width: 190 }}
              placeholder="动作编码 (actionCode)"
              value={actionCode}
              onChange={(e) => setActionCode(e.target.value)}
            />
            <Input
              allowClear
              style={{ width: 180 }}
              placeholder="操作人 (actorId)"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            />
            <Select
              allowClear
              style={{ width: 140 }}
              placeholder="结果状态"
              value={outcome || undefined}
              onChange={(v) => setOutcome(v ?? '')}
              options={[
                { label: 'SUCCESS', value: 'SUCCESS' },
                { label: 'FAILURE', value: 'FAILURE' },
              ]}
            />
            <Button
              type="primary"
              onClick={() =>
                setSubmitted({
                  actionCode: actionCode.trim() || undefined,
                  actorId: actorId.trim() || undefined,
                  outcome: outcome || undefined,
                })
              }
            >
              查询
            </Button>
            <Button
              icon={<ReloadOutlined />}
              loading={logsQuery.isFetching}
              onClick={() => void logsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {logsQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="查询运行操作审计日志失败"
                description={logsQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey="eventId"
              loading={logsQuery.isLoading}
              columns={columns}
              dataSource={logsQuery.data?.records ?? []}
              pagination={{ pageSize: 20 }}
            />
          </>
        }
      />
    </div>
  )
}
