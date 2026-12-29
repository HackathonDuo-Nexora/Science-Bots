// ============================================================
// Science Bots — Central Zustand Store
//
// Architecture:
//   EventSource → dispatch(event) → store mutates → scene + UI react
//
// Rules:
//  - The 3D scene and UI read from this store only.
//  - dispatch() is the ONLY mutation entry point.
//  - No component ever calls EventSource directly.
// ============================================================

import { create } from 'zustand'
import type {
  AgentId,
  AgentState,
  AgentStatus,
  AppPhase,
  Claim,
  FinalPaper,
  HandoffPacketState,
  ResearchEvent,
  RouteId,
  Source,
} from '@/types'
import { AGENT_IDS, getRouteId } from '@/types'
import { computeMissionProgress } from '@/missionProgress'
import { saveLastSession } from '@/utils/sessionPersistence'

export interface HydratedSession {
  topic: string
  sources: Source[]
  claims: Claim[]
  events: ResearchEvent[]
  finalPaper: FinalPaper | null
  startedAt?: number | null
  openViewer?: boolean
}

// ─────────────────────────────────────────────
// Store shape
// ─────────────────────────────────────────────

const DEFAULT_STATUS_LINES: Record<AgentId, string> = {
  orchestrator: 'STANDING BY',
  researcher: 'STANDING BY',
  analyzer: 'STANDING BY',
  writer: 'STANDING BY',
  reviewer: 'STANDING BY',
}

function makeDefaultAgents(): Record<AgentId, AgentState> {
  return Object.fromEntries(
    AGENT_IDS.map((id) => [
      id,
      {
        id,
        status: 'idle' as AgentStatus,
        statusLine: DEFAULT_STATUS_LINES[id],
        isActive: false,
      } satisfies AgentState,
    ])
  ) as Record<AgentId, AgentState>
}

export interface ScienceBotsStore {
  // ── App state ──────────────────────────────
  phase: AppPhase
  topic: string
  progress: number
  /** Citation style requested for the active mission (ieee/apa/acm/springer) */
  citationStyle: string
  /** Epoch ms when the current mission started (for elapsed timer) */
  missionStartedAt: number | null
  /** Last error message from the backend, when phase === 'error' */
  errorMessage: string | null

  // ── Agent states ───────────────────────────
  agents: Record<AgentId, AgentState>

  // ── Event log ─────────────────────────────
  events: ResearchEvent[]

  // ── Scene state ────────────────────────────
  /** Currently lit route segments */
  activeRoutes: RouteId[]
  /** In-flight handoff packets */
  handoffs: HandoffPacketState[]

  // ── Sources ───────────────────────────────
  /** Sources discovered so far (live from events, or paper sources) */
  sources: Source[]

  // ── Claims ────────────────────────────────
  claims: Claim[]
  selectedClaimId: string | null

  // ── Final paper ───────────────────────────
  finalPaper: FinalPaper | null
  showPaperViewer: boolean

  // ── Actions ───────────────────────────────

  /** Set mission topic and transition to loading phase. */
  startMission: (topic: string, citationStyle?: string) => void

  /** Cooperatively stop the current mission (optimistic UI state). */
  cancelMission: () => void

  /** Load a completed/historical session into the store. */
  hydrateSession: (session: HydratedSession) => void

  /**
   * Single entry point for all incoming events.
   * Mutates agents, routes, handoffs, claims, paper — nothing else should.
   */
  dispatch: (event: ResearchEvent) => void

  /** Mark a route as active (lit). Auto-clears after durationMs. */
  activateRoute: (routeId: RouteId, durationMs?: number) => void

  /** Add a travelling handoff packet. */
  addHandoff: (packet: Omit<HandoffPacketState, 'progress' | 'startedAt'>) => void

  /** Remove a handoff packet by id. */
  removeHandoff: (id: string) => void

  /** Select / deselect a claim to show in the evidence panel. */
  selectClaim: (claimId: string | null) => void

  /** Show / hide the paper viewer. */
  setShowPaperViewer: (show: boolean) => void

  /** Transition to disconnected state. */
  setDisconnected: () => void

