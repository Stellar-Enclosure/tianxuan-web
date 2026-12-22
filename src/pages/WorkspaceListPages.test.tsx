import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { TIANQUAN_TOKEN_KEY } from '../auth/tianxuanAuth'
import { tianxuanWorkbenchRoutes } from '../workbench/routes'
import { DtpWorkbenchPage } from './DtpWorkbenchPage'
import { CachePage } from './config/CachePage'
import { ConfigsPage } from './config/ConfigsPage'
import { InstancesPage } from './config/InstancesPage'
import { OperationLogsPage } from './config/OperationLogsPage'
import { PublishTasksPage } from './config/PublishTasksPage'
import { K8sConfigMapsPage } from './k8s/K8sConfigMapsPage'
import { K8sEventsPage } from './k8s/K8sEventsPage'
import { K8sPodsPage } from './k8s/K8sPodsPage'
import { K8sServicesPage } from './k8s/K8sServicesPage'
import { K8sWorkloadsPage } from './k8s/K8sWorkloadsPage'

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
          <AuthProvider>{element}</AuthProvider>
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
})
