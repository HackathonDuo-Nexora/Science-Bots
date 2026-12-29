// ============================================================
// StudioDeck — the studio floor surrounding the floating lab slab
// Gives the platform a real "place": a warm circular deck with
// blueprint grid, compass ticks, orbit rings and brass rim.
// ============================================================

import { useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'

const DECK_RADIUS = 9.35

function createDeckTexture(): CanvasTexture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    const fallback = new CanvasTexture(canvas)
    fallback.colorSpace = SRGBColorSpace
    return fallback
  }

  const c = size / 2

  // Warm paper base
  ctx.fillStyle = '#EAE4D7'
  ctx.fillRect(0, 0, size, size)

  // Soft studio pool of light in the middle, darker toward the rim
  const pool = ctx.createRadialGradient(c, c, 30, c, c, size * 0.54)
  pool.addColorStop(0, 'rgba(255, 252, 245, 0.72)')
  pool.addColorStop(0.58, 'rgba(255, 252, 245, 0.16)')
  pool.addColorStop(0.86, 'rgba(176, 164, 142, 0.10)')
  pool.addColorStop(1, 'rgba(140, 128, 108, 0.24)')
  ctx.fillStyle = pool
  ctx.fillRect(0, 0, size, size)

  // Blueprint grid — fine every cell, heavier every 4 cells
  const cells = 16
  const step = size / cells
  for (let i = 0; i <= cells; i++) {
    const pos = i * step
    const major = i % 4 === 0
    ctx.strokeStyle = major ? 'rgba(111, 99, 80, 0.16)' : 'rgba(111, 99, 80, 0.075)'
    ctx.lineWidth = major ? 1.4 : 1
    ctx.beginPath()
    ctx.moveTo(pos, 0)
    ctx.lineTo(pos, size)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, pos)
    ctx.lineTo(size, pos)
    ctx.stroke()
  }

  // Dashed orbit rings around the lab slab
  const rings: Array<{ r: number; dash: number[]; alpha: number; width: number }> = [
    { r: 232, dash: [4, 9], alpha: 0.26, width: 1.2 },
    { r: 322, dash: [2, 10], alpha: 0.22, width: 1.2 },
    { r: 462, dash: [8, 12], alpha: 0.28, width: 1.6 },
  ]
  for (const ring of rings) {
    ctx.setLineDash(ring.dash)
    ctx.strokeStyle = `rgba(99, 84, 62, ${ring.alpha})`
    ctx.lineWidth = ring.width
    ctx.beginPath()
    ctx.arc(c, c, ring.r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.setLineDash([])

  // Compass ticks around the outer ring
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2
    const major = i % 6 === 0
    const inner = major ? 444 : 452
    const outer = 466
    ctx.strokeStyle = major ? 'rgba(92, 76, 52, 0.42)' : 'rgba(92, 76, 52, 0.22)'
    ctx.lineWidth = major ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(angle) * inner, c + Math.sin(angle) * inner)
    ctx.lineTo(c + Math.cos(angle) * outer, c + Math.sin(angle) * outer)
    ctx.stroke()
  }

  // Crosshair axes
  ctx.setLineDash([10, 8])
  ctx.strokeStyle = 'rgba(99, 84, 62, 0.20)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(c, 24)
  ctx.lineTo(c, size - 24)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(24, c)
  ctx.lineTo(size - 24, c)
  ctx.stroke()
  ctx.setLineDash([])

  // Small amber north marker at the top of the deck
  ctx.fillStyle = 'rgba(196, 128, 58, 0.72)'
  ctx.beginPath()
  ctx.moveTo(c, 38)
  ctx.lineTo(c - 9, 58)
  ctx.lineTo(c + 9, 58)
  ctx.closePath()
  ctx.fill()

  // Registration crosses near the four corners
  const inset = 76
  const mark = 14
  const marks: Array<[number, number]> = [
    [inset, inset],
    [size - inset, inset],
    [inset, size - inset],
    [size - inset, size - inset],
  ]
  ctx.strokeStyle = 'rgba(111, 99, 80, 0.24)'
  ctx.lineWidth = 1.4
  for (const [x, y] of marks) {
    ctx.beginPath()
    ctx.moveTo(x - mark, y)
    ctx.lineTo(x + mark, y)
    ctx.moveTo(x, y - mark)
    ctx.lineTo(x, y + mark)
    ctx.stroke()
  }

  // Subtle grain dots
  for (let i = 0; i < 320; i++) {
    const angle = Math.random() * Math.PI * 2
    const radius = Math.sqrt(Math.random()) * 480
    const x = c + Math.cos(angle) * radius
    const y = c + Math.sin(angle) * radius
    ctx.fillStyle = `rgba(96, 82, 62, ${0.025 + Math.random() * 0.04})`
    ctx.beginPath()
    ctx.arc(x, y, 0.8 + Math.random() * 1.2, 0, Math.PI * 2)
    ctx.fill()
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export function StudioDeck() {
  const texture = useMemo(() => createDeckTexture(), [])

  const compassPosts: Array<[number, number]> = [
    [DECK_RADIUS - 0.16, 0],
    [-(DECK_RADIUS - 0.16), 0],
    [0, DECK_RADIUS - 0.16],
    [0, -(DECK_RADIUS - 0.16)],
  ]

  return (
    <group>
      {/* Deck body / rim thickness */}
      <mesh position={[0, -0.87, 0]} receiveShadow>
        <cylinderGeometry args={[DECK_RADIUS, DECK_RADIUS + 0.14, 0.18, 96]} />
        <meshLambertMaterial color="#D8D0C0" />
      </mesh>

      {/* Printed blueprint surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.775, 0]} receiveShadow>
        <circleGeometry args={[DECK_RADIUS, 96]} />
        <meshLambertMaterial map={texture} />
      </mesh>

      {/* Brass rim */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.786, 0]}>
        <torusGeometry args={[DECK_RADIUS, 0.045, 8, 128]} />
        <meshLambertMaterial color="#C5B69A" />
      </mesh>

      {/* Four compass studs on the rim */}
      {compassPosts.map(([x, z], i) => (
        <group key={i} position={[x, -0.77, z]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.09, 0.12, 0.08, 12]} />
            <meshLambertMaterial color={i === 0 ? '#C98B4B' : '#B7A98F'} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <sphereGeometry args={[0.065, 12, 8]} />
            <meshLambertMaterial color={i === 0 ? '#E0A15D' : '#D4C8B2'} />
          </mesh>
        </group>
      ))}

      {/* Outer studio ring lines for depth beyond the deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.90, 0]}>
        <ringGeometry args={[DECK_RADIUS + 0.55, DECK_RADIUS + 0.60, 96]} />
        <meshBasicMaterial color="#C9BEA9" transparent opacity={0.38} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.90, 0]}>
        <ringGeometry args={[DECK_RADIUS + 1.45, DECK_RADIUS + 1.48, 96]} />
        <meshBasicMaterial color="#CFC5B2" transparent opacity={0.30} />
      </mesh>
    </group>
  )
}
