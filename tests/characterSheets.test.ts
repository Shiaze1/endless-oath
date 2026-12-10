import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHARACTER_ANIMATIONS, type CharacterSheetDef } from '../src/characters/sheets/CharacterSheetTypes';
import { CHARACTER_SHEETS } from '../src/characters/sheets/characterSheets.config';
import { CharacterSheetLibrary } from '../src/characters/sheets/CharacterSheetLibrary';
import {
  animationDuration,
  frameTime,
  resolveAnimation,
  sampleFrame,
  STANDARD_SHEET,
  standardAnimations,
  validateSheet,
} from '../src/characters/sheets/sheetLayout';

function pngSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

const base: CharacterSheetDef = {
  id: 'test',
  label: 'Teste',
  kind: 'hero',
  target: 'warrior',
  status: 'planned',
  file: null,
  sha256: null,
  ...STANDARD_SHEET,
  facing: 'right',
  animations: standardAnimations({ idle: 4, walk: 6, attack: 5, hurt: 2, death: 6 }),
};

describe('Character boards — configuration', () => {
  it('every configured board is valid and ids are unique', () => {
    for (const def of CHARACTER_SHEETS) expect(validateSheet(def), def.id).toEqual([]);
    expect(new Set(CHARACTER_SHEETS.map((d) => d.id)).size).toBe(CHARACTER_SHEETS.length);
  });

  it('loads only approved boards by default (V1.8: Dárion and Nyra; the Slime stays procedural)', () => {
    const lib = new CharacterSheetLibrary('/', false);
    for (const def of lib.active()) expect(def.status).toBe('approved');
    expect(lib.active().map((d) => d.id)).toEqual(['hero.warrior', 'hero.archer.ceifadora']);
  });

  it('previews Nyra on the current hero only when asked', () => {
    const plain = new CharacterSheetLibrary('/', false);
    expect(plain.preview).toBeNull();

    const preview = new CharacterSheetLibrary('/', false, CHARACTER_SHEETS, 'nyra');
    expect(preview.preview?.id).toBe('hero.archer.ceifadora');
    expect(preview.active().map((d) => d.id)).toEqual(['hero.warrior', 'hero.archer.ceifadora']);
    expect(preview.errors).toEqual([]);

    const unknown = new CharacterSheetLibrary('/', false, CHARACTER_SHEETS, 'ninguem');
    expect(unknown.preview).toBeNull();
    expect(unknown.errors.join()).toMatch(/ninguem/);
    // a board without a file (still planned) cannot be previewed
    expect(new CharacterSheetLibrary('/', false, CHARACTER_SHEETS, 'hero.assassin').preview).toBeNull();
  });

  it('Dárion HD board matches the delivered manifest exactly', () => {
    const manifest = JSON.parse(readFileSync(resolve('art/darion_hd/darion.manifest.json'), 'utf8')) as CharacterSheetDef;
    const def = CHARACTER_SHEETS.find((d) => d.id === 'hero.warrior')!;
    for (const k of ['target', 'status', 'file', 'sha256', 'frameWidth', 'frameHeight', 'columns', 'rows', 'pivot', 'facing', 'bodyHeight', 'animations'] as const) {
      expect(def[k], k).toEqual(manifest[k]);
    }
    // Approved in V1.8: always loaded for the warrior (the old procedural knight no longer shows).
    expect(def.status).toBe('approved');
    expect(new CharacterSheetLibrary('/', false, CHARACTER_SHEETS, 'darion').preview?.id).toBe('hero.warrior');
  });

  it('Selene HD board (V1.9) matches the delivered manifest and stays a candidate', () => {
    const manifest = JSON.parse(readFileSync(resolve('art-source/selene-v1.9/integracao/selene.manifest.json'), 'utf8')) as CharacterSheetDef;
    const def = CHARACTER_SHEETS.find((d) => d.id === 'hero.mage')!;
    for (const k of ['target', 'status', 'file', 'sha256', 'frameWidth', 'frameHeight', 'columns', 'rows', 'pivot', 'facing', 'bodyHeight', 'animations'] as const) {
      expect(def[k], k).toEqual(manifest[k]);
    }
    expect(def.status).toBe('candidate');
    // not loaded by default; reachable with ?hero=selene or ?sheets=candidate
    expect(new CharacterSheetLibrary('/', false).active().map((d) => d.id)).not.toContain('hero.mage');
    expect(new CharacterSheetLibrary('/', false, CHARACTER_SHEETS, 'selene').preview?.id).toBe('hero.mage');
    expect(new CharacterSheetLibrary('/', true).active().map((d) => d.id)).toContain('hero.mage');
  });

  it('Nyra board has the core animations and the approved body scale', () => {
    const nyra = CHARACTER_SHEETS.find((d) => d.alias === 'nyra')!;
    for (const a of ['idle', 'walk', 'attack', 'dodge', 'hurt', 'death'] as const) expect(nyra.animations[a], a).toBeDefined();
    expect(nyra.bodyHeight).toBe(144);
    expect(nyra.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('delivered boards match their declared size and SHA-256', () => {
    for (const def of CHARACTER_SHEETS.filter((d) => d.file)) {
      const path = resolve('public', def.file!);
      expect(existsSync(path), `${def.id}: ${def.file}`).toBe(true);
      expect(validateSheet(def, pngSize(path)), def.id).toEqual([]);
      if (def.sha256) expect(createHash('sha256').update(readFileSync(path)).digest('hex'), def.id).toBe(def.sha256);
    }
  });

  it('the artist template matches the standard layout', () => {
    expect(pngSize(resolve('docs/templates/prancha_personagem_192.png'))).toEqual({
      width: STANDARD_SHEET.columns * STANDARD_SHEET.frameWidth,
      height: STANDARD_SHEET.rows * STANDARD_SHEET.frameHeight,
    });
    expect(STANDARD_SHEET.rows).toBe(CHARACTER_ANIMATIONS.length);
  });
});

describe('Character boards — validation', () => {
  it('rejects scale changes outside the approved hero range', () => {
    expect(validateSheet({ ...base, bodyHeight: 160 }).join()).toMatch(/altura do corpo/);
    expect(validateSheet({ ...base, bodyHeight: 126 })).toEqual([]);
  });

  it('requires file, hash and core animations to activate', () => {
    const errs = validateSheet({ ...base, status: 'approved', animations: standardAnimations({ idle: 4 }) }).join(' | ');
    expect(errs).toMatch(/attack/);
    expect(errs).toMatch(/sem arquivo/);
    expect(errs).toMatch(/SHA-256/);
  });

  it('checks the image size, frame counts and duplicated rows', () => {
    expect(validateSheet(base, { width: 1536, height: 2112 })).toEqual([]);
    expect(validateSheet(base, { width: 1500, height: 2112 }).join()).toMatch(/esperado 1536×2112/);
    expect(validateSheet({ ...base, animations: { idle: { row: 0, frames: 9, fps: 6, loop: true } } }).join()).toMatch(/máx\. 8/);
    const dup = { idle: { row: 0, frames: 2, fps: 6, loop: true }, walk: { row: 0, frames: 2, fps: 6, loop: true } };
    expect(validateSheet({ ...base, animations: dup }).join()).toMatch(/já usada/);
  });
});

describe('Character boards — playback', () => {
  it('falls back along the chain when an animation is missing', () => {
    expect(resolveAnimation(base, 'run')).toBe('walk');
    expect(resolveAnimation(base, 'shoot')).toBe('attack');
    expect(resolveAnimation(base, 'dodge')).toBe('idle');
  });

  it('loops locomotion and holds the last frame of one-shot animations', () => {
    expect(sampleFrame(base, 'idle', 0)).toMatchObject({ column: 0, finished: false });
    expect(sampleFrame(base, 'idle', 5 / 6)).toMatchObject({ column: 1 });
    const attackEnd = sampleFrame(base, 'attack', 10);
    expect(attackEnd).toMatchObject({ animation: 'attack', column: 4, finished: true, row: 3 });
    expect(sampleFrame(base, 'death', 0.2)?.finished).toBe(false);
    expect(sampleFrame(base, 'idle', NaN)?.column).toBe(0);
    expect(animationDuration(base, 'attack')).toBeCloseTo(5 / 14);
  });

  it('is a pure function of time (deterministic, no simulation coupling)', () => {
    const a = [0, 0.1, 0.37, 1.2].map((t) => sampleFrame(base, 'walk', t));
    const b = [0, 0.1, 0.37, 1.2].map((t) => sampleFrame(base, 'walk', t));
    expect(a).toEqual(b);
  });
});

describe('Character boards — effects (shots and waves)', () => {
  it('heroes with boards declare a shot for attacks and a stronger one for critical hits', () => {
    const nyra = CHARACTER_SHEETS.find((d) => d.alias === 'nyra')!;
    const darion = CHARACTER_SHEETS.find((d) => d.id === 'hero.warrior')!;
    expect(nyra.effects?.attack?.kind).toBe('arrow');
    expect(nyra.effects?.skill?.kind).toBe('shadow-arrow');
    expect(darion.effects?.attack?.kind).toBe('slash-wave');
    expect(darion.effects?.skill?.kind).toBe('oath-wave');
  });

  it('release time follows the frame and fps of the animation', () => {
    const def = { animations: standardAnimations({ idle: 4, attack: 3 }, { attack: { fps: 10 } }) };
    expect(frameTime(def, 'attack', 2)).toBeCloseTo(0.2);
    expect(frameTime(def, 'attack', 9)).toBeCloseTo(0.2); // clamped to the last frame
    expect(frameTime(def, 'skill', 1)).toBeCloseTo(0.1); // skill falls back to attack
  });

  it('rejects effects on missing animations, frames or out-of-frame origins', () => {
    const fx = { kind: 'arrow' as const, releaseFrame: 1, origin: { x: 40, y: -60 }, speed: 200 };
    expect(validateSheet({ ...base, effects: { attack: fx } })).toEqual([]);
    expect(validateSheet({ ...base, effects: { skill: fx } }).join()).toMatch(/sem a animação skill/);
    expect(validateSheet({ ...base, effects: { attack: { ...fx, releaseFrame: 9 } } }).join()).toMatch(/quadro de saída 9/);
    expect(validateSheet({ ...base, effects: { attack: { ...fx, origin: { x: 40, y: 20 } } } }).join()).toMatch(/origem fora/);
    expect(validateSheet({ ...base, effects: { attack: { ...fx, speed: 0 } } }).join()).toMatch(/velocidade/);
  });
});
