/**
 * Lightweight adapter/progress checks. Run with:
 *   npx tsx src/events/adaptBackendEvent.verify.ts
 */
import {
  adaptEvent,
  adaptPaper,
  adaptSession,
  extractClaim,
  extractSource,
  mapEventType,
  type BackendEvent,
  type BackendPaper,
} from './adaptBackendEvent'
import { computeMissionProgress, PRE_PAPER_PROGRESS_CAP } from '../missionProgress'
import { useScienceBotsStore } from '../store/useScienceBotsStore'
import {
  buildPaperBibTeX,
  buildPaperHtml,
  buildPaperJson,
  buildPaperLatex,
  buildPaperMarkdown,
  paperSlug,
  resolvePaperStyle,
} from '../utils/paperExport'
import type { ResearchEvent } from '../types'

function assert(cond: unknown, message: string) {
  if (!cond) throw new Error(message)
}

function backendEvent(partial: Partial<BackendEvent> & Pick<BackendEvent, 'type' | 'message'>): BackendEvent {
  return {
    id: partial.id ?? 'evt_1',
    timestamp: partial.timestamp ?? '2026-10-10T00:00:00.000Z',
    type: partial.type,
    agent: partial.agent ?? 'analyzer',
    status: partial.status ?? 'verifying',
    action: partial.action ?? null,
    message: partial.message,
    to: partial.to ?? null,
    payload: partial.payload ?? {},
  }
}

