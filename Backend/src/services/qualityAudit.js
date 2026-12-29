/**
 * qualityAudit.js
 *
 * Deterministic scholarly quality & integrity audit for generated papers.
 *
 * Checks:
 *  1. Citation integrity (valid citation markers, reference coverage)
 *  2. Evidence grounding (supported claims cited in the manuscript,
 *     numeric/statistical tokens traceable to retrieved abstracts)
 *  3. Originality (verbatim n-gram overlap against source abstracts)
 *  4. Writing-style audit (AI-cliché phrases, sentence-length variance,
 *     lexical diversity, bullet stacking)
 *  5. Source quality (recency, peer-review status, metadata completeness)
 *
 * The audit is intentionally transparent: the Reviewer agent uses it to build
 * concrete revision feedback and the UI displays the resulting metrics.
 */

import {
  normalizeStyle,
  buildCitationLabels,
} from './citationStyles.js';

const AI_CLICHES = [
  'delve into', 'delving into', 'in today\'s fast-paced', 'ever-evolving landscape',
  'rapidly evolving landscape', 'rich tapestry', 'tapestry of', 'testament to',
  'pivotal role', 'plays a crucial role', 'plays a vital role', 'underscores the importance',
  'it is important to note', 'it is worth noting', 'it should be noted that',
  'in conclusion', 'comprehensive overview', 'multifaceted', 'navigate the complexities',
  'navigating the complexities', 'game-changer', 'game changing', 'revolutionize',
  'paradigm shift', 'seamless integration', 'cutting-edge', 'in the realm of',
  'shed light on', 'unlock the potential', 'holistic approach', 'robust framework',
  'not only', 'more importantly', 'a myriad of', 'plethora of', 'embark on',
  'in summary', 'overall,', 'furthermore,', 'moreover,', 'additionally,',
];

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
  'were', 'will', 'with', 'we', 'our', 'their', 'they', 'these', 'those', 'can',
  'may', 'also', 'such', 'than', 'then', 'into', 'over', 'under', 'between',
]);

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\[[0-9,\s–-]+\]/g, ' ')
    .replace(/\([^)]*\b(19|20)\d{2}[a-z]?\)/g, ' ')
    .replace(/[^a-z0-9%.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  return normalizeText(text).split(' ').filter(Boolean);
}

function splitSentences(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);
}

export function getPaperBodyText(paper) {
  if (!paper) return '';
  if (Array.isArray(paper.sections) && paper.sections.length > 0) {
    return paper.sections
      .map((s) => `${s.title || ''}\n${s.content || ''}`)
      .join('\n\n');
  }
  return [
    paper.abstract || '',
    paper.introduction || '',
    ...(Array.isArray(paper.findings) ? paper.findings.map((f) => `${f.heading || ''}\n${f.content || ''}`) : []),
    paper.analysis || '',
    paper.conclusion || '',
  ].join('\n\n');
}

/** Extract body sections excluding references/acknowledgements. */
export function getPaperSections(paper) {
  if (!paper) return [];
  if (Array.isArray(paper.sections) && paper.sections.length > 0) return paper.sections;
  const sections = [];
  if (paper.introduction) sections.push({ title: '1. Introduction', content: paper.introduction });
  if (Array.isArray(paper.findings)) {
    paper.findings.forEach((f, i) => sections.push({
      title: f.heading || `Section ${i + 2}`,
      content: f.content || '',
    }));
  }
  if (paper.analysis) sections.push({ title: 'Discussion', content: paper.analysis });
  if (paper.conclusion) sections.push({ title: 'Conclusion', content: paper.conclusion });
  return sections;
}

function parseNumericCitations(text) {
  const cited = new Set();
  const invalid = new Set();
  const matches = String(text || '').matchAll(/\[([0-9]+(?:\s*[-–,]\s*[0-9]+)*)\]/g);
  for (const m of matches) {
    for (const part of m[1].split(/\s*,\s*/)) {
      const range = part.split(/\s*[-–]\s*/).map((v) => Number.parseInt(v, 10));
      if (range.length === 2 && range.every(Number.isFinite)) {
        for (let n = range[0]; n <= Math.min(range[1], range[0] + 40); n++) cited.add(n);
      } else if (Number.isFinite(range[0])) {
        cited.add(range[0]);
      }
    }
  }
  return { cited, invalid };
}

