import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  DatePicker,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd'
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LineChartOutlined,
  ReloadOutlined,
  SettingOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import {
  dtpApi,
  type DtpAuditRecord,
  type DtpExecutorSnapshot,
  type DtpMetricSeries,
} from '../api/dtpApi'

const { Title, Text } = Typography

function formatUtcToday(): string {
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function formatTime(value?: string | null): string {
  if (!value) return '-'
  const raw = value.trim()
  if (!raw) return '-'
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const parsed = new Date(hasOffset ? iso : `${iso}Z`)
  if (Number.isNaN(parsed.getTime())) return value
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(parsed)
  const map: Record<string, string> = {}
  for (const p of parts) map[p.type] = p.value
  if (map.year && map.month && map.day && map.hour && map.minute && map.second) {
    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`
  }
  return parsed.toLocaleString()
}

export function DtpWorkbenchPage() {
  const [messageApi, contextHolder] = message.useMessage()

  // Service health & apps/instances/executors
  const [serviceStatus, setServiceStatus] = useState<'loading' | 'online' | 'error'>('loading')
  const [serviceError, setServiceError] = useState<string>('')
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('')
  const [apps, setApps] = useState<string[]>([])
  const [selectedApp, setSelectedApp] = useState<string>('')
  const [instances, setInstances] = useState<string[]>([])
  const [selectedInstance, setSelectedInstance] = useState<string>('')
  const [executors, setExecutors] = useState<DtpExecutorSnapshot[]>([])
  const [loadingExecutors, setLoadingExecutors] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(true)

  // Resize / virtual-limit modal
  const [editingExecutor, setEditingExecutor] = useState<DtpExecutorSnapshot | null>(null)
  const [batchResize, setBatchResize] = useState(false)
  const [submittingResize, setSubmittingResize] = useState(false)
  const [resizeForm] = Form.useForm()

  // Metrics drawer
  const [metricsTarget, setMetricsTarget] = useState<DtpExecutorSnapshot | null>(null)
  const [metricsRange, setMetricsRange] = useState<string>('1h')
  const [metricsSeries, setMetricsSeries] = useState<DtpMetricSeries[]>([])
  const [loadingMetrics, setLoadingMetrics] = useState(false)

  // Audit events tab
  const [auditRecords, setAuditRecords] = useState<DtpAuditRecord[]>([])
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditPage, setAuditPage] = useState(1)
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditFilterApp, setAuditFilterApp] = useState<string>('')
  const [auditFilterExecutor, setAuditFilterExecutor] = useState<string>('')

  // Redis receipts tab
  const [redisDate, setRedisDate] = useState<string>(formatUtcToday())
  const [redisEvents, setRedisEvents] = useState<DtpAuditRecord[]>([])
  const [redisLoading, setRedisLoading] = useState(false)

  const loadApps = useCallback(async () => {
    try {
      const list = await dtpApi.listApps()
      const sorted = [...(Array.isArray(list) ? list : [])].sort()
      setApps(sorted)
      setServiceStatus('online')
      setServiceError('')
      setLastRefreshedAt(new Date().toLocaleTimeString())
      setSelectedApp((prev) => (prev && sorted.includes(prev) ? prev : sorted[0] ?? ''))
    } catch (err) {
      setServiceStatus('error')
      setServiceError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const loadInstances = useCallback(async (appName: string) => {
    if (!appName) {
      setInstances([])
      setSelectedInstance('')
      setExecutors([])
      return
    }
    try {
      const list = await dtpApi.listInstances(appName)
      const sorted = [...(Array.isArray(list) ? list : [])].sort()
      setInstances(sorted)
      setSelectedInstance((prev) => (prev && sorted.includes(prev) ? prev : sorted[0] ?? ''))
    } catch (err) {
      setServiceError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const loadExecutors = useCallback(async (appName: string, instanceId: string) => {
    if (!appName || !instanceId) {
      setExecutors([])
      return
    }
    setLoadingExecutors(true)
    try {
      const list = await dtpApi.listExecutors(appName, instanceId)
      setExecutors(Array.isArray(list) ? list : [])
      setLastRefreshedAt(new Date().toLocaleTimeString())
    } catch (err) {
      setServiceError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingExecutors(false)
    }
  }, [])

  const loadAuditEvents = useCallback(
    async (page = 1) => {
      setAuditLoading(true)
      try {
        const res = await dtpApi.queryAuditEvents({
          appName: auditFilterApp || undefined,
          executorName: auditFilterExecutor || undefined,
          page,
          size: 20,
        })
        setAuditRecords(res?.records ?? [])
        setAuditTotal(res?.total ?? 0)
        setAuditPage(res?.page ?? page)
      } catch (err) {
        messageApi.error(err instanceof Error ? err.message : '加载审计记录失败')
      } finally {
        setAuditLoading(false)
      }
    },
    [auditFilterApp, auditFilterExecutor, messageApi],
  )

  const loadRedisEvents = useCallback(
    async (appName: string, date: string) => {
      if (!appName || !date) {
        setRedisEvents([])
        return
      }
      setRedisLoading(true)
      try {
        const list = await dtpApi.queryRedisEvents(appName, date)
        setRedisEvents(Array.isArray(list) ? list : [])
      } catch (err) {
        messageApi.error(err instanceof Error ? err.message : '加载 Redis 回执失败')
      } finally {
        setRedisLoading(false)
      }
    },
    [messageApi],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadApps()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadApps])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInstances(selectedApp)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [selectedApp, loadInstances])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadExecutors(selectedApp, selectedInstance)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [selectedApp, selectedInstance, loadExecutors])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(() => {
      void loadApps()
      if (selectedApp && selectedInstance) {
        void loadExecutors(selectedApp, selectedInstance)
      }
    }, 10000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, loadApps, loadExecutors, selectedApp, selectedInstance])

  const openResizeModal = (record: DtpExecutorSnapshot) => {
    setEditingExecutor(record)
    setBatchResize(false)
    resizeForm.setFieldsValue({
      corePoolSize: record.corePoolSize ?? 4,
      maximumPoolSize: record.maximumPoolSize ?? 16,
      keepAliveSeconds: record.keepAliveSeconds ?? 60,
      allowCoreThreadTimeOut: record.allowCoreThreadTimeOut ?? false,
      queueCapacity: record.queueCapacity ?? undefined,
      concurrencyLimit: record.concurrencyLimit ?? 64,
    })
  }

  const handleResizeSubmit = async () => {
    if (!editingExecutor) return
    try {
      const values = await resizeForm.validateFields()
      setSubmittingResize(true)
      if (editingExecutor.virtual) {
        const outcome = await dtpApi.updateVirtualLimit(
          editingExecutor.appName,
          editingExecutor.instanceId,
          editingExecutor.executorName,
          { concurrencyLimit: values.concurrencyLimit },
        )
        messageApi.success(
          `虚拟线程并发上限已下发（订阅节点 ${outcome.subscriberCount}，事件 ${outcome.eventId}）`,
        )
      } else if (batchResize) {
        const outcome = await dtpApi.batchResizeExecutor(
          editingExecutor.appName,
          editingExecutor.executorName,
          {
            executorKind: editingExecutor.executorKind,
            corePoolSize: values.corePoolSize,
            maximumPoolSize: values.maximumPoolSize,
            keepAliveSeconds: values.keepAliveSeconds,
            allowCoreThreadTimeOut: values.allowCoreThreadTimeOut,
            queueCapacity: values.queueCapacity || null,
          },
        )
        messageApi.success(
          `全实例批量调参已下发（目标实例 ${outcome.targetInstances}，订阅 ${outcome.subscriberCount}）`,
        )
      } else {
        const outcome = await dtpApi.resizeExecutor(
          editingExecutor.appName,
          editingExecutor.instanceId,
          editingExecutor.executorName,
          {
            executorKind: editingExecutor.executorKind,
            corePoolSize: values.corePoolSize,
            maximumPoolSize: values.maximumPoolSize,
            keepAliveSeconds: values.keepAliveSeconds,
            allowCoreThreadTimeOut: values.allowCoreThreadTimeOut,
            queueCapacity: values.queueCapacity || null,
          },
        )
        messageApi.success(`线程池调参已下发（订阅节点 ${outcome.subscriberCount}）`)
      }
      setEditingExecutor(null)
      await loadExecutors(selectedApp, selectedInstance)
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return
      messageApi.error(err instanceof Error ? err.message : '下发调参失败')
    } finally {
      setSubmittingResize(false)
    }
  }

  const openMetricsDrawer = async (record: DtpExecutorSnapshot, range = metricsRange) => {
    setMetricsTarget(record)
    setLoadingMetrics(true)
    try {
      const data = await dtpApi.queryMetrics(record.appName, record.executorName, {
        instanceId: record.instanceId,
        range,
        step: range === '24h' ? '5m' : range === '6h' ? '2m' : '30s',
      })
      setMetricsSeries(Array.isArray(data) ? data : [])
    } catch (err) {
      messageApi.error(err instanceof Error ? err.message : '查询 Prometheus 指标失败')
      setMetricsSeries([])
    } finally {
      setLoadingMetrics(false)
    }
  }

  const summary = useMemo(() => {
    const activeThreads = executors.reduce(
      (acc, item) => acc + (item.virtual ? Number(item.runningTasks ?? 0) : Number(item.activeCount ?? 0)),
      0,
    )
    const rejectedTasks = executors.reduce((acc, item) => acc + Number(item.rejectedTasks ?? 0), 0)
    return { activeThreads, rejectedTasks }
  }, [executors])

  const executorColumns: ColumnsType<DtpExecutorSnapshot> = [
    {
      title: '执行器名称',
      dataIndex: 'executorName',
      key: 'executorName',
      render: (name: string, record) => (
        <Space direction="vertical" size={2}>
          <Text strong>{name}</Text>
          <Space size={4}>
            <Tag color={record.virtual ? 'purple' : 'blue'}>{record.executorKind || 'PLATFORM'}</Tag>
            {record.resizable && <Tag color="green">可动态调参</Tag>}
          </Space>
        </Space>
      ),
    },
    {
      title: '线程 / 并发状态',
      key: 'threads',
      render: (_, record) =>
        record.virtual ? (
          <Space direction="vertical" size={0}>
            <Text>
              运行中 <Text strong>{record.runningTasks ?? 0}</Text> / 上限{' '}
              <Text strong>{record.concurrencyLimit ?? '-'}</Text>
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              可用许可: {record.availablePermits ?? '-'}
            </Text>
          </Space>
        ) : (
          <Space direction="vertical" size={0}>
            <Text>
              活跃 <Text strong>{record.activeCount ?? 0}</Text> / 当前{' '}
              <Text strong>{record.poolSize ?? 0}</Text>
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Core {record.corePoolSize ?? '-'} · Max {record.maximumPoolSize ?? '-'} · Peak{' '}
              {record.largestPoolSize ?? '-'}
            </Text>
          </Space>
        ),
    },
    {
      title: '队列使用率',
      key: 'queue',
      render: (_, record) => {
        if (record.virtual) return <Text type="secondary">无界/虚拟调度</Text>
        const size = record.queueSize ?? 0
        const cap = record.queueCapacity ?? (record.remainingCapacity != null ? size + record.remainingCapacity : 0)
        const pct = cap > 0 ? Math.min(100, Math.round((size / cap) * 100)) : 0
        return (
          <div style={{ minWidth: 150 }}>
            <Text style={{ fontSize: 12 }}>
              {size} / {cap || '∞'} ({record.queueType || 'Queue'})
            </Text>
            {cap > 0 && (
              <Progress
                percent={pct}
                size="small"
                status={pct >= 85 ? 'exception' : pct >= 60 ? 'active' : 'normal'}
              />
            )}
          </div>
        )
      },
    },
    {
      title: '任务统计',
      key: 'tasks',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text style={{ fontSize: 12 }}>
            已完成: {record.completedTaskCount ?? 0} · 提交: {record.submittedTasks ?? record.taskCount ?? 0}
          </Text>
          <Space size={8}>
            <Text type={(record.rejectedTasks ?? 0) > 0 ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
              拒绝: {record.rejectedTasks ?? 0}
            </Text>
            <Text type={(record.failedTasks ?? 0) > 0 ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
              失败: {record.failedTasks ?? 0}
            </Text>
          </Space>
        </Space>
      ),
    },
    {
      title: '最近上报',
      dataIndex: 'reportTime',
      key: 'reportTime',
      render: (val: string) => <Text type="secondary">{formatTime(val)}</Text>,
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Space>
          <Button
            size="small"
            icon={<LineChartOutlined />}
            onClick={() => void openMetricsDrawer(record)}
          >
            指标
          </Button>
          {(record.resizable || record.virtual) && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SettingOutlined />}
              onClick={() => openResizeModal(record)}
            >
              调参
            </Button>
          )}
        </Space>
      ),
    },
  ]

  const auditColumns: ColumnsType<DtpAuditRecord> = [
    {
      title: '时间',
      dataIndex: 'occurredAt',
      key: 'occurredAt',
      width: 180,
      render: (val: string) => formatTime(val),
    },
    { title: '应用', dataIndex: 'appName', key: 'appName', width: 150 },
    { title: '实例', dataIndex: 'instanceId', key: 'instanceId', width: 180, ellipsis: true },
    { title: '执行器', dataIndex: 'executorName', key: 'executorName', width: 160 },
    {
      title: '操作类型',
      dataIndex: 'operationType',
      key: 'operationType',
      width: 140,
      render: (v: string) => <Tag color="geekblue">{v}</Tag>,
    },
    { title: '操作人', dataIndex: 'operator', key: 'operator', width: 130 },
    {
      title: '结果',
      dataIndex: 'success',
      key: 'success',
      width: 100,
      render: (ok: boolean) =>
        ok ? (
          <Tag icon={<CheckCircleOutlined />} color="success">
            成功
          </Tag>
        ) : (
          <Tag icon={<CloseCircleOutlined />} color="error">
            失败
          </Tag>
        ),
    },
    {
      title: '链路 / 备注',
      key: 'trace',
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          {r.traceUrl ? (
            <a href={r.traceUrl} target="_blank" rel="noreferrer">
              查看 Trace ({r.traceId?.slice(0, 8) || 'Grafana'})
            </a>
          ) : (
            <Text type="secondary">{r.traceId || '-'}</Text>
          )}
          {r.errorMessage && <Text type="danger">{r.errorMessage}</Text>}
        </Space>
      ),
    },
  ]

  return (
    <div style={{ padding: 24, maxWidth: 1440, margin: '0 auto' }}>
      {contextHolder}
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Space align="center" size={12}>
            <ThunderboltOutlined style={{ fontSize: 24, color: '#1677ff' }} />
            <div>
              <Title level={4} style={{ margin: 0 }}>
                天璇 · 动态线程池与运行治理
              </Title>
              <Text type="secondary">
                实时监控各微服务 DTP 执行器状态、Prometheus 趋势指标与动态调参审计
              </Text>
            </div>
          </Space>
        </Col>
        <Col>
          <Space size={16}>
            <Badge
              status={
                serviceStatus === 'online'
                  ? 'success'
                  : serviceStatus === 'error'
                    ? 'error'
                    : 'processing'
              }
              text={
                serviceStatus === 'online'
                  ? `天璇服务在线${lastRefreshedAt ? ` · ${lastRefreshedAt}` : ''}`
                  : serviceStatus === 'error'
                    ? '天璇服务异常'
                    : '检查服务状态中...'
              }
            />
            <Space size={6}>
              <Text type="secondary">自动刷新(10s)</Text>
              <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
            </Space>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                void loadApps()
                if (selectedApp && selectedInstance) {
                  void loadExecutors(selectedApp, selectedInstance)
                }
              }}
            >
              立即刷新
            </Button>
          </Space>
        </Col>
      </Row>

      {serviceError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="无法连接天璇后端服务（tianxuan-service）"
          description={serviceError}
        />
      )}

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="已接入 DTP 应用" value={apps.length} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="当前应用在线实例" value={instances.length} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="当前实例执行器数" value={executors.length} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="活跃线程 / 累计拒绝"
              value={summary.activeThreads}
              suffix={
                <Text type={summary.rejectedTasks > 0 ? 'danger' : 'secondary'} style={{ fontSize: 14 }}>
                  / {summary.rejectedTasks} 拒绝
                </Text>
              }
            />
          </Card>
        </Col>
      </Row>

      <Card>
        <Tabs
          defaultActiveKey="executors"
          onChange={(key) => {
            if (key === 'audit') void loadAuditEvents(1)
            if (key === 'redis' && selectedApp) void loadRedisEvents(selectedApp, redisDate)
          }}
          items={[
            {
              key: 'executors',
              label: '实时线程池监控',
              children: (
                <>
                  <Space wrap style={{ marginBottom: 16 }}>
                    <Space>
                      <Text>应用：</Text>
                      <Select
                        style={{ minWidth: 220 }}
                        placeholder="选择已上报 DTP 应用"
                        value={selectedApp || undefined}
                        options={apps.map((a) => ({ label: a, value: a }))}
                        onChange={(v) => setSelectedApp(v)}
                      />
                    </Space>
                    <Space>
                      <Text>实例：</Text>
                      <Select
                        style={{ minWidth: 280 }}
                        placeholder="选择运行实例"
                        value={selectedInstance || undefined}
                        options={instances.map((i) => ({ label: i, value: i }))}
                        onChange={(v) => setSelectedInstance(v)}
                      />
                    </Space>
                  </Space>
                  <Table
                    rowKey={(r) => `${r.appName}:${r.instanceId}:${r.executorName}`}
                    loading={loadingExecutors}
                    columns={executorColumns}
                    dataSource={executors}
                    pagination={false}
                    locale={{
                      emptyText: apps.length
                        ? '当前实例暂无已上报的动态线程池快照'
                        : '天璇服务运行正常，当前暂无业务应用上报 DTP 线程池（服务启动并开启 DTP 后将自动出现）',
                    }}
                  />
                </>
              ),
            },
            {
              key: 'audit',
              label: 'PostgreSQL 治理审计',
              children: (
                <>
                  <Space wrap style={{ marginBottom: 16 }}>
                    <Select
                      allowClear
                      style={{ minWidth: 200 }}
                      placeholder="按应用筛选"
                      value={auditFilterApp || undefined}
                      options={apps.map((a) => ({ label: a, value: a }))}
                      onChange={(v) => setAuditFilterApp(v ?? '')}
                    />
                    <Input
                      allowClear
                      style={{ width: 200 }}
                      placeholder="按执行器名筛选"
                      value={auditFilterExecutor}
                      onChange={(e) => setAuditFilterExecutor(e.target.value)}
                    />
                    <Button type="primary" onClick={() => void loadAuditEvents(1)}>
                      查询
                    </Button>
                  </Space>
                  <Table
                    rowKey={(r, idx) => String(r.id ?? r.eventId ?? idx)}
                    loading={auditLoading}
                    columns={auditColumns}
                    dataSource={auditRecords}
                    pagination={{
                      current: auditPage,
                      total: auditTotal,
                      pageSize: 20,
                      onChange: (p) => void loadAuditEvents(p),
                    }}
                  />
                </>
              ),
            },
            {
              key: 'redis',
              label: 'Redis 实时执行回执',
              children: (
                <>
                  <Space wrap style={{ marginBottom: 16 }}>
                    <Select
                      style={{ minWidth: 200 }}
                      placeholder="选择应用"
                      value={selectedApp || undefined}
                      options={apps.map((a) => ({ label: a, value: a }))}
                      onChange={(v) => setSelectedApp(v)}
                    />
                    <DatePicker
                      onChange={(_, str) => {
                        if (typeof str === 'string' && str) {
                          setRedisDate(str.replaceAll('-', ''))
                        }
                      }}
                    />
                    <Input
                      style={{ width: 130 }}
                      value={redisDate}
                      onChange={(e) => setRedisDate(e.target.value)}
                      placeholder="yyyyMMdd"
                    />
                    <Button
                      type="primary"
                      disabled={!selectedApp}
                      onClick={() => void loadRedisEvents(selectedApp, redisDate)}
                    >
                      查询回执
                    </Button>
                  </Space>
                  <Table
                    rowKey={(r, idx) => String(r.eventId ?? idx)}
                    loading={redisLoading}
                    columns={auditColumns}
                    dataSource={redisEvents}
                    pagination={false}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={
          editingExecutor
            ? `动态调参 · ${editingExecutor.appName} / ${editingExecutor.executorName}`
            : '动态调参'
        }
        open={Boolean(editingExecutor)}
        onCancel={() => setEditingExecutor(null)}
        onOk={() => void handleResizeSubmit()}
        confirmLoading={submittingResize}
        okText="下发配置"
      >
        {editingExecutor && (
          <Form form={resizeForm} layout="vertical">
            {editingExecutor.virtual ? (
              <Form.Item
                label="虚拟线程并发上限 (concurrencyLimit)"
                name="concurrencyLimit"
                rules={[{ required: true, message: '请输入正整数并发上限' }]}
              >
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            ) : (
              <>
                <Form.Item label="生效范围">
                  <Space>
                    <Switch checked={batchResize} onChange={setBatchResize} />
                    <Text>
                      {batchResize
                        ? `批量下发到 ${editingExecutor.appName} 全部在线实例`
                        : `仅下发到当前实例 (${editingExecutor.instanceId})`}
                    </Text>
                  </Space>
                </Form.Item>
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item
                      label="核心线程数 (corePoolSize)"
                      name="corePoolSize"
                      rules={[{ required: true, message: '必填' }]}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      label="最大线程数 (maximumPoolSize)"
                      name="maximumPoolSize"
                      rules={[{ required: true, message: '必填' }]}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item label="空闲回收时间 (keepAliveSeconds)" name="keepAliveSeconds">
                      <InputNumber min={0} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="队列容量 (queueCapacity，可选)" name="queueCapacity">
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item
                  label="允许核心线程超时回收"
                  name="allowCoreThreadTimeOut"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </>
            )}
          </Form>
        )}
      </Modal>

      <Drawer
        title={
          metricsTarget
            ? `Prometheus 指标趋势 · ${metricsTarget.appName} / ${metricsTarget.executorName}`
            : 'Prometheus 指标趋势'
        }
        width={680}
        open={Boolean(metricsTarget)}
        onClose={() => setMetricsTarget(null)}
        extra={
          <Select
            size="small"
            value={metricsRange}
            options={[
              { label: '最近 15 分钟', value: '15m' },
              { label: '最近 1 小时', value: '1h' },
              { label: '最近 6 小时', value: '6h' },
              { label: '最近 24 小时', value: '24h' },
            ]}
            onChange={(val) => {
              setMetricsRange(val)
              if (metricsTarget) void openMetricsDrawer(metricsTarget, val)
            }}
          />
        }
      >
        {loadingMetrics ? (
          <Text type="secondary">加载指标序列中...</Text>
        ) : metricsSeries.length === 0 ? (
          <Alert
            type="info"
            showIcon
            message="暂无历史趋势数据"
            description="Prometheus 采集该执行器指标后将在此展示各时间序列的采样点与极值。"
          />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {metricsSeries.map((series) => {
              const pts = series.points ?? []
              const latest = pts.length > 0 ? pts[pts.length - 1] : null
              const maxVal = pts.reduce((m, p) => Math.max(m, p.value), 0)
              return (
                <Card key={series.metricKey} size="small" title={series.metricName || series.metricKey}>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Statistic title="最新值" value={latest ? latest.value : '-'} precision={2} />
                    </Col>
                    <Col span={8}>
                      <Statistic title="区间峰值" value={maxVal} precision={2} />
                    </Col>
                    <Col span={8}>
                      <Statistic title="采样点数" value={pts.length} />
                    </Col>
                  </Row>
                </Card>
              )
            })}
          </Space>
        )}
      </Drawer>
    </div>
  )
}
