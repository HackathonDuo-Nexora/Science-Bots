// ============================================================
// LabDecor — the "real world" storytelling props around the lab:
//   • a big woven rug under the orchestrator
//   • potted plants that sway in the breeze
//   • an office water cooler with rising bubbles
//   • a print corner whose paper tray fills up as sources arrive
//   • a whiteboard that gains sticky notes as progress grows
//   • a wall clock showing the real local time
//   • a lazy paper plane circling the lab + drifting dust motes
// ============================================================

import { useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, Line, RoundedBox } from '@react-three/drei'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Quaternion,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { PLATFORM_Y } from './labConstants'

// ─────────────────────────────────────────────
// Woven rug under the orchestrator
// ─────────────────────────────────────────────

function LabRug() {
  return (
    <group position={[0, PLATFORM_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.86, 1]}>
      <mesh receiveShadow>
        <circleGeometry args={[1.95, 44]} />
        <meshLambertMaterial color="#DDD4C3" />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <ringGeometry args={[1.62, 1.95, 44]} />
        <meshLambertMaterial color="#C7BBA6" />
      </mesh>
      <mesh position={[0, 0, 0.004]}>
        <circleGeometry args={[1.62, 40]} />
        <meshLambertMaterial color="#ECE4D6" />
      </mesh>
      <mesh position={[0, 0, 0.006]}>
        <ringGeometry args={[1.2, 1.34, 38]} />
        <meshLambertMaterial color="#C9B9A0" />
      </mesh>
      <mesh position={[0, 0, 0.008]}>
        <circleGeometry args={[1.2, 34]} />
        <meshLambertMaterial color="#E8DFCF" />
      </mesh>
    </group>
  )
}

// ─────────────────────────────────────────────
// Plants
// ─────────────────────────────────────────────

function Pot({ color = '#C97B55' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.14, 0.26, 12]} />
        <meshLambertMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.265, 0]} castShadow>
        <cylinderGeometry args={[0.215, 0.205, 0.055, 12]} />
        <meshLambertMaterial color="#B96A47" />
      </mesh>
      <mesh position={[0, 0.292, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.185, 12]} />
        <meshLambertMaterial color="#5A4232" />
      </mesh>
    </group>
  )
}

function StemAndLeaf({
  target,
  leafScale,
  leafRot,
  color,
}: {
  target: [number, number, number]
  leafScale: [number, number, number]
  leafRot: [number, number, number]
  color: string
}) {
  const { position, quaternion, length } = useMemo(() => {
    const dir = new Vector3(target[0], target[1], target[2])
    const len = dir.length()
    const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize())
    return {
      position: [target[0] / 2, target[1] / 2, target[2] / 2] as [number, number, number],
      quaternion: quat,
      length: len,
    }
  }, [target])

  return (
    <>
      <mesh position={position} quaternion={quaternion} castShadow>
        <cylinderGeometry args={[0.012, 0.018, length, 6]} />
        <meshLambertMaterial color="#6E8F66" />
      </mesh>
      <mesh position={target} rotation={leafRot} scale={leafScale} castShadow>
        <sphereGeometry args={[1, 8, 6]} />
        <meshLambertMaterial color={color} />
      </mesh>
    </>
  )
}

function SwayingFoliage({
  children,
  seed,
  amplitude = 0.035,
}: {
  children: ReactNode
  seed: number
  amplitude?: number
}) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    ref.current.rotation.z = Math.sin(t * 0.8 + seed) * amplitude
    ref.current.rotation.x = Math.cos(t * 0.55 + seed) * amplitude * 0.6
  })
  return (
    <group ref={ref} position={[0, 0.29, 0]}>
      {children}
    </group>
  )
}

