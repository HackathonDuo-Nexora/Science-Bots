// ============================================================
// ActivityPanel — right-rail scrollable event feed
// Shows the mission log from the Zustand store.
// Driven entirely by the ResearchEvent log.
// ============================================================

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import type { ResearchEvent } from '@/types'
import {
  ArrowRight,
  Plus,
  CheckCircle,
  AlertTriangle,
  HelpCircle,
  RefreshCw,
  FileEdit,
  Star,
  X,
  Dot,
} from 'lucide-react'

function agentLabel(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1)
}

function eventIcon(type: ResearchEvent['type']): { Icon: React.ElementType; color: string } {
  switch (type) {
    case 'handoff':                 return { Icon: ArrowRight,    color: '#3C63D8' }
    case 'evidence_found':          return { Icon: Plus,           color: '#3C63D8' }
    case 'claim_verified':          return { Icon: CheckCircle,   color: '#1F8A5B' }
    case 'conflict_detected':       return { Icon: AlertTriangle, color: '#D14343' }
    case 'insufficient_evidence':   return { Icon: HelpCircle,   color: '#B87718' }
    case 'revision_required':       return { Icon: RefreshCw,    color: '#B87718' }
    case 'draft_updated':           return { Icon: FileEdit,      color: '#B87718' }
    case 'paper_final':             return { Icon: Star,          color: '#1F8A5B' }
    case 'error':                   return { Icon: X,             color: '#D14343' }
    default:                        return { Icon: Dot,            color: '#7A766E' }
  }
}

function relTime(isoTs: string): string {
  const diffMs = Date.now() - new Date(isoTs).getTime()
  if (diffMs < 2000) return 'now'
  if (diffMs < 60000) return `${Math.floor(diffMs / 1000)}s`
  return `${Math.floor(diffMs / 60000)}m`
}

interface EventRowProps { event: ResearchEvent }
function EventRow({ event }: EventRowProps) {
  const { Icon, color } = eventIcon(event.type)
  const isConflict  = event.type === 'conflict_detected'
  const isNeedsWork = event.type === 'insufficient_evidence' || event.type === 'revision_required'
  const isFinal     = event.type === 'paper_final'
  const tone = isConflict ? ' alert' : isNeedsWork ? ' warn' : isFinal ? ' done' : ''

  return (
    <motion.div
      className={`activity-row${tone}`}
      initial={{ opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      title={event.message}
    >
      <div
        className="activity-row-icon"
        style={{
          color,
          background: `${color}14`,
          borderColor: `${color}38`,
        }}
      >
        <Icon size={10} />
      </div>

      <div className="activity-row-body">
        <div className="activity-row-head">
          <span className="activity-row-agent">{agentLabel(event.agent)}</span>
          <span className="activity-row-time">{relTime(event.ts)}</span>
        </div>
        <div className="activity-row-msg">{event.message}</div>
      </div>
    </motion.div>
  )
}

export function ActivityPanel() {
  const [expanded, setExpanded] = useState(false)
  const events = useScienceBotsStore((s) => s.events)
  const phase  = useScienceBotsStore((s) => s.phase)

  if (phase === 'start') return null

  const visible = expanded ? events : events.slice(0, 8)
  const hasMore = events.length > 8

  return (
    <motion.div
      className={`activity-panel${expanded ? ' activity-panel-expanded' : ''}`}
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="hud-card activity-card">
        {/* Header */}
        <div className="hud-card-head">
          <div className="hud-card-heading">
            <span className="hud-live-dot hud-live-dot-blue" aria-hidden="true" />
            <span className="hud-card-kicker">ACTIVITY</span>
            <span className="hud-count-pill">{events.length}</span>
          </div>
          {hasMore && (
            <button
              id="activity-expand-btn"
              type="button"
              className="hud-link-btn"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
            >
              {expanded ? 'COLLAPSE' : `ALL ${events.length}`}
            </button>
          )}
        </div>
        <div className="hud-card-sub">
          {phase === 'completed' ? 'MISSION LOG · COMPLETE' : 'MISSION LOG · LIVE FEED'}
        </div>

        {/* Event list */}
        <div className="activity-list sb-scroll">
          {visible.length === 0 ? (
            <div className="activity-empty">
              Waiting for the crew&rsquo;s first update…
            </div>
          ) : (
            visible.map((e) => <EventRow key={e.id} event={e} />)
          )}
        </div>
      </div>
    </motion.div>
  )
}
