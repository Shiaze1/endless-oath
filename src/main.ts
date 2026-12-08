import './ui/styles.css';
import { GameEngine } from './core/GameEngine';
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
  const renderer = new Renderer(canvas, engine);
  const tooltip = new Tooltip(root, required(root, '[data-tooltip]'));
  const menus = new MenuSystem(root, engine, tooltip);

  const bar = required<HTMLElement>(root, '.game-bar');
  const resize = (): void => {
    renderer.resize(strip.clientWidth);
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

bootstrap();
