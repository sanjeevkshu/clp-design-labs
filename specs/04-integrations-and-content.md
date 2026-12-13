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
├── poster.webp                     # Home opening cover (alias: hero-banner.*)
├── collaborate/
│   └── poster.webp                 # Collaborate Studio cover
├── imagery/
│   ├── poster.webp                 # Imagery Domain cover
│   ├── original-creations/
│   │   ├── poster.webp             # Originals Category cover
│   │   ├── monsoon-courtyard.webp
│   │   └── monsoon-courtyard.md
│   ├── external-artists/
│   │   ├── poster.webp             # Guest Artists Category cover
│   │   ├── guest-sketch-01.jpg
│   │   └── guest-sketch-01.md
│   └── series-<custom-name>/
├── storybooks/
│   └── poster.webp                 # Story Books Domain cover
├── videos/
│   ├── poster.webp                 # Videos & Live static poster frame (instant first paint)
│   ├── poster.mp4                  # Optional 10s web-optimized preview video (.webm / .mp4)
│   └── live-salons/
│       └── poster.webp             # Live Salons Category cover
└── audios/
    ├── poster.webp                 # Audio Domain visual backdrop
    └── poster.m4a                  # Optional signature audio preview (.opus / .ogg / .m4a / .mp3)
```

### Cover Media IA (Image, Short Video & Audio Previews) & Fallback Rules (`src/lib/coverResolver.ts`)
- **Recommended Canonical Filename:** `poster.<ext>` (alias: `hero-banner.<ext>`). When both exist in the same scope, **`poster` takes precedence over `hero-banner`**.
- **Video Swimlane (`videos/poster.<ext>`):**
  - Pair a static frame (`poster.webp`) with an optional **8–12s (≤10s) web-optimized preview video** using the exact same `poster` base filename.
  - **Supported formats & priority:** `.webm` (VP9/AV1) > `.mp4` (H.264/AAC fast-start, recommended universal) > `.m4v` > `.mov` > `.ogv`. Keep file size ≤ 8 MB at 720p/1080p for instant playback.
  - **Poster-First Priority & In-Place Play/Stop Toggle:** Renders `poster.webp` first by default; clicking the theme-adapted **Play / Stop** CTA inside the horizontal overlay bar streams the video **strictly in-place** over the exact backdrop canvas (zero modal, iframe box, or separate container) via the same-origin `/api/drive-media/:fileId` Range-streaming route, and automatically restores the static poster image upon video completion or Stop.
- **Audio Swimlane (`audios/poster.<ext>`):**
  - Pair a visual backdrop (`poster.webp`) with an optional **10–30s web-optimized signature audio clip** using the exact same `poster` base filename.
  - **Supported formats & priority:** `.opus` > `.ogg` > `.m4a` / `.aac` (recommended universal) > `.mp3` > `.webm` > `.wav` / `.flac` (@ 128–192 kbps).
  - Renders `poster.webp` first and surfaces a theme-adapted **Play / Stop + Mute** CTA inside the horizontal overlay bar; audio streams **strictly in-place** via a hidden HTML5 `<audio>` element (zero modal, drawer, or floating mini-player container) and automatically resets to Play on completion or Stop.
- **Strict Separation from Content Artefacts & `.md` Sidecars:** All image, video, and audio cover posters (`poster.*` / `hero-banner.*`) are tagged with `['cover-poster', 'cover-scope:<scope>', 'cover-priority:poster|hero-banner']`, skipped from `.md` sidecar lookup, and excluded from gallery item counts (`partitionCoverPosters`).
- **Zero-Flicker Loading & Random Group Fallback:** Public cover poster URLs are cached locally for instant frame-0 paint on repeat visits, and initial cold loads wait for Firestore's first snapshot before falling back to a **per-session random visual item** from that target group (`resolveCoverImage`).

### Durable Drive URL Strategy & Cache Busting
- Short-lived `thumbnailLink` URLs from Drive API expire and are **only** used for in-modal picker previews (`previewUrl`).
- Persisted Firestore `mediaUrl` and `thumbnailUrl` use durable Drive endpoints with a deterministic `&v=<modifiedTimeEpoch>` query parameter whenever `modifiedTime` is present so replacing a `poster.webp` in place busts browser caches immediately:
  - Images: `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w1600&v=<EPOCH>`
  - Video/Audio: `https://drive.google.com/file/d/<FILE_ID>/preview` (resolved at playback time to the same-origin Range-streaming endpoint `/api/drive-media/<FILE_ID>` with direct `drive.usercontent.google.com` fallback for seamless in-place HTML5 `<video>` / `<audio>` playback)
