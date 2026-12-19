import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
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

function normalizeRepoInput(raw: string): string {
  const trimmed = raw.trim()
  const ghMatch = /^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+)/i.exec(trimmed)
  if (ghMatch) {
    return `${ghMatch[1]}/${ghMatch[2].replace(/\.git$/i, '')}`
  }
  return trimmed.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '')
}

const REPO_SLUG_REGEX = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/

export function ReposPage({
  user,
  repoCount,
  onRepoCountChange,
  onLogout,
  onNavigate,
  theme,
  onToggleTheme,
}: {
  user: User
  repoCount?: number
  onRepoCountChange?: (count: number) => void
  onLogout: () => void
  onNavigate: (route: Route) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}) {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [repoInput, setRepoInput] = useState('')
  const [slugError, setSlugError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busySubIds, setBusySubIds] = useState<Record<number, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [confirmUnfollowId, setConfirmUnfollowId] = useState<number | null>(null)
  const [expandedTopicId, setExpandedTopicId] = useState<number | null>(null)
  const [topicDrafts, setTopicDrafts] = useState<Record<number, string>>({})

  const [expandedEventsId, setExpandedEventsId] = useState<number | null>(null)
  const [eventsBySubId, setEventsBySubId] = useState<Record<number, RepoEventItem[]>>({})
  const [showAllEventsBySubId, setShowAllEventsBySubId] = useState<Record<number, boolean>>({})
  const [loadingEventsId, setLoadingEventsId] = useState<number | null>(null)
  const eventsRequestRef = useRef(0)

  const [showStars, setShowStars] = useState(false)
  const [stars, setStars] = useState<StarredRepo[]>([])
  const [starsLoaded, setStarsLoaded] = useState(false)
  const [starQuery, setStarQuery] = useState('')
  const [loadingStars, setLoadingStars] = useState(false)
  const [followingStarName, setFollowingStarName] = useState<string | null>(null)
  const [starsError, setStarsError] = useState<string | null>(null)
  const [starsNotice, setStarsNotice] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  const starsTriggerRef = useRef<HTMLButtonElement | null>(null)
  const starsModalRef = useRef<HTMLDivElement | null>(null)
  const starFilterInputRef = useRef<HTMLInputElement | null>(null)
  const prevShowStarsRef = useRef(false)

  const loadSubscriptions = useCallback(() => {
    setError(null)
    setLoadFailed(false)
    setLoading(true)
    return api
      .listSubscriptions()
      .then((subs) => {
        setSubscriptions(subs)
        onRepoCountChange?.(subs.length)
      })
      .catch((err: Error) => {
        setLoadFailed(true)
        setError(err.message)
      })
      .finally(() => setLoading(false))
  }, [onRepoCountChange])

  useEffect(() => {
    loadSubscriptions()
  }, [loadSubscriptions])

  useEffect(() => {
    if (confirmUnfollowId === null) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmUnfollowId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmUnfollowId])

  useEffect(() => {
    if (showStars) {
      starFilterInputRef.current?.focus()
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setShowStars(false)
          return
        }
        if (e.key === 'Tab' && starsModalRef.current) {
          const focusables = Array.from(
            starsModalRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
            ),
          )
          if (focusables.length === 0) return
          const first = focusables[0]
          const last = focusables[focusables.length - 1]
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault()
            last.focus()
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
      }
      window.addEventListener('keydown', onKeyDown)
      prevShowStarsRef.current = true
      return () => window.removeEventListener('keydown', onKeyDown)
    } else if (prevShowStarsRef.current) {
      prevShowStarsRef.current = false
      starsTriggerRef.current?.focus()
    }
  }, [showStars])

  const setSubBusy = (id: number, busy: boolean) => {
    setBusySubIds((prev) => {
      if (busy) return { ...prev, [id]: true }
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  const followRepo = async (fullName: string, fromModal = false): Promise<boolean> => {
    if (fromModal) {
      setStarsError(null)
      setStarsNotice(null)
      setFollowingStarName(fullName)
    } else {
      setError(null)
      setNotice(null)
      setSubmitting(true)
    }
    try {
      const created = await api.createSubscription(fullName)
      setSubscriptions((prev) => {
        const next = [created, ...prev]
        onRepoCountChange?.(next.length)
        return next
      })
      if (fromModal) {
        setStarsNotice(`Followed ${created.fullName}.`)
      } else {
        setNotice(`Followed ${created.fullName}.`)
      }
      return true
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to follow repository'
      if (fromModal) {
        setStarsError(msg)
      } else {
        setError(msg)
      }
      return false
    } finally {
      if (fromModal) {
        setFollowingStarName(null)
      } else {
        setSubmitting(false)
      }
    }
  }

  const handleAddRepo = async (e: FormEvent) => {
    e.preventDefault()
    const normalized = normalizeRepoInput(repoInput)
    if (!normalized) {
      setSlugError('Enter a repository in owner/name format.')
      return
    }
    if (!REPO_SLUG_REGEX.test(normalized)) {
      const msg = 'Enter a valid public repository as owner/name (or paste a GitHub repository URL).'
      setNotice(null)
      setSlugError(msg)
      setError(msg)
      return
    }
    setSlugError(null)
    if (await followRepo(normalized, false)) setRepoInput('')
  }

  const handleToggle = async (
    sub: Subscription,
    field: 'includeReleases' | 'includePrs' | 'includeIssues' | 'includeSecurity' | 'isPaused',
  ) => {
    if (busySubIds[sub.id]) return
    setError(null)
    setSubBusy(sub.id, true)
    try {
      const updated = await api.updateSubscription(sub.id, { [field]: !sub[field] })
      setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)))
      if (expandedEventsId === sub.id && field !== 'isPaused') {
        const requestId = ++eventsRequestRef.current
        setLoadingEventsId(sub.id)
        try {
          const events = await api.listRepoEvents(sub.id)
          if (eventsRequestRef.current === requestId) {
            setEventsBySubId((prev) => ({ ...prev, [sub.id]: events }))
          }
        } finally {
          if (eventsRequestRef.current === requestId) {
            setLoadingEventsId(null)
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription')
    } finally {
      setSubBusy(sub.id, false)
    }
  }

  const handleDelete = async (id: number) => {
    if (busySubIds[id]) return
    setError(null)
    setSubBusy(id, true)
    try {
      await api.deleteSubscription(id)
      setSubscriptions((prev) => {
        const next = prev.filter((s) => s.id !== id)
        onRepoCountChange?.(next.length)
        return next
      })
      setConfirmUnfollowId(null)
      if (expandedEventsId === id) setExpandedEventsId(null)
      if (expandedTopicId === id) setExpandedTopicId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove subscription')
    } finally {
      setSubBusy(id, false)
    }
  }

  const handleSaveTopicFilter = async (sub: Subscription, value: string) => {
    if (busySubIds[sub.id]) return
    setError(null)
    setSubBusy(sub.id, true)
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
    } finally {
      setSubBusy(sub.id, false)
    }
  }

  const handleCancelTopicFilter = (subId: number) => {
    setTopicDrafts((prev) => {
      const next = { ...prev }
      delete next[subId]
      return next
    })
    setExpandedTopicId(null)
  }

  const handleToggleEvents = async (subId: number) => {
    if (expandedEventsId === subId) {
      setExpandedEventsId(null)
      return
    }
    const requestId = ++eventsRequestRef.current
    setExpandedEventsId(subId)
    setError(null)
    setLoadingEventsId(subId)
    try {
      const events = await api.listRepoEvents(subId)
      if (eventsRequestRef.current === requestId) {
        setEventsBySubId((prev) => ({ ...prev, [subId]: events }))
      }
    } catch (err) {
      if (eventsRequestRef.current === requestId) {
        setError(err instanceof Error ? err.message : 'Failed to load repository events')
      }
    } finally {
      if (eventsRequestRef.current === requestId) {
        setLoadingEventsId(null)
      }
    }
  }

  const loadStars = async () => {
    setStarsError(null)
    setLoadingStars(true)
    try {
      const data = await api.listStarredRepos()
      setStars(data)
      setStarsLoaded(true)
    } catch (err) {
      setStarsError(err instanceof Error ? err.message : 'Failed to load GitHub stars')
    } finally {
      setLoadingStars(false)
    }
  }

  const handleOpenStars = async () => {
    const nextOpen = !showStars
    setShowStars(nextOpen)
    if (!nextOpen) return
    setStarsError(null)
    setStarsNotice(null)
    if (starsLoaded) return
    await loadStars()
  }

  const handleSyncNow = async () => {
    setError(null)
    setNotice(null)
    setSyncing(true)
    try {
      const res = await api.triggerSync()
      const repoLabel = res.reposProcessed === 1 ? 'repository' : 'repositories'
      const eventLabel = res.newEventsCount === 1 ? 'event' : 'events'
      setNotice(
        `Synced ${res.reposProcessed} ${repoLabel}: ${res.newEventsCount} new ${eventLabel}${
          res.rateLimited ? ' (GitHub rate-limit backoff active)' : ''
        }.`,
      )
      const updatedSubs = await api.listSubscriptions()
      setSubscriptions(updatedSubs)
      onRepoCountChange?.(updatedSubs.length)
      if (expandedEventsId !== null) {
        const targetSubId = expandedEventsId
        const requestId = ++eventsRequestRef.current
        const events = await api.listRepoEvents(targetSubId)
        if (eventsRequestRef.current === requestId) {
          setEventsBySubId((prev) => ({ ...prev, [targetSubId]: events }))
        }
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
      repoCount={repoCount ?? subscriptions.length}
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
            ref={starsTriggerRef}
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
        {error && (
          <div className="space-y-2">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
            {loadFailed && subscriptions.length === 0 && !loading && (
              <div>
                <button type="button" onClick={loadSubscriptions} className="gh-btn gh-btn-sm">
                  Retry loading repositories
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick-Follow Command Bar */}
        <form
          onSubmit={handleAddRepo}
          noValidate
          className="gh-box flex flex-col gap-3 p-4 sm:flex-row sm:items-start"
        >
          <div className="min-w-0 flex-1 space-y-1">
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
                aria-invalid={slugError ? true : undefined}
                aria-describedby={slugError ? 'repository-slug-error' : undefined}
                value={repoInput}
                onChange={(e) => {
                  setRepoInput(e.target.value)
                  if (slugError) setSlugError(null)
                  if (error) setError(null)
                }}
                placeholder="owner/repo or GitHub URL — e.g. vercel/next.js"
                className={`gh-input gh-mono h-9 pl-9 ${slugError ? 'gh-input-error' : ''}`}
              />
            </div>
            {slugError && (
              <p id="repository-slug-error" role="alert" className="text-[12px] text-danger">
                {slugError}
              </p>
            )}
          </div>

          <button type="submit" disabled={submitting} className="gh-btn-primary gh-btn-lg sm:h-9">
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
                  className="gh-input pl-8 text-[13px]"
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
                const isBusy = Boolean(busySubIds[sub.id])
                const topicOpen = expandedTopicId === sub.id
                const eventsOpen = expandedEventsId === sub.id
                const events = eventsBySubId[sub.id] ?? []
                const showAllEvents = Boolean(showAllEventsBySubId[sub.id])
                const visibleEvents = showAllEvents ? events : events.slice(0, 15)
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
                            <span
                              className="gh-label gh-label-accent max-w-56 truncate"
                              title={sub.topicFilter}
                            >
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
                                disabled={isBusy}
                                onClick={() => handleToggle(sub, field)}
                                aria-pressed={enabled}
                                title={
                                  enabled
                                    ? `Exclude ${label} from digests`
                                    : `Include ${label} in digests`
                                }
                                className={`inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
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
                          disabled={isBusy}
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
                              disabled={isBusy}
                              onClick={() => handleDelete(sub.id)}
                              className="gh-btn-danger gh-btn-sm h-7 px-2"
                            >
                              {isBusy ? 'Removing…' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmUnfollowId(null)}
                              className="gh-btn gh-btn-sm h-7 px-2"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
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
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          handleSaveTopicFilter(sub, topicDrafts[sub.id] ?? sub.topicFilter ?? '')
                        }}
                        className="mt-3 rounded-[6px] border border-border bg-subtle p-3"
                      >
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
                              disabled={isBusy}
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
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="submit"
                              disabled={
                                isBusy ||
                                (topicDrafts[sub.id] ?? sub.topicFilter ?? '') ===
                                  (sub.topicFilter ?? '')
                              }
                              className="gh-btn-primary gh-btn-sm h-8 px-3"
                            >
                              {isBusy ? 'Saving…' : 'Save filter'}
                            </button>
                            {sub.topicFilter && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSaveTopicFilter(sub, '')}
                                className="gh-btn gh-btn-sm h-8"
                              >
                                Clear
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCancelTopicFilter(sub.id)}
                              className="gh-btn gh-btn-sm h-8"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {/* Inline Synced Events Inspector */}
                    {eventsOpen && (
                      <div className="mt-3 rounded-[6px] border border-border bg-subtle/60 overflow-hidden">
                        <div className="flex items-center justify-between gap-2 border-b border-border-muted bg-subtle px-3 py-2 text-[12px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-fg">
                              Recent qualifying events ({events.length})
                            </span>
                            {events.length > 15 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowAllEventsBySubId((prev) => ({
                                    ...prev,
                                    [sub.id]: !showAllEvents,
                                  }))
                                }
                                className="text-accent hover:underline cursor-pointer"
                              >
                                {showAllEvents ? 'Show top 15' : `Show all ${events.length}`}
                              </button>
                            )}
                          </div>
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
                            {visibleEvents.map((ev) => (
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
          <div
            ref={starsModalRef}
            className="gh-modal flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-subtle px-5 py-3.5">
              <div className="flex items-center gap-2">
                <StarIcon className="size-4 text-attention" />
                <h2 id="stars-modal-title" className="text-[15px] font-semibold text-fg">
                  Import from GitHub Stars
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadStars}
                  disabled={loadingStars}
                  className="gh-btn gh-btn-sm"
                >
                  <SyncIcon className={`size-3.5 ${loadingStars ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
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
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 p-5">
              {starsNotice && (
                <NoticeBanner message={starsNotice} onDismiss={() => setStarsNotice(null)} />
              )}
              {starsError && (
                <ErrorBanner message={starsError} onDismiss={() => setStarsError(null)} />
              )}

              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                  <input
                    ref={starFilterInputRef}
                    id="star-filter-input"
                    type="search"
                    autoComplete="off"
                    value={starQuery}
                    onChange={(e) => setStarQuery(e.target.value)}
                    placeholder="Filter starred repositories by name or description..."
                    aria-label="Filter starred repositories"
                    className="gh-input pl-8"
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
                <div className="gh-blankslate py-8 text-[13px] text-fg-muted">
                  {starsError
                    ? 'Could not load starred repositories.'
                    : 'No matching public starred repositories found.'}
                </div>
              ) : (
                <ul className="min-h-0 flex-1 divide-y divide-border-muted overflow-y-auto rounded-[6px] border border-border">
                  {filteredStars.map((star) => {
                    const alreadyFollowed = followedNames.has(star.fullName.toLowerCase())
                    const isFollowingThis = followingStarName === star.fullName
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
                            <p
                              className="truncate text-[12px] text-fg-muted"
                              title={star.description}
                            >
                              {star.description}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={alreadyFollowed || followingStarName !== null}
                          onClick={() => followRepo(star.fullName, true)}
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
                          ) : isFollowingThis ? (
                            <span>Adding…</span>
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
