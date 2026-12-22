import {
  DashboardLoading,
  EmbeddedWorkbench,
  changeLanguage,
  currentLanguage,
  useEmbeddedWorkbench,
  type AppCatalogStatus,
  type BridgeResult,
  type Presentation,
  type RouteTarget,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Button, ConfigProvider, Result, Spin } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  createBrowserRouter,
  createMemoryRouter,
  Navigate,
  RouterProvider,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import {
  getOAuthClient,
  LOGIN_CALLBACK,
  POPUP_CALLBACK,
  relayPopupCallback,
} from './auth/tianxuanAuth'
import { TianxuanLayout } from './layouts/TianxuanLayout'
import { useTianxuanLocale } from './i18n/locale'
import { DashboardPage } from './pages/DashboardPage'
import { AgentObservationsPage } from './pages/agent/AgentObservationsPage'
import { DtpWorkbenchPage } from './pages/DtpWorkbenchPage'
import { CachePage } from './pages/config/CachePage'
import { ConfigsPage } from './pages/config/ConfigsPage'
import { InstancesPage } from './pages/config/InstancesPage'
import { OperationLogsPage } from './pages/config/OperationLogsPage'
import { PublishTasksPage } from './pages/config/PublishTasksPage'
import { K8sConfigMapsPage } from './pages/k8s/K8sConfigMapsPage'
import { K8sEventsPage } from './pages/k8s/K8sEventsPage'
import { K8sPodsPage } from './pages/k8s/K8sPodsPage'
import { K8sServicesPage } from './pages/k8s/K8sServicesPage'
import { K8sWorkloadsPage } from './pages/k8s/K8sWorkloadsPage'
import { SystemLogsPage } from './pages/logs/SystemLogsPage'
import {
  opsPanelSessionStore,
  OpsPanelRoutePlaceholder,
} from './pages/ops/OpsPanelKeepAliveStage'
import { OPS_PANELS } from './workbench/opsPanels'
import {
  buildTianxuanCatalogPages,
  canAccessTianxuanRoute,
  matchTianxuanRoute,
} from './workbench/routes'

interface WujieRuntimeWindow extends Window {
  $wujie?: {
    props?: {
      embedded?: boolean
      workbenchHost?: WorkbenchHost
    }
  }
}

const configuredBase: string = import.meta.env.VITE_BASE_PATH ?? import.meta.env.BASE_URL ?? '/'
const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

function OidcCallbackPage() {
  const navigate = useNavigate()
  const { isEn } = useTianxuanLocale()
  const [error, setError] = useState<string>('')

  useEffect(() => {
    const client = getOAuthClient()
    if (!client) {
      void navigate('/dashboard', { replace: true })
      return
    }
    client
      .completeRedirect(window.location.href)
      .then((res) => {
        client.enableSilentRenewal()
        void navigate(res.returnTo || '/dashboard', { replace: true })
      })
      .catch((err: unknown) =>
        setError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'OIDC callback processing failed'
              : 'OIDC 回调处理失败',
        ),
      )
  }, [navigate, isEn])

  if (error) {
    return (
      <Result
        status="error"
        title={isEn ? 'Sign-In Callback Failed' : '登录回调失败'}
        subTitle={error}
        extra={
          <Button type="primary" onClick={() => void navigate('/dashboard', { replace: true })}>
            {isEn ? 'Back to Workbench' : '返回工作台'}
          </Button>
        }
      />
    )
  }
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        flex: '1 1 0%',
        width: '100%',
        height: '100%',
        minHeight: 320,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        boxSizing: 'border-box',
      }}
    >
      <Spin size="large" description={isEn ? 'Completing sign-in...' : '正在完成身份认证...'} />
    </div>
  )
}

function OidcPopupPage() {
  const { registrationId = '' } = useParams()
  const { isEn } = useTianxuanLocale()
  useEffect(() => {
    relayPopupCallback(registrationId)
  }, [registrationId])
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        flex: '1 1 0%',
        width: '100%',
        height: '100%',
        minHeight: 240,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        boxSizing: 'border-box',
      }}
    >
      <Spin size="large" description={isEn ? 'Syncing authentication state...' : '正在同步认证状态...'} />
    </div>
  )
}

function isDashboardPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  return normalized === '/' || normalized === '/workbench' || normalized === '/dashboard' || normalized === '/overview'
}

