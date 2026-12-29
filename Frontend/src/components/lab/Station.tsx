// ============================================================
// Station — one agent's workstation (desk / console + props)
// The live crew members, status rings, conflict markers and
// floating labels are rendered by Crew so they can move around
// the lab (desks ↔ Chai Corner) independently of the furniture.
// ============================================================

import { RoundedBox } from '@react-three/drei'
import type { AgentId } from '@/types'
import { DESK_SHADE, STATION_TINTS } from './labConstants'

export { DESK_SHADE, STATION_TINTS } from './labConstants'

// ─────────────────────────────────────────────
// Desk sub-components
// ─────────────────────────────────────────────

function Desk({ tint, shade }: { tint: string; shade: string }) {
  return (
    <group position={[0, 0, -0.08]}>
      <RoundedBox args={[0.07, 0.33, 0.55]} radius={0.025} smoothness={3} position={[-0.44, 0.165, 0]} castShadow>
        <meshLambertMaterial color={tint} />
      </RoundedBox>
      <RoundedBox args={[0.07, 0.33, 0.55]} radius={0.025} smoothness={3} position={[0.44, 0.165, 0]} castShadow>
        <meshLambertMaterial color={tint} />
      </RoundedBox>
      <RoundedBox args={[0.95, 0.065, 0.57]} radius={0.025} smoothness={3} position={[0, 0.348, 0]} castShadow receiveShadow>
        <meshLambertMaterial color={shade} />
      </RoundedBox>
      <RoundedBox args={[0.83, 0.07, 0.055]} radius={0.02} smoothness={2} position={[0, 0.25, 0.315]}>
        <meshLambertMaterial color={tint} />
      </RoundedBox>
    </group>
  )
}

function Monitor({
  position,
  screenColor,
}: {
  position: [number, number, number]
  screenColor: string
}) {
  return (
    <group position={position}>
      <RoundedBox args={[0.34, 0.22, 0.038]} radius={0.018} smoothness={2} castShadow>
        <meshLambertMaterial color="#252530" />
      </RoundedBox>
      <mesh position={[0, 0, 0.022]}>
        <planeGeometry args={[0.27, 0.16]} />
        <meshBasicMaterial color={screenColor} />
      </mesh>
      <RoundedBox args={[0.038, 0.11, 0.038]} radius={0.01} smoothness={2} position={[0, -0.17, 0]}>
        <meshLambertMaterial color="#333" />
      </RoundedBox>
      <RoundedBox args={[0.18, 0.025, 0.1]} radius={0.01} smoothness={2} position={[0, -0.238, 0]}>
        <meshLambertMaterial color="#333" />
      </RoundedBox>
    </group>
  )
}

function PaperStack({
  position,
  tint,
}: {
  position: [number, number, number]
  tint: string
}) {
  return (
    <group position={position}>
      <RoundedBox args={[0.22, 0.014, 0.28]} radius={0.004} smoothness={2} position={[0.008, 0, -0.007]}>
        <meshLambertMaterial color="#F8F8F6" />
      </RoundedBox>
      <RoundedBox args={[0.22, 0.014, 0.28]} radius={0.004} smoothness={2} position={[0.002, 0.014, 0.003]}>
        <meshLambertMaterial color="#F4F2EE" />
      </RoundedBox>
      <RoundedBox args={[0.22, 0.014, 0.28]} radius={0.004} smoothness={2} position={[-0.004, 0.028, -0.003]}>
        <meshLambertMaterial color={tint} />
      </RoundedBox>
    </group>
  )
}

// ─────────────────────────────────────────────
// Agent-specific decorations
// ─────────────────────────────────────────────

const BOOK_DATA: Array<{ w: number; color: string }> = [
  { w: 0.09, color: '#9FBFE0' },
  { w: 0.07, color: '#6A9CC8' },
  { w: 0.11, color: '#B0D0F0' },
  { w: 0.08, color: '#7AAAD4' },
  { w: 0.09, color: '#85B4E0' },
]

function Bookshelf({ tint }: { tint: string }) {
  return (
    <group position={[0, 0, -0.44]}>
      <RoundedBox args={[0.72, 0.72, 0.13]} radius={0.03} smoothness={2} position={[0, 0.36, 0]} castShadow>
        <meshLambertMaterial color={tint} />
      </RoundedBox>
      <RoundedBox args={[0.68, 0.022, 0.12]} radius={0.008} smoothness={2} position={[0, 0.22, 0]}>
        <meshLambertMaterial color={DESK_SHADE.researcher} />
      </RoundedBox>
      {BOOK_DATA.map(({ w, color }, i) => (
        <RoundedBox key={`top-${i}`} args={[w, 0.22, 0.10]} radius={0.008} smoothness={2} position={[-0.27 + i * 0.135, 0.48, 0.005]} castShadow>
          <meshLambertMaterial color={color} />
        </RoundedBox>
      ))}
      {BOOK_DATA.slice(0, 4).map(({ w, color }, i) => (
        <RoundedBox key={`bot-${i}`} args={[w, 0.16, 0.10]} radius={0.008} smoothness={2} position={[-0.2 + i * 0.135, 0.30, 0.005]} castShadow>
          <meshLambertMaterial color={color} />
        </RoundedBox>
      ))}
    </group>
  )
}

