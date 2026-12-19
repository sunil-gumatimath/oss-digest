# 01 — Requirements, MVP Scope & User Flows

## 1. Product Goal

Let developers follow public GitHub repositories and receive **useful, scannable scheduled summaries** of:
- **Releases** (major/minor/patch highlights and breaking changes)
- **Pull Requests** (merged feature, performance, or breaking PRs)
- **Issues** (high-signal discussions/bugs based on reactions or comments)
- **Security Notices** (GitHub Security Advisories / CVEs affecting the repo)

---

## 2. MVP Scope vs. Deferred Features

### In Scope (MVP)
- **GitHub OAuth2 Login:** Sign in with GitHub (`read:user`, `user:email` scopes only).
- **Repository Following:** Add public repos by `owner/name` or quick-import from the user's GitHub Stars.
- **Per-Repo Preferences:** Toggle categories (`Releases`, `PRs`, `Issues`, `Security`) and pause/resume individual repos.
- **Schedule Settings:** Choose `Daily` or `Weekly` digest cadence, preferred delivery hour, and timezone.
- **Shared Repo Sync & Summarization:** Fetch each unique followed repository once per cycle and cache period summaries per repo.
- **Primary Delivery + Web Archive:** Deliver digests via **Email (Resend)** (with optional **Telegram Bot** linking) and browse past digests in the web app.
- **Custom Topic Filters:** Filter per-repository events by a natural-language-style topic text, using AI when a provider is configured and deterministic keyword matching as fallback.

### Deferred (Post-MVP)
- Private repository tracking via GitHub App installation + webhooks.
- Slack, Discord, MS Teams, and RSS delivery channels.
- Team workspaces and shared organization digests.
- Automated dependency file scanning (`pom.xml`, `package.json`, `requirements.txt` import).

---

## 3. Main User Flows & Screens

1. **Landing & Auth (`/`)**
   - Value proposition + sample digest preview + **Sign in with GitHub** button.
2. **Followed Repositories (`/repos`)**
   - Search/add by `owner/repo` (or GitHub URL) or import from GitHub Stars.
   - Rows showing each repo, active category toggles, topic filter editor, synced events inspector, last sync timestamp, and Pause/Unfollow actions.
3. **Digest Archive (`/digests`)**
   - Chronological feed of generated digests, filterable by repository, cadence (`Daily` / `Weekly`), or search query.
   - Each bullet links directly to the underlying GitHub release, PR, issue, or advisory.
4. **Delivery & Schedule Settings (`/settings`)**
   - Frequency (`Daily` / `Weekly`), preferred hour, IANA timezone (with browser detect).
   - Delivery channel config: delivery email address (ownership verification is not yet implemented) + optional Telegram link (`/start <token>`, 30-minute expiring token).

---

## 4. Anti-Spam & Digest Quality Rules

To ensure users actually read digests instead of muting them:

1. **Skip Empty Digests:** Never send an email/message if followed repos had zero qualifying activity in the period.
2. **Pre-LLM Signal Filtering:**
   - **Include:** Official releases, published security advisories, merged PRs with high-signal labels (`breaking`, `security`, `feature`, `performance`), and issues above a reaction/comment threshold.
   - **Exclude:** Bot PRs (`dependabot`, `renovate`, `github-actions`), chore/typo/CI-only commits, and stale/unmerged noise.
3. **Strict Per-Repo Cap:** Limit each repository section to **3–5 bullets** plus a *"View all N changes on GitHub"* link.
4. **Single Batched Digest:** Send one combined digest per user schedule—never one notification per repository.
5. **1-Click Mute / Pause:** Include signed 30-day *"Pause repo"* and *"Unsubscribe"* links in every email and Telegram message.
