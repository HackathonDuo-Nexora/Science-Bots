/**
 * realResearchProvider.js
 *
 * Real research provider using the OpenAlex scholarly works API with Crossref
 * as a legitimate fallback. No synthetic data is ever produced.
 *
 * Retrieval pipeline:
 *   - Larger candidate pool (40 works) filtered for topical relevance
 *   - Retracted works and non-scholarly item types are excluded
 *   - Full abstracts are preserved for grounded synthesis
 *   - Candidates are ranked by relevance, citation impact, recency and
 *     abstract completeness with venue-diversity capping
 *   - Deduplication across passes by DOI, URL and normalised title
 *   - Evidence-grounded claim candidates are extracted from every included
 *     abstract (not just the first two sources)
 *
 * Interface:
 *   search({ topic, existingSources, pass }) → Promise<{ sources: [], claims: [] }>
 */

import crypto from 'crypto';

// ─── Stop Words for Relevance Scoring ─────────────────────────────────────────

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
  'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
  'to', 'was', 'were', 'will', 'with', 'about', 'into', 'over', 'via',
  'using', 'toward', 'towards', 'through', 'under', 'how', 'what', 'why',
  'does', 'can', 'could', 'should', 'would', 'between', 'among', 'within',
]);

const EXCLUDED_WORK_TYPES = new Set([
  'paratext', 'editorial', 'erratum', 'letter', 'retraction', 'peer-review', 'supplementary-materials',
]);

// ─── Normalization & Parsing Helpers ─────────────────────────────────────────

export function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|ref|source|fbclid|gclid|origin)/i.test(key)) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return rawUrl.trim().replace(/\/$/, '');
  }
}

export function extractDomain(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'unknown';
  }
}

function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ');
}

function normalizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDoi(doi) {
  return String(doi || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
}

function cleanAbstract(text, maxLen = 3000) {
  let clean = String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  // Strip leading structured-abstract labels like "Background:" only at the very start repeatedly
  clean = clean.replace(/^(?:background|objective|objectives|purpose|introduction|methods?|methodology|results?|conclusions?|aims?)\s*:\s*/i, '').trim();
  if (clean.length > maxLen) clean = `${clean.slice(0, maxLen - 1).trim()}…`;
  return clean;
}

function makeExcerpt(abstract, title, venue, year) {
  if (abstract && abstract.length >= 40) {
    return abstract.length > 520 ? `${abstract.slice(0, 517).trim()}…` : abstract;
  }
  const v = venue || 'Academic literature';
  return `${title}. Published in ${v} (${year || 'Recent'}).`;
}

function determineSourceType(item, domain) {
  const domainLower = domain.toLowerCase();
  const typeLower = (item.type || item.publicationType || '').toLowerCase();

  if (domainLower.endsWith('.gov') || domainLower.includes('.gov.') || domainLower.endsWith('.mil')) {
    return 'government';
  }
  if (domainLower.includes('news') || domainLower.includes('reuters') || domainLower.includes('bbc') || domainLower.includes('bloomberg')) {
    return 'news';
  }
  if (typeLower.includes('report') || typeLower.includes('dataset') || typeLower.includes('standard')) {
    return 'technical';
  }
  return 'academic';
}

function publicationTypeFromOpenAlex(item) {
  const t = String(item.type || '').toLowerCase();
  if (t.includes('proceedings') || t.includes('conference')) return 'conference';
  if (t.includes('preprint')) return 'preprint';
  if (t.includes('book')) return 'book';
  if (t.includes('report')) return 'report';
  if (t.includes('review')) return 'review';
  return 'article';
}

function publicationTypeFromCrossref(item) {
  const t = String(item.type || '').toLowerCase();
  if (t.includes('proceedings') || t.includes('conference')) return 'conference';
  if (t.includes('posted-content') || t.includes('preprint')) return 'preprint';
  if (t.includes('book')) return 'book';
  if (t.includes('report')) return 'report';
  return 'article';
}

const GENERIC_AI_TERMS = new Set([
  'ai', 'artificial', 'intelligence', 'agent', 'agents', 'agentic',
  'model', 'models', 'system', 'systems', 'learning', 'machine',
  'algorithm', 'algorithms', 'deep', 'neural', 'framework', 'frameworks',
  'study', 'analysis', 'empirical', 'paper', 'literature', 'review',
  'approach', 'methods', 'methodology', 'evaluation', 'performance', 'benchmark',
]);

const CONTRASTING_DOMAINS = [
  { domain: 'finance', keywords: ['finance', 'financial', 'banking', 'market', 'markets', 'stock', 'stocks', 'portfolio', 'asset', 'assets', 'trading', 'cryptocurrency', 'bitcoin', 'blockchain', 'macroeconomic', 'fiscal'] },
  { domain: 'medical', keywords: ['medical', 'medicine', 'diagnosis', 'diagnostic', 'clinical', 'patient', 'patients', 'healthcare', 'disease', 'diseases', 'therapy', 'hospital', 'pathology', 'radiology', 'oncology', 'physician', 'biomedical'] },
  { domain: 'quantum', keywords: ['quantum', 'qubit', 'qubits', 'entanglement', 'superposition', 'coherence'] },
  { domain: 'astronomy', keywords: ['galaxy', 'galaxies', 'stellar', 'cosmology', 'telescope', 'astronomical', 'planetary', 'astrophysics'] },
  { domain: 'agriculture', keywords: ['crop', 'crops', 'farming', 'agricultural', 'soil', 'irrigation', 'yield', 'harvest'] },
];

export function isSourceRelevant(topic, title, snippet, minScore = 0.6) {
  return calculateRelevance(topic, title, snippet) >= minScore;
}

function normalizeForMatch(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildKeywordPattern(kw) {
  const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const variants = new Set();

  if (kw.endsWith('ies') && kw.length > 4) {
    variants.add(`${esc.slice(0, -3)}(?:y|ies)`);
  } else if (kw.endsWith('y') && kw.length > 3) {
    variants.add(`${esc.slice(0, -1)}(?:y|ies)`);
  } else if (kw.endsWith('s') && kw.length > 3) {
    const base = esc.slice(0, -1);
    variants.add(`${base}(?:s|es|ing|ed)?`);
  } else {
    variants.add(`${esc}(?:s|es)?`);
  }

  // Basic morphology so e.g. "prediction" matches predict/predicts/predicting/
  // predictions/predictive, without matching unrelated words like "graphene"
  // for "graph".
  if (kw.endsWith('ion') && kw.length > 5) {
    const root = esc.slice(0, -3);
    ['', 'e', 'es', 'ed', 'ing', 'ion', 'ions', 'ive', 'ively', 's'].forEach((suffix) => {
      variants.add(`${root}${suffix}`);
    });
  }
  if (kw.endsWith('ing') && kw.length > 5) {
    const root = esc.slice(0, -3);
    ['', 'e', 'es', 'ed', 'ing'].forEach((suffix) => variants.add(`${root}${suffix}`));
  }
  if (kw.endsWith('ed') && kw.length > 4) {
    const root = esc.slice(0, -2);
    ['', 'e', 'es', 'ed', 'ing'].forEach((suffix) => variants.add(`${root}${suffix}`));
  }

  return new RegExp(`\\b(?:${[...variants].join('|')})\\b`, 'i');
}

function textMatchesKeyword(text, kw) {
  if (!text || !kw) return false;
  return buildKeywordPattern(kw).test(text);
}

const DOMAIN_STEM_LENGTH = 5;

/** Return the domain keyword group a topic word belongs to, if any. */
function findDomainGroup(word) {
  for (const group of CONTRASTING_DOMAINS) {
    for (const kw of group.keywords) {
      if (kw === word) return group;
      if (word.length >= DOMAIN_STEM_LENGTH && kw.length >= DOMAIN_STEM_LENGTH) {
        if (word.startsWith(kw.slice(0, DOMAIN_STEM_LENGTH)) || kw.startsWith(word.slice(0, DOMAIN_STEM_LENGTH))) {
          return group;
        }
      }
    }
  }
  return null;
}

/** Match a single topic keyword against a text, with domain-aware synonyms. */
function matchKeywordScore(keyword, titleLower, snippetLower, group) {
  if (textMatchesKeyword(titleLower, keyword)) return 1.0;
  if (group) {
    for (const synonym of group.keywords) {
      if (synonym !== keyword && textMatchesKeyword(titleLower, synonym)) return 1.0;
    }
  }
  if (textMatchesKeyword(snippetLower, keyword)) return 0.8;
  if (group) {
    for (const synonym of group.keywords) {
      if (synonym !== keyword && textMatchesKeyword(snippetLower, synonym)) return 0.75;
    }
  }
  return 0;
}

export function calculateRelevance(topic, title, snippet) {
  if (!topic || typeof topic !== 'string' || !topic.trim()) return 0.0;

  const topicWords = topic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));

  if (topicWords.length === 0) return 0.0;

  const domainKeywords = topicWords.filter((w) => !GENERIC_AI_TERMS.has(w));
  const genericKeywords = topicWords.filter((w) => GENERIC_AI_TERMS.has(w));
  const titleLower = (title || '').toLowerCase();
  const snippetLower = (snippet || '').toLowerCase();
  const combinedText = `${titleLower} ${snippetLower}`;

  for (const group of CONTRASTING_DOMAINS) {
    const topicHasDomain = group.keywords.some((kw) => topic.toLowerCase().includes(kw));
    if (topicHasDomain) {
      for (const otherGroup of CONTRASTING_DOMAINS) {
        if (otherGroup.domain === group.domain) continue;
        const paperHasOtherDomain = otherGroup.keywords.some((kw) => combinedText.includes(kw));
        const paperHasCurrentDomain = group.keywords.some((kw) => combinedText.includes(kw));
        if (paperHasOtherDomain && !paperHasCurrentDomain) {
          return 0.0;
        }
      }
    }
  }

  if (domainKeywords.length > 0) {
    const matchesDomain = domainKeywords.some(
      (kw) => matchKeywordScore(kw, titleLower, snippetLower, findDomainGroup(kw)) > 0
    );
    if (!matchesDomain) {
      return 0.15;
    }
  }

  // Coverage-based scoring: every domain keyword contributes, so a tangential
  // paper sharing only one or two generic terms cannot score highly. Domain
  // keywords also accept synonyms from the same curated domain group (for
  // example "medical diagnosis" matches "clinical diagnostic").
  const keywordCoverage = (keywords, allowSynonyms) => {
    if (keywords.length === 0) return 0;
    let points = 0;
    for (const kw of keywords) {
      const group = allowSynonyms ? findDomainGroup(kw) : null;
      points += matchKeywordScore(kw, titleLower, snippetLower, group);
    }
    return Math.min(1, points / keywords.length);
  };

  const domainCoverage = domainKeywords.length > 0 ? keywordCoverage(domainKeywords, true) : 1;
  const genericCoverage = genericKeywords.length > 0 ? keywordCoverage(genericKeywords, false) : 1;

  let finalScore = domainKeywords.length > 0
    ? domainCoverage * 0.85 + genericCoverage * 0.15
    : genericCoverage;

  // Short topics (one or two domain terms, e.g. "Graph Neural Networks")
  // are inherently less specific; one strong title match plus partial
  // coverage is sufficient while still requiring topical alignment.
  if (domainKeywords.length > 0 && domainKeywords.length <= 2 && domainCoverage >= 0.5) {
    finalScore = Math.max(finalScore, 0.72);
  }

  // Full-phrase bonus when the exact topic appears in the title or abstract.
  const normalizedTopic = normalizeForMatch(topic);
  const normalizedTitle = normalizeForMatch(title);
  const normalizedSnippet = normalizeForMatch(snippet);
  if (normalizedTopic.length >= 8 && normalizedTitle.includes(normalizedTopic)) {
    finalScore = Math.max(finalScore, 1.0);
  } else if (normalizedTopic.length >= 8 && normalizedSnippet.includes(normalizedTopic)) {
    finalScore = Math.max(finalScore, 0.9);
  }

  return Math.round(Math.min(1.0, Math.max(0.0, finalScore)) * 100) / 100;
}

