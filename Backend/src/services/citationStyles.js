/**
 * citationStyles.js
 *
 * Academic citation-style formatting shared by the Writer, Reviewer and
 * export serializers. Supports IEEE, APA 7, ACM and Springer (numeric).
 *
 * Every function here is pure and deterministic so the same reference list is
 * rendered in the paper viewer, Markdown, HTML/PDF and LaTeX exports.
 */

export const PAPER_STYLES = {
  ieee: {
    id: 'ieee',
    label: 'IEEE',
    inline: 'numeric',
    description: 'Numbered citations [1], IEEE reference format',
  },
  apa: {
    id: 'apa',
    label: 'APA 7',
    inline: 'author-year',
    description: 'Author–year citations (Author, Year), APA 7 references',
  },
  acm: {
    id: 'acm',
    label: 'ACM',
    inline: 'numeric',
    description: 'Numbered citations [1], ACM reference format',
  },
  springer: {
    id: 'springer',
    label: 'Springer',
    inline: 'numeric',
    description: 'Numbered citations [1], Springer Nature reference format',
  },
};

export const STYLE_IDS = Object.keys(PAPER_STYLES);

export function normalizeStyle(style) {
  const key = String(style || '').trim().toLowerCase();
  return PAPER_STYLES[key] ? key : 'ieee';
}

export function getStyleMeta(style) {
  return PAPER_STYLES[normalizeStyle(style)];
}

/** Split an author name into given-name tokens and family name. */
export function splitAuthorName(rawName) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!name) return { given: '', family: '' };
  if (name.includes(',')) {
    const [familyPart, ...rest] = name.split(',');
    return {
      family: familyPart.trim(),
      given: rest.join(' ').trim(),
    };
  }
  const parts = name.split(' ');
  if (parts.length === 1) return { given: '', family: parts[0] };
  return { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] };
}

function initialsOf(given) {
  return String(given || '')
    .split(/[\s.-]+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ');
}

function familyOf(rawName) {
  return splitAuthorName(rawName).family;
}

/** Pretty author list for reference entries in the requested style. */
export function formatAuthors(authors, style = 'ieee', { apaNarrative = false } = {}) {
  const list = Array.isArray(authors)
    ? authors.map((a) => String(a || '').trim()).filter(Boolean)
    : [];
  if (list.length === 0) return '';

  const sid = normalizeStyle(style);

  if (sid === 'ieee') {
    const shown = list.slice(0, 6).map((name) => {
      const { given, family } = splitAuthorName(name);
      const initials = initialsOf(given);
      return initials ? `${initials} ${family}` : family;
    });
    if (list.length > 6) return `${shown.slice(0, 3).join(', ')} et al.`;
    if (shown.length === 1) return shown[0];
    if (shown.length === 2) return `${shown[0]} and ${shown[1]}`;
    return `${shown.slice(0, -1).join(', ')}, and ${shown[shown.length - 1]}`;
  }

  if (sid === 'acm') {
    const shown = list.slice(0, 8).map((name) => {
      const { given, family } = splitAuthorName(name);
      const initials = initialsOf(given);
      return initials ? `${initials} ${family}` : family;
    });
    if (list.length > 8) return `${shown[0]} et al.`;
    if (shown.length === 1) return shown[0];
    if (shown.length === 2) return `${shown[0]} and ${shown[1]}`;
    return `${shown.slice(0, -1).join(', ')}, and ${shown[shown.length - 1]}`;
  }

  // APA 7 and Springer use family, initials.
  const formatted = list.map((name) => {
    const { given, family } = splitAuthorName(name);
    const initials = initialsOf(given);
    return initials ? `${family}, ${initials}` : family;
  });

  if (sid === 'springer') {
    if (formatted.length > 6) return `${formatted.slice(0, 3).join(', ')} et al.`;
    if (formatted.length === 1) return formatted[0];
    return `${formatted.slice(0, -1).join(', ')}, ${formatted[formatted.length - 1]}`;
  }

  // APA 7
  if (apaNarrative) {
    const firstFamily = familyOf(list[0]);
    if (list.length === 1) return firstFamily;
    if (list.length === 2) return `${firstFamily} and ${familyOf(list[1])}`;
    return `${firstFamily} et al.`;
  }
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  if (formatted.length <= 20) {
    return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
  }
  return `${formatted.slice(0, 19).join(', ')}, ... ${formatted[formatted.length - 1]}`;
}

/** Short in-text author label used in APA author–year citations. */
export function shortAuthorLabel(authors) {
  const list = Array.isArray(authors) ? authors.map((a) => String(a || '').trim()).filter(Boolean) : [];
  if (list.length === 0) return 'Anon.';
  const first = familyOf(list[0]) || 'Anon.';
  if (list.length === 1) return first;
  if (list.length === 2) return `${first} & ${familyOf(list[1])}`;
  return `${first} et al.`;
}

function cleanTitle(title) {
  return String(title || 'Untitled work')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '');
}

