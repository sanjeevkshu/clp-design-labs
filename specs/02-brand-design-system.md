# SPEC-02 — Brand & Design System Specification

## 1. Brand Identity & Protected Assets
- **Studio Name:** CLP Design Labs
- **Logo Component:** `src/components/ClpLogo.tsx` (wrapped by `src/components/BrandLogo.tsx`).
  - **Invariant:** Do **not** alter `ClpLogo.tsx` geometry, proportions, or splash color bindings (`--clp-primary`, `--clp-accent`, `--clp-splash`) unless explicitly requested.
- **Design Philosophy:** Editorial minimalism, paper-warm tactile framing, distraction-free full-bleed imagery, organic motion, and verified **WCAG 2.1 AA/AAA** contrast across all 14 theme × mode permutations.

---

## 2. Theme Token Engine (`src/index.css` & `src/data/themes.ts`)

Seven theme packs are supported across both **Light** (`[data-theme="<id>"]`) and **Dark** (`.dark[data-theme="<id>"]` / `[data-mode="dark"][data-theme="<id>"]`), persisted in `localStorage` via `ThemeContext.tsx`:

| Theme ID | Display Name | Light Primary / Text Accent | Dark Surface / Text Accent | Card Radius |
| :--- | :--- | :--- | :--- | :--- |
| `ocean` *(default)* | Ocean & Sky | `#0ea5e9` / `#075985` | `#07161f` / `#7dd3fc` | `0.875rem` |
| `forest` | Forest Craft | `#15803d` / `#14532d` | `#0e1611` / `#a3e635` | `1rem` |
| `terracotta` | Terracotta Clay | `#c2410c` / `#8c2d0d` | `#171210` / `#fdba74` | `0.75rem` |
| `dusk` | Botanical Dusk | `#7e22ce` / `#6b21a8` | `#130c1c` / `#d8b4fe` | `0.75rem` |
| `mono` | Minimal Mono | `#18181b` / `#18181b` | `#09090b` / `#f4f4f5` | `0.5rem` |
| `modern-gallery` | Modern Gallery | `#1d4ed8` / `#1e40af` | `#09090b` / `#93c5fd` | `0.25rem` |
| `ember-hearth` | Fire | `#b91c1c` / `#991b1b` | `#140b0a` / `#fdba74` | `0.625rem` |

### Core Token Roles
- **Brand Splash Tokens:** `--clp-primary`, `--clp-accent`, `--clp-splash` (logo, sheen overlays, active visual accents).
- **Accessible Text Accent:** `--clp-text-accent` — **MUST** be used for all interactive text links, eyebrows, active tabs, and themed text accents (verified 6.25:1–18.10:1 WCAG AA/AAA contrast on both light paper tints and dark surfaces).
- **Surface Hierarchy:** `--bg-canvas` (`var(--clp-surface)`) → `--bg-surface` → `--bg-elevated` → `--bg-subtle`, plus `--stage-bg` for dark full-bleed exhibition frames.
- **Ink Hierarchy:** `--text-primary` (`var(--clp-ink)`), `--text-secondary`, `--text-muted` (`var(--clp-muted)`).
- **Semantic Status:** `--status-success`, `--status-warning`, `--status-danger`, `--status-danger-contrast`.

---

## 3. Typography & Copy Hierarchy (`src/index.css` & `index.html`)

Three Google Fonts families are loaded in `index.html`:

| Family | CSS Token | Semantic Classes | Strict Usage Scope |
| :--- | :--- | :--- | :--- |
| **Fraunces** (`SOFT 50, WONK 0`) | `--clp-font-serif` | `.clp-display`, `.clp-lead`, `.clp-quote` | **Reserved exclusively** for Home brand hero (`h1`), Home editorial tagline/lead, Artwork Detail titles, and Poetry stanzas/quotes. |
| **Plus Jakarta Sans** | `--clp-font-sans` | `.clp-h2`, `.clp-h3`, `.clp-body`, `.clp-muted`, `.clp-link` | Structural headings, **all Domain / Category / Collaborate landing titles & descriptions**, body copy (`max-width: 65ch`, `line-height: 1.65`), cards, forms, and buttons. |
| **JetBrains Mono** | `--clp-font-mono` | `.clp-eyebrow`, `.clp-mono` | Uppercase tracked eyebrows (`0.75rem`, `0.08em`), dimensions, timestamps, media specs, tabular counters, and code/frontmatter badges. |

