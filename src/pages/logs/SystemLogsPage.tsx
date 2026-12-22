import {
  AimOutlined,
  CloudServerOutlined,
  ClusterOutlined,
  CodeOutlined,
  CopyOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  HddOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceSearchFieldConfig,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Badge,
  Button,
  Descriptions,
  Drawer,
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
import { useCallback, useMemo, useState } from 'react'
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

interface SystemLogRow extends SystemLogEntrySnapshot {
  readonly rowKey: string
}

const VALID_CATEGORIES: readonly SystemLogCategory[] = ['PODS', 'PLATFORM', 'CEPH', 'OS']

const LEVEL_FILTER_OPTIONS = [
  { label: 'ERROR', value: 'ERROR' },
  { label: 'WARN', value: 'WARN' },
  { label: 'INFO', value: 'INFO' },
  { label: 'DEBUG', value: 'DEBUG' },
  { label: 'TRACE', value: 'TRACE' },
] as const

function parseInitialCategory(raw: string | null): SystemLogCategory {
  const upper = (raw ?? '').trim().toUpperCase() as SystemLogCategory
  return VALID_CATEGORIES.includes(upper) ? upper : 'PODS'
}

function levelTagColor(level: string): string {
  switch (level.toUpperCase()) {
    case 'ERROR':
      return 'error'
    case 'WARN':
      return 'warning'
    case 'DEBUG':
    case 'TRACE':
      return 'purple'
    default:
      return 'blue'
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
  const chartHeight = 64
  const barSlot = chartWidth / buckets.length
  const barWidth = Math.max(4, Math.min(26, barSlot - 3))

  return (
    <div
      data-testid="system-logs-volume-histogram"
      style={{
        padding: '6px 12px',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: 6,
        flexShrink: 0,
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
            ? 'Log Volume & Severity Distribution'
            : '窗口日志吞吐与异常分布'}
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
        style={{ width: '100%', height: 52, display: 'block' }}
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
  const [draftPodPrefix, setDraftPodPrefix] = useState<string>(() => searchParams.get('pod') || '')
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

  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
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
  const allRows = useMemo<SystemLogRow[]>(
    () =>
      (report?.entries ?? []).map((entry, idx) => ({
        ...entry,
        rowKey: `${entry.timestampNs}_${idx}`,
      })),
    [report?.entries],
  )
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return allRows.slice(start, start + pageSize)
  }, [allRows, pageNo, pageSize])

  const handleCategorySwitch = (next: SystemLogCategory) => {
    setCategory(next)
    setLiveTail(false)
    setPageNo(1)
    if (next === 'PODS' && !namespace) {
      setNamespace('ziwei-test')
    }
    if (next === 'PLATFORM') {
      setNamespace('ALL')
    }
  }

  const handleTraceCorrelate = useCallback(
    (targetTraceId: string) => {
      setCategory('PODS')
      setNamespace('ALL')
      setPod('')
      setDraftPodPrefix('')
      setContainer('')
      setLevel('ALL')
      setDraftTraceId(targetTraceId)
      setTraceId(targetTraceId)
      setPageNo(1)
      void messageApi.info(
        isEn
          ? `Filtering all microservice logs by Trace ID: ${targetTraceId}`
          : `已跨全量微服务关联追踪 Trace ID: ${targetTraceId}`,
      )
    },
    [isEn, messageApi],
  )

  const handleApplySearch = () => {
    setPod(draftPodPrefix.trim())
    setTraceId(draftTraceId.trim())
    setKeyword(draftKeyword.trim())
    setPageNo(1)
  }

  const handleResetSearch = () => {
    setPlatformSource('ALL')
    setOsSource('ALL')
    setNamespace(category === 'PODS' ? 'ziwei-test' : 'ALL')
    setPod('')
    setDraftPodPrefix('')
    setContainer('')
    setHost('ALL')
    setService('ALL')
    setNode('ALL')
    setUnit('ALL')
    setCephDaemon('ALL')
    setLevel('ALL')
    setTraceId('')
    setDraftTraceId('')
    setKeyword('')
    setDraftKeyword('')
    setLookbackMinutes(60)
    setLimit(200)
    setPageNo(1)
  }

  const handleDownloadLogs = () => {
    if (allRows.length === 0) return
    const content = allRows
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
    if (osSource === 'K8S_NODE') {
      return [{ label: isEn ? 'All K8s Nodes' : '全部 10 台 K8s 节点', value: 'ALL' }, ...k8sNodes]
    }
    if (osSource === 'EXTERNAL_HOST') {
      return [{ label: isEn ? 'All External Hosts' : '全部 6 台外部主机', value: 'ALL' }, ...extHosts]
    }
    return [
      { label: isEn ? 'All 16 Hosts & Nodes' : '全部 16 台节点与宿主机', value: 'ALL' },
      ...k8sNodes,
      ...extHosts,
    ]
  }, [facets?.osExternalHosts, facets?.osK8sNodes, isEn, osSource])

  const searchFields = useMemo<WorkspaceSearchFieldConfig[]>(() => {
    const fields: WorkspaceSearchFieldConfig[] = []

    if (category === 'PODS') {
      fields.push(
        {
          key: 'namespace',
          label: isEn ? 'Namespace' : '命名空间',
          control: (
            <Select
              aria-label={isEn ? 'Namespace' : '命名空间'}
              style={{ width: '100%' }}
              value={namespace}
              onChange={(v) => {
                setNamespace(v)
                setPod('')
                setDraftPodPrefix('')
                setContainer('')
                setPageNo(1)
              }}
              options={[
                { label: isEn ? 'All Namespaces' : '全部命名空间', value: 'ALL' },
                ...(facets?.namespaces ?? ['ziwei-test', 'data-test', 'observability', 'argocd']).map(
                  (ns) => ({ label: ns, value: ns }),
                ),
              ]}
            />
          ),
        },
        {
          key: 'podSelect',
          label: 'Pod',
          control: (
            <Select
              aria-label="Pod"
              showSearch
              allowClear
              optionFilterProp="label"
              style={{ width: '100%' }}
              placeholder={isEn ? 'Select' : '请选择'}
              value={pod || undefined}
              onChange={(v) => {
                const next = v ?? ''
                setPod(next)
                setDraftPodPrefix(next)
                setContainer('')
                setPageNo(1)
              }}
              options={(facets?.pods ?? []).map((p) => ({ label: p, value: p }))}
            />
          ),
        },
        {
          key: 'podPrefix',
          label: isEn ? 'Prefix' : '负载前缀',
          control: (
            <Input
              aria-label={isEn ? 'Prefix' : '负载前缀'}
              allowClear
              placeholder={isEn ? 'e.g. tianquan' : '请输入（如 tianquan）'}
              value={draftPodPrefix}
              onChange={(e) => {
                const val = e.target.value
                setDraftPodPrefix(val)
                if (!val) {
                  setPod('')
                  setPageNo(1)
                }
              }}
            />
          ),
        },
        {
          key: 'container',
          label: isEn ? 'Container' : '容器',
          control: (
            <Select
              aria-label={isEn ? 'Container' : '容器'}
              allowClear
              style={{ width: '100%' }}
              placeholder={isEn ? 'All containers' : '请选择'}
              value={container || undefined}
              onChange={(v) => {
                setContainer(v ?? '')
                setPageNo(1)
              }}
              options={(facets?.containers ?? ['application', 'nginx']).map((c) => ({
                label: c,
                value: c,
              }))}
            />
          ),
        },
        {
          key: 'traceId',
          label: 'Trace ID',
          control: (
            <Input
              aria-label="Trace ID"
              allowClear
              placeholder={isEn ? 'Enter Trace ID' : '请输入'}
              value={draftTraceId}
              onChange={(e) => {
                const val = e.target.value
                setDraftTraceId(val)
                if (!val) {
                  setTraceId('')
                  setPageNo(1)
                }
              }}
            />
          ),
        },
      )
    }

    if (category === 'PLATFORM') {
      fields.push({
        key: 'platformSource',
        label: isEn ? 'Source Scope' : '来源范围',
        control: (
          <Select<PlatformSourceScope>
            aria-label={isEn ? 'Source Scope' : '来源范围'}
            style={{ width: '100%' }}
            value={platformSource}
            onChange={(v) => {
              setPlatformSource(v)
              setHost('ALL')
              setService('ALL')
              setNamespace('ALL')
              setPageNo(1)
            }}
            options={[
              { label: isEn ? 'All Platform' : '全部基础平台', value: 'ALL' },
              { label: isEn ? 'External VMs & PVE Nginx' : '外部平台 VM 与 PVE Nginx', value: 'HOST_VM' },
              { label: isEn ? 'In-Cluster Middleware' : '集群中间件 (PG/Redis/MQ/Argo)', value: 'K8S_MIDDLEWARE' },
            ]}
          />
        ),
      })
      if (platformSource !== 'K8S_MIDDLEWARE') {
        fields.push(
          {
            key: 'host',
            label: isEn ? 'Host' : '平台主机',
            control: (
              <Select
                aria-label={isEn ? 'Host' : '平台主机'}
                style={{ width: '100%' }}
                value={host}
                onChange={(v) => {
                  setHost(v)
                  setService('ALL')
                  setPageNo(1)
                }}
                options={[
                  { label: isEn ? 'All Platform Hosts' : '全部平台主机', value: 'ALL' },
                  { label: 'GitLab', value: 'gitlab' },
                  { label: 'Harbor', value: 'harbor' },
                  { label: 'Nexus', value: 'nexus' },
                  { label: 'PVE Nginx', value: 'prodpve92' },
                ]}
              />
            ),
          },
          {
            key: 'service',
            label: isEn ? 'Service' : '服务组件',
            control: (
              <Select
                aria-label={isEn ? 'Service' : '服务组件'}
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                value={service}
                onChange={(v) => {
                  setService(v)
                  setPageNo(1)
                }}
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
            ),
          },
        )
      } else {
        fields.push(
          {
            key: 'mwNamespace',
            label: isEn ? 'Namespace' : '命名空间',
            control: (
              <Select
                aria-label={isEn ? 'Namespace' : '命名空间'}
                style={{ width: '100%' }}
                value={namespace}
                onChange={(v) => {
                  setNamespace(v)
                  setPageNo(1)
                }}
                options={[
                  { label: isEn ? 'All Middleware NS' : '全部中间件命名空间', value: 'ALL' },
                  { label: 'data-test (PG / Redis / MQ)', value: 'data-test' },
                  { label: 'argocd (GitOps)', value: 'argocd' },
                  { label: 'observability (LGT)', value: 'observability' },
                  { label: 'platform-access (Gateway)', value: 'platform-access' },
                ]}
              />
            ),
          },
          {
            key: 'mwPrefix',
            label: isEn ? 'Prefix' : '中间件前缀',
            control: (
              <Input
                aria-label={isEn ? 'Prefix' : '中间件前缀'}
                allowClear
                placeholder={isEn ? 'postgres / redis' : '请输入（如 postgres）'}
                value={draftPodPrefix}
                onChange={(e) => {
                  const val = e.target.value
                  setDraftPodPrefix(val)
                  if (!val) {
                    setPod('')
                    setPageNo(1)
                  }
                }}
              />
            ),
          },
        )
      }
    }

    if (category === 'CEPH') {
      fields.push(
        {
          key: 'cephNode',
          label: isEn ? 'Storage Node' : '存储节点',
          control: (
            <Select
              aria-label={isEn ? 'Storage Node' : '存储节点'}
              style={{ width: '100%' }}
              value={node}
              onChange={(v) => {
                setNode(v)
                setPageNo(1)
              }}
              options={[
                { label: isEn ? 'All Storage Nodes' : '全部存储节点 (storage01-03)', value: 'ALL' },
                ...(facets?.cephNodes ?? ['storage01', 'storage02', 'storage03']).map((n) => ({
                  label: `${n} (Rocky Linux 10)`,
                  value: n,
                })),
              ]}
            />
          ),
        },
        {
          key: 'cephDaemon',
          label: isEn ? 'Daemon' : '守护进程',
          control: (
            <Select
              aria-label={isEn ? 'Daemon' : '守护进程'}
              style={{ width: '100%' }}
              value={cephDaemon}
              onChange={(v) => {
                setCephDaemon(v)
                setPageNo(1)
              }}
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
          ),
        },
      )
    }

    if (category === 'OS') {
      fields.push(
        {
          key: 'osSource',
          label: isEn ? 'Host Type' : '主机类型',
          control: (
            <Select<OsSourceScope>
              aria-label={isEn ? 'Host Type' : '主机类型'}
              style={{ width: '100%' }}
              value={osSource}
              onChange={(v) => {
                setOsSource(v)
                setNode('ALL')
                setPageNo(1)
              }}
              options={[
                { label: isEn ? 'All 16 Hosts' : '全部 16 台节点', value: 'ALL' },
                { label: isEn ? 'K8s Rocky 10 Nodes (10)' : 'K8s Rocky 10 节点 (10 台)', value: 'K8S_NODE' },
                { label: isEn ? 'External VMs & PVE (6)' : '外部 Rocky 10 VM & PVE (6 台)', value: 'EXTERNAL_HOST' },
              ]}
            />
          ),
        },
        {
          key: 'osNode',
          label: isEn ? 'Node / Host' : '节点主机',
          control: (
            <Select
              aria-label={isEn ? 'Node / Host' : '节点主机'}
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              value={node}
              onChange={(v) => {
                setNode(v)
                setPageNo(1)
              }}
              options={osMachineOptions}
            />
          ),
        },
        {
          key: 'osUnit',
          label: isEn ? 'Unit' : '系统单元',
          control: (
            <Select
              aria-label={isEn ? 'Unit' : '系统单元'}
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              value={unit}
              onChange={(v) => {
                setUnit(v)
                setPageNo(1)
              }}
              options={[
                { label: isEn ? 'All OS Units & Kernel' : '全部内核与 Systemd 服务', value: 'ALL' },
                { label: isEn ? 'kernel (dmesg / OOM / HW)' : 'kernel (dmesg / OOM / 硬件)', value: 'kernel' },
                { label: isEn ? 'kubelet.service' : 'kubelet.service (K8s 节点代理)', value: 'kubelet.service' },
                { label: isEn ? 'containerd.service' : 'containerd.service (容器运行时)', value: 'containerd.service' },
                { label: isEn ? 'sshd.service' : 'sshd.service (Rocky 10 SSH 审计)', value: 'sshd.service' },
                { label: isEn ? 'ssh.service' : 'ssh.service (PVE SSH 审计)', value: 'ssh.service' },
                { label: isEn ? 'chronyd.service' : 'chronyd.service (NTP 时钟同步)', value: 'chronyd.service' },
                { label: isEn ? 'crond.service' : 'crond.service (计划任务)', value: 'crond.service' },
                { label: isEn ? 'NetworkManager.service' : 'NetworkManager.service (网络)', value: 'NetworkManager.service' },
                { label: isEn ? 'pvedaemon.service' : 'pvedaemon.service (PVE 核心守护)', value: 'pvedaemon.service' },
                { label: isEn ? 'pveproxy.service' : 'pveproxy.service (PVE 控制台)', value: 'pveproxy.service' },
                { label: isEn ? 'named.service' : 'named.service (内网 DNS)', value: 'named.service' },
              ]}
            />
          ),
        },
      )
    }

    fields.push(
      {
        key: 'level',
        label: isEn ? 'Level' : '日志级别',
        control: (
          <Select<SystemLogLevel>
            aria-label={isEn ? 'Level' : '日志级别'}
            style={{ width: '100%' }}
            value={level}
            onChange={(v) => {
              setLevel(v)
              setPageNo(1)
            }}
            options={[
              { label: isEn ? 'All Levels' : '全部级别', value: 'ALL' },
              { label: 'ERROR', value: 'ERROR' },
              { label: 'WARN', value: 'WARN' },
              { label: 'INFO', value: 'INFO' },
              { label: 'DEBUG', value: 'DEBUG' },
            ]}
          />
        ),
      },
      {
        key: 'lookbackMinutes',
        label: isEn ? 'Time Window' : '时间窗口',
        control: (
          <Select<number>
            aria-label={isEn ? 'Time Window' : '时间窗口'}
            style={{ width: '100%' }}
            value={lookbackMinutes}
            onChange={(v) => {
              setLookbackMinutes(v)
              setPageNo(1)
            }}
            options={[
              { label: isEn ? 'Last 15 min' : '最近 15 分钟', value: 15 },
              { label: isEn ? 'Last 1 hour' : '最近 1 小时', value: 60 },
              { label: isEn ? 'Last 6 hours' : '最近 6 小时', value: 360 },
              { label: isEn ? 'Last 24 hours' : '最近 24 小时', value: 1440 },
              { label: isEn ? 'Last 7 days' : '最近 7 天', value: 10080 },
              { label: isEn ? 'Last 14 days' : '最近 14 天', value: 20160 },
            ]}
          />
        ),
      },
      {
        key: 'limit',
        label: isEn ? 'Fetch Limit' : '拉取条数',
        control: (
          <Select<number>
            aria-label={isEn ? 'Fetch Limit' : '拉取条数'}
            style={{ width: '100%' }}
            value={limit}
            onChange={(v) => {
              setLimit(v)
              setPageNo(1)
            }}
            options={[
              { label: isEn ? '100 lines' : '100 条', value: 100 },
              { label: isEn ? '200 lines' : '200 条', value: 200 },
              { label: isEn ? '500 lines' : '500 条', value: 500 },
              { label: isEn ? '1000 lines' : '1000 条', value: 1000 },
            ]}
          />
        ),
      },
      {
        key: 'keyword',
        label: isEn ? 'Keyword' : '关键字',
        control: (
          <Input
            aria-label={isEn ? 'Keyword' : '关键字'}
            allowClear
            placeholder={isEn ? 'Message / exception / IP' : '请输入消息 / 异常 / IP'}
            value={draftKeyword}
            onChange={(e) => {
              const val = e.target.value
              setDraftKeyword(val)
              if (!val) {
                setKeyword('')
                setPageNo(1)
              }
            }}
          />
        ),
      },
    )

    return fields
  }, [
    category,
    cephDaemon,
    container,
    draftKeyword,
    draftPodPrefix,
    draftTraceId,
    facets?.cephNodes,
    facets?.containers,
    facets?.namespaces,
    facets?.platformServices,
    facets?.pods,
    host,
    isEn,
    level,
    limit,
    lookbackMinutes,
    namespace,
    node,
    osMachineOptions,
    osSource,
    platformSource,
    pod,
    service,
    unit,
  ])

  const columns = useMemo<WorkspaceTableColumn<SystemLogRow>[]>(
    () => [
      {
        title: isEn ? 'Time' : '时间',
        dataIndex: 'timestamp',
        key: 'timestamp',
        fieldType: 'datetime',
        width: 155,
        render: (v: string) => (
          <WorkspaceEllipsisText value={formatShortTime(v)} mono />
        ),
      },
      {
        title: isEn ? 'Level' : '级别',
        dataIndex: 'level',
        key: 'level',
        fieldType: 'enum',
        filterOptions: LEVEL_FILTER_OPTIONS,
        width: 90,
        render: (lvl: string) => (
          <Tag color={levelTagColor(lvl)} style={{ margin: 0, fontWeight: 600 }}>
            {lvl}
          </Tag>
        ),
      },
      {
        title: isEn ? 'Source' : '来源流',
        dataIndex: 'sourceLabel',
        key: 'sourceLabel',
        fieldType: 'text',
        width: 260,
        render: (v: string) => <WorkspaceEllipsisText value={v} code />,
      },
      {
        title: 'Trace ID',
        dataIndex: 'traceId',
        key: 'traceId',
        fieldType: 'text',
        width: 155,
        render: (val?: string | null) =>
          val ? (
            <Tooltip
              title={
                isEn
                  ? 'Click to correlate all services by this Trace ID'
                  : '点击按该 Trace ID 跨全量微服务串联检索'
              }
            >
              <Button
                size="small"
                type="link"
                style={{ paddingInline: 0, height: 'auto', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }}
                onClick={(e) => {
                  e.stopPropagation()
                  handleTraceCorrelate(val)
                }}
              >
                {val.slice(0, 14)}
              </Button>
            </Tooltip>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: isEn ? 'Message' : '日志内容',
        dataIndex: 'message',
        key: 'message',
        fieldType: 'text',
        width: 520,
        render: (msg: string, entry) => (
          <Space size={6} style={{ maxWidth: '100%' }}>
            <span
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: 12,
                color: entry.level === 'ERROR' ? '#b91c1c' : undefined,
              }}
            >
              {msg}
            </span>
            {entry.stackTrace && (
              <Tag color="error" style={{ margin: 0, fontSize: 11 }}>
                +{entry.stackTrace.split('\n').length} lines
              </Tag>
            )}
          </Space>
        ),
      },
    ],
    [handleTraceCorrelate, isEn],
  )

  return (
    <div
      data-testid="tianxuan-system-logs-page"
      style={{
        flex: '1 1 0%',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflow: 'hidden',
      }}
    >
      {contextHolder}

      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          background: '#fff',
          border: '1px solid #e3e8f1',
          borderRadius: 6,
          padding: '8px 12px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <Segmented<SystemLogCategory>
            data-testid="system-logs-category-tabs"
            value={category}
            onChange={handleCategorySwitch}
            options={[
              {
                value: 'PODS',
                label: (
                  <Space size={6} data-testid="logs-tab-pods">
                    <ClusterOutlined />
                    <span>{isEn ? 'Microservices & Pods' : '微服务与容器'}</span>
                  </Space>
                ),
              },
              {
                value: 'PLATFORM',
                label: (
                  <Space size={6} data-testid="logs-tab-platform">
                    <DatabaseOutlined />
                    <span>{isEn ? 'Platform & Middleware' : '基础平台服务'}</span>
                  </Space>
                ),
              },
              {
                value: 'CEPH',
                label: (
                  <Space size={6} data-testid="logs-tab-ceph">
                    <HddOutlined />
                    <span>{isEn ? 'Ceph Storage' : 'Ceph 分布式存储'}</span>
                  </Space>
                ),
              },
              {
                value: 'OS',
                label: (
                  <Space size={6} data-testid="logs-tab-os">
                    <CloudServerOutlined />
                    <span>{isEn ? 'OS (Rocky 10 & PVE)' : '操作系统日志'}</span>
                  </Space>
                ),
              },
            ]}
          />

          <Space size={8} wrap>
            {traceId && (
              <Tag
                color="purple"
                closable
                style={{ margin: 0 }}
                onClose={() => {
                  setTraceId('')
                  setDraftTraceId('')
                  setPageNo(1)
                }}
              >
                Trace: {traceId}
              </Tag>
            )}
            <Badge
              status={report?.lokiConnected !== false ? 'success' : 'warning'}
              text={
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {report?.statusMessage || 'Grafana Alloy → Loki'}
                </Typography.Text>
              }
            />
          </Space>
        </div>

        {showLogQl && report?.executedLogQl && (
          <div
            style={{
              padding: '5px 10px',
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

        {report?.volumeBuckets && report.volumeBuckets.length > 0 && (
          <SvgLogVolumeHistogram buckets={report.volumeBuckets} isEn={isEn} />
        )}
      </div>

      <div
        data-testid="system-logs-stream-viewport"
        style={{
          flex: '1 1 0%',
          minHeight: 0,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <WorkspaceList
          ariaLabel={isEn ? 'System Runtime Logs' : '系统运行日志'}
          preserveTableOnEmpty
          search={{
            fields: searchFields,
            defaultVisibleCount: 8,
            loading: logsQuery.isFetching,
            onSearch: handleApplySearch,
            onReset: handleResetSearch,
          }}
          actions={
            <Space size={8} wrap>
              <Button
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
                icon={<DownloadOutlined />}
                disabled={allRows.length === 0}
                onClick={handleDownloadLogs}
              >
                {isEn ? 'Export .log' : '导出 .log'}
              </Button>
              <Button
                icon={<ReloadOutlined />}
                loading={logsQuery.isFetching}
                onClick={() => void logsQuery.refetch()}
              >
                {isEn ? 'Refresh' : '刷新'}
              </Button>
            </Space>
          }
          footer={
            <Space size={8} wrap>
              <span>
                {isEn ? 'Total' : '共'}{' '}
                <strong>{allRows.length.toLocaleString('zh-CN')}</strong>{' '}
                {isEn ? 'loaded' : '条'}
              </span>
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
              {report?.truncated && (
                <Tag color="orange" style={{ margin: 0 }}>
                  {isEn ? 'Truncated' : '已截断'}
                </Tag>
              )}
            </Space>
          }
          pagination={{
            mode: 'page',
            current: pageNo,
            pageSize,
            total: allRows.length,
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
          pageState={{
            loading: logsQuery.isLoading,
            error: logsQuery.error ?? null,
            empty: false,
            onRetry: () => void logsQuery.refetch(),
          }}
          table={
            <WorkspaceTable<SystemLogRow>
              rowKey="rowKey"
              selectable={false}
              showRowNumber={false}
              loading={logsQuery.isLoading}
              scrollCacheKey={`system-logs-${category}`}
              locale={{
                emptyText: isEn
                  ? 'No matching runtime log entries in the selected time window'
                  : '当前筛选条件与时间窗口内暂无匹配的运行日志',
              }}
              columns={columns}
              dataSource={pagedRows}
              expandable={{
                expandedRowRender: (entry) => (
                  <div
                    style={{
                      padding: '8px 12px',
                      background: '#0f172a',
                      borderRadius: 6,
                      color: '#e2e8f0',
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
                          fontSize: 12,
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
                        fontSize: 12,
                      }}
                    >
                      {entry.rawLine}
                    </pre>
                  </div>
                ),
              }}
            />
          }
        />
      </div>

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

            {contextQuery.error && (
              <Alert
                type="error"
                showIcon
                title={isEn ? 'Failed to load log context' : '拉取前后上下文日志失败'}
                description={contextQuery.error.message}
              />
            )}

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
