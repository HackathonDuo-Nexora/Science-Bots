// ============================================================
// Cafe — "The Chai Corner"
// A cozy break bar on the right edge of the lab platform:
//   • wood bar with espresso/tea machine, kettle, mugs & cookies
//   • five stools (one per agent, tinted to match their station)
//   • string lights, a handmade sign and rising steam
//   • Mochi the lab cat napping on a cushion
// Click the counter (or the bell) for a little "Order up! ☕"
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, Line, RoundedBox } from '@react-three/drei'
import type { Group, Mesh, MeshBasicMaterial } from 'three'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { AGENT_IDS } from '@/types'
import {
  CAFE_BAR_POSITION,
  CAFE_SIGN_POSITION,
  CAFE_STOOL_X,
  CAFE_STOOL_Z,
  PLATFORM_Y,
  STATION_TINTS,
} from './labConstants'

// ─────────────────────────────────────────────
// Floating steam puffs
// ─────────────────────────────────────────────

function SteamPuff({
  position,
  count = 3,
  spread = 0.05,
  rise = 0.34,
  scale = 1,
}: {
  position: [number, number, number]
  count?: number
  spread?: number
  rise?: number
  scale?: number
}) {
  const refs = useRef<Array<Mesh | null>>([])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < count; i++) {
      const m = refs.current[i]
      if (!m) continue
      const p = (t * 0.3 + i / count) % 1
      m.position.set(
        position[0] + Math.sin((t * 1.4 + i * 1.7) * 2) * spread,
        position[1] + p * rise,
        position[2] + Math.cos((t * 1.1 + i) * 1.7) * spread * 0.6,
      )
      const mat = m.material as MeshBasicMaterial
      mat.opacity = (1 - p) * 0.42 * scale
      m.scale.setScalar((0.55 + p * 0.9) * scale)
    }
  })

  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => { refs.current[i] = el }}
          position={position}
        >
          <sphereGeometry args={[0.045, 6, 5]} />
          <meshBasicMaterial color="#FFFDF8" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// ─────────────────────────────────────────────
// Little service bell that hops when clicked
// ─────────────────────────────────────────────

function ServiceBell({
  pulse,
  position,
}: {
  pulse: number
  position: [number, number, number]
}) {
  const group = useRef<Group>(null)
  const started = useRef(0)

  useEffect(() => {
    if (pulse > 0) started.current = performance.now()
  }, [pulse])

  useFrame(() => {
    if (!group.current) return
    const elapsed = performance.now() - started.current
    const ringing = started.current > 0 && elapsed < 900
    const t = ringing ? elapsed / 900 : 0
    group.current.position.y = position[1] + (ringing ? Math.abs(Math.sin(t * Math.PI * 3)) * 0.085 * (1 - t) : 0)
    group.current.rotation.z = ringing ? Math.sin(t * Math.PI * 9) * 0.2 * (1 - t) : 0
  })

  return (
    <group ref={group} position={position}>
      <mesh position={[0, 0.015, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.088, 0.03, 16]} />
        <meshLambertMaterial color="#3B3F46" />
      </mesh>
      <mesh position={[0, 0.07, 0]} castShadow>
        <sphereGeometry args={[0.062, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshLambertMaterial color="#E7BA52" emissive="#8A6412" emissiveIntensity={0.18} />
      </mesh>
      <mesh position={[0, 0.118, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.038, 6]} />
        <meshLambertMaterial color="#3B3F46" />
      </mesh>
    </group>
  )
}

// ─────────────────────────────────────────────
// Stool — one per agent
// ─────────────────────────────────────────────

function Stool({
  position,
  cushion,
}: {
  position: [number, number, number]
  cushion: string
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.015, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.155, 0.175, 0.03, 16]} />
        <meshLambertMaterial color="#5C4636" />
      </mesh>
      <mesh position={[0, 0.135, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.036, 0.22, 8]} />
        <meshLambertMaterial color="#B58A55" />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.108, 0.012, 6, 18]} />
        <meshLambertMaterial color="#C9A227" />
      </mesh>
      <mesh position={[0, 0.258, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.168, 0.155, 0.055, 16]} />
        <meshLambertMaterial color={cushion} />
      </mesh>
      <mesh position={[0, 0.286, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.132, 0.155, 18]} />
        <meshLambertMaterial color="#F7EBDD" />
      </mesh>
    </group>
  )
}

// ─────────────────────────────────────────────
// String lights strung between two posts
// ─────────────────────────────────────────────

