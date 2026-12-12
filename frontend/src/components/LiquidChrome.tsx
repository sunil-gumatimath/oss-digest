import { ReactNode, useEffect, useState } from 'react'
import { User } from '../api'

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
      ?.setAttribute('content', theme === 'dark' ? '#0a0b0d' : '#ffffff')
    try {
      localStorage.setItem('oss_digest_theme', theme)
    } catch {
      // ignore storage failure
    }
  }, [theme])

  const toggle = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  return { theme, toggle }
}

export function GitHubIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  )
}

export function ArrowRightIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ThemeToggleButton({
  theme,
  onToggle,
  tone = 'light',
}: {
  theme: 'light' | 'dark'
  onToggle: () => void
  tone?: 'light' | 'dark'
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
        tone === 'dark'
          ? 'border-surface-dark-border bg-surface-dark-elevated text-on-dark-soft hover:text-on-dark'
          : 'border-hairline bg-canvas text-body hover:bg-surface-strong hover:text-ink'
      }`}
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4" aria-hidden="true">
          <circle cx="8" cy="8" r="3" />
          <path
            d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4" aria-hidden="true">
          <path d="M13.2 9.8A5.5 5.5 0 016.2 2.8a5.5 5.5 0 107 7z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  )
}

export function SectionLabel({
  children,
  accentDot = false,
}: {
  children: ReactNode
  accentDot?: boolean
}) {
  return (
    <span className="cb-badge">
      {accentDot && (
        <span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-[var(--primary)]" />
      )}
      <span>{children}</span>
    </span>
  )
}

const WORKSPACE_TABS = [
  ['/repos', 'Repositories'],
  ['/digests', 'Digests'],
  ['/settings', 'Settings'],
] as const

const LANDING_LINKS = [
  ['#signals', 'Signals'],
  ['#architecture', 'Architecture'],
  ['#cadence', 'Cadence'],
] as const

export function LiquidNavbar({
  user,
  activeRoute,
  onNavigate,
  onLogout,
  theme,
  onToggleTheme,
  tone = 'light',
}: {
  user?: User | null
  activeRoute?: Route
  onNavigate?: (route: Route) => void
  onLogout?: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  tone?: 'light' | 'dark'
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const isDark = tone === 'dark'

  return (
    <>
      <a className="cb-skip-link" href="#main-content">
        Skip to main content
      </a>
      <header
        className={`z-50 border-b backdrop-blur-md ${
          isDark
            ? 'border-surface-dark-border bg-surface-dark text-on-dark'
            : 'sticky top-0 border-hairline bg-canvas/95 text-ink'
        }`}
      >
        <div className="cb-container flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-8">
            <a
              href={user ? '/repos' : '/'}
              onClick={(event) => {
                if (onNavigate) {
                  event.preventDefault()
                  onNavigate(user ? '/repos' : '/')
                }
              }}
              className="flex shrink-0 items-center gap-2.5 text-left"
            >
              <img src="/logo.svg" alt="" className="size-8 rounded-full" width="32" height="32" />
              <span className={`text-[16px] font-semibold tracking-tight sm:text-[18px] ${isDark ? 'text-on-dark' : 'text-ink'}`}>
                oss digest
              </span>
            </a>

            {user && onNavigate ? (
              <nav aria-label="Primary navigation" className="hidden h-16 items-center gap-1 md:flex">
                {WORKSPACE_TABS.map(([routePath, label]) => {
                  const isActive = activeRoute === routePath
                  return (
                    <a
                      key={routePath}
                      href={routePath}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(event) => {
                        event.preventDefault()
                        onNavigate(routePath)
                      }}
                      className={`relative inline-flex h-full items-center px-3.5 text-[14px] font-medium transition-colors ${
                        isActive ? 'font-semibold text-ink' : 'text-body hover:text-ink'
                      }`}
                    >
                      {label}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-3.5 bottom-0 h-[2px] bg-[var(--primary)]"
                        />
                      )}
                    </a>
                  )
                })}
              </nav>
            ) : (
              <nav aria-label="Landing page" className="hidden items-center gap-1 md:flex">
                {LANDING_LINKS.map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    className={`inline-flex h-10 items-center rounded-full px-3.5 text-[14px] font-medium transition-colors ${
                      isDark
                        ? 'text-on-dark-soft hover:bg-surface-dark-elevated hover:text-on-dark'
                        : 'text-ink hover:bg-surface-soft'
                    }`}
                  >
                    {label}
                  </a>
                ))}
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <ThemeToggleButton theme={theme} onToggle={onToggleTheme} tone={tone} />
            {user ? (
              <>
                <span className="hidden max-w-40 truncate items-center rounded-full bg-surface-strong px-3 py-1.5 text-[12px] font-semibold text-ink sm:inline-flex">
                  @{user.username}
                </span>
                <button type="button" onClick={onLogout} className="cb-btn-secondary">
                  Sign out
                </button>
              </>
            ) : (
              <>
                <a href="/oauth2/authorization/github" className="cb-btn-secondary hidden sm:inline-flex">
                  Sign in
                </a>
                <a href="/oauth2/authorization/github" className="cb-btn-primary !px-4 sm:!px-5">
                  <span className="hidden sm:inline">Get started</span>
                  <span className="sm:hidden">Start</span>
                </a>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((open) => !open)}
                  aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="landing-mobile-nav"
                  className={`inline-flex size-11 items-center justify-center rounded-full border md:hidden ${
                    isDark
                      ? 'border-surface-dark-border bg-surface-dark-elevated text-on-dark hover:bg-surface-dark-border'
                      : 'border-hairline bg-canvas text-ink hover:bg-surface-strong'
                  }`}
                >
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className="size-4"
                    aria-hidden="true"
                  >
                    {mobileMenuOpen ? (
                      <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                    ) : (
                      <path d="M2.5 5h11M2.5 8h11M2.5 11h11" strokeLinecap="round" />
                    )}
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>

        {user && onNavigate && (
          <nav aria-label="Workspace navigation" className="border-t border-hairline bg-canvas md:hidden">
            <div className="cb-container flex items-center justify-between gap-2 py-2">
              {WORKSPACE_TABS.map(([routePath, label]) => {
                const isActive = activeRoute === routePath
                return (
                  <a
                    key={routePath}
                    href={routePath}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => {
                      event.preventDefault()
                      onNavigate(routePath)
                    }}
                    className={`flex min-h-11 flex-1 items-center justify-center rounded-full text-center text-[13px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-surface-strong text-ink'
                        : 'text-body hover:bg-surface-strong hover:text-ink'
                    }`}
                  >
                    {label}
                  </a>
                )
              })}
            </div>
          </nav>
        )}

        {!user && (
          <div
            id="landing-mobile-nav"
            hidden={!mobileMenuOpen}
            className="border-t border-hairline bg-canvas md:hidden"
          >
            <nav aria-label="Landing page links" className="cb-container flex flex-col divide-y divide-hairline py-2">
              {LANDING_LINKS.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 py-3 text-[15px] font-medium text-ink"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
        )}
      </header>
    </>
  )
}

