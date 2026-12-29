// ============================================================
// Scene — React Three Fiber Canvas
// Orthographic camera, isometric angle, soft shadows, warm light
// ============================================================

import { useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import type { OrthographicCamera as ThreeOrthoCamera } from 'three'
import { StudioDeck } from './StudioDeck'
import { Platform } from './Platform'
import { AgentStations } from './AgentStations'
import { RouteLines } from './RouteLines'
import { HandoffPackets } from './HandoffPackets'
import { Cafe } from './Cafe'
import { Crew } from './Crew'
import { LabDecor } from './LabDecor'

// ─────────────────────────────────────────────
// CameraRig — sets up orthographic camera
// facing isometric direction [1, 1, 1] normalised
// ─────────────────────────────────────────────
function CameraRig() {
  const { camera, size } = useThree()

  useEffect(() => {
    const cam = camera as ThreeOrthoCamera
    if (!cam.isOrthographicCamera) return
    // Frustum height is tuned so the diagonal slab sits inside the
    // HUD frame (command rail + side rails + evidence dock) with
    // breathing room for the studio deck on every breakpoint.
    let f = 17.0
    if (size.width < 1280 || size.height < 820) {
      f = 18.0
    }
    if (size.width < 1000 || size.height < 700) {
      f = 19.6
    }
    if (size.width < 720) {
      f = 21.5
    }
    const aspect = size.width / size.height
    cam.left   = (-f * aspect) / 2
    cam.right  = ( f * aspect) / 2
    cam.top    =  f / 2
    cam.bottom = -f / 2
    cam.near   = 0.1
    cam.far    = 200
    cam.position.set(20, 17, 20)
    // Aim slightly low so the slab floats a touch above the dock line.
    cam.lookAt(0, -0.5, 0)
    cam.updateProjectionMatrix()
  }, [camera, size])

  return null
}

// ─────────────────────────────────────────────
// Lights
// ─────────────────────────────────────────────
function Lights() {
  return (
    <>
      {/* Base warm ambient */}
      <ambientLight intensity={0.8} color="#FFF9F0" />

      {/* Hemisphere — sky warm, ground cool */}
      <hemisphereLight color="#F8F4EC" groundColor="#D8D0C4" intensity={0.45} />

      {/* Key directional — casts shadows */}
      <directionalLight
        position={[12, 20, 10]}
        intensity={1.0}
        color="#FFF8EE"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {/* Soft fill — right/back, no shadows */}
      <directionalLight
        position={[-8, 8, -6]}
        intensity={0.3}
        color="#EEF0FF"
      />

      {/* Warm pendant glow over the Chai Corner */}
      <pointLight
        position={[3.6, 2.2, 0]}
        intensity={9}
        distance={5.5}
        decay={2}
        color="#FFD6A0"
      />
    </>
  )
}

// ─────────────────────────────────────────────
// Scene
// ─────────────────────────────────────────────
export function Scene() {
  return (
    <Canvas
      orthographic
      shadows
      camera={{
        // Initial values overridden by CameraRig
        position: [20, 17, 20],
        near: 0.1,
        far: 200,
        zoom: 1,
      }}
      dpr={[1, 1.5]}
      style={{ width: '100%', height: '100%', display: 'block' }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    >
      <CameraRig />
      <Lights />
      <StudioDeck />
      <Platform />
      <LabDecor />
      <Cafe />
      <RouteLines />
      <AgentStations />
      <Crew />
      <HandoffPackets />
    </Canvas>
  )
}