function RequireTianxuanAuth({ children }: { children: ReactNode }) {
  const { loading, authorized, error, login, pageCodes, canAccessK8s, canAccessAgentObservations } = useAuth()
  const { isEn } = useTianxuanLocale()
  const { pathname } = useLocation()
  if (loading) {
    const description = isEn ? 'Verifying session...' : '正在验证会话'
    if (isDashboardPath(pathname)) {
      return (
        <div style={{ width: '100%', height: '100%', padding: 16, boxSizing: 'border-box', overflowY: 'auto' }}>
          <DashboardLoading
            loading
            description={description}
            kpiCount={4}
            chartColumns={[12, 12]}
            tableColumns={[12, 12]}
          />
        </div>
      )
    }
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          flex: '1 1 0%',
          width: '100%',
          height: '100%',
          minHeight: 320,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          boxSizing: 'border-box',
        }}
      >
        <Spin size="large" description={description} />
      </div>
    )
  }
  if (!authorized) {
    return (
      <Result
        status="info"
        title={
          isEn ? 'Tianxuan · Cloud-Native Ops & Governance' : '天璇 · 云原生运行治理中心'
        }
        subTitle={
          error ||
          (isEn
            ? 'Please sign in with your Stellar Portal account to access the Kubernetes Runtime Console, Dynamic Thread Pools, and Configuration Governance.'
            : '请使用星垣统一工作台身份账号登录以访问 Kubernetes 运行面板、动态线程池与配置治理。')
        }
        extra={
          <Button type="primary" size="large" onClick={() => void login()}>
            {isEn ? 'Sign In via Stellar Portal' : '前往星垣工作台登录'}
          </Button>
        }
      />
    )
  }
  const route = pathname === '/' ? null : matchTianxuanRoute(pathname)
  if (route && !canAccessTianxuanRoute(route, canAccessK8s, canAccessAgentObservations, pageCodes)) {
    return <Result status="403" title="403" subTitle={isEn ? 'Page permission required' : '缺少页面访问权限'} />
  }
  return <>{children}</>
}

function RequireK8sControlAdmin({ children }: { children: ReactNode }) {
  const { canAccessK8s } = useAuth()
  const { isEn } = useTianxuanLocale()
  if (!canAccessK8s) {
    return (
      <Result
        status="403"
        title={
          isEn
            ? 'Access Denied: Kubernetes Runtime Console'
            : '无权访问 Kubernetes 集群控制面板'
        }
        subTitle={
          isEn
            ? 'Kubernetes pre-installed services and cluster runtime views are restricted to Control tenant system administrators and SRE operators.'
            : 'Kubernetes 预置服务与集群运行面板仅限平台治理中心 (control) 系统管理员或系统运维人员查看。'
        }
      />
    )
  }
  return <>{children}</>
}

function RequireAgentObservationAccess({ children }: { children: ReactNode }) {
  const { canAccessAgentObservations } = useAuth()
  const { isEn } = useTianxuanLocale()
  if (!canAccessAgentObservations) {
    return (
      <Result
        status="403"
        title={isEn ? 'You do not have access to Agent observability' : '无 Agent 可观测访问权限'}
      />
    )
  }
  return <>{children}</>
}

const businessChildren = [
  { path: 'workbench', element: <DashboardPage /> },
  { path: 'dashboard', element: <Navigate to="/workbench" replace /> },
  {
    path: 'logs',
    element: (
      <RequireK8sControlAdmin>
        <SystemLogsPage />
      </RequireK8sControlAdmin>
    ),
  },
  {
    path: 'agent-observations',
    element: (
      <RequireAgentObservationAccess>
        <AgentObservationsPage />
      </RequireAgentObservationAccess>
    ),
  },
  ...OPS_PANELS.map((panel) => ({
    path: panel.path.slice(1),
    element: (
      <RequireK8sControlAdmin>
        <OpsPanelRoutePlaceholder />
      </RequireK8sControlAdmin>
    ),
  })),
  {
    path: 'k8s/workloads',
    element: (
      <RequireK8sControlAdmin>
        <K8sWorkloadsPage />
      </RequireK8sControlAdmin>
    ),
  },
  {
    path: 'k8s/services',
    element: (
      <RequireK8sControlAdmin>
        <K8sServicesPage />
      </RequireK8sControlAdmin>
    ),
  },
  {
    path: 'k8s/pods',
    element: (
      <RequireK8sControlAdmin>
        <K8sPodsPage />
      </RequireK8sControlAdmin>
    ),
  },
  {
    path: 'k8s/events',
    element: (
      <RequireK8sControlAdmin>
        <K8sEventsPage />
      </RequireK8sControlAdmin>
    ),
  },
  {
    path: 'k8s/configmaps',
    element: (
      <RequireK8sControlAdmin>
        <K8sConfigMapsPage />
      </RequireK8sControlAdmin>
    ),
  },
  { path: 'dtp/executors', element: <DtpWorkbenchPage key="executors" /> },
  { path: 'dtp/audit', element: <DtpWorkbenchPage key="audit" auditOnly /> },
  { path: 'configs', element: <ConfigsPage /> },
  { path: 'publish-tasks', element: <PublishTasksPage /> },
  { path: 'instances', element: <InstancesPage /> },
  { path: 'cache', element: <CachePage /> },
  { path: 'operation-logs', element: <OperationLogsPage /> },
]

