import { useState } from 'react'
import {
  CheckIcon,
  ExternalLinkIcon,
  GitHubIcon,
  MailIcon,
  RepoIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
  TelegramIcon,
} from './Icons'
import { EventTypeBadge, ErrorBanner, Footer, Navbar } from './Layout'

type SampleCategory = 'ALL' | 'RELEASE' | 'SECURITY' | 'PR' | 'ISSUE'

interface SampleItem {
  id: string
  repo: string
  eventType: Exclude<SampleCategory, 'ALL'>
  refLabel: string
  title: string
  summary: string
  url: string
  date: string
}

const SAMPLE_DISPATCH: SampleItem[] = [
  {
    id: 'next-16-2',
    repo: 'vercel/next.js',
    eventType: 'RELEASE',
    refLabel: 'v16.2.0',
    title: 'Next.js 16.2: Turbopack persistent cache & PPR stabilization',
    summary:
      'Reduces incremental cold rebuild latency across large monorepos and stabilizes partial prerendering route segment configs.',
    url: 'https://github.com/vercel/next.js/releases',
    date: '2 days ago',
  },
  {
    id: 'spring-cve',
    repo: 'spring-projects/spring-boot',
    eventType: 'SECURITY',
    refLabel: 'CVE-2026-2140',
    title: 'Spring Boot 3.4.3: Netty HTTP/2 codec bounded frame allocation fix',
    summary:
      'Patches unbounded frame allocation under multiplexed HTTP/2 streams. Recommended upgrade for internet-facing services.',
    url: 'https://github.com/spring-projects/spring-boot/security/advisories',
    date: '3 days ago',
  },
  {
    id: 'tw-15402',
    repo: 'tailwindlabs/tailwindcss',
    eventType: 'PR',
    refLabel: '#15402',
    title: 'Propagate @custom-variant declarations across workspace packages',
    summary:
      'Allows shared token packages in multi-package monorepos to expose custom variants without manual CSS plugin imports.',
    url: 'https://github.com/tailwindlabs/tailwindcss/pulls',
    date: '4 days ago',
  },
  {
    id: 'pg-8819',
    repo: 'postgres/postgres',
    eventType: 'ISSUE',
    refLabel: 'RFC #8819',
    title: 'Async I/O io_uring queue depth benchmarks on NVMe RAID arrays',
    summary:
      'Maintainer thread converging on default ring buffer limits for sequential scan workloads (128 comments, 47 reactions).',
    url: 'https://github.com/postgres/postgres',
    date: '5 days ago',
  },
  {
    id: 'vite-6-1',
    repo: 'vitejs/vite',
    eventType: 'RELEASE',
    refLabel: 'v6.1.0',
    title: 'Vite 6.1: Environment API stabilization & CSS entry HMR improvements',
    summary:
      'Finalizes client/SSR environment module graph hooks and cuts unnecessary full-page reloads when editing CSS modules.',
    url: 'https://github.com/vitejs/vite/releases',
    date: '6 days ago',
  },
  {
    id: 'openssl-ghsa',
    repo: 'openssl/openssl',
    eventType: 'SECURITY',
    refLabel: 'GHSA-9x2m',
    title: 'OpenSSL 3.4.1: TLS 1.3 session ticket key rotation hardening',
    summary:
      'Tightens ticket rotation lifetimes on long-running edge proxies with zero breaking ABI changes.',
    url: 'https://github.com/openssl/openssl/security/advisories',
    date: '1 week ago',
  },
]

const SAMPLE_WATCHLIST = [
  {
    repo: 'vercel/next.js',
    tags: ['Releases', 'PRs', 'Security'],
    topic: 'turbopack, breaking',
    synced: 'Synced 4m ago',
  },
  {
    repo: 'spring-projects/spring-boot',
    tags: ['Releases', 'Security'],
    topic: 'CVE, virtual threads',
    synced: 'Synced 4m ago',
  },
  {
    repo: 'tailwindlabs/tailwindcss',
    tags: ['Releases', 'PRs'],
    topic: null,
    synced: 'Synced 6m ago',
  },
]

