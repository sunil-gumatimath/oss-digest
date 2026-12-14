import { FormEvent, useEffect, useState } from 'react'
import { api, RepoEventItem, StarredRepo, Subscription, User } from '../api'
import {
  CheckIcon,
  ExternalLinkIcon,
  GitPullRequestIcon,
  IssueOpenedIcon,
  RepoIcon,
  SearchIcon,
  ShieldIcon,
  SlidersIcon,
  StarIcon,
  SyncIcon,
  TagIcon,
  XIcon,
} from './Icons'
import {
  ErrorBanner,
  EventTypeBadge,
  formatDateTime,
  formatRelativeTime,
  formatStars,
  NoticeBanner,
  Route,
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
  const [notice, setNotice] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [confirmUnfollowId, setConfirmUnfollowId] = useState<number | null>(null)
  const [expandedTopicId, setExpandedTopicId] = useState<number | null>(null)
  const [topicDrafts, setTopicDrafts] = useState<Record<number, string>>({})

  const [expandedEventsId, setExpandedEventsId] = useState<number | null>(null)
  const [eventsBySubId, setEventsBySubId] = useState<Record<number, RepoEventItem[]>>({})
  const [loadingEventsId, setLoadingEventsId] = useState<number | null>(null)

  const [showStars, setShowStars] = useState(false)
  const [stars, setStars] = useState<StarredRepo[]>([])
  const [starQuery, setStarQuery] = useState('')
  const [loadingStars, setLoadingStars] = useState(false)
  const [syncing, setSyncing] = useState(false)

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

  const followRepo = async (fullName: string): Promise<boolean> => {
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      const created = await api.createSubscription(fullName)
      setSubscriptions((prev) => [created, ...prev])
      setNotice(`Followed ${created.fullName}.`)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to follow repository')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const handleAddRepo = async (e: FormEvent) => {
    e.preventDefault()
    if (!repoInput.trim()) return
    if (await followRepo(repoInput.trim())) setRepoInput('')
  }

  const handleToggle = async (
    sub: Subscription,
    field: 'includeReleases' | 'includePrs' | 'includeIssues' | 'includeSecurity' | 'isPaused',
  ) => {
    setError(null)
    try {
      const updated = await api.updateSubscription(sub.id, { [field]: !sub[field] })
      setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)))
      if (expandedEventsId === sub.id && field !== 'isPaused') {
        const events = await api.listRepoEvents(sub.id)
        setEventsBySubId((prev) => ({ ...prev, [sub.id]: events }))
      }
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
      if (expandedEventsId === id) setExpandedEventsId(null)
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
      setError(err instanceof Error ? err.message : 'Failed to save topic filter')
    }
  }

  const handleToggleEvents = async (subId: number) => {
    if (expandedEventsId === subId) {
      setExpandedEventsId(null)
      return
    }
    setExpandedEventsId(subId)
    setError(null)
    setLoadingEventsId(subId)
    try {
      const events = await api.listRepoEvents(subId)
      setEventsBySubId((prev) => ({ ...prev, [subId]: events }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repository events')
    } finally {
      setLoadingEventsId(null)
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
    setNotice(null)
    setSyncing(true)
    try {
      const res = await api.triggerSync()
      setNotice(
        `Synced ${res.reposProcessed} repository(s): ${res.newEventsCount} new event(s)${
          res.rateLimited ? ' (GitHub rate-limit backoff active)' : ''
        }.`,
      )
      const updatedSubs = await api.listSubscriptions()
      setSubscriptions(updatedSubs)
      if (expandedEventsId !== null) {
        const events = await api.listRepoEvents(expandedEventsId)
        setEventsBySubId((prev) => ({ ...prev, [expandedEventsId]: events }))
      }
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
    if (statusFilter === 'ACTIVE' && sub.isPaused) return false
    if (statusFilter === 'PAUSED' && !sub.isPaused) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      sub.fullName.toLowerCase().includes(q) ||
      (sub.topicFilter?.toLowerCase().includes(q) ?? false)
    )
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
      repoCount={subscriptions.length}
      title="Repositories"
      description="Follow public GitHub repositories, choose signal categories, and inspect synced events."
      headerActions={
        <>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing}
            aria-busy={syncing}
            className="gh-btn"
          >
            <SyncIcon className={`size-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing…' : 'Sync now'}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenStars}
            aria-expanded={showStars}
            aria-controls="github-stars-modal"
            className="gh-btn"
          >
            <StarIcon className="size-4 text-attention" />
            <span>Import Stars</span>
          </button>
          <button type="button" onClick={() => onNavigate('/digests')} className="gh-btn-primary">
            <span>View digests</span>
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {notice && <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />}
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        {/* Quick-Follow Command Bar */}
        <form
          onSubmit={handleAddRepo}
          className="gh-box flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1">
            <label htmlFor="repository-slug" className="sr-only">
              Follow public GitHub repository (owner/name)
            </label>
            <div className="relative">
              <RepoIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" />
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
                placeholder="owner/repo — e.g. vercel/next.js or spring-projects/spring-boot"
                className="gh-input gh-mono !h-9 !pl-9"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="gh-btn-primary gh-btn-lg sm:!h-9">
            {submitting ? 'Adding…' : 'Follow repository'}
          </button>
        </form>

        {/* Repository List Box */}
        <div className="gh-box overflow-hidden">
          <div className="gh-box-header flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Subscription status filter"
            >
              {(
                [
                  ['ALL', 'All', subscriptions.length],
                  ['ACTIVE', 'Active', activeCount],
                  ['PAUSED', 'Paused', pausedCount],
                ] as const
              ).map(([tab, label, count]) => {
                const isActive = statusFilter === tab
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStatusFilter(tab)}
                    className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[13px] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-canvas font-semibold text-fg border border-border shadow-xs'
                        : 'text-fg-muted hover:text-fg hover:bg-hover border border-transparent'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="gh-counter">{count}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find a repository..."
                  aria-label="Filter followed repositories"
                  className="gh-input !pl-8 !text-[13px]"
                />
              </div>
              <span className="gh-tabular shrink-0 text-[12px] text-fg-muted">
                {latestSync ? `Last sync ${formatRelativeTime(latestSync)}` : 'Not synced yet'}
              </span>
            </div>
          </div>

          {loading ? (
            <div role="status" aria-live="polite" className="p-8 text-center text-[13px] text-fg-muted">
              Loading followed repositories…
            </div>
          ) : filteredSubscriptions.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <RepoIcon className="mx-auto size-6 text-fg-muted" />
              <div className="text-[15px] font-semibold text-fg">
                {subscriptions.length === 0
                  ? 'You aren’t following any repositories yet'
                  : 'No matching repositories'}
              </div>
              <p className="mx-auto max-w-md text-[13px] text-fg-muted">
                {subscriptions.length === 0
                  ? 'Enter any public owner/repo above or import from your GitHub Stars to start tracking releases, PRs, issues, and advisories.'
                  : 'Try clearing your search query or switching between All, Active, and Paused tabs.'}
              </p>
              {subscriptions.length === 0 && (
                <div className="pt-2">
                  <button type="button" onClick={handleOpenStars} className="gh-btn">
                    <StarIcon className="size-4 text-attention" />
                    <span>Import from GitHub Stars</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-border-muted">
              {filteredSubscriptions.map((sub) => {
                const topicOpen = expandedTopicId === sub.id
                const eventsOpen = expandedEventsId === sub.id
                const events = eventsBySubId[sub.id] ?? []
                const loadingEvents = loadingEventsId === sub.id

                const categoryToggles = [
                  { field: 'includeReleases', label: 'Releases', icon: TagIcon },
                  { field: 'includePrs', label: 'PRs', icon: GitPullRequestIcon },
                  { field: 'includeIssues', label: 'Issues', icon: IssueOpenedIcon },
                  { field: 'includeSecurity', label: 'Security', icon: ShieldIcon },
                ] as const

                return (
                  <li key={sub.id} className="p-4 transition-colors hover:bg-subtle/35">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      {/* Left: Repo Name, Badges & Signal Toggles */}
                      <div className="min-w-0 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <RepoIcon className="size-4 shrink-0 text-fg-muted" />
                          <a
                            href={`https://github.com/${sub.fullName}`}
                            target="_blank"
                            rel="noreferrer"
                            className="gh-mono inline-flex items-center gap-1 text-[14px] font-semibold text-accent hover:underline break-all"
                          >
                            <span className="font-normal text-fg-muted">{sub.owner}/</span>
                            <span>{sub.name}</span>
                            <ExternalLinkIcon className="size-3 shrink-0 text-fg-subtle" />
                          </a>
                          <span
                            className={`gh-label ${
                              sub.isPaused ? 'gh-label-neutral' : 'gh-label-success'
                            }`}
                          >
                            {sub.isPaused ? 'Paused' : 'Active'}
                          </span>
                          {sub.topicFilter && (
                            <span className="gh-label gh-label-accent">
                              topic: {sub.topicFilter}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {categoryToggles.map(({ field, label, icon: Icon }) => {
                            const enabled = sub[field]
                            return (
                              <button
                                key={field}
                                type="button"
                                onClick={() => handleToggle(sub, field)}
                                aria-pressed={enabled}
                                title={
                                  enabled
                                    ? `Exclude ${label} from digests`
                                    : `Include ${label} in digests`
                                }
                                className={`inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-[12px] font-medium transition-colors cursor-pointer ${
                                  enabled
                                    ? 'border-accent/40 bg-accent-subtle text-accent'
                                    : 'border-border bg-subtle text-fg-muted hover:text-fg'
                                }`}
                              >
                                <Icon className="size-3" />
                                <span>{label}</span>
                                {enabled && <CheckIcon className="size-3" />}
                              </button>
                            )
                          })}

                          <span
                            className="gh-tabular pl-1 text-[12px] text-fg-muted"
                            title={sub.lastSyncedAt ? formatDateTime(sub.lastSyncedAt) : undefined}
                          >
                            ·{' '}
                            {sub.lastSyncedAt
                              ? `Synced ${formatRelativeTime(sub.lastSyncedAt)}`
                              : 'Pending initial sync'}
                          </span>
                        </div>
                      </div>

                      {/* Right: Row Action Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-expanded={eventsOpen}
                          onClick={() => handleToggleEvents(sub.id)}
                          className={`gh-btn gh-btn-sm ${
                            eventsOpen ? '!border-accent !text-accent' : ''
                          }`}
                        >
                          <span>Events</span>
                        </button>
                        <button
                          type="button"
                          aria-expanded={topicOpen}
                          onClick={() => setExpandedTopicId(topicOpen ? null : sub.id)}
                          className={`gh-btn gh-btn-sm ${
                            topicOpen ? '!border-accent !text-accent' : ''
                          }`}
                        >
                          <SlidersIcon className="size-3" />
                          <span>{sub.topicFilter ? 'Edit topic' : 'Topic'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(sub, 'isPaused')}
                          aria-pressed={sub.isPaused}
                          className="gh-btn gh-btn-sm"
                        >
                          {sub.isPaused ? 'Resume' : 'Pause'}
                        </button>

                        {confirmUnfollowId === sub.id ? (
                          <div
                            className="inline-flex items-center gap-1 rounded-[6px] border border-danger/40 bg-danger-subtle px-2 py-0.5"
                            role="group"
                            aria-label={`Confirm unfollow ${sub.fullName}`}
                          >
                            <span className="text-[12px] font-medium text-danger">Remove?</span>
                            <button
                              type="button"
                              onClick={() => handleDelete(sub.id)}
                              className="gh-btn-danger gh-btn-sm !h-6 !px-2"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnfollowId(null)}
                              className="gh-btn gh-btn-sm !h-6 !px-2"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnfollowId(sub.id)}
                            className="gh-btn-danger gh-btn-sm"
                          >
                            Unfollow
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Topic Filter Editor */}
                    {topicOpen && (
                      <div className="mt-3 rounded-[6px] border border-border bg-subtle p-3">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                          <div className="min-w-0 flex-1 space-y-1">
                            <label
                              htmlFor={`topic-filter-${sub.id}`}
                              className="block text-[12px] font-semibold text-fg"
                            >
                              Topic filter{' '}
                              <span className="font-normal text-fg-muted">
                                (optional natural-language or keyword filter)
                              </span>
                            </label>
                            <input
                              id={`topic-filter-${sub.id}`}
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
                              placeholder="e.g. breaking API changes, CVE, performance"
                              className="gh-input"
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
                              className="gh-btn-primary gh-btn-sm !h-8 !px-3"
                            >
                              Save filter
                            </button>
                            {sub.topicFilter && (
                              <button
                                type="button"
                                onClick={() => handleSaveTopicFilter(sub, '')}
                                className="gh-btn gh-btn-sm !h-8"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Inline Synced Events Inspector */}
                    {eventsOpen && (
                      <div className="mt-3 rounded-[6px] border border-border bg-subtle/60 overflow-hidden">
                        <div className="flex items-center justify-between border-b border-border-muted bg-subtle px-3 py-2 text-[12px]">
                          <span className="font-semibold text-fg">
                            Recent qualifying events ({events.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedEventsId(null)}
                            className="text-fg-muted hover:text-fg cursor-pointer"
                            aria-label="Close events"
                          >
                            <XIcon className="size-3.5" />
                          </button>
                        </div>

                        {loadingEvents ? (
                          <div className="p-4 text-[12px] text-fg-muted">
                            Loading ingested events…
                          </div>
                        ) : events.length === 0 ? (
                          <div className="p-4 text-[12px] text-fg-muted">
                            No qualifying events synced for the active categories yet. Click{' '}
                            <strong className="text-fg">Sync now</strong> above to fetch recent
                            GitHub activity.
                          </div>
                        ) : (
                          <ul className="divide-y divide-border-muted max-h-64 overflow-y-auto bg-canvas">
                            {events.slice(0, 15).map((ev) => (
                              <li
                                key={ev.id}
                                className="flex flex-col gap-1 px-3 py-2 text-[12px] sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <EventTypeBadge eventType={ev.eventType} />
                                  <a
                                    href={ev.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="truncate font-medium text-fg hover:text-accent hover:underline"
                                  >
                                    {ev.title}
                                  </a>
                                </div>
                                <span
                                  className="gh-tabular shrink-0 text-[11px] text-fg-muted"
                                  title={formatDateTime(ev.publishedAt)}
                                >
                                  {formatRelativeTime(ev.publishedAt)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* GitHub Stars Importer Modal */}
      {showStars && (
        <div
          id="github-stars-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stars-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowStars(false)
          }}
        >
          <div className="gh-modal w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-subtle px-5 py-3.5">
              <div className="flex items-center gap-2">
                <StarIcon className="size-4 text-attention" />
                <h2 id="stars-modal-title" className="text-[15px] font-semibold text-fg">
                  Import from GitHub Stars
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowStars(false)}
                aria-label="Close modal"
                className="gh-btn gh-btn-sm"
              >
                <XIcon className="size-3.5" />
                <span>Close</span>
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                  <input
                    id="star-filter-input"
                    type="search"
                    autoComplete="off"
                    value={starQuery}
                    onChange={(e) => setStarQuery(e.target.value)}
                    placeholder="Filter starred repositories by name or description..."
                    aria-label="Filter starred repositories"
                    className="gh-input !pl-8"
                  />
                </div>
                <span className="gh-tabular shrink-0 text-[12px] text-fg-muted">
                  {filteredStars.length} repositories
                </span>
              </div>

              {loadingStars ? (
                <div role="status" aria-live="polite" className="py-10 text-center text-[13px] text-fg-muted">
                  Loading your GitHub Stars…
                </div>
              ) : filteredStars.length === 0 ? (
                <div className="gh-blankslate !py-8 text-[13px] text-fg-muted">
                  No matching public starred repositories found.
                </div>
              ) : (
                <ul className="divide-y divide-border-muted max-h-80 overflow-y-auto rounded-[6px] border border-border">
                  {filteredStars.map((star) => {
                    const alreadyFollowed = followedNames.has(star.fullName.toLowerCase())
                    return (
                      <li
                        key={star.fullName}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-subtle/60"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <a
                              href={star.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="gh-mono truncate text-[13px] font-semibold text-accent hover:underline"
                            >
                              {star.fullName}
                            </a>
                            <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted gh-tabular">
                              <StarIcon className="size-3 text-attention" />
                              {formatStars(star.stargazersCount)}
                            </span>
                          </div>
                          {star.description && (
                            <p className="truncate text-[12px] text-fg-muted">{star.description}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={alreadyFollowed || submitting}
                          onClick={() => followRepo(star.fullName)}
                          className={
                            alreadyFollowed
                              ? 'gh-btn gh-btn-sm shrink-0'
                              : 'gh-btn-primary gh-btn-sm shrink-0'
                          }
                        >
                          {alreadyFollowed ? (
                            <>
                              <CheckIcon className="size-3" />
                              <span>Following</span>
                            </>
                          ) : (
                            <span>Follow</span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceFrame>
  )
}
