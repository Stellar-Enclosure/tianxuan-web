import { CodeOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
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
import { useSearchParams } from 'react-router-dom'
import { k8sApi, type K8sContainerSnapshot, type K8sPodSnapshot } from '../../api/k8sApi'
import { PodLogDrawer } from '../../components/PodLogDrawer'
import {
  formatBytes,
  formatCpuMillis,
  formatLocalTime,
  shortImageName,
} from '../../lib/format'

export function K8sPodsPage() {
  const { embedded } = useEmbeddedWorkbench()
  const [searchParams] = useSearchParams()
  const [namespace, setNamespace] = useState<string>(() => searchParams.get('namespace') || 'ziwei-test')
  const [status, setStatus] = useState<string>('')
  const [keyword, setKeyword] = useState<string>(() => searchParams.get('pod') || '')
  const [detailPod, setDetailPod] = useState<K8sPodSnapshot | null>(null)
  const [logPod, setLogPod] = useState<K8sPodSnapshot | null>(null)
  const [logContainer, setLogContainer] = useState<string | undefined>(undefined)

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const podsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-pods', namespace, status, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listPods(
        {
          namespace,
          status: status || undefined,
          keyword: keyword.trim() || undefined,
        },
        signal,
      ),
  })

  const rows = podsQuery.data ?? []
  const readyCount = rows.filter((p) => p.ready).length
  const totalRestarts = rows.reduce((sum, p) => sum + p.restartCount, 0)

  const columns: ColumnsType<K8sPodSnapshot> = [
    {
      title: 'Pod 名称 / 归属负载',
      key: 'name',
      render: (_, p) => (
        <Space direction="vertical" size={1}>
          <Typography.Text strong code>
            {p.name}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {p.namespace} · {p.workloadKind ? `${p.workloadKind}/${p.workloadName}` : p.appName}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '状态 / 容器就绪',
      key: 'status',
      width: 170,
      render: (_, p) => (
        <Space size={4}>
          <Tag
            color={
              p.phase === 'Succeeded'
                ? 'purple'
                : p.ready
                  ? 'success'
                  : p.phase === 'Failed'
                    ? 'error'
                    : 'warning'
            }
          >
            {p.phase} ({p.readyContainers}/{p.totalContainers})
          </Tag>
        </Space>
      ),
    },
    {
      title: '重启次数 / 退出原因',
      key: 'restarts',
      width: 185,
      render: (_, p) => (
        <Space size={6}>
          <Tag color={p.restartCount > 0 ? 'warning' : 'default'}>重启 {p.restartCount}</Tag>
          {p.lastTerminationReason && (
            <Tag color="error">
              {p.lastTerminationReason}
              {p.lastExitCode != null ? ` (${p.lastExitCode})` : ''}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '节点 / Pod IP',
      key: 'placement',
      width: 195,
      render: (_, p) => (
        <Space direction="vertical" size={0}>
          <Typography.Text style={{ fontSize: 12 }}>节点: {p.nodeName || '待调度'}</Typography.Text>
          <Typography.Text type="secondary" code style={{ fontSize: 12 }}>
            {p.podIp || '—'}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '启动时间',
      dataIndex: 'startedAt',
      key: 'startedAt',
      width: 165,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 170,
      render: (_, p) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<InfoCircleOutlined />}
            onClick={() => setDetailPod(p)}
          >
            诊断
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<CodeOutlined />}
            onClick={() => {
              setLogContainer(undefined)
              setLogPod(p)
            }}
          >
            实时日志
          </Button>
        </Space>
      ),
    },
  ]

  const containerColumns = (pod: K8sPodSnapshot): ColumnsType<K8sContainerSnapshot> => [
    {
      title: '容器名',
      dataIndex: 'name',
      render: (v: string) => <Typography.Text strong>{v}</Typography.Text>,
    },
    {
      title: '状态',
      render: (_, c) => (
        <Space size={4}>
          <Tag color={c.ready ? 'success' : c.state === 'Running' ? 'processing' : 'warning'}>
            {c.state}
          </Tag>
          {c.reason && <Tag color="volcano">{c.reason}</Tag>}
        </Space>
      ),
    },
    {
      title: '镜像',
      dataIndex: 'image',
      render: (img: string) => (
        <Typography.Text code style={{ fontSize: 12 }} title={img}>
          {shortImageName(img)}
        </Typography.Text>
      ),
    },
    {
      title: '配额 (CPU / Mem)',
      render: (_, c) => (
        <span style={{ fontSize: 12 }}>
          {formatCpuMillis(c.cpuRequestMillis)}/{formatCpuMillis(c.cpuLimitMillis)} ·{' '}
          {formatBytes(c.memoryRequestBytes)}/{formatBytes(c.memoryLimitBytes)}
        </span>
      ),
    },
    {
      title: '上次退出',
      render: (_, c) =>
        c.lastTerminationReason
          ? `${c.lastTerminationReason} (${c.lastExitCode ?? 0})`
          : `重启 ${c.restartCount}`,
    },
    {
      title: '日志',
      render: (_, c) => (
        <Button
          size="small"
          type="link"
          icon={<CodeOutlined />}
          onClick={() => {
            setLogContainer(c.name)
            setLogPod(pod)
          }}
        >
          查看日志
        </Button>
      ),
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="Kubernetes Pod 与实时日志"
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
              style={{ width: 160 }}
              placeholder="健康状态筛选"
              value={status || undefined}
              onChange={(v) => setStatus(v ?? '')}
              options={[
                { label: 'Ready (运行就绪)', value: 'READY' },
                { label: '异常 / 未就绪', value: 'NOT_READY' },
                { label: '发生过重启 (>0)', value: 'RESTARTED' },
                { label: 'Succeeded (已完成)', value: 'Succeeded' },
              ]}
            />
            <Input.Search
              allowClear
              style={{ width: 250 }}
              placeholder="搜索 Pod 名 / 节点 / IP..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={podsQuery.isFetching}
              onClick={() => void podsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        toolbar={
          <Row gutter={[16, 16]} style={{ width: '100%' }}>
            <Col xs={8}>
              <Card size="small">
                <Statistic title="Pod 总数" value={rows.length} />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="Running & Ready"
                  value={readyCount}
                  styles={{ content: { color: '#16a34a' } }}
                />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="累计容器重启次数"
                  value={totalRestarts}
                  styles={{ content: { color: totalRestarts > 0 ? '#d97706' : undefined } }}
                />
              </Card>
            </Col>
          </Row>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {podsQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="查询 Pod 列表失败"
                description={podsQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey="uid"
              loading={podsQuery.isLoading}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 15, showSizeChanger: true }}
            />
          </>
        }
      />

      <Drawer
        open={detailPod !== null}
        onClose={() => setDetailPod(null)}
        size={900}
        title={detailPod ? `Pod 诊断详情 · ${detailPod.namespace} / ${detailPod.name}` : 'Pod 诊断'}
      >
        {detailPod && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="所在节点">{detailPod.nodeName || '—'}</Descriptions.Item>
              <Descriptions.Item label="Pod IP">{detailPod.podIp || '—'}</Descriptions.Item>
              <Descriptions.Item label="ServiceAccount">{detailPod.serviceAccountName || 'default'}</Descriptions.Item>
              <Descriptions.Item label="QoS 等级">{detailPod.qosClass || '—'}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatLocalTime(detailPod.createdAt)}</Descriptions.Item>
              <Descriptions.Item label="Conditions">
                {Object.entries(detailPod.conditions ?? {}).map(([k, ok]) => (
                  <Tag key={k} color={ok ? 'success' : 'error'}>
                    {k}: {ok ? 'True' : 'False'}
                  </Tag>
                ))}
              </Descriptions.Item>
            </Descriptions>

            <Typography.Text strong>业务主容器 ({detailPod.containers.length})</Typography.Text>
            <Table
              size="small"
              rowKey="name"
              columns={containerColumns(detailPod)}
              dataSource={detailPod.containers}
              pagination={false}
            />

            {(detailPod.initContainers?.length ?? 0) > 0 && (
              <>
                <Typography.Text strong>
                  初始化容器 InitContainers ({detailPod.initContainers.length})
                </Typography.Text>
                <Table
                  size="small"
                  rowKey="name"
                  columns={containerColumns(detailPod)}
                  dataSource={detailPod.initContainers}
                  pagination={false}
                />
              </>
            )}
          </Space>
        )}
      </Drawer>

      <PodLogDrawer
        open={logPod !== null}
        pod={logPod}
        initialContainer={logContainer}
        onClose={() => setLogPod(null)}
      />
    </div>
  )
}