function MonsteraPlant({ seed = 0 }: { seed?: number }) {
  return (
    <group>
      <Pot />
      <SwayingFoliage seed={seed}>
        <StemAndLeaf target={[0, 0.62, 0]} leafScale={[0.22, 0.028, 0.13]} leafRot={[0.05, 0.2, 0.15]} color="#6F9B79" />
        <StemAndLeaf target={[-0.26, 0.48, 0.05]} leafScale={[0.21, 0.026, 0.12]} leafRot={[0.1, -0.4, -0.7]} color="#82B08B" />
        <StemAndLeaf target={[0.25, 0.52, -0.04]} leafScale={[0.2, 0.026, 0.12]} leafRot={[0.0, 0.5, 0.65]} color="#6B9774" />
        <StemAndLeaf target={[-0.14, 0.36, -0.2]} leafScale={[0.19, 0.024, 0.11]} leafRot={[-0.35, -0.5, -0.45]} color="#7BA984" />
        <StemAndLeaf target={[0.16, 0.38, 0.19]} leafScale={[0.19, 0.024, 0.11]} leafRot={[0.45, 0.5, 0.5]} color="#8AB893" />
        <StemAndLeaf target={[0.03, 0.3, 0.24]} leafScale={[0.16, 0.022, 0.1]} leafRot={[0.65, 0.1, 0.1]} color="#75A27D" />
      </SwayingFoliage>
    </group>
  )
}

function SnakePlant({ seed = 1 }: { seed?: number }) {
  const blades: Array<{ target: [number, number, number]; rot: [number, number, number]; color: string }> = [
    { target: [0, 0.66, 0], rot: [0.05, 0.2, 0.05], color: '#6D8E6A' },
    { target: [-0.14, 0.52, 0.04], rot: [0.1, 0.4, -0.3], color: '#7FA07B' },
    { target: [0.15, 0.56, -0.03], rot: [-0.05, -0.4, 0.3], color: '#648560' },
    { target: [-0.06, 0.46, -0.15], rot: [-0.3, 0.2, -0.12], color: '#86A882' },
    { target: [0.08, 0.44, 0.16], rot: [0.32, -0.2, 0.16], color: '#759672' },
  ]
  return (
    <group>
      <Pot color="#D9C7AC" />
      <SwayingFoliage seed={seed} amplitude={0.028}>
        {blades.map((b, i) => (
          <mesh
            key={i}
            position={[b.target[0], b.target[1] / 2, b.target[2]]}
            rotation={b.rot}
            castShadow
          >
            <coneGeometry args={[0.06, b.target[1], 5]} />
            <meshLambertMaterial color={b.color} />
          </mesh>
        ))}
      </SwayingFoliage>
    </group>
  )
}

function BushPlant({ seed = 2 }: { seed?: number }) {
  const puffs: Array<{ pos: [number, number, number]; s: number; color: string }> = [
    { pos: [0, 0.36, 0], s: 0.18, color: '#79A583' },
    { pos: [-0.16, 0.28, 0.05], s: 0.14, color: '#8BB893' },
    { pos: [0.15, 0.3, -0.05], s: 0.15, color: '#6E9A78' },
    { pos: [0.03, 0.25, 0.15], s: 0.13, color: '#83B08C' },
    { pos: [-0.07, 0.43, -0.07], s: 0.12, color: '#94C09B' },
  ]
  return (
    <group>
      <Pot color="#C98F6A" />
      <SwayingFoliage seed={seed} amplitude={0.03}>
        {puffs.map((p, i) => (
          <mesh key={i} position={p.pos} scale={[p.s, p.s * 0.9, p.s]} castShadow>
            <sphereGeometry args={[1, 7, 6]} />
            <meshLambertMaterial color={p.color} />
          </mesh>
        ))}
      </SwayingFoliage>
    </group>
  )
}

// ─────────────────────────────────────────────
// Water cooler
// ─────────────────────────────────────────────

