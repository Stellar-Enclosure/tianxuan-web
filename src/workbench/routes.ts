import {
  validateRelativeRoutePath,
  type AppPageDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { OPS_PANELS } from './opsPanels'
import { AGENT_OBSERVATION_PAGE_CODE } from '../auth/tianxuanAuth'

export interface TianxuanRouteDefinition {
  readonly pageId: string
  readonly pattern: string
  readonly label: string
  readonly labelEn: string
  readonly groupKey?: 'ops' | 'k8s' | 'dtp' | 'configuration'
  readonly groupLabel?: string
  readonly groupLabelEn?: string
  readonly requiresK8sAdmin?: boolean
  readonly requiresAgentObservationAccess?: boolean
  readonly queryKeys?: readonly string[]
}

export const tianxuanWorkbenchRoutes: readonly TianxuanRouteDefinition[] = [
  // 1. 最外层置顶：天璇运维与运行治理总览面板（工作台首页直出）
  {
    pageId: 'tianxuan.page.dashboard',
    pattern: '/workbench',
    label: '运维与运行治理面板',
    labelEn: 'Ops & Governance Dashboard',
  },
  // 1.1 最外层置顶：全栈统一系统运行日志中心（Pod/Java/Nginx、GitLab/Harbor/Nexus、Ceph、Rocky Linux 10 & PVE）
  {
    pageId: 'tianxuan.page.logs',
    pattern: '/logs',
    label: '系统运行日志',
    labelEn: 'System Runtime Logs',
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
  },
  {
    pageId: AGENT_OBSERVATION_PAGE_CODE,
    pattern: '/agent-observations',
    label: 'Agent 可观测',
    labelEn: 'Agent Observability',
    requiresAgentObservationAccess: true,
    queryKeys: ['runId'],
  },
  // 2. 运维面板汇总（内嵌现网 PVE / Rancher / Headlamp / Grafana 等全套面板，仅 control 系统管理员 / SRE 可见）
  ...OPS_PANELS.map(
    (panel): TianxuanRouteDefinition => ({
      pageId: panel.pageId,
      pattern: panel.path,
      label: panel.labelZh,
      labelEn: panel.labelEn,
      groupKey: 'ops',
      groupLabel: '运维面板汇总',
      groupLabelEn: 'Ops Consoles Hub',
      requiresK8sAdmin: true,
    }),
  ),
  // 3. K8s 云原生面板（仅 control 系统管理员 / 系统运维可见）
  {
    pageId: 'tianxuan.page.k8s.workloads',
    pattern: '/k8s/workloads',
    label: 'K8s 工作负载',
    labelEn: 'K8s Workloads',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.services',
    pattern: '/k8s/services',
    label: '服务注册与端点',
    labelEn: 'Services & Endpoints',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.pods',
    pattern: '/k8s/pods',
    label: 'Pod 与实时日志',
    labelEn: 'Pods & Live Logs',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    requiresK8sAdmin: true,
    queryKeys: ['namespace', 'pod'],
  },
  {
    pageId: 'tianxuan.page.k8s.events',
    pattern: '/k8s/events',
    label: 'K8s 集群事件',
    labelEn: 'Cluster Events',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.configmaps',
    pattern: '/k8s/configmaps',
    label: 'ConfigMap 字典',
    labelEn: 'ConfigMaps',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    groupLabelEn: 'Kubernetes Runtime Console',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  // 4. 动态线程池治理
  {
    pageId: 'tianxuan.page.dtp.executors',
    pattern: '/dtp/executors',
    label: '动态线程池监控',
    labelEn: 'Thread Pool Executors',
    groupKey: 'dtp',
    groupLabel: '线程池治理',
    groupLabelEn: 'Dynamic Thread Pools',
  },
  {
    pageId: 'tianxuan.page.dtp.audit',
    pattern: '/dtp/audit',
    label: '治理审计日志',
    labelEn: 'Thread Pool Audit Logs',
    groupKey: 'dtp',
    groupLabel: '线程池治理',
    groupLabelEn: 'Dynamic Thread Pools',
  },
  // 5. 动态配置与运行治理
  {
    pageId: 'tianxuan.page.config.items',
    pattern: '/configs',
    label: '动态配置资源',
    labelEn: 'Dynamic Configurations',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
  },
  {
    pageId: 'tianxuan.page.config.publishes',
    pattern: '/publish-tasks',
    label: '配置发布任务',
    labelEn: 'Config Publish Tasks',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
    queryKeys: ['changeId'],
  },
  {
    pageId: 'tianxuan.page.config.instances',
    pattern: '/instances',
    label: '配置客户端实例',
    labelEn: 'Config Client Instances',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
  },
  {
    pageId: 'tianxuan.page.config.cache',
    pattern: '/cache',
    label: '配置缓存一致性',
    labelEn: 'Config Cache Consistency',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
  },
  {
    pageId: 'tianxuan.page.config.oplogs',
    pattern: '/operation-logs',
    label: '运行操作日志',
    labelEn: 'Operation Audit Logs',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    groupLabelEn: 'Dynamic Config & Instances',
  },
]

export function canAccessTianxuanRoute(
  route: TianxuanRouteDefinition,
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

export function matchTianxuanRoute(rawPath: string): TianxuanRouteDefinition | null {
  if (!validateRelativeRoutePath(rawPath)) return null
  const trimmed = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
  const normalized = trimmed === '/' || trimmed === '/dashboard' ? '/workbench' : trimmed
  return tianxuanWorkbenchRoutes.find((r) => r.pattern === normalized) ?? null
}

export function buildTianxuanCatalogPages(
  canAccessK8s: boolean,
  isEn = false,
  canAccessAgentObservations = false,
  pageCodes?: readonly string[],
): readonly AppPageDescriptor[] {
  return tianxuanWorkbenchRoutes
    .filter((route) => canAccessTianxuanRoute(route, canAccessK8s, canAccessAgentObservations, pageCodes))
    .map((route) => ({
      pageId: route.pageId,
      pattern: route.pattern,
      label: isEn ? route.labelEn : route.label,
      ...(route.groupKey
        ? {
            groupKey: route.groupKey,
            groupLabel: isEn ? route.groupLabelEn : route.groupLabel,
          }
        : {}),
      identityParams: [],
      queryKeys: route.queryKeys ?? [],
    }))
}