function StringLights() {
  const anchorZ = 1.96
  const anchorY = 1.42
  const sag = 0.62
  const wireX = 4.32

  const wirePoints: Array<[number, number, number]> = []
  for (let i = 0; i <= 16; i++) {
    const z = -anchorZ + (i / 16) * anchorZ * 2
    const y = anchorY - sag * (1 - (z / anchorZ) ** 2)
    wirePoints.push([wireX, y, z])
  }

  const bulbs: Array<[number, number, number]> = []
  for (let i = 0; i < 11; i++) {
    const z = -anchorZ + 0.18 + (i / 10) * (anchorZ * 2 - 0.36)
    const y = anchorY - sag * (1 - (z / anchorZ) ** 2)
    bulbs.push([wireX, y - 0.055, z])
  }

  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[wireX, 0, side * anchorZ]}>
          <RoundedBox args={[0.062, 1.46, 0.062]} radius={0.018} smoothness={2} position={[0, 0.73, 0]} castShadow>
            <meshLambertMaterial color="#8B5E3C" />
          </RoundedBox>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.12, 0.06, 10]} />
            <meshLambertMaterial color="#6B4A34" />
          </mesh>
          <mesh position={[0, 1.5, 0]} castShadow>
            <sphereGeometry args={[0.055, 8, 6]} />
            <meshLambertMaterial color="#D9B25A" />
          </mesh>
        </group>
      ))}

      <Line points={wirePoints} color="#6B4A34" lineWidth={1.4} transparent opacity={0.75} />

      {bulbs.map((pos, i) => (
        <group key={i} position={pos}>
          {/* Bulb cap */}
          <mesh position={[0, 0.032, 0]}>
            <cylinderGeometry args={[0.018, 0.022, 0.04, 6]} />
            <meshLambertMaterial color="#6B4A34" />
          </mesh>
          {/* Warm bulb */}
          <mesh>
            <sphereGeometry args={[0.034, 8, 6]} />
            <meshBasicMaterial color="#FFE39B" />
          </mesh>
          {/* Soft halo */}
          <mesh>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshBasicMaterial color="#FFD889" transparent opacity={0.14} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ─────────────────────────────────────────────
// Mochi the lab cat
// ─────────────────────────────────────────────

function LabCat({ position }: { position: [number, number, number] }) {
  const body = useRef<Group>(null)
  const tail = useRef<Group>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (body.current) {
      body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.035
      body.current.position.y = 0.158 + Math.sin(t * 1.6) * 0.006
    }
    if (tail.current) {
      tail.current.rotation.y = Math.sin(t * 1.25) * 0.45 + 0.15
    }
  })

  return (
    <group position={position}>
      {/* Cushion */}
      <RoundedBox args={[0.58, 0.06, 0.68]} radius={0.05} smoothness={3} position={[0, 0.03, 0]} castShadow receiveShadow>
        <meshLambertMaterial color="#C97B55" />
      </RoundedBox>
      <RoundedBox args={[0.46, 0.025, 0.56]} radius={0.03} smoothness={2} position={[0, 0.065, 0]}>
        <meshLambertMaterial color="#E3C7A6" />
      </RoundedBox>

      <group ref={body} position={[0, 0.158, 0]}>
        {/* Body */}
        <mesh scale={[0.23, 0.135, 0.34]} castShadow>
          <sphereGeometry args={[1, 12, 8]} />
          <meshLambertMaterial color="#E8A45C" />
        </mesh>
        {/* Cream belly */}
        <mesh position={[0, -0.055, 0.02]} scale={[0.16, 0.06, 0.23]}>
          <sphereGeometry args={[1, 10, 6]} />
          <meshLambertMaterial color="#F8E6C9" />
        </mesh>
        {/* Tabby stripes */}
        {[-0.16, -0.04, 0.08].map((z) => (
          <mesh key={z} position={[0, 0.118, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.115, 0.024, 1]}>
            <sphereGeometry args={[1, 8, 5]} />
            <meshLambertMaterial color="#C97B45" />
          </mesh>
        ))}

        {/* Head */}
        <group position={[0, 0.06, 0.3]}>
          <mesh castShadow>
            <sphereGeometry args={[0.115, 10, 8]} />
            <meshLambertMaterial color="#E8A45C" />
          </mesh>
          {[-0.07, 0.07].map((x) => (
            <mesh key={x} position={[x, 0.105, -0.005]} rotation={[0, 0, x > 0 ? -0.22 : 0.22]}>
              <coneGeometry args={[0.045, 0.09, 4]} />
              <meshLambertMaterial color="#E8A45C" />
            </mesh>
          ))}
          <mesh position={[0, -0.025, 0.095]} scale={[1, 0.75, 0.6]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <meshLambertMaterial color="#F8E6C9" />
          </mesh>
          {[-0.045, 0.045].map((x) => (
            <mesh key={x} position={[x, 0.025, 0.102]} rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.018, 0.006, 4, 6, Math.PI]} />
              <meshLambertMaterial color="#4A3A2E" />
            </mesh>
          ))}
          <mesh position={[0, -0.008, 0.137]}>
            <sphereGeometry args={[0.016, 6, 5]} />
            <meshLambertMaterial color="#C97B7B" />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.12, -0.032, 0.1]} rotation={[0, 0, side * 0.18]}>
              <boxGeometry args={[0.12, 0.006, 0.006]} />
              <meshLambertMaterial color="#F3E8D8" />
            </mesh>
          ))}
        </group>

        {/* Front paws */}
        <mesh position={[-0.1, -0.04, 0.25]} castShadow>
          <sphereGeometry args={[0.055, 8, 6]} />
          <meshLambertMaterial color="#F8E6C9" />
        </mesh>
        <mesh position={[0.1, -0.04, 0.25]} castShadow>
          <sphereGeometry args={[0.055, 8, 6]} />
          <meshLambertMaterial color="#F8E6C9" />
        </mesh>

        {/* Tail */}
        <group ref={tail} position={[0, 0.02, -0.32]}>
          <mesh position={[0.02, 0.03, -0.14]} rotation={[0.5, 0.4, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.028, 0.34, 6]} />
            <meshLambertMaterial color="#E8A45C" />
          </mesh>
          <mesh position={[0.09, 0.11, -0.27]}>
            <sphereGeometry args={[0.045, 7, 6]} />
            <meshLambertMaterial color="#F8E6C9" />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// ─────────────────────────────────────────────