function WaterCooler() {
  const bubbleA = useRef<Mesh>(null)
  const bubbleB = useRef<Mesh>(null)
  const bubbleC = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const items: Array<{ ref: RefObject<Mesh | null>; offset: number }> = [
      { ref: bubbleA, offset: 0 },
      { ref: bubbleB, offset: 0.37 },
      { ref: bubbleC, offset: 0.71 },
    ]
    for (const { ref, offset } of items) {
      if (!ref.current) continue
      const p = (t * 0.24 + offset) % 1
      ref.current.position.y = 0.84 + p * 0.26
      ref.current.position.x = Math.sin((t + offset * 3) * 2.2) * 0.04
      const mat = ref.current.material as MeshBasicMaterial
      mat.opacity = (1 - p) * 0.65
    }
  })

  return (
    <group position={[0.0, PLATFORM_Y, 4.7]}>
      {/* Cabinet */}
      <RoundedBox args={[0.46, 0.62, 0.44]} radius={0.05} smoothness={3} position={[0, 0.32, 0]} castShadow receiveShadow>
        <meshLambertMaterial color="#ECE9E2" />
      </RoundedBox>
      {/* Top collar */}
      <mesh position={[0, 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.19, 0.06, 14]} />
        <meshLambertMaterial color="#D8D4CC" />
      </mesh>
      {/* Inverted water bottle */}
      <mesh position={[0, 0.82, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.085, 0.12, 12]} />
        <meshLambertMaterial color="#B7DCEF" transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, 1.08, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.42, 16]} />
        <meshLambertMaterial color="#B7DCEF" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.132, 0.14, 0.24, 16]} />
        <meshLambertMaterial color="#8FC9E6" transparent opacity={0.65} />
      </mesh>
      <mesh position={[0, 1.295, 0]} castShadow>
        <sphereGeometry args={[0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshLambertMaterial color="#B7DCEF" transparent opacity={0.55} />
      </mesh>
      {/* Bubbles */}
      <mesh ref={bubbleA} position={[0, 0.9, 0.04]}>
        <sphereGeometry args={[0.022, 6, 5]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.5} />
      </mesh>
      <mesh ref={bubbleB} position={[0.05, 0.95, 0.02]}>
        <sphereGeometry args={[0.017, 6, 5]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.5} />
      </mesh>
      <mesh ref={bubbleC} position={[-0.04, 1.0, 0.03]}>
        <sphereGeometry args={[0.02, 6, 5]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.5} />
      </mesh>
      {/* Front panel + taps */}
      <RoundedBox args={[0.34, 0.17, 0.035]} radius={0.015} smoothness={2} position={[0, 0.49, 0.225]}>
        <meshLambertMaterial color="#DAD6CE" />
      </RoundedBox>
      {[
        { x: -0.075, color: '#4A90D9' },
        { x: 0.075, color: '#D95C4A' },
      ].map((tap) => (
        <group key={tap.x} position={[tap.x, 0.52, 0.255]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.07, 8]} />
            <meshLambertMaterial color="#7C838C" />
          </mesh>
          <mesh position={[0, 0.035, 0.02]} castShadow>
            <RoundedBox args={[0.045, 0.03, 0.05]} radius={0.01} smoothness={2}>
              <meshLambertMaterial color={tap.color} />
            </RoundedBox>
          </mesh>
        </group>
      ))}
      {/* Drip tray */}
      <RoundedBox args={[0.32, 0.035, 0.14]} radius={0.012} smoothness={2} position={[0, 0.36, 0.275]} castShadow>
        <meshLambertMaterial color="#B9B4AA" />
      </RoundedBox>
      {/* Cup stack on the side */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0.275, 0.2 + i * 0.035, 0.05]}>
          <cylinderGeometry args={[0.04, 0.032, 0.06, 8]} />
          <meshLambertMaterial color="#F7F4EC" />
        </mesh>
      ))}
    </group>
  )
}

// ─────────────────────────────────────────────
// Print corner — paper tray fills up with retrieved sources
// ─────────────────────────────────────────────

