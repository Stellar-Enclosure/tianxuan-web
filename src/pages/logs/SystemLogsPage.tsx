import {
  AimOutlined,
  CloudServerOutlined,
  ClusterOutlined,
  CodeOutlined,
  CopyOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  DownOutlined,
  FileSearchOutlined,
  HddOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Badge,
  Button,
  Card,
  Descriptions,
  Drawer,
  Empty,
  Input,
  Segmented,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  logsApi,
  type OsSourceScope,
  type PlatformSourceScope,
  type SystemLogCategory,
  type SystemLogEntrySnapshot,
  type SystemLogLevel,
  type SystemLogVolumeBucket,
} from '../../api/logsApi'
import { useTianxuanLocale } from '../../i18n/locale'
import { formatLocalTime } from '../../lib/format'

const VALID_CATEGORIES: readonly SystemLogCategory[] = ['PODS', 'PLATFORM', 'CEPH', 'OS']

function parseInitialCategory(raw: string | null): SystemLogCategory {
  const upper = (raw ?? '').trim().toUpperCase() as SystemLogCategory
  return VALID_CATEGORIES.includes(upper) ? upper : 'PODS'
}

function levelBadgeStyle(level: string): { bg: string; color: string; border: string } {
  switch (level.toUpperCase()) {
    case 'ERROR':
      return { bg: '#450a0a', color: '#fca5a5', border: '#dc2626' }
    case 'WARN':
      return { bg: '#451a03', color: '#fcd34d', border: '#d97706' }
    case 'DEBUG':
    case 'TRACE':
      return { bg: '#2e1065', color: '#c4b5fd', border: '#7c3aed' }
    default:
      return { bg: '#0c4a6e', color: '#7dd3fc', border: '#0284c7' }
  }
}

function formatShortTime(iso: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
}

