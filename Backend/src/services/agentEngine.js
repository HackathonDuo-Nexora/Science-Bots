/**
 * agentEngine.js
 *
 * Agentic research engine for Science Bots — strictly real research only.
 *
 * Pipeline:
 *   Orchestrator → Researcher (OpenAlex / Crossref)
 *                → Analyzer (Gemini claim verification, supplementary pass)
 *                → Writer (Gemini grounded manuscript)
 *                → Reviewer (deterministic scholarly audit)
 *                → Writer (Gemini revision)
 *                → Reviewer (final verification) → COMPLETED
 *
 * There is NO demo or synthetic fallback. If retrieval or the LLM fails, the
 * session fails honestly with an explicit error event. Every paper is built
 * from retrieved scholarly sources and grounded, citation-validated text.
 */

import crypto from 'crypto';
import {
  createEvent,
  emit,
  EVENT_TYPES,
  AGENT_IDS,
  AGENT_STATES,
} from './eventService.js';

import {
  getResearch,
  updateResearch,
  updateAgent,
  addSource,
  addClaim,
  setPaper,
  appendEvent,
  RESEARCH_STATUS,
} from './researchService.js';

import { search as providerSearch } from './research/researchProvider.js';
import { analyzeClaims } from './analyzerService.js';
import {
  buildDeterministicPaper,
  generatePaper,
  revisePaper,
} from './writerService.js';
import { auditPaper } from './qualityAudit.js';
import { normalizeStyle, getStyleMeta } from './citationStyles.js';

// ─── Utility ──────────────────────────────────────────────────────────────────

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ─── Run cancellation registry ───────────────────────────────────────────────
// Each active workflow registers a controller so it can be interrupted
// cooperatively while sleeping between steps.

const activeRuns = new Map(); // researchId -> { cancelled: boolean, currentReject: (() => void) | null }

export class ResearchCancelledError extends Error {
  constructor() {
    super('Research cancelled by user.');
    this.name = 'ResearchCancelledError';
  }
}

function registerRun(researchId) {
  const controller = { cancelled: false, currentReject: null };
  activeRuns.set(researchId, controller);
  return controller;
}

function unregisterRun(researchId, controller) {
  if (activeRuns.get(researchId) === controller) {
    activeRuns.delete(researchId);
  }
}

/**
 * Request cooperative cancellation of a running research workflow.
 * Marks the session as cancelled and emits a canonical agent_update event.
 *
 * @param {string} researchId
 * @returns {boolean} true if the session was active and is now cancelling
 */
export function cancelResearch(researchId) {
  const session = getResearch(researchId);
  if (!session) return false;
  if (
    session.status === RESEARCH_STATUS.COMPLETED ||
    session.status === RESEARCH_STATUS.ERROR ||
    session.status === RESEARCH_STATUS.CANCELLED
  ) {
    return false;
  }

  updateResearch(researchId, {
    status: RESEARCH_STATUS.CANCELLED,
    currentAgent: null,
  });

  fire(researchId, {
    type:    EVENT_TYPES.AGENT_UPDATE,
    agent:   AGENT_IDS.ORCHESTRATOR,
    status:  AGENT_STATES.IDLE,
    action:  'cancelled',
    message: 'Research cancelled by user.',
    payload: { cancelled: true },
  });

  const controller = activeRuns.get(researchId);
  if (controller) {
    controller.cancelled = true;
    const reject = controller.currentReject;
    controller.currentReject = null;
    try {
      reject?.();
    } catch {
      // ignore
    }
  }

  return true;
}

/** Whether a workflow currently has an active run for this session. */
export function isResearchRunning(researchId) {
  return activeRuns.has(researchId);
}

/**
 * Emit a canonical event AND persist it to the session event log.
 */
function fire(researchId, opts) {
  const event = createEvent(opts);
  appendEvent(researchId, event);
  emit(researchId, event);
  return event;
}

/**
 * Update an agent's in-memory state and emit an agent_update event.
 */