function PrintCorner() {
  const sourceCount = useScienceBotsStore((s) => s.sources.length)
  const sheets = Math.min(9, Math.max(1, sourceCount))

  return (
    <group position={[-4.52, PLATFORM_Y, 0.0]}>
      {/* Side table */}
      <RoundedBox args={[0.72, 0.055, 0.98]} radius={0.025} smoothness={3} position={[0, 0.52, 0]} castShadow receiveShadow>
        <meshLambertMaterial color="#D9BC92" />
      </RoundedBox>
      {[[-0.28, -0.4], [0.28, -0.4], [-0.28, 0.4], [0.28, 0.4]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.25, z]} castShadow>
          <cylinderGeometry args={[0.028, 0.032, 0.5, 7]} />
          <meshLambertMaterial color="#9B7450" />
        </mesh>
      ))}
      <RoundedBox args={[0.62, 0.03, 0.86]} radius={0.015} smoothness={2} position={[0, 0.17, 0]} receiveShadow>
        <meshLambertMaterial color="#B58F66" />
      </RoundedBox>

      {/* Printer (front faces +x toward the lab) */}
      <group position={[0.02, 0.548, -0.06]}>
        <RoundedBox args={[0.44, 0.24, 0.42]} radius={0.035} smoothness={3} position={[0, 0.12, 0]} castShadow>
          <meshLambertMaterial color="#E4E0D8" />
        </RoundedBox>
        <RoundedBox args={[0.36, 0.03, 0.34]} radius={0.01} smoothness={2} position={[0, 0.25, 0]}>
          <meshLambertMaterial color="#3E4249" />
        </RoundedBox>
        {/* Paper feed slot */}
        <RoundedBox args={[0.02, 0.055, 0.28]} radius={0.008} smoothness={2} position={[0.222, 0.13, 0]}>
          <meshLambertMaterial color="#33363C" />
        </RoundedBox>
        {/* Control lights */}
        <mesh position={[0.226, 0.2, -0.11]}>
          <sphereGeometry args={[0.016, 6, 5]} />
          <meshBasicMaterial color="#4ADE80" />
        </mesh>
        <mesh position={[0.226, 0.2, -0.06]}>
          <sphereGeometry args={[0.012, 6, 5]} />
          <meshBasicMaterial color="#FBBF24" />
        </mesh>
        {/* Output tray */}
        <RoundedBox args={[0.24, 0.025, 0.3]} radius={0.01} smoothness={2} position={[0.3, 0.045, 0]} castShadow>
          <meshLambertMaterial color="#6B7078" />
        </RoundedBox>
        {/* Printed sheets — one per retrieved source */}
        {Array.from({ length: sheets }).map((_, i) => (
          <group key={i} position={[0.3 + (i % 2 === 0 ? 0.004 : -0.004), 0.064 + i * 0.0115, (i % 3 === 0 ? 0.005 : -0.004)]}>
            <RoundedBox args={[0.21, 0.009, 0.27]} radius={0.003} smoothness={1}>
              <meshLambertMaterial color={i === sheets - 1 ? '#FFFFFF' : '#F5F2EA'} />
            </RoundedBox>
            {i === sheets - 1 && (
              <>
                <RoundedBox args={[0.15, 0.002, 0.024]} radius={0.001} smoothness={1} position={[0, 0.0055, -0.09]}>
                  <meshLambertMaterial color="#7C97C9" />
                </RoundedBox>
                <RoundedBox args={[0.16, 0.002, 0.012]} radius={0.001} smoothness={1} position={[-0.005, 0.0055, -0.02]}>
                  <meshLambertMaterial color="#C9C4B8" />
                </RoundedBox>
                <RoundedBox args={[0.13, 0.002, 0.012]} radius={0.001} smoothness={1} position={[0.008, 0.0055, 0.02]}>
                  <meshLambertMaterial color="#C9C4B8" />
                </RoundedBox>
              </>
            )}
          </group>
        ))}
      </group>

      {/* Waste bin with crumpled drafts */}
      <group position={[0.46, 0, 0.62]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.12, 0.32, 12, 1, true]} />
          <meshLambertMaterial color="#A7B3AC" side={DoubleSide} />
        </mesh>
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.03, 12]} />
          <meshLambertMaterial color="#8E9B94" />
        </mesh>
        <mesh position={[-0.03, 0.31, 0.02]} castShadow>
          <sphereGeometry args={[0.065, 6, 5]} />
          <meshLambertMaterial color="#F5F2EA" />
        </mesh>
        <mesh position={[0.05, 0.33, -0.03]} castShadow>
          <sphereGeometry args={[0.05, 6, 5]} />
          <meshLambertMaterial color="#FBF9F4" />
        </mesh>
      </group>
    </group>
  )
}

// ─────────────────────────────────────────────
// Whiteboard — grows sticky notes as the mission progresses
// ─────────────────────────────────────────────

const STICKY_NOTES: Array<{
  x: number; y: number; rot: number; color: string; at: number; seed: number
}> = [
  { x: -0.68, y: 0.4, rot: -0.07, color: '#FFE59A', at: 0, seed: 0.4 },
  { x: -0.68, y: 0.19, rot: 0.05, color: '#F7B7C8', at: 0, seed: 1.7 },
  { x: 0.68, y: 0.4, rot: 0.05, color: '#BFE3FF', at: 0, seed: 2.6 },
  { x: 0.68, y: 0.19, rot: -0.07, color: '#C8ECC8', at: 22, seed: 3.5 },
  { x: 0.68, y: -0.02, rot: 0.04, color: '#FFD2A8', at: 50, seed: 4.4 },
  { x: 0.68, y: -0.23, rot: -0.05, color: '#E6D4FF', at: 75, seed: 5.2 },
]

