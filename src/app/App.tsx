import { GlobalOutlined, LogoutOutlined } from '@ant-design/icons'
import {
  AdminThemeProvider,
  AppErrorBoundary,
  bridgeFail,
  bridgeOk,
  buildStellarConsoleNavigation,
  createStellarOAuthClient,
  DashboardLoading,
  EmbeddedWorkbench,
  EnterpriseLayout,
  I18nProvider,
  isEmbeddedInPortal,
  relayStellarPopupCallback,
  STELLAR_OIDC_LOGIN_CALLBACK_PATH,
  STELLAR_OIDC_POPUP_CALLBACK_PATH,
  useEmbeddedWorkbench,
  usePlatformLocale,
  useT,
  type AppCatalogStatus,
  type BridgeResult,
  type EnterpriseLayoutConfig,
  type Presentation,
  type RouteTarget,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  App as AntdApp,
  Badge,
  Button,
  ConfigProvider,
  Result,
  Space,
  Spin,
  Tag,
} from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  BrowserRouter,
  createMemoryRouter,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import {
  OpsPanelKeepAlivePool,
  opsPanelSessionStore,
} from '../features/ops/OpsPanelKeepAliveStage'
import { findOpsPanelByPath, OPS_PANELS } from '../features/ops/opsPanels'
import { tianxuanI18n } from '../i18n'
import { TIANXUAN_APP_CODE } from '../permissions/codes'
import { TianxuanSessionProvider, useTianxuanAccess } from './access'
import {
  allowsTianxuanPageCode,
  buildTianxuanCatalogPages,
  canAccessTianxuanRoute,
  matchTianxuanRoute,
  TIANXUAN_CONSOLE_GROUPS,
  TIANXUAN_CONSOLE_PAGES,
  TIANXUAN_CONSOLE_REDIRECTS,
  type TianxuanPageDescriptor,
} from './pages'

interface WujieWorkbenchWindow extends Window {
  $wujie?: {
    props?: {
      embedded?: boolean
      workbenchHost?: WorkbenchHost
    }
  }
}

export interface TianxuanAppProps {
  readonly workbenchHost?: WorkbenchHost
  readonly queryClient?: QueryClient
  readonly queryRetry?: number | boolean
}

const configuredBase: string =
  import.meta.env.VITE_BASE_PATH ?? import.meta.env.BASE_URL ?? '/'
const normalizedBasePath =
  configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

function resolveBrowserBasename(): string {
  if (typeof window === 'undefined') return '/'
  const pathname = window.location.pathname
  const trimmed = normalizedBasePath === '/' ? '' : normalizedBasePath.replace(/\/+$/, '')
  if (trimmed && (pathname === trimmed || pathname.startsWith(`${trimmed}/`))) {
    return trimmed
  }
  if (pathname === '/tianxuan' || pathname.startsWith('/tianxuan/')) {
    return '/tianxuan'
  }
  return '/'
}

function parseTabKeyPageId(tabKey: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(tabKey)
    if (Array.isArray(parsed) && typeof parsed[1] === 'string') {
      return parsed[1]
    }
  } catch {
    // Non-JSON tabKey fallback
  }
  return undefined
}