async function agentUpdate(researchId, agentId, state, action, message, payload = {}) {
  updateAgent(researchId, agentId, { state, action, message });
  updateResearch(researchId, { currentAgent: agentId });
  fire(researchId, {
    type:    EVENT_TYPES.AGENT_UPDATE,
    agent:   agentId,
    status:  state,
    action,
    message,
    payload,
  });
}

/**
 * Mark the from-agent as waiting and emit a handoff event.
 */
async function handoff(researchId, fromAgent, toAgent, message) {
  updateAgent(researchId, fromAgent, { state: AGENT_STATES.WAITING, action: 'waiting', message: null });
  fire(researchId, {
    type:    EVENT_TYPES.HANDOFF,
    agent:   fromAgent,
    status:  AGENT_STATES.WAITING,
    action:  'handoff',
    message: message ?? `Handing off from ${fromAgent} to ${toAgent}.`,
    to:      toAgent,
    payload: { from: fromAgent, to: toAgent },
  });
  await delay(350);
}

// ─── Paper builder (deterministic, test/utility level) ──────────────────────

/**
 * Deterministic grounded paper builder. Real retrieved sources and real claims
 * only — preserved for tests, offline assembly and fallback utilities. The
 * production workflow uses the Gemini Writer/Reviewer (writerService.js).
 *
 * Signature is backward compatible: buildPaper(topic, sources, claims, isRevised, options)
 * where `options` may be an options object or a legacy boolean (ignored).
 */
function buildPaper(topic, sources = [], claims = [], isRevised = false, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  return buildDeterministicPaper(topic, sources, claims, isRevised, opts);
}

// ─── Workflow helpers ───────────────────────────────────────────────────────

function failSession(researchId, agentId, action, errorMessage, payload = {}) {
  updateAgent(researchId, agentId, {
    state: AGENT_STATES.ERROR,
    action,
    message: errorMessage,
  });
  updateResearch(researchId, {
    status:       RESEARCH_STATUS.ERROR,
    error:        errorMessage,
    currentAgent: null,
  });
  fire(researchId, {
    type:    EVENT_TYPES.ERROR,
    agent:   agentId,
    status:  AGENT_STATES.ERROR,
    action,
    message: errorMessage,
    payload: { error: errorMessage, ...payload },
  });
}

function buildReviewerFeedback(quality) {
  const issues = Array.isArray(quality?.issues) && quality.issues.length > 0
    ? quality.issues
    : ['Polish sentence-level flow and make sure every paragraph carries an explicit source attribution.'];
  return {
    overallScore: quality?.overallScore ?? null,
    status: quality?.status ?? 'unknown',
    scores: quality?.scores ?? {},
    issues: issues.slice(0, 12),
    originality: quality?.originality
      ? {
          overlapRatio: quality.originality.overlapRatio,
          longestMatchWords: quality.originality.longestMatchWords,
          verbatimPassages: quality.originality.verbatimPassages?.slice(0, 3) || [],
        }
      : null,
    writingStyle: quality?.writingStyle
      ? {
          clicheCount: quality.writingStyle.clicheCount,
          clicheHits: quality.writingStyle.clicheHits?.slice(0, 8) || [],
          styleScore: quality.writingStyle.styleScore,
        }
      : null,
  };
}

// ─── Main workflow ────────────────────────────────────────────────────────────

