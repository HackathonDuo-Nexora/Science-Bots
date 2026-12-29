// ============================================================
// ConflictBanner — persistent "Review Gate" status card
// Connects the HUD evidence dock with the Reviewer's verdict:
//   • active conflict flagged in the lab → red alert
//   • conflict re-checked and resolved    → green confirmation
//   • completed audit                     → integrity summary
//   • live mission before claims          → calm waiting state
// ============================================================

import { motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, FileSearch, ShieldCheck } from 'lucide-react'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'

type GateTone = 'success' | 'danger' | 'warning' | 'info' | 'idle'

function GateIcon({ tone }: { tone: GateTone }) {
  if (tone === 'danger' || tone === 'warning') return <AlertTriangle size={12} />
  if (tone === 'success') return <ShieldCheck size={12} />
  if (tone === 'info') return <FileSearch size={12} />
  return <CheckCircle2 size={12} />
}

export function ConflictBanner() {
  const claims = useScienceBotsStore((s) => s.claims)
  const events = useScienceBotsStore((s) => s.events)
  const sources = useScienceBotsStore((s) => s.sources)
  const phase  = useScienceBotsStore((s) => s.phase)
  const finalPaper = useScienceBotsStore((s) => s.finalPaper)

  if (phase === 'start') return null

  const total = claims.length
  const supported = claims.filter((c) => c.verificationStatus === 'supported').length
  const conflicts = claims.filter((c) => c.verificationStatus === 'conflict').length
  const unsupported = claims.filter((c) => c.verificationStatus === 'unsupported').length
  const hasConflictEvent = events.some((e) => e.type === 'conflict_detected')
  const quality = finalPaper?.quality
  const integritySuffix = typeof quality?.overallScore === 'number'
    ? ` · integrity ${quality.overallScore}/100`
    : ''

  let tone: GateTone = 'idle'
  let stateLabel = 'STANDBY'
  let title = 'AWAITING EVIDENCE'
  let detail = 'The review gate opens once the first claims arrive from the lab.'

  if (conflicts > 0) {
    tone = 'danger'
    stateLabel = 'FLAGGED'
    title = 'CLAIM NEEDS RESEARCH'
    detail = 'Reviewer flagged conflicting evidence. Orchestrator is re-routing to the Researcher for another source pass.'
  } else if (phase === 'completed' && total > 0) {
    const allClear = supported === total && unsupported === 0
    tone = allClear ? 'success' : 'warning'
    stateLabel = allClear ? 'CLEARED' : 'REVIEW'
    title = allClear ? 'EVIDENCE VERIFIED' : 'AUDIT COMPLETE'
    detail = allClear
      ? `All ${total} claim${total === 1 ? '' : 's'} backed by retrieved literature${integritySuffix}.`
      : `${supported}/${total} claims supported${unsupported > 0 ? `, ${unsupported} flagged for review` : ''}${integritySuffix}.`
  } else if (hasConflictEvent && supported > 0) {
    tone = 'success'
    stateLabel = 'RESOLVED'
    title = 'CONFLICT RESOLVED'
    detail = `Reviewer approved after a fresh evidence check — ${supported}/${total} claims supported so far.`
  } else if (total > 0) {
    tone = 'info'
    stateLabel = 'CHECKING'
    title = 'VERIFICATION IN PROGRESS'
    detail = `Reviewer is checking ${total} claim${total === 1 ? '' : 's'} against ${sources.length} retrieved source${sources.length === 1 ? '' : 's'}.`
  }

  const checkedCount = supported + conflicts + unsupported
  const meterPct = total > 0 ? Math.round((supported / total) * 100) : 0

  return (
    <motion.aside
      className={`hud-card gate-card gate-card-${tone}`}
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-live="polite"
      aria-label="Review gate status"
    >
      <div className="hud-card-head">
        <div className="hud-card-heading">
          <span className={`gate-icon gate-icon-${tone}`} aria-hidden="true">
            <GateIcon tone={tone} />
          </span>
          <span className="hud-card-kicker">REVIEW GATE</span>
        </div>
        <span className={`gate-state gate-state-${tone}`}>
          <span className="gate-state-dot" />
          {stateLabel}
        </span>
      </div>

      <div className="gate-title">{title}</div>
      <div className="gate-detail">{detail}</div>

      <div className="gate-meter-row">
        <div className="gate-meter" aria-hidden="true">
          <div
            className={`gate-meter-fill gate-meter-fill-${tone}`}
            style={{ width: `${meterPct}%` }}
          />
        </div>
        <div className="gate-stats">
          <span><strong>{supported}</strong> supported</span>
          <span><strong>{conflicts}</strong> conflict{conflicts === 1 ? '' : 's'}</span>
          <span><strong>{checkedCount}/{total}</strong> checked</span>
        </div>
      </div>
    </motion.aside>
  )
}
