# Science Bots — Backend

Express API backend for the Science Bots autonomous AI research system.

Every research session runs strictly on **real retrieved scholarly literature** (OpenAlex primary, Crossref failover) and a Gemini-powered Writer/Reviewer loop. There is no demo or synthetic fallback: if retrieval or generation fails, the session fails honestly with an explicit error.

## Quick Start

```bash
cd Backend
cp .env.example .env   # set GEMINI_API_KEY
npm install
npm run dev
```

Server starts on `http://localhost:3000`.

## Pipeline

1. **Orchestrator** plans the session and coordinates handoffs.
2. **Researcher** queries OpenAlex (with retry/backoff and 429 handling) and fails over to Crossref, then ranks, deduplicates and gates results by relevance. Full abstracts and bibliographic metadata are preserved.
3. **Analyzer** verifies candidate claims against retrieved evidence with Gemini. Claims without supporting evidence are demoted to unsupported — never marked supported without evidence.
4. **Writer** drafts a grounded 7-section manuscript in the selected citation style (IEEE, APA 7, ACM, Springer). Fabricated citation markers are stripped and the bibliography is built only from retrieved sources.
5. **Reviewer** runs a deterministic scholarly integrity audit: citation validity and coverage, claim grounding, ungrounded statistics, verbatim 8-gram overlap against source abstracts, AI-cliché / writing-style checks, and source-quality metrics.
6. **Writer (revision)** performs one forced revision pass driven by the audit findings; the final paper carries the audit report and reviewer notes.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check (mode, activeSessions, uptimeSeconds) |
| GET | `/api/research` | List session history (`?status=completed\|running\|cancelled\|error`, `?q=`, `?limit=`) |
| POST | `/api/research` | Start a real research session (`{ topic, style?, authorName?, affiliation? }`, topic max 300 chars, style one of `ieee\|apa\|acm\|springer`) |
| GET | `/api/research/:id` | Get research state (events, claims, sources, paper) |
| GET | `/api/research/:id/events` | SSE stream |
| GET | `/api/research/:id/paper` | Get generated paper |
| GET | `/api/research/:id/export` | Download paper (`?format=markdown\|bibtex\|json\|latex\|html`, default markdown) |
| POST | `/api/research/:id/cancel` | Cancel a running research session |
| DELETE | `/api/research/:id` | Delete a session from in-memory history |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `RESEARCH_MODE` | `real` | Always `real` — real scholarly retrieval only |
| `GEMINI_API_KEY` | — | Required: Gemini Analyzer, Writer and Reviewer |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Optional primary model; automatic cascade across flash models on failure |
| `OPENALEX_API_KEY` | — | Optional (OpenAlex works without a key) |
| `RESEARCH_CONTACT_EMAIL` | `research@sciencebots.org` | Optional polite-pool contact for OpenAlex/Crossref |

## Tests

```bash
npm test
```

Runs the full suite (56 tests, 19 suites) including real-mode end-to-end with mocked OpenAlex + Gemini, scholarly quality audit, citation styles, export serializers, session history, cancellation and HTTP endpoint checks.

## SSE Integration

Frontend connects via:

```js
const es = new EventSource(`${BACKEND_URL}/api/research/${researchId}/events`);
es.addEventListener('agent_update', (e) => { ... });
```

## Event Types

`research_started` · `agent_update` · `handoff` · `source_found` · `claim_verified`  
`insufficient_evidence` · `conflict_detected` · `revision_required` · `paper_updated`  
`paper_completed` · `error`
