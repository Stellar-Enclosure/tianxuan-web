import { useQuery } from '@tanstack/react-query'
import { WorkspaceSearchField, type WorkspaceSearchFieldConfig } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Select, Space } from 'antd'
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

export const emptyTianshuScope: TianshuScopeValue = {
  bizCode: '',
  namespaceCode: '',
  env: '',
  appCode: '',
}

export function useTianshuScopeSearchFields({
  value,
  onChange,
  includeNamespace = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
}): WorkspaceSearchFieldConfig[] {
  const { tenantId } = useAuth()
  const { isEn } = useTianxuanLocale()

  const bizQuery = useQuery({
    queryKey: ['tianshu-scope', 'bizs', tenantId],
    queryFn: ({ signal }) => tianshuConfigApi.listBizs(tenantId, signal),
  })

  const envQuery = useQuery({
    queryKey: ['tianshu-scope', 'envs', tenantId],
    queryFn: ({ signal }) => tianshuConfigApi.listEnvs(tenantId, signal),
  })

  const appQuery = useQuery({
    queryKey: ['tianshu-scope', 'apps', tenantId, value.bizCode],
    queryFn: ({ signal }) =>
      tianshuConfigApi.listApps(tenantId, value.bizCode || undefined, signal),
  })

  const nsQuery = useQuery({
    enabled: includeNamespace,
    queryKey: ['tianshu-scope', 'namespaces', tenantId, value.bizCode],
    queryFn: ({ signal }) =>
      tianshuConfigApi.listNamespaces(tenantId, value.bizCode || undefined, signal),
  })

  const selectPlaceholder = isEn ? 'Select' : '请选择'
  const bizLabel = isEn ? 'Business Domain' : '业务域'
  const namespaceLabel = isEn ? 'Namespace' : '命名空间'
  const envLabel = isEn ? 'Environment' : '环境'
  const appLabel = isEn ? 'Application' : '应用'

  const fields: WorkspaceSearchFieldConfig[] = [
    {
      key: 'bizCode',
      label: bizLabel,
      control: (
        <Select
          aria-label={bizLabel}
          allowClear
          showSearch
          style={{ width: '100%' }}
          placeholder={selectPlaceholder}
          value={value.bizCode || undefined}
          options={(bizQuery.data ?? []).map((b) => ({
            label: `${b.bizName || b.bizCode} (${b.bizCode})`,
            value: b.bizCode,
          }))}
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
          style={{ width: '100%' }}
          placeholder={selectPlaceholder}
          value={value.namespaceCode || undefined}
          options={(nsQuery.data ?? []).map((n) => ({
            label: n.namespace || n.namespaceCode,
            value: n.namespaceCode,
          }))}
          onChange={(namespaceCode) =>
            onChange({ ...value, namespaceCode: namespaceCode ?? '' })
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
          style={{ width: '100%' }}
          placeholder={selectPlaceholder}
          value={value.env || undefined}
          options={(envQuery.data ?? []).map((e) => ({
            label: `${e.envName || e.envCode} (${e.envCode})`,
            value: e.envCode,
          }))}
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
          style={{ width: '100%' }}
          placeholder={selectPlaceholder}
          value={value.appCode || undefined}
          options={(appQuery.data ?? []).map((a) => ({
            label: `${a.appName || a.appCode} (${a.appCode})`,
            value: a.appCode,
          }))}
          onChange={(appCode) => onChange({ ...value, appCode: appCode ?? '' })}
        />
      ),
    },
  )

  return fields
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
