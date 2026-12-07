import { describe, expect, it } from 'vitest';
import { wellText } from '../src/games/tetris/render.ts';
import { KINDS, rotateCells, shapeCells, TetrisGame, type Kind } from '../src/games/tetris/tetris.ts';
import { STEP } from './bot.ts';
import { playTetris } from './tetris-bot.ts';

const key = (cells: { x: number; y: number }[]) => cells.map((c) => `${c.x},${c.y}`).sort().join(' ');

function advance(g: TetrisGame, ms: number): void {
  for (let t = 0; t < ms; t += STEP) g.update(STEP);
}

/** Pone una pieza conocida en juego (las piezas salen al azar). */
function give(g: TetrisGame, kind: Kind, y = 0): void {
  if (g.phase === 'ready') g.start();
  const cells = shapeCells(kind);
  const w = Math.max(...cells.map((c) => c.x)) + 1;
  g.piece = { kind, cells, x: g.cfg.cols - w, y };
}

describe('Tetris: piezas', () => {
  it('son las 7 de siempre, de 4 bloques, y 4 giros vuelven a la forma original', () => {
    expect(KINDS).toHaveLength(7);
    for (const k of KINDS) {
      const cells = shapeCells(k);
      expect(cells).toHaveLength(4);
      let r = cells;
      for (let i = 0; i < 4; i++) r = rotateCells(r);
      expect(key(r)).toBe(key(cells));
    }
  });

  it('la bolsa de 7 reparte todas las piezas antes de repetir', () => {
    const g = new TetrisGame({}, 3);
    g.start();
    const seen: Kind[] = [];
    for (let i = 0; i < 14; i++) {
      seen.push(g.piece.kind);
      g.grid.fill(0);
      g.hardDrop();
      advance(g, g.cfg.clearMs + STEP);
      g.grid.fill(0);
    }
    expect(new Set(seen.slice(0, 7)).size).toBe(7);
    expect(new Set(seen.slice(7, 14)).size).toBe(7);
  });
});

describe('Tetris: movimiento', () => {
  it('espera quieta en "listo" y después cae hacia la izquierda, un paso por tick de gravedad', () => {
    const g = new TetrisGame({}, 1);
    const x0 = g.piece.x;
    advance(g, 2000);
    expect(g.piece.x).toBe(x0);
    g.start();
    advance(g, g.gravityMs + STEP);
    expect(g.piece.x).toBe(x0 - 1);
  });

  it('arriba y abajo se mueve sin salirse del pozo', () => {
    const g = new TetrisGame({}, 2);
    give(g, 'O', 0);
    expect(g.shift(-1)).toBe(false);
    expect(g.shift(1)).toBe(true);
    expect(g.shift(1)).toBe(true);
    expect(g.shift(1)).toBe(false);
    expect(g.piece.y).toBe(2);
  });

  it('girar la I parada la acuesta, y si no entra la empuja', () => {
    const g = new TetrisGame({}, 4);
    give(g, 'I', 0);
    expect(g.rotate()).toBe(true);
    expect(new Set(g.piece.cells.map((c) => c.y)).size).toBe(1);
    expect(g.rotate()).toBe(true);
    expect(new Set(g.piece.cells.map((c) => c.x)).size).toBe(1);
    expect(g.piece.y).toBe(0);
  });
});

describe('Tetris: columnas', () => {
  it('una I parada llena una columna: parpadea, se borra y suma', () => {
    const g = new TetrisGame({}, 5);
    give(g, 'I');
    g.hardDrop();
    expect(g.phase).toBe('clearing');
    expect(g.clearing).toEqual([0]);
    advance(g, g.cfg.clearMs + STEP);
    expect(g.phase).toBe('playing');
    expect(g.lines).toBe(1);
    expect(g.score).toBe(1);
    expect(Array.from(g.grid).every((v) => v === 0)).toBe(true);
  });

  it('dos O, una arriba y otra abajo, borran dos columnas de una (3 puntos)', () => {
    const g = new TetrisGame({}, 6);
    give(g, 'O', 0);
    g.hardDrop();
    give(g, 'O', 2);
    g.hardDrop();
    expect(g.clearing).toEqual([0, 1]);
    advance(g, g.cfg.clearMs + STEP);
    expect(g.score).toBe(3);
  });

  it('lo que estaba a la derecha de lo borrado se corre hacia el fondo', () => {
    const g = new TetrisGame({}, 7);
    g.start();
    g.grid[0 * g.cfg.cols + 1] = 1; // un bloque suelto en la columna 1
    give(g, 'I', 0);
    g.piece.x = 0;
    g.hardDrop(); // llena la columna 0 al lado del bloque
    advance(g, g.cfg.clearMs + STEP);
    expect(g.settled(0, 0)).toBe(true);
    expect(g.settled(1, 0)).toBe(false);
  });

  it('si la pieza nueva no entra, se pierde', () => {
    const g = new TetrisGame({}, 8);
    g.start();
    // Tapamos la entrada (sin llenar columnas, para que nada se borre) y apoyamos una pieza en el fondo.
    for (let x = g.cfg.cols - 4; x < g.cfg.cols; x++) for (let y = 0; y < 3; y++) g.grid[y * g.cfg.cols + x] = 1;
    give(g, 'O', 0);
    g.piece.x = 0;
    g.hardDrop();
    expect(['dying', 'over']).toContain(g.phase);
    advance(g, g.cfg.deathMs + STEP);
    expect(g.phase).toBe('over');
  });

  it('sube de nivel y acelera cada 5 columnas', () => {
    const g = new TetrisGame({}, 9);
    const slow = g.gravityMs;
    g.lines = 10;
    expect(g.level).toBe(2);
    expect(g.gravityMs).toBeLessThan(slow);
  });
});

describe('Tetris: título', () => {
  it('el pozo es una línea de Braille con los dos bordes', () => {
    const g = new TetrisGame({ cols: 24 }, 10);
    const t = wellText(g);
    expect([...t]).toHaveLength(14);
    expect(t.startsWith('⡇') && t.endsWith('⢸')).toBe(true);
  });
});

describe('Tetris: es jugable', () => {
  it('un bot goloso (que mira una sola pieza) borra varias columnas en los tres tamaños', () => {
    for (const cols of [16, 24, 32]) {
      const runs = Array.from({ length: 6 }, (_, i) => playTetris(new TetrisGame({ cols }, i + 1)).lines).sort((a, b) => a - b);
      expect(runs[3]).toBeGreaterThanOrEqual(15);
    }
  });
});
