# SPEC-01 — System Architecture, Data Model & Security

## 1. Architectural Overview

**CLP Design Labs** is a client-rendered Single Page Application (SPA) built with **React 19**, **TypeScript**, **Vite 8**, and **Tailwind CSS v4**, backed directly by **Firebase Authentication** and **Cloud Firestore**, with client-side read-only **Google Drive API v3** integration for asset & Markdown sidecar ingestion.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Browser SPA (React 19 + Vite)                     │
│  ┌────────────────┐  ┌────────────────────┐  ┌───────────────────────┐  │
│  │ ThemeContext   │  │ AudioPlayerContext │  │ AtelierShell (App.tsx)│  │
│  │ (7×2 themes)   │  │ (persistent audio) │  │ (3-tier journey state)│  │
│  └────────────────┘  └────────────────────┘  └───────────┬───────────┘  │
│                                                          │              │
│  ┌───────────────────────────────────────────────────────┴───────────┐  │
│  │                   Domain Services (src/lib/)                      │  │
│  │  • firebase.ts     (Auth, Firestore init, in-memory Drive token)  │  │
│  │  • mediaService.ts (CRUD, live queries, moderation, seeding)      │  │
│  │  • drive.ts        (Drive v3 API, folder tree scan, .md parser)   │  │
│  └──────────────┬────────────────────────────────────┬───────────────┘  │
└─────────────────┼────────────────────────────────────┼──────────────────┘
                  │                                    │
                  ▼                                    ▼
┌────────────────────────────────────┐   ┌────────────────────────────────┐
│       Firebase Platform            │   │     Google Drive API v3        │
│  • Firebase Auth (Google Provider) │   │  • Scope: drive.readonly       │
│  • Cloud Firestore + RBAC Rules    │   │  • Bearer token (memory only)  │
└────────────────────────────────────┘   └────────────────────────────────┘
```

### Runtime Characteristics
- **No mandatory custom backend server** today: Firestore Security Rules (`firestore.rules`) enforce all authorization, schema validation, and moderation state transitions server-side.
- **Starter Exhibition Fallback:** When Firestore `/media_items` contains zero `approved` documents, `App.tsx` renders curated starter showcase items (`src/data/curatedShowcase.ts`) so public visitors never see an empty exhibition. Curators can seed those items into Firestore with one click from the Studio Desk.

---

## 2. Repository & Module Map

```text
/
├── AGENTS.md                        # AI coding agent entrypoint
├── specs/                           # Spec-Driven Development documentation (SPEC-01..05)
├── firebase-applet-config.json      # Public Firebase Web SDK configuration
├── firebase-blueprint.json          # Canonical JSON schema for Firestore entities
├── firestore.rules                  # Authoritative Firestore security & validation rules
├── index.html                       # Document shell, Google Fonts (Fraunces, Plus Jakarta Sans, JetBrains Mono)
├── metadata.json                    # App identity & platform capabilities (do not rename)
├── package.json                     # Dependencies & npm scripts
├── vite.config.ts                   # Vite + React + Tailwind v4 + unbundled src/assets copy plugin
└── src/
    ├── main.tsx                     # React DOM bootstrap
    ├── index.css                    # Complete design token engine, typography, overlays, motion keyframes
    ├── App.tsx                      # Root shell, top/bottom nav, auth/Firestore subscriptions, route dispatcher
    ├── context/
    │   ├── ThemeContext.tsx         # Active themeId, dark/light mode, reducedMotion (localStorage persisted)
    │   └── AudioContext.tsx         # Global persistent HTML5 audio player state
    ├── types/
    │   └── media.ts                 # Canonical TypeScript types, FIELD_LIMITS, embed URL helpers
    ├── data/
    │   ├── themes.ts                # 7 ThemePackDefinition entries & swatch metadata
    │   ├── journeyCatalog.ts        # 4 MediaDomains, AdvisedCategory derivation, external-artist tag routing
    │   └── curatedShowcase.ts       # Starter preview exhibition works, collections, and studio defaults
    ├── lib/
    │   ├── firebase.ts              # Firebase app/auth/db singleton + in-memory Drive OAuth token cache
    │   ├── mediaService.ts          # Firestore live listeners, submission/revision/moderation/seeding APIs
    │   └── drive.ts                 # Google Drive v3 folder/file/sidecar API, URL extractors, YAML+MD parser
    └── components/
        ├── ClpLogo.tsx              # Protected CLP Design Labs SVG lockup (DO NOT MODIFY)
        ├── BrandLogo.tsx            # Brand wrapper & display title
        ├── ClpMotionImage.tsx       # Unified GPU-composited motion image component
        ├── ProtectedMediaFrame.tsx  # Watermark + DRM wrapper around ClpMotionImage
        ├── TransparentOverlayCard.tsx # Full-bleed gallery/category card with neutral glass overlay bar
        ├── HomePortalFlow.tsx       # Home hero + 4-domain portal showcase
        ├── DomainAndCategoryView.tsx# Domain landing + Category gallery + Collaborate entry
        ├── ArtefactDetailView.tsx   # Full artwork inspection, Poetic Verse drawer, Storybook & Video/Audio stage
        ├── StudioWorkspace.tsx      # Collaborator & Curator desk (Moderation Queue, Submissions, Identity & Roles)
        ├── UploadComposerModal.tsx  # Manual upload/edit modal (with Drive link normalization & Storybook builder)
        ├── DriveSyncModal.tsx       # Google Drive folder link input, recursive scanner, .md sidecar pairing & import
        ├── ThemeCustomizerSheet.tsx # Theme pack & Light/Dark/Reduced-Motion sheet
        ├── MiniAudioPlayer.tsx      # Persistent floating bottom audio controller
        ├── SiteFooter.tsx           # Accessible studio footer
        └── ErrorBoundary.tsx        # Top-level React error boundary