function cleanVenue(source) {
  const venue = source?.venue || source?.journal || source?.containerTitle || '';
  return String(venue || '').replace(/\s+/g, ' ').trim();
}

function doiOf(source) {
  const raw = source?.doi;
  if (!raw) return '';
  const text = String(raw).trim();
  if (!text) return '';
  return text.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
}

function urlOf(source) {
  const raw = source?.url || source?.landingPageUrl || '';
  return String(raw || '').trim();
}

function publicationTypeOf(source) {
  const t = String(source?.publicationType || source?.type || '').toLowerCase();
  const venue = cleanVenue(source).toLowerCase();
  if (t.includes('conference') || t.includes('proceedings') || venue.includes('proceedings') || venue.includes('conference') || venue.includes('symposium')) {
    return 'conference';
  }
  if (t.includes('preprint') || venue.includes('arxiv') || venue.includes('biorxiv') || venue.includes('medrxiv') || venue.includes('research square') || venue.includes('ssrn')) {
    return 'preprint';
  }
  if (t.includes('book') || t.includes('chapter')) return 'book';
  if (t.includes('report') || t.includes('standard') || t.includes('dataset')) return 'report';
  return 'article';
}

function pagesOf(source) {
  const first = source?.firstPage || source?.first_page || source?.pagesFirst || '';
  const last = source?.lastPage || source?.last_page || source?.pagesLast || '';
  if (first && last && String(first) !== String(last)) return `${first}–${last}`;
  if (first) return String(first);
  if (source?.pages) return String(source.pages);
  return '';
}

