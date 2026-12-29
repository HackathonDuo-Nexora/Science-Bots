/**
 * writerService.js
 *
 * Grounded academic manuscript generation.
 *
 * The Writer agent receives ONLY the retrieved source metadata/abstracts and
 * verified claims, and produces a complete journal-style manuscript in the
 * requested citation style (IEEE, APA, ACM, Springer). Every citation is
 * validated against the retrieved reference list; fabricated citations are
 * stripped before the draft is stored.
 *
 * The Reviewer agent runs the deterministic audit in qualityAudit.js and the
 * Writer produces a revised manuscript addressing those issues.
 */

import {
  callGemini,
  parseGeminiJson,
  sanitizeGeminiError,
} from './geminiClient.js';
import {
  normalizeStyle,
  getStyleMeta,
  buildCitationLabels,
  formatReferenceList,
  sanitizeCitations,
} from './citationStyles.js';
import { auditPaper } from './qualityAudit.js';

const REQUIRED_SECTIONS = [
  '1. Introduction',
  '2. Related Work',
  '3. Methodology',
  '4. Results and Synthesis',
  '5. Discussion',
  '6. Limitations and Threats to Validity',
  '7. Conclusion and Future Work',
];

const STATUS_LABELS = {
  supported: 'SUPPORTED',
  conflict: 'CONFLICT',
  insufficient: 'INSUFFICIENT EVIDENCE / UNVERIFIED',
  pending: 'PENDING',
};

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildCitationLabelMap(sources, style) {
  const labels = buildCitationLabels(sources, style);
  const byId = {};
  for (const [id, entry] of labels.entries()) byId[id] = entry;
  return byId;
}

function sourcePayload(sources, style, labelsById) {
  return sources.map((s, i) => ({
    refNumber: i + 1,
    id: s.id,
    citationLabel: labelsById[s.id]?.label || `[${i + 1}]`,
    title: s.title,
    authors: Array.isArray(s.authors) ? s.authors.slice(0, 6) : [],
    year: s.year ?? null,
    venue: s.venue ?? null,
    publicationType: s.publicationType ?? s.sourceType ?? 'academic',
    doi: s.doi ?? null,
    url: s.url ?? null,
    citedBy: s.citedBy ?? 0,
    relevance: s.relevance ?? null,
    abstract: cleanText(s.abstract || s.snippet || '').slice(0, 1600),
  }));
}

function claimPayload(claims, labelsById) {
  return (claims || []).map((c) => ({
    id: c.id,
    text: c.text,
    status: c.status,
    confidence: c.confidence ?? null,
    summary: c.summary ?? '',
    citationLabels: (c.sourceIds || []).map((id) => labelsById[id]?.label).filter(Boolean),
  }));
}

