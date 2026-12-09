import './ui/styles.css';
import { createInitialState, GameEngine } from './core/GameEngine';
import type { GameState } from './core/GameState';
import { biomeForFloor } from './rendering/environment/config/biomes';
import { QUALITY_LEVELS, QUALITY_PROFILES, isQualityLevel } from './rendering/environment/config/quality.config';
import { WEATHERS } from './rendering/environment/config/weather.config';
import { initialQuality, QUALITY_STORAGE_KEY, storeQuality } from './rendering/environment/qualityPreference';
import type { TimeOfDay, WeatherId } from './rendering/environment/EnvironmentTypes';
import { CharacterSheetLibrary } from './characters/sheets/CharacterSheetLibrary';
import { Renderer } from './rendering/Renderer';
import { formatDuration, offlineSeconds, runOffline, type OfflineSummary } from './save/offline';
import { browserStorage, SaveManager, type SaveSettings } from './save/SaveManager';
import { migrateState } from './save/migrations';
import { validateGameState } from './save/validateState';
import { GUEST_KEY, NOTICE_KEY, OnlineSync, resolveAtBoot } from './online/client';
import type { ServerSave } from './online/protocol';
import { openAccountDialog, showNotice } from './ui/accountDialog';
import { EXTRA_MENUS, offlineReport, settingsHooks } from './ui/extraMenus';
import { characterHooks } from './ui/menus';
import type { EnvironmentSnapshot } from './ui/hud/HudViewModel';
import { MenuSystem } from './ui/MenuSystem';
import { RpgController } from './rpg/controller';
import { createScreens } from './ui/v17';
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

const AUTOSAVE_SECONDS = 15;
/** Minimum gap between event-triggered saves (level up, floor cleared). */
const EVENT_SAVE_GAP_MS = 3000;

/** Restores preferences from the save only when the browser lost them. */
function restoreSettings(settings: SaveSettings, storage: Storage | null): void {
  if (!storage) return;
  try {
    if (settings.ambientQuality && storage.getItem(QUALITY_STORAGE_KEY) === null) storage.setItem(QUALITY_STORAGE_KEY, settings.ambientQuality);
    if (settings.compact !== undefined && storage.getItem(COMPACT_KEY) === null) storage.setItem(COMPACT_KEY, settings.compact ? '1' : '0');
  } catch {
    // Storage blocked: defaults apply.
  }
}

function readRaw(storage: { getItem(k: string): string | null } | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeFlagRaw(storage: { setItem(k: string, v: string): void } | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // storage blocked
  }
}

function readNotice(storage: { getItem(k: string): string | null; removeItem(k: string): void } | null): string | null {
  const n = readRaw(storage, NOTICE_KEY);
  if (n) {
    try {
      storage?.removeItem(NOTICE_KEY);
    } catch {
      // ignore
    }
  }
  return n;
}

function writeNotice(storage: { setItem(k: string, v: string): void } | null, text: string): void {
  writeFlagRaw(storage, NOTICE_KEY, text);
}

/** Runs the offline catch-up before the UI exists, with a small progress overlay. */
async function catchUp(engine: GameEngine, seconds: number): Promise<OfflineSummary> {
  const overlay = document.createElement('div');
  overlay.className = 'ed-offline-overlay';
  overlay.setAttribute('role', 'status');
  overlay.innerHTML = `<div class="ed-offline-card"><strong>Calculando progresso offline</strong><span>${formatDuration(seconds)} de jornada</span><div class="ed-meter gold"><span></span><b>0%</b></div></div>`;
  document.body.append(overlay);
  const meter = overlay.querySelector<HTMLElement>('.ed-meter');
  const label = overlay.querySelector('.ed-meter b');
  try {
    return await runOffline(engine, seconds, (r) => {
      meter?.style.setProperty('--value', `${r * 100}%`);
      if (label) label.textContent = `${Math.round(r * 100)}%`;
    });
  } finally {
    overlay.remove();
  }
}

