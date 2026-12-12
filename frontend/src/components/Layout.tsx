import { ReactNode, useEffect, useState } from 'react'
import { User } from '../api'
import { ChevronDownIcon, GitHubIcon } from './Icons'

export type Route = '/' | '/repos' | '/digests' | '/settings' | '/auth/callback'
export type PersonaSegment = 'personal' | 'teams' | 'maintainers'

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
      ?.setAttribute('content', theme === 'dark' ? '#0b1320' : '#ffffff')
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

export function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

export function repoMonogram(fullName: string): string {
  const parts = fullName.split('/')
  const name = parts[1] || parts[0] || 'OS'
  return name.slice(0, 2).toUpperCase()
}

export function ThemeToggleButton({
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
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 text-[12px] font-semibold text-charcoal transition-colors hover:text-primary cursor-pointer"
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5" aria-hidden="true">
          <circle cx="8" cy="8" r="3" />
          <path
            d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5" aria-hidden="true">
          <path d="M13.2 9.8A5.5 5.5 0 016.2 2.8a5.5 5.5 0 107 7z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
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
    <span className="ch-eyebrow inline-flex items-center gap-2 text-primary">
      {accentDot && <span aria-hidden="true" className="inline-block size-1.5 bg-primary" />}
      <span>{children}</span>
    </span>
  )
}

export function NoticeBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="ch-card border-l-4 border-l-open-green px-4 py-3 text-[14px] font-semibold text-ink"
    >
      {message}
    </div>
  )
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className="ch-card border-l-4 border-l-alert break-words px-4 py-3 text-[14px] font-semibold text-alert"
    >
      {message}
    </div>
  )
}

const WORKSPACE_TABS = [
  ['/repos', 'Repositories'],
  ['/digests', 'Digests'],
  ['/settings', 'Schedule & Channels'],
] as const

const LANDING_LINKS = [
  ['#categories', 'Coverage'],
  ['#cadence', 'Digest Plans'],
  ['#preview', 'Briefing Preview'],
  ['#how-it-works', 'How It Works'],
] as const

const PERSONA_TABS: { id: PersonaSegment; label: string }[] = [
  { id: 'personal', label: 'Personal' },
  { id: 'teams', label: 'Engineering Teams' },
  { id: 'maintainers', label: 'Maintainers' },
]

