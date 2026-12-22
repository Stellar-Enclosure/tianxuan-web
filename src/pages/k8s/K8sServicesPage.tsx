import { ClusterOutlined, CodeOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceOverflowTags,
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
import {
  k8sApi,
  type K8sEndpointItem,
  type K8sPodSnapshot,
  type K8sServiceSnapshot,
} from '../../api/k8sApi'
import { PodLogDrawer } from '../../components/PodLogDrawer'
import { formatLocalTime } from '../../lib/format'

const SERVICE_TYPE_FILTER_OPTIONS = [
  { label: 'ClusterIP', value: 'ClusterIP' },
  { label: 'NodePort', value: 'NodePort' },
  { label: 'LoadBalancer', value: 'LoadBalancer' },
  { label: 'ExternalName', value: 'ExternalName' },
] as const

export function K8sServicesPage() {
  const [searchParams] = useSearchParams()
  const initialNamespace = searchParams.get('namespace') || 'ziwei-test'

  const [draftNamespace, setDraftNamespace] = useState<string>(initialNamespace)
  const [draftAppCode, setDraftAppCode] = useState<string>('')
  const [draftKeyword, setDraftKeyword] = useState<string>('')

  const [namespace, setNamespace] = useState<string>(initialNamespace)
  const [appCode, setAppCode] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')

  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [selectedService, setSelectedService] = useState<K8sServiceSnapshot | null>(null)
  const [logPod, setLogPod] = useState<K8sPodSnapshot | null>(null)

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const servicesQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-services', namespace, appCode, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listServices(
        {
          namespace,
          appCode: appCode || undefined,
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

  const rows = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data])
  const appOptions = useMemo(() => {
    const codes = Array.from(new Set(rows.map((r) => r.appCode).filter(Boolean))).sort()
    return codes.map((c) => ({ label: `应用: ${c}`, value: c }))
  }, [rows])

  const healthyCount = useMemo(() => rows.filter((r) => r.healthy).length, [rows])
  const totalReadyEndpoints = useMemo(
    () => rows.reduce((acc, item) => acc + item.readyEndpoints, 0),
    [rows],
  )
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return rows.slice(start, start + pageSize)
  }, [rows, pageNo, pageSize])

  const openPodLogByName = async (ns: string, podName: string) => {
    const pods = await k8sApi.listPods({ namespace: ns, keyword: podName })
    const exact = pods.find((p) => p.name === podName) ?? pods[0]
    if (exact) {
      setLogPod(exact)
    }
  }

  const columns = useMemo<WorkspaceTableColumn<K8sServiceSnapshot>[]>(
    () => [
      {
        title: 'K8s Service 名称',
        dataIndex: 'name',
        key: 'name',
        fieldType: 'text',
        width: 220,
        render: (name: string) => (
          <Space size={6}>
            <ClusterOutlined style={{ color: '#1677ff' }} />
            <WorkspaceEllipsisText value={name} strong />
          </Space>
        ),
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
        title: '作用域 / 应用归属',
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
        title: '类型',
        dataIndex: 'serviceType',
        key: 'serviceType',
        fieldType: 'enum',
        filterOptions: SERVICE_TYPE_FILTER_OPTIONS,
        width: 115,
        render: (t: string) => <Tag style={{ margin: 0 }}>{t}</Tag>,
      },
      {
        title: 'ClusterIP',
        dataIndex: 'clusterIp',
        key: 'clusterIp',
        fieldType: 'text',
        mono: true,
        width: 145,
        render: (ip: string) =>
          ip ? (
            <Typography.Text code copyable={{ text: ip }}>
              {ip}
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary">Headless</Typography.Text>
          ),
      },
      {
        title: '端口映射 (Port → Target)',
        key: 'ports',
        fieldType: 'text',
        width: 230,
        filterValue: (r) =>
          (r.ports ?? [])
            .map((p) => `${p.name ? `${p.name}:` : ''}${p.port}->${p.targetPort}`)
            .join(','),
        sortValue: (r) => r.ports?.length ?? 0,
        render: (_, r) => (
          <WorkspaceOverflowTags
            items={(r.ports ?? []).map((p) => ({
              key: `${p.name}:${p.port}:${p.protocol}`,
              color: 'blue',
              label: `${p.name ? `${p.name}: ` : ''}${p.port}→${p.targetPort} (${p.appProtocol || p.protocol})`,
            }))}
            maxVisible={2}
            tagMaxWidth={180}
            popoverTitle="端口映射"
          />
        ),
      },
      {
        title: '活跃 Endpoint',
        dataIndex: 'readyEndpoints',
        key: 'readyEndpoints',
        fieldType: 'number',
        align: 'right',
        width: 140,
        render: (_, r) => (
          <Tag color={r.healthy ? 'success' : 'error'} style={{ margin: 0 }}>
            就绪 {r.readyEndpoints} / {r.totalEndpoints}
          </Tag>
        ),
      },
      {
        title: '最近观测时间',
        dataIndex: 'observedAt',
        key: 'observedAt',
        fieldType: 'datetime',
        width: 170,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 130,
        render: (_, r) => (
          <Button size="small" type="primary" onClick={() => setSelectedService(r)}>
            查看实例端点
          </Button>
        ),
      },
    ],
    [namespaceFilterOptions],
  )

  const endpointColumns: WorkspaceTableColumn<K8sEndpointItem>[] = [
    {
      title: 'Pod / Endpoint 名称',
      dataIndex: 'podName',
      key: 'podName',
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: 'Pod IP : Port',
      key: 'addr',
      render: (_, ep) => (
        <Typography.Text code copyable={{ text: `${ep.podIp}:${ep.port}` }}>
          {ep.podIp}:{ep.port} {ep.portName ? `(${ep.portName})` : ''}
        </Typography.Text>
      ),
    },
    {
      title: '所在节点',
      dataIndex: 'nodeName',
      key: 'nodeName',
      render: (v: string) => v || '—',
    },
    {
      title: 'EndpointSlice 状态',
      key: 'conditions',
      render: (_, ep) => (
        <Space size={4}>
          <Tag color={ep.ready ? 'success' : 'warning'}>
            Ready: {ep.ready ? '是' : '否'}
          </Tag>
          <Tag color={ep.serving ? 'blue' : 'default'}>
            Serving: {ep.serving ? '是' : '否'}
          </Tag>
          {ep.terminating && <Tag color="error">Terminating</Tag>}
        </Space>
      ),
    },
    {
      title: '诊断',
      key: 'logs',
      render: (_, ep) =>
        ep.podUid && selectedService ? (
          <Button
            size="small"
            type="link"
            icon={<CodeOutlined />}
            onClick={() => void openPodLogByName(selectedService.namespace, ep.podName)}
          >
            容器日志
          </Button>
        ) : (
          '—'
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
        ariaLabel="K8s 服务注册与端点"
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
              key: 'appCode',
              label: '应用',
              control: (
                <Select
                  aria-label="应用"
                  allowClear
                  showSearch
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftAppCode || undefined}
                  onChange={(v) => {
                    const next = v ?? ''
                    setDraftAppCode(next)
                    setAppCode(next)
                    setPageNo(1)
                  }}
                  options={appOptions}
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
                  placeholder="Service 名称 / ClusterIP"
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
          loading: servicesQuery.isFetching,
          onSearch: () => {
            setNamespace(draftNamespace)
            setAppCode(draftAppCode)
            setKeyword(draftKeyword.trim())
            setPageNo(1)
          },
          onReset: () => {
            setDraftNamespace('ziwei-test')
            setDraftAppCode('')
            setDraftKeyword('')
            setNamespace('ziwei-test')
            setAppCode('')
            setKeyword('')
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={servicesQuery.isFetching}
              onClick={() => void servicesQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        footer={
          <span>
            共 <strong>{rows.length.toLocaleString('zh-CN')}</strong> 个服务 · 健康{' '}
            <strong style={{ color: '#16a34a' }}>{healthyCount}</strong> · 就绪端点{' '}
            <strong style={{ color: '#1677ff' }}>{totalReadyEndpoints}</strong>
          </span>
        }
        pageState={{
          loading: servicesQuery.isLoading,
          error: servicesQuery.error ?? null,
          empty: false,
          onRetry: () => void servicesQuery.refetch(),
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
          <WorkspaceTable<K8sServiceSnapshot>
            rowKey={(r) => `${r.namespace}:${r.name}`}
            loading={servicesQuery.isLoading}
            locale={{ emptyText: '暂无 Kubernetes Service 记录' }}
            columns={columns}
            dataSource={pagedRows}
          />
        }
      />

      <Drawer
        open={selectedService !== null}
        onClose={() => setSelectedService(null)}
        size={900}
        title={
          selectedService
            ? `服务实例端点详情 · ${selectedService.namespace} / ${selectedService.name}`
            : '服务端点详情'
        }
      >
        {selectedService && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="逻辑归属">
                {selectedService.bizCode} / {selectedService.env} / {selectedService.appCode}
              </Descriptions.Item>
              <Descriptions.Item label="Service UID">
                <Typography.Text code copyable>
                  {selectedService.uid}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="ClusterIP">
                <Typography.Text code>{selectedService.clusterIp}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {formatLocalTime(selectedService.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Pod Label Selector" span={2}>
                {Object.keys(selectedService.selector ?? {}).length === 0
                  ? '（无 Selector / 外部端点服务）'
                  : Object.entries(selectedService.selector).map(([k, v]) => (
                      <Tag key={k} color="geekblue">
                        {k}={v}
                      </Tag>
                    ))}
              </Descriptions.Item>
            </Descriptions>

            <div style={{ height: 340, minWidth: 0 }}>
              <WorkspaceTable<K8sEndpointItem>
                size="small"
                selectable={false}
                showRowNumber={false}
                scrollCacheKey="k8s-service-endpoints"
                rowKey={(ep) => `${ep.podUid || ep.podIp}:${ep.port}`}
                columns={endpointColumns}
                dataSource={selectedService.endpoints ?? []}
                locale={{ emptyText: '当前 Service 下暂无活跃 EndpointSlice 实例' }}
              />
            </div>
          </Space>
        )}
      </Drawer>

      <PodLogDrawer open={logPod !== null} pod={logPod} onClose={() => setLogPod(null)} />
    </div>
  )
}
