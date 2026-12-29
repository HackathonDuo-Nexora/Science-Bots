// ============================================================
// Lightweight localStorage persistence
//
// - Last completed research session (so a finished paper can be
//   reopened even after a page refresh or backend cold restart)
// - Recent research topics (shown on the Start screen)
//
// Every access is guarded: rendering/tests must never crash when
// storage is unavailable or contains malformed data.
// ============================================================

import type { Claim, FinalPaper, ResearchEvent, Source } from '@/types'

const LAST_SESSION_KEY = 'science_bots:last_session:v1'
const RECENT_TOPICS_KEY = 'science_bots:recent_topics:v1'
const MAX_RECENT_TOPICS = 6
const MAX_STORED_EVENTS = 30

export interface StoredSessionSnapshot {
  topic: string
  finalPaper: FinalPaper
  claims: Claim[]
  sources: Source[]
  events: ResearchEvent[]
  savedAt: string
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

export function saveLastSession(snapshot: Omit<StoredSessionSnapshot, 'savedAt'>): void {
  const storage = getStorage()
  if (!storage) return
  try {
    const payload: StoredSessionSnapshot = {
      ...snapshot,
      events: snapshot.events.slice(0, MAX_STORED_EVENTS),
      savedAt: new Date().toISOString(),
    }
    storage.setItem(LAST_SESSION_KEY, JSON.stringify(payload))
  } catch {
    // Quota exceeded or serialization issue — non-critical.
  }
}

export function loadLastSession(): StoredSessionSnapshot | null {
  const storage = getStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(LAST_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSessionSnapshot>
    if (!parsed || typeof parsed.topic !== 'string' || !parsed.finalPaper) return null
    return {
      topic: parsed.topic,
      finalPaper: parsed.finalPaper,
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export function clearLastSession(): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(LAST_SESSION_KEY)
  } catch {
    // ignore
  }
}

export function loadRecentTopics(): string[] {
  const storage = getStorage()
  if (!storage) return []
  try {
    const raw = storage.getItem(RECENT_TOPICS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((t): t is string => typeof t === 'string' && t.trim() !== '').slice(0, MAX_RECENT_TOPICS)
  } catch {
    return []
  }
}

export function saveRecentTopic(topic: string): string[] {
  const clean = topic.trim()
  if (!clean) return loadRecentTopics()
  const existing = loadRecentTopics().filter((t) => t.toLowerCase() !== clean.toLowerCase())
  const next = [clean, ...existing].slice(0, MAX_RECENT_TOPICS)
  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(RECENT_TOPICS_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  return next
}

export function removeRecentTopic(topic: string): string[] {
  const next = loadRecentTopics().filter((t) => t !== topic)
  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(RECENT_TOPICS_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  return next
}
