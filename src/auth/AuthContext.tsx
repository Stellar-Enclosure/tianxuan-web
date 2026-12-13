import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  getOAuthClient,
  isEmbeddedInPortal,
  loadTianquanSessionProfile,
  readTianquanAccessToken,
  restoreAuthSession,
  TIANQUAN_TOKEN_KEY,
} from './tianxuanAuth'

export interface TianxuanAuthValue {
  readonly loading: boolean
  readonly authorized: boolean
  readonly identity: string
  readonly username: string
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly canAccessK8s: boolean
  readonly error?: string
  readonly login: () => Promise<void>
  readonly logout: () => void
  readonly refresh: () => Promise<void>
}

const AuthContext = createContext<TianxuanAuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [identity, setIdentity] = useState('系统管理员')
  const [username, setUsername] = useState('admin')
  const [tenantId, setTenantId] = useState('1')
  const [tenantCode, setTenantCode] = useState('control')
  const [superAdmin, setSuperAdmin] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  const bootstrap = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(undefined)
    try {
      const profile = await loadTianquanSessionProfile(signal)
      if (profile) {
        if (signal?.aborted) return
        setIdentity(profile.displayName)
        setUsername(profile.username)
        setTenantId(profile.tenantId)
        setTenantCode(profile.tenantCode || (profile.tenantId === '1' ? 'control' : ''))
        setSuperAdmin(profile.superAdmin)
        setAuthorized(true)
        return
      }

      const oauthClient = getOAuthClient()
      if (oauthClient) {
        const oauthIdentity = await restoreAuthSession()
        if (signal?.aborted) return
        if (oauthIdentity) {
          setIdentity(oauthIdentity.subject)
          setUsername(oauthIdentity.subject)
          setTenantId(oauthIdentity.tenantId)
          setTenantCode(oauthIdentity.tenantId === '1' ? 'control' : '')
          setSuperAdmin(oauthIdentity.tenantId === '1')
          setAuthorized(true)
          return
        }
      }

      // Local dev mode without Tianquan token and without runtime OAuth config
      if (!readTianquanAccessToken() && !oauthClient && !isEmbeddedInPortal()) {
        setIdentity('本地运维用户')
        setUsername('local-dev')
        setTenantId('1')
        setTenantCode('control')
        setSuperAdmin(true)
        setAuthorized(true)
        return
      }

      setAuthorized(false)
    } catch (err) {
      if (signal?.aborted) return
      setAuthorized(false)
      setError(err instanceof Error ? err.message : '身份认证状态校验失败')
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        void bootstrap(controller.signal)
      }
    })
    return () => controller.abort()
  }, [bootstrap])

  const login = useCallback(async () => {
    setError(undefined)
    // Prefer unified Portal workspace login instead of legacy standalone OAuth host
    if (window.location.pathname.startsWith('/tianxuan')) {
      window.location.assign('/portal/')
      return
    }
    const client = getOAuthClient()
    if (client) {
      try {
        await client.login('/')
        return
      } catch (err) {
        setError(err instanceof Error ? err.message : '无法发起统一身份登录')
      }
    }
    window.location.assign('/portal/')
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TIANQUAN_TOKEN_KEY)
    } catch {
      // Ignore storage error
    }
    const client = getOAuthClient()
    client?.logout({ sso: false })
    setAuthorized(false)
    if (!isEmbeddedInPortal()) {
      window.location.assign('/portal/')
    }
  }, [])

  const refresh = useCallback(async () => {
    await bootstrap()
  }, [bootstrap])

  const canAccessK8s = authorized && tenantId === '1' && superAdmin

  const value = useMemo<TianxuanAuthValue>(
    () => ({
      loading,
      authorized,
      identity,
      username,
      tenantId,
      tenantCode,
      superAdmin,
      canAccessK8s,
      error,
      login,
      logout,
      refresh,
    }),
    [authorized, canAccessK8s, error, identity, loading, login, logout, refresh, superAdmin, tenantCode, tenantId, username],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): TianxuanAuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
