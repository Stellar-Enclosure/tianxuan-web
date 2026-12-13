import { ClusterOutlined, CodeOutlined, ReloadOutlined } from '@ant-design/icons'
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

export function K8sServicesPage() {
  const { embedded } = useEmbeddedWorkbench()
  const [searchParams] = useSearchParams()
  const [namespace, setNamespace] = useState<string>(() => searchParams.get('namespace') || 'ziwei-test')
  const [appCode, setAppCode] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')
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

  const rows = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data])
  const appOptions = useMemo(() => {
    const codes = Array.from(new Set(rows.map((r) => r.appCode).filter(Boolean))).sort()
    return codes.map((c) => ({ label: `应用: ${c}`, value: c }))
  }, [rows])

  const totalReadyEndpoints = useMemo(
    () => rows.reduce((acc, item) => acc + item.readyEndpoints, 0),
    [rows],
  )

  const openPodLogByName = async (ns: string, podName: string) => {
    const pods = await k8sApi.listPods({ namespace: ns, keyword: podName })
    const exact = pods.find((p) => p.name === podName) ?? pods[0]
    if (exact) {
      setLogPod(exact)
    }
  }

  const columns: ColumnsType<K8sServiceSnapshot> = [
    {
      title: '作用域 / 应用归属',
      key: 'scope',
      width: 200,
      render: (_, r) => (
        <Space direction="vertical" size={1}>
          <Typography.Text code>
            {r.bizCode} / {r.env} / {r.appCode}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            K8s Namespace: {r.namespace}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'K8s Service 名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, r) => (
        <Space direction="vertical" size={1}>
          <Space size={6}>
            <ClusterOutlined style={{ color: '#1677ff' }} />
            <Typography.Text strong>{name}</Typography.Text>
            <Tag>{r.serviceType}</Tag>
          </Space>
          <Typography.Text type="secondary" copyable={{ text: r.clusterIp }} style={{ fontSize: 12 }}>
            ClusterIP: {r.clusterIp || 'Headless'}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '端口映射 (Port → Target)',
      key: 'ports',
      render: (_, r) => (
        <Space wrap size={4}>
          {(r.ports ?? []).map((p) => (
            <Tag key={`${p.name}:${p.port}:${p.protocol}`} color="blue">
              {p.name ? `${p.name}: ` : ''}
              {p.port}→{p.targetPort} ({p.appProtocol || p.protocol})
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '活跃 Endpoint 实例',
      key: 'endpoints',
      width: 170,
      render: (_, r) => (
        <Space>
          <Tag color={r.healthy ? 'success' : 'error'}>
            就绪 {r.readyEndpoints} / {r.totalEndpoints}
          </Tag>
        </Space>
      ),
    },
    {
      title: '最近观测时间',
      dataIndex: 'observedAt',
      key: 'observedAt',
      width: 165,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 130,
      render: (_, r) => (
        <Button size="small" type="primary" onClick={() => setSelectedService(r)}>
          查看实例端点
        </Button>
      ),
    },
  ]

  const endpointColumns: ColumnsType<K8sEndpointItem> = [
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
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="K8s 服务注册与端点"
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
              showSearch
              style={{ width: 180 }}
              placeholder="按应用筛选"
              value={appCode || undefined}
              onChange={(v) => setAppCode(v ?? '')}
              options={appOptions}
            />
            <Input.Search
              allowClear
              style={{ width: 250 }}
              placeholder="搜索 Service 名称 / ClusterIP..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={servicesQuery.isFetching}
              onClick={() => void servicesQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        toolbar={
          <Row gutter={[16, 16]} style={{ width: '100%' }}>
            <Col xs={8}>
              <Card size="small">
                <Statistic title="已发现 K8s 服务总数" value={rows.length} />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="健康服务数"
                  value={rows.filter((r) => r.healthy).length}
                  styles={{ content: { color: '#16a34a' } }}
                />
              </Card>
            </Col>
            <Col xs={8}>
              <Card size="small">
                <Statistic
                  title="实时就绪 Pod 端点数"
                  value={totalReadyEndpoints}
                  styles={{ content: { color: '#1677ff' } }}
                />
              </Card>
            </Col>
          </Row>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {servicesQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="查询 Kubernetes Service 注册信息失败"
                description={servicesQuery.error.message}
              />
            )}
            <Table
              size="small"
              rowKey={(r) => `${r.namespace}:${r.name}`}
              loading={servicesQuery.isLoading}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 15, showSizeChanger: true }}
            />
          </>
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

            <Table
              size="small"
              rowKey={(ep) => `${ep.podUid || ep.podIp}:${ep.port}`}
              columns={endpointColumns}
              dataSource={selectedService.endpoints ?? []}
              pagination={false}
              locale={{ emptyText: '当前 Service 下暂无活跃 EndpointSlice 实例' }}
            />
          </Space>
        )}
      </Drawer>

      <PodLogDrawer open={logPod !== null} pod={logPod} onClose={() => setLogPod(null)} />
    </div>
  )
}
