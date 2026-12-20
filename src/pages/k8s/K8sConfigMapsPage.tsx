import { EyeOutlined, LockOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Collapse, Button, Drawer, Input, Select, Space, Spin, Tag, Typography } from 'antd'
import { useMemo, useState } from 'react'
import { k8sApi, type K8sConfigMapSnapshot } from '../../api/k8sApi'
import { formatBytes, formatLocalTime } from '../../lib/format'

export function K8sConfigMapsPage() {
  const [draftNamespace, setDraftNamespace] = useState<string>('ziwei-test')
  const [draftKeyword, setDraftKeyword] = useState<string>('')
  const [namespace, setNamespace] = useState<string>('ziwei-test')
  const [keyword, setKeyword] = useState<string>('')
  const [pageNo, setPageNo] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [selected, setSelected] = useState<{ namespace: string; name: string } | null>(null)

  const nsQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-namespaces'],
    queryFn: ({ signal }) => k8sApi.listNamespaces(signal),
  })

  const cmListQuery = useQuery({
    queryKey: ['tianxuan', 'k8s-configmaps', namespace, keyword],
    queryFn: ({ signal }) =>
      k8sApi.listConfigMaps({ namespace, keyword: keyword.trim() || undefined }, signal),
  })

  const cmDetailQuery = useQuery({
    enabled: selected !== null,
    queryKey: ['tianxuan', 'k8s-configmap-detail', selected?.namespace, selected?.name],
    queryFn: ({ signal }) =>
      k8sApi.getConfigMapDetail(selected!.namespace, selected!.name, signal),
  })

  const managedNamespaces = useMemo(
    () => nsQuery.data ?? ['ziwei-test', 'data-test'],
    [nsQuery.data],
  )
  const namespaceFilterOptions = useMemo(
    () => managedNamespaces.map((ns) => ({ label: ns, value: ns })),
    [managedNamespaces],
  )

  const allRows = useMemo(() => cmListQuery.data ?? [], [cmListQuery.data])
  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return allRows.slice(start, start + pageSize)
  }, [allRows, pageNo, pageSize])

  const columns = useMemo<WorkspaceTableColumn<K8sConfigMapSnapshot>[]>(
    () => [
      {
        title: 'ConfigMap 名称',
        dataIndex: 'name',
        key: 'name',
        fieldType: 'text',
        width: 260,
        render: (name: string, r) => (
          <Space size={6}>
            <WorkspaceEllipsisText value={name} code strong />
            {r.immutable && (
              <Tag icon={<LockOutlined />} style={{ margin: 0 }}>
                不可变
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: '命名空间',
        dataIndex: 'namespace',
        key: 'namespace',
        fieldType: 'enum',
        filterOptions: namespaceFilterOptions,
        width: 135,
        render: (ns: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {ns}
          </Tag>
        ),
      },
      {
        title: '数据键 (Data Keys)',
        dataIndex: 'dataKeys',
        key: 'dataKeys',
        fieldType: 'text',
        width: 280,
        filterValue: (r) => (r.dataKeys ?? []).join(','),
        sortValue: (r) => r.dataKeys?.length ?? 0,
        render: (keys: string[]) => (
          <WorkspaceOverflowTags
            items={(keys ?? []).map((k) => ({ key: k, label: k }))}
            maxVisible={3}
            emptyText="（空）"
            popoverTitle="全部 Data Keys"
          />
        ),
      },
      {
        title: '总大小',
        dataIndex: 'dataSizeBytes',
        key: 'dataSizeBytes',
        fieldType: 'number',
        align: 'right',
        width: 115,
        mono: true,
        render: (b: number) => formatBytes(b),
      },
      {
        title: '创建时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        fieldType: 'datetime',
        width: 175,
        render: (v: string) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 115,
        render: (_, r) => (
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setSelected({ namespace: r.namespace, name: r.name })}
          >
            只读预览
          </Button>
        ),
      },
    ],
    [namespaceFilterOptions],
  )

  const detailData = cmDetailQuery.data?.data ?? {}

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
        ariaLabel="Kubernetes ConfigMap 只读字典"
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
              key: 'keyword',
              label: '关键字',
              control: (
                <Input
                  aria-label="关键字"
                  allowClear
                  placeholder="ConfigMap 名 / Key"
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
          loading: cmListQuery.isFetching,
          onSearch: () => {
            setNamespace(draftNamespace)
            setKeyword(draftKeyword.trim())
            setPageNo(1)
          },
          onReset: () => {
            setDraftNamespace('ziwei-test')
            setDraftKeyword('')
            setNamespace('ziwei-test')
            setKeyword('')
            setPageNo(1)
          },
        }}
        actions={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={cmListQuery.isFetching}
              onClick={() => void cmListQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        footer={
          <span>
            共 <strong>{allRows.length.toLocaleString('zh-CN')}</strong> 项 · ConfigMap 只读预览（Secrets 已物理隔离）
          </span>
        }
        pageState={{
          loading: cmListQuery.isLoading,
          error: cmListQuery.error ?? null,
          empty: false,
          onRetry: () => void cmListQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: allRows.length,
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
          <WorkspaceTable<K8sConfigMapSnapshot>
            rowKey={(r) => `${r.namespace}:${r.name}`}
            loading={cmListQuery.isLoading}
            locale={{ emptyText: '暂无 ConfigMap 记录' }}
            columns={columns}
            dataSource={pagedRows}
          />
        }
      />

      <Drawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        size={880}
        title={
          selected
            ? `ConfigMap 内容预览 · ${selected.namespace} / ${selected.name}`
            : 'ConfigMap 内容预览'
        }
      >
        {cmDetailQuery.isLoading ? (
          <Spin tip="正在读取 ConfigMap 内容..." />
        ) : Object.keys(detailData).length === 0 ? (
          <Typography.Text type="secondary">该 ConfigMap 暂无文本键值数据。</Typography.Text>
        ) : (
          <Collapse
            defaultActiveKey={Object.keys(detailData).slice(0, 2)}
            items={Object.entries(detailData).map(([key, content]) => ({
              key,
              label: (
                <Space>
                  <Typography.Text strong code>
                    {key}
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    ({formatBytes(new TextEncoder().encode(content).length)})
                  </Typography.Text>
                </Space>
              ),
              extra: (
                <Typography.Text
                  copyable={{ text: content }}
                  onClick={(e) => e.stopPropagation()}
                />
              ),
              children: (
                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 6,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                    maxHeight: 420,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                  }}
                >
                  {content}
                </pre>
              ),
            }))}
          />
        )}
      </Drawer>
    </div>
  )
}
