import { useEffect, useState } from 'react'
import { api, clearToken, getToken, setToken, User } from './api'
import { LandingPage } from './components/LandingPage'
import { Route, useTheme } from './components/Layout'
import { DigestsPage } from './components/DigestsPage'
import { ReposPage } from './components/ReposPage'
import { SettingsPage } from './components/SettingsPage'

function getCurrentRoute(): Route {
  const path = window.location.pathname
  if (path === '/auth/callback') return '/auth/callback'
  if (path === '/repos') return '/repos'
  if (path === '/digests') return '/digests'
  if (path === '/settings') return '/settings'
  return '/'
}

export default function App() {
  const [route, setRoute] = useState<Route>(getCurrentRoute)
  const [user, setUser] = useState<User | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const { theme, toggle: toggleTheme } = useTheme()

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (route === '/auth/callback') {
      const params = new URLSearchParams(window.location.search)
      const code = params.get('code')
      window.history.replaceState({}, '', '/auth/callback')
      if (!code) {
        window.history.replaceState({}, '', '/')
        setRoute('/')
        return
      }
      api
        .exchangeAuthCode(code)
        .then(({ token }) => {
          setToken(token)
          window.history.replaceState({}, '', '/repos')
          setRoute('/repos')
        })
        .catch(() => {
          clearToken()
          window.history.replaceState({}, '', '/')
          setRoute('/')
        })
      return
    }

    const token = getToken()
    if (!token) {
      setUser(null)
      setAuthChecked(true)
      return
    }

    api
      .me()
      .then((u) => {
        setUser(u)
        if (route === '/') {
          window.history.replaceState({}, '', '/repos')
          setRoute('/repos')
        }
      })
      .catch(() => {
        if (!getToken()) {
          setUser(null)
          if (route === '/repos' || route === '/digests' || route === '/settings') {
            window.history.replaceState({}, '', '/')
            setRoute('/')
          }
        }
      })
      .finally(() => setAuthChecked(true))
  }, [route])

  const navigate = (next: Route) => {
    window.history.pushState({}, '', next)
    setRoute(next)
  }

  const handleLogout = () => {
    clearToken()
    setUser(null)
    navigate('/')
  }

  if (route === '/auth/callback' || (!authChecked && getToken())) {
    return (
      <div className="bg-canvas min-h-screen flex flex-col items-center justify-center gap-4 px-6">
        <div className="gh-box max-w-md w-full p-6 text-center space-y-2.5">
          <div className="gh-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            GitHub OAuth
          </div>
          <p className="text-[18px] font-semibold text-fg">Signing you in with GitHub…</p>
          <p className="text-[13px] text-fg-muted">
            Exchanging your authorization code and loading your workspace.
          </p>
        </div>
      </div>
    )
  }

  if (user && route === '/repos') {
    return (
      <ReposPage
        user={user}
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
        onLogout={handleLogout}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  return <LandingPage theme={theme} onToggleTheme={toggleTheme} />
}
