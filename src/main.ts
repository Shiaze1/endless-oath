import './ui/styles.css';
import { GameEngine } from './core/GameEngine';
import { QUALITY_LEVELS, QUALITY_PROFILES, isQualityLevel } from './rendering/environment/config/quality.config';
import { initialQuality, storeQuality } from './rendering/environment/qualityPreference';
import { uiHooks } from './ui/menus';
import type { WeatherId } from './rendering/environment/EnvironmentTypes';
import { Renderer } from './rendering/Renderer';
import { MenuSystem } from './ui/MenuSystem';
import { pixelTextCanvas } from './ui/pixelText';
import { Tooltip } from './ui/Tooltip';
import { required } from './ui/dom';

const MENU_REFRESH_SECONDS = 0.25;

function bootstrap(): void {
  const root = required<HTMLElement>(document, '#app');
  const canvas = required<HTMLCanvasElement>(root, '#game-canvas');
  const strip = required<HTMLElement>(root, '[data-strip]');

  required<HTMLElement>(root, '[data-logo]').append(
    pixelTextCanvas('ENDLESS', '#f2ead8', 4),
    pixelTextCanvas('DUNGEON', '#c7372f', 4),
  );
  required<HTMLElement>(root, '[data-tagline]').append(
    pixelTextCanvas('O AVENTUREIRO LUTA SOZINHO - ABRA OS MENUS NA BARRA', '#a99bb5', 2),
  );

  const engine = new GameEngine();
  let quality = initialQuality();
  const renderer = new Renderer(canvas, engine, {
    quality,
    baseUrl: import.meta.env.BASE_URL,
    seed: engine.state.journeySeed,
  });
  if (new URLSearchParams(window.location.search).has('envdebug')) installEnvDebug(renderer);
  uiHooks.ambient = {
    levels: QUALITY_LEVELS.map((id) => ({ id, label: QUALITY_PROFILES[id].label })),
    get: () => quality,
    set: (id) => {
      if (!isQualityLevel(id)) return;
      quality = id;
      renderer.environment.setQuality(id);
      storeQuality(id);
    },
  };
  const tooltip = new Tooltip(root, required(root, '[data-tooltip]'));
  const menus = new MenuSystem(root, engine, tooltip);

  const bar = required<HTMLElement>(root, '.game-bar');
  const resize = (): void => {
    // Keep room for the dock under the strip (short landscape phones).
    renderer.resize(strip.clientWidth, window.innerHeight - (bar.offsetHeight - strip.offsetHeight) - 24);
    root.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
  };
  new ResizeObserver(resize).observe(bar);
  window.addEventListener('resize', resize);
  resize();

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