```

---

## 3. Navigation & State Machine (`src/App.tsx`)

The app implements a 3-tier unfolding journey plus Studio workspace via discriminated union state `JourneyRoute`:

```ts
type JourneyRoute =
  | { level: 'home' }
  | { level: 'domain'; domain: MediaDomain }
  | { level: 'category'; domain: MediaDomain; categoryId: string }
  | { level: 'detail'; domain: MediaDomain; categoryId: string; itemId: string }
  | { level: 'studio' };
```

- **Level 0 (`home`):** Brand hero + 4 curated domain portals (`imagery`, `storybooks`, `videos`, `audios`).
- **Level 1 (`domain`):** Domain cover hero + dynamically derived **Advised Categories** (`original-creations`, `external-artists`, `poetic-editions` or `live-salons`, `collection:<id>`, `all-works`).
- **Level 2 (`category`):** Category cover header + responsive full-bleed artefact grid.
- **Level 3 (`detail`):** Focused artwork stage with sibling navigation, DRM watermark layer, optional **Poetic Verse** drawer, Storybook page turner, or Video/Audio player.
- **Workspace (`studio`):** Authenticated **Collaborate** workspace with role-aware tabs (`Moderation Queue`, `My Submissions`, `Studio Identity, Albums & Roles`).

---

## 4. Firestore Data Model & Validation Contract

All schemas are strictly synchronized across `src/types/media.ts`, `firebase-blueprint.json`, and `firestore.rules`.

| Collection Path | Entity | Public Read | Write Permissions |
| :--- | :--- | :--- | :--- |
| `/users/{userId}` | `UserProfile` | No (PII isolated to owner or curator) | Owner creates self (`collaborator`, or `curator` if bootstrap curator email); owner edits `displayName`/`photoURL`/`bio`; curator updates `role`. Delete forbidden. |
| `/collections/{collectionId}` | `MediaCollection` | Yes (`visibility == 'public'`) | Verified user creates; owner or curator updates (`title`, `description`, `coverUrl`, `driveFolderId`) or deletes. |
| `/media_items/{mediaId}` | `MediaItem` | Approved only (`status == 'approved'`) | Verified collaborator creates `pending` only; curator creates `approved` or `pending`. Collaborator may revise/delete only while `pending` or `revision_requested` (terminal-state locked once `approved`/`archived`). Curator has full moderation & curation rights. |
| `/studio_settings/public_profile` | `StudioSettings` | `get` only (`list` denied) | Curator create/update only. Delete forbidden. |

### Key Field Constraints (`FIELD_LIMITS`)
- `title`: 1–140 chars · `altText`: 3–400 chars (WCAG mandatory) · `rightsNotice`: 1–200 chars
- `mediaUrl` / `thumbnailUrl`: ≤ 2000 chars · `poemTitle`: ≤ 160 chars · `poemBody`: ≤ 6000 chars · `artistNotes`: ≤ 2000 chars
- `storybookPages`: max 24 pages · `tags`: max 10 strings · `moderationNote`: ≤ 800 chars
- Document IDs must match `^[a-zA-Z0-9_\-]+$` (1–128 chars).

---

## 5. RBAC & Security Invariants
- **Default-Deny Net:** `match /{document=**} { allow read, write: if false; }` at top of `firestore.rules`.
- **Roles:** `'curator' | 'collaborator'`.
- **Bootstrap Curator:** Verified email matching `BOOTSTRAP_CURATOR_EMAIL` (`src/lib/firebase.ts` & `firestore.rules`) receives curator privileges and can promote/demote other users in `StudioWorkspace.tsx`.
- **Timestamp Integrity:** All Firestore `create` and `update` rules assert `createdAt == request.time` (immutable thereafter) and `updatedAt == request.time` via `serverTimestamp()`.
- **No Unvalidated Fields:** Every rule enforces `hasAll([...])` and `hasOnly([...])` to block prototype/schema injection.