function buildSystemInstruction(styleMeta) {
  return `You are a senior academic author and journal copy-editor preparing a real, submission-ready literature-based research paper in the ${styleMeta.label} citation style.

SCIENTIFIC INTEGRITY RULES (non-negotiable):
1. You may ONLY use facts, findings, numbers and methodological details present in the supplied source abstracts/metadata and verified claim assessments.
2. Never invent studies, authors, datasets, statistics, experimental results or citations. Never cite a source that is not in the supplied list.
3. Use the supplied citationLabel for every citation, exactly as given (e.g. ${styleMeta.inline === 'numeric' ? '[1]' : '(Author, 2024)'}). Do not create a reference list in the body text.
4. Clearly distinguish what the retrieved literature reports from your synthesis. Qualify uncertain claims with appropriate academic hedging (e.g. "the retrieved evidence suggests").
5. State honestly that this is a literature-based synthesis of retrieved works; do not claim to have run experiments, surveys, or clinical trials that were not performed.
6. Cite EVERY supplied source at least once in the body text (no uncited references may remain in the reference list), and attribute each verified claim to its cited source(s) in the text.
7. If claim assessments are conflicting or insufficient, discuss that openly instead of overstating the evidence.

HUMAN ACADEMIC WRITING STYLE:
- Write in clear, precise, formal academic English as an experienced researcher would. Prefer first-person plural ("we") where natural.
- Vary sentence length and structure; avoid uniform, metronomic sentence patterns.
- Do not write in a formulaic or obviously machine-generated register. Never use these phrases: "delve", "tapestry", "landscape" (as a metaphor), "testament to", "pivotal role", "crucial role", "underscores the importance", "it is important to note", "it is worth noting", "in conclusion", "comprehensive overview", "multifaceted", "navigate the complexities", "game-changer", "revolutionize", "paradigm shift", "seamless", "cutting-edge", "in the realm of", "shed light on", "unlock the potential", "holistic", "robust framework", "not only ... but also".
- Do not start sentences with "Furthermore," "Moreover," or "Additionally," more than once in the whole paper.
- Avoid bullet lists entirely. Write flowing paragraphs. No markdown formatting, headings, bold, italics or emojis inside section content. Separate paragraphs with a blank line (\\n\\n).
- Paraphrase source abstracts in your own words. Do not copy any phrase of eight or more consecutive words from an abstract. Short direct quotations (under 8 words) are allowed only if enclosed in quotation marks and cited.
- Use concrete, specific language from the abstracts (methods, populations, datasets, reported outcomes) rather than generic filler.

OUTPUT FORMAT:
Return ONLY a valid JSON object (no markdown code fences) with this exact shape:
{
  "title": "specific, informative academic title (not 'A Systematic Analysis' boilerplate)",
  "abstract": "180-240 word structured abstract: context, objective, methods, key findings with evidence, limitations, conclusion",
  "keywords": ["5 to 7 lowercase academic keywords"],
  "sections": [
    {"title": "1. Introduction", "content": "..."},
    {"title": "2. Related Work", "content": "..."},
    {"title": "3. Methodology", "content": "..."},
    {"title": "4. Results and Synthesis", "content": "..."},
    {"title": "5. Discussion", "content": "..."},
    {"title": "6. Limitations and Threats to Validity", "content": "..."},
    {"title": "7. Conclusion and Future Work", "content": "..."}
  ]
}`;
}

