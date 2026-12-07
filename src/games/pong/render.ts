import { hex, type PixelBuffer } from '../../engine/pixels.ts';
import { drawGameOver, drawNumber, drawPause, UI, WIPE_MS } from '../common/hud.ts';
import { brailleLine } from '../snake/braille.ts';
import type { PongGame } from './pong.ts';

export const PONG_PAL = {
  player: hex('#57D163'),
  cpu: hex('#F0304A'),
  ball: hex('#FFFFFF'),
  dot: hex('#2A2045'),
  heart: hex('#F0304A'),
} as const;

type What = 'player' | 'cpu' | 'ball' | null;

function cellAt(g: PongGame, x: number, y: number): What {
  if (g.phase === 'dying' && Math.floor(g.phaseMs / 150) % 2 === 0) return null;
  if (x === 0 && g.covers(g.playerY, y)) return 'player';
  if (x === g.cfg.cols - 1 && g.covers(g.cpuY, y)) return 'cpu';
  // Antes del saque la pelota titila, para que se vea de dónde sale.
  const showBall = g.phase === 'playing' || (g.phase === 'serving' && Math.floor(g.phaseMs / 120) % 2 === 0) || g.phase === 'ready';
  if (showBall && g.ball.x === x && g.ball.y === y) return 'ball';
  return null;
}

/** La cancha como una línea de Braille: tu paleta es la primera columna de puntos, la de la CPU la última. */
export function courtText(g: PongGame): string {
  return brailleLine(g.cfg.cols, (x, y) => cellAt(g, x, y) !== null);
}

export interface PongIconOptions {
  paused: boolean;
  newRecord: boolean;
  beatingRecord: boolean;
}

/** Favicon: tus puntos grandes y las vidas abajo. Verde si hiciste el punto, rojo si lo perdiste. */
export function drawPongIcon(buf: PixelBuffer, g: PongGame, o: PongIconOptions): void {
  const overMs = g.phase === 'over' ? g.phaseMs : -1;
  if (overMs >= WIPE_MS) {
    drawGameOver(buf, overMs, g.score, o.newRecord);
  } else {
    buf.fill(UI.night);
    if (g.phase === 'ready') {
      buf.rect(1, 4, 2, 6, PONG_PAL.player);
      buf.rect(13, 6, 2, 6, PONG_PAL.cpu);
      buf.rect(7, 7, 2, 2, PONG_PAL.ball);
    } else {
      let color: number = o.beatingRecord ? UI.gold : PONG_PAL.player;
      if (g.sincePointMs < 400) color = g.lastPoint === 'player' ? UI.white : PONG_PAL.cpu;
      if (g.phase === 'dying' || g.phase === 'over') color = Math.floor(g.phaseMs / 150) % 2 === 0 ? UI.blood : UI.night;
      if (g.score < 100) drawNumber(buf, g.score, color, 1, 2);
      else drawNumber(buf, Math.min(g.score, 9999), color, 3, 1);
      for (let i = 0; i < g.lives; i++) buf.rect(2 + i * 5, 13, 2, 2, PONG_PAL.heart);
    }
    if (overMs >= 0) drawGameOver(buf, overMs, g.score, o.newRecord);
  }
  if (o.paused) drawPause(buf);
}

export const pongMirrorSize = (g: PongGame) => ({ width: g.cfg.cols * 4 - 1, height: g.cfg.rows * 4 - 1 });

export function drawPongMirror(buf: PixelBuffer, g: PongGame, paused: boolean): void {
  buf.fill(UI.night);
  for (let y = 0; y < g.cfg.rows; y++) {
    for (let x = 0; x < g.cfg.cols; x++) {
      const what = cellAt(g, x, y);
      buf.rect(x * 4, y * 4, 3, 3, what ? PONG_PAL[what] : PONG_PAL.dot);
    }
  }
  if (paused) buf.rect(0, 0, buf.width, buf.height, UI.black, 0.55);
}
