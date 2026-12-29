// ============================================================
// Backend → frontend event/paper adapters
// Pure functions. Do not change the backend event contract.
// ============================================================

import type {
  AgentId,
  AgentStatus,
  Claim,
  CitationStyle,
  EventType,
  FinalPaper,
  PaperMetadata,
  PaperQuality,
  PaperReferenceEntry,
  PaperSection,
  ResearchEvent,
  SessionSummary,
  Source,
  VerificationStatus,
} from '../types'

export type BackendEventType =
  | 'research_started'
  | 'agent_update'
  | 'handoff'
  | 'source_found'
  | 'claim_verified'
  | 'insufficient_evidence'
  | 'conflict_detected'
  | 'revision_required'
  | 'paper_updated'
  | 'paper_completed'
  | 'error'

export interface BackendEvent {
  id: string
  timestamp: string
  type: BackendEventType
  agent: string | null
  status: string | null
  action: string | null
  message: string
  to: string | null
  payload: Record<string, unknown>
}

export interface BackendPaper {
  title: string
  abstract: string
  keywords?: string[]
  authors?: string[]
  affiliations?: string[]
  citationStyle?: string
  citationStyleLabel?: string
  sections?: Array<{ title: string; content: string }>
  introduction?: string
  findings?: Array<{ heading: string; content: string }>
  analysis?: string
  conclusion?: string
  references?: string[]
  referenceEntries?: Array<{ number: number; id?: string; text: string; label?: string }>
  claims?: Array<{
    id: string
    text: string
    status: string
    confidence?: number
    sourceIds?: string[]
    evidenceIds?: string[]
    summary?: string
  }>
  quality?: unknown
  metadata: {
    generatedAt: string
    demo?: boolean
    sourceCount: number
    topic: string
    isRevised?: boolean
    claimCount?: number
    agentSystem?: string
    citationStyle?: string
    citationStyleLabel?: string
    authors?: string[]
    affiliations?: string[]
    keywords?: string[]
    wordCount?: number
    databases?: string[]
    searchQuery?: string
    retrievedCount?: number
    includedCount?: number
    paperType?: string
    citationsRemoved?: string[]
    revisionNote?: string | null
    deterministic?: boolean
  }
}

export interface BackendSessionSource {
  id: string
  title: string
  url?: string
  snippet?: string
  excerpt?: string
  abstract?: string
  authors?: string[]
  year?: number | string | null
  venue?: string | null
  domain?: string
  sourceType?: string
  publicationType?: string
  volume?: string | null
  issue?: string | null
  firstPage?: string | null
  lastPage?: string | null
  relevance?: number
  citedBy?: number
  doi?: string | null
  language?: string | null
}

export interface BackendSession {
  id: string
  topic: string
  status: string
  progress?: number
  mode?: string | null
  style?: string | null
  citationStyle?: string | null
  error?: string | null
  sources?: BackendSessionSource[]
  claims?: Array<{
    id: string
    text: string
    status: string
    confidence?: number
    sourceIds?: string[]
    evidenceIds?: string[]
    summary?: string
  }>
  paper?: BackendPaper | null
  events?: BackendEvent[]
  createdAt?: string
  updatedAt?: string
  completedAt?: string | null
}

export interface AdaptedSessionState {
  topic: string
  sources: Source[]
  claims: Claim[]
  finalPaper: FinalPaper | null
  events: ResearchEvent[]
  startedAt: number | null
}

export interface SessionListResponse {
  success: boolean
  count: number
  research: SessionSummary[]
}

export const BACKEND_EVENT_TYPES: BackendEventType[] = [
  'research_started', 'agent_update', 'handoff', 'source_found',
  'claim_verified', 'insufficient_evidence', 'conflict_detected',
  'revision_required', 'paper_updated', 'paper_completed', 'error',
]

