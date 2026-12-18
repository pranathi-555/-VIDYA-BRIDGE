# VIDYA BRIDGE – AI-Powered Multilingual Learning Companion

> **"Learn Without Language Barriers."**

[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208-1e3a8a?style=flat-square)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express%205-0f766e?style=flat-square)](https://expressjs.com/)
[![Gemini AI](https://img.shields.io/badge/AI-Google%20Gemini%20(%40google%2Fgenai)-2563eb?style=flat-square)](https://ai.google.dev/)
[![PDF.js](https://img.shields.io/badge/PDF%20Engine-pdfjs--dist-334155?style=flat-square)](https://mozilla.github.io/pdf.js/)

**VIDYA BRIDGE** is an adaptive, multilingual AI learning web application built to help students study technical and academic PDF materials in both **English** and **Telugu (తెలుగు)**. Students can upload small notes or 1,000+ page PDF textbooks, ask document-grounded questions with verified page citations, generate customizable AI practice quizzes, listen to tutor explanations via browser Text-to-Speech, and track weak topics over time.

---

## Live Deployment

| Resource | URL |
| --- | --- |
| **Live Web Application** | https://vidya-bridge.onrender.com/ |
| **Backend API** | https://vidya-bridge-api.onrender.com/ |
| **GitHub Repository** | https://github.com/pranathi-555/-VIDYA-BRIDGE |

---

## Problem Statement

Millions of students across India and beyond study engineering, science, and foundational technical subjects using English-only textbooks, lecture notes, and reference PDFs. This creates several practical barriers:

- **Language Barrier**: Students who think and learn more comfortably in their native language (such as Telugu) struggle to grasp dense English technical terminology and abstract definitions.
- **One-Size-Fits-All Explanations**: Static textbooks rarely adapt to a learner's current depth (`Beginner`, `Intermediate`, or `Advanced`).
- **Large Textbook Navigation**: Searching through 1,000+ page reference PDFs to find specific answers and verify where a concept appears is slow and discouraging.
- **Lack of Active Practice**: Students often lack instant, syllabus-specific self-testing tools with immediate explanations and weak-topic tracking.

---

## Our Solution

VIDYA BRIDGE bridges the gap between dense English PDF study materials and accessible, adaptive learning:

1. **Client-Side Batched PDF Processing**: Extracts text page-by-page directly in the browser using `pdfjs-dist`, preserving original page numbers and chunking text with sentence awareness.
2. **Scalable Hybrid Retrieval**: Indexes document chunks on the Express backend using BM25 lexical scoring combined with Google Gemini semantic embeddings (`gemini-embedding-001`) so only the most relevant 3–5 passages are sent to the AI model.
3. **Bilingual Adaptive AI Tutor**: Explains concepts in **English** or **తెలుగు (Telugu)** at **Beginner**, **Intermediate**, or **Advanced** difficulty, citing exact `[Page N]` sources and clearly distinguishing document content from general knowledge.
4. **PDF-Grounded Practice Quizzes**: Generates customizable quizzes (`5`–`100` questions, Multiple Choice / True-False / Mixed, single or Mixed difficulty) strictly from the uploaded PDF with immediate feedback and source page citations.
5. **Accessibility & Progress Tracking**: Provides browser-native Text-to-Speech playback on tutor answers and persistent `localStorage` tracking of quiz scores, progress trends, and weak topics for revision.

---

## Key Features

### Implemented Features

- **PDF Upload, Batched Extraction & Paginated Document Viewer**
  - Drag-and-drop or file-picker PDF upload (`.pdf`, up to `150 MB`), with validation for unsupported, empty, password-protected, and corrupted PDFs.
  - Non-blocking batched extraction (`20` pages per batch) with live progress percentage and cancellation support.
  - Paginated page viewer (`10` pages per view with `Prev 10` / `Next 10` and direct **Go to Page** jump) designed to inspect 1,000+ page textbooks without freezing the DOM.
  - Automatic detection of scanned/image-only PDFs with an explicit notice that OCR is required.
  - Sentence-preserving text chunking (`~500–800` target tokens with `~100` token sentence overlap), preserving `documentId`, `chunkId`, `pageStart`, `pageEnd`, and `pageLabel`.

- **Hybrid BM25 + Semantic Retrieval Index**
  - Batched chunk upload (`80` chunks per batch) with deterministic `documentId` deduplication so the same PDF is not re-indexed unnecessarily.
  - **Semantic Embeddings** (`gemini-embedding-001`, `768` dimensions) for documents up to `100` chunks.
  - **Hybrid BM25 + Semantic Reranking** for large 1,000+ page textbooks (`> 100` chunks): local BM25 pre-filters top candidate chunks across the entire book, followed by on-demand `gemini-embedding-001` cosine reranking with cached vectors.
  - **Honest Keyword BM25 Fallback**: Falls back to `keyword-bm25` if the embedding API is unavailable or rate-limited, explicitly labeling the active retrieval mode in the UI.

- **AI Learning Tutor (English & Telugu)**
  - Language toggle between **English** and **తెలుగు (Telugu)** and difficulty selector (**Beginner**, **Intermediate**, **Advanced**).
  - **PDF-Grounded Question Answering**: Sends only the top retrieved passages (`topK = 4`) with `[Page N]` labels, prioritizes document excerpts, avoids inventing page citations, and explicitly informs the student when the uploaded PDF does not contain the answer.
  - Includes **Use PDF: On/Off** toggle, live elapsed-time loading indicator, **Cancel** button, **Retry** button on failures/timeouts, and persistent chat history across tab navigation.

- **Text-to-Speech (TTS) Accessibility**
  - Speaker (**Listen**) button on every AI Tutor response using the browser's built-in `SpeechSynthesis` API (no autoplay).
  - **Play**, **Pause**, **Resume**, and **Stop** controls, plus automatic stopping of previous audio when switching to another response.
  - Matches the selected language (`English` or `te-IN` Telugu) when voices are installed on the device, and displays a clear notice when a Telugu or browser voice is unavailable.

- **Customizable AI Practice Quizzes**
  - Question count presets: `5`, `10`, `15`, `20`, `25`, `50`, `100`, plus **Custom** (`1–100`).
  - Difficulty levels: **Beginner**, **Intermediate**, **Advanced**, and **Mixed** (`25%` Beginner, `50%` Intermediate, `25%` Advanced).
  - Question types: **Multiple Choice** (4 options), **True/False** (localized in English and Telugu), and **Mixed**.
  - Batched generation (`5` questions per batch) across distinct sections of the PDF with live progress, duplicate filtering, content-sufficiency checks, immediate answer feedback, source page numbers, final score breakdown, full question review, and **Try Again (New Quiz)**.

- **Learning Progress Dashboard**
  - Persists completed quiz results automatically in `localStorage` (`vidya_bridge_learning_progress_v1`) so progress survives browser refreshes.
  - Tracks total quizzes attempted, total questions answered, correct/incorrect counts, average quiz score, and overall accuracy percentage.
  - Displays a score progress bar chart over recent quiz attempts, recent quiz history (date, PDF name, score, question count, difficulty, language), topic-wise accuracy bars derived from PDF headings/content, weak-topic detection, one-click **Revise with AI Tutor** prompts, and **Reset Progress** with confirmation.

> **Note on Voice Input**: Browser microphone speech-to-text input is **not** currently implemented in this codebase and is listed under Planned Future Improvements below.

---

## Screenshots

> Add real screenshots of the deployed application in the placeholders below before final hackathon submission.

| Section | Preview Placeholder |
| --- | --- |
| **Dashboard Overview** | `[Screenshot Placeholder: Main Dashboard with Welcome Banner & Live Quiz Overview Cards]` |
| **Study Material & 1,000+ Page Viewer** | `[Screenshot Placeholder: PDF Drag-and-Drop, Batched Extraction Progress & Paginated Viewer]` |
| **AI Learning Tutor (English / Telugu + TTS)** | `[Screenshot Placeholder: Bilingual AI Tutor Chat with Page Citations & Listen/Pause/Stop Controls]` |
| **Customizable Practice Quiz** | `[Screenshot Placeholder: Quiz Controls (5–100, Mixed, True/False), Immediate Feedback & Score Summary]` |
| **Learning Progress Dashboard** | `[Screenshot Placeholder: Score Progress Chart, Weak Topics, Revision Plan & Quiz History]` |

---

## Technology Stack

### Frontend (`client/`)
- **Framework**: React `19.3.1` + Vite `8.4.3` (JavaScript)
- **Icons**: `lucide-react` `^1.94.0`
- **PDF Processing**: `pdfjs-dist` `^6.5.438`
- **Browser APIs**: `SpeechSynthesis` API (Text-to-Speech), `localStorage` (persistent learning progress), `AbortController` (timeouts & cancellation)
- **Linting**: `oxlint` `^1.97.0`

### Backend (`server/`)
- **Runtime & Framework**: Node.js + Express `^5.1.0` (ES Modules)
- **AI SDK**: `@google/genai` `^1.34.0` (Google Gemini `generateContent` with structured `Type` JSON schemas + `embedContent` with `gemini-embedding-001`)
- **Middleware & Config**: `cors` `^2.8.5`, `dotenv` `^16.5.0`

---

## System Architecture & Request Flow

```text
+-----------------------------------------------------------------------------+
|                        Browser Client (React + Vite)                        |
|                                                                             |
|  1. Study Material (pdfjs-dist)                                             |
|     - Batched page extraction (20 pages/batch) + sentence chunking          |
|     - Sends chunks (80/batch) -> /api/documents/index/{start,batch,finalize}|
|                                                                             |
|  2. AI Learning Tutor                                                       |
|     - Sends { question, language, level, documentId } -> /api/tutor         |
|     - Renders Gemini answer + page citations + SpeechSynthesis TTS controls |
|                                                                             |
|  3. Practice Quiz                                                           |
|     - Sends batched requests (5 Qs/batch) -> /api/quiz                      |
|     - Evaluates answers, shows feedback & saves results -> localStorage     |
|                                                                             |
|  4. Learning Progress Dashboard                                             |
|     - Aggregates localStorage history into charts, history & weak topics    |
+--------------------------------------+--------------------------------------+
                                       | HTTPS / JSON (CORS-protected)
                                       v
+-----------------------------------------------------------------------------+
|                       Express API Server (Node.js)                          |
|                                                                             |
|  - GET  /api/health                     -> Service & model status           |
|  - POST /api/documents/index/start      -> Deduplicate or open index batch  |
|  - POST /api/documents/index/batch      -> Ingest chunk batches             |
|  - POST /api/documents/index/finalize   -> Build BM25 + Gemini embeddings   |
|  - GET  /api/documents/:documentId      -> Inspect temporary index status   |
|  - POST /api/tutor                      -> Hybrid retrieval + Gemini answer |
|  - POST /api/quiz                       -> Section retrieval + JSON MCQs/TF |
|                                                                             |
|  Storage: In-memory Map + temporary disk JSON cache (server/tmp-indexes/)   |
+--------------------------------------+--------------------------------------+
                                       | Official @google/genai SDK
                                       v
+-----------------------------------------------------------------------------+
|                           Google Gemini API                                 |
|  - Text & JSON Generation: GEMINI_MODEL (default: gemini-3.1-flash-lite)    |
|  - Semantic Embeddings:    GEMINI_EMBEDDING_MODEL (gemini-embedding-001)    |
+-----------------------------------------------------------------------------+
```

### Request Flows
1. **PDF Upload & Indexing**: The browser extracts text in batches, chunks sentences (`500–800` tokens, `~100` overlap), computes a deterministic `documentId`, and checks `/api/documents/index/start`. If not already indexed, it streams chunks in batches of `80` and calls `/api/documents/index/finalize` to build the BM25 and/or semantic embedding index.
2. **AI Tutor Query**: The frontend sends `{ question, language, level, documentId }`. The server retrieves the top `3–5` relevant chunks, injects them with `[Page N]` markers into Gemini's system/user prompt, and returns the answer plus retrieval metadata. If the server restarted and lost its temporary index (`404 INDEX_NOT_FOUND`), the frontend automatically re-indexes from in-memory chunks once and retries.
3. **Practice Quiz Generation**: For `5` to `100` questions, the frontend orchestrates sequential batches of `5` questions across distinct sections of the indexed PDF, filters duplicates, validates counts/types/source pages, and records completed quizzes into `localStorage`.

---

## Project Folder Structure

```text
VIDYA-BRIDGE/
├── .gitignore
├── README.md
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── layout/
│       │   │   ├── Sidebar.jsx
│       │   │   └── TopNav.jsx
│       │   ├── sections/
│       │   │   ├── AiTutorSection.jsx
│       │   │   ├── DashboardSection.jsx
│       │   │   ├── LearningProgressSection.jsx
│       │   │   ├── PracticeQuizSection.jsx
│       │   │   └── StudyMaterialSection.jsx
│       │   ├── study/
│       │   │   └── ExtractedDocumentView.jsx
│       │   └── ui/
│       │       ├── Badge.jsx
│       │       ├── Card.jsx
│       │       └── SectionHeader.jsx
│       ├── data/
│       │   └── mockData.js
│       └── services/
│           ├── pdfService.js
│           ├── progressService.js
│           └── tutorService.js
└── server/
    ├── .env.example
    ├── package.json
    └── src/
        ├── index.js
        ├── config/
        │   └── env.js
        ├── routes/
        │   ├── documentRoutes.js
        │   └── tutorRoutes.js
        └── services/
            ├── documentIndexService.js
            └── geminiService.js
```

---

## Installation & Local Setup

### Prerequisites
- **Node.js** `v22.13+` or `v24+` (recommended)
- **npm** `v10+`
- A valid **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)

### 1. Clone the Repository

```bash
git clone https://github.com/pranathi-555/-VIDYA-BRIDGE.git
cd -VIDYA-BRIDGE
```

### 2. Install Dependencies

**Windows (PowerShell):**
```powershell
cd server; npm install; cd ..
cd client; npm install; cd ..
```

**macOS / Linux (Bash):**
```bash
cd server && npm install && cd ..
cd client && npm install && cd ..
```

---

## Environment Variables

> Never commit real `.env` files or API keys. Use placeholder templates such as `server/.env.example`.

### Backend (`server/.env`)
Create `server/.env` (you can copy `server/.env.example`):

```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.1-flash-lite-preview
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIMENSIONS=768
GEMINI_TIMEOUT_MS=22000
CORS_ORIGIN=http://localhost:5173
JSON_BODY_LIMIT=2mb
```

| Variable | Location | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | `server/.env` | Secret Google Gemini API key (kept strictly on the backend). |
| `GEMINI_MODEL` | `server/.env` | Gemini model ID used for tutoring and quiz generation. |
| `GEMINI_EMBEDDING_MODEL` | `server/.env` | Gemini embedding model ID (`gemini-embedding-001`). |
| `EMBEDDING_DIMENSIONS` | `server/.env` | Vector dimension (`768` by default). |
| `GEMINI_TIMEOUT_MS` | `server/.env` | Per-request Gemini API timeout in milliseconds. |
| `CORS_ORIGIN` | `server/.env` | Comma-separated allowed frontend origin(s), e.g., `http://localhost:5173` or `https://vidya-bridge.onrender.com`. |
| `JSON_BODY_LIMIT` | `server/.env` | Express JSON payload limit (`2mb` default). |
| `PORT` | `server/.env` | Express HTTP port (`5000` default). |

### Frontend (`client/.env` or Build Environment)
Optional locally (defaults to `http://localhost:5000`), **required for production builds**:

```env
VITE_API_BASE_URL=http://localhost:5000
```

For production deployment (e.g., on Render):
```env
VITE_API_BASE_URL=https://vidya-bridge-api.onrender.com
```

| Variable | Location | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `client/.env` (or host build env) | Base URL of the Express API server without a trailing slash. |

---

## Local Development Commands

Open two terminals from the project root:

### Terminal 1 – Start Backend Server
**Windows (PowerShell):**
```powershell
cd server; npm run dev
```
**macOS / Linux:**
```bash
cd server && npm run dev
```
- Runs `node --watch src/index.js` on `http://localhost:5000`.
- Verify health check at `http://localhost:5000/api/health`.

### Terminal 2 – Start Frontend Client
**Windows (PowerShell):**
```powershell
cd client; npm run dev
```
**macOS / Linux:**
```bash
cd client && npm run dev
```
- Runs Vite dev server on `http://localhost:5173/`.
- Additional client scripts: `npm run lint` (`oxlint`) and `npm run build` (`vite build`).

---

## Limitations & Future Improvements

### Current Limitations
1. **Text-Based PDFs Only (No OCR)**: `pdfjs-dist` extracts selectable text layers. Image-only or scanned PDFs cannot be read without OCR; the app detects these and informs the user.
2. **Temporary Server-Side Index Storage**: Document indexes are held in Express memory and ephemeral JSON files under `server/tmp-indexes/`. Hosting restarts or redeploys clear ephemeral storage (if the PDF is still open in the browser tab, the client automatically re-indexes once; after a full tab reload, the PDF must be re-uploaded).
3. **Browser-Local Progress Persistence**: Learning progress, quiz history, and weak-topic tracking are stored in the user's browser `localStorage` rather than a central database, so progress is per-browser/per-device.
4. **Sequential Batch Latency for Large Quizzes**: Generating `50–100` questions runs sequentially in `5`-question batches to respect Gemini rate and output token limits, which takes longer than small `5`-question quizzes.
5. **Device-Dependent Telugu TTS Voices**: `SpeechSynthesis` relies on voices installed in the user's browser/OS; if a `te-IN` Telugu voice is missing, the app displays an audio playback notice instead.
6. **Practical Browser PDF Limits**: Browser extraction enforces a `150 MB` file-size limit.

### Planned Future Improvements
- **Voice Input**: Add browser `SpeechRecognition` / `webkitSpeechRecognition` microphone input for English and Telugu questions.
- **OCR Support**: Add Optical Character Recognition for scanned textbooks and handwritten notes.
- **Persistent Database & Authentication**: Replace ephemeral index files and `localStorage` with a database (plus user accounts) so textbooks, indexes, and analytics persist across devices.
- **Multi-Document Library & Additional Languages**: Allow studying across multiple uploaded PDFs simultaneously and expand beyond English and Telugu.

---

## Security Notes

- **Never commit `.env` or `server/.env`**: Both `.env`, `.env.*`, `server/.env`, and `client/.env` are excluded in the root [`.gitignore`](./.gitignore), while `server/.env.example` provides safe placeholders.
- **Server-Side API Key Only**: `GEMINI_API_KEY` is read exclusively by the Node.js/Express backend (`server/src/config/env.js`) and is never bundled into or returned to the React frontend.
- **Error Sanitization & Request Limits**: Backend error handlers redact any accidental key strings, enforce `CORS_ORIGIN`, validate request payloads, and cap JSON bodies at `2mb`.

---

## Contributing

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feature/your-feature-name
   ```
2. Keep frontend (`client/`) and backend (`server/`) changes modular and run `npm run lint` inside `client/` before committing.
3. Verify no `.env` files, API keys, `node_modules/`, or temporary files in `server/tmp-indexes/` are staged (`git status`).
4. Open a pull request describing your changes and how you tested them.

---

## License

No license has been selected for this repository yet. All rights are reserved by the project author until a license is explicitly added.

---

## Acknowledgements

- [Google Gemini API & `@google/genai` SDK](https://ai.google.dev/) for multilingual explanation, structured quiz generation, and text embeddings.
- [Mozilla PDF.js (`pdfjs-dist`)](https://mozilla.github.io/pdf.js/) for client-side PDF parsing and page-level text extraction.
- [React](https://react.dev/), [Vite](https://vite.dev/), [Express](https://expressjs.com/), and [Lucide Icons](https://lucide.dev/).
