import { CodeOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  Descriptions,
  Drawer,
  Input,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { k8sApi, type K8sContainerSnapshot, type K8sPodSnapshot } from '../../api/k8sApi'
import { PodLogDrawer } from '../../components/PodLogDrawer'
import {
  formatBytes,
  formatCpuMillis,
  formatLocalTime,
  shortImageName,
} from '../../lib/format'

const POD_STATUS_SEARCH_OPTIONS = [
  { label: 'Ready (运行就绪)', value: 'READY' },
  { label: '异常 / 未就绪', value: 'NOT_READY' },
  { label: '发生过重启 (>0)', value: 'RESTARTED' },
  { label: 'Succeeded (已完成)', value: 'Succeeded' },
] as const

const POD_PHASE_FILTER_OPTIONS = [
  { label: 'Running', value: 'Running' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Succeeded', value: 'Succeeded' },
  { label: 'Failed', value: 'Failed' },
  { label: 'Unknown', value: 'Unknown' },
] as const

export function K8sPodsPage() {
  const [searchParams] = useSearchParams()
  const initialNamespace = searchParams.get('namespace') || 'ziwei-test'
  const initialPod = searchParams.get('pod') || ''

  const [draftNamespace, setDraftNamespace] = useState<string>(initialNamespace)
  const [draftStatus, setDraftStatus] = useState<string>('')
  const [draftKeyword, setDraftKeyword] = useState<string>(initialPod)

  const [namespace, setNamespace] = useState<string>(initialNamespace)
  const [status, setStatus] = useState<string>('')
  const [keyword, setKeyword] = useState<string>(initialPod)

  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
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

  const managedNamespaces = useMemo(
    () => nsQuery.data ?? ['ziwei-test', 'data-test'],
    [nsQuery.data],
  )
  const namespaceFilterOptions = useMemo(
    () => managedNamespaces.map((ns) => ({ label: ns, value: ns })),
    [managedNamespaces],
  )

  const rows = useMemo(() => podsQuery.data ?? [], [podsQuery.data])
  const readyCount = useMemo(() => rows.filter((p) => p.ready).length, [rows])
  const totalRestarts = useMemo(() => rows.reduce((sum, p) => sum + p.restartCount, 0), [rows])
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return rows.slice(start, start + pageSize)
  }, [rows, pageNo, pageSize])

  const columns = useMemo<WorkspaceTableColumn<K8sPodSnapshot>[]>(
    () => [
      {
        title: 'Pod 名称',
        dataIndex: 'name',
        key: 'name',
        fieldType: 'text',
        code: true,
        strong: true,
        width: 260,
      },
      {
        title: '命名空间',
        dataIndex: 'namespace',
        key: 'namespace',
        fieldType: 'enum',
        filterOptions: namespaceFilterOptions,
        width: 125,
        render: (ns: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {ns}
          </Tag>
        ),
      },
      {
        title: '归属负载',
        key: 'workload',
        fieldType: 'text',
        width: 210,
        filterValue: (p) => (p.workloadKind ? `${p.workloadKind}/${p.workloadName}` : p.appName),
        sortValue: (p) => (p.workloadKind ? `${p.workloadKind}/${p.workloadName}` : p.appName),
        render: (_, p) => (
          <WorkspaceEllipsisText
            value={p.workloadKind ? `${p.workloadKind}/${p.workloadName}` : p.appName}
          />
        ),
      },
      {
        title: '状态 / 容器就绪',
        dataIndex: 'phase',
        key: 'phase',
        fieldType: 'enum',
        filterOptions: POD_PHASE_FILTER_OPTIONS,
        width: 160,
        render: (_, p) => (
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
            style={{ margin: 0 }}
          >
            {p.phase} ({p.readyContainers}/{p.totalContainers})
          </Tag>
        ),
      },
      {
        title: '重启 / 退出原因',
        dataIndex: 'restartCount',
        key: 'restartCount',
        fieldType: 'number',
        align: 'right',
        width: 175,
        render: (_, p) => (
          <Space size={4}>
            <Tag color={p.restartCount > 0 ? 'warning' : 'default'} style={{ margin: 0 }}>
              重启 {p.restartCount}
            </Tag>
            {p.lastTerminationReason && (
              <Tag color="error" style={{ margin: 0 }}>
                {p.lastTerminationReason}
                {p.lastExitCode != null ? ` (${p.lastExitCode})` : ''}
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: '节点',
        dataIndex: 'nodeName',
        key: 'nodeName',
        fieldType: 'text',
        width: 135,
        render: (v: string) => <WorkspaceEllipsisText value={v || '待调度'} />,
      },
      {
        title: 'Pod IP',
        dataIndex: 'podIp',
        key: 'podIp',
        fieldType: 'text',
        mono: true,
        width: 135,
      },
      {
        title: '启动时间',
        dataIndex: 'startedAt',
        key: 'startedAt',
        fieldType: 'datetime',
        width: 170,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 175,
        render: (_, p) => (
          <>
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
          </>
        ),
      },
    ],
    [namespaceFilterOptions],
  )

  const containerColumns = (pod: K8sPodSnapshot): WorkspaceTableColumn<K8sContainerSnapshot>[] => [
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
      <WorkspaceList
        ariaLabel="Kubernetes Pod 与实时日志"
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
              key: 'status',
              label: '健康状态',
              control: (
                <Select
                  aria-label="健康状态"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftStatus || undefined}
                  onChange={(v) => {
                    const next = v ?? ''
                    setDraftStatus(next)
                    setStatus(next)
                    setPageNo(1)
                  }}
                  options={[...POD_STATUS_SEARCH_OPTIONS]}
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
                  placeholder="Pod 名 / 节点 / IP"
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
          loading: podsQuery.isFetching,
          onSearch: () => {
            setNamespace(draftNamespace)
            setStatus(draftStatus)
            setKeyword(draftKeyword.trim())
            setPageNo(1)
          },
          onReset: () => {
            setDraftNamespace('ziwei-test')
            setDraftStatus('')
            setDraftKeyword('')
            setNamespace('ziwei-test')
            setStatus('')
            setKeyword('')
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={podsQuery.isFetching}
              onClick={() => void podsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        footer={
          <span>
            共 <strong>{rows.length.toLocaleString('zh-CN')}</strong> 个 Pod · Ready{' '}
            <strong style={{ color: '#16a34a' }}>{readyCount}</strong> · 累计重启{' '}
            <strong style={{ color: totalRestarts > 0 ? '#d97706' : undefined }}>{totalRestarts}</strong>
          </span>
        }
        pageState={{
          loading: podsQuery.isLoading,
          error: podsQuery.error ?? null,
          empty: false,
          onRetry: () => void podsQuery.refetch(),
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
          <WorkspaceTable<K8sPodSnapshot>
            rowKey="uid"
            loading={podsQuery.isLoading}
            locale={{ emptyText: '暂无 Pod 记录' }}
            columns={columns}
            dataSource={pagedRows}
          />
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
            <div style={{ height: 220, minWidth: 0 }}>
              <WorkspaceTable<K8sContainerSnapshot>
                size="small"
                selectable={false}
                showRowNumber={false}
                scrollCacheKey="k8s-pod-containers"
                rowKey="name"
                columns={containerColumns(detailPod)}
                dataSource={detailPod.containers}
              />
            </div>

            {(detailPod.initContainers?.length ?? 0) > 0 && (
              <>
                <Typography.Text strong>
                  初始化容器 InitContainers ({detailPod.initContainers.length})
                </Typography.Text>
                <div style={{ height: 220, minWidth: 0 }}>
                  <WorkspaceTable<K8sContainerSnapshot>
                    size="small"
                    selectable={false}
                    showRowNumber={false}
                    scrollCacheKey="k8s-pod-init-containers"
                    rowKey="name"
                    columns={containerColumns(detailPod)}
                    dataSource={detailPod.initContainers}
                  />
                </div>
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
