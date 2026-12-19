import { Fragment, ReactNode, useEffect, useRef, useState } from 'react'
import { api, DigestEntry, Subscription, User } from '../api'
import { ExternalLinkIcon, InboxIcon, RepoIcon, SearchIcon, SyncIcon } from './Icons'
import {
  ErrorBanner,
  EventTypeBadge,
  formatDate,
  formatPeriodRange,
  NoticeBanner,
  Route,
  WorkspaceFrame,
} from './Layout'

function unescapeMarkdownText(value: string): string {
  return value.replace(/\\([\\[\]()*_`])/g, '$1')
}

const TRAILING_URL_PUNCTUATION = new Set([')', ',', '.', ';'])

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v'
}

type ParsedLink =
  | { matched: true; label: string; url: string; end: number }
  | { matched: false; failedLabelEnd: number }

function tryParseMarkdownLink(text: string, start: number): ParsedLink {
  let i = start + 1
  while (i < text.length) {
    if (text[i] === '\\' && i + 1 < text.length) {
      i += 2
      continue
    }
    if (text[i] === ']') {
      break
    }
    i++
  }

  if (i >= text.length || text[i] !== ']') {
    return { matched: false, failedLabelEnd: text.length }
  }
  if (i === start + 1 || text[i + 1] !== '(') {
    return { matched: false, failedLabelEnd: i }
  }

  const urlStart = i + 2
  const protoLen = text.startsWith('https://', urlStart)
    ? 8
    : text.startsWith('http://', urlStart)
      ? 7
      : 0
  if (protoLen === 0) {
    return { matched: false, failedLabelEnd: i }
  }

  let k = urlStart + protoLen
  let sawUrlBody = false
  while (k < text.length && !isWhitespace(text[k])) {
    if (text[k] === ')') {
      if (!sawUrlBody) {
        return { matched: false, failedLabelEnd: i }
      }
      return {
        matched: true,
        label: text.slice(start + 1, i),
        url: text.slice(urlStart, k),
        end: k + 1,
      }
    }
    if (text[k] === '(') {
      sawUrlBody = true
      k++
      while (k < text.length && !isWhitespace(text[k]) && text[k] !== ')' && text[k] !== '(') {
        k++
      }
      if (k >= text.length || text[k] !== ')') {
        return { matched: false, failedLabelEnd: i }
      }
      k++
      continue
    }
    sawUrlBody = true
    k++
  }

  return { matched: false, failedLabelEnd: i }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let plainStart = 0
  let i = 0
  let linkFailUntil = -1
  let noMoreBackticks = false

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      nodes.push(text.slice(plainStart, end))
    }
  }

  while (i < text.length) {
    if (text[i] === '*' && text[i + 1] === '*') {
      let j = i + 2
      while (j < text.length && text[j] !== '*') {
        j++
      }
      if (j > i + 2 && text.startsWith('**', j)) {
        flushPlain(i)
        nodes.push(
          <strong key={i} className="font-semibold text-fg">
            {unescapeMarkdownText(text.slice(i + 2, j))}
          </strong>,
        )
        i = j + 2
        plainStart = i
        continue
      }
      if (j > i + 2) {
        i = j + 1
        continue
      }
    } else if (text[i] === '`' && !noMoreBackticks) {
      const close = text.indexOf('`', i + 1)
      if (close > i + 1) {
        flushPlain(i)
        nodes.push(
          <code
            key={i}
            className="gh-mono rounded border border-border-muted bg-subtle px-1 py-0.5 text-[12px] text-fg"
          >
            {text.slice(i + 1, close)}
          </code>,
        )
        i = close + 1
        plainStart = i
        continue
      }
      if (close === -1) {
        noMoreBackticks = true
      }
    } else if (text[i] === '[' && i > linkFailUntil) {
      const parsed = tryParseMarkdownLink(text, i)
      if (parsed.matched) {
        flushPlain(i)
        nodes.push(
          <a
            key={i}
            href={parsed.url}
            target="_blank"
            rel="noreferrer"
            className="text-accent hover:underline"
          >
            {unescapeMarkdownText(parsed.label)}
          </a>,
        )
        i = parsed.end
        plainStart = i
        continue
      }
      linkFailUntil = parsed.failedLabelEnd
    } else if (text[i] === 'h') {
      const protoLen = text.startsWith('https://', i) ? 8 : text.startsWith('http://', i) ? 7 : 0
      if (protoLen > 0) {
        let end = i + protoLen
        while (end < text.length && !isWhitespace(text[end])) {
          end++
        }
        if (end > i + protoLen) {
          flushPlain(i)
          let trimEnd = end
          while (trimEnd > i + protoLen && TRAILING_URL_PUNCTUATION.has(text[trimEnd - 1])) {
            trimEnd--
          }
          const trimmedUrl = text.slice(i, trimEnd)
          const trailing = text.slice(trimEnd, end)
          nodes.push(
            <Fragment key={i}>
              <a
                href={trimmedUrl}
                target="_blank"
                rel="noreferrer"
                className="break-all text-accent hover:underline"
              >
                {trimmedUrl}
              </a>
              {trailing}
            </Fragment>,
          )
          i = end
          plainStart = end
          continue
        }
      }
    }

    i++
  }

  flushPlain(text.length)
  return nodes
}

function MarkdownSummary({ markdown }: { markdown: string }) {
  const lines = markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return null

  const blocks: ReactNode[] = []
  let listType: 'ul' | 'ol' | null = null
  let listItems: string[] = []

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0 || !listType) return
    if (listType === 'ol') {
      blocks.push(
        <ol
          key={`ol-${keyPrefix}`}
          className="space-y-1.5 pl-4 list-decimal text-[13px] leading-relaxed text-fg"
        >
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      )
    } else {
      blocks.push(
        <ul
          key={`ul-${keyPrefix}`}
          className="space-y-1.5 pl-4 list-disc text-[13px] leading-relaxed text-fg"
        >
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      )
    }
    listItems = []
    listType = null
  }

  lines.forEach((line, idx) => {
    if (/^[-*]\s+/.test(line)) {
      if (listType === 'ol') flushList(idx)
      listType = 'ul'
      listItems.push(line.replace(/^[-*]\s+/, ''))
    } else if (/^\d+\.\s+/.test(line)) {
      if (listType === 'ul') flushList(idx)
      listType = 'ol'
      listItems.push(line.replace(/^\d+\.\s+/, ''))
    } else if (/^#{1,3}\s+/.test(line)) {
      flushList(idx)
      blocks.push(
        <h3 key={`h-${idx}`} className="text-[13px] font-semibold text-fg">
          {renderInlineMarkdown(line.replace(/^#{1,3}\s+/, ''))}
        </h3>,
      )
    } else {
      flushList(idx)
      blocks.push(
        <p key={`p-${idx}`} className="text-[13px] leading-relaxed text-fg-muted">
          {renderInlineMarkdown(line)}
        </p>,
      )
    }
  })

  flushList(lines.length)

  return <div className="space-y-2.5">{blocks}</div>
}

export function DigestsPage({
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
  const [digests, setDigests] = useState<DigestEntry[]>([])
  const [repos, setRepos] = useState<Subscription[]>([])
  const [selectedRepo, setSelectedRepo] = useState('')
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'WEEKLY' | 'DAILY'>('ALL')
  const [generatePeriod, setGeneratePeriod] = useState<'DAILY' | 'WEEKLY'>(
    user.digestFrequency === 'DAILY' ? 'DAILY' : 'WEEKLY',
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [subsError, setSubsError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const digestRequestRef = useRef(0)

  useEffect(() => {
    setGeneratePeriod(user.digestFrequency === 'DAILY' ? 'DAILY' : 'WEEKLY')
  }, [user.digestFrequency])

  const loadDigests = (repoFilter: string) => {
    const requestId = ++digestRequestRef.current
    setError(null)
    setLoadFailed(false)
    setLoading(true)
    return api
      .listDigests(repoFilter || undefined)
      .then((items) => {
        if (digestRequestRef.current === requestId) {
          setDigests(items)
        }
      })
      .catch((err: Error) => {
        if (digestRequestRef.current === requestId) {
          setLoadFailed(true)
          setError(err.message)
        }
      })
      .finally(() => {
        if (digestRequestRef.current === requestId) {
          setLoading(false)
        }
      })
  }

  useEffect(() => {
    api
      .listSubscriptions()
      .then((subs) => {
        setRepos(subs)
        setSubsError(null)
        onRepoCountChange?.(subs.length)
      })
      .catch((err: Error) => {
        setSubsError(`Could not load repositories. ${err.message}`)
      })
    loadDigests('')
  }, [onRepoCountChange])

  const handleFilterChange = (repo: string) => {
    setSelectedRepo(repo)
    loadDigests(repo)
  }

  const handleGenerate = async () => {
    setError(null)
    setNotice(null)
    setGenerating(true)
    try {
      const targetRepo = selectedRepo
      const generated = await api.generateDigests(generatePeriod, targetRepo || undefined)
      const requestId = ++digestRequestRef.current
      const persisted = await api.listDigests(targetRepo || undefined)
      if (digestRequestRef.current === requestId) {
        setDigests(persisted)
      }

      if (generated.length === 0) {
        setNotice(
          selectedRepo
            ? `No qualifying new activity found for ${selectedRepo} in the current ${generatePeriod.toLowerCase()} window. Try running "Sync now" on the Repositories tab first.`
            : `No qualifying new activity found for active repositories in the current ${generatePeriod.toLowerCase()} window. Try running "Sync now" on the Repositories tab first.`,
        )
      } else {
        const dispatchLabel = generated.length === 1 ? 'digest dispatch' : 'digest dispatches'
        setNotice(
          selectedRepo
            ? `Generated ${generated.length} ${generatePeriod.toLowerCase()} ${dispatchLabel} for ${selectedRepo}.`
            : `Generated ${generated.length} ${generatePeriod.toLowerCase()} ${dispatchLabel}.`,
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate digests')
    } finally {
      setGenerating(false)
    }
  }

  const visibleDigests = digests.filter((d) => {
    if (periodFilter !== 'ALL' && d.periodType !== periodFilter) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      d.repoFullName.toLowerCase().includes(q) ||
      d.summaryMarkdown.toLowerCase().includes(q) ||
      d.highlights.some((h) => h.title.toLowerCase().includes(q))
    )
  })

  const weeklyCount = digests.filter((d) => d.periodType === 'WEEKLY').length
  const dailyCount = digests.filter((d) => d.periodType === 'DAILY').length

  return (
    <WorkspaceFrame
      user={user}
      activeRoute="/digests"
      onNavigate={onNavigate}
      onLogout={onLogout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      repoCount={repoCount ?? repos.length}
      title="Digest archive"
      description="Browse generated summaries across your followed repositories or trigger an on-demand digest."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-[6px] border border-border bg-subtle p-0.5"
            role="group"
            aria-label="Digest generation window"
          >
            {(['WEEKLY', 'DAILY'] as const).map((period) => {
              const active = generatePeriod === period
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setGeneratePeriod(period)}
                  className={`rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                    active ? 'bg-canvas text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  {period === 'WEEKLY' ? 'Weekly' : 'Daily'}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || (repos.length === 0 && !subsError)}
            title={
              repos.length === 0 && !subsError
                ? 'Follow a repository first to generate digests'
                : undefined
            }
            aria-busy={generating}
            className="gh-btn-primary"
          >
            <SyncIcon className={`size-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>
              {generating
                ? 'Generating…'
                : `Generate ${generatePeriod === 'DAILY' ? 'Daily' : 'Weekly'} Digest`}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {notice && <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />}
        {subsError && <ErrorBanner message={subsError} onDismiss={() => setSubsError(null)} />}
        {error && (
          <div className="space-y-2">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
            {loadFailed && digests.length === 0 && !loading && (
              <div>
                <button
                  type="button"
                  onClick={() => loadDigests(selectedRepo)}
                  className="gh-btn gh-btn-sm"
                >
                  Retry loading digests
                </button>
              </div>
            )}
          </div>
        )}

        {/* Filter Bar */}
        <div className="gh-box p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Digest cadence filter"
          >
            {(
              [
                ['ALL', 'All dispatches', digests.length],
                ['WEEKLY', 'Weekly', weeklyCount],
                ['DAILY', 'Daily', dailyCount],
              ] as const
            ).map(([period, label, count]) => {
              const active = periodFilter === period
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPeriodFilter(period)}
                  className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[13px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-subtle font-semibold text-fg border border-border'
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
            <select
              id="digest-repo-filter"
              aria-label="Filter digests by repository"
              value={selectedRepo}
              onChange={(e) => handleFilterChange(e.target.value)}
              className="gh-select sm:w-56"
            >
              <option value="">All repositories</option>
              {repos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName}
                </option>
              ))}
            </select>

            <div className="relative sm:w-60">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dispatches..."
                aria-label="Search dispatches"
                className="gh-input pl-8 text-[13px]"
              />
            </div>
          </div>
        </div>

        {/* Digest Feed */}
        {loading ? (
          <div role="status" aria-live="polite" className="gh-box p-8 text-center text-[13px] text-fg-muted">
            Loading digest archive…
          </div>
        ) : visibleDigests.length === 0 ? (
          <div className="gh-blankslate space-y-2.5">
            <InboxIcon className="mx-auto size-6 text-fg-muted" />
            <h2 className="text-[15px] font-semibold text-fg">
              {digests.length === 0
                ? selectedRepo
                  ? `No digests archived for ${selectedRepo}`
                  : 'No digests generated yet'
                : 'No digests match your filters'}
            </h2>
            <p className="mx-auto max-w-md text-[13px] text-fg-muted">
              {digests.length === 0
                ? selectedRepo
                  ? 'Clear the repository filter or sync new events on the Repositories tab first.'
                  : 'Follow repositories, run Sync now, then click Generate Digest above to build your first briefing.'
                : 'Try clearing the search query or switching cadence filters.'}
            </p>
            {digests.length === 0 && selectedRepo ? (
              <div className="pt-2">
                <button type="button" onClick={() => handleFilterChange('')} className="gh-btn">
                  <span>Show all repositories</span>
                </button>
              </div>
            ) : digests.length === 0 && !selectedRepo ? (
              <div className="pt-2">
                <button type="button" onClick={() => onNavigate('/repos')} className="gh-btn">
                  <RepoIcon className="size-4" />
                  <span>Go to Repositories</span>
                </button>
              </div>
            ) : (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setPeriodFilter('ALL')
                    if (selectedRepo) handleFilterChange('')
                  }}
                  className="gh-btn"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleDigests.map((digest) => (
              <article
                key={`${digest.id}-${digest.repoFullName}-${digest.periodType}-${digest.periodStart}`}
                className="gh-box overflow-hidden"
              >
                <div className="gh-box-header flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RepoIcon className="size-4 shrink-0 text-fg-muted" />
                    <h2 className="min-w-0 text-[14px] font-semibold">
                      <a
                        href={`https://github.com/${digest.repoFullName}`}
                        target="_blank"
                        rel="noreferrer"
                        className="gh-mono inline-flex items-center gap-1 text-accent hover:underline break-all"
                      >
                        <span>{digest.repoFullName}</span>
                        <ExternalLinkIcon className="size-3 shrink-0 text-fg-subtle" />
                      </a>
                    </h2>
                    <span
                      className={`gh-label ${
                        digest.periodType === 'WEEKLY' ? 'gh-label-done' : 'gh-label-accent'
                      }`}
                    >
                      {digest.periodType === 'WEEKLY' ? 'Weekly' : 'Daily'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[12px] text-fg-muted">
                    <span className="gh-mono" title="Digest window (UTC)">
                      {formatPeriodRange(digest.periodStart, digest.periodEnd, digest.periodType)} UTC
                    </span>
                    {digest.highlights.length > 0 && (
                      <span className="gh-counter">{digest.highlights.length}</span>
                    )}
                  </div>
                </div>

                <div className="space-y-4 p-4 sm:p-5">
                  {digest.summaryMarkdown && (
                    <div className="rounded-[6px] border border-border-muted bg-subtle/50 p-3.5">
                      <MarkdownSummary markdown={digest.summaryMarkdown} />
                    </div>
                  )}

                  {digest.highlights.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                        Source activity ({digest.highlights.length})
                      </div>
                      <ul className="divide-y divide-border-muted rounded-[6px] border border-border-muted">
                        {digest.highlights.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex flex-col justify-between gap-2 px-3 py-2.5 transition-colors hover:bg-subtle/50 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <EventTypeBadge eventType={item.eventType} />
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="min-w-0 break-words text-[13px] font-medium text-fg hover:text-accent hover:underline"
                              >
                                {item.title}
                              </a>
                            </div>
                            {item.publishedAt && (
                              <time className="gh-tabular shrink-0 text-[12px] text-fg-muted">
                                {formatDate(item.publishedAt)}
                              </time>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </WorkspaceFrame>
  )
}