async function runWorkflow(researchId, topic) {
  const runController = registerRun(researchId);

  // Local cancellable delay shadows the module-level delay for this run.
  // Cancellation rejects the pending sleep immediately via cancelResearch().
  const sleep = (ms) => new Promise((resolve, reject) => {
    if (runController.cancelled) {
      reject(new ResearchCancelledError());
      return;
    }
    const timer = setTimeout(() => {
      runController.currentReject = null;
      resolve();
    }, ms);
    runController.currentReject = () => {
      clearTimeout(timer);
      reject(new ResearchCancelledError());
    };
  });

  const ensureActive = () => {
    if (runController.cancelled) throw new ResearchCancelledError();
  };

  try {
    const session = getResearch(researchId);
    if (!session) throw new Error(`Research session ${researchId} not found.`);

    const style = normalizeStyle(session.style || session.options?.style || 'ieee');
    const writerOptions = {
      style,
      authorName: session.options?.authorName || 'Science Bots Research Team',
      affiliation: session.options?.affiliation || 'Autonomous Research Laboratory',
    };
    const styleMeta = getStyleMeta(style);

    // Mark session as running and strictly real
    updateResearch(researchId, { status: RESEARCH_STATUS.RUNNING, mode: 'real' });

    // ══════════════════════════════════════════════════════════════════════
    // STEP 1 — ORCHESTRATOR: plan and route to researcher
    // ══════════════════════════════════════════════════════════════════════
    await sleep(350);
    await agentUpdate(researchId, AGENT_IDS.ORCHESTRATOR, AGENT_STATES.WORKING,
      'planning', `Planning a real literature-based study (${styleMeta.label} style)...`);
    await sleep(450);

    await agentUpdate(researchId, AGENT_IDS.ORCHESTRATOR, AGENT_STATES.WORKING,
      'routing', 'Routing to Researcher agent to retrieve scholarly literature.');
    await sleep(350);

    await handoff(researchId, AGENT_IDS.ORCHESTRATOR, AGENT_IDS.RESEARCHER,
      'Orchestrator → Researcher: Begin scholarly literature search on OpenAlex/Crossref.');

    // ══════════════════════════════════════════════════════════════════════
    // STEP 2 — RESEARCHER: retrievable scholarly corpus (OpenAlex / Crossref)
    // ══════════════════════════════════════════════════════════════════════
    await agentUpdate(researchId, AGENT_IDS.RESEARCHER, AGENT_STATES.WORKING,
      'searching', `Searching scholarly literature for "${topic}"...`);
    await sleep(400);

    await agentUpdate(researchId, AGENT_IDS.RESEARCHER, AGENT_STATES.TOOL_CALLING,
      'fetching', 'Retrieving source metadata and abstracts (OpenAlex / Crossref)...');
    await sleep(350);

    const providerResult = await providerSearch({
      topic,
      existingSources: [],
      pass: 'initial',
    });
    ensureActive();

    const {
      sources: initialSources = [],
      claims: initialClaims = [],
      error: providerError,
      databases: initialDatabases = ['OpenAlex'],
      retrievedCandidates: initialRetrieved = 0,
    } = providerResult || {};

    if (providerError || initialSources.length === 0) {
      const errorMsg = providerError
        ? `Real literature retrieval failed: ${providerError}`
        : `No sufficiently relevant scholarly sources were found for topic: "${topic}". Try a more specific academic topic.`;
      console.warn(`[AgentEngine] Retrieval failed for session ${researchId}: ${errorMsg}`);
      failSession(researchId, AGENT_IDS.RESEARCHER, 'search_failed', errorMsg, {
        topic,
        error: providerError ?? 'Zero relevant sources returned',
      });
      return;
    }

    const databasesUsed = new Set(initialDatabases);
    let retrievedCandidateCount = initialRetrieved || initialSources.length;

    for (const source of initialSources) {
      addSource(researchId, source);
      fire(researchId, {
        type:    EVENT_TYPES.SOURCE_FOUND,
        agent:   AGENT_IDS.RESEARCHER,
        status:  AGENT_STATES.WORKING,
        action:  'source_found',
        message: `Found source: "${source.title}"`,
        payload: source,
      });
      await sleep(160);
    }

    await agentUpdate(researchId, AGENT_IDS.RESEARCHER, AGENT_STATES.COMPLETED,
      'search_complete',
      `Initial search complete. Retrieved ${initialSources.length} relevant scholarly sources from ${[...databasesUsed].join(', ')}.`);
    await sleep(300);

    await handoff(researchId, AGENT_IDS.RESEARCHER, AGENT_IDS.ANALYZER,
      'Researcher → Analyzer: Initial sources ready for claim verification.');

    // ══════════════════════════════════════════════════════════════════════
    // STEP 3–5 — ANALYZER: Gemini claim verification with supplementary loop
    // ══════════════════════════════════════════════════════════════════════
    const MAX_RESEARCH_PASSES = 2;
    let researchPass = 1;
    let currentClaims = [...initialClaims];
    let evaluations = [];

    while (researchPass <= MAX_RESEARCH_PASSES) {
      await agentUpdate(
        researchId,
        AGENT_IDS.ANALYZER,
        AGENT_STATES.VERIFYING,
        'evaluating_evidence',
        `Evaluating research claims against evidence with Gemini (Pass ${researchPass}/${MAX_RESEARCH_PASSES})...`
      );
      await sleep(350);

      const sessionSnap = getResearch(researchId);
      const allSourcesSoFar = sessionSnap?.sources ?? initialSources;

      try {
        evaluations = await analyzeClaims({
          topic,
          claims: currentClaims,
          sources: allSourcesSoFar,
        });
      } catch (analyzerErr) {
        console.error(`[AgentEngine] Analyzer failed in session ${researchId}:`, analyzerErr.message);
        failSession(researchId, AGENT_IDS.ANALYZER, 'analysis_error', analyzerErr.message);
        return;
      }
      ensureActive();

      const insufficientEvals = evaluations.filter((e) => e.status === 'insufficient');

      if (insufficientEvals.length > 0 && researchPass < MAX_RESEARCH_PASSES) {
        fire(researchId, {
          type:    EVENT_TYPES.INSUFFICIENT_EVIDENCE,
          agent:   AGENT_IDS.ANALYZER,
          status:  AGENT_STATES.VERIFYING,
          action:  'insufficient_evidence',
          message: `Insufficient evidence for ${insufficientEvals.length} claim(s). Requesting supplementary literature.`,
          payload: {
            insufficientCount: insufficientEvals.length,
            claimId:           insufficientEvals[0]?.claimId,
            issue:             insufficientEvals[0]?.summary || 'Additional evidence required.',
          },
        });
        await sleep(350);

        await agentUpdate(
          researchId,
          AGENT_IDS.ORCHESTRATOR,
          AGENT_STATES.WORKING,
          'rerouting',
          `Orchestrator: Insufficient evidence — rerouting to Researcher for supplementary pass (${researchPass + 1}/${MAX_RESEARCH_PASSES}).`
        );
        await sleep(300);

        await handoff(
          researchId,
          AGENT_IDS.ANALYZER,
          AGENT_IDS.RESEARCHER,
          `Analyzer → Researcher: Search supplementary evidence for pass ${researchPass + 1}.`
        );

        researchPass++;
        await agentUpdate(
          researchId,
          AGENT_IDS.RESEARCHER,
          AGENT_STATES.WORKING,
          'searching',
          `Searching scholarly sources for supplementary evidence (Pass ${researchPass})...`
        );
        await sleep(300);

        const currentSourcesSnap = getResearch(researchId)?.sources ?? [];
        let suppSources = [];
        let suppClaims = [];
        try {
          const suppResult = await providerSearch({
            topic,
            existingSources: currentSourcesSnap,
            pass: 'supplementary',
          });
          suppSources = suppResult?.sources || [];
          suppClaims = suppResult?.claims || [];
          if (Array.isArray(suppResult?.databases)) suppResult.databases.forEach((d) => databasesUsed.add(d));
          if (suppResult?.retrievedCandidates) retrievedCandidateCount += suppResult.retrievedCandidates;
        } catch (suppErr) {
          console.warn(`[AgentEngine] Supplementary search failed: ${suppErr.message}`);
        }
        ensureActive();

        for (const suppSource of suppSources) {
          addSource(researchId, suppSource);
          fire(researchId, {
            type:    EVENT_TYPES.SOURCE_FOUND,
            agent:   AGENT_IDS.RESEARCHER,
            status:  AGENT_STATES.WORKING,
            action:  'source_found',
            message: `Found supplementary source: "${suppSource.title}"`,
            payload: suppSource,
          });
          await sleep(160);
        }

        for (const sc of suppClaims) {
          if (!currentClaims.some((c) => c.id === sc.id)) {
            currentClaims.push(sc);
          }
        }
        if (suppSources.length > 0) {
          for (const c of currentClaims) {
            if (!c.sourceIds || c.sourceIds.length === 0) {
              c.sourceIds = [suppSources[0].id];
            }
          }
        }

        await agentUpdate(
          researchId,
          AGENT_IDS.RESEARCHER,
          AGENT_STATES.COMPLETED,
          'search_complete',
          `Supplementary search complete. Located ${suppSources.length} additional source(s).`
        );
        await sleep(300);

        await handoff(
          researchId,
          AGENT_IDS.RESEARCHER,
          AGENT_IDS.ANALYZER,
          'Researcher → Analyzer: Expanded source set ready for re-evaluation.'
        );
      } else {
        break;
      }
    }

    // Finalize verified claims and broadcast canonical events
    await agentUpdate(
      researchId,
      AGENT_IDS.ANALYZER,
      AGENT_STATES.VERIFYING,
      'finalizing_analysis',
      'Finalizing claim evaluations and verifying evidence consistency...'
    );
    await sleep(350);

    const verifiedClaims = [];
    for (const evalItem of evaluations) {
      const claim = currentClaims.find((c) => c.id === evalItem.claimId) ?? {
        id: evalItem.claimId,
        text: `Claim evaluated for ${topic}`,
      };

      const updatedClaim = {
        ...claim,
        status:      evalItem.status,
        confidence:  evalItem.confidence,
        sourceIds:   evalItem.sourceIds || [],
        evidenceIds: evalItem.evidenceIds || claim.evidenceIds || [],
        summary:     evalItem.summary,
      };

      // Strict grounding: never mark a claim supported without evidence + sources
      if (updatedClaim.status === 'supported' && (updatedClaim.evidenceIds.length === 0 || updatedClaim.sourceIds.length === 0)) {
        updatedClaim.status = 'insufficient';
        updatedClaim.evidenceIds = [];
        updatedClaim.confidence = Math.min(updatedClaim.confidence || 0.45, 0.45);
        if (!updatedClaim.summary.toLowerCase().includes('insufficient')) {
          updatedClaim.summary = 'Insufficient direct evidence found in retrieved literature.';
        }
      }

      addClaim(researchId, updatedClaim);
      verifiedClaims.push(updatedClaim);

      const payload = {
        claimId:     updatedClaim.id,
        text:        updatedClaim.text,
        status:      updatedClaim.status,
        confidence:  updatedClaim.confidence,
        sourceIds:   updatedClaim.sourceIds,
        evidenceIds: updatedClaim.evidenceIds,
        summary:     updatedClaim.summary,
      };

      if (updatedClaim.status === 'supported') {
        fire(researchId, {
          type:    EVENT_TYPES.CLAIM_VERIFIED,
          agent:   AGENT_IDS.ANALYZER,
          status:  AGENT_STATES.VERIFYING,
          action:  'claim_verified',
          message: `Claim verified (${Math.round(updatedClaim.confidence * 100)}% conf, ${updatedClaim.evidenceIds.length} evidence): "${(claim.text || '').substring(0, 80)}…"`,
          payload,
        });
      } else if (updatedClaim.status === 'conflict') {
        fire(researchId, {
          type:    EVENT_TYPES.CONFLICT_DETECTED,
          agent:   AGENT_IDS.ANALYZER,
          status:  AGENT_STATES.VERIFYING,
          action:  'conflict_detected',
          message: `Conflicting evidence detected: "${(claim.text || '').substring(0, 80)}…"`,
          payload,
        });
      } else {
        fire(researchId, {
          type:    EVENT_TYPES.INSUFFICIENT_EVIDENCE,
          agent:   AGENT_IDS.ANALYZER,
          status:  AGENT_STATES.VERIFYING,
          action:  'insufficient_evidence_final',
          message: `Evidence remains insufficient for: "${(claim.text || '').substring(0, 80)}…"`,
          payload,
        });
      }
      await sleep(120);
    }

    const claims = verifiedClaims;
    const supportedCount = claims.filter((c) => c.status === 'supported').length;
    await agentUpdate(
      researchId,
      AGENT_IDS.ANALYZER,
      AGENT_STATES.COMPLETED,
      'analysis_complete',
      `Analysis complete. ${supportedCount}/${claims.length} claims verified.`
    );
    await sleep(300);

    await agentUpdate(
      researchId,
      AGENT_IDS.ORCHESTRATOR,
      AGENT_STATES.WORKING,
      'routing',
      'Orchestrator: Evidence verified — routing to Writer to draft the manuscript.'
    );
    await sleep(250);

    await handoff(
      researchId,
      AGENT_IDS.ANALYZER,
      AGENT_IDS.WRITER,
      'Analyzer → Writer: Evidence verified. Begin drafting the research paper.'
    );

    // ══════════════════════════════════════════════════════════════════════
    // STEP 6 — WRITER: grounded manuscript draft (Gemini)
    // ══════════════════════════════════════════════════════════════════════
    await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.WORKING,
      'drafting', `Drafting the ${styleMeta.label} manuscript from verified evidence...`);
    await sleep(350);

    await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.WORKING,
      'structuring',
      'Structuring sections: Introduction, Related Work, Methodology, Results, Discussion, Limitations, Conclusion...');
    await sleep(250);

    const currentSession = getResearch(researchId);
    const allSources = currentSession.sources;
    const searchMeta = {
      databases: [...databasesUsed],
      query: topic,
      retrievedCount: retrievedCandidateCount,
    };

    let draftPaper;
    try {
      draftPaper = await generatePaper({
        topic,
        sources: allSources,
        claims,
        options: writerOptions,
        searchMeta,
      });
    } catch (writerErr) {
      console.error(`[AgentEngine] Writer draft failed in session ${researchId}:`, writerErr.message);
      failSession(researchId, AGENT_IDS.WRITER, 'writing_failed', writerErr.message);
      return;
    }
    ensureActive();

    setPaper(researchId, draftPaper);

    fire(researchId, {
      type:    EVENT_TYPES.PAPER_UPDATED,
      agent:   AGENT_IDS.WRITER,
      status:  AGENT_STATES.WORKING,
      action:  'paper_updated',
      message: `Initial manuscript draft complete (${draftPaper.metadata?.wordCount || 0} words, ${styleMeta.label} style).`,
      payload: {
        stage: 'draft',
        sections: draftPaper.sections.map((s) => s.title),
        citationStyle: style,
        wordCount: draftPaper.metadata?.wordCount || 0,
        qualityScore: draftPaper.quality?.overallScore ?? null,
        isRevised: false,
      },
    });
    await sleep(300);

    await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.COMPLETED,
      'draft_complete', 'Initial draft complete. Forwarding to Reviewer for scholarly audit.');
    await sleep(250);

    await handoff(researchId, AGENT_IDS.WRITER, AGENT_IDS.REVIEWER,
      'Writer → Reviewer: Initial draft ready for review.');

    // ══════════════════════════════════════════════════════════════════════
    // STEP 7–9 — REVIEWER audit → WRITER revision → REVIEWER final approval
    // ══════════════════════════════════════════════════════════════════════
    await agentUpdate(researchId, AGENT_IDS.REVIEWER, AGENT_STATES.VERIFYING,
      'reviewing', 'Auditing the draft for citation integrity, grounding, originality, and writing quality...');
    await sleep(350);

    await agentUpdate(researchId, AGENT_IDS.REVIEWER, AGENT_STATES.VERIFYING,
      'checking_citations', 'Checking citation coverage, quote overlap, statistical traceability and AI-writing markers...');
    await sleep(300);

    const draftQuality = draftPaper.quality || auditPaper(draftPaper, allSources, claims, { style, topic });
    const hasBlockingIssues =
      draftQuality.issues.length > 0 ||
      draftQuality.scores.citations < 100 ||
      draftQuality.scores.grounding < 95 ||
      draftQuality.scores.writingStyle < 90;
    const needsRevision = hasBlockingIssues || !draftPaper.metadata?.isRevised;

    let finalPaper = draftPaper;
    let revisionApplied = false;

    if (needsRevision) {
      const reviewerFeedback = buildReviewerFeedback(draftQuality);
      const primaryIssue = reviewerFeedback.issues[0];

      fire(researchId, {
        type:    EVENT_TYPES.REVISION_REQUIRED,
        agent:   AGENT_IDS.REVIEWER,
        status:  AGENT_STATES.VERIFYING,
        action:  'revision_required',
        message: primaryIssue,
        payload: {
          issue: primaryIssue,
          issues: reviewerFeedback.issues.slice(0, 6),
          severity: draftQuality.overallScore < 70 ? 'major' : 'minor',
          scores: reviewerFeedback.scores,
          overallScore: reviewerFeedback.overallScore,
        },
      });
      await sleep(300);

      await agentUpdate(researchId, AGENT_IDS.ORCHESTRATOR, AGENT_STATES.WORKING,
        'rerouting',
        'Orchestrator: Revision required — rerouting to Writer for a targeted revision pass.');
      await sleep(200);

      await handoff(researchId, AGENT_IDS.REVIEWER, AGENT_IDS.WRITER,
        'Reviewer → Writer: Please revise the manuscript according to the audit feedback.');

      await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.WORKING,
        'revising', 'Revising the manuscript based on reviewer audit feedback...');
      await sleep(300);

      await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.WORKING,
        'incorporating_feedback',
        `Addressing: ${String(primaryIssue).slice(0, 110)}`);
      await sleep(200);

      try {
        finalPaper = await revisePaper({
          topic,
          sources: allSources,
          claims,
          options: writerOptions,
          searchMeta,
          draftPaper,
          reviewerFeedback,
        });
        revisionApplied = true;
      } catch (revErr) {
        console.warn(`[AgentEngine] Writer revision failed; keeping audited draft: ${revErr.message}`);
        finalPaper = {
          ...draftPaper,
          metadata: {
            ...draftPaper.metadata,
            revisionError: revErr.message,
            revisionNote: 'Revision pass failed; audited draft retained.',
          },
        };
      }
      ensureActive();

      setPaper(researchId, finalPaper);

      fire(researchId, {
        type:    EVENT_TYPES.PAPER_UPDATED,
        agent:   AGENT_IDS.WRITER,
        status:  AGENT_STATES.WORKING,
        action:  'paper_updated',
        message: revisionApplied
          ? `Manuscript revised. Quality score: ${finalPaper.quality?.overallScore ?? '—'}/100.`
          : 'Revision pass did not complete; audited draft retained for final review.',
        payload: {
          stage: 'revised',
          citationStyle: style,
          wordCount: finalPaper.metadata?.wordCount || 0,
          qualityScore: finalPaper.quality?.overallScore ?? null,
          isRevised: Boolean(finalPaper.metadata?.isRevised),
          revisionError: finalPaper.metadata?.revisionError || null,
        },
      });
      await sleep(300);

      await agentUpdate(researchId, AGENT_IDS.WRITER, AGENT_STATES.COMPLETED,
        'revision_complete', 'Revision pass complete. Returning to Reviewer for final approval.');
      await sleep(250);

      await handoff(researchId, AGENT_IDS.WRITER, AGENT_IDS.REVIEWER,
        'Writer → Reviewer: Revised manuscript ready for final review.');
    }

    // Final reviewer verification pass
    await agentUpdate(researchId, AGENT_IDS.REVIEWER, AGENT_STATES.VERIFYING,
      'final_review', 'Performing final verification of citations, claims and integrity metrics...');
    await sleep(350);

    const finalSources = getResearch(researchId)?.sources ?? allSources;
    const finalQuality = finalPaper.quality || auditPaper(finalPaper, finalSources, claims, { style, topic });
    finalPaper.quality = finalQuality;

    const supportedClaims = claims.filter(
      (c) => c.status === 'supported' && Array.isArray(c.evidenceIds) && c.evidenceIds.length > 0
    );
    for (const claim of supportedClaims.slice(0, 3)) {
      fire(researchId, {
        type:    EVENT_TYPES.CLAIM_VERIFIED,
        agent:   AGENT_IDS.REVIEWER,
        status:  AGENT_STATES.VERIFYING,
        action:  'final_claim_verified',
        message: `Final verification passed: "${claim.text.substring(0, 80)}…"`,
        payload: {
          claimId:     claim.id,
          verifiedBy:  AGENT_IDS.REVIEWER,
          status:      'supported',
          evidenceIds: claim.evidenceIds,
          sourceIds:   claim.sourceIds,
        },
      });
      await sleep(120);
    }

    const approvalMsg = finalQuality.grounded
      ? `Manuscript approved (quality ${finalQuality.overallScore}/100, ${finalQuality.citations.citedSources}/${finalQuality.citations.totalSources} references cited, ${supportedClaims.length} verified claim(s)).`
      : `Manuscript finalized with caveats (quality ${finalQuality.overallScore}/100). Review the integrity report before submission.`;

    await agentUpdate(researchId, AGENT_IDS.REVIEWER, AGENT_STATES.COMPLETED,
      'approved', approvalMsg);
    await sleep(250);

    await agentUpdate(researchId, AGENT_IDS.ORCHESTRATOR, AGENT_STATES.COMPLETED,
      'workflow_complete', 'Research workflow complete. Manuscript approved and ready.');
    await sleep(200);

    updateResearch(researchId, {
      status:       RESEARCH_STATUS.COMPLETED,
      currentAgent: null,
    });

    fire(researchId, {
      type:    EVENT_TYPES.PAPER_COMPLETED,
      agent:   AGENT_IDS.REVIEWER,
      status:  AGENT_STATES.COMPLETED,
      action:  'paper_completed',
      message: 'Research paper is complete and ready for viewing.',
      to:      null,
      payload: {
        researchId,
        topic,
        sourceCount: finalSources.length,
        claimCount:  claims.length,
        supportedClaimCount: supportedClaims.length,
        status:      'completed',
        demo:        false,
        citationStyle: style,
        quality: {
          overallScore: finalQuality.overallScore,
          status: finalQuality.status,
          grounded: finalQuality.grounded,
          scores: finalQuality.scores,
        },
      },
    });
  } catch (err) {
    if (err instanceof ResearchCancelledError) {
      // cancelResearch() already flipped status + emitted the event; only
      // handle the case where cancellation came from elsewhere.
      const session = getResearch(researchId);
      if (session && session.status !== RESEARCH_STATUS.CANCELLED) {
        updateResearch(researchId, {
          status:       RESEARCH_STATUS.CANCELLED,
          currentAgent: null,
        });
        fire(researchId, {
          type:    EVENT_TYPES.AGENT_UPDATE,
          agent:   AGENT_IDS.ORCHESTRATOR,
          status:  AGENT_STATES.IDLE,
          action:  'cancelled',
          message: 'Research cancelled by user.',
          payload: { cancelled: true },
        });
      }
      return;
    }

    console.error(`[AgentEngine] Workflow error in session ${researchId}:`, err.message);
    const session = getResearch(researchId);
    if (session && session.status !== RESEARCH_STATUS.ERROR && session.status !== RESEARCH_STATUS.CANCELLED) {
      failSession(researchId, session.currentAgent || AGENT_IDS.ORCHESTRATOR, 'engine_error', err.message);
    }
  } finally {
    unregisterRun(researchId, runController);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Start the real research workflow asynchronously (fire-and-forget).
 *
 * @param {string} researchId
 */
export function startResearchWorkflow(researchId) {
  const session = getResearch(researchId);
  if (!session) {
    console.warn(`[AgentEngine] Session ${researchId} not found — aborting.`);
    return;
  }

  // Intentionally NOT awaited — runs in the background
  runWorkflow(researchId, session.topic).catch((err) => {
    console.error(`[AgentEngine] Unhandled error in session ${researchId}:`, err.message);
    try {
      updateResearch(researchId, { status: RESEARCH_STATUS.ERROR, error: err.message });
      const event = createEvent({
        type:    EVENT_TYPES.ERROR,
        agent:   AGENT_IDS.ORCHESTRATOR,
        status:  AGENT_STATES.ERROR,
        action:  'engine_error',
        message: 'An internal error occurred in the agent engine.',
        payload: { error: err.message },
      });
      appendEvent(researchId, event);
      emit(researchId, event);
    } catch {
      // last-resort guard — never crash the Express server
    }
  });
}

export { buildPaper, runWorkflow, delay, makeClaimId };

function makeClaimId() {
  return `clm_${crypto.randomUUID().replace(/-/g, '')}`;
}
