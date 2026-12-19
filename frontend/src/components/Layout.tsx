import { ReactNode, useEffect, useState } from 'react'
import { User } from '../api'
import {
  GearIcon,
  GitHubIcon,
  GitPullRequestIcon,
  InboxIcon,
  IssueOpenedIcon,
  MoonIcon,
  RepoIcon,
  ShieldIcon,
  SunIcon,
  TagIcon,
  XIcon,
} from './Icons'

export type Route = '/' | '/repos' | '/digests' | '/settings' | '/auth/callback'

export function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
    }
    return 'light'
  })

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#010409' : '#ffffff')
    try {
      localStorage.setItem('oss_digest_theme', theme)
    } catch {
      // ignore storage failure
    }
  }, [theme])

  const toggle = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  return { theme, toggle }
}

export function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function formatPeriodRange(
  startValue: string,
  endValue: string,
  periodType: 'DAILY' | 'WEEKLY',
): string {
  const start = new Date(startValue)
  const end = new Date(endValue)
  if (Number.isNaN(start.getTime())) return 'Unknown period'
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
  if (periodType === 'DAILY') {
    return fmt.format(start)
  }
  if (Number.isNaN(end.getTime())) {
    return fmt.format(start)
  }
  const inclusiveEnd = new Date(Math.max(start.getTime(), end.getTime() - 1))
  const startLabel = fmt.format(start)
  const endLabel = fmt.format(inclusiveEnd)
  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function formatRelativeTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(diffSeconds)
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (abs < 60) return 'just now'
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour')
  if (abs < 2592000) return rtf.format(Math.round(diffSeconds / 86400), 'day')
  return formatDate(value)
}

export function formatStars(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`
  }
  return String(count)
}

export function EventTypeBadge({ eventType }: { eventType: string }) {
  const upper = eventType.toUpperCase()
  if (upper.includes('SECURITY') || upper.includes('CVE') || upper.includes('ADVISORY')) {
    return (
      <span className="gh-label gh-label-danger">
        <ShieldIcon className="size-3" />
        <span>Security</span>
      </span>
    )
  }
  if (upper.includes('RELEASE')) {
    return (
      <span className="gh-label gh-label-success">
        <TagIcon className="size-3" />
        <span>Release</span>
      </span>
    )
  }
  if (upper.includes('PR') || upper.includes('PULL')) {
    return (
      <span className="gh-label gh-label-done">
        <GitPullRequestIcon className="size-3" />
        <span>PR</span>
      </span>
    )
  }
  return (
    <span className="gh-label gh-label-accent">
      <IssueOpenedIcon className="size-3" />
      <span>Issue</span>
    </span>
  )
}

function ThemeToggleButton({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark'
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className="gh-btn gh-btn-sm"
    >
      {theme === 'dark' ? <SunIcon className="size-3.5" /> : <MoonIcon className="size-3.5" />}
      <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  )
}

export function NoticeBanner({
  message,
  onDismiss,
}: {
  message: string
  onDismiss?: () => void
}) {
  return (
    <div role="status" aria-live="polite" className="gh-flash gh-flash-success">
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="shrink-0 text-fg-muted hover:text-fg cursor-pointer"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  )
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string
  onDismiss?: () => void
}) {
  return (
    <div role="alert" aria-live="polite" className="gh-flash gh-flash-danger break-words">
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="shrink-0 text-danger hover:opacity-80 cursor-pointer"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  )
}

export function AttentionBanner({
  message,
  onDismiss,
}: {
  message: string
  onDismiss?: () => void
}) {
  return (
    <div role="status" aria-live="polite" className="gh-flash gh-flash-attention break-words">
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="shrink-0 text-fg-muted hover:text-fg cursor-pointer"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  )
}

function UserAvatar({ username }: { username: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-subtle text-[10px] font-semibold uppercase text-fg-muted">
        {username.slice(0, 2)}
      </span>
    )
  }
  return (
    <img
      src={`https://github.com/${encodeURIComponent(username)}.png?size=40`}
      alt=""
      width={20}
      height={20}
      onError={() => setFailed(true)}
      className="size-5 rounded-full border border-border object-cover"
    />
  )
}

