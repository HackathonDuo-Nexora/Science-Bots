// ============================================================
// SCIENCE BOTS — Core TypeScript Types
// All types that flow through the event/store layer.
// ============================================================

// ─────────────────────────────────────────────
// Agent identifiers
// ─────────────────────────────────────────────

export type AgentId =
  | 'orchestrator'
  | 'researcher'
  | 'analyzer'
  | 'writer'
  | 'reviewer'

export const AGENT_IDS: AgentId[] = [
  'orchestrator',
  'researcher',
  'analyzer',
  'writer',
  'reviewer',
]

// ─────────────────────────────────────────────
// Citation styles
// ─────────────────────────────────────────────

export type CitationStyle = 'ieee' | 'apa' | 'acm' | 'springer'

export interface CitationStyleOption {
  id: CitationStyle
  label: string
  inline: 'numeric' | 'author-year'
  description: string
}

export const CITATION_STYLES: CitationStyleOption[] = [
  { id: 'ieee', label: 'IEEE', inline: 'numeric', description: 'Numbered [1] citations, IEEE reference format' },
  { id: 'apa', label: 'APA 7', inline: 'author-year', description: 'Author–year citations (Author, Year), APA 7 references' },
  { id: 'acm', label: 'ACM', inline: 'numeric', description: 'Numbered [1] citations, ACM reference format' },
  { id: 'springer', label: 'Springer', inline: 'numeric', description: 'Numbered [1] citations, Springer Nature format' },
]

// ─────────────────────────────────────────────
// Agent state machine
// ─────────────────────────────────────────────

export type AgentStatus =
  | 'idle'
  | 'working'
  | 'tool_calling'
  | 'waiting'
  | 'verifying'
  | 'needs_research'
  | 'completed'
  | 'error'

export interface AgentState {
  id: AgentId
  status: AgentStatus
  /** Short human-readable status line shown under agent label */
  statusLine: string
  /** Whether this agent is the one currently animated as "active" */
  isActive: boolean
}

// ─────────────────────────────────────────────
// Research event types
// ─────────────────────────────────────────────

export type EventType =
  | 'agent_status'   // agent changed state
  | 'handoff'        // work passed from one agent to another
  | 'evidence_found' // researcher found a source
  | 'claim_verified' // claim verification completed
  | 'conflict_detected' // reviewer flagged a conflict
  | 'insufficient_evidence' // analyzer requested more sources
  | 'revision_required' // reviewer requested a draft revision
  | 'draft_updated'  // writer produced/updated draft
  | 'paper_final'    // mission complete, final paper ready
  | 'error'          // something went wrong

/** Packet type carried during a handoff animation */
export type HandoffPacketType = 'evidence' | 'draft' | 'conflict'

export interface ResearchEvent {
  id: string
  /** ISO-8601 timestamp */
  ts: string
  type: EventType
  /** Agent that emitted this event */
  agent: AgentId
  /** Target agent (used for handoff events) */
  to?: AgentId
  /** New status of the agent after this event */
  status?: AgentStatus
  /** Short, safe, human-readable message for the Activity panel */
  message: string
  payload?: EventPayload
}

export interface EventPayload {
  claimId?: string
  evidenceIds?: string[]
  sourceIds?: string[]
  /** Mission progress 0–100 */
  progress?: number
  /** For handoff events: what kind of packet is travelling */
  packetType?: HandoffPacketType
  /** For paper_final events */
  paper?: FinalPaper
  /** For claim events */
  claim?: Claim
  /** For evidence_found events — full source metadata */
  source?: Source
  /** True when the mission was cancelled */
  cancelled?: boolean
  /** Backend research mode reported at session start */
  mode?: string
  /** Citation style reported at session start */
  citationStyle?: string
  citationStyleLabel?: string
}

// ─────────────────────────────────────────────
// Evidence, Sources, Claims
// ─────────────────────────────────────────────

export type VerificationStatus =
  | 'pending'
  | 'supported'
  | 'conflict'
  | 'unsupported'

