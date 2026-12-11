# Open Source Project Digest

A standalone developer tool for following public GitHub repositories and receiving curated, noise-free scheduled digests of releases, notable pull requests, high-signal issues, and security advisories.

## Why This Exists

GitHub's built-in "Watch" notifications are too noisy for tracking dozens of dependencies or open-source projects, while checking release notes and security advisories manually across repositories is slow and easy to miss. **Open Source Project Digest** aggregates activity once per repository, filters out bot/chore noise, summarizes what actually matters, and delivers a single scheduled digest.

## Tech Stack (Recommended)

- **Backend:** Java 21+, Spring Boot 3.x, Spring Security (GitHub OAuth2 + JWT), Spring AI
- **Scheduling:** Spring `@Scheduled` + ShedLock (or JobRunr)
- **Database:** PostgreSQL 16+ (Flyway migrations)
- **Frontend:** React + TypeScript + Tailwind CSS
- **Delivery:** Resend (primary Email channel) + optional Telegram Bot API
- **Deployment:** Docker + Hetzner VPS (Coolify) or Railway

## Documentation Index

- [01 — Requirements, MVP & User Flows](./docs/01-requirements-and-mvp.md)
- [02 — Architecture, Data Model & GitHub Sync](./docs/02-architecture-and-data-model.md)
- [03 — Phased Implementation Plan & Risk Checklist](./docs/03-implementation-plan.md)