async function bootstrap(): Promise<void> {
  const root = required<HTMLElement>(document, '#app');
  const canvas = required<HTMLCanvasElement>(root, '#game-canvas');
  const strip = required<HTMLElement>(root, '[data-strip]');

  // ---- Save: load (main → backup → new game), then offline catch-up at 1×.
  const storage = browserStorage();
  const saves = new SaveManager(storage, __APP_VERSION__);
  const loaded = saves.load();
  if (loaded.notes.length) console.warn('[save]', loaded.notes.join(' '));
  restoreSettings(loaded.settings, storage as Storage | null);
  let state: GameState = loaded.state ?? createInitialState();
  let savedAt = loaded.savedAt;

  // ---- Online account: the server save wins after an admin change or when another device saved later.
  const boot = await resolveAtBoot(storage, loaded.savedAt);
  const notices: string[] = [];
  const pendingNotice = readNotice(storage);
  if (pendingNotice) notices.push(pendingNotice);
  if (boot.adopt) {
    const migrated = migrateState(boot.adopt.state);
    if (validateGameState(migrated.state).length === 0) {
      state = migrated.state as GameState;
      savedAt = boot.adopt.savedAt;
      restoreSettings(boot.adopt.settings, storage as Storage | null);
      if (boot.reason === 'admin') notices.push('Seu progresso foi atualizado pelo administrador.');
    }
  }
  if (boot.state === 'expired') notices.push('Sua sessão expirou. Entre de novo em Configurações → Conta (o progresso continua salvo neste navegador).');

  const engine = new GameEngine(state);
  let summary: OfflineSummary | null = null;
  const away = offlineSeconds(savedAt, Date.now());
  if (away > 0) summary = await catchUp(engine, away);

  let quality = initialQuality();
  // Character boards: approved ones always, candidates only with ?sheets=candidate;
  // ?hero=<alias> previews one hero board on the current hero (presentation only).
  const params = new URLSearchParams(window.location.search);
  const sheets = new CharacterSheetLibrary(import.meta.env.BASE_URL, params.get('sheets') === 'candidate', undefined, params.get('hero'));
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

  // ---- Autosave: periodic, on milestones (throttled) and when the page is hidden or closed.
  let savingDisabled = false;
  let lastEventSave = 0;
  const currentSettings = (): SaveSettings => ({ ambientQuality: quality, compact: root.classList.contains('compact') });
  /** Writes a server save locally and restarts the page on it. */
  const adoptAndReload = (save: ServerSave, notice: string): void => {
    savingDisabled = true;
    saves.save(save.state, save.settings);
    sync.adopted(save);
    writeNotice(storage, notice);
    window.location.reload();
  };
  const sync = new OnlineSync(storage, boot.state, __APP_VERSION__, {
    onAdminChanged: (save) => adoptAndReload(save, 'Seu progresso foi atualizado pelo administrador.'),
    onExpired: () => showNotice('Sua sessão expirou. Entre de novo em Configurações → Conta. O progresso continua salvo neste navegador.'),
  });
  if (boot.adopt) sync.adopted(boot.adopt);
  const saveNow = (force = false): void => {
    if (savingDisabled) return;
    const result = saves.save(engine.state, currentSettings());
    if (!result.ok) console.warn('[save]', result.error);
    void sync.push(engine.state, currentSettings(), force);
  };
  const saveSoon = (): void => {
    const now = Date.now();
    if (now - lastEventSave < EVENT_SAVE_GAP_MS) return;
    lastEventSave = now;
    saveNow();
  };
  // The offline result is collected once: saving moves savedAt to now.
  saveNow();
  engine.events.on('floor:cleared', saveSoon);
  engine.events.on('hero:levelUp', saveSoon);
  engine.events.on('hero:switched', () => saveNow(true));
  window.setInterval(() => saveNow(), AUTOSAVE_SECONDS * 1000);
  window.addEventListener('pagehide', () => saveNow(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow(true);
  });
  characterHooks.onAttributesChanged = () => saveNow(true);
  if (saves.available) {
    settingsHooks.save = {
      status: () => saves.status(),
      saveNow: () => saveNow(true),
      reset: () => {
        savingDisabled = true;
        saves.clear();
        // Signed in: the fresh game is sent on the next load, so the account restarts too.
        const fresh = createInitialState();
        if (sync.account()) void sync.push(fresh, currentSettings(), true).finally(() => window.location.reload());
        else window.location.reload();
      },
    };
  }

  const openAccount = (welcome: boolean): void =>
    openAccountDialog({
      welcome,
      localSave: () => ({ state: engine.state, settings: currentSettings(), gameVersion: __APP_VERSION__ }),
      onGuest: () => writeFlagRaw(storage, GUEST_KEY, '1'),
      onSuccess: (auth, mode) => {
        sync.signIn(auth);
        if (mode === 'login' && auth.save) {
          adoptAndReload(auth.save, `Bem-vindo de volta, ${auth.player.username}! Progresso da conta carregado.`);
          return;
        }
        // New account (or one without a save yet): this browser's progress becomes the account's.
        if (!auth.save) void sync.push(engine.state, currentSettings(), true);
        showNotice(mode === 'register' ? `Conta criada: ${auth.player.username}. Seu progresso agora fica salvo no servidor.` : `Conectado como ${auth.player.username}.`);
      },
    });
  settingsHooks.account = {
    status: () => {
      const a = sync.account();
      if (!a) return sync.state === 'expired' ? 'Sessão expirada: entre de novo.' : 'Sem conta: o progresso fica só neste navegador.';
      const link = sync.state === 'offline' ? ' (sem conexão: sincroniza quando o servidor voltar)' : '';
      return `Conectado como ${a.username}${link}.`;
    },
    signedIn: () => !!sync.account(),
    open: () => openAccount(false),
    signOut: () => {
      void sync.signOut();
    },
  };
  for (const n of notices) showNotice(n);
  if (boot.state === 'guest' && readRaw(storage, GUEST_KEY) !== '1') openAccount(true);

  const tooltip = new Tooltip(root, required(root, '[data-tooltip]'));
  const menus = new MenuSystem(root, engine, tooltip, EXTRA_MENUS);
  // V1.7 RPG layer: every action goes through the controller and is saved right away.
  const rpg = new RpgController(engine, () => saveNow(true));
  const screens = createScreens(engine, rpg);
  menus.screenHook = (id) => {
    if (!screens.has(id)) return false;
    screens.open(id);
    return true;
  };
  engine.events.on('loot:chest', saveSoon);
  const shell = new Shell(root, engine, {
    environment,
    attributePoints: () => engine.state.hero.attributes.unspent,
    saveStatus: () => saves.status(),
    version: __APP_VERSION__,
  });
  if (summary && summary.enemiesDefeated + summary.deaths > 0) {
    offlineReport.summary = summary;
    menus.openMenu('offline');
  }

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

void bootstrap();