function buildUserPrompt({ topic, sources, claims, options, searchMeta, styleMeta, labelsById, previousPaper, reviewerFeedback }) {
  const payload = {
    topic,
    citationStyle: styleMeta.label,
    authors: [options.authorName || 'Science Bots Research Team'],
    affiliation: options.affiliation || 'Autonomous Research Laboratory',
    databasesSearched: searchMeta?.databases || ['OpenAlex', 'Crossref fallback'],
    searchQuery: searchMeta?.query || topic,
    retrievedCount: searchMeta?.retrievedCount ?? sources.length,
    includedCount: sources.length,
    sources: sourcePayload(sources, styleMeta.id, labelsById),
    claims: claimPayload(claims, labelsById),
  };

  let prompt = `Write a complete academic manuscript on the following topic using ONLY the supplied evidence.

REQUIRED SECTION TITLES AND LENGTHS (use these exact titles):
- "1. Introduction" — 380-480 words: context, importance, gap, research questions/objective, contributions.
- "2. Related Work" — 380-480 words: organise prior work thematically, compare studies, cite sources.
- "3. Methodology" — 320-420 words: describe the literature retrieval (databases, query, screening by relevance, number of sources included), claim extraction and evidence verification, and thematic synthesis. Be truthful that this is a literature-based synthesis, not a primary experiment.
- "4. Results and Synthesis" — 620-820 words: report the verified findings across the included works, with explicit citations, agreements, conflicts, and evidence strength. Reference claim assessments where relevant.
- "5. Discussion" — 380-480 words: interpret findings, implications, practical significance, compare with prior literature.
- "6. Limitations and Threats to Validity" — 200-300 words: evidence limitations, publication bias, abstract-only screening, language/venue coverage, need for human peer review.
- "7. Conclusion and Future Work" — 200-300 words: concise synthesis, answer the research objective, concrete future directions.
Total body length target: 2,500-3,200 words (excluding abstract and references).

EVIDENCE PACKET (JSON):
${JSON.stringify(payload, null, 2)}

Remember: cite every source using the exact citationLabel supplied above, never invent citations, and write natural human academic prose.`;

  if (previousPaper && reviewerFeedback) {
    const previousSections = (previousPaper.sections || []).map((s) => ({
      title: s.title,
      content: cleanText(s.content).slice(0, 9000),
    }));
    prompt += `

REVISION TASK:
Below is your previous draft. A reviewer audited it and requires a revised, complete manuscript that fixes every issue while preserving accurate, well-supported content. Return the FULL revised paper in the same JSON schema, not a diff.

PREVIOUS DRAFT:
${JSON.stringify({ title: previousPaper.title, abstract: previousPaper.abstract, keywords: previousPaper.keywords || [], sections: previousSections }, null, 2)}

REVIEWER FEEDBACK (issues and audit metrics):
${JSON.stringify(reviewerFeedback, null, 2)}

Pay special attention to every item in REVIEWER FEEDBACK, especially:
- Cite EVERY reference in the supplied source list at least once in the body text. If the feedback names uncited references, integrate each of them substantively (with its exact citationLabel) into the most relevant section.
- Eliminate any close paraphrase of abstracts (no 8-word verbatim overlap).
- Remove invalid citations and formulaic phrases; vary sentence rhythm and avoid repeated sentence openings.`;
  }

  return prompt;
}

function normalizePayload(raw, sources) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const title = cleanText(obj.title);
  const abstract = cleanText(obj.abstract);
  const keywords = Array.isArray(obj.keywords)
    ? obj.keywords.map((k) => cleanText(k).toLowerCase()).filter(Boolean).slice(0, 8)
    : [];
  let sections = Array.isArray(obj.sections) ? obj.sections : [];
  sections = sections
    .map((s) => ({
      title: cleanText(s?.title || ''),
      content: cleanText(s?.content || ''),
    }))
    .filter((s) => s.title && s.content.length > 60);

  if (!title || title.length < 6) throw new Error('Writer returned an invalid/empty title.');
  if (!abstract || abstract.length < 120) throw new Error('Writer returned an invalid/empty abstract.');
  if (sections.length < 4) throw new Error('Writer returned too few manuscript sections.');

  // Ensure required ordering/labels where the model deviated slightly
  const requiredLower = REQUIRED_SECTIONS.map((s) => s.toLowerCase());
  const matched = [];
  const extras = [];
  for (const section of sections) {
    const idx = requiredLower.findIndex((req) => section.title.toLowerCase().includes(req.replace(/^\d+\.\s*/, '').toLowerCase()));
    if (idx >= 0 && !matched[idx]) {
      matched[idx] = { ...section, title: REQUIRED_SECTIONS[idx] };
    } else {
      extras.push(section);
    }
  }
  const ordered = matched.filter(Boolean);
  if (ordered.length >= 4) {
    // Place extras before the conclusion if any model-created subsection exists
    if (extras.length > 0 && ordered.length > 1) {
      ordered.splice(ordered.length - 1, 0, ...extras);
    }
    sections = ordered;
  } else if (sections.length >= 4) {
    sections = sections.slice(0, 7);
  } else {
    throw new Error('Writer returned malformed manuscript sections.');
  }

  return { title, abstract, keywords, sections };
}

