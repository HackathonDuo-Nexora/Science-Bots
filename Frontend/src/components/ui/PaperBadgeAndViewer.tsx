// ============================================================
// PaperViewer — full-screen overlay for the final manuscript
// Opens when paper_final fires + user clicks the 3D slab
// or the FINAL PAPER READY badge.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import type { Claim, FinalPaper, PaperQuality, Source } from '@/types'
import {
  buildPaperBibTeX,
  buildPaperHtml,
  buildPaperJson,
  buildPaperLatex,
  buildPaperMarkdown,
  downloadTextFile,
  getPaperReferenceLines,
  paperSlug,
  paperStyleLabel,
  printPaper,
  resolvePaperStyle,
} from '@/utils/paperExport'

function PaperBadge() {
  const finalPaper       = useScienceBotsStore((s) => s.finalPaper)
  const setShowPaperViewer = useScienceBotsStore((s) => s.setShowPaperViewer)

  if (!finalPaper) return null

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      style={{
        position: 'absolute',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 50,
      }}
    >
      <button
        id="paper-ready-badge"
        onClick={() => setShowPaperViewer(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '9px 18px',
          background: '#14161A',
          color: 'white',
          border: 'none',
          borderRadius: 24,
          cursor: 'pointer',
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.07em',
          boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
          transition: 'transform 0.15s, box-shadow 0.15s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px)'
          e.currentTarget.style.boxShadow = '0 6px 24px rgba(0,0,0,0.30)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)'
          e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.25)'
        }}
      >
        <span style={{
          width: 8, height: 8, borderRadius: '50%',
          background: '#22A06B',
          flexShrink: 0,
        }} />
        MANUSCRIPT READY — VIEW
      </button>
    </motion.div>
  )
}

const CLAIM_STATUS_STYLE: Record<string, { label: string; bg: string; color: string; border: string }> = {
  supported:   { label: 'SUPPORTED',             bg: '#DCFAEB', color: '#1A7A4E', border: '#90D8B0' },
  conflict:    { label: 'CONFLICT',              bg: '#FFE4E4', color: '#B02020', border: '#F0A0A0' },
  unsupported: { label: 'INSUFFICIENT EVIDENCE', bg: '#FFF0DC', color: '#854400', border: '#F0C880' },
  pending:     { label: 'UNVERIFIED',            bg: '#F5F1E8', color: '#705E35', border: '#D8CFA8' },
}

function ClaimRow({ claim, sources }: { claim: Claim; sources: Source[] }) {
  const meta = CLAIM_STATUS_STYLE[claim.verificationStatus] ?? CLAIM_STATUS_STYLE.pending
  const confidencePct = typeof claim.confidence === 'number'
    ? Math.round(claim.confidence * 100)
    : null
  const refNumbers = (claim.sourceIds ?? [])
    .map((id) => sources.findIndex((s) => s.id === id))
    .filter((i) => i >= 0)
    .map((i) => `[${i + 1}]`)

  return (
    <div className="claim-row">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 8.5,
          fontWeight: 700,
          padding: '2px 7px',
          borderRadius: 12,
          background: meta.bg,
          color: meta.color,
          border: `1px solid ${meta.border}`,
          letterSpacing: '0.06em',
        }}>
          {meta.label}
        </span>
        {confidencePct !== null && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--dash-text-muted)' }}>
            {confidencePct}% confidence
          </span>
        )}
        {refNumbers.length > 0 && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--dash-text-dim)', marginLeft: 'auto' }}>
            {refNumbers.join(' ')}
          </span>
        )}
      </div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--dash-text-primary)', lineHeight: 1.5 }}>
        {claim.text}
      </div>
      {claim.summary && (
        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--dash-text-muted)', lineHeight: 1.45, marginTop: 4 }}>
          {claim.summary}
        </div>
      )}
    </div>
  )
}

function formatFullDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function scoreColor(score: number): string {
  if (score >= 85) return '#1A7A4E'
  if (score >= 70) return '#1D4ED8'
  if (score >= 55) return '#B45309'
  return '#B02020'
}

function qualityStatusLabel(status: string): string {
  switch (status) {
    case 'excellent': return 'EXCELLENT'
    case 'good': return 'GOOD'
    case 'fair': return 'FAIR'
    case 'needs_revision': return 'NEEDS REVISION'
    default: return String(status || '').toUpperCase()
  }
}

