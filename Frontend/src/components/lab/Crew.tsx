// ============================================================
// Crew — the living cast of the lab.
//
// Every agent is a free-moving character on the platform:
//   • idle            → hanging out at the Chai Corner (sitting + sipping)
//   • working / busy  → hurrying back to their console (cup in hand!)
//   • completed       → celebrates at their desk, then wanders to the café
//
// Movement is driven directly in useFrame (no per-frame React renders).
// Status rings, conflict markers and floating labels travel with each actor.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Vector3 } from 'three'
import type { Group, Mesh, MeshBasicMaterial } from 'three'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { AGENT_IDS, type AgentId, type AgentState, type AgentStatus } from '@/types'
import {
  AGENT_NAMES,
  PLATFORM_Y,
  STATION_TINTS,
  getCafeSeat,
  getDeskPose,
  statusColor,
  type Pose,
} from './labConstants'
import { Worker, type WorkerMode } from './Worker'

const POSES: Record<AgentId, { desk: Pose; cafe: Pose }> = Object.fromEntries(
  AGENT_IDS.map((id) => [id, { desk: getDeskPose(id), cafe: getCafeSeat(id) }]),
) as Record<AgentId, { desk: Pose; cafe: Pose }>

const CELEBRATION_MS = 5200
const ARRIVE_DIST = 0.045

const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt))

function lerpAngle(current: number, target: number, t: number): number {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * t
}

type Zone = 'desk' | 'cafe'

// ─────────────────────────────────────────────
// Animated status ring beneath the actor
// ─────────────────────────────────────────────

function AnimatedRing({ status }: { status: AgentStatus }) {
  const ref = useRef<Mesh>(null)
  const color = statusColor(status)

  useFrame(({ clock }) => {
    if (!ref.current) return
    const mat = ref.current.material as MeshBasicMaterial
    const t = clock.elapsedTime

    switch (status) {
      case 'working':
        mat.opacity = 0.22 + Math.sin(t * 3.5) * 0.18
        break
      case 'tool_calling':
        mat.opacity = 0.26 + Math.sin(t * 5.2) * 0.22
        break
      case 'verifying':
        mat.opacity = 0.24 + Math.sin(t * 2.0) * 0.14
        break
      case 'waiting':
        mat.opacity = 0.16 + Math.sin(t * 1.2) * 0.08
        break
      case 'needs_research':
      case 'error':
        mat.opacity = 0.32 + Math.sin(t * 5.8) * 0.30
        break
      case 'completed':
        mat.opacity = 0.42
        break
      default:
        mat.opacity = 0.10
    }
  })

  return (
    <mesh ref={ref} position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.19, 0.27, 20]} />
      <meshBasicMaterial color={color} transparent opacity={0.12} />
    </mesh>
  )
}

// ─────────────────────────────────────────────
// Conflict / error marker — floating octahedron
// ─────────────────────────────────────────────

function ConflictMarker({ active }: { active: boolean }) {
  const ref = useRef<Group>(null)

  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    ref.current.position.y = 1.2 + Math.sin(t * 4.2) * 0.07
    ref.current.rotation.y = t * 1.8
  })

  if (!active) return null

  return (
    <group ref={ref} position={[0, 1.2, 0]}>
      <mesh castShadow>
        <octahedronGeometry args={[0.12, 0]} />
        <meshLambertMaterial
          color="#E5484D"
          emissive="#CC1010"
          emissiveIntensity={0.38}
        />
      </mesh>
    </group>
  )
}

// ─────────────────────────────────────────────
// Floating label — travels with the crew member
// ─────────────────────────────────────────────

