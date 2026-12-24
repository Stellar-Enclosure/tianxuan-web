import {
  AlertOutlined,
  AppstoreOutlined,
  ClusterOutlined,
  CodeOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  GlobalOutlined,
  HddOutlined,
  RobotOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  buildStellarConsoleCatalogPages,
  validateRelativeRoutePath,
  type AppPageDescriptor,
  type StellarConsoleMenuGroup,
  type StellarConsolePageDescriptor,
  type StellarConsoleRedirectDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { AgentObservationsPage } from '../features/agent/AgentObservationsPage'
import { CachePage } from '../features/config/CachePage'
import { ConfigsPage } from '../features/config/ConfigsPage'
import { InstancesPage } from '../features/config/InstancesPage'
import { OperationLogsPage } from '../features/config/OperationLogsPage'
import { PublishTasksPage } from '../features/config/PublishTasksPage'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { DtpWorkbenchPage } from '../features/dtp/DtpWorkbenchPage'
import { K8sConfigMapsPage } from '../features/k8s/K8sConfigMapsPage'
import { K8sEventsPage } from '../features/k8s/K8sEventsPage'
import { K8sPodsPage } from '../features/k8s/K8sPodsPage'
import { K8sServicesPage } from '../features/k8s/K8sServicesPage'
import { K8sWorkloadsPage } from '../features/k8s/K8sWorkloadsPage'
import { SystemLogsPage } from '../features/logs/SystemLogsPage'
import { OpsPanelRoutePlaceholder } from '../features/ops/OpsPanelKeepAliveStage'
import { OPS_PANELS } from '../features/ops/opsPanels'
import { TIANXUAN_PAGE_CODES } from '../permissions/codes'

export interface TianxuanPageDescriptor extends StellarConsolePageDescriptor {
  readonly pattern: string
  readonly label: string
  readonly requiresK8sAdmin?: boolean
  readonly requiresAgentObservationAccess?: boolean
}

export const TIANXUAN_CONSOLE_GROUPS: readonly StellarConsoleMenuGroup[] = [
  {
    key: 'ops',
    labelZh: '运维面板汇总',
    labelEn: 'Ops Consoles Hub',
    icon: <AppstoreOutlined />,
  },
  {
    key: 'k8s',
    labelZh: 'K8s 云原生面板',
    labelEn: 'Kubernetes Runtime Console',
    icon: <ClusterOutlined />,
  },
  {
    key: 'dtp',
    labelZh: '线程池治理',
    labelEn: 'Dynamic Thread Pools',
    icon: <ThunderboltOutlined />,
  },
  {
    key: 'configuration',
    labelZh: '动态配置与运行',
    labelEn: 'Dynamic Config & Instances',
    icon: <ControlOutlined />,
  },
]

export const TIANXUAN_CONSOLE_REDIRECTS: readonly StellarConsoleRedirectDescriptor[] = [
  { from: '/dashboard', to: '/workbench' },
  { from: '/registry', to: '/k8s/services' },
]

export const TIANXUAN_CONSOLE_PAGES: readonly TianxuanPageDescriptor[] = [
  {
    pageId: TIANXUAN_PAGE_CODES.dashboard,
    pageCode: TIANXUAN_PAGE_CODES.dashboard,
    path: '/workbench',
    pattern: '/workbench',
    navKey: 'dashboard',
    label: '运维与运行治理面板',
    labelZh: '运维与运行治理面板',
    labelEn: 'Ops & Governance Dashboard',
    icon: <DashboardOutlined />,
    isDashboard: true,
    element: <DashboardPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.logs,
    pageCode: TIANXUAN_PAGE_CODES.logs,
    path: '/logs',
    pattern: '/logs',
    navKey: 'system-logs',
    label: '系统运行日志',
    labelZh: '系统运行日志',
    labelEn: 'System Runtime Logs',
    icon: <FileSearchOutlined />,
    requiresK8sAdmin: true,
    queryKeys: [
      'category',
      'namespace',
      'pod',
      'container',
      'traceId',
      'host',
      'node',
      'service',
      'unit',
      'cephDaemon',
    ],
    element: <SystemLogsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.agentObservations,
    pageCode: TIANXUAN_PAGE_CODES.agentObservations,
    path: '/agent-observations',
    pattern: '/agent-observations',
    navKey: 'agent-observations',
    label: 'Agent 可观测',
    labelZh: 'Agent 可观测',
    labelEn: 'Agent Observability',
    icon: <RobotOutlined />,
    requiresAgentObservationAccess: true,
    queryKeys: ['runId'],
    element: <AgentObservationsPage />,
  },
  ...OPS_PANELS.map(
    (panel): TianxuanPageDescriptor => ({
      pageId: panel.pageId,
      pageCode: panel.pageId,
      path: panel.path,
      pattern: panel.path,
      navKey: `ops-${panel.id}`,
      label: panel.labelZh,
      labelZh: panel.labelZh,
      labelEn: panel.labelEn,
      groupKey: 'ops',
      groupLabelZh: '运维面板汇总',
      groupLabelEn: 'Ops Consoles Hub',
      icon: <GlobalOutlined />,
      requiresK8sAdmin: true,
      element: <OpsPanelRoutePlaceholder />,
    }),
  ),
  {
    pageId: TIANXUAN_PAGE_CODES.k8sWorkloads,
    pageCode: TIANXUAN_PAGE_CODES.k8sWorkloads,
    path: '/k8s/workloads',
    pattern: '/k8s/workloads',
    navKey: 'k8s-workloads',
    label: 'K8s 工作负载',
    labelZh: 'K8s 工作负载',
    labelEn: 'K8s Workloads',
    groupKey: 'k8s',
    groupLabelZh: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    icon: <DeploymentUnitOutlined />,
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
    element: <K8sWorkloadsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.k8sServices,
    pageCode: TIANXUAN_PAGE_CODES.k8sServices,
    path: '/k8s/services',
    pattern: '/k8s/services',
    navKey: 'k8s-services',
    label: '服务注册与端点',
    labelZh: '服务注册与端点',
    labelEn: 'Services & Endpoints',
    groupKey: 'k8s',
    groupLabelZh: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    icon: <ClusterOutlined />,
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
    element: <K8sServicesPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.k8sPods,
    pageCode: TIANXUAN_PAGE_CODES.k8sPods,
    path: '/k8s/pods',
    pattern: '/k8s/pods',
    navKey: 'k8s-pods',
    label: 'Pod 与实时日志',
    labelZh: 'Pod 与实时日志',
    labelEn: 'Pods & Live Logs',
    groupKey: 'k8s',
    groupLabelZh: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    icon: <CodeOutlined />,
    requiresK8sAdmin: true,
    queryKeys: ['namespace', 'pod'],
    element: <K8sPodsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.k8sEvents,
    pageCode: TIANXUAN_PAGE_CODES.k8sEvents,
    path: '/k8s/events',
    pattern: '/k8s/events',
    navKey: 'k8s-events',
    label: 'K8s 集群事件',
    labelZh: 'K8s 集群事件',
    labelEn: 'Cluster Events',
    groupKey: 'k8s',
    groupLabelZh: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    icon: <AlertOutlined />,
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
    element: <K8sEventsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.k8sConfigmaps,
    pageCode: TIANXUAN_PAGE_CODES.k8sConfigmaps,
    path: '/k8s/configmaps',
    pattern: '/k8s/configmaps',
    navKey: 'k8s-configmaps',
    label: 'ConfigMap 字典',
    labelZh: 'ConfigMap 字典',
    labelEn: 'ConfigMaps',
    groupKey: 'k8s',
    groupLabelZh: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    icon: <HddOutlined />,
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
    element: <K8sConfigMapsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.dtpExecutors,
    pageCode: TIANXUAN_PAGE_CODES.dtpExecutors,
    path: '/dtp/executors',
    pattern: '/dtp/executors',
    navKey: 'dtp-executors',
    label: '动态线程池监控',
    labelZh: '动态线程池监控',
    labelEn: 'Thread Pool Executors',
    groupKey: 'dtp',
    groupLabelZh: '线程池治理',
    groupLabelEn: 'Dynamic Thread Pools',
    icon: <ThunderboltOutlined />,
    element: <DtpWorkbenchPage key="executors" />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.dtpAudit,
    pageCode: TIANXUAN_PAGE_CODES.dtpAudit,
    path: '/dtp/audit',
    pattern: '/dtp/audit',
    navKey: 'dtp-audit',
    label: '治理审计日志',
    labelZh: '治理审计日志',
    labelEn: 'Thread Pool Audit Logs',
    groupKey: 'dtp',
    groupLabelZh: '线程池治理',
    groupLabelEn: 'Dynamic Thread Pools',
    icon: <FileSearchOutlined />,
    element: <DtpWorkbenchPage key="audit" auditOnly />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.configItems,
    pageCode: TIANXUAN_PAGE_CODES.configItems,
    path: '/configs',
    pattern: '/configs',
    navKey: 'configs',
    label: '动态配置资源',
    labelZh: '动态配置资源',
    labelEn: 'Dynamic Configurations',
    groupKey: 'configuration',
    groupLabelZh: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    icon: <FileTextOutlined />,
    element: <ConfigsPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.configPublishes,
    pageCode: TIANXUAN_PAGE_CODES.configPublishes,
    path: '/publish-tasks',
    pattern: '/publish-tasks',
    navKey: 'publish-tasks',
    label: '配置发布任务',
    labelZh: '配置发布任务',
    labelEn: 'Config Publish Tasks',
    groupKey: 'configuration',
    groupLabelZh: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    icon: <DeploymentUnitOutlined />,
    queryKeys: ['changeId'],
    element: <PublishTasksPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.configInstances,
    pageCode: TIANXUAN_PAGE_CODES.configInstances,
    path: '/instances',
    pattern: '/instances',
    navKey: 'instances',
    label: '配置客户端实例',
    labelZh: '配置客户端实例',
    labelEn: 'Config Client Instances',
    groupKey: 'configuration',
    groupLabelZh: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    icon: <ClusterOutlined />,
    element: <InstancesPage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.configCache,
    pageCode: TIANXUAN_PAGE_CODES.configCache,
    path: '/cache',
    pattern: '/cache',
    navKey: 'cache',
    label: '配置缓存一致性',
    labelZh: '配置缓存一致性',
    labelEn: 'Config Cache Consistency',
    groupKey: 'configuration',
    groupLabelZh: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    icon: <DatabaseOutlined />,
    element: <CachePage />,
  },
  {
    pageId: TIANXUAN_PAGE_CODES.configOplogs,
    pageCode: TIANXUAN_PAGE_CODES.configOplogs,
    path: '/operation-logs',
    pattern: '/operation-logs',
    navKey: 'operation-logs',
    label: '运行操作日志',
    labelZh: '运行操作日志',
    labelEn: 'Operation Audit Logs',
    groupKey: 'configuration',
    groupLabelZh: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    icon: <FileSearchOutlined />,
    element: <OperationLogsPage />,
  },
]

export const tianxuanWorkbenchRoutes = TIANXUAN_CONSOLE_PAGES
const PAGE_BY_ID = new Map(TIANXUAN_CONSOLE_PAGES.map((p) => [p.pageId, p]))

export function canAccessTianxuanRoute(
  route: Pick<TianxuanPageDescriptor, 'pageId' | 'requiresK8sAdmin' | 'requiresAgentObservationAccess'>,
  canAccessK8s: boolean,
  canAccessAgentObservations = false,
  pageCodes?: readonly string[],
): boolean {
  if (route.requiresK8sAdmin && !canAccessK8s) {
    return false
  }
  if (route.requiresAgentObservationAccess && !canAccessAgentObservations) {
    return false
  }
  return pageCodes === undefined || pageCodes.includes(route.pageId)
}

export function allowsTianxuanPageCode(
  pageCode: string,
  canAccessK8s: boolean,
  canAccessAgentObservations = false,
  pageCodes?: readonly string[],
): boolean {
  const descriptor = PAGE_BY_ID.get(pageCode)
  if (!descriptor) return false
  return canAccessTianxuanRoute(descriptor, canAccessK8s, canAccessAgentObservations, pageCodes)
}

export function matchTianxuanRoute(rawPath: string): TianxuanPageDescriptor | null {
  if (!validateRelativeRoutePath(rawPath)) return null
  const trimmed = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
  const normalized =
    trimmed === '/' || trimmed === '/dashboard'
      ? '/workbench'
      : trimmed === '/registry'
        ? '/k8s/services'
        : trimmed
  return TIANXUAN_CONSOLE_PAGES.find((r) => r.path === normalized) ?? null
}

export function buildTianxuanCatalogPages(
  canAccessK8s: boolean,
  isEn = false,
  canAccessAgentObservations = false,
  pageCodes?: readonly string[],
): readonly AppPageDescriptor[] {
  return buildStellarConsoleCatalogPages(TIANXUAN_CONSOLE_PAGES, {
    isEn,
    groups: TIANXUAN_CONSOLE_GROUPS,
    allowsPage: (code) =>
      allowsTianxuanPageCode(code, canAccessK8s, canAccessAgentObservations, pageCodes),
  })
}
