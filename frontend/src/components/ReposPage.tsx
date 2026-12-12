import { FormEvent, useEffect, useState } from 'react'
import { api, StarredRepo, Subscription, User } from '../api'
import { ArrowRightIcon } from './Icons'
import {
  ErrorBanner,
  formatDateTime,
  formatTime,
  NoticeBanner,
  repoMonogram,
  Route,
  SectionLabel,
  WorkspaceFrame,
} from './Layout'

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
  const [expandedTopicId, setExpandedTopicId] = useState<number | null>(null)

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

  useEffect(() => {
    if (!showStars) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowStars(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showStars])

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
      setExpandedTopicId(null)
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
    <WorkspaceFrame
      user={user}
      activeRoute="/repos"
      onNavigate={onNavigate}
      onLogout={onLogout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      eyebrow="Subscriptions"
      title="Repositories you follow"
      subtitle="Choose which public GitHub repositories and signal categories feed into your scheduled digests."
      headerActions={
        <>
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
            aria-controls="github-stars-modal"
            className="ch-btn-on-blue-outline"
          >
            Import GitHub Stars
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Hairline-divided Account Balance Style Summary Bar */}
        <div className="ch-card grid grid-cols-2 divide-y divide-hairline sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="ch-eyebrow text-mute">Followed</div>
            <div className="ch-display-lg ch-tabular mt-1.5 text-primary">
              {subscriptions.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="ch-eyebrow text-mute">Active</div>
            <div className="ch-display-lg ch-tabular mt-1.5 text-open-green">{activeCount}</div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="ch-eyebrow text-mute">Paused</div>
            <div className="ch-display-lg ch-tabular mt-1.5 text-slate">{pausedCount}</div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="ch-eyebrow text-mute">Last Sync</div>
            <div className="ch-heading-4 ch-tabular mt-2.5 text-ink">
              {latestSync ? formatTime(latestSync) : 'Pending'}
            </div>
          </div>
        </div>

        {syncMessage && <NoticeBanner message={syncMessage} />}
        {error && <ErrorBanner message={error} />}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Main Repository Ledger */}
          <div className="lg:col-span-8 space-y-4">
            {!loading && subscriptions.length > 0 && (
              <div
                className="flex items-center gap-1 border-b border-hairline"
                role="group"
                aria-label="Subscription status filter"
              >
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
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-primary"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            {loading ? (
              <div role="status" aria-live="polite" className="ch-card p-8 text-[14px] text-mute">
                Loading subscriptions…
              </div>
            ) : filteredSubscriptions.length === 0 ? (
              <div className="ch-empty-state text-center space-y-2">
                <div className="ch-heading-4 text-ink">
                  {subscriptions.length === 0
                    ? 'No repositories followed yet.'
                    : 'No repositories match this filter.'}
                </div>
                <p className="text-[14px] text-slate">
                  {subscriptions.length === 0
                    ? 'Add an owner/repo slug on the right or import directly from your GitHub Stars.'
                    : 'Switch the status tab above to view your other followed repositories.'}
                </p>
              </div>
            ) : (
              <div className="ch-card overflow-hidden">
                <div className="divide-y divide-hairline">
                  {filteredSubscriptions.map((sub) => {
                    const topicOpen = expandedTopicId === sub.id
                    return (
                      <div key={sub.id} className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-white">
                              {repoMonogram(sub.fullName)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <a
                                  href={`https://github.com/${sub.fullName}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="truncate text-[15px] font-semibold text-primary hover:underline"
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
                                {sub.topicFilter && (
                                  <span className="rounded-[4px] border border-hairline bg-canvas px-2 py-0.5 text-[11px] font-semibold text-charcoal">
                                    Topic: {sub.topicFilter}
                                  </span>
                                )}
                              </div>
                              <div className="ch-tabular mt-0.5 text-[12px] text-mute">
                                {sub.lastSyncedAt
                                  ? `Last synced ${formatDateTime(sub.lastSyncedAt)}`
                                  : 'Pending initial sync'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              aria-expanded={topicOpen}
                              onClick={() => setExpandedTopicId(topicOpen ? null : sub.id)}
                              className="ch-btn-secondary !min-h-8 !px-2.5 !text-[12px]"
                            >
                              {topicOpen ? 'Close topic' : sub.topicFilter ? 'Edit topic' : 'Topic'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggle(sub, 'isPaused')}
                              aria-pressed={sub.isPaused}
                              className="ch-btn-secondary !min-h-8 !px-2.5 !text-[12px]"
                            >
                              {sub.isPaused ? 'Resume' : 'Pause'}
                            </button>
                            {confirmUnfollowId === sub.id ? (
                              <div
                                className="flex items-center gap-1.5"
                                role="group"
                                aria-label={`Unfollow ${sub.fullName}`}
                              >
                                <span className="text-[12px] text-slate">Remove?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(sub.id)}
                                  className="min-h-8 rounded-[4px] border border-alert px-2.5 text-[12px] font-semibold text-alert hover:bg-alert hover:text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmUnfollowId(null)}
                                  className="min-h-8 rounded-[4px] px-2 text-[12px] font-semibold text-slate hover:text-ink cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmUnfollowId(sub.id)}
                                className="min-h-8 rounded-[4px] px-2 text-[12px] font-semibold text-alert hover:bg-primary-tint/10 cursor-pointer"
                              >
                                Unfollow
                              </button>
                            )}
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
                              className={`min-h-8 rounded-[4px] border px-2.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                                sub[field]
                                  ? 'border-primary bg-primary-tint/15 text-primary'
                                  : 'border-hairline bg-canvas text-mute hover:text-ink'
                              }`}
                            >
                              {sub[field] ? `✓ ${label}` : label}
                            </button>
                          ))}
                        </div>

                        {topicOpen && (
                          <div className="border-t border-hairline-soft pt-3">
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
                                    setTopicDrafts((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. breaking API changes or security fixes"
                                  className="ch-input text-[14px]"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveTopicFilter(
                                      sub,
                                      topicDrafts[sub.id] ?? sub.topicFilter ?? '',
                                    )
                                  }
                                  disabled={
                                    (topicDrafts[sub.id] ?? sub.topicFilter ?? '') ===
                                    (sub.topicFilter ?? '')
                                  }
                                  className="ch-btn-primary !min-h-9 !px-3.5 !text-[13px]"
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
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Action Rail */}
          <aside className="lg:col-span-4 space-y-5">
            <form onSubmit={handleAddRepo} className="ch-card-elevated p-5 sm:p-6 space-y-4">
              <div className="border-b border-hairline-soft pb-3">
                <h2 className="ch-heading-4 text-primary">Add Repository</h2>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="repository-slug"
                  className="block text-[13px] font-semibold text-ink-true"
                >
                  Public GitHub repository slug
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
              <button type="submit" disabled={submitting} className="ch-btn-primary w-full">
                <span>{submitting ? 'Adding…' : 'Follow Repository'}</span>
                <ArrowRightIcon className="size-4" />
              </button>
            </form>

            <div className="ch-card p-5 space-y-3">
              <div className="ch-eyebrow text-mute">Quick Actions</div>
              <p className="text-[13px] text-slate leading-relaxed">
                Import repositories directly from your public GitHub Stars or jump to your latest
                digests.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button type="button" onClick={handleOpenStars} className="ch-btn-secondary w-full">
                  Import from GitHub Stars
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/digests')}
                  className="ch-btn-secondary w-full"
                >
                  View Digest Archive
                </button>
              </div>
            </div>

            <div className="ch-disclosure-block ch-disclosure space-y-1.5">
              <p className="font-bold text-ink">Ingestion Scope</p>
              <p>
                Shared polling checks public releases, pull requests, issues, and GHSA advisories
                while stripping Dependabot and CI noise.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* GitHub Stars Importer Modal (ex-modal-card) */}
      {showStars && (
        <div
          id="github-stars-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stars-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowStars(false)
          }}
        >
          <div className="ch-modal w-full max-w-2xl border border-hairline p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
              <div className="space-y-1">
                <SectionLabel accentDot>GitHub Stars</SectionLabel>
                <h2 id="stars-modal-title" className="ch-heading-3 text-ink">
                  Import starred repositories
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowStars(false)}
                className="ch-btn-secondary !min-h-9 !px-3 !text-[13px]"
              >
                Close
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="star-filter-input"
                  className="block text-[12px] font-semibold text-ink-true"
                >
                  Search starred repositories
                </label>
                <input
                  id="star-filter-input"
                  name="star-filter"
                  type="search"
                  autoComplete="off"
                  value={starQuery}
                  onChange={(e) => setStarQuery(e.target.value)}
                  placeholder="Filter by owner, repo, or description…"
                  className="ch-input text-[14px]"
                />
              </div>
              <span className="ch-tabular text-[13px] font-semibold text-mute">
                {filteredStars.length} shown
              </span>
            </div>

            {loadingStars ? (
              <div role="status" aria-live="polite" className="py-8 text-center text-[14px] text-mute">
                Loading your GitHub stars…
              </div>
            ) : filteredStars.length === 0 ? (
              <div className="py-6 text-center text-[14px] text-slate">
                No matching starred public repositories found.
              </div>
            ) : (
              <div className="grid max-h-80 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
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
                          <div className="mt-0.5 truncate text-[13px] text-slate">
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
                            ? 'ch-btn-secondary !min-h-8 !px-3 !text-[12px] shrink-0'
                            : 'ch-btn-primary !min-h-8 !px-3 !text-[12px] shrink-0'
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
        </div>
      )}
    </WorkspaceFrame>
  )
}
