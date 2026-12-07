import { mulberry32, randomSeed } from '../../engine/random.ts';

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Cell {
  x: number;
  y: number;
}

export interface SnakeConfig {
  /** Columnas del tablero. Par: entran 2 por carácter Braille. */
  cols: number;
  /** Filas: 4, lo que entra en un carácter Braille. */
  rows: number;
  startLength: number;
  /** ms por paso al empezar. Baja `stepGainMs` por comida hasta `stepMinMs`. */
  stepStartMs: number;
  stepMinMs: number;
  stepGainMs: number;
  /** Respiro al volver de una pausa, antes de que la víbora siga. */
  resumeGraceMs: number;
  /** Cuánto dura el parpadeo al chocar. */
  deathMs: number;
  /** Tiempo mínimo en game over antes de aceptar "reiniciar". */
  restartDelayMs: number;
}

export const SNAKE_DEFAULTS: SnakeConfig = {
  cols: 24,
  rows: 4,
  startLength: 4,
  stepStartMs: 210,
  stepMinMs: 100,
  stepGainMs: 6,
  resumeGraceMs: 500,
  deathMs: 900,
  restartDelayMs: 350,
};

export type SnakePhase = 'ready' | 'playing' | 'dying' | 'over';

const DELTA: Record<Dir, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/**
 * Lógica pura del Snake (sin DOM).
 *
 * El tablero es un toro: lo que sale por un borde entra por el opuesto, y solo se muere
 * chocando con uno mismo. Con 4 filas, paredes arriba y abajo serían una trampa; y si la
 * pestaña es angosta y corta el tablero, nadie se muere contra una pared que no ve.
 */
export class SnakeGame {
  readonly cfg: SnakeConfig;
  phase: SnakePhase = 'ready';
  /** ms desde que empezó la fase actual. */
  phaseMs = 0;
  /** ms desde que se creó el juego (parpadeos). */
  clockMs = 0;
  /** body[0] es la cabeza. */
  body: Cell[] = [];
  dir: Dir = 'right';
  food: Cell | null = null;
  score = 0;
  /** Llenó el tablero entero. */
  won = false;
  sinceEatMs = Infinity;
  private queue: Dir[] = [];
  private acc = 0;
  private readonly grid: Uint8Array;
  private readonly rng: () => number;

  constructor(cfg: Partial<SnakeConfig> = {}, seed = randomSeed()) {
    this.cfg = { ...SNAKE_DEFAULTS, ...cfg };
    const { cols, rows, startLength } = this.cfg;
    if (cols % 2 !== 0 || cols < 4) throw new Error('cols tiene que ser par y al menos 4');
    if (startLength < 2 || startLength >= cols) throw new Error('La víbora no entra en el tablero');
    this.grid = new Uint8Array(cols * rows);
    this.rng = mulberry32(seed);
    this.reset();
  }

  get head(): Cell {
    return this.body[0];
  }

  get stepMs(): number {
    return Math.max(this.cfg.stepMinMs, this.cfg.stepStartMs - this.score * this.cfg.stepGainMs);
  }

  get canRestart(): boolean {
    return this.phase === 'over' && this.phaseMs >= this.cfg.restartDelayMs;
  }

  /** Giros encolados que todavía no se aplicaron. */
  get pendingTurns(): number {
    return this.queue.length;
  }

  occupied(x: number, y: number): boolean {
    return this.grid[y * this.cfg.cols + x] === 1;
  }

  reset(): void {
    this.setPhase('ready');
    this.grid.fill(0);
    this.body = [];
    for (let i = 0; i < this.cfg.startLength; i++) this.body.push({ x: this.cfg.startLength - i, y: 1 });
    for (const c of this.body) this.mark(c, 1);
    this.dir = 'right';
    this.queue = [];
    this.acc = 0;
    this.score = 0;
    this.won = false;
    this.sinceEatMs = Infinity;
    this.food = this.placeFood();
  }

  /** Flecha. En "listo" arranca; jugando, encola el giro (hasta 2, para poder hacer una U rápida). */
  turn(d: Dir): boolean {
    if (this.phase === 'ready') {
      this.begin(d === OPPOSITE[this.dir] ? this.dir : d);
      return true;
    }
    if (this.phase !== 'playing') return false;
    const last = this.queue.length > 0 ? this.queue[this.queue.length - 1] : this.dir;
    if (d === last || d === OPPOSITE[last] || this.queue.length >= 2) return false;
    this.queue.push(d);
    return true;
  }

  /** Espacio o toque en "listo": arranca hacia donde mira. */
  start(): boolean {
    if (this.phase !== 'ready') return false;
    this.begin(this.dir);
    return true;
  }

  /** Al volver de una pausa: un respiro antes del próximo paso. */
  holdOn(ms = this.cfg.resumeGraceMs): void {
    this.acc = Math.min(this.acc, 0) - ms;
  }

  update(dtMs: number): void {
    this.phaseMs += dtMs;
    this.clockMs += dtMs;
    this.sinceEatMs += dtMs;
    if (this.phase === 'playing') {
      this.acc += dtMs;
      while (this.phase === 'playing' && this.acc >= this.stepMs) {
        this.acc -= this.stepMs;
        this.step();
      }
    } else if (this.phase === 'dying' && this.phaseMs >= this.cfg.deathMs) {
      this.setPhase('over');
    }
  }

  private begin(d: Dir): void {
    this.dir = d;
    this.setPhase('playing');
    // Primer paso en el próximo tick: la tecla responde al toque.
    this.acc = this.stepMs;
  }

  private step(): void {
    const next = this.queue.shift();
    if (next) this.dir = next;
    const [dx, dy] = DELTA[this.dir];
    const { cols, rows } = this.cfg;
    const h = this.body[0];
    const nh: Cell = { x: (h.x + dx + cols) % cols, y: (h.y + dy + rows) % rows };
    const eats = this.food !== null && nh.x === this.food.x && nh.y === this.food.y;
    const tail = this.body[this.body.length - 1];
    // Se puede entrar a la celda que la cola libera en este mismo paso (salvo comiendo: ahí la cola no se mueve).
    const intoTail = !eats && nh.x === tail.x && nh.y === tail.y;
    if (this.occupied(nh.x, nh.y) && !intoTail) {
      this.setPhase('dying');
      return;
    }
    if (!eats) {
      this.body.pop();
      this.mark(tail, 0);
    }
    this.body.unshift(nh);
    this.mark(nh, 1);
    if (eats) {
      this.score++;
      this.sinceEatMs = 0;
      this.food = this.placeFood();
      if (!this.food) {
        this.won = true;
        this.setPhase('over');
      }
    }
  }

  private placeFood(): Cell | null {
    const free: number[] = [];
    for (let i = 0; i < this.grid.length; i++) if (this.grid[i] === 0) free.push(i);
    if (free.length === 0) return null;
    const i = free[Math.floor(this.rng() * free.length)];
    return { x: i % this.cfg.cols, y: Math.floor(i / this.cfg.cols) };
  }

  private mark(c: Cell, v: 0 | 1): void {
    this.grid[c.y * this.cfg.cols + c.x] = v;
  }

  private setPhase(phase: SnakePhase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
