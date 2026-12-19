import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { api, TelegramLink, User, UserSettings } from '../api'
import { CheckIcon, ClockIcon, CopyIcon, ExternalLinkIcon, MailIcon, TelegramIcon } from './Icons'
import { AttentionBanner, ErrorBanner, NoticeBanner, Route, WorkspaceFrame } from './Layout'

export function SettingsPage({
  user,
  repoCount,
  onUserUpdated,
  onLogout,
  onNavigate,
  theme,
  onToggleTheme,
}: {
  user: User
  repoCount?: number
  onUserUpdated?: (updated: Partial<User>) => void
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
  const [copiedCommand, setCopiedCommand] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [attention, setAttention] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [hourError, setHourError] = useState<string | null>(null)
  const [timezoneError, setTimezoneError] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  const syncFormFromSettings = (s: UserSettings) => {
    setSettings(s)
    setEmail(s.email ?? '')
    setTimezone(s.timezone)
    setFrequency(s.digestFrequency)
    setHour(String(s.preferredHour))
  }

  const loadSettings = useCallback(() => {
    setError(null)
    setLoadingSettings(true)
    return api
      .getSettings()
      .then((s) => {
        syncFormFromSettings(s)
      })
      .catch((err: Error) => setError(`Could not load settings. ${err.message}`))
      .finally(() => setLoadingSettings(false))
  }, [])

  useEffect(() => {
    loadSettings()
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [loadSettings])

  const hasUnsavedChanges =
    settings !== null &&
    (email.trim() !== (settings.email ?? '') ||
      timezone.trim() !== settings.timezone ||
      frequency !== settings.digestFrequency ||
      hour.trim() !== String(settings.preferredHour))

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setAttention(null)
    setEmailError(null)
    setHourError(null)
    setTimezoneError(null)
    const trimmedEmail = email.trim()
    if (trimmedEmail && (trimmedEmail.length > 255 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail))) {
      const msg = 'Enter a valid email address, or leave blank to disable email delivery.'
      setEmailError(msg)
      setError(msg)
      return
    }
    const preferredHour = Number(hour)
    if (!hour.trim() || !Number.isInteger(preferredHour) || preferredHour < 0 || preferredHour > 23) {
      const msg = 'Enter a preferred hour from 0 to 23.'
      setHourError(msg)
      setError(msg)
      return
    }
    const trimmedTz = timezone.trim()
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: trimmedTz }).format()
    } catch {
      const msg = 'Enter a valid IANA timezone, such as UTC or Asia/Kolkata.'
      setTimezoneError(msg)
      setError(msg)
      return
    }
    setSaving(true)
    try {
      const updated = await api.updateSettings({
        email: email.trim(),
        timezone: trimmedTz,
        digestFrequency: frequency,
        preferredHour,
      })
      syncFormFromSettings(updated)
      onUserUpdated?.({
        email: updated.email,
        timezone: updated.timezone,
        digestFrequency: updated.digestFrequency,
        preferredHour: updated.preferredHour,
      })
      setNotice('Delivery preferences saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const handleDetectTimezone = () => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (detected) {
      setTimezone(detected)
      setTimezoneError(null)
    }
  }

  const handleCreateTelegramLink = async () => {
    setError(null)
    setNotice(null)
    setAttention(null)
    setLinkingTelegram(true)
    try {
      const link = await api.createTelegramLink()
      setTgLink(link)
      setCopiedCommand(false)
      setNotice('Telegram link token generated. Send /start to the bot, then click Verify.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Telegram link')
    } finally {
      setLinkingTelegram(false)
    }
  }

  const handleCopyCommand = async () => {
    if (!tgLink) return
    try {
      await navigator.clipboard.writeText(`/start ${tgLink.token}`)
      setCopiedCommand(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedCommand(false), 2000)
    } catch {
      setError('Could not copy command to clipboard. Please copy it manually.')
    }
  }

  const handleVerifyTelegram = async () => {
    setError(null)
    setNotice(null)
    setAttention(null)
    setVerifyingTelegram(true)
    try {
      const updated = await api.verifyTelegramLink()
      setSettings(updated)
      setTgLink(null)
      setNotice('Telegram connected.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setVerifyingTelegram(false)
    }
  }

  const handleUnlinkTelegram = async () => {
    setError(null)
    setNotice(null)
    setAttention(null)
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
    setAttention(null)
    setSendingTest(true)
    try {
      const res = await api.sendTestDigest()
      if (res.emailSent || res.telegramSent) {
        setNotice(
          `${res.message} (Email: ${res.emailSent ? 'sent' : 'skipped'}, Telegram: ${
            res.telegramSent ? 'sent' : 'skipped'
          })`,
        )
      } else if (res.message.toLowerCase().includes('failed')) {
        setError(res.message)
      } else {
        setAttention(res.message)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test digest')
    } finally {
      setSendingTest(false)
    }
  }

  return (
    <WorkspaceFrame
      user={user}
      activeRoute="/settings"
      onNavigate={onNavigate}
      onLogout={onLogout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      repoCount={repoCount}
      title="Settings"
      description="Configure digest cadence, timezone, email delivery, and Telegram bot linking."
    >
      <div className="space-y-4">
        {notice && <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />}
        {attention && <AttentionBanner message={attention} onDismiss={() => setAttention(null)} />}
        {error && (
          <div className="space-y-2">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
            {!settings && !loadingSettings && (
              <div>
                <button type="button" onClick={loadSettings} className="gh-btn gh-btn-sm">
                  Retry loading settings
                </button>
              </div>
            )}
          </div>
        )}
        {loadingSettings && (
          <div role="status" aria-live="polite" className="gh-box p-6 text-[13px] text-fg-muted">
            Loading delivery preferences…
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Primary Settings Forms */}
          <div className="lg:col-span-8 space-y-6">
            <form onSubmit={handleSave} noValidate aria-busy={saving} className="gh-box overflow-hidden">
              <div className="gh-box-header flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-fg">
                  <MailIcon className="size-4 text-fg-muted" />
                  <span>Schedule &amp; Email Delivery</span>
                </div>
                <span className="text-[12px] text-fg-muted">Resend API</span>
              </div>

              <div className="space-y-5 p-5">
                <div className="space-y-1.5">
                  <label htmlFor="delivery-email" className="block text-[13px] font-semibold text-fg">
                    Delivery email address
                  </label>
                  <input
                    id="delivery-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    aria-invalid={emailError ? true : undefined}
                    aria-describedby={emailError ? 'delivery-email-error' : undefined}
                    disabled={loadingSettings || !settings}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (emailError) setEmailError(null)
                    }}
                    placeholder="you@example.com"
                    className={`gh-input max-w-md ${emailError ? 'gh-input-error' : ''}`}
                  />
                  {emailError && (
                    <p id="delivery-email-error" role="alert" className="text-[12px] text-danger">
                      {emailError}
                    </p>
                  )}
                  <p className="text-[12px] text-fg-muted">
                    Leave blank to disable email delivery and use Telegram or the web archive only.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="digest-frequency"
                      className="block text-[13px] font-semibold text-fg"
                    >
                      Cadence
                    </label>
                    <select
                      id="digest-frequency"
                      name="digest-frequency"
                      disabled={loadingSettings || !settings}
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as 'DAILY' | 'WEEKLY')}
                      className="gh-select"
                    >
                      <option value="DAILY">Daily</option>
                      <option value="WEEKLY">Weekly (Mondays)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="preferred-hour" className="block text-[13px] font-semibold text-fg">
                      Preferred hour (0–23)
                    </label>
                    <input
                      id="preferred-hour"
                      name="preferred-hour"
                      type="number"
                      min={0}
                      max={23}
                      required
                      aria-invalid={hourError ? true : undefined}
                      aria-describedby={hourError ? 'preferred-hour-error' : undefined}
                      disabled={loadingSettings || !settings}
                      value={hour}
                      onChange={(e) => {
                        setHour(e.target.value)
                        if (hourError) setHourError(null)
                      }}
                      className={`gh-input gh-mono ${hourError ? 'gh-input-error' : ''}`}
                    />
                    {hourError && (
                      <p id="preferred-hour-error" role="alert" className="text-[12px] text-danger">
                        {hourError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="digest-timezone"
                        className="block text-[13px] font-semibold text-fg"
                      >
                        Timezone (IANA)
                      </label>
                      <button
                        type="button"
                        onClick={handleDetectTimezone}
                        disabled={loadingSettings || !settings}
                        className="text-[11px] font-medium text-accent hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Detect
                      </button>
                    </div>
                    <input
                      id="digest-timezone"
                      name="timezone"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      list="common-timezones"
                      aria-invalid={timezoneError ? true : undefined}
                      aria-describedby={timezoneError ? 'digest-timezone-error' : undefined}
                      disabled={loadingSettings || !settings}
                      required
                      value={timezone}
                      onChange={(e) => {
                        setTimezone(e.target.value)
                        if (timezoneError) setTimezoneError(null)
                      }}
                      placeholder="UTC or Asia/Kolkata"
                      className={`gh-input gh-mono ${timezoneError ? 'gh-input-error' : ''}`}
                    />
                    {timezoneError && (
                      <p id="digest-timezone-error" role="alert" className="text-[12px] text-danger">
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
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-muted bg-subtle px-5 py-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sendingTest || saving || loadingSettings || !settings}
                    className="gh-btn"
                  >
                    {sendingTest ? 'Sending test…' : 'Send test digest'}
                  </button>
                  {hasUnsavedChanges && (
                    <span className="text-[12px] text-fg-muted">
                      Save preferences first to test updated settings.
                    </span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!hasUnsavedChanges || saving || sendingTest || loadingSettings || !settings}
                  className="gh-btn-primary"
                >
                  {saving ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </form>

            {/* Telegram Bot Integration Box */}
            <div className="gh-box overflow-hidden">
              <div className="gh-box-header flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-fg">
                  <TelegramIcon className="size-4 text-accent" />
                  <span>Telegram Bot Delivery</span>
                </div>
                {loadingSettings ? (
                  <span className="gh-label gh-label-neutral">Loading…</span>
                ) : !settings ? (
                  <span className="gh-label gh-label-neutral">Unavailable</span>
                ) : (
                  <span
                    className={`gh-label ${
                      settings.telegramLinked ? 'gh-label-success' : 'gh-label-neutral'
                    }`}
                  >
                    {settings.telegramLinked ? 'Connected' : 'Not linked'}
                  </span>
                )}
              </div>

              <div className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <p className="text-[13px] text-fg-muted">
                    Receive your scheduled repository briefings directly in Telegram alongside or
                    instead of email.
                  </p>

                  {settings?.telegramLinked ? (
                    confirmUnlinkTelegram ? (
                      <div
                        className="flex flex-wrap items-center gap-1.5 shrink-0"
                        role="group"
                        aria-label="Confirm Telegram disconnect"
                      >
                        <span className="text-[12px] font-medium text-danger">Disconnect?</span>
                        <button
                          type="button"
                          onClick={handleUnlinkTelegram}
                          disabled={unlinkingTelegram}
                          className="gh-btn-danger gh-btn-sm"
                        >
                          {unlinkingTelegram ? 'Disconnecting…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkTelegram(false)}
                          disabled={unlinkingTelegram}
                          className="gh-btn gh-btn-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUnlinkTelegram(true)}
                        className="gh-btn-danger shrink-0 self-start"
                      >
                        Disconnect
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={handleCreateTelegramLink}
                      disabled={linkingTelegram || verifyingTelegram || loadingSettings || !settings}
                      className="gh-btn-primary shrink-0 self-start"
                    >
                      <TelegramIcon className="size-3.5" />
                      <span>{linkingTelegram ? 'Generating…' : 'Connect Telegram'}</span>
                    </button>
                  )}
                </div>

                {tgLink && (
                  <div className="space-y-3 rounded-[6px] border border-border bg-subtle p-4 text-[13px]">
                    <p className="text-fg">
                      1. Open{' '}
                      {tgLink.deepLink ? (
                        <a
                          href={tgLink.deepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                        >
                          <span>@{tgLink.botUsername || 'Telegram bot'}</span>
                          <ExternalLinkIcon className="size-3" />
                        </a>
                      ) : (
                        <span>your Telegram bot</span>
                      )}{' '}
                      and press <strong className="text-fg">Start</strong> (or send the command
                      below):
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-canvas px-3 py-2">
                      <code className="gh-mono break-all text-[12px] text-fg">
                        /start {tgLink.token}
                      </code>
                      <button type="button" onClick={handleCopyCommand} className="gh-btn gh-btn-sm">
                        {copiedCommand ? (
                          <>
                            <CheckIcon className="size-3 text-success" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <CopyIcon className="size-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[12px] text-fg-muted">
                        2. After sending the command in Telegram, click Verify:
                      </span>
                      <button
                        type="button"
                        onClick={handleVerifyTelegram}
                        disabled={verifyingTelegram}
                        className="gh-btn-primary gh-btn-sm"
                      >
                        {verifyingTelegram ? 'Verifying…' : 'Verify connection'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Summary Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="gh-box overflow-hidden">
              <div className="gh-box-header flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                  <ClockIcon className="size-4 text-fg-muted" />
                  <span>Effective Schedule</span>
                </div>
                {hasUnsavedChanges && (
                  <span className="gh-label gh-label-attention">Unsaved edits</span>
                )}
              </div>

              <div className="divide-y divide-border-muted px-4 text-[13px]">
                <div className="flex items-center justify-between gap-2 py-3">
                  <span className="text-fg-muted">GitHub account</span>
                  <a
                    href={`https://github.com/${encodeURIComponent(user.username)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="gh-mono font-medium text-accent hover:underline"
                  >
                    @{user.username}
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2 py-3">
                  <span className="text-fg-muted">Email channel</span>
                  {loadingSettings ? (
                    <span className="text-[12px] text-fg-muted">Loading…</span>
                  ) : !settings ? (
                    <span className="gh-label gh-label-neutral">Unavailable</span>
                  ) : (
                    <span
                      className={`gh-label ${
                        settings.email ? 'gh-label-success' : 'gh-label-neutral'
                      }`}
                    >
                      {settings.email ? 'Address set' : 'Disabled'}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 py-3">
                  <span className="text-fg-muted">Telegram bot</span>
                  {loadingSettings ? (
                    <span className="text-[12px] text-fg-muted">Loading…</span>
                  ) : !settings ? (
                    <span className="gh-label gh-label-neutral">Unavailable</span>
                  ) : (
                    <span
                      className={`gh-label ${
                        settings.telegramLinked ? 'gh-label-success' : 'gh-label-neutral'
                      }`}
                    >
                      {settings.telegramLinked ? 'Connected' : 'Not linked'}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 py-3">
                  <span className="text-fg-muted">Dispatch window</span>
                  {loadingSettings ? (
                    <span className="text-[12px] text-fg-muted">Loading…</span>
                  ) : !settings ? (
                    <span className="text-[12px] text-fg-muted">Unavailable</span>
                  ) : (
                    <span className="gh-mono text-right text-[12px] font-medium text-fg">
                      {settings.digestFrequency === 'WEEKLY' ? 'Mon' : 'Daily'} ·{' '}
                      {String(settings.preferredHour).padStart(2, '0')}:00 {settings.timezone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="gh-box bg-subtle/50 p-4 text-[12px] leading-relaxed text-fg-muted space-y-1.5">
              <div className="font-semibold text-fg">Delivery behavior</div>
              <p>
                Digests run during your configured hour in your IANA timezone and cover the
                previous completed day (or Mon–Sun week). Empty periods are skipped automatically.
              </p>
              <p>
                Actual email or Telegram delivery requires the server&apos;s Resend or Telegram
                credentials to be configured.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