function auditCitations(paper, sources, style) {
  const body = getPaperBodyText(paper);
  const sid = normalizeStyle(style);
  const total = sources.length;
  const citedSourceIds = new Set();
  const invalidCitations = [];

  if (sid === 'apa') {
    const labels = buildCitationLabels(sources, 'apa');
    for (const [sourceId, entry] of labels.entries()) {
      if (body.includes(entry.label) || body.includes(entry.narrativeLabel)) {
        citedSourceIds.add(sourceId);
      }
    }
    // Detect parenthetical author-year markers that don't match any valid label
    const validLabels = new Set([...labels.values()].map((e) => e.label));
    const regex = /\(([A-Z][^()]{1,80},\s*(?:19|20)\d{2}[a-z]?)\)/g;
    for (const m of body.matchAll(regex)) {
      const candidate = `(${m[1]})`;
      const pieces = m[1].split(/\s*;\s*/);
      const allValid = pieces.every((p) => validLabels.has(`(${p.trim()})`));
      if (!allValid) invalidCitations.push(candidate);
    }
  } else {
    const { cited } = parseNumericCitations(body);
    for (const n of cited) {
      if (n >= 1 && n <= total) citedSourceIds.add(sources[n - 1].id);
      else invalidCitations.push(`[${n}]`);
    }
  }

  // Paragraph-level citation coverage
  const paragraphs = body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 120 && !/^\d+(\.\d+)*\.?\s+[A-Z]/.test(p) && !/^keywords/i.test(p));
  let citedParagraphs = 0;
  for (const p of paragraphs) {
    if (sid === 'apa') {
      const labels = [...buildCitationLabels(sources, 'apa').values()].map((e) => e.label);
      if (labels.some((label) => p.includes(label))) citedParagraphs++;
    } else if (/\[[0-9]+(?:\s*[-–,]\s*[0-9]+)*\]/.test(p)) {
      citedParagraphs++;
    }
  }

  const totalCitations = sid === 'apa'
    ? [...buildCitationLabels(sources, 'apa').values()].reduce((sum, e) => {
        const esc = e.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return sum + ((body.match(new RegExp(esc, 'g')) || []).length);
      }, 0)
    : [...body.matchAll(/\[[0-9]+(?:\s*[-–,]\s*[0-9]+)*\]/g)].length;

  const uncitedSources = sources.filter((s) => !citedSourceIds.has(s.id)).map((s) => s.id);
  const citationCoverage = total > 0 ? citedSourceIds.size / total : 0;
  const paragraphCoverage = paragraphs.length > 0 ? citedParagraphs / paragraphs.length : 0;

  return {
    citationStyle: sid,
    totalSources: total,
    citedSources: citedSourceIds.size,
    uncitedSources,
    invalidCitations: [...new Set(invalidCitations)],
    citationCoverage: round(citationCoverage),
    paragraphCoverage: round(paragraphCoverage),
    totalCitations,
  };
}

// ─── Originality (verbatim overlap with source abstracts) ─────────────────────

function buildSourceNgrams(sources, n = 8) {
  const map = new Map(); // ngram -> source index
  sources.forEach((source, idx) => {
    const text = `${source.title || ''}. ${source.abstract || source.snippet || ''}`;
    const tokens = tokenize(text);
    for (let i = 0; i + n <= tokens.length; i++) {
      const gram = tokens.slice(i, i + n).join(' ');
      if (!map.has(gram)) map.set(gram, idx);
    }
  });
  return map;
}

export function checkOriginality(bodyText, sources, n = 8) {
  const sourceNgrams = buildSourceNgrams(sources, n);
  const words = tokenize(bodyText);
  if (words.length < n || sourceNgrams.size === 0) {
    return {
      ngramSize: n,
      matchedNgrams: 0,
      totalNgrams: Math.max(0, words.length - n + 1),
      overlapRatio: 0,
      longestMatchWords: 0,
      verbatimPassages: [],
    };
  }

  const matchedPositions = [];
  const matchedSources = new Set();
  for (let i = 0; i + n <= words.length; i++) {
    const gram = words.slice(i, i + n).join(' ');
    if (sourceNgrams.has(gram)) {
      matchedPositions.push(i);
      matchedSources.add(sourceNgrams.get(gram));
    }
  }

  // Merge adjacent matched n-gram starts into passages
  const passages = [];
  let start = null;
  let prev = null;
  for (const pos of matchedPositions) {
    if (start === null) {
      start = pos;
      prev = pos;
      continue;
    }
    if (pos <= prev + 1) {
      prev = pos;
      continue;
    }
    passages.push({ start, end: prev + n - 1 });
    start = pos;
    prev = pos;
  }
  if (start !== null) passages.push({ start, end: prev + n - 1 });

  const verbatimPassages = passages
    .map((p) => ({
      words: p.end - p.start + 1,
      excerpt: words.slice(p.start, Math.min(p.end + 1, p.start + 28)).join(' '),
    }))
    .sort((a, b) => b.words - a.words)
    .slice(0, 6);

  const longestMatchWords = verbatimPassages.length > 0 ? verbatimPassages[0].words : 0;
  const totalNgrams = words.length - n + 1;

  return {
    ngramSize: n,
    matchedNgrams: matchedPositions.length,
    totalNgrams,
    overlapRatio: round(matchedPositions.length / Math.max(1, totalNgrams)),
    longestMatchWords,
    verbatimPassages,
  };
}