/**
 * Extract pending claim candidates grounded in real source abstracts.
 * Each claim carries the exact evidence excerpt and source id.
 */
function extractClaims(sources, topic, pass = 'initial') {
  const claims = [];
  const maxClaims = pass === 'initial' ? 10 : 6;

  for (const source of sources) {
    if (claims.length >= maxClaims) break;

    const abstract = cleanAbstract(source.abstract || source.snippet || '');
    let claimText = '';
    let hasSubstantiveEvidence = false;

    if (abstract.length > 50) {
      const sentences = abstract
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.replace(/^[\s\-•]+/, '').trim())
        .filter((s) =>
          s.length >= 55 &&
          s.length <= 280 &&
          !/^(purpose|background|methodology|methods|conclusion|results|abstract|objective|aim|introduction)\s*:/i.test(s) &&
          !/^copyright|^©|^this article is protected/i.test(s)
        );
      // Prefer sentences that look like findings (contain result/association/improve/show etc.)
      const findingLike = sentences.find((s) => /\b(results?|find|found|show|shows|demonstrat|improv|increas|decreas|reduc|indicat|suggest|associat|achiev|outperform|effective|significant|report|observ|reveal|conclude)\b/i.test(s));
      const chosen = findingLike || sentences[0];
      if (chosen) {
        claimText = chosen.length > 260 ? `${chosen.slice(0, 257).trim()}…` : chosen;
        hasSubstantiveEvidence = true;
      }
    }

    if (!claimText) {
      claimText = `The study "${source.title}" investigates aspects of ${topic}.`;
      // A title-only description is a weak candidate; do not claim direct evidence.
      hasSubstantiveEvidence = false;
    }

    const evidenceId = hasSubstantiveEvidence
      ? `ev_${source.id.replace(/^src_/, '')}`
      : null;
    const evidenceList = hasSubstantiveEvidence
      ? [{
          id: evidenceId,
          sourceId: source.id,
          text: claimText,
          excerpt: claimText,
        }]
      : [];

    claims.push({
      id: `claim_${crypto.randomUUID().replace(/-/g, '')}`,
      text: claimText,
      status: 'pending',
      sourceIds: [source.id],
      evidenceIds: evidenceId ? [evidenceId] : [],
      evidence: evidenceList,
    });
  }

  return claims;
}

