import type { PixelBuffer } from '../../engine/pixels.ts';
import { drawGameOver, drawNumber, drawPause, UI, WIPE_MS } from '../common/hud.ts';
import { brailleLine, EDGE_LEFT, EDGE_RIGHT } from './braille.ts';
import type { SnakeGame } from './snake.ts';
import { SNAKE_LOGO, SNAKE_PAL } from './sprites.ts';

/** La comida titila: en monocromo es la única forma de distinguirla de la víbora. */
const FOOD_PERIOD_MS = 500;
const FOOD_ON_MS = 330;
/** Al chocar, la víbora parpadea. */
const DEATH_BLINK_MS = 150;

export function foodVisible(g: SnakeGame): boolean {
  if (!g.food || g.phase === 'dying' || g.phase === 'over') return false;
  return g.clockMs % FOOD_PERIOD_MS < FOOD_ON_MS;
}

export function snakeVisible(g: SnakeGame): boolean {
  return g.phase !== 'dying' || Math.floor(g.phaseMs / DEATH_BLINK_MS) % 2 === 1;
}

/** El tablero como una línea de Braille, con un borde de puntos a cada lado. */
export function boardText(g: SnakeGame): string {
  const showSnake = snakeVisible(g);
  const food = foodVisible(g) ? g.food : null;
  const line = brailleLine(g.cfg.cols, (x, y) => (showSnake && g.occupied(x, y)) || (food !== null && x === food.x && y === food.y));
  return EDGE_LEFT + line + EDGE_RIGHT;
}

export interface SnakeIconOptions {
  paused: boolean;
  /** El puntaje final es récord nuevo (pantalla de game over). */
  newRecord: boolean;
  /** Durante la partida ya superó el récord anterior. */
  beatingRecord: boolean;
}

/** El favicon del Snake: el logo antes de empezar, el puntaje grande mientras se juega, y el game over compartido. */
export function drawSnakeIcon(buf: PixelBuffer, g: SnakeGame, o: SnakeIconOptions): void {
  const overMs = g.phase === 'over' ? g.phaseMs : -1;
  if (overMs >= WIPE_MS) {
    drawGameOver(buf, overMs, g.score, o.newRecord || g.won);
  } else {
    buf.fill(UI.night);
    if (g.phase === 'ready') buf.blit(SNAKE_LOGO, 0, 0);
    else drawScore(buf, g, o.beatingRecord);
    if (overMs >= 0) drawGameOver(buf, overMs, g.score, o.newRecord || g.won);
  }
  if (o.paused) drawPause(buf);
}

function drawScore(buf: PixelBuffer, g: SnakeGame, beatingRecord: boolean): void {
  let color: number = beatingRecord ? UI.gold : SNAKE_PAL.body;
  if (g.sinceEatMs < 140) color = UI.white;
  if (g.phase === 'dying' || g.phase === 'over') color = snakeVisible(g) ? SNAKE_PAL.food : UI.night;
  // Hasta 99 entra con dígitos de 6×10; desde 100, con los de 3×5.
  if (g.score < 100) drawNumber(buf, g.score, color, 3, 2);
  else drawNumber(buf, g.score, color, 5, 1);
}

/** Tamaño del espejo: cada celda es un punto de 3×3 con 1 px de separación. */
export const mirrorSize = (g: SnakeGame) => ({ width: g.cfg.cols * 4 - 1, height: g.cfg.rows * 4 - 1 });

/** El tablero en el espejo (celulares): como una matriz de LEDs, con la cabeza más clara. */
export function drawSnakeMirror(buf: PixelBuffer, g: SnakeGame, paused: boolean): void {
  buf.fill(UI.night);
  const showSnake = snakeVisible(g);
  const food = foodVisible(g) ? g.food : null;
  const dead = g.phase === 'dying' || g.phase === 'over';
  const head = g.head;
  for (let y = 0; y < g.cfg.rows; y++) {
    for (let x = 0; x < g.cfg.cols; x++) {
      let c: number = SNAKE_PAL.dot;
      if (showSnake && g.occupied(x, y)) {
        c = dead ? SNAKE_PAL.food : x === head.x && y === head.y ? SNAKE_PAL.head : SNAKE_PAL.body;
      } else if (food && food.x === x && food.y === y) {
        c = SNAKE_PAL.food;
      }
      buf.rect(x * 4, y * 4, 3, 3, c);
    }
  }
  if (paused) buf.rect(0, 0, buf.width, buf.height, UI.black, 0.55);
}
