import {
  ArrowRightIcon,
  GitHubIcon,
  LiquidNavbar,
  SectionLabel,
} from './LiquidChrome'

const LIVE_SIGNALS = [
  {
    monogram: 'NX',
    repo: 'vercel/next.js',
    category: 'Release',
    title: 'Next.js 16.2: Turbopack persistent caching & partial prerendering',
    metric: 'v16.2.0',
    status: '+RELEASE',
    statusTone: 'up' as const,
    date: '12.11',
  },
  {
    monogram: 'SB',
    repo: 'spring-projects/spring-boot',
    category: 'Security',
    title: 'Spring Boot 3.4.3: Netty HTTP/2 codec memory patch & virtual thread metrics',
    metric: 'CVE-2026',
    status: 'ADVISORY',
    statusTone: 'down' as const,
    date: '12.10',
  },
  {
    monogram: 'TW',
    repo: 'tailwindlabs/tailwindcss',
    category: 'Pull Request',
    title: '#15402: Zero-config CSS custom variant propagation across workspaces',
    metric: '+42 PRs',
    status: 'MERGED',
    statusTone: 'up' as const,
    date: '12.09',
  },
  {
    monogram: 'PG',
    repo: 'postgres/postgres',
    category: 'RFC Issue',
    title: 'RFC #8819: Async I/O ring buffer benchmarks on NVMe RAID arrays',
    metric: '128 replies',
    status: 'HIGH SIGNAL',
    statusTone: 'up' as const,
    date: '12.07',
  },
  {
    monogram: 'VT',
    repo: 'vitejs/vite',
    category: 'Release',
    title: 'Vite 6.1: Environment API stabilization & faster cold module resolution',
    metric: 'v6.1.0',
    status: '+RELEASE',
    statusTone: 'up' as const,
    date: '12.05',
  },
  {
    monogram: 'OS',
    repo: 'openssl/openssl',
    category: 'Security',
    title: 'OpenSSL 3.4.1: TLS session ticket rotation hardening advisory',
    metric: 'GHSA-9x2',
    status: 'ADVISORY',
    statusTone: 'down' as const,
    date: '12.03',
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

const SIGNAL_TYPES = [
  {
    label: 'Releases',
    detail: 'Semver tags, breaking changes, and migration notes distilled into scannable bullets.',
  },
  {
    label: 'Pull Requests',
    detail: 'High-impact merged PRs and architecture shifts without dependency-bump clutter.',
  },
  {
    label: 'Issues & RFCs',
    detail: 'Active maintainer roadmap threads and widely discussed stability regressions.',
  },
  {
    label: 'Security Advisories',
    detail: 'GHSA disclosures, CVEs, and urgent patch releases elevated to the top.',
  },
]

export function LandingPage({
  theme,
  onToggleTheme,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <LiquidNavbar theme={theme} onToggleTheme={onToggleTheme} tone="dark" />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* 1. Full-Bleed Dark Editorial Hero (#0a0b0d) with Layered Product-UI Card Stack */}
        <section className="bg-surface-dark text-on-dark">
          <div className="cb-container py-16 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6 space-y-8">
                <span className="inline-flex items-center gap-2 rounded-full border border-surface-dark-border bg-surface-dark-elevated px-3.5 py-1.5 text-[12px] font-semibold uppercase tracking-wider text-on-dark">
                  <span className="size-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true" />
                  Signal Intelligence
                </span>

                <div className="space-y-5">
                  <h1 className="cb-display-mega text-balance text-[40px] sm:text-[64px] lg:text-[80px] text-on-dark">
                    Quiet clarity for every release.
                  </h1>
                  <p className="max-w-lg text-[16px] leading-relaxed text-on-dark-soft">
                    Curated release notes, high-impact pull requests, and security advisories for
                    the public GitHub repositories you depend on—delivered on your schedule.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a href="/oauth2/authorization/github" className="cb-btn-hero">
                    <GitHubIcon className="size-5" />
                    <span>Continue with GitHub</span>
                  </a>
                  <a href="#signals" className="cb-btn-outline-dark">
                    <span>Explore signals</span>
                    <ArrowRightIcon className="size-4" />
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-6 border-t border-surface-dark-border pt-6">
                  <div>
                    <div className="cb-number text-[18px] text-on-dark">Filtered</div>
                    <div className="mt-1 text-[13px] text-on-dark-soft">Bot &amp; chore noise</div>
                  </div>
                  <div>
                    <div className="cb-number text-[18px] text-on-dark">2</div>
                    <div className="mt-1 text-[13px] text-on-dark-soft">Delivery channels</div>
                  </div>
                  <div>
                    <div className="cb-number text-[18px] text-on-dark">Shared</div>
                    <div className="mt-1 text-[13px] text-on-dark-soft">Repository sync</div>
                  </div>
                </div>
              </div>

              {/* Layered Product-UI Mockup Card Stack */}
              <div className="lg:col-span-6">
                <div className="relative mx-auto max-w-xl">
                  {/* Back card layer for depth without shadows */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:block rounded-[24px] border border-surface-dark-border bg-surface-dark-elevated/50 px-6 py-4 mx-6 -mb-3"
                  >
                    <div className="flex items-center justify-between text-[12px] text-on-dark-soft">
                      <span>SAMPLE DELIVERY · YOUR SCHEDULE</span>
                      <span className="cb-number text-on-dark">PREVIEW</span>
                    </div>
                  </div>

                  {/* Primary Product-UI Card */}
                  <div className="relative rounded-[24px] border border-surface-dark-border bg-surface-dark-elevated p-6 sm:p-8 space-y-6">
                    <div className="flex items-center justify-between gap-4 border-b border-surface-dark-border pb-5">
                      <div>
                        <div className="text-[12px] font-semibold uppercase tracking-wider text-on-dark-soft">
                          Example Weekly Digest
                        </div>
                        <div className="mt-1 text-[18px] font-semibold text-on-dark">
                          Followed Repositories
                        </div>
                      </div>
                      <span className="rounded-full bg-surface-dark px-3 py-1 text-[12px] font-semibold text-on-dark">
                        4 Highlights
                      </span>
                    </div>

                    <div className="divide-y divide-surface-dark-border">
                      {LIVE_SIGNALS.slice(0, 4).map((item) => (
                        <div
                          key={item.repo}
                          className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-dark-border text-[12px] font-semibold text-on-dark">
                              {item.monogram}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-semibold text-on-dark">
                                {item.repo}
                              </div>
                              <div className="truncate text-[13px] text-on-dark-soft">
                                {item.title}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="cb-number text-[14px] text-on-dark">{item.metric}</div>
                            <div
                              className={`cb-number text-[12px] ${
                                item.statusTone === 'down'
                                  ? 'text-[var(--semantic-down)]'
                                  : 'text-[var(--semantic-up)]'
                              }`}
                            >
                              {item.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-surface-dark px-4 py-3 text-[13px]">
                      <span className="text-on-dark-soft">Email &amp; Telegram delivery</span>
                      <span className="cb-number text-on-dark">Curated signals</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. White Canvas — Asset-Row Style Live Signal Feed */}
        <section id="signals" className="bg-canvas py-20 lg:py-24">
          <div className="cb-container space-y-10">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="space-y-3">
                <SectionLabel accentDot>Signal Examples</SectionLabel>
                <h2 className="cb-display-lg text-balance text-[36px] sm:text-[52px] text-ink">
                  Keep up with what matters.
                </h2>
              </div>
              <p className="max-w-md text-[15px] leading-relaxed text-body">
                A sample of the releases, merged pull requests, active discussions, and security
                notices a digest can bring together.
              </p>
            </div>

            <div className="rounded-[24px] border border-hairline bg-surface-card overflow-hidden">
              <div className="divide-y divide-hairline-soft">
                {LIVE_SIGNALS.map((item) => (
                  <div
                    key={item.repo}
                    className="flex flex-col gap-4 px-6 py-5 transition-colors hover:bg-surface-soft/60 sm:flex-row sm:items-center sm:justify-between sm:px-8"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-strong text-[12px] font-semibold text-ink">
                        {item.monogram}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[16px] font-semibold text-ink">{item.repo}</span>
                          <span className="text-[13px] text-muted">{item.category}</span>
                        </div>
                        <p className="truncate text-[14px] text-body">{item.title}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-6 sm:justify-end shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="cb-number text-[16px] text-ink">{item.metric}</div>
                        <div
                          className={`cb-number text-[13px] ${
                            item.statusTone === 'down'
                              ? 'text-[var(--semantic-down)]'
                              : 'text-[var(--semantic-up)]'
                          }`}
                        >
                          {item.status}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Soft Gray Elevation Band — Architecture & Signal Categories */}
        <section id="architecture" className="bg-surface-soft py-20 lg:py-24">
          <div className="cb-container space-y-12">
            <div className="max-w-2xl space-y-3">
              <SectionLabel accentDot>Architecture</SectionLabel>
              <h2 className="cb-display-lg text-balance text-[36px] sm:text-[52px] text-ink">
                Built for calm, institutional signal.
              </h2>
              <p className="text-[16px] leading-relaxed text-body">
                Every followed repository is ingested once, stripped of automated chore activity,
                and summarized into concise highlights tailored to your per-repo toggles.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {ARCHITECTURE_PILLARS.map((pillar) => (
                <div
                  key={pillar.step}
                  className="rounded-[24px] border border-hairline bg-surface-card p-8 flex flex-col justify-between gap-8"
                >
                  <div className="flex size-10 items-center justify-center rounded-full bg-surface-strong cb-number text-[14px] text-ink">
                    {pillar.step}
                  </div>
                  <div className="space-y-2.5">
                    <h3 className="text-[18px] font-semibold text-ink">{pillar.title}</h3>
                    <p className="text-[15px] leading-relaxed text-body">{pillar.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SIGNAL_TYPES.map((sig) => (
                <div
                  key={sig.label}
                  className="rounded-[24px] border border-hairline bg-surface-card p-6 space-y-2"
                >
                  <div className="text-[15px] font-semibold text-ink">{sig.label}</div>
                  <p className="text-[14px] leading-relaxed text-body">{sig.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. White Canvas — Cadence Modes (Light Card + Dark Inverted Featured Card) */}
        <section id="cadence" className="bg-canvas py-20 lg:py-24">
          <div className="cb-container space-y-12">
            <div className="max-w-2xl space-y-3">
              <SectionLabel accentDot>Cadence &amp; Delivery</SectionLabel>
              <h2 className="cb-display-lg text-balance text-[36px] sm:text-[52px] text-ink">
                Your schedule, your channels.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-[24px] border border-hairline bg-surface-card p-8 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <span className="cb-badge">Daily Digest</span>
                  <h3 className="cb-display-sm text-[32px] text-ink">Daily coverage</h3>
                  <p className="text-[15px] leading-relaxed text-body">
                    Ideal for core infrastructure, security-sensitive dependencies, and active
                    migration windows.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-[14px] text-body">
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-[var(--semantic-up)]" aria-hidden="true">✓</span>
                      Delivered every day at your preferred hour
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-[var(--semantic-up)]" aria-hidden="true">✓</span>
                      Security advisories and patch releases in your digest
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-[var(--semantic-up)]" aria-hidden="true">✓</span>
                      Resend Email + Telegram Bot support
                    </li>
                  </ul>
                </div>

                <a href="/oauth2/authorization/github" className="cb-btn-secondary w-full">
                  Configure Daily Cadence
                </a>
              </div>

              <div className="rounded-[24px] bg-surface-dark text-on-dark p-8 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <span className="inline-flex items-center rounded-full bg-surface-dark-elevated px-3 py-1 text-[12px] font-semibold uppercase tracking-wider text-on-dark">
                    Recommended · Weekly Briefing
                  </span>
                  <h3 className="cb-display-sm text-[32px] text-on-dark">Monday morning clarity</h3>
                  <p className="text-[15px] leading-relaxed text-on-dark-soft">
                    Distill an entire week of releases, merged PRs, and RFCs across all your
                    followed repositories into a single 90-second read.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-[14px] text-on-dark-soft">
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-on-dark" aria-hidden="true">✓</span>
                      Consolidated Monday briefing in your IANA timezone
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-on-dark" aria-hidden="true">✓</span>
                      Per-repository toggles for Releases, PRs, Issues, Security
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="cb-number text-[13px] text-on-dark" aria-hidden="true">✓</span>
                      One-click GitHub Stars import &amp; on-demand generation
                    </li>
                  </ul>
                </div>

                <a href="/oauth2/authorization/github" className="cb-btn-primary w-full">
                  <GitHubIcon className="size-4" />
                  <span>Start with GitHub</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Full-Bleed Dark Pre-Footer CTA Band */}
        <section className="bg-surface-dark text-on-dark py-24">
          <div className="cb-container flex flex-col items-center text-center space-y-6">
            <h2 className="cb-display-lg text-balance text-[36px] sm:text-[52px] max-w-2xl text-on-dark">
              Take control of your open source signal.
            </h2>
            <p className="max-w-md text-[16px] leading-relaxed text-on-dark-soft">
              Connect GitHub in seconds, import your starred repositories, and receive your first
              curated digest today.
            </p>
            <div className="pt-2">
              <a href="/oauth2/authorization/github" className="cb-btn-hero">
                <GitHubIcon className="size-5" />
                <span>Continue with GitHub</span>
              </a>
            </div>
          </div>
        </section>
      </main>

    </div>
  )
}