function AgentLabel({
  agentId,
  state,
  mode,
  yOffset,
}: {
  agentId: AgentId
  state: AgentState
  mode: WorkerMode
  yOffset: number
}) {
  const phase = useScienceBotsStore((s) => s.phase)
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)
  const isAlert = state.status === 'needs_research' || state.status === 'error'
  const isComplete = state.status === 'completed'
  const onBreak = state.status === 'idle' || (mode === 'sitting' && state.status === 'completed')
  const dot = onBreak ? '#C98B4B' : statusColor(state.status)

  const line =
    state.status === 'idle'
      ? phase === 'cancelled' ? 'STOPPED · CHAI BREAK' : 'ON A CHAI BREAK'
      : mode === 'sitting' && state.status === 'completed'
        ? 'DONE · CHAI BREAK'
        : state.statusLine

  // Labels live above the desks; at the Chai Corner the crew strip in the
  // "Lab Life" ticker + the café sign take over so labels never pile up.
  if (phase === 'start' || showPaperViewer || mode === 'sitting' || mode === 'walking') return null

  return (
    <Html
      position={[0, yOffset, 0]}
      center
      zIndexRange={[10, 0]}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      <div
        className={`actor-label${isAlert ? ' actor-label-alert' : ''}${isComplete ? ' actor-label-complete' : ''}${onBreak ? ' actor-label-break' : ''}`}
        title={state.statusLine}
      >
        <div className="actor-label-head">
          <span
            className="actor-label-dot"
            style={{
              background: dot,
              boxShadow: state.status !== 'idle' ? `0 0 5px ${dot}99` : 'none',
            }}
          />
          <span className="actor-label-name">{agentId.toUpperCase()}</span>
        </div>
        <div className="actor-label-line">
          {isAlert ? '⚑ ' : ''}{onBreak ? '☕ ' : ''}{line}
        </div>
      </div>
    </Html>
  )
}

// ─────────────────────────────────────────────
// One actor
// ─────────────────────────────────────────────