function sanitizePaperPayload(paper, sources, style) {
  const removed = [];
  const cleanField = (text) => {
    const res = sanitizeCitations(text, sources, style);
    if (res.removed.length > 0) removed.push(...res.removed);
    return res.text;
  };
  const title = cleanText(paper.title);
  const abstract = cleanField(cleanText(paper.abstract));
  const sections = paper.sections.map((s) => ({
    title: cleanText(s.title),
    content: cleanField(cleanText(s.content)),
  }));
  return { title, abstract, sections, keywords: paper.keywords, removed };
}

/**
 * Assemble a paper object from structured content, formatted references and
 * a fresh deterministic quality audit. Compatible with the existing backend
 * paper contract (introduction/findings/analysis/conclusion + references).
 */
export function assemblePaper({
  topic,
  title,
  abstract,
  keywords = [],
  sections = [],
  sources = [],
  claims = [],
  options = {},
  searchMeta = {},
  isRevised = false,
  revisionNote = null,
  citationsRemoved = [],
  quality = null,
  deterministic = false,
}) {
  const style = normalizeStyle(options.style || options.citationStyle);
  const styleMeta = getStyleMeta(style);
  const labelsById = buildCitationLabelMap(sources, style);
  const referenceEntries = formatReferenceList(sources, style).map((entry) => ({
    ...entry,
    label: labelsById[entry.id]?.label || `[${entry.number}]`,
  }));
  const references = referenceEntries.map((e) => e.text);
  const authors = [cleanText(options.authorName || 'Science Bots Research Team')];
  const affiliations = [cleanText(options.affiliation || 'Autonomous Research Laboratory')];

  // Safety net: strip any citation marker that does not map to a retrieved source,
  // even if the caller bypassed the LLM writer's sanitiser.
  const extraRemoved = [];
  const safeText = (value) => {
    const res = sanitizeCitations(value, sources, style);
    if (res.removed.length > 0) extraRemoved.push(...res.removed);
    return res.text;
  };

  const safeAbstract = cleanText(safeText(abstract));
  const normalizedSections = (sections || []).map((s) => ({
    title: cleanText(s.title),
    content: cleanText(safeText(s.content)),
  }));
  const allRemoved = [...new Set([...(citationsRemoved || []), ...extraRemoved])];

  const intro = normalizedSections.find((s) => /introduction/i.test(s.title))?.content
    || normalizedSections[0]?.content
    || '';
  const discussion = normalizedSections.find((s) => /discussion/i.test(s.title))?.content || '';
  const conclusion = normalizedSections.find((s) => /conclusion/i.test(s.title))?.content
    || normalizedSections[normalizedSections.length - 1]?.content
    || '';
  const findings = normalizedSections
    .filter((s) => !/introduction|conclusion/i.test(s.title))
    .map((s) => ({ heading: s.title, content: s.content }));

  const supportedCount = (claims || []).filter((c) => c.status === 'supported').length;
  const bodyWords = [
    abstract,
    ...normalizedSections.map((s) => `${s.title} ${s.content}`),
  ].join(' ').split(/\s+/).filter(Boolean).length;

  const paper = {
    title,
    abstract: safeAbstract,
    keywords,
    authors,
    affiliations,
    citationStyle: style,
    citationStyleLabel: styleMeta.label,
    sections: normalizedSections,
    introduction: intro,
    findings,
    analysis: discussion,
    conclusion,
    references,
    referenceEntries,
    claims: claims || [],
    metadata: {
      generatedAt: new Date().toISOString(),
      agentSystem: 'Science Bots v2.0 (Real Research — Grounded Manuscript)',
      topic,
      sourceCount: sources.length,
      claimCount: supportedCount,
      isRevised,
      demo: false,
      citationStyle: style,
      citationStyleLabel: styleMeta.label,
      authors,
      affiliations,
      keywords,
      wordCount: bodyWords,
      databases: searchMeta?.databases || ['OpenAlex', 'Crossref fallback'],
      searchQuery: searchMeta?.query || topic,
      retrievedCount: searchMeta?.retrievedCount ?? sources.length,
      includedCount: sources.length,
      paperType: 'Literature-based systematic synthesis',
      citationsRemoved: allRemoved,
      revisionNote: revisionNote || null,
      deterministic,
    },
    quality: quality || null,
  };

  paper.quality = quality || auditPaper(paper, sources, claims, { style, topic });
  return paper;
}

