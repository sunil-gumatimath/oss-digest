import { useState } from 'react'
import { ArrowRightIcon, BenefitLineIcon, CategoryIcon, ChevronDownIcon, GitHubIcon } from './Icons'
import { Footer, Navbar, PersonaSegment, SectionLabel } from './Layout'

const SAMPLE_BRIEFINGS = [
  {
    monogram: 'NX',
    repo: 'vercel/next.js',
    category: 'Release',
    title: 'Next.js 16.2: Turbopack persistent caching & partial prerendering stabilization',
    detail: 'Reduces incremental cold rebuild latency across large monorepos and stabilizes PPR route segments.',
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
    detail: 'Addresses bounded frame allocation under sustained multiplexed streams; recommended upgrade for production APIs.',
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
    detail: 'Simplifies shared design-token libraries in multi-package builds without manual plugin registration.',
    metric: 'PR #15402',
    status: 'MERGED',
    statusTone: 'info' as const,
    date: 'Dec 09',
  },
  {
    monogram: 'PG',
    repo: 'postgres/postgres',
    category: 'RFC Issue',
    title: 'RFC #8819: Async I/O ring buffer benchmarks on NVMe RAID arrays',
    detail: 'Maintainer consensus forming around default io_uring queue depth limits for sequential scan workloads.',
    metric: '128 replies',
    status: 'HIGH SIGNAL',
    statusTone: 'deep' as const,
    date: 'Dec 07',
  },
  {
    monogram: 'VT',
    repo: 'vitejs/vite',
    category: 'Release',
    title: 'Vite 6.1: Environment API stabilization & faster cold module resolution',
    detail: 'Unified client/SSR module graph hooks with fewer full-page reloads on CSS entry updates.',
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
    detail: 'Tightens key rotation bounds for long-lived TLS 1.3 edge proxies; zero breaking ABI changes.',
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

const CATEGORY_TILES = [
  { id: 'Release', label: 'Releases', icon: 'tag', href: '#preview', filter: 'Release' },
  { id: 'Pull Request', label: 'Pull requests', icon: 'pr', href: '#preview', filter: 'Pull Request' },
  { id: 'RFC Issue', label: 'Issues & RFCs', icon: 'issue', href: '#preview', filter: 'RFC Issue' },
  { id: 'Security', label: 'Security CVEs', icon: 'shield', href: '#preview', filter: 'Security' },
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
    stat: '24h',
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
    eyebrow: 'Most Popular',
    title: 'Weekly Monday Digest',
    featured: true,
    stat: 'Weekly',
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
    stat: 'Filtered',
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
    icon: 'sync',
    title: 'Shared repository ingestion',
    description:
      'Public GitHub repositories are polled once and shared across all subscribers—eliminating redundant API calls and respecting rate limits.',
  },
  {
    icon: 'filter',
    title: 'Automated noise suppression',
    description:
      'Dependabot bumps, CI formatting commits, and routine bot chatter are stripped out before summarization ever runs.',
  },
  {
    icon: 'delivery',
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
    a: 'Yes. In Schedule & Channels you can configure a delivery email address (powered by Resend), link your Telegram account via a one-time /start verification token, or use both channels together.',
  },
  {
    q: 'Can I generate a digest on demand without waiting for my scheduled hour?',
    a: 'Yes. Inside the workspace you can trigger a manual repository sync on the Repositories page and generate a Daily or Weekly digest immediately from the Digests page.',
  },
]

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
  const [rememberHint, setRememberHint] = useState(true)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const heroCopy = PERSONA_HERO[persona]

  const filteredSignals = SAMPLE_BRIEFINGS.filter((item) => {
    const byCategory = signalFilter === 'ALL' || item.category === signalFilter
    const q = quickRepo.trim().toLowerCase()
    const bySearch =
      !q ||
      item.repo.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.detail.toLowerCase().includes(q)
    return byCategory && bySearch
  })

  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <Navbar
        theme={theme}
        onToggleTheme={onToggleTheme}
        persona={persona}
        onPersonaChange={setPersona}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* 1. Signature Full-Bleed Chase Blue Hero Band + Compact Sign-In Card */}
        <section className="bg-primary text-white py-12 sm:py-16">
          <div className="ch-container">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-5">
                <div className="ch-eyebrow text-white/90">{heroCopy.eyebrow}</div>
                <h1 className="ch-display-xl text-white">{heroCopy.title}</h1>
                <p className="max-w-xl text-[18px] leading-[1.5] text-white/95">
                  {heroCopy.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-5 pt-2">
                  <a href="/oauth2/authorization/github" className="ch-btn-open-green">
                    <span>Open free account</span>
                  </a>
                  <a
                    href="#preview"
                    className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-white underline-offset-4 hover:underline"
                  >
                    <span>Preview a briefing</span>
                    <ArrowRightIcon className="size-4" />
                  </a>
                </div>

                <p className="text-[13px] text-white/85">{heroCopy.statNote}</p>
              </div>

              {/* Focused Chase Sign-In Card */}
              <div className="lg:col-span-5 flex lg:justify-end">
                <div className="ch-signin-card w-full max-w-[390px] p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="ch-heading-3 text-ink">Welcome</h2>
                    <p className="text-[14px] text-mute">
                      Manage your followed GitHub repositories and scheduled digests.
                    </p>
                  </div>

                  <label className="flex items-center gap-2.5 text-[14px] text-ink-true cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberHint}
                      onChange={(e) => setRememberHint(e.target.checked)}
                      className="ch-checkbox"
                    />
                    <span>Keep session on this device</span>
                  </label>

                  <div className="space-y-3">
                    <a href="/oauth2/authorization/github" className="ch-btn-primary w-full">
                      <GitHubIcon className="size-4" />
                      <span>Sign in with GitHub</span>
                    </a>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[14px]">
                      <a href="#cadence" className="text-link hover:underline">
                        Compare plans ›
                      </a>
                      <a href="/oauth2/authorization/github" className="text-link hover:underline">
                        Not enrolled? Sign up now ›
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Category Tiles Strip ("Choose what's right for your stack") */}
        <section id="categories" className="bg-canvas py-12 border-b border-hairline-soft">
          <div className="ch-container space-y-6">
            <div className="text-center space-y-1.5">
              <SectionLabel>Signal Coverage</SectionLabel>
              <h2 className="ch-heading-2 text-ink">Choose what&apos;s right for your stack</h2>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {CATEGORY_TILES.map((tile) => {
                const isSelected = tile.filter !== undefined && signalFilter === tile.filter
                return (
                  <a
                    key={tile.id}
                    href={tile.href}
                    onClick={() => {
                      if (tile.filter) setSignalFilter(tile.filter)
                    }}
                    className={`flex flex-col items-center justify-start gap-2 p-4 text-center transition-colors ${
                      isSelected ? 'bg-primary-tint/20' : 'hover:bg-primary-tint/10'
                    }`}
                  >
                    <div className="flex size-12 items-center justify-center">
                      <CategoryIcon kind={tile.icon} className="size-8 text-primary" />
                    </div>
                    <span className="text-[13px] font-semibold text-primary leading-snug">
                      {tile.label}
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        </section>

        {/* 3. Product Cards Row ("Three ways to keep your repositories in focus") */}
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
                Every account includes unlimited public repository subscriptions, automated bot
                filtering, and both Email and Telegram delivery at no cost.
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
                    <div className="space-y-1">
                      <div className="ch-eyebrow text-mute">{plan.eyebrow}</div>
                      <h3 className="ch-heading-4 text-primary">{plan.title}</h3>
                    </div>

                    <div className="border-y border-hairline-soft py-3">
                      <div className="ch-display-lg ch-tabular text-ink">{plan.stat}</div>
                      <div className="mt-1.5 text-[13px] font-semibold text-charcoal">
                        {plan.cadence}
                      </div>
                    </div>

                    <p className="text-[14px] leading-relaxed text-slate">{plan.summary}</p>

                    <ul className="space-y-2 text-[14px] text-ink">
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

                  <div className="flex flex-col gap-2 border-t border-hairline-soft pt-4 sm:flex-row">
                    <a href="/oauth2/authorization/github" className="ch-btn-open-green flex-1">
                      Open now
                    </a>
                    <a href="#preview" className="ch-btn-secondary flex-1">
                      View sample
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Rewards-Style Stats Bar + Interactive Briefing Preview */}
        <section id="preview" className="bg-canvas py-16 border-y border-hairline">
          <div className="ch-container space-y-10">
            <div className="ch-card grid grid-cols-1 divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">Zero</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Dependabot &amp; CI chore clutter
                </div>
              </div>
              <div className="p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">2 Channels</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Resend Email &amp; Telegram Bot
                </div>
              </div>
              <div className="p-6 text-center">
                <div className="ch-display-lg ch-tabular text-primary">1 Shared Sync</div>
                <div className="mt-2 text-[14px] font-semibold text-ink">
                  Rate-limit safe repository polling
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-1.5">
                  <SectionLabel accentDot>Briefing Preview</SectionLabel>
                  <h2 className="ch-heading-2 text-ink">What arrives in your Monday digest</h2>
                  <p className="text-[13px] text-mute">
                    Illustrative weekly dispatch — live repository digests start immediately after
                    GitHub sign-in.
                  </p>
                </div>

                <div className="w-full space-y-1 lg:w-64">
                  <label
                    htmlFor="sample-feed-filter"
                    className="block text-[12px] font-semibold text-ink-true"
                  >
                    Filter preview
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
              </div>

              {/* Chase Underline Filter Tabs */}
              <div
                className="flex flex-wrap items-center gap-1 border-b border-hairline"
                role="group"
                aria-label="Filter briefing preview"
              >
                {(['ALL', 'Release', 'Security', 'Pull Request', 'RFC Issue'] as const).map(
                  (cat) => {
                    const active = signalFilter === cat
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSignalFilter(cat)}
                        className={`relative px-3.5 py-2.5 text-[14px] transition-colors cursor-pointer ${
                          active
                            ? 'font-semibold text-primary'
                            : 'font-normal text-ink hover:text-primary'
                        }`}
                      >
                        {cat === 'ALL' ? 'All highlights' : cat}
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

              {/* Briefing Statement Card */}
              <div className="ch-card-elevated overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="ch-eyebrow text-primary">Weekly Briefing</span>
                    <span className="text-[13px] text-mute">· Dec 03 – Dec 11</span>
                  </div>
                  <span className="ch-tabular text-[12px] font-semibold text-charcoal">
                    {filteredSignals.length} highlight{filteredSignals.length === 1 ? '' : 's'}
                  </span>
                </div>

                {filteredSignals.length === 0 ? (
                  <div className="p-8 text-center text-[14px] text-mute">
                    No sample highlights match &ldquo;{quickRepo}&rdquo;.{' '}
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
                  </div>
                ) : (
                  <ul className="divide-y divide-hairline-soft">
                    {filteredSignals.map((item) => {
                      const toneClass =
                        item.statusTone === 'down'
                          ? 'text-alert'
                          : item.statusTone === 'up'
                            ? 'text-open-green'
                            : item.statusTone === 'deep'
                              ? 'text-primary-deep'
                              : 'text-secondary'
                      return (
                        <li
                          key={item.repo}
                          className="flex flex-col gap-3 p-5 transition-colors hover:bg-primary-tint/10 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-3.5">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                              {item.monogram}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[14px] font-semibold text-primary">
                                  {item.repo}
                                </span>
                                <span className={`ch-eyebrow ${toneClass}`}>{item.status}</span>
                              </div>
                              <p className="text-[15px] font-semibold text-ink leading-snug">
                                {item.title}
                              </p>
                              <p className="text-[13px] text-slate leading-relaxed">
                                {item.detail}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3 pl-12 sm:flex-col sm:items-end sm:gap-1 sm:pl-0">
                            <span className="ch-tabular rounded-[4px] border border-hairline px-2 py-0.5 text-[12px] font-semibold text-charcoal">
                              {item.metric}
                            </span>
                            <time className="ch-tabular text-[12px] text-mute">{item.date}</time>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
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
                <div key={pillar.title} className="space-y-3">
                  <BenefitLineIcon kind={pillar.icon} />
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
                      className="flex w-full items-center justify-between gap-4 px-2 py-4 text-left text-[16px] font-semibold text-primary transition-colors hover:bg-primary-tint/10 cursor-pointer"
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

      <Footer />
    </div>
  )
}
