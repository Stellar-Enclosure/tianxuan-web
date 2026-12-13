import { SyncOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Modal, Space, Table, Tag, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { tianshuConfigApi, type TianshuCacheCheckRow } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  emptyTianshuScope,
  TianshuScopeFilter,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'

export function CachePage() {
  const { embedded } = useEmbeddedWorkbench()
  const { tenantId } = useAuth()
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()
  const [modal, modalContextHolder] = Modal.useModal()

  const [draft, setDraft] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [submitted, setSubmitted] = useState<TianshuScopeValue | null>(null)
  const [page, setPage] = useState({ pageNo: 1, pageSize: 10 })

  const checkQuery = useQuery({
    enabled: submitted !== null,
    queryKey: ['tianxuan', 'tianshu-cache-check', tenantId, submitted, page],
    queryFn: ({ signal }) =>
      tianshuConfigApi.pageCacheChecks(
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

  const rebuildMutation = useMutation({
    mutationFn: (scope: TianshuScopeValue) =>
      tianshuConfigApi.rebuildCache(tenantId, {
        bizCode: scope.bizCode,
        env: scope.env,
        appCode: scope.appCode,
      }),
    onSuccess: async (count) => {
      messageApi.success(`缓存重建完成，共刷新 ${count} 项配置`)
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-cache-check'] })
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '重建缓存失败')
    },
  })

  const handleCheck = () => {
    if (!draft.bizCode || !draft.env || !draft.appCode) {
      messageApi.warning('请选择完整的 业务域 + 环境 + 应用 后执行缓存一致性比对')
      return
    }
    setSubmitted({ ...draft })
    setPage((p) => ({ ...p, pageNo: 1 }))
  }

  const handleRebuild = () => {
    const target = submitted ?? draft
    if (!target.bizCode || !target.env || !target.appCode) {
      messageApi.warning('请先选择完整的 业务域 + 环境 + 应用')
      return
    }
    modal.confirm({
      title: `确认重建 ${target.bizCode}/${target.env}/${target.appCode} 的 Redis 配置缓存？`,
      okText: '确认重建',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => rebuildMutation.mutateAsync(target),
    })
  }

  const columns: ColumnsType<TianshuCacheCheckRow> = [
    { title: '资源名', dataIndex: 'resourceName', render: (v: string) => <Typography.Text strong>{v}</Typography.Text> },
    { title: '数据库版本', dataIndex: 'dbVersion', render: (v?: number | null) => (v != null ? `v${v}` : '—') },
    { title: 'Redis 缓存版本', dataIndex: 'cacheVersion', render: (v?: number | null) => (v != null ? `v${v}` : '—') },
    {
      title: '一致性状态',
      dataIndex: 'matched',
      render: (ok: boolean) =>
        ok ? <Tag color="success">一致 (MATCHED)</Tag> : <Tag color="error">不一致 (DRIFT)</Tag>,
    },
    { title: 'DB 摘要', dataIndex: 'dbChecksum', ellipsis: true },
    { title: '缓存摘要', dataIndex: 'cacheChecksum', ellipsis: true },
  ]

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      {contextHolder}
      {modalContextHolder}
      <WorkspaceList
        ariaLabel="配置缓存一致性"
        filters={
          <Space wrap>
            <TianshuScopeFilter value={draft} onChange={setDraft} includeNamespace={false} />
            <Button type="primary" onClick={handleCheck}>
              执行一致性校验
            </Button>
            <Button
              danger
              icon={<SyncOutlined />}
              loading={rebuildMutation.isPending}
              onClick={handleRebuild}
            >
              重建作用域缓存
            </Button>
          </Space>
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          submitted === null ? (
            <Alert
              type="info"
              showIcon
              title="选择 业务域 / 环境 / 应用 并点击【执行一致性校验】，即可对比 PostgreSQL 主库与 Redis Cluster 配置快照摘要。"
            />
          ) : (
            <Table
              size="small"
              rowKey="resourceName"
              loading={checkQuery.isLoading}
              columns={columns}
              dataSource={checkQuery.data?.records ?? []}
              pagination={false}
            />
          )
        }
      />
    </div>
  )
}
