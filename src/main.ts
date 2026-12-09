import './ui/styles.css';
import { GameEngine } from './core/GameEngine';
import { biomeForFloor } from './rendering/environment/config/biomes';
import { QUALITY_LEVELS, QUALITY_PROFILES, isQualityLevel } from './rendering/environment/config/quality.config';
import { WEATHERS } from './rendering/environment/config/weather.config';
import { initialQuality, storeQuality } from './rendering/environment/qualityPreference';
import type { TimeOfDay, WeatherId } from './rendering/environment/EnvironmentTypes';
import { CharacterSheetLibrary } from './characters/sheets/CharacterSheetLibrary';
import { Renderer } from './rendering/Renderer';
import { EXTRA_MENUS, settingsHooks } from './ui/extraMenus';
import type { EnvironmentSnapshot } from './ui/hud/HudViewModel';
import { MenuSystem } from './ui/MenuSystem';
import { Shell } from './ui/shell/Shell';
import { Tooltip } from './ui/Tooltip';
import { required } from './ui/dom';

const MENU_REFRESH_SECONDS = 0.25;
const COMPACT_KEY = 'ed.compact';
const TIME_NAMES: Record<TimeOfDay, string> = { dawn: 'Amanhecer', day: 'Dia', sunset: 'Pôr do sol', night: 'Noite' };

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? '1' : '0');
  } catch {
    // Storage unavailable: the preference is simply not remembered.
  }
}

function bootstrap(): void {
  const root = required<HTMLElement>(document, '#app');
  const canvas = required<HTMLCanvasElement>(root, '#game-canvas');
  const strip = required<HTMLElement>(root, '[data-strip]');

  const engine = new GameEngine();
  let quality = initialQuality();
  // Character boards: approved ones always, candidates only with ?sheets=candidate.
  const sheets = new CharacterSheetLibrary(import.meta.env.BASE_URL, new URLSearchParams(window.location.search).get('sheets') === 'candidate');
  void sheets.preload().then(() => {
    if (sheets.errors.length) console.warn('[pranchas]', sheets.errors);
  });
  const renderer = new Renderer(canvas, engine, {
    quality,
    baseUrl: import.meta.env.BASE_URL,
    seed: engine.state.journeySeed,
    canvasHud: false,
    sheets,
  });
  if (new URLSearchParams(window.location.search).has('envdebug')) installEnvDebug(renderer);

  settingsHooks.ambient = {
    levels: QUALITY_LEVELS.map((id) => ({ id, label: QUALITY_PROFILES[id].label })),
    get: () => quality,
    set: (id) => {
      if (!isQualityLevel(id)) return;
      quality = id;
      renderer.environment.setQuality(id);
      storeQuality(id);
    },
  };

  // Compact mode: header, canvas, resource bar and menus only.
  const compactBtn = required<HTMLButtonElement>(root, '[data-compact]');
  const setCompact = (on: boolean): void => {
    root.classList.toggle('compact', on);
    compactBtn.setAttribute('aria-pressed', String(on));
    writeFlag(COMPACT_KEY, on);
  };
  settingsHooks.compact = { get: () => root.classList.contains('compact'), set: setCompact };
  compactBtn.addEventListener('click', () => setCompact(!root.classList.contains('compact')));
  setCompact(readFlag(COMPACT_KEY));

  const environment = (): EnvironmentSnapshot | null => {
    const f = renderer.environment.currentFrame();
    if (!f) return null;
    const phase = biomeForFloor(engine.state.dungeon.floor).phases.find((p) => p.id === f.phaseId);
    return {
      phaseName: phase?.name ?? '—',
      weatherName: WEATHERS[f.weather].name,
      timeOfDayName: TIME_NAMES[f.timeOfDay],
      qualityLabel: QUALITY_PROFILES[quality].label,
    };
  };

  const tooltip = new Tooltip(root, required(root, '[data-tooltip]'));
  const menus = new MenuSystem(root, engine, tooltip, EXTRA_MENUS);
  const shell = new Shell(root, engine, {
    environment,
    attributePoints: () => 0,
    saveStatus: () => 'Save local: chega na Fase 2',
    version: __APP_VERSION__,
  });

  // The canvas keeps integer pixel scales; its height is bounded by the panel width and the screen.
  let lastSize = '';
  const resize = (): void => {
    const w = strip.clientWidth;
    // Keep a compact, panoramic battle strip on full desktop dashboards.
    const desktop = window.innerWidth > 1150 && window.innerHeight >= 650 && !root.classList.contains('compact');
    const maxH = desktop ? Math.max(180, Math.min(w / 2.6, 270)) : Math.max(180, Math.min(w / 2.6, window.innerHeight * 0.62));
    const key = `${w}x${Math.round(maxH)}`;
    if (key === lastSize) return;
    lastSize = key;
    renderer.resize(w, maxH);
  };
  new ResizeObserver(resize).observe(strip);
  window.addEventListener('resize', resize);
  resize();
  shell.update();

  let last = performance.now();
  let menuTimer = 0;
  const frame = (now: number): void => {
    const realDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    engine.update(realDt);
    renderer.render(realDt * engine.clock.getSpeed());
    menuTimer += realDt;
    if (menuTimer >= MENU_REFRESH_SECONDS) {
      menuTimer = 0;
      menus.refresh();
      shell.update();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Inspection hook for visual validation only (`?envdebug`); never enabled otherwise. */
function installEnvDebug(renderer: Renderer): void {
  const env = renderer.environment;
  (window as unknown as Record<string, unknown>)['__envDebug'] = {
    setCamera: (x: number | null) => renderer.setDebugCamera(x),
    setWeather: (w: WeatherId | null) => env.director.setOverrides({ weather: w }),
    setHour: (h: number | null) => env.director.setOverrides({ hour: h }),
    setFloorProgress: (p: number | null) => env.director.setOverrides({ floorProgress: p }),
    setQuality: (q: Parameters<typeof env.setQuality>[0]) => env.setQuality(q),
    frame: () => env.currentFrame(),
    stats: () => ({ ...env.ambientStats(), decorationCache: env.decorationCacheSize(), camera: env.camera.x, assetErrors: env.assets.loadErrors() }),
    ready: () => env.isReady(),
  };
}

bootstrap();
