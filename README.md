<div align="center">

<!-- Animated Wave Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:1A1A1A,55:282828,100:FFA116&height=190&section=header&text=LeetReviser&fontSize=58&fontColor=EFF1F6&fontAlignY=38&desc=Never%20Forget%20a%20Solved%20LeetCode%20Problem&descAlignY=62&descSize=18&animation=fadeIn" width="100%" alt="LeetReviser Banner" />

<!-- Animated Typing Tagline -->
<a href="https://leetreviser.vercel.app">
  <img src="https://readme-typing-svg.demolab.com?font=Inter&weight=700&size=22&duration=3000&pause=1000&color=FFA116&center=true&vCenter=true&width=720&lines=Spaced+Repetition+Scheduler+for+LeetCode+Mastery;Best-Score+Multi-Language+Code+Retention+(C%2B%2B+%2F+Python+%2F+Java);Per-User+Isolated+Workspaces+%2B+Super+Admin+Controls;Zero-Storage+MV3+Chrome+Extension+%2B+Topic+PDF+Export" alt="LeetReviser Animated Tagline" />
</a>

<p align="center">
  <strong>Invite-only, multi-tenant DSA revision tracker powered by Next.js 16, Neon PostgreSQL, and a stateless Chrome Extension.</strong>
</p>

<!-- Badges -->
<p align="center">
  <a href="https://leetreviser.vercel.app">
    <img src="https://img.shields.io/badge/Live_Deployment-leetreviser.vercel.app-FFA116?style=for-the-badge&logo=vercel&logoColor=1A1A1A" alt="Live Deployment" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=1A1A1A" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Chrome_Extension-Manifest_V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
</p>

<p align="center">
  <a href="#-how-it-works">How It Works</a> •
  <a href="#-core-features">Core Features</a> •
  <a href="#-clone--run-locally">Clone &amp; Run Locally</a> •
  <a href="#-chrome-extension-setup">Chrome Extension</a> •
  <a href="#-deploy-to-vercel--neon">Deploy to Vercel</a> •
  <a href="#-api--project-structure">API &amp; Structure</a>
</p>

</div>

---

## ⚡ How It Works

```mermaid
flowchart LR
    LC["LeetCode Accepted Solve"] -->|"page-hook.js + content.js"| EXT["Zero-Storage MV3 Extension"]
    EXT -->|"POST /api/submissions (SameSite=None Cookie)"| API["Next.js App Router API"]
    UI["Web Workspace (Dashboard / Log / Review)"] -->|"Authenticated Fetch"| API
    API -->|"Isolated by user_email"| DB[("Neon PostgreSQL")]
    DB -->|"Custom E/M/H Cycles"| SCHED["Due-Date Revision Engine"]
    API -->|"pdf-lib Export"| PDF["Topic-Filtered Study PDF"]
```

---

## ✨ Core Features

| Feature | What It Does |
| :--- | :--- |
| **Smart Spaced Repetition** | Re-submitting an accepted problem on the **same day** updates notes/code without falsely inflating your revision count. Solving on or after your scheduled due date advances the cycle and calculates the next review **from your actual completion date** (including overdue solves). |
| **Best-Score Multi-Language Tracking** | Only **Accepted** submissions are logged (wrong answers / TLE / compile errors are rejected). Stores solutions separately per programming language (e.g. C++, Python3, Java, TypeScript) and retains only the **highest-scoring solution per language**. |
| **Custom Revision Cycles** | Default schedules: **Easy** `[4, 10, 21, 45]`, **Medium** `[2, 5, 12, 25, 45]`, **Hard** `[1, 3, 7, 15, 30]` days. Fully customizable per user in **Settings** or per individual problem. |
| **Tutorials, Notes & AI Insights** | Attach YouTube tutorial URLs with inline playback, save AI takeaways, custom study fields, and personal notes inside `/[slug]`. |
| **Topic-Filtered PDF Export** | Generate clean study PDFs (`/export` & `/api/export/pdf`) filtered by topic tags and difficulty, including problem metadata, notes, and best-scored solutions across languages. |
| **Stateless Chrome Extension** | Zero-storage MV3 extension (`extension/`) with **no `chrome.storage` persistence**. Auto-captures accepted submissions from LeetCode and syncs straight to your signed-in account. |
| **Per-User Isolation & Super Admin RBAC** | Every user's `problems`, `solve_logs`, and `user_settings` are isolated by `user_email`. Only the **Super Admin** (`owner`) can view, create, edit passcodes for, or remove member accounts in **Settings**; the owner's passcode is never exposed by `/api/users`. |

