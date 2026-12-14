const TOKEN_KEY = 'oss_digest_token'
const unauthorizedListeners = new Set<() => void>()

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export interface User {
  id: number
  githubId: number
  username: string
  email: string | null
  timezone: string
  digestFrequency: string
  preferredHour: number
}

export interface Subscription {
  id: number
  fullName: string
  owner: string
  name: string
  includeReleases: boolean
  includePrs: boolean
  includeIssues: boolean
  includeSecurity: boolean
  isPaused: boolean
  topicFilter: string | null
  lastSyncedAt: string | null
  createdAt: string
}

export interface StarredRepo {
  fullName: string
  description: string | null
  htmlUrl: string
  stargazersCount: number
}

export interface HighlightItem {
  eventType: string
  title: string
  url: string
  publishedAt: string
}

export interface DigestEntry {
  id: number
  repoFullName: string
  periodType: 'DAILY' | 'WEEKLY'
  periodStart: string
  periodEnd: string
  summaryMarkdown: string
  highlights: HighlightItem[]
  createdAt: string
}

export interface UserSettings {
  email: string | null
  timezone: string
  digestFrequency: 'DAILY' | 'WEEKLY'
  preferredHour: number
  telegramLinked: boolean
  telegramBotUsername: string
}

export interface TelegramLink {
  token: string
  botUsername: string
  deepLink: string
}

export interface RepoEventItem {
  id: number
  eventType: string
  externalId: string
  title: string
  url: string
  publishedAt: string
}

export interface DeliveryResult {
  emailSent: boolean
  telegramSent: boolean
  message: string
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  options: { notifyOnUnauthorized?: boolean } = {},
): Promise<T> {
  const { notifyOnUnauthorized = true } = options
  const token = getToken()
  const headers = new Headers(init.headers)
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, { ...init, headers })
  if (res.status === 401) {
    clearToken()
    if (notifyOnUnauthorized) {
      unauthorizedListeners.forEach((listener) => listener())
    }
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = (await res.json()) as { message?: string }
      if (data.message) message = data.message
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }
  if (res.status === 204) {
    return undefined as T
  }
  return res.json() as Promise<T>
}

export const api = {
  exchangeAuthCode: (code: string) =>
    apiFetch<{ token: string }>(
      '/api/auth/exchange',
      {
        method: 'POST',
        body: JSON.stringify({ code }),
      },
      { notifyOnUnauthorized: false },
    ),
  me: () => apiFetch<User>('/api/me'),
  listSubscriptions: () => apiFetch<Subscription[]>('/api/subscriptions'),
  createSubscription: (repo: string) =>
    apiFetch<Subscription>('/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ repo }),
    }),
  updateSubscription: (
    id: number,
    patch: Partial<
      Pick<
        Subscription,
        | 'includeReleases'
        | 'includePrs'
        | 'includeIssues'
        | 'includeSecurity'
        | 'isPaused'
        | 'topicFilter'
      >
    >,
  ) =>
    apiFetch<Subscription>(`/api/subscriptions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteSubscription: (id: number) =>
    apiFetch<void>(`/api/subscriptions/${id}`, { method: 'DELETE' }),
  listRepoEvents: (id: number) =>
    apiFetch<RepoEventItem[]>(`/api/subscriptions/${id}/events`),
  listStarredRepos: () => apiFetch<StarredRepo[]>('/api/github/stars'),
  triggerSync: () =>
    apiFetch<{ reposProcessed: number; newEventsCount: number; rateLimited: boolean }>(
      '/api/sync/trigger',
      { method: 'POST' },
    ),
  listDigests: (repo?: string) =>
    apiFetch<DigestEntry[]>(
      repo ? `/api/digests?repo=${encodeURIComponent(repo)}` : '/api/digests',
    ),
  generateDigests: (periodType: 'DAILY' | 'WEEKLY' = 'WEEKLY', repo?: string) => {
    const params = new URLSearchParams({ periodType })
    if (repo) params.set('repo', repo)
    return apiFetch<DigestEntry[]>(`/api/digests/generate?${params.toString()}`, {
      method: 'POST',
    })
  },
  sendTestDigest: () =>
    apiFetch<DeliveryResult>('/api/digests/send-test', { method: 'POST' }),
  getSettings: () => apiFetch<UserSettings>('/api/settings'),
  updateSettings: (
    patch: Partial<Pick<UserSettings, 'email' | 'timezone' | 'digestFrequency' | 'preferredHour'>>,
  ) =>
    apiFetch<UserSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  createTelegramLink: () =>
    apiFetch<TelegramLink>('/api/settings/telegram/link', { method: 'POST' }),
  verifyTelegramLink: () =>
    apiFetch<UserSettings>('/api/settings/telegram/verify', { method: 'POST' }),
  unlinkTelegram: () => apiFetch<UserSettings>('/api/settings/telegram', { method: 'DELETE' }),
}
