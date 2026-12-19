import { useCallback, useEffect, useRef, useState } from 'react'
import { api, clearToken, getToken, onUnauthorized, setToken, User } from './api'
import { LandingPage } from './components/LandingPage'
import { ErrorBanner, Route, useTheme } from './components/Layout'
import { DigestsPage } from './components/DigestsPage'
import { ReposPage } from './components/ReposPage'
import { SettingsPage } from './components/SettingsPage'

const pendingCodeExchanges = new Map<string, Promise<string>>()

function exchangeAuthCodeOnce(code: string): Promise<string> {
  const existing = pendingCodeExchanges.get(code)
  if (existing) return existing
  const promise = api.exchangeAuthCode(code).then(({ token }) => token)
  pendingCodeExchanges.set(code, promise)
  promise.finally(() => {
    setTimeout(() => pendingCodeExchanges.delete(code), 5000)
  })
  return promise
}

function getCurrentRoute(): Route {
  const rawPath = window.location.pathname
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath
  if (path === '/auth/callback') return '/auth/callback'
  if (path === '/repos') return '/repos'
  if (path === '/digests') return '/digests'
  if (path === '/settings') return '/settings'
  return '/'
}

function readInitialAuthError(): string | null {
  const params = new URLSearchParams(window.location.search)
  return params.get('auth_error')
    ? 'GitHub sign-in failed or was cancelled. Please try again.'
    : null
}

