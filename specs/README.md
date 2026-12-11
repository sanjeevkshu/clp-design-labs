# CLP Design Labs — Spec-Driven Development (SDD) Registry

This directory is the canonical source of truth for **CLP Design Labs**. Any human engineer or AI coding assistant (Claude Code, Cursor, Codex, Windsurf, Antigravity, Gemini CLI, Copilot) should treat these specs as binding contracts when planning, modifying, or deploying the application.

## Spec Catalog

| ID | File | Owner Area | Status |
| :--- | :--- | :--- | :--- |
| `SPEC-01` | [`01-architecture.md`](./01-architecture.md) | Frontend architecture, state machine, Firestore schema, RBAC | Active |
| `SPEC-02` | [`02-brand-design-system.md`](./02-brand-design-system.md) | Brand identity, 7 Light/Dark themes, typography, overlays, motion, DRM | Active |
| `SPEC-03` | [`03-functional-spec.md`](./03-functional-spec.md) | User flows, 4 media domains, moderation lifecycle, WCAG AA/AAA criteria | Active |
| `SPEC-04` | [`04-integrations-and-content.md`](./04-integrations-and-content.md) | Firebase Auth/Firestore, Google Drive recursive sync, `.md` sidecar schema, embeds | Active |
| `SPEC-05` | [`05-build-devops-and-git.md`](./05-build-devops-and-git.md) | Build pipeline, env vars, GitHub source control, CI/CD, rules deployment | Active |

## Spec Change Protocol

When introducing a new feature or changing existing behavior:

1. **Draft Spec Delta:** Update the relevant `specs/0X-*.md` section (add acceptance criteria, tokens, or schema updates) **before** modifying application code.
2. **Check Cross-Cutting Contracts:**
   - UI changes → verify against `02-brand-design-system.md` (typography, overlay contrast, `ClpMotionImage`, reduced-motion).
   - Data/API changes → verify against `01-architecture.md` & `04-integrations-and-content.md` (`FIELD_LIMITS`, `firebase-blueprint.json`, `firestore.rules`).
   - Build/Env/Deploy changes → verify against `05-build-devops-and-git.md`.
3. **Implement & Verify:** Run `npm run lint` and `npm run build`. If `firestore.rules` changed, deploy updated rules to Firebase.
4. **Keep Specs Lean & Factual:** Document exact file paths, token names, and invariants—avoid aspirational specs unless clearly marked `[PLANNED]`.

## Cross-Platform AI Handoff Checklist

When moving this repository to another AI coding platform or opening a fresh session:
- Point the agent to `/AGENTS.md` (automatically loaded by most modern AI coding tools).
- Confirm `firebase-applet-config.json` is present for your target Firebase project (see `05-build-devops-and-git.md`).
- Confirm `.env` is configured locally only if server-side Gemini features are added later (`.env` is gitignored; `.env.example` documents expected variables).
- Run `npm install && npm run lint && npm run build` as the baseline health check.
