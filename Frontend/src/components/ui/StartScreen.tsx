// ============================================================
// StartScreen — topic input + citation style + suggestions + history
// Design: "Deep Ink + Cold Precision" — premium card overlay
// Uses store.startMission() — no workflow logic here.
// ============================================================

import { useEffect, useState } from 'react'
import { CITATION_STYLES, type CitationStyle, type SessionSummary } from '@/types'
import type { ResearchStartOptions } from '@/events/BackendEventSource'
import {
  deleteResearchSession,
  listResearchSessions,
} from '@/events/api'
import {
  loadLastSession,
  loadRecentTopics,
  removeRecentTopic,
  type StoredSessionSnapshot,
} from '@/utils/sessionPersistence'

const SUGGESTIONS = [
  'Graph neural networks for molecular property prediction',
  'Retrieval-augmented generation for scientific writing',
  'Federated learning in healthcare diagnostics',
  'Transformer architectures for time-series forecasting',
]

const MAX_TOPIC_LENGTH = 300

interface StartScreenProps {
  onStart: (topic: string, options?: ResearchStartOptions) => void
  onOpenSession?: (id: string) => Promise<void> | void
  onResumeLast?: (snapshot: StoredSessionSnapshot) => void
}

function styleLabel(id: string | null | undefined): string {
  const found = CITATION_STYLES.find((s) => s.id === String(id || '').toLowerCase())
  return found ? found.label : 'IEEE'
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function statusMeta(status: string): { label: string; color: string; bg: string } {
  switch (status) {
    case 'completed':
      return { label: 'COMPLETE', color: '#166534', bg: '#DCFAEB' }
    case 'running':
    case 'starting':
      return { label: 'RUNNING', color: '#1D4ED8', bg: '#DDEAFF' }
    case 'cancelled':
      return { label: 'CANCELLED', color: '#B45309', bg: '#FFF3D4' }
    default:
      return { label: status.toUpperCase(), color: '#B02020', bg: '#FFE4E4' }
  }
}

export function StartScreen({ onStart, onOpenSession, onResumeLast }: StartScreenProps) {
  const [topic, setTopic] = useState('')
  const [style, setStyle] = useState<CitationStyle>('ieee')
  const [authorName, setAuthorName] = useState('')
  const [affiliation, setAffiliation] = useState('')
  const [showAuthorFields, setShowAuthorFields] = useState(false)
  const [recentTopics, setRecentTopics] = useState<string[]>(() => loadRecentTopics())
  const [lastSession] = useState<StoredSessionSnapshot | null>(() => loadLastSession())
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoadingHistory(true)
    listResearchSessions(6).then((result) => {
      if (!active) return
      setSessions(result)
      setLoadingHistory(false)
    })
    return () => { active = false }
  }, [])

  const canStart = topic.trim().length > 0

  const handleStart = () => {
    const t = topic.trim()
    if (!t) return
    onStart(t, {
      style,
      authorName: authorName.trim() || undefined,
      affiliation: affiliation.trim() || undefined,
    })
  }

  const handlePickSuggestion = (s: string) => {
    setTopic(s)
  }

  const handleRemoveRecent = (t: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setRecentTopics(removeRecentTopic(t))
  }

  const handleOpenSession = async (id: string) => {
    if (!onOpenSession) return
    setBusyId(id)
    try {
      await onOpenSession(id)
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteSession = async (id: string) => {
    setBusyId(id)
    try {
      const ok = await deleteResearchSession(id)
      if (ok) setSessions((prev) => prev.filter((s) => s.id !== id))
    } finally {
      setBusyId(null)
    }
  }

  const visibleSessions = sessions
  const selectedStyle = CITATION_STYLES.find((s) => s.id === style) ?? CITATION_STYLES[0]

  return (
    <div className="start-overlay">
      <div className="start-card">
        {/* Accent bar is rendered via ::before in CSS */}
        <div className="start-card-inner">
          {/* Logo + title */}
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <div style={{
              width: 48,
              height: 48,
              borderRadius: 13,
              background: '#14161A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px',
              boxShadow: '0 2px 12px rgba(99,149,255,0.20)',
            }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="3.5" fill="#CFE0FF" />
                <line x1="12" y1="2" x2="12" y2="6.5" stroke="#CFE0FF" strokeWidth="2" strokeLinecap="round" />
                <line x1="12" y1="17.5" x2="12" y2="22" stroke="#CFE0FF" strokeWidth="2" strokeLinecap="round" />
                <line x1="2" y1="12" x2="6.5" y2="12" stroke="#D9F2E6" strokeWidth="2" strokeLinecap="round" />
                <line x1="17.5" y1="12" x2="22" y2="12" stroke="#D9F2E6" strokeWidth="2" strokeLinecap="round" />
                <line x1="4.93" y1="4.93" x2="8.1" y2="8.1" stroke="#B8D0FF" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="15.9" y1="15.9" x2="19.07" y2="19.07" stroke="#B8D0FF" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>

            <div style={{
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: '0.09em',
              color: '#14161A',
              marginBottom: 3,
            }}>
              SCIENCE BOTS
            </div>
            <div style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 11.5,
              color: '#6B7280',
              marginBottom: 10,
            }}>
              Autonomous Research Laboratory
            </div>

            <div style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 18,
              fontWeight: 600,
              color: '#14161A',
              lineHeight: 1.3,
            }}>
              What should the agents research?
            </div>
            <div style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 11,
              color: '#7A8190',
              marginTop: 5,
              lineHeight: 1.45,
            }}>
              Five agents are sipping chai at the Chai Corner. Give them a question —
              they&rsquo;ll retrieve real scholarly literature from OpenAlex / Crossref, verify claims,
              draft a grounded manuscript and audit it for citation integrity and originality.
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              marginTop: 10,
              padding: '3px 10px',
              borderRadius: 20,
              background: '#FFF5E6',
              border: '1px solid #EFDBC0',
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: '0.04em',
              color: '#8A5A2B',
            }}>
              <span aria-hidden="true">☕</span>
              Chai Corner is open · 5 agents on break
            </div>
          </div>

          {/* Topic input */}
          <input
            id="topic-input"
            className="start-input"
            type="text"
            placeholder="Enter a specific research topic..."
            value={topic}
            maxLength={MAX_TOPIC_LENGTH}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleStart()}
            autoFocus
            style={{ marginBottom: 8 }}
          />

          {/* Suggestion chips */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            marginBottom: 14,
          }}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                className="suggestion-chip"
                onClick={() => handlePickSuggestion(s)}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Citation style selector */}
          <div style={{ marginBottom: 12 }}>
            <div className="start-section-label">CITATION STYLE</div>
            <div className="style-grid" role="radiogroup" aria-label="Citation style">
              {CITATION_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={style === s.id}
                  className={`style-option ${style === s.id ? 'style-option-active' : ''}`}
                  onClick={() => setStyle(s.id)}
                  title={s.description}
                >
                  <span className="style-option-label">{s.label}</span>
                  <span className="style-option-inline">
                    {s.inline === 'numeric' ? '[1]' : '(Author, Year)'}
                  </span>
                </button>
              ))}
            </div>
            <div className="style-hint">{selectedStyle.description}</div>
          </div>

          {/* Optional manuscript author metadata */}
          <div style={{ marginBottom: 14 }}>
            <button
              type="button"
              className="author-toggle"
              onClick={() => setShowAuthorFields((v) => !v)}
              aria-expanded={showAuthorFields}
            >
              {showAuthorFields ? '▾' : '▸'} Manuscript author details (optional)
            </button>
            {showAuthorFields && (
              <div className="author-fields">
                <input
                  id="author-name-input"
                  className="start-input start-input-sm"
                  type="text"
                  placeholder="Author name (e.g. Arpit Sharma)"
                  maxLength={120}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
                <input
                  id="affiliation-input"
                  className="start-input start-input-sm"
                  type="text"
                  placeholder="Affiliation (e.g. Department of CSE, XYZ University)"
                  maxLength={120}
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                />
                <div className="style-hint">
                  Used on the title page of the generated manuscript when you export it.
                </div>
              </div>
            )}
          </div>

          {/* Recent topics */}
          {recentTopics.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div className="start-section-label">RECENT TOPICS</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {recentTopics.map((t) => (
                  <span
                    key={t}
                    className="recent-topic-chip"
                    onClick={() => setTopic(t)}
                    title={t}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260, whiteSpace: 'nowrap' }}>
                      {t}
                    </span>
                    <button
                      className="recent-topic-remove"
                      onClick={(e) => handleRemoveRecent(t, e)}
                      aria-label={`Remove ${t} from recent topics`}
                      title="Remove"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action */}
          <button
            id="start-research-btn"
            className="start-btn"
            onClick={handleStart}
            disabled={!canStart}
          >
            GENERATE {selectedStyle.label.toUpperCase()} MANUSCRIPT
          </button>

          <div style={{
            marginTop: 10,
            textAlign: 'center',
            fontFamily: 'var(--font-sans)',
            fontSize: 11,
            color: '#6B7280',
          }}>
            Real retrieved literature only · citation-validated · AI-writing audit · no synthetic content
          </div>

          {/* Resume last finished paper */}
          {lastSession && onResumeLast && (
            <div className="start-history-block" style={{ marginTop: 18 }}>
              <div className="start-section-label">LAST PAPER ON THIS DEVICE</div>
              <div className="history-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="history-title">{lastSession.topic}</div>
                  <div className="history-meta">
                    {formatShortDate(lastSession.savedAt)}
                    {' · '}
                    {styleLabel(lastSession.finalPaper.citationStyle || lastSession.finalPaper.metadata?.citationStyle)}
                    {' · '}
                    {lastSession.sources.length} source{lastSession.sources.length === 1 ? '' : 's'}
                    {typeof lastSession.finalPaper.quality?.overallScore === 'number'
                      ? ` · integrity ${lastSession.finalPaper.quality.overallScore}/100`
                      : ''}
                  </div>
                </div>
                <button
                  className="history-action"
                  onClick={() => onResumeLast(lastSession)}
                >
                  OPEN PAPER
                </button>
              </div>
            </div>
          )}

          {/* Backend session history */}
          <div className="start-history-block" style={{ marginTop: 16 }}>
            <div className="start-section-label">
              SESSION HISTORY
              {loadingHistory && <span style={{ color: '#A0A7B4' }}> · LOADING…</span>}
            </div>
            {!loadingHistory && visibleSessions.length === 0 && (
              <div className="history-empty">No previous sessions yet — start your first research mission.</div>
            )}
            {!loadingHistory && visibleSessions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {visibleSessions.map((s) => {
                  const meta = statusMeta(s.status)
                  const canOpen = s.hasPaper && s.status === 'completed'
                  return (
                    <div key={s.id} className="history-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="history-title">{s.topic}</div>
                        <div className="history-meta">
                          <span style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 8.5,
                            fontWeight: 700,
                            color: meta.color,
                            background: meta.bg,
                            padding: '1px 5px',
                            borderRadius: 8,
                            marginRight: 6,
                          }}>
                            {meta.label}
                          </span>
                          {styleLabel(s.citationStyle || s.style)} · {s.sourceCount} src · {s.claimCount} claims
                          {typeof s.qualityScore === 'number' ? ` · Q ${s.qualityScore}/100` : ''}
                          {s.updatedAt ? ` · ${formatShortDate(s.updatedAt)}` : ''}
                        </div>
                      </div>
                      {canOpen && onOpenSession && (
                        <button
                          className="history-action"
                          disabled={busyId === s.id}
                          onClick={() => void handleOpenSession(s.id)}
                        >
                          {busyId === s.id ? '…' : 'OPEN'}
                        </button>
                      )}
                      <button
                        className="history-delete"
                        disabled={busyId === s.id}
                        onClick={() => void handleDeleteSession(s.id)}
                        title="Delete session"
                        aria-label={`Delete session ${s.topic}`}
                      >
                        ×
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
