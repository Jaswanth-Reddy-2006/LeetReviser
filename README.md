# LeetReviser

**LeetReviser** is an invite-only, spaced-repetition DSA & LeetCode revision tracker built with **Next.js (App Router)**, **Tailwind CSS v4**, **Neon PostgreSQL**, and a **Manifest V3 Chrome Extension**. It automatically captures accepted LeetCode submissions, preserves your highest-scoring code per programming language, schedules adaptive review cycles from your actual completion dates, stores YouTube tutorials and personal/AI notes, and exports clean topic-filtered study PDFs.

---

## Key Features

- **Focused Workspace & Dashboard (`/`)**
  - Clean summary cards for **Due Today**, **Questions Solved**, **Total Revisions**, and **Long Term Retained**.
  - Quick links to the full **Problems** table (`/problems`), **Log Question** (`/log`), **Export PDF** (`/export`), and **Settings** (`/settings`).
  - Difficulty breakdown, topic coverage overview, and quick review cards for due problems.
- **Smart Spaced Repetition & Accurate Revision Counting**
  - Re-submitting an accepted problem on the **same day** refreshes notes/code without falsely incrementing the revision count.
  - Solving on or after the scheduled due date advances the revision cycle and calculates the **next review date from your actual completion date**, including handling overdue solves.
  - Default customizable review intervals (`src/lib/spaced-repetition.ts`):
    - **Easy:** `4, 10, 21, 45` days
    - **Medium:** `2, 5, 12, 25, 45` days
    - **Hard:** `1, 3, 7, 15, 30` days
  - Supports custom per-difficulty intervals globally in Settings as well as per-problem overrides.
- **Best-Score Multi-Language Tracking**
  - Only **Accepted** submissions are recorded (failed/wrong submissions are rejected and never stored).
  - Tracks solutions across **multiple programming languages** on the same problem (e.g., C++, Python3, Java, TypeScript) and retains the **highest-scoring solution per language**.
- **Tutorials, AI Summaries & Notes (`/[slug]`)**
  - Store notes to your future self, AI takeaways, custom study fields, and linked YouTube tutorial URLs with inline playback.
- **Clean Topic-Filtered PDF Export (`/export` & `/api/export/pdf`)**
  - Filter by one or multiple topics and difficulty (`Easy`, `Medium`, `Hard`, or `All`), or export an individual problem PDF containing problem metadata, notes, and best-scored solutions per language.
- **MV3 Chrome Extension (`extension/`)**
  - Stateless, zero-storage extension (`no chrome.storage`) that detects accepted LeetCode submissions via `page-hook.js` / `content.js` and syncs them directly to your signed-in LeetReviser account.
  - Downloadable directly from Settings (`/api/extension/download`), dynamically injecting your live deployment origin into `manifest.json` and `background.js`.
- **Per-User Workspace Isolation & Super Admin Controls**
  - Each user (`problems`, `solve_logs`, and `user_settings`) is strictly isolated by `user_email`, giving every account completely separate problems, schedules, logs, and custom cycle intervals.
  - Only the **Super Admin** (`owner` role) can list, create, or remove workspace users (`/api/users`). Member accounts cannot view or manage users.
  - Invite-only access (`POST /api/auth/login`) with constant-time passcode comparison (`crypto.timingSafeEqual`), HMAC-SHA256 `HttpOnly` session cookies (`src/lib/session.ts`), and **login-only brute-force rate limiting** (5 failed attempts per 15-minute window per IP + email).
  - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) configured in `next.config.ts`.
  - Serverless-safe **Neon PostgreSQL** pooling via `pg` with automated schema initialization (`src/lib/db.ts`).

---

## Tech Stack

