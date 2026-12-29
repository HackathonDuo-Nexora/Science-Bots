// ============================================================
// StatusOverlay — loading, disconnected, error, cancelled states
// Sits below the command rail and above the canvas without
// covering the middle of the research platform.
// ============================================================

import { useScienceBotsStore } from '@/store/useScienceBotsStore'

function Banner({
  tone,
  title,
  children,
  onReset,
  actionLabel = 'NEW RESEARCH',
}: {
  tone: 'warn' | 'error'
  title: string
  children?: React.ReactNode
  onReset?: () => void
  actionLabel?: string
}) {
  return (
    <div className="status-banner-wrap" role="status" aria-live="polite">
      <div className={`hud-card status-banner status-banner-${tone}`}>
        <span className="status-banner-dot" aria-hidden="true" />
        <span className="status-banner-title">{title}</span>
        <span className="status-banner-divider" aria-hidden="true" />
        <div className="status-banner-copy">{children}</div>
        {onReset && (
          <button type="button" className="cmd-btn cmd-btn-primary status-banner-btn" onClick={onReset}>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  )
}

export function StatusOverlay({ onReset }: { onReset?: () => void }) {
  const phase = useScienceBotsStore((s) => s.phase)
  const errorMessage = useScienceBotsStore((s) => s.errorMessage)
  const topic = useScienceBotsStore((s) => s.topic)
  const resetStore = useScienceBotsStore((s) => s.reset)
  const reset = onReset ?? resetStore

  if (phase === 'loading') {
    return (
      <div className="status-loading" role="status" aria-live="polite">
        <div className="hud-card status-loading-card">
          <span className="status-loading-orbit" aria-hidden="true">
            <span className="status-loading-core" />
          </span>
          <div>
            <div className="status-loading-title">INITIALIZING RESEARCH TEAM</div>
            <div className="status-loading-sub">Mugs down — the crew is heading to their desks.</div>
          </div>
          <div className="status-loading-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ animationDelay: `${i * 0.18}s` }} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'disconnected') {
    return (
      <Banner
        tone="warn"
        title="STREAM INTERRUPTED"
        onReset={reset}
      >
        The live research stream was interrupted. Start a new session to reconnect the crew.
      </Banner>
    )
  }

  if (phase === 'error') {
    return (
      <Banner
        tone="error"
        title="MISSION STOPPED"
        onReset={reset}
      >
        {errorMessage || 'The research workflow stopped before completion.'}
      </Banner>
    )
  }

  if (phase === 'cancelled') {
    return (
      <Banner
        tone="warn"
        title="MISSION CANCELLED"
        onReset={reset}
      >
        {topic ? `“${topic}” was stopped. The crew is heading back to the Chai Corner.` : 'The run was stopped. The crew is heading back to the Chai Corner.'}
      </Banner>
    )
  }

  return null
}
