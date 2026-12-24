import {
  resetTianquanSessionForTest,
  TIANQUAN_TOKEN_KEY,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CachePage } from '../features/config/CachePage'
import { ConfigsPage } from '../features/config/ConfigsPage'
import { InstancesPage } from '../features/config/InstancesPage'
import { OperationLogsPage } from '../features/config/OperationLogsPage'
import { PublishTasksPage } from '../features/config/PublishTasksPage'
import { DtpWorkbenchPage } from '../features/dtp/DtpWorkbenchPage'
import { K8sConfigMapsPage } from '../features/k8s/K8sConfigMapsPage'
import { K8sEventsPage } from '../features/k8s/K8sEventsPage'
import { K8sPodsPage } from '../features/k8s/K8sPodsPage'
import { K8sServicesPage } from '../features/k8s/K8sServicesPage'
import { K8sWorkloadsPage } from '../features/k8s/K8sWorkloadsPage'
import { SystemLogsPage } from '../features/logs/SystemLogsPage'
import { TianxuanSessionProvider } from './access'
import { tianxuanWorkbenchRoutes } from './pages'

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

function renderPage(element: ReactElement, initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <TianxuanSessionProvider>{element}</TianxuanSessionProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>,
  )
}

const LIST_PAGES: ReadonlyArray<{ name: string; element: ReactElement; path: string }> = [
  { name: 'DtpWorkbenchPage', element: <DtpWorkbenchPage />, path: '/dtp/executors' },
  { name: 'ConfigsPage', element: <ConfigsPage />, path: '/configs' },
  { name: 'PublishTasksPage', element: <PublishTasksPage />, path: '/publish-tasks' },
  { name: 'InstancesPage', element: <InstancesPage />, path: '/instances' },
  { name: 'CachePage', element: <CachePage />, path: '/cache' },
  { name: 'OperationLogsPage', element: <OperationLogsPage />, path: '/operation-logs' },
  { name: 'K8sConfigMapsPage', element: <K8sConfigMapsPage />, path: '/k8s/configmaps' },
  { name: 'K8sEventsPage', element: <K8sEventsPage />, path: '/k8s/events' },
  { name: 'K8sPodsPage', element: <K8sPodsPage />, path: '/k8s/pods' },
  { name: 'K8sServicesPage', element: <K8sServicesPage />, path: '/k8s/services' },
  { name: 'K8sWorkloadsPage', element: <K8sWorkloadsPage />, path: '/k8s/workloads' },
  { name: 'SystemLogsPage', element: <SystemLogsPage />, path: '/logs' },
]