function OidcCallbackPage() {
  const navigate = useNavigate()
  const { isEn } = usePlatformLocale()
  const { refresh } = useTianxuanAccess()
  const [error, setError] = useState('')

  useEffect(() => {
    const client = createStellarOAuthClient(TIANXUAN_APP_CODE)
    if (!client) {
      void navigate('/workbench', { replace: true })
      return
    }
    client
      .completeRedirect(window.location.href)
      .then(async (res) => {
        client.enableSilentRenewal()
        await refresh()
        void navigate(res.returnTo || '/workbench', { replace: true })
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
  }, [isEn, navigate, refresh])

  if (error) {
    return (
      <Result
        status="error"
        title={isEn ? 'Sign-In Callback Failed' : '登录回调失败'}
        subTitle={error}
        extra={
          <Button type="primary" onClick={() => void navigate('/workbench', { replace: true })}>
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
      <Spin
        size="large"
        description={isEn ? 'Completing sign-in...' : '正在完成身份认证...'}
      />
    </div>
  )
}

function OidcPopupPage() {
  const { registrationId = '' } = useParams()
  const { isEn } = usePlatformLocale()

  useEffect(() => {
    relayStellarPopupCallback(registrationId)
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
      <Spin
        size="large"
        description={isEn ? 'Syncing authentication state...' : '正在同步认证状态...'}
      />
    </div>
  )
}

function isDashboardPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  return (
    normalized === '/' ||
    normalized === '/workbench' ||
    normalized === '/dashboard' ||
    normalized === '/overview'
  )
}

function RequireTianxuanAuth({ children }: { readonly children: ReactNode }) {
  const { status, loading, authorized, error, login, refresh } = useTianxuanAccess()
  const { isEn } = usePlatformLocale()
  const tc = useT('common')
  const { pathname } = useLocation()

  if (loading) {
    const description = tc('authLoading')
    if (isDashboardPath(pathname)) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            padding: 16,
            boxSizing: 'border-box',
            overflowY: 'auto',
          }}
        >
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

  if (status === 'forbidden') {
    return (
      <Result
        status="403"
        title={isEn ? 'Access Denied (403)' : '无访问权限 (403)'}
        subTitle={
          error ||
          (isEn
            ? 'Your current account is not subscribed or authorized for Tianxuan.'
            : '当前账号暂未开通或无权访问天璇运行治理中心。')
        }
        extra={<Button onClick={() => void refresh()}>{tc('retry')}</Button>}
      />
    )
  }

  if (!authorized) {
    return (
      <Result
        status="info"
        title={tc('platformTitle')}
        subTitle={error || tc('authPromptSubTitle')}
        extra={
          <Button type="primary" size="large" onClick={() => void login()}>
            {tc('signInPortal')}
          </Button>
        }
      />
    )
  }

  return <>{children}</>
}

function TianxuanPageGuard({
  page,
  children,
}: {
  readonly page: TianxuanPageDescriptor
  readonly children: ReactNode
}) {
  const { canAccessK8s, canAccessAgentObservations, pageCodes } = useTianxuanAccess()
  const { isEn } = usePlatformLocale()

  if (page.requiresK8sAdmin && !canAccessK8s) {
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

  if (page.requiresAgentObservationAccess && !canAccessAgentObservations) {
    return (
      <Result
        status="403"
        title={
          isEn
            ? 'You do not have access to Agent observability'
            : '无 Agent 可观测访问权限'
        }
      />
    )
  }

  if (!canAccessTianxuanRoute(page, canAccessK8s, canAccessAgentObservations, pageCodes)) {
    return (
      <Result
        status="403"
        title="403"
        subTitle={isEn ? 'Page permission required' : '缺少页面访问权限'}
      />
    )
  }

  return <>{children}</>
}

function TianxuanLanding() {
  const { pageCodes, canAccessK8s, canAccessAgentObservations } = useTianxuanAccess()
  const firstPage = buildTianxuanCatalogPages(
    canAccessK8s,
    false,
    canAccessAgentObservations,
    pageCodes,
  )[0]
  return firstPage ? (
    <Navigate to={firstPage.pattern} replace />
  ) : (
    <Result status="403" title="403" />
  )
}

function TianxuanShellLayout({ workbenchMode }: { readonly workbenchMode: boolean }) {
  const {
    identity,
    tenantCode,
    tenantId,
    canAccessK8s,
    canAccessAgentObservations,
    pageCodes,
    logout,
  } = useTianxuanAccess()
  const { isEn, toggleLocale } = usePlatformLocale()
  const tc = useT('common')
  const location = useLocation()
  const activeOpsPanel = findOpsPanelByPath(location.pathname)
  const isOpsIframeView = Boolean(activeOpsPanel && canAccessK8s)

  const allowsPage = useCallback(
    (code: string) =>
      allowsTianxuanPageCode(code, canAccessK8s, canAccessAgentObservations, pageCodes),
    [canAccessAgentObservations, canAccessK8s, pageCodes],
  )

  const navigation = useMemo(
    () =>
      buildStellarConsoleNavigation(TIANXUAN_CONSOLE_PAGES, {
        isEn,
        groups: TIANXUAN_CONSOLE_GROUPS,
        allowsPage,
      }),
    [allowsPage, isEn],
  )

  const embedded = isEmbeddedInPortal()
  const baseConfig: EnterpriseLayoutConfig = {
    platformName: tc('platformTitle'),
    logo: (
      <img
        src={`${normalizedBasePath}favicon.png`}
        alt={tc('platformShort')}
        width={28}
        height={28}
        style={{ display: 'block' }}
      />
    ),
    navigation,
    labels: {
      mainMenu: tc('mainMenu'),
      userMenu: tc('userMenu'),
      openNavigation: tc('openNavigation'),
      version: tc('version'),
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
        <Tag color="blue">
          {tenantCode || `${tc('tenantLabel')} #${tenantId}`}
        </Tag>
        {canAccessK8s && (
          <Tag color="geekblue">
            {isEn ? 'K8s Cluster Admin' : 'K8s 集群治理权限'}
          </Tag>
        )}
        <Badge status="success" text={tc('connected')} />
      </Space>
    ),
    user: {
      name: identity,
      menu: [
        {
          key: 'logout',
          label: tc('signOut'),
          icon: <LogoutOutlined />,
          onClick: () => {
            void logout()
          },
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
        data-workbench-app-id={TIANXUAN_APP_CODE}
        data-workbench-app={TIANXUAN_APP_CODE}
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

type WorkbenchNavRequestFn = (
  mode: 'push' | 'replace',
  target: { readonly path: string; readonly search?: string },
) => BridgeResult

function WorkbenchNavigationSync({
  requestNavRef,
}: {
  readonly requestNavRef: { current: WorkbenchNavRequestFn | null }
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

function TianxuanWorkbenchRouter({ workbenchHost }: { readonly workbenchHost: WorkbenchHost }) {
  const {
    status: authStatus,
    loading,
    authorized,
    canAccessK8s,
    canAccessAgentObservations,
    pageCodes,
  } = useTianxuanAccess()
  const { isEn } = usePlatformLocale()

  const hostNavigationDepthRef = useRef(0)
  const hostNavigationSeqRef = useRef(0)
  const lastHostUrlRef = useRef('/__workbench/idle')
  const activePresentedTabKeyRef = useRef<string | undefined>(undefined)
  const requestNavRef = useRef<WorkbenchNavRequestFn | null>(null)

  const memRouter = useMemo(
    () =>
      createMemoryRouter(
        [
          { path: STELLAR_OIDC_LOGIN_CALLBACK_PATH, element: <OidcCallbackPage /> },
          { path: STELLAR_OIDC_POPUP_CALLBACK_PATH, element: <OidcPopupPage /> },
          {
            path: '/',
            element: (
              <RequireTianxuanAuth>
                <TianxuanShellLayout workbenchMode />
              </RequireTianxuanAuth>
            ),
            children: [
              { path: '__workbench/idle', element: null },
              ...TIANXUAN_CONSOLE_PAGES.map((page) => ({
                path: page.path.replace(/^\/+/, ''),
                element: (
                  <TianxuanPageGuard page={page}>{page.element}</TianxuanPageGuard>
                ),
              })),
              ...TIANXUAN_CONSOLE_REDIRECTS.map((r) => ({
                path: r.from.replace(/^\/+/, ''),
                element: <Navigate to={r.to} replace />,
              })),
            ],
          },
        ],
        { initialEntries: ['/__workbench/idle'] },
      ),
    [],
  )

  useEffect(() => {
    const unsubscribe = memRouter.subscribe((state) => {
      if (hostNavigationDepthRef.current > 0) return
      if (state.location.pathname === '/__workbench/idle') return
      if (!matchTianxuanRoute(state.location.pathname)) return
      const mode = state.historyAction === 'REPLACE' ? 'replace' : 'push'
      const target: RouteTarget = {
        path: state.location.pathname,
        search: state.location.search,
      }
      hostNavigationDepthRef.current += 1
      void memRouter
        .navigate(lastHostUrlRef.current, { replace: true })
        .finally(() => {
          hostNavigationDepthRef.current = Math.max(0, hostNavigationDepthRef.current - 1)
          requestNavRef.current?.(mode, target)
        })
    })
    return () => {
      unsubscribe()
      opsPanelSessionStore.reset()
    }
  }, [memRouter])

  const navigateFromHost = useCallback(
    async (nextUrl: string) => {
      const seq = ++hostNavigationSeqRef.current
      lastHostUrlRef.current = nextUrl
      hostNavigationDepthRef.current += 1
      try {
        await memRouter.navigate(nextUrl, { replace: true })
        if (hostNavigationSeqRef.current === seq) {
          lastHostUrlRef.current = nextUrl
        }
      } finally {
        hostNavigationDepthRef.current = Math.max(0, hostNavigationDepthRef.current - 1)
      }
    },
    [memRouter],
  )

  const catalogStatus: AppCatalogStatus = loading
    ? 'authorizing'
    : authStatus === 'error'
      ? 'failed'
      : authorized
        ? 'ready'
        : 'denied'

  const catalogPages = useMemo(() => {
    if (catalogStatus !== 'ready') return []
    return buildTianxuanCatalogPages(
      canAccessK8s,
      isEn,
      canAccessAgentObservations,
      pageCodes,
    )
  }, [canAccessAgentObservations, canAccessK8s, catalogStatus, isEn, pageCodes])

  const handlePresent = useCallback(
    async (presentation: Presentation): Promise<BridgeResult> => {
      if (presentation.signal.aborted) {
        return bridgeFail('SUPERSEDED')
      }
      if (presentation.mode === 'suspend') {
        return bridgeOk()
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
          if (memRouter.state.location.pathname !== '/__workbench/idle') {
            await navigateFromHost('/__workbench/idle')
          }
        }
        opsPanelSessionStore.closePanels(closedOps)
        return bridgeOk()
      }

      const rawTarget = presentation.target.path
      const targetPath =
        !rawTarget ||
        rawTarget === '/' ||
        rawTarget === '/dashboard' ||
        rawTarget === '/workbench'
          ? '/workbench'
          : rawTarget === '/registry'
            ? '/k8s/services'
            : rawTarget
      const matched = matchTianxuanRoute(targetPath)
      if (!matched) {
        return bridgeFail('NOT_FOUND')
      }
      if (
        !authorized ||
        !canAccessTianxuanRoute(matched, canAccessK8s, canAccessAgentObservations, pageCodes)
      ) {
        return bridgeFail('DENIED')
      }
      const reopeningOps = OPS_PANELS.find((p) => p.path === targetPath)
      if (reopeningOps) {
        opsPanelSessionStore.ensureOpened(reopeningOps.id)
      }
      activePresentedTabKeyRef.current = presentation.tabKey
      await navigateFromHost(`${targetPath}${presentation.target.search}`)
      return bridgeOk()
    },
    [
      authorized,
      canAccessAgentObservations,
      canAccessK8s,
      memRouter,
      navigateFromHost,
      pageCodes,
    ],
  )

  return (
    <EmbeddedWorkbench
      host={workbenchHost}
      status={catalogStatus}
      pages={catalogPages}
      onPresent={handlePresent}
    >
      <WorkbenchNavigationSync requestNavRef={requestNavRef} />
      <RouterProvider router={memRouter} />
    </EmbeddedWorkbench>
  )
}

function TianxuanStandaloneRouter() {
  const basename = resolveBrowserBasename()

  useEffect(() => () => opsPanelSessionStore.reset(), [])

  return (
    <BrowserRouter basename={basename}>
      <Routes>
        <Route path={STELLAR_OIDC_LOGIN_CALLBACK_PATH} element={<OidcCallbackPage />} />
        <Route path={STELLAR_OIDC_POPUP_CALLBACK_PATH} element={<OidcPopupPage />} />
        <Route
          path="/"
          element={
            <RequireTianxuanAuth>
              <TianxuanShellLayout workbenchMode={false} />
            </RequireTianxuanAuth>
          }
        >
          <Route index element={<TianxuanLanding />} />
          {TIANXUAN_CONSOLE_PAGES.map((page) => (
            <Route
              key={page.pageId}
              path={page.path.replace(/^\/+/, '')}
              element={
                <TianxuanPageGuard page={page}>{page.element}</TianxuanPageGuard>
              }
            />
          ))}
          {TIANXUAN_CONSOLE_REDIRECTS.map((r) => (
            <Route
              key={r.from}
              path={r.from.replace(/^\/+/, '')}
              element={<Navigate to={r.to} replace />}
            />
          ))}
          <Route path="*" element={<Navigate to="/workbench" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

function TianxuanThemedContent({ workbenchHost }: { readonly workbenchHost?: WorkbenchHost }) {
  const { isEn } = usePlatformLocale()
  const resolvedWorkbenchHost =
    workbenchHost ??
    (typeof window !== 'undefined'
      ? (window as WujieWorkbenchWindow).$wujie?.props?.workbenchHost
      : undefined)

  return (
    <ConfigProvider locale={isEn ? enUS : zhCN}>
      <AntdApp
        style={{
          height: '100%',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <TianxuanSessionProvider>
          {resolvedWorkbenchHost ? (
            <TianxuanWorkbenchRouter workbenchHost={resolvedWorkbenchHost} />
          ) : (
            <TianxuanStandaloneRouter />
          )}
        </TianxuanSessionProvider>
      </AntdApp>
    </ConfigProvider>
  )
}

export function App({ workbenchHost, queryClient: externalQueryClient, queryRetry }: TianxuanAppProps = {}) {
  const [queryClient] = useState(
    () =>
      externalQueryClient ??
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: queryRetry ?? 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  useEffect(() => {
    void tianxuanI18n.ensureInitialized()
  }, [])

  useEffect(() => {
    const ownsClient = !externalQueryClient
    return () => {
      if (ownsClient) {
        void queryClient.cancelQueries()
        queryClient.clear()
      }
    }
  }, [externalQueryClient, queryClient])

  return (
    <AppErrorBoundary>
      <I18nProvider>
        <AdminThemeProvider>
          <QueryClientProvider client={queryClient}>
            <TianxuanThemedContent workbenchHost={workbenchHost} />
          </QueryClientProvider>
        </AdminThemeProvider>
      </I18nProvider>
    </AppErrorBoundary>
  )
}

export default App
