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
import { Button, Space, Tag, Typography, message } from 'antd'
import { useMemo, useState } from 'react'
import { tianshuConfigApi, type TianshuWorkloadObservation } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  TianshuScopeErrorAlert,
  emptyTianshuScope,
  useTianshuScopeState,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

const INSTANCE_STATUS_OPTIONS = [
  { label: 'FRESH', value: 'FRESH' },
  { label: 'STALE', value: 'STALE' },
  { label: 'EXPIRED', value: 'EXPIRED' },
] as const

export function InstancesPage() {
  const { tenantId } = useAuth()
  const [messageApi, contextHolder] = message.useMessage()
  const [draft, setDraft] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [submitted, setSubmitted] = useState<TianshuScopeValue | null>(null)
  const [page, setPage] = useState({ pageNo: 1, pageSize: DEFAULT_WORKSPACE_PAGE_SIZE })

  const scopeState = useTianshuScopeState({
    value: draft,
    onChange: setDraft,
    includeNamespace: false,
  })

  const instancesQuery = useQuery({
    enabled: submitted !== null,
    queryKey: ['tianxuan', 'tianshu-instances', tenantId, submitted, page],
    queryFn: ({ signal }) =>
      tianshuConfigApi.pageInstances(
        tenantId,
        {
          bizCode: submitted!.bizCode,
          env: submitted!.env,
          appCode: submitted!.appCode,
          pageNo: page.pageNo,
          pageSize: page.pageSize,
        },
        signal,
      ),
  })

  const handleSearch = () => {
    if (!draft.bizCode || !draft.env || !draft.appCode) {
      messageApi.warning('请先选择完整的 业务域 (bizCode) + 环境 (env) + 应用 (appCode) 后查询')
      return
    }
    setSubmitted({ ...draft })
    setPage((p) => ({ ...p, pageNo: 1 }))
  }

  const handleReset = () => {
    setDraft({ ...emptyTianshuScope })
    setSubmitted(null)
    setPage((p) => ({ pageNo: 1, pageSize: p.pageSize }))
  }

  const columns = useMemo<WorkspaceTableColumn<TianshuWorkloadObservation>[]>(
    () => [
      {
        title: '目标绑定 ID',
        dataIndex: 'targetBindingId',
        key: 'targetBindingId',
        fieldType: 'text',
        code: true,
        width: 240,
      },
      {
        title: '集群 / K8s 命名空间',
        key: 'cluster',
        fieldType: 'text',
        width: 220,
        filterValue: (r) => `${r.clusterId} / ${r.k8sNamespace}`,
        sortValue: (r) => `${r.clusterId}/${r.k8sNamespace}`,
        render: (_, r) => (
          <WorkspaceEllipsisText value={`${r.clusterId} / ${r.k8sNamespace}`} />
        ),
      },
      {
        title: '观测状态',
        dataIndex: 'status',
        key: 'status',
        fieldType: 'enum',
        filterOptions: INSTANCE_STATUS_OPTIONS,
        width: 190,
        render: (_, r) => (
          <Space size={4}>
            <Tag color={r.status === 'FRESH' ? 'success' : 'warning'} style={{ margin: 0 }}>
              {r.status}
            </Tag>
            {r.reasonCode && (
              <Typography.Text code type="secondary">
                {r.reasonCode}
              </Typography.Text>
            )}
          </Space>
        ),
      },
      {
        title: '期望副本数',
        dataIndex: 'desiredReplicas',
        key: 'desiredReplicas',
        fieldType: 'number',
        align: 'right',
        width: 115,
        mono: true,
        render: (v?: number | null) => v ?? '—',
      },
      {
        title: '观测时间',
        dataIndex: 'observedAt',
        key: 'observedAt',
        fieldType: 'datetime',
        width: 175,
        render: (v?: string | null) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '有效期至',
        dataIndex: 'validUntil',
        key: 'validUntil',
        fieldType: 'datetime',
        width: 175,
        render: (v?: string | null) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
    ],
    [],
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
      {contextHolder}
      <TianshuScopeErrorAlert scopeState={scopeState} />
      <WorkspaceList
        ariaLabel="配置客户端工作负载实例"
        preserveTableOnEmpty
        search={{
          fields: scopeState.fields,
          loading: instancesQuery.isFetching,
          onSearch: handleSearch,
          onReset: handleReset,
        }}
        actions={
          <Space wrap>
            <Button
              disabled={!submitted}
              icon={<ReloadOutlined />}
              loading={instancesQuery.isFetching}
              onClick={() => void instancesQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{
          loading: submitted !== null && instancesQuery.isLoading,
          error: instancesQuery.error ?? null,
          empty: false,
          onRetry: () => void instancesQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: submitted ? (instancesQuery.data?.page.pageNo ?? page.pageNo) : 1,
          pageSize: submitted ? (instancesQuery.data?.page.pageSize ?? page.pageSize) : page.pageSize,
          total: submitted ? (instancesQuery.data?.page.total ?? 0) : 0,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (pageNo, pageSize) =>
            setPage((prev) => ({
              pageNo: pageSize !== prev.pageSize ? 1 : pageNo,
              pageSize,
            })),
        }}
        table={
          <WorkspaceTable<TianshuWorkloadObservation>
            rowKey="targetBindingId"
            loading={submitted !== null && instancesQuery.isLoading}
            locale={{
              emptyText:
                submitted === null
                  ? '请选择 业务域 / 环境 / 应用 并点击【查询】以查看动态配置投递客户端实例状态'
                  : '暂无配置客户端实例数据',
            }}
            columns={columns}
            dataSource={submitted ? (instancesQuery.data?.records ?? []) : []}
          />
        }
      />
    </div>
  )
}