const FILTER_TABS: { id: SampleCategory; label: string }[] = [
  { id: 'ALL', label: 'All highlights' },
  { id: 'RELEASE', label: 'Releases' },
  { id: 'SECURITY', label: 'Security' },
  { id: 'PR', label: 'Pull Requests' },
  { id: 'ISSUE', label: 'Issues' },
]

export function LandingPage({
  theme,
  onToggleTheme,
  authError,
  onDismissAuthError,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  authError?: string | null
  onDismissAuthError?: () => void
}) {
  const [category, setCategory] = useState<SampleCategory>('ALL')
  const [search, setSearch] = useState('')

  const counts: Record<SampleCategory, number> = {
    ALL: SAMPLE_DISPATCH.length,
    RELEASE: SAMPLE_DISPATCH.filter((i) => i.eventType === 'RELEASE').length,
    SECURITY: SAMPLE_DISPATCH.filter((i) => i.eventType === 'SECURITY').length,
    PR: SAMPLE_DISPATCH.filter((i) => i.eventType === 'PR').length,
    ISSUE: SAMPLE_DISPATCH.filter((i) => i.eventType === 'ISSUE').length,
  }

  const filteredItems = SAMPLE_DISPATCH.filter((item) => {
    const matchesCategory = category === 'ALL' || item.eventType === category
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      item.repo.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.refLabel.toLowerCase().includes(q)
    return matchesCategory && matchesSearch
  })

  return (
    <div className="bg-canvas text-fg flex min-h-screen flex-1 flex-col">
      <Navbar theme={theme} onToggleTheme={onToggleTheme} />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {authError && (
          <div className="gh-container pt-4">
            <ErrorBanner message={authError} onDismiss={onDismissAuthError} />
          </div>
        )}
        {/* Focused Product Hero */}
        <section className="border-b border-border-muted bg-subtle/60 py-12 sm:py-16">
          <div className="gh-container">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-canvas px-3 py-1 text-[12px] font-medium text-fg-muted">
                  <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                  <span>Public GitHub Repositories · Noise-Filtered Briefings</span>
                </div>

                <h1 className="text-[32px] font-bold leading-[1.15] tracking-tight text-fg sm:text-[40px]">
                  Track open-source releases without GitHub notification fatigue.
                </h1>

                <p className="max-w-xl text-[16px] leading-[1.6] text-fg-muted">
                  Follow public repositories by <code className="gh-mono rounded border border-border bg-canvas px-1.5 py-0.5 text-[13px] text-fg">owner/name</code> or import your GitHub Stars. RepoWatch strips Dependabot and CI chatter, applies optional topic filters, and delivers daily or weekly briefings.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a href="/oauth2/authorization/github" className="gh-btn-primary gh-btn-lg">
                    <GitHubIcon className="size-4" />
                    <span>Continue with GitHub</span>
                  </a>
                  <a href="#sample-digest" className="gh-btn gh-btn-lg">
                    <span>Inspect sample digest</span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-[12px] text-fg-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-3.5 text-success" />
                    Read-only OAuth (<code className="gh-mono">read:user, user:email</code>)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-3.5 text-success" />
                    Resend Email &amp; Telegram Bot
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-3.5 text-success" />
                    1-click Pause / Unsubscribe
                  </span>
                </div>
              </div>

              {/* Watchlist Preview Box */}
              <div className="lg:col-span-5">
                <div className="gh-box overflow-hidden shadow-sm">
                  <div className="gh-box-header flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                      <RepoIcon className="size-4 text-fg-muted" />
                      <span>Followed Repositories</span>
                      <span className="gh-counter">3</span>
                    </div>
                    <span className="gh-label gh-label-success">Weekly · Mon 08:00</span>
                  </div>

                  <ul className="divide-y divide-border-muted">
                    {SAMPLE_WATCHLIST.map((row) => (
                      <li key={row.repo} className="space-y-2 px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="gh-mono text-[13px] font-semibold text-accent">
                            {row.repo}
                          </span>
                          <span className="text-[11px] text-fg-muted">{row.synced}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-[4px] border border-border bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-fg"
                            >
                              ✓ {tag}
                            </span>
                          ))}
                          {row.topic && (
                            <span className="gh-label gh-label-accent">
                              topic: {row.topic}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center justify-between border-t border-border-muted bg-subtle px-4 py-2.5 text-[12px] text-fg-muted">
                    <span>Bot PRs &amp; CI commits excluded</span>
                    <span className="gh-mono text-fg">14 events → 3 highlights</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Interactive Sample Digest */}
        <section id="sample-digest" className="py-12 sm:py-14">
          <div className="gh-container space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-[22px] font-semibold tracking-tight text-fg">
                  Sample Weekly Dispatch
                </h2>
                <p className="text-[13px] text-fg-muted">
                  Interactive preview of a batched Monday digest across six public repositories.
                </p>
              </div>
              <span className="gh-mono text-[12px] text-fg-muted">
                Window: Dec 07 – Dec 14 · Max 5 highlights / repo
              </span>
            </div>

            <div className="gh-box overflow-hidden">
              {/* GitHub Box Toolbar Header */}
              <div className="gh-box-header flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div
                  className="flex flex-wrap items-center gap-1"
                  role="group"
                  aria-label="Filter sample highlights"
                >
                  {FILTER_TABS.map((tab) => {
                    const active = category === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-canvas font-semibold text-fg border border-border shadow-xs'
                            : 'text-fg-muted hover:text-fg hover:bg-hover border border-transparent'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="gh-counter">{counts[tab.id]}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="relative w-full md:w-64">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                  <input
                    id="sample-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter repos or releases..."
                    aria-label="Filter sample highlights"
                    className="gh-input !pl-8 !text-[13px]"
                  />
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="p-10 text-center text-[13px] text-fg-muted">
                  No sample highlights match <span className="gh-mono text-fg">&ldquo;{search}&rdquo;</span>.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setCategory('ALL')
                    }}
                    className="font-medium text-accent hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-border-muted">
                  {filteredItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-subtle/70 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <EventTypeBadge eventType={item.eventType} />
                          <span className="gh-mono text-[12px] font-semibold text-fg">
                            {item.repo}
                          </span>
                          <span className="gh-mono rounded border border-border bg-subtle px-1.5 py-0.5 text-[11px] text-fg-muted">
                            {item.refLabel}
                          </span>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent hover:underline"
                        >
                          <span>{item.title}</span>
                          <ExternalLinkIcon className="size-3 shrink-0 text-fg-subtle" />
                        </a>
                        <p className="text-[13px] leading-relaxed text-fg-muted">
                          {item.summary}
                        </p>
                      </div>

                      <span className="shrink-0 text-[12px] text-fg-subtle sm:pt-1">
                        {item.date}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Compact How It Works Strip */}
        <section id="how-it-works" className="border-t border-border-muted bg-subtle/40 py-12">
          <div className="gh-container space-y-6">
            <div className="space-y-1">
              <h2 className="text-[20px] font-semibold tracking-tight text-fg">
                Built like a developer inbox, not a newsletter feed
              </h2>
              <p className="text-[13px] text-fg-muted">
                Shared polling, deterministic signal filtering, and fast delivery controls.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="gh-box p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-fg">
                  <StarIcon className="size-4 text-attention" />
                  <span>1. Follow repos or import Stars</span>
                </div>
                <p className="text-[13px] leading-relaxed text-fg-muted">
                  Add any public <code className="gh-mono text-fg">owner/repo</code> or one-click import from your GitHub Stars. Toggle Releases, PRs, Issues, or Security per repository.
                </p>
              </div>

              <div className="gh-box p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-fg">
                  <SlidersIcon className="size-4 text-accent" />
                  <span>2. Pre-LLM noise &amp; topic filters</span>
                </div>
                <p className="text-[13px] leading-relaxed text-fg-muted">
                  Drops <code className="gh-mono text-fg">dependabot</code>, <code className="gh-mono text-fg">renovate</code>, and routine CI commits before summarization. Add natural-language topic filters per repo.
                </p>
              </div>

              <div className="gh-box p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-fg">
                  <div className="flex items-center gap-1 text-success">
                    <MailIcon className="size-4" />
                    <TelegramIcon className="size-3.5" />
                  </div>
                  <span>3. Scheduled Email &amp; Telegram</span>
                </div>
                <p className="text-[13px] leading-relaxed text-fg-muted">
                  One batched digest at your preferred hour and IANA timezone. Empty periods are skipped automatically, and every message has 1-click pause links.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
