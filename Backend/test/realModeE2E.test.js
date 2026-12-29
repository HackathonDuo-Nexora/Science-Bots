/**
 * realModeE2E.test.js
 *
 * End-to-end validation of the strictly real workflow using mocked network
 * responses (OpenAlex + Gemini). Verifies:
 * 1. Real source retrieval (no demo data) and SOURCE_FOUND events.
 * 2. Gemini Analyzer claim verification and CLAIM_VERIFIED events.
 * 3. Gemini Writer draft + deterministic Reviewer audit → REVISION_REQUIRED.
 * 4. Gemini Writer revision → PAPER_UPDATED → PAPER_COMPLETED.
 * 5. Final manuscript carries IEEE-style references and a passing integrity audit.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createResearch, getResearch, RESEARCH_STATUS } from '../src/services/researchService.js';
import { runWorkflow } from '../src/services/agentEngine.js';
import { EVENT_TYPES } from '../src/services/eventService.js';

const TOPIC = 'Graph Neural Networks for Molecular Property Prediction';

function invertedIndex(text) {
  const map = {};
  text.split(/\s+/).forEach((word, i) => {
    if (!map[word]) map[word] = [];
    map[word].push(i);
  });
  return map;
}

const ABSTRACT_1 = 'Graph neural networks have become a common tool for molecular property prediction. In this benchmark study we evaluate message passing architectures on public chemistry datasets. The experiments compare pooling strategies, depth, and uncertainty calibration under a fixed evaluation protocol. Results indicate that careful feature construction and ensembling improve robustness on out of distribution molecules while adding modest computational cost.';
const ABSTRACT_2 = 'Learning on molecular graphs requires representations that respect chemical structure. This work studies message passing networks for predicting molecular properties and examines how node features and readout functions influence generalization. Across several datasets, models trained with richer atom descriptors perform consistently better, and error analysis identifies failure cases on large flexible compounds.';

const OPENALEX_WORKS = [
  {
    id: 'https://openalex.org/W1001',
    title: 'Graph Neural Networks for Molecular Property Prediction: A Benchmark Study',
    doi: 'https://doi.org/10.1000/gnn-bench',
    type: 'article',
    publication_year: 2024,
    cited_by_count: 140,
    abstract_inverted_index: invertedIndex(ABSTRACT_1),
    authorships: [
      { author: { display_name: 'Jane Doe' } },
      { author: { display_name: 'John Smith' } },
    ],
    primary_location: {
      landing_page_url: 'https://doi.org/10.1000/gnn-bench',
      source: { display_name: 'Journal of Cheminformatics', host_organization_name: 'Springer' },
    },
    best_oa_location: { pdf_url: 'https://example.org/gnn-bench.pdf' },
    biblio: { volume: '16', issue: '2', first_page: '101', last_page: '118' },
    keywords: [{ display_name: 'graph neural networks' }, { display_name: 'molecular property prediction' }],
    open_access: { is_oa: true },
    language: 'en',
  },
  {
    id: 'https://openalex.org/W1002',
    title: 'Message Passing Architectures for Molecular Property Prediction',
    doi: 'https://doi.org/10.1000/gnn-message-passing',
    type: 'article',
    publication_year: 2023,
    cited_by_count: 85,
    abstract_inverted_index: invertedIndex(ABSTRACT_2),
    authorships: [
      { author: { display_name: 'Ada Lovelace' } },
      { author: { display_name: 'Grace Hopper' } },
    ],
    primary_location: {
      landing_page_url: 'https://doi.org/10.1000/gnn-message-passing',
      source: { display_name: 'Journal of Chemical Information and Modeling', host_organization_name: 'ACS' },
    },
    best_oa_location: { landing_url: 'https://example.org/gnn-mp' },
    biblio: { volume: '63', issue: '4', first_page: '900', last_page: '915' },
    keywords: [{ display_name: 'message passing' }, { display_name: 'molecular graphs' }],
    open_access: { is_oa: false },
    language: 'en',
  },
];

const DRAFT_SECTIONS = [
  {
    title: '1. Introduction',
    content: 'Molecular property prediction sits at the centre of computational chemistry and we delve into the evidence base here. Reliable estimates of solubility, toxicity and binding affinity can reduce the cost of experimental screening. Researchers have turned to graph neural networks because molecular structures map naturally onto nodes and edges [1]. This synthesis examines what retrieved studies establish about the design and evaluation of these models.',
  },
  {
    title: '2. Related Work',
    content: 'Prior work covers message passing architectures, atom feature engineering and benchmark protocols for molecular graphs [1]. The retrieved literature compares pooling operations, network depth and uncertainty calibration under controlled settings. Authors report that richer atom descriptors and ensemble averaging tend to improve robustness on unfamiliar chemical scaffolds [2].',
  },
  {
    title: '3. Methodology',
    content: 'We retrieved scholarly records from OpenAlex using the research topic as a search query, screened them for topical relevance, and removed retracted items. Abstracts and metadata were preserved for grounded synthesis. Candidate claims were extracted from each included abstract and verified against the cited evidence before drafting [1] [2].',
  },
  {
    title: '4. Results and Synthesis',
    content: 'The included works converge on several practical points. Careful feature construction and ensemble averaging were associated with stronger performance on out of distribution molecules [1]. A separate study found that richer atom descriptors improved generalisation across several datasets [2]. Both works caution that failure cases remain on large flexible compounds, and neither reports a decisive advantage for deeper message passing stacks.',
  },
  {
    title: '5. Discussion',
    content: 'Taken together, the evidence suggests that gains in molecular property prediction come from data representation and evaluation discipline rather than architectural novelty alone [1] [2]. This reading fits broader concerns about reproducibility in machine learning for chemistry. Practitioners should treat benchmark improvements cautiously when training and test splits share scaffolds.',
  },
  {
    title: '6. Limitations and Threats to Validity',
    content: 'This synthesis relies on abstracts and metadata rather than full texts, so methodological details may be incomplete. Coverage is limited to two retrieved studies and to English language venues indexed by the searched database [1] [2]. Publication bias may favour positive results, and no new experiments were conducted.',
  },
  {
    title: '7. Conclusion and Future Work',
    content: 'The retrieved literature indicates that graph neural networks are effective for molecular property prediction when representations are carefully designed and evaluated [1] [2]. Future work should compare architectures on scaffold splits, report calibration alongside accuracy, and release code and data for independent replication.',
  },
];

const DRAFT_PAPER = {
  title: 'Graph Neural Networks for Molecular Property Prediction: An Evidence Synthesis',
  abstract: 'Graph neural networks are widely used to estimate molecular properties from chemical structure. This paper synthesises evidence from two retrieved studies that examine message passing architectures, atom descriptors and evaluation practice. Both works report benefits from richer features and ensembling, while noting failure cases on large flexible compounds. The review describes a transparent retrieval and claim-verification process, contrasts the findings, and sets out limitations and directions for replication.',
  keywords: ['graph neural networks', 'molecular property prediction', 'message passing', 'evidence synthesis'],
  sections: DRAFT_SECTIONS,
};

const REVISED_SECTIONS = DRAFT_SECTIONS.map((s) => ({ ...s }));

// Updated revision prose with clean, human-style academic writing and full citations.
REVISED_SECTIONS[0] = {
  title: '1. Introduction',
  content: 'Molecular property prediction underpins computational chemistry. Reliable estimates of solubility, toxicity and binding affinity can reduce the cost of experimental screening. Molecular structures map naturally onto nodes and edges, which explains why graph neural networks have attracted attention [1]. This synthesis examines what the retrieved literature establishes about the design and evaluation of these models. Our purpose is narrow: to summarise claims that can be traced directly to retrieved abstracts.',
};
REVISED_SECTIONS[1] = {
  title: '2. Related Work',
  content: 'The included studies examine message passing architectures, atom feature engineering and benchmark protocols for molecular graphs [1]. Both compare pooling operations, network depth and uncertainty calibration under controlled settings. One reports that richer atom descriptors and ensemble averaging improve robustness on unfamiliar chemical scaffolds [2]. The other reaches a similar conclusion about feature construction while noting that gains in accuracy carry a modest computational cost [1].',
};
REVISED_SECTIONS[2] = {
  title: '3. Methodology',
  content: 'We retrieved scholarly records from OpenAlex with the research topic as the search query. Records were screened for topical relevance and checked against retraction status. Abstracts and bibliographic metadata were preserved for grounded synthesis. Candidate claims were extracted from each included abstract and then verified against the cited evidence before drafting [1] [2]. The process is a literature-based synthesis; no primary experiment was run.',
};
REVISED_SECTIONS[3] = {
  title: '4. Results and Synthesis',
  content: 'The two works converge on several practical points. Careful feature construction and ensemble averaging were associated with stronger performance on out of distribution molecules [1]. A second study found that richer atom descriptors improved generalisation across several datasets [2]. Both caution that failure cases remain on large flexible compounds. Neither reports a decisive advantage for deeper message passing stacks, and both place substantial weight on evaluation discipline.',
};
REVISED_SECTIONS[4] = {
  title: '5. Discussion',
  content: 'The evidence suggests that progress in molecular property prediction owes more to representation quality and evaluation discipline than to architectural novelty alone [1] [2]. This reading fits wider concerns about reproducibility in machine learning for chemistry. Practitioners should be cautious about benchmark improvements when training and test splits share chemical scaffolds. Reporting calibration alongside accuracy would make comparisons more informative.',
};
const REVISED_DRAFT_PAPER = {
  ...DRAFT_PAPER,
  sections: REVISED_SECTIONS,
};

function jsonResponse(payload) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

function extractJsonAfter(prompt, marker, endMarker) {
  const start = prompt.indexOf(marker);
  if (start === -1) throw new Error(`Marker not found: ${marker}`);
  const from = start + marker.length;
  const end = endMarker ? prompt.indexOf(endMarker, from) : -1;
  const slice = end === -1 ? prompt.slice(from) : prompt.slice(from, end);
  return JSON.parse(slice.trim());
}

test('Real mode executes complete grounded workflow with mocked OpenAlex + Gemini', { timeout: 30000 }, async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test_mock_gemini_key_123';

  let writerCalls = 0;
  let analyzerCalls = 0;

  globalThis.fetch = async (url, options = {}) => {
    const urlStr = String(url);

    if (urlStr.includes('api.openalex.org')) {
      return new Response(
        JSON.stringify({ results: OPENALEX_WORKS, meta: { count: OPENALEX_WORKS.length } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('api.crossref.org')) {
      return new Response(JSON.stringify({ message: { items: [] } }), { status: 200 });
    }

    if (urlStr.includes('generativelanguage.googleapis.com')) {
      const body = JSON.parse(options.body);
      const system = body.systemInstruction?.parts?.[0]?.text || '';
      const prompt = body.contents?.[0]?.parts?.[0]?.text || '';

      if (system.includes('Analyzer Agent')) {
        analyzerCalls++;
        const sources = extractJsonAfter(prompt, 'Available Sources:\n', '\n\nClaims to Evaluate:');
        const claims = extractJsonAfter(prompt, 'Claims to Evaluate:\n', '\n\nEvaluate each claim');
        const results = claims.map((c) => ({
          claimId: c.id,
          status: 'supported',
          confidence: 0.86,
          sourceIds: [c.sourceIds[0]],
          evidenceIds: c.evidenceIds,
          summary: 'The cited abstract directly reports evidence supporting this claim.',
        }));
        assert.ok(sources.length === 2);
        return jsonResponse(results);
      }

      if (system.includes('senior academic author')) {
        writerCalls++;
        if (prompt.includes('REVISION TASK')) {
          return jsonResponse(REVISED_DRAFT_PAPER);
        }
        return jsonResponse(DRAFT_PAPER);
      }
    }

    return originalFetch(url, options);
  };

  try {
    const session = createResearch(TOPIC, { style: 'ieee', authorName: 'A. Researcher', affiliation: 'Example University' });
    await runWorkflow(session.id, TOPIC);

    const completed = getResearch(session.id);

    // 1. Completed honestly
    assert.equal(completed.status, RESEARCH_STATUS.COMPLETED);
    assert.equal(completed.mode, 'real');
    assert.equal(completed.error, null);
    assert.equal(completed.events.some((e) => e.type === EVENT_TYPES.ERROR), false);

    // 2. Real retrieved sources only
    assert.equal(completed.sources.length, 2);
    assert.ok(completed.sources.every((s) => s.demo === false));
    assert.ok(completed.sources.every((s) => s.abstract && s.abstract.length > 100));
    assert.ok(completed.sources.every((s) => Array.isArray(s.authors) && s.authors.length === 2));

    // 3. Analyzer + Writer both invoked real LLM passes
    assert.equal(analyzerCalls, 1);
    assert.equal(writerCalls, 2, 'Writer should draft and revise');

    // 4. Paper contract
    const paper = completed.paper;
    assert.ok(paper, 'Paper must be generated');
    assert.equal(paper.metadata.demo, false);
    assert.equal(paper.metadata.isRevised, true);
    assert.ok(paper.metadata.agentSystem.includes('Grounded Manuscript'));
    assert.equal(paper.citationStyle, 'ieee');
    assert.equal(paper.citationStyleLabel, 'IEEE');
    assert.equal(paper.sections.length, 7);
    assert.equal(paper.references.length, 2);
    assert.ok(paper.references[0].startsWith('[1] J. Doe and J. Smith'));
    assert.ok(paper.authors.includes('A. Researcher'));
    assert.ok(paper.affiliations.includes('Example University'));
    assert.ok(!/delve/i.test(paper.sections[0].content), 'AI cliché should be removed in revision');

    // 5. Integrity audit
    assert.ok(paper.quality, 'Paper must carry a quality audit');
    assert.ok(paper.quality.overallScore >= 85, `Expected high quality score, got ${paper.quality.overallScore}`);
    assert.equal(paper.quality.grounded, true);
    assert.equal(paper.quality.citations.invalidCitations.length, 0);
    assert.equal(paper.quality.citations.citedSources, 2);
    assert.equal(paper.quality.writingStyle.clicheCount, 0);
    assert.equal(paper.quality.originality.longestMatchWords < 8, true);

    // 6. Canonical SSE events
    const eventTypes = completed.events.map((e) => e.type);
    assert.ok(eventTypes.includes(EVENT_TYPES.SOURCE_FOUND));
    assert.ok(eventTypes.includes(EVENT_TYPES.CLAIM_VERIFIED));
    assert.ok(eventTypes.includes(EVENT_TYPES.PAPER_UPDATED));
    assert.ok(eventTypes.includes(EVENT_TYPES.REVISION_REQUIRED));
    assert.ok(eventTypes.includes(EVENT_TYPES.PAPER_COMPLETED));

    const completedEvent = completed.events.find((e) => e.type === EVENT_TYPES.PAPER_COMPLETED);
    assert.equal(completedEvent.payload.demo, false);
    assert.equal(completedEvent.payload.citationStyle, 'ieee');
    assert.ok(completedEvent.payload.quality.overallScore >= 85);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    else delete process.env.GEMINI_API_KEY;
  }
});