- Single Google Drive file links pasted into `UploadComposerModal.tsx` are normalized identically via `normalizeDriveMediaUrl()`.

### Dual-Mode Sync: Scheduled (GitHub Actions) + On-Demand (Collaborate Studio)
- **Scheduled Background Sync (`.github/workflows/drive-sync.yml` → `scripts/sync-drive-to-firestore.ts`):**
  - Runs automatically on GitHub Actions **once every 24 hours at 8:00 AM IST (`30 2 * * *` UTC)** — ~30 runs/month (~10–15s each, billed as ~30 min/month = ~1.5% of GitHub Free's 2,000 private-repo minutes; unlimited on public repos).
  - Also supports manual one-click **`workflow_dispatch`** (with optional `dry_run` preview).
  - Uses deterministic `drive_<fileId>` Firestore document IDs (`src/lib/driveSyncCore.ts`), performs **0 Firestore writes** for unchanged files, updates changed posters/metadata in place, and archives (`status: 'archived'`) `drive_*` docs whose files were deleted from Drive (leaving manual uploads untouched).
  - Because the web app subscribes to Firestore in real time (`subscribeApprovedMedia`), updated posters and artworks appear live without rebuilding or redeploying the frontend.
- **On-Demand Immediate Sync (`src/components/DriveSyncModal.tsx`):**
  - Curators can run immediate sync anytime inside **Collaborate → Google Drive Sync** using the exact same deterministic `drive_<fileId>` upsert (`upsertDriveMediaItem`), preventing duplicates between scheduled and manual runs.

---

## 3. Sidecar Markdown (`.md`) Content Schema (`parseClpMarkdownSidecar`)

Pairing rule: Place a `.md` file in the same folder with the **same base filename** as the media file (e.g. `monsoon-courtyard.webp` ↔ `monsoon-courtyard.md`). Pairing checks `(folderId + baseFilename)` first to prevent cross-folder collisions.

### Supported YAML Frontmatter Keys

| Frontmatter Key | Accepted Aliases | Maps To (`MediaItem`) | Notes |
| :--- | :--- | :--- | :--- |
| `title` | — | `title` | Defaults to humanized filename |
| `artist` | `author`, `owner`, `creator`, `by` | `authorName` | Primary attribution for both Originals and Guest Artists; falls back to optional `CLP_SYNC_DEFAULT_ARTIST` (Originals only) or `'Unknown'` |
| `poemTitle` | `poem_title` | `poemTitle` | Falls back to leading `# Heading` in body |
| `altText` | `alt_text`, `alt` | `altText` | WCAG description |
| `origin` | — | `tags` (`external-artist`) | `original` (default) or `external-artist`/`guest-artist`; folder paths matching `/external\|guest\|collab/i` also auto-tag |
| `role` | `assetRole`, `asset_role` | `tags` (`cover-poster`) | `artefact` (default) or `cover-poster` (separates cover from gallery artefacts) |
| `coverScope` | `cover_scope`, `scope` | `tags` (`cover-scope:*`) | Explicit IA scope override (`home`, `collaborate`, `domain:imagery`, `category:imagery/original-creations`) |
| `medium` | `mediumLabel`, `medium_label` | `mediumLabel` | Technique / craft label |
| `year` | `yearCreated`, `year_created` | `yearCreated` | Defaults to Drive file creation year |
| `dimensions` | `dimensionsOrDuration`, `duration` | `dimensionsOrDuration` | Auto-extracted from Drive metadata if omitted |
| `tags` | — | `tags` | Inline `[a, b]` or YAML `- a` list |
| `rights` | `rightsNotice`, `rights_notice` | `rightsNotice` | Defaults to `RIGHTS_PRESETS[0]` |
| `watermark` | `watermarkEnabled`, `watermark_enabled` | `watermarkEnabled` | `true` (default) or `false` |
| `artistNotes` | `artist_notes`, `notes` | `artistNotes` | Curatorial / process commentary |
| *(Markdown Body)* | — | `poemBody` | Populating `poemBody` auto-lists item in **Poetic Works** & unlocks **Poetic Verse** drawer |

### Artist / Owner Attribution Hierarchy
1. **`.md` Sidecar `artist:` (Primary):** Authoritative for both Original Creations and Guest/External Artists.
2. **Optional `CLP_SYNC_DEFAULT_ARTIST` GitHub Actions Variable:** Applied only to Original Creations when `.md` omits `artist:` (never applied to Guest/External folders).
3. **`'Unknown'` Fallback:** Displayed when neither `.md` nor a studio default is provided — sync bots like `CLP Drive Sync` are never attributed as artwork owners.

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
