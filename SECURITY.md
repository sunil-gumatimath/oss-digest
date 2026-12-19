# Security Policy

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Instead, use GitHub's **Private Vulnerability Reporting** ("Security" tab -> "Advisories" -> "Report a vulnerability") on this repository, or contact the repository maintainer directly with:

- A description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof of concept
- Affected files, endpoints, or configuration

## Branch & CI Security Controls

The `main` branch is protected with:

- Required pull requests before merging
- Required passing CI status checks (`Backend Test` and `Frontend Build`)
- Blocked force pushes and branch deletions
- Required conversation resolution
- Automated CodeQL analysis, `npm audit`, Dependabot security updates, and GitHub secret scanning

## Deployment Security Checklist

Before deploying outside local development:

1. Set `JWT_SECRET` to a cryptographically random 256-bit (or longer) secret; startup rejects missing, short, or placeholder secrets. Optionally set a separate `APP_ENCRYPTION_KEY` for AES-256-GCM encryption of stored GitHub OAuth tokens.
2. Never commit `.env` files or API credentials (`GITHUB_CLIENT_SECRET`, `GITHUB_TOKEN`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`).
3. Serve the application behind HTTPS and set `FRONTEND_URL` to the production origin.
4. Use strong database credentials for PostgreSQL and restrict database network exposure.
5. Configure structured logging (`LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs`) and log retention (`docker-compose.yml` configures `json-file` rotation at `10m` × `5`).
6. Note that delivery email addresses are not ownership-verified yet; monitor rate-limited `POST /api/digests/send-test` usage in public deployments.
