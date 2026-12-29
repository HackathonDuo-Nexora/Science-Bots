// ============================================================
// CommandBar — full-width mission command header
// Replaces the old floating branding / mission pill with one
// systematic top rail: brand, live topic, 5-step pipeline,
// counters, elapsed timer and mission actions.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { CITATION_STYLES, type AppPhase, type ResearchEvent } from '@/types'

interface CommandBarProps {
  onCancel?: () => void
  onNewResearch?: () => void
}

const STEPS = [
  { key: 'brief', label: 'Brief' },
  { key: 'retrieve', label: 'Retrieve' },
  { key: 'verify', label: 'Verify' },
  { key: 'draft', label: 'Draft' },
  { key: 'audit', label: 'Audit' },
] as const

function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00'
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function hasEvent(events: ResearchEvent[], type: ResearchEvent['type']): boolean {
  return events.some((e) => e.type === type)
}

function deriveSteps(input: {
  phase: AppPhase
  events: ResearchEvent[]
  sourcesCount: number
  claimsCount: number
  hasFinalPaper: boolean
}) {
  const { phase, events, sourcesCount, claimsCount, hasFinalPaper } = input
  const terminal = phase === 'completed'

  // A step is "done" only when its downstream artefact exists.
  const done: boolean[] = [
    phase !== 'loading',
    sourcesCount > 0 || terminal,
    claimsCount > 0 || terminal,
    hasEvent(events, 'draft_updated') || hasFinalPaper || terminal,
    terminal || hasEvent(events, 'paper_final'),
  ]

  // Once a step is undone, later steps cannot be done.
  let blocked = false
  for (let i = 0; i < done.length; i++) {
    if (blocked) done[i] = false
    if (!done[i]) blocked = true
  }

  const running = phase === 'loading' || phase === 'active'
  const activeIndex = running ? done.findIndex((d) => !d) : -1
  return { done, activeIndex }
}

