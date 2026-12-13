import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_PACKS } from '../data/themes';
import { FIELD_LIMITS } from '../types/media';

const ROOT = path.resolve(__dirname, '../..');
const SRC_DIR = path.join(ROOT, 'src');

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test') continue;
      results.push(...collectTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Regression — CLP Design System & Architecture Invariants', () => {
  const cssContent = fs.readFileSync(path.join(SRC_DIR, 'index.css'), 'utf8');
  const sourceFiles = collectTsFiles(SRC_DIR);

  it('defines all 7 canonical theme packs with Light and Dark --clp-text-accent tokens', () => {
    const expectedIds = [
      'ocean',
      'forest',
      'terracotta',
      'dusk',
      'mono',
      'modern-gallery',
      'ember-hearth',
    ];
    expect(THEME_PACKS.map((p) => p.id)).toEqual(expectedIds);

    for (const id of expectedIds) {
      expect(cssContent).toContain(`[data-theme="${id}"]`);
      expect(cssContent).toContain(`.dark[data-theme="${id}"]`);
    }
    expect(cssContent).toContain('@custom-variant dark');
  });

  it('preserves Image Live Motion keyframes, classes, and prefers-reduced-motion safeguards', () => {
    expect(cssContent).toContain('--clp-ease-organic:');
    expect(cssContent).toContain('--clp-ease-breath:');
    expect(cssContent).toContain('@keyframes clp-ambient-drift');
    expect(cssContent).toContain('.clp-img-ambient');
    expect(cssContent).toContain('.clp-img-reveal');
    expect(cssContent).toContain('.clp-img-interactive');
    expect(cssContent).toContain('.clp-img-sheen');
    expect(cssContent).toContain('@media (prefers-reduced-motion: reduce)');
    expect(cssContent).toContain('.reduced-motion .clp-img-ambient');
  });

  it('keeps horizontal overlay bar and its text detached from theme hue while keeping icons theme-synced and removing title text-shadow', () => {
    expect(cssContent).toContain('.theme-section-overlay');
    expect(cssContent).toContain('--overlay-bar-bg: rgba(252, 252, 254');
    expect(cssContent).toContain('--overlay-bar-bg: rgba(15, 17, 20');
    expect(cssContent).toContain('--overlay-icon-color: var(--clp-text-accent)');
    expect(cssContent).not.toMatch(/--overlay-eyebrow\s*:\s*[^;]*(--clp-text-accent|--accent)/);
    expect(cssContent).not.toMatch(
      /--overlay-description-themed\s*:\s*[^;]*(--clp-text-accent|--accent)/
    );
    expect(cssContent).not.toMatch(/--overlay-text(?:-muted)?\s*:\s*[^;]*(--clp-text-accent|--accent)/);
    expect(cssContent).toContain('.clp-overlay-eyebrow');
    expect(cssContent).toContain('.clp-overlay-title-domain');
    expect(cssContent).toContain('.clp-overlay-title-category');
    expect(cssContent).toContain('.clp-overlay-desc');
    expect(cssContent).not.toMatch(/text-shadow\s*:/i);

    for (const file of sourceFiles) {
      const code = fs.readFileSync(file, 'utf8');
      expect(code, `Unexpected textShadow in ${path.relative(ROOT, file)}`).not.toMatch(
        /textShadow\s*:/
      );
    }
  });

  it('routes every <img> tag through ClpMotionImage.tsx', () => {
    for (const file of sourceFiles) {
      if (file.endsWith('ClpMotionImage.tsx')) continue;
      const code = fs.readFileSync(file, 'utf8');
      expect(code, `Raw <img> found in ${path.relative(ROOT, file)}`).not.toMatch(/<img[\s>]/);
    }
  });

  it('forbids blocking browser dialogs (window.alert/confirm/open) and token persistence in localStorage', () => {
    for (const file of sourceFiles) {
      const code = fs.readFileSync(file, 'utf8');
      expect(code, `Blocking dialog in ${path.relative(ROOT, file)}`).not.toMatch(
        /window\.(alert|confirm|open)\s*\(/
      );
    }

    const firebaseCode = fs.readFileSync(path.join(SRC_DIR, 'lib/firebase.ts'), 'utf8');
    expect(firebaseCode).not.toMatch(/\blocalStorage\s*\./);
    expect(firebaseCode).not.toMatch(/\bsessionStorage\s*\./);
  });

  it('keeps FIELD_LIMITS synchronized with firebase-blueprint.json and preserves protected files', () => {
    const blueprint = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8')
    );
    const mediaProps = blueprint.entities.MediaItem.properties;
    expect(mediaProps.title.maxLength).toBe(FIELD_LIMITS.titleMax);
    expect(mediaProps.altText.minLength).toBe(FIELD_LIMITS.altTextMin);
    expect(mediaProps.altText.maxLength).toBe(FIELD_LIMITS.altTextMax);
    expect(mediaProps.poemBody.maxLength).toBe(FIELD_LIMITS.poemBodyMax);
    expect(mediaProps.rightsNotice.maxLength).toBe(FIELD_LIMITS.rightsNoticeMax);

    const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
    expect(metadata.name).toBe('Atelier Folio');
    expect(fs.existsSync(path.join(SRC_DIR, 'components/ClpLogo.tsx'))).toBe(true);
  });
});