export function Navbar({
  user,
  activeRoute,
  onNavigate,
  onLogout,
  theme,
  onToggleTheme,
  persona = 'personal',
  onPersonaChange,
}: {
  user?: User | null
  activeRoute?: Route
  onNavigate?: (route: Route) => void
  onLogout?: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  persona?: PersonaSegment
  onPersonaChange?: (segment: PersonaSegment) => void
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <>
      <a className="ch-skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="sticky top-0 z-50 border-b border-hairline bg-canvas text-ink">
        {/* Top Persona & Utility Strip (Public landing only) */}
        {!user && (
          <div className="border-b border-hairline-soft bg-canvas">
            <div className="ch-container flex min-h-9 items-center justify-between gap-4 text-[13px]">
              <div className="flex items-center gap-1 overflow-x-auto" role="group" aria-label="Audience segments">
                {PERSONA_TABS.map((tab) => {
                  const isSelected = persona === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onPersonaChange?.(tab.id)}
                      className={`relative whitespace-nowrap px-3 py-2 text-[13px] transition-colors cursor-pointer ${
                        isSelected
                          ? 'font-semibold text-primary'
                          : 'font-normal text-ink hover:text-primary'
                      }`}
                    >
                      {tab.label}
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-primary"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <div className="hidden items-center gap-4 text-[12px] text-charcoal lg:flex">
                  <a href="#how-it-works" className="hover:text-primary">
                    Architecture
                  </a>
                  <a href="#faq" className="hover:text-primary">
                    Help &amp; FAQ
                  </a>
                </div>
                <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
              </div>
            </div>
          </div>
        )}

        {/* Main 56px Chase Nav Bar */}
        <div className="ch-container flex h-14 items-center justify-between gap-4">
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
              <img src="/logo.svg" alt="" className="size-7" width="28" height="28" />
              <span className="text-[18px] font-bold tracking-tight text-primary">
                OSS DIGEST
              </span>
            </a>

            {user && onNavigate ? (
              <nav aria-label="Primary workspace navigation" className="hidden h-14 items-center gap-1 md:flex">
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
                      className={`relative inline-flex h-full items-center px-3.5 text-[14px] transition-colors ${
                        isActive
                          ? 'font-semibold text-primary'
                          : 'font-normal text-ink hover:text-primary'
                      }`}
                    >
                      {label}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-3.5 bottom-0 h-[2px] bg-primary"
                        />
                      )}
                    </a>
                  )
                })}
              </nav>
            ) : (
              <nav aria-label="Landing page" className="hidden h-14 items-center gap-1 md:flex">
                {LANDING_LINKS.map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    className="inline-flex h-full items-center px-3 text-[14px] font-normal text-ink transition-colors hover:text-primary"
                  >
                    {label}
                  </a>
                ))}
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {user ? (
              <>
                <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
                <span className="hidden max-w-44 truncate rounded-[4px] border border-hairline bg-canvas px-3 py-1 text-[13px] font-semibold text-ink sm:inline-flex">
                  @{user.username}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="ch-btn-secondary !min-h-9 !px-3.5 !text-[14px]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <a
                  href="/oauth2/authorization/github"
                  className="ch-btn-primary !min-h-9 !px-4 !text-[14px]"
                >
                  <GitHubIcon className="size-4" />
                  <span>Sign in</span>
                </a>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((open) => !open)}
                  aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="landing-mobile-nav"
                  className="inline-flex size-10 items-center justify-center rounded-[4px] border border-hairline bg-canvas text-ink hover:border-primary md:hidden cursor-pointer"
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

        {/* Workspace mobile tabs */}
        {user && onNavigate && (
          <nav aria-label="Workspace mobile navigation" className="border-t border-hairline-soft bg-canvas md:hidden">
            <div className="ch-container flex items-center justify-between gap-2">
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
                    className={`relative flex min-h-11 flex-1 items-center justify-center text-center text-[13px] transition-colors ${
                      isActive ? 'font-semibold text-primary' : 'text-ink hover:text-primary'
                    }`}
                  >
                    {label}
                    {isActive && (
                      <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-[2px] bg-primary" />
                    )}
                  </a>
                )
              })}
            </div>
          </nav>
        )}

        {/* Landing mobile nav */}
        {!user && (
          <div
            id="landing-mobile-nav"
            hidden={!mobileMenuOpen}
            className="border-t border-hairline bg-canvas md:hidden"
          >
            <nav aria-label="Landing page links" className="ch-container flex flex-col divide-y divide-hairline-soft py-2">
              {LANDING_LINKS.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 py-3 text-[15px] font-semibold text-primary"
                >
                  {label}
                </a>
              ))}
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 py-3 text-[15px] font-semibold text-primary"
              >
                Help &amp; FAQ
              </a>
              <a
                href="/oauth2/authorization/github"
                className="min-h-11 py-3 text-[15px] font-semibold text-open-green"
              >
                Open free account
              </a>
            </nav>
          </div>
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
  eyebrow,
  title,
  subtitle,
  headerActions,
  children,
}: {
  user: User
  activeRoute: Route
  onNavigate: (route: Route) => void
  onLogout: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  eyebrow: string
  title: string
  subtitle: string
  headerActions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <Navbar
        user={user}
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 bg-canvas">
        {/* Compact Full-Bleed Chase Blue Account Header Strip */}
        <section className="bg-primary text-white py-6 sm:py-7">
          <div className="ch-container flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1">
              <div className="ch-eyebrow text-white/90">{eyebrow}</div>
              <h1 className="ch-heading-1 text-white sm:text-[32px]">{title}</h1>
              <p className="max-w-2xl text-[14px] leading-relaxed text-white/90">{subtitle}</p>
            </div>
            {headerActions && (
              <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end">
                {headerActions}
              </div>
            )}
          </div>
        </section>

        <div className="ch-container py-6 sm:py-8">{children}</div>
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
  const [openColumn, setOpenColumn] = useState<string | null>(null)

  const columns = [
    {
      id: 'signals',
      title: 'Signal Categories',
      links: [
        { label: 'Tagged Releases & Semver', href: user ? '/repos' : '#preview', route: '/repos' as Route },
        { label: 'High-Impact Pull Requests', href: user ? '/repos' : '#preview', route: '/repos' as Route },
        { label: 'RFCs & Maintainer Issues', href: user ? '/repos' : '#preview', route: '/repos' as Route },
        { label: 'GHSA & CVE Advisories', href: user ? '/repos' : '#preview', route: '/repos' as Route },
      ],
    },
    {
      id: 'delivery',
      title: 'Delivery & Cadence',
      links: [
        { label: 'Daily Digest Briefings', href: user ? '/digests' : '#cadence', route: '/digests' as Route },
        { label: 'Weekly Monday Summary', href: user ? '/digests' : '#cadence', route: '/digests' as Route },
        { label: 'Resend Email Delivery', href: user ? '/settings' : '#cadence', route: '/settings' as Route },
        { label: 'Telegram Bot Alerts', href: user ? '/settings' : '#cadence', route: '/settings' as Route },
      ],
    },
    {
      id: 'workspace',
      title: 'Workspace Tools',
      links: [
        { label: 'Followed Repositories', href: user ? '/repos' : '/oauth2/authorization/github', route: '/repos' as Route },
        { label: 'GitHub Stars Importer', href: user ? '/repos' : '/oauth2/authorization/github', route: '/repos' as Route },
        { label: 'AI Topic Filters', href: user ? '/repos' : '/oauth2/authorization/github', route: '/repos' as Route },
        { label: 'On-Demand Dispatch', href: user ? '/digests' : '/oauth2/authorization/github', route: '/digests' as Route },
      ],
    },
  ]

  return (
    <footer className="border-t border-hairline bg-canvas text-ink">
      {/* Regulator-style Disclosure Block */}
      <div className="ch-disclosure-block">
        <div className="ch-container space-y-2 ch-disclosure">
          <p className="font-bold text-ink-true uppercase tracking-wide">
            PUBLIC REPOSITORY COVERAGE · READ-ONLY GITHUB OAUTH · NO PRIVATE CODE INGESTION
          </p>
          <p>
            OSS Digest indexes publicly accessible GitHub release tags, pull requests, issues, and
            security advisories. Automated bot dependency bumps and CI formatting commits are filtered
            before digest generation. Delivery cadence honors your configured IANA timezone and
            preferred hour;{' '}
            <a
              href="/oauth2/authorization/github"
              className="text-link-deep underline underline-offset-2"
            >
              GitHub OAuth permissions
            </a>{' '}
            can be revoked at any time from your GitHub account settings.
          </p>
        </div>
      </div>

      {/* Multi-column Chase Footer Band */}
      <div className="ch-container py-10 md:py-14">
        <div className="grid grid-cols-1 gap-0 md:grid-cols-2 md:gap-8 lg:grid-cols-4">
          {columns.map((col) => {
            const isOpen = openColumn === col.id
            return (
              <div key={col.id} className="border-b border-hairline py-3 space-y-3 md:border-none md:py-0">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenColumn(isOpen ? null : col.id)}
                  className="ch-heading-5 flex w-full items-center justify-between text-left text-ink md:hidden cursor-pointer"
                >
                  <span>{col.title}</span>
                  <ChevronDownIcon className={`size-4 text-primary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <h3 className="ch-heading-5 hidden text-ink md:block">{col.title}</h3>
                <ul className={`${isOpen ? 'block' : 'hidden'} space-y-2 text-[14px] md:block`}>
                  {col.links.map((item) => (
                    <li key={item.label}>
                      <a
                        href={item.href}
                        onClick={(e) => {
                          if (user && onNavigate) {
                            e.preventDefault()
                            onNavigate(item.route)
                          }
                        }}
                        className="text-link-deep hover:underline"
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}

          <div className="pt-6 space-y-3 md:pt-0">
            <h3 className="ch-heading-5 text-ink">Trust &amp; Architecture</h3>
            <div className="ch-fdic-badge">Open Source · Read-Only OAuth</div>
            <p className="ch-disclosure text-mute">
              Shared repository polling eliminates duplicate API traffic across subscribers and
              automatically backs off under GitHub rate limits.
            </p>
          </div>
        </div>
      </div>

      {/* Navy Bottom Disclaimer Band */}
      <div className="bg-navy text-white">
        <div className="ch-container flex flex-col items-start justify-between gap-3 py-5 text-[12px] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="" className="size-5" width="20" height="20" />
            <span className="font-semibold tracking-wide">OSS DIGEST</span>
            <span className="text-white/75">· Structured release intelligence for open source teams</span>
          </div>
          <div className="text-white/80">
            Public GitHub repositories · Email &amp; Telegram delivery
          </div>
        </div>
      </div>
    </footer>
  )
}