// ─── Writing-style audit (AI-tell detection) ─────────────────────────────────

export function auditWritingStyle(bodyText) {
  const raw = String(bodyText || '');
  const lower = raw.toLowerCase();
  const words = raw.split(/\s+/).filter(Boolean);
  const sentences = splitSentences(raw);
  const lengths = sentences.map((s) => s.split(/\s+/).length);
  const avgSentenceLength = lengths.length > 0 ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const variance = lengths.length > 1
    ? lengths.reduce((sum, len) => sum + (len - avgSentenceLength) ** 2, 0) / lengths.length
    : 0;
  const stdDev = Math.sqrt(variance);

  const clicheHits = [];
  for (const phrase of AI_CLICHES) {
    const re = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const count = (lower.match(re) || []).length;
    if (count > 0) clicheHits.push({ phrase, count });
  }
  const clicheCount = clicheHits.reduce((sum, c) => sum + c.count, 0);

  const lexicalWords = tokenize(raw).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  const uniqueWords = new Set(lexicalWords);
  const lexicalDiversity = lexicalWords.length > 0 ? uniqueWords.size / lexicalWords.length : 0;

  // Count real bullet/numbered-list lines, ignoring numbered section headings
  // such as "1. Introduction" or "6. Limitations and Threats to Validity".
  const bulletLines = raw.split('\n').filter((line) => {
    if (/^\s*[-*•]\s+/.test(line)) return true;
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!numbered) return false;
    const rest = numbered[1].trim();
    const words = rest.split(/\s+/);
    const looksLikeHeading = words.length <= 8 && /^[A-Z]/.test(rest) && !/[.!?]$/.test(rest);
    return !looksLikeHeading;
  }).length;
  const paragraphCount = raw.split(/\n\s*\n/).filter((p) => p.trim().length > 40).length;
  const bulletRatio = paragraphCount > 0 ? bulletLines / Math.max(1, paragraphCount + bulletLines) : 0;

  const passiveMatches = raw.match(/\b(?:is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?[a-z]+(?:ed|en)\b/gi) || [];
  const passiveRatio = sentences.length > 0 ? passiveMatches.length / sentences.length : 0;

  // Style score (0–100, higher = more natural / less AI-patterned)
  let styleScore = 100;
  styleScore -= Math.min(45, clicheCount * 7);
  if (stdDev < 4.5) styleScore -= 14; // monotonous sentence length
  if (avgSentenceLength > 32) styleScore -= 8;
  if (avgSentenceLength < 11) styleScore -= 8;
  if (lexicalDiversity < 0.36) styleScore -= 10;
  if (bulletRatio > 0.25) styleScore -= 12;
  styleScore = Math.max(0, Math.min(100, Math.round(styleScore)));

  const issues = [];
  if (clicheCount > 0) {
    issues.push(`Replace formulaic/AI-sounding phrases: ${clicheHits.slice(0, 8).map((c) => `"${c.phrase}"`).join(', ')}.`);
  }
  if (stdDev < 4.5 && sentences.length > 8) {
    issues.push('Vary sentence length: current sentence lengths are too uniform.');
  }
  if (bulletRatio > 0.25) {
    issues.push('Convert bullet lists into flowing academic prose.');
  }
  if (lexicalDiversity < 0.36 && words.length > 300) {
    issues.push('Increase lexical variety and avoid repeating the same technical nouns.');
  }

  return {
    wordCount: words.length,
    sentenceCount: sentences.length,
    avgSentenceLength: round(avgSentenceLength),
    sentenceLengthStdDev: round(stdDev),
    lexicalDiversity: round(lexicalDiversity),
    clicheCount,
    clicheHits,
    bulletLines,
    bulletRatio: round(bulletRatio),
    passiveRatio: round(passiveRatio),
    styleScore,
    issues,
  };
}

// ─── Grounding audit ──────────────────────────────────────────────────────────

