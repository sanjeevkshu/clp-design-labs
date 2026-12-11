# SPEC-04 — Integrations & Content Pipeline Specification

## 1. Firebase Integration (`src/lib/firebase.ts`, `src/lib/mediaService.ts`)

### Configuration & Initialization
- Reads public Web SDK config from `/firebase-applet-config.json` (including `firestoreDatabaseId` when targeting a named Firestore database).
- Initializes a single Firebase App, Auth (`getAuth`), and Firestore (`getFirestore`) singleton.
- **Authentication:** Google Sign-In via `signInWithPopup(auth, GoogleAuthProvider)`.
- **Real-Time Listeners:**
  - `subscribeApprovedMedia` — public exhibition catalog (`status == 'approved'`).
  - `subscribeMySubmissions` — signed-in contributor's items (`authorId == uid`).
  - `subscribeModerationQueue` — curator review queue (`status in ['pending', 'revision_requested']`).
- **Bootstrap & Seeding:** `ensureUserProfile()` creates/updates `/users/{uid}`; `seedStarterExhibitionToFirestore()` lets curators copy starter showcase collections and works into live Firestore.

---

## 2. Google Drive API v3 Integration (`src/lib/drive.ts`, `src/components/DriveSyncModal.tsx`)

### OAuth & Security Contract
- **Scope:** Strictly least-privilege read-only: `https://www.googleapis.com/auth/drive.readonly`.
- **Token Storage Invariant:** The Drive OAuth access token is cached **strictly in module memory** (`cachedDriveAccessToken` in `src/lib/firebase.ts`), never in `localStorage` or `sessionStorage`, and cleared immediately on sign-out.
- **All-Drives Compatibility:** All Drive v3 requests include `supportsAllDrives=true` and `includeItemsFromAllDrives=true`.

### Direct Folder Link & Recursive Tree Scanner
Users paste any Google Drive folder share URL or raw folder ID into the **Google Drive Folder Link or Folder ID** input (visible both before and after Drive sign-in, remembered in `localStorage` under `clp_drive_folder_link_v1` — URL only, never tokens):
- `extractDriveFolderId()` parses `/folders/<ID>`, `?id=<ID>`, and raw folder IDs.
- `scanDriveFolderTree()` performs breadth-first traversal (up to depth 4, capped at 30 folders) starting from the linked root folder (e.g. `clp-design-lab`), discovering:
  - Nested subfolders with human-readable paths (e.g. `imagery / original-creations`)
  - Image, video, and audio files (`image/*`, `video/*`, `audio/*`)
  - Sidecar Markdown/text files (`.md`, `.markdown`, `.txt`)

### Canonical Google Drive Folder Structure (Dev & Staging Content Source)
Share the root **`clp-design-lab`** folder as **Anyone with the link → Viewer** (subfolders inherit viewer permissions):

```text
clp-design-lab/
├── imagery/
│   ├── original-creations/
│   │   ├── monsoon-courtyard.webp
│   │   └── monsoon-courtyard.md
│   ├── external-artists/
│   │   ├── guest-sketch-01.jpg
│   │   └── guest-sketch-01.md
│   └── series-<custom-name>/
├── storybooks/
├── videos/
└── audios/
```

### Durable Drive URL Strategy
- Short-lived `thumbnailLink` URLs from Drive API expire and are **only** used for in-modal picker previews (`previewUrl`).
- Persisted Firestore `mediaUrl` and `thumbnailUrl` use durable Drive endpoints:
  - Images: `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w1600`
  - Video/Audio: `https://drive.google.com/file/d/<FILE_ID>/preview`
- Single Google Drive file links pasted into `UploadComposerModal.tsx` are normalized identically via `normalizeDriveMediaUrl()`.

---

## 3. Sidecar Markdown (`.md`) Content Schema (`parseClpMarkdownSidecar`)

Pairing rule: Place a `.md` file in the same folder with the **same base filename** as the media file (e.g. `monsoon-courtyard.webp` ↔ `monsoon-courtyard.md`). Pairing checks `(folderId + baseFilename)` first to prevent cross-folder collisions.

### Supported YAML Frontmatter Keys

| Frontmatter Key | Accepted Aliases | Maps To (`MediaItem`) | Notes |
| :--- | :--- | :--- | :--- |
| `title` | — | `title` | Defaults to humanized filename |
| `poemTitle` | `poem_title` | `poemTitle` | Falls back to leading `# Heading` in body |
| `altText` | `alt_text`, `alt` | `altText` | WCAG description |
| `origin` | — | `tags` (`external-artist`) | `original` (default) or `external-artist`/`guest-artist`; folder paths matching `/external\|guest\|collab/i` also auto-tag |
| `medium` | `mediumLabel`, `medium_label` | `mediumLabel` | Technique / craft label |
| `year` | `yearCreated`, `year_created` | `yearCreated` | Defaults to Drive file creation year |
| `dimensions` | `dimensionsOrDuration`, `duration` | `dimensionsOrDuration` | Auto-extracted from Drive metadata if omitted |
| `tags` | — | `tags` | Inline `[a, b]` or YAML `- a` list |
| `rights` | `rightsNotice`, `rights_notice` | `rightsNotice` | Defaults to `RIGHTS_PRESETS[0]` |
| `watermark` | `watermarkEnabled`, `watermark_enabled` | `watermarkEnabled` | `true` (default) or `false` |
| `artistNotes` | `artist_notes`, `notes` | `artistNotes` | Curatorial / process commentary |
| *(Markdown Body)* | — | `poemBody` | Populating `poemBody` auto-lists item in **Poetic Works** & unlocks **Poetic Verse** drawer |

---

## 4. External Embed Providers (`src/types/media.ts`)
- **YouTube (`youtube`):** Converts watch/live/youtu.be URLs → `https://www.youtube-nocookie.com/embed/<ID>?rel=0&modestbranding=1`.
- **Vimeo (`vimeo`):** Converts Vimeo URLs → `https://player.vimeo.com/video/<ID>?dnt=1`.
- **Google Drive (`google_drive`):** Converts file share URLs → `/thumbnail?id=<ID>&sz=w1600` (images) or `/file/d/<ID>/preview` (video/audio).
- **HLS (`hls`):** `.m3u8` streaming URLs.
- **Direct (`direct`):** Any public HTTPS image/video/audio CDN URL.

---

## 5. Production Storage Evolution Path `[PLANNED]`
Because Firestore stores only URLs and structured metadata (`MediaItem`), the app is decoupled from Google Drive:
- **Dev / Curation Phase:** Google Drive (`clp-design-lab/`) + `.md` sidecar sync.
- **Production Scale Phase (Optional):** Swap or augment the ingestion adapter (`src/lib/drive.ts`) with **Cloudflare R2**, **Firebase Cloud Storage**, or **Bunny/Cloudinary CDN** without altering UI components or Firestore entity schemas (`mediaUrl` / `thumbnailUrl` remain standard HTTPS URLs).
