<div align="center">

<!-- Animated Typing Header -->
<a href="https://leetreviser.vercel.app">
  <img src="https://readme-typing-svg.demolab.com?font=Inter&weight=800&size=34&duration=3200&pause=1200&color=FFA116&center=true&vCenter=true&width=680&lines=LeetReviser+%E2%80%94+Spaced+Repetition+for+LeetCode;Best-Score+Multi-Language+Code+Tracking;Auto-Capture+Extension+%2B+Topic+PDF+Export" alt="LeetReviser Animated Header" />
</a>

<p align="center">
  <strong>Never forget a solved LeetCode problem again.</strong><br/>
  Invite-only, multi-tenant DSA revision tracker powered by Next.js, Neon PostgreSQL, and a zero-storage Chrome Extension.
</p>

<!-- Live Status & Tech Badges -->
<p align="center">
  <a href="https://leetreviser.vercel.app">
    <img src="https://img.shields.io/badge/Live_App-leetreviser.vercel.app-FFA116?style=for-the-badge&logo=vercel&logoColor=1A1A1A" alt="Live App" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=1A1A1A" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Extension-Manifest_V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
</p>

<p align="center">
  <a href="#-how-it-works">How It Works</a> •
  <a href="#-core-features">Features</a> •
  <a href="#-architecture--isolation">Architecture</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-chrome-extension">Chrome Extension</a>
</p>

</div>

---

## ⚡ How It Works

```mermaid
flowchart LR
    LC["LeetCode Accepted Solve"] -->|"page-hook + content.js"| EXT["Stateless MV3 Extension"]
    EXT -->|"POST /api/submissions (Session Cookie)"| API["Next.js App Router API"]
    UI["Manual Log / Review UI"] -->|"Authenticated Requests"| API
    API -->|"Scoped by user_email"| DB[("Neon PostgreSQL")]
    API -->|"pdf-lib Export"| PDF["Topic-Filtered Study PDF"]
    DB -->|"Custom E/M/H Cycles"| SCHED["Due-Date Revision Engine"]
```

---

## ✨ Core Features

| Capability | Details |
| :--- | :--- |
| **Smart Spaced Repetition** | Re-submitting on the **same day** refreshes notes/code without inflating revisions. Solving on or after the due date schedules the next interval **from your actual solve date**, including overdue solves. |
| **Best-Score Multi-Language Tracking** | Only **Accepted** submissions are recorded (failed submissions are rejected). Retains your **highest-scoring solution per language** (e.g. C++, Python3, Java, TypeScript) on every problem. |
| **Custom Easy / Medium / Hard Cycles** | Default intervals: **Easy** `[4, 10, 21, 45]`, **Medium** `[2, 5, 12, 25, 45]`, **Hard** `[1, 3, 7, 15, 30]` days — customizable per user globally in Settings or per problem. |
| **Tutorials & Notes Workspace** | Watch linked YouTube tutorials inline, store AI summaries, custom fields, and notes to your future self inside `/[slug]`. |
| **Topic-Filtered PDF Export** | Export clean, focused study PDFs (`/export` & `/api/export/pdf`) filtered by topic tags and difficulty, containing notes and best-scored solutions per language. |
| **Zero-Storage Chrome Extension** | Stateless MV3 extension (`extension/`) with zero `chrome.storage` persistence. Download dynamically from **Settings** (`/api/extension/download`) with your live origin pre-injected. |
| **Strict Per-User Isolation & RBAC** | Every user's `problems`, `solve_logs`, and `user_settings` are isolated by `user_email`. Only the **Super Admin** (`owner` role) can view, add, or remove workspace users. |

---

## 🔒 Architecture & Isolation

- **Super Admin vs. Member Isolation:**
  - `owner` (Super Admin) manages invite access in **Settings** (`GET / POST / DELETE /api/users`).
  - `member` accounts get completely isolated problems, solve logs, and cycle intervals, and receive `403` on user management APIs.
- **Security Hardening:**
  - Constant-time passcode comparison (`crypto.timingSafeEqual`) in `src/app/api/auth/login/route.ts`.
  - HMAC-SHA256 `HttpOnly` session cookies (`src/lib/session.ts`).
  - Login-only brute-force protection (**5 failed attempts per 15-minute window** per IP + email -> `HTTP 429` with `Retry-After`).
  - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) configured in `next.config.ts`.

<details>
<summary><strong>📁 Project Structure (Click to expand)</strong></summary>

```text
DSA-Tracker/
├── extension/                    # Stateless Chrome Extension (Manifest V3)
│   ├── icons/                    # Extension icons (16, 32, 48, 128)
│   ├── background.js             # Service worker syncing with active LeetReviser origin
│   ├── content.js                # LeetCode page bridge & GraphQL metadata fetcher
│   ├── manifest.json             # MV3 manifest (no storage permission)
│   ├── page-hook.js              # Intercepts Accepted LeetCode submissions
│   ├── popup.html                # Extension popup UI
│   └── popup.js                  # Popup status & toggle controls
├── src/
│   ├── app/
│   │   ├── [slug]/page.tsx       # Problem detail, multi-lang solutions, notes & YouTube player
│   │   ├── export/page.tsx       # Topic & difficulty filtered PDF export page
│   │   ├── log/page.tsx          # Manual problem & solution logging page
│   │   ├── problems/page.tsx     # Filterable problems directory
│   │   ├── settings/page.tsx     # Custom cycles, extension download & Super Admin user panel
│   │   ├── page.tsx              # Dashboard / Invite-only Landing gate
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
│   │   ├── LandingView.tsx
│   │   ├── Logo.tsx
│   │   └── Navbar.tsx
│   └── lib/
│       ├── db.ts                 # Neon PostgreSQL connection pool & per-user schema bootstrap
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

</details>

---

## 🚀 Quick Start

<details>
<summary><strong>1. Local Development & Environment Variables</strong></summary>

```bash
npm install
cp .env.example .env.local
npm run dev
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | **Yes (Production)** | Neon PostgreSQL pooled connection string (`?sslmode=require`) |
| `LEETREVISER_SECRET` | **Yes (Production)** | 64-char random hex secret (`openssl rand -hex 32`) for HMAC cookies |
| `LEETREVISER_USERS` | Optional | Comma-separated fallback users (`email:passcode:Role`) |
| `NEXT_PUBLIC_CHROME_STORE_URL` | Optional | Chrome Web Store URL for one-click install if published |

Verify types and build cleanly:

```bash
npm run typecheck
npm run build
```

</details>

<details>
<summary><strong>2. Deploying to Vercel + Neon</strong></summary>

1. Import this GitHub repository in **Vercel**.
2. Add `DATABASE_URL` and `LEETREVISER_SECRET` under **Project Settings -> Environment Variables**.
3. Deploy — verify PostgreSQL health at `/api/health`.

</details>

---

## 🧩 Chrome Extension

1. Sign in to **[https://leetreviser.vercel.app](https://leetreviser.vercel.app)** (or your local instance).
2. Go to **Settings** (`/settings`) and click **Download Extension (.zip)** (`/api/extension/download`).
3. Extract the archive, open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
4. Solve problems on LeetCode — accepted submissions sync straight to your personal account without storing any data inside the extension.
