/**
 * researchService.js
 *
 * In-memory research session management.
 * Uses a Map — no database required.
 */

import { generateResearchId } from '../utils/id.js';
import { AGENT_IDS, AGENT_STATES } from './eventService.js';

// ─── In-memory store ──────────────────────────────────────────────────────────
const sessions = new Map();

// ─── Research statuses ────────────────────────────────────────────────────────
export const RESEARCH_STATUS = {
  STARTING:  'starting',
  RUNNING:   'running',
  COMPLETED: 'completed',
  ERROR:     'error',
  CANCELLED: 'cancelled',
};

const TERMINAL_STATUSES = new Set([
  RESEARCH_STATUS.COMPLETED,
  RESEARCH_STATUS.ERROR,
  RESEARCH_STATUS.CANCELLED,
]);

// Monotonic progress weights per canonical event type (never reaches 100
// until the session is actually completed with a paper).
const EVENT_PROGRESS = {
  research_started:      2,
  agent_update:          3,
  handoff:               4,
  source_found:          10,
  insufficient_evidence: 8,
  claim_verified:        10,
  conflict_detected:     9,
  revision_required:     9,
  paper_updated:         16,
  paper_completed:       100,
};

/**
 * Build the default agents map — all agents start idle.
 */
function buildDefaultAgents() {
  return Object.fromEntries(
    Object.values(AGENT_IDS).map((id) => [
      id,
      { id, state: AGENT_STATES.IDLE, action: null, message: null },
    ])
  );
}

/**
 * Create a new research session.
 * @param {string} topic
 * @param {object} [options]
 * @param {string} [options.style]        Citation style id (ieee|apa|acm|springer)
 * @param {string} [options.authorName]   Corresponding author name
 * @param {string} [options.affiliation]  Author affiliation
 * @returns {object} New research session
 */
export function createResearch(topic, options = {}) {
  const id  = generateResearchId();
  const now = new Date().toISOString();
  const style = typeof options.style === 'string' && options.style.trim()
    ? options.style.trim().toLowerCase()
    : 'ieee';

  const session = {
    id,
    topic,
    status:       RESEARCH_STATUS.STARTING,
    progress:     0,
    mode:         'real',
    style,
    options: {
      style,
      authorName:  options.authorName  || 'Science Bots Research Team',
      affiliation: options.affiliation || 'Autonomous Research Laboratory',
    },
    error:        null,
    currentAgent: null,
    agents:       buildDefaultAgents(),
    sources:      [],
    claims:       [],
    paper:        null,
    events:       [],
    createdAt:    now,
    updatedAt:    now,
    completedAt:  null,
  };

  sessions.set(id, session);
  return session;
}

/**
 * Get a research session by ID.
 * @param {string} id
 * @returns {object|undefined}
 */
export function getResearch(id) {
  return sessions.get(id);
}

/**
 * Update top-level fields of a research session.
 * @param {string} id
 * @param {object} updates - Partial session fields
 * @returns {object|null} Updated session or null if not found
 */
export function updateResearch(id, updates) {
  const session = sessions.get(id);
  if (!session) return null;

  const now = updates.updatedAt ?? new Date().toISOString();
  Object.assign(session, updates, { updatedAt: now });
  if (updates.status && TERMINAL_STATUSES.has(updates.status) && !session.completedAt) {
    session.completedAt = now;
  }
  return session;
}

/**
 * List research sessions, newest/updated first.
 * Supports optional status filter, topic search and limit.
 *
 * @param {object} [opts]
 * @param {string} [opts.status]
 * @param {string} [opts.q]
 * @param {number} [opts.limit]
 * @returns {object[]}
 */
export function listResearch({ status, q, limit } = {}) {
  let items = [...sessions.values()];

  if (status) {
    const statuses = String(status).split(',').map((s) => s.trim()).filter(Boolean);
    items = items.filter((s) => statuses.includes(s.status));
  }
  if (q) {
    const needle = String(q).trim().toLowerCase();
    items = items.filter((s) => s.topic.toLowerCase().includes(needle));
  }

  items.sort((a, b) => {
    const ta = new Date(a.updatedAt).getTime();
    const tb = new Date(b.updatedAt).getTime();
    return tb - ta;
  });

  const parsedLimit = Number.parseInt(limit, 10);
  const max = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : 50;
  return items.slice(0, max);
}

