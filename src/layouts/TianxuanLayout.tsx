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
  LogoutOutlined,
  RobotOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Badge, Button, Space, Tag } from 'antd'
import { useMemo } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import {
  EnterpriseLayout,
  type EnterpriseLayoutConfig,
  type EnterpriseNavigationItem,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useAuth } from '../auth/AuthContext'
import { useTianxuanLocale } from '../i18n/locale'
import { OpsPanelKeepAlivePool } from '../pages/ops/OpsPanelKeepAliveStage'
import { findOpsPanelByPath, OPS_PANELS } from '../workbench/opsPanels'
import { canAccessTianxuanRoute, matchTianxuanRoute } from '../workbench/routes'

interface WujieRuntimeWindow extends Window {
  $wujie?: { props?: { embedded?: boolean; workbenchHost?: unknown } }
}

export function TianxuanLayout() {
  const { identity, tenantCode, tenantId, canAccessK8s, canAccessAgentObservations, pageCodes, logout } = useAuth()
  const { isEn, toggleLocale, t } = useTianxuanLocale()
  const location = useLocation()
  const activeOpsPanel = findOpsPanelByPath(location.pathname)
  const isOpsIframeView = Boolean(activeOpsPanel && canAccessK8s)

  const navigation = useMemo<EnterpriseNavigationItem[]>(() => {
    const groups: EnterpriseNavigationItem[] = [
      {
        key: 'dashboard',
        label: isEn ? 'Ops & Governance Dashboard' : '运维与运行治理面板',
        path: '/workbench',
        icon: <DashboardOutlined />,
      },
    ]

    if (canAccessK8s) {
      groups.push(
        {
          key: 'system-logs',
          label: isEn ? 'System Runtime Logs' : '系统运行日志',
          path: '/logs',
          icon: <FileSearchOutlined />,
        },
        {
          key: 'ops',
          label: isEn ? 'Ops Consoles Hub' : '运维面板汇总',
          icon: <AppstoreOutlined />,
          children: OPS_PANELS.map((panel) => ({
            key: `ops-${panel.id}`,
            label: isEn ? panel.labelEn : panel.labelZh,
            path: panel.path,
            icon: <GlobalOutlined />,
          })),
        },
        {
          key: 'k8s',
          label: isEn ? 'Kubernetes Runtime Console' : 'K8s 云原生面板',
          icon: <ClusterOutlined />,
          children: [
            {
              key: 'k8s-workloads',
              label: isEn ? 'K8s Workloads' : 'K8s 工作负载',
              path: '/k8s/workloads',
              icon: <DeploymentUnitOutlined />,
            },
            {
              key: 'k8s-services',
              label: isEn ? 'Services & Endpoints' : '服务注册与端点',
              path: '/k8s/services',
              icon: <ClusterOutlined />,
            },
            {
              key: 'k8s-pods',
              label: isEn ? 'Pods & Live Logs' : 'Pod 与实时日志',
              path: '/k8s/pods',
              icon: <CodeOutlined />,
            },
            {
              key: 'k8s-events',
              label: isEn ? 'Cluster Events' : 'K8s 集群事件',
              path: '/k8s/events',
              icon: <AlertOutlined />,
            },
            {
              key: 'k8s-configmaps',
              label: isEn ? 'ConfigMaps' : 'ConfigMap 字典',
              path: '/k8s/configmaps',
              icon: <HddOutlined />,
            },
          ],
        },
      )
    }

    if (canAccessAgentObservations) {
      groups.push({
        key: 'agent-observations',
        label: isEn ? 'Agent Observability' : 'Agent 可观测',
        path: '/agent-observations',
        icon: <RobotOutlined />,
      })
    }

    groups.push(
      {
        key: 'dtp',
        label: isEn ? 'Dynamic Thread Pools' : '线程池治理',
        icon: <ThunderboltOutlined />,
        children: [
          {
            key: 'dtp-executors',
            label: isEn ? 'Thread Pool Executors' : '动态线程池监控',
            path: '/dtp/executors',
            icon: <ThunderboltOutlined />,
          },
          {
            key: 'dtp-audit',
            label: isEn ? 'Thread Pool Audit Logs' : '治理审计日志',
            path: '/dtp/audit',
            icon: <FileSearchOutlined />,
          },
        ],
      },
      {
        key: 'configuration',
        label: isEn ? 'Dynamic Config & Instances' : '动态配置与运行',
        icon: <ControlOutlined />,
        children: [
          {
            key: 'configs',
            label: isEn ? 'Dynamic Configurations' : '动态配置资源',
            path: '/configs',
            icon: <FileTextOutlined />,
          },
          {
            key: 'publish-tasks',
            label: isEn ? 'Config Publish Tasks' : '配置发布任务',
            path: '/publish-tasks',
            icon: <DeploymentUnitOutlined />,
          },
          {
            key: 'instances',
            label: isEn ? 'Config Client Instances' : '配置客户端实例',
            path: '/instances',
            icon: <ClusterOutlined />,
          },
          {
            key: 'cache',
            label: isEn ? 'Config Cache Consistency' : '配置缓存一致性',
            path: '/cache',
            icon: <DatabaseOutlined />,
          },
          {
            key: 'operation-logs',
            label: isEn ? 'Operation Audit Logs' : '运行操作日志',
            path: '/operation-logs',
            icon: <FileSearchOutlined />,
          },
        ],
      },
    )
    const filter = (item: EnterpriseNavigationItem): EnterpriseNavigationItem[] => {
      if (item.children) {
        const children = item.children.flatMap(filter)
        return children.length ? [{ ...item, children }] : []
      }
      const route = item.path && matchTianxuanRoute(item.path)
      return route && canAccessTianxuanRoute(route, canAccessK8s, canAccessAgentObservations, pageCodes) ? [item] : []
    }
    return groups.flatMap(filter)
  }, [canAccessAgentObservations, canAccessK8s, isEn, pageCodes])

  const wujieProps = (window as WujieRuntimeWindow).$wujie?.props
  const workbenchMode = wujieProps?.workbenchHost !== undefined
  const embedded = wujieProps?.embedded === true

  const baseConfig: EnterpriseLayoutConfig = {
    platformName: t(
      'platformTitle',
      '天璇 · 云原生运行治理中心',
      'Tianxuan · Cloud-Native Ops & Governance',
    ),
    logo: (
      <img
        src={`${import.meta.env.BASE_URL}favicon.png`}
        alt={isEn ? 'Tianxuan' : '天璇'}
        width={28}
        height={28}
        style={{ display: 'block' }}
      />
    ),
    navigation,
    labels: {
      mainMenu: isEn ? 'Main Menu' : '主菜单',
      userMenu: isEn ? 'User Menu' : '用户菜单',
      openNavigation: isEn ? 'Open Navigation' : '打开导航',
      version: isEn ? 'Version' : '版本',
    },
    actions: (
      <Space size={12}>
        <Button
          size="small"
          type="text"
          icon={<GlobalOutlined />}
          data-testid="tianxuan-lang-toggle"
          onClick={toggleLocale}
        >
          {isEn ? '中文' : 'EN'}
        </Button>
        <Tag color="blue">{tenantCode || (isEn ? `Tenant #${tenantId}` : `租户 #${tenantId}`)}</Tag>
        {canAccessK8s && (
          <Tag color="geekblue">{isEn ? 'K8s Cluster Admin' : 'K8s 集群治理权限'}</Tag>
        )}
        <Badge status="success" text={isEn ? 'Tianxuan Connected' : '天璇已连接'} />
      </Space>
    ),
    user: {
      name: identity,
      menu: [
        {
          key: 'logout',
          label: isEn ? 'Sign Out' : '退出登录',
          icon: <LogoutOutlined />,
          onClick: logout,
        },
      ],
    },
    footer: { version: '0.0.1' },
    contentStyle: {
      height: '100%',
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      padding: isOpsIframeView ? 0 : 12,
    },
  }

  const layoutConfig: EnterpriseLayoutConfig = workbenchMode
    ? { ...baseConfig, layoutMode: 'content', hideHeader: true, hideFooter: true }
    : embedded
      ? { ...baseConfig, layoutMode: 'embedded', hideHeader: true, hideFooter: true }
      : baseConfig

  return (
    <EnterpriseLayout config={layoutConfig}>
      <OpsPanelKeepAlivePool activePanelId={isOpsIframeView ? activeOpsPanel?.id : undefined} />
      <div
        style={{
          display: isOpsIframeView ? 'none' : 'flex',
          flexDirection: 'column',
          flex: '1 1 0%',
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <Outlet />
      </div>
    </EnterpriseLayout>
  )
}
