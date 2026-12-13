import {
  AlertOutlined,
  ClusterOutlined,
  CodeOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  HddOutlined,
  LogoutOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Badge, Space, Tag } from 'antd'
import { useMemo } from 'react'
import { Outlet } from 'react-router-dom'
import {
  EnterpriseLayout,
  type EnterpriseLayoutConfig,
  type EnterpriseNavigationItem,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useAuth } from '../auth/AuthContext'

interface WujieRuntimeWindow extends Window {
  $wujie?: { props?: { embedded?: boolean; workbenchHost?: unknown } }
}

export function TianxuanLayout() {
  const { identity, tenantCode, tenantId, canAccessK8s, logout } = useAuth()

  const navigation = useMemo<EnterpriseNavigationItem[]>(() => {
    const groups: EnterpriseNavigationItem[] = [
      {
        key: 'overview',
        label: '运行总览',
        icon: <DashboardOutlined />,
        children: [
          {
            key: 'dashboard',
            label: '运行治理总览报表',
            path: '/dashboard',
            icon: <DashboardOutlined />,
          },
        ],
      },
    ]

    if (canAccessK8s) {
      groups.push({
        key: 'k8s',
        label: 'K8s 云原生面板',
        icon: <ClusterOutlined />,
        children: [
          {
            key: 'k8s-workloads',
            label: 'K8s 工作负载',
            path: '/k8s/workloads',
            icon: <DeploymentUnitOutlined />,
          },
          {
            key: 'k8s-services',
            label: '服务注册与端点',
            path: '/k8s/services',
            icon: <ClusterOutlined />,
          },
          {
            key: 'k8s-pods',
            label: 'Pod 与实时日志',
            path: '/k8s/pods',
            icon: <CodeOutlined />,
          },
          {
            key: 'k8s-events',
            label: 'K8s 集群事件',
            path: '/k8s/events',
            icon: <AlertOutlined />,
          },
          {
            key: 'k8s-configmaps',
            label: 'ConfigMap 字典',
            path: '/k8s/configmaps',
            icon: <HddOutlined />,
          },
        ],
      })
    }

    groups.push(
      {
        key: 'dtp',
        label: '线程池治理',
        icon: <ThunderboltOutlined />,
        children: [
          {
            key: 'dtp-executors',
            label: '动态线程池监控',
            path: '/dtp/executors',
            icon: <ThunderboltOutlined />,
          },
        ],
      },
      {
        key: 'configuration',
        label: '动态配置与运行',
        icon: <ControlOutlined />,
        children: [
          {
            key: 'configs',
            label: '动态配置资源',
            path: '/configs',
            icon: <FileTextOutlined />,
          },
          {
            key: 'publish-tasks',
            label: '配置发布任务',
            path: '/publish-tasks',
            icon: <DeploymentUnitOutlined />,
          },
          {
            key: 'instances',
            label: '配置客户端实例',
            path: '/instances',
            icon: <ClusterOutlined />,
          },
          {
            key: 'cache',
            label: '配置缓存一致性',
            path: '/cache',
            icon: <DatabaseOutlined />,
          },
          {
            key: 'operation-logs',
            label: '运行操作日志',
            path: '/operation-logs',
            icon: <FileSearchOutlined />,
          },
        ],
      },
    )
    return groups
  }, [canAccessK8s])

  const wujieProps = (window as WujieRuntimeWindow).$wujie?.props
  const workbenchMode = wujieProps?.workbenchHost !== undefined
  const embedded = wujieProps?.embedded === true

  const baseConfig: EnterpriseLayoutConfig = {
    platformName: '天璇 · 云原生运行治理中心',
    logo: (
      <img
        src={`${import.meta.env.BASE_URL}favicon.png`}
        alt="天璇"
        width={28}
        height={28}
        style={{ display: 'block' }}
      />
    ),
    navigation,
    labels: {
      mainMenu: '主菜单',
      userMenu: '用户菜单',
      openNavigation: '打开导航',
      version: '版本',
    },
    actions: (
      <Space size={12}>
        <Tag color="blue">{tenantCode || `租户 #${tenantId}`}</Tag>
        {canAccessK8s && <Tag color="geekblue">K8s 集群治理权限</Tag>}
        <Badge status="success" text="天璇已连接" />
      </Space>
    ),
    user: {
      name: identity,
      menu: [
        {
          key: 'logout',
          label: '退出登录',
          icon: <LogoutOutlined />,
          onClick: logout,
        },
      ],
    },
    footer: { version: '0.0.1' },
  }

  const layoutConfig: EnterpriseLayoutConfig = workbenchMode
    ? { ...baseConfig, layoutMode: 'content', hideHeader: true, hideFooter: true }
    : embedded
      ? { ...baseConfig, layoutMode: 'embedded', hideHeader: true, hideFooter: true }
      : baseConfig

  return (
    <EnterpriseLayout config={layoutConfig}>
      <Outlet />
    </EnterpriseLayout>
  )
}
