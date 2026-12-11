import type { MediaCollection, MediaItem, StudioSettings } from '../types/media';

export const GENERATED_ASSETS = {
  heroMural: '/src/assets/images/hero_atelier_mural_1796822626502.jpg',
  terracottaMonolith: '/src/assets/images/artwork_terracotta_monolith_1796822625332.jpg',
  storybookRiver: '/src/assets/images/storybook_lantern_river_1796822626533.jpg',
  audioRain: '/src/assets/images/audio_rain_nocturne_1796822627898.jpg',
  videoStudio: '/src/assets/images/video_studio_reel_1796822628597.jpg',
} as const;

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  studioName: 'CLP Design Labs',
  artistName: 'Elena Vermeer-Sen',
  artistTagline:
    'Visual monographs, illustrated story books, spoken poetry, and studio films unfolding inside one quiet sanctuary.',
  watermarkLabel: '© CLP Design Labs · Protected Original',
  defaultThemeId: 'ocean',
  updatedBy: 'curator',
};

export const STARTER_COLLECTIONS: MediaCollection[] = [
  {
    id: 'col-twilight-monographs',
    title: 'Twilight Monographs',
    description: 'Gouache, iron-gall ink, and architectural studies painted between dusk and lantern light.',
    coverUrl: GENERATED_ASSETS.heroMural,
    sourceType: 'manual',
    visibility: 'public',
    authorId: 'seed-curator',
  },
  {
    id: 'col-paper-vessels',
    title: 'Paper Vessels & Nocturnes',
    description: 'Illustrated literary story books and intimate spoken-word recordings from rainy evenings.',
    coverUrl: GENERATED_ASSETS.storybookRiver,
    sourceType: 'manual',
    visibility: 'public',
    authorId: 'seed-curator',
  },
  {
    id: 'col-atelier-sessions',
    title: 'Atelier Process & Live Streams',
    description: 'Short documentary reels and live ink-and-poetry studio sessions.',
    coverUrl: GENERATED_ASSETS.videoStudio,
    sourceType: 'manual',
    visibility: 'public',
    authorId: 'seed-curator',
  },
];

