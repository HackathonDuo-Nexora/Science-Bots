/**
 * scholarlyQuality.test.js
 *
 * Unit tests for the publication-grade research additions:
 *  - Citation style formatting (IEEE, APA 7, ACM, Springer)
 *  - Citation sanitisation against the retrieved corpus
 *  - Deterministic scholarly quality audit (grounding, originality, style)
 *  - Writer service validation and honest failure without an API key
 *  - Retrieval ranking relevance and claim extraction from real abstracts
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatReference,
  formatAuthors,
  buildCitationLabels,
  formatReferenceList,
  normalizeStyle,
} from '../src/services/citationStyles.js';
import { auditPaper, checkOriginality, auditWritingStyle } from '../src/services/qualityAudit.js';
import {
  assemblePaper,
  buildDeterministicPaper,
  generatePaper,
  revisePaper,
} from '../src/services/writerService.js';
import {
  calculateRelevance,
  searchOpenAlex,
} from '../src/services/research/realResearchProvider.js';

const SOURCES = [
  {
    id: 'src_1',
    title: 'Graph Neural Networks for Molecular Property Prediction',
    authors: ['Jane Doe', 'John Smith'],
    year: 2024,
    venue: 'Journal of Cheminformatics',
    volume: '16',
    issue: '2',
    firstPage: '101',
    lastPage: '118',
    doi: '10.1000/gnn',
    url: 'https://doi.org/10.1000/gnn',
    publicationType: 'article',
    abstract: 'Graph neural networks improve molecular property prediction across benchmark chemistry datasets with careful feature construction and ensemble averaging.',
  },
  {
    id: 'src_2',
    title: 'Message Passing Architectures for Molecular Graphs',
    authors: ['Ada Lovelace'],
    year: 2023,
    venue: 'Proceedings of the Conference on Machine Learning in Chemistry',
    firstPage: '45',
    lastPage: '58',
    doi: '10.1000/mp',
    url: 'https://doi.org/10.1000/mp',
    publicationType: 'conference',
    abstract: 'Message passing networks predict molecular properties when node features encode chemical descriptors and readout functions preserve structural information.',
  },
];

describe('Citation style formatting', () => {
  test('normalizeStyle falls back to ieee for unknown styles', () => {
    assert.equal(normalizeStyle('APA'), 'apa');
    assert.equal(normalizeStyle('unknown'), 'ieee');
    assert.equal(normalizeStyle(undefined), 'ieee');
  });

  test('formatAuthors handles IEEE, ACM, APA, Springer conventions', () => {
    assert.equal(formatAuthors(['Jane Doe', 'John Smith'], 'ieee'), 'J. Doe and J. Smith');
    assert.equal(formatAuthors(['Jane Doe'], 'apa'), 'Doe, J.');
    assert.equal(formatAuthors(['Jane Doe', 'John Smith', 'Ada Lovelace'], 'acm'), 'J. Doe, J. Smith, and A. Lovelace');
    assert.equal(formatAuthors(['Jane Doe', 'John Smith'], 'springer'), 'Doe, J., Smith, J.');
    const many = Array.from({ length: 8 }, (_, i) => `Author${i} Person${i}`);
    assert.ok(formatAuthors(many, 'ieee').includes('et al.'));
  });

  test('formatReference renders article and conference entries in each style', () => {
    const ieeeArticle = formatReference(SOURCES[0], 0, 'ieee');
    assert.ok(ieeeArticle.startsWith('[1] J. Doe and J. Smith, "Graph Neural Networks for Molecular Property Prediction,"'));
    assert.ok(ieeeArticle.includes('vol. 16'));
    assert.ok(ieeeArticle.includes('no. 2'));
    assert.ok(ieeeArticle.includes('pp. 101–118'));
    assert.ok(ieeeArticle.includes('doi: 10.1000/gnn.'));

    const ieeeConf = formatReference(SOURCES[1], 1, 'ieee');
    assert.ok(ieeeConf.startsWith('[2] A. Lovelace,'));
    assert.ok(ieeeConf.includes('in Proceedings of the Conference on Machine Learning in Chemistry'));

    const apa = formatReference(SOURCES[0], 0, 'apa');
    assert.ok(apa.includes('Doe, J., & Smith, J.'));
    assert.ok(apa.includes('(2024).'));
    assert.ok(apa.includes('https://doi.org/10.1000/gnn'));

    const acm = formatReference(SOURCES[0], 0, 'acm');
    assert.ok(acm.includes('J. Doe and J. Smith.'));
    assert.ok(acm.includes('2024.'));

    const springer = formatReference(SOURCES[1], 1, 'springer');
    assert.ok(springer.includes('Lovelace, A.'));
    assert.ok(springer.includes('In: Proceedings of the Conference on Machine Learning in Chemistry'));
    assert.ok(springer.includes('(2023).'));
  });

  test('buildCitationLabels produces numeric and author-year labels', () => {
    const ieee = buildCitationLabels(SOURCES, 'ieee');
    assert.equal(ieee.get('src_1').label, '[1]');
    assert.equal(ieee.get('src_2').label, '[2]');

    const apa = buildCitationLabels(SOURCES, 'apa');
    assert.equal(apa.get('src_1').label, '(Doe & Smith, 2024)');
    assert.equal(apa.get('src_2').label, '(Lovelace, 2023)');

    // Same author + year should disambiguate with a/b suffixes
    const dup = buildCitationLabels(
      [
        { id: 'a', authors: ['Jane Doe'], year: 2024 },
        { id: 'b', authors: ['Jane Doe'], year: 2024 },
      ],
      'apa'
    );
    assert.equal(dup.get('a').label, '(Doe, 2024)');
    assert.equal(dup.get('b').label, '(Doe, 2024b)');
  });

  test('formatReferenceList numbers and formats all sources', () => {
    const list = formatReferenceList(SOURCES, 'ieee');
    assert.equal(list.length, 2);
    assert.equal(list[0].number, 1);
    assert.ok(list[1].text.startsWith('[2]'));
  });
});

describe('Deterministic scholarly quality audit', () => {
  const cleanPaper = {
    title: 'Graph Neural Networks for Molecular Property Prediction',
    abstract: 'A short synthesis of graph neural networks for molecular property prediction.',
    sections: [
      {
        title: '1. Introduction',
        content: 'Molecular property prediction benefits from graph neural networks because chemical graphs map directly onto message passing operations [1]. The retrieved study reports careful feature construction and ensemble averaging as drivers of robust performance. A separate work examines message passing architectures with richer node descriptors and finds consistent gains in generalisation across several chemistry datasets [2]. These two studies form the basis of the present synthesis and are compared throughout the sections that follow.',
      },
      {
        title: '2. Results and Synthesis',
        content: 'The benchmark study reports improved robustness on out of distribution molecules when feature construction and ensembling are combined [1]. By contrast, the message passing study emphasises that readout functions preserving structural information matter for prediction quality [2]. Neither paper claims that deeper networks automatically deliver better results. Both point instead to evaluation discipline and data representation as the main sources of reliable improvement.',
      },
    ],
    claims: [
      { id: 'c1', text: 'Feature construction improves robustness.', status: 'supported', sourceIds: ['src_1'], evidenceIds: ['e1'], confidence: 0.9 },
      { id: 'c2', text: 'Node descriptors matter.', status: 'supported', sourceIds: ['src_2'], evidenceIds: ['e2'], confidence: 0.85 },
    ],
  };

  test('auditPaper reports citations, grounding, originality, style and source quality', () => {
    const audit = auditPaper(cleanPaper, SOURCES, cleanPaper.claims, { style: 'ieee', topic: 'Graph Neural Networks' });

    assert.equal(audit.citationStyle, 'ieee');
    assert.equal(audit.citations.citedSources, 2);
    assert.equal(audit.citations.totalSources, 2);
    assert.equal(audit.citations.invalidCitations.length, 0);
    assert.equal(audit.citations.paragraphCoverage, 1);
    assert.equal(audit.grounding.claimGrounding, 1);
    assert.equal(audit.grounding.ungroundedNumbers.length, 0);
    assert.equal(audit.writingStyle.clicheCount, 0);
    assert.ok(audit.scores.overall > 70, `Expected solid overall score, got ${audit.scores.overall}`);
    assert.equal(audit.grounded, true);
  });

  test('checkOriginality detects verbatim copying of source text', () => {
    const copied = 'Graph neural networks improve molecular property prediction across benchmark chemistry datasets with careful feature construction and ensemble averaging.';
    const result = checkOriginality(copied, SOURCES, 8);
    assert.ok(result.longestMatchWords >= 8, 'Should flag a verbatim abstract passage');
    assert.ok(result.overlapRatio > 0.3);
    assert.ok(result.verbatimPassages.length > 0);
  });

  test('auditWritingStyle detects AI-cliché phrases and bullet stacking', () => {
    const aiText = 'Furthermore, we delve into the ever-evolving landscape of research. It is important to note that this plays a pivotal role in the realm of science. Overall, this comprehensive overview underscores the importance of a robust framework.\n- bullet one\n- bullet two\n- bullet three';
    const style = auditWritingStyle(aiText);
    assert.ok(style.clicheCount >= 4, `Expected multiple cliché hits, got ${style.clicheCount}`);
    assert.ok(style.styleScore < 70, `Expected penalised style score, got ${style.styleScore}`);
    assert.ok(style.issues.length > 0);
    assert.ok(style.bulletLines === 3);
  });

  test('auditWritingStyle does not treat numbered section headings as bullet lists', () => {
    const prose = [
      '1. Introduction',
      'This paragraph reports a synthesis of retrieved studies [1] and describes the background in flowing academic prose without any list formatting.',
      '',
      '6. Limitations and Threats to Validity',
      'This paragraph discusses abstract-only screening, language coverage and the limits of a literature-based synthesis [1].',
    ].join('\n');
    const style = auditWritingStyle(prose);
    assert.equal(style.bulletLines, 0, 'numbered section titles must not be counted as bullets');
    assert.equal(style.bulletRatio, 0);
  });

  test('auditPaper flags invalid citations and ungrounded statistics', () => {
    const badPaper = {
      ...cleanPaper,
      sections: [
        {
          title: '1. Introduction',
          content: 'We cite a missing reference [9] and report a statistic of 73.5% that appears nowhere in the retrieved abstracts [1]. ' + 'x '.repeat(80),
        },
      ],
    };
    const audit = auditPaper(badPaper, SOURCES, cleanPaper.claims, { style: 'ieee' });
    assert.ok(audit.citations.invalidCitations.includes('[9]'));
    assert.ok(audit.grounding.ungroundedNumbers.includes('73.5%'));
    assert.ok(audit.issues.some((issue) => /invalid citations/i.test(issue)));
    assert.ok(audit.issues.some((issue) => /statistics/i.test(issue)));
  });
});

describe('Writer service contract', () => {
  test('assemblePaper removes fabricated citations and builds formatted references', () => {
    const paper = assemblePaper({
      topic: 'Graph Neural Networks',
      title: 'Graph Neural Networks for Molecular Property Prediction: A Synthesis',
      abstract: 'This literature-based synthesis examines graph neural networks for molecular property prediction using two retrieved studies and evaluates the strength of their reported evidence.',
      keywords: ['graph neural networks', 'molecular property prediction'],
      sections: [
        { title: '1. Introduction', content: 'Graph neural networks are studied for molecular property prediction [1]. A fabricated citation [7] should be removed. The second study compares message passing architectures [2].' },
        { title: '2. Methods', content: 'We retrieved two works and extracted claims from each abstract [1] [2].' },
        { title: '3. Results', content: 'Both studies report improvements from feature construction [1] and richer descriptors [2].' },
        { title: '4. Conclusion', content: 'Evidence is consistent across the two retrieved works [1] [2].' },
      ],
      sources: SOURCES,
      claims: [],
      options: { style: 'ieee', authorName: 'Test Author', affiliation: 'Test Lab' },
      isRevised: true,
    });

    assert.ok(!paper.sections[0].content.includes('[7]'));
    assert.ok(paper.metadata.citationsRemoved.includes('[7]'));
    assert.equal(paper.metadata.demo, false);
    assert.equal(paper.metadata.isRevised, true);
    assert.equal(paper.authors[0], 'Test Author');
    assert.equal(paper.references.length, 2);
    assert.ok(paper.quality.citations.citedSources === 2);
  });

  test('deterministic paper includes for all citation styles', () => {
    for (const style of ['ieee', 'apa', 'acm', 'springer']) {
      const paper = buildDeterministicPaper('Graph Neural Networks', SOURCES, [], false, { style });
      assert.equal(paper.citationStyle, style);
      assert.equal(paper.references.length, 2);
      assert.ok(paper.references[0].length > 20);
    }
  });

  test('generatePaper and revisePaper fail honestly without GEMINI_API_KEY', async () => {
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await assert.rejects(
        () => generatePaper({ topic: 'Graph Neural Networks', sources: SOURCES, claims: [] }),
        /GEMINI_API_KEY is not configured/
      );
      await assert.rejects(
        () => revisePaper({
          topic: 'Graph Neural Networks',
          sources: SOURCES,
          claims: [],
          draftPaper: buildDeterministicPaper('Graph Neural Networks', SOURCES, [], false),
          reviewerFeedback: { issues: ['test'] },
        }),
        /GEMINI_API_KEY is not configured/
      );
    } finally {
      if (previous !== undefined) process.env.GEMINI_API_KEY = previous;
    }
  });

  test('generatePaper rejects an empty source corpus', async () => {
    await assert.rejects(
      () => generatePaper({ topic: 'No sources', sources: [], claims: [] }),
      /without retrieved sources/
    );
  });
});

describe('Real scholarly retrieval helpers', () => {
  test('searchOpenAlex extracts full abstracts, metadata and claims from mocked results', async () => {
    const originalFetch = globalThis.fetch;
    const abstractText = 'Graph neural networks improve molecular property prediction across chemistry benchmarks. The results show that richer atom descriptors reduce prediction error on unseen scaffolds. These findings were consistent across several datasets.';
    const inverted = {};
    abstractText.split(/\s+/).forEach((w, i) => {
      if (!inverted[w]) inverted[w] = [];
      inverted[w].push(i);
    });

    globalThis.fetch = async () => new Response(JSON.stringify({
      results: [
        {
          id: 'https://openalex.org/W1',
          title: 'Graph Neural Networks for Molecular Property Prediction',
          doi: 'https://doi.org/10.1000/xyz',
          type: 'article',
          publication_year: 2025,
          cited_by_count: 42,
          abstract_inverted_index: inverted,
          authorships: [{ author: { display_name: 'Jane Doe' } }],
          primary_location: { source: { display_name: 'Journal of Chemistry' } },
          biblio: { volume: '1', issue: '1', first_page: '1', last_page: '10' },
          keywords: [{ display_name: 'graph neural networks' }],
        },
        {
          id: 'https://openalex.org/W2',
          title: 'Unrelated Empirical Finance Study',
          doi: 'https://doi.org/10.1000/fin',
          type: 'article',
          publication_year: 2024,
          abstract_inverted_index: { finance: [0], markets: [1], asset: [2], pricing: [3] },
          primary_location: { source: { display_name: 'Finance Journal' } },
        },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    try {
      const result = await searchOpenAlex({
        topic: 'Graph Neural Networks for Molecular Property Prediction',
        existingSources: [],
        pass: 'initial',
        targetCount: 12,
      });

      assert.equal(result.sources.length, 1, 'Irrelevant finance work should be filtered out');
      const src = result.sources[0];
      assert.equal(src.demo, false);
      assert.equal(src.abstract, abstractText);
      assert.deepEqual(src.authors, ['Jane Doe']);
      assert.equal(src.venue, 'Journal of Chemistry');
      assert.equal(src.doi, 'https://doi.org/10.1000/xyz');
      assert.equal(src.volume, '1');
      assert.equal(src.firstPage, '1');
      assert.equal(src.language, null);
      assert.ok(result.claims.length >= 1, 'Claims should be extracted from the abstract');
      assert.equal(result.claims[0].sourceIds[0], src.id);
      assert.ok(result.claims[0].evidenceIds.length === 1);
      assert.ok(result.claims[0].text.length > 30);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('calculateRelevance rewards topic alignment and penalises unrelated domains', () => {
    const high = calculateRelevance(
      'Graph Neural Networks for Molecular Property Prediction',
      'Graph Neural Networks for Molecular Property Prediction',
      'We benchmark graph neural networks on molecular property prediction.'
    );
    assert.ok(high >= 0.9);
    const low = calculateRelevance(
      'Agentic AI in Medical Diagnosis',
      'Agentic AI and Empirical Finance',
      'Asset pricing and portfolio governance.'
    );
    assert.equal(low, 0);
  });

  test('calculateRelevance rejects tangential papers sharing only generic terms', () => {
    const tangential = calculateRelevance(
      'Graph Neural Networks for Molecular Property Prediction',
      'High-Threshold Fairness for Graph Neural Networks',
      'We study fairness constraints for graph neural networks on node classification benchmarks.'
    );
    assert.ok(tangential < 0.6, `Tangential fairness paper should score below threshold, got ${tangential}`);

    const graphene = calculateRelevance(
      'Graph Neural Networks for Molecular Property Prediction',
      'Graphene Oxide Membranes for Water Filtration',
      'Graphene membranes improve filtration flux and salt rejection.'
    );
    assert.ok(graphene < 0.6, `"graphene" must not match "graph", got ${graphene}`);
  });
});
