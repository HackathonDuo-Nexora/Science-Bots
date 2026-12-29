// ============================================================
// Shared backend API helpers
// ============================================================

import type { SessionSummary } from '@/types'
import type { BackendSession, SessionListResponse } from './adaptBackendEvent'

const hostname = typeof window !== 'undefined' ? window.location.hostname : ''
const isLocalhost = !hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
// Production fallback keeps the deployed Netlify site wired to the project's
// own Render API even if VITE_API_URL was not injected at build time.
const fallbackBase = isLocalhost ? 'http://localhost:3000' : 'https://science-bots-api.onrender.com'
const configuredBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '') as string
// Ignore any stale build setting that still points at the previous team URL.
const legacyBasePattern = /science-bots-backend\.onrender\.com/i
const rawBase = configuredBase && !legacyBasePattern.test(configuredBase) ? configuredBase : fallbackBase
export const API_BASE = rawBase.trim().replace(/\/+$/, '').replace(/\/api$/, '')

/** List recent research sessions (history). Returns [] on any failure. */
export async function listResearchSessions(limit = 8): Promise<SessionSummary[]> {
  try {
    const res = await fetch(`${API_BASE}/api/research?limit=${encodeURIComponent(String(limit))}`)
    if (!res.ok) return []
    const data = await res.json() as SessionListResponse
    if (!data?.success || !Array.isArray(data.research)) return []
    return data.research
  } catch {
    return []
  }
}

/** Fetch a full session record (sources, claims, paper, events). */
export async function getResearchSession(id: string): Promise<BackendSession | null> {
  try {
    const res = await fetch(`${API_BASE}/api/research/${encodeURIComponent(id)}`)
    if (!res.ok) return null
    const data = await res.json() as { success: boolean; research?: BackendSession }
    if (!data?.success || !data.research) return null
    return data.research
  } catch {
    return null
  }
}

/** Cancel a running research session. Returns true when accepted. */
export async function cancelResearchSession(id: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/research/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    })
    return res.ok
  } catch {
    return false
  }
}

/** Delete a research session from backend history. */
export async function deleteResearchSession(id: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/research/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    return res.ok
  } catch {
    return false
  }
}