function StickyNote({
  x,
  y,
  rot,
  color,
  seed,
}: {
  x: number
  y: number
  rot: number
  color: string
  seed: number
}) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.rotation.z = rot + Math.sin(clock.elapsedTime * 1.4 + seed) * 0.025
  })
  return (
    <group ref={ref} position={[x, y, 0]} rotation={[0, 0, rot]}>
      <RoundedBox args={[0.17, 0.17, 0.008]} radius={0.008} smoothness={2} castShadow>
        <meshLambertMaterial color={color} />
      </RoundedBox>
      <mesh position={[0, 0.03, 0.006]}>
        <boxGeometry args={[0.095, 0.012, 0.003]} />
        <meshLambertMaterial color="#6F6657" />
      </mesh>
      <mesh position={[-0.01, 0.0, 0.006]}>
        <boxGeometry args={[0.115, 0.01, 0.003]} />
        <meshLambertMaterial color="#8C8272" />
      </mesh>
      <mesh position={[0.01, -0.03, 0.006]}>
        <boxGeometry args={[0.075, 0.01, 0.003]} />
        <meshLambertMaterial color="#8C8272" />
      </mesh>
    </group>
  )
}

function Whiteboard() {
  const progress = useScienceBotsStore((s) => s.progress)
  const topic = useScienceBotsStore((s) => s.topic)
  const phase = useScienceBotsStore((s) => s.phase)
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)
  const visibleNotes = STICKY_NOTES.filter((n) => progress >= n.at)

  return (
    <group position={[-0.12, PLATFORM_Y, -4.48]} rotation={[0, 0.36, 0]}>
      {/* A-frame legs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.78, 0.42, 0.07]} rotation={[-0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.028, 0.032, 1.02, 7]} />
            <meshLambertMaterial color="#A89F90" />
          </mesh>
          <mesh position={[side * 0.78, 0.42, -0.09]} rotation={[0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.028, 0.032, 1.02, 7]} />
            <meshLambertMaterial color="#A89F90" />
          </mesh>
          {[-0.12, 0.1].map((z, i) => (
            <mesh key={i} position={[side * 0.78, 0.045, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, 0.045, 10]} />
              <meshLambertMaterial color="#3E4249" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Frame + writing surface */}
      <RoundedBox args={[2.18, 1.28, 0.075]} radius={0.04} smoothness={3} position={[0, 1.18, 0]} castShadow>
        <meshLambertMaterial color="#B9A98F" />
      </RoundedBox>
      <RoundedBox args={[2.04, 1.14, 0.025]} radius={0.02} smoothness={2} position={[0, 1.18, 0.04]}>
        <meshLambertMaterial color="#FBFAF6" />
      </RoundedBox>

      {/* Pen tray + markers + eraser */}
      <RoundedBox args={[1.4, 0.045, 0.12]} radius={0.015} smoothness={2} position={[0, 0.53, 0.09]} castShadow>
        <meshLambertMaterial color="#A89F90" />
      </RoundedBox>
      {[
        { x: -0.34, color: '#D95C4A' },
        { x: -0.14, color: '#2F5BFF' },
        { x: 0.06, color: '#22A06B' },
      ].map((m) => (
        <mesh key={m.x} position={[m.x, 0.56, 0.1]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.16, 7]} />
          <meshLambertMaterial color={m.color} />
        </mesh>
      ))}
      <RoundedBox args={[0.17, 0.04, 0.075]} radius={0.012} smoothness={2} position={[0.36, 0.56, 0.1]}>
        <meshLambertMaterial color="#5C6670" />
      </RoundedBox>

      {/* Drawn content (local board coordinates; board centre y=1.18) */}
      <group position={[0, 1.18, 0.058]}>
        {/* Mini line chart */}
        <Line
          points={[
            [-0.85, -0.44, 0],
            [-0.85, -0.04, 0],
            [-0.28, -0.04, 0],
          ]}
          color="#5B6472"
          lineWidth={1.4}
        />
        <Line
          points={[
            [-0.83, -0.32, 0],
            [-0.72, -0.14, 0],
            [-0.61, -0.22, 0],
            [-0.5, -0.08, 0],
            [-0.39, -0.13, 0],
            [-0.29, -0.05, 0],
          ]}
          color="#2F5BFF"
          lineWidth={2.2}
        />
        {[
          [-0.83, -0.32],
          [-0.61, -0.22],
          [-0.39, -0.13],
          [-0.29, -0.05],
        ].map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0.004]}>
            <sphereGeometry args={[0.018, 6, 5]} />
            <meshBasicMaterial color="#2F5BFF" />
          </mesh>
        ))}

        {/* Little three-node idea diagram */}
        <Line points={[[-0.06, 0.0, 0], [0.2, 0.09, 0]]} color="#6B7280" lineWidth={1.2} />
        <Line points={[[-0.06, 0.0, 0], [0.12, -0.16, 0]]} color="#6B7280" lineWidth={1.2} />
        <Line points={[[0.2, 0.09, 0], [0.12, -0.16, 0]]} color="#6B7280" lineWidth={1.2} />
        <mesh position={[-0.06, 0.0, 0.004]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <meshLambertMaterial color="#FFD2A8" />
        </mesh>
        <mesh position={[0.2, 0.09, 0.004]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshLambertMaterial color="#BFE3FF" />
        </mesh>
        <mesh position={[0.12, -0.16, 0.004]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshLambertMaterial color="#C8ECC8" />
        </mesh>

        {/* Sticky notes appear with mission progress */}
        {visibleNotes.map((n) => (
          <StickyNote key={n.color} x={n.x} y={n.y} rot={n.rot} color={n.color} seed={n.seed} />
        ))}
      </group>

      {/* Live topic pinned to the board — a tiny story detail */}
      {topic && phase !== 'start' && !showPaperViewer && (
        <Html
          position={[0.02, 1.69, 0.08]}
          center
          zIndexRange={[7, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="whiteboard-topic" title={topic}>
            {topic.length > 58 ? `${topic.slice(0, 58)}…` : topic}
          </div>
        </Html>
      )}
    </group>
  )
}

// ─────────────────────────────────────────────
// Real-time wall clock
// ─────────────────────────────────────────────

function WallClock() {
  const hourRef = useRef<Group>(null)
  const minuteRef = useRef<Group>(null)
  const secondRef = useRef<Group>(null)

  useFrame(() => {
    const now = new Date()
    const sec = now.getSeconds() + now.getMilliseconds() / 1000
    const min = now.getMinutes() + sec / 60
    const hour = (now.getHours() % 12) + min / 60
    if (secondRef.current) secondRef.current.rotation.z = -(sec / 60) * Math.PI * 2
    if (minuteRef.current) minuteRef.current.rotation.z = -(min / 60) * Math.PI * 2
    if (hourRef.current) hourRef.current.rotation.z = -(hour / 12) * Math.PI * 2
  })

  const ticks = Array.from({ length: 12 }).map((_, i) => {
    const a = (i * Math.PI) / 6
    return {
      x: Math.sin(a) * 0.245,
      y: Math.cos(a) * 0.245,
      rot: -a,
      big: i % 3 === 0,
    }
  })

  return (
    <group position={[1.86, PLATFORM_Y, -4.42]} rotation={[0, 0.35, 0]}>
      {/* Base + post */}
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.26, 0.06, 14]} />
        <meshLambertMaterial color="#8B5E3C" />
      </mesh>
      <mesh position={[0, 0.82, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 1.56, 8]} />
        <meshLambertMaterial color="#9B7450" />
      </mesh>

      {/* Clock body (faces +z, turned slightly toward camera) */}
      <group position={[0, 1.66, 0.02]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.08, 24]} />
          <meshLambertMaterial color="#8B5E3C" />
        </mesh>
        <mesh position={[0, 0, 0.046]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.29, 24]} />
          <meshLambertMaterial color="#FFFDF6" />
        </mesh>
        {/* Tick marks */}
        {ticks.map((tick, i) => (
          <mesh key={i} position={[tick.x, tick.y, 0.052]} rotation={[0, 0, tick.rot]}>
            <boxGeometry args={[tick.big ? 0.026 : 0.018, tick.big ? 0.058 : 0.038, 0.008]} />
            <meshLambertMaterial color={tick.big ? '#3B3F46' : '#8A8F99'} />
          </mesh>
        ))}
        {/* Hour hand */}
        <group ref={hourRef} position={[0, 0, 0.06]}>
          <mesh position={[0, 0.075, 0]}>
            <boxGeometry args={[0.034, 0.17, 0.01]} />
            <meshLambertMaterial color="#2B2B33" />
          </mesh>
        </group>
        {/* Minute hand */}
        <group ref={minuteRef} position={[0, 0, 0.066]}>
          <mesh position={[0, 0.105, 0]}>
            <boxGeometry args={[0.026, 0.24, 0.01]} />
            <meshLambertMaterial color="#2B2B33" />
          </mesh>
        </group>
        {/* Second hand */}
        <group ref={secondRef} position={[0, 0, 0.072]}>
          <mesh position={[0, 0.115, 0]}>
            <boxGeometry args={[0.012, 0.27, 0.008]} />
            <meshLambertMaterial color="#D95C4A" />
          </mesh>
        </group>
        {/* Centre pin */}
        <mesh position={[0, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.025, 10]} />
          <meshLambertMaterial color="#C9A227" />
        </mesh>
      </group>
    </group>
  )
}