/**
 * Fetch OpenAlex with retries for transient errors (429, 500, 503),
 * respecting Retry-After headers, bounded exponential backoff with jitter,
 * and a 20s timeout.
 */
export async function fetchOpenAlexWithRetry(url, options, maxRetries = 2) {
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);

      if ((res.status === 429 || res.status === 500 || res.status === 503) && attempt <= maxRetries) {
        let delayMs = 0;
        const retryAfter = res.headers.get('retry-after') || res.headers.get('Retry-After');
        if (retryAfter) {
          const parsed = parseInt(retryAfter, 10);
          if (!isNaN(parsed) && parsed > 0) {
            delayMs = Math.min(parsed * 1000, 8000);
          }
        }
        if (!delayMs) {
          const base = 1500 * Math.pow(2, attempt - 1);
          const jitter = Math.random() * 400;
          delayMs = Math.min(base + jitter, 8000);
        }

        console.warn(`[RealResearchProvider] OpenAlex returned HTTP ${res.status} (attempt ${attempt}). Retrying in ${Math.round(delayMs)}ms...`);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        if (attempt <= maxRetries) {
          console.warn(`[RealResearchProvider] OpenAlex timed out (attempt ${attempt}). Retrying...`);
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        throw new Error('OpenAlex search request timed out after 20s.');
      }
      if (attempt <= maxRetries) {
        console.warn(`[RealResearchProvider] Network error (attempt ${attempt}): ${err.message}. Retrying...`);
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      throw err;
    }
  }
}

