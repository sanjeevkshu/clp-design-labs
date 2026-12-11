# AGENTS.md — CLP Design Labs (Spec-Driven Development Entrypoint)

> **Purpose:** Universal operating contract for AI coding agents (Cursor, Claude Code, Codex, Windsurf, Antigravity, Gemini CLI, GitHub Copilot, AI Studio) and engineers continuing development on **CLP Design Labs**.

## 1. Product Identity
- **Brand:** CLP Design Labs (App metadata title in `metadata.json`: `Atelier Folio` — do **not** rename `metadata.json`).
- **Domain:** WCAG 2.1 AA/AAA–compliant artist media exhibition hub uniting illustrations/imagery, illustrated story books, videos & live streams, spoken-word audio, and paired poetry, with 7 Light/Dark theme packs, Google Drive folder + Markdown sidecar sync, digital rights protection, and curator moderation.
- **Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@import "tailwindcss";`), `motion`, `lucide-react`, Firebase Auth + Cloud Firestore, Google Drive API v3 (client-side read-only OAuth).

## 2. Spec-Driven Development (SDD) Workflow
All non-trivial changes **must** follow this sequence:
1. **Read Specs First:** Inspect the relevant document(s) in `/specs/` before editing code.
2. **Update Spec Before Code:** When changing behavior, tokens, data schemas, or integrations, update the governing spec file in `/specs/` first so specs remain the single source of truth.
3. **Sync Validation Boundaries:** Any change to entity shapes or field limits must stay synchronized across:
   - `src/types/media.ts` (`FIELD_LIMITS` & TypeScript interfaces)
   - `firebase-blueprint.json`
   - `firestore.rules`
4. **Verify Before Handover:** Follow [`.agents/skills/regression-integration-test/SKILL.md`](./.agents/skills/regression-integration-test/SKILL.md) and run `npm run lint`, `npm run test:regression`, and `npm run build` after every feature build.

## 3. Specification & Skill Index
| Document | Scope |
| :--- | :--- |
| [`specs/README.md`](./specs/README.md) | Spec registry, governance, and cross-platform AI handoff protocol |
| [`specs/01-architecture.md`](./specs/01-architecture.md) | System architecture, module map, routing state machine, Firestore schema & RBAC |
| [`specs/02-brand-design-system.md`](./specs/02-brand-design-system.md) | Brand tokens, 7 Light/Dark themes, typography hierarchy, overlay rules, Live Motion & DRM |
| [`specs/03-functional-spec.md`](./specs/03-functional-spec.md) | User journeys, 4 domains, moderation workflow, accessibility & acceptance criteria |
| [`specs/04-integrations-and-content.md`](./specs/04-integrations-and-content.md) | Firebase, Google Drive folder + `.md` sidecar pipeline, external embeds & storage evolution |
| [`specs/05-build-devops-and-git.md`](./specs/05-build-devops-and-git.md) | Local dev, production build, GitHub persistence, CI/CD, and Firebase rules deployment |
| [`.agents/skills/regression-integration-test/SKILL.md`](./.agents/skills/regression-integration-test/SKILL.md) | Mandatory regression & integration test skill executed on every feature build |

## 4. Non-Negotiable Invariants (DO NOT BREAK)
1. **Brand Mark:** Never alter `src/components/ClpLogo.tsx` unless explicitly instructed by the user.
2. **Metadata Stability:** Never rename the `name` field in `metadata.json`.
3. **Image Rendering:** Route all `<img>` tags through `src/components/ClpMotionImage.tsx` using the context-appropriate `motion` variant (`ambient`, `reveal`, `interactive`, or `static`). Never animate non-composited properties.
4. **Typography Split:** Reserve `Fraunces` (`.clp-display`, `.clp-lead`, `.clp-quote`) for Home brand hero/tagline, artwork detail titles, and poetry stanzas. Use `Plus Jakarta Sans` (`.clp-h2`, `.clp-h3`, `.clp-body`) for Domain/Category/Collaborate covers and UI copy, and `JetBrains Mono` (`.clp-eyebrow`, `.clp-mono`) for metadata/eyebrows.
5. **Overlay & Contrast Rules:**
   - `.theme-section-overlay` uses detached neutral Light frosted white / Dark charcoal glass (not tinted by theme hue).
   - Zero `text-shadow` on titles across all pages.
   - Card/overlay titles stay neutral Light/Dark (`var(--overlay-text)`).
   - Overlay bar icons bind to theme (`--overlay-icon-bg`, `--overlay-icon-color`).
   - Non-Home card bylines and descriptions bind to theme (`--overlay-eyebrow`, `--overlay-description-themed`); Home card descriptions remain neutral (`--overlay-text-muted`).
   - Interactive accent text must use `--clp-text-accent` (WCAG AA/AAA verified), never raw `--accent` or `--clp-primary` on paper/dark surfaces.
6. **Security & Privacy:**
   - Never persist Google Drive OAuth access tokens in `localStorage` or `sessionStorage` — keep strictly in memory (`src/lib/firebase.ts`).
   - Never commit `.env` files or private API secrets.
   - Never use `window.alert`, `window.confirm`, or `window.open` (iFrame & accessibility policy); use in-app modals.
   - Keep `vite.config.ts` `copy-unbundled-src-assets` plugin intact so `/src/assets/...` paths resolve in production builds.

## 5. Essential Commands
```bash
npm install          # Install dependencies
npm run dev          # Local dev server on port 3000
npm run lint         # Strict TypeScript type-check (tsc --noEmit)
npm run test:regression # Run full Vitest regression & integration test suite
npm run build        # Production Vite bundle into dist/
npm run preview      # Preview production build locally
```
