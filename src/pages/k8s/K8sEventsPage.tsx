import { ReloadOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Space, Tag } from 'antd'
import { useMemo, useState } from 'react'
import { k8sApi, type K8sEventSnapshot } from '../../api/k8sApi'
import { formatLocalTime } from '../../lib/format'

const EVENT_TYPE_OPTIONS = [
  { label: 'Warning (告警)', value: 'Warning' },
  { label: 'Normal (常规)', value: 'Normal' },
] as const

const EVENT_TYPE_FILTER_OPTIONS = [
  { label: 'Warning', value: 'Warning' },
  { label: 'Normal', value: 'Normal' },
] as const

const INVOLVED_KIND_OPTIONS = [
  { label: 'Pod', value: 'Pod' },
  { label: 'Deployment', value: 'Deployment' },
  { label: 'StatefulSet', value: 'StatefulSet' },
  { label: 'ReplicaSet', value: 'ReplicaSet' },
  { label: 'Job', value: 'Job' },
  { label: 'CronJob', value: 'CronJob' },
] as const

export function K8sEventsPage() {
  const [draftNamespace, setDraftNamespace] = useState<string>('ALL')
  const [draftType, setDraftType] = useState<string>('')
  const [draftInvolvedKind, setDraftInvolvedKind] = useState<string>('')
  const [draftKeyword, setDraftKeyword] = useState<string>('')

  const [namespace, setNamespace] = useState<string>('ALL')
  const [type, setType] = useState<string>('')
  const [involvedKind, setInvolvedKind] = useState<string>('')
  const [keyword, setKeyword] = useState<string>('')

  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const eventsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-events', namespace, type, involvedKind, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listEvents(
        {
          namespace,
          type: type || undefined,
          involvedKind: involvedKind || undefined,
          keyword: keyword.trim() || undefined,
        },
        signal,
      ),
  })

  const managedNamespaces = useMemo(
    () => nsQuery.data ?? ['ziwei-test', 'data-test'],
    [nsQuery.data],
  )
  const namespaceFilterOptions = useMemo(
    () => managedNamespaces.map((ns) => ({ label: ns, value: ns })),
    [managedNamespaces],
  )

  const rows = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data])
  const warnings = useMemo(() => rows.filter((e) => e.type === 'Warning').length, [rows])
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return rows.slice(start, start + pageSize)
  }, [rows, pageNo, pageSize])

  const columns = useMemo<WorkspaceTableColumn<K8sEventSnapshot>[]>(
    () => [
      {
        title: '最近发生时间',
        dataIndex: 'lastTimestamp',
        key: 'lastTimestamp',
        fieldType: 'datetime',
        width: 175,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '级别',
        dataIndex: 'type',
        key: 'type',
        fieldType: 'enum',
        filterOptions: EVENT_TYPE_FILTER_OPTIONS,
        width: 100,
        render: (t: string) => (
          <Tag color={t === 'Warning' ? 'error' : 'blue'} style={{ margin: 0 }}>
            {t}
          </Tag>
        ),
      },
      {
        title: '事件原因',
        dataIndex: 'reason',
        key: 'reason',
        fieldType: 'text',
        strong: true,
        width: 165,
      },
      {
        title: '涉及对象',
        key: 'object',
        fieldType: 'text',
        width: 240,
        filterValue: (e) => `${e.involvedKind}/${e.involvedName}`,
        sortValue: (e) => `${e.involvedKind}/${e.involvedName}`,
        render: (_, e) => (
          <WorkspaceEllipsisText
            value={`${e.involvedKind}/${e.involvedName}`}
            tooltip={`${e.namespace} · ${e.involvedKind}/${e.involvedName}${e.source ? ` (${e.source})` : ''}`}
            code
          />
        ),
      },
      {
        title: '命名空间',
        dataIndex: 'namespace',
        key: 'namespace',
        fieldType: 'enum',
        filterOptions: namespaceFilterOptions,
        width: 125,
        render: (ns: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {ns}
          </Tag>
        ),
      },
      {
        title: '次数',
        dataIndex: 'count',
        key: 'count',
        fieldType: 'number',
        align: 'right',
        width: 80,
        mono: true,
      },
      {
        title: '详细消息',
        dataIndex: 'message',
        key: 'message',
        fieldType: 'text',
        width: 360,
        render: (msg: string) => <WorkspaceEllipsisText value={msg} />,
      },
    ],
    [namespaceFilterOptions],
  )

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
      <WorkspaceList
        ariaLabel="Kubernetes 集群事件"
        preserveTableOnEmpty
        search={{
          fields: [
            {
              key: 'namespace',
              label: '命名空间',
              control: (
                <Select
                  aria-label="命名空间"
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftNamespace}
                  onChange={(v) => {
                    setDraftNamespace(v)
                    setNamespace(v)
                    setPageNo(1)
                  }}
                  options={[
                    { label: '全部受管命名空间', value: 'ALL' },
                    ...managedNamespaces.map((ns) => ({
                      label: ns,
                      value: ns,
                    })),
                  ]}
                />
              ),
            },
            {
              key: 'type',
              label: '事件级别',
              control: (
                <Select
                  aria-label="事件级别"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftType || undefined}
                  onChange={(v) => {
                    const next = v ?? ''
                    setDraftType(next)
                    setType(next)
                    setPageNo(1)
                  }}
                  options={[...EVENT_TYPE_OPTIONS]}
                />
              ),
            },
            {
              key: 'involvedKind',
              label: '资源类型',
              control: (
                <Select
                  aria-label="资源类型"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择"
                  value={draftInvolvedKind || undefined}
                  onChange={(v) => {
                    const next = v ?? ''
                    setDraftInvolvedKind(next)
                    setInvolvedKind(next)
                    setPageNo(1)
                  }}
                  options={[...INVOLVED_KIND_OPTIONS]}
                />
              ),
            },
            {
              key: 'keyword',
              label: '关键字',
              control: (
                <Input
                  aria-label="关键字"
                  allowClear
                  placeholder="原因 / 对象名 / 消息"
                  value={draftKeyword}
                  onChange={(e) => {
                    const v = e.target.value
                    setDraftKeyword(v)
                    if (!v) {
                      setKeyword('')
                      setPageNo(1)
                    }
                  }}
                />
              ),
            },
          ],
          loading: eventsQuery.isFetching,
          onSearch: () => {
            setNamespace(draftNamespace)
            setType(draftType)
            setInvolvedKind(draftInvolvedKind)
            setKeyword(draftKeyword.trim())
            setPageNo(1)
          },
          onReset: () => {
            setDraftNamespace('ALL')
            setDraftType('')
            setDraftInvolvedKind('')
            setDraftKeyword('')
            setNamespace('ALL')
            setType('')
            setInvolvedKind('')
            setKeyword('')
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={eventsQuery.isFetching}
              onClick={() => void eventsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        footer={
          <span>
            共 <strong>{rows.length.toLocaleString('zh-CN')}</strong> 条 · Warning{' '}
            <strong style={{ color: warnings > 0 ? '#dc2626' : '#16a34a' }}>{warnings}</strong> · Normal{' '}
            <strong>{rows.length - warnings}</strong>
          </span>
        }
        pageState={{
          loading: eventsQuery.isLoading,
          error: eventsQuery.error ?? null,
          empty: false,
          onRetry: () => void eventsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: rows.length,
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
          <WorkspaceTable<K8sEventSnapshot>
            rowKey={(e) => `${e.namespace}:${e.name}`}
            loading={eventsQuery.isLoading}
            locale={{ emptyText: '暂无集群事件记录' }}
            columns={columns}
            dataSource={pagedRows}
          />
        }
      />
    </div>
  )
}