function rankCandidates(candidates, topic, minRelevance = 0.6) {
  const currentYear = new Date().getFullYear();
  const scored = candidates
    .map(({ source, rawText }) => {
      const relevance = source.relevance ?? calculateRelevance(topic, source.title, rawText);
      const citationSignal = Math.min(1, Math.log1p(source.citedBy || 0) / Math.log1p(600));
      const yearNum = Number(source.year);
      const age = Number.isFinite(yearNum) && yearNum > 1900 ? Math.max(0, currentYear - yearNum) : 12;
      const recency = 1 - Math.min(1, age / 15);
      const abstractQuality = (source.abstract || '').length >= 180 ? 1 : (source.abstract || '').length >= 80 ? 0.5 : 0;
      const score = relevance * 0.52 + citationSignal * 0.20 + recency * 0.16 + abstractQuality * 0.12;
      return { source, relevance, score };
    })
    // Re-apply the relevance gate after ranking/merging so weak tangential
    // records can never slip into the final corpus.
    .filter((item) => item.relevance >= minRelevance);
  scored.sort((a, b) => b.score - a.score);

  // Venue diversity: cap 3 works per venue unless not enough candidates
  const perVenue = new Map();
  const picked = [];
  const overflow = [];
  for (const item of scored) {
    const venueKey = String(item.source.venue || 'unknown').toLowerCase();
    const count = perVenue.get(venueKey) || 0;
    if (count < 3) {
      perVenue.set(venueKey, count + 1);
      picked.push(item.source);
    } else {
      overflow.push(item.source);
    }
  }
  return picked.length > 0 ? picked : overflow;
}

/**
 * Retrieve scholarly works from OpenAlex.
 */
