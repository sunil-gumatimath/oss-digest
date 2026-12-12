import { useState } from 'react'
import {
  ArrowRightIcon,
  ChevronDownIcon,
  GitHubIcon,
  LiquidNavbar,
  PersonaSegment,
  SectionLabel,
  SiteFooter,
} from './LiquidChrome'

const SAMPLE_SIGNALS = [
  {
    monogram: 'NX',
    repo: 'vercel/next.js',
    category: 'Release',
    title: 'Next.js 16.2: Turbopack persistent caching & partial prerendering',
    metric: 'v16.2.0',
    status: 'RELEASE',
    statusTone: 'up' as const,
    date: 'Dec 11',
  },
  {
    monogram: 'SB',
    repo: 'spring-projects/spring-boot',
    category: 'Security',
    title: 'Spring Boot 3.4.3: Netty HTTP/2 codec memory patch & virtual thread metrics',
    metric: 'CVE-2026',
    status: 'ADVISORY',
    statusTone: 'down' as const,
    date: 'Dec 10',
  },
  {
    monogram: 'TW',
    repo: 'tailwindlabs/tailwindcss',
    category: 'Pull Request',
    title: '#15402: Zero-config CSS custom variant propagation across workspaces',
    metric: '+42 PRs',
    status: 'MERGED',
    statusTone: 'up' as const,
    date: 'Dec 09',
  },
  {
    monogram: 'PG',
    repo: 'postgres/postgres',
    category: 'RFC Issue',
    title: 'RFC #8819: Async I/O ring buffer benchmarks on NVMe RAID arrays',
    metric: '128 replies',
    status: 'HIGH SIGNAL',
    statusTone: 'info' as const,
    date: 'Dec 07',
  },
  {
    monogram: 'VT',
    repo: 'vitejs/vite',
    category: 'Release',
    title: 'Vite 6.1: Environment API stabilization & faster cold module resolution',
    metric: 'v6.1.0',
    status: 'RELEASE',
    statusTone: 'up' as const,
    date: 'Dec 05',
  },
  {
    monogram: 'OS',
    repo: 'openssl/openssl',
    category: 'Security',
    title: 'OpenSSL 3.4.1: TLS session ticket rotation hardening advisory',
    metric: 'GHSA-9x2',
    status: 'ADVISORY',
    statusTone: 'down' as const,
    date: 'Dec 03',
  },
]

const PERSONA_HERO: Record<
  PersonaSegment,
  { eyebrow: string; title: string; subtitle: string; statNote: string }
> = {
  personal: {
    eyebrow: 'Personal Digest',
    title: 'Quiet clarity for every release.',
    subtitle:
      'Follow the public GitHub repositories you rely on and receive concise, scheduled summaries of releases, pull requests, and security advisories.',
    statNote: 'Ideal for individual developers tracking core frameworks and tools.',
  },
  teams: {
    eyebrow: 'Engineering Teams',
    title: 'Keep every dependency upgrade predictable.',
    subtitle:
      'Consolidate breaking changes, CVE patches, and framework releases across your stack into one Monday briefing delivered to email or Telegram.',
    statNote: 'Built for platform teams monitoring upstream libraries.',
  },
  maintainers: {
    eyebrow: 'Open Source Maintainers',
    title: 'Track ecosystem shifts without notification fatigue.',
    subtitle:
      'Filter out Dependabot and CI noise automatically, apply per-repo AI topic filters, and follow peer repositories on your own schedule.',
    statNote: 'Designed for maintainers watching adjacent ecosystems.',
  },
}

type CategoryTile = {
  id: string
  label: string
  icon: string
  href: string
  filter?: string
}