/** Format a single reference entry for the requested citation style. */
export function formatReference(source, index = 0, style = 'ieee') {
  const sid = normalizeStyle(style);
  const title = cleanTitle(source?.title);
  const authorsRaw = formatAuthors(source?.authors, sid);
  const year = source?.year ? String(source.year) : '';
  const venue = cleanVenue(source);
  const volume = source?.volume ? String(source.volume) : '';
  const issue = source?.issue ? String(source.issue) : '';
  const pages = pagesOf(source);
  const doi = doiOf(source);
  const url = urlOf(source);
  const type = publicationTypeOf(source);

  if (sid === 'ieee') {
    const parts = [];
    parts.push(`${authorsRaw ? `${authorsRaw}, ` : ''}"${title},"`);
    if (type === 'conference') {
      parts.push(`${venue ? `in ${venue}` : 'in Proceedings'}, ${year || 'n.d.'}`);
    } else if (type === 'preprint') {
      parts.push(`${venue || 'Preprint'}, ${year || 'n.d.'}`);
    } else if (type === 'book') {
      parts.push(`${venue ? `${venue}, ` : ''}${year || 'n.d.'}`);
    } else if (type === 'report') {
      parts.push(`${venue || 'Technical Report'}, ${year || 'n.d.'}`);
    } else {
      parts.push(`${venue || 'Journal'},${volume ? ` vol. ${volume},` : ''}${issue ? ` no. ${issue},` : ''}${pages ? ` pp. ${pages},` : ''} ${year || 'n.d.'}`);
    }
    // IEEE separates the publication year from the DOI/URL with a comma.
    if (doi) parts.push(`, doi: ${doi}.`);
    else if (url) parts.push(`, ${url}.`);
    return `[${index + 1}] ${parts.join(' ').replace(/\s+,/g, ',').replace(/\s+\./g, '.').replace(/\s+/g, ' ').trim()}`;
  }

  if (sid === 'apa') {
    const authorPart = authorsRaw ? `${authorsRaw}` : title;
    const datePart = `(${year || 'n.d.'}).`;
    const titlePart = `${title}.`;
    let sourcePart = '';
    if (type === 'conference') {
      sourcePart = venue ? `${venue}.` : '';
    } else if (type === 'preprint') {
      sourcePart = venue ? `${venue}.` : '';
    } else if (type === 'book' || type === 'report') {
      sourcePart = venue && venue.toLowerCase() !== title.toLowerCase() ? `${venue}.` : '';
    } else {
      const volPart = volume ? `${volume}${issue ? `(${issue})` : ''}` : '';
      sourcePart = [venue, volPart, pages].filter(Boolean).join(', ') + (venue || volPart || pages ? '.' : '');
    }
    const link = doi ? `https://doi.org/${doi}` : (url || '');
    const authorStr = authorsRaw ? `${authorPart}.` : '';
    return `${authorStr} ${datePart} ${titlePart} ${sourcePart}${link ? ` ${link}` : ''}`
      .replace(/\s+/g, ' ')
      .replace(/\.\./g, '.')
      .trim();
  }

  if (sid === 'acm') {
    const authorPart = authorsRaw ? `${authorsRaw}.` : '';
    const yearPart = `${year || 'n.d.'}.`;
    const titlePart = `${title}.`;
    let venuePart = '';
    if (type === 'conference') {
      venuePart = venue ? `In ${venue}.` : '';
    } else if (type === 'preprint') {
      venuePart = venue ? `${venue}.` : '';
    } else {
      venuePart = venue
        ? `${venue}${volume ? ` ${volume}` : ''}${issue ? `, ${issue}` : ''}${pages ? `, ${pages}` : ''}.`
        : '';
    }
    const link = doi ? `https://doi.org/${doi}` : url;
    return `${authorPart} ${yearPart} ${titlePart} ${venuePart}${link ? ` ${link}` : ''}`
      .replace(/\s+/g, ' ')
      .replace(/\.\./g, '.')
      .trim();
  }

  // Springer
  const springerAuthors = formatAuthors(source?.authors, 'springer');
  const authorPart = springerAuthors ? `${springerAuthors}` : title;
  const titlePart = springerAuthors ? `${title}.` : '';
  let venuePart = '';
  if (type === 'conference') {
    venuePart = venue ? `In: ${venue}.` : '';
  } else if (type === 'preprint') {
    venuePart = venue ? `${venue}.` : '';
  } else {
    venuePart = `${venue}${venue ? ' ' : ''}${volume || ''}${issue ? `(${issue})` : ''}${pages ? `, ${pages}` : ''}${(venue || volume || pages) ? '.' : ''}`;
  }
  const link = doi ? `https://doi.org/${doi}` : '';
  return `${authorPart}${springerAuthors ? '.' : ''} ${titlePart} ${venuePart} (${year || 'n.d.'}).${link ? ` ${link}` : ''}`
    .replace(/\s+/g, ' ')
    .replace(/\.\./g, '.')
    .trim();
}

/**
 * Build stable in-text citation labels for every source.
 * Returns Map<sourceId, { number, label, narrativeLabel }>.
 */