export default function App() {
  const [route, setRoute] = useState<Route>(getCurrentRoute)
  const [user, setUser] = useState<User | null>(null)
  const [repoCount, setRepoCount] = useState<number | undefined>(undefined)
  const [authChecked, setAuthChecked] = useState(false)
  const [authError, setAuthError] = useState<string | null>(readInitialAuthError)
  const [meError, setMeError] = useState<string | null>(null)
  const [callbackSlow, setCallbackSlow] = useState(false)
  const meInFlightRef = useRef<Promise<void> | null>(null)
  const { theme, toggle: toggleTheme } = useTheme()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('auth_error')) {
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  useEffect(() => {
    if (route !== '/auth/callback') {
      setCallbackSlow(false)
      return
    }
    const timer = window.setTimeout(() => setCallbackSlow(true), 10000)
    return () => window.clearTimeout(timer)
  }, [route])

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    return onUnauthorized(() => {
      setUser(null)
      setRepoCount(undefined)
      setMeError(null)
      setAuthChecked(true)
      setAuthError('Your session expired. Please sign in again.')
      window.history.replaceState({}, '', '/')
      setRoute('/')
    })
  }, [])

  const loadWorkspaceUser = useCallback(() => {
    const token = getToken()
    if (!token) {
      setUser(null)
      setRepoCount(undefined)
      setMeError(null)
      setAuthChecked(true)
      return Promise.resolve()
    }
    if (meInFlightRef.current) {
      return meInFlightRef.current
    }

    setMeError(null)
    const promise = api
      .me()
      .then((u) => {
        setUser(u)
        setAuthError(null)
        api
          .listSubscriptions()
          .then((subs) => setRepoCount(subs.length))
          .catch(() => {})
        if (getCurrentRoute() === '/') {
          window.history.replaceState({}, '', '/repos')
          setRoute('/repos')
        }
      })
      .catch((err: unknown) => {
        if (!getToken()) {
          setUser(null)
          setRepoCount(undefined)
          const current = getCurrentRoute()
          if (current === '/repos' || current === '/digests' || current === '/settings') {
            window.history.replaceState({}, '', '/')
            setRoute('/')
          }
        } else {
          setMeError(err instanceof Error ? err.message : 'Unable to reach RepoWatch API.')
        }
      })
      .finally(() => {
        meInFlightRef.current = null
        setAuthChecked(true)
      })
    meInFlightRef.current = promise
    return promise
  }, [])

  useEffect(() => {
    if (route !== '/auth/callback') return
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    if (!code) {
      window.history.replaceState({}, '', '/')
      setAuthError('GitHub sign-in did not return an authorization code. Please try again.')
      setAuthChecked(true)
      setRoute('/')
      return
    }

    exchangeAuthCodeOnce(code)
      .then((token) => {
        if (cancelled) return
        setToken(token)
        setAuthError(null)
        window.history.replaceState({}, '', '/repos')
        setRoute('/repos')
        return loadWorkspaceUser()
      })
      .catch(() => {
        if (cancelled) return
        clearToken()
        setUser(null)
        window.history.replaceState({}, '', '/')
        setAuthError('GitHub sign-in failed or expired. Please try again.')
        setAuthChecked(true)
        setRoute('/')
      })

    return () => {
      cancelled = true
    }
  }, [route, loadWorkspaceUser])

  useEffect(() => {
    if (route === '/auth/callback') return
    const token = getToken()
    if (!token) {
      setUser(null)
      setRepoCount(undefined)
      setAuthChecked(true)
      if (route === '/repos' || route === '/digests' || route === '/settings') {
        window.history.replaceState({}, '', '/')
        setRoute('/')
      }
      return
    }
    if (!user) {
      loadWorkspaceUser()
    } else if (route === '/') {
      window.history.replaceState({}, '', '/repos')
      setRoute('/repos')
    }
  }, [route, user, loadWorkspaceUser])

  const navigate = (next: Route) => {
    window.history.pushState({}, '', next)
    setRoute(next)
    window.scrollTo({ top: 0 })
  }

  const handleLogout = () => {
    clearToken()
    setUser(null)
    setRepoCount(undefined)
    setMeError(null)
    setAuthError(null)
    navigate('/')
  }

  if (route === '/auth/callback' || (!authChecked && getToken())) {
    return (
      <main
        id="main-content"
        className="bg-canvas min-h-screen flex flex-col items-center justify-center gap-4 px-6"
      >
        <div className="gh-box max-w-md w-full p-6 text-center space-y-2.5" role="status" aria-live="polite">
          <div className="gh-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            GitHub OAuth
          </div>
          <h1 className="text-[18px] font-semibold text-fg">Signing you in with GitHub…</h1>
          <p className="text-[13px] text-fg-muted">
            Exchanging your authorization code and loading your workspace.
          </p>
          {callbackSlow && (
            <div className="pt-2 space-y-2">
              <p className="text-[12px] text-fg-muted">
                This is taking longer than expected. The server may be unreachable.
              </p>
              <button type="button" onClick={handleLogout} className="gh-btn gh-btn-sm">
                Back to home
              </button>
            </div>
          )}
        </div>
      </main>
    )
  }

  if (!user && meError && getToken()) {
    return (
      <main
        id="main-content"
        className="bg-canvas min-h-screen flex flex-col items-center justify-center gap-4 px-6"
      >
        <div className="gh-box max-w-md w-full p-6 space-y-4">
          <div className="space-y-1">
            <div className="gh-mono text-[11px] font-semibold uppercase tracking-wider text-danger">
              Workspace unavailable
            </div>
            <h1 className="text-[16px] font-semibold text-fg">Could not load your account</h1>
          </div>
          <ErrorBanner message={meError} />
          <p className="text-[12px] text-fg-muted">
            Check your network connection or try again in a moment.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => loadWorkspaceUser()} className="gh-btn-primary">
              Retry
            </button>
            <button type="button" onClick={handleLogout} className="gh-btn">
              Sign out
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (user && route === '/repos') {
    return (
      <ReposPage
        user={user}
        repoCount={repoCount}
        onRepoCountChange={setRepoCount}
        onLogout={handleLogout}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  if (user && route === '/digests') {
    return (
      <DigestsPage
        user={user}
        repoCount={repoCount}
        onRepoCountChange={setRepoCount}
        onLogout={handleLogout}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  if (user && route === '/settings') {
    return (
      <SettingsPage
        user={user}
        repoCount={repoCount}
        onUserUpdated={(updated) => setUser((prev) => (prev ? { ...prev, ...updated } : prev))}
        onLogout={handleLogout}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  return (
    <LandingPage
      theme={theme}
      onToggleTheme={toggleTheme}
      authError={authError}
      onDismissAuthError={() => setAuthError(null)}
    />
  )
}