/**
 * Deterministic (non-LLM) paper assembly for tests/utilities. Real sources and
 * real claims only — there is no synthetic demo path.
 */
export function buildDeterministicPaper(topic, sources = [], claims = [], isRevised = false, options = {}) {
  const style = normalizeStyle(options.style);
  const labelsById = buildCitationLabelMap(sources, style);
  const cite = (claim) => {
    const labels = (claim.sourceIds || []).map((id) => labelsById[id]?.label).filter(Boolean);
    return labels.length > 0 ? ` ${labels.join(' ')}` : '';
  };
  const findings = (claims || []).map((c, i) => {
    const statusLabel = STATUS_LABELS[c.status] || 'PENDING';
    const confidence = Math.round((c.confidence ?? 0.5) * 100);
    return {
      heading: /^[0-9]+\./.test(c.text || '') ? `Finding ${i + 1}` : `Finding ${i + 1}: ${String(c.text || '').slice(0, 70)}${String(c.text || '').length > 70 ? '…' : ''}`,
      content:
        `${c.text || ''}${cite(c)}\n` +
        `Evidence assessment (${statusLabel}, ${confidence}% confidence): ` +
        `${c.summary || (c.status === 'supported' ? 'Corroborated by the cited retrieved literature.' : 'Retrieved literature provides insufficient direct evidence for this claim.')}`,
    };
  });
  const supported = (claims || []).filter((c) => c.status === 'supported');
  const cited = [...new Set(supported.flatMap((c) => (c.sourceIds || []).map((id) => labelsById[id]?.label).filter(Boolean)))];
  const sections = [
    {
      title: '1. Introduction',
      content:
        `This manuscript examines the research topic "${topic}" through a systematic synthesis of ${sources.length} retrieved scholarly sources. ` +
        `The review focuses on evidence that could be verified directly against the retrieved abstracts and metadata.`,
    },
    {
      title: '2. Related Work',
      content:
        sources.slice(0, 6).map((s, i) => {
          const label = labelsById[s.id]?.label || `[${i + 1}]`;
          return `${label} reports on ${s.title}${s.year ? ` (${s.year})` : ''}.`;
        }).join(' ') || 'No retrieved literature was available for synthesis.',
    },
    {
      title: '3. Results and Synthesis',
      content: findings.length > 0
        ? findings.map((f) => `${f.heading}. ${f.content.replace(/\n/g, ' ')}`).join(' ')
        : 'No verifiable claims were extracted from the retrieved literature.',
    },
    {
      title: '4. Discussion',
      content:
        `Across the included works, ${supported.length} of ${(claims || []).length} evaluated claims were supported by direct evidence${cited.length ? ` (${cited.slice(0, 8).join(', ')})` : ''}. ` +
        (isRevised ? 'Reviewer feedback has been incorporated to strengthen citation coverage and evidence traceability. ' : '') +
        'Findings should be interpreted in light of abstract-level screening and the heterogeneity of the included studies.',
    },
    {
      title: '5. Conclusion',
      content:
        `This evidence synthesis summarises what the retrieved literature establishes about "${topic}" and highlights where further primary research is required.`,
    },
  ];

  return assemblePaper({
    topic,
    title: `${topic}: A Literature-Based Synthesis`,
    abstract:
      `This paper presents a literature-based synthesis on "${topic}". Evidence was drawn from ${sources.length} retrieved scholarly sources and evaluated against explicit claim-verification criteria. ` +
      `${supported.length} of ${(claims || []).length} evaluated claims were supported by direct evidence. The manuscript outlines the search and verification methodology, synthesises the verified findings, and discusses limitations and future directions.`,
    keywords: String(topic || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3).slice(0, 6),
    sections,
    sources,
    claims,
    options,
    searchMeta: { databases: ['OpenAlex', 'Crossref fallback'], query: topic, retrievedCount: sources.length },
    isRevised,
    deterministic: true,
  });
}

