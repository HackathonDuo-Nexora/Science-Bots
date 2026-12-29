// ============================================================
// StatusOverlay — loading, disconnected, error, cancelled states
// Lightweight — does NOT create extra pages.
// ============================================================

import { useScienceBotsStore } from '@/store/useScienceBotsStore'

const resetBtnStyle = (color: string, border: string): React.CSSProperties => ({
  background: 'none',
  border: `1px solid ${border}`,
  borderRadius: 5,
  padding: '3px 10px',
  fontFamily: 'var(--font-mono)',
  fontSize: 9,
  fontWeight: 700,
  color,
  cursor: 'pointer',
  letterSpacing: '0.05em',
})

function Banner({
  dotColor,
  borderColor,
  background,
  title,
  titleColor,
  children,
  onReset,
  actionLabel = 'NEW RESEARCH',
}: {
  dotColor: string
  borderColor: string
  background: string
  title: string
  titleColor: string
  children?: React.ReactNode
  onReset?: () => void
  actionLabel?: string
}) {
  return (
    <div style={{
      position: 'absolute',
      top: 72,
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 40,
      maxWidth: 'calc(100vw - 40px)',
    }}>
      <div className="panel" style={{
        padding: '10px 16px',
        borderColor,
        background,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
      }}>
        <span style={{
          width: 7, height: 7, borderRadius: '50%',
          background: dotColor, flexShrink: 0,
        }} />
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          fontWeight: 700,
          color: titleColor,
          letterSpacing: '0.06em',
        }}>
          {title}
        </span>
        {children}
        {onReset && (
          <button onClick={onReset} style={{ ...resetBtnStyle(titleColor, borderColor), marginLeft: 4 }}>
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
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        textAlign: 'center',
        pointerEvents: 'none',
      }}>
        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          fontWeight: 700,
          color: 'var(--dash-text-muted)',
          letterSpacing: '0.12em',
          marginBottom: 12,
        }}>
          INITIALIZING RESEARCH TEAM
        </div>
        <div style={{
          display: 'flex',
          gap: 6,
          justifyContent: 'center',
        }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--dash-text-muted)',
                animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 0.2; transform: scale(1); }
            50% { opacity: 1; transform: scale(1.3); }
          }
        `}</style>
      </div>
    )
  }

  if (phase === 'disconnected') {
    return (
      <Banner
        dotColor="var(--amber)"
        borderColor="#F0D080"
        background="#FFFBF0"
        title="BACKEND DISCONNECTED"
        titleColor="#B07800"
        onReset={reset}
      >
        <span style={{
          fontFamily: 'var(--font-sans)',
          fontSize: 11,
          color: '#8A6A20',
          maxWidth: 360,
        }}>
          The research stream was interrupted. Start a new session to reconnect.
        </span>
      </Banner>
    )
  }

  if (phase === 'error') {
    return (
      <Banner
        dotColor="var(--red)"
        borderColor="#F0C0C0"
        background="#FFF8F8"
        title="AGENT ERROR"
        titleColor="#B02020"
        onReset={reset}
      >
        <span style={{
          fontFamily: 'var(--font-sans)',
          fontSize: 11,
          color: '#8A2020',
          maxWidth: 420,
          lineHeight: 1.4,
        }}>
          {errorMessage || 'The research workflow stopped before completion.'}
        </span>
      </Banner>
    )
  }

  if (phase === 'cancelled') {
    return (
      <Banner
        dotColor="var(--amber)"
        borderColor="#F0D080"
        background="#FFFBF0"
        title="RESEARCH CANCELLED"
        titleColor="#B07800"
        onReset={reset}
      >
        {topic && (
          <span style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 11,
            color: '#8A6A20',
            maxWidth: 360,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            "{topic}" was stopped. You can start a new mission below.
          </span>
        )}
      </Banner>
    )
  }

  return null
}