function SvgLogVolumeHistogram({
  buckets,
  isEn,
}: {
  readonly buckets: readonly SystemLogVolumeBucket[]
  readonly isEn: boolean
}) {
  if (buckets.length === 0) {
    return null
  }
  const maxVal = Math.max(1, ...buckets.map((b) => b.totalCount))
  const chartWidth = 900
  const chartHeight = 76
  const barSlot = chartWidth / buckets.length
  const barWidth = Math.max(4, Math.min(26, barSlot - 3))

  return (
    <div
      data-testid="system-logs-volume-histogram"
      style={{
        padding: '8px 12px',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 4,
          fontSize: 12,
          color: '#64748b',
        }}
      >
        <span>
          {isEn
            ? 'Server-Side Log Volume & Severity Distribution (Loki Metrics)'
            : '服务端全窗口日志吞吐与异常分布 (Loki 时序聚合)'}
        </span>
        <Space size={12}>
          <span>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: 2,
                background: '#3b82f6',
                marginRight: 4,
              }}
            />
            INFO
          </span>
          <span>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: 2,
                background: '#f59e0b',
                marginRight: 4,
              }}
            />
            WARN
          </span>
          <span>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: 2,
                background: '#ef4444',
                marginRight: 4,
              }}
            />
            ERROR
          </span>
        </Space>
      </div>
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        style={{ width: '100%', height: 68, display: 'block' }}
        preserveAspectRatio="none"
      >
        {buckets.map((b, idx) => {
          const totalH = b.totalCount > 0 ? Math.max(3, (b.totalCount / maxVal) * (chartHeight - 8)) : 1
          const errH = b.totalCount > 0 ? (b.errorCount / maxVal) * (chartHeight - 8) : 0
          const warnH = b.totalCount > 0 ? (b.warnCount / maxVal) * (chartHeight - 8) : 0
          const infoH = Math.max(0, totalH - errH - warnH)
          const x = idx * barSlot + (barSlot - barWidth) / 2
          const baseY = chartHeight - 2
          return (
            <g key={b.bucketStart}>
              <title>{`${formatLocalTime(b.bucketStart)} | Total: ${b.totalCount}, WARN: ${b.warnCount}, ERROR: ${b.errorCount}`}</title>
              {b.totalCount === 0 ? (
                <rect x={x} y={baseY - 1} width={barWidth} height={1} fill="#cbd5e1" />
              ) : (
                <>
                  {infoH > 0 && (
                    <rect
                      x={x}
                      y={baseY - errH - warnH - infoH}
                      width={barWidth}
                      height={infoH}
                      rx={1}
                      fill="#3b82f6"
                      opacity={0.78}
                    />
                  )}
                  {warnH > 0 && (
                    <rect
                      x={x}
                      y={baseY - errH - warnH}
                      width={barWidth}
                      height={warnH}
                      fill="#f59e0b"
                    />
                  )}
                  {errH > 0 && (
                    <rect
                      x={x}
                      y={baseY - errH}
                      width={barWidth}
                      height={errH}
                      fill="#ef4444"
                    />
                  )}
                </>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function SystemLogsPage() {
  const { isEn } = useTianxuanLocale()
  const [messageApi, contextHolder] = message.useMessage()
  const [searchParams] = useSearchParams()

  const [category, setCategory] = useState<SystemLogCategory>(() =>
    parseInitialCategory(searchParams.get('category')),
  )
  const [platformSource, setPlatformSource] = useState<PlatformSourceScope>('ALL')
  const [osSource, setOsSource] = useState<OsSourceScope>('ALL')

  const [namespace, setNamespace] = useState<string>(
    () => searchParams.get('namespace') || (searchParams.get('traceId') ? 'ALL' : 'ziwei-test'),
  )
  const [pod, setPod] = useState<string>(() => searchParams.get('pod') || '')
  const [container, setContainer] = useState<string>(() => searchParams.get('container') || '')
  const [host, setHost] = useState<string>(() => searchParams.get('host') || 'ALL')
  const [service, setService] = useState<string>(() => searchParams.get('service') || 'ALL')
  const [node, setNode] = useState<string>(() => searchParams.get('node') || 'ALL')
  const [unit, setUnit] = useState<string>(() => searchParams.get('unit') || 'ALL')
  const [cephDaemon, setCephDaemon] = useState<string>(
    () => searchParams.get('cephDaemon') || 'ALL',
  )

  const [level, setLevel] = useState<SystemLogLevel>('ALL')
  const [traceId, setTraceId] = useState<string>(() => searchParams.get('traceId') || '')
  const [draftTraceId, setDraftTraceId] = useState<string>(() => searchParams.get('traceId') || '')
  const [keyword, setKeyword] = useState<string>('')
  const [draftKeyword, setDraftKeyword] = useState<string>('')
  const [lookbackMinutes, setLookbackMinutes] = useState<number>(60)
  const [limit, setLimit] = useState<number>(200)
  const [liveTail, setLiveTail] = useState<boolean>(false)
  const [showLogQl, setShowLogQl] = useState<boolean>(false)

  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})
  const [contextAnchor, setContextAnchor] = useState<SystemLogEntrySnapshot | null>(null)

  const facetsQuery = useQuery({
    queryKey: ['tianxuan', 'system-log-facets', category === 'PODS' ? namespace : 'ziwei-test', pod],
    queryFn: ({ signal }) =>
      logsApi.getFacets(
        {
          namespace: category === 'PODS' && namespace !== 'ALL' ? namespace : 'ziwei-test',
          pod: category === 'PODS' && pod ? pod : undefined,
        },
        signal,
      ),
    staleTime: 30_000,
  })

  const logsQuery = useQuery({
    queryKey: [
      'tianxuan',
      'system-logs-query',
      category,
      platformSource,
      osSource,
      namespace,
      pod,
      container,
      host,
      service,
      node,
      unit,
      cephDaemon,
      level,
      traceId,
      keyword,
      lookbackMinutes,
      limit,
    ],
    queryFn: ({ signal }) =>
      logsApi.queryLogs(
        {
          category,
          platformSource: category === 'PLATFORM' ? platformSource : undefined,
          osSource: category === 'OS' ? osSource : undefined,
          namespace:
            category === 'PODS' || (category === 'PLATFORM' && platformSource === 'K8S_MIDDLEWARE')
              ? namespace
              : undefined,
          pod:
            category === 'PODS' || (category === 'PLATFORM' && platformSource === 'K8S_MIDDLEWARE')
              ? pod || undefined
              : undefined,
          container: category === 'PODS' ? container || undefined : undefined,
          host: category === 'PLATFORM' ? host : undefined,
          service: category === 'PLATFORM' ? service : undefined,
          node: category === 'CEPH' || category === 'OS' ? node : undefined,
          unit: category === 'OS' ? unit : undefined,
          cephDaemon: category === 'CEPH' ? cephDaemon : undefined,
          level,
          traceId: traceId.trim() || undefined,
          keyword: keyword.trim() || undefined,
          lookbackMinutes,
          limit,
          direction: 'BACKWARD',
        },
        signal,
      ),
    refetchInterval: liveTail ? 5_000 : false,
  })

  const contextQuery = useQuery({
    enabled: contextAnchor !== null,
    queryKey: [
      'tianxuan',
      'system-logs-context',
      contextAnchor?.timestampNs,
      contextAnchor?.sourceLabel,
    ],
    queryFn: ({ signal }) =>
      logsApi.queryContext(
        {
          anchorTimestampNs: contextAnchor!.timestampNs,
          windowSeconds: 30,
          limit: 120,
          streamLabels: contextAnchor!.labels,
        },
        signal,
      ),
  })

  const facets = facetsQuery.data
  const report = logsQuery.data
  const entries = useMemo(() => report?.entries ?? [], [report?.entries])

  const toggleExpand = (rowKey: string) => {
    setExpandedKeys((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
  }

  const handleCategorySwitch = (next: SystemLogCategory) => {
    setCategory(next)
    setLiveTail(false)
    if (next === 'PODS' && !namespace) {
      setNamespace('ziwei-test')
    }
    if (next === 'PLATFORM') {
      setNamespace('ALL')
    }
  }

  const handleTraceCorrelate = (targetTraceId: string) => {
    setCategory('PODS')
    setNamespace('ALL')
    setPod('')
    setContainer('')
    setLevel('ALL')
    setDraftTraceId(targetTraceId)
    setTraceId(targetTraceId)
    void messageApi.info(
      isEn
        ? `Filtering all microservice logs by Trace ID: ${targetTraceId}`
        : `已跨全量微服务关联追踪 Trace ID: ${targetTraceId}`,
    )
  }

  const handleDownloadLogs = () => {
    if (entries.length === 0) return
    const content = entries
      .map((e) => `${e.timestamp} [${e.level}] [${e.sourceLabel}] ${e.rawLine}`)
      .join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `tianxuan_${category.toLowerCase()}_logs_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.log`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      void messageApi.success(isEn ? 'Copied to clipboard' : '已复制到剪贴板')
    } catch {
      void messageApi.warning(isEn ? 'Clipboard blocked by browser' : '浏览器限制剪贴板访问')
    }
  }

  const osMachineOptions = useMemo(() => {
    const k8sNodes = (
      facets?.osK8sNodes ?? [
        'cp01',
        'cp02',
        'cp03',
        'infra01',
        'infra02',
        'storage01',
        'storage02',
        'storage03',
        'worker01',
        'worker02',
      ]
    ).map((n) => ({ label: `K8s Rocky10: ${n}`, value: n }))
    const extHosts = (
      facets?.osExternalHosts ?? ['prodpve92', 'admin', 'dns', 'harbor', 'gitlab', 'nexus']
    ).map((h) => ({
      label: h === 'prodpve92' ? 'PVE 宿主机: prodpve92' : `Rocky10 VM: ${h}`,
      value: h,
    }))
    if (osSource === 'K8S_NODE') return [{ label: isEn ? 'All K8s Nodes' : '全部 10 台 K8s 节点', value: 'ALL' }, ...k8sNodes]
    if (osSource === 'EXTERNAL_HOST') return [{ label: isEn ? 'All External Hosts' : '全部 6 台外部主机', value: 'ALL' }, ...extHosts]
    return [
      { label: isEn ? 'All 16 Hosts & Nodes' : '全部 16 台节点与宿主机', value: 'ALL' },
      ...k8sNodes,
      ...extHosts,
    ]
  }, [facets?.osExternalHosts, facets?.osK8sNodes, isEn, osSource])

  return (
    <div
      data-testid="tianxuan-system-logs-page"
      style={{
        flex: '1 1 0%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        overflow: 'hidden',
      }}
    >
      {contextHolder}

      {/* 顶部标题与四大日志域切换栏 */}
      <Card size="small" styles={{ body: { padding: '10px 14px' } }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 10,
          }}
        >
          <Space size={10} wrap>
            <FileSearchOutlined style={{ fontSize: 18, color: '#2563eb' }} />
            <Typography.Title level={5} style={{ margin: 0 }}>
              {isEn
                ? 'System Runtime Logs · Unified Loki Observability'
                : '系统运行日志中心 · 全栈统一日志检索'}
            </Typography.Title>
            <Badge
              status={report?.lokiConnected !== false ? 'success' : 'warning'}
              text={
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {report?.statusMessage || 'Grafana Alloy → Loki 3.7'}
                </Typography.Text>
              }
            />
          </Space>

          <Space size={8} wrap>
            <Button
              size="small"
              type={showLogQl ? 'primary' : 'default'}
              ghost={showLogQl}
              icon={<CodeOutlined />}
              onClick={() => setShowLogQl((v) => !v)}
            >
              LogQL
            </Button>
            <Space size={4}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {isEn ? '5s Live Tail' : '5s 实时跟随'}
              </Typography.Text>
              <Switch size="small" checked={liveTail} onChange={setLiveTail} />
            </Space>
            <Button
              size="small"
              icon={<DownloadOutlined />}
              disabled={entries.length === 0}
              onClick={handleDownloadLogs}
            >
              {isEn ? 'Export .log' : '导出 .log'}
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<ReloadOutlined />}
              loading={logsQuery.isFetching}
              onClick={() => void logsQuery.refetch()}
            >
              {isEn ? 'Refresh' : '刷新'}
            </Button>
          </Space>
        </div>

        <Segmented<SystemLogCategory>
          block
          data-testid="system-logs-category-tabs"
          value={category}
          onChange={handleCategorySwitch}
          options={[
            {
              value: 'PODS',
              label: (
                <Space size={6} data-testid="logs-tab-pods">
                  <ClusterOutlined />
                  <span>
                    {isEn
                      ? 'Microservices & Pods (Java / Nginx)'
                      : '微服务与容器 (Pod / Java / Nginx)'}
                  </span>
                </Space>
              ),
            },
            {
              value: 'PLATFORM',
              label: (
                <Space size={6} data-testid="logs-tab-platform">
                  <DatabaseOutlined />
                  <span>
                    {isEn
                      ? 'Platform & Middleware (GitLab / Harbor / Nexus / Nginx / DB)'
                      : '基础平台服务 (GitLab / Harbor / Nexus / Nginx / 中间件)'}
                  </span>
                </Space>
              ),
            },
            {
              value: 'CEPH',
              label: (
                <Space size={6} data-testid="logs-tab-ceph">
                  <HddOutlined />
                  <span>{isEn ? 'Ceph Distributed Storage' : 'Ceph 分布式存储 (MON / OSD / MDS / RGW)'}</span>
                </Space>
              ),
            },
            {
              value: 'OS',
              label: (
                <Space size={6} data-testid="logs-tab-os">
                  <CloudServerOutlined />
                  <span>
                    {isEn
                      ? 'Operating System (Rocky Linux 10 & PVE)'
                      : '操作系统日志 (Rocky Linux 10 & PVE)'}
                  </span>
                </Space>
              ),
            },
          ]}
        />

        {/* 分场景专属级联筛选栏 */}
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {category === 'PODS' && (
            <Space wrap size={8}>
              <Select
                style={{ width: 185 }}
                value={namespace}
                onChange={(v) => {
                  setNamespace(v)
                  setPod('')
                  setContainer('')
                }}
                options={[
                  { label: isEn ? 'All Pod Namespaces' : '全部命名空间 (跨库检索)', value: 'ALL' },
                  ...(facets?.namespaces ?? ['ziwei-test', 'data-test', 'observability', 'argocd']).map(
                    (ns) => ({
                      label: `NS: ${ns}`,
                      value: ns,
                    }),
                  ),
                ]}
              />
              <Select
                showSearch
                allowClear
                style={{ width: 260 }}
                placeholder={isEn ? 'Select or type Pod / Service prefix...' : '选择或输入 Pod / 服务前缀...'}
                value={pod || undefined}
                onSearch={(txt) => {
                  if (txt && !(facets?.pods ?? []).includes(txt)) {
                    // allow pressing enter or selecting from dropdown
                  }
                }}
                onChange={(v) => {
                  setPod(v ?? '')
                  setContainer('')
                }}
                options={(facets?.pods ?? []).map((p) => ({ label: p, value: p }))}
              />
              <Input
                allowClear
                style={{ width: 170 }}
                placeholder={isEn ? 'Workload prefix (e.g. tianquan)' : '负载前缀 (如 tianquan)'}
                value={pod}
                onChange={(e) => setPod(e.target.value)}
              />
              <Select
                allowClear
                style={{ width: 150 }}
                placeholder={isEn ? 'Container' : '容器名 (全部)'}
                value={container || undefined}
                onChange={(v) => setContainer(v ?? '')}
                options={(facets?.containers ?? ['application', 'nginx']).map((c) => ({
                  label: c,
                  value: c,
                }))}
              />
              <Input.Search
                allowClear
                style={{ width: 250 }}
                placeholder={isEn ? 'Trace ID cross-service filter...' : '输入 Trace ID 跨服务全链路追踪...'}
                value={draftTraceId}
                onChange={(e) => {
                  const val = e.target.value
                  setDraftTraceId(val)
                  if (!val) setTraceId('')
                }}
                onSearch={(val) => setTraceId(val.trim())}
              />
            </Space>
          )}

          {category === 'PLATFORM' && (
            <Space wrap size={8}>
              <Segmented<PlatformSourceScope>
                size="small"
                value={platformSource}
                onChange={(v) => {
                  setPlatformSource(v)
                  setHost('ALL')
                  setService('ALL')
                  setNamespace('ALL')
                }}
                options={[
                  { label: isEn ? 'All Platform' : '全部基础平台', value: 'ALL' },
                  { label: isEn ? 'External VMs & PVE Nginx' : '外部平台 VM 与 PVE Nginx', value: 'HOST_VM' },
                  { label: isEn ? 'In-Cluster Middleware' : '集群中间件 (PG/Redis/MQ/Argo)', value: 'K8S_MIDDLEWARE' },
                ]}
              />
              {platformSource !== 'K8S_MIDDLEWARE' && (
                <>
                  <Select
                    style={{ width: 165 }}
                    value={host}
                    onChange={(v) => {
                      setHost(v)
                      setService('ALL')
                    }}
                    options={[
                      { label: isEn ? 'All Platform Hosts' : '全部平台主机', value: 'ALL' },
                      { label: 'GitLab', value: 'gitlab' },
                      { label: 'Harbor', value: 'harbor' },
                      { label: 'Nexus', value: 'nexus' },
                      { label: 'PVE Nginx', value: 'prodpve92' },
                    ]}
                  />
                  <Select
                    showSearch
                    style={{ width: 220 }}
                    value={service}
                    onChange={setService}
                    options={[
                      { label: isEn ? 'All Platform Services' : '全部服务组件', value: 'ALL' },
                      ...(facets?.platformServices ?? [
                        'gitlab-workhorse',
                        'gitlab-sidekiq',
                        'gitlab-gitaly',
                        'gitlab-postgresql',
                        'gitlab-redis',
                        'harbor-core',
                        'harbor-registry',
                        'harbor-jobservice',
                        'harbor-trivy',
                        'nexus.service',
                        'pve-nginx-access',
                        'pve-nginx-error',
                      ]).map((s) => ({ label: s, value: s })),
                    ]}
                  />
                </>
              )}
              {platformSource === 'K8S_MIDDLEWARE' && (
                <>
                  <Select
                    style={{ width: 190 }}
                    value={namespace}
                    onChange={setNamespace}
                    options={[
                      { label: isEn ? 'All Middleware NS' : '全部中间件命名空间', value: 'ALL' },
                      { label: 'data-test (PG / Redis / MQ)', value: 'data-test' },
                      { label: 'argocd (GitOps)', value: 'argocd' },
                      { label: 'observability (LGT)', value: 'observability' },
                      { label: 'platform-access (Gateway)', value: 'platform-access' },
                    ]}
                  />
                  <Input
                    allowClear
                    style={{ width: 200 }}
                    placeholder={isEn ? 'Pod prefix (postgres / redis / rabbit)' : '中间件前缀 (如 postgres / redis)'}
                    value={pod}
                    onChange={(e) => setPod(e.target.value)}
                  />
                </>
              )}
            </Space>
          )}

          {category === 'CEPH' && (
            <Space wrap size={8}>
              <Select
                style={{ width: 190 }}
                value={node}
                onChange={setNode}
                options={[
                  { label: isEn ? 'All Ceph Storage Nodes' : '全部存储节点 (storage01-03)', value: 'ALL' },
                  ...(facets?.cephNodes ?? ['storage01', 'storage02', 'storage03']).map((n) => ({
                    label: `${n} (Rocky Linux 10)`,
                    value: n,
                  })),
                ]}
              />
              <Segmented<string>
                size="small"
                value={cephDaemon}
                onChange={setCephDaemon}
                options={[
                  { label: isEn ? 'All Daemons' : '全部守护进程', value: 'ALL' },
                  { label: isEn ? 'MON Monitor' : 'MON 监视器', value: 'mon' },
                  { label: isEn ? 'MGR Manager' : 'MGR 管理器', value: 'mgr' },
                  { label: isEn ? 'OSD Storage' : 'OSD 存储引擎', value: 'osd' },
                  { label: isEn ? 'MDS Filesystem' : 'MDS 文件系统', value: 'mds' },
                  { label: isEn ? 'RGW Object Gateway' : 'RGW 对象网关', value: 'rgw' },
                  { label: isEn ? 'Crash Daemon' : 'Crash 崩溃守护', value: 'crash' },
                ]}
              />
            </Space>
          )}

          {category === 'OS' && (
            <Space wrap size={8}>
              <Segmented<OsSourceScope>
                size="small"
                value={osSource}
                onChange={(v) => {
                  setOsSource(v)
                  setNode('ALL')
                }}
                options={[
                  { label: isEn ? 'All 16 Hosts' : '全部 16 台节点', value: 'ALL' },
                  { label: isEn ? 'K8s Rocky 10 Nodes (10)' : 'K8s Rocky 10 节点 (10 台)', value: 'K8S_NODE' },
                  { label: isEn ? 'External VMs & PVE (6)' : '外部 Rocky 10 VM & PVE (6 台)', value: 'EXTERNAL_HOST' },
                ]}
              />
              <Select
                showSearch
                style={{ width: 225 }}
                value={node}
                onChange={setNode}
                options={osMachineOptions}
              />
              <Select
                showSearch
                style={{ width: 225 }}
                value={unit}
                onChange={setUnit}
                options={[
                  { label: isEn ? 'All OS Units & Kernel' : '全部内核与 Systemd 服务', value: 'ALL' },
                  { label: isEn ? 'kernel (dmesg / OOM / HW)' : 'kernel (dmesg / OOM / 硬件)', value: 'kernel' },
                  { label: isEn ? 'kubelet.service (K8s Node Agent)' : 'kubelet.service (K8s 节点代理)', value: 'kubelet.service' },
                  { label: isEn ? 'containerd.service (Container Runtime)' : 'containerd.service (容器运行时)', value: 'containerd.service' },
                  { label: isEn ? 'sshd.service (Rocky 10 SSH Audit)' : 'sshd.service (Rocky 10 SSH 审计)', value: 'sshd.service' },
                  { label: isEn ? 'ssh.service (PVE SSH Audit)' : 'ssh.service (PVE SSH 审计)', value: 'ssh.service' },
                  { label: isEn ? 'chronyd.service (NTP Time Sync)' : 'chronyd.service (NTP 时钟同步)', value: 'chronyd.service' },
                  { label: isEn ? 'crond.service (Scheduled Jobs)' : 'crond.service (计划任务)', value: 'crond.service' },
                  { label: isEn ? 'NetworkManager.service (Network)' : 'NetworkManager.service (网络)', value: 'NetworkManager.service' },
                  { label: isEn ? 'pvedaemon.service (PVE Core Daemon)' : 'pvedaemon.service (PVE 核心守护)', value: 'pvedaemon.service' },
                  { label: isEn ? 'pveproxy.service (PVE Console)' : 'pveproxy.service (PVE 控制台)', value: 'pveproxy.service' },
                  { label: isEn ? 'named.service (Internal DNS)' : 'named.service (内网 DNS)', value: 'named.service' },
                ]}
              />
            </Space>
          )}

          {/* 通用级别、时间窗口、行数与全文搜索栏 */}
          <Space wrap size={8} style={{ justifyContent: 'space-between', width: '100%' }}>
            <Space wrap size={8}>
              <Segmented<SystemLogLevel>
                size="small"
                value={level}
                onChange={setLevel}
                options={[
                  { label: isEn ? 'ALL' : '全部级别', value: 'ALL' },
                  { label: 'ERROR', value: 'ERROR' },
                  { label: 'WARN', value: 'WARN' },
                  { label: 'INFO', value: 'INFO' },
                  { label: 'DEBUG', value: 'DEBUG' },
                ]}
              />
              <Select
                size="small"
                style={{ width: 135 }}
                value={lookbackMinutes}
                onChange={setLookbackMinutes}
                options={[
                  { label: isEn ? 'Last 15 min' : '最近 15 分钟', value: 15 },
                  { label: isEn ? 'Last 1 hour' : '最近 1 小时', value: 60 },
                  { label: isEn ? 'Last 6 hours' : '最近 6 小时', value: 360 },
                  { label: isEn ? 'Last 24 hours' : '最近 24 小时', value: 1440 },
                  { label: isEn ? 'Last 7 days' : '最近 7 天', value: 10080 },
                  { label: isEn ? 'Last 14 days' : '最近 14 天', value: 20160 },
                ]}
              />
              <Select
                size="small"
                style={{ width: 110 }}
                value={limit}
                onChange={setLimit}
                options={[
                  { label: isEn ? '100 lines' : '100 条', value: 100 },
                  { label: isEn ? '200 lines' : '200 条', value: 200 },
                  { label: isEn ? '500 lines' : '500 条', value: 500 },
                  { label: isEn ? '1000 lines' : '1000 条', value: 1000 },
                ]}
              />
              <Input.Search
                size="small"
                allowClear
                style={{ width: 280 }}
                placeholder={
                  isEn
                    ? 'Search message / exception / IP / user...'
                    : '全文检索关键字 / 异常类名 / 接口路径 / IP...'
                }
                value={draftKeyword}
                onChange={(e) => {
                  const val = e.target.value
                  setDraftKeyword(val)
                  if (!val) setKeyword('')
                }}
                onSearch={(val) => setKeyword(val.trim())}
              />
              {traceId && (
                <Tag
                  color="purple"
                  closable
                  onClose={() => {
                    setTraceId('')
                    setDraftTraceId('')
                  }}
                >
                  Trace: {traceId}
                </Tag>
              )}
            </Space>

            <Space size={8} wrap>
              <Tag color="blue" style={{ margin: 0 }}>
                {isEn ? 'Window Total' : '窗口总量'}:{' '}
                <strong>{(report?.windowTotalCount ?? 0).toLocaleString('zh-CN')}</strong>
              </Tag>
              <Tag color={(report?.windowErrorCount ?? 0) > 0 ? 'error' : 'default'} style={{ margin: 0 }}>
                ERROR: <strong>{(report?.windowErrorCount ?? 0).toLocaleString('zh-CN')}</strong>
              </Tag>
              <Tag color={(report?.windowWarnCount ?? 0) > 0 ? 'warning' : 'default'} style={{ margin: 0 }}>
                WARN: <strong>{(report?.windowWarnCount ?? 0).toLocaleString('zh-CN')}</strong>
              </Tag>
              <Tag style={{ margin: 0 }}>
                {isEn ? 'Showing' : '当前返回'}: <strong>{entries.length}</strong>
                {report?.truncated ? '+' : ''}
              </Tag>
            </Space>
          </Space>

          {showLogQl && report?.executedLogQl && (
            <div
              style={{
                padding: '6px 10px',
                background: '#0f172a',
                color: '#38bdf8',
                borderRadius: 6,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: 12,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ wordBreak: 'break-all' }}>LogQL: {report.executedLogQl}</span>
              <Button
                size="small"
                type="text"
                style={{ color: '#94a3b8' }}
                icon={<CopyOutlined />}
                onClick={() => void handleCopyText(report.executedLogQl)}
              />
            </div>
          )}
        </div>
      </Card>

      {/* 服务端全窗口日志量与异常分布直方图 */}
      {report?.volumeBuckets && report.volumeBuckets.length > 0 && (
        <SvgLogVolumeHistogram buckets={report.volumeBuckets} isEn={isEn} />
      )}

      {logsQuery.error && (
        <Alert
          type="error"
          showIcon
          title={isEn ? 'Failed to query runtime logs' : '查询系统运行日志失败'}
          description={logsQuery.error.message}
        />
      )}

      {/* 结构化交互式终端日志流视窗 */}
      <div
        data-testid="system-logs-stream-viewport"
        style={{
          flex: '1 1 0%',
          minHeight: 240,
          background: '#0b1120',
          border: '1px solid #1e293b',
          borderRadius: 8,
          overflow: 'auto',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontSize: 12,
          color: '#e2e8f0',
        }}
      >
        {logsQuery.isLoading ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <Spin tip={isEn ? 'Querying Grafana Loki 3.7...' : '正在从 Grafana Loki 检索运行日志...'} />
          </div>
        ) : entries.length === 0 ? (
          <div style={{ padding: 48 }}>
            <Empty
              description={
                <span style={{ color: '#94a3b8' }}>
                  {isEn
                    ? 'No matching runtime log entries in the selected time window'
                    : '当前筛选条件与时间窗口内暂无匹配的运行日志'}
                </span>
              }
            />
          </div>
        ) : (
          entries.map((entry, idx) => {
            const rowKey = `${entry.timestampNs}_${idx}`
            const expanded = Boolean(expandedKeys[rowKey])
            const lvlStyle = levelBadgeStyle(entry.level)
            return (
              <div
                key={rowKey}
                style={{
                  borderBottom: '1px solid #1e293b',
                  background:
                    entry.level === 'ERROR'
                      ? 'rgba(127, 29, 29, 0.16)'
                      : expanded
                        ? 'rgba(30, 41, 59, 0.65)'
                        : 'transparent',
                }}
              >
                <div
                  onClick={() => toggleExpand(rowKey)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '6px 10px',
                    cursor: 'pointer',
                    lineHeight: 1.5,
                  }}
                >
                  <span style={{ color: '#64748b', marginTop: 2, flexShrink: 0 }}>
                    {expanded ? <DownOutlined /> : <RightOutlined />}
                  </span>
                  <span style={{ color: '#94a3b8', flexShrink: 0, whiteSpace: 'nowrap' }}>
                    {formatShortTime(entry.timestamp)}
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      padding: '0 6px',
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 600,
                      background: lvlStyle.bg,
                      color: lvlStyle.color,
                      border: `1px solid ${lvlStyle.border}`,
                      minWidth: 46,
                      textAlign: 'center',
                    }}
                  >
                    {entry.level}
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      padding: '0 6px',
                      borderRadius: 4,
                      fontSize: 11,
                      background: '#1e293b',
                      color: '#93c5fd',
                      maxWidth: 270,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={entry.sourceLabel}
                  >
                    {entry.sourceLabel}
                  </span>
                  {entry.traceId && (
                    <Tooltip
                      title={
                        isEn
                          ? 'Click to correlate all services by this Trace ID'
                          : '点击按该 Trace ID 跨全量微服务串联检索'
                      }
                    >
                      <span
                        onClick={(e) => {
                          e.stopPropagation()
                          handleTraceCorrelate(entry.traceId!)
                        }}
                        style={{
                          flexShrink: 0,
                          padding: '0 6px',
                          borderRadius: 4,
                          fontSize: 11,
                          background: '#3b0764',
                          color: '#e9d5ff',
                          border: '1px solid #7e22ce',
                          cursor: 'pointer',
                        }}
                      >
                        trace:{entry.traceId.slice(0, 12)}
                      </span>
                    </Tooltip>
                  )}
                  <span
                    style={{
                      flex: 1,
                      wordBreak: 'break-all',
                      whiteSpace: 'pre-wrap',
                      color: entry.level === 'ERROR' ? '#fecaca' : '#e2e8f0',
                    }}
                  >
                    {entry.message}
                    {entry.stackTrace && !expanded && (
                      <span style={{ color: '#f87171', marginLeft: 8 }}>
                        [+{entry.stackTrace.split('\n').length} lines stack trace]
                      </span>
                    )}
                  </span>
                </div>

                {expanded && (
                  <div
                    style={{
                      padding: '8px 14px 12px 28px',
                      background: '#0f172a',
                      borderTop: '1px dashed #334155',
                    }}
                  >
                    <Space wrap size={8} style={{ marginBottom: 8 }}>
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        icon={<AimOutlined />}
                        onClick={() => setContextAnchor(entry)}
                      >
                        {isEn ? 'View ±30s Context' : '查看前后 30s 上下文'}
                      </Button>
                      {entry.traceId && (
                        <Button
                          size="small"
                          onClick={() => handleTraceCorrelate(entry.traceId!)}
                        >
                          {isEn ? 'Trace Full Call Chain' : `按 Trace ID 全链路追踪 (${entry.traceId})`}
                        </Button>
                      )}
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => void handleCopyText(entry.rawLine)}
                      >
                        {isEn ? 'Copy Raw Line' : '复制原始日志'}
                      </Button>
                    </Space>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        marginBottom: 8,
                      }}
                    >
                      {entry.logger && <Tag color="geekblue">logger: {entry.logger}</Tag>}
                      {entry.thread && <Tag color="cyan">thread: {entry.thread}</Tag>}
                      {entry.spanId && <Tag color="purple">spanId: {entry.spanId}</Tag>}
                      {entry.requestId && <Tag>requestId: {entry.requestId}</Tag>}
                      {entry.tenantId && <Tag>tenantId: {entry.tenantId}</Tag>}
                      {Object.entries(entry.labels).map(([k, v]) => (
                        <Tag key={k} style={{ background: '#1e293b', color: '#cbd5e1', borderColor: '#334155' }}>
                          {k}={v}
                        </Tag>
                      ))}
                    </div>

                    {entry.stackTrace && (
                      <pre
                        style={{
                          margin: '6px 0',
                          padding: 10,
                          borderRadius: 6,
                          background: '#1c1017',
                          border: '1px solid #7f1d1d',
                          color: '#fca5a5',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-all',
                          maxHeight: 280,
                          overflow: 'auto',
                        }}
                      >
                        {entry.stackTrace}
                      </pre>
                    )}

                    <pre
                      style={{
                        margin: 0,
                        padding: 8,
                        borderRadius: 6,
                        background: '#020617',
                        border: '1px solid #1e293b',
                        color: '#94a3b8',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                      }}
                    >
                      {entry.rawLine}
                    </pre>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* 前后 30 秒日志流上下文抽屉 */}
      <Drawer
        open={contextAnchor !== null}
        onClose={() => setContextAnchor(null)}
        size={920}
        title={
          contextAnchor
            ? `${isEn ? 'Log Stream Context (±30s)' : '日志流前后 30 秒上下文'} · ${contextAnchor.sourceLabel}`
            : '日志上下文'
        }
      >
        {contextAnchor && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label={isEn ? 'Anchor Time' : '锚点时间'}>
                {formatLocalTime(contextAnchor.timestamp)}
              </Descriptions.Item>
              <Descriptions.Item label={isEn ? 'Source Stream' : '目标日志流'}>
                {contextAnchor.sourceLabel}
              </Descriptions.Item>
            </Descriptions>

            {contextQuery.isLoading ? (
              <div style={{ padding: 36, textAlign: 'center' }}>
                <Spin tip={isEn ? 'Loading surrounding context...' : '正在拉取前后 30s 上下文日志...'} />
              </div>
            ) : (
              <div
                style={{
                  background: '#0b1120',
                  borderRadius: 8,
                  padding: 10,
                  maxHeight: 'calc(100vh - 210px)',
                  overflow: 'auto',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: 12,
                  color: '#e2e8f0',
                }}
              >
                {(contextQuery.data?.entries ?? []).map((line, i) => {
                  const isAnchor = line.timestampNs === contextAnchor.timestampNs
                  return (
                    <div
                      key={`${line.timestampNs}_${i}`}
                      style={{
                        padding: '4px 8px',
                        borderLeft: isAnchor ? '3px solid #38bdf8' : '3px solid transparent',
                        background: isAnchor ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                      }}
                    >
                      <span style={{ color: '#64748b', marginRight: 8 }}>
                        {formatShortTime(line.timestamp)}
                      </span>
                      <span style={{ color: line.level === 'ERROR' ? '#fca5a5' : '#e2e8f0' }}>
                        {line.rawLine}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </Space>
        )}
      </Drawer>
    </div>
  )
}
