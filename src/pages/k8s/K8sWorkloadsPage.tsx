import {
  CodeOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  k8sApi,
  type K8sPodSnapshot,
  type K8sWorkloadSnapshot,
} from '../../api/k8sApi'
import { PodLogDrawer } from '../../components/PodLogDrawer'
import {
  formatBytes,
  formatCpuMillis,
  formatLocalTime,
  shortDigest,
  shortImageName,
} from '../../lib/format'

export function K8sWorkloadsPage() {
  const { embedded } = useEmbeddedWorkbench()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()
  const [modal, modalContextHolder] = Modal.useModal()

  const [namespace, setNamespace] = useState<string>(() => searchParams.get('namespace') || 'ziwei-test')
  const [kind, setKind] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')
  const [selectedWorkload, setSelectedWorkload] = useState<K8sWorkloadSnapshot | null>(null)
  const [logPod, setLogPod] = useState<K8sPodSnapshot | null>(null)

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const workloadsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-workloads', namespace, kind, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listWorkloads(
        {
          namespace,
          kind: kind || undefined,
          keyword: keyword.trim() || undefined,
        },
        signal,
      ),
  })

  const detailQuery = useQuery({
    enabled: selectedWorkload !== null,
    queryKey: [
      'tianxuan',
      'k8s-workload-detail',
      selectedWorkload?.namespace,
      selectedWorkload?.kind,
      selectedWorkload?.name,
    ],
    queryFn: ({ signal }) =>
      k8sApi.getWorkloadDetail(
        selectedWorkload!.namespace,
        selectedWorkload!.kind,
        selectedWorkload!.name,
        signal,
      ),
  })

  const restartMutation = useMutation({
    mutationFn: (target: K8sWorkloadSnapshot) =>
      k8sApi.restartWorkload(target.namespace, target.kind, target.name),
    onSuccess: async (outcome) => {
      messageApi.success(`${outcome.kind}/${outcome.name} 滚动重启已触发（审计事件 ${outcome.eventId.slice(0, 8)}）`)
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'k8s-workloads'] })
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'k8s-workload-detail'] })
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'k8s-overview'] })
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '触发滚动重启失败')
    },
  })

  const triggerCronMutation = useMutation({
    mutationFn: (target: K8sWorkloadSnapshot) =>
      k8sApi.triggerCronJob(target.namespace, target.name),
    onSuccess: async (outcome) => {
      messageApi.success(`已从 CronJob/${outcome.name} 创建手动任务 ${outcome.targetName}`)
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'k8s-workloads'] })
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '手动触发 CronJob 失败')
    },
  })

  const confirmRestart = (row: K8sWorkloadSnapshot) => {
    modal.confirm({
      title: `确认滚动重启 ${row.kind} / ${row.name}？`,
      content: (
        <div>
          <p>
            将在命名空间 <code>{row.namespace}</code> 中为该工作负载写入{' '}
            <code>kubectl.kubernetes.io/restartedAt</code> 模板注解触发渐进式滚动重建。
          </p>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            提示：该操作兼容 Argo CD GitOps (selfHeal)，并自动写入天璇 PostgreSQL 运维审计表。副本数与镜像版本请通过 platform-deploy GitOps 变更。
          </Typography.Text>
        </div>
      ),
      okText: '确认滚动重启',
      cancelText: '取消',
      onOk: () => restartMutation.mutateAsync(row),
    })
  }

  const confirmTriggerCron = (row: K8sWorkloadSnapshot) => {
    modal.confirm({
      title: `立即手动执行 CronJob / ${row.name}？`,
      content: `将基于 ${row.namespace}/${row.name} 的 jobTemplate 立即创建一个一次性 Job 并记录运维审计。`,
      okText: '立即触发',
      cancelText: '取消',
      onOk: () => triggerCronMutation.mutateAsync(row),
    })
  }

  const rows = workloadsQuery.data ?? []
  const healthyCount = rows.filter((r) => r.healthy).length
  const unhealthyCount = rows.length - healthyCount

  const columns: ColumnsType<K8sWorkloadSnapshot> = [
    {
      title: '工作负载名称',
      key: 'name',
      render: (_, r) => (
        <Space direction="vertical" size={1}>
          <Space size={6}>
            <Tag color={r.kind === 'Deployment' ? 'blue' : r.kind === 'StatefulSet' ? 'purple' : r.kind === 'CronJob' ? 'cyan' : 'default'}>
              {r.kind}
            </Tag>
            <Typography.Text strong>{r.name}</Typography.Text>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.namespace} · 应用: {r.appName}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '状态 / 副本',
      key: 'status',
      width: 170,
      render: (_, r) =>
        r.kind === 'CronJob' ? (
          <Space direction="vertical" size={0}>
            <Tag color={r.suspended ? 'default' : 'success'}>
              {r.suspended ? '已暂停' : `定时: ${r.schedule}`}
            </Tag>
            {r.lastScheduleTime && (
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                上次: {formatLocalTime(r.lastScheduleTime)}
              </Typography.Text>
            )}
          </Space>
        ) : (
          <Space direction="vertical" size={0}>
            <Space size={4}>
              <Tag color={r.healthy ? 'success' : 'error'}>
                {r.readyReplicas} / {r.replicas} Ready
              </Tag>
              {!r.healthy && <Tag color="volcano">{r.statusReason}</Tag>}
            </Space>
            {(r.kind === 'Deployment' || r.kind === 'StatefulSet') && (
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                Updated {r.updatedReplicas} · Available {r.availableReplicas}
              </Typography.Text>
            )}
          </Space>
        ),
    },
    {
      title: 'Harbor 镜像与不可变摘要',
      key: 'image',
      render: (_, r) => (
        <Space direction="vertical" size={1}>
          <Typography.Text code style={{ fontSize: 12 }} title={r.primaryImage}>
            {shortImageName(r.primaryImage)}
          </Typography.Text>
          {r.imageDigest && (
            <Typography.Text
              type="secondary"
              copyable={{ text: r.imageDigest }}
              style={{ fontSize: 11 }}
            >
              {shortDigest(r.imageDigest)}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: '资源配额 (Req / Lim)',
      key: 'resources',
      width: 190,
      render: (_, r) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          <Typography.Text style={{ fontSize: 12 }}>
            CPU: {formatCpuMillis(r.cpuRequestMillis)} / {formatCpuMillis(r.cpuLimitMillis)}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Mem: {formatBytes(r.memoryRequestBytes)} / {formatBytes(r.memoryLimitBytes)}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 165,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 200,
      render: (_, r) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setSelectedWorkload(r)}
          >
            详情
          </Button>
          {(r.kind === 'Deployment' || r.kind === 'StatefulSet') && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SyncOutlined />}
              loading={restartMutation.isPending}
              onClick={() => confirmRestart(r)}
            >
              滚动重启
            </Button>
          )}
          {r.kind === 'CronJob' && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<PlayCircleOutlined />}
              loading={triggerCronMutation.isPending}
              onClick={() => confirmTriggerCron(r)}
            >
              手动触发
            </Button>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      {contextHolder}
      {modalContextHolder}
      <WorkspaceList
        ariaLabel="Kubernetes 工作负载"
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
              placeholder="工作负载类型"
              value={kind || undefined}
              onChange={(v) => setKind(v ?? '')}
              options={[
                { label: 'Deployment', value: 'Deployment' },
                { label: 'StatefulSet', value: 'StatefulSet' },
                { label: 'CronJob', value: 'CronJob' },
                { label: 'Job', value: 'Job' },
              ]}
            />
            <Input.Search
              allowClear
              style={{ width: 240 }}
              placeholder="搜索工作负载名 / 应用 / 镜像..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={workloadsQuery.isFetching}
              onClick={() => void workloadsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        toolbar={
          <Row gutter={[16, 16]} style={{ width: '100%' }}>
            <Col xs={8}>
              <Card size="small">
                <Statistic title="工作负载总数" value={rows.length} />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="健康就绪"
                  value={healthyCount}
                  styles={{ content: { color: '#16a34a' } }}
                />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="异常 / 待排查"
                  value={unhealthyCount}
                  styles={{ content: { color: unhealthyCount > 0 ? '#dc2626' : undefined } }}
                />
              </Card>
            </Col>
          </Row>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {workloadsQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="加载工作负载失败"
                description={workloadsQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey={(r) => `${r.namespace}:${r.kind}:${r.name}`}
              loading={workloadsQuery.isLoading}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 15, showSizeChanger: true }}
            />
          </>
        }
      />

      <Drawer
        open={selectedWorkload !== null}
        onClose={() => setSelectedWorkload(null)}
        size={920}
        title={
          selectedWorkload
            ? `${selectedWorkload.kind} 详情 · ${selectedWorkload.namespace} / ${selectedWorkload.name}`
            : '工作负载详情'
        }
      >
        {selectedWorkload && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="命名空间">{selectedWorkload.namespace}</Descriptions.Item>
              <Descriptions.Item label="UID">
                <Typography.Text code copyable>
                  {selectedWorkload.uid}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="副本状态">
                Ready {selectedWorkload.readyReplicas} / Desired {selectedWorkload.replicas}
              </Descriptions.Item>
              <Descriptions.Item label="最近滚动重启注解">
                {selectedWorkload.restartedAt ? formatLocalTime(selectedWorkload.restartedAt) : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="完整运行镜像" span={2}>
                <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>
                  {selectedWorkload.primaryImage || '—'}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="挂载 ConfigMaps" span={2}>
                {(selectedWorkload.configMapRefs?.length ?? 0) === 0
                  ? '—'
                  : selectedWorkload.configMapRefs.map((cm) => (
                      <Tag key={cm} color="geekblue">
                        {cm}
                      </Tag>
                    ))}
              </Descriptions.Item>
            </Descriptions>

            <Tabs
              items={[
                {
                  key: 'pods',
                  label: `下属 Pods (${detailQuery.data?.pods.length ?? 0})`,
                  children: (
                    <Table
                      size="small"
                      rowKey="uid"
                      loading={detailQuery.isLoading}
                      dataSource={detailQuery.data?.pods ?? []}
                      pagination={false}
                      columns={[
                        {
                          title: 'Pod 名称',
                          dataIndex: 'name',
                          render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
                        },
                        {
                          title: '状态',
                          render: (_, p) => (
                            <Tag color={p.ready ? 'success' : 'warning'}>
                              {p.phase} ({p.readyContainers}/{p.totalContainers})
                            </Tag>
                          ),
                        },
                        { title: '节点 / IP', render: (_, p) => `${p.nodeName} / ${p.podIp}` },
                        {
                          title: '重启',
                          render: (_, p) => (
                            <Space size={4}>
                              <span>{p.restartCount}</span>
                              {p.lastTerminationReason && (
                                <Tag color="error">{p.lastTerminationReason}</Tag>
                              )}
                            </Space>
                          ),
                        },
                        {
                          title: '日志',
                          render: (_, p) => (
                            <Button
                              size="small"
                              type="link"
                              icon={<CodeOutlined />}
                              onClick={() => setLogPod(p)}
                            >
                              实时日志
                            </Button>
                          ),
                        },
                      ]}
                    />
                  ),
                },
                {
                  key: 'replicasets',
                  label: `ReplicaSet 版本历史 (${detailQuery.data?.replicaSets.length ?? 0})`,
                  children: (
                    <Table
                      size="small"
                      rowKey="name"
                      loading={detailQuery.isLoading}
                      dataSource={detailQuery.data?.replicaSets ?? []}
                      pagination={false}
                      columns={[
                        { title: 'Revision', dataIndex: 'revision', width: 90, render: (v: string) => <Tag color="blue">#{v || '—'}</Tag> },
                        { title: 'ReplicaSet', dataIndex: 'name', render: (v: string) => <Typography.Text code>{v}</Typography.Text> },
                        { title: '副本 (Ready/Total)', width: 140, render: (_, r) => `${r.readyReplicas} / ${r.replicas}` },
                        { title: '镜像', dataIndex: 'primaryImage', ellipsis: true },
                        { title: '创建时间', dataIndex: 'createdAt', width: 165, render: (v: string) => formatLocalTime(v) },
                      ]}
                    />
                  ),
                },
                {
                  key: 'events',
                  label: `关联 Events (${detailQuery.data?.events.length ?? 0})`,
                  children: (
                    <Table
                      size="small"
                      rowKey="name"
                      loading={detailQuery.isLoading}
                      dataSource={detailQuery.data?.events ?? []}
                      pagination={{ pageSize: 8 }}
                      columns={[
                        {
                          title: '级别',
                          dataIndex: 'type',
                          width: 90,
                          render: (t: string) => (
                            <Tag color={t === 'Warning' ? 'error' : 'default'}>{t}</Tag>
                          ),
                        },
                        { title: '原因', dataIndex: 'reason', width: 140 },
                        { title: '对象', dataIndex: 'involvedName', width: 190, ellipsis: true },
                        { title: '消息', dataIndex: 'message' },
                        { title: '最近时间', dataIndex: 'lastTimestamp', width: 165, render: (v: string) => formatLocalTime(v) },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </Space>
        )}
      </Drawer>

      <PodLogDrawer open={logPod !== null} pod={logPod} onClose={() => setLogPod(null)} />
    </div>
  )
}
