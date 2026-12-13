import { ReloadOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { tianshuConfigApi, type TianshuWorkloadObservation } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  emptyTianshuScope,
  TianshuScopeFilter,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

export function InstancesPage() {
  const { embedded } = useEmbeddedWorkbench()
  const { tenantId } = useAuth()
  const [draft, setDraft] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [submitted, setSubmitted] = useState<TianshuScopeValue | null>(null)
  const [scopeWarn, setScopeWarn] = useState(false)
  const [page, setPage] = useState({ pageNo: 1, pageSize: 10 })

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
      setScopeWarn(true)
      return
    }
    setScopeWarn(false)
    setSubmitted({ ...draft })
    setPage((p) => ({ ...p, pageNo: 1 }))
  }

  const columns: ColumnsType<TianshuWorkloadObservation> = [
    {
      title: '目标绑定 ID',
      dataIndex: 'targetBindingId',
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: '集群 / K8s 命名空间',
      render: (_, r) => `${r.clusterId} / ${r.k8sNamespace}`,
    },
    {
      title: '观测状态',
      render: (_, r) => (
        <Space size={4}>
          <Tag color={r.status === 'FRESH' ? 'success' : 'warning'}>{r.status}</Tag>
          {r.reasonCode && <Typography.Text code type="secondary">{r.reasonCode}</Typography.Text>}
        </Space>
      ),
    },
    {
      title: '期望副本数',
      dataIndex: 'desiredReplicas',
      render: (v?: number | null) => v ?? '—',
    },
    {
      title: '观测时间 / 有效期至',
      render: (_, r) => `${formatLocalTime(r.observedAt)} ~ ${formatLocalTime(r.validUntil)}`,
    },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="配置客户端工作负载实例"
        filters={
          <Space wrap>
            <TianshuScopeFilter value={draft} onChange={setDraft} includeNamespace={false} />
            <Button type="primary" onClick={handleSearch}>
              查询客户端实例
            </Button>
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
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <>
            {scopeWarn && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title="请先选择完整的 业务域 (bizCode) + 环境 (env) + 应用 (appCode) 后查询配置客户端实例。"
              />
            )}
            {submitted === null ? (
              <Alert
                type="info"
                showIcon
                title="选择作用域（业务域 / 环境 / 应用）以查看动态配置投递客户端实例状态；全集群容器运行态请使用左侧【K8s 云原生面板】。"
              />
            ) : (
              <Table
                size="small"
                rowKey="targetBindingId"
                loading={instancesQuery.isLoading}
                columns={columns}
                dataSource={instancesQuery.data?.records ?? []}
                pagination={false}
              />
            )}
          </>
        }
        pagination={
          submitted
            ? {
                mode: 'page',
                current: instancesQuery.data?.page.pageNo ?? page.pageNo,
                pageSize: instancesQuery.data?.page.pageSize ?? page.pageSize,
                total: instancesQuery.data?.page.total ?? 0,
                showSizeChanger: true,
                onChange: (pageNo, pageSize) => setPage({ pageNo, pageSize }),
              }
            : undefined
        }
      />
    </div>
  )
}
