import { ReloadOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceSearchFieldConfig,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Space, Tag } from 'antd'
import { useMemo, useState } from 'react'
import { tianshuConfigApi, type TianshuOperationLogSummary } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  TianshuScopeErrorAlert,
  emptyTianshuScope,
  useTianshuScopeState,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

const OUTCOME_FILTER_OPTIONS = [
  { label: 'SUCCEEDED', value: 'SUCCEEDED' },
  { label: 'FAILED', value: 'FAILED' },
  { label: 'PARTIAL_SUCCESS', value: 'PARTIAL_SUCCESS' },
  { label: 'ACCEPTED', value: 'ACCEPTED' },
  { label: 'REJECTED', value: 'REJECTED' },
  { label: 'ROLLED_BACK', value: 'ROLLED_BACK' },
  { label: 'UNKNOWN', value: 'UNKNOWN' },
] as const

const SCOPE_MENU_CODES = [
  'tianxuan.page.config.items',
  'tianxuan.page.config.publishes',
  'tianxuan.page.config.cache',
  'tianxuan.page.config.instances',
  'tianshu.page.bizs',
  'tianshu.page.envs',
  'tianshu.page.apps',
  'tianshu.page.dashboard',
] as const

function outcomeTagColor(outcome: string): string {
  switch (outcome) {
    case 'SUCCEEDED':
      return 'success'
    case 'FAILED':
    case 'REJECTED':
      return 'error'
    case 'PARTIAL_SUCCESS':
    case 'ROLLED_BACK':
      return 'warning'
    case 'ACCEPTED':
      return 'processing'
    default:
      return 'default'
  }
}