export function Navbar({
  user,
  activeRoute,
  onNavigate,
  onLogout,
  theme,
  onToggleTheme,
  repoCount,
}: {
  user?: User | null
  activeRoute?: Route
  onNavigate?: (route: Route) => void
  onLogout?: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  repoCount?: number
}) {
  const workspaceTabs = [
    { route: '/repos' as Route, label: 'Repositories', icon: RepoIcon, count: repoCount },
    { route: '/digests' as Route, label: 'Digests', icon: InboxIcon },
    { route: '/settings' as Route, label: 'Settings', icon: GearIcon },
  ]

  return (
    <>
      <a className="gh-skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-header">
        <div className="gh-container flex h-14 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href={user ? '/repos' : '/'}
              onClick={(event) => {
                if (onNavigate) {
                  event.preventDefault()
                  onNavigate(user ? '/repos' : '/')
                }
              }}
              className="flex shrink-0 items-center gap-2 text-fg hover:opacity-85"
            >
              <img src="/logo.svg" alt="" className="size-6 rounded-[6px]" width="24" height="24" />
              <span className="text-[15px] font-semibold tracking-tight">RepoWatch</span>
            </a>

            {user ? (
              <div className="flex items-center gap-1.5 text-[13px] text-fg-muted min-w-0">
                <span>/</span>
                <span className="gh-mono truncate max-w-28 sm:max-w-44 font-medium text-fg">
                  @{user.username}
                </span>
              </div>
            ) : (
              <nav aria-label="Landing links" className="hidden items-center gap-5 pl-4 text-[13px] md:flex">
                <a href="#sample-digest" className="text-fg-muted hover:text-fg transition-colors">
                  Sample digest
                </a>
                <a href="#how-it-works" className="text-fg-muted hover:text-fg transition-colors">
                  How it works
                </a>
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />

            {user ? (
              <>
                <a
                  href={`https://github.com/${encodeURIComponent(user.username)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden items-center gap-1.5 rounded-[6px] border border-border bg-canvas px-2.5 py-1 text-[12px] font-medium text-fg hover:bg-hover sm:inline-flex"
                  title={`Open @${user.username} on GitHub`}
                >
                  <UserAvatar username={user.username} />
                  <span className="gh-mono max-w-32 truncate">{user.username}</span>
                </a>
                <button type="button" onClick={onLogout} className="gh-btn gh-btn-sm">
                  Sign out
                </button>
              </>
            ) : (
              <a href="/oauth2/authorization/github" className="gh-btn-primary gh-btn-sm">
                <GitHubIcon className="size-3.5" />
                <span>Sign in with GitHub</span>
              </a>
            )}
          </div>
        </div>

        {/* GitHub UnderlineNav Workspace Tabs */}
        {user && onNavigate && (
          <nav aria-label="Workspace navigation" className="bg-header">
            <div className="gh-container flex items-center gap-1 overflow-x-auto">
              {workspaceTabs.map((tab) => {
                const isActive = activeRoute === tab.route
                const Icon = tab.icon
                return (
                  <a
                    key={tab.route}
                    href={tab.route}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => {
                      event.preventDefault()
                      onNavigate(tab.route)
                    }}
                    className={`relative inline-flex shrink-0 items-center gap-2 px-3 py-2.5 text-[14px] transition-colors ${
                      isActive
                        ? 'font-semibold text-fg'
                        : 'font-normal text-fg-muted hover:text-fg'
                    }`}
                  >
                    <Icon className={`size-4 ${isActive ? 'text-fg' : 'text-fg-muted'}`} />
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span className="gh-counter">{tab.count}</span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-1 bottom-0 h-[2px] rounded-t-full bg-tab-indicator"
                      />
                    )}
                  </a>
                )
              })}
            </div>
          </nav>
        )}
      </header>
    </>
  )
}

export function WorkspaceFrame({
  user,
  activeRoute,
  onNavigate,
  onLogout,
  theme,
  onToggleTheme,
  title,
  description,
  headerActions,
  repoCount,
  children,
}: {
  user: User
  activeRoute: Route
  onNavigate: (route: Route) => void
  onLogout: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  title: string
  description: string
  headerActions?: ReactNode
  repoCount?: number
  children: ReactNode
}) {
  return (
    <div className="bg-canvas text-fg flex min-h-screen flex-1 flex-col">
      <Navbar
        user={user}
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
        repoCount={repoCount}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        <div className="border-b border-border-muted bg-canvas">
          <div className="gh-container flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <h1 className="text-[20px] font-semibold tracking-tight text-fg">{title}</h1>
              <p className="text-[13px] text-fg-muted">{description}</p>
            </div>
            {headerActions && (
              <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
            )}
          </div>
        </div>

        <div className="gh-container py-6">{children}</div>
      </main>

      <Footer user={user} onNavigate={onNavigate} />
    </div>
  )
}

export function Footer({
  user,
  onNavigate,
}: {
  user?: User | null
  onNavigate?: (route: Route) => void
}) {
  return (
    <footer className="border-t border-border-muted bg-canvas text-[12px] text-fg-muted">
      <div className="gh-container flex flex-col items-start justify-between gap-3 py-5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <img src="/logo.svg" alt="" className="size-4 rounded-[4px]" width="16" height="16" />
          <span className="font-semibold text-fg">RepoWatch</span>
          <span>·</span>
          <span>Public repositories only · Read-only GitHub OAuth</span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {user && onNavigate ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('/repos')}
                className="hover:text-accent cursor-pointer"
              >
                Repositories
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/digests')}
                className="hover:text-accent cursor-pointer"
              >
                Digests
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/settings')}
                className="hover:text-accent cursor-pointer"
              >
                Settings
              </button>
            </>
          ) : (
            <>
              <a href="#sample-digest" className="hover:text-accent">
                Sample digest
              </a>
              <a href="#how-it-works" className="hover:text-accent">
                How it works
              </a>
              <a href="/oauth2/authorization/github" className="hover:text-accent">
                Sign in with GitHub
              </a>
            </>
          )}
        </div>
      </div>
    </footer>
  )
}
