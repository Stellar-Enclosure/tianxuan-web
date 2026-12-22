import { useQuery } from '@tanstack/react-query'
import { WorkspaceSearchField, type WorkspaceSearchFieldConfig } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Alert, Button, Select, Space } from 'antd'
import type { ReactNode } from 'react'
import { tianshuConfigApi } from '../api/tianshuConfigApi'
import { useAuth } from '../auth/AuthContext'
import { useTianxuanLocale } from '../i18n/locale'

export interface TianshuScopeValue {
  bizCode: string
  namespaceCode: string
  env: string
  appCode: string
}

export interface TianshuScopeSelectOption {
  label: string
  value: string
}

export interface TianshuScopeState {
  fields: WorkspaceSearchFieldConfig[]
  bizOptions: TianshuScopeSelectOption[]
  namespaceOptions: TianshuScopeSelectOption[]
  envOptions: TianshuScopeSelectOption[]
  appOptions: TianshuScopeSelectOption[]
  isLoading: boolean
  isError: boolean
  errorMessage: string | null
  refetch: () => void
  bizError: boolean
  namespaceError: boolean
  envError: boolean
  appError: boolean
}

export const emptyTianshuScope: TianshuScopeValue = {
  bizCode: '',
  namespaceCode: '',
  env: '',
  appCode: '',
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'HTTP request failed'
}

export function useTianshuScopeState({
  value,
  onChange,
  includeNamespace = true,
  enabled = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
  enabled?: boolean
}): TianshuScopeState {
  const { tenantId } = useAuth()
  const { isEn } = useTianxuanLocale()

  const bizQuery = useQuery({
    enabled,
    queryKey: ['tianshu-scope', 'bizs', tenantId],
    queryFn: ({ signal }) => tianshuConfigApi.listBizs(tenantId, signal),
  })

  const nsQuery = useQuery({
    enabled: enabled && includeNamespace,
    queryKey: ['tianshu-scope', 'namespaces', tenantId, value.bizCode],
    queryFn: ({ signal }) =>
      tianshuConfigApi.listNamespaces(tenantId, value.bizCode || undefined, signal),
  })

  const envQuery = useQuery({
    enabled,
    queryKey: ['tianshu-scope', 'envs', tenantId, value.bizCode, value.namespaceCode],
    queryFn: ({ signal }) =>
      tianshuConfigApi.listEnvs(
        tenantId,
        {
          bizCode: value.bizCode || undefined,
          namespaceCode: includeNamespace ? value.namespaceCode || undefined : undefined,
        },
        signal,
      ),
  })

  const appQuery = useQuery({
    enabled,
    queryKey: ['tianshu-scope', 'apps', tenantId, value.bizCode, value.namespaceCode, value.env],
    queryFn: ({ signal }) =>
      tianshuConfigApi.listApps(
        tenantId,
        {
          bizCode: value.bizCode || undefined,
          namespaceCode: includeNamespace ? value.namespaceCode || undefined : undefined,
          env: value.env || undefined,
        },
        signal,
      ),
  })

  const selectPlaceholder = isEn ? 'Select' : '请选择'
  const failedPlaceholder = isEn ? 'Load failed' : '加载失败'
  const bizLabel = isEn ? 'Business Domain' : '业务域'
  const namespaceLabel = isEn ? 'Namespace' : '命名空间'
  const envLabel = isEn ? 'Environment' : '环境'
  const appLabel = isEn ? 'Application' : '应用'

  const bizOptions: TianshuScopeSelectOption[] = (bizQuery.data ?? []).map((b) => ({
    label: `${b.bizName || b.bizCode} (${b.bizCode})`,
    value: b.bizCode,
  }))
  const namespaceOptions: TianshuScopeSelectOption[] = (nsQuery.data ?? []).map((n) => ({
    label: n.namespace || n.namespaceCode,
    value: n.namespaceCode,
  }))
  const envOptions: TianshuScopeSelectOption[] = (envQuery.data ?? []).map((e) => ({
    label: `${e.envName || e.envCode} (${e.envCode})`,
    value: e.envCode,
  }))
  const appOptions: TianshuScopeSelectOption[] = (appQuery.data ?? []).map((a) => ({
    label: `${a.appName || a.appCode} (${a.appCode})`,
    value: a.appCode,
  }))

  const renderNotFound = (isQueryError: boolean, onRetry: () => void) =>
    isQueryError ? (
      <Space size={4}>
        <span>{isEn ? 'Failed to load options' : '选项加载失败'}</span>
        <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={onRetry}>
          {isEn ? 'Retry' : '重试'}
        </Button>
      </Space>
    ) : undefined

  const fields: WorkspaceSearchFieldConfig[] = [
    {
      key: 'bizCode',
      label: bizLabel,
      control: (
        <Select
          aria-label={bizLabel}
          allowClear
          showSearch
          optionFilterProp="label"
          loading={bizQuery.isLoading}
          status={bizQuery.isError ? 'error' : undefined}
          style={{ width: '100%' }}
          placeholder={bizQuery.isError ? failedPlaceholder : selectPlaceholder}
          notFoundContent={renderNotFound(bizQuery.isError, () => void bizQuery.refetch())}
          value={value.bizCode || undefined}
          options={bizOptions}
          onChange={(bizCode) =>
            onChange({
              ...value,
              bizCode: bizCode ?? '',
              appCode: '',
              namespaceCode: '',
            })
          }
        />
      ),
    },
  ]

  if (includeNamespace) {
    fields.push({
      key: 'namespaceCode',
      label: namespaceLabel,
      control: (
        <Select
          aria-label={namespaceLabel}
          allowClear
          showSearch
          optionFilterProp="label"
          loading={nsQuery.isLoading}
          status={nsQuery.isError ? 'error' : undefined}
          style={{ width: '100%' }}
          placeholder={nsQuery.isError ? failedPlaceholder : selectPlaceholder}
          notFoundContent={renderNotFound(nsQuery.isError, () => void nsQuery.refetch())}
          value={value.namespaceCode || undefined}
          options={namespaceOptions}
          onChange={(namespaceCode) =>
            onChange({
              ...value,
              namespaceCode: namespaceCode ?? '',
              appCode: '',
            })
          }
        />
      ),
    })
  }

  fields.push(
    {
      key: 'env',
      label: envLabel,
      control: (
        <Select
          aria-label={envLabel}
          allowClear
          showSearch
          optionFilterProp="label"
          loading={envQuery.isLoading}
          status={envQuery.isError ? 'error' : undefined}
          style={{ width: '100%' }}
          placeholder={envQuery.isError ? failedPlaceholder : selectPlaceholder}
          notFoundContent={renderNotFound(envQuery.isError, () => void envQuery.refetch())}
          value={value.env || undefined}
          options={envOptions}
          onChange={(env) => onChange({ ...value, env: env ?? '' })}
        />
      ),
    },
    {
      key: 'appCode',
      label: appLabel,
      control: (
        <Select
          aria-label={appLabel}
          allowClear
          showSearch
          optionFilterProp="label"
          loading={appQuery.isLoading}
          status={appQuery.isError ? 'error' : undefined}
          style={{ width: '100%' }}
          placeholder={appQuery.isError ? failedPlaceholder : selectPlaceholder}
          notFoundContent={renderNotFound(appQuery.isError, () => void appQuery.refetch())}
          value={value.appCode || undefined}
          options={appOptions}
          onChange={(appCode) => onChange({ ...value, appCode: appCode ?? '' })}
        />
      ),
    },
  )

  const firstError =
    bizQuery.error ??
    (includeNamespace ? nsQuery.error : null) ??
    envQuery.error ??
    appQuery.error ??
    null

  const refetch = () => {
    void bizQuery.refetch()
    if (includeNamespace) void nsQuery.refetch()
    void envQuery.refetch()
    void appQuery.refetch()
  }

  return {
    fields,
    bizOptions,
    namespaceOptions,
    envOptions,
    appOptions,
    isLoading:
      bizQuery.isLoading ||
      (includeNamespace && nsQuery.isLoading) ||
      envQuery.isLoading ||
      appQuery.isLoading,
    isError: firstError !== null,
    errorMessage: firstError !== null ? getErrorMessage(firstError) : null,
    refetch,
    bizError: bizQuery.isError,
    namespaceError: includeNamespace && nsQuery.isError,
    envError: envQuery.isError,
    appError: appQuery.isError,
  }
}

