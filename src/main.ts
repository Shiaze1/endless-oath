import './ui/styles.css';
import { GameEngine } from './core/GameEngine';
import { Renderer } from './rendering/Renderer';
import { Hud } from './ui/Hud';

const HUD_REFRESH_SECONDS = 0.1;

function bootstrap(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const root = document.querySelector<HTMLElement>('#app');
  if (!canvas || !root) throw new Error('Game root elements not found');

  const engine = new GameEngine();
  const renderer = new Renderer(canvas, engine);
  const hud = new Hud(root, engine);

  let last = performance.now();
  let hudTimer = 0;
  const frame = (now: number): void => {
    const realDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    engine.update(realDt);
    renderer.render(realDt * engine.clock.getSpeed());
    hudTimer += realDt;
    if (hudTimer >= HUD_REFRESH_SECONDS) {
      hudTimer = 0;
      hud.refresh();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

bootstrap();