// ─────────────────────────────────────────────
// Paper plane + dust motes
// ─────────────────────────────────────────────

function PaperPlane() {
  const ref = useRef<Group>(null)

  const geometry = useMemo(() => {
    // Build a tiny folded-paper dart from three triangles
    const positions = new Float32Array([
      // Left wing
      0, 0, 0.3,   -0.18, 0, -0.18,   0, 0.015, -0.1,
      // Right wing
      0, 0, 0.3,   0, 0.015, -0.1,    0.18, 0, -0.18,
      // Keel
      0, 0, 0.3,   0, -0.075, -0.15,  0, 0.015, -0.1,
    ])
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(positions, 3))
    geo.computeVertexNormals()
    return geo
  }, [])

  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    const a = t * 0.24 + 0.7
    const x = Math.cos(a) * 4.15
    const z = Math.sin(a) * 3.2
    const y = 2.75 + Math.sin(t * 0.45) * 0.22 + Math.sin(a * 2) * 0.08
    ref.current.position.set(x, y, z)
    ref.current.rotation.set(
      Math.sin(t * 0.6) * 0.06,
      -a,
      0.24 + Math.sin(t * 1.1) * 0.07,
    )
  })

  return (
    <group ref={ref} position={[4, 2.8, 0]}>
      <mesh geometry={geometry} castShadow>
        <meshLambertMaterial color="#FFFFFF" side={DoubleSide} />
      </mesh>
    </group>
  )
}

