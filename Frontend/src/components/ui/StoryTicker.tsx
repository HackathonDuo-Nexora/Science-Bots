// ============================================================
// StoryTicker — "Lab Life" narrative card
// Turns the live agent/workflow state into a warm, human story:
// who is sipping chai at the Chai Corner, who is sprinting back
// to their desk, and what is happening on the whiteboard.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import {
  AGENT_IDS,
  type AgentId,
  type AgentState,
  type AgentStatus,
  type AppPhase,
  type Claim,
  type ResearchEvent,
  type Source,
} from '@/types'
import { AGENT_NAMES } from '@/components/lab/labConstants'

interface StoryBeat {
  id: string
  icon: string
  tone: 'calm' | 'work' | 'alert' | 'done' | 'coffee'
  title: string
  detail: string
}

const AGENT_ICON: Record<AgentId, string> = {
  orchestrator: '🧭',
  researcher: '🔍',
  analyzer: '📊',
  writer: '✍️',
  reviewer: '🔎',
}

const SHORT_NAME: Record<AgentId, string> = {
  orchestrator: 'ORCH',
  researcher: 'RES',
  analyzer: 'ANAL',
  writer: 'WRIT',
  reviewer: 'REV',
}

const STORY_PHRASE: Record<AgentId, Partial<Record<AgentStatus, string>>> = {
  orchestrator: {
    working: 'mapping the next move',
    tool_calling: 'routing tasks across the lab',
    verifying: 'sanity-checking the plan',
    waiting: 'waiting for the crew to report back',
  },
  researcher: {
    working: 'combing real literature for evidence',
    tool_calling: 'querying OpenAlex and Crossref',
    verifying: 'checking source quality',
    waiting: 'picking up the next lead',
  },
  analyzer: {
    working: 'weighing evidence for each claim',
    tool_calling: 'crunching the evidence',
    verifying: 'double-checking claims against sources',
    waiting: 'waiting for a fresh batch of sources',
  },
  writer: {
    working: 'drafting the manuscript',
    tool_calling: 'tightening another section',
    verifying: 'reading the draft back',
    waiting: 'waiting for verified claims',
  },
  reviewer: {
    working: 'auditing citations and grounding',
    tool_calling: 'checking every reference',
    verifying: 'reading the fine print',
    waiting: 'waiting to review the draft',
  },
}

const DESK_FLAVOR: Record<AgentId, string> = {
  orchestrator: 'Elbows on the console, coffee cooling beside the keyboard.',
  researcher: 'Surrounded by books — every source is real and traceable.',
  analyzer: 'Eyes flicking between two monitors, lining up evidence.',
  writer: 'Sleeves rolled up, cursor blinking on a fresh paragraph.',
  reviewer: 'Red pen uncapped. Nothing gets past this desk.',
}

const PACKET_NOUN: Record<string, { icon: string; noun: string }> = {
  evidence: { icon: '📎', noun: 'bundle of evidence' },
  draft: { icon: '📄', noun: 'fresh manuscript draft' },
  conflict: { icon: '⚑', noun: 'red conflict flag' },
}

