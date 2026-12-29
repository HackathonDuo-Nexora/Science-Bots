/**
 * researchController.js
 *
 * HTTP handlers for all research-related routes.
 * Delegates to researchService, eventService, and agentEngine.
 */

import {
  createResearch,
  getResearch,
  appendEvent,
  updateResearch,
  listResearch as listResearchSessions,
  summarizeResearch,
  deleteResearch,
  RESEARCH_STATUS,
} from '../services/researchService.js';

import {
  createEvent,
  emit,
  subscribe,
  unsubscribe,
  EVENT_TYPES,
} from '../services/eventService.js';

import {
  startResearchWorkflow,
  cancelResearch,
  isResearchRunning,
} from '../services/agentEngine.js';
import { getResearchMode } from '../services/research/researchProvider.js';
import { STYLE_IDS, normalizeStyle, PAPER_STYLES } from '../services/citationStyles.js';
import {
  paperToMarkdown,
  paperToBibTeX,
  paperToJson,
  paperToLatex,
  paperToHtml,
  paperSlug,
} from '../services/paperExport.js';

export const MAX_TOPIC_LENGTH = 300;
export const MAX_AUTHOR_LENGTH = 120;
const TERMINAL_STATUSES = new Set([
  RESEARCH_STATUS.COMPLETED,
  RESEARCH_STATUS.ERROR,
  RESEARCH_STATUS.CANCELLED,
]);

// ─── POST /api/research ───────────────────────────────────────────────────────

/**
 * Start a new real research session.
 * Body: { topic: string, style?: 'ieee'|'apa'|'acm'|'springer', authorName?: string, affiliation?: string }
 */
