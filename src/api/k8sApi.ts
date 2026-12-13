import { tianxuanRequestJson } from './dtpApi'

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

function buildQs(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'ALL') {
      qs.set(k, String(v))
    }
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export const k8sApi = {
  listNamespaces: (signal?: AbortSignal) =>
    tianxuanRequestJson<string[]>('/api/v1/tianxuan/k8s/namespaces', { signal }),

  getOverview: (namespace?: string, signal?: AbortSignal) =>
    tianxuanRequestJson<K8sOverviewReport>(
      `/api/v1/tianxuan/k8s/overview${buildQs({ namespace })}`,
      { signal },
    ),

  listWorkloads: (
    params: { namespace?: string; kind?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanRequestJson<K8sWorkloadSnapshot[]>(
      `/api/v1/tianxuan/k8s/workloads${buildQs(params)}`,
      { signal },
    ),

  getWorkloadDetail: (namespace: string, kind: string, name: string, signal?: AbortSignal) =>
    tianxuanRequestJson<K8sWorkloadDetail>(
      `/api/v1/tianxuan/k8s/workloads/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${encodeURIComponent(name)}`,
      { signal },
    ),

  listServices: (
    params: { namespace?: string; appCode?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanRequestJson<K8sServiceSnapshot[]>(
      `/api/v1/tianxuan/k8s/services${buildQs(params)}`,
      { signal },
    ),

  listPods: (
    params: { namespace?: string; workload?: string; status?: string; keyword?: string },
    signal?: AbortSignal,
  ) =>
    tianxuanRequestJson<K8sPodSnapshot[]>(
      `/api/v1/tianxuan/k8s/pods${buildQs(params)}`,
      { signal },
    ),

  getPodLogs: (
    namespace: string,
    podName: string,
    params: { container?: string; tailLines?: number; sinceSeconds?: number; timestamps?: boolean },
    signal?: AbortSignal,
  ) =>
    tianxuanRequestJson<K8sPodLogSnapshot>(
      `/api/v1/tianxuan/k8s/pods/${encodeURIComponent(namespace)}/${encodeURIComponent(podName)}/logs${buildQs(params)}`,
      { signal },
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
    tianxuanRequestJson<K8sEventSnapshot[]>(
      `/api/v1/tianxuan/k8s/events${buildQs(params)}`,
      { signal },
    ),

  listConfigMaps: (params: { namespace?: string; keyword?: string }, signal?: AbortSignal) =>
    tianxuanRequestJson<K8sConfigMapSnapshot[]>(
      `/api/v1/tianxuan/k8s/configmaps${buildQs(params)}`,
      { signal },
    ),

  getConfigMapDetail: (namespace: string, name: string, signal?: AbortSignal) =>
    tianxuanRequestJson<K8sConfigMapSnapshot>(
      `/api/v1/tianxuan/k8s/configmaps/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`,
      { signal },
    ),

  restartWorkload: (namespace: string, kind: string, name: string) =>
    tianxuanRequestJson<K8sOperationOutcome>(
      `/api/v1/tianxuan/k8s/workloads/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${encodeURIComponent(name)}/restart`,
      { method: 'POST' },
    ),

  triggerCronJob: (namespace: string, name: string) =>
    tianxuanRequestJson<K8sOperationOutcome>(
      `/api/v1/tianxuan/k8s/cronjobs/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/trigger`,
      { method: 'POST' },
    ),
}