export async function searchOpenAlex({ topic, existingSources = [], pass = 'initial', targetCount = 12 }) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Research topic must be a non-empty string.');

  const searchQuery = pass === 'supplementary'
    ? cleanTopic
    : cleanTopic;

  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', searchQuery);
  url.searchParams.set('per_page', String(Math.min(50, Math.max(targetCount * 3, 35))));
  url.searchParams.set('filter', 'is_retracted:false');

  if (process.env.OPENALEX_API_KEY) {
    url.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  }

  const contactEmail = process.env.RESEARCH_CONTACT_EMAIL || 'research@sciencebots.org';
  url.searchParams.set('mailto', contactEmail);

  const res = await fetchOpenAlexWithRetry(url.toString(), {
    headers: {
      'User-Agent': `ScienceBots-ResearchAgent/2.0 (mailto:${contactEmail})`,
      'Accept': 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`OpenAlex API HTTP ${res.status}: ${res.statusText}`);
  }

  const data = await res.json();
  const existingUrls = new Set((existingSources || []).map((s) => normalizeUrl(s.url).toLowerCase()).filter(Boolean));
  const existingDois = new Set((existingSources || []).map((s) => normalizeDoi(s.doi)).filter(Boolean));
  const existingTitles = new Set((existingSources || []).map((s) => normalizeTitle(s.title)).filter(Boolean));
  const seenInPass = new Set();
  const candidates = [];

  for (const item of data.results || []) {
    if (!item || !item.title) continue;
    const title = String(item.title).replace(/\s+/g, ' ').trim();
    if (title.length < 8) continue;
    if (item.is_retracted === true) continue;
    const workType = String(item.type || '').toLowerCase();
    if (EXCLUDED_WORK_TYPES.has(workType)) continue;
    if (item.language && typeof item.language === 'string' && !/^en\b/i.test(item.language)) continue;
    const openAlexYear = Number(item.publication_year);
    if (Number.isFinite(openAlexYear) && openAlexYear > new Date().getFullYear() + 1) continue;

    const rawUrl = item.doi || item.primary_location?.landing_page_url
      || (item.locations && item.locations[0]?.landing_page_url)
      || (item.primary_location?.pdf_url)
      || null;
    if (!rawUrl) continue;

    const normUrl = normalizeUrl(rawUrl);
    const normKey = normUrl.toLowerCase();
    const doiKey = normalizeDoi(item.doi);
    const titleKey = normalizeTitle(title);
    if (existingUrls.has(normKey) || (doiKey && existingDois.has(doiKey)) || existingTitles.has(titleKey)) continue;
    if (seenInPass.has(normKey) || (doiKey && seenInPass.has(`doi:${doiKey}`)) || seenInPass.has(`title:${titleKey}`)) continue;
    seenInPass.add(normKey);
    if (doiKey) seenInPass.add(`doi:${doiKey}`);
    seenInPass.add(`title:${titleKey}`);

    const domain = extractDomain(normUrl);
    const abstract = cleanAbstract(reconstructAbstract(item.abstract_inverted_index));
    const venue = item.primary_location?.source?.display_name || null;
    const year = item.publication_year ?? null;
    const snippet = makeExcerpt(abstract, title, venue, year);
    const sourceType = determineSourceType(item, domain);
    const relevanceText = `${abstract} ${item.keywords?.map((k) => k.display_name).join(' ') || ''}`;
    const relevance = calculateRelevance(cleanTopic, title, relevanceText);
    const minRelevance = pass === 'supplementary' ? 0.8 : 0.6;

    if (!isSourceRelevant(cleanTopic, title, relevanceText, minRelevance)) {
      console.log(`[RealResearchProvider] Rejected unrelated OpenAlex source: "${title}" (relevance: ${relevance})`);
      continue;
    }

    const authors = Array.isArray(item.authorships)
      ? item.authorships
          .map((a) => a?.author?.display_name)
          .filter((name) => typeof name === 'string' && name.trim())
          .slice(0, 12)
      : [];
    const biblio = item.biblio || {};
    const oaLocation = item.best_oa_location || item.primary_location || null;

    candidates.push({
      rawText: `${abstract} ${item.keywords?.map((k) => k.display_name).join(' ') || ''}`,
      source: {
        id: `src_${crypto.randomUUID().replace(/-/g, '')}`,
        title,
        url: normUrl,
        domain,
        snippet,
        abstract,
        sourceType,
        publicationType: publicationTypeFromOpenAlex(item),
        relevance,
        year,
        authors,
        venue,
        citedBy: typeof item.cited_by_count === 'number' ? item.cited_by_count : 0,
        doi: typeof item.doi === 'string' ? item.doi : null,
        volume: biblio.volume ?? null,
        issue: biblio.issue ?? null,
        firstPage: biblio.first_page ?? null,
        lastPage: biblio.last_page ?? null,
        publisher: item.primary_location?.source?.host_organization_name ?? null,
        openAccessUrl: oaLocation?.pdf_url || oaLocation?.landing_page_url || null,
        isOpenAccess: Boolean(item.open_access?.is_oa),
        language: item.language ?? null,
        sourceProvider: 'OpenAlex',
        demo: false,
      },
    });
  }

  const minRelevance = pass === 'supplementary' ? 0.8 : 0.6;
  const ranked = rankCandidates(candidates, cleanTopic, minRelevance).slice(0, targetCount);
  const claims = extractClaims(ranked, cleanTopic, pass);
  return { sources: ranked, claims, retrievedCandidates: (data.results || []).length };
}

/**
 * Legitimate alternative scholarly works provider using Crossref's official
 * API. Used when OpenAlex encounters rate limits or service disruptions.
 */