export async function startResearch(req, res) {
  const { topic, style, citationStyle, authorName, affiliation } = req.body ?? {};

  if (!topic || typeof topic !== 'string' || topic.trim() === '') {
    return res.status(400).json({
      success: false,
      message: 'topic is required and must be a non-empty string.',
    });
  }

  const cleanTopic = topic.trim();
  if (cleanTopic.length > MAX_TOPIC_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `topic must be ${MAX_TOPIC_LENGTH} characters or fewer.`,
    });
  }

  const requestedStyle = style ?? citationStyle;
  if (requestedStyle !== undefined && requestedStyle !== null && requestedStyle !== '') {
    const candidate = String(requestedStyle).trim().toLowerCase();
    if (!STYLE_IDS.includes(candidate)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported citation style "${requestedStyle}". Use one of: ${STYLE_IDS.join(', ')}.`,
      });
    }
  }
  const cleanStyle = normalizeStyle(requestedStyle);

  const cleanAuthor = typeof authorName === 'string' && authorName.trim()
    ? authorName.trim().slice(0, MAX_AUTHOR_LENGTH)
    : 'Science Bots Research Team';
  const cleanAffiliation = typeof affiliation === 'string' && affiliation.trim()
    ? affiliation.trim().slice(0, MAX_AUTHOR_LENGTH)
    : 'Autonomous Research Laboratory';

  const session = createResearch(cleanTopic, {
    style: cleanStyle,
    authorName: cleanAuthor,
    affiliation: cleanAffiliation,
  });
  const mode = getResearchMode();
  updateResearch(session.id, { mode });

  // Emit research_started event immediately
  const event = createEvent({
    type:    EVENT_TYPES.RESEARCH_STARTED,
    agent:   null,
    status:  null,
    action:  'started',
    message: `Research session started for topic: "${session.topic}" (${PAPER_STYLES[cleanStyle].label} style)`,
    payload: {
      topic: session.topic,
      mode,
      citationStyle: cleanStyle,
      citationStyleLabel: PAPER_STYLES[cleanStyle].label,
    },
  });

  appendEvent(session.id, event);
  emit(session.id, event);

  // Fire-and-forget — starts the real research workflow asynchronously.
  startResearchWorkflow(session.id);

  return res.status(201).json({
    success:      true,
    researchId:   session.id,
    status:       session.status,
    topic:        session.topic,
    mode,
    citationStyle: cleanStyle,
    citationStyleLabel: PAPER_STYLES[cleanStyle].label,
  });
}

// ─── GET /api/research ────────────────────────────────────────────────────────

/**
 * List research sessions (history), newest first.
 * Query: ?status=completed,running&q=topic&limit=20
 */
export function listResearchHandler(req, res) {
  const { status, q, limit } = req.query ?? {};
  const sessions = listResearchSessions({ status, q, limit });
  const research = sessions.map(summarizeResearch);

  return res.json({
    success: true,
    count:   research.length,
    research,
  });
}

// ─── GET /api/research/:id ────────────────────────────────────────────────────

/**
 * Get full research session state.
 */
export function getResearchById(req, res) {
  const { id } = req.params;
  const session = getResearch(id);

  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }

  return res.json({ success: true, research: session });
}

// ─── GET /api/research/:id/events ────────────────────────────────────────────

/**
 * SSE stream for a research session.
 * Compatible with browser EventSource API.
 */
export function streamEvents(req, res) {
  const { id } = req.params;
  const session = getResearch(id);

  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }

  // ── SSE headers ────────────────────────────────────────────────────────────
  res.setHeader('Content-Type',                'text/event-stream');
  res.setHeader('Cache-Control',               'no-cache, no-transform');
  res.setHeader('Connection',                  'keep-alive');
  res.setHeader('X-Accel-Buffering',           'no'); // disable nginx/proxy buffering
  res.flushHeaders();

  // ── Subscribe ──────────────────────────────────────────────────────────────
  subscribe(id, res);

  // ── Send connected confirmation ────────────────────────────────────────────
  const connectedPayload = JSON.stringify({ researchId: id });
  res.write(`event: connected\ndata: ${connectedPayload}\n\n`);

  // ── Replay past events so the client is in sync ───────────────────────────
  for (const event of session.events) {
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  }

  // ── Heartbeat — keep connection alive through proxies ─────────────────────
  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 15_000);

  // ── Cleanup on disconnect ──────────────────────────────────────────────────
  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe(id, res);
  });
}

// ─── GET /api/research/:id/paper ─────────────────────────────────────────────

/**
 * Get the generated paper for a research session.
 */
export function getPaper(req, res) {
  const { id } = req.params;
  const session = getResearch(id);

  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }

  if (!session.paper) {
    return res.status(202).json({
      success: false,
      message: 'Research paper is not ready yet.',
    });
  }

  return res.json({
    success: true,
    paper:   session.paper,
    sources: session.sources ?? [],
  });
}

// ─── POST /api/research/:id/cancel ────────────────────────────────────────────

/**
 * Cancel a running research session.
 */
export function cancelResearchHandler(req, res) {
  const { id } = req.params;
  const session = getResearch(id);

  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }

  if (TERMINAL_STATUSES.has(session.status)) {
    return res.status(409).json({
      success: false,
      cancelled: false,
      status: session.status,
      message: `Research session is already ${session.status}.`,
    });
  }

  const cancelled = cancelResearch(id);
  return res.json({
    success: cancelled,
    cancelled,
    researchId: id,
    status: RESEARCH_STATUS.CANCELLED,
  });
}

// ─── DELETE /api/research/:id ─────────────────────────────────────────────────

/**
 * Delete a research session. Active sessions are cancelled first.
 */
export function deleteResearchHandler(req, res) {
  const { id } = req.params;
  const session = getResearch(id);

  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }

  if (!TERMINAL_STATUSES.has(session.status) || isResearchRunning(id)) {
    cancelResearch(id);
  }
  deleteResearch(id);

  return res.json({ success: true, deleted: true, researchId: id });
}

// ─── GET /api/research/:id/export ─────────────────────────────────────────────

const EXPORT_FORMATS = {
  md:       { ext: 'md',   type: 'text/markdown; charset=utf-8', build: (p, s) => paperToMarkdown(p, s) },
  markdown: { ext: 'md',   type: 'text/markdown; charset=utf-8', build: (p, s) => paperToMarkdown(p, s) },
  bib:      { ext: 'bib',  type: 'application/x-bibtex; charset=utf-8', build: (p, s) => paperToBibTeX(p, s) },
  bibtex:   { ext: 'bib',  type: 'application/x-bibtex; charset=utf-8', build: (p, s) => paperToBibTeX(p, s) },
  json:     { ext: 'json', type: 'application/json; charset=utf-8', build: (p, s) => paperToJson(p, s) },
  tex:      { ext: 'tex',  type: 'application/x-tex; charset=utf-8', build: (p, s) => paperToLatex(p, s) },
  latex:    { ext: 'tex',  type: 'application/x-tex; charset=utf-8', build: (p, s) => paperToLatex(p, s) },
  html:     { ext: 'html', type: 'text/html; charset=utf-8', build: (p, s) => paperToHtml(p, s) },
};

/**
 * Download the completed manuscript in markdown, bibtex, json, latex or html.
 * Query: ?format=markdown|bibtex|json|latex|html
 */
export function exportPaper(req, res) {
  const { id } = req.params;
  const formatKey = String(req.query?.format ?? 'markdown').trim().toLowerCase();
  const format = EXPORT_FORMATS[formatKey];

  if (!format) {
    return res.status(400).json({
      success: false,
      message: `Unsupported export format "${formatKey}". Use markdown, bibtex, json, latex or html.`,
    });
  }

  const session = getResearch(id);
  if (!session) {
    return res.status(404).json({
      success: false,
      message: `Research session "${id}" not found.`,
    });
  }
  if (!session.paper) {
    return res.status(202).json({
      success: false,
      message: 'Research paper is not ready yet.',
    });
  }

  const body = format.build(session.paper, session.sources ?? []);
  const filename = `${paperSlug(session.paper.title, 'science_bots_paper')}.${format.ext}`;

  res.setHeader('Content-Type', format.type);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(body);
}