export interface Source {
  id: string
  title: string
  url?: string
  /** Short excerpt or quote */
  excerpt?: string
  /** Full abstract retrieved from the scholarly database */
  abstract?: string
  /** Whether this source supports or contradicts the claim */
  stance?: 'supports' | 'contradicts' | 'neutral'
  /** Scholarly metadata when supplied by the backend */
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

export interface Evidence {
  id: string
  claimId: string
  sourceId: string
  text: string
  foundAt: string // ISO-8601
}

export interface Claim {
  id: string
  text: string
  verificationStatus: VerificationStatus
  evidenceIds: string[]
  sourceIds: string[]
  /** If conflicted, the competing source IDs */
  conflictingSourceIds?: string[]
  /** Backend confidence 0–1 when supplied */
  confidence?: number
  /** Short evidence assessment supplied by the analyzer */
  summary?: string
}

export interface VerificationResult {
  claimId: string
  status: VerificationStatus
  supportingSourceIds: string[]
  contradictingSourceIds: string[]
  verifiedAt: string // ISO-8601
}

// ─────────────────────────────────────────────
// Scholarly integrity audit (Reviewer agent)
// ─────────────────────────────────────────────

export interface PaperQuality {
  overallScore: number
  status: 'excellent' | 'good' | 'fair' | 'needs_revision' | string
  grounded: boolean
  generatedAt?: string
  citationStyle?: string
  scores: {
    overall: number
    grounding: number
    citations: number
    originality: number
    writingStyle: number
    sourceQuality: number
  }
  citations: {
    citationStyle?: string
    totalSources: number
    citedSources: number
    uncitedSources: string[]
    invalidCitations: string[]
    citationCoverage: number
    paragraphCoverage: number
    totalCitations: number
  }
  grounding: {
    supportedClaims: number
    supportedClaimsCited: number
    claimGrounding: number
    numericTokens: number
    ungroundedNumbers: string[]
    numericGrounding: number
    groundingScore: number
  }
  originality: {
    ngramSize: number
    matchedNgrams: number
    totalNgrams: number
    overlapRatio: number
    longestMatchWords: number
    verbatimPassages: Array<{ words: number; excerpt: string }>
  }
  writingStyle: {
    wordCount: number
    sentenceCount: number
    avgSentenceLength: number
    sentenceLengthStdDev: number
    lexicalDiversity: number
    clicheCount: number
    clicheHits: Array<{ phrase: string; count: number }>
    bulletLines: number
    bulletRatio: number
    passiveRatio: number
    styleScore: number
    issues: string[]
  }
  sourceQuality: {
    sourceCount: number
    peerReviewedCount: number
    peerReviewedShare: number
    recentCount: number
    recentShare: number
    withDoiCount: number
    withAbstractCount: number
    metadataCompleteness: number
    sourceQualityScore: number
  }
  issues: string[]
  recommendations?: string[]
}

// ─────────────────────────────────────────────
// Final paper
// ─────────────────────────────────────────────

export interface PaperSection {
  title: string
  content: string
}

export interface PaperReferenceEntry {
  number: number
  id?: string
  text: string
  label?: string
}

export interface PaperMetadata {
  generatedAt?: string
  topic?: string
  sourceCount?: number
  claimCount?: number
  isRevised?: boolean
  citationStyle?: string
  citationStyleLabel?: string
  wordCount?: number
  databases?: string[]
  searchQuery?: string
  retrievedCount?: number
  includedCount?: number
  paperType?: string
  citationsRemoved?: string[]
  revisionNote?: string | null
  deterministic?: boolean
  agentSystem?: string
  authors?: string[]
  affiliations?: string[]
  keywords?: string[]
  [key: string]: unknown
}

export interface FinalPaper {
  title: string
  abstract: string
  keyFindings: string[]
  sections: PaperSection[]
  /** Inline citation numbers map to source IDs */
  citations: Record<string, string> // e.g. { "1": "src_abc" }
  sources: Source[]
  generatedAt: string // ISO-8601
  /** Verbatim claims with their verification outcomes */
  claims?: Claim[]
  /** True when reviewer feedback was incorporated */
  isRevised?: boolean
  keywords?: string[]
  authors?: string[]
  affiliations?: string[]
  citationStyle?: CitationStyle | string
  citationStyleLabel?: string
  references?: string[]
  referenceEntries?: PaperReferenceEntry[]
  quality?: PaperQuality
  metadata?: PaperMetadata
}

// ─────────────────────────────────────────────
// Session history
// ─────────────────────────────────────────────

export interface SessionSummary {
  id: string
  topic: string
  status: 'starting' | 'running' | 'completed' | 'error' | 'cancelled' | string
  progress?: number
  mode?: string | null
  currentAgent?: string | null
  sourceCount: number
  claimCount: number
  supportedClaimCount?: number
  hasPaper: boolean
  error?: string | null
  style?: string | null
  citationStyle?: string | null
  qualityScore?: number | null
  createdAt: string
  updatedAt: string
  completedAt?: string | null
}

// ─────────────────────────────────────────────
// Route identifiers (connections between agents)
// ─────────────────────────────────────────────

export type RouteId =
  | 'orchestrator-researcher'
  | 'orchestrator-analyzer'
  | 'orchestrator-writer'
  | 'orchestrator-reviewer'
  | 'researcher-analyzer'
  | 'analyzer-writer'
  | 'writer-reviewer'

export function getRouteId(from: AgentId, to: AgentId): RouteId | null {
  const key = `${from}-${to}` as RouteId
  const reverse = `${to}-${from}` as RouteId
  const valid: RouteId[] = [
    'orchestrator-researcher',
    'orchestrator-analyzer',
    'orchestrator-writer',
    'orchestrator-reviewer',
    'researcher-analyzer',
    'analyzer-writer',
    'writer-reviewer',
  ]
  if (valid.includes(key)) return key
  if (valid.includes(reverse)) return reverse
  return null
}

// ─────────────────────────────────────────────
// In-flight handoff packet (for animation layer)
// ─────────────────────────────────────────────

export interface HandoffPacketState {
  id: string
  from: AgentId
  to: AgentId
  packetType: HandoffPacketType
  /** 0–1 progress along the route */
  progress: number
  startedAt: number // performance.now()
  durationMs: number
}

// ─────────────────────────────────────────────
// Application phase
// ─────────────────────────────────────────────

export type AppPhase =
  | 'start'
  | 'loading'
  | 'active'
  | 'completed'
  | 'error'
  | 'disconnected'
  | 'cancelled'