function Paragraphs({ text }: { text: string }) {
  const paragraphs = String(text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (paragraphs.length === 0) return null
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} className="manuscript-p">{p.replace(/\n/g, ' ')}</p>
      ))}
    </>
  )
}

function ScoreBar({ label, value, hint }: { label: string; value: number; hint?: string }) {
  const bounded = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div className="integrity-bar-row">
      <div className="integrity-bar-head">
        <span>{label}</span>
        <strong style={{ color: scoreColor(bounded) }}>{bounded}/100</strong>
      </div>
      <div className="integrity-bar-track">
        <div
          className="integrity-bar-fill"
          style={{ width: `${bounded}%`, background: scoreColor(bounded) }}
        />
      </div>
      {hint && <div className="integrity-bar-hint">{hint}</div>}
    </div>
  )
}

function IntegrityReport({ quality, sources }: { quality: PaperQuality; sources: Source[] }) {
  const issues = Array.isArray(quality.issues) ? quality.issues : []
  const uncited = quality.citations?.uncitedSources ?? []
  const ungrounded = quality.grounding?.ungroundedNumbers ?? []
  const verbatim = quality.originality?.verbatimPassages ?? []
  const clicheHits = quality.writingStyle?.clicheHits ?? []

  return (
    <section id="paper-integrity" className="manuscript-appendix" style={{ scrollMarginTop: 12 }}>
      <div className="appendix-label">SCHOLARLY INTEGRITY AUDIT</div>

      <div className="integrity-hero">
        <div className="integrity-score-ring" style={{ borderColor: scoreColor(quality.overallScore) }}>
          <div className="integrity-score-num" style={{ color: scoreColor(quality.overallScore) }}>
            {quality.overallScore}
          </div>
          <div className="integrity-score-den">/100</div>
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
            <span className={`chip ${quality.grounded ? 'chip-green' : 'chip-red'}`}>
              {quality.grounded ? 'GROUNDED' : 'NEEDS REVIEW'}
            </span>
            <span className="chip chip-blue">{qualityStatusLabel(quality.status)}</span>
          </div>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--dash-text-muted)', lineHeight: 1.5 }}>
            Deterministic Reviewer audit of citation integrity, evidence grounding, originality against
            retrieved abstracts, human-style writing and source quality.
          </div>
        </div>
      </div>

      <div className="integrity-bars">
        <ScoreBar label="Evidence grounding" value={quality.scores?.grounding ?? 0} />
        <ScoreBar label="Citation integrity" value={quality.scores?.citations ?? 0} />
        <ScoreBar label="Originality (no verbatim copying)" value={quality.scores?.originality ?? 0} />
        <ScoreBar label="Human writing style" value={quality.scores?.writingStyle ?? 0} />
        <ScoreBar label="Source quality" value={quality.scores?.sourceQuality ?? 0} />
      </div>

      <div className="integrity-metrics">
        <div className="integrity-metric">
          <span className="integrity-metric-label">References cited in text</span>
          <span className="integrity-metric-value">
            {quality.citations?.citedSources ?? 0}/{quality.citations?.totalSources ?? 0}
          </span>
        </div>
        <div className="integrity-metric">
          <span className="integrity-metric-label">Supported claims cited</span>
          <span className="integrity-metric-value">
            {quality.grounding?.supportedClaimsCited ?? 0}/{quality.grounding?.supportedClaims ?? 0}
          </span>
        </div>
        <div className="integrity-metric">
          <span className="integrity-metric-label">8-gram overlap (longest match)</span>
          <span className="integrity-metric-value">
            {((quality.originality?.overlapRatio ?? 0) * 100).toFixed(2)}% · {quality.originality?.longestMatchWords ?? 0} words
          </span>
        </div>
        <div className="integrity-metric">
          <span className="integrity-metric-label">AI-cliché phrases detected</span>
          <span className="integrity-metric-value">{quality.writingStyle?.clicheCount ?? 0}</span>
        </div>
        <div className="integrity-metric">
          <span className="integrity-metric-label">Sentence-length variation (σ)</span>
          <span className="integrity-metric-value">{quality.writingStyle?.sentenceLengthStdDev ?? 0}</span>
        </div>
        <div className="integrity-metric">
          <span className="integrity-metric-label">Peer-reviewed sources</span>
          <span className="integrity-metric-value">
            {quality.sourceQuality?.peerReviewedCount ?? 0}/{sources.length}
          </span>
        </div>
      </div>

      {uncited.length > 0 && (
        <div className="integrity-warning">
          Uncited references: {uncited.length}. Ensure every listed reference is cited in the text.
        </div>
      )}
      {ungrounded.length > 0 && (
        <div className="integrity-warning">
          Statistics not found in retrieved abstracts: {ungrounded.join(', ')}
        </div>
      )}

      {clicheHits.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="appendix-sublabel">AI-WRITING MARKERS</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {clicheHits.map((hit) => (
              <span key={hit.phrase} className="chip chip-red">{hit.phrase} ×{hit.count}</span>
            ))}
          </div>
        </div>
      )}

      {verbatim.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="appendix-sublabel">CLOSE PARAPHRASE PASSAGES (8+ WORD MATCHES)</div>
          {verbatim.map((p, i) => (
            <div key={i} className="integrity-warning" style={{ marginTop: 4 }}>
              “{p.excerpt}…” <span style={{ opacity: 0.75 }}>({p.words} words)</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <div className="appendix-sublabel">REVIEWER NOTES</div>
        {issues.length === 0 ? (
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: '#1A7A4E' }}>
            No integrity issues were flagged by the Reviewer agent.
          </div>
        ) : (
          <ul className="integrity-issues">
            {issues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

// ─────────────────────────────────────────────
// Full paper viewer
// ─────────────────────────────────────────────

function Viewer({ paper }: { paper: FinalPaper }) {
  const setShowPaperViewer = useScienceBotsStore((s) => s.setShowPaperViewer)
  const [copied, setCopied] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const bodyRef = useRef<HTMLDivElement | null>(null)

  const claims = paper.claims ?? []
  const supportedCount = claims.filter((c) => c.verificationStatus === 'supported').length
  const styleLabel = paperStyleLabel(paper)
  const style = resolvePaperStyle(paper)
  const referenceLines = getPaperReferenceLines(paper)
  const keywords = paper.keywords ?? paper.metadata?.keywords ?? []
  const authors = paper.authors ?? paper.metadata?.authors ?? []
  const affiliations = paper.affiliations ?? paper.metadata?.affiliations ?? []
  const quality = paper.quality

  const tocItems: Array<{ id: string; label: string }> = [
    { id: 'paper-abstract', label: 'Abstract' },
    ...(paper.keyFindings.length > 0 ? [{ id: 'paper-findings', label: 'Findings' }] : []),
    ...paper.sections.map((s, i) => ({
      id: `paper-section-${i}`,
      label: s.title.length > 30 ? `${s.title.slice(0, 28)}…` : s.title,
    })),
    ...(referenceLines.length > 0 ? [{ id: 'paper-references', label: `References (${referenceLines.length})` }] : []),
    ...(claims.length > 0 ? [{ id: 'paper-claims', label: `Claim Verification (${claims.length})` }] : []),
    ...(quality ? [{ id: 'paper-integrity', label: 'Integrity Audit' }] : []),
  ]

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setShowPaperViewer(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setShowPaperViewer])

  // Lock background scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const handleCopy = () => {
    const text = buildPaperMarkdown(paper)
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => undefined)
  }

  const handleDownload = (format: 'md' | 'bib' | 'json' | 'tex' | 'html') => {
    const slug = paperSlug(paper.title)
    if (format === 'md') {
      downloadTextFile(`${slug}.md`, buildPaperMarkdown(paper), 'text/markdown')
    } else if (format === 'bib') {
      downloadTextFile(`${slug}.bib`, buildPaperBibTeX(paper), 'application/x-bibtex')
    } else if (format === 'json') {
      downloadTextFile(`${slug}.json`, buildPaperJson(paper), 'application/json')
    } else if (format === 'tex') {
      downloadTextFile(`${slug}.tex`, buildPaperLatex(paper), 'application/x-tex')
    } else {
      downloadTextFile(`${slug}.html`, buildPaperHtml(paper), 'text/html')
    }
    setExportOpen(false)
  }

  const handlePrint = () => {
    setExportOpen(false)
    printPaper(paper)
  }

  const scrollToSection = (id: string) => {
    const container = bodyRef.current
    const el = document.getElementById(id)
    if (!container || !el) return
    const delta = el.getBoundingClientRect().top - container.getBoundingClientRect().top
    container.scrollTo({ top: container.scrollTop + delta - 12, behavior: 'smooth' })
  }

  return (
    <div
      className="paper-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Research paper: ${paper.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowPaperViewer(false)
      }}
    >
      <div className="paper-viewer" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="paper-viewer-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 4,
              flexWrap: 'wrap',
            }}>
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                fontWeight: 700,
                color: '#166534',
                letterSpacing: '0.10em',
              }}>
                MANUSCRIPT READY
              </span>
              <span className="chip chip-blue" style={{ fontSize: 8.5, padding: '1px 6px' }}>
                {styleLabel}
              </span>
              {paper.isRevised && (
                <span className="chip chip-green" style={{ fontSize: 8.5, padding: '1px 6px' }}>
                  REVISED
                </span>
              )}
              {quality && (
                <span className="chip" style={{
                  fontSize: 8.5,
                  padding: '1px 6px',
                  color: scoreColor(quality.overallScore),
                  background: '#F5F1E8',
                  border: `1px solid ${scoreColor(quality.overallScore)}55`,
                }}>
                  INTEGRITY {quality.overallScore}/100
                </span>
              )}
            </div>
            <div style={{
              fontFamily: 'var(--font-serif, Georgia, "Times New Roman", serif)',
              fontSize: 16,
              fontWeight: 600,
              color: 'var(--dash-text-primary)',
              maxWidth: 560,
              lineHeight: 1.3,
            }}>
              {paper.title}
            </div>
            <div style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              color: 'var(--dash-text-muted)',
              marginTop: 4,
              letterSpacing: '0.03em',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
            }}>
              <span>{formatFullDate(paper.generatedAt)}</span>
              <span>·</span>
              <span>{paper.sources.length} SOURCE{paper.sources.length === 1 ? '' : 'S'}</span>
              {claims.length > 0 && (
                <>
                  <span>·</span>
                  <span>{supportedCount}/{claims.length} CLAIMS VERIFIED</span>
                </>
              )}
              {paper.metadata?.wordCount ? (
                <>
                  <span>·</span>
                  <span>{paper.metadata.wordCount} WORDS</span>
                </>
              ) : null}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0, position: 'relative' }}>
            <button
              id="paper-copy-btn"
              className="paper-close-btn"
              onClick={handleCopy}
              style={{ minWidth: 62 }}
            >
              {copied ? 'COPIED!' : 'COPY'}
            </button>
            <div style={{ position: 'relative' }}>
              <button
                id="paper-export-btn"
                className="paper-export-btn"
                onClick={() => setExportOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={exportOpen}
              >
                EXPORT ▾
              </button>
              {exportOpen && (
                <div className="paper-export-menu" role="menu">
                  <button role="menuitem" onClick={() => handleDownload('md')}>
                    Markdown manuscript <span>.md</span>
                  </button>
                  <button role="menuitem" onClick={() => handleDownload('bib')}>
                    BibTeX bibliography <span>.bib</span>
                  </button>
                  <button role="menuitem" onClick={() => handleDownload('tex')}>
                    LaTeX manuscript <span>.tex</span>
                  </button>
                  <button role="menuitem" onClick={() => handleDownload('html')}>
                    Typeset HTML <span>.html</span>
                  </button>
                  <button role="menuitem" onClick={() => handleDownload('json')}>
                    Structured data <span>.json</span>
                  </button>
                  <div className="paper-export-sep" />
                  <button role="menuitem" onClick={handlePrint}>
                    Print / Save as PDF <span>⎙</span>
                  </button>
                </div>
              )}
            </div>
            <button
              id="paper-close-btn"
              className="paper-close-btn"
              onClick={() => setShowPaperViewer(false)}
              style={{ fontWeight: 600 }}
            >
              CLOSE
            </button>
          </div>
        </div>

        {/* Section navigation */}
        <div className="paper-toc sb-scroll">
          {tocItems.map((item) => (
            <button key={item.id} className="paper-toc-item" onClick={() => scrollToSection(item.id)}>
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="paper-viewer-body sb-scroll" ref={bodyRef}>
          <article className={`manuscript-page manuscript-${style}`}>
            {/* Title block */}
            <header className="manuscript-title-block">
              <h1 className="manuscript-title">{paper.title}</h1>
              {authors.length > 0 && (
                <div className="manuscript-authors">{authors.join(', ')}</div>
              )}
              {affiliations.length > 0 && (
                <div className="manuscript-affiliation">{affiliations.join('; ')}</div>
              )}
              <div className="manuscript-meta">
                {styleLabel} format · {paper.metadata?.paperType || 'Literature-based systematic synthesis'}
                {paper.metadata?.retrievedCount ? ` · ${paper.metadata.retrievedCount} records screened` : ''}
                {paper.metadata?.includedCount ? ` · ${paper.metadata.includedCount} included` : ''}
              </div>
            </header>

            {/* Abstract */}
            <section id="paper-abstract" className="manuscript-abstract" style={{ scrollMarginTop: 12 }}>
              <h2 className="manuscript-h2">Abstract</h2>
              <Paragraphs text={paper.abstract} />
              {keywords.length > 0 && (
                <div className="manuscript-keywords">
                  <strong>Keywords:</strong> {keywords.join('; ')}
                </div>
              )}
            </section>

            {/* Key findings (legacy papers) */}
            {paper.keyFindings.length > 0 && (
              <section id="paper-findings" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
                <h2 className="manuscript-h2">Key Findings</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {paper.keyFindings.map((f, i) => (
                    <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      <span style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        fontWeight: 700,
                        color: 'var(--blue)',
                        flexShrink: 0,
                        marginTop: 1,
                      }}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 12,
                        color: 'var(--dash-text-primary)',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                      }}>
                        {f}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Manuscript sections */}
            {paper.sections.map((section, i) => (
              <section
                key={i}
                id={`paper-section-${i}`}
                className="manuscript-section"
                style={{ scrollMarginTop: 12 }}
              >
                <h2 className="manuscript-h2">{section.title}</h2>
                <Paragraphs text={section.content} />
              </section>
            ))}

            {/* References */}
            {referenceLines.length > 0 && (
              <section id="paper-references" className="manuscript-references" style={{ scrollMarginTop: 12 }}>
                <h2 className="manuscript-h2">References</h2>
                <div className="reference-list">
                  {referenceLines.map((ref, i) => {
                    const src = paper.sources[i]
                    const cleanRef = style === 'apa' ? ref : ref.replace(/^\[\d+\]\s*/, '')
                    return (
                      <div key={i} className="reference-card">
                        <div className="reference-text">
                          {style === 'apa' && <span className="reference-index">{i + 1}. </span>}
                          {cleanRef}
                        </div>
                        {src && (
                          <div className="reference-meta">
                            {src.url && (
                              <a href={src.url} target="_blank" rel="noopener noreferrer">
                                Open source ↗
                              </a>
                            )}
                            {src.publicationType && <span>· {String(src.publicationType).toUpperCase()}</span>}
                            {typeof src.citedBy === 'number' && src.citedBy > 0 && (
                              <span>· {src.citedBy} citations</span>
                            )}
                            {typeof src.relevance === 'number' && (
                              <span>· relevance {Math.round(src.relevance * 100)}%</span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Claim verification */}
            {claims.length > 0 && (
              <section id="paper-claims" className="manuscript-appendix" style={{ scrollMarginTop: 12 }}>
                <div className="appendix-label">
                  APPENDIX A · CLAIM VERIFICATION ({supportedCount}/{claims.length} SUPPORTED)
                </div>
                {claims.map((claim) => (
                  <ClaimRow key={claim.id} claim={claim} sources={paper.sources} />
                ))}
              </section>
            )}

            {/* Integrity audit */}
            {quality && (
              <IntegrityReport quality={quality} sources={paper.sources} />
            )}

            <div className="manuscript-footnote">
              Generated by Science Bots from retrieved scholarly literature (OpenAlex / Crossref).
              Every citation is validated against the retrieved corpus. Perform a final human proofread
              and check journal-specific formatting before submission.
            </div>
          </article>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// Public exports
// ─────────────────────────────────────────────

export function PaperBadgeAndViewer() {
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)
  const finalPaper      = useScienceBotsStore((s) => s.finalPaper)

  return (
    <>
      <PaperBadge />
      {showPaperViewer && finalPaper && <Viewer paper={finalPaper} />}
    </>
  )
}
