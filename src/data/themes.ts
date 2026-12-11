import type { ThemeId } from '../types/media';

export interface ThemePackDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  typographyNote: string;
  radiusNote: string;
  /** Live logo splash preview tokens (--clp-primary, --clp-accent, --clp-splash) */
  lightSwatches: [string, string, string];
  darkSwatches: [string, string, string];
}

export const THEME_PACKS: ThemePackDefinition[] = [
  {
    id: 'ocean',
    name: 'Ocean & Sky',
    subtitle: 'Clear cerulean, sea-glass teal, and luminous coastal sky',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Smooth shoreline curves (14px)',
    lightSwatches: ['#0ea5e9', '#14b8a6', '#38bdf8'],
    darkSwatches: ['#0ea5e9', '#14b8a6', '#38bdf8'],
  },
  {
    id: 'forest',
    name: 'Forest Craft',
    subtitle: 'Moss parchment, deep pine ink, and fresh botanical lime',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Soft tactile sketchbook edges (16px)',
    lightSwatches: ['#15803d', '#65a30d', '#84cc16'],
    darkSwatches: ['#15803d', '#65a30d', '#84cc16'],
  },
  {
    id: 'terracotta',
    name: 'Terracotta Clay',
    subtitle: 'Archival cotton paper, kiln ochre, and warm terracotta',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Gentle book-margin framing (12px)',
    lightSwatches: ['#c2410c', '#d97706', '#fb923c'],
    darkSwatches: ['#c2410c', '#d97706', '#fb923c'],
  },
  {
    id: 'dusk',
    name: 'Botanical Dusk',
    subtitle: 'Twilight amethyst, pressed rose, and soft lavender ink',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Balanced evening folio framing (12px)',
    lightSwatches: ['#7e22ce', '#db2777', '#c084fc'],
    darkSwatches: ['#7e22ce', '#db2777', '#c084fc'],
  },
  {
    id: 'mono',
    name: 'Minimal Mono',
    subtitle: 'Pure monochrome grayscale with inverted obsidian contrast',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Monograph print framing (8px)',
    lightSwatches: ['#18181b', '#52525b', '#a1a1aa'],
    darkSwatches: ['#f4f4f5', '#a1a1aa', '#71717a'],
  },
  {
    id: 'modern-gallery',
    name: 'Modern Gallery',
    subtitle: 'Crisp pure-white exhibition walls and architectural cobalt',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Crisp rectilinear frames (4px)',
    lightSwatches: ['#1d4ed8', '#2563eb', '#0284c7'],
    darkSwatches: ['#60a5fa', '#3b82f6', '#38bdf8'],
  },
  {
    id: 'ember-hearth',
    name: 'Fire',
    subtitle: 'Kiln-warmed linen, charred oak, and luminous ember',
    typographyNote: 'Fraunces (SOFT 50) · Plus Jakarta Sans · JetBrains Mono',
    radiusNote: 'Sculpted kiln framing (10px)',
    lightSwatches: ['#b91c1c', '#dc2626', '#ea580c'],
    darkSwatches: ['#fb923c', '#f97316', '#facc15'],
  },
];
