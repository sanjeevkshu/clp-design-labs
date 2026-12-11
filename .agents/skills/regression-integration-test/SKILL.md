---
name: regression-integration-test
description: >-
  Mandatory regression and integration testing workflow for every feature build
  in CLP Design Labs. Verifies design-system invariants (7 Light/Dark themes,
  typography split, overlay bar neutrality, ClpMotionImage adoption, zero
  text-shadow, security hygiene, schema parity), Google Drive & Markdown sidecar
  integrations, Advised Category routing, and interactive React UI journeys
  across desktop hover and mobile/tablet viewports.
---

# CLP Design Labs — Feature Build Regression & Integration Test Skill

Use this skill on **every feature build, UI restyle, schema change, or integration update** before finalizing work or pushing to GitHub.

## 1. Test Architecture

| Suite | File | Scope |
| :--- | :--- | :--- |
| **Design System & Architecture Regression** | `src/test/regression.design-system.test.ts` | 7 Light/Dark themes, `--clp-text-accent` coverage, Image Live Motion tokens & `prefers-reduced-motion`, neutral `.theme-section-overlay`, zero `text-shadow`/`textShadow`, 100% `<ClpMotionImage />` enforcement, zero `window.alert`/`confirm`/`open`, in-memory OAuth token hygiene, `FIELD_LIMITS` ↔ `firebase-blueprint.json` parity, protected `ClpLogo.tsx` & `metadata.json`. |
| **Integrations & Catalog Pipeline** | `src/test/integration.drive-and-catalog.test.ts` | Google Drive folder link/ID extraction, file URL normalization, durable Drive thumbnail URLs, YAML frontmatter + Markdown poem sidecar parser, `external-artist` & `poetic-editions` Advised Category routing, privacy-enhanced YouTube/Vimeo embeds. |
| **Interactive UI Integration** | `src/test/integration.artefact-detail.test.tsx` | Full-viewport `ArtefactDetailView` rendering, floating Prev/Next overlay navigation, desktop hover slide-out info overlays with pause-on-read and auto-close timer, explicit close controls, and tablet/mobile tap-to-open slide-up sheet behavior. |

## 2. Mandatory Execution Gate (Run on Every Feature Build)

Run all three verification gates in order before marking any feature complete:

```bash
npm run lint             # 1. Strict TypeScript check (tsc --noEmit)
npm run test:regression  # 2. Full Vitest regression & integration suite
npm run build            # 3. Production Vite bundle (including src/assets copy)
```

## 3. Adding Tests for New Features

Whenever a feature adds or modifies behavior:

1. **Pure Logic / Integrations (`src/lib/*`, `src/data/*`, `src/types/*`):**
   - Add integration test cases in `src/test/integration.<domain>.test.ts` covering happy path, edge cases, and invalid input fallbacks.
2. **UI Components & Responsive Interactions (`src/components/*`):**
   - Add React Testing Library tests in `src/test/integration.<component>.test.tsx`.
   - Test both **desktop hover/keyboard** (`matchMedia` matching `(hover: hover) and (pointer: fine)` + `(min-width: 1024px)`) and **mobile/tablet touch** (`matchMedia` false) when interactions differ by viewport or pointer capability.
   - Use `vi.useFakeTimers()` + `act(() => vi.advanceTimersByTime(...))` for timer-driven overlays or transitions, and restore `vi.useRealTimers()` in `afterEach`.
3. **Design System / Security Invariants:**
   - Whenever a new architectural rule or token invariant is added to `/specs/`, encode it as an automated assertion in `src/test/regression.design-system.test.ts` so future AI sessions cannot regress it.

## 4. Failure Triage Rules
- **Never weaken or delete an existing regression assertion** to make a build pass unless the governing specification in `/specs/` was explicitly updated first.
- Fix the root cause in source code, re-run `npm run lint && npm run test:regression && npm run build`, and confirm 100% green output.
