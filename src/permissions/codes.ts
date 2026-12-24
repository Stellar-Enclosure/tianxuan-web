export const TIANXUAN_APP_CODE = 'tianxuan' as const

export const AGENT_OBSERVATION_PAGE_CODE = 'tianxuan.page.agent-observations' as const
export const AGENT_OBSERVATION_CONTENT_ACTION = 'tianxuan:agent:content' as const

export const TIANXUAN_PAGE_CODES = {
  dashboard: 'tianxuan.page.dashboard',
  logs: 'tianxuan.page.logs',
  agentObservations: AGENT_OBSERVATION_PAGE_CODE,
  k8sWorkloads: 'tianxuan.page.k8s.workloads',
  k8sServices: 'tianxuan.page.k8s.services',
  k8sPods: 'tianxuan.page.k8s.pods',
  k8sEvents: 'tianxuan.page.k8s.events',
  k8sConfigmaps: 'tianxuan.page.k8s.configmaps',
  dtpExecutors: 'tianxuan.page.dtp.executors',
  dtpAudit: 'tianxuan.page.dtp.audit',
  configItems: 'tianxuan.page.config.items',
  configPublishes: 'tianxuan.page.config.publishes',
  configInstances: 'tianxuan.page.config.instances',
  configCache: 'tianxuan.page.config.cache',
  configOplogs: 'tianxuan.page.config.oplogs',
} as const

export const TIANXUAN_ACTION_CODES = {
  agentContent: AGENT_OBSERVATION_CONTENT_ACTION,
  dtpTune: 'tianxuan:dtp:tune',
  configWrite: 'tianxuan:config:write',
  configPublish: 'tianxuan:config:publish',
  cacheRebuild: 'tianxuan:cache:rebuild',
} as const

export type TianxuanPageCode = (typeof TIANXUAN_PAGE_CODES)[keyof typeof TIANXUAN_PAGE_CODES]
export type TianxuanActionCode = (typeof TIANXUAN_ACTION_CODES)[keyof typeof TIANXUAN_ACTION_CODES]