describe('Tianxuan unified WorkspaceList + WorkspaceTable pages', () => {
  beforeEach(() => {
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
    localStorage.setItem(TIANQUAN_TOKEN_KEY, 'test-token')

    vi.stubGlobal(
      'fetch',
      vi.fn((input) => {
        const url = String(input)
        if (url.includes('/me/permissions')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                tenantId: 1,
                tenantCode: 'control',
                superAdmin: true,
                username: 'tester',
                realName: 'Tester',
                subscribedApps: ['tianxuan'],
              },
            }),
          )
        }
        if (url.includes('/me/data-scope?appCode=tianxuan')) {
          return Promise.resolve(jsonResponse({ success: true, data: {
            tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(route => route.pageId), actionCodes: [],
          } }))
        }
        if (url.includes('/k8s/namespaces')) {
          return Promise.resolve(jsonResponse(['ziwei-test', 'data-test']))
        }
        if (url.includes('/logs/facets')) {
          return Promise.resolve(jsonResponse({
            lokiConnected: true,
            namespaces: ['ziwei-test', 'data-test'],
            pods: ['tianxuan-service-0'],
            containers: ['application'],
          }))
        }
        if (url.includes('/logs/query')) {
          return Promise.resolve(jsonResponse({
            lokiConnected: true,
            statusMessage: 'Grafana Loki',
            entries: [],
            volumeBuckets: [],
            windowTotalCount: 0,
            windowErrorCount: 0,
            windowWarnCount: 0,
          }))
        }
        if (url.includes('/tianshu/') && url.includes('/page')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              records: [],
              page: { total: 0, pageNo: 1, pageSize: 50, pages: 0, hasNext: false, hasPrevious: false },
            }),
          )
        }
        if (url.includes('/tianshu/')) {
          return Promise.resolve(jsonResponse({ success: true, data: [] }))
        }
        return Promise.resolve(jsonResponse([]))
      }),
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    localStorage.clear()
    resetTianquanSessionForTest()
  })

  for (const { name, element, path } of LIST_PAGES) {
    it(`${name} renders all 4 WorkspaceList regions and WorkspaceTable with preserveTableOnEmpty`, async () => {
      const { container } = renderPage(element, path)

      await waitFor(() => {
        expect(container.querySelector('.se-tl-page')).not.toBeNull()
        expect(container.querySelector('[data-region="query"]')).not.toBeNull()
        expect(container.querySelector('[data-region="toolbar"]')).not.toBeNull()
        expect(container.querySelector('[data-region="pagination"]')).not.toBeNull()
        expect(container.querySelector('[data-region="table"]')).not.toBeNull()
        expect(container.querySelector('[data-workspace-table="true"]')).not.toBeNull()
      })

      expect(screen.queryByText('过滤方案')).not.toBeInTheDocument()
      expect(screen.queryByText('列设置')).not.toBeInTheDocument()
      expect(container.querySelector('.se-tl-search-label')).not.toBeNull()
      expect(container.querySelector('.se-tl-search-colon')?.textContent).toBe('：')
      expect(container.querySelector('.se-tl-pag-size-select')?.textContent).toContain('50 条/页')
    })
  }

  it('loads DTP audit and receipts without calling executor APIs for an audit-only grant', async () => {
    const requests: string[] = []
    vi.stubGlobal('fetch', vi.fn((input) => {
      const url = String(input)
      requests.push(url)
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'auditor', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'auditor', pageCodes: ['tianxuan.page.dtp.audit'], actionCodes: [] },
      }))
      if (url.includes('/dtp/audit-events')) return Promise.resolve(jsonResponse({ records: [], total: 0, page: 1 }))
      return Promise.resolve(jsonResponse([]))
    }))
    renderPage(<DtpWorkbenchPage auditOnly />, '/dtp/audit')
    await waitFor(() => expect(requests.some(url => url.includes('/dtp/audit-events'))).toBe(true))
    expect(screen.getByRole('tab', { name: 'PostgreSQL 治理审计' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Redis 实时执行回执' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: '实时线程池监控' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Redis 实时执行回执' }))
    fireEvent.change(await screen.findByRole('textbox', { name: '应用' }), { target: { value: 'audit-app' } })
    fireEvent.click(screen.getByRole('button', { name: /查询回执/ }))
    await waitFor(() => expect(requests.some(url => url.includes('/dtp/redis-events') && url.includes('appName=audit-app'))).toBe(true))
    expect(requests.some(url => url.includes('/dtp/apps'))).toBe(false)
  })

  it('PublishTasksPage auto-collapses the 5th search input via WorkspaceSearchBar', async () => {
    renderPage(<PublishTasksPage />, '/publish-tasks')
    expect(await screen.findByText('展开 (1)')).toBeInTheDocument()
    expect(screen.getByText('业务域')).toBeInTheDocument()
  })

  it('surfaces Tianshu scope selector errors cleanly instead of showing silent empty dropdowns', async () => {
    vi.stubGlobal('fetch', vi.fn((input) => {
      const url = String(input)
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, superAdmin: true, username: 'tester', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(r => r.pageId), actionCodes: [] },
      }))
      if (url.includes('/tianshu/api/v1/tianshu/bizs')) {
        return Promise.resolve(new Response(JSON.stringify({ success: false, message: 'upstream unavailable' }), { status: 503 }))
      }
      if (url.includes('/tianshu/')) return Promise.resolve(jsonResponse({ success: true, data: [] }))
      return Promise.resolve(jsonResponse([]))
    }))
    renderPage(<CachePage />, '/cache')
    expect(await screen.findByText(/天枢作用域筛选项加载失败：upstream unavailable/)).toBeInTheDocument()
  })

  it('renders backend DdcCacheCheckRow fields (databaseVersion, redisVersion, databaseValue, redisValue) on CachePage', async () => {
    vi.stubGlobal('fetch', vi.fn((input) => {
      const url = String(input)
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, superAdmin: true, username: 'tester', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(r => r.pageId), actionCodes: [] },
      }))
      if (url.includes('/tianshu/api/v1/tianshu/bizs')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', bizCode: 'ziwei', bizName: '紫微', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/envs')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', envCode: 'test', envName: '测试', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/apps')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', bizCode: 'ziwei', appCode: 'demo', appName: '演示', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/cache/check/page')) {
        return Promise.resolve(jsonResponse({
          success: true,
          records: [{
            resourceName: 'application.yml',
            databaseValue: 'server:\n  port: 8080',
            redisValue: 'server:\n  port: 9090',
            databaseVersion: 5,
            redisVersion: 4,
            matched: false,
          }],
          page: { total: 1, pageNo: 1, pageSize: 50, pages: 1, hasNext: false, hasPrevious: false },
        }))
      }
      return Promise.resolve(jsonResponse([]))
    }))
    renderPage(<CachePage />, '/cache')

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: '业务域' }))
    fireEvent.click(await screen.findByText('紫微 (ziwei)'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '环境' }))
    fireEvent.click(await screen.findByText('测试 (test)'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '应用' }))
    fireEvent.click(await screen.findByText('演示 (demo)'))
    fireEvent.click(screen.getByRole('button', { name: /执行校验/ }))

    expect(await screen.findByText('application.yml')).toBeInTheDocument()
    expect(screen.getByText('v5')).toBeInTheDocument()
    expect(screen.getByText('v4')).toBeInTheDocument()
    expect(screen.getByText(/port: 8080/)).toBeInTheDocument()
    expect(screen.getByText(/port: 9090/)).toBeInTheDocument()
    expect(screen.getByText('不一致 (DRIFT)')).toBeInTheDocument()
  })

  it('uses backend config update/delete/rollback/version payloads on ConfigsPage', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = []
    vi.stubGlobal('fetch', vi.fn((input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined })
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, superAdmin: true, username: 'tester', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(r => r.pageId), actionCodes: ['tianxuan:config:write', 'tianxuan:config:publish'] },
      }))
      if (url.includes('/configs/page')) {
        return Promise.resolve(jsonResponse({
          success: true,
          records: [{
            id: 'cfg-1',
            bizCode: 'ziwei',
            env: 'test',
            appCode: 'demo',
            resourceName: 'app.yml',
            content: 'a: 1',
            format: 'YAML',
            currentVersion: 3,
          }],
          page: { total: 1, pageNo: 1, pageSize: 50, pages: 1, hasNext: false, hasPrevious: false },
        }))
      }
      if (url.includes('/configs/cfg-1/versions/page')) {
        return Promise.resolve(jsonResponse({
          success: true,
          records: [{
            id: 'ver-1',
            configId: 'cfg-1',
            version: 2,
            newContent: 'a: 0',
            changeType: 'UPDATE',
            changeReason: 'init change',
          }],
          page: { total: 1, pageNo: 1, pageSize: 50, pages: 1, hasNext: false, hasPrevious: false },
        }))
      }
      if (url.includes('/configs/cfg-1/rollback')) {
        return Promise.resolve(jsonResponse({
          success: true,
          data: { id: 'cfg-1', bizCode: 'ziwei', env: 'test', appCode: 'demo', resourceName: 'app.yml', content: 'a: 0', format: 'YAML', currentVersion: 4 },
        }))
      }
      if (url.includes('/tianshu/')) return Promise.resolve(jsonResponse({ success: true, data: [] }))
      return Promise.resolve(jsonResponse([]))
    }))

    renderPage(<ConfigsPage />, '/configs')
    expect(await screen.findByText('app.yml')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /版本/ }))
    expect(await screen.findByText('init change')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /回滚至此版/ }))
    await waitFor(() => {
      const rollbackCall = calls.find((c) => c.url.includes('/configs/cfg-1/rollback') && c.method === 'POST')
      expect(rollbackCall?.body).toBe(JSON.stringify({ configId: 'cfg-1', version: 2, reason: 'rollback to v2 from tianxuan' }))
    })
  })

  it('surfaces HTTP 503 errors on InstancesPage instead of returning empty records silently', async () => {
    vi.stubGlobal('fetch', vi.fn((input) => {
      const url = String(input)
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, superAdmin: true, username: 'tester', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(r => r.pageId), actionCodes: [] },
      }))
      if (url.includes('/tianshu/api/v1/tianshu/bizs')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', bizCode: 'ziwei', bizName: '紫微', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/envs')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', envCode: 'test', envName: '测试', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/apps')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', bizCode: 'ziwei', appCode: 'demo', appName: '演示', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/instances/page')) {
        return Promise.resolve(new Response(JSON.stringify({ success: false, message: 'service unavailable 503' }), { status: 503 }))
      }
      return Promise.resolve(jsonResponse([]))
    }))

    renderPage(<InstancesPage />, '/instances')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: '业务域' }))
    fireEvent.click(await screen.findByText('紫微 (ziwei)'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '环境' }))
    fireEvent.click(await screen.findByText('测试 (test)'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '应用' }))
    fireEvent.click(await screen.findByText('演示 (demo)'))
    fireEvent.click(screen.getByRole('button', { name: /查询/ }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /重\s*试/ })).toBeInTheDocument()
  })

  it('uses backend OperationLogOutcomeEnum values and Tianshu scope params on OperationLogsPage', async () => {
    const requestedUrls: string[] = []
    vi.stubGlobal('fetch', vi.fn((input) => {
      const url = String(input)
      requestedUrls.push(url)
      if (url.includes('/me/permissions')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, superAdmin: true, username: 'tester', subscribedApps: ['tianxuan'] },
      }))
      if (url.includes('/me/data-scope?appCode=tianxuan')) return Promise.resolve(jsonResponse({
        success: true, data: { tenantId: 1, username: 'tester', pageCodes: tianxuanWorkbenchRoutes.map(r => r.pageId), actionCodes: [] },
      }))
      if (url.includes('/tianshu/api/v1/tianshu/bizs')) {
        return Promise.resolve(jsonResponse({ success: true, data: [{ id: '1', bizCode: 'ziwei', bizName: '紫微', enabled: true }] }))
      }
      if (url.includes('/tianshu/api/v1/tianshu/operation-logs/page')) {
        return Promise.resolve(jsonResponse({ success: true, data: { records: [] } }))
      }
      if (url.includes('/tianshu/')) return Promise.resolve(jsonResponse({ success: true, data: [] }))
      return Promise.resolve(jsonResponse([]))
    }))

    renderPage(<OperationLogsPage />, '/operation-logs')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: '业务域' }))
    fireEvent.click(await screen.findByText('紫微 (ziwei)'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '结果状态' }))
    const outcomeMatches = await screen.findAllByText('SUCCEEDED')
    const clickableOption =
      outcomeMatches.find((el) => el.classList.contains('ant-select-item-option-content')) ??
      outcomeMatches[outcomeMatches.length - 1]
    fireEvent.click(clickableOption)
    fireEvent.click(screen.getByRole('button', { name: /查询/ }))

    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('/operation-logs/page') &&
            u.includes('bizCode=ziwei') &&
            u.includes('outcome=SUCCEEDED'),
        ),
      ).toBe(true)
    })
  })
})