export function mapEventType(backendType: BackendEventType): EventType {
  switch (backendType) {
    case 'agent_update':
    case 'research_started':
      return 'agent_status'
    case 'source_found':
      return 'evidence_found'
    case 'paper_updated':
      return 'draft_updated'
    case 'paper_completed':
      return 'paper_final'
    case 'insufficient_evidence':
      return 'insufficient_evidence'
    case 'revision_required':
      return 'revision_required'
    case 'conflict_detected':
      return 'conflict_detected'
    case 'claim_verified':
      return 'claim_verified'
    case 'handoff':
      return 'handoff'
    case 'error':
      return 'error'
    default:
      return 'agent_status'
  }
}

export function mapStatus(backendStatus: string | null): AgentStatus | undefined {
  if (!backendStatus) return undefined
  const valid: AgentStatus[] = [
    'idle', 'working', 'tool_calling', 'waiting',
    'verifying', 'needs_research', 'completed', 'error',
  ]
  return valid.includes(backendStatus as AgentStatus)
    ? (backendStatus as AgentStatus)
    : 'working'
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0)
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asNullableString(value: unknown): string | null | undefined {
  if (value === null) return null
  if (typeof value === 'string' && value.trim() !== '') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function mapStoredStatus(status: unknown): VerificationStatus {
  const normalized = typeof status === 'string' ? status.toLowerCase().trim() : ''
  if (normalized === 'supported') return 'supported'
  if (normalized === 'conflict') return 'conflict'
  if (normalized === 'pending') return 'pending'
  if (normalized === 'unsupported' || normalized === 'insufficient') return 'unsupported'
  return 'pending'
}

function mapVerificationStatus(be: BackendEvent, rawStatus: unknown): VerificationStatus {
  const status = typeof rawStatus === 'string' ? rawStatus.toLowerCase().trim() : ''
  if (status === 'supported') return 'supported'
  if (status === 'conflict') return 'conflict'
  if (status === 'unsupported' || status === 'insufficient') return 'unsupported'
  if (status === 'pending') return 'pending'

  if (be.type === 'claim_verified') return 'supported'
  if (be.type === 'conflict_detected') return 'conflict'
  if (be.type === 'insufficient_evidence') return 'unsupported'
  return 'pending'
}

/**
 * Normalise a backend source record (including optional scholarly metadata).
 */
export function mapBackendSource(source: BackendSessionSource): Source {
  const mapped: Source = {
    id: source.id,
    title: source.title,
    url: source.url,
    excerpt: source.snippet ?? source.excerpt ?? source.abstract,
    stance: 'supports',
  }
  if (source.abstract) mapped.abstract = source.abstract
  if (Array.isArray(source.authors) && source.authors.length > 0) mapped.authors = source.authors
  if (source.year !== undefined && source.year !== null) mapped.year = source.year
  if (source.venue) mapped.venue = source.venue
  if (source.domain) mapped.domain = source.domain
  if (source.sourceType) mapped.sourceType = source.sourceType
  if (source.publicationType) mapped.publicationType = source.publicationType
  if (source.volume) mapped.volume = source.volume
  if (source.issue) mapped.issue = source.issue
  if (source.firstPage) mapped.firstPage = source.firstPage
  if (source.lastPage) mapped.lastPage = source.lastPage
  if (typeof source.relevance === 'number' && Number.isFinite(source.relevance)) mapped.relevance = source.relevance
  if (typeof source.citedBy === 'number' && Number.isFinite(source.citedBy)) mapped.citedBy = source.citedBy
  if (source.doi) mapped.doi = source.doi
  if (source.language) mapped.language = source.language
  return mapped
}

/**
 * Extract a full source object from a backend source_found event.
 */
export function extractSource(be: BackendEvent): Source | undefined {
  if (be.type !== 'source_found') return undefined
  const payload = asRecord(be.payload)
  if (!payload) return undefined
  const nested = asRecord(payload.source)
  const raw = nested ?? payload
  const id = asNonEmptyString(raw.id)
  const title = asNonEmptyString(raw.title)
  if (!id || !title) return undefined

  return mapBackendSource({
    id,
    title,
    url: asNonEmptyString(raw.url),
    snippet: asNonEmptyString(raw.snippet),
    excerpt: asNonEmptyString(raw.excerpt),
    abstract: asNonEmptyString(raw.abstract),
    authors: asStringArray(raw.authors),
    year:
      asFiniteNumber(raw.year) ??
      (typeof raw.year === 'string' ? raw.year : undefined) ??
      null,
    venue: asNonEmptyString(raw.venue) ?? null,
    domain: asNonEmptyString(raw.domain),
    sourceType: asNonEmptyString(raw.sourceType),
    publicationType: asNonEmptyString(raw.publicationType),
    volume: asNullableString(raw.volume),
    issue: asNullableString(raw.issue),
    firstPage: asNullableString(raw.firstPage),
    lastPage: asNullableString(raw.lastPage),
    relevance: asFiniteNumber(raw.relevance),
    citedBy: asFiniteNumber(raw.citedBy),
    doi: asNonEmptyString(raw.doi) ?? null,
    language: asNonEmptyString(raw.language) ?? null,
  })
}

/**
 * Build a claim only from identifiers the backend actually sent.
 * payload.claim as a string is not an id.
 */
export function extractClaim(be: BackendEvent): Claim | undefined {
  // Only claim-bearing events may create or update claims.
  // source_found payloads carry a source id but are not claims.
  if (
    be.type !== 'claim_verified' &&
    be.type !== 'conflict_detected' &&
    be.type !== 'insufficient_evidence'
  ) {
    return undefined
  }

  const payload = be.payload ?? {}
  const nested = asRecord(payload.claim)

  const id =
    asNonEmptyString(payload.claimId) ??
    asNonEmptyString(payload.id) ??
    asNonEmptyString(nested?.claimId) ??
    asNonEmptyString(nested?.id)

  if (!id) return undefined

  const text =
    asNonEmptyString(payload.text) ??
    asNonEmptyString(nested?.text) ??
    asNonEmptyString(payload.summary) ??
    asNonEmptyString(nested?.summary) ??
    ''

  const sourceIds = asStringArray(payload.sourceIds).length > 0
    ? asStringArray(payload.sourceIds)
    : asStringArray(nested?.sourceIds)

  const confidence =
    asFiniteNumber(payload.confidence) ?? asFiniteNumber(nested?.confidence)

  const summary =
    asNonEmptyString(payload.summary) ?? asNonEmptyString(nested?.summary)

  const evidenceIds = asStringArray(payload.evidenceIds).length > 0
    ? asStringArray(payload.evidenceIds)
    : asStringArray(nested?.evidenceIds)

  let verificationStatus = mapVerificationStatus(be, payload.status ?? nested?.status)

  // Invariant: Only mark a claim supported when relevant retrieved evidence directly supports that claim.
  // If evidence count or source count is 0, demote to unsupported (insufficient evidence).
  if (verificationStatus === 'supported' && (evidenceIds.length === 0 || sourceIds.length === 0)) {
    verificationStatus = 'unsupported'
  }

  const claim: Claim = {
    id,
    text,
    verificationStatus,
    evidenceIds,
    sourceIds,
  }

  if (confidence !== undefined) claim.confidence = confidence
  if (summary !== undefined) claim.summary = summary
  return claim
}

export function uniqueSourceIdsFromClaims(
  claims: Array<{ sourceIds?: string[] }> | undefined,
): string[] {
  const ids: string[] = []
  for (const claim of claims ?? []) {
    for (const id of claim.sourceIds ?? []) {
      if (typeof id === 'string' && id && !ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

function asQuality(value: unknown): PaperQuality | undefined {
  const record = asRecord(value)
  if (!record) return undefined
  const scores = asRecord(record.scores)
  if (typeof record.overallScore !== 'number' || !scores) return undefined
  return record as unknown as PaperQuality
}

function mapSections(backendPaper: BackendPaper): PaperSection[] {
  if (Array.isArray(backendPaper.sections) && backendPaper.sections.length > 0) {
    return backendPaper.sections
      .map((s) => ({ title: String(s.title ?? '').trim(), content: String(s.content ?? '').trim() }))
      .filter((s) => s.title || s.content)
  }
  // Legacy structured paper → sections
  return [
    { title: '1. Introduction', content: backendPaper.introduction ?? '' },
    ...(backendPaper.findings ?? []).map((f) => ({
      title: f.heading || 'Section',
      content: f.content ?? '',
    })),
    { title: 'Discussion', content: backendPaper.analysis ?? '' },
    { title: 'Conclusion', content: backendPaper.conclusion ?? '' },
  ].filter((s) => s.title || s.content)
}

function mapReferenceEntries(backendPaper: BackendPaper): PaperReferenceEntry[] {
  if (Array.isArray(backendPaper.referenceEntries) && backendPaper.referenceEntries.length > 0) {
    return backendPaper.referenceEntries.map((entry, i) => ({
      number: typeof entry.number === 'number' ? entry.number : i + 1,
      id: entry.id,
      text: String(entry.text ?? ''),
      label: entry.label,
    }))
  }
  const refs = Array.isArray(backendPaper.references) ? backendPaper.references : []
  return refs.map((text, i) => ({ number: i + 1, text }))
}

export function adaptPaper(
  backendPaper: BackendPaper,
  sessionSources: BackendSessionSource[] = [],
): FinalPaper {
  const claimSourceIds = uniqueSourceIdsFromClaims(backendPaper.claims)
  const sessionById = new Map(sessionSources.map((source) => [source.id, source]))

  let sources: Source[]

  if (sessionSources.length > 0) {
    sources = sessionSources.map(mapBackendSource)
  } else {
    const references = backendPaper.references ?? []
    sources = references.map((ref, i) => {
      const id = claimSourceIds[i]
      const session = id ? sessionById.get(id) : undefined
      return {
        id: session?.id ?? id ?? `unresolved_ref_${i}`,
        title: session?.title ?? ref,
        url: session?.url,
        excerpt: session?.snippet ?? session?.excerpt,
        stance: 'supports' as const,
      }
    })

    // Include any claim-linked sources not represented in references
    for (const id of claimSourceIds) {
      if (sources.some((source) => source.id === id)) continue
      const session = sessionById.get(id)
      sources.push({
        id,
        title: session?.title ?? id,
        url: session?.url,
        excerpt: session?.snippet ?? session?.excerpt,
        stance: 'supports',
      })
    }
  }

  const citations: Record<string, string> = {}
  sources.forEach((source, i) => {
    citations[String(i + 1)] = source.id
  })

  const claims: Claim[] = (backendPaper.claims ?? []).map((c) => {
    const evidenceIds = asStringArray(c.evidenceIds)
    const srcIds = asStringArray(c.sourceIds)
    let verificationStatus = mapStoredStatus(c.status)
    // Preserve grounding invariant: supported requires evidence + source ids.
    if (verificationStatus === 'supported' && (evidenceIds.length === 0 || srcIds.length === 0)) {
      verificationStatus = 'unsupported'
    }
    const mapped: Claim = {
      id: c.id,
      text: c.text ?? '',
      verificationStatus,
      evidenceIds,
      sourceIds: srcIds,
    }
    if (typeof c.confidence === 'number' && Number.isFinite(c.confidence)) mapped.confidence = c.confidence
    if (typeof c.summary === 'string' && c.summary.trim() !== '') mapped.summary = c.summary
    return mapped
  })

  const sections = mapSections(backendPaper)
  const referenceEntries = mapReferenceEntries(backendPaper)
  const metadata = backendPaper.metadata ?? { generatedAt: new Date().toISOString(), sourceCount: 0, topic: '' }
  const citationStyle = backendPaper.citationStyle || metadata.citationStyle || 'ieee'

  const metadataOut: PaperMetadata = {
    ...metadata,
    citationStyle,
    citationStyleLabel: backendPaper.citationStyleLabel || metadata.citationStyleLabel,
    authors: backendPaper.authors ?? metadata.authors,
    affiliations: backendPaper.affiliations ?? metadata.affiliations,
    keywords: backendPaper.keywords ?? metadata.keywords,
  }

  return {
    title: backendPaper.title,
    abstract: backendPaper.abstract,
    // New manuscripts carry full `sections`; legacy papers carry short findings.
    keyFindings: Array.isArray(backendPaper.sections) && backendPaper.sections.length > 0
      ? []
      : (backendPaper.findings ?? []).map((f) => `${f.heading}: ${f.content}`),
    sections,
    citations,
    sources,
    generatedAt: metadata.generatedAt ?? new Date().toISOString(),
    claims,
    isRevised: Boolean(metadata.isRevised),
    keywords: backendPaper.keywords ?? metadata.keywords ?? [],
    authors: backendPaper.authors ?? metadata.authors ?? [],
    affiliations: backendPaper.affiliations ?? metadata.affiliations ?? [],
    citationStyle: citationStyle as CitationStyle | string,
    citationStyleLabel: backendPaper.citationStyleLabel ?? metadata.citationStyleLabel,
    references: referenceEntries.map((entry) => entry.text),
    referenceEntries,
    quality: asQuality(backendPaper.quality),
    metadata: metadataOut,
  }
}

export function adaptEvent(be: BackendEvent): ResearchEvent | null {
  const agent = (be.agent ?? 'orchestrator') as AgentId
  const status = mapStatus(be.status)
  const frontendType = mapEventType(be.type)
  const claim = extractClaim(be)
  const source = extractSource(be)
  const rawPayload = asRecord(be.payload) ?? {}

  const payload: NonNullable<ResearchEvent['payload']> = {
    progress: asFiniteNumber(rawPayload.progress),
    packetType:
      be.type === 'handoff'
        ? (be.agent === 'writer' || be.to === 'writer' ? 'draft' : 'evidence')
        : undefined,
    claim,
  }

  if (source) payload.source = source
  if (rawPayload.cancelled === true) payload.cancelled = true
  const mode = asNonEmptyString(rawPayload.mode)
  if (mode) payload.mode = mode
  const citationStyle = asNonEmptyString(rawPayload.citationStyle)
  if (citationStyle) payload.citationStyle = citationStyle
  const citationStyleLabel = asNonEmptyString(rawPayload.citationStyleLabel)
  if (citationStyleLabel) payload.citationStyleLabel = citationStyleLabel
  if (typeof rawPayload.claimId === 'string' && !payload.claimId) payload.claimId = rawPayload.claimId
  const sourceIds = asStringArray(rawPayload.sourceIds)
  if (sourceIds.length > 0) payload.sourceIds = sourceIds
  const evidenceIds = asStringArray(rawPayload.evidenceIds)
  if (evidenceIds.length > 0) payload.evidenceIds = evidenceIds

  const event: ResearchEvent = {
    id: be.id,
    ts: be.timestamp,
    type: frontendType,
    agent,
    status,
    message: be.message,
    payload,
  }

  if (be.type === 'handoff' && be.to) {
    event.to = be.to as AgentId
  }

  return event
}

/**
 * Convert a stored backend session into a hydrated frontend state snapshot.
 * Used when reopening a completed session from history.
 */
export function adaptSession(session: BackendSession): AdaptedSessionState {
  const sessionSources = session.sources ?? []
  const sources = sessionSources.map(mapBackendSource)

  const claims: Claim[] = (session.claims ?? []).map((c) => {
    const evidenceIds = asStringArray(c.evidenceIds)
    const sourceIds = asStringArray(c.sourceIds)
    let verificationStatus = mapStoredStatus(c.status)
    if (verificationStatus === 'supported' && (evidenceIds.length === 0 || sourceIds.length === 0)) {
      verificationStatus = 'unsupported'
    }
    const mapped: Claim = {
      id: c.id,
      text: c.text ?? '',
      verificationStatus,
      evidenceIds,
      sourceIds,
    }
    if (typeof c.confidence === 'number' && Number.isFinite(c.confidence)) mapped.confidence = c.confidence
    if (typeof c.summary === 'string' && c.summary.trim() !== '') mapped.summary = c.summary
    return mapped
  })

  const finalPaper = session.paper ? adaptPaper(session.paper, sessionSources) : null
  const events = (session.events ?? [])
    .map((be) => adaptEvent(be))
    .filter((e): e is ResearchEvent => e !== null)

  return {
    topic: session.topic,
    sources,
    claims: finalPaper?.claims && finalPaper.claims.length > 0 ? finalPaper.claims : claims,
    finalPaper,
    events,
    startedAt: session.createdAt ? new Date(session.createdAt).getTime() : null,
  }
}
