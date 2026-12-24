import { cleanQueryParams, tianxuanApiClient } from '../shared/apiClient'

export interface K8sNamespaceSummary {
  namespace: string
  workloadCount: number
  readyWorkloadCount: number
  podCount: number
  readyPodCount: number
  abnormalPodCount: number
  serviceCount: number
  readyEndpointCount: number
  warningEventCount: number
  totalRestarts: number
  cpuRequestMillis: number
  cpuLimitMillis: number
  memoryRequestBytes: number
  memoryLimitBytes: number
}

export interface K8sAnomalyItem {
  namespace: string
  kind: string
  name: string
  severity: 'HIGH' | 'MEDIUM' | string
  reason: string
  detail: string
  restartCount: number
  observedAt?: string | null
}

export interface K8sOverviewReport {
  connected: boolean
  connectionMessage?: string
  clusterId: string
  managedNamespaces: string[]
  selectedNamespace: string
  observedAt: string
  totalDeployments: number
  readyDeployments: number
  totalStatefulSets: number
  readyStatefulSets: number
  totalJobs: number
  totalCronJobs: number
  totalPods: number
  runningReadyPods: number
  runningNotReadyPods: number
  pendingPods: number
  failedPods: number
  succeededPods: number
  totalRestarts: number
  totalServices: number
  healthyServices: number
  degradedServices: number
  totalEndpoints: number
  readyEndpoints: number
  totalConfigMaps: number
  warningEventCount: number
  normalEventCount: number
  cpuRequestMillis: number
  cpuLimitMillis: number
  memoryRequestBytes: number
  memoryLimitBytes: number
  namespaceBreakdown: K8sNamespaceSummary[]
  anomalies: K8sAnomalyItem[]
}

export interface K8sWorkloadSnapshot {
  namespace: string
  kind: string
  name: string
  uid: string
  appName: string
  partOf: string
  release: string
  replicas: number
  readyReplicas: number
  updatedReplicas: number
  availableReplicas: number
  schedule?: string | null
  suspended?: boolean | null
  lastScheduleTime?: string | null
  completions?: number | null
  succeeded?: number | null
  failed?: number | null
  images: string[]
  primaryImage: string
  imageDigest?: string | null
  cpuRequestMillis: number
  cpuLimitMillis: number
  memoryRequestBytes: number
  memoryLimitBytes: number
  configMapRefs: string[]
  labels: Record<string, string>
  restartedAt?: string | null
  createdAt?: string | null
  healthy: boolean
  statusReason: string
}

export interface K8sReplicaSetSummary {
  name: string
  revision: string
  replicas: number
  readyReplicas: number
  primaryImage: string
  createdAt?: string | null
}

export interface K8sContainerSnapshot {
  name: string
  image: string
  ready: boolean
  state: string
  reason?: string | null
  message?: string | null
  restartCount: number
  lastTerminationReason?: string | null
  lastExitCode?: number | null
  cpuRequestMillis: number
  cpuLimitMillis: number
  memoryRequestBytes: number
  memoryLimitBytes: number
  startedAt?: string | null
}

export interface K8sPodSnapshot {
  namespace: string
  name: string
  uid: string
  workloadKind: string
  workloadName: string
  appName: string
  phase: string
  ready: boolean
  readyContainers: number
  totalContainers: number
  restartCount: number
  lastTerminationReason?: string | null
  lastExitCode?: number | null
  podIp: string
  nodeName: string
  qosClass: string
  serviceAccountName: string
  createdAt?: string | null
  startedAt?: string | null
  labels: Record<string, string>
  conditions: Record<string, boolean>
  initContainers: K8sContainerSnapshot[]
  containers: K8sContainerSnapshot[]
}

export interface K8sEventSnapshot {
  namespace: string
  name: string
  type: string
  reason: string
  message: string
  involvedKind: string
  involvedName: string
  count: number
  source: string
  firstTimestamp?: string | null
  lastTimestamp?: string | null
}

export interface K8sWorkloadDetail {
  workload: K8sWorkloadSnapshot
  replicaSets: K8sReplicaSetSummary[]
  pods: K8sPodSnapshot[]
  events: K8sEventSnapshot[]
}