export function TianshuScopeErrorAlert({ scopeState }: { scopeState: TianshuScopeState }) {
  const { isEn } = useTianxuanLocale()
  if (!scopeState.isError) return null
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 8, flexShrink: 0 }}
      title={
        isEn
          ? `Failed to load Tianshu scope selectors: ${scopeState.errorMessage ?? ''}`
          : `天枢作用域筛选项加载失败：${scopeState.errorMessage ?? ''}`
      }
      action={
        <Button size="small" onClick={scopeState.refetch}>
          {isEn ? 'Retry' : '重试'}
        </Button>
      }
    />
  )
}

export function useTianshuScopeSearchFields({
  value,
  onChange,
  includeNamespace = true,
  enabled = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
  enabled?: boolean
}): WorkspaceSearchFieldConfig[] {
  return useTianshuScopeState({ value, onChange, includeNamespace, enabled }).fields
}

export function useTianshuScopeFilterItems({
  value,
  onChange,
  includeNamespace = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
}): ReactNode[] {
  const fields = useTianshuScopeSearchFields({ value, onChange, includeNamespace })
  return fields.map((field) => (
    <WorkspaceSearchField key={field.key} label={field.label}>
      {field.control}
    </WorkspaceSearchField>
  ))
}

export function TianshuScopeFilter({
  value,
  onChange,
  includeNamespace = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
}) {
  const items = useTianshuScopeFilterItems({ value, onChange, includeNamespace })
  return <Space wrap>{items}</Space>
}
