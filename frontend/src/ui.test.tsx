import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LandingPage } from './components/LandingPage'
import { DigestsPage } from './components/DigestsPage'
import { ReposPage } from './components/ReposPage'
import { api, DigestEntry, Subscription, User } from './api'

const mockUser: User = {
  id: 1,
  githubId: 42,
  username: 'octocat',
  email: 'octocat@example.com',
  timezone: 'UTC',
  digestFrequency: 'WEEKLY',
  preferredHour: 8,
}

const mockSub: Subscription = {
  id: 10,
  fullName: 'vercel/next.js',
  owner: 'vercel',
  name: 'next.js',
  includeReleases: true,
  includePrs: true,
  includeIssues: false,
  includeSecurity: true,
  isPaused: false,
  topicFilter: null,
  lastSyncedAt: '2026-12-19T10:00:00Z',
  createdAt: '2026-12-10T10:00:00Z',
}

const mockDigest: DigestEntry = {
  id: 99,
  repoFullName: 'vercel/next.js',
  periodType: 'WEEKLY',
  periodStart: '2026-12-07T00:00:00Z',
  periodEnd: '2026-12-14T00:00:00Z',
  summaryMarkdown: '# Highlights\n- **Bold** `v16.2` [Release](https://github.com/vercel/next.js)',
  highlights: [
    {
      eventType: 'RELEASE',
      title: 'v16.2.0',
      url: 'https://github.com/vercel/next.js/releases/tag/v16.2.0',
      publishedAt: '2026-12-12T00:00:00Z',
    },
  ],
  createdAt: '2026-12-14T00:00:00Z',
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('LandingPage', () => {
  it('filters sample highlights and recovers via Clear filters', () => {
    render(<LandingPage theme="light" onToggleTheme={() => {}} />)

    expect(screen.getAllByText('Sign in with GitHub').length).toBeGreaterThanOrEqual(2)
    const search = screen.getByLabelText('Filter sample highlights', { selector: 'input' })
    fireEvent.change(search, { target: { value: 'zzzz-no-match' } })
    expect(screen.getByText('Clear filters')).toBeTruthy()
    fireEvent.click(screen.getByText('Clear filters'))
    expect(screen.getByText(/Next\.js 16\.2/)).toBeTruthy()
  })
})

describe('DigestsPage', () => {
  it('renders valid heading hierarchy and markdown links, and clears empty filters', async () => {
    vi.spyOn(api, 'listSubscriptions').mockResolvedValue([mockSub])
    vi.spyOn(api, 'listDigests').mockResolvedValue([mockDigest])

    render(
      <DigestsPage
        user={mockUser}
        onLogout={() => {}}
        onNavigate={() => {}}
        theme="light"
        onToggleTheme={() => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /vercel\/next\.js/ })).toBeTruthy()
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Digest archive' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Highlights' })).toBeTruthy()
    expect(screen.getByText('Bold').tagName).toBe('STRONG')
    expect(screen.getByText('v16.2').tagName).toBe('CODE')

    fireEvent.change(screen.getByLabelText('Search dispatches'), {
      target: { value: 'nonexistent-query' },
    })
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByRole('heading', { level: 2, name: /vercel\/next\.js/ })).toBeTruthy()
  })
})

describe('ReposPage', () => {
  it('shows accessible inline validation error for invalid owner/name slug', async () => {
    vi.spyOn(api, 'listSubscriptions').mockResolvedValue([])

    render(
      <ReposPage
        user={mockUser}
        onLogout={() => {}}
        onNavigate={() => {}}
        theme="light"
        onToggleTheme={() => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.getByLabelText(/Follow public GitHub repository/)).toBeTruthy()
    })

    const input = screen.getByLabelText(/Follow public GitHub repository/)
    fireEvent.change(input, { target: { value: 'invalid-slug' } })
    fireEvent.click(screen.getByRole('button', { name: 'Follow repository' }))

    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe('repository-slug-error')
    expect(document.getElementById('repository-slug-error')?.textContent).toContain('owner/name')
  })
})
