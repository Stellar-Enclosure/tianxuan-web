import {
  AlertOutlined,
  AppstoreOutlined,
  CheckCircleOutlined,
  ClusterOutlined,
  DashboardOutlined,
  DeploymentUnitOutlined,
  ExportOutlined,
  FileSearchOutlined,
  ReloadOutlined,
  RightOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import {
  DashboardLoading,
  WorkspaceTable,
  useEmbeddedWorkbench,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  dtpApi,
  type DtpAuditRecord,
  type DtpHotExecutorItem,
} from '../api/dtpApi'
import {
  k8sApi,
  type K8sAnomalyItem,
  type K8sNamespaceSummary,
} from '../api/k8sApi'
import { useAuth } from '../auth/AuthContext'
import { useTianxuanLocale } from '../i18n/locale'
import { formatBytes, formatCpuMillis, formatLocalTime } from '../lib/format'
import { OPS_PANELS } from '../workbench/opsPanels'

interface DonutSlice {
  label: string
  value: number
  color: string
}

function SvgDonutReport({
  title,
  centerTitle,
  centerValue,
  slices,
}: {
  title: string
  centerTitle: string
  centerValue: string | number
  slices: readonly DonutSlice[]
}) {
  const total = slices.reduce((sum, item) => sum + Math.max(0, item.value), 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  return (
    <div>
      <Typography.Text strong style={{ display: 'block', marginBottom: 12 }}>
        {title}
      </Typography.Text>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <svg width={140} height={140} viewBox="0 0 140 140" role="img" aria-label={title}>
          <circle
            cx={70}
            cy={70}
            r={radius}
            fill="none"
            stroke="#f0f0f0"
            strokeWidth={18}
          />
          {total > 0 &&
            slices.map((slice) => {
              if (slice.value <= 0) return null
              const fraction = slice.value / total
              const dash = fraction * circumference
              const offset = -cumulative * circumference
              cumulative += fraction
              return (
                <circle
                  key={slice.label}
                  cx={70}
                  cy={70}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={18}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  transform="rotate(-90 70 70)"
                />
              )
            })}
          <text
            x={70}
            y={65}
            textAnchor="middle"
            style={{ fontSize: 20, fontWeight: 700, fill: '#1f2937' }}
          >
            {centerValue}
          </text>
          <text
            x={70}
            y={84}
            textAnchor="middle"
            style={{ fontSize: 11, fill: '#6b7280' }}
          >
            {centerTitle}
          </text>
        </svg>

        <div style={{ flex: 1, minWidth: 160 }}>
          {slices.map((slice) => {
            const pct = total > 0 ? Math.round((slice.value * 100) / total) : 0
            return (
              <div
                key={slice.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <Space size={8}>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: slice.color,
                    }}
                  />
                  <Typography.Text>{slice.label}</Typography.Text>
                </Space>
                <Typography.Text strong>
                  {slice.value}{' '}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    ({pct}%)
                  </Typography.Text>
                </Typography.Text>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { embedded } = useEmbeddedWorkbench()
  const { canAccessK8s } = useAuth()
  const { isEn } = useTianxuanLocale()
  const navigate = useNavigate()
  const [selectedNs, setSelectedNs] = useState<string>('ALL')
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true)

  const dtpOverviewQuery = useQuery({
    queryKey: ['tianxuan', 'dtp-overview'],
    queryFn: ({ signal }) => dtpApi.getOverview(signal),
    refetchInterval: autoRefresh ? 15_000 : false,
  })

  const k8sOverviewQuery = useQuery({
    enabled: canAccessK8s,
    queryKey: ['tianxuan', 'k8s-overview', selectedNs],
    queryFn: ({ signal }) => k8sApi.getOverview(selectedNs, signal),
    refetchInterval: autoRefresh && canAccessK8s ? 15_000 : false,
  })

  const dtp = dtpOverviewQuery.data
  const k8s = k8sOverviewQuery.data

  const totalWorkloads = (k8s?.totalDeployments ?? 0) + (k8s?.totalStatefulSets ?? 0)
  const readyWorkloads = (k8s?.readyDeployments ?? 0) + (k8s?.readyStatefulSets ?? 0)
  const workloadHealthPct =
    totalWorkloads > 0 ? Math.round((readyWorkloads * 100) / totalWorkloads) : 100

  const namespaceColumns: WorkspaceTableColumn<K8sNamespaceSummary>[] = [
    {
      title: isEn ? 'Namespace' : '命名空间',
      dataIndex: 'namespace',
      key: 'namespace',
      render: (ns: string) => <Tag color="geekblue">{ns}</Tag>,
    },
    {
      title: isEn ? 'Workloads (Ready / Total)' : '工作负载 (就绪/总数)',
      key: 'workloads',
      render: (_, row) => {
        const pct = row.workloadCount > 0 ? Math.round((row.readyWorkloadCount * 100) / row.workloadCount) : 100
        return (
          <Space>
            <Typography.Text strong>
              {row.readyWorkloadCount} / {row.workloadCount}
            </Typography.Text>
            <Tag color={pct === 100 ? 'success' : 'warning'}>{pct}%</Tag>
          </Space>
        )
      },
    },
    {
      title: isEn ? 'Pods (Ready / Abnormal / Restarts)' : 'Pod (就绪 / 异常 / 重启)',
      key: 'pods',
      render: (_, row) => (
        <Space size={6}>
          <Tag color="green">
            {isEn ? 'Ready' : '就绪'} {row.readyPodCount}
          </Tag>
          {row.abnormalPodCount > 0 && (
            <Tag color="error">
              {isEn ? 'Abnormal' : '异常'} {row.abnormalPodCount}
            </Tag>
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isEn ? 'Restarts' : '重启'} {row.totalRestarts}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: isEn ? 'Services / Active Endpoints' : 'Service / 活跃端点',
      key: 'services',
      render: (_, row) =>
        isEn
          ? `${row.serviceCount} svc / ${row.readyEndpointCount} ep`
          : `${row.serviceCount} 服务 / ${row.readyEndpointCount} 端点`,
    },
    {
      title: isEn ? 'CPU Quota (Req / Lim)' : 'CPU 配额 (Req / Lim)',
      key: 'cpu',
      render: (_, row) => {
        const pct =
          row.cpuLimitMillis > 0
            ? Math.min(100, Math.round((row.cpuRequestMillis * 100) / row.cpuLimitMillis))
            : 0
        return (
          <div style={{ minWidth: 160 }}>
            <Typography.Text style={{ fontSize: 12 }}>
              {formatCpuMillis(row.cpuRequestMillis)} / {formatCpuMillis(row.cpuLimitMillis)}
            </Typography.Text>
            <Progress percent={pct} size="small" showInfo={false} strokeColor="#1677ff" />
          </div>
        )
      },
    },
    {
      title: isEn ? 'Memory Quota (Req / Lim)' : '内存配额 (Req / Lim)',
      key: 'mem',
      render: (_, row) => {
        const pct =
          row.memoryLimitBytes > 0
            ? Math.min(100, Math.round((row.memoryRequestBytes * 100) / row.memoryLimitBytes))
            : 0
        return (
          <div style={{ minWidth: 160 }}>
            <Typography.Text style={{ fontSize: 12 }}>
              {formatBytes(row.memoryRequestBytes)} / {formatBytes(row.memoryLimitBytes)}
            </Typography.Text>
            <Progress percent={pct} size="small" showInfo={false} strokeColor="#722ed1" />
          </div>
        )
      },
    },
  ]

  const hotExecutorColumns: WorkspaceTableColumn<DtpHotExecutorItem>[] = [
    {
      title: isEn ? 'Application / Executor' : '应用 / 执行器',
      key: 'name',
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{r.executorName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.appName} · {r.instanceId}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: isEn ? 'Model' : '调度模型',
      key: 'kind',
      width: 120,
      render: (_, r) => (
        <Tag color={r.virtual ? 'purple' : 'blue'}>
          {r.virtual ? (isEn ? 'Virtual' : '虚拟线程') : (isEn ? 'Platform' : '平台线程池')}
        </Tag>
      ),
    },
    {
      title: isEn ? 'Concurrency Utilization' : '线程/并发水位',
      key: 'threadPct',
      width: 170,
      render: (_, r) => (
        <div>
          <Typography.Text style={{ fontSize: 12 }}>
            {r.activeCount} / {r.maxCapacity || '∞'} ({r.threadUtilizationPercent}%)
          </Typography.Text>
          <Progress
            percent={r.threadUtilizationPercent}
            size="small"
            showInfo={false}
            status={r.threadUtilizationPercent >= 85 ? 'exception' : 'normal'}
          />
        </div>
      ),
    },
    {
      title: isEn ? 'Queue Saturation' : '队列饱和度',
      key: 'queuePct',
      width: 160,
      render: (_, r) =>
        r.virtual ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isEn ? 'Unbounded Virtual' : '无界虚拟队列'}
          </Typography.Text>
        ) : (
          <div>
            <Typography.Text style={{ fontSize: 12 }}>
              {r.queueSize} / {r.queueCapacity || '∞'} ({r.queueUtilizationPercent}%)
            </Typography.Text>
            <Progress
              percent={r.queueUtilizationPercent}
              size="small"
              showInfo={false}
              status={r.queueUtilizationPercent >= 80 ? 'exception' : 'normal'}
            />
          </div>
        ),
    },
    {
      title: isEn ? 'Rejected / Failed' : '拒绝 / 失败',
      key: 'errors',
      width: 120,
      render: (_, r) => (
        <Space size={4}>
          <Tag color={r.rejectedTasks > 0 ? 'error' : 'default'}>
            {isEn ? 'Rej' : '拒'} {r.rejectedTasks}
          </Tag>
          <Tag color={r.failedTasks > 0 ? 'warning' : 'default'}>
            {isEn ? 'Fail' : '败'} {r.failedTasks}
          </Tag>
        </Space>
      ),
    },
  ]

  const anomalyColumns: WorkspaceTableColumn<K8sAnomalyItem>[] = [
    {
      title: isEn ? 'Resource' : '资源对象',
      key: 'obj',
      render: (_, a) => (
        <Space direction="vertical" size={0}>
          <Space size={4}>
            <Tag color={a.severity === 'HIGH' ? 'error' : 'warning'}>{a.kind}</Tag>
            <Typography.Text strong code>
              {a.name}
            </Typography.Text>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isEn ? 'NS' : '命名空间'}: {a.namespace} · {a.detail}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: isEn ? 'Reason' : '诊断原因',
      dataIndex: 'reason',
      key: 'reason',
      width: 170,
      render: (reason: string) => <Tag color="volcano">{reason}</Tag>,
    },
    {
      title: isEn ? 'Inspect' : '快速定位',
      key: 'jump',
      width: 100,
      render: (_, a) => (
        <Button
          size="small"
          type="link"
          onClick={() =>
            navigate(
              a.kind === 'Pod'
                ? `/k8s/pods?namespace=${encodeURIComponent(a.namespace)}&pod=${encodeURIComponent(a.name)}`
                : `/k8s/workloads?namespace=${encodeURIComponent(a.namespace)}`,
            )
          }
        >
          {isEn ? 'Diagnose' : '排障'} <RightOutlined />
        </Button>
      ),
    },
  ]

  const auditColumns: WorkspaceTableColumn<DtpAuditRecord>[] = [
    {
      title: isEn ? 'Time' : '时间',
      dataIndex: 'occurredAt',
      key: 'occurredAt',
      width: 165,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: isEn ? 'Domain / Target' : '域 / 目标',
      key: 'target',
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{r.appName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.instanceId} · {r.executorName}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: isEn ? 'Operation' : '动作',
      dataIndex: 'operationType',
      key: 'operationType',
      width: 150,
      render: (op: string) => (
        <Tag color={op.startsWith('K8S_') ? 'cyan' : 'geekblue'}>{op}</Tag>
      ),
    },
    {
      title: isEn ? 'Operator' : '操作人',
      dataIndex: 'operator',
      key: 'operator',
      width: 110,
    },
    {
      title: isEn ? 'Result' : '状态',
      dataIndex: 'success',
      key: 'success',
      width: 90,
      render: (ok: boolean) =>
        ok ? (
          <Tag color="success">{isEn ? 'Succeeded' : '成功'}</Tag>
        ) : (
          <Tag color="error">{isEn ? 'Failed' : '失败'}</Tag>
        ),
    },
  ]

  return (
    <div style={{ flex: '1 1 0%', height: '100%', minHeight: 0, overflowY: 'auto', padding: embedded ? 0 : 8 }}>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }} gutter={[12, 12]}>
        <Col>
          <Space align="center" size={10}>
            <DashboardOutlined style={{ fontSize: 22, color: '#1677ff' }} />
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {isEn
                  ? 'Tianxuan · Cloud-Native Runtime & Thread Pool Analytics'
                  : '天璇 · 云原生运行态与线程池综合报表'}
              </Typography.Title>
              <Typography.Text type="secondary">
                {isEn
                  ? 'Unified real-time telemetry across Kubernetes workloads, service endpoints, and microservice Dynamic Thread Pools (DTP)'
                  : '汇聚 Kubernetes 集群工作负载、服务注册端点与微服务动态线程池（DTP）实时运行指标'}
              </Typography.Text>
            </div>
          </Space>
        </Col>
        <Col>
          <Space wrap size={12}>
            {canAccessK8s && (
              <Button
                type="primary"
                ghost
                icon={<FileSearchOutlined />}
                data-testid="dashboard-open-system-logs"
                onClick={() =>
                  void navigate(
                    selectedNs && selectedNs !== 'ALL'
                      ? `/logs?category=PODS&namespace=${encodeURIComponent(selectedNs)}`
                      : '/logs',
                  )
                }
              >
                {isEn ? 'System Runtime Logs' : '系统运行日志'}
              </Button>
            )}
            {canAccessK8s && (
              <Select
                style={{ width: 210 }}
                value={selectedNs}
                onChange={setSelectedNs}
                options={[
                  {
                    label: isEn ? 'All Managed Namespaces' : '全部受管命名空间',
                    value: 'ALL',
                  },
                  ...(k8s?.managedNamespaces ?? ['ziwei-test', 'data-test']).map((ns) => ({
                    label: isEn ? `Namespace: ${ns}` : `命名空间: ${ns}`,
                    value: ns,
                  })),
                ]}
              />
            )}
            <Space size={6}>
              <Typography.Text type="secondary">
                {isEn ? 'Auto Refresh (15s)' : '自动刷新(15s)'}
              </Typography.Text>
              <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
            </Space>
            <Button
              icon={<ReloadOutlined />}
              loading={dtpOverviewQuery.isFetching || k8sOverviewQuery.isFetching}
              onClick={() => {
                void dtpOverviewQuery.refetch()
                if (canAccessK8s) void k8sOverviewQuery.refetch()
              }}
            >
              {isEn ? 'Refresh' : '刷新大盘'}
            </Button>
          </Space>
        </Col>
      </Row>

      {canAccessK8s && k8s && !k8s.connected && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title={isEn ? 'Kubernetes API Notice' : 'Kubernetes API 观测提示'}
          description={
            k8s.connectionMessage ||
            (isEn ? 'Not connected to Kubernetes API Server' : '暂未连接到 Kubernetes API Server')
          }
        />
      )}

      {/* 运维面板汇总快捷矩阵（最外层首页直达全套内嵌运维控制台） */}
      {canAccessK8s && (
        <Card
          size="small"
          style={{ marginBottom: 16 }}
          styles={{ header: { minHeight: 40, paddingBlock: 6 } }}
          data-testid="ops-panels-quick-hub"
          title={
            <Space size={8}>
              <AppstoreOutlined style={{ color: '#2563eb' }} />
              <span>{isEn ? 'Ops Consoles Hub' : '运维面板汇总 · 基础设施、集群与可观测控制台直达'}</span>
              <Tag color="blue" style={{ margin: 0 }}>
                {OPS_PANELS.length}
              </Tag>
            </Space>
          }
          extra={
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn
                ? 'Click to open embedded (*.egon.top SSO)'
                : '点击卡片在页签内嵌打开（共享 *.egon.top 同站登录态），也可一键在新窗口打开'}
            </Typography.Text>
          }
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 10,
            }}
          >
            {OPS_PANELS.map((panel) => {
              const label = isEn ? panel.labelEn : panel.labelZh
              const category = isEn ? panel.categoryEn : panel.categoryZh
              const desc = isEn ? panel.descEn : panel.descZh
              return (
                <Tooltip key={panel.id} title={desc} mouseEnterDelay={0.4}>
                  <div
                    role="button"
                    tabIndex={0}
                    data-testid={`ops-quick-card-${panel.id}`}
                    onClick={() => navigate(panel.path)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        navigate(panel.path)
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      borderLeft: `3px solid ${panel.accentColor}`,
                      background: '#f8fafc',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease, border-color 0.15s ease',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Typography.Text strong ellipsis style={{ fontSize: 13 }}>
                          {label}
                        </Typography.Text>
                      </div>
                      <Typography.Text
                        type="secondary"
                        ellipsis
                        style={{ display: 'block', fontSize: 11.5 }}
                      >
                        {category}
                      </Typography.Text>
                    </div>
                    <Tooltip title={isEn ? `Open ${label} in new tab` : `新窗口打开 ${label}`}>
                      <Button
                        type="text"
                        size="small"
                        aria-label={isEn ? `External ${label}` : `新窗口打开 ${label}`}
                        icon={<ExportOutlined style={{ fontSize: 12, color: '#64748b' }} />}
                        onClick={(e) => {
                          e.stopPropagation()
                          window.open(panel.url, '_blank', 'noopener,noreferrer')
                        }}
                      />
                    </Tooltip>
                  </div>
                </Tooltip>
              )
            })}
          </div>
        </Card>
      )}

      {/* 核心 KPI 矩阵 */}
      <DashboardLoading
        loading={(dtpOverviewQuery.isLoading && !dtp) || (canAccessK8s && k8sOverviewQuery.isLoading && !k8s)}
        refreshing={(dtpOverviewQuery.isFetching || (canAccessK8s && k8sOverviewQuery.isFetching)) && Boolean(dtp || k8s)}
        kpiCount={4}
        kpiRows={canAccessK8s ? 2 : 1}
        chartColumns={canAccessK8s ? [12, 12] : [24]}
        tableColumns={[12, 12]}
      >
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {canAccessK8s && (
          <>
            <Col xs={12} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title={
                    <Space size={4}>
                      <DeploymentUnitOutlined />
                      <span>{isEn ? 'K8s Workload Readiness' : 'K8s 工作负载就绪率'}</span>
                    </Space>
                  }
                  value={readyWorkloads}
                  suffix={`/ ${totalWorkloads} (${workloadHealthPct}%)`}
                  styles={{ content: { color: workloadHealthPct === 100 ? '#16a34a' : '#d97706' } }}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Deploy {k8s?.readyDeployments ?? 0}/{k8s?.totalDeployments ?? 0} · STS{' '}
                  {k8s?.readyStatefulSets ?? 0}/{k8s?.totalStatefulSets ?? 0} · CronJob{' '}
                  {k8s?.totalCronJobs ?? 0}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title={
                    <Space size={4}>
                      <ClusterOutlined />
                      <span>{isEn ? 'K8s Pods & Restarts' : 'K8s Pod 运行与重启'}</span>
                    </Space>
                  }
                  value={k8s?.runningReadyPods ?? 0}
                  suffix={`/ ${k8s?.totalPods ?? 0} Ready`}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {isEn ? 'NotReady' : '未就绪'}{' '}
                  {(k8s?.runningNotReadyPods ?? 0) + (k8s?.pendingPods ?? 0) + (k8s?.failedPods ?? 0)} ·{' '}
                  {isEn ? 'Restarts' : '累计重启'} {k8s?.totalRestarts ?? 0}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title={
                    <Space size={4}>
                      <CheckCircleOutlined />
                      <span>{isEn ? 'K8s Services & Endpoints' : 'K8s 服务与活跃端点'}</span>
                    </Space>
                  }
                  value={k8s?.healthyServices ?? 0}
                  suffix={`/ ${k8s?.totalServices ?? 0} ${isEn ? 'Svc' : '服务'}`}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {isEn ? 'Ready Endpoints' : '就绪 Endpoint'} {k8s?.readyEndpoints ?? 0} /{' '}
                  {k8s?.totalEndpoints ?? 0} · ConfigMap {k8s?.totalConfigMaps ?? 0}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title={
                    <Space size={4}>
                      <AlertOutlined />
                      <span>{isEn ? 'K8s Warnings & Quotas' : 'K8s 告警事件 & 配额'}</span>
                    </Space>
                  }
                  value={k8s?.warningEventCount ?? 0}
                  suffix={isEn ? 'Warnings' : '条 Warning'}
                  styles={{ content: { color: (k8s?.warningEventCount ?? 0) > 0 ? '#dc2626' : '#16a34a' } }}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  CPU Req {formatCpuMillis(k8s?.cpuRequestMillis)} · Mem Req{' '}
                  {formatBytes(k8s?.memoryRequestBytes)}
                </Typography.Text>
              </Card>
            </Col>
          </>
        )}

        <Col xs={12} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={
                <Space size={4}>
                  <ThunderboltOutlined />
                  <span>{isEn ? 'DTP Connected Apps / Instances' : 'DTP 已接入应用 / 实例'}</span>
                </Space>
              }
              value={dtp?.totalApps ?? 0}
              suffix={
                isEn
                  ? `Apps / ${dtp?.totalInstances ?? 0} Inst`
                  : `应用 / ${dtp?.totalInstances ?? 0} 实例`
              }
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn
                ? `Executors: ${dtp?.totalExecutors ?? 0} (Resizable ${dtp?.resizableExecutors ?? 0})`
                : `注册执行器总数: ${dtp?.totalExecutors ?? 0}（可动态调参 ${dtp?.resizableExecutors ?? 0}）`}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={isEn ? 'DTP Platform vs Virtual Pools' : 'DTP 平台线程 vs 虚拟线程'}
              value={dtp?.platformExecutors ?? 0}
              suffix={
                isEn
                  ? `Platform / ${dtp?.virtualExecutors ?? 0} Virtual`
                  : `平台 / ${dtp?.virtualExecutors ?? 0} 虚拟`
              }
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn
                ? `Core Capacity ${dtp?.totalCoreThreads ?? 0} · Max Limit ${dtp?.totalMaxThreads ?? 0}`
                : `核心线程池容量 ${dtp?.totalCoreThreads ?? 0} · 最大上限 ${dtp?.totalMaxThreads ?? 0}`}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={isEn ? 'DTP Active Concurrency / Queue' : 'DTP 实时活跃并发 / 队列'}
              value={dtp?.totalActiveThreads ?? 0}
              suffix={
                isEn
                  ? `Active / ${dtp?.totalQueuedTasks ?? 0} Queued`
                  : `活跃 / ${dtp?.totalQueuedTasks ?? 0} 排队`
              }
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn ? 'Completed Tasks: ' : '累计已完成任务: '}
              {(dtp?.totalCompletedTasks ?? 0).toLocaleString()}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={
                <Space size={4}>
                  <WarningOutlined />
                  <span>{isEn ? 'DTP Rejected / Failed Tasks' : 'DTP 累计拒绝 / 执行失败'}</span>
                </Space>
              }
              value={dtp?.totalRejectedTasks ?? 0}
              suffix={
                isEn
                  ? `Rejected / ${dtp?.totalFailedTasks ?? 0} Failed`
                  : `拒绝 / ${dtp?.totalFailedTasks ?? 0} 失败`
              }
              styles={{
                content: {
                  color:
                    (dtp?.totalRejectedTasks ?? 0) + (dtp?.totalFailedTasks ?? 0) > 0
                      ? '#dc2626'
                      : '#16a34a',
                },
              }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn ? 'Observed: ' : '采样时间: '}
              {formatLocalTime(dtp?.observedAt ?? k8s?.observedAt)}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      {/* 可视化环形分布图与微服务线程池概览 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {canAccessK8s && (
          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={
                isEn
                  ? 'Kubernetes Pod & Service Health Distribution'
                  : 'Kubernetes 容器组与工作负载状态分布报表'
              }
              extra={
                <Button type="link" size="small" onClick={() => navigate('/k8s/pods')}>
                  {isEn ? 'Pod Console' : '进入 Pod 控制台'}
                </Button>
              }
            >
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <SvgDonutReport
                    title={isEn ? 'Pod Lifecycle Distribution' : 'Pod 生命周期状态占比'}
                    centerTitle={isEn ? 'Total Pods' : 'Pods 总数'}
                    centerValue={k8s?.totalPods ?? 0}
                    slices={[
                      { label: 'Running (Ready)', value: k8s?.runningReadyPods ?? 0, color: '#16a34a' },
                      { label: 'Running (NotReady)', value: k8s?.runningNotReadyPods ?? 0, color: '#f59e0b' },
                      { label: 'Pending', value: k8s?.pendingPods ?? 0, color: '#3b82f6' },
                      { label: 'Failed', value: k8s?.failedPods ?? 0, color: '#dc2626' },
                      { label: 'Succeeded', value: k8s?.succeededPods ?? 0, color: '#8b5cf6' },
                    ]}
                  />
                </Col>
                <Col xs={24} md={12}>
                  <SvgDonutReport
                    title={isEn ? 'Service Endpoint Health' : '服务注册健康度分布'}
                    centerTitle="K8s Services"
                    centerValue={k8s?.totalServices ?? 0}
                    slices={[
                      {
                        label: isEn ? 'Healthy (Ready Endpoints)' : '健康服务 (有就绪端点)',
                        value: k8s?.healthyServices ?? 0,
                        color: '#0ea5e9',
                      },
                      {
                        label: isEn ? 'Degraded / No Endpoints' : '降级/无就绪端点',
                        value: k8s?.degradedServices ?? 0,
                        color: '#ef4444',
                      },
                    ]}
                  />
                </Col>
              </Row>
            </Card>
          </Col>
        )}

        <Col xs={24} lg={canAccessK8s ? 12 : 24}>
          <Card
            size="small"
            title={
              isEn
                ? 'Dynamic Thread Pool (DTP) Architecture & App Saturation'
                : '动态线程池（DTP）架构分布与应用水位报表'
            }
            extra={
              <Button type="link" size="small" onClick={() => navigate('/dtp/executors')}>
                {isEn ? 'Thread Pool Console' : '进入线程池治理'}
              </Button>
            }
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} md={11}>
                <SvgDonutReport
                  title={isEn ? 'Executor Model Breakdown' : '执行器线程模型占比'}
                  centerTitle={isEn ? 'Executors' : '执行器总数'}
                  centerValue={dtp?.totalExecutors ?? 0}
                  slices={[
                    {
                      label: isEn ? 'Platform Pools' : '平台线程池 (Platform)',
                      value: dtp?.platformExecutors ?? 0,
                      color: '#2563eb',
                    },
                    {
                      label: isEn ? 'Virtual Executors' : '虚拟线程执行器 (Virtual)',
                      value: dtp?.virtualExecutors ?? 0,
                      color: '#9333ea',
                    },
                  ]}
                />
              </Col>
              <Col xs={24} md={13}>
                <Typography.Text strong style={{ display: 'block', marginBottom: 10 }}>
                  {isEn
                    ? 'Peak Concurrency & Queue Watermark by Application'
                    : '各接入应用并发与队列峰值水位'}
                </Typography.Text>
                {(dtp?.appSummaries?.length ?? 0) === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={
                      isEn
                        ? 'No DTP microservice instances reporting yet'
                        : '暂无已注册上报的 DTP 微服务实例'
                    }
                  />
                ) : (
                  <div style={{ maxHeight: 155, overflowY: 'auto', paddingRight: 4 }}>
                    {(dtp?.appSummaries ?? []).map((app) => (
                      <div key={app.appName} style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                          <Typography.Text strong>{app.appName}</Typography.Text>
                          <Typography.Text type="secondary">
                            {isEn
                              ? `${app.instanceCount} inst · ${app.executorCount} pools · active ${app.activeThreads}`
                              : `${app.instanceCount} 实例 · ${app.executorCount} 池 · 活跃 ${app.activeThreads}`}
                          </Typography.Text>
                        </div>
                        <Progress
                          percent={Math.max(
                            app.maxThreadUtilizationPercent,
                            app.maxQueueUtilizationPercent,
                          )}
                          size="small"
                          status={app.rejectedTasks > 0 ? 'exception' : 'normal'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

      {/* K8s 命名空间资源配额与健康表 */}
      {canAccessK8s && (
        <Card
          size="small"
          title={
            isEn
              ? 'Managed Namespace Resource Quotas & Health Matrix'
              : '受管命名空间资源配额与运行健康度对比报表'
          }
          style={{ marginBottom: 16 }}
          extra={
            <Space>
              <Badge
                status="processing"
                text={`${isEn ? 'Cluster' : '集群'}: ${k8s?.clusterId ?? 'pveprod'}`}
              />
              <Button type="link" size="small" onClick={() => navigate('/k8s/services')}>
                {isEn ? 'Service Registry' : '查看服务注册中心'}
              </Button>
            </Space>
          }
        >
          <div style={{ height: 240, minWidth: 0 }}>
            <WorkspaceTable<K8sNamespaceSummary>
              size="small"
              selectable={false}
              showRowNumber={false}
              scrollCacheKey="dashboard-namespaces"
              rowKey="namespace"
              loading={k8sOverviewQuery.isLoading}
              columns={namespaceColumns}
              dataSource={k8s?.namespaceBreakdown ?? []}
            />
          </div>
        </Card>
      )}

      {/* 热点线程池水位榜 + K8s 异常焦点 + 近期运维审计 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={canAccessK8s ? 12 : 24}>
          <Card
            size="small"
            title={
              isEn
                ? 'Top DTP Executors by Live Load Watermark'
                : 'DTP 线程池实时负载水位 Top 排行'
            }
            style={{ marginBottom: 16 }}
          >
            <div style={{ height: 260, minWidth: 0 }}>
              <WorkspaceTable<DtpHotExecutorItem>
                size="small"
                selectable={false}
                showRowNumber={false}
                scrollCacheKey="dashboard-hot-executors"
                rowKey={(r) => `${r.appName}:${r.instanceId}:${r.executorName}`}
                loading={dtpOverviewQuery.isLoading}
                columns={hotExecutorColumns}
                dataSource={dtp?.hotExecutors ?? []}
                locale={{
                  emptyText: isEn
                    ? 'No active thread pool telemetry snapshots yet'
                    : '当前暂无活跃线程池快照数据',
                }}
              />
            </div>
          </Card>
        </Col>

        {canAccessK8s && (
          <Col xs={24} xl={12}>
            <Card
              size="small"
              title={
                isEn
                  ? 'Kubernetes Anomaly Spotlight'
                  : 'Kubernetes 异常与风险焦点 (Anomaly Spotlight)'
              }
              style={{ marginBottom: 16 }}
              extra={
                <Button type="link" size="small" onClick={() => navigate('/k8s/events')}>
                  {isEn ? 'All Cluster Events' : '全部集群事件'}
                </Button>
              }
            >
              <div style={{ height: 260, minWidth: 0 }}>
                <WorkspaceTable<K8sAnomalyItem>
                  size="small"
                  selectable={false}
                  showRowNumber={false}
                  scrollCacheKey="dashboard-anomalies"
                  rowKey={(a) => `${a.namespace}:${a.kind}:${a.name}`}
                  loading={k8sOverviewQuery.isLoading}
                  columns={anomalyColumns}
                  dataSource={k8s?.anomalies ?? []}
                  locale={{
                    emptyText: isEn
                      ? 'All workloads and pods across managed namespaces are healthy and Ready'
                      : '受管命名空间所有工作负载与 Pod 均处于健康就绪态',
                  }}
                />
              </div>
            </Card>
          </Col>
        )}
      </Row>

      <Card
        size="small"
        title={
          isEn
            ? 'Recent Governance Audit Trail (DTP Pool Tuning & K8s Operations)'
            : '近期运行治理审计动态（DTP 线程池调参 & K8s 运维动作）'
        }
      >
        <div style={{ height: 260, minWidth: 0 }}>
          <WorkspaceTable<DtpAuditRecord>
            size="small"
            selectable={false}
            showRowNumber={false}
            scrollCacheKey="dashboard-recent-audits"
            rowKey={(r, idx) => String(r.id ?? r.eventId ?? idx)}
            columns={auditColumns}
            dataSource={dtp?.recentAudits ?? []}
            locale={{
              emptyText: isEn ? 'No governance audit records yet' : '暂无治理变更审计记录',
            }}
          />
        </div>
      </Card>
      </DashboardLoading>
    </div>
  )
}
