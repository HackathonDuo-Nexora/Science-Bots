// ============================================================
// ClaimCard — bottom-left claim evidence panel
// Shows all claims with a selector, current claim, sources,
// verification status and confidence. Clicking opens EvidenceView.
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
    <span style={{
      fontFamily: 'var(--font-mono)',
      fontSize: 9,
      fontWeight: 700,
      padding: '2px 7px',
      borderRadius: 12,
      background: s.bg,
      color: s.color,
      border: `1px solid ${s.border}`,
      letterSpacing: '0.06em',
      whiteSpace: 'nowrap',
    }}>
      {s.label}
    </span>
  )
}

function statusDotColor(status: Claim['verificationStatus']): string {
  switch (status) {
    case 'supported': return 'var(--green)'
    case 'conflict': return 'var(--red)'
    case 'unsupported': return 'var(--amber)'
    default: return 'var(--dash-text-dim)'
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
  const stanceColor =
    source.stance === 'supports'     ? 'var(--green)' :
    source.stance === 'contradicts'  ? 'var(--red)' :
    'var(--dash-text-muted)'

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 5,
      padding: '3px 8px 3px 5px',
      borderRadius: 6,
      background: '#F8F5EF',
      border: '1px solid var(--border-soft)',
      fontSize: 10,
      color: 'var(--dash-text-muted)',
      fontFamily: 'var(--font-sans)',
    }}>
      <span style={{
        width: 5, height: 5, borderRadius: '50%',
        background: stanceColor, flexShrink: 0,
      }} />
      <span style={{
        maxWidth: 210,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}>
        {source.title}
      </span>
      {source.year && (
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 8.5,
          color: 'var(--dash-text-dim)',
          flexShrink: 0,
        }}>
          {source.year}
        </span>
      )}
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
    <div className="panel" style={{ padding: '12px 14px', marginTop: 6 }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
      }}>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 9,
          fontWeight: 700,
          color: 'var(--dash-text-muted)',
          letterSpacing: '0.1em',
        }}>
          EVIDENCE DETAIL
        </span>
        <button
          onClick={onClose}
          aria-label="Close evidence detail"
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-mono)', fontSize: 10,
            color: 'var(--dash-text-dim)', padding: '0 2px',
          }}
        >
          ✕
        </button>
      </div>

      {/* Claim text */}
      <div style={{
        fontFamily: 'var(--font-sans)',
        fontSize: 11,
        color: 'var(--dash-text-primary)',
        lineHeight: 1.5,
        padding: '8px 10px',
        background: '#F8F5EF',
        borderRadius: 6,
        marginBottom: 8,
      }}>
        {claim.text}
      </div>

      {/* Assessment */}
      {claim.summary && (
        <div style={{
          fontFamily: 'var(--font-sans)',
          fontSize: 10,
          color: 'var(--dash-text-muted)',
          lineHeight: 1.45,
          padding: '6px 9px',
          background: '#FAFAF8',
          border: '1px solid var(--border-soft)',
          borderRadius: 6,
          marginBottom: 10,
        }}>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 8.5,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--dash-text-dim)',
            display: 'block',
            marginBottom: 3,
          }}>
            ASSESSMENT
          </span>
          {claim.summary}
        </div>
      )}

      {/* Sources */}
      <div style={{
        fontFamily: 'var(--font-mono)',
        fontSize: 9,
        color: 'var(--dash-text-muted)',
        letterSpacing: '0.08em',
        marginBottom: 6,
      }}>
        SOURCES ({sources.length})
      </div>
      {sources.length === 0 ? (
        <div style={{
          fontFamily: 'var(--font-sans)',
          fontSize: 10,
          color: 'var(--dash-text-dim)',
          padding: '4px 0',
        }}>
          No linked sources for this claim.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 220, overflowY: 'auto' }} className="sb-scroll">
          {sources.map((src) => {
            const meta = sourceLine(src)
            return (
              <div key={src.id} style={{
                padding: '6px 8px',
                borderRadius: 6,
                background: '#FAFAF8',
                border: `1px solid ${src.stance === 'contradicts' ? '#F0C0C0' : 'var(--border-soft)'}`,
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 5,
                  marginBottom: 2,
                }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: src.stance === 'supports' ? 'var(--green)' :
                                src.stance === 'contradicts' ? 'var(--red)' : 'var(--dash-text-muted)',
                    flexShrink: 0,
                    marginTop: 4,
                  }} />
                  <div style={{ minWidth: 0 }}>
                    {src.url ? (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontFamily: 'var(--font-sans)',
                          fontSize: 10,
                          fontWeight: 600,
                          color: 'var(--dash-text-primary)',
                          textDecoration: 'none',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline' }}
                        onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none' }}
                      >
                        {src.title}
                      </a>
                    ) : (
                      <span style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 10,
                        fontWeight: 600,
                        color: 'var(--dash-text-primary)',
                      }}>
                        {src.title}
                      </span>
                    )}
                    {meta && (
                      <div style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 9,
                        color: 'var(--dash-text-dim)',
                        marginTop: 1,
                        lineHeight: 1.35,
                      }}>
                        {meta}
                      </div>
                    )}
                    {(src.citedBy !== undefined || src.relevance !== undefined) && (
                      <div style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 8.5,
                        color: 'var(--dash-text-dim)',
                        marginTop: 2,
                        letterSpacing: '0.03em',
                      }}>
                        {src.citedBy !== undefined && src.citedBy > 0 ? `${src.citedBy} CITATIONS` : ''}
                        {src.relevance !== undefined ? `${src.citedBy ? ' · ' : ''}RELEVANCE ${Math.round(src.relevance * 100)}%` : ''}
                      </div>
                    )}
                  </div>
                </div>
                {src.excerpt && (
                  <div style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: 10,
                    color: 'var(--dash-text-muted)',
                    lineHeight: 1.4,
                    paddingLeft: 11,
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}>
                    "{src.excerpt}"
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Verification status */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        marginTop: 10,
        paddingTop: 8,
        borderTop: '1px solid var(--border-soft)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            color: 'var(--dash-text-muted)',
            letterSpacing: '0.06em',
          }}>
            VERIFICATION
          </span>
          <VerificationBadge
            status={claim.verificationStatus}
            evidenceCount={claim.evidenceIds.length}
            sourceCount={claim.sourceIds.length}
          />
        </div>
        {confidencePct !== null && (
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            fontWeight: 700,
            color: 'var(--dash-text-muted)',
          }}>
            {confidencePct}% CONF
          </span>
        )}
      </div>
    </div>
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: 'absolute',
        bottom: 24,
        left: 20,
        width: 300,
        display: 'flex',
        flexDirection: 'column',
        gap: 0,
        zIndex: 30,
        maxHeight: 'calc(100vh - 120px)',
      }}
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
        className="panel"
        style={{
          padding: '12px 14px',
          cursor: claim ? 'pointer' : 'default',
          borderColor: claim?.verificationStatus === 'conflict' ? '#F0C0C0' : 'var(--border)',
          transition: 'border-color 0.2s',
          overflow: 'hidden',
        }}
        onClick={() => claim && setExpanded(!expanded)}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
          gap: 6,
        }}>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            fontWeight: 700,
            color: 'var(--dash-text-muted)',
            letterSpacing: '0.1em',
            whiteSpace: 'nowrap',
          }}>
            CLAIMS {claims.length > 0 ? `(${verifiedCount}/${claims.length} VERIFIED)` : ''}
          </span>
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
            {/* All claims selector */}
            {claims.length > 1 && (
              <div
                className="sb-scroll"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  maxHeight: 88,
                  overflowY: 'auto',
                  marginBottom: 8,
                  paddingRight: 2,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {claims.map((c) => {
                  const isSelected = c.id === claim.id
                  return (
                    <button
                      key={c.id}
                      onClick={() => selectClaim(c.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        width: '100%',
                        textAlign: 'left',
                        background: isSelected ? '#F1F4FA' : 'transparent',
                        border: `1px solid ${isSelected ? 'var(--border-active)' : 'transparent'}`,
                        borderRadius: 5,
                        padding: '3px 6px',
                        cursor: 'pointer',
                        color: 'var(--dash-text-muted)',
                        fontFamily: 'var(--font-sans)',
                        fontSize: 10,
                        lineHeight: 1.3,
                      }}
                    >
                      <span style={{
                        width: 5, height: 5, borderRadius: '50%',
                        background: statusDotColor(c.verificationStatus),
                        flexShrink: 0,
                      }} />
                      <span style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>
                        {c.text || `Claim ${c.id}`}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Claim text */}
            <div style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 11,
              color: 'var(--dash-text-primary)',
              lineHeight: 1.5,
              marginBottom: 6,
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}>
              {claim.text}
            </div>

            {/* Evidence count + confidence */}
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                color: 'var(--dash-text-muted)',
              }}>
                {claim.evidenceIds.length} evidence
              </span>
              <span style={{ color: 'var(--dash-text-dim)', fontSize: 9 }}>·</span>
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                color: 'var(--dash-text-muted)',
              }}>
                {claim.sourceIds.length} sources
              </span>
              {confidencePct !== null && (
                <>
                  <span style={{ color: 'var(--dash-text-dim)', fontSize: 9 }}>·</span>
                  <span style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9,
                    fontWeight: 700,
                    color: confidencePct >= 70 ? '#1A7A4E' : confidencePct >= 40 ? '#854400' : '#B02020',
                  }}>
                    {confidencePct}% conf
                  </span>
                </>
              )}
            </div>

            {/* Source chips */}
            {orderedClaimSources.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {orderedClaimSources.slice(0, 2).map((src) => (
                  <SourceChip key={src.id} source={src} />
                ))}
                {orderedClaimSources.length > 2 && (
                  <span style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9,
                    color: 'var(--dash-text-muted)',
                    paddingLeft: 5,
                  }}>
                    +{orderedClaimSources.length - 2} more
                  </span>
                )}
              </div>
            )}

            <div style={{
              marginTop: 8,
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              color: 'var(--dash-text-muted)',
              letterSpacing: '0.04em',
            }}>
              {expanded ? 'CLICK TO COLLAPSE' : 'CLICK FOR EVIDENCE'}
            </div>
          </>
        ) : (
          <div style={{
            padding: '12px 0',
            textAlign: 'center',
            fontFamily: 'var(--font-sans)',
            fontSize: 11,
            color: 'var(--dash-text-muted)',
          }}>
            Awaiting claims...
          </div>
        )}
      </div>
    </motion.div>
  )
}
