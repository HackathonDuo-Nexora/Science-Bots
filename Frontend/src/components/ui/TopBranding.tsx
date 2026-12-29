// ============================================================
// TopBranding — top-left brand mark + live pipeline chip
// ============================================================

import { motion } from 'framer-motion'
import { useScienceBotsStore } from '@/store/useScienceBotsStore'
import { CITATION_STYLES } from '@/types'

export function TopBranding() {
  const phase = useScienceBotsStore((s) => s.phase)
  const citationStyle = useScienceBotsStore((s) => s.citationStyle)
  const styleMeta = CITATION_STYLES.find((s) => s.id === citationStyle)

  if (phase === 'start') return null

  return (
    <motion.div
      className="top-branding"
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: 'absolute',
        top: 20,
        left: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        zIndex: 30,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* Logo mark */}
        <div style={{
          width: 28,
          height: 28,
          borderRadius: 8,
          background: '#14161A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="2.5" fill="#CFE0FF" />
            <line x1="8" y1="1" x2="8" y2="4" stroke="#CFE0FF" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8" y1="12" x2="8" y2="15" stroke="#CFE0FF" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="1" y1="8" x2="4" y2="8" stroke="#D9F2E6" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="12" y1="8" x2="15" y2="8" stroke="#D9F2E6" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
        <div className="brand-copy">
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            fontSize: 13,
            color: '#14161A',
            letterSpacing: '0.06em',
          }}>
            SCIENCE BOTS
          </div>
          <div style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 10,
            color: 'var(--dash-text-muted)',
            letterSpacing: '0.04em',
          }}>
            Autonomous Research Laboratory
          </div>
        </div>
      </div>

      <div className="brand-chip" style={{ paddingLeft: 36, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <span className="chip chip-live">
          <span style={{
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: '#1A7A4E',
            display: 'inline-block',
          }} />
          LIVE · REAL LITERATURE
        </span>
        {styleMeta && (
          <span className="chip chip-blue">{styleMeta.label} STYLE</span>
        )}
      </div>
    </motion.div>
  )
}
