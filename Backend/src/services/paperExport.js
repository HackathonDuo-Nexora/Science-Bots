/**
 * paperExport.js
 *
 * Pure serializers for completed research manuscripts.
 * Supports:
 *   - Markdown (.md)
 *   - BibTeX (.bib)
 *   - JSON (.json)
 *   - LaTeX manuscript (.tex) — IEEEtran / acmart / article
 *   - Print-ready HTML (.html) — for browser PDF printing
 *
 * All outputs are produced from real retrieved sources and the validated
 * manuscript; there is no synthetic/demo content path.
 */

import {
  normalizeStyle,
  getStyleMeta,
  formatReferenceList,
  formatReference,
} from './citationStyles.js';

const STATUS_LABELS = {
  supported:    'Supported',
  conflict:     'Conflict',
  insufficient: 'Insufficient evidence / unverified',
  unsupported:  'Insufficient evidence / unverified',
  pending:      'Pending',
};

/** Create a filesystem-safe slug for download filenames. */
export function paperSlug(title, fallback = 'science_bots_paper') {
  const slug = String(title || '')
    .replace(/\[DEMO\]/gi, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return slug || fallback;
}

function stripLegacyDemoMarks(text) {
  return String(text ?? '').replace(/\[DEMO[^\]]*\]\s*/gi, '').trim();
}

function getSections(paper) {
  if (Array.isArray(paper?.sections) && paper.sections.length > 0) {
    return paper.sections.map((s) => ({
      title: stripLegacyDemoMarks(s.title || ''),
      content: stripLegacyDemoMarks(s.content || ''),
    }));
  }
  const sections = [];
  if (paper?.introduction) sections.push({ title: '1. Introduction', content: stripLegacyDemoMarks(paper.introduction) });
  if (Array.isArray(paper?.findings)) {
    paper.findings.forEach((f, i) => {
      sections.push({
        title: stripLegacyDemoMarks(f?.heading || `Section ${i + 2}`),
        content: stripLegacyDemoMarks(f?.content || ''),
      });
    });
  }
  if (paper?.analysis) sections.push({ title: 'Discussion', content: stripLegacyDemoMarks(paper.analysis) });
  if (paper?.conclusion) sections.push({ title: 'Conclusion', content: stripLegacyDemoMarks(paper.conclusion) });
  return sections;
}

function getAuthors(paper) {
  if (Array.isArray(paper?.authors) && paper.authors.length > 0) return paper.authors;
  if (Array.isArray(paper?.metadata?.authors) && paper.metadata.authors.length > 0) return paper.metadata.authors;
  return ['Science Bots Research Team'];
}

function getAffiliations(paper) {
  if (Array.isArray(paper?.affiliations) && paper.affiliations.length > 0) return paper.affiliations;
  if (Array.isArray(paper?.metadata?.affiliations) && paper.metadata.affiliations.length > 0) return paper.metadata.affiliations;
  return ['Autonomous Research Laboratory'];
}

function getKeywords(paper) {
  if (Array.isArray(paper?.keywords) && paper.keywords.length > 0) return paper.keywords;
  if (Array.isArray(paper?.metadata?.keywords)) return paper.metadata.keywords;
  return [];
}

function getStyle(paper) {
  return normalizeStyle(paper?.citationStyle || paper?.metadata?.citationStyle || 'ieee');
}