---

## 🚀 Clone & Run Locally

Follow these steps if you are cloning the repository to run your own private instance locally:

### 1. Clone the Repository & Install Dependencies

```bash
git clone https://github.com/Jaswanth-Reddy-2006/LeetReviser.git
cd LeetReviser
npm install
```

### 2. Configure Environment Variables

Create your local `.env.local` file from the template:

```bash
cp .env.example .env.local
```

Open `.env.local` and configure:

```env
# 1. PostgreSQL connection string (Neon free tier works out of the box)
DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"

# 2. Long random secret used to sign HMAC-SHA256 session cookies
# Generate with: openssl rand -hex 32
LEETREVISER_SECRET="replace-with-a-64-char-random-hex-string"

# 3. Initial accounts for local bootstrapping (first entry becomes Super Admin / owner)
# Omit this once you manage users directly inside Neon PostgreSQL (allowed_users table)
LEETREVISER_USERS="admin@example.com:ChooseAStrongPass123:Owner"
```

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | **Yes (Recommended)** | Neon / PostgreSQL connection string. Tables (`problems`, `solve_logs`, `user_settings`, `allowed_users`) auto-initialize on first request. Without it, the app runs with an ephemeral in-memory store. |
| `LEETREVISER_SECRET` | **Yes (Production)** | Signs `HttpOnly` session cookies (`leetreviser_session`). |
| `LEETREVISER_USERS` | Optional | Comma-separated `email:passcode:Name` list. If set, overrides DB user seeding so you can sign in immediately after cloning. Omit to manage users dynamically in PostgreSQL via the Settings UI. |
| `NEXT_PUBLIC_CHROME_STORE_URL` | Optional | Optional Chrome Web Store URL for the **Add to Chrome** button in Settings. |

> [!TIP]
> **Using Neon PostgreSQL without `LEETREVISER_USERS`:** To create and edit users dynamically from **Settings**, leave `LEETREVISER_USERS` empty and insert your initial Super Admin directly into `allowed_users`:
> ```sql
> INSERT INTO allowed_users (email, passcode, name, role)
> VALUES ('you@example.com', 'YourStrongPasscode', 'YourName', 'owner');
> ```

### 3. Start the Development Server

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser and sign in with the Super Admin credentials you configured.