function OrchestratorConsole({ tint }: { tint: string }) {
  return (
    <group>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.52, 0.58, 0.44, 6, 1]} />
        <meshLambertMaterial color={tint} />
      </mesh>
      <mesh position={[0, 0.445, 0]}>
        <cylinderGeometry args={[0.50, 0.50, 0.03, 6, 1]} />
        <meshLambertMaterial color={DESK_SHADE.orchestrator} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.20, 0.22, 0.08, 10, 1]} />
        <meshLambertMaterial color={DESK_SHADE.orchestrator} />
      </mesh>
      <mesh position={[0, 0.60, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.17, 10]} />
        <meshLambertMaterial color="#D0D0F8" emissive="#8888CC" emissiveIntensity={0.18} />
      </mesh>
      {[0, 60, 120].map((deg) => (
        <mesh key={deg} position={[0, 0.462, 0]} rotation={[0, (deg * Math.PI) / 180, 0]}>
          <boxGeometry args={[0.008, 0.008, 0.9]} />
          <meshBasicMaterial color="#AAAACC" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function ResearcherProps({ tint }: { tint: string }) {
  return (
    <>
      <Bookshelf tint={tint} />
      <PaperStack position={[0.24, 0.41, -0.05]} tint={tint} />
      <mesh position={[-0.26, 0.45, 0.0]}>
        <torusGeometry args={[0.072, 0.018, 6, 10]} />
        <meshLambertMaterial color="#7A9EC8" />
      </mesh>
      <mesh position={[-0.165, 0.38, 0.0]} rotation={[0, 0, -0.8]}>
        <cylinderGeometry args={[0.012, 0.010, 0.11, 5]} />
        <meshLambertMaterial color="#7A9EC8" />
      </mesh>
    </>
  )
}

function AnalyzerProps({ tint }: { tint: string }) {
  const deskTop: [number, number, number] = [0, 0.416, -0.08]
  return (
    <>
      <Monitor position={[-0.25 + deskTop[0], deskTop[1] + 0.16, deskTop[2] - 0.04]} screenColor="#C6EED8" />
      <Monitor position={[0.25 + deskTop[0], deskTop[1] + 0.16, deskTop[2] - 0.04]} screenColor="#C8E8FF" />
      <PaperStack position={[0.0, 0.41, 0.14]} tint={tint} />
    </>
  )
}

function WriterProps({ tint }: { tint: string }) {
  return (
    <>
      <RoundedBox args={[0.32, 0.010, 0.24]} radius={0.004} smoothness={2} position={[-0.08, 0.415, -0.06]}>
        <meshLambertMaterial color="#FEFEF8" />
      </RoundedBox>
      <RoundedBox args={[0.012, 0.012, 0.24]} radius={0.003} smoothness={2} position={[0.08, 0.417, -0.06]}>
        <meshLambertMaterial color="#E0DDD5" />
      </RoundedBox>
      <mesh position={[0.3, 0.416, 0.04]} rotation={[0, 0.4, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.008, 0.30, 5]} />
        <meshLambertMaterial color="#333" />
      </mesh>
      <mesh position={[0.3, 0.416, 0.19]} rotation={[0, 0.4, Math.PI / 2]}>
        <coneGeometry args={[0.011, 0.04, 5]} />
        <meshLambertMaterial color="#C8A040" />
      </mesh>
      <PaperStack position={[0.28, 0.414, -0.1]} tint={tint} />
    </>
  )
}

function ReviewerProps({ tint }: { tint: string }) {
  return (
    <>
      <PaperStack position={[-0.02, 0.414, -0.02]} tint={tint} />
      <mesh position={[0.28, 0.50, 0.06]}>
        <cylinderGeometry args={[0.068, 0.085, 0.09, 7]} />
        <meshLambertMaterial color="#D45050" />
      </mesh>
      <mesh position={[0.28, 0.44, 0.06]}>
        <cylinderGeometry args={[0.095, 0.095, 0.032, 7]} />
        <meshLambertMaterial color="#A83030" />
      </mesh>
      <mesh position={[0.28, 0.62, 0.06]}>
        <cylinderGeometry args={[0.022, 0.022, 0.14, 6]} />
        <meshLambertMaterial color="#6B3A2A" />
      </mesh>
      <mesh position={[0.28, 0.70, 0.06]}>
        <sphereGeometry args={[0.034, 6, 5]} />
        <meshLambertMaterial color="#6B3A2A" />
      </mesh>
    </>
  )
}

// ─────────────────────────────────────────────
// Station — desk furniture only (crew lives in Crew.tsx)
// ─────────────────────────────────────────────

interface StationProps {
  agentId: AgentId
}

export function Station({ agentId }: StationProps) {
  const tint   = STATION_TINTS[agentId]
  const shade  = DESK_SHADE[agentId]
  const isOrch = agentId === 'orchestrator'

  return (
    <group>
      {/* Desk or console */}
      {isOrch ? (
        <OrchestratorConsole tint={tint} />
      ) : (
        <Desk tint={tint} shade={shade} />
      )}

      {/* Agent-specific props */}
      {agentId === 'researcher' && <ResearcherProps tint={tint} />}
      {agentId === 'analyzer'   && <AnalyzerProps   tint={tint} />}
      {agentId === 'writer'     && <WriterProps      tint={tint} />}
      {agentId === 'reviewer'   && <ReviewerProps    tint={tint} />}
    </group>
  )
}
