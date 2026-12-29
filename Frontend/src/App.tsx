// ============================================================
// App — root component
// Manages phase transitions and wires the event source to the
// store. All UI overlays live here above the 3D scene.
//
// Architecture:
//   BackendEventSource → dispatch(event) → Zustand → Scene + UI
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { BackendEventSource, type ResearchStartOptions } from '@/events/BackendEventSource'
import { adaptSession } from '@/events/adaptBackendEvent'
import { getResearchSession } from '@/events/api'
import {
  saveLastSession,
  saveRecentTopic,
  type StoredSessionSnapshot,
} from '@/utils/sessionPersistence'
import { Scene } from '@/components/lab/Scene'
import { LaunchScreen }        from '@/components/ui/LaunchScreen'
import { StartScreen }         from '@/components/ui/StartScreen'
import { TopBranding }         from '@/components/ui/TopBranding'
import { MissionPill }         from '@/components/ui/MissionPill'
import { ActivityPanel }       from '@/components/ui/ActivityPanel'
import { ClaimCard }           from '@/components/ui/ClaimCard'
import { ConflictBanner }      from '@/components/ui/ConflictBanner'
import { PaperBadgeAndViewer } from '@/components/ui/PaperBadgeAndViewer'
import { StatusOverlay }       from '@/components/ui/StatusOverlay'
import { StoryTicker }         from '@/components/ui/StoryTicker'

function App() {
  const [hasLaunched, setHasLaunched] = useState(false)
  const phase        = useScienceBotsStore((s) => s.phase)
  const startMission  = useScienceBotsStore((s) => s.startMission)
  const cancelMission = useScienceBotsStore((s) => s.cancelMission)
  const hydrateSession = useScienceBotsStore((s) => s.hydrateSession)
  const dispatch      = useScienceBotsStore((s) => s.dispatch)
  const resetStore    = useScienceBotsStore((s) => s.reset)
  const setDisconnected = useScienceBotsStore((s) => s.setDisconnected)

  const srcRef = useRef<BackendEventSource | null>(null)
  const sessionEpochRef = useRef(0)

  const stopSource = () => {
    srcRef.current?.stop()
    srcRef.current = null
  }

  const handleReset = () => {
    sessionEpochRef.current += 1
    stopSource()
    resetStore()
  }

  useEffect(() => () => stopSource(), [])

  // If the store is reset from anywhere, drop the live SSE client.
  useEffect(() => {
    if (phase === 'start') stopSource()
  }, [phase])

  // Handle mission start — called by StartScreen
  const handleStart = (topic: string, options: ResearchStartOptions = {}) => {
    sessionEpochRef.current += 1
    const epoch = sessionEpochRef.current
    stopSource()
    saveRecentTopic(topic)
    startMission(topic, options.style || 'ieee')

    const src = new BackendEventSource(topic, options)
    srcRef.current = src
    src.subscribe(
      (event) => {
        if (sessionEpochRef.current !== epoch) return
        if (srcRef.current !== src) return
        dispatch(event)
      },
      () => {
        if (sessionEpochRef.current !== epoch) return
        const currentPhase = useScienceBotsStore.getState().phase
        if (currentPhase !== 'completed' && currentPhase !== 'error' && currentPhase !== 'cancelled') {
          setDisconnected()
        }
      },
      (err) => {
        if (sessionEpochRef.current !== epoch) return
        console.error('[App] Backend connection error:', err.message)
        const currentPhase = useScienceBotsStore.getState().phase
        if (currentPhase !== 'completed' && currentPhase !== 'error' && currentPhase !== 'cancelled') {
          setDisconnected()
        }
      }
    )
  }

  // Cancel the active research run (cooperative backend cancellation)
  const handleCancel = () => {
    const src = srcRef.current
    sessionEpochRef.current += 1
    if (src) {
      void src.cancel()
    }
    stopSource()
    cancelMission()
  }

  // Reopen a completed session from the backend history
  const handleOpenSession = async (id: string) => {
    const session = await getResearchSession(id)
    if (!session || session.status !== 'completed' || !session.paper) return

    const adapted = adaptSession(session)
    sessionEpochRef.current += 1
    stopSource()
    hydrateSession({ ...adapted, openViewer: true })
    setHasLaunched(true)

    if (adapted.finalPaper) {
      saveLastSession({
        topic: adapted.topic,
        finalPaper: adapted.finalPaper,
        claims: adapted.claims,
        sources: adapted.sources,
        events: adapted.events,
      })
    }
  }

  // Restore the last completed paper saved in this browser
  const handleResumeLast = (snapshot: StoredSessionSnapshot) => {
    sessionEpochRef.current += 1
    stopSource()
    hydrateSession({
      topic: snapshot.topic,
      sources: snapshot.sources,
      claims: snapshot.claims,
      events: snapshot.events,
      finalPaper: snapshot.finalPaper,
      startedAt: null,
      openViewer: true,
    })
    setHasLaunched(true)
  }

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      overflow: 'hidden',
      position: 'relative',
      background: 'var(--bg)',
    }}>
      {/* 3D world — always rendered */}
      <Scene />

      {/* HUD layer — sits above the canvas */}
      <div className="hud">
        {/* Initial Launch Screen — shown on cold open */}
        {!hasLaunched && (
          <LaunchScreen onLaunch={() => setHasLaunched(true)} />
        )}

        {/* Workspace Topic Setup — shown in workspace when phase === 'start' */}
        {hasLaunched && phase === 'start' && (
          <StartScreen
            onStart={handleStart}
            onOpenSession={handleOpenSession}
            onResumeLast={handleResumeLast}
          />
        )}

        {/* Persistent UI — shown once workspace is launched */}
        {hasLaunched && (
          <>
            <TopBranding />
            <MissionPill onCancel={handleCancel} onNewResearch={handleReset} />
            <ActivityPanel />
            <StoryTicker />
          </>
        )}

        {/* Status overlays (loading, error, disconnected, cancelled) */}
        <StatusOverlay onReset={handleReset} />

        {/* Bottom panels — only during active/completed phases */}
        {(phase === 'active' || phase === 'completed') && (
          <>
            <ClaimCard />
            <ConflictBanner />
          </>
        )}

        {/* Final paper badge + viewer */}
        <PaperBadgeAndViewer />
      </div>
    </div>
  )
}

export default App