function truncate(text: string, max: number): string {
  const clean = text.trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1).trimEnd()}…`
}

function joinNames(names: string[]): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function hasDeskStatus(status: AgentStatus): boolean {
  return status === 'working' || status === 'tool_calling' || status === 'verifying'
}

function buildStoryBeats(input: {
  phase: AppPhase
  agents: Record<AgentId, AgentState>
  progress: number
  sources: Source[]
  claims: Claim[]
  events: ResearchEvent[]
  topic: string
  errorMessage: string | null
}): StoryBeat[] {
  const { phase, agents, progress, sources, claims, events, topic, errorMessage } = input
  const entries = AGENT_IDS.map((id) => agents[id])
  const alerts = entries.filter((a) => a.status === 'needs_research' || a.status === 'error')
  const busy = entries.filter((a) => hasDeskStatus(a.status))
  const waiting = entries.filter((a) => a.status === 'waiting')
  const onBreak = entries.filter((a) => a.status === 'idle')
  const supported = claims.filter((c) => c.verificationStatus === 'supported').length
  const topEvent = events[0]

  if (phase === 'error') {
    return [{
      id: 'phase-error',
      icon: '⚠️',
      tone: 'alert',
      title: 'A hiccup at the bench',
      detail: truncate(errorMessage || 'The run stopped before the manuscript was finished. Start a new mission when you are ready.', 150),
    }]
  }

  if (phase === 'cancelled') {
    return [
      {
        id: 'phase-cancelled',
        icon: '☕',
        tone: 'coffee',
        title: 'Chai break, a little early',
        detail: 'The mission was stopped. Stools are being pulled back out at the Chai Corner while the whiteboard keeps its notes.',
      },
      {
        id: 'phase-cancelled-next',
        icon: '🔬',
        tone: 'calm',
        title: 'The lab is ready when you are',
        detail: 'Start a new mission and five agents will sprint back to their desks.',
      },
    ]
  }

  if (phase === 'disconnected') {
    return [{
      id: 'phase-disconnected',
      icon: '📡',
      tone: 'alert',
      title: 'The lab line went quiet',
      detail: 'The live stream was interrupted. Start a new session to reconnect the crew.',
    }]
  }

  if (phase === 'completed') {
    const sourceLabel = `${sources.length} real source${sources.length === 1 ? '' : 's'}`
    const claimLabel = supported > 0
      ? `${supported} verified claim${supported === 1 ? '' : 's'}`
      : `${claims.length} claim${claims.length === 1 ? '' : 's'} reviewed`
    return [
      {
        id: 'done-paper',
        icon: '🎉',
        tone: 'done',
        title: "Paper's in — chai's on!",
        detail: `${sourceLabel} · ${claimLabel}. ${topic ? `“${truncate(topic, 44)}”` : 'The manuscript'} is ready to read and export.`,
      },
      {
        id: 'done-crew',
        icon: '☕',
        tone: 'coffee',
        title: 'The crew clocks off',
        detail: 'Mugs are refilled, stools are claimed, and the Reviewer finally puts the red pen down. Mochi keeps the warm cushion.',
      },
      {
        id: 'done-room',
        icon: '🖨️',
        tone: 'calm',
        title: 'The print corner settles',
        detail: 'The whiteboard is covered in sticky notes, the paper tray is heavy, and the wall clock kept honest time through it all.',
      },
    ]
  }

  if (phase === 'loading') {
    return [{
      id: 'phase-loading',
      icon: '🏃',
      tone: 'work',
      title: 'The lab is waking up',
      detail: topic
        ? `Mugs hit the counter. Five agents are hurrying to their stations for “${truncate(topic, 42)}”.`
        : 'Mugs hit the counter. Five agents are hurrying from the Chai Corner to their stations.',
    }]
  }

  // Active mission — weave together the most interesting live beats.
  const beats: StoryBeat[] = []

  for (const a of alerts.slice(0, 2)) {
    const name = AGENT_NAMES[a.id]
    if (a.status === 'error') {
      beats.push({
        id: `alert-error-${a.id}`,
        icon: '⚠️',
        tone: 'alert',
        title: `${name} hit a snag`,
        detail: `${a.statusLine} — the rest of the crew is holding tight at their desks.`,
      })
    } else if (a.id === 'reviewer') {
      beats.push({
        id: `alert-conflict-${a.id}`,
        icon: '⚑',
        tone: 'alert',
        title: 'Reviewer flagged a conflict',
        detail: 'A red packet is zipping across the lab — more evidence is needed before anyone signs off.',
      })
    } else {
      beats.push({
        id: `alert-need-${a.id}-${a.statusLine}`,
        icon: '⚑',
        tone: 'alert',
        title: `${name} needs another source`,
        detail: 'A red handoff packet is heading back through the lab. The Researcher is already digging.',
      })
    }
  }

  if (topEvent?.type === 'handoff' && topEvent.to) {
    const packet = PACKET_NOUN[topEvent.payload?.packetType ?? 'evidence'] ?? PACKET_NOUN.evidence
    beats.push({
      id: `handoff-${topEvent.id}`,
      icon: packet.icon,
      tone: 'work',
      title: 'Handoff in flight',
      detail: `${AGENT_NAMES[topEvent.agent]} slid a ${packet.noun} across to ${AGENT_NAMES[topEvent.to]}.`,
    })
  }

  for (const a of busy.slice(0, 3)) {
    const phrase = STORY_PHRASE[a.id][a.status] ?? a.statusLine.toLowerCase()
    beats.push({
      id: `busy-${a.id}-${a.status}`,
      icon: AGENT_ICON[a.id],
      tone: 'work',
      title: `${AGENT_NAMES[a.id]} is ${phrase}`,
      detail: DESK_FLAVOR[a.id],
    })
  }

  if (waiting.length > 0) {
    const names = waiting.map((a) => AGENT_NAMES[a.id])
    beats.push({
      id: `waiting-${waiting.map((a) => a.id).join('-')}`,
      icon: '✉️',
      tone: 'work',
      title: `${joinNames(names)} ${waiting.length === 1 ? 'is' : 'are'} waiting on a handoff`,
      detail: 'Eyes on the route lines — a packet is on its way across the lab.',
    })
  }

  if (onBreak.length > 0) {
    const names = onBreak.map((a) => AGENT_NAMES[a.id])
    const everyone = onBreak.length === entries.length
    beats.push({
      id: `break-${onBreak.map((a) => a.id).join('-')}`,
      icon: '☕',
      tone: 'coffee',
      title: everyone ? 'All quiet at the Chai Corner' : 'Chai break watch',
      detail: everyone
        ? 'Five stools, five mugs, one kettle humming. Give the lab a topic and watch them sprint.'
        : `${joinNames(names)} still at the Chai Corner, ${onBreak.length === 1 ? 'mug' : 'mugs'} in hand, waiting for a call to the bench.`,
    })
  }

  if (sources.length > 0) {
    beats.push({
      id: `print-${Math.min(sources.length, 9)}`,
      icon: '🖨️',
      tone: 'calm',
      title: 'The print corner is humming',
      detail: `${sources.length} real source${sources.length === 1 ? '' : 's'} retrieved so far — the paper tray is getting heavier.`,
    })
  }

  if (progress > 0 && progress < 100) {
    beats.push({
      id: `whiteboard-${Math.floor(progress / 20)}`,
      icon: '📝',
      tone: 'calm',
      title: `${progress}% up on the whiteboard`,
      detail: 'Sticky notes are multiplying as the mission moves forward.',
    })
  }

  if (beats.length === 0) {
    beats.push({
      id: 'quiet-lab',
      icon: '🔬',
      tone: 'calm',
      title: 'The lab is ready',
      detail: 'Five agents, one kettle, and a blank whiteboard waiting for a question.',
    })
  }

  return beats.slice(0, 6)
}

function crewMeta(status: AgentStatus, agentId: AgentId): { icon: string; cls: string; label: string } {
  switch (status) {
    case 'idle':
      return { icon: '☕', cls: 'break', label: 'On a chai break' }
    case 'working':
    case 'tool_calling':
      return { icon: AGENT_ICON[agentId], cls: 'work', label: 'At the desk' }
    case 'verifying':
      return { icon: '🔍', cls: 'work', label: 'Verifying' }
    case 'waiting':
      return { icon: '✉', cls: 'wait', label: 'Waiting for a handoff' }
    case 'needs_research':
      return { icon: '⚑', cls: 'flag', label: 'Needs more evidence' }
    case 'error':
      return { icon: '⚠', cls: 'flag', label: 'Hit a snag' }
    case 'completed':
      return { icon: '★', cls: 'done', label: 'Done' }
  }
}

export function StoryTicker() {
  const phase = useScienceBotsStore((s) => s.phase)
  const agents = useScienceBotsStore((s) => s.agents)
  const progress = useScienceBotsStore((s) => s.progress)
  const sources = useScienceBotsStore((s) => s.sources)
  const claims = useScienceBotsStore((s) => s.claims)
  const events = useScienceBotsStore((s) => s.events)
  const topic = useScienceBotsStore((s) => s.topic)
  const errorMessage = useScienceBotsStore((s) => s.errorMessage)
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)

  const beats = useMemo(
    () => buildStoryBeats({ phase, agents, progress, sources, claims, events, topic, errorMessage }),
    [phase, agents, progress, sources, claims, events, topic, errorMessage],
  )

  const signature = beats.map((b) => b.id).join('|')
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    setOffset(0)
  }, [signature])

  useEffect(() => {
    if (beats.length <= 1) return
    const timer = setInterval(() => setOffset((v) => v + 1), 6500)
    return () => clearInterval(timer)
  }, [signature, beats.length])

  if (phase === 'start' || showPaperViewer) return null

  const activeIndex = ((offset % beats.length) + beats.length) % beats.length
  const beat = beats[activeIndex]

  return (
    <motion.aside
      className="story-ticker hud-card"
      aria-label="Lab life story"
      initial={{ opacity: 0, x: -14, y: 4 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="story-head">
        <span className="story-live-dot" aria-hidden="true" />
        <span className="story-title">LAB LIFE</span>
        <span className="story-mode">· CHAI CORNER</span>
        <button
          type="button"
          id="story-next-btn"
          className="story-next-btn"
          onClick={() => setOffset((v) => v + 1)}
          disabled={beats.length <= 1}
          title="Next story beat"
          aria-label="Show next story beat"
        >
          NEXT ›
        </button>
      </div>

      <div className="story-stage" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={beat.id}
            className={`story-beat story-beat-${beat.tone}`}
            initial={{ opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <span className="story-beat-icon" aria-hidden="true">{beat.icon}</span>
            <div className="story-beat-copy">
              <div className="story-beat-title">{beat.title}</div>
              <div className="story-beat-detail">{beat.detail}</div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {beats.length > 1 && (
        <div className="story-dots" role="tablist" aria-label="Story beats">
          {beats.map((b, i) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              aria-label={`Story beat ${i + 1}: ${b.title}`}
              className={`story-dot${i === activeIndex ? ' story-dot-active' : ''}`}
              onClick={() => setOffset(i)}
            />
          ))}
        </div>
      )}

      <div className="story-crew" aria-label="Crew right now">
        {AGENT_IDS.map((id) => {
          const state = agents[id]
          const meta = crewMeta(state.status, id)
          return (
            <span
              key={id}
              className={`crew-chip crew-chip-${meta.cls}`}
              title={`${AGENT_NAMES[id]} — ${meta.label}${state.status === 'idle' ? '' : ` · ${state.statusLine}`}`}
            >
              <span className="crew-chip-icon" aria-hidden="true">{meta.icon}</span>
              <span className="crew-chip-name">{SHORT_NAME[id]}</span>
            </span>
          )
        })}
      </div>
    </motion.aside>
  )
}
