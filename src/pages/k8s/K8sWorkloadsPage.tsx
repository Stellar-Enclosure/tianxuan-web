import {
  CodeOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Descriptions,
  Drawer,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd'
import { useMemo, useState } from 'react'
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

const WORKLOAD_KIND_OPTIONS = [
  { label: 'Deployment', value: 'Deployment' },
  { label: 'StatefulSet', value: 'StatefulSet' },
  { label: 'CronJob', value: 'CronJob' },
  { label: 'Job', value: 'Job' },
] as const

const WORKLOAD_HEALTH_OPTIONS = [
  { label: '健康就绪', value: 'true' },
  { label: '异常', value: 'false' },
] as const

export function K8sWorkloadsPage() {
  const [searchParams] = useSearchParams()
  const initialNamespace = searchParams.get('namespace') || 'ziwei-test'
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()
  const [modal, modalContextHolder] = Modal.useModal()

  const [draftNamespace, setDraftNamespace] = useState<string>(initialNamespace)
  const [draftKind, setDraftKind] = useState<string>('')
  const [draftKeyword, setDraftKeyword] = useState<string>('')

  const [namespace, setNamespace] = useState<string>(initialNamespace)
  const [kind, setKind] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')

  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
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

  const managedNamespaces = useMemo(
    () => nsQuery.data ?? ['ziwei-test', 'data-test'],
    [nsQuery.data],
  )
  const namespaceFilterOptions = useMemo(
    () => managedNamespaces.map((ns) => ({ label: ns, value: ns })),
    [managedNamespaces],
  )

  const rows = useMemo(() => workloadsQuery.data ?? [], [workloadsQuery.data])
  const healthyCount = useMemo(() => rows.filter((r) => r.healthy).length, [rows])
  const unhealthyCount = rows.length - healthyCount
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return rows.slice(start, start + pageSize)
  }, [rows, pageNo, pageSize])

  const columns: WorkspaceTableColumn<K8sWorkloadSnapshot>[] = [
      {
        title: '工作负载名称',
        dataIndex: 'name',
        key: 'name',
        fieldType: 'text',
        strong: true,
        width: 220,
      },
      {
        title: '类型',
        dataIndex: 'kind',
        key: 'kind',
        fieldType: 'enum',
        filterOptions: WORKLOAD_KIND_OPTIONS,
        width: 115,
        render: (k: string) => (
          <Tag
            color={
              k === 'Deployment'
                ? 'blue'
                : k === 'StatefulSet'
                  ? 'purple'
                  : k === 'CronJob'
                    ? 'cyan'
                    : 'default'
            }
            style={{ margin: 0 }}
          >
            {k}
          </Tag>
        ),
      },
      {
        title: '命名空间',
        dataIndex: 'namespace',
        key: 'namespace',
        fieldType: 'enum',
        filterOptions: namespaceFilterOptions,
        width: 120,
        render: (ns: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {ns}
          </Tag>
        ),
      },
      {
        title: '状态 / 副本',
        dataIndex: 'healthy',
        key: 'healthy',
        fieldType: 'enum',
        filterOptions: WORKLOAD_HEALTH_OPTIONS,
        filterValue: (r) => String(r.healthy),
        width: 180,
        render: (_, r) =>
          r.kind === 'CronJob' ? (
            <Tag color={r.suspended ? 'default' : 'success'} style={{ margin: 0 }}>
              {r.suspended ? '已暂停' : `定时: ${r.schedule}`}
            </Tag>
          ) : (
            <Space size={4}>
              <Tag color={r.healthy ? 'success' : 'error'} style={{ margin: 0 }}>
                {r.readyReplicas} / {r.replicas} Ready
              </Tag>
              {!r.healthy && (
                <Tag color="volcano" style={{ margin: 0 }}>
                  {r.statusReason}
                </Tag>
              )}
            </Space>
          ),
      },
      {
        title: 'Harbor 镜像与摘要',
        dataIndex: 'primaryImage',
        key: 'primaryImage',
        fieldType: 'text',
        width: 260,
        render: (_, r) => (
          <Space size={6}>
            <WorkspaceEllipsisText
              value={shortImageName(r.primaryImage)}
              tooltip={r.primaryImage}
              code
              maxWidth={170}
            />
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
        title: 'CPU (Req / Lim)',
        dataIndex: 'cpuRequestMillis',
        key: 'cpuRequestMillis',
        fieldType: 'number',
        align: 'right',
        width: 150,
        mono: true,
        render: (_, r) =>
          `${formatCpuMillis(r.cpuRequestMillis)} / ${formatCpuMillis(r.cpuLimitMillis)}`,
      },
      {
        title: '内存 (Req / Lim)',
        dataIndex: 'memoryRequestBytes',
        key: 'memoryRequestBytes',
        fieldType: 'number',
        align: 'right',
        width: 165,
        mono: true,
        render: (_, r) =>
          `${formatBytes(r.memoryRequestBytes)} / ${formatBytes(r.memoryLimitBytes)}`,
      },
      {
        title: '创建时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        fieldType: 'datetime',
        width: 170,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 195,
        render: (_, r) => (
          <>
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
          </>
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
      {modalContextHolder}
      <WorkspaceList
        ariaLabel="Kubernetes 工作负载"
        preserveTableOnEmpty
        search={{
          fields: [
            {
              key: 'namespace',
              label: '命名空间',
              control: (
                <Select
                  aria-label="命名空间"
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftNamespace}
                  onChange={(v) => {
                    setDraftNamespace(v)
                    setNamespace(v)
                    setPageNo(1)
                  }}
                  options={[
                    { label: '全部受管命名空间', value: 'ALL' },
                    ...managedNamespaces.map((ns) => ({
                      label: ns,
                      value: ns,
                    })),
                  ]}
                />
              ),
            },
            {
              key: 'kind',
              label: '工作负载类型',
              control: (
                <Select
                  aria-label="工作负载类型"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftKind || undefined}
                  onChange={(v) => {
                    const next = v ?? ''
                    setDraftKind(next)
                    setKind(next)
                    setPageNo(1)
                  }}
                  options={[...WORKLOAD_KIND_OPTIONS]}
                />
              ),
            },
            {
              key: 'keyword',
              label: '关键字',
              control: (
                <Input
                  aria-label="关键字"
                  allowClear
                  placeholder="工作负载名 / 应用 / 镜像"
                  value={draftKeyword}
                  onChange={(e) => {
                    const v = e.target.value
                    setDraftKeyword(v)
                    if (!v) {
                      setKeyword('')
                      setPageNo(1)
                    }
                  }}
                />
              ),
            },
          ],
          loading: workloadsQuery.isFetching,
          onSearch: () => {
            setNamespace(draftNamespace)
            setKind(draftKind)
            setKeyword(draftKeyword.trim())
            setPageNo(1)
          },
          onReset: () => {
            setDraftNamespace('ziwei-test')
            setDraftKind('')
            setDraftKeyword('')
            setNamespace('ziwei-test')
            setKind('')
            setKeyword('')
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={workloadsQuery.isFetching}
              onClick={() => void workloadsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        footer={
          <span>
            共 <strong>{rows.length.toLocaleString('zh-CN')}</strong> 项 · 健康就绪{' '}
            <strong style={{ color: '#16a34a' }}>{healthyCount}</strong> · 异常待排查{' '}
            <strong style={{ color: unhealthyCount > 0 ? '#dc2626' : undefined }}>{unhealthyCount}</strong>
          </span>
        }
        pageState={{
          loading: workloadsQuery.isLoading,
          error: workloadsQuery.error ?? null,
          empty: false,
          onRetry: () => void workloadsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: rows.length,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (nextPage, nextSize) => {
            if (nextSize !== pageSize) {
              setPageSize(nextSize)
              setPageNo(1)
            } else {
              setPageNo(nextPage)
            }
          },
        }}
        table={
          <WorkspaceTable<K8sWorkloadSnapshot>
            rowKey={(r) => `${r.namespace}:${r.kind}:${r.name}`}
            loading={workloadsQuery.isLoading}
            locale={{ emptyText: '暂无工作负载记录' }}
            columns={columns}
            dataSource={pagedRows}
          />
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
                    <div style={{ height: 340, minWidth: 0 }}>
                      <WorkspaceTable
                        size="small"
                        selectable={false}
                        showRowNumber={false}
                        scrollCacheKey="k8s-workload-pods"
                        rowKey="uid"
                        loading={detailQuery.isLoading}
                        dataSource={detailQuery.data?.pods ?? []}
                        columns={[
                          {
                            title: 'Pod 名称',
                            dataIndex: 'name',
                            key: 'name',
                            fieldType: 'text',
                            width: 240,
                            render: (v: string) => <WorkspaceEllipsisText value={v} code />,
                          },
                          {
                            title: '状态',
                            key: 'phase',
                            fieldType: 'text',
                            width: 150,
                            filterValue: (p) => p.phase,
                            sortValue: (p) => p.phase,
                            render: (_, p) => (
                              <Tag color={p.ready ? 'success' : 'warning'} style={{ margin: 0 }}>
                                {p.phase} ({p.readyContainers}/{p.totalContainers})
                              </Tag>
                            ),
                          },
                          {
                            title: '节点 / IP',
                            key: 'nodeIp',
                            fieldType: 'text',
                            width: 200,
                            filterValue: (p) => `${p.nodeName} / ${p.podIp}`,
                            render: (_, p) => `${p.nodeName} / ${p.podIp}`,
                          },
                          {
                            title: '重启',
                            key: 'restartCount',
                            fieldType: 'number',
                            width: 120,
                            sortValue: (p) => p.restartCount,
                            filterValue: (p) => p.restartCount,
                            render: (_, p) => (
                              <Space size={4}>
                                <span>{p.restartCount}</span>
                                {p.lastTerminationReason && (
                                  <Tag color="error" style={{ margin: 0 }}>{p.lastTerminationReason}</Tag>
                                )}
                              </Space>
                            ),
                          },
                          {
                            title: '日志',
                            key: 'actions',
                            isAction: true,
                            width: 100,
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
                    </div>
                  ),
                },
                {
                  key: 'replicasets',
                  label: `ReplicaSet 版本历史 (${detailQuery.data?.replicaSets.length ?? 0})`,
                  children: (
                    <div style={{ height: 340, minWidth: 0 }}>
                      <WorkspaceTable
                        size="small"
                        selectable={false}
                        showRowNumber={false}
                        scrollCacheKey="k8s-workload-replicasets"
                        rowKey="name"
                        loading={detailQuery.isLoading}
                        dataSource={detailQuery.data?.replicaSets ?? []}
                        columns={[
                          {
                            title: 'Revision',
                            dataIndex: 'revision',
                            key: 'revision',
                            fieldType: 'text',
                            width: 90,
                            render: (v: string) => <Tag color="blue" style={{ margin: 0 }}>#{v || '—'}</Tag>,
                          },
                          {
                            title: 'ReplicaSet',
                            dataIndex: 'name',
                            key: 'name',
                            fieldType: 'text',
                            width: 240,
                            render: (v: string) => <WorkspaceEllipsisText value={v} code />,
                          },
                          {
                            title: '副本 (Ready/Total)',
                            key: 'replicas',
                            fieldType: 'number',
                            width: 140,
                            sortValue: (r) => r.readyReplicas,
                            filterValue: (r) => r.readyReplicas,
                            render: (_, r) => `${r.readyReplicas} / ${r.replicas}`,
                          },
                          {
                            title: '镜像',
                            dataIndex: 'primaryImage',
                            key: 'primaryImage',
                            fieldType: 'text',
                            width: 240,
                            render: (v: string) => <WorkspaceEllipsisText value={v} code />,
                          },
                          {
                            title: '创建时间',
                            dataIndex: 'createdAt',
                            key: 'createdAt',
                            fieldType: 'datetime',
                            width: 165,
                            render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
                          },
                        ]}
                      />
                    </div>
                  ),
                },
                {
                  key: 'events',
                  label: `关联 Events (${detailQuery.data?.events.length ?? 0})`,
                  children: (
                    <div style={{ height: 340, minWidth: 0 }}>
                      <WorkspaceTable
                        size="small"
                        selectable={false}
                        showRowNumber={false}
                        scrollCacheKey="k8s-workload-events"
                        rowKey="name"
                        loading={detailQuery.isLoading}
                        dataSource={detailQuery.data?.events ?? []}
                        columns={[
                          {
                            title: '级别',
                            dataIndex: 'type',
                            key: 'type',
                            fieldType: 'enum',
                            width: 95,
                            render: (t: string) => (
                              <Tag color={t === 'Warning' ? 'error' : 'default'} style={{ margin: 0 }}>{t}</Tag>
                            ),
                          },
                          {
                            title: '原因',
                            dataIndex: 'reason',
                            key: 'reason',
                            fieldType: 'text',
                            width: 140,
                          },
                          {
                            title: '对象',
                            dataIndex: 'involvedName',
                            key: 'involvedName',
                            fieldType: 'text',
                            width: 200,
                            render: (v: string) => <WorkspaceEllipsisText value={v} code />,
                          },
                          {
                            title: '消息',
                            dataIndex: 'message',
                            key: 'message',
                            fieldType: 'text',
                            width: 280,
                          },
                          {
                            title: '最近时间',
                            dataIndex: 'lastTimestamp',
                            key: 'lastTimestamp',
                            fieldType: 'datetime',
                            width: 165,
                            render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
                          },
                        ]}
                      />
                    </div>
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