function AgentActor({ agentId }: { agentId: AgentId }) {
  const status = useScienceBotsStore((s) => s.agents[agentId].status)
  const statusLine = useScienceBotsStore((s) => s.agents[agentId].statusLine)
  const phase = useScienceBotsStore((s) => s.phase)
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)

  const isAlert = status === 'needs_research' || status === 'error'

  const startsAtCafe = status === 'idle'
  const initialPose = startsAtCafe ? POSES[agentId].cafe : POSES[agentId].desk

  const groupRef = useRef<Group>(null)
  const posRef = useRef(new Vector3(...initialPose.position))
  const yawRef = useRef(initialPose.yaw)
  const speedRef = useRef(0)
  const zoneRef = useRef<Zone>(startsAtCafe ? 'cafe' : 'desk')
  const carryRef = useRef(false)
  const completedSince = useRef<number | null>(status === 'completed' ? performance.now() : null)
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevStatus = useRef<AgentStatus>(status)

  const [mode, setMode] = useState<WorkerMode>(startsAtCafe ? 'sitting' : 'desk')
  const modeRef = useRef<WorkerMode>(mode)
  const [carry, setCarry] = useState(false)
  const [bubble, setBubble] = useState<string | null>(null)

  useEffect(() => () => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current)
  }, [])

  // Small reactive shout-outs when an agent hits a problem at their desk
  useEffect(() => {
    const prev = prevStatus.current
    prevStatus.current = status
    if (phase === 'start') return
    if (zoneRef.current !== 'desk' || bubbleTimer.current) return
    if (status === 'needs_research' && prev !== status) {
      setBubble(agentId === 'reviewer' ? 'Conflict! ⚑' : 'More evidence!')
      bubbleTimer.current = setTimeout(() => {
        setBubble(null)
        bubbleTimer.current = null
      }, 1900)
    } else if (status === 'error' && prev !== status) {
      setBubble('Hit a snag!')
      bubbleTimer.current = setTimeout(() => {
        setBubble(null)
        bubbleTimer.current = null
      }, 1900)
    }
  }, [status, phase, agentId])

  const say = (text: string, ms = 2000) => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current)
    setBubble(text)
    bubbleTimer.current = setTimeout(() => {
      setBubble(null)
      bubbleTimer.current = null
    }, ms)
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const now = performance.now()

    if (status === 'completed') {
      if (completedSince.current === null) completedSince.current = now
    } else {
      completedSince.current = null
    }

    const celebratingAtDesk =
      status === 'completed' &&
      phase === 'completed' &&
      completedSince.current !== null &&
      now - completedSince.current < CELEBRATION_MS

    const wantsCafe =
      status === 'idle' ||
      (status === 'completed' && phase === 'completed' && !celebratingAtDesk)
    const zone: Zone = wantsCafe ? 'cafe' : 'desk'

    if (zone !== zoneRef.current) {
      const previous = zoneRef.current
      zoneRef.current = zone
      if (zone === 'desk' && previous === 'cafe') {
        carryRef.current = true
        setCarry(true)
        say('On it! ☕')
      } else if (zone === 'cafe' && previous === 'desk') {
        carryRef.current = false
        setCarry(false)
        say(status === 'completed' ? 'Submitted! 🎉' : 'Chai break ☕')
      }
    }

    const pose = wantsCafe ? POSES[agentId].cafe : POSES[agentId].desk
    const pos = posRef.current
    const dx = pose.position[0] - pos.x
    const dz = pose.position[2] - pos.z
    const dist = Math.hypot(dx, dz)
    let moving = false

    if (dist > ARRIVE_DIST) {
      moving = true
      // Hurrying back to work is a sprint; heading for chai is a stroll.
      const baseSpeed = wantsCafe ? 1.55 : 4.25
      const ease = Math.min(1, dist / 0.55)
      const desired = baseSpeed * (0.3 + 0.7 * ease)
      speedRef.current = damp(speedRef.current, desired, 9, dt)
      const step = Math.min(dist, Math.max(speedRef.current, 0.3) * dt)
      pos.x += (dx / dist) * step
      pos.z += (dz / dist) * step
      const moveYaw = Math.atan2(dx, dz)
      yawRef.current = lerpAngle(yawRef.current, moveYaw, 1 - Math.exp(-12 * dt))
    } else {
      pos.x = pose.position[0]
      pos.z = pose.position[2]
      speedRef.current = damp(speedRef.current, 0, 14, dt)
      yawRef.current = lerpAngle(yawRef.current, pose.yaw, 1 - Math.exp(-9 * dt))
      if (carryRef.current && !wantsCafe) {
        carryRef.current = false
        setCarry(false)
      }
    }

    let nextMode: WorkerMode
    if (moving) nextMode = wantsCafe ? 'walking' : 'running'
    else nextMode = wantsCafe ? 'sitting' : 'desk'

    if (nextMode !== modeRef.current) {
      modeRef.current = nextMode
      setMode(nextMode)
    }

    if (groupRef.current) {
      groupRef.current.position.set(pos.x, PLATFORM_Y, pos.z)
      groupRef.current.rotation.y = yawRef.current
    }
  })

  const showBubble = Boolean(bubble) && phase !== 'start' && !showPaperViewer
  const labelState: AgentState = { id: agentId, status, statusLine, isActive: status !== 'idle' }

  return (
    <group
      ref={groupRef}
      position={[initialPose.position[0], PLATFORM_Y, initialPose.position[2]]}
      rotation={[0, initialPose.yaw, 0]}
    >
      <Worker
        agentId={agentId}
        color={STATION_TINTS[agentId]}
        status={status}
        mode={mode}
        hasCup={mode === 'sitting' || carry}
      />

      <AnimatedRing status={status} />
      <ConflictMarker active={isAlert} />

      <AgentLabel
        agentId={agentId}
        state={labelState}
        mode={mode}
        yOffset={agentId === 'orchestrator' ? 1.56 : 1.46}
      />

      {showBubble && (
        <Html
          position={[0, 1.06, 0]}
          center
          zIndexRange={[9, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="actor-bubble" aria-label={`${AGENT_NAMES[agentId]} says: ${bubble}`}>
            {bubble}
          </div>
        </Html>
      )}
    </group>
  )
}

export function Crew() {
  return (
    <group>
      {AGENT_IDS.map((agentId) => (
        <AgentActor key={agentId} agentId={agentId} />
      ))}
    </group>
  )
}
