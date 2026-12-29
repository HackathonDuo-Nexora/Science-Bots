// ============================================================
// Worker — tiny low-poly lab member made from primitives.
// Has a tiny personality (hair, glasses, beret, headset, bun)
// and four animation modes:
//   desk     → typing / waving / waiting at their station
//   walking  → strolling to the Chai Corner
//   running  → hurrying back to a console (maybe with a mug!)
//   sitting  → perched on a stool, sipping chai
// ============================================================

import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import type { Group, Mesh } from 'three'
import type { AgentId, AgentStatus } from '@/types'

export type WorkerMode = 'desk' | 'walking' | 'running' | 'sitting'

interface WorkerProps {
  agentId: AgentId
  /** Body/clothing colour — station tint */
  color: string
  status: AgentStatus
  mode: WorkerMode
  /** Holding a chai mug in the right hand */
  hasCup?: boolean
}

const SKIN = '#F0C4A0'
const DARK = '#4A4A56'
const SHOE = '#34343F'

const HAIR: Record<AgentId, string> = {
  orchestrator: '#393253',
  researcher:   '#6B4226',
  analyzer:     '#2F4A46',
  writer:       '#8A4B2A',
  reviewer:     '#5A5560',
}

const PHASE_OFFSET: Record<AgentId, number> = {
  orchestrator: 0.2,
  researcher:   1.4,
  analyzer:     2.3,
  writer:       3.1,
  reviewer:     4.0,
}

const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt))

// ─────────────────────────────────────────────
// Little accessories that give each agent a face
// ─────────────────────────────────────────────

