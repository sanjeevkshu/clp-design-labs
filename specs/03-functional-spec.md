# SPEC-03 — Functional Specification & User Journeys

## 1. User Personas & Access Matrix

| Persona | Auth Required | Capabilities |
| :--- | :--- | :--- |
| **Public Visitor** | No | Browse Home, all 4 Media Domains, Advised Categories, and Approved Artefact Detail pages; read attached Poetic Verse; flip Storybook plates; watch Video/Live embeds; play Audio via persistent Mini Audio Player; switch any of the 7 Light/Dark themes and toggle Reduced Motion. |
| **Collaborator** | Google Sign-In | All Visitor capabilities + submit new media items via **Upload Media** or **Sync Google Drive** (always enters `pending` Moderation Queue), create public collections, edit/delete own `pending` or `revision_requested` submissions, view Curator feedback notes. |
| **Curator / Moderator** | Google Sign-In (`role: 'curator'`) | All Collaborator capabilities + publish directly (`approved`), moderate the real-time **Moderation Queue** (`Approve & Publish`, `Request Revision`, `Archive`), edit/delete any catalog item, configure **Studio Identity & Default Protection** (`studio_settings/public_profile`), seed starter exhibition, and promote/demote Collaborators ↔ Curators. |

---

## 2. Core Functional Modules

### 2.1 Unfolding 3-Tier Public Exhibition
1. **Home Portal (`HomePortalFlow.tsx`):**
   - Full-bleed editorial hero (`ambient` motion) with Fraunces brand headline & studio tagline.
   - Four full-bleed domain portals routing directly into each medium:
     - `imagery` — **Imagery** (`image`)
     - `storybooks` — **Story Books** (`storybook`)
     - `videos` — **Videos & Live** (`video`, `livestream`)
     - `audios` — **Audio** (`audio`)
2. **Domain Landing (`DomainAndCategoryView.tsx`):**
   - Full-bleed domain cover (`ambient` motion) with themed eyebrow above title (`Plus Jakarta Sans`).
   - Dynamically generated **Advised Categories** (`src/data/journeyCatalog.ts`):
     - `original-creations` (**Originals** — items without `external-artist`/`guest-artist`/`collaborator` tags)
     - `external-artists` (**Guest Artists** — items tagged `external-artist`, `guest-artist`, or `collaborator`)
     - `poetic-editions` (**Poetic Works** — any non-video item with non-empty `poemBody`) OR `live-salons` (**Live Salons** — `livestream` items in `videos` domain)
     - `collection:<id>` — every Firestore `MediaCollection` containing at least one item in the active domain
     - `all-works` — full domain archive
3. **Category Gallery (`DomainAndCategoryView.tsx`):**
   - Full-bleed category cards (`TransparentOverlayCard.tsx`, `interactive` motion + `--clp-splash` sheen).
   - Displays artwork count, medium tags, and poetic/live badges.
4. **Artefact Detail Stage (`ArtefactDetailView.tsx`):**
   - **Full-Viewport Display:** Opens unobstructed edge-to-edge (`h-[calc(100dvh-58px)] sm:h-[calc(100dvh-64px)]`) with floating translucent top context bar (Back, Breadcrumb, Fit/Fill & Zoom toggles) and flush-bottom horizontal overlay dock.
   - **Overlay Prev / Next Controls:** Floating circular translucent navigation icons (`ChevronLeft` / `ChevronRight`) pinned to left/right viewport edges above the artefact, paired with `ArrowLeft`/`ArrowRight` keyboard and horizontal touch-swipe navigation.
   - **Slide-Out Info Overlays (Poetic Verse, Process & Notes, Accession, Digital Rights):**
     - **Desktop / Large Displays (`(hover: hover) and (pointer: fine)` + `>=1024px`):** Appear as right-side slide-out frosted glass overlays on mouse over of horizontal dock buttons, pause while the pointer reads inside the overlay, and auto-close after timeout (`3.5s` on pointer leave / `7.5s` idle) unless explicitly closed (`×`, `Escape`, canvas click, or re-clicking active button).
     - **Tablet & Mobile Touch Viewports:** Open on tap as a slide-up frosted glass bottom sheet with grab handle, swipe-down dismissal, tap-outside backdrop scrim, inline quick-switch tabs, and explicit close control (no unexpected hover auto-close).
   - **Media Stages:** Image (`ProtectedMediaFrame` + Fit/Fill/Zoom), Storybook multi-plate reader (up to 24 plates), Video/Live responsive embeds (`youtube-nocookie.com`, Vimeo `dnt=1`, Drive `/preview`, HTML5), and Audio player synced with persistent `MiniAudioPlayer`.

---

## 3. Studio Workspace & Moderation Lifecycle (`StudioWorkspace.tsx`)

### Submission Status State Machine
```text
Collaborator Upload / Drive Import
            │
            ▼
        [pending] ──────────────────► [approved]  (Public Exhibition)
            ▲   │                         │
            │   ▼                         ▼
    [revision_requested]              [archived]  (Hidden from Public)
      (Collaborator edits
       & resubmits → pending)
```
- **Curator Bypass:** Curators may check *"Publish immediately"* in Upload Composer or Drive Sync to create items directly in `approved` state.
- **Immutability Guard:** Once an item reaches `approved` or `archived`, collaborators cannot alter or delete it (enforced both in UI and `firestore.rules`).
- **Destructive Action Confirmation:** Deleting an item opens an accessible in-app `role="alertdialog"` confirmation modal (`window.confirm`/`window.alert` strictly forbidden).

### Upload Composer (`UploadComposerModal.tsx`)
- Supports all 5 media types (`image`, `video`, `storybook`, `audio`, `livestream`).
- Automatically normalizes pasted Google Drive file links (`/file/d/<ID>/view`) into durable renderable URLs (`normalizeDriveMediaUrl`).
- Enforces mandatory WCAG `altText` (≥ 3 chars) and synchronized `FIELD_LIMITS`.
- Provides live Poetic Verse preview and dynamic Storybook Page builder (up to 24 plates).

---

## 4. Accessibility & UX Acceptance Criteria
- **WCAG 2.1 AA/AAA Contrast:** All interactive text and accent controls use `--clp-text-accent` (≥ 6.25:1 verified across all 14 Light/Dark theme permutations).
- **Touch Targets:** Minimum `44px × 44px` hit areas on interactive buttons/controls; safe-area bottom inset (`.pb-safe`) for mobile drawers and modals.
- **Keyboard & Screen Reader Support:** Semantic landmarks (`<header>`, `<main>`, `<footer>`), `role="dialog"` / `role="alertdialog"` with `Escape` key dismissal, `aria-pressed`, `aria-selected`, `aria-current="page"`, and descriptive `alt` text on all artwork.
- **Reduced Motion:** Respects OS `prefers-reduced-motion: reduce` and in-app Reduced Motion toggle in `ThemeCustomizerSheet.tsx`.
- **iFrame Compatibility:** Zero reliance on `window.alert`, `window.confirm`, or `window.open`; client-side popup auth only.