### Typography Rules
- **Home Section Titles:** Section titles on Home follow the selected theme's accessible primary accent (`--clp-text-accent`).
- **Interactive Text Utility:** `.clp-interactive-text` transitions from `--clp-muted` to `--clp-text-accent` on hover, focus-visible, `aria-current="page"`, and `aria-selected="true"`.
- **Optical Dark Mode Tuning:** `.dark body` / `.dark .clp-body` apply `letter-spacing: 0.005em` and maintain readable font weights without halation.
- **Focus Ring:** Global `:focus-visible` renders `2px solid var(--clp-text-accent)` with `2px` offset.

---

## 4. Horizontal Overlay Bar & Card Surface Rules

These rules govern `.theme-section-overlay` across `HomePortalFlow.tsx`, `DomainAndCategoryView.tsx`, and `TransparentOverlayCard.tsx`:

1. **Detached Neutral Frosted Glass Surface:**
   - **Light Mode:** `--overlay-bar-bg: rgba(252, 252, 254, 0.42)`, hover `0.56`.
   - **Dark Mode:** `--overlay-bar-bg: rgba(15, 17, 20, 0.36)`, hover `0.5`.
   - **Blur:** `backdrop-filter: blur(10px) saturate(115%)`.
   - **Rule:** Never tint the overlay bar background with the selected theme's color hue.
2. **Zero Text Shadow:** Remove/forbid `text-shadow` on all titles and overlays across every page.
3. **Neutral Card/Overlay Titles:** Titles always bind to `--overlay-text` (`#0f172a` Light / `#f8fafc` Dark), detached from theme hue.
4. **Theme-Bound Overlay Icons:** All overlay bar icons across every page bind to `--overlay-icon-bg` and `--overlay-icon-color` (`var(--clp-text-accent)`).
5. **Contextual Byline & Description Theme Binding:**
   - **Domain, Category & Collaborate Pages (all non-Home pages):** Small eyebrow/byline positioned above the title binds to `--overlay-eyebrow` (`var(--clp-text-accent)`), and card overlay descriptions bind to `--overlay-description-themed`.
   - **Home Page:** Card descriptions remain neutral (`--overlay-text-muted`).

---

## 5. Image Live Motion Specification (`src/components/ClpMotionImage.tsx`)

All `<img>` rendering MUST go through `<ClpMotionImage />` inside `overflow-hidden` containers animating **GPU-composited properties only** (`transform`, `opacity`, `filter`) to guarantee zero Cumulative Layout Shift (CLS).

| Variant (`motion`) | Behavior | Timing & Curve | Required Context |
| :--- | :--- | :--- | :--- |
| `ambient` | Continuous `1.0 → 1.06` breathing zoom + subtle `translate3d(-1.2%, -0.8%, 0)` drift | `22s` (`--clp-ease-breath`) | Hero banners, full-bleed Domain/Category/Home backdrop covers |
| `reveal` | `IntersectionObserver` scroll entrance: `translateY(16px)` + `scale(1.04)` + `blur(6px)` → sharp | `850ms` (`--clp-ease-organic`) | Editorial storytelling, artwork detail stage, storybook plates |
| `interactive` | Damped `scale(1.045)` hover zoom + `--clp-splash` 22% diagonal light sheen (`.clp-img-sheen`) | `600ms` (`--clp-ease-organic`) | Portfolio cards, domain/category tiles, gallery grids |
| `static` | Progressive opacity fade on load only | `500ms ease` | Avatars, studio queue thumbnails, Drive picker tiles |

### Reduced Motion Safeguard (Mandatory)
Both `@media (prefers-reduced-motion: reduce)` and user-toggled `.reduced-motion` class:
- Disable `.clp-img-ambient` animation and transform completely.
- Replace `.clp-img-reveal` transform/blur with a gentle `250ms ease` opacity fade.
- Disable `.clp-img-interactive` hover scaling.

---

## 6. Digital Rights Protection (`src/components/ProtectedMediaFrame.tsx`)
- Applies `.drm-protected-frame` (`user-select: none`, `pointer-events: none`, `-webkit-user-drag: none`), suppresses right-click context menu on protected artwork frames, and renders a subtle non-intrusive studio watermark overlay (`studioSettings.watermarkLabel`) whenever `item.watermarkEnabled` is `true`.
