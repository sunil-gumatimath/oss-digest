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
} from './LiquidChrome'

function NoticeBanner({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" className="rounded-[16px] border border-hairline bg-surface-card px-4 py-3 text-[14px] font-medium text-body">
      {message}
    </div>
  )
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div role="alert" aria-live="polite" className="break-words rounded-[16px] border border-hairline bg-surface-card px-4 py-3 text-[14px] font-medium text-[var(--semantic-down)]">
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

      <main id="main-content" tabIndex={-1} className="flex-1 bg-surface-soft">
        <div className="cb-container py-10 sm:py-14 space-y-8">
          {/* Page Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <SectionLabel accentDot>Subscriptions</SectionLabel>
              <h1 className="cb-display-md text-balance text-[32px] sm:text-[44px] text-ink">
                Repositories you follow
              </h1>
              <p className="max-w-xl text-[15px] leading-relaxed text-body">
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
                className="cb-btn-secondary"
              >
                {syncing ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                type="button"
                onClick={handleOpenStars}
                aria-expanded={showStars}
                aria-controls="github-stars-importer"
                className="cb-btn-secondary"
              >
                {showStars ? 'Hide GitHub Stars' : 'Import GitHub Stars'}
              </button>
            </div>
          </div>

          {/* 4-column Telemetry Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-[24px] border border-hairline bg-surface-card p-6">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                Followed
              </div>
              <div className="cb-number mt-2 text-[28px] text-ink">{subscriptions.length}</div>
            </div>
            <div className="rounded-[24px] border border-hairline bg-surface-card p-6">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                Active
              </div>
              <div className="cb-number mt-2 text-[28px] text-ink">
                {activeCount}
              </div>
            </div>
            <div className="rounded-[24px] border border-hairline bg-surface-card p-6">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                Paused
              </div>
              <div className="cb-number mt-2 text-[28px] text-ink">{pausedCount}</div>
            </div>
            <div className="rounded-[24px] border border-hairline bg-surface-card p-6">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                Last Sync
              </div>
                <div className="cb-number mt-3 text-[16px] text-ink">
                {latestSync ? formatTime(latestSync) : 'Pending'}
              </div>
            </div>
          </div>

          {/* Add Repository Card */}
          <form
            onSubmit={handleAddRepo}
            className="rounded-[24px] border border-hairline bg-surface-card p-5 sm:p-8"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="min-w-0 flex-1">
                <label htmlFor="repository-slug" className="sr-only">GitHub repository</label>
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
                  placeholder="owner/repo, e.g. vercel/next.js…"
                  className="cb-input w-full font-mono text-[14px]"
                />
              </div>
              <button type="submit" disabled={submitting} className="cb-btn-primary sm:self-end">
                <span>{submitting ? 'Adding…' : 'Follow Repository'}</span>
                <ArrowRightIcon className="size-4" />
              </button>
            </div>
          </form>

          {syncMessage && <NoticeBanner message={syncMessage} />}
          {error && <ErrorBanner message={error} />}

          {/* GitHub Stars Importer */}
          {showStars && (
            <div id="github-stars-importer" className="rounded-[24px] border border-hairline bg-surface-card p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-hairline-soft pb-4">
                <div className="flex items-center gap-3">
                  <SectionLabel accentDot>GitHub Stars</SectionLabel>
                  <span className="cb-number text-[13px] text-muted">
                    {filteredStars.length} shown
                  </span>
                </div>
                <input
                  aria-label="Filter starred repositories"
                  name="star-filter"
                  type="search"
                  autoComplete="off"
                  value={starQuery}
                  onChange={(e) => setStarQuery(e.target.value)}
                  placeholder="Filter starred repos…"
                  className="cb-search-pill sm:w-72"
                />
              </div>

              {loadingStars ? (
              <div role="status" aria-live="polite" className="py-6 text-[14px] text-muted">Loading your GitHub stars…</div>
              ) : filteredStars.length === 0 ? (
                <div className="py-4 text-[14px] text-body">
                  No matching starred public repositories found.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                  {filteredStars.map((star) => {
                    const alreadyFollowed = followedNames.has(star.fullName.toLowerCase())
                    return (
                      <div
                        key={star.fullName}
                        className="flex items-center justify-between gap-3 rounded-[16px] border border-hairline-soft bg-surface-soft/50 p-4"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[13px] font-medium text-ink">
                            {star.fullName}
                          </div>
                          {star.description && (
                            <div className="truncate text-[13px] text-body mt-0.5">
                              {star.description}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={alreadyFollowed || submitting}
                          onClick={() => followRepo(star.fullName)}
                          className={`min-h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                            alreadyFollowed
                              ? 'bg-surface-strong text-muted cursor-default'
                              : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-active)]'
                          }`}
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

          {/* Filter Pills */}
          {!loading && subscriptions.length > 0 && (
            <div className="flex items-center gap-2">
              {(['ALL', 'ACTIVE', 'PAUSED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  aria-pressed={statusFilter === tab}
                  className={`min-h-11 rounded-full px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-[var(--ink)] text-[var(--canvas)]'
                      : 'bg-surface-card border border-hairline text-body hover:text-ink'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'ACTIVE' ? 'Active' : 'Paused'}
                </button>
              ))}
            </div>
          )}

          {/* Subscriptions List */}
          {loading ? (
            <div role="status" aria-live="polite" className="rounded-[24px] border border-hairline bg-surface-card p-10 text-[14px] text-muted">
              Loading subscriptions…
            </div>
          ) : filteredSubscriptions.length === 0 ? (
            <div className="rounded-[24px] border border-hairline bg-surface-card p-12 text-center space-y-2">
              <div className="text-[18px] font-semibold text-ink">
                {subscriptions.length === 0
                  ? 'No repositories followed yet.'
                  : 'No repositories match this filter.'}
              </div>
              <p className="text-[14px] text-body">
                {subscriptions.length === 0
                  ? 'Enter an owner/repo slug above or import directly from your GitHub Stars.'
                  : 'Switch the status filter above to view your other followed repositories.'}
              </p>
            </div>
          ) : (
            <div className="rounded-[24px] border border-hairline bg-surface-card overflow-hidden">
              <div className="divide-y divide-hairline-soft">
                {filteredSubscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-4 px-5 py-5 sm:px-8"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-strong text-[12px] font-semibold text-ink">
                        {repoMonogram(sub.fullName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <a
                            href={`https://github.com/${sub.fullName}`}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate text-[16px] font-semibold text-ink transition-colors hover:text-[var(--link)]"
                          >
                            {sub.fullName}
                          </a>
                          <span
                            className={`cb-number text-[12px] ${
                              sub.isPaused ? 'text-muted' : 'text-[var(--semantic-up)]'
                            }`}
                          >
                            {sub.isPaused ? 'PAUSED' : 'ACTIVE'}
                          </span>
                        </div>
                        <div className="cb-number text-[12px] text-muted mt-1">
                          {sub.lastSyncedAt
                            ? `Synced ${formatDateTime(sub.lastSyncedAt)}`
                            : 'Pending initial sync'}
                        </div>
                      </div>
                    </div>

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
                          className={`min-h-11 rounded-full border px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                            sub[field]
                              ? 'border-hairline bg-surface-strong text-ink'
                              : 'border-transparent bg-canvas text-muted hover:bg-surface-soft hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      ))}

                      <span className="hidden sm:inline-block h-5 w-px bg-hairline mx-1" aria-hidden="true" />

                      <button
                        type="button"
                        onClick={() => handleToggle(sub, 'isPaused')}
                        aria-pressed={sub.isPaused}
                        className="min-h-11 rounded-full border border-hairline bg-canvas px-4 text-[13px] font-semibold text-ink transition-colors hover:bg-surface-strong cursor-pointer"
                      >
                        {sub.isPaused ? 'Resume' : 'Pause'}
                      </button>
                      {confirmUnfollowId === sub.id ? (
                        <div className="flex items-center gap-2" role="group" aria-label={`Unfollow ${sub.fullName}`}>
                          <span className="text-[13px] text-body">Remove {sub.name}?</span>
                          <button
                            type="button"
                            onClick={() => handleDelete(sub.id)}
                            className="min-h-11 rounded-full px-3 text-[13px] font-semibold text-[var(--semantic-down)] hover:bg-surface-soft cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnfollowId(null)}
                            className="min-h-11 rounded-full px-3 text-[13px] font-semibold text-body hover:bg-surface-soft hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnfollowId(sub.id)}
                          className="min-h-11 rounded-full px-3 text-[13px] font-semibold text-[var(--semantic-down)] transition-colors hover:bg-surface-soft cursor-pointer"
                        >
                          Unfollow
                        </button>
                      )}
                    </div>

                    <div className="w-full border-t border-hairline-soft pt-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="min-w-0 flex-1 space-y-2">
                          <label htmlFor={`topic-filter-${sub.id}`} className="block text-[13px] font-semibold text-ink">
                            Topic filter <span className="font-normal text-muted">(optional)</span>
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
                            placeholder="For example, breaking API changes or security fixes…"
                            className="cb-input w-full text-[14px]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveTopicFilter(sub, topicDrafts[sub.id] ?? sub.topicFilter ?? '')
                          }
                          disabled={(topicDrafts[sub.id] ?? sub.topicFilter ?? '') === (sub.topicFilter ?? '')}
                          className="cb-btn-secondary"
                        >
                          Save Filter
                        </button>
                        {sub.topicFilter && (
                          <button
                            type="button"
                            onClick={() => handleSaveTopicFilter(sub, '')}
                            className="min-h-11 rounded-full px-4 text-[13px] font-semibold text-body transition-colors hover:bg-surface-soft hover:text-ink cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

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

      <main id="main-content" tabIndex={-1} className="flex-1 bg-surface-soft">
        <div className="cb-container py-10 sm:py-14 space-y-8">
          {/* Page Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <SectionLabel accentDot>Archive</SectionLabel>
              <h1 className="cb-display-md text-balance text-[32px] sm:text-[44px] text-ink">
                Digest dispatches
              </h1>
              <p className="max-w-xl text-[15px] leading-relaxed text-body">
                Curated summaries of tagged releases, notable pull requests, high-signal issues, and
                security advisories.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-end">
              <select
                aria-label="Filter digests by repository"
                value={selectedRepo}
                onChange={(e) => handleFilterChange(e.target.value)}
                className="min-h-11 max-w-full rounded-full border border-hairline bg-surface-card px-4 text-[14px] font-semibold text-ink focus-visible:border-[var(--primary)] focus-visible:outline-none cursor-pointer"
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
                className="cb-btn-primary"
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

          {!loading && digests.length > 0 && (
            <div className="flex items-center gap-2">
              {(['ALL', 'WEEKLY', 'DAILY'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setPeriodFilter(period)}
                  aria-pressed={periodFilter === period}
                  className={`min-h-11 rounded-full px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                    periodFilter === period
                      ? 'bg-[var(--ink)] text-[var(--canvas)]'
                      : 'bg-surface-card border border-hairline text-body hover:text-ink'
                  }`}
                >
                  {period === 'ALL' ? 'All periods' : period === 'WEEKLY' ? 'Weekly' : 'Daily'}
                </button>
              ))}
            </div>
          )}

          {error && <ErrorBanner message={error} />}

          {loading ? (
            <div role="status" aria-live="polite" className="rounded-[24px] border border-hairline bg-surface-card p-10 text-[14px] text-muted">
              Loading digests…
            </div>
          ) : visibleDigests.length === 0 ? (
            <div className="rounded-[24px] border border-hairline bg-surface-card p-8 text-center sm:p-12">
              <h2 className="text-[18px] font-semibold text-ink">
                {digests.length === 0
                  ? selectedRepo
                    ? `No digests for ${selectedRepo}`
                    : 'No digests yet'
                  : 'No digests match these filters'}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-[14px] leading-relaxed text-body">
                {digests.length === 0
                  ? selectedRepo
                    ? 'Try another repository or clear the repository filter to see your full archive.'
                    : 'Sync your followed repositories, then generate a digest to start your archive.'
                  : 'Choose a different repository or period to see more dispatches.'}
              </p>
              {digests.length === 0 && !selectedRepo && (
                <button type="button" onClick={() => onNavigate('/repos')} className="cb-btn-secondary mt-5">
                  View repositories
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {visibleDigests.map((digest) => (
                <article
                  key={digest.id}
                  className="rounded-[24px] border border-hairline bg-surface-card p-6 sm:p-8 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-strong text-[12px] font-semibold text-ink">
                        {repoMonogram(digest.repoFullName)}
                      </div>
                      <a
                        href={`https://github.com/${digest.repoFullName}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 break-all text-[18px] font-semibold text-ink transition-colors hover:text-[var(--link)]"
                      >
                        {digest.repoFullName}
                      </a>
                    </div>
                    <span className="cb-badge cb-number max-w-full break-words">
                      {digest.periodType === 'WEEKLY' ? 'Weekly' : 'Daily'} · {formatDate(digest.periodStart)} –{' '}
                      {formatDate(digest.periodEnd)}
                    </span>
                  </div>

                  {digest.highlights.length > 0 ? (
                    <ul className="divide-y divide-hairline-soft">
                      {digest.highlights.map((item, idx) => {
                        const upperType = item.eventType.toUpperCase()
                        const typeColor =
                          upperType.includes('SECURITY') || upperType.includes('CVE')
                          ? 'text-[var(--semantic-down)]'
                            : upperType.includes('RELEASE')
                              ? 'text-[var(--semantic-up)]'
                              : 'text-muted'
                        return (
                          <li
                            key={idx}
                            className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                className={`cb-number mt-0.5 shrink-0 text-[12px] uppercase ${typeColor}`}
                              >
                                {item.eventType}
                              </span>
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="min-w-0 break-words text-[15px] leading-relaxed text-ink transition-colors hover:text-[var(--link)]"
                              >
                                {item.title}
                              </a>
                            </div>
                            {item.publishedAt && (
                              <time className="cb-number shrink-0 text-[12px] text-muted">
                                {formatDate(item.publishedAt)}
                              </time>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <pre className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-body font-sans">
                      {digest.summaryMarkdown}
                    </pre>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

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
    const preferredHour = Number(hour)
    if (!hour || !Number.isInteger(preferredHour) || preferredHour < 0 || preferredHour > 23) {
      setError('Enter a preferred hour from 0 to 23.')
      return
    }
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: timezone }).format()
    } catch {
      setError('Enter a valid IANA timezone, such as UTC or Asia/Kolkata.')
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

      <main id="main-content" tabIndex={-1} className="flex-1 bg-surface-soft">
        <div className="cb-container py-10 sm:py-14 space-y-8">
          <div className="space-y-3">
            <SectionLabel accentDot>Delivery &amp; Cadence</SectionLabel>
            <h1 className="cb-display-md text-balance text-[32px] sm:text-[44px] text-ink">
              Schedule &amp; channels
            </h1>
            <p className="max-w-xl text-[15px] leading-relaxed text-body">
              Configure when and where you receive your curated repository digests.
            </p>
          </div>

          {notice && <NoticeBanner message={notice} />}
          {error && <ErrorBanner message={error} />}
          {loadingSettings && (
            <div role="status" aria-live="polite" className="rounded-[24px] border border-hairline bg-surface-card p-8 text-[14px] text-muted">
              Loading delivery settings…
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left summary column */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="rounded-[24px] border border-hairline bg-surface-card p-6 sm:p-8 space-y-4">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                  Channel Status
                </div>
                <div className="divide-y divide-hairline-soft border-t border-hairline-soft">
                  <div className="py-3.5 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-body">Account</span>
                    <span className="cb-number text-[13px] text-ink">@{user.username}</span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-body">Email (Resend)</span>
                    <span
                      className={`cb-number text-[12px] uppercase ${
                        email ? 'text-[var(--semantic-up)]' : 'text-muted'
                      }`}
                    >
                      {email ? 'Configured' : 'Unset'}
                    </span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-body">Telegram Bot</span>
                    <span
                      className={`cb-number text-[12px] uppercase ${
                        settings?.telegramLinked ? 'text-[var(--semantic-up)]' : 'text-muted'
                      }`}
                    >
                      {settings?.telegramLinked ? 'Connected' : 'Not linked'}
                    </span>
                  </div>
                  <div className="pt-3.5 flex items-center justify-between gap-2">
                    <span className="text-[14px] text-body">Schedule</span>
                    <span className="cb-number break-words text-right text-[13px] text-ink">
                      {frequency === 'WEEKLY' ? 'Weekly' : 'Daily'} · {hour ? `${hour.padStart(2, '0')}:00` : 'Choose hour'} {timezone}
                    </span>
                  </div>
                </div>
              </div>
            </aside>

            {/* Right forms column */}
            <div className="lg:col-span-8 space-y-6">
              <form
                onSubmit={handleSave}
                aria-busy={saving}
                className="rounded-[24px] border border-hairline bg-surface-card p-6 sm:p-8 space-y-6"
              >
                <div className="space-y-2">
                  <label htmlFor="delivery-email" className="block text-[13px] font-semibold text-ink">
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
                    placeholder="name@example.com…"
                    className="cb-input w-full"
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="digest-frequency" className="block text-[13px] font-semibold text-ink">Frequency</label>
                    <select
                      id="digest-frequency"
                      name="digest-frequency"
                      disabled={loadingSettings || !settings}
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as 'DAILY' | 'WEEKLY')}
                      className="cb-input w-full"
                    >
                      <option value="DAILY">Daily</option>
                      <option value="WEEKLY">Weekly (Mondays)</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="preferred-hour" className="block text-[13px] font-semibold text-ink">
                      Preferred Hour (0–23)
                    </label>
                    <input
                      id="preferred-hour"
                      name="preferred-hour"
                      type="number"
                      min={0}
                      max={23}
                      required
                      disabled={loadingSettings || !settings}
                      value={hour}
                      onChange={(e) => setHour(e.target.value)}
                      className="cb-input w-full cb-number"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="digest-timezone" className="block text-[13px] font-semibold text-ink">
                      Timezone (IANA)
                    </label>
                    <input
                      id="digest-timezone"
                      name="timezone"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      list="common-timezones"
                      disabled={loadingSettings || !settings}
                      required
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      placeholder="UTC or Asia/Kolkata…"
                      className="cb-input w-full font-mono text-[14px]"
                    />
                    <datalist id="common-timezones">
                      <option value="UTC" />
                      <option value="Asia/Kolkata" />
                      <option value="America/Los_Angeles" />
                      <option value="America/New_York" />
                      <option value="Europe/London" />
                    </datalist>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline-soft pt-6">
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sendingTest || loadingSettings || !settings}
                    className="cb-btn-secondary"
                  >
                    {sendingTest ? 'Sending…' : 'Send Test Digest Now'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || loadingSettings || !settings}
                    className="cb-btn-primary"
                  >
                    {saving ? 'Saving…' : 'Save Settings'}
                  </button>
                </div>
              </form>

              <div className="rounded-[24px] border border-hairline bg-surface-card p-6 sm:p-8 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-[18px] font-semibold text-ink">Telegram Bot Delivery</h2>
                    <p className="text-[14px] text-body">
                      Receive digests directly in Telegram alongside or instead of email.
                    </p>
                  </div>

                  {settings?.telegramLinked ? (
                    confirmUnlinkTelegram ? (
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm Telegram disconnect">
                        <span className="text-[13px] text-body">Disconnect Telegram?</span>
                        <button
                          type="button"
                          onClick={handleUnlinkTelegram}
                          disabled={unlinkingTelegram}
                          className="cb-btn-secondary !text-[var(--semantic-down)]"
                        >
                          {unlinkingTelegram ? 'Disconnecting…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkTelegram(false)}
                          disabled={unlinkingTelegram}
                          className="cb-btn-secondary"
                        >
                          Keep connected
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlinkTelegram(true)}
                        className="cb-btn-secondary self-start !text-[var(--semantic-down)]"
                      >
                        Disconnect
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={handleCreateTelegramLink}
                      disabled={linkingTelegram || loadingSettings || !settings}
                      className="cb-btn-secondary self-start"
                    >
                      {linkingTelegram ? 'Creating link…' : 'Connect Telegram'}
                    </button>
                  )}
                </div>

                {settings?.telegramLinked && (
                  <div className="cb-number text-[13px] text-[var(--semantic-up)]">
                    Telegram is linked and active.
                  </div>
                )}

                {tgLink && (
                  <div className="rounded-[16px] border border-hairline-soft bg-surface-soft p-5 space-y-4 text-[14px] text-body">
                    <div className="space-y-2 break-words">
                      <p>
                      1. Open{' '}
                      {tgLink.deepLink ? (
                        <a
                          href={tgLink.deepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[var(--link)] underline underline-offset-4"
                        >
                          the Telegram bot
                        </a>
                      ) : (
                        <span>your Telegram bot</span>
                      )}{' '}
                      and send{' '}
                      <code className="break-all rounded-[8px] border border-hairline bg-surface-card px-2 py-0.5 font-mono text-[13px] text-ink">
                        /start {tgLink.token}
                      </code>
                      .
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyTelegram}
                      disabled={verifyingTelegram}
                      className="cb-btn-primary"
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

    </div>
  )
}