export function OperationLogsPage() {
  const { tenantId, pageCodes } = useAuth()
  const canLoadTianshuScope =
    pageCodes === undefined || SCOPE_MENU_CODES.some((code) => pageCodes.includes(code))

  const [draftScope, setDraftScope] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [actionCode, setActionCode] = useState('')
  const [actorId, setActorId] = useState('')
  const [outcome, setOutcome] = useState('')
  const [submitted, setSubmitted] = useState<Record<string, string | undefined>>({})
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_WORKSPACE_PAGE_SIZE)

  const scopeState = useTianshuScopeState({
    value: draftScope,
    onChange: setDraftScope,
    includeNamespace: false,
    enabled: canLoadTianshuScope,
  })

  const logsQuery = useQuery({
    queryKey: ['tianxuan', 'tianshu-operation-logs', tenantId, submitted],
    queryFn: ({ signal }) => tianshuConfigApi.pageOperationLogs(tenantId, submitted, signal),
  })

  const allRecords = useMemo(() => logsQuery.data?.records ?? [], [logsQuery.data])
  const pagedRecords = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return allRecords.slice(start, start + pageSize)
  }, [allRecords, pageNo, pageSize])

  const columns = useMemo<WorkspaceTableColumn<TianshuOperationLogSummary>[]>(
    () => [
      {
        title: '发生时间',
        dataIndex: 'occurredAt',
        key: 'occurredAt',
        fieldType: 'datetime',
        width: 175,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '动作编码',
        dataIndex: 'actionCode',
        key: 'actionCode',
        fieldType: 'text',
        code: true,
        width: 210,
      },
      {
        title: '资源对象',
        key: 'resource',
        fieldType: 'text',
        width: 220,
        filterValue: (r) => [r.resourceType, r.resourceId].filter(Boolean).join(' / '),
        sortValue: (r) => [r.resourceType, r.resourceId].filter(Boolean).join('/'),
        render: (_, r) => (
          <WorkspaceEllipsisText
            value={[r.resourceType, r.resourceId].filter(Boolean).join(' / ') || undefined}
          />
        ),
      },
      {
        title: '作用域',
        key: 'scope',
        fieldType: 'text',
        width: 210,
        filterValue: (r) => [r.bizCode, r.env, r.appCode].filter(Boolean).join(' / '),
        sortValue: (r) => [r.bizCode, r.env, r.appCode].filter(Boolean).join('/'),
        render: (_, r) => (
          <WorkspaceEllipsisText
            value={[r.bizCode, r.env, r.appCode].filter(Boolean).join(' / ') || undefined}
            code
          />
        ),
      },
      {
        title: '操作者',
        dataIndex: 'actorId',
        key: 'actorId',
        fieldType: 'text',
        width: 160,
      },
      {
        title: '结果',
        dataIndex: 'outcome',
        key: 'outcome',
        fieldType: 'enum',
        filterOptions: OUTCOME_FILTER_OPTIONS,
        width: 145,
        render: (v: string) => (
          <Tag color={outcomeTagColor(v)} style={{ margin: 0 }}>
            {v}
          </Tag>
        ),
      },
    ],
    [],
  )

  const scopeFields: WorkspaceSearchFieldConfig[] = canLoadTianshuScope
    ? scopeState.fields
    : [
        {
          key: 'bizCode',
          label: '业务域',
          control: (
            <Input
              aria-label="业务域"
              allowClear
              placeholder="请输入"
              value={draftScope.bizCode}
              onChange={(e) => setDraftScope((prev) => ({ ...prev, bizCode: e.target.value }))}
            />
          ),
        },
        {
          key: 'env',
          label: '环境',
          control: (
            <Input
              aria-label="环境"
              allowClear
              placeholder="请输入"
              value={draftScope.env}
              onChange={(e) => setDraftScope((prev) => ({ ...prev, env: e.target.value }))}
            />
          ),
        },
        {
          key: 'appCode',
          label: '应用',
          control: (
            <Input
              aria-label="应用"
              allowClear
              placeholder="请输入"
              value={draftScope.appCode}
              onChange={(e) => setDraftScope((prev) => ({ ...prev, appCode: e.target.value }))}
            />
          ),
        },
      ]

  const hiddenActiveCount = [actionCode.trim(), actorId.trim()].filter(Boolean).length

  return (
    <div
      style={{
        flex: '1 1 0%',
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {canLoadTianshuScope && <TianshuScopeErrorAlert scopeState={scopeState} />}
      <WorkspaceList
        ariaLabel="运行操作审计日志"
        preserveTableOnEmpty
        search={{
          fields: [
            ...scopeFields,
            {
              key: 'outcome',
              label: '结果状态',
              control: (
                <Select
                  aria-label="结果状态"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={outcome || undefined}
                  onChange={(v) => setOutcome(v ?? '')}
                  options={[...OUTCOME_FILTER_OPTIONS]}
                />
              ),
            },
            {
              key: 'actionCode',
              label: '动作编码',
              control: (
                <Input
                  aria-label="动作编码"
                  allowClear
                  placeholder="请输入"
                  value={actionCode}
                  onChange={(e) => setActionCode(e.target.value)}
                />
              ),
            },
            {
              key: 'actorId',
              label: '操作人',
              control: (
                <Input
                  aria-label="操作人"
                  allowClear
                  placeholder="请输入"
                  value={actorId}
                  onChange={(e) => setActorId(e.target.value)}
                />
              ),
            },
          ],
          hiddenActiveCount,
          loading: logsQuery.isFetching,
          onSearch: () => {
            setSubmitted({
              bizCode: draftScope.bizCode.trim() || undefined,
              env: draftScope.env.trim() || undefined,
              appCode: draftScope.appCode.trim() || undefined,
              actionCode: actionCode.trim() || undefined,
              actorId: actorId.trim() || undefined,
              outcome: outcome || undefined,
            })
            setPageNo(1)
          },
          onReset: () => {
            setDraftScope({ ...emptyTianshuScope })
            setActionCode('')
            setActorId('')
            setOutcome('')
            setSubmitted({})
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={logsQuery.isFetching}
              onClick={() => void logsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{
          loading: logsQuery.isLoading,
          error: logsQuery.error ?? null,
          empty: false,
          onRetry: () => void logsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: allRecords.length,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (nextPage, nextSize) => {
            if (nextSize !== pageSize) {
              setPageSize(nextSize)
              setPageNo(1)
            } else {
              setPageNo(nextPage)
            }
          },
        }}
        table={
          <WorkspaceTable<TianshuOperationLogSummary>
            rowKey="eventId"
            loading={logsQuery.isLoading}
            locale={{ emptyText: '暂无运行操作审计日志' }}
            columns={columns}
            dataSource={pagedRecords}
          />
        }
      />
    </div>
  )
}
