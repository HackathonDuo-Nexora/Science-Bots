# Science Bots

Autonomous AI Research Team for AgentForge 2026 — an end-to-end system that turns a research topic into a citation-validated, publication-style manuscript grounded only in real retrieved scholarly literature.

**Track:** The Research Team

---

## What it does

Enter a topic, pick a citation style (IEEE, APA 7, ACM, Springer), optionally add author/affiliation details, and a team of specialized agents runs a real research workflow:

- **Orchestrator** — plans the mission, coordinates handoffs and tracks progress
- **Researcher** — retrieves real scholarly sources from OpenAlex (with retry/backoff) and fails over to Crossref, then ranks and filters by relevance. No demo data, no synthetic fallback.
- **Analyzer** — verifies claims against retrieved evidence with Gemini; unsupported claims are demoted, never asserted
- **Writer** — drafts a grounded, 7-section manuscript via Gemini with citation validation and a forced revision pass
- **Reviewer** — runs a deterministic scholarly integrity audit: citation validity/coverage, claim grounding, ungrounded statistics, verbatim 8-gram overlap against source abstracts, AI-cliché detection, writing-style variety and source-quality metrics

## Key features

- **Real-only research** — every reference is a retrieved scholarly record with metadata (authors, venue, year, DOI, volume/pages, abstract). Failures are reported honestly.
- **Publishable manuscript structure** — title page, abstract, keywords, numbered sections, formatted reference list, claim-verification appendix and integrity audit appendix.
- **Selectable citation styles** — IEEE, APA 7, ACM, Springer, applied consistently to in-text citation markers, references and exports.
- **Originality & AI-writing audit** — 8-gram overlap check against source abstracts, AI-cliché detection, sentence-length variance, lexical diversity and bullet-stacking checks; the Writer revises once using these findings.
- **Multi-format export** — Markdown, BibTeX, JSON, LaTeX (`.tex`, IEEEtran/acmart/llncs/article) and a print-ready typeset HTML manuscript for PDF printing.
- **Session history & live observability** — SSE event stream, live source and claim panels, session reopen/delete/export, recent topics and resume-last-paper on device.

---

## Repository Structure

```
Science-Bots/
├── Frontend/   # React + Vite + TypeScript + Three.js UI
├── Backend/    # Express API, agent pipeline, real retrieval, Gemini writer/reviewer
├── n8n/        # Workflow exports and documentation
├── docs/       # Architecture and API documentation
├── .gitignore
└── README.md
```

See `Backend/README.md` for API endpoints, environment variables and the pipeline contract.

---

## Live Deployment

- **Frontend (Netlify):** https://effortless-duckanoo-f35f47.netlify.app
- **Backend API (Render):** https://science-bots-backend.onrender.com
- **Health check:** https://science-bots-backend.onrender.com/api/health

> The backend sleeps on Render's free tier; the first request may take ~30–60 seconds to wake the service.

---

## Setup

**Backend**

```bash
cd Backend
cp .env.example .env   # add GEMINI_API_KEY
npm install
npm run dev            # http://localhost:3000
npm test               # 56 tests
```

**Frontend**

```bash
cd Frontend
npm install
npm run dev            # http://localhost:5173
npm run build
```

For production builds set `VITE_API_URL=https://science-bots-backend.onrender.com` (the app also falls back to the Render API on non-localhost hosts).

---

## Team

- **Frontend** — UI layer, 3D research lab, live activity, paper viewer and client-side exports
- **Backend** — Express API, agents, real scholarly retrieval, Gemini writer/reviewer, integrity audit and export serializers

---

## Status

Working real-mode research pipeline with full grounded manuscript generation, integrity auditing, multi-style exports and session history.