function run() {
  // claimId form (real mode)
  const byClaimId = extractClaim(backendEvent({
    type: 'claim_verified',
    message: 'Claim verified',
    payload: {
      claimId: 'clm_abc',
      text: 'Photosynthesis produces oxygen.',
      status: 'supported',
      confidence: 0.82,
      sourceIds: ['src_1'],
      evidenceIds: ['ev_1'],
    },
  }))
  assert(byClaimId?.id === 'clm_abc', 'claimId should be used')
  assert(byClaimId?.text === 'Photosynthesis produces oxygen.', 'claim text preserved')
  assert(byClaimId?.verificationStatus === 'supported', 'supported status')
  assert(byClaimId?.confidence === 0.82, 'confidence preserved')
  assert(byClaimId?.sourceIds[0] === 'src_1', 'sourceIds preserved')
  assert(byClaimId?.evidenceIds[0] === 'ev_1', 'evidenceIds preserved')

  // Zero evidence claim must be demoted to unsupported
  const zeroEvidence = extractClaim(backendEvent({
    type: 'claim_verified',
    message: 'Claim with 0 evidence',
    payload: {
      claimId: 'clm_zero_ev',
      text: 'Claim without supporting evidence.',
      status: 'supported',
      sourceIds: ['src_1'],
      evidenceIds: [],
    },
  }))
  assert(zeroEvidence?.verificationStatus === 'unsupported', 'zero evidence must be demoted to unsupported')

  // id form (claim_verified payload.id)
  const byId = extractClaim(backendEvent({
    type: 'claim_verified',
    message: 'Claim verified: "Primary domain impact."',
    payload: {
      id: 'clm_primary',
      text: 'Primary domain impact.',
      status: 'supported',
      sourceIds: ['src_primary_1'],
      evidenceIds: ['ev_primary_1'],
    },
  }))
  assert(byId?.id === 'clm_primary', 'payload.id should be used')
  assert(byId?.text === 'Primary domain impact.', 'claim text preserved')
  assert(byId?.verificationStatus === 'supported', 'supported status')

  // duplicate id is the same identifier (store merges; adapter returns same id)
  assert(extractClaim(backendEvent({
    type: 'claim_verified',
    message: 'again',
    payload: { id: 'clm_primary', text: 'Primary domain impact.' },
  }))?.id === 'clm_primary', 'same claim id on update')

  // insufficient_evidence payload.claim is a string — not a claim
  const insufficient = adaptEvent(backendEvent({
    type: 'insufficient_evidence',
    message: 'Additional evidence is required for one key claim.',
    payload: { claim: 'Research gap analysis (Finding 3) requires a stronger supporting source.' },
  }))
  assert(insufficient?.type === 'insufficient_evidence', 'insufficient_evidence stays distinct')
  assert(!insufficient?.payload?.claim, 'must not fabricate a claim from a string payload.claim')

  const revision = adaptEvent(backendEvent({
    type: 'revision_required',
    agent: 'reviewer',
    message: 'One claim requires clearer supporting evidence.',
    payload: { issue: 'Finding 3', severity: 'minor' },
  }))
  assert(revision?.type === 'revision_required', 'revision_required stays distinct')
  assert(mapEventType('conflict_detected') === 'conflict_detected', 'true conflicts still map')

  // paper sources keep backend ids
  const paper: BackendPaper = {
    title: 'T',
    abstract: 'A',
    introduction: 'I',
    findings: [],
    analysis: 'N',
    conclusion: 'C',
    references: ['[1] Doe, J., "Systematic Review," Journal of AI, 2024.'],
    claims: [{ id: 'clm_paper', text: 't', status: 'supported', sourceIds: ['src_aaa'] }],
    metadata: { generatedAt: '2026-10-10T00:00:00.000Z', sourceCount: 1, topic: 't' },
  }
  const adapted = adaptPaper(paper, [{
    id: 'src_aaa',
    title: 'Systematic Review',
    url: 'https://example.org/source-1',
    snippet: 'excerpt',
  }])
  assert(adapted.sources[0].id === 'src_aaa', 'original source id preserved')
  assert(adapted.sources[0].url === 'https://example.org/source-1', 'url preserved')
  assert(adapted.sources[0].title === 'Systematic Review', 'title preserved')
  assert(!adapted.sources.some((s) => s.id.startsWith('ref_')), 'must not invent ref_N ids when session sources exist')

  const fromClaimsOnly = adaptPaper(paper, [])
  assert(fromClaimsOnly.sources[0].id === 'src_aaa', 'claim sourceIds used when session sources missing')

  // progress
  let progress = 0
  progress = computeMissionProgress(progress, { id: '1', ts: '', type: 'agent_status', agent: 'orchestrator', message: 'planning' })
  assert(progress > 0 && progress < 100, 'progress advances above 0 before completion')
  progress = computeMissionProgress(progress, { id: '2', ts: '', type: 'evidence_found', agent: 'researcher', message: 'src' })
  const mid = progress
  progress = computeMissionProgress(progress, { id: '3', ts: '', type: 'claim_verified', agent: 'analyzer', message: 'ok' })
  assert(progress > mid, 'progress advances through intermediate milestones')
  progress = computeMissionProgress(progress, { id: '4', ts: '', type: 'draft_updated', agent: 'writer', message: 'draft' })
  assert(progress < 100, 'draft must not reach 100')
  const fakeComplete = computeMissionProgress(progress, {
    id: '5', ts: '', type: 'paper_final', agent: 'reviewer', message: 'done', payload: { progress: 100 },
  })
  assert(fakeComplete === PRE_PAPER_PROGRESS_CAP, '100 without paper is capped')
  const realComplete = computeMissionProgress(progress, {
    id: '6', ts: '', type: 'paper_final', agent: 'reviewer', message: 'done',
    payload: { paper: adapted },
  })
  assert(realComplete === 100, '100 only with retrieved paper')

  // store: claims upsert, progress, reset isolation
  const store = useScienceBotsStore.getState()
  store.reset()
  store.startMission('fusion energy')
  assert(useScienceBotsStore.getState().phase === 'loading', 'startMission stays loading until events')
  assert(useScienceBotsStore.getState().progress === 0, 'progress resets on start')

  const evt = (partial: Partial<ResearchEvent> & Pick<ResearchEvent, 'type' | 'message'>): ResearchEvent => ({
    id: partial.id ?? `e_${Math.random()}`,
    ts: '2026-10-10T00:00:00.000Z',
    agent: partial.agent ?? 'analyzer',
    ...partial,
  })

  store.dispatch(evt({
    type: 'claim_verified',
    message: 'verified',
    payload: {
      claim: {
        id: 'clm_store',
        text: 'Primary domain impact.',
        verificationStatus: 'supported',
        evidenceIds: [],
        sourceIds: ['src_aaa'],
        confidence: 0.9,
      },
    },
  }))
  assert(useScienceBotsStore.getState().phase === 'active', 'first event moves loading → active')
  assert(useScienceBotsStore.getState().claims.length === 1, 'claim inserted')
  store.dispatch(evt({
    type: 'claim_verified',
    message: 'verified again',
    payload: {
      claim: {
        id: 'clm_store',
        text: '',
        verificationStatus: 'supported',
        evidenceIds: [],
        sourceIds: [],
      },
    },
  }))
  assert(useScienceBotsStore.getState().claims.length === 1, 'same id must not duplicate')
  assert(useScienceBotsStore.getState().claims[0].text === 'Primary domain impact.', 'empty update keeps text')
  assert(useScienceBotsStore.getState().progress > 0, 'progress advanced during session')

  store.dispatch(evt({ type: 'insufficient_evidence', message: 'need more sources' }))
  store.dispatch(evt({ type: 'revision_required', message: 'please revise finding 3' }))
  assert(
    useScienceBotsStore.getState().events.some((e) => e.type === 'insufficient_evidence'),
    'insufficient_evidence stored as itself',
  )
  assert(
    useScienceBotsStore.getState().events.some((e) => e.type === 'revision_required'),
    'revision_required stored as itself',
  )
  assert(
    !useScienceBotsStore.getState().events.some((e) => e.type === 'conflict_detected'),
    'feedback events must not become conflicts',
  )

  store.reset()
  assert(useScienceBotsStore.getState().progress === 0, 'reset returns progress to 0')
  assert(useScienceBotsStore.getState().phase === 'start', 'reset returns to start')
  store.dispatch(evt({
    type: 'agent_status',
    agent: 'orchestrator',
    status: 'working',
    message: 'stale event from old SSE',
  }))
  assert(useScienceBotsStore.getState().events.length === 0, 'old events must not update after reset')
  assert(useScienceBotsStore.getState().phase === 'start', 'stale events must not leave start')

  // ── Source metadata extraction ──────────────────────────────
  const sourceEvent = adaptEvent(backendEvent({
    type: 'source_found',
    agent: 'researcher',
    message: 'Found source',
    payload: {
      id: 'src_1',
      title: 'Graph Neural Networks',
      url: 'https://doi.org/10.1000/gnn',
      snippet: 'A study.',
      authors: ['Jane Doe'],
      year: 2024,
      venue: 'Journal of AI',
      citedBy: 42,
      relevance: 0.9,
      doi: '10.1000/gnn',
    },
  }))
  assert(sourceEvent?.type === 'evidence_found', 'source_found maps to evidence_found')
  assert(sourceEvent?.payload?.source?.authors?.[0] === 'Jane Doe', 'source authors preserved')
  assert(sourceEvent?.payload?.source?.year === 2024, 'source year preserved')
  assert(sourceEvent?.payload?.source?.citedBy === 42, 'source citation count preserved')
  assert(!sourceEvent?.payload?.claim, 'source_found events must not create claims')

  const extracted = extractSource(backendEvent({
    type: 'source_found',
    message: 's',
    payload: { name: 'no id', title: 't' },
  }))
  assert(extracted === undefined, 'source without id is ignored')

  // ── Paper adaptation carries claims, manuscript sections & quality ────
  const richPaper: BackendPaper = {
    ...paper,
    keywords: ['graph neural networks', 'molecular property prediction'],
    authors: ['Arpit Sharma'],
    affiliations: ['Department of CSE, XYZ University'],
    citationStyle: 'ieee',
    citationStyleLabel: 'IEEE',
    sections: [
      { title: '1. Introduction', content: 'First paragraph.\n\nSecond paragraph.' },
      { title: '2. Methods', content: 'Methods paragraph [1].' },
    ],
    referenceEntries: [
      { number: 1, id: 'src_aaa', text: '[1] J. Doe, "Systematic Review," Journal of AI, 2024.', label: '[1]' },
    ],
    quality: {
      overallScore: 91,
      status: 'excellent',
      grounded: true,
      scores: { overall: 91, grounding: 90, citations: 95, originality: 92, writingStyle: 88, sourceQuality: 90 },
      citations: {
        totalSources: 1, citedSources: 1, uncitedSources: [], invalidCitations: [],
        citationCoverage: 1, paragraphCoverage: 1, totalCitations: 1,
      },
      grounding: {
        supportedClaims: 2, supportedClaimsCited: 1, claimGrounding: 0.5,
        numericTokens: 0, ungroundedNumbers: [], numericGrounding: 1, groundingScore: 90,
      },
      originality: {
        ngramSize: 8, matchedNgrams: 0, totalNgrams: 20, overlapRatio: 0,
        longestMatchWords: 0, verbatimPassages: [],
      },
      writingStyle: {
        wordCount: 400, sentenceCount: 20, avgSentenceLength: 20, sentenceLengthStdDev: 6,
        lexicalDiversity: 0.6, clicheCount: 0, clicheHits: [], bulletLines: 0,
        bulletRatio: 0, passiveRatio: 0.15, styleScore: 88, issues: [],
      },
      sourceQuality: {
        sourceCount: 1, peerReviewedCount: 1, peerReviewedShare: 1, recentCount: 1,
        recentShare: 1, withDoiCount: 1, withAbstractCount: 1, metadataCompleteness: 0.9,
        sourceQualityScore: 90,
      },
      issues: [],
    },
    claims: [
      {
        id: 'clm_a',
        text: 'Claim A',
        status: 'supported',
        confidence: 0.85,
        sourceIds: ['src_aaa'],
        evidenceIds: ['ev_1'],
        summary: 'Strong evidence.',
      },
      {
        id: 'clm_b',
        text: 'Claim B',
        status: 'supported',
        confidence: 0.5,
        sourceIds: ['src_aaa'],
        evidenceIds: [],
        summary: 'No evidence.',
      },
    ],
    metadata: {
      ...paper.metadata,
      isRevised: true,
      sourceCount: 1,
      topic: 'Graphs',
      citationStyle: 'ieee',
      citationStyleLabel: 'IEEE',
      authors: ['Arpit Sharma'],
      affiliations: ['Department of CSE, XYZ University'],
      keywords: ['graph neural networks', 'molecular property prediction'],
      wordCount: 400,
    },
  }
  const rich = adaptPaper(richPaper, [{
    id: 'src_aaa',
    title: 'Systematic Review',
    url: 'https://example.org/a',
    snippet: 'excerpt',
    authors: ['Jane Doe'],
    year: 2024,
    venue: 'Journal of AI',
    citedBy: 12,
    relevance: 0.88,
    doi: '10.1000/x',
  }])
  assert(rich.isRevised === true, 'revised flag carried onto paper')
  assert(rich.sources[0].authors?.[0] === 'Jane Doe', 'paper source keeps authors')
  assert(rich.sources[0].venue === 'Journal of AI', 'paper source keeps venue')
  assert(rich.claims?.length === 2, 'paper claims carried')
  assert(rich.claims?.[0].verificationStatus === 'supported', 'claimed supported kept when evidence exists')
  assert(rich.claims?.[0].summary === 'Strong evidence.', 'claim summary carried')
  assert(rich.claims?.[1].verificationStatus === 'unsupported', 'zero-evidence supported claim demoted')
  assert(rich.sections.length === 2, 'manuscript sections carried')
  assert(rich.sections[0].title === '1. Introduction', 'section title carried')
  assert(rich.keywords?.length === 2, 'keywords carried')
  assert(rich.authors?.[0] === 'Arpit Sharma', 'authors carried')
  assert(rich.citationStyle === 'ieee', 'citation style carried')
  assert(resolvePaperStyle(rich) === 'ieee', 'resolved citation style')
  assert(rich.referenceEntries?.length === 1, 'reference entries carried')
  assert(rich.quality?.overallScore === 91, 'quality audit carried')
  assert(rich.metadata?.wordCount === 400, 'word count metadata carried')

  // ── Session adaptation ───────────────────────────────────────
  const sessionState = adaptSession({
    id: 'res_1',
    topic: 'Graphs',
    status: 'completed',
    mode: 'real',
    sources: [{ id: 'src_aaa', title: 'Systematic Review', snippet: 'excerpt' }],
    claims: [{ id: 'clm_a', text: 'Claim A', status: 'supported', sourceIds: ['src_aaa'], evidenceIds: ['ev_1'] }],
    paper: richPaper,
    events: [
      backendEvent({ type: 'research_started', message: 'started', payload: { mode: 'real' } }),
      backendEvent({ type: 'paper_completed', message: 'done', payload: {} }),
    ],
  })
  assert(sessionState.finalPaper?.claims?.length === 2, 'session paper adapted')
  assert(sessionState.events.length === 2, 'session events adapted')
  assert(sessionState.sources.length === 1, 'session sources adapted')

  // ── Store: live sources, citation style, cancellation ─────────
  store.reset()
  store.startMission('quantum sensors', 'apa')
  assert(useScienceBotsStore.getState().citationStyle === 'apa', 'citation style stored on start')
  store.dispatch(evt({
    type: 'agent_status',
    agent: 'orchestrator',
    status: 'working',
    message: 'started',
    payload: { mode: 'real' },
  }))
  store.dispatch(evt({
    type: 'evidence_found',
    agent: 'researcher',
    message: 'source',
    payload: { source: sourceEvent?.payload?.source },
  }))
  assert(useScienceBotsStore.getState().sources.length === 1, 'live source stored before paper')
  assert(useScienceBotsStore.getState().claims.length === 0, 'live sources do not create fake claims')
  store.dispatch(evt({
    type: 'claim_verified',
    agent: 'analyzer',
    message: 'verified',
    payload: {
      claim: {
        id: 'clm_live',
        text: 'Live claim',
        verificationStatus: 'supported',
        evidenceIds: ['ev_1'],
        sourceIds: ['src_1'],
        summary: 'Good evidence.',
      },
    },
  }))
  assert(useScienceBotsStore.getState().claims[0].summary === 'Good evidence.', 'claim summary stored')
  store.cancelMission()
  assert(useScienceBotsStore.getState().phase === 'cancelled', 'cancelMission transitions to cancelled')
  store.dispatch(evt({ type: 'agent_status', agent: 'orchestrator', status: 'working', message: 'late event' }))
  assert(useScienceBotsStore.getState().phase === 'cancelled', 'events ignored after cancellation')

  // Hydrate a completed session
  store.hydrateSession({ ...sessionState, openViewer: true })
  const hydrated = useScienceBotsStore.getState()
  assert(hydrated.phase === 'completed', 'hydrated completed session')
  assert(hydrated.progress === 100, 'hydrated progress is 100')
  assert(hydrated.showPaperViewer === true, 'hydrated session opens viewer')
  assert(hydrated.sources.length === 1, 'hydrated sources populated')
  assert(hydrated.claims.length === 2, 'hydrated claims populated')
  store.reset()

  // ── Client-side export utilities ──────────────────────────────
  const md = buildPaperMarkdown(rich)
  assert(md.includes('# T'), 'markdown title')
  assert(md.includes('Claim Verification'), 'markdown includes claims')
  assert(md.includes('Strong evidence.'), 'markdown includes claim summary')
  assert(md.includes('Arpit Sharma'), 'markdown includes authors')
  assert(md.includes('## References'), 'markdown includes references')
  assert(md.includes('## 1. Introduction'), 'markdown includes manuscript sections')
  assert(md.includes('Scholarly Integrity Audit'), 'markdown includes integrity audit')
  assert(md.includes('91/100'), 'markdown includes quality score')

  const bib = buildPaperBibTeX(rich)
  assert(bib.includes('@misc{') || bib.includes('@article{'), 'bibtex entry present')
  assert(bib.includes('author = {Jane Doe}'), 'bibtex includes author')
  assert(bib.includes('year = {2024}'), 'bibtex includes year')
  assert(bib.includes('note = {Retrieved for: Graphs}'), 'bibtex includes topic note')

  const json = JSON.parse(buildPaperJson(rich))
  assert(json.claims.length === 2, 'json export includes claims')
  assert(json.sources.length === 1, 'json export includes sources')
  assert(json.citationStyle === 'ieee', 'json export includes citation style')
  assert(json.authors[0] === 'Arpit Sharma', 'json export includes authors')
  assert(json.quality.overallScore === 91, 'json export includes quality audit')
  assert(paperSlug('AI in Healthcare!') === 'ai_in_healthcare', 'slug normalises title')

  const tex = buildPaperLatex(rich)
  assert(tex.includes('\\documentclass[conference]{IEEEtran}'), 'latex uses IEEEtran for IEEE style')
  assert(tex.includes('\\begin{abstract}'), 'latex includes abstract')
  assert(tex.includes('\\begin{thebibliography}{1}'), 'latex includes bibliography')
  assert(tex.includes('\\section{Introduction}'), 'latex strips leading section numbers')

  const html = buildPaperHtml(rich)
  assert(html.includes('<!DOCTYPE html>'), 'html export is a full document')
  assert(html.includes('Appendix B. Scholarly Integrity Audit'), 'html includes integrity appendix')
  assert(html.includes('Reference'), 'html includes references heading')

  // APA style produces author–year reference formatting
  const apaPaper = { ...rich, citationStyle: 'apa' as const, citationStyleLabel: 'APA 7' }
  const apaMd = buildPaperMarkdown(apaPaper)
  assert(apaMd.includes('APA 7'), 'markdown reflects citation style')
  const apaTex = buildPaperLatex(apaPaper)
  assert(apaTex.includes('\\documentclass[12pt]{article}'), 'latex uses article class for APA')

  console.log('adaptBackendEvent.verify: all checks passed')
}

run()