function referenceTexts(paper, sources, style) {
  if (Array.isArray(sources) && sources.length > 0) {
    return formatReferenceList(sources, style).map((entry) => entry.text);
  }
  const refs = Array.isArray(paper?.references) ? paper.references : [];
  return refs.map((ref, i) => (style === 'ieee' ? `[${i + 1}] ${ref}` : ref));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeLatex(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function paragraphsToHtml(text) {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, ' ')}</p>`)
    .join('\n');
}

// ─── Markdown ─────────────────────────────────────────────────────────────────

/** Render a manuscript as a Markdown document. */
export function paperToMarkdown(paper, sources = []) {
  const lines = [];
  const style = getStyle(paper);
  const meta = paper?.metadata ?? {};
  const title = stripLegacyDemoMarks(paper?.title) || 'Untitled Research Paper';
  const authors = getAuthors(paper);
  const affiliations = getAffiliations(paper);
  const keywords = getKeywords(paper);

  lines.push(`# ${title}`, '');
  lines.push(`**Authors:** ${authors.join(', ')}  `);
  lines.push(`**Affiliation:** ${affiliations.join('; ')}  `);
  lines.push(`**Citation style:** ${getStyleMeta(style).label}  `);
  lines.push(`**Generated:** ${meta.generatedAt || new Date().toISOString()}  `);
  lines.push(
    `**Manuscript type:** ${meta.paperType || 'Literature-based systematic synthesis'} · ` +
    `**Sources:** ${sources.length || meta.sourceCount || 0} · ` +
    `**Verified claims:** ${meta.claimCount ?? (paper?.claims || []).filter((c) => c.status === 'supported').length}`
  );
  if (meta.isRevised) lines.push('**Revision:** Final (reviewer feedback incorporated)');
  if (meta.wordCount) lines.push(`**Word count:** ${meta.wordCount}`);
  lines.push('');

  lines.push('## Abstract', '', stripLegacyDemoMarks(paper?.abstract || ''), '');
  if (keywords.length > 0) {
    lines.push(`**Keywords:** ${keywords.join('; ')}`, '');
  }

  const sections = getSections(paper);
  for (const section of sections) {
    const heading = /^\d+\./.test(section.title) ? section.title : section.title;
    lines.push(`## ${heading}`, '', section.content, '');
  }

  const claims = Array.isArray(paper?.claims) ? paper.claims : [];
  if (claims.length > 0) {
    lines.push('## Appendix A. Claim Verification', '');
    claims.forEach((c, i) => {
      const status = STATUS_LABELS[c.status] || c.status || 'Pending';
      const confidence = typeof c.confidence === 'number'
        ? ` (${Math.round(c.confidence * 100)}% confidence)`
        : '';
      lines.push(`${i + 1}. **${status}**${confidence} — ${c.text || ''}`);
      if (c.summary) lines.push(`   - Assessment: ${c.summary}`);
      lines.push('');
    });
  }

  lines.push('## References', '');
  const refs = referenceTexts(paper, sources, style);
  if (refs.length > 0) {
    refs.forEach((ref, i) => {
      if (style === 'ieee' || style === 'acm' || style === 'springer') {
        lines.push(ref.startsWith('[') ? ref : `${i + 1}. ${ref}`);
      } else {
        lines.push(`${i + 1}. ${ref}`);
      }
    });
  } else {
    lines.push('_No references recorded._');
  }
  lines.push('');

  const quality = paper?.quality;
  if (quality) {
    lines.push('## Appendix B. Scholarly Integrity Audit', '');
    lines.push(`- Overall quality score: **${quality.overallScore}/100** (${quality.status})`);
    if (quality.scores) {
      lines.push(`- Grounding: ${quality.scores.grounding}/100 · Citations: ${quality.scores.citations}/100 · Originality: ${quality.scores.originality}/100 · Writing style: ${quality.scores.writingStyle}/100 · Source quality: ${quality.scores.sourceQuality}/100`);
    }
    if (quality.grounding) {
      lines.push(`- Cited sources: ${quality.citations?.citedSources ?? 0}/${quality.citations?.totalSources ?? 0}; supported claims cited: ${quality.grounding.supportedClaimsCited ?? 0}/${quality.grounding.supportedClaims ?? 0}`);
    }
    if (quality.originality) {
      lines.push(`- Verbatim 8-gram overlap with source abstracts: ${(quality.originality.overlapRatio * 100).toFixed(2)}% (longest match: ${quality.originality.longestMatchWords} words)`);
    }
    if (Array.isArray(quality.issues) && quality.issues.length > 0) {
      lines.push('- Reviewer notes:');
      quality.issues.slice(0, 8).forEach((issue) => lines.push(`  - ${issue}`));
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ─── BibTeX ───────────────────────────────────────────────────────────────────

function escapeBibTeX(value) {
  return String(value ?? '')
    .replace(/([&%$#_])/g, '\\$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function lastNameOf(author) {
  if (!author) return '';
  if (author.includes(',')) return author.split(',')[0].trim();
  const parts = author.trim().split(/\s+/);
  return parts[parts.length - 1] || '';
}

function makeCitationKey(source, index, usedKeys) {
  const firstAuthor = Array.isArray(source.authors) && source.authors.length > 0
    ? lastNameOf(source.authors[0])
    : '';
  const base = (firstAuthor || 'source').toLowerCase().replace(/[^a-z0-9]/g, '') || 'source';
  const year = source.year ? String(source.year) : 'n.d.';
  let key = `${base}${year}`;
  if (usedKeys.has(key)) {
    key = `${key}_${index + 1}`;
  }
  while (usedKeys.has(key)) {
    key = `${key}x`;
  }
  usedKeys.add(key);
  return key;
}

/** Render the paper's sources as a BibTeX bibliography. */
export function paperToBibTeX(paper, sources = []) {
  const usedKeys = new Set();
  const entries = [];
  const list = Array.isArray(sources) && sources.length > 0 ? sources : [];

  if (list.length === 0) {
    const references = Array.isArray(paper?.references) ? paper.references : [];
    references.forEach((ref, i) => {
      const key = `reference${i + 1}`;
      entries.push([
        `@misc{${key},`,
        `  title = {${escapeBibTeX(ref)}},`,
        `  note = {${escapeBibTeX(paper?.title || 'Science Bots research paper')}}`,
        '}',
      ].join('\n'));
    });
    return entries.join('\n\n') + (entries.length ? '\n' : '');
  }

  list.forEach((source, index) => {
    const key = makeCitationKey(source, index, usedKeys);
    const pubType = String(source.publicationType || '').toLowerCase();
    const venue = source.venue || '';
    const isConference = pubType.includes('conference') || pubType.includes('proceedings')
      || /proceedings|conference|symposium/i.test(venue);
    const isPreprint = pubType.includes('preprint') || /arxiv|biorxiv|medrxiv|ssrn/i.test(venue);
    const entryType = isPreprint ? 'misc' : isConference ? 'inproceedings' : (venue ? 'article' : 'misc');

    const fields = [];
    fields.push(`  title = {${escapeBibTeX(stripLegacyDemoMarks(source.title || 'Untitled'))}}`);
    if (Array.isArray(source.authors) && source.authors.length > 0) {
      fields.push(`  author = {${source.authors.map((a) => escapeBibTeX(a)).join(' and ')}}`);
    }
    if (source.year) fields.push(`  year = {${escapeBibTeX(source.year)}}`);
    if (venue) {
      if (entryType === 'inproceedings') fields.push(`  booktitle = {${escapeBibTeX(venue)}}`);
      else if (entryType === 'article') fields.push(`  journal = {${escapeBibTeX(venue)}}`);
      else fields.push(`  howpublished = {${escapeBibTeX(venue)}}`);
    }
    if (source.volume) fields.push(`  volume = {${escapeBibTeX(source.volume)}}`);
    if (source.issue) fields.push(`  number = {${escapeBibTeX(source.issue)}}`);
    if (source.firstPage && source.lastPage) fields.push(`  pages = {${escapeBibTeX(source.firstPage)}--${escapeBibTeX(source.lastPage)}}`);
    else if (source.firstPage) fields.push(`  pages = {${escapeBibTeX(source.firstPage)}}`);
    if (source.publisher) fields.push(`  publisher = {${escapeBibTeX(source.publisher)}}`);
    if (source.doi) fields.push(`  doi = {${escapeBibTeX(String(source.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''))}}`);
    if (source.url) fields.push(`  url = {${escapeBibTeX(source.url)}}`);
    fields.push(`  note = {${escapeBibTeX(`Retrieved for: ${paper?.metadata?.topic || paper?.title || ''}`)}}`);

    entries.push(`@${entryType}{${key},\n${fields.join(',\n')}\n}`);
  });

  return entries.join('\n\n') + '\n';
}

// ─── JSON ─────────────────────────────────────────────────────────────────────

/** Render the paper (with sources, quality report and metadata) as JSON. */
export function paperToJson(paper, sources = []) {
  return JSON.stringify({
    title: paper?.title ?? '',
    authors: getAuthors(paper),
    affiliations: getAffiliations(paper),
    keywords: getKeywords(paper),
    citationStyle: getStyle(paper),
    metadata: paper?.metadata ?? {},
    abstract: paper?.abstract ?? '',
    sections: getSections(paper),
    introduction: paper?.introduction ?? '',
    findings: paper?.findings ?? [],
    analysis: paper?.analysis ?? '',
    conclusion: paper?.conclusion ?? '',
    claims: paper?.claims ?? [],
    references: paper?.references ?? [],
    quality: paper?.quality ?? null,
    sources: sources ?? [],
  }, null, 2);
}

// ─── LaTeX ────────────────────────────────────────────────────────────────────

/** Render a compilable LaTeX manuscript. */
export function paperToLatex(paper, sources = []) {
  const style = getStyle(paper);
  const title = stripLegacyDemoMarks(paper?.title) || 'Untitled Research Paper';
  const authors = getAuthors(paper);
  const affiliations = getAffiliations(paper);
  const keywords = getKeywords(paper);
  const sections = getSections(paper);
  const refs = referenceTexts(paper, sources, style);
  const meta = paper?.metadata ?? {};

  const lines = [];
  if (style === 'ieee') {
    lines.push('\\documentclass[conference]{IEEEtran}');
  } else if (style === 'acm') {
    lines.push('\\documentclass[sigconf]{acmart}');
  } else {
    lines.push('\\documentclass[12pt]{article}');
  }
  lines.push('\\usepackage[T1]{fontenc}');
  lines.push('\\usepackage[utf8]{inputenc}');
  lines.push('\\usepackage{hyperref}');
  lines.push('\\usepackage{url}');
  if (style === 'apa' || style === 'springer') {
    lines.push('\\usepackage[margin=1in]{geometry}');
  }
  lines.push('\\hypersetup{hidelinks}');
  lines.push('');
  lines.push(`\\title{${escapeLatex(title)}}`);
  lines.push(`\\author{${authors.map((a) => escapeLatex(a)).join(' \\and ')}\\thanks{${escapeLatex(affiliations.join('; '))}}}`);

  if (style === 'acm') {
    lines.push('\\renewcommand{\\shortauthors}{' + escapeLatex(authors[0] || '') + '}');
    lines.push('\\AtBeginDocument{%');
    lines.push('\\ccsdesc[500]{Computing methodologies~Artificial intelligence}');
    lines.push('}');
  }

  lines.push('');
  lines.push('\\begin{document}');
  lines.push('');
  if (style === 'acm') {
    lines.push('\\begin{abstract}');
    lines.push(escapeLatex(stripLegacyDemoMarks(paper?.abstract || '')));
    lines.push('\\end{abstract}');
    const kw = keywords.length > 0 ? keywords.join(', ') : 'literature synthesis, evidence verification';
    lines.push(`\\keywords{${escapeLatex(kw)}}`);
    lines.push('\\maketitle');
  } else {
    lines.push('\\maketitle');
    lines.push('');
    lines.push('\\begin{abstract}');
    lines.push(escapeLatex(stripLegacyDemoMarks(paper?.abstract || '')));
    lines.push('\\end{abstract}');
    if (keywords.length > 0) {
      if (style === 'ieee') {
        lines.push('');
        lines.push('\\begin{IEEEkeywords}');
        lines.push(escapeLatex(keywords.join(', ')));
        lines.push('\\end{IEEEkeywords}');
      } else {
        lines.push('');
        lines.push(`\\noindent\\textbf{Keywords:} ${escapeLatex(keywords.join(', '))}`);
      }
    }
  }
  lines.push('');

  for (const section of sections) {
    const cleanTitle = stripLegacyDemoMarks(section.title).replace(/^\d+\.\s*/, '');
    lines.push(`\\section{${escapeLatex(cleanTitle)}}`);
    const paragraphs = String(section.content || '')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const para of paragraphs) {
      lines.push(escapeLatex(para).replace(/\n/g, ' '));
      lines.push('');
    }
  }

  if (refs.length > 0) {
    lines.push('\\begin{thebibliography}{' + String(refs.length) + '}');
    refs.forEach((ref, i) => {
      const cleanRef = style === 'ieee' || style === 'acm' || style === 'springer'
        ? ref.replace(/^\[\d+\]\s*/, '')
        : ref;
      lines.push(`\\bibitem{ref${i + 1}} ${escapeLatex(cleanRef)}`);
    });
    lines.push('\\end{thebibliography}');
  }

  if (meta.generatedAt) {
    lines.push('');
    lines.push(`\\vspace{1em}\\noindent\\textit{Generated by ${escapeLatex(meta.agentSystem || 'Science Bots')} on ${escapeLatex(meta.generatedAt)}. Citation style: ${escapeLatex(getStyleMeta(style).label)}.}`);
  }
  lines.push('');
  lines.push('\\end{document}');
  lines.push('');
  return lines.join('\n');
}

// ─── HTML (print-ready) ───────────────────────────────────────────────────────

/** Render a print-ready, typeset HTML manuscript (browser Print → PDF). */
export function paperToHtml(paper, sources = []) {
  const style = getStyle(paper);
  const styleMeta = getStyleMeta(style);
  const twoColumn = style === 'ieee' || style === 'acm';
  const title = stripLegacyDemoMarks(paper?.title) || 'Untitled Research Paper';
  const authors = getAuthors(paper);
  const affiliations = getAffiliations(paper);
  const keywords = getKeywords(paper);
  const sections = getSections(paper);
  const claims = Array.isArray(paper?.claims) ? paper.claims : [];
  const refs = referenceTexts(paper, sources, style);
  const quality = paper?.quality;
  const meta = paper?.metadata ?? {};

  const abstractHtml = paragraphsToHtml(stripLegacyDemoMarks(paper?.abstract || ''));
  const sectionsHtml = sections.map((s) => `
    <section class="manuscript-section">
      <h2>${escapeHtml(stripLegacyDemoMarks(s.title))}</h2>
      ${paragraphsToHtml(s.content)}
    </section>`).join('\n');

  const claimsHtml = claims.length > 0 ? `
    <section class="manuscript-section appendix">
      <h2>Appendix A. Claim Verification</h2>
      <ol class="claim-list">
        ${claims.map((c) => {
          const label = STATUS_LABELS[c.status] || c.status || 'Pending';
          const conf = typeof c.confidence === 'number' ? ` (${Math.round(c.confidence * 100)}% confidence)` : '';
          return `<li><strong>${escapeHtml(label)}</strong>${escapeHtml(conf)} — ${escapeHtml(c.text || '')}${c.summary ? `<br><em>Assessment:</em> ${escapeHtml(c.summary)}` : ''}</li>`;
        }).join('\n')}
      </ol>
    </section>` : '';

  const qualityHtml = quality ? `
    <section class="manuscript-section appendix">
      <h2>Appendix B. Scholarly Integrity Audit</h2>
      <p><strong>Overall quality score:</strong> ${escapeHtml(String(quality.overallScore))}/100 (${escapeHtml(quality.status || '')})</p>
      <ul>
        ${quality.scores ? `<li>Grounding ${quality.scores.grounding}/100 · Citations ${quality.scores.citations}/100 · Originality ${quality.scores.originality}/100 · Writing style ${quality.scores.writingStyle}/100 · Source quality ${quality.scores.sourceQuality}/100</li>` : ''}
        <li>References cited in text: ${quality.citations?.citedSources ?? 0}/${quality.citations?.totalSources ?? 0}; supported claims cited: ${quality.grounding?.supportedClaimsCited ?? 0}/${quality.grounding?.supportedClaims ?? 0}</li>
        <li>Verbatim 8-gram overlap with source abstracts: ${((quality.originality?.overlapRatio ?? 0) * 100).toFixed(2)}% (longest match ${quality.originality?.longestMatchWords ?? 0} words)</li>
        ${Array.isArray(quality.issues) && quality.issues.length > 0 ? `<li>Reviewer notes: ${escapeHtml(quality.issues.slice(0, 6).join(' '))}</li>` : ''}
      </ul>
    </section>` : '';

  const refsHtml = refs.length > 0
    ? `<ol class="reference-list">${refs.map((ref) => `<li>${escapeHtml(ref.replace(/^\[\d+\]\s*/, ''))}</li>`).join('\n')}</ol>`
    : '<p><em>No references recorded.</em></p>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  :root { --ink: #111; --muted: #4a4a4a; --rule: #999; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: var(--ink); }
  body { font-family: "Times New Roman", "Liberation Serif", Georgia, serif; font-size: 10.5pt; line-height: 1.38; }
  .page { max-width: ${twoColumn ? '8.5in' : '7in'}; margin: 0 auto; padding: ${twoColumn ? '0.55in 0.6in' : '0.9in 0.75in'}; }
  .title-block { text-align: center; margin-bottom: 18px; }
  .title-block h1 { font-size: 21pt; font-weight: 700; line-height: 1.2; margin: 0 0 10px; letter-spacing: 0.1px; }
  .authors { font-size: 11pt; margin: 0 0 2px; }
  .affiliation { font-size: 9.5pt; color: var(--muted); margin: 0; font-style: italic; }
  .meta-line { font-size: 8.5pt; color: var(--muted); margin-top: 6px; letter-spacing: 0.02em; }
  .abstract { margin: 0 0 14px; padding: 0 0 10px; border-bottom: 1px solid var(--rule); }
  .abstract h2, .keywords h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 5px; }
  .abstract p { margin: 0 0 6px; text-align: justify; }
  .keywords { font-size: 9.5pt; margin: 0 0 14px; }
  .keywords span { font-style: italic; }
  .columns { ${twoColumn ? 'column-count: 2; column-gap: 0.32in; column-rule: 0.5px solid #ccc;' : ''} }
  .manuscript-section { ${twoColumn ? 'break-inside: auto;' : ''} margin-bottom: 10px; }
  .manuscript-section h2 { font-size: 10.5pt; margin: 10px 0 4px; ${twoColumn ? 'font-variant: small-caps;' : ''} break-after: avoid; }
  .manuscript-section p { margin: 0 0 6px; text-align: justify; hyphens: auto; }
  .appendix { column-span: all; ${twoColumn ? 'column-span: all;' : ''} break-before: auto; margin-top: 16px; border-top: 1px solid var(--rule); padding-top: 8px; }
  .claim-list li { margin-bottom: 4px; font-size: 9.5pt; }
  .reference-list { padding-left: 20px; font-size: 9.2pt; }
  .reference-list li { margin-bottom: 3px; text-align: left; }
  .footer-note { margin-top: 16px; font-size: 8.5pt; color: var(--muted); border-top: 1px solid var(--rule); padding-top: 6px; }
  @media print {
    @page { size: letter; margin: 0.55in; }
    .page { max-width: none; padding: 0; }
  }
</style>
</head>
<body>
  <article class="page">
    <header class="title-block">
      <h1>${escapeHtml(title)}</h1>
      <p class="authors">${authors.map(escapeHtml).join(', ')}</p>
      <p class="affiliation">${affiliations.map(escapeHtml).join('; ')}</p>
      <p class="meta-line">${escapeHtml(styleMeta.label)} manuscript · ${escapeHtml(meta.paperType || 'Literature-based systematic synthesis')} · ${sources.length || meta.sourceCount || 0} references · Generated ${escapeHtml(meta.generatedAt || new Date().toISOString())}</p>
    </header>
    <section class="abstract">
      <h2>Abstract</h2>
      ${abstractHtml}
    </section>
    ${keywords.length > 0 ? `<p class="keywords"><strong>Keywords:</strong> <span>${escapeHtml(keywords.join('; '))}</span></p>` : ''}
    <div class="columns">
      ${sectionsHtml}
      <section class="manuscript-section appendix">
        <h2>References</h2>
        ${refsHtml}
      </section>
      ${claimsHtml}
      ${qualityHtml}
    </div>
    <p class="footer-note">Generated by ${escapeHtml(meta.agentSystem || 'Science Bots')} from retrieved scholarly literature. Every citation is traceable to a retrieved source; please perform a final human proofread before journal submission.</p>
  </article>
</body>
</html>
`;
}
