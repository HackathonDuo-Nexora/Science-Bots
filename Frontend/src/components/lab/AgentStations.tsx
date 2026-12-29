// ============================================================
// AgentStations — places all 5 station desks on the platform
// Crew members are free-moving actors rendered by Crew.tsx.
// Positions are fixed; layout mirrors the planning doc.
// ============================================================

import type { AgentId } from '@/types'
import { Station } from './Station'
import { STATION_POSITIONS } from './labConstants'

export function AgentStations() {
  return (
    <group>
      {(Object.keys(STATION_POSITIONS) as AgentId[]).map((agentId) => (
        <group key={agentId} position={STATION_POSITIONS[agentId]}>
          <Station agentId={agentId} />
        </group>
      ))}
    </group>
  )
}