export async function searchCrossref({ topic, existingSources = [], pass = 'initial', targetCount = 12 }) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) throw new Error('Research topic must be a non-empty string.');

  const searchQuery = pass === 'supplementary'
    ? `${cleanTopic} recent advances`
    : cleanTopic;

  const contactEmail = process.env.RESEARCH_CONTACT_EMAIL || 'research@sciencebots.org';
  const rows = Math.min(60, Math.max(targetCount * 3, 35));
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(searchQuery)}&rows=${rows}&mailto=${encodeURIComponent(contactEmail)}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': `ScienceBots-ResearchAgent/2.0 (mailto:${contactEmail})`,
      'Accept': 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Crossref API HTTP ${res.status}: ${res.statusText}`);
  }

  const data = await res.json();
  const items = data.message?.items || [];
  const existingUrls = new Set((existingSources || []).map((s) => normalizeUrl(s.url).toLowerCase()).filter(Boolean));
  const existingDois = new Set((existingSources || []).map((s) => normalizeDoi(s.doi)).filter(Boolean));
  const existingTitles = new Set((existingSources || []).map((s) => normalizeTitle(s.title)).filter(Boolean));
  const seenInPass = new Set();
  const candidates = [];

  for (const item of items) {
    const title = Array.isArray(item.title) ? item.title[0] : item.title;
    if (!title || typeof title !== 'string' || title.trim().length < 8) continue;
    const cleanItemTitle = title.replace(/\s+/g, ' ').trim();
    if (item.language && typeof item.language === 'string' && !/^en\b/i.test(item.language)) continue;
    const crossrefYear = Number(
      item.published?.['date-parts']?.[0]?.[0]
      || item.issued?.['date-parts']?.[0]?.[0]
      || item.created?.['date-parts']?.[0]?.[0]
    );
    if (Number.isFinite(crossrefYear) && crossrefYear > new Date().getFullYear() + 1) continue;

    const rawUrl = item.DOI ? `https://doi.org/${item.DOI}` : item.URL;
    if (!rawUrl) continue;

    const normUrl = normalizeUrl(rawUrl);
    const normKey = normUrl.toLowerCase();
    const doiKey = normalizeDoi(item.DOI);
    const titleKey = normalizeTitle(cleanItemTitle);
    if (existingUrls.has(normKey) || (doiKey && existingDois.has(doiKey)) || existingTitles.has(titleKey)) continue;
    if (seenInPass.has(normKey) || (doiKey && seenInPass.has(`doi:${doiKey}`)) || seenInPass.has(`title:${titleKey}`)) continue;
    seenInPass.add(normKey);
    if (doiKey) seenInPass.add(`doi:${doiKey}`);
    seenInPass.add(`title:${titleKey}`);

    const domain = extractDomain(normUrl);
    const container = item['container-title']?.[0] || item.container_title?.[0] || null;
    const year = item.published?.['date-parts']?.[0]?.[0]
      || item.issued?.['date-parts']?.[0]?.[0]
      || item.created?.['date-parts']?.[0]?.[0]
      || null;
    const authors = Array.isArray(item.author)
      ? item.author
          .map((a) => [a?.given, a?.family].filter(Boolean).join(' ').trim() || a?.name)
          .filter((name) => typeof name === 'string' && name.trim())
          .slice(0, 12)
      : [];

    const abstract = cleanAbstract(item.abstract || '');
    const snippet = makeExcerpt(abstract, cleanItemTitle, container, year);
    const pubType = publicationTypeFromCrossref(item);
    const sourceType = determineSourceType({ type: pubType }, domain);
    const relevanceText = abstract || `${cleanItemTitle} ${container || ''}`;
    const relevance = calculateRelevance(cleanTopic, cleanItemTitle, relevanceText);
    const minRelevance = pass === 'supplementary' ? 0.8 : 0.6;

    if (!isSourceRelevant(cleanTopic, cleanItemTitle, relevanceText, minRelevance)) {
      console.log(`[RealResearchProvider] Rejected unrelated Crossref source: "${cleanItemTitle}" (relevance: ${relevance})`);
      continue;
    }

    const page = String(item.page || '');
    const [firstPage, lastPage] = page.includes('-') ? page.split('-') : [page || null, null];

    candidates.push({
      rawText: abstract || title,
      source: {
        id: `src_${crypto.randomUUID().replace(/-/g, '')}`,
        title: cleanItemTitle,
        url: normUrl,
        domain: domain || 'doi.org',
        snippet,
        abstract,
        sourceType,
        publicationType: pubType,
        relevance,
        year,
        authors,
        venue: container,
        citedBy: typeof item['is-referenced-by-count'] === 'number' ? item['is-referenced-by-count'] : 0,
        doi: item.DOI || null,
        volume: item.volume ?? null,
        issue: item.issue ?? null,
        firstPage: firstPage || null,
        lastPage: lastPage || null,
        publisher: item.publisher ?? null,
        openAccessUrl: null,
        isOpenAccess: false,
        language: item.language ?? null,
        sourceProvider: 'Crossref',
        demo: false,
      },
    });
  }

  const minRelevance = pass === 'supplementary' ? 0.8 : 0.6;
  const ranked = rankCandidates(candidates, cleanTopic, minRelevance).slice(0, targetCount);
  const claims = extractClaims(ranked, cleanTopic, pass);
  return { sources: ranked, claims, retrievedCandidates: items.length };
}

