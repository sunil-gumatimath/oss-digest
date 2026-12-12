import { FormEvent, useEffect, useState } from 'react'
import { api, TelegramLink, User, UserSettings } from '../api'
import { ErrorBanner, NoticeBanner, Route, WorkspaceFrame } from './Layout'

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
    <WorkspaceFrame
      user={user}
      activeRoute="/settings"
      onNavigate={onNavigate}
      onLogout={onLogout}
      theme={theme}
      onToggleTheme={onToggleTheme}
      eyebrow="Delivery & Cadence"
      title="Schedule & channels"
      subtitle="Configure when and where you receive your curated repository digests."
    >
      <div className="space-y-6">
        {notice && <NoticeBanner message={notice} />}
        {error && <ErrorBanner message={error} />}
        {loadingSettings && (
          <div role="status" aria-live="polite" className="ch-card p-6 text-[14px] text-mute">
            Loading delivery settings…
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Main Forms */}
          <div className="lg:col-span-8 space-y-6">
            <form
              onSubmit={handleSave}
              aria-busy={saving}
              className="ch-card-elevated p-5 sm:p-6 space-y-6"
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

              <div className="grid gap-6 sm:grid-cols-3">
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
                    <p role="alert" className="pt-1 text-[12px] font-semibold text-error">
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
                    <p role="alert" className="pt-1 text-[12px] font-semibold text-error">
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

            <div className="ch-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
                <div className="ch-eyebrow text-open-green">✓ Telegram is linked and active</div>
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

          {/* Right Status & Disclosure Rail */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="ch-card p-5 sm:p-6 space-y-3">
              <div className="ch-eyebrow text-mute">Channel Status</div>
              <div className="divide-y divide-hairline-soft border-t border-hairline-soft text-[13px]">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-slate">Account</span>
                  <span className="font-semibold text-ink">@{user.username}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-slate">Email (Resend)</span>
                  <span className={`ch-eyebrow ${email ? 'text-open-green' : 'text-mute'}`}>
                    {email ? 'Configured' : 'Unset'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-slate">Telegram Bot</span>
                  <span
                    className={`ch-eyebrow ${
                      settings?.telegramLinked ? 'text-open-green' : 'text-mute'
                    }`}
                  >
                    {settings?.telegramLinked ? 'Connected' : 'Not linked'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5">
                  <span className="text-slate">Schedule</span>
                  <span className="ch-tabular text-right font-semibold text-ink">
                    {frequency === 'WEEKLY' ? 'Weekly' : 'Daily'} ·{' '}
                    {hour ? `${hour.padStart(2, '0')}:00` : '--:--'} {timezone}
                  </span>
                </div>
              </div>
            </div>

            <div className="ch-disclosure-block ch-disclosure space-y-2">
              <p className="font-bold text-ink">Delivery Disclosure</p>
              <p>
                Digests dispatch during the configured preferred hour in your IANA timezone. Use
                &ldquo;Send Test Digest Now&rdquo; to verify your Email or Telegram channel
                immediately.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