- **Framework:** Next.js 16 (`^16.1.1`) + React 19 (`^19.2.3`) + TypeScript (`^5.9.3`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`) + `lucide-react`
- **Database:** PostgreSQL (`pg ^8.23.1`) — configured for **Neon Serverless Postgres**
- **PDF Generation:** `pdf-lib` (`^1.17.1`)
- **Browser Extension:** Chrome Manifest V3 (`extension/`)

---

## Project Structure

```text
DSA-Tracker/
├── extension/                    # Chrome Extension (Manifest V3)
│   ├── icons/                    # Extension icons (16, 32, 48, 128)
│   ├── background.js             # Background sync worker
│   ├── content.js                # Content script bridge
│   ├── manifest.json             # MV3 manifest
│   ├── page-hook.js              # LeetCode accepted-submission hook
│   ├── popup.html                # Extension popup UI
│   └── popup.js                  # Extension popup logic
├── src/
│   ├── app/
│   │   ├── [slug]/page.tsx       # Problem detail, multi-lang solutions, notes & YouTube player
│   │   ├── export/page.tsx       # Topic & difficulty filtered PDF export page
│   │   ├── log/page.tsx          # Manual problem & solution logging page
│   │   ├── problems/page.tsx     # Full filterable problems directory
│   │   ├── settings/page.tsx     # Custom cycles, invite users, extension download & sign out
│   │   ├── page.tsx              # Dashboard / Landing gate
│   │   └── api/
│   │       ├── auth/{login,logout,me}/route.ts
│   │       ├── cycles/route.ts
│   │       ├── export/pdf/route.ts
│   │       ├── extension/download/route.ts
│   │       ├── health/route.ts
│   │       ├── problems/route.ts
│   │       ├── problems/[id]/route.ts
│   │       ├── submissions/route.ts
│   │       └── users/route.ts
│   ├── components/
│   │   ├── DifficultyBadge.tsx
│   │   ├── LandingView.tsx       # Invite-only sign-in view
│   │   ├── Logo.tsx
│   │   └── Navbar.tsx
│   └── lib/
│       ├── db.ts                 # Neon PostgreSQL connection pool & schema bootstrap
│       ├── pdf.ts                # pdf-lib generator for problem/topic notes & code
│       ├── repository.ts         # Per-user data access & best-score tracking
│       ├── session.ts            # HMAC cookie signing & invite-only user store
│       ├── spaced-repetition.ts  # Cycle intervals & due-date math
│       ├── types.ts              # Shared TypeScript interfaces
│       └── zip.ts                # In-memory ZIP packager for extension download
├── .env.example                  # Environment variable template
├── .gitignore                    # Excludes .env*, node_modules, .next
├── next.config.ts                # Security headers & API CORS configuration
├── package.json
└── tsconfig.json
```

---

## Local Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | **Yes (Production)** | Neon PostgreSQL connection string (e.g. `postgresql://user:pass@host/neondb?sslmode=require`) |
| `LEETREVISER_SECRET` | **Yes (Production)** | Long random secret string (e.g. 64 hex chars) used to sign HMAC session cookies |
| `LEETREVISER_USERS` | Optional | Comma-separated initial users (`email:passcode:Role`), overrides DB seeding if set |
| `NEXT_PUBLIC_CHROME_STORE_URL` | Optional | Chrome Web Store URL for one-click install if published |

> **Note:** Never commit `.env.local` to source control. It is ignored by `.gitignore`.

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. On first startup with `DATABASE_URL` set, LeetReviser automatically creates the PostgreSQL tables.

### 4. Type Check & Production Build

```bash
npm run typecheck
npm run build
```

---

## Deploying to Vercel + Neon

1. Push this repository to **GitHub** (keep `.env.local` out of Git).
2. Import the repository in the **Vercel Dashboard**.
3. Add the required Environment Variables in **Vercel Project Settings -> Environment Variables**:
   - `DATABASE_URL`: Your Neon PostgreSQL pooled connection string
   - `LEETREVISER_SECRET`: A fresh cryptographically random secret string (generate via `openssl rand -hex 32`)
   - `LEETREVISER_USERS` *(optional)*: Initial workspace accounts
4. Deploy! Verify database connectivity at `/api/health`.

---

## Installing the Chrome Extension

1. Sign in to your running LeetReviser app (local or deployed on Vercel).
2. Open **Settings** (`/settings`) and click **Download Extension ZIP** (`/api/extension/download`).
   - The server dynamically packages `extension/` with your active origin pre-configured in `manifest.json` and `background.js`.
3. Extract the downloaded ZIP archive.
4. Open `chrome://extensions` in Chrome, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
5. Solve any problem on LeetCode — accepted submissions will sync automatically while keeping your highest-scoring code per language.

---

## Security Notes

- **Private Access:** No public self-registration endpoints exist; access is controlled by the workspace owner.
- **Rate Limiting:** `POST /api/auth/login` limits failed sign-in attempts to 5 tries per 15-minute window per IP + email (`HTTP 429` with `Retry-After`).
- **Database Credentials:** Keep your `DATABASE_URL` and `LEETREVISER_SECRET` exclusively inside `.env.local` locally and Vercel Environment Variables in production.
