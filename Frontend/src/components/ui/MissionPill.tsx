// ============================================================
// MissionPill — top-center floating mission progress pill
// Shows topic, progress %, live counts, elapsed time and
// cancel / new-research actions.
// ============================================================

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'

interface MissionPillProps {
  onCancel?: () => void
  onNewResearch?: () => void
}

function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00'
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function MissionPill({ onCancel, onNewResearch }: MissionPillProps) {
  const phase    = useScienceBotsStore((s) => s.phase)
  const topic    = useScienceBotsStore((s) => s.topic)
  const progress = useScienceBotsStore((s) => s.progress)
  const sources  = useScienceBotsStore((s) => s.sources)
  const claims   = useScienceBotsStore((s) => s.claims)
  const startedAt = useScienceBotsStore((s) => s.missionStartedAt)

  const [now, setNow] = useState(() => Date.now())

  const isRunning = phase === 'loading' || phase === 'active'
  const isTerminal = phase === 'completed' || phase === 'error' || phase === 'cancelled'

  useEffect(() => {
    if (!isRunning || !startedAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isRunning, startedAt])

  if (phase === 'start') return null

  const phaseLabel =
    phase === 'loading'      ? 'INITIALIZING' :
    phase === 'completed'    ? 'COMPLETE' :
    phase === 'error'        ? 'ERROR' :
    phase === 'cancelled'    ? 'CANCELLED' :
    phase === 'disconnected' ? 'DISCONNECTED' :
    `${progress}%`

  const phaseColor =
    phase === 'completed'    ? 'var(--state-green)' :
    phase === 'error'        ? 'var(--state-red)' :
    phase === 'cancelled'    ? 'var(--state-amber)' :
    phase === 'disconnected' ? 'var(--state-amber)' :
    'var(--accent)'

  const phaseTextColor =
    phase === 'completed'    ? '#166534' :
    phase === 'error'        ? '#B91C1C' :
    phase === 'cancelled'    ? '#B45309' :
    phase === 'disconnected' ? '#B45309' :
    '#1D4ED8'

  const elapsedLabel = startedAt && (isRunning || isTerminal) ? formatElapsed(now - startedAt) : null
  const supportedCount = claims.filter((c) => c.verificationStatus === 'supported').length

  return (
    <div className="mission-pill" style={{
      position: 'absolute',
      top: 20,
      left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 6,
      pointerEvents: 'none',
      zIndex: 30,
      maxWidth: 'calc(100vw - 40px)',
    }}>
      <motion.div
        className="panel"
        initial={{ opacity: 0, y: -12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        style={{
          padding: '7px 14px 7px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          maxWidth: '100%',
        }}
      >
        {/* Phase dot */}
        <span style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: phaseColor,
          flexShrink: 0,
          boxShadow: isRunning ? `0 0 7px ${phaseColor}` : 'none',
        }} />

        {/* Topic + meta */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--dash-text-primary)',
            maxWidth: 'min(280px, 26vw)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {topic || 'Research Mission'}
          </span>
          {(sources.length > 0 || claims.length > 0) && (
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 8.5,
              color: 'var(--dash-text-muted)',
              letterSpacing: '0.05em',
              whiteSpace: 'nowrap',
              display: 'block',
              maxWidth: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {sources.length} SOURCE{sources.length === 1 ? '' : 'S'}
              {' · '}
              {supportedCount > 0 ? `${supportedCount} VERIFIED` : `${claims.length} CLAIM${claims.length === 1 ? '' : 'S'}`}
            </span>
          )}
        </div>

        {/* Divider */}
        <span style={{ color: 'var(--dash-text-dim)', fontSize: 14 }}>|</span>

        {/* Elapsed */}
        {elapsedLabel && (
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'var(--dash-text-muted)',
            letterSpacing: '0.03em',
            flexShrink: 0,
          }}>
            {elapsedLabel}
          </span>
        )}

        {/* Progress */}
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          fontWeight: 700,
          color: phaseTextColor,
          letterSpacing: '0.04em',
          minWidth: 44,
          textAlign: 'right',
          flexShrink: 0,
        }}>
          {phaseLabel}
        </span>

        {/* Cancel action */}
        {isRunning && onCancel && (
          <button
            id="mission-cancel-btn"
            onClick={onCancel}
            title="Cancel research"
            style={{
              pointerEvents: 'auto',
              background: 'none',
              border: '1px solid #F0C0C0',
              borderRadius: 5,
              padding: '3px 8px',
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: '0.05em',
              color: '#B02020',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'background 0.12s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#FFF0F0' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'none' }}
          >
            CANCEL
          </button>
        )}

        {/* New research action */}
        {isTerminal && onNewResearch && (
          <button
            id="mission-new-btn"
            onClick={onNewResearch}
            title="Start a new research mission"
            style={{
              pointerEvents: 'auto',
              background: '#14161A',
              border: '1px solid #14161A',
              borderRadius: 5,
              padding: '4px 9px',
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: '0.05em',
              color: '#FFFFFF',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'opacity 0.12s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.85' }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
          >
            NEW RESEARCH
          </button>
        )}
      </motion.div>

      {/* Progress track */}
      {(phase === 'active' || phase === 'loading') && (
        <div className="progress-track" style={{ width: 280, maxWidth: '100%' }}>
          <div
            className="progress-fill"
            style={{ width: phase === 'loading' ? '4%' : `${progress}%` }}
          />
        </div>
      )}
    </div>
  )
}