function TianxuanLanding() {
  const { pageCodes, canAccessK8s, canAccessAgentObservations } = useAuth()
  const firstPage = buildTianxuanCatalogPages(canAccessK8s, false, canAccessAgentObservations, pageCodes)[0]
  return firstPage ? <Navigate to={firstPage.pattern} replace /> : <Result status="403" title="403" />
}

const standaloneRoutes = [
  { path: LOGIN_CALLBACK, element: <OidcCallbackPage /> },
  { path: POPUP_CALLBACK, element: <OidcPopupPage /> },
  {
    path: '/',
    element: (
      <AuthProvider>
        <RequireTianxuanAuth>
          <TianxuanLayout />
        </RequireTianxuanAuth>
      </AuthProvider>
    ),
    children: [
      { index: true, element: <TianxuanLanding /> },
      { path: 'registry', element: <Navigate to="/k8s/services" replace /> },
      ...businessChildren,
      { path: '*', element: <Navigate to="/workbench" replace /> },
    ],
  },
]

type NavigationRequestFn = (
  mode: 'push' | 'replace',
  target: { readonly path: string; readonly search?: string },
) => BridgeResult

function WorkbenchNavigationSync({
  requestNavRef,
}: {
  requestNavRef: { current: NavigationRequestFn | null }
}) {
  const { requestNavigation } = useEmbeddedWorkbench()
  useEffect(() => {
    requestNavRef.current = requestNavigation
    return () => {
      if (requestNavRef.current === requestNavigation) {
        requestNavRef.current = null
      }
    }
  }, [requestNavRef, requestNavigation])
  return null
}

function TianxuanWorkbenchBridge({
  workbenchHost,
  onPresent,
  requestNavRef,
  children,
}: {
  workbenchHost: WorkbenchHost
  onPresent: (
    presentation: Presentation,
    authorized: boolean,
    canAccessK8s: boolean,
    canAccessAgentObservations: boolean,
    pageCodes?: readonly string[],
  ) => Promise<BridgeResult> | BridgeResult
  requestNavRef: { current: NavigationRequestFn | null }
  children: ReactNode
}) {
  const { loading, authorized, error, canAccessK8s, canAccessAgentObservations, pageCodes } = useAuth()
  const { isEn } = useTianxuanLocale()

  const status: AppCatalogStatus = loading
    ? 'authorizing'
    : error
      ? 'failed'
      : authorized
        ? 'ready'
        : 'denied'

  const pages = useMemo(() => {
    if (status !== 'ready') return []
    return buildTianxuanCatalogPages(canAccessK8s, isEn, canAccessAgentObservations, pageCodes)
  }, [canAccessK8s, isEn, canAccessAgentObservations, pageCodes, status])

  const handlePresent = useCallback(
    (presentation: Presentation) => onPresent(presentation, authorized, canAccessK8s, canAccessAgentObservations, pageCodes),
    [authorized, canAccessK8s, canAccessAgentObservations, pageCodes, onPresent],
  )

  return (
    <EmbeddedWorkbench
      host={workbenchHost}
      status={status}
      pages={pages}
      onPresent={handlePresent}
    >
      <WorkbenchNavigationSync requestNavRef={requestNavRef} />
      {children}
    </EmbeddedWorkbench>
  )
}

