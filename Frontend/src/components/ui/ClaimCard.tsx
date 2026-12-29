// ============================================================
// ClaimCard — bottom-left evidence dock
// Shows the selected claim, verification badge, confidence and
// linked sources. Expands into a detailed evidence view.
// ============================================================

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import type { Claim, Source } from '@/types'

// ─────────────────────────────────────────────
// Verification badge
// ─────────────────────────────────────────────
function VerificationBadge({
  status,
  evidenceCount = 1,
  sourceCount = 1,
}: {
  status: Claim['verificationStatus']
  evidenceCount?: number
  sourceCount?: number
}) {
  const effectiveStatus = (status === 'supported' && (evidenceCount === 0 || sourceCount === 0))
    ? 'unsupported'
    : status

  const map = {
    pending:     { label: 'UNVERIFIED',            bg: '#F5F1E8', color: '#705E35', border: '#D8CFA8' },
    supported:   { label: 'SUPPORTED',             bg: '#DCFAEB', color: '#1A7A4E', border: '#90D8B0' },
    conflict:    { label: 'CONFLICT',              bg: '#FFE4E4', color: '#B02020', border: '#F0A0A0' },
    unsupported: { label: 'INSUFFICIENT EVIDENCE', bg: '#FFF0DC', color: '#854400', border: '#F0C880' },
  }
  const s = map[effectiveStatus]
  return (
    <span
      className="claim-badge"
      style={{ background: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  )
}

function statusTone(status: Claim['verificationStatus']): 'ok' | 'bad' | 'warn' | 'idle' {
  switch (status) {
    case 'supported': return 'ok'
    case 'conflict': return 'bad'
    case 'unsupported': return 'warn'
    default: return 'idle'
  }
}

function sourceLine(source: Source): string {
  const parts: string[] = []
  if (Array.isArray(source.authors) && source.authors.length > 0) {
    const first = source.authors[0]
    parts.push(source.authors.length > 1 ? `${first} et al.` : first)
  }
  if (source.year) parts.push(String(source.year))
  if (source.venue) parts.push(source.venue)
  return parts.join(' · ')
}

// ─────────────────────────────────────────────
// Source chip
// ─────────────────────────────────────────────
function SourceChip({ source }: { source: Source }) {
  const stance = source.stance === 'supports' ? 'supports' : source.stance === 'contradicts' ? 'contradicts' : 'neutral'
  return (
    <div className={`source-chip source-chip-${stance}`}>
      <span className="source-chip-dot" />
      <span className="source-chip-title">{source.title}</span>
      {source.year && <span className="source-chip-year">{source.year}</span>}
    </div>
  )
}

// ─────────────────────────────────────────────
// Evidence view (expanded)
// ─────────────────────────────────────────────
function EvidenceView({ claim, sources, onClose }: {
  claim: Claim
  sources: Source[]
  onClose: () => void
}) {
  const confidencePct = typeof claim.confidence === 'number'
    ? Math.round(claim.confidence * 100)
    : null

  return (
    <motion.div
      className="hud-card evidence-view"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="evidence-head">
        <div className="hud-card-heading">
          <span className="hud-card-kicker">EVIDENCE DETAIL</span>
          <span className="hud-count-pill">{sources.length} SRC</span>
        </div>
        <button
          type="button"
          className="hud-icon-btn"
          onClick={onClose}
          aria-label="Close evidence detail"
          title="Close evidence detail"
        >
          ✕
        </button>
      </div>

      <div className="evidence-scroll sb-scroll">
        <div className="evidence-claim-text">{claim.text}</div>

        {claim.summary && (
          <div className="evidence-summary">
            <span className="evidence-label">REVIEWER ASSESSMENT</span>
            {claim.summary}
          </div>
        )}

        <div className="evidence-label evidence-sources-label">LINKED SOURCES</div>
        {sources.length === 0 ? (
          <div className="evidence-empty">No linked sources for this claim.</div>
        ) : (
          <div className="evidence-source-list">
            {sources.map((src) => {
              const meta = sourceLine(src)
              return (
                <div
                  key={src.id}
                  className={`evidence-source${src.stance === 'contradicts' ? ' evidence-source-contradicts' : ''}`}
                >
                  <div className="evidence-source-head">
                    <span className={`evidence-source-dot evidence-source-dot-${src.stance || 'neutral'}`} />
                    <div className="evidence-source-copy">
                      {src.url ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="evidence-source-title"
                        >
                          {src.title}
                        </a>
                      ) : (
                        <span className="evidence-source-title">{src.title}</span>
                      )}
                      {meta && <div className="evidence-source-meta">{meta}</div>}
                      {(src.citedBy !== undefined || src.relevance !== undefined) && (
                        <div className="evidence-source-stats">
                          {src.citedBy !== undefined && src.citedBy > 0 ? `${src.citedBy} CITATIONS` : ''}
                          {src.relevance !== undefined ? `${src.citedBy ? ' · ' : ''}RELEVANCE ${Math.round(src.relevance * 100)}%` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                  {src.excerpt && <div className="evidence-excerpt">&ldquo;{src.excerpt}&rdquo;</div>}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="evidence-foot">
        <div className="evidence-foot-status">
          <span className="evidence-label">VERIFICATION</span>
          <VerificationBadge
            status={claim.verificationStatus}
            evidenceCount={claim.evidenceIds.length}
            sourceCount={claim.sourceIds.length}
          />
        </div>
        {confidencePct !== null && (
          <span className="evidence-confidence">{confidencePct}% CONFIDENCE</span>
        )}
      </div>
    </motion.div>
  )
}

// ─────────────────────────────────────────────
// ClaimCard
// ─────────────────────────────────────────────

export function ClaimCard() {
  const [expanded, setExpanded] = useState(false)
  const claims      = useScienceBotsStore((s) => s.claims)
  const phase       = useScienceBotsStore((s) => s.phase)
  const finalPaper  = useScienceBotsStore((s) => s.finalPaper)
  const liveSources = useScienceBotsStore((s) => s.sources)
  const selectedClaimId = useScienceBotsStore((s) => s.selectedClaimId)
  const selectClaim = useScienceBotsStore((s) => s.selectClaim)

  if (phase === 'start') return null

  const claim: Claim | null =
    claims.find((c) => c.id === selectedClaimId) ??
    (claims.length > 0 ? claims[claims.length - 1] : null)

  const sources: Source[] = finalPaper?.sources?.length ? finalPaper.sources : liveSources
  const claimSources = claim
    ? sources.filter((s) => (claim.sourceIds ?? []).includes(s.id))
    : []
  // Preserve order of claim.sourceIds when possible
  const orderedClaimSources = claim
    ? [...claimSources].sort(
        (a, b) => claim.sourceIds.indexOf(a.id) - claim.sourceIds.indexOf(b.id)
      )
    : []

  const confidencePct = claim && typeof claim.confidence === 'number'
    ? Math.round(claim.confidence * 100)
    : null

  const verifiedCount = claims.filter((c) => c.verificationStatus === 'supported').length
  const confidenceTone = confidencePct === null
    ? 'idle'
    : confidencePct >= 70 ? 'ok' : confidencePct >= 40 ? 'warn' : 'bad'

  const toggle = () => {
    if (claim) setExpanded((v) => !v)
  }

  return (
    <motion.div
      className="claim-card"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Evidence view (expanded) */}
      {expanded && claim && (
        <EvidenceView
          claim={claim}
          sources={orderedClaimSources}
          onClose={() => setExpanded(false)}
        />
      )}

      {/* Main claim card */}
      <div
        className={`hud-card claim-card-main${claim?.verificationStatus === 'conflict' ? ' claim-card-conflict' : ''}`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            toggle()
          }
        }}
        role={claim ? 'button' : undefined}
        tabIndex={claim ? 0 : undefined}
        aria-expanded={claim ? expanded : undefined}
        aria-label={claim ? 'Claim evidence' : undefined}
      >
        {/* Header */}
        <div className="hud-card-head">
          <div className="hud-card-heading">
            <span className="hud-card-kicker">EVIDENCE</span>
            <span className="hud-count-pill">
              {claims.length > 0 ? `${verifiedCount}/${claims.length}` : '0'}
            </span>
            {claims.length > 0 && <span className="hud-card-sub-inline">CLAIMS VERIFIED</span>}
          </div>
          {claim && (
            <VerificationBadge
              status={claim.verificationStatus}
              evidenceCount={claim.evidenceIds.length}
              sourceCount={claim.sourceIds.length}
            />
          )}
        </div>

        {claim ? (
          <>
            {/* All claims selector — horizontal rail */}
            {claims.length > 1 && (
              <div
                className="claim-selector sb-scroll"
                onClick={(e) => e.stopPropagation()}
              >
                {claims.map((c, idx) => {
                  const isSelected = c.id === claim.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`claim-select-item${isSelected ? ' is-selected' : ''}`}
                      onClick={() => selectClaim(c.id)}
                      title={c.text || `Claim ${idx + 1}`}
                    >
                      <span className={`claim-select-dot claim-dot-${statusTone(c.verificationStatus)}`} />
                      <span className="claim-select-num">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="claim-select-text">{c.text || `Claim ${idx + 1}`}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Claim text */}
            <div className="claim-text">{claim.text}</div>

            {/* Evidence counts + confidence bar */}
            <div className="claim-metrics">
              <div className="claim-metric">
                <span className="claim-metric-num">{claim.evidenceIds.length}</span>
                <span className="claim-metric-label">EVIDENCE</span>
              </div>
              <div className="claim-metric">
                <span className="claim-metric-num">{claim.sourceIds.length}</span>
                <span className="claim-metric-label">SOURCES</span>
              </div>
              {confidencePct !== null && (
                <div className="claim-confidence">
                  <div className="claim-confidence-head">
                    <span className="claim-metric-label">CONFIDENCE</span>
                    <span className={`claim-confidence-value claim-tone-${confidenceTone}`}>{confidencePct}%</span>
                  </div>
                  <div className="claim-confidence-track">
                    <div
                      className={`claim-confidence-fill claim-fill-${confidenceTone}`}
                      style={{ width: `${Math.max(0, Math.min(100, confidencePct))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Source chips */}
            {orderedClaimSources.length > 0 && (
              <div className="claim-source-list">
                {orderedClaimSources.slice(0, 2).map((src) => (
                  <SourceChip key={src.id} source={src} />
                ))}
                {orderedClaimSources.length > 2 && (
                  <span className="claim-more-sources">+{orderedClaimSources.length - 2} more sources</span>
                )}
              </div>
            )}

            <div className="claim-foot">
              <span className="claim-foot-hint">
                {expanded ? 'HIDE EVIDENCE DETAIL' : 'OPEN EVIDENCE DETAIL'}
              </span>
              <span className={`claim-foot-chevron${expanded ? ' is-open' : ''}`} aria-hidden="true">⌃</span>
            </div>
          </>
        ) : (
          <div className="claim-empty">
            <span className="claim-empty-orbit" aria-hidden="true" />
            Awaiting first verified claim from the lab…
          </div>
        )}
      </div>
    </motion.div>
  )
}
