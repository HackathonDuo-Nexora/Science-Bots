/**
 * pipeline.test.js
 *
 * Automated test suite covering the Science Bots backend pipeline:
 * 1. Real-only paper builder & distinction (no demo path).
 * 2. Provider selection is always real, with honest error reporting.
 * 3. Gemini Analyzer grounding validation & error safety.
 * 4. Research session & paper storage lifecycle.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildPaper } from '../src/services/agentEngine.js';
import {
  getResearchMode,
  shouldFallbackToDemo,
  search as providerSearch,
} from '../src/services/research/researchProvider.js';
import {
  validateAndRepairResults,
  sanitizeErrorMessage,
  analyzeClaims,
} from '../src/services/analyzerService.js';
import {
  createResearch,
  getResearch,
  setPaper,
  updateResearch,
  RESEARCH_STATUS,
} from '../src/services/researchService.js';

describe('1. Paper Builder (real-only)', () => {
  const dummySources = [
    {
      id: 'src_1',
      title: 'Real Machine Learning Paper',
      url: 'https://doi.org/10.1000/182',
      domain: 'doi.org',
      sourceType: 'academic',
      authors: ['Jane Doe', 'John Smith'],
      year: 2024,
      venue: 'Journal of Machine Learning',
      demo: false,
    },
    {
      id: 'src_2',
      title: 'Neural Networks in Practice',
      url: 'https://arxiv.org/abs/2101.00000',
      domain: 'arxiv.org',
      sourceType: 'academic',
      authors: ['Ada Lovelace'],
      year: 2023,
      venue: 'arXiv',
      publicationType: 'preprint',
      demo: false,
    },
  ];

  const dummyClaims = [
    {
      id: 'clm_1',
      text: 'Neural architectures improve accuracy significantly.',
      status: 'supported',
      confidence: 0.91,
      sourceIds: ['src_1'],
      evidenceIds: ['ev_1'],
      summary: 'Supported by empirical benchmarking in source 1.',
    },
    {
      id: 'clm_2',
      text: 'Training requires scalable compute resources.',
      status: 'supported',
      confidence: 0.88,
      sourceIds: ['src_2'],
      evidenceIds: ['ev_2'],
      summary: 'Demonstrated in literature source 2.',
    },
  ];

  test('Paper builder produces grounded real research without any [DEMO] markings', () => {
    const paper = buildPaper('AI in Healthcare', dummySources, dummyClaims, false, { style: 'ieee' });

    assert.equal(paper.metadata.demo, false);
    assert.ok(paper.metadata.agentSystem.includes('Real Research'));
    assert.ok(!paper.title.includes('[DEMO]'), 'Title should not contain [DEMO]');
    assert.ok(!paper.abstract.includes('[DEMO'), 'Abstract should not contain [DEMO]');
    assert.ok(paper.introduction.length > 0);
    assert.ok(paper.sections.length >= 4);
    assert.ok(paper.references[0].startsWith('[1]'), 'IEEE references should be numbered [1]');
    assert.equal(paper.citationStyle, 'ieee');
    assert.equal(paper.metadata.sourceCount, 2);
    assert.equal(paper.metadata.claimCount, 2);
    assert.ok(paper.quality, 'Paper should carry an integrity audit');
  });

  test('Legacy boolean 5th argument is ignored (no demo mode can be requested)', () => {
    const paper = buildPaper('AI in Healthcare', dummySources, dummyClaims, false, true);
    assert.equal(paper.metadata.demo, false);
    assert.ok(!paper.title.includes('[DEMO]'));
  });

  test('Reviewer revision flag updates metadata and notes in deterministic builder', () => {
    const initialPaper = buildPaper('AI in Healthcare', dummySources, dummyClaims, false);
    const revisedPaper = buildPaper('AI in Healthcare', dummySources, dummyClaims, true);

    assert.equal(initialPaper.metadata.isRevised, false);
    assert.equal(revisedPaper.metadata.isRevised, true);
    assert.ok(revisedPaper.sections.some((s) => /Reviewer feedback has been incorporated/i.test(s.content)));
  });

  test('APA citation style renders author-year references', () => {
    const paper = buildPaper('AI in Healthcare', dummySources, dummyClaims, false, { style: 'apa' });
    assert.equal(paper.citationStyle, 'apa');
    assert.ok(paper.references[0].includes('Doe, J.'));
    assert.ok(paper.references[0].includes('(2024).'));
  });
});

describe('2. Provider Selection & Real-Only Behavior', () => {
  test('getResearchMode always returns real and demo fallback is disabled', () => {
    const originalMode = process.env.RESEARCH_MODE;
    const originalFallback = process.env.RESEARCH_FALLBACK_TO_DEMO;
    try {
      process.env.RESEARCH_MODE = 'demo';
      process.env.RESEARCH_FALLBACK_TO_DEMO = 'true';
      assert.equal(getResearchMode(), 'real');
      assert.equal(shouldFallbackToDemo(), false);
    } finally {
      process.env.RESEARCH_MODE = originalMode;
      process.env.RESEARCH_FALLBACK_TO_DEMO = originalFallback;
    }
  });

  test('Provider reports honest error and never returns demo sources on invalid query', async () => {
    const result = await providerSearch({ topic: '   ', pass: 'initial' });

    assert.equal(result.mode, 'real');
    assert.equal(result.usedFallback, false);
    assert.equal(result.sources.length, 0);
    assert.ok(result.error);
    assert.ok(!result.sources.some((s) => s.demo === true));
  });
});

describe('3. Analyzer Grounding & Error Safety', () => {
  const testSources = [
    { id: 'src_real_1', title: 'Paper 1', url: 'https://example.com/1' },
    { id: 'src_real_2', title: 'Paper 2', url: 'https://example.com/2' },
  ];

  const testClaims = [
    { id: 'clm_1', text: 'Claim 1' },
    { id: 'clm_2', text: 'Claim 2' },
  ];

  test('validateAndRepairResults enforces strict grounding on supported claims', () => {
    const rawModelOutput = [
      {
        claimId: 'clm_1',
        status: 'supported',
        confidence: 0.9,
        sourceIds: ['src_real_1'],
        summary: 'Direct evidence found.',
      },
      {
        claimId: 'clm_2',
        status: 'supported',
        confidence: 0.95,
        sourceIds: ['src_hallucinated_999'],
        summary: 'Supported by outside knowledge.',
      },
    ];

    const results = validateAndRepairResults(rawModelOutput, testClaims, testSources);

    assert.equal(results[0].status, 'supported');
    assert.deepEqual(results[0].sourceIds, ['src_real_1']);

    assert.equal(results[1].status, 'insufficient');
    assert.deepEqual(results[1].sourceIds, []);
  });

  test('validateAndRepairResults clamps confidence and rejects unknown claims', () => {
    const rawModelOutput = [
      {
        claimId: 'clm_unknown_123',
        status: 'supported',
        confidence: 2.5,
        sourceIds: ['src_real_1'],
      },
      {
        claimId: 'clm_1',
        status: 'supported',
        confidence: 1.8,
        sourceIds: ['src_real_1'],
      },
    ];

    const results = validateAndRepairResults(rawModelOutput, testClaims, testSources);

    assert.equal(results.length, 2);
    assert.equal(results[0].claimId, 'clm_1');
    assert.equal(results[0].confidence, 1.0);

    assert.equal(results[1].claimId, 'clm_2');
    assert.equal(results[1].status, 'insufficient');
  });

  test('sanitizeErrorMessage strips API keys and query tokens', () => {
    const fakeKey = 'AIzaSyA_FakeSecretKey1234567890';
    const dirty = `Failed calling https://api.google.com/model?key=${fakeKey}&debug=true: ${fakeKey}`;
    const clean = sanitizeErrorMessage(dirty, fakeKey);

    assert.ok(!clean.includes(fakeKey), 'Cleaned message must not contain secret key');
    assert.ok(clean.includes('[REDACTED]'));
  });

  test('analyzeClaims throws clear error without key and does not fabricate supported claims', async () => {
    const oldKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      await assert.rejects(
        async () => {
          await analyzeClaims({
            topic: 'Quantum Computing',
            claims: testClaims,
            sources: testSources,
          });
        },
        /GEMINI_API_KEY is not configured/
      );
    } finally {
      if (oldKey !== undefined) process.env.GEMINI_API_KEY = oldKey;
    }
  });
});

describe('4. Research Session & Paper Storage Endpoint Lifecycle', () => {
  test('Paper is properly stored in research state and retrievable', () => {
    const session = createResearch('Quantum Cryptography', { style: 'ieee' });
    assert.equal(session.status, RESEARCH_STATUS.STARTING);
    assert.equal(session.paper, null);
    assert.equal(session.style, 'ieee');

    const paper = buildPaper(session.topic, [], [], false, { style: 'ieee' });
    setPaper(session.id, paper);

    const retrieved = getResearch(session.id);
    assert.ok(retrieved.paper);
    assert.equal(retrieved.paper.metadata.topic, 'Quantum Cryptography');
  });

  test('Failed session updates state to error and does not produce a paper', () => {
    const session = createResearch('Failing Session Topic');
    updateResearch(session.id, { status: RESEARCH_STATUS.ERROR });

    const retrieved = getResearch(session.id);
    assert.equal(retrieved.status, RESEARCH_STATUS.ERROR);
    assert.equal(retrieved.paper, null);
  });
});
