# SPEC-05 — Build, DevOps, CI/CD & GitHub Continuation Runbook

## 1. Prerequisites & Environment Variables
- **Node.js:** v20+ (LTS recommended) with `npm` (or `bun`).
- **Environment Variables (`.env.example`):**
  - Currently the SPA runs purely client-side against Firebase and Google Drive API v3 and requires **no server secrets** to build or run.
  - `.env*` files are gitignored (`!.env.example`). Never commit private keys, service accounts, or OAuth client secrets.
  - `firebase-applet-config.json` contains **public** Firebase Web SDK identifiers (apiKey, authDomain, projectId, appId, firestoreDatabaseId). Client access security is enforced server-side by `firestore.rules` and Firebase Auth domain allowlists.

---

## 2. Build & Verification Commands

| Command | Purpose |
| :--- | :--- |
| `npm install` | Install exact dependencies from `package.json` |
| `npm run dev` | Start Vite dev server on `http://localhost:3000` (`--host=0.0.0.0`) |
| `npm run lint` | Run TypeScript strict compiler check (`tsc --noEmit`) |
| `npm run test:regression` | Run full Vitest regression & integration test suite (`.agents/skills/regression-integration-test/SKILL.md`) |
| `npm run build` | Compile production static bundle into `dist/` |
| `npm run preview` | Locally serve the compiled `dist/` bundle |
| `npm run clean` | Remove build artifacts (`dist`, `server.js`) |

### Critical Vite Build Invariant (`vite.config.ts`)
`vite.config.ts` includes the custom `copy-unbundled-src-assets` plugin that copies `src/assets/` into `dist/src/assets/` on `closeBundle`. **Keep this plugin intact** so static exhibition assets referenced at `/src/assets/...` resolve cleanly in production deployments.

---

## 3. GitHub Source Control & Multi-Platform AI Continuation

This repository is a standard Vite + React + TypeScript + Firebase codebase with zero proprietary runtime lock-in, making it fully portable across **Google AI Studio, GitHub, Cursor, Claude Code, Codex, Windsurf, Antigravity, and Gemini CLI**.

### Option A — Push Directly from AI Studio (If GitHub Integration Is Enabled)
1. Use the **GitHub / Save to GitHub** icon in the Google AI Studio workspace toolbar to connect your GitHub account and push to a new or existing repository.
2. Subsequent AI Studio edits can be pushed as new commits to keep GitHub synchronized.

### Option B — Initialize & Push from Local Terminal (Universal Method)
If pushing from an exported copy or local clone:

```bash
# 1. Initialize repository and default branch
git init -b main

# 2. Verify no .env secrets are staged
git status

# 3. Create initial baseline commit
git add .
git commit -m "chore: baseline CLP Design Labs build + SDD foundation"

# 4. Link your GitHub remote and push
git remote add origin https://github.com/<your-org-or-user>/<your-repo>.git
git push -u origin main
```

### Recommended Branching & Spec Workflow
- `main` — always green (`npm run lint && npm run build` passing via GitHub Actions).
- `spec/<topic>` — spec deltas in `/specs/*` reviewed before major refactors.
- `feat/<topic>` / `fix/<topic>` — implementation PRs referencing the governing `SPEC-0X` section.

### Automated CI Pipeline (`.github/workflows/ci.yml`)
A ready-to-run GitHub Actions workflow is included at `.github/workflows/ci.yml`. On every push, pull request to `main`, or manual `workflow_dispatch`, it:
1. Checks out the repository
2. Sets up Node.js 22
3. Installs dependencies (`npm ci --no-audit --no-fund` with fallback to `npm install --no-audit --no-fund`, with `esbuild@^0.28.2` aligned to Vite 8's optional peer range)
4. Runs `npm run lint` (`tsc --noEmit` with `resolveJsonModule` and `node` types enabled)
5. Runs `npm run test:regression` (Vitest design-system, Drive/catalog, cover-poster IA, scheduled-sync, and detail-view suites)
6. Runs `npm run build` (`vite build` using ESM-native `fileURLToPath` in `vite.config.ts`)

### Scheduled Google Drive Sync Pipeline (`.github/workflows/drive-sync.yml`)
Runs **once every 24 hours at 8:00 AM IST (`30 2 * * *` UTC)** plus manual `workflow_dispatch` directly on GitHub Actions using zero npm install overhead (`npx --yes tsx@4 scripts/sync-drive-to-firestore.ts`):
- **Recommended Auth — Keyless Workload Identity Federation (OIDC):** Works even when `iam.disableServiceAccountKeyCreation` blocks JSON key creation. Configure in GitHub *Settings → Secrets and variables → Actions* (Secrets or Variables):
  1. `GCP_WORKLOAD_IDENTITY_PROVIDER` — Full provider resource name (`projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github-pool/providers/github-provider`).
  2. `GCP_SERVICE_ACCOUNT_EMAIL` — Service account email (`clp-drive-sync@gen-lang-client-0412707352.iam.gserviceaccount.com`) granted **Cloud Datastore User** and **Viewer** access to your shared `clp-design-lab` Drive folder.
  3. `GOOGLE_DRIVE_ROOT_FOLDER_ID` — Folder ID or full share URL of your root `clp-design-lab` Google Drive folder.
- **Fallback Auth (Non-restricted projects only):** `GOOGLE_SERVICE_ACCOUNT_JSON` secret is still supported if WIF is not configured.
- **Optional GitHub Repository Variables** (*auto-read from `firebase-applet-config.json` by default*): `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`.

---

## 4. Deployment Targets

### Static Hosting (Firebase Hosting / Vercel / Netlify / Cloudflare Pages)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrite:** Route all unmatched paths to `/index.html`.
- **Firebase Auth Domain Allowlist:** After deploying to a new production domain (e.g. `clpdesignlabs.com` or `*.vercel.app`), add that domain under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In popups succeed.
- **Google Drive OAuth Origins:** Add your production origin to the OAuth 2.0 Web Client's **Authorized JavaScript origins** in Google Cloud Console if running outside AI Studio.

### Deploying Firestore Security Rules
Whenever `firestore.rules` is modified outside AI Studio:
```bash
npm install -g firebase-tools
firebase login
firebase use <your-firebase-project-id>
firebase deploy --only firestore:rules
```

---

## 5. Continuity Checklist for Other AI Platforms
When opening this GitHub repository in another AI platform:
1. Ensure the AI agent loads `/AGENTS.md` (automatic in Claude Code, Cursor, Codex, Windsurf, Antigravity, Gemini CLI).
2. Reference the relevant `/specs/0X-*.md` file in your prompt (e.g. *"Following `specs/02-brand-design-system.md`, add..."*).
3. Never bypass `npm run lint && npm run build` before committing.
4. Keep `firebase-blueprint.json`, `firestore.rules`, and `src/types/media.ts` synchronized whenever schemas change.