async function callWriter(promptOpts, { temperature, timeoutMs }) {
  const style = normalizeStyle(promptOpts.options?.style);
  const styleMeta = getStyleMeta(style);
  const labelsById = buildCitationLabelMap(promptOpts.sources, style);

  const systemInstruction = buildSystemInstruction(styleMeta);
  const userPrompt = buildUserPrompt({ ...promptOpts, styleMeta, labelsById });

  const raw = await callGemini({
    systemInstruction,
    userPrompt,
    temperature,
    // Revision prompts already contain the previous draft, and a full 7-section
    // manuscript can exceed 8k tokens; allow enough headroom to avoid truncated JSON.
    maxOutputTokens: 16384,
    responseMimeType: 'application/json',
    timeoutMs,
  });

  let parsed;
  try {
    parsed = parseGeminiJson(raw);
  } catch (err) {
    throw new Error(`Writer returned unparseable JSON: ${err.message}`);
  }
  const normalized = normalizePayload(parsed, promptOpts.sources);
  return sanitizePaperPayload(normalized, promptOpts.sources, style);
}

/**
 * Generate the initial manuscript (Writer agent).
 */
export async function generatePaper({ topic, sources, claims, options = {}, searchMeta = {} }) {
  if (!sources || sources.length === 0) {
    throw new Error('Cannot write a paper without retrieved sources.');
  }
  const style = normalizeStyle(options.style);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Real paper writing requires a valid Gemini API key.');
  }

  try {
    const sanitized = await callWriter(
      { topic, sources, claims, options, searchMeta },
      { temperature: 0.62, timeoutMs: 120000 }
    );

    return assemblePaper({
      topic,
      title: sanitized.title,
      abstract: sanitized.abstract,
      keywords: sanitized.keywords,
      sections: sanitized.sections,
      sources,
      claims,
      options: { ...options, style },
      searchMeta,
      isRevised: false,
      citationsRemoved: sanitized.removed,
    });
  } catch (err) {
    const clean = sanitizeGeminiError(err.message, apiKey);
    console.error(`[WriterService] Draft generation failed: ${clean}`);
    throw new Error(`Writer failed to generate manuscript: ${clean}`);
  }
}

/**
 * Revise the manuscript using Reviewer feedback (Writer revision pass).
 */
export async function revisePaper({ topic, sources, claims, options = {}, searchMeta = {}, draftPaper, reviewerFeedback }) {
  const style = normalizeStyle(options.style);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Real paper revision requires a valid Gemini API key.');
  }

  const previousPaper = {
    title: draftPaper.title,
    abstract: draftPaper.abstract,
    keywords: draftPaper.keywords,
    sections: draftPaper.sections,
  };

  try {
    const sanitized = await callWriter(
      { topic, sources, claims, options, searchMeta, previousPaper, reviewerFeedback },
      { temperature: 0.38, timeoutMs: 120000 }
    );

    return assemblePaper({
      topic,
      title: sanitized.title,
      abstract: sanitized.abstract,
      keywords: sanitized.keywords,
      sections: sanitized.sections,
      sources,
      claims,
      options: { ...options, style },
      searchMeta,
      isRevised: true,
      citationsRemoved: sanitized.removed,
      revisionNote: 'Revised after deterministic Reviewer audit and editorial feedback.',
    });
  } catch (err) {
    const clean = sanitizeGeminiError(err.message, apiKey);
    console.error(`[WriterService] Revision failed: ${clean}`);
    throw new Error(`Writer revision failed: ${clean}`);
  }
}

export { REQUIRED_SECTIONS, STATUS_LABELS };