function auditGrounding(paper, sources, claims, citationAudit) {
  const body = getPaperBodyText(paper);
  const paperWords = new Set(tokenize(`${paper.title || ''} ${body}`));
  const sourceText = sources
    .map((s) => `${s.title || ''} ${s.abstract || s.snippet || ''}`)
    .join(' ')
    .toLowerCase();

  // Numeric tokens (percentages / decimal stats) in the manuscript should be
  // traceable to at least one retrieved abstract.
  const numericTokens = [...new Set(
    (body.match(/\b\d+(?:\.\d+)?\s?%|\b\d+\.\d+\b/g) || []).map((t) => t.replace(/\s/g, ''))
  )];
  const sourceNormalized = sourceText.replace(/\s/g, '');
  const ungroundedNumbers = numericTokens.filter((token) => !sourceNormalized.includes(token));
  const numericGrounding = numericTokens.length > 0
    ? (numericTokens.length - ungroundedNumbers.length) / numericTokens.length
    : 1;

  // Supported claims whose source is cited in the manuscript
  const supportedClaims = (claims || []).filter((c) => c.status === 'supported');
  const citedSourceIds = new Set();
  if (citationAudit.citationStyle === 'apa') {
    const labels = buildCitationLabels(sources, 'apa');
    for (const [sourceId, entry] of labels.entries()) {
      if (body.includes(entry.label) || body.includes(entry.narrativeLabel)) citedSourceIds.add(sourceId);
    }
  } else {
    const { cited } = parseNumericCitations(body);
    for (const n of cited) {
      if (n >= 1 && n <= sources.length) citedSourceIds.add(sources[n - 1].id);
    }
  }
  const claimsWithCitedSupport = supportedClaims.filter((c) =>
    (c.sourceIds || []).some((id) => citedSourceIds.has(id))
  ).length;

  const claimGrounding = supportedClaims.length > 0
    ? claimsWithCitedSupport / supportedClaims.length
    : (claims && claims.length > 0 ? 0.5 : 0.4);

  const groundingScore = Math.round(
    Math.max(0, Math.min(100, (claimGrounding * 0.65 + numericGrounding * 0.35) * 100))
  );

  return {
    supportedClaims: supportedClaims.length,
    supportedClaimsCited: claimsWithCitedSupport,
    claimGrounding: round(claimGrounding),
    numericTokens: numericTokens.length,
    ungroundedNumbers: ungroundedNumbers.slice(0, 8),
    numericGrounding: round(numericGrounding),
    groundingScore,
  };
}

// ─── Source quality ───────────────────────────────────────────────────────────

function auditSources(sources) {
  const nowYear = new Date().getFullYear();
  const withYear = sources.filter((s) => Number.isFinite(Number(s.year)) && Number(s.year) > 1900);
  const recent = withYear.filter((s) => nowYear - Number(s.year) <= 5);
  const peerReviewed = sources.filter((s) => {
    const t = String(s.publicationType || s.sourceType || '').toLowerCase();
    if (t.includes('preprint')) return false;
    const venue = String(s.venue || '').toLowerCase();
    return !(venue.includes('arxiv') || venue.includes('biorxiv') || venue.includes('medrxiv') || venue.includes('research square') || venue.includes('ssrn'));
  });
  const withDoi = sources.filter((s) => Boolean(s.doi));
  const withAbstract = sources.filter((s) => String(s.abstract || s.snippet || '').length >= 80);
  const completeMetadata = sources.filter((s) => Boolean(s.title && s.url && (s.authors?.length > 0)));

  const recencyShare = sources.length > 0 ? recent.length / sources.length : 0;
  const peerReviewedShare = sources.length > 0 ? peerReviewed.length / sources.length : 0;
  const metadataCompleteness = sources.length > 0 ? completeMetadata.length / sources.length : 0;

  const score = Math.round(
    Math.max(0, Math.min(100,
      (peerReviewedShare * 0.45 + recencyShare * 0.25 + metadataCompleteness * 0.20 + (sources.length > 0 ? withAbstract.length / sources.length : 0) * 0.10) * 100
    ))
  );

  return {
    sourceCount: sources.length,
    peerReviewedCount: peerReviewed.length,
    peerReviewedShare: round(peerReviewedShare),
    recentCount: recent.length,
    recentShare: round(recencyShare),
    withDoiCount: withDoi.length,
    withAbstractCount: withAbstract.length,
    metadataCompleteness: round(metadataCompleteness),
    sourceQualityScore: score,
  };
}

function auditReferenceValidity(sources) {
  const issues = [];
  let valid = 0;
  sources.forEach((s, i) => {
    const missing = [];
    if (!s.title) missing.push('title');
    if (!s.url && !s.doi) missing.push('URL/DOI');
    if (!Array.isArray(s.authors) || s.authors.length === 0) missing.push('authors');
    if (!s.year) missing.push('year');
    if (missing.length === 0) valid++;
    else issues.push(`Reference ${i + 1} is missing ${missing.join(', ')}.`);
  });
  return {
    validReferences: valid,
    totalReferences: sources.length,
    referenceValidity: sources.length > 0 ? round(valid / sources.length) : 1,
    issues,
  };
}

