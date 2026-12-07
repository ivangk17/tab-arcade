import { fits, fullColumns, rotateCells, size, type Cell, type Piece, type TetrisGame } from '../src/games/tetris/tetris.ts';
import { STEP } from './bot.ts';

interface Plan {
  turns: number;
  y: number;
  value: number;
}

/** Bot "goloso": prueba cada giro y cada fila, tira la pieza al fondo y se queda con el mejor pozo resultante. */
export function planMove(g: TetrisGame): Plan | null {
  const { cols, rows } = g.cfg;
  let cells: Cell[] = g.piece.cells;
  let best: Plan | null = null;
  for (let turns = 0; turns < 4; turns++) {
    const { w, h } = size(cells);
    for (let y = 0; y + h <= rows; y++) {
      let x = cols - w;
      if (!fits(g.grid, cols, rows, cells, x, y)) continue;
      while (fits(g.grid, cols, rows, cells, x - 1, y)) x--;
      const grid = g.grid.slice();
      for (const c of cells) grid[(y + c.y) * cols + x + c.x] = 1;
      const value = evaluate(grid, cols, rows);
      if (!best || value > best.value) best = { turns, y, value };
    }
    cells = rotateCells(cells);
  }
  return best;
}

function evaluate(grid: Uint8Array, cols: number, rows: number): number {
  const full = fullColumns(grid, cols, rows);
  const kept: number[] = [];
  for (let x = 0; x < cols; x++) if (!full.includes(x)) kept.push(x);
  const at = (x: number, y: number) => grid[y * cols + kept[x]] === 1;
  let holes = 0;
  const extent: number[] = [];
  for (let y = 0; y < rows; y++) {
    let right = 0;
    for (let x = 0; x < kept.length; x++) if (at(x, y)) right = x + 1;
    extent.push(right);
    for (let x = 0; x < right; x++) if (!at(x, y)) holes++;
  }
  let bump = 0;
  for (let y = 1; y < rows; y++) bump += Math.abs(extent[y] - extent[y - 1]);
  const total = extent.reduce((a, b) => a + b, 0);
  return full.length * 60 - holes * 60 - total * 3 - bump * 10;
}

/** Juega hasta perder o hasta `maxMs`. Devuelve columnas borradas y puntaje. */
export function playTetris(g: TetrisGame, maxMs = 3 * 60_000): { lines: number; score: number } {
  let handled: Piece | null = null;
  for (let t = 0; t < maxMs; t += STEP) {
    if (g.phase === 'ready') g.start();
    if (g.phase === 'dying' || g.phase === 'over') break;
    if (g.phase === 'playing' && g.piece !== handled) {
      handled = g.piece;
      const plan = planMove(g);
      if (plan) {
        for (let i = 0; i < plan.turns; i++) g.rotate();
        for (let i = 0; i < 4 && g.piece.y !== plan.y; i++) g.shift(plan.y > g.piece.y ? 1 : -1);
        g.hardDrop();
      }
    }
    g.update(STEP);
  }
  return { lines: g.lines, score: g.score };
}