// Café
// ─────────────────────────────────────────────

export function Cafe() {
  const showPaperViewer = useScienceBotsStore((s) => s.showPaperViewer)
  const [hovered, setHovered] = useState(false)
  const [orderPulse, setOrderPulse] = useState(0)
  const [orderBubble, setOrderBubble] = useState<string | null>(null)
  const orderTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!hovered) return
    document.body.style.cursor = 'pointer'
    return () => { document.body.style.cursor = '' }
  }, [hovered])

  useEffect(() => () => {
    if (orderTimer.current) clearTimeout(orderTimer.current)
  }, [])

  const handleOrder = () => {
    setOrderPulse((n) => n + 1)
    setOrderBubble('Order up! ☕')
    if (orderTimer.current) clearTimeout(orderTimer.current)
    orderTimer.current = setTimeout(() => setOrderBubble(null), 1700)
  }

  return (
    <group position={[0, PLATFORM_Y, 0]}>
      {/* Woven café rug */}
      <group position={[4.3, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.84, 1, 1]}>
        <mesh receiveShadow>
          <circleGeometry args={[1.47, 40]} />
          <meshLambertMaterial color="#E3CDB4" />
        </mesh>
        <mesh position={[0, 0, 0.002]}>
          <ringGeometry args={[1.2, 1.47, 40]} />
          <meshLambertMaterial color="#C97B55" />
        </mesh>
        <mesh position={[0, 0, 0.004]}>
          <circleGeometry args={[1.2, 36]} />
          <meshLambertMaterial color="#F2E5D3" />
        </mesh>
        <mesh position={[0, 0, 0.006]}>
          <ringGeometry args={[0.86, 1.02, 34]} />
          <meshLambertMaterial color="#DCA77C" />
        </mesh>
        <mesh position={[0, 0, 0.008]}>
          <circleGeometry args={[0.86, 30]} />
          <meshLambertMaterial color="#EEDFCB" />
        </mesh>
      </group>

      {/* String lights + posts */}
      <StringLights />

      {/* Stools — one per agent, tinted like their station */}
      {AGENT_IDS.map((id) => (
        <Stool
          key={id}
          position={[CAFE_STOOL_X, 0, CAFE_STOOL_Z[id]]}
          cushion={STATION_TINTS[id]}
        />
      ))}

      {/* Counter — clickable for a cup of chai */}
      <group
        position={[CAFE_BAR_POSITION[0], 0, CAFE_BAR_POSITION[2]]}
        onClick={(e) => { e.stopPropagation(); handleOrder() }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true) }}
        onPointerOut={() => setHovered(false)}
      >
        {/* Toe kick */}
        <RoundedBox args={[0.46, 0.06, 3.36]} radius={0.02} smoothness={2} position={[0, 0.03, 0]} receiveShadow>
          <meshLambertMaterial color="#6B4A34" />
        </RoundedBox>

        {/* Cabinet body */}
        <RoundedBox args={[0.42, 0.34, 3.3]} radius={0.04} smoothness={3} position={[0, 0.22, 0]} castShadow receiveShadow>
          <meshLambertMaterial color="#B8774E" />
        </RoundedBox>

        {/* Cabinet front panels */}
        {[-1.1, 0, 1.1].map((z) => (
          <RoundedBox key={z} args={[0.035, 0.24, 0.94]} radius={0.015} smoothness={2} position={[-0.21, 0.21, z]}>
            <meshLambertMaterial color="#C98B60" />
          </RoundedBox>
        ))}

        {/* Counter top + trim */}
        <RoundedBox args={[0.62, 0.06, 3.52]} radius={0.03} smoothness={3} position={[0, 0.41, 0]} castShadow receiveShadow>
          <meshLambertMaterial color="#F4E4CB" />
        </RoundedBox>
        <RoundedBox args={[0.64, 0.025, 3.56]} radius={0.012} smoothness={2} position={[0, 0.372, 0]}>
          <meshLambertMaterial color="#D8B68A" />
        </RoundedBox>

        {/* Back lip */}
        <RoundedBox args={[0.06, 0.07, 3.46]} radius={0.02} smoothness={2} position={[0.27, 0.465, 0]} castShadow>
          <meshLambertMaterial color="#E3C9A4" />
        </RoundedBox>

        {/* Brass foot rail */}
        <mesh position={[-0.34, 0.115, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.016, 3.2, 8]} />
          <meshLambertMaterial color="#C9A227" />
        </mesh>

        {/* ── Espresso / chai machine ── */}
        <group position={[0.06, 0.44, -1.35]}>
          <RoundedBox args={[0.36, 0.05, 0.42]} radius={0.015} smoothness={2} position={[0, 0.025, 0]} castShadow>
            <meshLambertMaterial color="#4B4F57" />
          </RoundedBox>
          <RoundedBox args={[0.28, 0.26, 0.36]} radius={0.03} smoothness={3} position={[0.02, 0.18, 0]} castShadow>
            <meshLambertMaterial color="#EDE3D2" />
          </RoundedBox>
          <RoundedBox args={[0.3, 0.05, 0.38]} radius={0.02} smoothness={2} position={[0.02, 0.33, 0]} castShadow>
            <meshLambertMaterial color="#8C4A32" />
          </RoundedBox>
          {/* Portafilter */}
          <mesh position={[-0.13, 0.15, -0.08]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 0.1, 8]} />
            <meshLambertMaterial color="#33363C" />
          </mesh>
          <mesh position={[-0.22, 0.15, -0.08]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.016, 0.016, 0.12, 6]} />
            <meshLambertMaterial color="#2B2B33" />
          </mesh>
          {/* Little cup under the spout */}
          <mesh position={[-0.1, 0.1, 0.09]} castShadow>
            <cylinderGeometry args={[0.045, 0.038, 0.07, 10]} />
            <meshLambertMaterial color="#FFF6E6" />
          </mesh>
          {/* Red indicator light */}
          <mesh position={[-0.125, 0.27, 0.11]} rotation={[0, 0, Math.PI / 2]}>
            <sphereGeometry args={[0.02, 6, 5]} />
            <meshBasicMaterial color="#E5484D" />
          </mesh>
          {/* Steam wand */}
          <mesh position={[-0.15, 0.22, -0.14]} rotation={[0.4, 0, 0.3]}>
            <cylinderGeometry args={[0.012, 0.012, 0.19, 6]} />
            <meshLambertMaterial color="#9AA0A6" />
          </mesh>
        </group>

        {/* ── Kettle ── */}
        <group position={[0.04, 0.44, -0.68]}>
          <mesh position={[0, 0.085, 0]} castShadow>
            <cylinderGeometry args={[0.078, 0.098, 0.17, 12]} />
            <meshLambertMaterial color="#C97B4B" />
          </mesh>
          <mesh position={[0, 0.175, 0]}>
            <cylinderGeometry args={[0.068, 0.078, 0.02, 12]} />
            <meshLambertMaterial color="#E8B58A" />
          </mesh>
          <mesh position={[0, 0.205, 0]} castShadow>
            <sphereGeometry args={[0.026, 8, 6]} />
            <meshLambertMaterial color="#4A3A2E" />
          </mesh>
          <mesh position={[-0.12, 0.115, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <coneGeometry args={[0.04, 0.14, 8]} />
            <meshLambertMaterial color="#C97B4B" />
          </mesh>
          <mesh position={[0.105, 0.1, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.07, 0.015, 6, 14, Math.PI]} />
            <meshLambertMaterial color="#4A3A2E" />
          </mesh>
        </group>

        {/* ── Stack of mugs ── */}
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0.13, 0.455 + i * 0.052, -0.08]} castShadow>
            <cylinderGeometry args={[0.055, 0.046, 0.075, 12]} />
            <meshLambertMaterial color={i === 2 ? '#E6B78C' : '#FFF6E6'} />
          </mesh>
        ))}
        <mesh position={[0.13, 0.685, -0.08]}>
          <cylinderGeometry args={[0.048, 0.048, 0.008, 12]} />
          <meshLambertMaterial color="#C88A55" />
        </mesh>

        {/* ── Cookie jar ── */}
        <group position={[0.11, 0.44, 0.45]}>
          <mesh position={[0, 0.105, 0]}>
            <cylinderGeometry args={[0.088, 0.08, 0.21, 14, 1, true]} />
            <meshLambertMaterial color="#CFE3EC" transparent opacity={0.45} />
          </mesh>
          <mesh position={[0, 0.225, 0]} castShadow>
            <cylinderGeometry args={[0.092, 0.092, 0.035, 14]} />
            <meshLambertMaterial color="#8B5E3C" />
          </mesh>
          <mesh position={[0, 0.255, 0]}>
            <sphereGeometry args={[0.022, 7, 5]} />
            <meshLambertMaterial color="#C9A227" />
          </mesh>
          {[
            [-0.035, 0.045, 0.02],
            [0.03, 0.05, -0.025],
            [0.005, 0.1, 0.015],
            [-0.025, 0.12, -0.03],
          ].map(([x, y, z], i) => (
            <mesh key={i} position={[x, y, z]} castShadow>
              <sphereGeometry args={[0.035, 7, 6]} />
              <meshLambertMaterial color="#C98B4B" />
            </mesh>
          ))}
        </group>

        {/* ── Tiny potted herb ── */}
        <group position={[0.13, 0.44, 1.28]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.055, 0.12, 10]} />
            <meshLambertMaterial color="#C97B55" />
          </mesh>
          {[
            [0, 0.18, 0, 0.55],
            [-0.055, 0.15, 0.02, -0.75],
            [0.055, 0.155, -0.02, 0.75],
            [0.01, 0.2, 0.04, 0.15],
          ].map(([x, y, z, rot], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[0, 0, rot]} scale={[0.5, 1, 0.16]}>
              <sphereGeometry args={[0.07, 7, 5]} />
              <meshLambertMaterial color={i % 2 === 0 ? '#6FA07A' : '#88B68E'} />
            </mesh>
          ))}
        </group>

        {/* ── Service bell ── */}
        <ServiceBell pulse={orderPulse} position={[-0.03, 0.44, 0.82]} />
      </group>

      {/* Steam rising from the machine and kettle */}
      <SteamPuff position={[4.93, 0.62, -1.27]} count={3} spread={0.045} rise={0.36} scale={0.9} />
      <SteamPuff position={[4.9, 0.69, -0.68]} count={2} spread={0.03} rise={0.28} scale={0.75} />

      {/* Mochi the lab cat */}
      <LabCat position={[3.42, 0, 1.72]} />

      {/* Hand-painted sign */}
      <Html
        position={CAFE_SIGN_POSITION}
        center
        zIndexRange={[8, 0]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div className="cafe-sign">
          <div className="cafe-sign-title">☕ CHAI CORNER</div>
          <div className="cafe-sign-sub">TEA · COFFEE · IDEAS</div>
        </div>
      </Html>

      {/* Order-up bubble */}
      {orderBubble && !showPaperViewer && (
        <Html
          position={[4.05, 2.42, 0.25]}
          center
          zIndexRange={[9, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="actor-bubble actor-bubble-warm">{orderBubble}</div>
        </Html>
      )}
    </group>
  )
}
