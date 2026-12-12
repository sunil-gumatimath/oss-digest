import { useEffect, useState } from 'react'
import { api, DigestEntry, Subscription, User } from '../api'
import { ArrowRightIcon } from './Icons'
import { ErrorBanner, formatDate, repoMonogram, Route, WorkspaceFrame } from './Layout'

export function DigestsPage({
  user,
  onLogout,
  onNavigate,
  theme,
  onToggleTheme,
}: {
  user: User
  onLogout: () => void
  onNavigate: (route: Route) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const [digests, setDigests] = useState<DigestEntry[]>([])
  const [repos, setRepos] = useState<Subscription[]>([])
  const [selectedRepo, setSelectedRepo] = useState('')
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'WEEKLY' | 'DAILY'>('ALL')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadDigests = (repoFilter: string) => {
    setError(null)
    setLoading(true)
    api
      .listDigests(repoFilter || undefined)
      .then(setDigests)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    api.listSubscriptions().then(setRepos).catch(() => {})
    loadDigests('')
  }, [])

  const handleFilterChange = (repo: string) => {
    setSelectedRepo(repo)
    loadDigests(repo)
  }

  const handleGenerate = async () => {
    setError(null)
    setGenerating(true)
    try {
      const requestedPeriod = user.digestFrequency === 'DAILY' ? 'DAILY' : 'WEEKLY'
      const generated = await api.generateDigests(requestedPeriod)
      setDigests(
        selectedRepo
          ? generated.filter((d) => d.repoFullName.toLowerCase() === selectedRepo.toLowerCase())
          : generated,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate digests')
    } finally {
      setGenerating(false)
    }
  }

  const visibleDigests = digests.filter((d) =>
    periodFilter === 'ALL' ? true : d.periodType === periodFilter,
  )

  return (
    <WorkspaceFrame
      user={user}
      activeRoute="/digests"
      onNavigate={onNavigate}
      onLogout={onLogout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      eyebrow="Archive"
      title="Digest dispatches"
      subtitle="Curated summaries of tagged releases, notable pull requests, high-signal issues, and security advisories."
      headerActions={
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          aria-busy={generating}
          className="ch-btn-on-blue-outline"
        >
          <span>
            {generating
              ? 'Generating…'
              : `Generate ${user.digestFrequency === 'DAILY' ? 'Daily' : 'Weekly'} Digest`}
          </span>
          <ArrowRightIcon className="size-4" />
        </button>
      }
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} />}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Main Digest Statements */}
          <div className="lg:col-span-8 space-y-4">
            {!loading && digests.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline">
                <div
                  className="flex items-center gap-1"
                  role="group"
                  aria-label="Digest cadence filter"
                >
                  {(['ALL', 'WEEKLY', 'DAILY'] as const).map((period) => {
                    const isActive = periodFilter === period
                    return (
                      <button
                        key={period}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setPeriodFilter(period)}
                        className={`relative px-4 py-2.5 text-[14px] transition-colors cursor-pointer ${
                          isActive ? 'font-semibold text-primary' : 'text-ink hover:text-primary'
                        }`}
                      >
                        {period === 'ALL' ? 'All periods' : period === 'WEEKLY' ? 'Weekly' : 'Daily'}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-[2px] bg-primary"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
                <span className="ch-tabular pb-2 text-[12px] font-semibold text-mute">
                  {visibleDigests.length} dispatch{visibleDigests.length === 1 ? '' : 'es'}
                </span>
              </div>
            )}

            {loading ? (
              <div role="status" aria-live="polite" className="ch-card p-8 text-[14px] text-mute">
                Loading digests…
              </div>
            ) : visibleDigests.length === 0 ? (
              <div className="ch-empty-state text-center space-y-3">
                <h2 className="ch-heading-4 text-ink">
                  {digests.length === 0
                    ? selectedRepo
                      ? `No digests for ${selectedRepo}`
                      : 'No digests yet'
                    : 'No digests match these filters'}
                </h2>
                <p className="mx-auto max-w-lg text-[14px] leading-relaxed text-slate">
                  {digests.length === 0
                    ? selectedRepo
                      ? 'Try another repository or clear the repository filter to see your full archive.'
                      : 'Sync your followed repositories, then generate a digest to start your archive.'
                    : 'Choose a different repository or period to see more dispatches.'}
                </p>
                {digests.length === 0 && !selectedRepo && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('/repos')}
                      className="ch-btn-secondary"
                    >
                      View repositories
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {visibleDigests.map((digest, index) => (
                  <article
                    key={digest.id}
                    className={`${
                      index === 0 ? 'ch-card-elevated' : 'ch-card'
                    } p-5 sm:p-6 space-y-4`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-white">
                          {repoMonogram(digest.repoFullName)}
                        </div>
                        <a
                          href={`https://github.com/${digest.repoFullName}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ch-heading-4 min-w-0 break-all text-primary hover:underline"
                        >
                          {digest.repoFullName}
                        </a>
                      </div>
                      <span className="ch-eyebrow ch-tabular rounded-[4px] border border-hairline px-2.5 py-1 text-charcoal">
                        {digest.periodType === 'WEEKLY' ? 'Weekly' : 'Daily'} ·{' '}
                        {formatDate(digest.periodStart)} – {formatDate(digest.periodEnd)}
                      </span>
                    </div>

                    {digest.highlights.length > 0 ? (
                      <ul className="divide-y divide-hairline-soft">
                        {digest.highlights.map((item, idx) => {
                          const upperType = item.eventType.toUpperCase()
                          const typeColor =
                            upperType.includes('SECURITY') || upperType.includes('CVE')
                              ? 'text-alert'
                              : upperType.includes('RELEASE')
                                ? 'text-open-green'
                                : 'text-secondary'
                          return (
                            <li
                              key={idx}
                              className="flex flex-col justify-between gap-2 py-2.5 first:pt-0.5 last:pb-0.5 sm:flex-row sm:items-center sm:gap-4"
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <span className={`ch-eyebrow mt-0.5 shrink-0 ${typeColor}`}>
                                  {item.eventType}
                                </span>
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="min-w-0 break-words text-[14px] leading-relaxed text-link-deep hover:underline"
                                >
                                  {item.title}
                                </a>
                              </div>
                              {item.publishedAt && (
                                <time className="ch-tabular shrink-0 text-[12px] text-mute">
                                  {formatDate(item.publishedAt)}
                                </time>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words font-sans text-[14px] leading-relaxed text-slate">
                        {digest.summaryMarkdown}
                      </pre>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Right Filter & Summary Rail */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="ch-card-elevated p-5 sm:p-6 space-y-4">
              <div className="border-b border-hairline-soft pb-3">
                <h2 className="ch-heading-4 text-primary">Filter &amp; Dispatch</h2>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="digest-repo-filter"
                  className="block text-[13px] font-semibold text-ink-true"
                >
                  Repository
                </label>
                <select
                  id="digest-repo-filter"
                  aria-label="Filter digests by repository"
                  value={selectedRepo}
                  onChange={(e) => handleFilterChange(e.target.value)}
                  className="ch-select"
                >
                  <option value="">All repositories</option>
                  {repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                aria-busy={generating}
                className="ch-btn-primary w-full"
              >
                <span>
                  {generating
                    ? 'Generating…'
                    : `Generate ${user.digestFrequency === 'DAILY' ? 'Daily' : 'Weekly'} Digest`}
                </span>
                <ArrowRightIcon className="size-4" />
              </button>
            </div>

            <div className="ch-card p-5 space-y-3">
              <div className="ch-eyebrow text-mute">Archive Summary</div>
              <div className="divide-y divide-hairline-soft border-t border-hairline-soft text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-slate">Showing</span>
                  <span className="ch-tabular font-semibold text-primary">
                    {visibleDigests.length} dispatch{visibleDigests.length === 1 ? '' : 'es'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-slate">Followed repos</span>
                  <span className="ch-tabular font-semibold text-ink">{repos.length}</span>
                </div>
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-slate">Cadence</span>
                  <span className="font-semibold text-ink">
                    {user.digestFrequency === 'DAILY' ? 'Daily' : 'Weekly'}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
