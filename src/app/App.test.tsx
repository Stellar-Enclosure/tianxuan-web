import {
  resetTianquanSessionForTest,
  writePlatformLocale,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tianxuanI18n } from '../i18n'
import { loadTianxuanScopedProfile } from './access'
import App from './App'
import { buildTianxuanCatalogPages, tianxuanWorkbenchRoutes } from './pages'

type WujieWindow = Window & {
  $wujie?: {
    props?: {
      embedded?: boolean
      workbenchHost?: {
        attach: (port: {
          version: string
          present: (presentation: unknown) => Promise<{ ok: boolean; code?: string }>
          checkLeave: (check: unknown) => { ok: boolean }
        }) => { ok: boolean }
        reportCatalog: (update: {
          catalogRevision: number
          status: string
          pages: readonly { pattern: string }[]
        }) => { ok: boolean }
        requestNavigation: (request: unknown) => { ok: boolean }
      }
      tianshuLocaleHost?: {
        getPreferredLocale: () => string | undefined
        connect: (options: {
          locale: string
          locales: readonly string[]
          changeLocale: (locale: string) => Promise<boolean>
        }) => () => void
      }
    }
  }
}

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

describe('Tianxuan App & Portal workbench-1 integration', () => {
  beforeEach(async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    localStorage.clear()
    resetTianquanSessionForTest()
    tianxuanI18n.resetForTest()
    writePlatformLocale('zh-CN')
    await tianxuanI18n.ensureInitialized()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    localStorage.clear()
    resetTianquanSessionForTest()
    delete (window as WujieWindow).$wujie
  })

  it('exposes K8s console and Ops Consoles Hub pages only to Control tenant system administrators, with dashboard ungrouped at top', () => {
    const adminPages = buildTianxuanCatalogPages(true, false, true)
    const normalTenantPages = buildTianxuanCatalogPages(false, false, false)

    expect(adminPages[0]?.pattern).toBe('/workbench')
    expect(adminPages[0]?.groupKey).toBeUndefined()
    expect(adminPages[1]?.pattern).toBe('/logs')
    expect(adminPages[1]?.label).toBe('系统运行日志')
    expect(adminPages[1]?.groupKey).toBeUndefined()
    expect(adminPages.some((p) => p.pattern === '/agent-observations' && p.pageId === 'tianxuan.page.agent-observations')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/ops/pve' && p.groupLabel === '运维面板汇总')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/ops/rancher')).toBe(false)
    expect(adminPages.some((p) => p.pattern === '/ops/headlamp')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/ops/grafana')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/k8s/services')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/k8s/workloads')).toBe(true)
    expect(adminPages.some((p) => p.pattern === '/configs')).toBe(true)

    expect(normalTenantPages.some((p) => p.pattern === '/logs')).toBe(false)
    expect(normalTenantPages.some((p) => p.pattern === '/agent-observations')).toBe(false)
    expect(buildTianxuanCatalogPages(false, false, true).some((p) => p.pattern === '/agent-observations')).toBe(true)
    expect(normalTenantPages.some((p) => p.pattern.startsWith('/ops/'))).toBe(false)
    expect(normalTenantPages.some((p) => p.pattern === '/k8s/services')).toBe(false)
    expect(normalTenantPages.some((p) => p.pattern === '/workbench')).toBe(true)
    expect(normalTenantPages.some((p) => p.pattern === '/configs')).toBe(true)
  })

  it('uses the current online configuration menu code and advertises only granted scoped pages', () => {
    const pages = buildTianxuanCatalogPages(false, false, false, ['tianxuan.page.config.publishes'])
    expect(pages.map(({ pageId, pattern }) => ({ pageId, pattern }))).toEqual([
      { pageId: 'tianxuan.page.config.publishes', pattern: '/publish-tasks' },
    ])
  })

  it('advertises the online DTP audit page independently of executor monitoring', () => {
    const pages = buildTianxuanCatalogPages(false, false, false, ['tianxuan.page.dtp.audit'])
    expect(pages.map(({ pageId, pattern }) => ({ pageId, pattern }))).toEqual([
      { pageId: 'tianxuan.page.dtp.audit', pattern: '/dtp/audit' },
    ])
  })

  it('uses only the live scope even for a verified super administrator', async () => {
    const csrfHeaders: Array<string | null> = []
    vi.stubGlobal('fetch', vi.fn((input, init?: RequestInit) => {
      csrfHeaders.push(new Headers(init?.headers).get('X-CSRF'))
      const url = String(input)
      if (url.includes('/me/data-scope')) {
        return Promise.resolve(jsonResponse({
          success: true,
          data: { tenantId: 1, username: 'tester', pageCodes: ['tianxuan.page.dtp.audit'], actionCodes: [] },
        }))
      }
      if (url.includes('/bff/auth/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          data: { tenantId: 1, username: 'tester', superAdmin: true, subscribedApps: ['tianxuan'] },
        }))
      }
      return Promise.resolve(jsonResponse({ success: false }))
    }))
    const profile = await loadTianxuanScopedProfile()
    expect(profile?.pageCodes).toEqual(['tianxuan.page.dtp.audit'])
    expect(profile?.actionCodes).toEqual([])
    expect(profile?.canAccessAgentObservations).toBe(false)
    expect(csrfHeaders).toEqual(['1', '1'])
  })

  it('attaches workbench-1 bridge, publishes full catalog for control superAdmin, and renders dual-engine dashboard', async () => {
    let attachedPort: {
      version: string
      present: (presentation: unknown) => Promise<{ ok: boolean; code?: string }>
    } | null = null
    const reportCatalog = vi.fn<
      (update: {
        catalogRevision: number
        status: string
        pages: readonly { pattern: string }[]
      }) => { ok: boolean }
    >(() => ({ ok: true }))

    let hostChangeLocale: ((locale: string) => Promise<boolean>) | undefined
    ;(window as WujieWindow).$wujie = {
      props: {
        embedded: true,
        workbenchHost: {
          attach: (port) => {
            attachedPort = port
            return { ok: true }
          },
          reportCatalog,
          requestNavigation: vi.fn(() => ({ ok: true })),
        },
        tianshuLocaleHost: {
          getPreferredLocale: () => 'zh-CN',
          connect: (opts) => {
            hostChangeLocale = opts.changeLocale
            return () => {
              hostChangeLocale = undefined
            }
          },
        },
      },
    }

    const observedUrls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((input) => {
        const url = String(input)
        observedUrls.push(url)
        if (url.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages')) {
          const parsed = new URL(url, 'http://localhost')
          const reqLocale = parsed.searchParams.get('locale') || 'zh-CN'
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                locale: reqLocale,
                defaultLocale: 'zh-CN',
                pages: {},
                elements: {},
              },
            }),
          )
        }
        if (url.includes('/bff/auth/me')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                tenantId: 1,
                tenantCode: 'control',
                superAdmin: true,
                username: 'stellar-tester',
                realName: '系统管理员',
                subscribedApps: ['tianxuan'],
              },
            }),
          )
        }
        if (url.includes('/me/data-scope?appCode=tianxuan')) {
          return Promise.resolve(jsonResponse({ success: true, data: {
            tenantId: 1, username: 'stellar-tester', pageCodes: tianxuanWorkbenchRoutes.map(route => route.pageId),
            actionCodes: ['tianxuan:agent:content'],
          } }))
        }
        if (url.includes('/dtp/overview')) {
          return Promise.resolve(
            jsonResponse({
              observedAt: '2026-12-13T01:00:00Z',
              totalApps: 3,
              totalInstances: 4,
              totalExecutors: 8,
              platformExecutors: 6,
              virtualExecutors: 2,
              resizableExecutors: 8,
              totalActiveThreads: 5,
              totalPoolSize: 24,
              totalCoreThreads: 16,
              totalMaxThreads: 64,
              totalQueuedTasks: 0,
              totalCompletedTasks: 1280,
              totalRejectedTasks: 0,
              totalFailedTasks: 0,
              appSummaries: [],
              hotExecutors: [],
              recentAudits: [],
            }),
          )
        }
        if (url.includes('/k8s/overview')) {
          return Promise.resolve(
            jsonResponse({
              connected: true,
              clusterId: 'pveprod',
              managedNamespaces: ['ziwei-test', 'data-test'],
              selectedNamespace: 'ALL',
              observedAt: '2026-12-13T01:00:00Z',
              totalDeployments: 18,
              readyDeployments: 18,
              totalStatefulSets: 3,
              readyStatefulSets: 3,
              totalJobs: 1,
              totalCronJobs: 1,
              totalPods: 28,
              runningReadyPods: 28,
              runningNotReadyPods: 0,
              pendingPods: 0,
              failedPods: 0,
              succeededPods: 0,
              totalRestarts: 1,
              totalServices: 22,
              healthyServices: 22,
              degradedServices: 0,
              totalEndpoints: 28,
              readyEndpoints: 28,
              totalConfigMaps: 15,
              warningEventCount: 0,
              normalEventCount: 12,
              cpuRequestMillis: 2400,
              cpuLimitMillis: 9600,
              memoryRequestBytes: 6442450944,
              memoryLimitBytes: 12884901888,
              namespaceBreakdown: [],
              anomalies: [],
            }),
          )
        }
        if (url.includes('/logs/facets')) {
          return Promise.resolve(
            jsonResponse({
              lokiConnected: true,
              statusMessage: 'Grafana Loki 3.7 统一日志存储已连接',
              observedAt: '2026-12-15T07:00:00Z',
              namespaces: ['ziwei-test', 'data-test', 'observability'],
              pods: ['tianxuan-service-64d9f9f98c-hsdt6'],
              containers: ['application'],
              hosts: ['gitlab', 'harbor', 'nexus', 'prodpve92'],
              platformServices: ['gitlab-sidekiq', 'harbor-core', 'pve-nginx-access'],
              middlewareNamespaces: ['data-test', 'argocd'],
              cephNodes: ['storage01', 'storage02', 'storage03'],
              cephDaemons: ['mon', 'mgr', 'osd', 'mds', 'rgw'],
              osK8sNodes: ['cp01', 'storage01', 'worker01'],
              osExternalHosts: ['prodpve92', 'admin', 'gitlab'],
              osUnits: ['kernel', 'kubelet.service', 'sshd.service'],
            }),
          )
        }
        if (url.includes('/logs/query')) {
          return Promise.resolve(
            jsonResponse({
              lokiConnected: true,
              statusMessage: 'Grafana Loki 统一日志存储已连接',
              category: 'PODS',
              executedLogQl: '{job="kubernetes-pods", namespace="ziwei-test"}',
              startTime: '2026-12-15T06:00:00Z',
              endTime: '2026-12-15T07:00:00Z',
              limit: 200,
              returnedCount: 1,
              windowTotalCount: 128,
              windowErrorCount: 2,
              windowWarnCount: 5,
              truncated: false,
              observedAt: '2026-12-15T07:00:00Z',
              volumeBuckets: [
                {
                  bucketStart: '2026-12-15T06:30:00Z',
                  totalCount: 64,
                  errorCount: 1,
                  warnCount: 2,
                },
                {
                  bucketStart: '2026-12-15T06:45:00Z',
                  totalCount: 64,
                  errorCount: 1,
                  warnCount: 3,
                },
              ],
              entries: [
                {
                  timestampNs: '1797316557565589237',
                  timestamp: '2026-12-15T06:35:57.565Z',
                  level: 'INFO',
                  category: 'PODS',
                  sourceLabel: 'ziwei-test / tianxuan-service-64d9f9f98c-hsdt6',
                  message: 'Completed initialization in 5 ms',
                  rawLine:
                    '2026-12-15T06:35:57.565Z INFO  1 [tomcat-handler-0] o.s.w.s.DispatcherServlet traceId=tr001 spanId=sp001 : Completed initialization in 5 ms',
                  traceId: 'tr001',
                  spanId: 'sp001',
                  logger: 'o.s.w.s.DispatcherServlet',
                  thread: 'tomcat-handler-0',
                  labels: {
                    job: 'kubernetes-pods',
                    namespace: 'ziwei-test',
                    pod: 'tianxuan-service-64d9f9f98c-hsdt6',
                  },
                },
              ],
            }),
          )
        }
        return Promise.resolve(jsonResponse([]))
      }),
    )

    render(<App queryRetry={false} />)

    await waitFor(() => {
      expect(attachedPort?.version).toBe('workbench-1')
      expect(reportCatalog).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'ready',
        }),
      )
    })

    const latestCatalog = reportCatalog.mock.calls.at(-1)?.[0] as
      | { pages: readonly { pattern: string }[] }
      | undefined
    expect(latestCatalog?.pages.some((p) => p.pattern === '/workbench')).toBe(true)
    expect(latestCatalog?.pages.some((p) => p.pattern === '/k8s/services')).toBe(true)
    expect(latestCatalog?.pages.some((p) => p.pattern === '/configs')).toBe(true)
    expect(latestCatalog?.pages.some((p) => p.pattern === '/agent-observations')).toBe(true)

    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 1,
        tabKey: '["tianxuan","workbench"]',
        target: { path: '/workbench', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    expect(
      await screen.findByText('天璇 · 云原生运行态与线程池综合报表'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('ops-panels-quick-hub')).toBeInTheDocument()
    expect(screen.getByTestId('ops-quick-card-pve')).toBeInTheDocument()
    expect(screen.getByTestId('ops-quick-card-grafana')).toBeInTheDocument()

    // Present embedded PVE and Grafana tabs and verify keep-alive iframe pool + close cleanup
    await act(async () => {
      const resPve = await attachedPort!.present({
        mode: 'show',
        navigationId: 2,
        tabKey: '["tianxuan","tianxuan.page.ops.pve"]',
        target: { path: '/ops/pve', search: '' },
        signal: new AbortController().signal,
      })
      expect(resPve).toEqual({ ok: true })
    })
    const pveFrame = await screen.findByTestId('ops-panel-iframe-pve')
    expect(pveFrame).toHaveAttribute('src', 'https://pve.egon.top/')

    await act(async () => {
      const resGrafana = await attachedPort!.present({
        mode: 'show',
        navigationId: 3,
        tabKey: '["tianxuan","tianxuan.page.ops.grafana"]',
        target: { path: '/ops/grafana', search: '' },
        signal: new AbortController().signal,
      })
      expect(resGrafana).toEqual({ ok: true })
    })
    const grafanaFrame = await screen.findByTestId('ops-panel-iframe-grafana')
    expect(grafanaFrame).toHaveAttribute('src', 'https://grafana.k8s.internal.egon.top/')
    // PVE iframe stays mounted in keep-alive pool while Grafana tab is active
    expect(screen.getByTestId('ops-panel-iframe-pve')).toBeInTheDocument()

    // Closing PVE tab unmounts PVE iframe while keeping Grafana active
    await act(async () => {
      const resClose = await attachedPort!.present({
        mode: 'close',
        navigationId: 4,
        tabKey: '["tianxuan","tianxuan.page.ops.pve"]',
        guardRevision: 0,
        signal: new AbortController().signal,
      })
      expect(resClose).toEqual({ ok: true })
    })
    expect(screen.queryByTestId('ops-panel-iframe-pve')).not.toBeInTheDocument()
    expect(screen.getByTestId('ops-panel-iframe-grafana')).toBeInTheDocument()

    // Closing an inactive prefix-overlapping tab must neither close Grafana iframe nor blank the active route
    await act(async () => {
      const resPrefixClose = await attachedPort!.present({
        mode: 'close',
        navigationId: 5,
        tabKey: '["tianxuan","tianxuan.page.ops.grafana.detail","1"]',
        guardRevision: 0,
        signal: new AbortController().signal,
      })
      expect(resPrefixClose).toEqual({ ok: true })
    })
    expect(screen.getByTestId('ops-panel-iframe-grafana')).toBeInTheDocument()

    // Present System Runtime Logs tab and verify 4 log categories + volume histogram + structured stream
    await act(async () => {
      const resLogs = await attachedPort!.present({
        mode: 'show',
        navigationId: 6,
        tabKey: '["tianxuan","tianxuan.page.logs"]',
        target: { path: '/logs', search: '?category=PODS&namespace=ziwei-test' },
        signal: new AbortController().signal,
      })
      expect(resLogs).toEqual({ ok: true })
    })
    expect(await screen.findByTestId('tianxuan-system-logs-page')).toBeInTheDocument()
    expect(await screen.findByTestId('system-logs-volume-histogram')).toBeInTheDocument()
    expect(await screen.findByText('Completed initialization in 5 ms')).toBeInTheDocument()
    expect(screen.getByTestId('logs-tab-pods')).toBeInTheDocument()
    expect(screen.getByTestId('logs-tab-platform')).toBeInTheDocument()
    expect(screen.getByTestId('logs-tab-ceph')).toBeInTheDocument()
    expect(screen.getByTestId('logs-tab-os')).toBeInTheDocument()

    // Switch back to workbench home
    await act(async () => {
      await attachedPort!.present({
        mode: 'show',
        navigationId: 7,
        tabKey: '["tianxuan","workbench"]',
        target: { path: '/workbench', search: '' },
        signal: new AbortController().signal,
      })
    })

    expect(hostChangeLocale).toBeTypeOf('function')
    await act(async () => {
      await hostChangeLocale?.('en-US')
    })

    expect(
      await screen.findByText('Tianxuan · Cloud-Native Runtime & Thread Pool Analytics'),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(
        observedUrls.some(
          (u) =>
            u.includes('/tianshu/api/v1/tianshu/i18n/runtime/pages?') &&
            decodeURIComponent(u).includes('pageCodes=common,tianxuan.common') &&
            u.includes('locale=en-US') &&
            u.includes('appCode=tianxuan'),
        ),
      ).toBe(true)
    })
    const enCatalog = reportCatalog.mock.calls.at(-1)?.[0] as
      | { pages: readonly { pattern: string; label?: string }[] }
      | undefined
    expect(
      enCatalog?.pages.some(
        (p) => p.pattern === '/k8s/workloads' && p.label === 'K8s Workloads',
      ),
    ).toBe(true)
  })
})