export function buildCitationLabels(sources = [], style = 'ieee') {
  const sid = normalizeStyle(style);
  const labels = new Map();
  const used = new Map();

  sources.forEach((source, i) => {
    const number = i + 1;
    if (sid === 'apa') {
      const base = shortAuthorLabel(source?.authors);
      const year = source?.year ? String(source.year) : 'n.d.';
      const key = `${base}, ${year}`;
      const seen = (used.get(key) || 0) + 1;
      used.set(key, seen);
      let suffix = '';
      if (seen > 1) {
        // APA disambiguation suffix: a, b, c ...
        suffix = String.fromCharCode(96 + seen);
      }
      const label = `(${base}, ${year}${suffix})`;
      labels.set(source.id, {
        number,
        label,
        narrativeLabel: `${base} (${year}${suffix})`,
      });
    } else {
      labels.set(source.id, {
        number,
        label: `[${number}]`,
        narrativeLabel: `[${number}]`,
      });
    }
  });

  return labels;
}

/** Format all references for a source list. */
export function formatReferenceList(sources = [], style = 'ieee') {
  return sources.map((source, i) => ({
    id: source.id,
    number: i + 1,
    text: formatReference(source, i, style),
  }));
}

/**
 * Strip citations that do not correspond to a retrieved source. This is a hard
 * safety net: the generated paper can never cite a reference that does not exist.
 */
export function sanitizeCitations(text, sources = [], style = 'ieee') {
  let out = String(text ?? '');
  const sid = normalizeStyle(style);
  const count = sources.length;
  const removed = [];

  if (sid === 'apa') {
    const labels = buildCitationLabels(sources, 'apa');
    const valid = new Set();
    const validNarrative = new Set();
    for (const entry of labels.values()) {
      valid.add(entry.label);
      validNarrative.add(entry.narrativeLabel);
    }
    // Parenthetical patterns like (Smith, 2024) / (Smith et al., 2024; Doe, 2023)
    out = out.replace(/\(([^()]{0,160})\)/g, (match, inner) => {
      if (!/\b(19|20)\d{2}\b|\bn\.d\./.test(inner)) return match;
      const pieces = inner.split(/\s*;\s*/);
      const kept = [];
      for (const piece of pieces) {
        const candidate = `(${piece.trim()})`;
        if (valid.has(candidate)) kept.push(piece.trim());
        else if (/,\s*(\d{4}|n\.d\.)[a-z]?$/.test(piece.trim())) removed.push(candidate);
        else kept.push(piece.trim());
      }
      return kept.length > 0 ? `(${kept.join('; ')})` : '';
    });
    return { text: out.replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1'), removed };
  }

  // Numeric styles: expand [1], [1], [2], [1]-[3], [1–3]
  out = out.replace(/\[([^\]]+)\]/g, (match, inner) => {
    if (!/^\s*\d+(?:\s*[-–,]\s*\d+)*\s*$/.test(inner)) return match;
    const numbers = new Set();
    const parts = inner.split(/\s*,\s*/);
    for (const part of parts) {
      const range = part.split(/\s*[-–]\s*/).map((v) => Number.parseInt(v, 10));
      if (range.length === 2 && range.every(Number.isFinite)) {
        const [a, b] = range;
        if (b >= a && b - a <= 40) {
          for (let n = a; n <= b; n++) numbers.add(n);
        }
      } else if (range.length === 1 && Number.isFinite(range[0])) {
        numbers.add(range[0]);
      }
    }
    const kept = [...numbers].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
    const dropped = [...numbers].filter((n) => n < 1 || n > count);
    if (dropped.length > 0) removed.push(`[${dropped.join(', ')}]`);
    if (kept.length === 0) return '';
    // Re-render compactly, preserving ranges of 3+
    const compact = [];
    let i = 0;
    while (i < kept.length) {
      let j = i;
      while (j + 1 < kept.length && kept[j + 1] === kept[j] + 1) j++;
      if (j - i >= 2) compact.push(`${kept[i]}–${kept[j]}`);
      else for (let k = i; k <= j; k++) compact.push(String(kept[k]));
      i = j + 1;
    }
    return `[${compact.join(', ')}]`;
  });

  let cleaned = out
    .replace(/\[\s*\]/g, '')
    .replace(/\s*[-–]\s*(?=[\s.,;:]|$)/g, '')
    .replace(/,\s*([.,;:]|$)/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/,\s+(and|&)\s+/gi, ' $1 ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
  return { text: cleaned, removed };
}
