import { OPPOSITE, type Dir, type SnakeGame } from '../src/games/snake/snake.ts';
import { STEP } from './bot.ts';

const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const DELTA: Record<Dir, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Bot del Snake: busca el camino más corto a la comida (BFS sobre el toro); si no hay, va hacia donde queda más lugar. */
export function snakeBot(g: SnakeGame): Dir | null {
  const { cols, rows } = g.cfg;
  const idx = (x: number, y: number) => y * cols + x;
  const move = (x: number, y: number, d: Dir): [number, number] => [(x + DELTA[d][0] + cols) % cols, (y + DELTA[d][1] + rows) % rows];
  const tail = g.body[g.body.length - 1];
  const blocked = (x: number, y: number) => g.occupied(x, y) && !(x === tail.x && y === tail.y);
  const h = g.head;
  const options = DIRS.filter((d) => d !== OPPOSITE[g.dir]);

  const first: (Dir | null)[] = new Array(cols * rows).fill(null);
  const seen = new Uint8Array(cols * rows);
  seen[idx(h.x, h.y)] = 1;
  const queue: number[] = [];
  for (const d of options) {
    const [x, y] = move(h.x, h.y, d);
    if (blocked(x, y) || seen[idx(x, y)]) continue;
    seen[idx(x, y)] = 1;
    first[idx(x, y)] = d;
    queue.push(idx(x, y));
  }
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    const x = k % cols;
    const y = Math.floor(k / cols);
    if (g.food && g.food.x === x && g.food.y === y) return first[k];
    for (const d of DIRS) {
      const [nx, ny] = move(x, y, d);
      const nk = idx(nx, ny);
      if (seen[nk] || blocked(nx, ny)) continue;
      seen[nk] = 1;
      first[nk] = first[k];
      queue.push(nk);
    }
  }

  // Sin camino a la comida: el vecino desde el que se llega a más celdas libres.
  let best: Dir | null = null;
  let bestSpace = -1;
  for (const d of options) {
    const [sx, sy] = move(h.x, h.y, d);
    if (blocked(sx, sy)) continue;
    const mark = new Uint8Array(cols * rows);
    const stack = [idx(sx, sy)];
    mark[idx(sx, sy)] = 1;
    let space = 0;
    while (stack.length) {
      const k = stack.pop()!;
      space++;
      for (const dd of DIRS) {
        const [nx, ny] = move(k % cols, Math.floor(k / cols), dd);
        const nk = idx(nx, ny);
        if (mark[nk] || blocked(nx, ny)) continue;
        mark[nk] = 1;
        stack.push(nk);
      }
    }
    if (space > bestSpace) {
      bestSpace = space;
      best = d;
    }
  }
  return best;
}

/** Juega con el bot hasta chocar (o hasta `maxMs`). Devuelve el puntaje. */
export function playSnake(g: SnakeGame, maxMs = 5 * 60_000): number {
  for (let t = 0; t < maxMs; t += STEP) {
    if (g.phase === 'ready') g.start();
    if (g.phase !== 'playing') break;
    if (g.pendingTurns === 0) {
      const d = snakeBot(g);
      if (d && d !== g.dir) g.turn(d);
    }
    g.update(STEP);
  }
  return g.score;
}