  /** Reset the store to initial state (for starting a new mission). */
  reset: () => void
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const MAX_EVENTS = 50
const ROUTE_ACTIVE_MS = 3500

let _handoffSeq = 0
let _routeTimers: ReturnType<typeof setTimeout>[] = []

function clearRouteTimers() {
  for (const timer of _routeTimers) clearTimeout(timer)
  _routeTimers = []
}

function mergeClaim(existing: Claim, incoming: Claim): Claim {
  return {
    ...existing,
    ...incoming,
    text: incoming.text.trim() ? incoming.text : existing.text,
    sourceIds: incoming.sourceIds.length > 0 ? incoming.sourceIds : existing.sourceIds,
    evidenceIds: incoming.evidenceIds.length > 0 ? incoming.evidenceIds : existing.evidenceIds,
    confidence: incoming.confidence ?? existing.confidence,
    summary: incoming.summary ?? existing.summary,
    conflictingSourceIds: incoming.conflictingSourceIds ?? existing.conflictingSourceIds,
  }
}

function upsertSource(existing: Source[], incoming: Source): Source[] {
  const index = existing.findIndex((s) => s.id === incoming.id)
  if (index === -1) return [...existing, incoming]
  return existing.map((s, i) => (i === index ? { ...s, ...incoming } : s))
}

// ─────────────────────────────────────────────
// Store
// ─────────────────────────────────────────────

export const useScienceBotsStore = create<ScienceBotsStore>((set, get) => ({
  // ── Initial state ─────────────────────────
  phase: 'start',
  topic: '',
  progress: 0,
  citationStyle: 'ieee',
  missionStartedAt: null,
  errorMessage: null,
  agents: makeDefaultAgents(),
  events: [],
  activeRoutes: [],
  handoffs: [],
  sources: [],
  claims: [],
  selectedClaimId: null,
  finalPaper: null,
  showPaperViewer: false,

  // ── startMission ──────────────────────────
  startMission: (topic, citationStyle = 'ieee') => {
    clearRouteTimers()
    set({
      phase: 'loading',
      topic,
      citationStyle,
      progress: 0,
      missionStartedAt: Date.now(),
      errorMessage: null,
      agents: makeDefaultAgents(),
      events: [],
      activeRoutes: [],
      handoffs: [],
      sources: [],
      claims: [],
      selectedClaimId: null,
      finalPaper: null,
      showPaperViewer: false,
    })
  },

  // ── cancelMission ─────────────────────────
  cancelMission: () => {
    const phase = get().phase
    if (phase === 'start' || phase === 'completed' || phase === 'error' || phase === 'disconnected' || phase === 'cancelled') {
      return
    }
    clearRouteTimers()
    set((s) => ({
      phase: 'cancelled',
      activeRoutes: [],
      handoffs: [],
      agents: Object.fromEntries(
        AGENT_IDS.map((id) => [
          id,
          {
            ...s.agents[id],
            status: 'idle' as AgentStatus,
            statusLine: s.agents[id].status === 'completed' ? 'COMPLETED' : 'STOPPED',
            isActive: false,
          },
        ])
      ) as Record<AgentId, AgentState>,
    }))
  },

  // ── hydrateSession ────────────────────────
  hydrateSession: (session) => {
    clearRouteTimers()
    const phase: AppPhase = session.finalPaper ? 'completed' : 'active'
    set({
      phase,
      topic: session.topic,
      progress: session.finalPaper ? 100 : 0,
      citationStyle: session.finalPaper?.citationStyle
        || session.finalPaper?.metadata?.citationStyle
        || 'ieee',
      missionStartedAt: session.startedAt ?? null,
      errorMessage: null,
      agents: makeDefaultAgents(),
      events: session.events.slice(0, MAX_EVENTS),
      activeRoutes: [],
      handoffs: [],
      sources: session.finalPaper?.sources ?? session.sources,
      claims: session.finalPaper?.claims && session.finalPaper.claims.length > 0
        ? session.finalPaper.claims
        : session.claims,
      selectedClaimId: null,
      finalPaper: session.finalPaper,
      showPaperViewer: Boolean(session.finalPaper && session.openViewer !== false),
    })
  },

  // ── dispatch ──────────────────────────────
  dispatch: (event) => {
    const store = get()
    const phase = store.phase

    // Ignore events after reset, cancellation, or terminal connection failure
    if (phase === 'start' || phase === 'disconnected' || phase === 'cancelled') return
    if (phase === 'error' && event.type !== 'error') return

    // Cancellation event from backend (agent_update with payload.cancelled)
    if (event.payload?.cancelled) {
      get().cancelMission()
      set((s) => ({ events: [event, ...s.events].slice(0, MAX_EVENTS) }))
      return
    }

    if (event.type === 'error') {
      set({ phase: 'error', errorMessage: event.message || 'An error occurred during research.' })
    } else if (phase === 'loading') {
      set({ phase: 'active' })
    }

    // Citation style reported by the backend at session start
    if (event.payload?.citationStyle) {
      set({ citationStyle: event.payload.citationStyle })
    }

    // 1. Append to event log (newest first, cap at MAX_EVENTS)
    set((s) => ({
      events: [event, ...s.events].slice(0, MAX_EVENTS),
    }))

    // 2. Advance progress from workflow milestones (never 100% without paper)
    set((s) => ({
      progress: computeMissionProgress(s.progress, event),
    }))

    // 3. Update agent state
    if (event.agent && event.status) {
      const statusLine = deriveStatusLine(event.agent, event.status, event.message)
      set((s) => ({
        agents: {
          ...s.agents,
          [event.agent]: {
            ...s.agents[event.agent],
            status: event.status!,
            statusLine,
            isActive: event.status !== 'idle',
          },
        },
      }))
    }

    // 4. Handoff — activate route + spawn packet
    if (event.type === 'handoff' && event.to) {
      const routeId = getRouteId(event.agent, event.to)
      if (routeId) {
        store.activateRoute(routeId, ROUTE_ACTIVE_MS)
      }
      store.addHandoff({
        id: `hoff_${++_handoffSeq}`,
        from: event.agent,
        to: event.to,
        packetType: event.payload?.packetType ?? 'evidence',
        durationMs: 2200,
      })

      // Mark target agent as working
      set((s) => ({
        agents: {
          ...s.agents,
          [event.to!]: {
            ...s.agents[event.to!],
            status: 'waiting',
            statusLine: 'RECEIVING',
            isActive: true,
          },
        },
      }))
    }

    // 5. Source updates (live, before the paper is generated)
    if (event.payload?.source) {
      const incoming = event.payload.source
      set((s) => ({
        sources: upsertSource(s.sources, incoming),
      }))
    }

    // 6. Claim updates
    if (event.payload?.claim) {
      const incoming = event.payload.claim
      set((s) => {
        const exists = s.claims.find((c) => c.id === incoming.id)
        return {
          claims: exists
            ? s.claims.map((c) => (c.id === incoming.id ? mergeClaim(c, incoming) : c))
            : [...s.claims, incoming],
        }
      })
    }

    // 6. Conflict — visually flag
    if (event.type === 'conflict_detected') {
      // The claim update above handles the status; orchestrator reacts via next events
    }

    // 8. Final paper
    if (event.type === 'paper_final' && event.payload?.paper) {
      const paper = event.payload.paper
      const stateBefore = get()
      set((s) => {
        const paperClaims = paper.claims ?? []
        let claims = s.claims
        if (paperClaims.length > 0) {
          const merged = new Map<string, Claim>()
          for (const c of s.claims) merged.set(c.id, c)
          for (const c of paperClaims) {
            const existing = merged.get(c.id)
            merged.set(c.id, existing ? mergeClaim(existing, c) : c)
          }
          claims = Array.from(merged.values())
        }
        const completedLines: Record<AgentId, string> = {
          orchestrator: 'MISSION COMPLETE',
          researcher: 'RESEARCH COMPLETE',
          analyzer: 'ANALYSIS COMPLETE',
          writer: 'PAPER WRITTEN',
          reviewer: 'APPROVED',
        }
        return {
          finalPaper: paper,
          claims,
          sources: paper.sources.length > 0 ? paper.sources : s.sources,
          citationStyle: paper.citationStyle || paper.metadata?.citationStyle || s.citationStyle,
          selectedClaimId: s.selectedClaimId ?? (claims.length > 0 ? claims[claims.length - 1].id : null),
          agents: Object.fromEntries(
            AGENT_IDS.map((id) => [
              id,
              s.agents[id]?.status === 'error'
                ? s.agents[id]
                : {
                    ...s.agents[id],
                    status: 'completed' as AgentStatus,
                    statusLine: completedLines[id],
                    isActive: false,
                  },
            ])
          ) as Record<AgentId, AgentState>,
          phase: 'completed',
          progress: 100,
          errorMessage: null,
        }
      })

      const after = get()
      saveLastSession({
        topic: after.topic || stateBefore.topic,
        finalPaper: paper,
        claims: after.claims,
        sources: after.sources,
        events: after.events,
      })
    }

    // 9. Error
    if (event.type === 'error') {
      set({ phase: 'error', errorMessage: event.message || 'An error occurred during research.' })
    }
  },

  // ── activateRoute ─────────────────────────
  activateRoute: (routeId, durationMs = ROUTE_ACTIVE_MS) => {
    set((s) => ({
      activeRoutes: s.activeRoutes.includes(routeId)
        ? s.activeRoutes
        : [...s.activeRoutes, routeId],
    }))
    const timer = setTimeout(() => {
      _routeTimers = _routeTimers.filter((t) => t !== timer)
      set((s) => ({
        activeRoutes: s.activeRoutes.filter((r) => r !== routeId),
      }))
    }, durationMs)
    _routeTimers.push(timer)
  },

  // ── addHandoff ────────────────────────────
  addHandoff: (packet) => {
    const full: HandoffPacketState = {
      ...packet,
      progress: 0,
      startedAt: performance.now(),
    }
    set((s) => ({ handoffs: [...s.handoffs, full] }))
  },

  // ── removeHandoff ─────────────────────────
  removeHandoff: (id) => {
    set((s) => ({ handoffs: s.handoffs.filter((h) => h.id !== id) }))
  },

  // ── selectClaim ───────────────────────────
  selectClaim: (claimId) => set({ selectedClaimId: claimId }),

  // ── setShowPaperViewer ────────────────────
  setShowPaperViewer: (show) => set({ showPaperViewer: show }),

  // ── setDisconnected ───────────────────────
  setDisconnected: () => {
    const phase = get().phase
    if (phase === 'completed' || phase === 'start' || phase === 'error') return
    set({ phase: 'disconnected' })
  },

  // ── reset ─────────────────────────────────
  reset: () => {
    clearRouteTimers()
    set({
      phase: 'start',
      topic: '',
      progress: 0,
      citationStyle: 'ieee',
      missionStartedAt: null,
      errorMessage: null,
      agents: makeDefaultAgents(),
      events: [],
      activeRoutes: [],
      handoffs: [],
      sources: [],
      claims: [],
      selectedClaimId: null,
      finalPaper: null,
      showPaperViewer: false,
    })
  },
}))

// ─────────────────────────────────────────────
// Derive a readable status line from agent + status + message
// ─────────────────────────────────────────────

function deriveStatusLine(agent: AgentId, status: AgentStatus, message: string): string {
  // Use message if it's short enough; otherwise use a canonical status phrase
  if (message && message.length <= 38) return message.toUpperCase()

  const map: Record<AgentId, Record<AgentStatus, string>> = {
    orchestrator: {
      idle: 'STANDING BY',
      working: 'DECIDING NEXT STEP',
      tool_calling: 'ROUTING TASK',
      waiting: 'WAITING',
      verifying: 'VERIFYING',
      needs_research: 'NEEDS RESEARCH',
      completed: 'MISSION COMPLETE',
      error: 'ERROR',
    },
    researcher: {
      idle: 'STANDING BY',
      working: 'SEARCHING SOURCES',
      tool_calling: 'QUERYING INDEX',
      waiting: 'RECEIVING TASK',
      verifying: 'CHECKING SOURCES',
      needs_research: 'RE-SEARCHING',
      completed: 'RESEARCH COMPLETE',
      error: 'ERROR',
    },
    analyzer: {
      idle: 'STANDING BY',
      working: 'EVALUATING EVIDENCE',
      tool_calling: 'RUNNING ANALYSIS',
      waiting: 'RECEIVING EVIDENCE',
      verifying: 'VERIFYING CLAIMS',
      needs_research: 'AWAITING EVIDENCE',
      completed: 'ANALYSIS COMPLETE',
      error: 'ERROR',
    },
    writer: {
      idle: 'STANDING BY',
      working: 'DRAFTING PAPER',
      tool_calling: 'WRITING SECTION',
      waiting: 'RECEIVING ANALYSIS',
      verifying: 'CHECKING DRAFT',
      needs_research: 'AWAITING REVISION',
      completed: 'PAPER WRITTEN',
      error: 'ERROR',
    },
    reviewer: {
      idle: 'STANDING BY',
      working: 'REVIEWING CLAIMS',
      tool_calling: 'CHECKING CITATIONS',
      waiting: 'RECEIVING DRAFT',
      verifying: 'VERIFYING SOURCES',
      needs_research: 'CONFLICT DETECTED',
      completed: 'APPROVED',
      error: 'ERROR',
    },
  }

  return map[agent]?.[status] ?? status.toUpperCase()
}
