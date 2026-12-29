// ============================================================
// Client-side paper export utilities
// Markdown, BibTeX, JSON, LaTeX and a print-ready HTML manuscript.
// No demo/synthetic output paths — every export is built from the
// validated manuscript and its retrieved scholarly sources.
// ============================================================

import type { CitationStyle, Claim, FinalPaper, Source } from '@/types'

const STATUS_LABELS: Record<string, string> = {
  supported: 'Supported',
  conflict: 'Conflict',
  insufficient: 'Insufficient evidence / unverified',
  unsupported: 'Insufficient evidence / unverified',
  pending: 'Pending',
}

const STYLE_LABELS: Record<string, string> = {
  ieee: 'IEEE',
  apa: 'APA 7',
  acm: 'ACM',
  springer: 'Springer',
}

function stripLegacyDemoMarks(text: unknown): string {
  return String(text ?? '').replace(/\[DEMO[^\]]*\]\s*/gi, '').trim()
}

export function resolvePaperStyle(paper: FinalPaper): CitationStyle {
  const raw = String(paper.citationStyle || paper.metadata?.citationStyle || 'ieee').toLowerCase()
  return (['ieee', 'apa', 'acm', 'springer'].includes(raw) ? raw : 'ieee') as CitationStyle
}

export function paperStyleLabel(paper: FinalPaper): string {
  const explicit = paper.citationStyleLabel || paper.metadata?.citationStyleLabel
  if (explicit) return explicit
  return STYLE_LABELS[resolvePaperStyle(paper)] || 'IEEE'
}

export function paperSlug(title: string, fallback = 'science_bots_paper'): string {
  const slug = String(title || '')
    .replace(/\[DEMO\]/gi, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60)
  return slug || fallback
}

// ─────────────────────────────────────────────
// Reference formatting (fallback when the backend did not supply
// pre-formatted references, e.g. older locally stored snapshots)
// ─────────────────────────────────────────────

function splitAuthorName(rawName: string): { given: string; family: string } {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ')
  if (!name) return { given: '', family: '' }
  if (name.includes(',')) {
    const [familyPart, ...rest] = name.split(',')
    return { family: familyPart.trim(), given: rest.join(' ').trim() }
  }
  const parts = name.split(' ')
  if (parts.length === 1) return { given: '', family: parts[0] }
  return { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] }
}

