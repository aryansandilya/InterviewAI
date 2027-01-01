# InterviewAI

**AI-powered mock interview platform** — practice with voice, get scored, improve faster.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?style=flat-square)](https://vercel.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-orange?style=flat-square)](https://opensource.org/licenses/MIT)

---

## What it does

InterviewAI simulates real job interviews end-to-end. You answer questions by voice, the AI transcribes and scores your responses, and produces a detailed report when the session ends.

**Core capabilities:**

- **AI question generation** — Llama 3.3 70B on Groq generates role-specific questions based on your target job and difficulty
- **Voice answers** — speak your answers; OpenAI Whisper transcribes each recording
- **Session checks** — with the camera on, frame comparison warns when the view is blocked or you move away; leaving the tab ends the session. This is a simple heuristic, not face recognition, and it does not affect scores
- **Live coding round** — Monaco Editor with multi-language support and Judge0 code execution
- **Resume-based interviews** — upload a PDF and questions are tailored to your experience
- **Performance reports** — per-question scores, radar chart, strengths/weaknesses, and an improvement plan
- **Analytics dashboard** — track score trends and interview history over time
- **Dark industrial UI** — amber accent, near-black surfaces, Plus Jakarta Sans — no gradient soup

---

## Tech stack

| Layer | Stack |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS, shadcn/ui, Radix UI |
| Auth | Clerk |
| Database | PostgreSQL (Neon) + Drizzle ORM |
| AI | Llama 3.3 70B (Groq), OpenAI Whisper |
| Code execution | Judge0 API, Monaco Editor |
| Deployment | Vercel |

---

## Getting started

**Prerequisites:** Node.js 18+, a Neon (or any PostgreSQL) database, and API keys for Clerk, Groq, and OpenAI.

```bash
git clone https://github.com/aryansandilya/InterviewAI.git
cd InterviewAI
npm install
cp .env.example .env.local   # fill in your keys
npm run db:push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment variables

```env
# Database
DATABASE_URL=postgresql://user:password@host/database

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard

# AI
GROQ_API_KEY=...
OPENAI_API_KEY=sk-...

# Code execution (required for the Run button)
RAPIDAPI_KEY=...

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Project structure

```
app/
├── (auth)/                  # Sign-in, sign-up
├── (dashboard)/             # Protected routes
│   ├── dashboard/           # Home dashboard
│   ├── interviews/          # List, create, room, report
│   ├── analytics/           # Score trends
│   ├── resume/              # Resume upload & management
│   └── settings/            # User settings
├── api/                     # API routes
│   ├── interviews/
│   ├── answers/
│   ├── speech/
│   ├── code/
│   └── webhooks/
└── page.tsx                 # Landing page

components/
├── ui/                      # shadcn/ui primitives
├── interviews/              # Interview room, cards, countdown
├── dashboard/               # Stats, recent activity
├── analytics/               # Charts
└── reports/                 # Report view

lib/
├── ai/                      # Groq + OpenAI clients
├── db/                      # Drizzle schema & queries
└── utils.ts
```

---

## Database

```bash
npm run db:push       # apply schema to database
npm run db:generate   # generate migration files
npm run db:studio     # open Drizzle Studio GUI
```

**Tables:** `users`, `interviews`, `questions`, `answers`, `resumes`, `interview_reports`

---

## Clerk webhook

1. Clerk Dashboard → **Webhooks** → add endpoint: `https://your-domain.com/api/webhooks/clerk`
2. Subscribe to: `user.created`, `user.updated`, `user.deleted`
3. Copy the signing secret → `CLERK_WEBHOOK_SECRET`

---

## Scripts

```bash
npm run dev           # development server
npm run build         # production build
npm run start         # production server
npm run lint          # ESLint
npm test              # Node test runner
npm run db:push       # push schema
npm run db:studio     # Drizzle Studio
```

---

## Author

**Aryan Sandilya** — [github.com/aryansandilya](https://github.com/aryansandilya)

## File organization

The API Dockerfile is alongside its server in `server/Dockerfile`. The root Dockerfile builds the Next.js application; Compose refers to each image explicitly. Application routes, shared components, libraries and tests keep their existing boundaries.

## Walkthrough and local checks

The coding guide documents the isolated runner requirement and links to the route tests. See the [code walkthrough](docs/coding-runner.md) and [local verification guide](docs/coding-runner-checks.md).

## Provider configuration by feature

Question generation and speech transcription have separate call paths. The current question-generation module uses Groq through the OpenAI-compatible SDK and reads `GROQ_API_KEY`. The speech endpoint calls the transcription helper through a separate route. A successful question-generation request can be checked independently from a microphone or runner problem.

See the [question-generation helper](lib/ai/gemini.ts), [speech route](app/api/speech/transcribe/route.ts), and [deployment variables](.env.example) when debugging one feature.
