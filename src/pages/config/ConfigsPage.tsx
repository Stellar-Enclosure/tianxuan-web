import {
  DeleteOutlined,
  EditOutlined,
  HistoryOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
} from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  tianshuConfigApi,
  type TianshuConfigItem,
  type TianshuConfigVersion,
} from '../../api/tianshuConfigApi'
import { useAuth } from '../../auth/AuthContext'
import {
  TianshuScopeErrorAlert,
  emptyTianshuScope,
  useTianshuScopeState,
  type TianshuScopeValue,
} from '../../components/TianshuScopeFilter'
import { formatLocalTime } from '../../lib/format'

const FORMAT_FILTER_OPTIONS = [
  { label: 'YAML', value: 'YAML' },
  { label: 'JSON', value: 'JSON' },
  { label: 'PROPERTIES', value: 'PROPERTIES' },
  { label: 'TEXT', value: 'TEXT' },
] as const

function makeChangeId(): string {
  const ts = Date.now().toString(36)
  const rand = Math.random().toString(36).slice(2, 10)
  return `tx-pub-${ts}-${rand}`
}

export function ConfigsPage() {
  const { tenantId, pageCodes, allowsAction } = useAuth()
  const canWrite = allowsAction('tianxuan.page.config.items', 'tianxuan:config:write')
  const canPublish = allowsAction('tianxuan.page.config.items', 'tianxuan:config:publish')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [messageApi, contextHolder] = message.useMessage()
  const [modal, modalContextHolder] = Modal.useModal()
  const [form] = Form.useForm()

  const [draftScope, setDraftScope] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [scope, setScope] = useState<TianshuScopeValue>({ ...emptyTianshuScope })
  const [page, setPage] = useState({ pageNo: 1, pageSize: DEFAULT_WORKSPACE_PAGE_SIZE })

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<TianshuConfigItem | null>(null)
  const [historyTarget, setHistoryTarget] = useState<TianshuConfigItem | null>(null)

  const scopeState = useTianshuScopeState({
    value: draftScope,
    onChange: setDraftScope,
    includeNamespace: true,
  })

  const modalBizCode = Form.useWatch('bizCode', form) as string | undefined
  const modalNamespaceCode = Form.useWatch('namespaceCode', form) as string | undefined
  const modalEnv = Form.useWatch('env', form) as string | undefined

  const modalScopeState = useTianshuScopeState({
    value: {
      bizCode: modalBizCode ?? '',
      namespaceCode: modalNamespaceCode ?? '',
      env: modalEnv ?? '',
      appCode: '',
    },
    onChange: () => {},
    includeNamespace: true,
    enabled: editorOpen && !editing,
  })

  const configsQuery = useQuery({
    queryKey: ['tianxuan', 'tianshu-configs', tenantId, scope, page],
    queryFn: ({ signal }) =>
      tianshuConfigApi.pageConfigs(
        tenantId,
        {
          ...scope,
          pageNo: page.pageNo,
          pageSize: page.pageSize,
        },
        signal,
      ),
  })

  const versionsQuery = useQuery({
    enabled: historyTarget !== null,
    queryKey: ['tianxuan', 'tianshu-config-versions', tenantId, historyTarget?.id],
    queryFn: ({ signal }) =>
      tianshuConfigApi.pageConfigVersions(tenantId, historyTarget!.id, 1, DEFAULT_WORKSPACE_PAGE_SIZE, signal),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const values = await form.validateFields()
      if (editing) {
        return tianshuConfigApi.updateConfig(tenantId, editing.id, {
          content: values.content,
          changeReason: values.description || undefined,
          currentVersion: editing.version,
        })
      }
      return tianshuConfigApi.createConfig(tenantId, values)
    },
    onSuccess: async () => {
      messageApi.success(editing ? '配置资源已更新' : '配置资源已创建')
      setEditorOpen(false)
      setEditing(null)
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-configs'] })
    },
    onError: (err) => {
      if (err && typeof err === 'object' && 'errorFields' in err) return
      messageApi.error(err instanceof Error ? err.message : '保存配置失败')
    },
  })

  const publishMutation = useMutation({
    mutationFn: async (item: TianshuConfigItem) => {
      const changeId = makeChangeId()
      await tianshuConfigApi.publishConfig(tenantId, item.id, {
        changeId,
        bizCode: item.bizCode,
        env: item.env,
        appCode: item.appCode,
        resourceName: item.resourceName,
        content: item.content,
        format: item.format,
        expectedVersion: item.version,
      })
      return changeId
    },
    onSuccess: (changeId) => {
      messageApi.success(`配置发布任务已创建 (${changeId})`)
      if (pageCodes === undefined || pageCodes.includes('tianxuan.page.config.publishes')) {
        navigate(`/publish-tasks?changeId=${encodeURIComponent(changeId)}`)
      }
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '创建配置发布任务失败')
    },
  })

  const rollbackMutation = useMutation({
    mutationFn: async (ver: TianshuConfigVersion) => {
      if (!historyTarget) throw new Error('未选择配置项')
      return tianshuConfigApi.rollbackConfig(
        tenantId,
        historyTarget.id,
        ver.version,
        `rollback to v${ver.version} from tianxuan`,
      )
    },
    onSuccess: async (updated) => {
      messageApi.success(`已回滚至新版本 v${updated.version}`)
      setHistoryTarget(updated)
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-configs'] })
      await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-config-versions'] })
    },
    onError: (err) => {
      messageApi.error(err instanceof Error ? err.message : '回滚配置版本失败')
    },
  })

  const openCreate = () => {
    if (!canWrite) return
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      bizCode: scope.bizCode || undefined,
      env: scope.env || undefined,
      appCode: scope.appCode || undefined,
      namespaceCode: scope.namespaceCode || undefined,
      resourceName: 'application.yml',
      format: 'YAML',
      content: '',
      description: '',
    })
    setEditorOpen(true)
  }

  const openEdit = (item: TianshuConfigItem) => {
    if (!canWrite) return
    setEditing(item)
    form.setFieldsValue({
      bizCode: item.bizCode,
      env: item.env,
      appCode: item.appCode,
      namespaceCode: item.namespaceCode || 'default',
      resourceName: item.resourceName,
      format: item.format,
      content: item.content,
      description: item.description ?? '',
    })
    setEditorOpen(true)
  }

  const confirmDelete = (item: TianshuConfigItem) => {
    if (!canWrite) return
    modal.confirm({
      title: `确认删除配置 ${item.bizCode}/${item.env}/${item.appCode}/${item.resourceName}？`,
      okText: '确认删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        await tianshuConfigApi.deleteConfig(tenantId, item.id, 'delete config from tianxuan')
        messageApi.success('配置已删除')
        await queryClient.invalidateQueries({ queryKey: ['tianxuan', 'tianshu-configs'] })
      },
    })
  }

  const columns: WorkspaceTableColumn<TianshuConfigItem>[] = [
      {
        title: '作用域 (业务域 / 环境 / 应用)',
        key: 'scope',
        fieldType: 'text',
        width: 240,
        filterValue: (r) => `${r.bizCode} / ${r.env} / ${r.appCode}`,
        sortValue: (r) => `${r.bizCode}/${r.env}/${r.appCode}`,
        render: (_, r) => (
          <WorkspaceEllipsisText value={`${r.bizCode} / ${r.env} / ${r.appCode}`} code />
        ),
      },
      {
        title: '资源名',
        dataIndex: 'resourceName',
        key: 'resourceName',
        fieldType: 'text',
        strong: true,
        width: 210,
      },
      {
        title: '格式',
        dataIndex: 'format',
        key: 'format',
        fieldType: 'enum',
        filterOptions: FORMAT_FILTER_OPTIONS,
        width: 110,
        render: (fmt: string) => (
          <Tag color="blue" style={{ margin: 0 }}>
            {fmt}
          </Tag>
        ),
      },
      {
        title: '版本',
        dataIndex: 'version',
        key: 'version',
        fieldType: 'number',
        align: 'right',
        width: 90,
        render: (ver: number) => <Tag style={{ margin: 0 }}>v{ver}</Tag>,
      },
      {
        title: '描述',
        dataIndex: 'description',
        key: 'description',
        fieldType: 'text',
        width: 220,
      },
      {
        title: '更新时间',
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        fieldType: 'datetime',
        width: 175,
        render: (v: string) => (
          <WorkspaceEllipsisText value={formatLocalTime(v)} mono />
        ),
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 250,
        render: (_, r) => (
          <>
            <Button size="small" disabled={!canWrite} icon={<EditOutlined />} onClick={() => openEdit(r)}>
              编辑
            </Button>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SendOutlined />}
              disabled={!canPublish}
              loading={publishMutation.isPending}
              onClick={() => { if (canPublish) publishMutation.mutate(r) }}
            >
              发布
            </Button>
            <Button size="small" icon={<HistoryOutlined />} onClick={() => setHistoryTarget(r)}>
              版本
            </Button>
            <Button size="small" danger disabled={!canWrite} icon={<DeleteOutlined />} onClick={() => confirmDelete(r)} />
          </>
        ),
      },
  ]

  const versionColumns = useMemo<WorkspaceTableColumn<TianshuConfigVersion>[]>(
    () => [
      {
        title: '版本',
        dataIndex: 'version',
        key: 'version',
        fieldType: 'number',
        width: 85,
        render: (v: number) => <Tag color="blue" style={{ margin: 0 }}>v{v}</Tag>,
      },
      {
        title: '变更类型',
        dataIndex: 'changeType',
        key: 'changeType',
        fieldType: 'text',
        width: 115,
      },
      {
        title: '变更说明',
        dataIndex: 'changeReason',
        key: 'changeReason',
        fieldType: 'text',
        width: 160,
      },
      {
        title: '操作人',
        dataIndex: 'operator',
        key: 'operator',
        fieldType: 'text',
        width: 140,
      },
      {
        title: '创建时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        fieldType: 'datetime',
        width: 170,
        render: (v?: string | null) => <WorkspaceEllipsisText value={formatLocalTime(v)} mono />,
      },
      {
        title: '操作',
        key: 'actions',
        isAction: true,
        width: 105,
        render: (_, ver) =>
          historyTarget && ver.version !== historyTarget.version ? (
            <Button
              size="small"
              type="link"
              disabled={!canWrite}
              loading={rollbackMutation.isPending}
              onClick={() => { if (canWrite) rollbackMutation.mutate(ver) }}
            >
              回滚至此版
            </Button>
          ) : (
            <Tag color="success" style={{ margin: 0 }}>当前版</Tag>
          ),
      },
    ],
    [canWrite, historyTarget, rollbackMutation],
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
        ariaLabel="动态配置资源管理"
        preserveTableOnEmpty
        search={{
          fields: scopeState.fields,
          loading: configsQuery.isFetching,
          onSearch: () => {
            setScope({ ...draftScope })
            setPage((p) => ({ ...p, pageNo: 1 }))
          },
          onReset: () => {
            setDraftScope({ ...emptyTianshuScope })
            setScope({ ...emptyTianshuScope })
            setPage((p) => ({ pageNo: 1, pageSize: p.pageSize }))
          },
        }}
        actions={
          <Space wrap>
            <Button type="primary" disabled={!canWrite} icon={<PlusOutlined />} onClick={openCreate}>
              新建动态配置
            </Button>
            <Button
              icon={<ReloadOutlined />}
              loading={configsQuery.isFetching}
              onClick={() => void configsQuery.refetch()}
            >
              刷新
            </Button>
          </Space>
        }
        pageState={{
          loading: configsQuery.isLoading,
          error: configsQuery.error ?? null,
          empty: false,
          onRetry: () => void configsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: configsQuery.data?.page.pageNo ?? page.pageNo,
          pageSize: configsQuery.data?.page.pageSize ?? page.pageSize,
          total: configsQuery.data?.page.total ?? 0,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (pageNo, pageSize) =>
            setPage((prev) => ({
              pageNo: pageSize !== prev.pageSize ? 1 : pageNo,
              pageSize,
            })),
        }}
        table={
          <WorkspaceTable<TianshuConfigItem>
            rowKey="id"
            loading={configsQuery.isLoading}
            locale={{ emptyText: '暂无动态配置资源' }}
            columns={columns}
            dataSource={configsQuery.data?.records ?? []}
          />
        }
      />

      <Modal
        open={canWrite && editorOpen}
        title={editing ? `编辑动态配置 (v${editing.version})` : '新建动态配置'}
        width={760}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void saveMutation.mutateAsync()}
        confirmLoading={saveMutation.isPending}
        okText="保存配置"
      >
        <Form form={form} layout="vertical">
          {!editing && <TianshuScopeErrorAlert scopeState={modalScopeState} />}
          <Space wrap style={{ width: '100%' }}>
            <Form.Item name="bizCode" label="业务域" rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                disabled={Boolean(editing)}
                loading={!editing && modalScopeState.isLoading}
                placeholder="请选择"
                style={{ width: 170 }}
                options={modalScopeState.bizOptions}
                onChange={() => {
                  form.setFieldsValue({ namespaceCode: undefined, appCode: undefined })
                }}
              />
            </Form.Item>
            <Form.Item name="namespaceCode" label="命名空间">
              <Select
                showSearch
                allowClear
                optionFilterProp="label"
                disabled={Boolean(editing)}
                loading={!editing && modalScopeState.isLoading}
                placeholder="请选择"
                style={{ width: 150 }}
                options={modalScopeState.namespaceOptions}
                onChange={() => {
                  form.setFieldsValue({ appCode: undefined })
                }}
              />
            </Form.Item>
            <Form.Item name="env" label="环境" rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                disabled={Boolean(editing)}
                loading={!editing && modalScopeState.isLoading}
                placeholder="请选择"
                style={{ width: 140 }}
                options={modalScopeState.envOptions}
              />
            </Form.Item>
            <Form.Item name="appCode" label="应用编码" rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                disabled={Boolean(editing)}
                loading={!editing && modalScopeState.isLoading}
                placeholder="请选择"
                style={{ width: 190 }}
                options={modalScopeState.appOptions}
              />
            </Form.Item>
            <Form.Item name="resourceName" label="资源文件名" rules={[{ required: true }]}>
              <Input disabled={Boolean(editing)} style={{ width: 170 }} placeholder="请输入" />
            </Form.Item>
            <Form.Item name="format" label="格式" rules={[{ required: true }]}>
              <Select
                disabled={Boolean(editing)}
                style={{ width: 120 }}
                options={[...FORMAT_FILTER_OPTIONS]}
              />
            </Form.Item>
          </Space>
          <Form.Item name="description" label={editing ? '变更说明' : '描述'}>
            <Input placeholder="简要说明该配置的用途或修改原因" />
          </Form.Item>
          <Form.Item name="content" label="配置内容" rules={[{ required: true }]}>
            <Input.TextArea
              rows={12}
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={historyTarget !== null}
        onClose={() => setHistoryTarget(null)}
        size={860}
        title={
          historyTarget
            ? `配置历史版本 · ${historyTarget.appCode} / ${historyTarget.resourceName} (当前 v${historyTarget.version})`
            : '配置历史版本'
        }
      >
        <div style={{ height: 'calc(100vh - 130px)', minHeight: 280, minWidth: 0 }}>
          <WorkspaceTable<TianshuConfigVersion>
            rowKey="id"
            size="small"
            selectable={false}
            showRowNumber={false}
            scrollCacheKey="tianshu-config-versions"
            loading={versionsQuery.isLoading}
            dataSource={versionsQuery.data?.records ?? []}
            locale={{ emptyText: '暂无历史版本记录' }}
            expandable={{
              expandedRowRender: (ver) => (
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  {ver.changeReason && (
                    <Typography.Text type="secondary">变更说明：{ver.changeReason}</Typography.Text>
                  )}
                  <pre style={{ margin: 0, fontSize: 12, maxHeight: 260, overflow: 'auto' }}>
                    {ver.newContent ?? ver.content}
                  </pre>
                </Space>
              ),
            }}
            columns={versionColumns}
          />
        </div>
      </Drawer>
    </div>
  )
}