function HeadAccessory({ agentId }: { agentId: AgentId }) {
  switch (agentId) {
    case 'researcher':
      return (
        <group>
          {/* Round glasses */}
          {[-0.048, 0.048].map((x) => (
            <mesh key={x} position={[x, 0.008, 0.128]}>
              <torusGeometry args={[0.041, 0.007, 5, 12]} />
              <meshLambertMaterial color="#33323B" />
            </mesh>
          ))}
          <mesh position={[0, 0.012, 0.13]}>
            <boxGeometry args={[0.026, 0.007, 0.007]} />
            <meshLambertMaterial color="#33323B" />
          </mesh>
        </group>
      )
    case 'orchestrator':
      return (
        <group>
          {/* Headset band + ear cups */}
          <mesh position={[0, 0.01, 0]}>
            <torusGeometry args={[0.145, 0.012, 5, 14, Math.PI]} />
            <meshLambertMaterial color="#2F2B45" />
          </mesh>
          {[-0.138, 0.138].map((x) => (
            <mesh key={x} position={[x, -0.005, 0]}>
              <sphereGeometry args={[0.038, 7, 6]} />
              <meshLambertMaterial color="#2F2B45" />
            </mesh>
          ))}
          <mesh position={[0.105, -0.035, 0.105]}>
            <sphereGeometry args={[0.018, 6, 5]} />
            <meshLambertMaterial color="#2F2B45" />
          </mesh>
        </group>
      )
    case 'analyzer':
      return (
        <group>
          {/* Field cap */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <cylinderGeometry args={[0.133, 0.138, 0.075, 12]} />
            <meshLambertMaterial color="#3E7C6D" />
          </mesh>
          <RoundedBox args={[0.21, 0.022, 0.13]} radius={0.01} smoothness={2} position={[0, 0.045, 0.145]} castShadow>
            <meshLambertMaterial color="#346A5D" />
          </RoundedBox>
        </group>
      )
    case 'writer':
      return (
        <group>
          {/* Artist's beret */}
          <mesh position={[0.025, 0.13, 0]} scale={[1.05, 0.38, 1.05]} castShadow>
            <sphereGeometry args={[0.15, 10, 7]} />
            <meshLambertMaterial color="#B05A3C" />
          </mesh>
          <mesh position={[0.03, 0.185, 0]}>
            <cylinderGeometry args={[0.014, 0.018, 0.035, 6]} />
            <meshLambertMaterial color="#8E4630" />
          </mesh>
        </group>
      )
    case 'reviewer':
      return (
        <mesh position={[0, 0.155, -0.06]} castShadow>
          <sphereGeometry args={[0.062, 8, 6]} />
          <meshLambertMaterial color={HAIR.reviewer} />
        </mesh>
      )
    default:
      return null
  }
}

// Small mug held in the hand, with tiny curls of steam
function HandMug() {
  const steamA = useRef<Mesh>(null)
  const steamB = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const puffs: Array<{ ref: RefObject<Mesh | null>; offset: number }> = [
      { ref: steamA, offset: 0 },
      { ref: steamB, offset: 0.5 },
    ]
    for (const { ref, offset } of puffs) {
      if (!ref.current) continue
      const p = (t * 0.55 + offset) % 1
      ref.current.position.y = 0.085 + p * 0.15
      ref.current.position.x = Math.sin((t + offset * 3) * 2.4) * 0.018
      const mat = ref.current.material as { opacity: number }
      mat.opacity = (1 - p) * 0.42
      const s = 0.6 + p * 0.9
      ref.current.scale.setScalar(s)
    }
  })

  return (
    <group>
      <mesh castShadow>
        <cylinderGeometry args={[0.045, 0.038, 0.075, 10]} />
        <meshLambertMaterial color="#FFF6E6" />
      </mesh>
      {/* Chai surface */}
      <mesh position={[0, 0.038, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.036, 10]} />
        <meshLambertMaterial color="#C88A55" />
      </mesh>
      {/* Handle */}
      <mesh position={[0.05, 0.0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.024, 0.008, 5, 10]} />
        <meshLambertMaterial color="#FFF6E6" />
      </mesh>
      {/* Tea-coloured band */}
      <mesh position={[0, 0.005, 0]}>
        <cylinderGeometry args={[0.046, 0.045, 0.018, 10, 1, true]} />
        <meshLambertMaterial color="#D98E63" />
      </mesh>
      {/* Steam */}
      <mesh ref={steamA} position={[0, 0.09, 0]}>
        <sphereGeometry args={[0.022, 6, 5]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <mesh ref={steamB} position={[0, 0.12, 0]}>
        <sphereGeometry args={[0.018, 6, 5]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </group>
  )
}

export function Worker({ agentId, color, status, mode, hasCup = false }: WorkerProps) {
  const root = useRef<Group>(null)
  const head = useRef<Group>(null)
  const legL = useRef<Group>(null)
  const legR = useRef<Group>(null)
  const armL = useRef<Group>(null)
  const armR = useRef<Group>(null)
  const eyeL = useRef<Mesh>(null)
  const eyeR = useRef<Mesh>(null)
  const sit = useRef(mode === 'sitting' ? 1 : 0)
  const offset = PHASE_OFFSET[agentId]

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = clock.elapsedTime
    const g = root.current
    if (!g) return

    const sitTarget = mode === 'sitting' ? 1 : 0
    sit.current = damp(sit.current, sitTarget, 8, dt)
    const sitting = sit.current

    // Defaults (relaxed pose)
    let bobY = Math.sin(t * 1.4 + offset) * 0.005
    let leanX = 0
    let swayZ = 0
    let targetLegL = 0
    let targetLegR = 0
    let targetArmL = 0
    let targetArmR = 0
    let targetArmLZ = 0
    let targetArmRZ = 0
    let targetHeadX = 0
    let targetHeadY = 0

    if (mode === 'sitting') {
      // Perched on a stool at the Chai Corner, sipping periodically
      const sipPhase = (t + offset) % 5.4
      const sip = sipPhase < 1.35 ? Math.sin((sipPhase / 1.35) * Math.PI) : 0
      targetLegL = -1.22
      targetLegR = -1.22
      targetArmL = -0.82
      targetArmLZ = 0.16
      targetArmR = -0.9 - sip * 1.3
      targetArmRZ = -0.12
      targetHeadX = -sip * 0.14
      targetHeadY = sip > 0.05 ? 0 : Math.sin(t * 0.55 + offset) * 0.28
      bobY = Math.sin(t * 1.8 + offset) * 0.007
      leanX = -0.03
      swayZ = Math.sin(t * 0.7 + offset) * 0.015
    } else if (mode === 'walking') {
      const w = 8.6
      const s = Math.sin(t * w + offset)
      targetLegL = s * 0.52
      targetLegR = -s * 0.52
      targetArmL = -s * 0.42
      targetArmR = hasCup ? -0.92 : s * 0.42
      targetArmRZ = hasCup ? -0.18 : 0
      bobY = Math.abs(Math.sin(t * w + offset)) * 0.03
      leanX = 0.04
      swayZ = Math.sin(t * w * 0.5 + offset) * 0.025
    } else if (mode === 'running') {
      const w = 15
      const s = Math.sin(t * w + offset)
      targetLegL = s * 0.82
      targetLegR = -s * 0.82
      targetArmL = -s * 0.75
      targetArmR = hasCup ? -1.28 + Math.sin(t * w * 0.5) * 0.06 : s * 0.75
      targetArmRZ = hasCup ? -0.22 : 0
      targetArmLZ = -0.08
      bobY = Math.abs(Math.sin(t * w + offset)) * 0.055
      leanX = 0.17
      swayZ = Math.sin(t * w * 0.5 + offset) * 0.035
    } else {
      // At the desk
      switch (status) {
        case 'working':
          targetArmL = -0.98 + Math.sin(t * 10 + offset) * 0.12
          targetArmR = -0.98 - Math.sin(t * 10 + offset) * 0.12
          targetArmLZ = 0.1
          targetArmRZ = -0.1
          leanX = 0.05
          targetHeadX = 0.1 + Math.sin(t * 2.6 + offset) * 0.03
          bobY = Math.sin(t * 2.6 + offset) * 0.012
          break
        case 'tool_calling':
          targetArmL = -0.5
          targetArmR = -1.35 + Math.sin(t * 5 + offset) * 0.24
          targetHeadY = Math.sin(t * 1.8 + offset) * 0.24
          targetHeadX = 0.04
          bobY = Math.sin(t * 4.4 + offset) * 0.016
          break
        case 'verifying':
          targetArmL = -0.68
          targetArmR = -0.68 + Math.sin(t * 2.2 + offset) * 0.1
          targetHeadX = 0.08 + Math.sin(t * 1.7 + offset) * 0.07
          targetHeadY = Math.sin(t * 0.7 + offset) * 0.08
          bobY = Math.sin(t * 1.7 + offset) * 0.012
          break
        case 'waiting':
          targetArmL = -0.12
          targetArmR = -0.12
          targetHeadY = Math.sin(t * 0.8 + offset) * 0.42
          bobY = Math.sin(t * 0.9 + offset) * 0.007
          break
        case 'needs_research':
        case 'error':
          targetArmL = -2.5 + Math.sin(t * 10 + offset) * 0.28
          targetArmR = -2.5 - Math.sin(t * 10 + offset) * 0.28
          targetArmLZ = -0.3
          targetArmRZ = 0.3
          targetHeadY = Math.sin(t * 8 + offset) * 0.16
          bobY = Math.abs(Math.sin(t * 7 + offset)) * 0.032
          break
        case 'completed':
          targetArmL = -2.55 + Math.sin(t * 6 + offset) * 0.28
          targetArmR = -2.55 - Math.sin(t * 6 + offset) * 0.28
          targetArmLZ = -0.32
          targetArmRZ = 0.32
          bobY = Math.abs(Math.sin(t * 5 + offset)) * 0.055
          leanX = -0.03
          swayZ = Math.sin(t * 5 + offset) * 0.03
          break
        default: // idle at desk (rare)
          break
      }
    }

    // Blend sitting pose on top of whatever leg targets exist
    if (sitting > 0.001 && mode !== 'sitting') {
      // Transitioning out of the stool — legs swing back to standing
      targetLegL *= (1 - sitting)
      targetLegR *= (1 - sitting)
    }

    g.position.y = damp(g.position.y, bobY + sitting * 0.085, 16, dt)
    g.rotation.x = damp(g.rotation.x, leanX, 10, dt)
    g.rotation.z = damp(g.rotation.z, swayZ, 10, dt)

    if (legL.current) legL.current.rotation.x = damp(legL.current.rotation.x, targetLegL, 14, dt)
    if (legR.current) legR.current.rotation.x = damp(legR.current.rotation.x, targetLegR, 14, dt)
    if (armL.current) {
      armL.current.rotation.x = damp(armL.current.rotation.x, targetArmL, 14, dt)
      armL.current.rotation.z = damp(armL.current.rotation.z, targetArmLZ, 12, dt)
    }
    if (armR.current) {
      armR.current.rotation.x = damp(armR.current.rotation.x, targetArmR, 14, dt)
      armR.current.rotation.z = damp(armR.current.rotation.z, targetArmRZ, 12, dt)
    }
    if (head.current) {
      head.current.rotation.x = damp(head.current.rotation.x, targetHeadX, 10, dt)
      head.current.rotation.y = damp(head.current.rotation.y, targetHeadY, 10, dt)
    }

    // Occasional blink
    const blink = ((t + offset * 0.7) % 4.3) > 4.16 ? 0.12 : 1
    if (eyeL.current) eyeL.current.scale.y = blink
    if (eyeR.current) eyeR.current.scale.y = blink
  })

  return (
    <group ref={root}>
      {/* Legs — pivot at the hip so they can swing and fold */}
      <group ref={legL} position={[-0.07, 0.19, 0]}>
        <RoundedBox args={[0.085, 0.19, 0.09]} radius={0.02} smoothness={2} position={[0, -0.095, 0]} castShadow>
          <meshLambertMaterial color={DARK} />
        </RoundedBox>
        <RoundedBox args={[0.095, 0.045, 0.125]} radius={0.018} smoothness={2} position={[0, -0.175, 0.018]} castShadow>
          <meshLambertMaterial color={SHOE} />
        </RoundedBox>
      </group>
      <group ref={legR} position={[0.07, 0.19, 0]}>
        <RoundedBox args={[0.085, 0.19, 0.09]} radius={0.02} smoothness={2} position={[0, -0.095, 0]} castShadow>
          <meshLambertMaterial color={DARK} />
        </RoundedBox>
        <RoundedBox args={[0.095, 0.045, 0.125]} radius={0.018} smoothness={2} position={[0, -0.175, 0.018]} castShadow>
          <meshLambertMaterial color={SHOE} />
        </RoundedBox>
      </group>

      {/* Body */}
      <RoundedBox args={[0.28, 0.29, 0.18]} radius={0.05} smoothness={3} position={[0, 0.34, 0]} castShadow>
        <meshLambertMaterial color={color} />
      </RoundedBox>

      {/* Collar / apron detail */}
      <RoundedBox args={[0.19, 0.045, 0.012]} radius={0.012} smoothness={2} position={[0, 0.435, 0.088]}>
        <meshLambertMaterial color="#FFF9EF" />
      </RoundedBox>

      {/* Reviewer bow tie */}
      {agentId === 'reviewer' && (
        <group position={[0, 0.485, 0.095]}>
          {[-1, 1].map((side) => (
            <RoundedBox
              key={side}
              args={[0.065, 0.042, 0.022]}
              radius={0.008}
              smoothness={2}
              position={[side * 0.038, 0, 0]}
              rotation={[0, 0, side * 0.42]}
            >
              <meshLambertMaterial color="#C2455A" />
            </RoundedBox>
          ))}
          <mesh>
            <sphereGeometry args={[0.022, 6, 5]} />
            <meshLambertMaterial color="#A3344A" />
          </mesh>
        </group>
      )}

      {/* Left arm */}
      <group ref={armL} position={[-0.2, 0.43, 0]}>
        <RoundedBox args={[0.075, 0.2, 0.08]} radius={0.022} smoothness={2} position={[0, -0.1, 0]} castShadow>
          <meshLambertMaterial color={color} />
        </RoundedBox>
        <mesh position={[0, -0.21, 0]} castShadow>
          <sphereGeometry args={[0.04, 7, 6]} />
          <meshLambertMaterial color={SKIN} />
        </mesh>
      </group>

      {/* Right arm (+ mug when holding one) */}
      <group ref={armR} position={[0.2, 0.43, 0]}>
        <RoundedBox args={[0.075, 0.2, 0.08]} radius={0.022} smoothness={2} position={[0, -0.1, 0]} castShadow>
          <meshLambertMaterial color={color} />
        </RoundedBox>
        <mesh position={[0, -0.21, 0]} castShadow>
          <sphereGeometry args={[0.04, 7, 6]} />
          <meshLambertMaterial color={SKIN} />
        </mesh>
        {hasCup && (
          <group position={[0, -0.215, 0.05]}>
            <HandMug />
          </group>
        )}
      </group>

      {/* Neck */}
      <mesh position={[0, 0.51, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.065, 0.08, 6]} />
        <meshLambertMaterial color={SKIN} />
      </mesh>

      {/* Head */}
      <group ref={head} position={[0, 0.64, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshLambertMaterial color={SKIN} />
        </mesh>
        {/* Hair */}
        <mesh position={[0, 0.05, -0.015]} scale={[1, 0.72, 1]} castShadow>
          <sphereGeometry args={[0.136, 10, 7]} />
          <meshLambertMaterial color={HAIR[agentId]} />
        </mesh>
        {/* Eyes */}
        <mesh ref={eyeL} position={[-0.045, 0.005, 0.117]}>
          <sphereGeometry args={[0.017, 6, 5]} />
          <meshLambertMaterial color="#2B2B33" />
        </mesh>
        <mesh ref={eyeR} position={[0.045, 0.005, 0.117]}>
          <sphereGeometry args={[0.017, 6, 5]} />
          <meshLambertMaterial color="#2B2B33" />
        </mesh>
        {/* Tiny smile */}
        <mesh position={[0, -0.04, 0.116]} rotation={[0.2, 0, Math.PI]}>
          <torusGeometry args={[0.032, 0.007, 4, 8, Math.PI]} />
          <meshLambertMaterial color="#8A4B3A" />
        </mesh>
        <HeadAccessory agentId={agentId} />
      </group>
    </group>
  )
}