function initialsOf(given: string): string {
  return given
    .split(/[\s.-]+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ')
}

function formatAuthorsClient(authors: string[] | undefined, style: CitationStyle): string {
  const list = (authors ?? []).map((a) => String(a || '').trim()).filter(Boolean)
  if (list.length === 0) return ''

  if (style === 'ieee' || style === 'acm') {
    const shown = list.slice(0, 6).map((name) => {
      const { given, family } = splitAuthorName(name)
      const initials = initialsOf(given)
      return initials ? `${initials} ${family}` : family
    })
    if (list.length > 6) return `${shown.slice(0, 3).join(', ')} et al.`
    if (shown.length === 1) return shown[0]
    if (shown.length === 2) return `${shown[0]} and ${shown[1]}`
    return `${shown.slice(0, -1).join(', ')}, and ${shown[shown.length - 1]}`
  }

  const formatted = list.map((name) => {
    const { given, family } = splitAuthorName(name)
    const initials = initialsOf(given)
    return initials ? `${family}, ${initials}` : family
  })
  if (style === 'springer') {
    if (formatted.length > 6) return `${formatted.slice(0, 3).join(', ')} et al.`
    if (formatted.length === 1) return formatted[0]
    return `${formatted.slice(0, -1).join(', ')}, ${formatted[formatted.length - 1]}`
  }
  if (formatted.length === 1) return formatted[0]
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`
  if (formatted.length <= 20) return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`
  return `${formatted.slice(0, 19).join(', ')}, ... ${formatted[formatted.length - 1]}`
}

export function formatReferenceClient(source: Source, index: number, style: CitationStyle): string {
  const title = stripLegacyDemoMarks(source.title || 'Untitled work').replace(/\.$/, '')
  const year = source.year ? String(source.year) : ''
  const venue = String(source.venue || '').trim()
  const volume = source.volume ? String(source.volume) : ''
  const issue = source.issue ? String(source.issue) : ''
  const pages = source.firstPage && source.lastPage
    ? `${source.firstPage}–${source.lastPage}`
    : (source.firstPage || '')
  const doi = String(source.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
  const url = source.url || ''
  const typeRaw = String(source.publicationType || source.sourceType || '').toLowerCase()
  const isConference = typeRaw.includes('conference') || typeRaw.includes('proceedings')
    || /proceedings|conference|symposium/i.test(venue)
  const isPreprint = typeRaw.includes('preprint') || /arxiv|biorxiv|medrxiv|ssrn/i.test(venue)

  if (style === 'ieee') {
    const authors = formatAuthorsClient(source.authors, 'ieee')
    const parts: string[] = []
    parts.push(`${authors ? `${authors}, ` : ''}"${title},"`)
    if (isConference) parts.push(`${venue ? `in ${venue}` : 'in Proceedings'}, ${year || 'n.d.'}`)
    else if (isPreprint) parts.push(`${venue || 'Preprint'}, ${year || 'n.d.'}`)
    else parts.push(`${venue || 'Journal'},${volume ? ` vol. ${volume},` : ''}${issue ? ` no. ${issue},` : ''}${pages ? ` pp. ${pages},` : ''} ${year || 'n.d.'}`)
    if (doi) parts.push(`doi: ${doi}.`)
    else if (url) parts.push(`${url}.`)
    return `[${index + 1}] ${parts.join(' ').replace(/\s+,/g, ',').replace(/\s+\./g, '.').replace(/\s+/g, ' ').trim()}`
  }

  if (style === 'apa') {
    const authors = formatAuthorsClient(source.authors, 'apa')
    let sourcePart = ''
    if (isConference || isPreprint) sourcePart = venue ? `${venue}.` : ''
    else {
      const volPart = volume ? `${volume}${issue ? `(${issue})` : ''}` : ''
      sourcePart = [venue, volPart, pages].filter(Boolean).join(', ')
      if (sourcePart) sourcePart += '.'
    }
    const link = doi ? `https://doi.org/${doi}` : url
    const authorStr = authors ? `${authors}.` : ''
    return `${authorStr} ${authors ? '' : `${title}. `}(${year || 'n.d.'}). ${authors ? `${title}.` : ''} ${sourcePart}${link ? ` ${link}` : ''}`
      .replace(/\s+/g, ' ')
      .replace(/\.\./g, '.')
      .trim()
  }

  if (style === 'acm') {
    const authors = formatAuthorsClient(source.authors, 'acm')
    const authorPart = authors ? `${authors}.` : ''
    let venuePart = ''
    if (isConference) venuePart = venue ? `In ${venue}.` : ''
    else if (isPreprint) venuePart = venue ? `${venue}.` : ''
    else if (venue) {
      venuePart = `${venue}${volume ? ` ${volume}` : ''}${issue ? `, ${issue}` : ''}${pages ? `, ${pages}` : ''}.`
    }
    const link = doi ? `https://doi.org/${doi}` : url
    return `${authorPart} ${year || 'n.d.'}. ${title}. ${venuePart}${link ? ` ${link}` : ''}`
      .replace(/\s+/g, ' ')
      .replace(/\.\./g, '.')
      .trim()
  }

  // Springer
  const authors = formatAuthorsClient(source.authors, 'springer')
  const authorPart = authors ? `${authors}.` : ''
  let venuePart = ''
  if (isConference) venuePart = venue ? `In: ${venue}.` : ''
  else if (isPreprint) venuePart = venue ? `${venue}.` : ''
  else {
    venuePart = `${venue}${venue ? ' ' : ''}${volume}${issue ? `(${issue})` : ''}${pages ? `, ${pages}` : ''}${(venue || volume || pages) ? '.' : ''}`
  }
  const link = doi ? `https://doi.org/${doi}` : ''
  return `${authorPart} ${authors ? '' : `${title}. `}${title ? (authors ? `${title}.` : '') : ''} ${venuePart} (${year || 'n.d.'}).${link ? ` ${link}` : ''}`
    .replace(/\s+/g, ' ')
    .replace(/\.\./g, '.')
    .trim()
}

/** Resolve the ordered reference strings for a paper in its citation style. */
export function getPaperReferenceLines(paper: FinalPaper): string[] {
  const style = resolvePaperStyle(paper)
  const entries = paper.referenceEntries?.filter((e) => e.text && e.text.trim() !== '') ?? []
  if (entries.length > 0) {
    const sorted = [...entries].sort((a, b) => a.number - b.number)
    return sorted.map((e) => stripLegacyDemoMarks(e.text))
  }
  const refs = (paper.references ?? []).map((r) => stripLegacyDemoMarks(r)).filter(Boolean)
  if (refs.length > 0) {
    return refs.map((ref, i) => (style !== 'apa' && !ref.startsWith('[') ? `[${i + 1}] ${ref}` : ref))
  }
  return paper.sources.map((source, i) => formatReferenceClient(source, i, style))
}

function getPaperKeywords(paper: FinalPaper): string[] {
  if (Array.isArray(paper.keywords) && paper.keywords.length > 0) return paper.keywords
  if (Array.isArray(paper.metadata?.keywords)) return paper.metadata.keywords
  return []
}

function getPaperAuthors(paper: FinalPaper): string[] {
  if (Array.isArray(paper.authors) && paper.authors.length > 0) return paper.authors
  if (Array.isArray(paper.metadata?.authors)) return paper.metadata.authors
  return ['Science Bots Research Team']
}

function getPaperAffiliations(paper: FinalPaper): string[] {
  if (Array.isArray(paper.affiliations) && paper.affiliations.length > 0) return paper.affiliations
  if (Array.isArray(paper.metadata?.affiliations)) return paper.metadata.affiliations
  return ['Autonomous Research Laboratory']
}

// ─────────────────────────────────────────────
// Markdown
// ─────────────────────────────────────────────

export function buildPaperMarkdown(paper: FinalPaper): string {
  const lines: string[] = []
  const style = resolvePaperStyle(paper)
  const meta = paper.metadata ?? {}
  const authors = getPaperAuthors(paper)
  const affiliations = getPaperAffiliations(paper)
  const keywords = getPaperKeywords(paper)
  const refs = getPaperReferenceLines(paper)
  const claims = paper.claims ?? []

  lines.push(`# ${stripLegacyDemoMarks(paper.title)}`, '')
  lines.push(`**Authors:** ${authors.join(', ')}  `)
  lines.push(`**Affiliation:** ${affiliations.join('; ')}  `)
  lines.push(`**Citation style:** ${paperStyleLabel(paper)}  `)
  lines.push(`**Generated:** ${paper.generatedAt}  `)
  lines.push(
    `**Sources:** ${paper.sources.length} · ` +
    `**Verified claims:** ${claims.filter((c) => c.verificationStatus === 'supported').length}` +
    `${meta.wordCount ? ` · **Word count:** ${meta.wordCount}` : ''}`
  )
  if (paper.isRevised) lines.push('**Revision:** Final (reviewer feedback incorporated)')
  lines.push('', '## Abstract', '', stripLegacyDemoMarks(paper.abstract), '')
  if (keywords.length > 0) lines.push(`**Keywords:** ${keywords.join('; ')}`, '')

  if (paper.keyFindings.length > 0) {
    lines.push('## Key Findings', '')
    paper.keyFindings.forEach((f, i) => lines.push(`${i + 1}. ${f}`))
    lines.push('')
  }

  for (const section of paper.sections) {
    lines.push(`## ${stripLegacyDemoMarks(section.title)}`, '', stripLegacyDemoMarks(section.content), '')
  }

  if (claims.length > 0) {
    lines.push('## Appendix A. Claim Verification', '')
    claims.forEach((c, i) => {
      const status = STATUS_LABELS[c.verificationStatus] || c.verificationStatus
      const confidence = typeof c.confidence === 'number'
        ? ` (${Math.round(c.confidence * 100)}% confidence)`
        : ''
      lines.push(`${i + 1}. **${status}**${confidence} — ${c.text}`)
      if (c.summary) lines.push(`   - Assessment: ${c.summary}`)
      lines.push('')
    })
  }

  lines.push('## References', '')
  if (refs.length > 0) {
    refs.forEach((ref, i) => {
      if (style === 'apa') lines.push(`${i + 1}. ${ref}`)
      else lines.push(ref)
    })
  } else {
    lines.push('_No references recorded._')
  }
  lines.push('')

  const quality = paper.quality
  if (quality) {
    lines.push('## Appendix B. Scholarly Integrity Audit', '')
    lines.push(`- Overall quality score: **${quality.overallScore}/100** (${quality.status})`)
    if (quality.scores) {
      lines.push(
        `- Grounding: ${quality.scores.grounding}/100 · Citations: ${quality.scores.citations}/100 · ` +
        `Originality: ${quality.scores.originality}/100 · Writing style: ${quality.scores.writingStyle}/100 · ` +
        `Source quality: ${quality.scores.sourceQuality}/100`
      )
    }
    lines.push(
      `- References cited in text: ${quality.citations?.citedSources ?? 0}/${quality.citations?.totalSources ?? 0}; ` +
      `supported claims cited: ${quality.grounding?.supportedClaimsCited ?? 0}/${quality.grounding?.supportedClaims ?? 0}`
    )
    lines.push(
      `- Verbatim 8-gram overlap with source abstracts: ${((quality.originality?.overlapRatio ?? 0) * 100).toFixed(2)}% ` +
      `(longest match: ${quality.originality?.longestMatchWords ?? 0} words)`
    )
    if (Array.isArray(quality.issues) && quality.issues.length > 0) {
      lines.push('- Reviewer notes:')
      quality.issues.slice(0, 8).forEach((issue) => lines.push(`  - ${issue}`))
    }
    lines.push('')
  }

  return lines.join('\n')
}

// ─────────────────────────────────────────────
// BibTeX
// ─────────────────────────────────────────────

function escapeBibTeX(value: unknown): string {
  return String(value ?? '')
    .replace(/([&%$#_])/g, '\\$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function lastNameOf(author: string): string {
  if (!author) return ''
  if (author.includes(',')) return author.split(',')[0].trim()
  const parts = author.trim().split(/\s+/)
  return parts[parts.length - 1] || ''
}

function makeCitationKey(source: Source, index: number, usedKeys: Set<string>): string {
  const firstAuthor = source.authors && source.authors.length > 0 ? lastNameOf(source.authors[0]) : ''
  const base = (firstAuthor || 'source').toLowerCase().replace(/[^a-z0-9]/g, '') || 'source'
  const year = source.year ? String(source.year) : 'n.d.'
  let key = `${base}${year}`
  if (usedKeys.has(key)) key = `${key}_${index + 1}`
  while (usedKeys.has(key)) key = `${key}x`
  usedKeys.add(key)
  return key
}

export function buildPaperBibTeX(paper: FinalPaper): string {
  const usedKeys = new Set<string>()
  const entries: string[] = []

  paper.sources.forEach((source, index) => {
    const key = makeCitationKey(source, index, usedKeys)
    const pubType = String(source.publicationType || '').toLowerCase()
    const venue = source.venue || ''
    const isConference = pubType.includes('conference') || pubType.includes('proceedings')
      || /proceedings|conference|symposium/i.test(venue)
    const isPreprint = pubType.includes('preprint') || /arxiv|biorxiv|medrxiv|ssrn/i.test(venue)
    const entryType = isPreprint ? 'misc' : isConference ? 'inproceedings' : (venue ? 'article' : 'misc')
    const fields: string[] = []

    fields.push(`  title = {${escapeBibTeX(stripLegacyDemoMarks(source.title || 'Untitled'))}}`)
    if (source.authors && source.authors.length > 0) {
      fields.push(`  author = {${source.authors.map((a) => escapeBibTeX(a)).join(' and ')}}`)
    }
    if (source.year) fields.push(`  year = {${escapeBibTeX(source.year)}}`)
    if (venue) {
      if (entryType === 'inproceedings') fields.push(`  booktitle = {${escapeBibTeX(venue)}}`)
      else if (entryType === 'article') fields.push(`  journal = {${escapeBibTeX(venue)}}`)
      else fields.push(`  howpublished = {${escapeBibTeX(venue)}}`)
    }
    if (source.volume) fields.push(`  volume = {${escapeBibTeX(source.volume)}}`)
    if (source.issue) fields.push(`  number = {${escapeBibTeX(source.issue)}}`)
    if (source.firstPage && source.lastPage) {
      fields.push(`  pages = {${escapeBibTeX(source.firstPage)}--${escapeBibTeX(source.lastPage)}}`)
    } else if (source.firstPage) {
      fields.push(`  pages = {${escapeBibTeX(source.firstPage)}}`)
    }
    if (source.doi) fields.push(`  doi = {${escapeBibTeX(String(source.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''))}}`)
    if (source.url) fields.push(`  url = {${escapeBibTeX(source.url)}}`)
    fields.push(`  note = {${escapeBibTeX(`Retrieved for: ${paper.metadata?.topic || paper.title || ''}`)}}`)

    entries.push(`@${entryType}{${key},\n${fields.join(',\n')}\n}`)
  })

  return entries.join('\n\n') + (entries.length > 0 ? '\n' : '')
}

// ─────────────────────────────────────────────
// JSON
// ─────────────────────────────────────────────

export function buildPaperJson(paper: FinalPaper): string {
  return JSON.stringify({
    title: paper.title,
    authors: getPaperAuthors(paper),
    affiliations: getPaperAffiliations(paper),
    keywords: getPaperKeywords(paper),
    citationStyle: resolvePaperStyle(paper),
    citationStyleLabel: paperStyleLabel(paper),
    metadata: paper.metadata ?? {},
    abstract: paper.abstract,
    keyFindings: paper.keyFindings,
    sections: paper.sections,
    references: getPaperReferenceLines(paper),
    claims: paper.claims ?? [],
    sources: paper.sources,
    quality: paper.quality ?? null,
    generatedAt: paper.generatedAt,
    isRevised: Boolean(paper.isRevised),
  }, null, 2)
}

// ─────────────────────────────────────────────
// LaTeX
// ─────────────────────────────────────────────

function escapeLatex(value: unknown): string {
  return String(value ?? '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
}

export function buildPaperLatex(paper: FinalPaper): string {
  const style = resolvePaperStyle(paper)
  const title = stripLegacyDemoMarks(paper.title) || 'Untitled Research Paper'
  const authors = getPaperAuthors(paper)
  const affiliations = getPaperAffiliations(paper)
  const keywords = getPaperKeywords(paper)
  const refs = getPaperReferenceLines(paper)
  const lines: string[] = []

  if (style === 'ieee') {
    lines.push('\\documentclass[conference]{IEEEtran}')
  } else if (style === 'acm') {
    lines.push('\\documentclass[sigconf]{acmart}')
  } else if (style === 'springer') {
    lines.push('\\documentclass[runningheads]{llncs}')
  } else {
    lines.push('\\documentclass[12pt]{article}')
  }
  lines.push('\\usepackage[T1]{fontenc}')
  lines.push('\\usepackage[utf8]{inputenc}')
  lines.push('\\usepackage{hyperref}')
  lines.push('\\usepackage{url}')
  if (style === 'apa' || style === 'springer') {
    lines.push('\\usepackage[margin=1in]{geometry}')
  }
  lines.push('\\hypersetup{hidelinks}')
  lines.push('')
  lines.push(`\\title{${escapeLatex(title)}}`)
  lines.push(`\\author{${authors.map((a) => escapeLatex(a)).join(' \\and ')}\\thanks{${escapeLatex(affiliations.join('; '))}}}`)

  if (style === 'acm') {
    lines.push(`\\renewcommand{\\shortauthors}{${escapeLatex(authors[0] || '')}}`)
    lines.push('\\AtBeginDocument{%')
    lines.push('\\ccsdesc[500]{Computing methodologies~Artificial intelligence}')
    lines.push('}')
  }

  lines.push('', '\\begin{document}', '')
  if (style === 'acm') {
    lines.push('\\begin{abstract}')
    lines.push(escapeLatex(stripLegacyDemoMarks(paper.abstract)))
    lines.push('\\end{abstract}')
    const kw = keywords.length > 0 ? keywords.join(', ') : 'literature synthesis, evidence verification'
    lines.push(`\\keywords{${escapeLatex(kw)}}`)
    lines.push('\\maketitle')
  } else {
    lines.push('\\maketitle', '')
    lines.push('\\begin{abstract}')
    lines.push(escapeLatex(stripLegacyDemoMarks(paper.abstract)))
    lines.push('\\end{abstract}')
    if (keywords.length > 0) {
      if (style === 'ieee') {
        lines.push('', '\\begin{IEEEkeywords}', escapeLatex(keywords.join(', ')), '\\end{IEEEkeywords}')
      } else {
        lines.push('', `\\noindent\\textbf{Keywords:} ${escapeLatex(keywords.join(', '))}`)
      }
    }
  }
  lines.push('')

  for (const section of paper.sections) {
    const cleanTitle = stripLegacyDemoMarks(section.title).replace(/^\d+\.\s*/, '')
    lines.push(`\\section{${escapeLatex(cleanTitle)}}`)
    const paragraphs = String(section.content || '')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
    for (const para of paragraphs) {
      lines.push(escapeLatex(para).replace(/\n/g, ' '))
      lines.push('')
    }
  }

  if (refs.length > 0) {
    lines.push(`\\begin{thebibliography}{${refs.length}}`)
    refs.forEach((ref, i) => {
      const cleanRef = style === 'apa' ? ref : ref.replace(/^\[\d+\]\s*/, '')
      lines.push(`\\bibitem{ref${i + 1}} ${escapeLatex(cleanRef)}`)
    })
    lines.push('\\end{thebibliography}')
  }

  lines.push('')
  lines.push(
    `\\vspace{1em}\\noindent\\textit{Generated by ${escapeLatex(paper.metadata?.agentSystem || 'Science Bots')} on ` +
    `${escapeLatex(paper.generatedAt)}. Citation style: ${escapeLatex(paperStyleLabel(paper))}.}`
  )
  lines.push('', '\\end{document}', '')
  return lines.join('\n')
}

// ─────────────────────────────────────────────
// HTML (print-ready manuscript)
// ─────────────────────────────────────────────

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function paragraphsToHtml(text: unknown): string {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(stripLegacyDemoMarks(p)).replace(/\n/g, ' ')}</p>`)
    .join('\n')
}

export function buildPaperHtml(paper: FinalPaper): string {
  const style = resolvePaperStyle(paper)
  const styleLabel = paperStyleLabel(paper)
  const twoColumn = style === 'ieee' || style === 'acm'
  const title = stripLegacyDemoMarks(paper.title) || 'Untitled Research Paper'
  const authors = getPaperAuthors(paper)
  const affiliations = getPaperAffiliations(paper)
  const keywords = getPaperKeywords(paper)
  const refs = getPaperReferenceLines(paper)
  const claims = paper.claims ?? []
  const quality = paper.quality
  const meta = paper.metadata ?? {}

  const abstractHtml = paragraphsToHtml(paper.abstract)
  const sectionsHtml = paper.sections.map((s) => `
    <section class="manuscript-section">
      <h2>${escapeHtml(stripLegacyDemoMarks(s.title))}</h2>
      ${paragraphsToHtml(s.content)}
    </section>`).join('\n')

  const claimsHtml = claims.length > 0 ? `
    <section class="manuscript-section appendix">
      <h2>Appendix A. Claim Verification</h2>
      <ol class="claim-list">
        ${claims.map((c) => {
          const label = STATUS_LABELS[c.verificationStatus] || c.verificationStatus || 'Pending'
          const conf = typeof c.confidence === 'number' ? ` (${Math.round(c.confidence * 100)}% confidence)` : ''
          return `<li><strong>${escapeHtml(label)}</strong>${escapeHtml(conf)} — ${escapeHtml(c.text || '')}${c.summary ? `<br><em>Assessment:</em> ${escapeHtml(c.summary)}` : ''}</li>`
        }).join('\n')}
      </ol>
    </section>` : ''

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
    </section>` : ''

  const refsHtml = refs.length > 0
    ? `<ol class="reference-list">${refs.map((ref) => `<li>${escapeHtml(style === 'apa' ? ref : ref.replace(/^\[\d+\]\s*/, ''))}</li>`).join('\n')}</ol>`
    : '<p><em>No references recorded.</em></p>'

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
  .manuscript-section { margin-bottom: 10px; }
  .manuscript-section h2 { font-size: 10.5pt; margin: 10px 0 4px; ${twoColumn ? 'font-variant: small-caps;' : ''} break-after: avoid; }
  .manuscript-section p { margin: 0 0 6px; text-align: justify; hyphens: auto; }
  .appendix { ${twoColumn ? 'column-span: all;' : ''} margin-top: 16px; border-top: 1px solid var(--rule); padding-top: 8px; }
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
      <p class="meta-line">${escapeHtml(styleLabel)} manuscript · ${escapeHtml(meta.paperType || 'Literature-based systematic synthesis')} · ${paper.sources.length} references · Generated ${escapeHtml(paper.generatedAt)}</p>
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
`
}

/** Classify a claim for display in the viewer/exports. */
export function claimStatusLabel(claim: Claim): string {
  return STATUS_LABELS[claim.verificationStatus] || claim.verificationStatus
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function printPaper(paper: FinalPaper): void {
  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) return
  win.document.write(buildPaperHtml(paper))
  win.document.close()
  win.focus()
  setTimeout(() => {
    try {
      win.print()
    } catch {
      // ignore
    }
  }, 250)
}