export function App() {
  const { isEn, locale } = useTianxuanLocale()
  const [router, setRouter] = useState<
    ReturnType<typeof createBrowserRouter> | ReturnType<typeof createMemoryRouter> | null
  >(null)
  const hostNavigationDepthRef = useRef(0)
  const hostNavigationSeqRef = useRef(0)
  const lastHostUrlRef = useRef('/__workbench/idle')
  const activePresentedTabKeyRef = useRef<string | undefined>(undefined)
  const requestNavRef = useRef<NavigationRequestFn | null>(null)

  useEffect(() => {
    const language = currentLanguage()
    if (language && language !== locale) void changeLanguage(locale)
  }, [locale])

  useEffect(() => {
    let currentRouter:
      | ReturnType<typeof createBrowserRouter>
      | ReturnType<typeof createMemoryRouter>
      | undefined
    let unsubscribe: (() => void) | undefined
    let active = true

    const parseTabKeyPageId = (tabKey: string): string | undefined => {
      try {
        const parsed: unknown = JSON.parse(tabKey)
        if (Array.isArray(parsed) && typeof parsed[1] === 'string') {
          return parsed[1]
        }
      } catch {
        // Fall back to undefined when non-JSON tabKey is passed
      }
      return undefined
    }

    queueMicrotask(() => {
      if (!active) return
      const workbenchHost = (window as WujieRuntimeWindow).$wujie?.props?.workbenchHost
      if (!workbenchHost) {
        currentRouter = createBrowserRouter(standaloneRoutes, {
          basename: basePath === '/' ? '/' : basePath.replace(/\/$/, ''),
        })
        setRouter(currentRouter)
        return
      }

      const navigateFromHost = async (nextUrl: string) => {
        if (!currentRouter) return
        const seq = ++hostNavigationSeqRef.current
        lastHostUrlRef.current = nextUrl
        hostNavigationDepthRef.current += 1
        try {
          await currentRouter.navigate(nextUrl, { replace: true })
          if (hostNavigationSeqRef.current === seq) {
            lastHostUrlRef.current = nextUrl
          }
        } finally {
          hostNavigationDepthRef.current = Math.max(0, hostNavigationDepthRef.current - 1)
        }
      }

      const memRouter = createMemoryRouter(
        [
          { path: LOGIN_CALLBACK, element: <OidcCallbackPage /> },
          { path: POPUP_CALLBACK, element: <OidcPopupPage /> },
          {
            path: '/',
            element: (
              <AuthProvider>
                <TianxuanWorkbenchBridge
                  workbenchHost={workbenchHost}
                  requestNavRef={requestNavRef}
                  onPresent={async (presentation, authorized, canAccessK8s, canAccessAgentObservations, pageCodes): Promise<BridgeResult> => {
                    if (presentation.signal.aborted) {
                      return { ok: false, code: 'SUPERSEDED' }
                    }
                    if (presentation.mode === 'suspend') {
                      return { ok: true }
                    }
                    if (presentation.mode === 'close') {
                      const closedPageId = parseTabKeyPageId(presentation.tabKey)
                      const closedOps = OPS_PANELS.filter((panel) =>
                        closedPageId
                          ? closedPageId === panel.pageId
                          : presentation.tabKey.includes(panel.pageId),
                      ).map((panel) => panel.id)
                      if (activePresentedTabKeyRef.current === presentation.tabKey) {
                        activePresentedTabKeyRef.current = undefined
                        const currentPath =
                          currentRouter?.state.location.pathname ?? '/__workbench/idle'
                        if (currentPath !== '/__workbench/idle') {
                          await navigateFromHost('/__workbench/idle')
                        }
                      }
                      opsPanelSessionStore.closePanels(closedOps)
                      return { ok: true }
                    }
                    const rawTarget = presentation.target.path
                    const targetPath =
                      !rawTarget || rawTarget === '/' || rawTarget === '/dashboard' || rawTarget === '/workbench'
                        ? '/workbench'
                        : rawTarget === '/registry'
                          ? '/k8s/services'
                          : rawTarget
                    const matched = matchTianxuanRoute(targetPath)
                    if (!matched) {
                      return { ok: false, code: 'NOT_FOUND' }
                    }
                    if (!authorized || !canAccessTianxuanRoute(matched, canAccessK8s, canAccessAgentObservations, pageCodes)) {
                      return { ok: false, code: 'DENIED' }
                    }
                    const reopeningOps = OPS_PANELS.find((p) => p.path === targetPath)
                    if (reopeningOps) {
                      opsPanelSessionStore.ensureOpened(reopeningOps.id)
                    }
                    activePresentedTabKeyRef.current = presentation.tabKey
                    await navigateFromHost(`${targetPath}${presentation.target.search}`)
                    return { ok: true }
                  }}
                >
                  <RequireTianxuanAuth>
                    <TianxuanLayout />
                  </RequireTianxuanAuth>
                </TianxuanWorkbenchBridge>
              </AuthProvider>
            ),
            children: [
              { path: '__workbench/idle', element: null },
              ...businessChildren,
            ],
          },
        ],
        { initialEntries: ['/__workbench/idle'] },
      )

      unsubscribe = memRouter.subscribe((state) => {
        if (hostNavigationDepthRef.current > 0) return
        if (state.location.pathname === '/__workbench/idle') return
        if (!matchTianxuanRoute(state.location.pathname)) return
        const mode = state.historyAction === 'REPLACE' ? 'replace' : 'push'
        const target: RouteTarget = {
          path: state.location.pathname,
          search: state.location.search,
        }
        hostNavigationDepthRef.current += 1
        void memRouter.navigate(lastHostUrlRef.current, { replace: true }).finally(() => {
          hostNavigationDepthRef.current = Math.max(0, hostNavigationDepthRef.current - 1)
          requestNavRef.current?.(mode, target)
        })
      })

      currentRouter = memRouter
      setRouter(memRouter)
    })

    return () => {
      active = false
      unsubscribe?.()
      currentRouter?.dispose()
      opsPanelSessionStore.reset()
    }
  }, [])

  if (!router) return null
  return (
    <ConfigProvider locale={isEn ? enUS : zhCN}>
      <RouterProvider router={router} />
    </ConfigProvider>
  )
}

export default App