export interface K8sServicePort {
  name: string
  protocol: string
  appProtocol: string
  port: number
  targetPort: string
}

export interface K8sEndpointItem {
  podName: string
  podUid: string
  podIp: string
  nodeName: string
  port: number
  portName: string
  protocol: string
  ready: boolean
  serving: boolean
  terminating: boolean
}

export interface K8sServiceSnapshot {
  namespace: string
  name: string
  uid: string
  bizCode: string
  appCode: string
  env: string
  serviceType: string
  clusterIp: string
  selector: Record<string, string>
  labels: Record<string, string>
  ports: K8sServicePort[]
  endpoints: K8sEndpointItem[]
  totalEndpoints: number
  readyEndpoints: number
  healthy: boolean
  createdAt?: string | null
  observedAt?: string | null
}

export interface K8sConfigMapSnapshot {
  namespace: string
  name: string
  uid: string
  immutable: boolean
  dataKeys: string[]
  dataSizeBytes: number
  labels: Record<string, string>
  data?: Record<string, string> | null
  createdAt?: string | null
}

export interface K8sPodLogSnapshot {
  namespace: string
  podName: string
  containerName?: string | null
  tailLines: number
  sinceSeconds?: number | null
  truncated: boolean
  fetchedAt: string
  content: string
}

export interface K8sOperationOutcome {
  eventId: string
  operationType: string
  namespace: string
  kind: string
  name: string
  targetName: string
  operator: string
  occurredAt: string
  success: boolean
  message: string
}

export const k8sApi = {
  listNamespaces: (signal?: AbortSignal) =>
    tianxuanApiClient.get<string[]>('/k8s/namespaces', undefined, signal),

  getOverview: (namespace?: string, signal?: AbortSignal) =>
    tianxuanApiClient.get<K8sOverviewReport>(
      '/k8s/overview',
      cleanQueryParams({ namespace }, { omitAll: true }),
      signal,
    ),

  listWorkloads: (
    params: { namespace?: string; kind?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanApiClient.get<K8sWorkloadSnapshot[]>(
      '/k8s/workloads',
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  getWorkloadDetail: (namespace: string, kind: string, name: string, signal?: AbortSignal) =>
    tianxuanApiClient.get<K8sWorkloadDetail>(
      `/k8s/workloads/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`,
      undefined,
      signal,
    ),

  listServices: (
    params: { namespace?: string; appCode?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanApiClient.get<K8sServiceSnapshot[]>(
      '/k8s/services',
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  listPods: (
    params: { namespace?: string; workload?: string; status?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanApiClient.get<K8sPodSnapshot[]>(
      '/k8s/pods',
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  getPodLogs: (
    namespace: string,
    podName: string,
    params: { container?: string; tailLines?: number; sinceSeconds?: number; timestamps?: boolean },
    signal?: AbortSignal,
  ) =>
    tianxuanApiClient.get<K8sPodLogSnapshot>(
      `/k8s/pods/${encodeURIComponent(namespace)}/${encodeURIComponent(podName)}/logs`,
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  listEvents: (
    params: {
      namespace?: string
      type?: string
      involvedKind?: string
      involvedName?: string
      keyword?: string
    },
    signal?: AbortSignal,
  ) =>
    tianxuanApiClient.get<K8sEventSnapshot[]>(
      '/k8s/events',
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  listConfigMaps: (params: { namespace?: string; keyword?: string }, signal?: AbortSignal) =>
    tianxuanApiClient.get<K8sConfigMapSnapshot[]>(
      '/k8s/configmaps',
      cleanQueryParams(params, { omitAll: true }),
      signal,
    ),

  getConfigMapDetail: (namespace: string, name: string, signal?: AbortSignal) =>
    tianxuanApiClient.get<K8sConfigMapSnapshot>(
      `/k8s/configmaps/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`,
      undefined,
      signal,
    ),

  restartWorkload: (namespace: string, kind: string, name: string) =>
    tianxuanApiClient.post<K8sOperationOutcome>(
      `/k8s/workloads/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${encodeURIComponent(name)}/restart`,
    ),

  triggerCronJob: (namespace: string, name: string) =>
    tianxuanApiClient.post<K8sOperationOutcome>(
      `/k8s/cronjobs/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/trigger`,
    ),
}
