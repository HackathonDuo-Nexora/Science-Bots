/**
 * features.test.js
 *
 * Covers the product features:
 *  - Session history listing, filtering, summaries and deletion
 *  - Cooperative run cancellation
 *  - Manuscript export in Markdown, BibTeX, JSON, LaTeX and HTML
 *  - HTTP endpoints (list / cancel / delete / export / validation / health)
 *  - Citation-style selection
 *  - Session progress tracking
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createResearch,
  getResearch,
  updateResearch,
  addSource,
  addClaim,
  setPaper,
  appendEvent,
  listResearch,
  summarizeResearch,
  deleteResearch,
  clearAllResearch,
  RESEARCH_STATUS,
} from '../src/services/researchService.js';
import { createEvent, EVENT_TYPES } from '../src/services/eventService.js';
import {
  runWorkflow,
  cancelResearch,
  isResearchRunning,
  buildPaper,
} from '../src/services/agentEngine.js';
import {
  paperToMarkdown,
  paperToBibTeX,
  paperToJson,
  paperToLatex,
  paperToHtml,
  paperSlug,
} from '../src/services/paperExport.js';
import { STYLE_IDS, sanitizeCitations } from '../src/services/citationStyles.js';

const DUMMY_SOURCES = [
  {
    id: 'src_1',
    title: 'Graph Neural Networks for Molecular Property Prediction',
    url: 'https://doi.org/10.1000/gnn',
    authors: ['Jane Doe', 'John Smith'],
    year: 2024,
    venue: 'Journal of Chemical Informatics',
    volume: '12',
    issue: '3',
    firstPage: '100',
    lastPage: '115',
    doi: '10.1000/gnn',
    publicationType: 'article',
    sourceType: 'academic',
    demo: false,
  },
  {
    id: 'src_2',
    title: 'Reinforcement Learning in Drug Discovery',
    url: 'https://arxiv.org/abs/2401.00001',
    authors: ['Ada Lovelace'],
    year: 2023,
    venue: 'arXiv',
    publicationType: 'preprint',
    sourceType: 'academic',
    demo: false,
  },
];

const DUMMY_CLAIMS = [
  {
    id: 'clm_1',
    text: 'GNNs improve molecular property prediction accuracy.',
    status: 'supported',
    confidence: 0.91,
    sourceIds: ['src_1'],
    evidenceIds: ['ev_1'],
    summary: 'Direct empirical benchmarking confirms improvement.',
  },
  {
    id: 'clm_2',
    text: 'RL agents discover novel drug candidates.',
    status: 'insufficient',
    confidence: 0.35,
    sourceIds: ['src_2'],
    evidenceIds: [],
    summary: 'Insufficient direct evidence in retrieved literature.',
  },
];

function makeCompletedSession(topic = 'Graph Neural Networks in Drug Discovery', style = 'ieee') {
  const session = createResearch(topic, { style });
  for (const source of DUMMY_SOURCES) addSource(session.id, source);
  const paper = buildPaper(topic, DUMMY_SOURCES, DUMMY_CLAIMS, true, { style });
  setPaper(session.id, paper);
  updateResearch(session.id, { status: RESEARCH_STATUS.COMPLETED });
  return { session, paper };
}

describe('Manuscript Export Serializers', () => {
  test('Markdown export contains metadata, manuscript sections, claim verification and references', () => {
    const paper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, true, { style: 'ieee' });
    const md = paperToMarkdown(paper, DUMMY_SOURCES);

    assert.ok(md.includes('# Graph Neural Networks: A Literature-Based Synthesis'));
    assert.ok(md.includes('## Abstract'));
    assert.ok(md.includes('## 1. Introduction'));
    assert.ok(md.includes('## Appendix A. Claim Verification'));
    assert.ok(md.includes('## References'));
    assert.ok(md.includes('**Supported**'));
    assert.ok(md.includes('Insufficient evidence / unverified'));
    assert.ok(md.includes('J. Doe and J. Smith'));
    assert.ok(md.includes('doi: 10.1000/gnn'));
    assert.ok(md.includes('## Appendix B. Scholarly Integrity Audit'));
  });

  test('BibTeX export renders valid entries with unique citation keys and no demo notes', () => {
    const paper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'ieee' });
    const bib = paperToBibTeX(paper, DUMMY_SOURCES);

    assert.match(bib, /@article\{doe2024,/);
    assert.match(bib, /@misc\{lovelace2023,/);
    assert.ok(bib.includes('author = {Jane Doe and John Smith}'));
    assert.ok(bib.includes('journal = {Journal of Chemical Informatics}'));
    assert.ok(bib.includes('doi = {10.1000/gnn}'));
    assert.ok(bib.includes('url = {https://doi.org/10.1000/gnn}'));
    assert.ok(!/DEMO/i.test(bib), 'BibTeX must not contain demo markers');
    assert.equal((bib.match(/^@/gm) || []).length, 2);
  });

  test('JSON export is valid JSON containing sections, quality report, sources and claims', () => {
    const paper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'ieee' });
    const parsed = JSON.parse(paperToJson(paper, DUMMY_SOURCES));
    assert.equal(parsed.title, paper.title);
    assert.equal(parsed.sources.length, 2);
    assert.equal(parsed.claims.length, 2);
    assert.equal(parsed.citationStyle, 'ieee');
    assert.ok(Array.isArray(parsed.sections) && parsed.sections.length >= 4);
    assert.ok(parsed.quality && typeof parsed.quality.overallScore === 'number');
    assert.equal(parsed.metadata.topic, 'Graph Neural Networks');
  });

  test('LaTeX export produces a compilable manuscript with document class, sections and bibliography', () => {
    const ieeePaper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'ieee' });
    const tex = paperToLatex(ieeePaper, DUMMY_SOURCES);

    assert.ok(tex.includes('\\documentclass[conference]{IEEEtran}'));
    assert.ok(tex.includes('\\begin{document}'));
    assert.ok(tex.includes('\\end{document}'));
    assert.ok(tex.includes('\\begin{abstract}'));
    assert.ok(tex.includes('\\begin{thebibliography}{2}'));
    assert.ok(tex.includes('\\bibitem{ref1}'));
    assert.ok(tex.includes('J. Doe and J. Smith'));
    assert.ok(tex.includes('\\section{Introduction}'));

    const apaPaper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'apa' });
    const apaTex = paperToLatex(apaPaper, DUMMY_SOURCES);
    assert.ok(apaTex.includes('\\documentclass[12pt]{article}'));
    assert.ok(apaTex.includes('Doe, J.'));

    const acmPaper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'acm' });
    assert.ok(paperToLatex(acmPaper, DUMMY_SOURCES).includes('\\documentclass[sigconf]{acmart}'));
  });

  test('HTML export produces a standalone print-ready manuscript', () => {
    const paper = buildPaper('Graph Neural Networks', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'ieee' });
    const html = paperToHtml(paper, DUMMY_SOURCES);

    assert.ok(html.startsWith('<!DOCTYPE html>'));
    assert.ok(html.includes('<title>Graph Neural Networks'));
    assert.ok(html.includes('column-count: 2'));
    assert.ok(html.includes('@media print'));
    assert.ok(html.includes('Appendix B. Scholarly Integrity Audit'));
    assert.ok(html.includes('J. Doe and J. Smith'));
    assert.ok(!/DEMO MODE/i.test(html));
    // HTML-escapes content
    const escaped = paperToHtml(buildPaper('<script>alert(1)</script>', [], [], false), []);
    assert.ok(!escaped.includes('<script>alert(1)</script>'));
  });

  test('paperSlug produces filesystem-safe names', () => {
    assert.equal(paperSlug('[DEMO] AI in Healthcare!'), 'ai_in_healthcare');
    assert.equal(paperSlug(''), 'science_bots_paper');
  });

  test('Supported citation styles are exposed', () => {
    assert.deepEqual(STYLE_IDS, ['ieee', 'apa', 'acm', 'springer']);
  });

  test('sanitizeCitations strips citations that do not map to a retrieved source', () => {
    const ieee = sanitizeCitations('Evidence supports this [1], [4], [7] and [2]–[3].', DUMMY_SOURCES, 'ieee');
    assert.equal(ieee.text, 'Evidence supports this [1] and [2].');
    assert.ok(ieee.removed.length > 0);

    const apa = sanitizeCitations('Findings agree (Doe & Smith, 2024) and disagree (Fake, 2099).', DUMMY_SOURCES, 'apa');
    assert.ok(apa.text.includes('(Doe & Smith, 2024)'));
    assert.ok(!apa.text.includes('Fake'));
  });
});

describe('Research Session History & Progress', () => {
  test('listResearch returns newest first, filters by status and query, and summarizes', () => {
    clearAllResearch();
    const a = createResearch('Alpha Topic');
    const b = createResearch('Beta Topic', { style: 'apa' });
    for (const source of DUMMY_SOURCES) addSource(b.id, source);
    for (const claim of DUMMY_CLAIMS) addClaim(b.id, claim);
    setPaper(b.id, buildPaper('Beta Topic', DUMMY_SOURCES, DUMMY_CLAIMS, false, { style: 'apa' }));
    updateResearch(b.id, { status: RESEARCH_STATUS.COMPLETED });

    updateResearch(a.id, { updatedAt: '2026-01-01T00:00:00.000Z' });
    updateResearch(b.id, { updatedAt: '2026-01-02T00:00:00.000Z' });

    const all = listResearch();
    assert.equal(all.length, 2);
    assert.equal(all[0].id, b.id, 'most recently updated should come first');

    const completed = listResearch({ status: 'completed' });
    assert.equal(completed.length, 1);
    assert.equal(completed[0].id, b.id);

    const searched = listResearch({ q: 'alpha' });
    assert.equal(searched.length, 1);
    assert.equal(searched[0].id, a.id);

    const summary = summarizeResearch(getResearch(b.id));
    assert.equal(summary.hasPaper, true);
    assert.equal(summary.sourceCount, 2);
    assert.equal(summary.claimCount, 2);
    assert.equal(summary.supportedClaimCount, 1);
    assert.equal(summary.style, 'apa');
    assert.equal(summary.citationStyle, 'apa');
    assert.ok(typeof summary.qualityScore === 'number');

    assert.equal(deleteResearch(a.id), true);
    assert.equal(getResearch(a.id), undefined);
    assert.equal(deleteResearch('does_not_exist'), false);
    clearAllResearch();
  });

  test('appendEvent advances progress monotonically and reaches 100 on paper_completed', () => {
    const session = createResearch('Progress Topic');
    updateResearch(session.id, { status: RESEARCH_STATUS.RUNNING });
    const before = session.progress;
    appendEvent(session.id, createEvent({ type: EVENT_TYPES.SOURCE_FOUND, message: 'source' }));
    const afterSource = session.progress;
    assert.ok(afterSource > before, 'progress should advance');
    appendEvent(session.id, createEvent({ type: EVENT_TYPES.PAPER_COMPLETED, message: 'done' }));
    assert.equal(session.progress, 100);
    deleteResearch(session.id);
  });
});

describe('Run Cancellation', () => {
  test('cancelResearch interrupts a running workflow and prevents paper completion', async () => {
    const session = createResearch('Cancellation Test Topic');

    try {
      const runPromise = runWorkflow(session.id, session.topic);
      await new Promise((r) => setTimeout(r, 150));
      assert.equal(isResearchRunning(session.id), true);

      const cancelled = cancelResearch(session.id);
      assert.equal(cancelled, true);

      await Promise.race([
        runPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('workflow did not stop')), 3000)),
      ]);

      const updated = getResearch(session.id);
      assert.equal(updated.status, RESEARCH_STATUS.CANCELLED);
      assert.equal(updated.paper, null);
      assert.equal(updated.events.some((e) => e.type === EVENT_TYPES.PAPER_COMPLETED), false);
      assert.equal(updated.events.some((e) => e.action === 'cancelled'), true);
      assert.equal(isResearchRunning(session.id), false);

      assert.equal(cancelResearch(session.id), false);
    } finally {
      deleteResearch(session.id);
    }
  });
});

describe('HTTP API Endpoints', () => {
  test('list/cancel/delete/export routes and validation behave correctly', async () => {
    const { app } = await import('../src/server.js');
    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    try {
      // Health
      const healthRes = await fetch(`${base}/api/health`);
      assert.equal(healthRes.status, 200);
      const health = await healthRes.json();
      assert.equal(health.success, true);
      assert.equal(health.mode, 'real');
      assert.equal(typeof health.activeSessions, 'number');

      // Validation
      const emptyRes = await fetch(`${base}/api/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: '   ' }),
      });
      assert.equal(emptyRes.status, 400);

      const longRes = await fetch(`${base}/api/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'x'.repeat(301) }),
      });
      assert.equal(longRes.status, 400);

      const badStyleRes = await fetch(`${base}/api/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'Valid Topic', style: 'harvard' }),
      });
      assert.equal(badStyleRes.status, 400);

      // Start (with APA style) then cancel before retrieval begins
      const startRes = await fetch(`${base}/api/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'HTTP Cancellation Feature', style: 'apa', authorName: 'A. Researcher' }),
      });
      assert.equal(startRes.status, 201);
      const started = await startRes.json();
      assert.ok(started.researchId);
      assert.equal(started.mode, 'real');
      assert.equal(started.citationStyle, 'apa');

      const cancelRes = await fetch(`${base}/api/research/${started.researchId}/cancel`, { method: 'POST' });
      assert.equal(cancelRes.status, 200);
      const cancelBody = await cancelRes.json();
      assert.equal(cancelBody.cancelled, true);

      const stateRes = await fetch(`${base}/api/research/${started.researchId}`);
      const stateBody = await stateRes.json();
      assert.equal(stateBody.research.status, RESEARCH_STATUS.CANCELLED);
      assert.equal(stateBody.research.style, 'apa');

      // Cancelling a terminal session returns 409
      const againRes = await fetch(`${base}/api/research/${started.researchId}/cancel`, { method: 'POST' });
      assert.equal(againRes.status, 409);

      // Delete
      const delRes = await fetch(`${base}/api/research/${started.researchId}`, { method: 'DELETE' });
      assert.equal(delRes.status, 200);
      const missingRes = await fetch(`${base}/api/research/${started.researchId}`);
      assert.equal(missingRes.status, 404);

      // Completed session + history + export
      const { session } = makeCompletedSession('HTTP Export Topic');

      const listRes = await fetch(`${base}/api/research?status=completed`);
      const listBody = await listRes.json();
      assert.equal(listBody.success, true);
      assert.ok(listBody.research.some((r) => r.id === session.id));

      const mdRes = await fetch(`${base}/api/research/${session.id}/export?format=markdown`);
      assert.equal(mdRes.status, 200);
      assert.ok((mdRes.headers.get('content-disposition') || '').includes('attachment'));
      const md = await mdRes.text();
      assert.ok(md.includes('## Abstract'));

      const bibRes = await fetch(`${base}/api/research/${session.id}/export?format=bibtex`);
      assert.equal(bibRes.status, 200);
      const bib = await bibRes.text();
      assert.ok(bib.includes('@'));

      const jsonRes = await fetch(`${base}/api/research/${session.id}/export?format=json`);
      const parsed = await jsonRes.json();
      assert.equal(parsed.sources.length, 2);

      const texRes = await fetch(`${base}/api/research/${session.id}/export?format=latex`);
      assert.equal(texRes.status, 200);
      assert.ok((await texRes.text()).includes('\\documentclass'));

      const htmlRes = await fetch(`${base}/api/research/${session.id}/export?format=html`);
      assert.equal(htmlRes.status, 200);
      assert.ok((await htmlRes.text()).includes('<!DOCTYPE html>'));

      const badFormat = await fetch(`${base}/api/research/${session.id}/export?format=exe`);
      assert.equal(badFormat.status, 400);

      deleteResearch(session.id);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