const CATEGORY_TILES: CategoryTile[] = [
  { id: 'Release', label: 'Releases', icon: 'tag', href: '#signals', filter: 'Release' },
  { id: 'Pull Request', label: 'Pull requests', icon: 'pr', href: '#signals', filter: 'Pull Request' },
  { id: 'RFC Issue', label: 'Issues & RFCs', icon: 'issue', href: '#signals', filter: 'RFC Issue' },
  { id: 'Security', label: 'Security CVEs', icon: 'shield', href: '#signals', filter: 'Security' },
  { id: 'email', label: 'Email briefings', icon: 'mail', href: '#cadence' },
  { id: 'telegram', label: 'Telegram bot', icon: 'chat', href: '#cadence' },
  { id: 'stars', label: 'GitHub stars', icon: 'star', href: '#how-it-works' },
  { id: 'filters', label: 'Topic filters', icon: 'filter', href: '#how-it-works' },
]

const DIGEST_PLANS = [
  {
    id: 'daily',
    eyebrow: 'Daily Coverage',
    title: 'Daily Briefing',
    featured: false,
    cadence: 'Delivered daily · Any hour (0–23)',
    summary: 'For fast-moving dependencies, active migrations, and security-sensitive stacks.',
    bullets: [
      'Delivered every day in your IANA timezone',
      'Immediate inclusion of GHSA & CVE advisories',
      'Per-repo toggles for Releases, PRs, Issues, Security',
    ],
  },
  {
    id: 'weekly',
    eyebrow: 'Recommended · Most Popular',
    title: 'Weekly Monday Digest',
    featured: true,
    cadence: 'Delivered Mondays · 90-second read',
    summary: 'Distill a full week of upstream movement into one calm, structured briefing.',
    bullets: [
      'Consolidated weekly recap across all followed repos',
      'Automated Dependabot & CI chore suppression',
      'One-click GitHub Stars import & on-demand sync',
    ],
  },
  {
    id: 'security',
    eyebrow: 'Focused Watch',
    title: 'Security & Release Watch',
    featured: false,
    cadence: 'Custom topic & category filtering',
    summary: 'Keep noisy issue traffic quiet while surfacing tagged releases and critical fixes.',
    bullets: [
      'Toggle off PRs and Issues per repository',
      'Optional AI topic filter (e.g. "breaking changes")',
      'Dual-channel Resend Email + Telegram delivery',
    ],
  },
]

const ARCHITECTURE_PILLARS = [
  {
    step: '01',
    title: 'Shared repository ingestion',
    description:
      'Public GitHub repositories are polled once and shared across all subscribers—eliminating redundant API calls and respecting rate limits.',
  },
  {
    step: '02',
    title: 'Automated noise suppression',
    description:
      'Dependabot bumps, CI formatting commits, and routine bot chatter are stripped out before summarization ever runs.',
  },
  {
    step: '03',
    title: 'Scheduled dual-channel delivery',
    description:
      'Receive crisp daily or weekly briefings at your preferred hour and IANA timezone via Resend email or Telegram.',
  },
]

const FAQ_ITEMS = [
  {
    q: 'What GitHub permissions does OSS Digest request?',
    a: 'OSS Digest uses standard GitHub OAuth to identify your account and optionally list your public starred repositories for one-click import. It only indexes public repositories and never requests write access to your code.',
  },
  {
    q: 'How does automated noise suppression work?',
    a: 'Before any digest is summarized, routine dependency-bump PRs, automated bot comments, and CI formatting commits are filtered out. You can also set per-repository toggles and an optional AI topic filter.',
  },
  {
    q: 'Can I receive digests via both Email and Telegram?',
    a: 'Yes. In Settings you can configure a delivery email address (powered by Resend), link your Telegram account via a one-time /start verification token, or use both channels together.',
  },
  {
    q: 'Can I generate a digest on demand without waiting for my scheduled hour?',
    a: 'Yes. Inside the workspace you can trigger a manual repository sync on the Repositories page and generate a Daily or Weekly digest immediately from the Digests page.',
  },
]

