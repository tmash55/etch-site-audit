# Etch Site Audit

Mobile-first PWA for Etch Outdoor Living project managers: walk a property,
snap photos, record a voice note, and send a branded PDF audit report to the
property owner in minutes.

## Stack

- **Next.js 16** (App Router, Tailwind v4) — mobile web app installable via
  "Add to Home Screen" on iPhone
- **Supabase** — Postgres, auth (email/password), storage (photos, PDFs, audio)
- **Claude (Anthropic)** — report copy, photo captions, upsell extraction
- **OpenAI Whisper** — voice note transcription
- **puppeteer-core + @sparticuz/chromium** — HTML → PDF rendering
- **Email: stubbed** — the full approve-and-send flow runs and logs to
  `email_events`, but nothing is delivered until a sending domain is verified
  (Resend recommended)

## One-time setup

### 1. Database

Run `supabase/setup-all.sql` in the Supabase project's **SQL Editor**
(Dashboard → SQL Editor → paste → Run). It creates the schema, RLS policies,
storage buckets, demo users, and seed properties.

Demo logins (created by the seed):

| Role | Email | Password |
|---|---|---|
| PM | `pm@etchoutdoor.com` | `EtchDemo2026!` |
| Admin | `admin@etchoutdoor.com` | `EtchDemo2026!` |

### 2. Environment

`.env.local` (already configured for dev):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
ANTHROPIC_API_KEY=...           # report copy generation
OPENAI_API_KEY=                 # Whisper transcription; blank = graceful disable
CHROME_EXECUTABLE_PATH=...      # local Chrome for PDF rendering in dev only
NEXT_PUBLIC_APP_URL=...
```

On Vercel, set all of the above **except** `CHROME_EXECUTABLE_PATH`
(production uses bundled @sparticuz/chromium automatically).

### 3. Run

```
npm install
npm run dev
```

## Core flow

1. PM signs in → sees assigned properties with this month's progress
2. Opens a property → **Start audit**
3. Takes/uploads photos, tags each (Looks Good / Needs Improvement /
   Enhancement / Other), records a voice note (auto-transcribed) or types notes
4. **Generate Report** → Claude writes the report copy grounded in the notes
   *and* the photos
5. Review screen: edit any text, reorder/recategorize photos, edit captions,
   regenerate, **Preview PDF**
6. **Approve & Send** → final PDF stored, email logged (stubbed), audit marked
   sent, report visible in property history

## Project layout

```
supabase/migrations/      schema, storage buckets, seed (also setup-all.sql)
src/proxy.ts              auth-protecting proxy (Next 16 middleware)
src/lib/supabase/         browser + server Supabase clients
src/lib/ai/copy.ts        Claude report-copy generation (structured output)
src/lib/report/html.ts    branded, automatically paginated report templates
src/lib/report/pdf.ts     puppeteer PDF rendering (local Chrome / sparticuz)
src/app/(app)/            dashboard, property, audit capture, review, import
src/app/api/              transcribe, generate-copy, pdf, send
```

## Post-MVP hooks already in place

- `recommendations` table is populated per audit — ready for HubSpot deal/task
  creation
- `email_events` logs every send with provider-agnostic fields — swap the stub
  in `src/app/api/audits/[auditId]/send/route.ts` for Resend when the domain
  is verified
- `properties.external_source/external_id` + CSV importer (`/import`) are
  ready for the real Aspire/HubSpot export
