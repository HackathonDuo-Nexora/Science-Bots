// ============================================================
// Platform — The single floating research-lab slab
// Rounded cream slab with a thin base ledge. Shadows now land
// on the StudioDeck blueprint floor underneath.
// ============================================================

import { useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import type { Mesh } from 'three'

export function Platform() {
  const ref = useRef<Mesh>(null)

  return (
    <group>
      {/* Main floating slab */}
      <RoundedBox
        ref={ref}
        args={[11, 0.55, 11]}
        radius={0.18}
        smoothness={4}
        position={[0, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial color="#EAE6DC" />
      </RoundedBox>

      {/* Thin base ledge — gives depth to the platform */}
      <RoundedBox
        args={[10.2, 0.18, 10.2]}
        radius={0.1}
        smoothness={4}
        position={[0, -0.36, 0]}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial color="#DDD8CE" />
      </RoundedBox>

      {/* Brass inlay strips along the two front edges of the slab */}
      <mesh position={[0, -0.16, 5.47]} castShadow>
        <boxGeometry args={[9.7, 0.035, 0.035]} />
        <meshLambertMaterial color="#C9B284" />
      </mesh>
      <mesh position={[5.47, -0.16, 0]} castShadow>
        <boxGeometry args={[0.035, 0.035, 9.7]} />
        <meshLambertMaterial color="#C9B284" />
      </mesh>
    </group>
  )
}