// ─── Main audit ───────────────────────────────────────────────────────────────

function round(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

/**
 * Run the complete deterministic audit.
 *
 * @param {object} paper    Draft/final paper object
 * @param {object[]} sources Retrieved sources
 * @param {object[]} claims Verified claims
 * @param {object} [opts]   { style, topic }
 */
export function auditPaper(paper, sources = [], claims = [], opts = {}) {
  const style = normalizeStyle(opts.style || paper?.citationStyle || paper?.metadata?.citationStyle || 'ieee');
  const bodyText = getPaperBodyText(paper);

  const citationAudit = auditCitations(paper, sources, style);
  const originality = checkOriginality(bodyText, sources, 8);
  const writingStyle = auditWritingStyle(bodyText);
  const grounding = auditGrounding(paper, sources, claims, citationAudit);
  const sourceQuality = auditSources(sources);
  const referenceValidity = auditReferenceValidity(sources);

  const referenceValidityScore = referenceValidity.referenceValidity;
  const citationScore = Math.round(
    Math.max(0, Math.min(100,
      (citationAudit.citationCoverage * 0.55 +
       citationAudit.paragraphCoverage * 0.25 +
       referenceValidityScore * 0.20) * 100
    ))
  );
  const originalityScore = Math.round(
    Math.max(0, Math.min(100,
      100 - originality.overlapRatio * 420 - Math.max(0, originality.longestMatchWords - 10) * 1.6
    ))
  );

  const overallScore = Math.round(
    Math.max(0, Math.min(100,
      grounding.groundingScore * 0.28 +
      citationScore * 0.22 +
      originalityScore * 0.22 +
      writingStyle.styleScore * 0.14 +
      sourceQuality.sourceQualityScore * 0.14
    ))
  );

  const issues = [];
  if (citationAudit.invalidCitations.length > 0) {
    issues.push(`Remove or correct invalid citations: ${citationAudit.invalidCitations.slice(0, 8).join(', ')}.`);
  }
  if (citationAudit.uncitedSources.length > 0) {
    const labelMap = buildCitationLabels(sources, style);
    const uncitedLabels = citationAudit.uncitedSources
      .map((id) => labelMap.get(id)?.label || id)
      .slice(0, 6);
    issues.push(
      `Cite every reference at least once in the body text (${citationAudit.uncitedSources.length} uncited: ${uncitedLabels.join(', ')}). ` +
      'Remove the uncited entry from the reference list only if it is not relevant.'
    );
  }
  if (citationAudit.paragraphCoverage < 0.6 && citationAudit.totalSources > 0) {
    issues.push('Add explicit source attributions to more paragraphs so each substantive claim is traceable.');
  }
  if (grounding.ungroundedNumbers.length > 0) {
    issues.push(`Verify or remove statistics not traceable to retrieved abstracts: ${grounding.ungroundedNumbers.join(', ')}.`);
  }
  if (grounding.supportedClaims > 0 && grounding.claimGrounding < 0.8) {
    issues.push('Ensure every verified claim is explicitly cited and discussed in the manuscript.');
  }
  if (originality.overlapRatio > 0.04 || originality.longestMatchWords >= 12) {
    issues.push('Paraphrase passages that closely mirror source abstracts (verbatim overlap detected).');
    originality.verbatimPassages.slice(0, 3).forEach((p) => {
      issues.push(`Rewrite close paraphrase: "${p.excerpt}..."`);
    });
  }
  issues.push(...writingStyle.issues);
  issues.push(...referenceValidity.issues);

  const status = overallScore >= 85 ? 'excellent' : overallScore >= 70 ? 'good' : overallScore >= 55 ? 'fair' : 'needs_revision';

  return {
    overallScore,
    status,
    grounded: grounding.groundingScore >= 70 && citationAudit.invalidCitations.length === 0,
    generatedAt: new Date().toISOString(),
    citationStyle: style,
    grounding,
    citations: citationAudit,
    originality,
    writingStyle,
    sourceQuality,
    referenceValidity,
    scores: {
      overall: overallScore,
      grounding: grounding.groundingScore,
      citations: citationScore,
      originality: originalityScore,
      writingStyle: writingStyle.styleScore,
      sourceQuality: sourceQuality.sourceQualityScore,
    },
    issues: [...new Set(issues)],
    recommendations: issues.slice(0, 8),
  };
}
