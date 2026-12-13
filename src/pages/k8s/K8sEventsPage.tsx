import { ReloadOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { k8sApi, type K8sEventSnapshot } from '../../api/k8sApi'
import { formatLocalTime } from '../../lib/format'

export function K8sEventsPage() {
  const { embedded } = useEmbeddedWorkbench()
  const [namespace, setNamespace] = useState<string>('ALL')
  const [type, setType] = useState<string>('')
  const [involvedKind, setInvolvedKind] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const eventsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-events', namespace, type, involvedKind, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listEvents(
        {
          namespace,
          type: type || undefined,
          involvedKind: involvedKind || undefined,
          keyword: keyword.trim() || undefined,
        },
        signal,
      ),
  })

  const rows = eventsQuery.data ?? []
  const warnings = rows.filter((e) => e.type === 'Warning').length

  const columns: ColumnsType<K8sEventSnapshot> = [
    {
      title: '最近发生时间',
      dataIndex: 'lastTimestamp',
      key: 'lastTimestamp',
      width: 170,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '级别',
      dataIndex: 'type',
      key: 'type',
      width: 95,
      render: (t: string) => (
        <Tag color={t === 'Warning' ? 'error' : 'blue'}>{t}</Tag>
      ),
    },
    {
      title: '事件原因',
      dataIndex: 'reason',
      key: 'reason',
      width: 160,
      render: (r: string) => <Typography.Text strong>{r}</Typography.Text>,
    },
    {
      title: '涉及对象',
      key: 'object',
      width: 240,
      render: (_, e) => (
        <Space direction="vertical" size={0}>
          <Typography.Text code>
            {e.involvedKind}/{e.involvedName}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {e.namespace} {e.source ? `· ${e.source}` : ''}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '次数',
      dataIndex: 'count',
      key: 'count',
      width: 70,
    },
    {
      title: '详细消息',
      dataIndex: 'message',
      key: 'message',
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="Kubernetes 集群事件"
        filters={
          <Space wrap>
            <Select
              style={{ width: 170 }}
              value={namespace}
              onChange={setNamespace}
              options={[
                { label: '全部受管命名空间', value: 'ALL' },
                ...(nsQuery.data ?? ['ziwei-test', 'data-test']).map((ns) => ({
                  label: `命名空间: ${ns}`,
                  value: ns,
                })),
              ]}
            />
            <Select
              allowClear
              style={{ width: 140 }}
              placeholder="事件级别"
              value={type || undefined}
              onChange={(v) => setType(v ?? '')}
              options={[
                { label: 'Warning (告警)', value: 'Warning' },
                { label: 'Normal (常规)', value: 'Normal' },
              ]}
            />
            <Select
              allowClear
              style={{ width: 150 }}
              placeholder="资源类型"
              value={involvedKind || undefined}
              onChange={(v) => setInvolvedKind(v ?? '')}
              options={[
                { label: 'Pod', value: 'Pod' },
                { label: 'Deployment', value: 'Deployment' },
                { label: 'StatefulSet', value: 'StatefulSet' },
                { label: 'ReplicaSet', value: 'ReplicaSet' },
                { label: 'Job', value: 'Job' },
                { label: 'CronJob', value: 'CronJob' },
              ]}
            />
            <Input.Search
              allowClear
              style={{ width: 250 }}
              placeholder="搜索原因 / 对象名 / 消息关键字..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={eventsQuery.isFetching}
              onClick={() => void eventsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        toolbar={
          <Row gutter={[16, 16]} style={{ width: '100%' }}>
            <Col xs={8}>
              <Card size="small">
                <Statistic title="当前筛选事件数" value={rows.length} />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="Warning 告警事件"
                  value={warnings}
                  styles={{ content: { color: warnings > 0 ? '#dc2626' : '#16a34a' } }}
                />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic title="Normal 常规事件" value={rows.length - warnings} />
              </Card>
            </Col>
          </Row>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {eventsQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="查询 K8s 事件流失败"
                description={eventsQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey={(e) => `${e.namespace}:${e.name}`}
              loading={eventsQuery.isLoading}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 20, showSizeChanger: true }}
            />
          </>
        }
      />
    </div>
  )
}
