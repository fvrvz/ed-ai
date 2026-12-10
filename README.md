# EdAI

EdAI is a multi-tenant, course-grounded AI learning and campus management platform built for schools, colleges, and training institutions. Institutions get isolated workspaces with role-based dashboards (Super Admin, Institution Admin, Teacher / Class Head, Student, Parent), course-locked AI tutoring, 1-tap QR attendance, offline study notes and flashcards, and automated subscription & data retention controls.

- **Landing Page:** [edai.byfaraaz.com](https://edai.byfaraaz.com)
- **API Worker:** `https://edai-api.codefaraaz.workers.dev`

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Mobile App** | Expo 58 / React Native 0.88 (Expo Router) | iOS & Android client with Bento SaaS UI, SVG charts, offline cache, and push notifications |
| **API Runtime** | Cloudflare Workers (Hono) | Multi-tenant REST API, JWT auth, RBAC, and daily retention cron (`0 2 * * *`) |
| **Database** | Cloudflare D1 (SQLite) | Institutions, users, courses, quizzes, attendance, leaves, issues, audit logs |
| **Vector Search** | Cloudflare Vectorize + Workers AI | Course-isolated embeddings (`@cf/baai/bge-base-en-v1.5`) and retrieval |
| **LLM Inference** | Groq (`llama-3.3-70b-versatile`) | Grounded AI tutor & quiz generator anchored strictly to course materials |
| **Object Storage** | Tigris (`t3.storage.dev`, S3-compatible) | Compressed user avatars and uploaded course documents |
| **Email & Push** | Cloudflare Email Sending + Expo Push | Password reset codes, onboarding, retention alerts, and instant push notifications |

---

## Core Features

### Platform & Institution Administration
- **Multi-Tenant Institutions:** Super Admin onboarding with 14-day free trials, yearly subscription management, and platform-wide Bento analytics.
- **Organization Hierarchy & Delegated Heads:** Structure departments/classes/sections, assign Class Heads, and delegate granular permissions (`onboard_edit_students`, `manage_student_status`, `view_audit_logs`, `manage_leaves`, `manage_courses`).
- **Bulk CSV Onboarding & Credentials:** Upload student/staff CSV rosters with auto-generated unique temporary passwords (forced reset on first login) and shareable credential sheets.
- **Subscription & 60-Day Retention Lifecycle:** Automatically disables institutions without an active trial or yearly subscription, allows full JSON data export during the 2-month inactivity window, emails a final backup in the last 3 days, and permanently purges inactive accounts after 60 days.
- **Audit Logging:** Tracks critical actions across people, organization units, and courses.

### Teaching, Learning & Campus Operations
- **Course-Grounded AI Tutor (with Socratic Mode):** Answers student questions strictly from uploaded course materials (PDF/DOCX/notes) with citations and automatic knowledge-gap flagging.
- **AI & Manual Quizzes:** Generate or create assessments with instant scoring and analytics.
- **1-Tap QR Attendance:** Teachers generate time-boxed session QR codes; students scan in-app to mark attendance.
- **Offline Notes & Spaced-Repetition Flashcards:** Local `AsyncStorage` caching for offline studying.
- **Parent Portal:** Link guardian accounts to students for attendance, quiz progress, and leave visibility.

---

## Repository Structure

```text
.
├── src/                    # Expo Router mobile app (iOS & Android)
├── worker/                 # Cloudflare Worker API + D1 migrations
│   ├── migrations/         # 0001_init.sql .. 0005_institution_subscriptions.sql
│   └── src/                # Hono routes, RAG, storage, email, push, subscription cron
├── landing/dist/           # Static Bento SaaS landing page (edai.byfaraaz.com)
├── .github/workflows/      # ci.yml, release.yml, pages.yml
└── eas.json                # Expo EAS build profiles (development, preview, production)
```

---

## Local Development

### 1. Mobile App
```bash
npm install
```

Configure `.env.local` in the repository root:
```env
EXPO_PUBLIC_API_URL=http://127.0.0.1:8787
```

Start the Expo dev server:
```bash
npm start
```

### 2. Cloudflare Worker & D1
```bash
cd worker
npm install

# Apply local D1 migrations
npx wrangler d1 migrations apply edai-db --local

# Start local Worker dev server
npx wrangler dev
```

Apply migrations & deploy to production manually:
```bash
cd worker
npx wrangler d1 migrations apply edai-db --remote
npx wrangler deploy
```

---

## CI/CD, Releases & Mobile Packages

- **Brand assets:** The landing wordmark is [`landing/public/brands/edai.svg`](landing/public/brands/edai.svg); the app uses [`src/components/brand/EdAIBrandLogo.tsx`](src/components/brand/EdAIBrandLogo.tsx) for responsive rendering.
- **CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs mobile and worker TypeScript checks as independent jobs on PRs and pushes to `develop`/`main`. npm caches are keyed to each package lockfile, and superseded runs on the same ref are cancelled.
- **Landing Page ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)):** Deploys `landing/dist/` to GitHub Pages (`edai.byfaraaz.com`) on pushes to `main`.
- **Production release ([`.github/workflows/release.yml`](.github/workflows/release.yml)):** Publishing a GitHub Release deploys the Worker and applies remote D1 migrations, then builds the configured EAS mobile target and Windows desktop bundle. This is a production deployment, not just a source tag.
- **Landing deployment ([`.github/workflows/deploy-landing.yml`](.github/workflows/deploy-landing.yml)):** Caches both npm lockfiles while building the landing page and web app for GitHub Pages.

View EAS builds at **[expo.dev](https://expo.dev) → Projects → edai → Builds**, or run `npx eas build:list --platform android`. For a directly installable Android APK, use the `preview` profile:

```bash
npx eas build --platform android --profile preview
```
