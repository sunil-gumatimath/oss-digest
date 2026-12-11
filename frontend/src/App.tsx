import { useEffect, useState } from 'react'

interface HealthResponse {
  status: string
  service: string
  timestamp: string
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<HealthResponse>
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <div className="max-w-2xl w-full space-y-8 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/70 px-3.5 py-1 text-xs font-medium text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Open Source Project Digest
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
          Curated GitHub Digests, Zero Noise.
        </h1>

        <p className="text-slate-400 text-lg leading-relaxed">
          Follow public GitHub repositories and receive scheduled, AI-summarized digests of
          releases, notable PRs, high-signal issues, and security advisories.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <a
            href="/oauth2/authorization/github"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 shadow hover:bg-slate-200 transition"
          >
            Continue with GitHub
          </a>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-left text-xs text-slate-400">
          <div className="font-semibold text-slate-300 mb-1">Backend Status</div>
          {health ? (
            <div className="text-emerald-400">
              {health.service} is {health.status} ({health.timestamp})
            </div>
          ) : (
            <div>
              {error ? `Backend unreachable (${error})` : 'Checking /api/health...'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
