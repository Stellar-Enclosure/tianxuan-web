import { EyeOutlined, LockOutlined, ReloadOutlined } from '@ant-design/icons'
import { WorkspaceList, useEmbeddedWorkbench } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Input,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import { k8sApi, type K8sConfigMapSnapshot } from '../../api/k8sApi'
import { formatBytes, formatLocalTime } from '../../lib/format'

export function K8sConfigMapsPage() {
  const { embedded } = useEmbeddedWorkbench()
  const [namespace, setNamespace] = useState<string>('ziwei-test')
  const [keyword, setKeyword] = useState<string>('')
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

  const columns: ColumnsType<K8sConfigMapSnapshot> = [
    {
      title: 'ConfigMap 名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, r) => (
        <Space>
          <Typography.Text strong code>
            {name}
          </Typography.Text>
          {r.immutable && <Tag icon={<LockOutlined />}>不可变</Tag>}
        </Space>
      ),
    },
    {
      title: '命名空间',
      dataIndex: 'namespace',
      key: 'namespace',
      width: 130,
      render: (ns: string) => <Tag color="geekblue">{ns}</Tag>,
    },
    {
      title: '数据键 (Data Keys)',
      dataIndex: 'dataKeys',
      key: 'dataKeys',
      render: (keys: string[]) =>
        (keys?.length ?? 0) === 0 ? (
          <Typography.Text type="secondary">（空）</Typography.Text>
        ) : (
          <Space wrap size={4}>
            {keys.slice(0, 6).map((k) => (
              <Tag key={k}>{k}</Tag>
            ))}
            {keys.length > 6 && <Tag>+{keys.length - 6}</Tag>}
          </Space>
        ),
    },
    {
      title: '总大小',
      dataIndex: 'dataSizeBytes',
      key: 'dataSizeBytes',
      width: 110,
      render: (b: number) => formatBytes(b),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (v: string) => formatLocalTime(v),
    },
    {
      title: '操作',
      key: 'actions',
      width: 110,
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
  ]

  const detailData = cmDetailQuery.data?.data ?? {}

  return (
    <div style={{ padding: embedded ? 0 : 16 }}>
      <WorkspaceList
        ariaLabel="Kubernetes ConfigMap 只读字典"
        filters={
          <Space wrap>
            <Select
              style={{ width: 170 }}
              value={namespace}
              onChange={setNamespace}
              options={[
                { label: '全部受管命名空间', value: 'ALL' },
                ...(nsQuery.data ?? ['ziwei-test', 'data-test']).map((ns) => ({
                  label: `命名空间: ${ns}`,
                  value: ns,
                })),
              ]}
            />
            <Input.Search
              allowClear
              style={{ width: 260 }}
              placeholder="搜索 ConfigMap 名或 Key 名..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <Button
              icon={<ReloadOutlined />}
              loading={cmListQuery.isFetching}
              onClick={() => void cmListQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        toolbar={
          <Alert
            type="info"
            showIcon
            title="安全基线说明：本面板仅授予 ConfigMap 只读预览权限，Kubernetes Secrets 已在 RBAC 与客户端层双重物理隔离。"
          />
        }
        pageState={{ loading: false, error: undefined, empty: false }}
        table={
          <Table
            size="small"
            rowKey={(r) => `${r.namespace}:${r.name}`}
            loading={cmListQuery.isLoading}
            columns={columns}
            dataSource={cmListQuery.data ?? []}
            pagination={{ pageSize: 15, showSizeChanger: true }}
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
