// ============================================================
// Lab Constants — shared positions, route defs, color helpers
// Single source of truth for layout and semantic colors.
// ============================================================

import type { AgentId, AgentStatus, HandoffPacketType, RouteId } from '@/types'

export const PLATFORM_Y = 0.278

// Isometric station positions — world space, on platform surface
export const STATION_POSITIONS: Record<AgentId, [number, number, number]> = {
  researcher:   [-3.1, PLATFORM_Y, -2.9],
  analyzer:     [ 3.1, PLATFORM_Y, -2.9],
  orchestrator: [ 0.0, PLATFORM_Y,  0.0],
  writer:       [-3.1, PLATFORM_Y,  2.9],
  reviewer:     [ 3.1, PLATFORM_Y,  2.9],
}

// Human-friendly names (used in story UI + bubbles)
export const AGENT_NAMES: Record<AgentId, string> = {
  orchestrator: 'Orchestrator',
  researcher:   'Researcher',
  analyzer:     'Analyzer',
  writer:       'Writer',
  reviewer:     'Reviewer',
}

// Where each agent physically stands while working at their station
export const STATION_WORKER_OFFSETS: Record<AgentId, [number, number, number]> = {
  orchestrator: [0.78, 0, 0.42],
  researcher:   [0, 0, 0.38],
  analyzer:     [0, 0, 0.38],
  writer:       [0, 0, 0.38],
  reviewer:     [0, 0, 0.38],
}

// Design tokens shared by stations + moving crew
export const STATION_TINTS: Record<AgentId, string> = {
  researcher:   '#CFE0FF',
  analyzer:     '#D9F2E6',
  writer:       '#FFE7C2',
  reviewer:     '#F4D3E4',
  orchestrator: '#E1E1F5',
}

export const DESK_SHADE: Record<AgentId, string> = {
  researcher:   '#B8CDEE',
  analyzer:     '#BEDFCC',
  writer:       '#EDD4A8',
  reviewer:     '#E0BFCF',
  orchestrator: '#C8C8E4',
}

// ─────────────────────────────────────────────
// The Chai Corner — café / break bar along the right edge
// Every agent has a stool; idle agents hang out here.
// ─────────────────────────────────────────────

export const CAFE_BAR_POSITION: [number, number, number] = [4.95, PLATFORM_Y, 0]
export const CAFE_STOOL_X = 4.18
export const CAFE_SIGN_POSITION: [number, number, number] = [4.1, PLATFORM_Y + 1.78, 0]

export const CAFE_STOOL_Z: Record<AgentId, number> = {
  researcher:   -1.32,
  analyzer:     -0.66,
  orchestrator:  0.0,
  reviewer:      0.66,
  writer:        1.32,
}

export interface Pose {
  position: [number, number, number]
  yaw: number
}

/** Pose at the agent's own desk / console. */
export function getDeskPose(agentId: AgentId): Pose {
  const station = STATION_POSITIONS[agentId]
  const off = STATION_WORKER_OFFSETS[agentId]
  const x = station[0] + off[0]
  const z = station[2] + off[2]
  let yaw: number
  if (agentId === 'orchestrator') {
    // Face the central console
    yaw = Math.atan2(-off[0], -off[2])
  } else {
    // Desk sits toward -z from the worker
    yaw = Math.PI
  }
  return { position: [x, PLATFORM_Y, z], yaw }
}

/** Pose on the agent's stool at the Chai Corner, facing the bar (+x). */
export function getCafeSeat(agentId: AgentId): Pose {
  return {
    position: [CAFE_STOOL_X, PLATFORM_Y, CAFE_STOOL_Z[agentId]],
    yaw: Math.PI / 2,
  }
}

// All route definitions
export interface RouteDef { id: RouteId; from: AgentId; to: AgentId }
export const ROUTE_DEFINITIONS: RouteDef[] = [
  { id: 'orchestrator-researcher', from: 'orchestrator', to: 'researcher' },
  { id: 'orchestrator-analyzer',   from: 'orchestrator', to: 'analyzer'   },
  { id: 'orchestrator-writer',     from: 'orchestrator', to: 'writer'     },
  { id: 'orchestrator-reviewer',   from: 'orchestrator', to: 'reviewer'   },
  { id: 'researcher-analyzer',     from: 'researcher',   to: 'analyzer'   },
  { id: 'analyzer-writer',         from: 'analyzer',     to: 'writer'     },
  { id: 'writer-reviewer',         from: 'writer',       to: 'reviewer'   },
]

// Status → dot/ring color
export function statusColor(status: AgentStatus): string {
  switch (status) {
    case 'working':
    case 'tool_calling':   return '#2F5BFF'
    case 'verifying':      return '#22A06B'
    case 'waiting':        return '#E8A317'
    case 'needs_research': return '#E5484D'
    case 'completed':      return '#22A06B'
    case 'error':          return '#E5484D'
    default:               return '#7A7F87'
  }
}

// Packet type → color
export function packetColor(type: HandoffPacketType): string {
  switch (type) {
    case 'evidence': return '#2F5BFF'
    case 'draft':    return '#D9962B'
    case 'conflict': return '#E5484D'
  }
}