/**
 * Compact summary of a session for history listings.
 * @param {object} session
 */
export function summarizeResearch(session) {
  return {
    id:                session.id,
    topic:             session.topic,
    status:            session.status,
    progress:          session.progress ?? 0,
    mode:              session.mode ?? 'real',
    style:             session.style ?? 'ieee',
    citationStyle:     session.paper?.citationStyle ?? session.style ?? 'ieee',
    qualityScore:      session.paper?.quality?.overallScore ?? null,
    currentAgent:      session.currentAgent ?? null,
    sourceCount:       session.sources?.length ?? 0,
    claimCount:        session.claims?.length ?? 0,
    supportedClaimCount: (session.claims ?? []).filter((c) => c.status === 'supported').length,
    hasPaper:          Boolean(session.paper),
    error:             session.error ?? null,
    createdAt:         session.createdAt,
    updatedAt:         session.updatedAt,
    completedAt:       session.completedAt ?? null,
  };
}

/**
 * Delete a research session.
 * @param {string} id
 * @returns {boolean} true if a session was removed
 */
export function deleteResearch(id) {
  return sessions.delete(id);
}

/** Remove every session (used by tests / admin resets). */
export function clearAllResearch() {
  sessions.clear();
}

/**
 * Update a specific agent's state within a session.
 * @param {string} researchId
 * @param {string} agentId
 * @param {object} agentUpdate - Partial agent fields
 * @returns {object|null} Updated session or null
 */
export function updateAgent(researchId, agentId, agentUpdate) {
  const session = sessions.get(researchId);
  if (!session) return null;
  if (!session.agents[agentId]) return null;

  Object.assign(session.agents[agentId], agentUpdate);
  session.updatedAt = new Date().toISOString();
  return session;
}

/**
 * Add a source to a research session.
 * @param {string} researchId
 * @param {object} source
 * @returns {object|null} Updated session
 */
export function addSource(researchId, source) {
  const session = sessions.get(researchId);
  if (!session) return null;

  session.sources.push({ ...source, addedAt: new Date().toISOString() });
  session.updatedAt = new Date().toISOString();
  return session;
}

/**
 * Add or update a verified claim in a research session.
 * @param {string} researchId
 * @param {object} claim
 * @returns {object|null} Updated session
 */
export function addClaim(researchId, claim) {
  const session = sessions.get(researchId);
  if (!session) return null;

  const existingIdx = session.claims.findIndex((c) => c.id === claim.id);
  if (existingIdx >= 0) {
    session.claims[existingIdx] = {
      ...session.claims[existingIdx],
      ...claim,
      updatedAt: new Date().toISOString(),
    };
  } else {
    session.claims.push({ ...claim, addedAt: new Date().toISOString() });
  }

  session.updatedAt = new Date().toISOString();
  return session;
}

/**
 * Set the generated paper on a research session.
 * @param {string} researchId
 * @param {object} paper
 * @returns {object|null} Updated session
 */
export function setPaper(researchId, paper) {
  const session = sessions.get(researchId);
  if (!session) return null;

  session.paper     = paper;
  session.updatedAt = new Date().toISOString();
  return session;
}

/**
 * Append a canonical event to a session's event log.
 * @param {string} researchId
 * @param {object} event
 * @returns {object|null} Updated session
 */
export function appendEvent(researchId, event) {
  const session = sessions.get(researchId);
  if (!session) return null;

  session.events.push(event);

  const weight = EVENT_PROGRESS[event?.type] ?? 0;
  if (event?.type === 'paper_completed') {
    session.progress = 100;
  } else if (!TERMINAL_STATUSES.has(session.status)) {
    session.progress = Math.min(95, (session.progress ?? 0) + weight);
  }

  session.updatedAt = new Date().toISOString();
  return session;
}
