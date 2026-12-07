import { hex, type PixelBuffer } from '../../engine/pixels.ts';
import { drawGameOver, drawNumber, drawPause, UI, WIPE_MS } from '../common/hud.ts';
import { brailleLine, EDGE_LEFT, EDGE_RIGHT } from '../snake/braille.ts';
import { shapeCells, size, type Kind, type TetrisGame } from './tetris.ts';

export const TETRIS_PAL = {
  block: hex('#4FC3F7'),
  piece: hex('#FFD83A'),
  flash: hex('#FFFFFF'),
  dot: hex('#2A2045'),
} as const;

/** Un color por pieza, como en el Tetris de siempre (solo en el favicon y el logo: el título es monocromo). */
export const KIND_COLOR: Record<Kind, number> = {
  I: hex('#4FC3F7'),
  O: hex('#FFD83A'),
  T: hex('#B66DFF'),
  S: hex('#57D163'),
  Z: hex('#F0304A'),
  J: hex('#4F7CF7'),
  L: hex('#FF9B3A'),
};

/** Las columnas llenas parpadean antes de borrarse; al perder parpadea todo. */
const BLINK_MS = 75;

function cellOn(g: TetrisGame, x: number, y: number): 'block' | 'piece' | 'flash' | null {
  if (g.phase === 'dying' && Math.floor(g.phaseMs / 150) % 2 === 0) return null;
  if (g.clearing.includes(x)) return Math.floor(g.phaseMs / BLINK_MS) % 2 === 0 ? 'flash' : null;
  if (g.settled(x, y)) return 'block';
  if (g.phase !== 'over' && g.inPiece(x, y)) return 'piece';
  return null;
}

/** El pozo como una línea de Braille. El borde izquierdo es el fondo, por la derecha entran las piezas. */
export function wellText(g: TetrisGame): string {
  return EDGE_LEFT + brailleLine(g.cfg.cols, (x, y) => cellOn(g, x, y) !== null) + EDGE_RIGHT;
}

/** Ícono de "listo": una O, una T y una I cayendo, en una grilla de 4×4 bloques. */
const LOGO = ['OO.I', 'OO.I', 'TTTI', '.T.I'];

export interface TetrisIconOptions {
  paused: boolean;
  newRecord: boolean;
  beatingRecord: boolean;
}

export function drawTetrisIcon(buf: PixelBuffer, g: TetrisGame, o: TetrisIconOptions): void {
  const overMs = g.phase === 'over' ? g.phaseMs : -1;
  if (overMs >= WIPE_MS) {
    drawGameOver(buf, overMs, g.score, o.newRecord);
  } else {
    buf.fill(UI.night);
    if (g.phase === 'ready') {
      LOGO.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && buf.rect(x * 4, y * 4, 3, 3, KIND_COLOR[ch as Kind])));
    } else if (g.phase === 'dying' || g.phase === 'over' || g.sinceClearMs < SCORE_SHOW_MS) {
      // Al borrar columnas (y al perder) el favicon muestra el puntaje un ratito.
      let color: number = o.beatingRecord ? UI.gold : TETRIS_PAL.block;
      if (g.sinceClearMs < 220) color = UI.white;
      if (g.phase === 'dying' || g.phase === 'over') color = Math.floor(g.phaseMs / 150) % 2 === 0 ? UI.blood : UI.night;
      if (g.score < 100) drawNumber(buf, g.score, color, 3, 2);
      else drawNumber(buf, Math.min(g.score, 9999), color, 5, 1);
    } else {
      drawNext(buf, g.next);
    }
    if (overMs >= 0) drawGameOver(buf, overMs, g.score, o.newRecord);
  }
  if (o.paused) drawPause(buf);
}

/** El resto del tiempo, el favicon muestra la próxima pieza: en un pozo de 4 de alto, saber qué viene es media partida. */
const SCORE_SHOW_MS = 1200;

function drawNext(buf: PixelBuffer, kind: Kind): void {
  const cells = shapeCells(kind);
  const { w, h } = size(cells);
  const ox = Math.floor((buf.width - (w * 4 - 1)) / 2);
  const oy = Math.floor((buf.height - (h * 4 - 1)) / 2);
  for (const c of cells) buf.rect(ox + c.x * 4, oy + c.y * 4, 3, 3, KIND_COLOR[kind]);
}

export const tetrisMirrorSize = (g: TetrisGame) => ({ width: g.cfg.cols * 4 - 1, height: g.cfg.rows * 4 - 1 });

/** El pozo en el espejo (celulares), como matriz de LEDs. */
export function drawTetrisMirror(buf: PixelBuffer, g: TetrisGame, paused: boolean): void {
  buf.fill(UI.night);
  for (let y = 0; y < g.cfg.rows; y++) {
    for (let x = 0; x < g.cfg.cols; x++) {
      const on = cellOn(g, x, y);
      buf.rect(x * 4, y * 4, 3, 3, on ? TETRIS_PAL[on] : TETRIS_PAL.dot);
    }
  }
  if (paused) buf.rect(0, 0, buf.width, buf.height, UI.black, 0.55);
}
