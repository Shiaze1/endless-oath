import { drawText, FONT_HEIGHT, measureText } from '../rendering/pixelFont';
import { createCanvas, context2d } from '../rendering/pixelGrid';

/**
 * Renders pixel-font text into a small canvas for HTML headings, so titles
 * share the exact typography of the in-game HUD.
 */
export function pixelTextCanvas(text: string, color: string, cssScale: number, className = ''): HTMLCanvasElement {
  const width = measureText(text) + 2;
  const canvas = createCanvas(width, FONT_HEIGHT + 6);
  drawText(context2d(canvas), text, 0, 3, { color, shadow: '#0b0710' });
  canvas.className = `px-text ${className}`;
  canvas.style.width = `${canvas.width * cssScale}px`;
  canvas.style.height = `${canvas.height * cssScale}px`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', text);
  return canvas;
}