export const STARTER_MEDIA_ITEMS: MediaItem[] = [
  {
    id: 'seed-courtyard-lantern',
    title: 'Courtyard of the Seventh Lantern',
    mediaType: 'image',
    mediaUrl: GENERATED_ASSETS.heroMural,
    thumbnailUrl: GENERATED_ASSETS.heroMural,
    embedProvider: 'direct',
    altText:
      'Gouache and ink illustration of a twilight Mediterranean courtyard with limestone colonnades, an olive tree, and a single warm hanging amber lantern under a crescent moon.',
    collectionId: 'col-twilight-monographs',
    poemTitle: 'Where Limestone Keeps the Day',
    poemBody: `After the sun folds its linen into the sea,
the limestone still remembers every hand
that rested on the arch.

One amber lantern breathes beneath the stone,
not to banish the blue dark,
but to show the olive leaves where to gather.

Stay a moment on the cool steps—
some hours are drawn in pigment,
others only in the quiet between brushstrokes.`,
    artistNotes:
      'Painted on 300gsm cold-press cotton rag using raw umber, burnt sienna, and indigo wash over waterproof fountain pen ink.',
    mediumLabel: 'Gouache & Ink on Cotton Paper',
    dimensionsOrDuration: '56 × 38 cm',
    yearCreated: '2026',
    tags: ['original-creation', 'gouache', 'architecture', 'twilight', 'poetry'],
    rightsNotice: '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'Elena Vermeer-Sen',
    isSeedPreview: true,
  },
  {
    id: 'seed-terracotta-arch-study',
    title: 'Study IV: Coastal Terracotta Monolith',
    mediaType: 'image',
    mediaUrl: GENERATED_ASSETS.terracottaMonolith,
    thumbnailUrl: GENERATED_ASSETS.terracottaMonolith,
    embedProvider: 'direct',
    altText:
      'Minimalist terracotta watercolor and fine black ink illustration of a weathered coastal stone arch framed by delicate wild grasses and pale mist on deckle-edge paper.',
    collectionId: 'col-twilight-monographs',
    poemTitle: 'Grammar of Weather',
    poemBody: `Wind edits stone more patiently than any pen.
It takes ten thousand tides to leave an opening
wide enough for the sea-fog to pass without knocking.

Around the red clay ribs, wild fennel writes
in hairlines of black ink—
fragile, upright, unafraid of salt.`,
    artistNotes:
      'Invited coastal print exchange created in dialogue with Lisbon botanical illustrator Mateo Alvarez for the Mediterranean Earth Monograph.',
    mediumLabel: 'Earth Pigment & Dip Pen on Rag Paper',
    dimensionsOrDuration: '42 × 59.4 cm',
    yearCreated: '2026',
    tags: ['external-artist', 'minimalism', 'terracotta', 'botanical', 'print'],
    rightsNotice: '© Mateo Alvarez for CLP Design Labs · Exhibition Print Rights',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-guest-mateo',
    authorName: 'Mateo Alvarez (Guest Artist)',
    isSeedPreview: true,
  },
  {
    id: 'seed-window-etching-plate',
    title: 'North Mullion After Rain — Graphite Study',
    mediaType: 'image',
    mediaUrl: GENERATED_ASSETS.audioRain,
    thumbnailUrl: GENERATED_ASSETS.audioRain,
    embedProvider: 'direct',
    altText:
      'Fine graphite and muted bronze wash study of rain trickling across an arched studio window overlooking misty dusk rooftops.',
    collectionId: 'col-twilight-monographs',
    poemTitle: 'Silverpoint Weather',
    poemBody: `Every mullion divides the storm into six quiet stanzas.
Beside the candle, graphite softens into rain-smoke
until the roofs outside belong to the sketchbook too.`,
    artistNotes:
      'Original fine-art etching plate drawn during a November downpour using 4B charcoal pencil and diluted raw umber wash.',
    mediumLabel: 'Charcoal Etching & Bronze Wash',
    dimensionsOrDuration: '32 × 32 cm',
    yearCreated: '2026',
    tags: ['original-creation', 'etching', 'charcoal', 'nocturne'],
    rightsNotice: '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'Elena Vermeer-Sen',
    isSeedPreview: true,
  },
  {
    id: 'seed-paper-boat-storybook',
    title: 'The Boat That Carried an Ember',
    mediaType: 'storybook',
    mediaUrl: GENERATED_ASSETS.storybookRiver,
    thumbnailUrl: GENERATED_ASSETS.storybookRiver,
    embedProvider: 'direct',
    altText:
      'Ink and translucent watercolor storybook illustration of an ivory folded paper boat holding a small glowing ember drifting down a willow-lined dusk river.',
    collectionId: 'col-paper-vessels',
    poemTitle: 'Prologue: Notes for a River Crossing',
    poemBody: `Fold a letter you never meant to mail
into a keel sharp enough to part the reeds.

Set one small warmth inside the hull—
not a bonfire, never a boast—
just enough glow for the willows to bow as you pass.`,
    artistNotes:
      'A three-plate illustrated poetic storybook conceived as a pocket monograph. Navigate pages with arrow keys or swipe left and right on touch screens.',
    storybookPages: [
      {
        pageNumber: 1,
        imageUrl: GENERATED_ASSETS.storybookRiver,
        caption: 'Plate I — Departure under the crescent willow',
        stanza: `At dusk we folded yesterday's drafts into a vessel,\nset an amber spark where the margin used to be,\nand trusted the slow current to remember the shore.`,
      },
      {
        pageNumber: 2,
        imageUrl: GENERATED_ASSETS.heroMural,
        caption: 'Plate II — Passing the silent limestone arches',
        stanza: `Along the stone colonnade, a single lantern answered back—\ntwo small fires trading rumors across the dark water,\nwhile the olive branches kept their silver counsel.`,
      },
      {
        pageNumber: 3,
        imageUrl: GENERATED_ASSETS.terracottaMonolith,
        caption: 'Plate III — Dawn mist at the red stone gate',
        stanza: `By morning the ember had turned to ochre dust,\nyet the arch stood warm against the coastal fog,\nstill holding the shape of everything that floated through.`,
      },
    ],
    mediumLabel: 'Illustrated Poetic Story Book (3 Plates)',
    dimensionsOrDuration: '3 Plates · 4 min read',
    yearCreated: '2026',
    tags: ['original-creation', 'storybook', 'watercolor', 'river', 'illustrated-verse'],
    rightsNotice: '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'Elena Vermeer-Sen',
    isSeedPreview: true,
  },
  {
    id: 'seed-guest-courtyard-fable',
    title: 'Letters from the Salt Arch — Collaborative Folio',
    mediaType: 'storybook',
    mediaUrl: GENERATED_ASSETS.heroMural,
    thumbnailUrl: GENERATED_ASSETS.heroMural,
    embedProvider: 'direct',
    altText:
      'Two-plate collaborative storybook pairing limestone courtyard architecture with coastal botanical rock arches.',
    collectionId: 'col-paper-vessels',
    poemTitle: 'Postscripts Between Two Coasts',
    poemBody: `You sent a stone arch cut from red sea-cliff;
I answered with a lantern hung beneath cool limestone.
Between our tables, the tide keeps editing the margins.`,
    artistNotes:
      'A guest-artist correspondence storybook co-authored with poet-illustrator Sora Takahashi.',
    storybookPages: [
      {
        pageNumber: 1,
        imageUrl: GENERATED_ASSETS.heroMural,
        caption: 'Plate I — Evening Courtyard Correspondence',
        stanza: `Under the seventh arch, ink dries slower than salt.\nWe wrote our letters along the shadow of the olive leaves.`,
      },
      {
        pageNumber: 2,
        imageUrl: GENERATED_ASSETS.terracottaMonolith,
        caption: 'Plate II — Reply from the Mist Coast',
        stanza: `Across the water, red clay answered in silence—\na doorway weathered solely for morning fog and wild grass.`,
      },
    ],
    mediumLabel: 'Collaborative Story Book (2 Plates)',
    dimensionsOrDuration: '2 Plates · 3 min read',
    yearCreated: '2026',
    tags: ['external-artist', 'storybook', 'correspondence', 'illustrated-verse'],
    rightsNotice: '© Sora Takahashi & CLP Design Labs · Licensed Exhibition Edition',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-guest-sora',
    authorName: 'Sora Takahashi (Guest Artist)',
    isSeedPreview: true,
  },
  {
    id: 'seed-rain-window-audio',
    title: 'Nocturne for an Arched Window',
    mediaType: 'audio',
    mediaUrl: 'studio-soundscape://rain-nocturne',
    thumbnailUrl: GENERATED_ASSETS.audioRain,
    embedProvider: 'direct',
    altText:
      'Charcoal etching and warm bronze wash illustration of rain droplets streaming down an arched studio window with a lit candle, inkwell, and sketchbook on the sill.',
    collectionId: 'col-paper-vessels',
    poemTitle: 'Rain Against the Mullions',
    poemBody: `Listen: the sky is sketching in silverpoint
across the tall glass of the north room.

A candle steadies the smell of wet cedar and iron ink.
Every rooftop beyond the sill softens into charcoal,
and the unfinished page beside my teacup
stops asking to be hurried.

Let the rain keep time tonight—
we will draw the morning when it dries.`,
    artistNotes:
      'Intimate late-evening acoustic soundscape pairing soft harmonic resonance with the accompanying verse. External MP3, WAV, or Google Drive audio files play natively inside the same docked audio controller.',
    mediumLabel: 'Ambient Soundscape & Poetic Score',
    dimensionsOrDuration: '02:40',
    yearCreated: '2026',
    tags: ['original-creation', 'audio', 'nocturne', 'spoken-poetry', 'rain'],
    rightsNotice: '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'Elena Vermeer-Sen',
    isSeedPreview: true,
  },
  {
    id: 'seed-river-voice-audio',
    title: 'Willow Current — Spoken Verse Reading',
    mediaType: 'audio',
    mediaUrl: 'studio-soundscape://willow-reading',
    thumbnailUrl: GENERATED_ASSETS.storybookRiver,
    embedProvider: 'direct',
    altText:
      'Moonlit river illustration accompanying a guest spoken-word poetry reading and ambient acoustic accompaniment.',
    collectionId: 'col-paper-vessels',
    poemTitle: 'For Paper Boats at Dusk',
    poemBody: `Speak softly near water; it carries every syllable
farther than the lantern reaches.
Even folded paper remembers the tree it once was.`,
    artistNotes:
      'Guest vocal & ambient composition recorded by collaborator Clara Lindqvist for the Paper Vessels anthology.',
    mediumLabel: 'Guest Spoken Poetry & Field Recording',
    dimensionsOrDuration: '02:40',
    yearCreated: '2026',
    tags: ['external-artist', 'audio', 'spoken-poetry', 'river'],
    rightsNotice: '© Clara Lindqvist for CLP Design Labs · Audio Exhibition Rights',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-guest-clara',
    authorName: 'Clara Lindqvist (Guest Artist)',
    isSeedPreview: true,
  },
  {
    id: 'seed-atelier-film-reel',
    title: 'Afternoon Pigment & Pen — Studio Monograph Reel',
    mediaType: 'video',
    mediaUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    thumbnailUrl: GENERATED_ASSETS.videoStudio,
    embedProvider: 'youtube',
    altText:
      'Sunlit illustrator studio desk with brass fountain pens, ceramic pigment bowls in ochre, ultramarine, and vermilion, and an open linen watercolor sketchbook.',
    collectionId: 'col-atelier-sessions',
    poemTitle: 'Inventory of a Four O’Clock Desk',
    poemBody: `Four clay saucers hold the afternoon:
crushed lapis, ochre dust, burnt earth, and vermilion.

A brass nib scratches its quiet bargain with rag paper
while ivy leans across the casement light—
this is how a room becomes an archive.`,
    artistNotes:
      'Demonstrates seamless external structured video playback (YouTube privacy-enhanced embed, Vimeo, Google Drive video, or direct MP4/WebM streams) paired with expandable poetic liner notes.',
    mediumLabel: 'External Video Embed · 4K Studio Reel',
    dimensionsOrDuration: '09:56',
    yearCreated: '2026',
    tags: ['original-creation', 'video', 'process', 'pigments', 'sketchbook'],
    rightsNotice: '© CLP Design Labs · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'Elena Vermeer-Sen',
    isSeedPreview: true,
  },
  {
    id: 'seed-live-ink-salon',
    title: 'Sunday Live Ink & Verse Salon',
    mediaType: 'livestream',
    mediaUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    thumbnailUrl: GENERATED_ASSETS.videoStudio,
    embedProvider: 'youtube',
    altText:
      'Live artist studio table prepared for an interactive ink illustration and poetry reading broadcast.',
    collectionId: 'col-atelier-sessions',
    poemTitle: 'Salon Notes & Reader Prompts',
    poemBody: `Each Sunday evening we open the drafting desk live:
thirty minutes of uninterrupted wash and line work,
followed by readings from collaborator submissions
approved in the studio queue.`,
    artistNotes:
      'Supports live HLS streams, YouTube Live, Vimeo Live, and external broadcast embeds with real-time live state indicators and synchronized reading notes.',
    mediumLabel: 'Live Broadcast · Interactive Studio Desk',
    dimensionsOrDuration: 'Live Session',
    yearCreated: '2026',
    tags: ['external-artist', 'livestream', 'salon', 'illustration', 'live-reading'],
    rightsNotice: '© CLP Design Labs · Live Broadcast Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: true,
    status: 'approved',
    authorId: 'seed-curator',
    authorName: 'CLP Design Labs & Guest Poets',
    isSeedPreview: true,
  },
];
