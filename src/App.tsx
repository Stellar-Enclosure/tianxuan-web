import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Button, ConfigProvider, Result, Spin } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  getOAuthClient,
  LOGIN_CALLBACK,
  POPUP_CALLBACK,
  relayPopupCallback,
  restoreAuthSession,
} from './auth/tianxuanAuth'
import { DtpWorkbenchPage } from './pages/DtpWorkbenchPage'

function OidcCallbackPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string>('')

  useEffect(() => {
    const client = getOAuthClient()
    if (!client) {
      navigate('/', { replace: true })
      return
    }
    client
      .completeRedirect(window.location.href)
      .then((res) => {
        client.enableSilentRenewal()
        navigate(res.returnTo || '/', { replace: true })
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'OIDC 回调处理失败'))
  }, [navigate])

  if (error) {
    return (
      <Result
        status="error"
        title="登录回调失败"
        subTitle={error}
        extra={
          <Button type="primary" onClick={() => navigate('/', { replace: true })}>
            返回工作台
          </Button>
        }
      />
    )
  }
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
      <Spin tip="正在完成身份认证..." />
    </div>
  )
}

function OidcPopupPage() {
  const { registrationId = '' } = useParams()
  useEffect(() => {
    relayPopupCallback(registrationId)
  }, [registrationId])
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
      <Spin tip="正在同步认证状态..." />
    </div>
  )
}

function ProtectedWorkbench() {
  const [state, setState] = useState<'checking' | 'ready' | 'unauthenticated'>(() =>
    getOAuthClient() ? 'checking' : 'ready',
  )
  const [loginError, setLoginError] = useState<string>('')

  useEffect(() => {
    const client = getOAuthClient()
    if (!client) return
    let active = true
    restoreAuthSession().then((session) => {
      if (active) setState(session ? 'ready' : 'unauthenticated')
    })
    return () => {
      active = false
    }
  }, [])

  const handleLogin = async () => {
    const client = getOAuthClient()
    if (!client) return
    try {
      setLoginError('')
      await client.login('/')
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '无法发起统一身份登录')
    }
  }

  if (state === 'checking') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
        <Spin tip="正在加载天璇工作台..." />
      </div>
    )
  }

  if (state === 'unauthenticated') {
    return (
      <Result
        status="info"
        title="天璇 · 动态线程池与运行治理"
        subTitle={loginError || '请使用星垣统一身份账号登录以查看和管理动态线程池。'}
        extra={
          <Button type="primary" size="large" onClick={() => void handleLogin()}>
            使用统一身份登录
          </Button>
        }
      />
    )
  }

  return <DtpWorkbenchPage />
}

export function App() {
  const rawBase = import.meta.env.BASE_URL || '/'
  const basename = rawBase === '/' ? '/' : rawBase.replace(/\/$/, '')

  return (
    <ConfigProvider locale={zhCN}>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path={LOGIN_CALLBACK} element={<OidcCallbackPage />} />
          <Route path={POPUP_CALLBACK} element={<OidcPopupPage />} />
          <Route path="/" element={<ProtectedWorkbench />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  )
}

export default App
