# 🔬 Science Bots — Autonomous AI Research Team

### From Research Questions to Evidence-Grounded Findings

Science Bots is a multi-agent AI research platform that turns a research topic into a publication-style manuscript grounded only in real retrieved scholarly literature. It retrieves and ranks sources from OpenAlex (with Crossref failover), verifies claims against the retrieved evidence, drafts and revises the paper with Gemini, and runs a deterministic scholarly integrity audit before presenting the final manuscript.

🌐 **Live Demo:** [Science Bots](https://effortless-duckanoo-f35f47.netlify.app)  
💻 **GitHub Repository:** [HackathonDuo-Nexora/Science-Bots](https://github.com/HackathonDuo-Nexora/Science-Bots)

> The backend is deployed as a Render Web Service from `render.yaml`. On Render's free tier the first request may take 30–60 seconds to wake up.

---

## ✨ Features

- 🤖 **Multi-Agent Research Workflow:** Orchestrator, Researcher, Analyzer, Writer and Reviewer agents collaborate through the research mission.
- 📚 **Real Scholarly Literature Only:** Retrieves real sources from OpenAlex (with retry/backoff) and fails over to Crossref. No demo data, no synthetic fallback — failures are reported honestly.
- 🔎 **Evidence-Based Claim Verification:** Evaluates claims against retrieved abstracts with Gemini. Unsupported claims are marked unverified instead of being asserted.
- 🧠 **Grounded Manuscript Generation:** Gemini Writer drafts a structured 7-section academic paper with citation validation, followed by a Reviewer pass and one forced revision.
- ⚖️ **Scholarly Integrity Audit:** Deterministic scoring of grounding, citation coverage, originality (8-gram overlap against sources), writing style / AI-cliché detection and source quality.
- 📝 **Selectable Citation Styles:** IEEE, APA 7, ACM and Springer, with optional manuscript author/affiliation details.
- 📤 **Multi-Format Exports:** Markdown, BibTeX, LaTeX (`.tex`), print-ready HTML, JSON and browser print-to-PDF.
- 🖥️ **Interactive Research Laboratory:** Live SSE event stream, source and claim panels, session history, reopen/delete, recent topics and resume-last-paper on device.
- ☁️ **Cloud Deployment:** Frontend on Netlify, backend API on Render.

## 🏗️ How It Works

```mermaid
flowchart TD
    A[Research Topic + Citation Style] --> B[Orchestrator]
    B --> C[Researcher]
    C --> D[OpenAlex / Crossref]
    D --> E[Relevance Filtering & Ranking]
    E --> F[Analyzer: Claim Verification]
    F --> G[Writer: Grounded Draft]
    G --> H[Reviewer: Integrity Audit & Feedback]
    H --> I[Writer: Forced Revision]
    I --> J[Final Manuscript + Sources + Audit]
```

### Meet the Agents

| Agent | Responsibility |
|---|---|
| 🎯 Orchestrator | Plans the mission, coordinates handoffs and tracks progress. |
| 📚 Researcher | Queries OpenAlex/Crossref, deduplicates, ranks and filters sources by relevance, preserving abstracts and bibliographic metadata. |
| 🧠 Analyzer | Extracts candidate claims and verifies each against retrieved evidence; unsupported claims are demoted. |
| ✍️ Writer | Drafts a grounded, 7-section manuscript in the selected citation style, validates citations and revises from reviewer feedback. |
| 🔍 Reviewer | Runs a deterministic integrity audit: citation validity/coverage, claim grounding, ungrounded statistics, verbatim overlap, AI-cliché style checks and source quality. |

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Zustand, Framer Motion, React Three Fiber |
| Backend | Node.js, Express, Server-Sent Events |
| AI Integration | Google Gemini API (Analyzer, Writer, Reviewer) |
| Research Sources | OpenAlex, Crossref |
| Testing | Node.js test runner, TypeScript checks, Vite build |
| Version Control | Git, GitHub |
| Frontend Hosting | Netlify |
| Backend Hosting | Render |

## 🔬 Evidence Verification & Integrity

Science Bots distinguishes between a source that is relevant to a topic and evidence that directly supports a claim.

1. Sources are filtered for relevance, language, publication year and retraction status, then ranked.
2. Claims are extracted and checked against retrieved abstracts; claims with inadequate evidence are marked **INSUFFICIENT EVIDENCE / UNVERIFIED**.
3. Citations are stripped if they do not match a retrieved source; the writer is forced to cite every reference and revise once.
4. A deterministic audit reports a quality score with grounding, citation coverage, originality (8-gram overlap), writing style and source-quality components.

> **Research integrity matters:** Automated verification does not guarantee scientific correctness. Sources, citations, and AI-generated conclusions should be independently checked before being used as authoritative findings.

## 🚀 Try the Live Demo

**[Launch Science Bots →](https://effortless-duckanoo-f35f47.netlify.app)**

Example research topics:

- Graph neural networks for molecular property prediction
- Federated learning for privacy-preserving healthcare
- Retrieval-augmented generation for scientific writing
- Transformer architectures for time-series forecasting

Results depend on source availability, external API limits, and AI model availability.

## 💻 Run Locally

### Prerequisites

- Node.js 20+ and npm
- A Google Gemini API key
- Git

### 1. Clone the repository

```bash
git clone https://github.com/HackathonDuo-Nexora/Science-Bots.git
cd Science-Bots
```

### 2. Start the backend

```bash
cd Backend
npm install
```

Create a `Backend/.env` file with your own Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key
RESEARCH_MODE=real
RESEARCH_FALLBACK_TO_DEMO=false
FRONTEND_URL=http://localhost:5173
```

Start the backend:

```bash
npm run dev
```

Server starts on `http://localhost:3000`.

### 3. Start the frontend

Open a second terminal from the project root:

```bash
cd Frontend
npm install
```

Create a `Frontend/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually `http://localhost:5173`.

## 🧪 Testing

Run backend tests from the `Backend` directory:

```bash
npm test
```

Runs the full suite (56 tests, 19 suites) including real-mode end-to-end with mocked OpenAlex + Gemini, scholarly integrity audit, citation styles, export serializers, session history, cancellation and HTTP endpoint checks.

Frontend checks from the `Frontend` directory:

```bash
npm run typecheck
npx --yes tsx src/events/adaptBackendEvent.verify.ts
npm run build
```

## ☁️ Deployment

- **Frontend (Netlify):** https://effortless-duckanoo-f35f47.netlify.app  
  Build command: `npm run build` from `Frontend/` — publish directory `dist`.
- **Backend (Render):** provisioned from [`render.yaml`](./render.yaml) as the web service `science-bots-api` (root directory `Backend`, build command `npm install`, start command `npm start`). Set `GEMINI_API_KEY` in the Render dashboard during blueprint creation.
- **Frontend API URL:** set `VITE_API_URL` on Netlify to the new Render service URL (for example `https://science-bots-api.onrender.com`), and update the non-localhost fallback in `Frontend/src/events/api.ts` if the assigned URL differs.

## 🔐 Security and Limitations

- Keep API keys and credentials in environment variables; `.env` files are gitignored.
- Real research mode never silently substitutes demo sources when retrieval fails.
- Academic APIs may enforce rate limits or become temporarily unavailable.
- A relevant source does not necessarily prove a particular claim.
- AI-generated findings may contain errors and require independent verification.
- Sessions are stored in backend memory and reset when the server restarts.

## 🌱 Future Scope

- Persistent session storage and user accounts.
- Stronger semantic and passage-level evidence evaluation.
- Detection of contradictory research findings across sources.
- Reproducible research trails and additional export templates.
- Expanded reliability testing and monitoring.

## 👥 Project

**Science Bots — Autonomous AI Research Team**

Built for experimentation with multi-agent AI, scholarly literature retrieval, evidence verification, and automated research synthesis.

**Repository:** [HackathonDuo-Nexora/Science-Bots](https://github.com/HackathonDuo-Nexora/Science-Bots)

---

*Making AI-assisted research more transparent, traceable, and evidence-aware.*