export function CommandBar({ onCancel, onNewResearch }: CommandBarProps) {
  const phase = useScienceBotsStore((s) => s.phase)
  const topic = useScienceBotsStore((s) => s.topic)
  const progress = useScienceBotsStore((s) => s.progress)
  const sources = useScienceBotsStore((s) => s.sources)
  const claims = useScienceBotsStore((s) => s.claims)
  const events = useScienceBotsStore((s) => s.events)
  const finalPaper = useScienceBotsStore((s) => s.finalPaper)
  const citationStyle = useScienceBotsStore((s) => s.citationStyle)
  const startedAt = useScienceBotsStore((s) => s.missionStartedAt)

  const [now, setNow] = useState(() => Date.now())

  const isRunning = phase === 'loading' || phase === 'active'
  const isTerminal = phase === 'completed' || phase === 'error' || phase === 'cancelled' || phase === 'disconnected'

  useEffect(() => {
    if (!isRunning || !startedAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isRunning, startedAt])

  const styleMeta = useMemo(
    () => CITATION_STYLES.find((s) => s.id === citationStyle) ?? CITATION_STYLES[0],
    [citationStyle],
  )

  const supportedCount = claims.filter((c) => c.verificationStatus === 'supported').length
  const elapsedLabel = startedAt && (isRunning || isTerminal) ? formatElapsed(now - startedAt) : '—'

  const { done, activeIndex } = deriveSteps({
    phase,
    events,
    sourcesCount: sources.length,
    claimsCount: claims.length,
    hasFinalPaper: Boolean(finalPaper),
  })

  const phaseLabel =
    phase === 'loading' ? 'INITIALIZING' :
    phase === 'completed' ? 'COMPLETE' :
    phase === 'error' ? 'ERROR' :
    phase === 'cancelled' ? 'CANCELLED' :
    phase === 'disconnected' ? 'OFFLINE' :
    `${progress}%`

  const phaseTone =
    phase === 'completed' ? 'done' :
    phase === 'error' ? 'error' :
    phase === 'cancelled' || phase === 'disconnected' ? 'warn' :
    phase === 'loading' ? 'load' :
    'work'

  const statusCopy =
    phase === 'loading' ? 'MISSION BRIEFING' :
    phase === 'completed' ? 'MANUSCRIPT READY' :
    phase === 'error' ? 'MISSION STOPPED' :
    phase === 'cancelled' ? 'MISSION CANCELLED' :
    phase === 'disconnected' ? 'STREAM INTERRUPTED' :
    'MISSION IN PROGRESS'

  const visibleSteps = STEPS

  return (
    <motion.header
      className="command-bar"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* ── Brand cluster ── */}
      <div className="cmd-brand">
        <div className="cmd-logo" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="2.6" fill="#FFE3B0" />
            <line x1="8" y1="1" x2="8" y2="4" stroke="#FFE3B0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8" y1="12" x2="8" y2="15" stroke="#FFE3B0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="1" y1="8" x2="4" y2="8" stroke="#BFD8D0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="12" y1="8" x2="15" y2="8" stroke="#BFD8D0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="3.2" y1="3.2" x2="5.5" y2="5.5" stroke="#BFD8D0" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="10.5" y1="10.5" x2="12.8" y2="12.8" stroke="#BFD8D0" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </div>
        <div className="cmd-brand-copy">
          <div className="cmd-brand-name">SCIENCE BOTS</div>
          <div className="cmd-brand-sub">RESEARCH ATELIER</div>
        </div>
        <div className="cmd-brand-chips">
          <span className="cmd-chip cmd-chip-live">
            <span className="cmd-live-dot" />
            REAL LITERATURE
          </span>
          <span className="cmd-chip cmd-chip-style">{styleMeta.label}</span>
        </div>
      </div>

      {/* ── Mission cluster ── */}
      <div className="cmd-mission">
        <div className="cmd-mission-top">
          <span className={`cmd-status-dot cmd-tone-${phaseTone}`} />
          <span className={`cmd-status-label cmd-tone-${phaseTone}`}>{statusCopy}</span>
          <span className="cmd-divider" aria-hidden="true">/</span>
          <span className="cmd-topic" title={topic || 'Research mission'}>
            {topic || 'Research mission'}
          </span>
          <span className="cmd-meta">
            {sources.length} SRC · {supportedCount > 0 ? `${supportedCount}/${claims.length} VERIFIED` : `${claims.length} CLAIMS`}
          </span>
        </div>

        <div className="cmd-stepper" aria-label="Research pipeline">
          {visibleSteps.map((step, i) => {
            const isDone = done[i]
            const isActive = activeIndex === i
            const cls = isDone ? 'done' : isActive ? 'active' : 'pending'
            return (
              <div key={step.key} className={`cmd-step cmd-step-${cls}`}>
                <span className="cmd-step-node">
                  {isDone ? (
                    <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                      <path d="M2 5.2L4.1 7.3L8 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <span className="cmd-step-index">{i + 1}</span>
                  )}
                </span>
                <span className="cmd-step-label">{step.label}</span>
                {i < visibleSteps.length - 1 && (
                  <span className={`cmd-step-line${isDone ? ' cmd-step-line-done' : ''}`} aria-hidden="true" />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Stats + actions cluster ── */}
      <div className="cmd-actions">
        <div className="cmd-stat">
          <span className="cmd-stat-label">ELAPSED</span>
          <span className="cmd-stat-value">{elapsedLabel}</span>
        </div>
        <div className="cmd-stat cmd-stat-progress">
          <span className="cmd-stat-label">PROGRESS</span>
          <span className={`cmd-stat-value cmd-tone-${phaseTone}`}>{phaseLabel}</span>
        </div>

        {isRunning && onCancel && (
          <button
            id="mission-cancel-btn"
            type="button"
            className="cmd-btn cmd-btn-ghost"
            onClick={onCancel}
            title="Cancel research"
          >
            CANCEL
          </button>
        )}

        {isTerminal && onNewResearch && (
          <button
            id="mission-new-btn"
            type="button"
            className="cmd-btn cmd-btn-primary"
            onClick={onNewResearch}
            title="Start a new research mission"
          >
            NEW RESEARCH
          </button>
        )}
      </div>

      {/* Progress hairline along bottom edge */}
      <div className="cmd-progress-track" aria-hidden="true">
        <div
          className={`cmd-progress-fill cmd-progress-${phaseTone}`}
          style={{
            width: phase === 'loading' ? '6%' : phase === 'completed' ? '100%' : `${Math.max(0, Math.min(100, progress))}%`,
          }}
        />
      </div>
    </motion.header>
  )
}
