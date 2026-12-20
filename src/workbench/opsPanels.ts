export type OpsPanelCategory = 'infra' | 'k8s' | 'observability' | 'delivery' | 'data'

export interface OpsPanelVariant {
  readonly key: string
  readonly labelZh: string
  readonly labelEn: string
  readonly url: string
}

export interface OpsPanelDefinition {
  readonly id: string
  readonly pageId: string
  readonly path: string
  readonly labelZh: string
  readonly labelEn: string
  readonly shortZh: string
  readonly shortEn: string
  readonly category: OpsPanelCategory
  readonly categoryZh: string
  readonly categoryEn: string
  readonly url: string
  readonly descZh: string
  readonly descEn: string
  readonly accentColor: string
  readonly sessionNoteZh: string
  readonly sessionNoteEn: string
  readonly variants?: readonly OpsPanelVariant[]
}

export const OPS_PANELS: readonly OpsPanelDefinition[] = [
  {
    id: 'pve',
    pageId: 'tianxuan.page.ops.pve',
    path: '/ops/pve',
    labelZh: 'PVE 虚拟化控制台',
    labelEn: 'Proxmox VE Console',
    shortZh: 'PVE',
    shortEn: 'PVE',
    category: 'infra',
    categoryZh: '虚拟化与存储',
    categoryEn: 'Virtualization & Storage',
    url: 'https://pve.egon.top/',
    descZh: 'ProdPVE92 宿主机与 15 台 Rocky Linux 10 虚拟机管理面板',
    descEn: 'ProdPVE92 hypervisor and 15 Rocky Linux 10 VMs console',
    accentColor: '#ea580c',
    sessionNoteZh: '同站共享 PVEAuthCookie（Ticket 有效期 2 小时，支持浏览器自动填充密码）',
    sessionNoteEn: 'Same-site PVEAuthCookie shared (2h ticket TTL + browser password autofill)',
  },
  {
    id: 'ceph',
    pageId: 'tianxuan.page.ops.ceph',
    path: '/ops/ceph',
    labelZh: 'Ceph 存储控制台',
    labelEn: 'Ceph Storage Dashboard',
    shortZh: 'Ceph',
    shortEn: 'Ceph',
    category: 'infra',
    categoryZh: '虚拟化与存储',
    categoryEn: 'Virtualization & Storage',
    url: 'https://ceph.egon.top/',
    descZh: 'Cephadm 分布式块存储、文件系统与 RGW 对象存储集群面板',
    descEn: 'Cephadm RBD, CephFS, and RGW object storage cluster dashboard',
    accentColor: '#dc2626',
    sessionNoteZh: '同站共享 Ceph Dashboard 登录会话与浏览器密码记忆',
    sessionNoteEn: 'Same-site Ceph Dashboard session cookie & browser password autofill',
  },
  {
    id: 'headlamp',
    pageId: 'tianxuan.page.ops.headlamp',
    path: '/ops/headlamp',
    labelZh: 'Headlamp K8s 面板',
    labelEn: 'Headlamp K8s Console',
    shortZh: 'Headlamp',
    shortEn: 'Headlamp',
    category: 'k8s',
    categoryZh: 'K8s 与网络',
    categoryEn: 'Kubernetes & Networking',
    url: 'https://dashboard.k8s.internal.egon.top/dashboard/',
    descZh: 'Kubernetes 原生资源、CRD、实时事件与容器日志巡检面板',
    descEn: 'Kubernetes native resources, CRDs, events, and live container logs console',
    accentColor: '#2563eb',
    sessionNoteZh: '同站共享 Headlamp 本地存储 K8s Bearer Token，与独立窗口互通',
    sessionNoteEn: 'Same-site Headlamp K8s token storage shared with standalone tabs',
  },
  {
    id: 'hubble',
    pageId: 'tianxuan.page.ops.hubble',
    path: '/ops/hubble',
    labelZh: 'Hubble 网络观测',
    labelEn: 'Cilium Hubble UI',
    shortZh: 'Hubble',
    shortEn: 'Hubble',
    category: 'k8s',
    categoryZh: 'K8s 与网络',
    categoryEn: 'Kubernetes & Networking',
    url: 'https://hubble.k8s.internal.egon.top/hubble/',
    descZh: 'Cilium 服务依赖拓扑、东西向流量与 NetworkPolicy 实时流观测',
    descEn: 'Cilium service dependency map, L3/L4/L7 flows, and NetworkPolicy diagnostics',
    accentColor: '#4f46e5',
    sessionNoteZh: '管理网段免密直连，实时展示各命名空间服务流量拓扑',
    sessionNoteEn: 'Direct management access without extra login required',
  },
  {
    id: 'grafana',
    pageId: 'tianxuan.page.ops.grafana',
    path: '/ops/grafana',
    labelZh: 'Grafana 可观测大盘',
    labelEn: 'Grafana Dashboards',
    shortZh: 'Grafana',
    shortEn: 'Grafana',
    category: 'observability',
    categoryZh: '可观测性 (LGTM)',
    categoryEn: 'Observability (LGTM)',
    url: 'https://grafana.k8s.internal.egon.top/',
    descZh: 'Prometheus 指标、Loki 日志与 Tempo 链路追踪统一可视化大盘',
    descEn: 'Unified observability dashboards across Prometheus, Loki, and Tempo',
    accentColor: '#f59e0b',
    sessionNoteZh: '同站共享 grafana_session 持久 Cookie（默认支持 30 天记住登录态）',
    sessionNoteEn: 'Same-site grafana_session persistent cookie (up to 30 days Remember Me)',
  },
  {
    id: 'prometheus',
    pageId: 'tianxuan.page.ops.prometheus',
    path: '/ops/prometheus',
    labelZh: 'Prometheus 指标查询',
    labelEn: 'Prometheus Metrics',
    shortZh: 'Prometheus',
    shortEn: 'Prometheus',
    category: 'observability',
    categoryZh: '可观测性 (LGTM)',
    categoryEn: 'Observability (LGTM)',
    url: 'https://prometheus.k8s.internal.egon.top/',
    descZh: 'PromQL 时间序列即席查询、采集 Target 健康度与告警规则评估',
    descEn: 'Ad-hoc PromQL queries, scrape target health, and alerting rule evaluation',
    accentColor: '#e11d48',
    sessionNoteZh: '管理网段只读直连，无需重复输入凭据',
    sessionNoteEn: 'Direct read-only management access',
  },
  {
    id: 'alertmanager',
    pageId: 'tianxuan.page.ops.alertmanager',
    path: '/ops/alertmanager',
    labelZh: 'Alertmanager 告警',
    labelEn: 'Alertmanager Console',
    shortZh: 'Alertmanager',
    shortEn: 'Alertmanager',
    category: 'observability',
    categoryZh: '可观测性 (LGTM)',
    categoryEn: 'Observability (LGTM)',
    url: 'https://alertmanager.k8s.internal.egon.top/',
    descZh: '全栈活跃告警聚合、静默窗口 (Silences) 与自愈通知路由查看',
    descEn: 'Active alert grouping, silence windows, and self-healing notification routing',
    accentColor: '#d97706',
    sessionNoteZh: '管理网段直连查看告警与静默状态',
    sessionNoteEn: 'Direct management access to active alerts and silences',
  },
  {
    id: 'argocd',
    pageId: 'tianxuan.page.ops.argocd',
    path: '/ops/argocd',
    labelZh: 'Argo CD 持续交付',
    labelEn: 'Argo CD GitOps',
    shortZh: 'Argo CD',
    shortEn: 'Argo CD',
    category: 'delivery',
    categoryZh: 'CI/CD 与制品',
    categoryEn: 'CI/CD & Artifacts',
    url: 'https://argocd.k8s.internal.egon.top/',
    descZh: 'platform-deploy GitOps 应用同步状态、资源树与线上差异对账',
    descEn: 'platform-deploy GitOps application sync status, resource tree, and live diff',
    accentColor: '#0d9488',
    sessionNoteZh: '同站共享 argocd.token 会话 Cookie，登录后页签间自动保持认证',
    sessionNoteEn: 'Same-site argocd.token session cookie persisted across tabs',
  },
  {
    id: 'gitlab',
    pageId: 'tianxuan.page.ops.gitlab',
    path: '/ops/gitlab',
    labelZh: 'GitLab 代码与 CI',
    labelEn: 'GitLab & CI/CD',
    shortZh: 'GitLab',
    shortEn: 'GitLab',
    category: 'delivery',
    categoryZh: 'CI/CD 与制品',
    categoryEn: 'CI/CD & Artifacts',
    url: 'https://gitlab.egon.top/',
    descZh: '星垣全量源码仓库、受保护分支与 Stage11 镜像构建流水线',
    descEn: 'Stellar source repositories, protected branches, and CI/CD pipelines',
    accentColor: '#ea580c',
    sessionNoteZh: '支持勾选 Remember me 写入持久 remember_user_token Cookie',
    sessionNoteEn: 'Supports Remember Me persistent remember_user_token cookie',
  },
  {
    id: 'harbor',
    pageId: 'tianxuan.page.ops.harbor',
    path: '/ops/harbor',
    labelZh: 'Harbor 镜像仓库',
    labelEn: 'Harbor Registry',
    shortZh: 'Harbor',
    shortEn: 'Harbor',
    category: 'delivery',
    categoryZh: 'CI/CD 与制品',
    categoryEn: 'CI/CD & Artifacts',
    url: 'https://harbor.egon.top/',
    descZh: 'stellar-ziwei 业务容器镜像摘要、Robot 凭据与基础镜像仓库',
    descEn: 'stellar-ziwei container image digests, robot accounts, and base images',
    accentColor: '#0891b2',
    sessionNoteZh: '同站共享 Harbor sid 会话 Cookie 与浏览器记住密码',
    sessionNoteEn: 'Same-site Harbor session cookie and browser password autofill',
  },
  {
    id: 'nexus',
    pageId: 'tianxuan.page.ops.nexus',
    path: '/ops/nexus',
    labelZh: 'Nexus 制品仓库',
    labelEn: 'Nexus Repository',
    shortZh: 'Nexus',
    shortEn: 'Nexus',
    category: 'delivery',
    categoryZh: 'CI/CD 与制品',
    categoryEn: 'CI/CD & Artifacts',
    url: 'https://nexus.egon.top/',
    descZh: '内网 Maven (top.egon:*) 与 npm (@stellar-enclosure/*) 制品仓库',
    descEn: 'Internal Maven (top.egon:*) and npm (@stellar-enclosure/*) artifact repository',
    accentColor: '#16a34a',
    sessionNoteZh: '同站共享 NXSESSIONID 会话 Cookie 与浏览器记住密码',
    sessionNoteEn: 'Same-site NXSESSIONID session cookie and browser password autofill',
  },
  {
    id: 'rabbitmq',
    pageId: 'tianxuan.page.ops.rabbitmq',
    path: '/ops/rabbitmq',
    labelZh: 'RabbitMQ 消息队列',
    labelEn: 'RabbitMQ Management',
    shortZh: 'RabbitMQ',
    shortEn: 'RabbitMQ',
    category: 'data',
    categoryZh: '数据底座',
    categoryEn: 'Stateful Data Services',
    url: 'https://rabbit-test.k8s.internal.egon.top/',
    descZh: 'Exchange / Queue 消息吞吐、堆积巡检与消费者连接管理（支持切换 Test/Prod）',
    descEn: 'Exchange/Queue throughput, backlog inspection, and consumer management (Test/Prod)',
    accentColor: '#f97316',
    sessionNoteZh: '同站保留 RabbitMQ 登录凭据状态，顶栏可一键切换 Test / Prod 集群',
    sessionNoteEn: 'Same-site session storage with instant Test / Prod cluster switch',
    variants: [
      {
        key: 'test',
        labelZh: '测试集群 (data-test)',
        labelEn: 'Test (data-test)',
        url: 'https://rabbit-test.k8s.internal.egon.top/',
      },
      {
        key: 'prod',
        labelZh: '生产集群 (data-prod)',
        labelEn: 'Prod (data-prod)',
        url: 'https://rabbit-prod.k8s.internal.egon.top/',
      },
    ],
  },
  {
    id: 'redis',
    pageId: 'tianxuan.page.ops.redis',
    path: '/ops/redis',
    labelZh: 'Redis Insight 面板',
    labelEn: 'Redis Insight',
    shortZh: 'Redis',
    shortEn: 'Redis',
    category: 'data',
    categoryZh: '数据底座',
    categoryEn: 'Stateful Data Services',
    url: 'https://redis.k8s.internal.egon.top/',
    descZh: 'Redis Cluster 在线会话 (session:*) 与业务缓存 (cache:*) 可视化工作台',
    descEn: 'Redis Cluster session (session:*) and cache (cache:*) inspection workbench',
    accentColor: '#dc2626',
    sessionNoteZh: '预置受控 ACL 连接，打开即可直接巡检测试与生产缓存键',
    sessionNoteEn: 'Pre-configured ACL cluster connections ready out of the box',
  },
]

const OPS_PANEL_BY_ID = new Map(OPS_PANELS.map((p) => [p.id, p]))
const OPS_PANEL_BY_PATH = new Map(OPS_PANELS.map((p) => [p.path, p]))

export function findOpsPanelById(id: string | undefined): OpsPanelDefinition | undefined {
  return id ? OPS_PANEL_BY_ID.get(id) : undefined
}

export function findOpsPanelByPath(pathname: string): OpsPanelDefinition | undefined {
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  return OPS_PANEL_BY_PATH.get(normalized)
}
