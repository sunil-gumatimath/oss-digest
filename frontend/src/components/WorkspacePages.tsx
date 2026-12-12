import { FormEvent, useEffect, useState } from 'react'
import {
  api,
  DigestEntry,
  StarredRepo,
  Subscription,
  TelegramLink,
  User,
  UserSettings,
} from '../api'
import {
  ArrowRightIcon,
  LiquidNavbar,
  Route,
  SectionLabel,
  SiteFooter,
} from './LiquidChrome'

function NoticeBanner({ message }: { message: string }) {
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

function ErrorBanner({ message }: { message: string }) {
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

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function repoMonogram(fullName: string): string {
  const parts = fullName.split('/')
  const name = parts[1] || parts[0] || 'OS'
  return name.slice(0, 2).toUpperCase()
}

export function ReposPage({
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
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [loading, setLoading] = useState(true)
  const [repoInput, setRepoInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL')
  const [confirmUnfollowId, setConfirmUnfollowId] = useState<number | null>(null)

  const [showStars, setShowStars] = useState(false)
  const [stars, setStars] = useState<StarredRepo[]>([])
  const [starQuery, setStarQuery] = useState('')
  const [loadingStars, setLoadingStars] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [topicDrafts, setTopicDrafts] = useState<Record<number, string>>({})

  useEffect(() => {
    api
      .listSubscriptions()
      .then(setSubscriptions)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const handleAddRepo = async (e: FormEvent) => {
    e.preventDefault()
    if (!repoInput.trim()) return
    if (await followRepo(repoInput.trim())) setRepoInput('')
  }

  const followRepo = async (fullName: string): Promise<boolean> => {
    setError(null)
    setSubmitting(true)
    try {
      const created = await api.createSubscription(fullName)
      setSubscriptions((prev) => [created, ...prev])
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to follow repository')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggle = async (
    sub: Subscription,
    field: 'includeReleases' | 'includePrs' | 'includeIssues' | 'includeSecurity' | 'isPaused',
  ) => {
    setError(null)
    try {
      const updated = await api.updateSubscription(sub.id, { [field]: !sub[field] })
      setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription')
    }
  }

  const handleDelete = async (id: number) => {
    setError(null)
    try {
      await api.deleteSubscription(id)
      setSubscriptions((prev) => prev.filter((s) => s.id !== id))
      setConfirmUnfollowId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove subscription')
    }
  }

  const handleSaveTopicFilter = async (sub: Subscription, value: string) => {
    setError(null)
    try {
      const updated = await api.updateSubscription(sub.id, { topicFilter: value })
      setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)))
      setTopicDrafts((prev) => {
        const next = { ...prev }
        delete next[sub.id]
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save AI topic filter')
    }
  }

  const handleOpenStars = async () => {
    setShowStars((v) => !v)
    if (stars.length > 0) return
    setLoadingStars(true)
    try {
      const data = await api.listStarredRepos()
      setStars(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load GitHub stars')
    } finally {
      setLoadingStars(false)
    }
  }

  const handleSyncNow = async () => {
    setError(null)
    setSyncMessage(null)
    setSyncing(true)
    try {
      const res = await api.triggerSync()
      setSyncMessage(
        `Synced ${res.reposProcessed} repo(s), ${res.newEventsCount} new event(s)${
          res.rateLimited ? ' (rate-limit backoff active)' : ''
        }.`,
      )
      const updatedSubs = await api.listSubscriptions()
      setSubscriptions(updatedSubs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setSyncing(false)
    }
  }

  const followedNames = new Set(subscriptions.map((s) => s.fullName.toLowerCase()))
  const activeCount = subscriptions.filter((s) => !s.isPaused).length
  const pausedCount = subscriptions.length - activeCount
  const filteredSubscriptions = subscriptions.filter((sub) => {
    if (statusFilter === 'ACTIVE') return !sub.isPaused
    if (statusFilter === 'PAUSED') return sub.isPaused
    return true
  })

  const filteredStars = stars.filter((star) => {
    const q = starQuery.trim().toLowerCase()
    if (!q) return true
    return (
      star.fullName.toLowerCase().includes(q) ||
      (star.description?.toLowerCase().includes(q) ?? false)
    )
  })

  const latestSync = subscriptions.reduce<string | null>((latest, sub) => {
    if (!sub.lastSyncedAt) return latest
    if (!latest || new Date(sub.lastSyncedAt) > new Date(latest)) return sub.lastSyncedAt
    return latest
  }, null)

  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <LiquidNavbar
        user={user}
        activeRoute="/repos"
        onNavigate={onNavigate}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 bg-canvas">
        {/* Full-Bleed Chase Blue Workspace Header Band */}
        <section className="bg-primary text-white py-8 sm:py-10">
          <div className="ch-container flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="ch-eyebrow text-white/90">Subscriptions</div>
              <h1 className="ch-heading-1 sm:text-[36px] text-white">
                Repositories you follow
              </h1>
              <p className="max-w-xl text-[15px] leading-relaxed text-white/90">
                Choose which public GitHub repositories and signal categories feed into your
                scheduled digests.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-end">
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                aria-busy={syncing}
                className="ch-btn-on-blue-outline"
              >
                {syncing ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                type="button"
                onClick={handleOpenStars}
                aria-expanded={showStars}
                aria-controls="github-stars-importer"
                className="ch-btn-on-blue-outline"
              >
                {showStars ? 'Hide GitHub Stars' : 'Import GitHub Stars'}
              </button>
            </div>
          </div>
        </section>

        <div className="ch-container py-8 sm:py-10 space-y-6">
          {/* 4-column Chase Stat Cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="ch-card p-5">
              <div className="ch-eyebrow text-mute">Followed</div>
              <div className="ch-display-lg ch-tabular mt-2 text-primary">
                {subscriptions.length}
              </div>
            </div>
            <div className="ch-card p-5">
              <div className="ch-eyebrow text-mute">Active</div>
              <div className="ch-display-lg ch-tabular mt-2 text-open-green">{activeCount}</div>
            </div>
            <div className="ch-card p-5">
              <div className="ch-eyebrow text-mute">Paused</div>
              <div className="ch-display-lg ch-tabular mt-2 text-slate">{pausedCount}</div>
            </div>
            <div className="ch-card p-5">
              <div className="ch-eyebrow text-mute">Last Sync</div>
              <div className="ch-heading-4 ch-tabular mt-3 text-ink">
                {latestSync ? formatTime(latestSync) : 'Pending'}
              </div>
            </div>
          </div>

          {/* Add Repository Card (Level 2 elevated card with Chase underline input) */}
          <form onSubmit={handleAddRepo} className="ch-card-elevated p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1">
                <label
                  htmlFor="repository-slug"
                  className="block text-[13px] font-semibold text-ink-true"
                >
                  Follow a public GitHub repository
                </label>
                <input
                  id="repository-slug"
                  name="repository"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  pattern="[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="owner/repo, e.g. vercel/next.js"
                  className="ch-input"
                />
              </div>
              <button type="submit" disabled={submitting} className="ch-btn-primary shrink-0">
                <span>{submitting ? 'Adding…' : 'Follow Repository'}</span>
                <ArrowRightIcon className="size-4" />
              </button>
            </div>
          </form>

          {syncMessage && <NoticeBanner message={syncMessage} />}
          {error && <ErrorBanner message={error} />}

          {/* GitHub Stars Importer */}
          {showStars && (
            <div id="github-stars-importer" className="ch-card-elevated p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-hairline pb-4">
                <div className="flex items-center gap-3">
                  <SectionLabel accentDot>GitHub Stars</SectionLabel>
                  <span className="ch-tabular text-[13px] font-semibold text-mute">
                    {filteredStars.length} shown
                  </span>
                </div>
                <div className="sm:w-72">
                  <label htmlFor="star-filter-input" className="sr-only">
                    Filter starred repositories
                  </label>
                  <input
                    id="star-filter-input"
                    aria-label="Filter starred repositories"
                    name="star-filter"
                    type="search"
                    autoComplete="off"
                    value={starQuery}
                    onChange={(e) => setStarQuery(e.target.value)}
                    placeholder="Filter starred repos…"
                    className="ch-input text-[14px]"
                  />
                </div>
              </div>

              {loadingStars ? (
                <div role="status" aria-live="polite" className="py-6 text-[14px] text-mute">
                  Loading your GitHub stars…
                </div>
              ) : filteredStars.length === 0 ? (
                <div className="py-4 text-[14px] text-slate">
                  No matching starred public repositories found.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                  {filteredStars.map((star) => {
                    const alreadyFollowed = followedNames.has(star.fullName.toLowerCase())
                    return (
                      <div
                        key={star.fullName}
                        className="flex items-center justify-between gap-3 rounded-[4px] border border-hairline bg-canvas p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-primary">
                            {star.fullName}
                          </div>
                          {star.description && (
                            <div className="truncate text-[13px] text-slate mt-0.5">
                              {star.description}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={alreadyFollowed || submitting}
                          onClick={() => followRepo(star.fullName)}
                          className={
                            alreadyFollowed
                              ? 'ch-btn-secondary !min-h-9 !px-3 !text-[13px] shrink-0'
                              : 'ch-btn-primary !min-h-9 !px-3.5 !text-[13px] shrink-0'
                          }
                        >
                          {alreadyFollowed ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Chase Underline Filter Tabs */}
          {!loading && subscriptions.length > 0 && (
            <div className="flex items-center gap-1 border-b border-hairline" role="group" aria-label="Subscription status filter">
              {(['ALL', 'ACTIVE', 'PAUSED'] as const).map((tab) => {
                const isActive = statusFilter === tab
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStatusFilter(tab)}
                    className={`relative px-4 py-2.5 text-[14px] transition-colors cursor-pointer ${
                      isActive ? 'font-semibold text-primary' : 'text-ink hover:text-primary'
                    }`}
                  >
                    {tab === 'ALL' ? 'All repositories' : tab === 'ACTIVE' ? 'Active' : 'Paused'}
                    {isActive && (
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-primary" />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Subscriptions List */}
          {loading ? (
            <div role="status" aria-live="polite" className="ch-card p-10 text-[14px] text-mute">
              Loading subscriptions…
            </div>
          ) : filteredSubscriptions.length === 0 ? (
            <div className="ch-card p-10 text-center space-y-2">
              <div className="ch-heading-4 text-ink">
                {subscriptions.length === 0
                  ? 'No repositories followed yet.'
                  : 'No repositories match this filter.'}
              </div>
              <p className="text-[14px] text-slate">
                {subscriptions.length === 0
                  ? 'Enter an owner/repo slug above or import directly from your GitHub Stars.'
                  : 'Switch the status tab above to view your other followed repositories.'}
              </p>
            </div>
          ) : (
            <div className="ch-card overflow-hidden">
              <div className="divide-y divide-hairline">
                {filteredSubscriptions.map((sub) => (
                  <div key={sub.id} className="flex flex-col gap-4 p-5 sm:p-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-white">
                          {repoMonogram(sub.fullName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <a
                              href={`https://github.com/${sub.fullName}`}
                              target="_blank"
                              rel="noreferrer"
                              className="truncate text-[16px] font-semibold text-primary hover:underline"
                            >
                              {sub.fullName}
                            </a>
                            <span
                              className={`ch-eyebrow ${
                                sub.isPaused ? 'text-mute' : 'text-open-green'
                              }`}
                            >
                              {sub.isPaused ? 'PAUSED' : 'ACTIVE'}
                            </span>
                          </div>
                          <div className="ch-tabular text-[12px] text-mute mt-0.5">
                            {sub.lastSyncedAt
                              ? `Last synced ${formatDateTime(sub.lastSyncedAt)}`
                              : 'Pending initial sync'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggle(sub, 'isPaused')}
                          aria-pressed={sub.isPaused}
                          className="ch-btn-secondary !min-h-9 !px-3.5 !text-[13px]"
                        >
                          {sub.isPaused ? 'Resume' : 'Pause'}
                        </button>
                        {confirmUnfollowId === sub.id ? (
                          <div
                            className="flex items-center gap-2"
                            role="group"
                            aria-label={`Unfollow ${sub.fullName}`}
                          >
                            <span className="text-[13px] text-slate">Remove {sub.name}?</span>
                            <button
                              type="button"
                              onClick={() => handleDelete(sub.id)}
                              className="min-h-9 rounded-[4px] border border-alert px-3 text-[13px] font-semibold text-alert hover:bg-alert hover:text-white cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnfollowId(null)}
                              className="min-h-9 rounded-[4px] px-2.5 text-[13px] font-semibold text-slate hover:text-ink cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnfollowId(sub.id)}
                            className="min-h-9 rounded-[4px] px-3 text-[13px] font-semibold text-alert hover:bg-primary-tint/10 cursor-pointer"
                          >
                            Unfollow
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Signal Category Toggles */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          ['includeReleases', 'Releases'],
                          ['includePrs', 'PRs'],
                          ['includeIssues', 'Issues'],
                          ['includeSecurity', 'Security'],
                        ] as const
                      ).map(([field, label]) => (
                        <button
                          key={field}
                          type="button"
                          onClick={() => handleToggle(sub, field)}
                          aria-pressed={sub[field]}
                          className={`min-h-9 rounded-[4px] border px-3 text-[13px] font-semibold transition-colors cursor-pointer ${
                            sub[field]
                              ? 'border-primary bg-primary-tint/15 text-primary'
                              : 'border-hairline bg-canvas text-mute hover:text-ink'
                          }`}
                        >
                          {sub[field] ? `✓ ${label}` : label}
                        </button>
                      ))}
                    </div>

                    {/* Optional Topic Filter (Underline Input) */}
                    <div className="w-full border-t border-hairline-soft pt-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="min-w-0 flex-1 space-y-1">
                          <label
                            htmlFor={`topic-filter-${sub.id}`}
                            className="block text-[12px] font-semibold text-ink-true"
                          >
                            Topic filter <span className="font-normal text-mute">(optional)</span>
                          </label>
                          <input
                            id={`topic-filter-${sub.id}`}
                            name={`topic-filter-${sub.id}`}
                            type="text"
                            autoComplete="off"
                            spellCheck={false}
                            value={topicDrafts[sub.id] ?? sub.topicFilter ?? ''}
                            onChange={(e) =>
                              setTopicDrafts((prev) => ({ ...prev, [sub.id]: e.target.value }))
                            }
                            placeholder="e.g. breaking API changes or security fixes"
                            className="ch-input text-[14px]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveTopicFilter(sub, topicDrafts[sub.id] ?? sub.topicFilter ?? '')
                            }
                            disabled={
                              (topicDrafts[sub.id] ?? sub.topicFilter ?? '') ===
                              (sub.topicFilter ?? '')
                            }
                            className="ch-btn-secondary !min-h-9 !px-3.5 !text-[13px]"
                          >
                            Save Filter
                          </button>
                          {sub.topicFilter && (
                            <button
                              type="button"
                              onClick={() => handleSaveTopicFilter(sub, '')}
                              className="min-h-9 rounded-[4px] px-3 text-[13px] font-semibold text-mute hover:text-ink cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <SiteFooter user={user} onNavigate={onNavigate} />
    </div>
  )
}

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
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <LiquidNavbar
        user={user}
        activeRoute="/digests"
        onNavigate={onNavigate}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 bg-canvas">
        {/* Full-Bleed Chase Blue Header Band */}
        <section className="bg-primary text-white py-8 sm:py-10">
          <div className="ch-container flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="ch-eyebrow text-white/90">Archive</div>
              <h1 className="ch-heading-1 sm:text-[36px] text-white">Digest dispatches</h1>
              <p className="max-w-xl text-[15px] leading-relaxed text-white/90">
                Curated summaries of tagged releases, notable pull requests, high-signal issues, and
                security advisories.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start sm:self-end">
              <select
                aria-label="Filter digests by repository"
                value={selectedRepo}
                onChange={(e) => handleFilterChange(e.target.value)}
                className="min-h-11 max-w-full rounded-[4px] border border-white/60 bg-white px-3.5 text-[14px] font-semibold text-ink cursor-pointer"
              >
                <option value="">All repositories</option>
                {repos.map((r) => (
                  <option key={r.id} value={r.fullName}>
                    {r.fullName}
                  </option>
                ))}
              </select>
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
            </div>
          </div>
        </section>

        <div className="ch-container py-8 sm:py-10 space-y-6">
          {!loading && digests.length > 0 && (
            <div className="flex items-center gap-1 border-b border-hairline" role="group" aria-label="Digest cadence filter">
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
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-primary" />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {error && <ErrorBanner message={error} />}

          {loading ? (
            <div role="status" aria-live="polite" className="ch-card p-10 text-[14px] text-mute">
              Loading digests…
            </div>
          ) : visibleDigests.length === 0 ? (
            <div className="ch-card p-10 text-center space-y-3">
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
            <div className="space-y-5">
              {visibleDigests.map((digest, index) => (
                <article
                  key={digest.id}
                  className={`${
                    index === 0 ? 'ch-card-elevated' : 'ch-card'
                  } p-6 space-y-4`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-white">
                        {repoMonogram(digest.repoFullName)}
                      </div>
                      <a
                        href={`https://github.com/${digest.repoFullName}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 break-all ch-heading-4 text-primary hover:underline"
                      >
                        {digest.repoFullName}
                      </a>
                    </div>
                    <span className="ch-eyebrow ch-tabular border border-hairline px-2.5 py-1 text-charcoal rounded-[4px]">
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
                            className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className={`ch-eyebrow mt-0.5 shrink-0 ${typeColor}`}>
                                {item.eventType}
                              </span>
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="min-w-0 break-words text-[15px] leading-relaxed text-link-deep hover:underline"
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
                    <pre className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate font-sans">
                      {digest.summaryMarkdown}
                    </pre>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      <SiteFooter user={user} onNavigate={onNavigate} />
    </div>
  )
}

export function SettingsPage({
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
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [email, setEmail] = useState('')
  const [timezone, setTimezone] = useState('UTC')
  const [frequency, setFrequency] = useState<'DAILY' | 'WEEKLY'>('WEEKLY')
  const [hour, setHour] = useState('8')
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [linkingTelegram, setLinkingTelegram] = useState(false)
  const [verifyingTelegram, setVerifyingTelegram] = useState(false)
  const [unlinkingTelegram, setUnlinkingTelegram] = useState(false)
  const [confirmUnlinkTelegram, setConfirmUnlinkTelegram] = useState(false)
  const [tgLink, setTgLink] = useState<TelegramLink | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hourError, setHourError] = useState<string | null>(null)
  const [timezoneError, setTimezoneError] = useState<string | null>(null)

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        setSettings(s)
        setEmail(s.email ?? '')
        setTimezone(s.timezone)
        setFrequency(s.digestFrequency)
        setHour(String(s.preferredHour))
      })
      .catch((err: Error) => setError(`Could not load settings. ${err.message}`))
      .finally(() => setLoadingSettings(false))
  }, [])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setHourError(null)
    setTimezoneError(null)
    const preferredHour = Number(hour)
    if (!hour || !Number.isInteger(preferredHour) || preferredHour < 0 || preferredHour > 23) {
      const msg = 'Enter a preferred hour from 0 to 23.'
      setHourError(msg)
      setError(msg)
      return
    }
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: timezone }).format()
    } catch {
      const msg = 'Enter a valid IANA timezone, such as UTC or Asia/Kolkata.'
      setTimezoneError(msg)
      setError(msg)
      return
    }
    setSaving(true)
    try {
      const updated = await api.updateSettings({
        email,
        timezone,
        digestFrequency: frequency,
        preferredHour,
      })
      setSettings(updated)
      setNotice('Settings saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const handleCreateTelegramLink = async () => {
    setError(null)
    setNotice(null)
    setLinkingTelegram(true)
    try {
      const link = await api.createTelegramLink()
      setTgLink(link)
      setNotice('Telegram link created. Open Telegram and send the command below.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Telegram link')
    } finally {
      setLinkingTelegram(false)
    }
  }

  const handleVerifyTelegram = async () => {
    setError(null)
    setNotice(null)
    setVerifyingTelegram(true)
    try {
      const updated = await api.verifyTelegramLink()
      setSettings(updated)
      setTgLink(null)
      setNotice('Telegram connected!')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setVerifyingTelegram(false)
    }
  }

  const handleUnlinkTelegram = async () => {
    setError(null)
    setNotice(null)
    setUnlinkingTelegram(true)
    try {
      const updated = await api.unlinkTelegram()
      setSettings(updated)
      setConfirmUnlinkTelegram(false)
      setNotice('Telegram disconnected.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink Telegram')
    } finally {
      setUnlinkingTelegram(false)
    }
  }

  const handleSendTest = async () => {
    setError(null)
    setNotice(null)
    setSendingTest(true)
    try {
      const res = await api.sendTestDigest()
      setNotice(
        `${res.message} (Email: ${res.emailSent ? 'sent' : 'skipped'}, Telegram: ${
          res.telegramSent ? 'sent' : 'skipped'
        })`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test digest')
    } finally {
      setSendingTest(false)
    }
  }

  return (
    <div className="bg-canvas text-ink flex min-h-screen flex-1 flex-col">
      <LiquidNavbar
        user={user}
        activeRoute="/settings"
        onNavigate={onNavigate}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 bg-canvas">
        {/* Full-Bleed Chase Blue Header Band */}
        <section className="bg-primary text-white py-8 sm:py-10">
          <div className="ch-container space-y-2">
            <div className="ch-eyebrow text-white/90">Delivery &amp; Cadence</div>
            <h1 className="ch-heading-1 sm:text-[36px] text-white">Schedule &amp; channels</h1>
            <p className="max-w-xl text-[15px] leading-relaxed text-white/90">
              Configure when and where you receive your curated repository digests.
            </p>
          </div>
        </section>

        <div className="ch-container py-8 sm:py-10 space-y-6">
          {notice && <NoticeBanner message={notice} />}
          {error && <ErrorBanner message={error} />}
          {loadingSettings && (
            <div role="status" aria-live="polite" className="ch-card p-6 text-[14px] text-mute">
              Loading delivery settings…
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left summary column */}
            <aside className="lg:col-span-4 space-y-5">
              <div className="ch-card p-6 space-y-4">
                <div className="ch-eyebrow text-mute">Channel Status</div>
                <div className="divide-y divide-hairline-soft border-t border-hairline-soft">
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-slate">Account</span>
                    <span className="text-[14px] font-semibold text-ink">@{user.username}</span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-slate">Email (Resend)</span>
                    <span
                      className={`ch-eyebrow ${email ? 'text-open-green' : 'text-mute'}`}
                    >
                      {email ? 'Configured' : 'Unset'}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-slate">Telegram Bot</span>
                    <span
                      className={`ch-eyebrow ${
                        settings?.telegramLinked ? 'text-open-green' : 'text-mute'
                      }`}
                    >
                      {settings?.telegramLinked ? 'Connected' : 'Not linked'}
                    </span>
                  </div>
                  <div className="pt-3 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-slate">Schedule</span>
                    <span className="ch-tabular text-right text-[13px] font-semibold text-ink">
                      {frequency === 'WEEKLY' ? 'Weekly' : 'Daily'} ·{' '}
                      {hour ? `${hour.padStart(2, '0')}:00` : 'Choose hour'} {timezone}
                    </span>
                  </div>
                </div>
              </div>

              <div className="ch-disclosure-block ch-disclosure space-y-2">
                <p className="font-bold text-ink">Delivery Disclosure</p>
                <p>
                  Digests dispatch during the configured preferred hour in your IANA timezone.
                  Use &ldquo;Send Test Digest Now&rdquo; to verify your Email or Telegram channel
                  immediately.
                </p>
              </div>
            </aside>

            {/* Right forms column */}
            <div className="lg:col-span-8 space-y-6">
              <form
                onSubmit={handleSave}
                aria-busy={saving}
                className="ch-card-elevated p-6 space-y-6"
              >
                <div className="border-b border-hairline-soft pb-3">
                  <h2 className="ch-heading-4 text-primary">Schedule &amp; Email Preferences</h2>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="delivery-email"
                    className="block text-[13px] font-semibold text-ink-true"
                  >
                    Email Address (Resend)
                  </label>
                  <input
                    id="delivery-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    disabled={loadingSettings || !settings}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="ch-input"
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <label
                      htmlFor="digest-frequency"
                      className="block text-[13px] font-semibold text-ink-true"
                    >
                      Frequency
                    </label>
                    <select
                      id="digest-frequency"
                      name="digest-frequency"
                      disabled={loadingSettings || !settings}
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as 'DAILY' | 'WEEKLY')}
                      className="ch-select"
                    >
                      <option value="DAILY">Daily</option>
                      <option value="WEEKLY">Weekly (Mondays)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="preferred-hour"
                      className="block text-[13px] font-semibold text-ink-true"
                    >
                      Preferred Hour (0–23)
                    </label>
                    <input
                      id="preferred-hour"
                      name="preferred-hour"
                      type="number"
                      min={0}
                      max={23}
                      required
                      aria-invalid={hourError ? true : undefined}
                      disabled={loadingSettings || !settings}
                      value={hour}
                      onChange={(e) => {
                        setHour(e.target.value)
                        if (hourError) setHourError(null)
                      }}
                      className={`ch-input ch-tabular ${hourError ? 'ch-input-error' : ''}`}
                    />
                    {hourError && (
                      <p role="alert" className="text-[12px] font-semibold text-error pt-1">
                        {hourError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="digest-timezone"
                      className="block text-[13px] font-semibold text-ink-true"
                    >
                      Timezone (IANA)
                    </label>
                    <input
                      id="digest-timezone"
                      name="timezone"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      list="common-timezones"
                      aria-invalid={timezoneError ? true : undefined}
                      disabled={loadingSettings || !settings}
                      required
                      value={timezone}
                      onChange={(e) => {
                        setTimezone(e.target.value)
                        if (timezoneError) setTimezoneError(null)
                      }}
                      placeholder="UTC or Asia/Kolkata"
                      className={`ch-input ${timezoneError ? 'ch-input-error' : ''}`}
                    />
                    {timezoneError && (
                      <p role="alert" className="text-[12px] font-semibold text-error pt-1">
                        {timezoneError}
                      </p>
                    )}
                    <datalist id="common-timezones">
                      <option value="UTC" />
                      <option value="Asia/Kolkata" />
                      <option value="America/Los_Angeles" />
                      <option value="America/New_York" />
                      <option value="Europe/London" />
                    </datalist>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-5">
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sendingTest || loadingSettings || !settings}
                    className="ch-btn-secondary"
                  >
                    {sendingTest ? 'Sending…' : 'Send Test Digest Now'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || loadingSettings || !settings}
                    className="ch-btn-primary"
                  >
                    {saving ? 'Saving…' : 'Save Settings'}
                  </button>
                </div>
              </form>

              <div className="ch-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="ch-heading-4 text-primary">Telegram Bot Delivery</h2>
                    <p className="text-[14px] text-slate">
                      Receive digests directly in Telegram alongside or instead of email.
                    </p>
                  </div>

                  {settings?.telegramLinked ? (
                    confirmUnlinkTelegram ? (
                      <div
                        className="flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Confirm Telegram disconnect"
                      >
                        <span className="text-[13px] text-slate">Disconnect Telegram?</span>
                        <button
                          type="button"
                          onClick={handleUnlinkTelegram}
                          disabled={unlinkingTelegram}
                          className="min-h-10 rounded-[4px] border border-alert px-3.5 text-[13px] font-semibold text-alert hover:bg-alert hover:text-white cursor-pointer"
                        >
                          {unlinkingTelegram ? 'Disconnecting…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkTelegram(false)}
                          disabled={unlinkingTelegram}
                          className="ch-btn-secondary !min-h-10 !px-3.5 !text-[13px]"
                        >
                          Keep connected
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlinkTelegram(true)}
                        className="min-h-10 self-start rounded-[4px] border border-alert px-4 text-[14px] font-semibold text-alert hover:bg-alert hover:text-white cursor-pointer"
                      >
                        Disconnect
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={handleCreateTelegramLink}
                      disabled={linkingTelegram || loadingSettings || !settings}
                      className="ch-btn-primary self-start"
                    >
                      {linkingTelegram ? 'Creating link…' : 'Connect Telegram'}
                    </button>
                  )}
                </div>

                {settings?.telegramLinked && (
                  <div className="ch-eyebrow text-open-green">
                    ✓ Telegram is linked and active
                  </div>
                )}

                {tgLink && (
                  <div className="rounded-[4px] border border-hairline bg-canvas p-4 space-y-4 text-[14px] text-ink">
                    <div className="space-y-2 break-words">
                      <p>
                        1. Open{' '}
                        {tgLink.deepLink ? (
                          <a
                            href={tgLink.deepLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-link underline underline-offset-2"
                          >
                            the Telegram bot
                          </a>
                        ) : (
                          <span>your Telegram bot</span>
                        )}{' '}
                        and send{' '}
                        <code className="break-all rounded-[4px] border border-hairline bg-canvas px-2 py-0.5 text-[13px] font-semibold text-ink">
                          /start {tgLink.token}
                        </code>
                        .
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyTelegram}
                      disabled={verifyingTelegram}
                      className="ch-btn-primary"
                    >
                      {verifyingTelegram ? 'Verifying…' : 'Verify Telegram Connection'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter user={user} onNavigate={onNavigate} />
    </div>
  )
}