Verify database health at **[http://localhost:3000/api/health](http://localhost:3000/api/health)**:

```json
{
  "ok": true,
  "storageMode": "postgres",
  "dueToday": 0,
  "totalProblems": 0,
  "authenticated": false
}
```

### 4. Type Check & Production Build

```bash
npm run typecheck
npm run build
npm run start
```

---

## 🧩 Chrome Extension Setup

LeetReviser ships with an unpacked Manifest V3 Chrome Extension in [`extension/`](./extension) that detects accepted LeetCode submissions in real time with **zero local extension storage**.

1. Sign in to your running LeetReviser app (**[https://leetreviser.vercel.app](https://leetreviser.vercel.app)** or `http://localhost:3000`) **inside Google Chrome**.
2. Open **Settings** (`/settings`) and click **Download Extension (.zip)**.
   - `/api/extension/download` dynamically packages `extension/` with your active origin (`https://...` or `http://localhost:3000`) pre-configured in `background.js` and `manifest.json`.
3. Extract the downloaded `.zip` archive to a folder.
4. Open `chrome://extensions`, toggle **Developer mode** ON, click **Load unpacked**, and select the extracted folder.
5. Solve any problem on **LeetCode** — accepted submissions will automatically appear in your personal LeetReviser workspace with a toast link directly to your problem page.

---

## ☁️ Deploy to Vercel + Neon

1. Push your fork/clone to **GitHub** (`.gitignore` excludes `.env.local`, `.next/`, and `node_modules/`).
2. Import the repository in the **Vercel Dashboard**.
3. Under **Project Settings -> Environment Variables**, add:
   - `DATABASE_URL` — your Neon pooled PostgreSQL URL
   - `LEETREVISER_SECRET` — a fresh 64-char hex secret (`openssl rand -hex 32`)
   - `LEETREVISER_USERS` *(optional, only if you want env-managed accounts instead of DB-managed users)*
4. Deploy! Vercel automatically builds Next.js and connects to Neon on first request.
5. Sign in as Super Admin on your live `.vercel.app` URL and use **Settings -> Workspace Users** to grant access, view/copy member passcodes, update member passcodes, or revoke access.

---

## 🔒 Security & Isolation Model

- **Invite-Only Authentication:** No public sign-up endpoints exist. `POST /api/auth/login` uses constant-time comparison (`crypto.timingSafeEqual`) and limits failed attempts to **5 tries per 15-minute window** per IP + email (`HTTP 429` + `Retry-After`).
- **Role-Based Access Control (`owner` vs `member`):**
  - Only `owner` (Super Admin) can access `GET`, `POST`, `PATCH`, and `DELETE` on `/api/users` (`403` for `member` accounts).
  - Member passcodes can be viewed, copied, and updated by the Super Admin in Settings; the Super Admin's own passcode is never returned by `/api/users`.
- **Complete Per-User Data Isolation:** Every row in `problems`, `solve_logs`, and `user_settings` is scoped by `user_email`, preventing cross-user reads or modifications even on identical LeetCode problem slugs.
- **Cross-Origin Extension Cookies:** Production HTTPS logins set `HttpOnly; Secure; SameSite=None` cookies so Chrome's MV3 service worker reliably authenticates against your deployed domain.

---

## 📁 API & Project Structure

<details>
<summary><strong>Click to view full directory tree &amp; API routes</strong></summary>

```text
LeetReviser/
├── extension/                       # Stateless Chrome Extension (Manifest V3)
│   ├── icons/                       # 16, 32, 48, 128 px extension icons
│   ├── background.js                # Service worker syncing with live LeetReviser origin
│   ├── content.js                   # LeetCode DOM + GraphQL bridge & status toast
│   ├── manifest.json                # MV3 manifest (no storage permission)
│   ├── page-hook.js                 # Intercepts Accepted LeetCode submissions
│   ├── popup.html                   # Extension popup UI
│   └── popup.js                     # Popup status & tracking toggle
├── src/
│   ├── app/
│   │   ├── [slug]/page.tsx          # Problem view, multi-lang code, notes & YouTube player
│   │   ├── export/page.tsx          # Topic & difficulty filtered PDF export
│   │   ├── log/page.tsx             # Manual problem & solution logging
│   │   ├── problems/page.tsx        # Full searchable problems table
│   │   ├── settings/page.tsx        # Cycles, extension ZIP & Super Admin user management
│   │   ├── page.tsx                 # Dashboard / Invite-only landing page
│   │   └── api/
│   │       ├── auth/{login,logout,me}/route.ts
│   │       ├── cycles/route.ts      # GET / PUT per-user revision cycles
│   │       ├── export/pdf/route.ts  # GET topic/slug filtered PDF download
│   │       ├── extension/download/route.ts # GET dynamically configured extension ZIP
│   │       ├── health/route.ts      # GET DB health & auth status
│   │       ├── problems/route.ts    # GET filtered problems for current user
│   │       ├── problems/[id]/route.ts # GET / PATCH / DELETE problem for current user
│   │       ├── submissions/route.ts # POST accepted solve (extension + manual log)
│   │       └── users/route.ts       # GET / POST / PATCH / DELETE users (owner only)
│   ├── components/
│   │   ├── DifficultyBadge.tsx
│   │   ├── LandingView.tsx
│   │   ├── Logo.tsx
│   │   └── Navbar.tsx
│   └── lib/
│       ├── db.ts                    # Neon PostgreSQL pool & schema bootstrap
│       ├── pdf.ts                   # pdf-lib generator
│       ├── repository.ts            # User-scoped persistence & best-score logic
│       ├── session.ts               # HMAC cookies & allowed_users store
│       ├── spaced-repetition.ts     # Revision cycle & due-date engine
│       ├── types.ts
│       └── zip.ts                   # Pure-Node ZIP archive builder
├── .env.example
├── .gitignore
├── next.config.ts
├── package.json
└── tsconfig.json
```

</details>

<div align="center">

<!-- Animated Wave Footer -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:FFA116,45:282828,100:1A1A1A&height=110&section=footer" width="100%" alt="LeetReviser Footer" />

</div>