const MOTE_POSITIONS: Array<[number, number, number]> = Array.from({ length: 14 }).map((_, i) => {
  const a = i * 2.4
  const r = 1.5 + (i % 5) * 0.75
  return [Math.cos(a) * r, 1.0 + ((i * 37) % 10) / 10 * 1.7, Math.sin(a) * r * 0.8]
})

function DustMotes() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    ref.current.rotation.y = t * 0.03
    ref.current.position.y = Math.sin(t * 0.45) * 0.08
  })
  return (
    <group ref={ref}>
      {MOTE_POSITIONS.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.022, 5, 4]} />
          <meshBasicMaterial color="#F2DFC2" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// ─────────────────────────────────────────────
// LabDecor — all props together
// ─────────────────────────────────────────────

export function LabDecor() {
  return (
    <group>
      <LabRug />
      {/* Position plants via wrapper groups */}
      <group position={[-4.55, PLATFORM_Y, -4.45]} scale={1.05}>
        <MonsteraPlant seed={0.4} />
      </group>
      <group position={[4.62, PLATFORM_Y, 4.5]} scale={1.0}>
        <MonsteraPlant seed={1.9} />
      </group>
      <group position={[-4.55, PLATFORM_Y, 4.45]} scale={0.95}>
        <SnakePlant seed={2.7} />
      </group>
      <group position={[4.68, PLATFORM_Y, -4.55]} scale={0.95}>
        <SnakePlant seed={3.4} />
      </group>
      <group position={[-0.55, PLATFORM_Y, 4.6]} scale={0.85}>
        <BushPlant seed={4.1} />
      </group>

      <WaterCooler />
      <PrintCorner />
      <Whiteboard />
      <WallClock />
      <PaperPlane />
      <DustMotes />
    </group>
  )
}
