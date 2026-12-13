import {
  validateRelativeRoutePath,
  type AppPageDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface TianxuanRouteDefinition {
  readonly pageId: string
  readonly pattern: string
  readonly label: string
  readonly groupKey: 'overview' | 'k8s' | 'dtp' | 'configuration'
  readonly groupLabel: string
  readonly requiresK8sAdmin?: boolean
  readonly queryKeys?: readonly string[]
}

export const tianxuanWorkbenchRoutes: readonly TianxuanRouteDefinition[] = [
  // 1. 运行总览报表
  {
    pageId: 'tianxuan.page.dashboard',
    pattern: '/dashboard',
    label: '运行治理总览报表',
    groupKey: 'overview',
    groupLabel: '运行总览',
  },
  // 2. K8s 云原生面板（仅 control 系统管理员 / 系统运维可见）
  {
    pageId: 'tianxuan.page.k8s.workloads',
    pattern: '/k8s/workloads',
    label: 'K8s 工作负载',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.services',
    pattern: '/k8s/services',
    label: '服务注册与端点',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.pods',
    pattern: '/k8s/pods',
    label: 'Pod 与实时日志',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    requiresK8sAdmin: true,
    queryKeys: ['namespace', 'pod'],
  },
  {
    pageId: 'tianxuan.page.k8s.events',
    pattern: '/k8s/events',
    label: 'K8s 集群事件',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  {
    pageId: 'tianxuan.page.k8s.configmaps',
    pattern: '/k8s/configmaps',
    label: 'ConfigMap 字典',
    groupKey: 'k8s',
    groupLabel: 'K8s 云原生面板',
    requiresK8sAdmin: true,
    queryKeys: ['namespace'],
  },
  // 3. 动态线程池治理
  {
    pageId: 'tianxuan.page.dtp.executors',
    pattern: '/dtp/executors',
    label: '动态线程池监控',
    groupKey: 'dtp',
    groupLabel: '线程池治理',
  },
  // 4. 从天枢迁移的动态配置与运行治理
  {
    pageId: 'tianxuan.page.configs',
    pattern: '/configs',
    label: '动态配置资源',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
  },
  {
    pageId: 'tianxuan.page.publishTasks',
    pattern: '/publish-tasks',
    label: '配置发布任务',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
    queryKeys: ['changeId'],
  },
  {
    pageId: 'tianxuan.page.instances',
    pattern: '/instances',
    label: '配置客户端实例',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
  },
  {
    pageId: 'tianxuan.page.cache',
    pattern: '/cache',
    label: '配置缓存一致性',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
  },
  {
    pageId: 'tianxuan.page.operationLogs',
    pattern: '/operation-logs',
    label: '运行操作日志',
    groupKey: 'configuration',
    groupLabel: '动态配置与运行',
  },
]

export function canAccessTianxuanRoute(
  route: TianxuanRouteDefinition,
  canAccessK8s: boolean,
): boolean {
  if (route.requiresK8sAdmin && !canAccessK8s) {
    return false
  }
  return true
}

export function matchTianxuanRoute(rawPath: string): TianxuanRouteDefinition | null {
  if (!validateRelativeRoutePath(rawPath)) return null
  const normalized = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
  return tianxuanWorkbenchRoutes.find((r) => r.pattern === normalized) ?? null
}

export function buildTianxuanCatalogPages(canAccessK8s: boolean): readonly AppPageDescriptor[] {
  return tianxuanWorkbenchRoutes
    .filter((route) => canAccessTianxuanRoute(route, canAccessK8s))
    .map((route) => ({
      pageId: route.pageId,
      pattern: route.pattern,
      label: route.label,
      groupKey: route.groupKey,
      groupLabel: route.groupLabel,
      identityParams: [],
      queryKeys: route.queryKeys ?? [],
    }))
}