function CategoryIcon({ kind }: { kind: string }) {
  const cls = 'size-8 text-primary'
  switch (kind) {
    case 'tag':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="7" r="1.5" fill="currentColor" />
        </svg>
      )
    case 'pr':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M13 6h3a2 2 0 012 2v7M6 9v12" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'issue':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      )
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'mail':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'chat':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'star':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={cls} aria-hidden="true">
          <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
  }
}

export function LandingPage({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const [persona, setPersona] = useState<PersonaSegment>('personal')
  const [signalFilter, setSignalFilter] = useState<string>('ALL')
  const [quickRepo, setQuickRepo] = useState('')
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const heroCopy = PERSONA_HERO[persona]

  const filteredSignals = SAMPLE_SIGNALS.filter((item) => {
    const byCategory = signalFilter === 'ALL' || item.category === signalFilter
    const q = quickRepo.trim().toLowerCase()
    const bySearch =
      !q || item.repo.toLowerCase().includes(q) || item.title.toLowerCase().includes(q)
    return byCategory && bySearch
  })

  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <LiquidNavbar
        theme={theme}
        onToggleTheme={onToggleTheme}
        persona={persona}
        onPersonaChange={setPersona}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* 1. Signature Full-Bleed Chase Blue Hero Band + White Sign-In Card */}
        <section className="bg-primary text-white py-12 sm:py-16">
          <div className="ch-container">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-6">
                <div className="ch-eyebrow text-white/90">{heroCopy.eyebrow}</div>
                <h1 className="ch-display-xl text-white">{heroCopy.title}</h1>
                <p className="max-w-xl text-[18px] leading-[1.5] text-white/95">
                  {heroCopy.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a href="/oauth2/authorization/github" className="ch-btn-open-green">
                    <GitHubIcon className="size-4" />
                    <span>Open free account</span>
                  </a>
                  <a href="#signals" className="ch-btn-on-blue-outline">
                    <span>Explore sample feed</span>
                    <ArrowRightIcon className="size-4" />
                  </a>
                </div>

                <p className="text-[13px] text-white/85">{heroCopy.statNote}</p>
              </div>

              {/* Chase-style Sign-In / Quick-Access White Card */}
              <div className="lg:col-span-5">
                <div className="ch-signin-card p-6 sm:p-8 space-y-5">
                  <div className="space-y-1 border-b border-hairline-soft pb-4">
                    <h2 className="ch-heading-3 text-ink">Welcome</h2>
                    <p className="text-[14px] text-mute">
                      Sign in with GitHub to manage your followed repositories and digest schedule.
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    <a href="/oauth2/authorization/github" className="ch-btn-primary w-full">
                      <GitHubIcon className="size-4" />
                      <span>Sign in with GitHub</span>
                    </a>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                      <a href="#signals" className="text-link hover:underline">
                        Preview sample feed ›
                      </a>
                      <a href="/oauth2/authorization/github" className="text-link hover:underline">
                        Not enrolled? Start free ›
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Category Tiles Grid ("Choose what's right for your stack") */}
        <section id="categories" className="bg-canvas py-14 border-b border-hairline-soft">
          <div className="ch-container space-y-8">
            <div className="text-center space-y-2">
              <SectionLabel>Signal Coverage</SectionLabel>
              <h2 className="ch-heading-2 text-ink">Choose what&apos;s right for your stack</h2>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {CATEGORY_TILES.map((tile) => {
                const isSelected = tile.filter !== undefined && signalFilter === tile.filter
                return (
                  <a
                    key={tile.id}
                    href={tile.href}
                    onClick={() => {
                      if (tile.filter) setSignalFilter(tile.filter)
                    }}
                    className={`flex flex-col items-center justify-start gap-2.5 p-4 text-center transition-colors ${
                      isSelected ? 'bg-primary-tint/20' : 'hover:bg-primary-tint/10'
                    }`}
                  >
                    <div className="flex size-12 items-center justify-center">
                      <CategoryIcon kind={tile.icon} />
                    </div>
                    <span className="text-[14px] font-semibold text-primary leading-snug">
                      {tile.label}
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        </section>

        {/* 3. Product Cards Row ("Choose your digest cadence") */}
        <section id="cadence" className="bg-canvas py-16">
          <div className="ch-container space-y-10">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="space-y-2">
                <SectionLabel accentDot>Digest Plans</SectionLabel>
                <h2 className="ch-heading-2 text-ink">
                  Three ways to keep your repositories in focus
                </h2>
              </div>
              <p className="max-w-md text-[14px] text-mute">
                Every account includes unlimited public repository subscriptions, bot filtering, and
                both Email and Telegram delivery at no cost.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {DIGEST_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`${
                    plan.featured ? 'ch-card-featured' : 'ch-card-elevated'
                  } p-6 flex flex-col justify-between gap-6`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="ch-eyebrow text-mute">{plan.eyebrow}</div>
                      <h3 className="ch-heading-4 text-primary">{plan.title}</h3>
                    </div>

                    <p className="text-[14px] leading-relaxed text-slate">{plan.summary}</p>

                    <ul className="space-y-2 border-t border-hairline-soft pt-4 text-[14px] text-ink">
                      {plan.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <span className="font-bold text-open-green" aria-hidden="true">
                            ✓
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3 border-t border-hairline-soft pt-4">
                    <div className="text-[13px] font-semibold text-charcoal">{plan.cadence}</div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <a href="/oauth2/authorization/github" className="ch-btn-primary flex-1">
                        Open now
                      </a>
                      <a href="#signals" className="ch-btn-secondary flex-1">
                        View sample
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Rewards-Style Stats + Hairline Data Table ("Sample Live Signal Feed") */}
        <section id="signals" className="bg-canvas py-16 border-y border-hairline">
          <div className="ch-container space-y-10">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="ch-card p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">Zero</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Dependabot &amp; CI chore clutter
                </div>
              </div>
              <div className="ch-card p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">2 Channels</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Resend Email &amp; Telegram Bot
                </div>
              </div>
              <div className="ch-card p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">1 Shared Sync</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Rate-limit safe repository polling
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div className="space-y-1.5">
                  <SectionLabel accentDot>Signal Preview</SectionLabel>
                  <h2 className="ch-heading-2 text-ink">Keep up with what matters</h2>
                  <p className="text-[13px] text-mute">
                    Sample data for illustration — live signals appear after GitHub OAuth.
                  </p>
                </div>

                {/* Chase Persona-style Underline Tabs for Category Filtering */}
                <div className="flex flex-wrap items-center gap-1 border-b border-hairline" role="group" aria-label="Filter signal preview">
                  {(['ALL', 'Release', 'Security', 'Pull Request', 'RFC Issue'] as const).map(
                    (cat) => {
                      const active = signalFilter === cat
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSignalFilter(cat)}
                          className={`relative px-3 py-2 text-[14px] transition-colors cursor-pointer ${
                            active
                              ? 'font-semibold text-primary'
                              : 'font-normal text-ink hover:text-primary'
                          }`}
                        >
                          {cat === 'ALL' ? 'All signals' : cat}
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-[2px] bg-primary"
                            />
                          )}
                        </button>
                      )
                    },
                  )}
                </div>
              </div>

              <div className="max-w-sm space-y-1">
                <label
                  htmlFor="sample-feed-filter"
                  className="block text-[13px] font-semibold text-ink-true"
                >
                  Filter sample feed
                </label>
                <input
                  id="sample-feed-filter"
                  name="sample-feed-filter"
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  value={quickRepo}
                  onChange={(e) => setQuickRepo(e.target.value)}
                  placeholder="e.g. next.js, spring-boot"
                  className="ch-input text-[14px]"
                />
              </div>

              <div className="ch-card overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-hairline bg-surface">
                      <th className="ch-eyebrow px-4 py-3 text-mute">Repository</th>
                      <th className="ch-eyebrow px-4 py-3 text-mute">Category</th>
                      <th className="ch-eyebrow px-4 py-3 text-mute">Highlight</th>
                      <th className="ch-eyebrow px-4 py-3 text-right text-mute">Ref</th>
                      <th className="ch-eyebrow px-4 py-3 text-right text-mute">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft text-[14px]">
                    {filteredSignals.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-mute">
                          No sample signals match &ldquo;{quickRepo}&rdquo;.{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setQuickRepo('')
                              setSignalFilter('ALL')
                            }}
                            className="font-semibold text-primary underline cursor-pointer"
                          >
                            Reset filter
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredSignals.map((item) => (
                        <tr
                          key={item.repo}
                          className="transition-colors hover:bg-primary-tint/10"
                        >
                          <td className="px-4 py-3.5 font-semibold text-primary whitespace-nowrap">
                            {item.repo}
                          </td>
                          <td className="px-4 py-3.5 text-charcoal whitespace-nowrap">
                            {item.category}
                          </td>
                          <td className="px-4 py-3.5 text-ink">{item.title}</td>
                          <td className="px-4 py-3.5 text-right ch-tabular text-charcoal whitespace-nowrap">
                            {item.metric}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <span
                              className={`ch-eyebrow ${
                                item.statusTone === 'down'
                                  ? 'text-alert'
                                  : item.statusTone === 'up'
                                    ? 'text-open-green'
                                    : 'text-secondary'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Mid-Page Full-Bleed Chase Blue Callout Band */}
        <section className="bg-primary text-white py-8">
          <div className="ch-container flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
            <div className="space-y-1">
              <h2 className="ch-heading-3 text-white">
                Need dependable signal without inbox noise?
              </h2>
              <p className="text-[15px] text-white/90">
                Connect your GitHub account in seconds and import your starred repositories.
              </p>
            </div>
            <a href="/oauth2/authorization/github" className="ch-btn-on-blue-outline shrink-0">
              <GitHubIcon className="size-4" />
              <span>Continue with GitHub</span>
            </a>
          </div>
        </section>

        {/* 6. Benefit Icon Row ("How OSS Digest Works") */}
        <section id="how-it-works" className="bg-canvas py-16 border-b border-hairline-soft">
          <div className="ch-container space-y-10">
            <div className="max-w-2xl space-y-2">
              <SectionLabel accentDot>Architecture</SectionLabel>
              <h2 className="ch-heading-2 text-ink">Built for calm, institutional signal</h2>
              <p className="text-[16px] text-slate">
                Every followed repository is ingested once, stripped of automated chore activity,
                and summarized into concise highlights tailored to your per-repo toggles.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {ARCHITECTURE_PILLARS.map((pillar) => (
                <div key={pillar.step} className="space-y-3">
                  <div className="flex size-12 items-center justify-center rounded-full border border-primary text-[16px] font-bold text-primary ch-tabular">
                    {pillar.step}
                  </div>
                  <h3 className="ch-heading-4 text-ink">{pillar.title}</h3>
                  <p className="text-[14px] leading-relaxed text-slate">{pillar.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Accordion FAQ ("Explore additional details") */}
        <section id="faq" className="bg-canvas py-16">
          <div className="ch-container max-w-3xl space-y-6">
            <div className="space-y-2">
              <SectionLabel accentDot>Questions &amp; Details</SectionLabel>
              <h2 className="ch-heading-2 text-ink">Explore how OSS Digest works</h2>
            </div>

            <div className="border-t border-hairline">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx
                return (
                  <div key={item.q} className="border-b border-hairline">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-4 px-2 text-left text-[16px] font-semibold text-primary hover:bg-primary-tint/10 transition-colors cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDownIcon
                        className={`size-5 shrink-0 text-primary transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-2 pb-5 text-[14px] leading-relaxed text-slate">
                        {item.a}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
