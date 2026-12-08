import { describe, expect, it } from 'vitest';
import { CLASS_PREVIEWS, CLASSES } from '../src/classes/classData';
import { RARITIES } from '../src/equipment/rarities';
import { computeViewport } from '../src/rendering/Renderer';
import { hasGlyph, measureText } from '../src/rendering/pixelFont';
import { allCharacterGrids, CHARACTER_FRAME, CHARACTER_PALETTE, missingArt } from '../src/rendering/sprites';

describe('Pixel font', () => {
  it('measures glyph widths plus 1px spacing', () => {
    expect(measureText('A')).toBe(3);
    expect(measureText('AB')).toBe(7);
    expect(measureText('M')).toBe(5);
    expect(measureText('')).toBe(0);
    expect(measureText('AB', 2)).toBe(14);
  });

  it('treats Portuguese accents as marks that do not change width', () => {
    expect(measureText('NÍVEL')).toBe(measureText('NIVEL'));
    expect(measureText('ação')).toBe(measureText('ACAO'));
  });

  it('covers every character used by the HUD', () => {
    const used = 'GUERREIRO SLIME VERDE NV ANDAR CONCLUÍDO DERROTADO VOLTANDO AO INÍCIO DO CRÍTICO! ESQUIVA +12 XP 0123456789/ 1× 2× 4×';
    for (const ch of used.normalize('NFD').replace(/[̀-ͯ]/g, '')) expect(hasGlyph(ch), ch).toBe(true);
  });
});

describe('Responsive viewport', () => {
  it('uses integer pixel scales of at least 2', () => {
    for (const w of [320, 375, 768, 1280, 1920, 2560]) {
      const { scale, width } = computeViewport(w);
      expect(Number.isInteger(scale)).toBe(true);
      expect(scale).toBeGreaterThanOrEqual(2);
      expect(width).toBeGreaterThanOrEqual(180);
      expect(width).toBeLessThanOrEqual(720);
    }
  });

  it('prefers crisp integer art scales (k = scale·dpr/4) for the 360 px parallax', () => {
    expect(computeViewport(1280, 1).artScale).toBe(1);
    expect(computeViewport(1920, 1).artScale).toBe(1);
    expect(computeViewport(1280, 2).artScale).toBe(1);
    expect(computeViewport(768, 2).artScale).toBe(1);
    for (const dpr of [1, 1.5, 2, 3]) {
      for (const w of [375, 768, 1280, 1920, 2560]) {
        const v = computeViewport(w, dpr);
        expect(v.artScale).toBeCloseTo((v.scale * dpr) / 4);
      }
    }
  });

  it('respects the available height (short landscape phones)', () => {
    expect(computeViewport(750, 3, 220).scale).toBe(2);
    expect(computeViewport(1280, 1, 400).scale).toBe(4);
    expect(computeViewport(1280, 1, 300).scale).toBe(3);
  });

  it('fits the strip inside the container on common widths', () => {
    for (const w of [375, 768, 1280, 1920]) for (const dpr of [1, 2, 3]) {
      const { scale, width } = computeViewport(w, dpr);
      expect(width * scale).toBeLessThanOrEqual(w);
    }
  });
});

describe('Layered character art', () => {
  it('references only existing art', () => {
    for (const cls of Object.values(CLASSES)) expect(missingArt(cls.appearance)).toEqual([]);
    for (const preview of CLASS_PREVIEWS) expect(missingArt(preview.appearance)).toEqual([]);
  });

  it('keeps every layer inside the shared frame and palette', () => {
    for (const { id, rows } of allCharacterGrids()) {
      expect(rows.length, id).toBeLessThanOrEqual(CHARACTER_FRAME.height);
      for (const row of rows) {
        expect(row.length, id).toBeLessThanOrEqual(CHARACTER_FRAME.width);
        for (const ch of row) if (ch !== '.') expect(CHARACTER_PALETTE[ch], `${id}:${ch}`).toBeDefined();
      }
    }
  });
});

describe('Rarities', () => {
  it('has 7 ordered tiers whose drop chances total 100%', () => {
    expect(RARITIES.map((r) => r.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(RARITIES.reduce((s, r) => s + r.dropChance, 0)).toBeCloseTo(1, 10);
  });
});