// In-flight query deduplication to prevent duplicate concurrent queries
const inflightSearches = new Map();

/**
 * Real research provider querying OpenAlex with automatic fallback to Crossref.
 *
 * @returns {Promise<{ sources: object[], claims: object[], databases: string[], retrievedCandidates: number }>}
 */
export async function search({ topic, existingSources = [], pass = 'initial' }) {
  if (!topic || typeof topic !== 'string' || !topic.trim()) {
    throw new Error('Research topic must be a non-empty string.');
  }

  const cleanTopic = topic.trim();
  const targetCount = pass === 'supplementary' ? 6 : 12;
  const inflightKey = `${cleanTopic}::${pass}::${(existingSources || []).length}`;

  if (inflightSearches.has(inflightKey)) {
    return inflightSearches.get(inflightKey);
  }

  const execute = async () => {
    let openAlexErr = null;

    // 1. Primary: OpenAlex scholarly API
    try {
      const result = await searchOpenAlex({
        topic: cleanTopic,
        existingSources,
        pass,
        targetCount,
      });

      if (result.sources.length > 0 || pass === 'initial') {
        return { ...result, databases: ['OpenAlex'] };
      }
    } catch (err) {
      openAlexErr = err;
      console.warn(`[RealResearchProvider] OpenAlex search failed: ${err.message}. Trying Crossref fallback...`);
    }

    // 2. Secondary: Crossref fallback
    try {
      const crossrefResult = await searchCrossref({
        topic: cleanTopic,
        existingSources,
        pass,
        targetCount,
      });

      if (crossrefResult.sources.length > 0) {
        console.log(`[RealResearchProvider] Crossref retrieved ${crossrefResult.sources.length} scholarly sources for "${cleanTopic}".`);
        return { ...crossrefResult, databases: ['OpenAlex (unavailable)', 'Crossref'] };
      }
    } catch (crossrefErr) {
      console.warn(`[RealResearchProvider] Crossref search failed: ${crossrefErr.message}.`);
      if (openAlexErr) {
        throw new Error(`Real research providers failed: OpenAlex (${openAlexErr.message}) & Crossref (${crossrefErr.message})`);
      }
      throw crossrefErr;
    }

    if (openAlexErr) {
      throw openAlexErr;
    }

    return { sources: [], claims: [], databases: ['OpenAlex', 'Crossref'], retrievedCandidates: 0 };
  };

  const promise = execute().finally(() => {
    inflightSearches.delete(inflightKey);
  });

  inflightSearches.set(inflightKey, promise);
  return promise;
}
