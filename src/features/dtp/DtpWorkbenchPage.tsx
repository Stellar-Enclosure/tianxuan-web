import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LineChartOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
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
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  dtpApi,
  type DtpAuditRecord,
  type DtpExecutorSnapshot,
  type DtpMetricSeries,
} from './api'
import { useTianxuanAccess } from '../../app/access'

const { Text } = Typography

const EXECUTOR_MODEL_OPTIONS = [
  { label: '平台线程池 (PLATFORM)', value: 'PLATFORM' },
  { label: '虚拟线程 (VIRTUAL)', value: 'VIRTUAL' },
] as const

const RESIZABLE_FILTER_OPTIONS = [
  { label: '可动态调参', value: 'true' },
  { label: '只读', value: 'false' },
] as const

const AUDIT_SUCCESS_OPTIONS = [
  { label: '成功', value: 'true' },
  { label: '失败', value: 'false' },
] as const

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

export function DtpWorkbenchPage({ auditOnly = false }: { auditOnly?: boolean } = {}) {
  const { allowsAction, pageCodes } = useTianxuanAccess()
  const canReadExecutors = !auditOnly && (pageCodes === undefined || pageCodes.includes('tianxuan.page.dtp.executors'))
  const canTune = canReadExecutors && allowsAction('tianxuan.page.dashboard', 'tianxuan:dtp:tune')
  const canReadAudit = pageCodes === undefined || pageCodes.includes('tianxuan.page.dtp.audit')
  const [messageApi, contextHolder] = message.useMessage()
  const [activeTab, setActiveTab] = useState<'executors' | 'audit' | 'redis'>(auditOnly ? 'audit' : 'executors')
  const initialAuditLoaded = useRef(false)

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

  // Executor search & client pagination
  const [draftExecKeyword, setDraftExecKeyword] = useState<string>('')
  const [execKeyword, setExecKeyword] = useState<string>('')
  const [draftExecModel, setDraftExecModel] = useState<string>('')
  const [execModel, setExecModel] = useState<string>('')
  const [execPage, setExecPage] = useState<number>(1)
  const [execPageSize, setExecPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)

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
  const [auditPageSize, setAuditPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditFilterApp, setAuditFilterApp] = useState<string>('')
  const [auditFilterExecutor, setAuditFilterExecutor] = useState<string>('')

  // Redis receipts tab
  const [redisDate, setRedisDate] = useState<string>(formatUtcToday())
  const [redisEvents, setRedisEvents] = useState<DtpAuditRecord[]>([])
  const [redisLoading, setRedisLoading] = useState(false)
  const [redisPage, setRedisPage] = useState<number>(1)
  const [redisPageSize, setRedisPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)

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
    async (
      page = 1,
      size = auditPageSize,
      overrides?: { appName?: string; executorName?: string },
    ) => {
      if (!canReadAudit) return
      const nextApp = overrides !== undefined ? overrides.appName : auditFilterApp
      const nextExec = overrides !== undefined ? overrides.executorName : auditFilterExecutor
      setAuditLoading(true)
      try {
        const res = await dtpApi.queryAuditEvents({
          appName: nextApp?.trim() || undefined,
          executorName: nextExec?.trim() || undefined,
          page,
          size,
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
    [auditFilterApp, auditFilterExecutor, auditPageSize, canReadAudit, messageApi],
  )

  const loadRedisEvents = useCallback(
    async (appName: string, date: string) => {
      if (!canReadAudit) return
      if (!appName.trim() || !date) {
        setRedisEvents([])
        return
      }
      setRedisLoading(true)
      try {
        const list = await dtpApi.queryRedisEvents(appName.trim(), date)
        setRedisEvents(Array.isArray(list) ? list : [])
        setRedisPage(1)
      } catch (err) {
        messageApi.error(err instanceof Error ? err.message : '加载 Redis 回执失败')
      } finally {
        setRedisLoading(false)
      }
    },
    [canReadAudit, messageApi],
  )

  useEffect(() => {
    if (!canReadExecutors) return
    const timer = window.setTimeout(() => {
      void loadApps()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [canReadExecutors, loadApps])

  useEffect(() => {
    if (!canReadExecutors) return
    const timer = window.setTimeout(() => {
      void loadInstances(selectedApp)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [canReadExecutors, selectedApp, loadInstances])

  useEffect(() => {
    if (!canReadExecutors) return
    const timer = window.setTimeout(() => {
      void loadExecutors(selectedApp, selectedInstance)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [canReadExecutors, selectedApp, selectedInstance, loadExecutors])

  useEffect(() => {
    if (!canReadExecutors || !autoRefresh) return
    const timer = window.setInterval(() => {
      void loadApps()
      if (selectedApp && selectedInstance) {
        void loadExecutors(selectedApp, selectedInstance)
      }
    }, 10000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, canReadExecutors, loadApps, loadExecutors, selectedApp, selectedInstance])

  useEffect(() => {
    if (!auditOnly || !canReadAudit || initialAuditLoaded.current) return
    const timer = window.setTimeout(() => {
      initialAuditLoaded.current = true
      void loadAuditEvents(1, auditPageSize, { appName: '', executorName: '' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [auditOnly, auditPageSize, canReadAudit, loadAuditEvents])

  const openResizeModal = useCallback(
    (record: DtpExecutorSnapshot) => {
      if (!canTune) return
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
    },
    [canTune, resizeForm],
  )

  const handleResizeSubmit = async () => {
    if (!editingExecutor || !canTune) return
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

  const openMetricsDrawer = useCallback(
    async (record: DtpExecutorSnapshot, range = metricsRange) => {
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
    },
    [messageApi, metricsRange],
  )

  const filteredExecutors = useMemo(() => {
    const kw = execKeyword.trim().toLowerCase()
    return executors.filter((item) => {
      if (execModel === 'VIRTUAL' && !item.virtual) return false
      if (execModel === 'PLATFORM' && item.virtual) return false
      if (kw && !item.executorName.toLowerCase().includes(kw)) return false
      return true
    })
  }, [executors, execKeyword, execModel])

  const pagedExecutors = useMemo(() => {
    const start = (execPage - 1) * execPageSize
    return filteredExecutors.slice(start, start + execPageSize)
  }, [filteredExecutors, execPage, execPageSize])

  const pagedRedisEvents = useMemo(() => {
    const start = (redisPage - 1) * redisPageSize
    return redisEvents.slice(start, start + redisPageSize)
  }, [redisEvents, redisPage, redisPageSize])

  const summary = useMemo(() => {
    const activeThreads = executors.reduce(
      (acc, item) =>
        acc + (item.virtual ? Number(item.runningTasks ?? 0) : Number(item.activeCount ?? 0)),
      0,
    )
    const rejectedTasks = executors.reduce((acc, item) => acc + Number(item.rejectedTasks ?? 0), 0)
    return { activeThreads, rejectedTasks }
  }, [executors])

  const executorColumns = useMemo<WorkspaceTableColumn<DtpExecutorSnapshot>[]>(
    () => [
      {
        title: '执行器名称',
        dataIndex: 'executorName',
        key: 'executorName',
        fieldType: 'text',
        strong: true,
        width: 210,
      },
      {
        title: '调度模型',
        dataIndex: 'executorKind',
        key: 'executorKind',
        fieldType: 'enum',
        filterOptions: EXECUTOR_MODEL_OPTIONS,
        filterValue: (r) => (r.virtual ? 'VIRTUAL' : 'PLATFORM'),
        width: 135,
        render: (_, record) => (
          <Tag color={record.virtual ? 'purple' : 'blue'} style={{ margin: 0 }}>
            {record.executorKind || (record.virtual ? 'VIRTUAL' : 'PLATFORM')}
          </Tag>
        ),
      },
      {
        title: '调参能力',
        dataIndex: 'resizable',
        key: 'resizable',
        fieldType: 'enum',
        filterOptions: RESIZABLE_FILTER_OPTIONS,
        filterValue: (r) => String(Boolean(r.resizable || r.virtual)),
        width: 110,
        render: (_, record) =>
          record.resizable || record.virtual ? (
            <Tag color="green" style={{ margin: 0 }}>
              可动态调参
            </Tag>
          ) : (
            <Tag style={{ margin: 0 }}>只读</Tag>
          ),
      },
      {
        title: '线程 / 并发状态',
        key: 'threads',
        fieldType: 'number',
        align: 'right',
        width: 230,
        sortValue: (r) => (r.virtual ? Number(r.runningTasks ?? 0) : Number(r.activeCount ?? 0)),
        filterValue: (r) => (r.virtual ? Number(r.runningTasks ?? 0) : Number(r.activeCount ?? 0)),
        render: (_, record) =>
          record.virtual ? (
            <WorkspaceEllipsisText
              value={`运行 ${record.runningTasks ?? 0} / 上限 ${record.concurrencyLimit ?? '-'} (余 ${record.availablePermits ?? '-'})`}
              mono
            />
          ) : (
            <WorkspaceEllipsisText
              value={`活跃 ${record.activeCount ?? 0} / 池 ${record.poolSize ?? 0} (Core ${record.corePoolSize ?? '-'} · Max ${record.maximumPoolSize ?? '-'})`}
              mono
            />
          ),
      },
      {
        title: '队列使用率',
        key: 'queue',
        fieldType: 'number',
        align: 'right',
        width: 200,
        sortValue: (r) => Number(r.queueSize ?? 0),
        filterValue: (r) => Number(r.queueSize ?? 0),
        render: (_, record) => {
          if (record.virtual) return <Text type="secondary">无界/虚拟调度</Text>
          const size = record.queueSize ?? 0
          const cap =
            record.queueCapacity ??
            (record.remainingCapacity != null ? size + record.remainingCapacity : 0)
          const pct = cap > 0 ? Math.min(100, Math.round((size / cap) * 100)) : 0
          return (
            <Space size={8}>
              <Text style={{ fontSize: 12 }}>
                {size}/{cap || '∞'}
              </Text>
              {cap > 0 && (
                <div style={{ width: 80 }}>
                  <Progress
                    percent={pct}
                    size="small"
                    showInfo={false}
                    status={pct >= 85 ? 'exception' : pct >= 60 ? 'active' : 'normal'}
                  />
                </div>
              )}
            </Space>
          )
        },
      },
      {
        title: '任务统计 (完成 / 拒绝 / 失败)',
        key: 'tasks',
        fieldType: 'number',
        align: 'right',
        width: 220,
        sortValue: (r) => Number(r.completedTaskCount ?? 0),
        filterValue: (r) => Number(r.completedTaskCount ?? 0),
        render: (_, record) => (
          <Space size={6}>
            <Text style={{ fontSize: 12 }}>完成 {record.completedTaskCount ?? 0}</Text>
            <Tag color={(record.rejectedTasks ?? 0) > 0 ? 'error' : 'default'} style={{ margin: 0 }}>
              拒 {record.rejectedTasks ?? 0}
            </Tag>
            <Tag color={(record.failedTasks ?? 0) > 0 ? 'warning' : 'default'} style={{ margin: 0 }}>
              败 {record.failedTasks ?? 0}
            </Tag>
          </Space>
        ),
      },
      {
        title: '最近上报',
        dataIndex: 'reportTime',
        key: 'reportTime',
        fieldType: 'datetime',
        width: 170,
        render: (val: string) => <WorkspaceEllipsisText value={formatTime(val)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 155,
        render: (_, record) => (
          <>
            <Button
              size="small"
              icon={<LineChartOutlined />}
              onClick={() => void openMetricsDrawer(record)}
            >
              指标
            </Button>
            {canTune && (record.resizable || record.virtual) && (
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
          </>
        ),
      },
    ],
    [canTune, openMetricsDrawer, openResizeModal],
  )

  const auditColumns = useMemo<WorkspaceTableColumn<DtpAuditRecord>[]>(
    () => [
      {
        title: '时间',
        dataIndex: 'occurredAt',
        key: 'occurredAt',
        fieldType: 'datetime',
        width: 175,
        render: (val: string) => <WorkspaceEllipsisText value={formatTime(val)} mono />,
      },
      {
        title: '应用',
        dataIndex: 'appName',
        key: 'appName',
        fieldType: 'text',
        width: 150,
      },
      {
        title: '实例',
        dataIndex: 'instanceId',
        key: 'instanceId',
        fieldType: 'text',
        mono: true,
        width: 185,
      },
      {
        title: '执行器',
        dataIndex: 'executorName',
        key: 'executorName',
        fieldType: 'text',
        strong: true,
        width: 160,
      },
      {
        title: '操作类型',
        dataIndex: 'operationType',
        key: 'operationType',
        fieldType: 'enum',
        width: 150,
        render: (v: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {v}
          </Tag>
        ),
      },
      {
        title: '操作人',
        dataIndex: 'operator',
        key: 'operator',
        fieldType: 'text',
        width: 125,
      },
      {
        title: '结果',
        dataIndex: 'success',
        key: 'success',
        fieldType: 'enum',
        filterOptions: AUDIT_SUCCESS_OPTIONS,
        filterValue: (r) => String(r.success),
        width: 100,
        render: (ok: boolean) =>
          ok ? (
            <Tag icon={<CheckCircleOutlined />} color="success" style={{ margin: 0 }}>
              成功
            </Tag>
          ) : (
            <Tag icon={<CloseCircleOutlined />} color="error" style={{ margin: 0 }}>
              失败
            </Tag>
          ),
      },
      {
        title: '链路 / 备注',
        key: 'trace',
        fieldType: 'text',
        width: 220,
        filterValue: (r) => r.traceId ?? r.errorMessage ?? '',
        sortValue: (r) => r.traceId ?? r.errorMessage ?? '',
        render: (_, r) => (
          <Space size={6}>
            {r.traceUrl ? (
              <a href={r.traceUrl} target="_blank" rel="noreferrer">
                Trace ({r.traceId?.slice(0, 8) || 'Grafana'})
              </a>
            ) : (
              <WorkspaceEllipsisText value={r.traceId || undefined} mono maxWidth={140} />
            )}
            {r.errorMessage && (
              <WorkspaceEllipsisText
                value={r.errorMessage}
                style={{ color: '#dc2626' }}
                maxWidth={140}
              />
            )}
          </Space>
        ),
      },
    ],
    [],
  )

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
      {serviceError && (
        <Alert
          type="error"
          showIcon
          style={{ flex: '0 0 auto', marginBottom: 8 }}
          title="无法连接天璇后端服务（tianxuan-service）"
          description={serviceError}
        />
      )}

      <div style={{ flex: '0 0 auto' }}>
        <Tabs
          activeKey={activeTab}
          size="small"
          tabBarStyle={{ marginBottom: 8 }}
          onChange={(key) => {
            if (key === 'executors' ? !canReadExecutors : !canReadAudit) return
            const next = key as 'executors' | 'audit' | 'redis'
            setActiveTab(next)
            if (next === 'audit') void loadAuditEvents(1, auditPageSize)
            if (next === 'redis' && selectedApp) void loadRedisEvents(selectedApp, redisDate)
          }}
          tabBarExtraContent={canReadExecutors && (
            <Space size={12}>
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
                    ? `在线${lastRefreshedAt ? ` · ${lastRefreshedAt}` : ''}`
                    : serviceStatus === 'error'
                      ? '服务异常'
                      : '检查中...'
                }
              />
              <Space size={4}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  自动刷新(10s)
                </Text>
                <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
              </Space>
            </Space>
          )}
          items={[
            ...(canReadExecutors ? [{ key: 'executors', label: '实时线程池监控' }] : []),
            { key: 'audit', label: 'PostgreSQL 治理审计', disabled: !canReadAudit },
            { key: 'redis', label: 'Redis 实时执行回执', disabled: !canReadAudit },
          ]}
        />
      </div>

      {canReadExecutors && activeTab === 'executors' && (
        <WorkspaceList
          ariaLabel="动态线程池实时监控"
          preserveTableOnEmpty
          search={{
            fields: [
              {
                key: 'app',
                label: '应用',
                control: (
                  <Select
                    aria-label="应用"
                    style={{ width: '100%' }}
                    placeholder="请选择"
                    value={selectedApp || undefined}
                    options={apps.map((a) => ({ label: a, value: a }))}
                    onChange={(v) => {
                      setSelectedApp(v)
                      setExecPage(1)
                    }}
                  />
                ),
              },
              {
                key: 'instance',
                label: '运行实例',
                control: (
                  <Select
                    aria-label="运行实例"
                    style={{ width: '100%' }}
                    placeholder="请选择"
                    value={selectedInstance || undefined}
                    options={instances.map((i) => ({ label: i, value: i }))}
                    onChange={(v) => {
                      setSelectedInstance(v)
                      setExecPage(1)
                    }}
                  />
                ),
              },
              {
                key: 'model',
                label: '调度模型',
                control: (
                  <Select
                    aria-label="调度模型"
                    allowClear
                    style={{ width: '100%' }}
                    placeholder="请选择"
                    value={draftExecModel || undefined}
                    options={[...EXECUTOR_MODEL_OPTIONS]}
                    onChange={(v) => {
                      const next = v ?? ''
                      setDraftExecModel(next)
                      setExecModel(next)
                      setExecPage(1)
                    }}
                  />
                ),
              },
              {
                key: 'keyword',
                label: '执行器名称',
                control: (
                  <Input
                    aria-label="执行器名称"
                    allowClear
                    placeholder="请输入"
                    value={draftExecKeyword}
                    onChange={(e) => {
                      const v = e.target.value
                      setDraftExecKeyword(v)
                      if (!v) {
                        setExecKeyword('')
                        setExecPage(1)
                      }
                    }}
                  />
                ),
              },
            ],
            loading: loadingExecutors,
            onSearch: () => {
              setExecModel(draftExecModel)
              setExecKeyword(draftExecKeyword.trim())
              setExecPage(1)
              if (selectedApp && selectedInstance) {
                void loadExecutors(selectedApp, selectedInstance)
              }
            },
            onReset: () => {
              setDraftExecModel('')
              setExecModel('')
              setDraftExecKeyword('')
              setExecKeyword('')
              setExecPage(1)
            },
          }}
          actions={
            <Space wrap>
              <Button
                icon={<ReloadOutlined />}
                loading={loadingExecutors}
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
          }
          footer={
            <span>
              应用 <strong>{apps.length}</strong> · 实例 <strong>{instances.length}</strong> · 执行器{' '}
              <strong>{filteredExecutors.length}</strong> · 活跃线程{' '}
              <strong>{summary.activeThreads}</strong> · 拒绝{' '}
              <strong style={{ color: summary.rejectedTasks > 0 ? '#dc2626' : undefined }}>
                {summary.rejectedTasks}
              </strong>
            </span>
          }
          pageState={{
            loading: false,
            error: null,
            empty: false,
          }}
          pagination={{
            mode: 'page',
            current: execPage,
            pageSize: execPageSize,
            total: filteredExecutors.length,
            showSizeChanger: true,
            pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
            onChange: (nextPage, nextSize) => {
              if (nextSize !== execPageSize) {
                setExecPageSize(nextSize)
                setExecPage(1)
              } else {
                setExecPage(nextPage)
              }
            },
          }}
          table={
            <WorkspaceTable<DtpExecutorSnapshot>
              rowKey={(r) => `${r.appName}:${r.instanceId}:${r.executorName}`}
              loading={loadingExecutors}
              columns={executorColumns}
              dataSource={pagedExecutors}
              locale={{
                emptyText: apps.length
                  ? '当前实例暂无已上报的动态线程池快照'
                  : '天璇服务运行正常，当前暂无业务应用上报 DTP 线程池（服务启动并开启 DTP 后将自动出现）',
              }}
            />
          }
        />
      )}

      {canReadAudit && activeTab === 'audit' && (
        <WorkspaceList
          ariaLabel="PostgreSQL 动态线程池治理审计"
          preserveTableOnEmpty
          search={{
            fields: [
              {
                key: 'auditApp',
                label: '应用',
                control: canReadExecutors ? (
                  <Select
                    aria-label="应用"
                    allowClear
                    style={{ width: '100%' }}
                    placeholder="请选择"
                    value={auditFilterApp || undefined}
                    options={apps.map((a) => ({ label: a, value: a }))}
                    onChange={(v) => setAuditFilterApp(v ?? '')}
                  />
                ) : (
                  <Input aria-label="应用" allowClear placeholder="请输入应用名称"
                    value={auditFilterApp} onChange={(e) => setAuditFilterApp(e.target.value)} />
                ),
              },
              {
                key: 'auditExecutor',
                label: '执行器名称',
                control: (
                  <Input
                    aria-label="执行器名称"
                    allowClear
                    placeholder="请输入"
                    value={auditFilterExecutor}
                    onChange={(e) => setAuditFilterExecutor(e.target.value)}
                  />
                ),
              },
            ],
            loading: auditLoading,
            onSearch: () => void loadAuditEvents(1, auditPageSize),
            onReset: () => {
              setAuditFilterApp('')
              setAuditFilterExecutor('')
              void loadAuditEvents(1, auditPageSize, { appName: '', executorName: '' })
            },
          }}
          actions={
            <Space wrap>
              <Button
                icon={<ReloadOutlined />}
                loading={auditLoading}
                onClick={() => void loadAuditEvents(auditPage, auditPageSize)}
              >
                刷新
              </Button>
            </Space>
          }
          pageState={{
            loading: false,
            error: null,
            empty: false,
          }}
          pagination={{
            mode: 'page',
            current: auditPage,
            pageSize: auditPageSize,
            total: auditTotal,
            showSizeChanger: true,
            pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
            onChange: (nextPage, nextSize) => {
              if (nextSize !== auditPageSize) {
                setAuditPageSize(nextSize)
                void loadAuditEvents(1, nextSize)
              } else {
                void loadAuditEvents(nextPage, nextSize)
              }
            },
          }}
          table={
            <WorkspaceTable<DtpAuditRecord>
              rowKey={(r) =>
                String(
                  r.id ??
                    r.eventId ??
                    `${r.occurredAt ?? ''}:${r.appName}:${r.instanceId ?? ''}:${r.executorName}`,
                )
              }
              loading={auditLoading}
              locale={{ emptyText: '暂无治理审计记录' }}
              columns={auditColumns}
              dataSource={auditRecords}
            />
          }
        />
      )}

      {canReadAudit && activeTab === 'redis' && (
        <WorkspaceList
          ariaLabel="Redis 实时执行回执"
          preserveTableOnEmpty
          search={{
            fields: [
              {
                key: 'redisApp',
                label: '应用',
                control: canReadExecutors ? (
                  <Select
                    aria-label="应用"
                    style={{ width: '100%' }}
                    placeholder="请选择"
                    value={selectedApp || undefined}
                    options={apps.map((a) => ({ label: a, value: a }))}
                    onChange={(v) => setSelectedApp(v)}
                  />
                ) : (
                  <Input aria-label="应用" allowClear placeholder="请输入应用名称"
                    value={selectedApp} onChange={(e) => setSelectedApp(e.target.value)} />
                ),
              },
              {
                key: 'redisDatePicker',
                label: '选择日期',
                control: (
                  <DatePicker
                    aria-label="选择日期"
                    placeholder="请选择"
                    style={{ width: '100%' }}
                    onChange={(_, str) => {
                      if (typeof str === 'string' && str) {
                        setRedisDate(str.replaceAll('-', ''))
                      }
                    }}
                  />
                ),
              },
              {
                key: 'redisDateInput',
                label: '日期编码',
                control: (
                  <Input
                    aria-label="日期编码"
                    value={redisDate}
                    onChange={(e) => setRedisDate(e.target.value)}
                    placeholder="yyyyMMdd"
                  />
                ),
              },
            ],
            searchLabel: '查询回执',
            loading: redisLoading,
            onSearch: () => {
              if (selectedApp) void loadRedisEvents(selectedApp, redisDate)
            },
            onReset: () => {
              const today = formatUtcToday()
              setRedisDate(today)
              if (selectedApp) void loadRedisEvents(selectedApp, today)
            },
          }}
          actions={
            <Space wrap>
              <Button
                icon={<ReloadOutlined />}
                disabled={!selectedApp.trim()}
                loading={redisLoading}
                onClick={() => void loadRedisEvents(selectedApp, redisDate)}
              >
                刷新
              </Button>
            </Space>
          }
          pageState={{
            loading: false,
            error: null,
            empty: false,
          }}
          pagination={{
            mode: 'page',
            current: redisPage,
            pageSize: redisPageSize,
            total: redisEvents.length,
            showSizeChanger: true,
            pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
            onChange: (nextPage, nextSize) => {
              if (nextSize !== redisPageSize) {
                setRedisPageSize(nextSize)
                setRedisPage(1)
              } else {
                setRedisPage(nextPage)
              }
            },
          }}
          table={
            <WorkspaceTable<DtpAuditRecord>
              rowKey={(r) =>
                String(
                  r.eventId ??
                    r.id ??
                    `${r.occurredAt ?? ''}:${r.appName}:${r.instanceId ?? ''}:${r.executorName}`,
                )
              }
              loading={redisLoading}
              locale={{ emptyText: '暂无 Redis 实时执行回执' }}
              columns={auditColumns}
              dataSource={pagedRedisEvents}
            />
          }
        />
      )}

      <Modal
        title={
          editingExecutor
            ? `动态调参 · ${editingExecutor.appName} / ${editingExecutor.executorName}`
            : '动态调参'
        }
        open={canTune && Boolean(editingExecutor)}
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
        size={680}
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
            title="暂无历史趋势数据"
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
