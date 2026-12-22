import { ReloadOutlined, SyncOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Col, Modal, Row, Space, Tag, Typography, message } from 'antd'
import { useMemo, useState } from 'react'
import { tianshuConfigApi, type TianshuCacheCheckRow } from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  TianshuScopeErrorAlert,
  emptyTianshuScope,
  useTianshuScopeState,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'

const MATCHED_FILTER_OPTIONS = [
  { label: '一致 (MATCHED)', value: 'true' },
  { label: '不一致 (DRIFT)', value: 'false' },
] as const

function summarizeValue(val?: string | null): string {
  if (val === null || val === undefined) return '缺失'
  if (val === '') return '（空字符串）'
  const compact = val.replace(/\s+/g, ' ').trim()
  return compact.length > 64 ? `${compact.slice(0, 64)}… (${val.length} chars)` : compact
}

export function CachePage() {
  const { tenantId, allowsAction } = useAuth()
  const canRebuild = allowsAction('tianxuan.page.config.cache', 'tianxuan:cache:rebuild')
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()
  const [modal, modalContextHolder] = Modal.useModal()

  const [draft, setDraft] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [submitted, setSubmitted] = useState<TianshuScopeValue | null>(null)
  const [page, setPage] = useState({ pageNo: 1, pageSize: DEFAULT_WORKSPACE_PAGE_SIZE })

  const scopeState = useTianshuScopeState({
    value: draft,
    onChange: setDraft,
    includeNamespace: false,
  })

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

  const handleReset = () => {
    setDraft({ ...emptyTianshuScope })
    setSubmitted(null)
    setPage((p) => ({ pageNo: 1, pageSize: p.pageSize }))
  }

  const handleRebuild = () => {
    if (!canRebuild) return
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

  const columns = useMemo<WorkspaceTableColumn<TianshuCacheCheckRow>[]>(
    () => [
      {
        title: '资源名',
        dataIndex: 'resourceName',
        key: 'resourceName',
        fieldType: 'text',
        strong: true,
        width: 220,
      },
      {
        title: '数据库版本',
        dataIndex: 'databaseVersion',
        key: 'databaseVersion',
        fieldType: 'number',
        align: 'right',
        width: 120,
        mono: true,
        render: (v?: number | null) => (v != null ? `v${v}` : '—'),
      },
      {
        title: 'Redis 缓存版本',
        dataIndex: 'redisVersion',
        key: 'redisVersion',
        fieldType: 'number',
        align: 'right',
        width: 135,
        mono: true,
        render: (v?: number | null) => (v != null ? `v${v}` : '—'),
      },
      {
        title: '一致性状态',
        dataIndex: 'matched',
        key: 'matched',
        fieldType: 'enum',
        filterOptions: MATCHED_FILTER_OPTIONS,
        filterValue: (r) => String(r.matched),
        width: 160,
        render: (ok: boolean) =>
          ok ? (
            <Tag color="success" style={{ margin: 0 }}>
              一致 (MATCHED)
            </Tag>
          ) : (
            <Tag color="error" style={{ margin: 0 }}>
              不一致 (DRIFT)
            </Tag>
          ),
      },
      {
        title: '数据库内容预览',
        dataIndex: 'databaseValue',
        key: 'databaseValue',
        fieldType: 'text',
        mono: true,
        width: 260,
        render: (v?: string | null) => (
          <WorkspaceEllipsisText value={summarizeValue(v)} mono />
        ),
      },
      {
        title: 'Redis 内容预览',
        dataIndex: 'redisValue',
        key: 'redisValue',
        fieldType: 'text',
        mono: true,
        width: 260,
        render: (v?: string | null) => (
          <WorkspaceEllipsisText value={summarizeValue(v)} mono />
        ),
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
      {modalContextHolder}
      <TianshuScopeErrorAlert scopeState={scopeState} />
      <WorkspaceList
        ariaLabel="配置缓存一致性"
        preserveTableOnEmpty
        search={{
          fields: scopeState.fields,
          searchLabel: '执行校验',
          loading: checkQuery.isFetching,
          onSearch: handleCheck,
          onReset: handleReset,
        }}
        actions={
          <Space wrap>
            <Button
              danger
              icon={<SyncOutlined />}
              disabled={!canRebuild}
              loading={rebuildMutation.isPending}
              onClick={handleRebuild}
            >
              重建作用域缓存
            </Button>
            <Button
              disabled={!submitted}
              icon={<ReloadOutlined />}
              loading={checkQuery.isFetching}
              onClick={() => void checkQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{
          loading: submitted !== null && checkQuery.isLoading,
          error: checkQuery.error ?? null,
          empty: false,
          onRetry: () => void checkQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: submitted ? (checkQuery.data?.page.pageNo ?? page.pageNo) : 1,
          pageSize: submitted ? (checkQuery.data?.page.pageSize ?? page.pageSize) : page.pageSize,
          total: submitted ? (checkQuery.data?.page.total ?? 0) : 0,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (pageNo, pageSize) =>
            setPage((prev) => ({
              pageNo: pageSize !== prev.pageSize ? 1 : pageNo,
              pageSize,
            })),
        }}
        table={
          <WorkspaceTable<TianshuCacheCheckRow>
            rowKey="resourceName"
            loading={submitted !== null && checkQuery.isLoading}
            expandable={{
              expandedRowRender: (row) => (
                <Row gutter={12}>
                  <Col xs={24} md={12}>
                    <Typography.Text strong style={{ display: 'block', marginBottom: 4 }}>
                      PostgreSQL 已发布值 (v{row.databaseVersion ?? '—'})
                    </Typography.Text>
                    <pre
                      style={{
                        margin: 0,
                        padding: 8,
                        fontSize: 12,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: 4,
                        maxHeight: 240,
                        overflow: 'auto',
                      }}
                    >
                      {row.databaseValue ?? '（缺失）'}
                    </pre>
                  </Col>
                  <Col xs={24} md={12}>
                    <Typography.Text strong style={{ display: 'block', marginBottom: 4 }}>
                      Redis 缓存值 (v{row.redisVersion ?? '—'})
                    </Typography.Text>
                    <pre
                      style={{
                        margin: 0,
                        padding: 8,
                        fontSize: 12,
                        background: row.matched ? '#f8fafc' : '#fef2f2',
                        border: `1px solid ${row.matched ? '#e2e8f0' : '#fecaca'}`,
                        borderRadius: 4,
                        maxHeight: 240,
                        overflow: 'auto',
                      }}
                    >
                      {row.redisValue ?? '（缺失）'}
                    </pre>
                  </Col>
                </Row>
              ),
            }}
            locale={{
              emptyText:
                submitted === null
                  ? '请选择 业务域 / 环境 / 应用 并点击【执行校验】，对比 PostgreSQL 主库与 Redis Cluster 已发布配置内容与版本'
                  : '暂无缓存比对记录',
            }}
            columns={columns}
            dataSource={submitted ? (checkQuery.data?.records ?? []) : []}
          />
        }
      />
    </div>
  )
}
