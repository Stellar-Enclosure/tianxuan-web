import { useQuery } from '@tanstack/react-query'
import { Select, Space } from 'antd'
import { tianshuConfigApi } from '../api/tianshuConfigApi'
import { useAuth } from '../auth/AuthContext'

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

export function TianshuScopeFilter({
  value,
  onChange,
  includeNamespace = true,
}: {
  value: TianshuScopeValue
  onChange: (next: TianshuScopeValue) => void
  includeNamespace?: boolean
}) {
  const { tenantId } = useAuth()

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

  return (
    <Space wrap>
      <Select
        allowClear
        showSearch
        style={{ width: 160 }}
        placeholder="业务域 (bizCode)"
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
      {includeNamespace && (
        <Select
          allowClear
          showSearch
          style={{ width: 170 }}
          placeholder="命名空间 (namespace)"
          value={value.namespaceCode || undefined}
          options={(nsQuery.data ?? []).map((n) => ({
            label: n.namespace || n.namespaceCode,
            value: n.namespaceCode,
          }))}
          onChange={(namespaceCode) =>
            onChange({ ...value, namespaceCode: namespaceCode ?? '' })
          }
        />
      )}
      <Select
        allowClear
        showSearch
        style={{ width: 140 }}
        placeholder="环境 (env)"
        value={value.env || undefined}
        options={(envQuery.data ?? []).map((e) => ({
          label: `${e.envName || e.envCode} (${e.envCode})`,
          value: e.envCode,
        }))}
        onChange={(env) => onChange({ ...value, env: env ?? '' })}
      />
      <Select
        allowClear
        showSearch
        style={{ width: 190 }}
        placeholder="应用 (appCode)"
        value={value.appCode || undefined}
        options={(appQuery.data ?? []).map((a) => ({
          label: `${a.appName || a.appCode} (${a.appCode})`,
          value: a.appCode,
        }))}
        onChange={(appCode) => onChange({ ...value, appCode: appCode ?? '' })}
      />
    </Space>
  )
}
