import { mulberry32, randomSeed } from '../../engine/random.ts';

export interface Cell {
  x: number;
  y: number;
}

export type Kind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export interface TetrisConfig {
  /** Largo del pozo (por donde avanzan las piezas). Par: 2 columnas por carácter Braille. */
  cols: number;
  /** Alto del pozo: 4, lo que entra en un carácter Braille. Justo una pieza I parada. */
  rows: number;
  /** ms por paso de "gravedad" (hacia la izquierda). Baja `gravityGainMs` por nivel hasta `gravityMinMs`. */
  gravityStartMs: number;
  gravityMinMs: number;
  gravityGainMs: number;
  /** Columnas borradas para subir de nivel. */
  linesPerLevel: number;
  /** Cuánto parpadean las columnas llenas antes de desaparecer. */
  clearMs: number;
  deathMs: number;
  restartDelayMs: number;
  resumeGraceMs: number;
}

export const TETRIS_DEFAULTS: TetrisConfig = {
  cols: 24,
  rows: 4,
  gravityStartMs: 420,
  gravityMinMs: 110,
  gravityGainMs: 35,
  linesPerLevel: 5,
  clearMs: 300,
  deathMs: 900,
  restartDelayMs: 350,
  resumeGraceMs: 500,
};

/** Las 7 piezas en su forma clásica. Acá "abajo" es la izquierda: las piezas caen hacia x = 0. */
const SHAPES: Record<Kind, readonly string[]> = {
  I: ['#', '#', '#', '#'],
  O: ['##', '##'],
  T: ['#.', '##', '#.'],
  S: ['#.', '##', '.#'],
  Z: ['.#', '##', '#.'],
  J: ['##', '#.', '#.'],
  L: ['#.', '#.', '##'],
};

export const KINDS = Object.keys(SHAPES) as Kind[];

export function shapeCells(kind: Kind): Cell[] {
  const cells: Cell[] = [];
  SHAPES[kind].forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && cells.push({ x, y })));
  return cells;
}

/** Gira 90° y deja la pieza pegada a (0, 0). */
export function rotateCells(cells: readonly Cell[]): Cell[] {
  const h = Math.max(...cells.map((c) => c.y)) + 1;
  return normalize(cells.map((c) => ({ x: h - 1 - c.y, y: c.x })));
}

function normalize(cells: readonly Cell[]): Cell[] {
  const mx = Math.min(...cells.map((c) => c.x));
  const my = Math.min(...cells.map((c) => c.y));
  return cells.map((c) => ({ x: c.x - mx, y: c.y - my })).sort((a, b) => a.y - b.y || a.x - b.x);
}

export const size = (cells: readonly Cell[]) => ({
  w: Math.max(...cells.map((c) => c.x)) + 1,
  h: Math.max(...cells.map((c) => c.y)) + 1,
});

/** ¿Entra la pieza en (ox, oy) sin salirse ni pisar bloques? */
export function fits(grid: Uint8Array, cols: number, rows: number, cells: readonly Cell[], ox: number, oy: number): boolean {
  for (const c of cells) {
    const x = ox + c.x;
    const y = oy + c.y;
    if (x < 0 || x >= cols || y < 0 || y >= rows || grid[y * cols + x]) return false;
  }
  return true;
}

/** Columnas completas (las 4 filas ocupadas). */
export function fullColumns(grid: Uint8Array, cols: number, rows: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < cols; x++) {
    let full = true;
    for (let y = 0; y < rows && full; y++) if (!grid[y * cols + x]) full = false;
    if (full) out.push(x);
  }
  return out;
}

/** Puntos por columnas borradas de una vez (×(nivel + 1)), como en el Tetris clásico pero más chico. */
const POINTS = [0, 1, 3, 5, 8];

/**
 * Empujes al rotar: si no entra en el lugar, prueba correrla un poco.
 * Incluye correrla hasta 3 hacia el fondo: una I parada contra el borde derecho, al acostarse, necesita lugar.
 */
const KICKS: readonly [number, number][] = [
  [0, 0], [0, -1], [0, 1], [0, -2], [0, 2], [-1, 0], [1, 0], [-1, -1], [-1, 1], [-2, 0], [-3, 0], [-2, -1], [-2, 1],
];

export type TetrisPhase = 'ready' | 'playing' | 'clearing' | 'dying' | 'over';

export interface Piece {
  kind: Kind;
  cells: Cell[];
  x: number;
  y: number;
}

/**
 * Tetris de costado, lógica pura (sin DOM). El pozo mide `cols` de largo y 4 de alto;
 * las piezas aparecen a la derecha y caen hacia la izquierda. Una columna llena se borra.
 */
export class TetrisGame {
  readonly cfg: TetrisConfig;
  readonly grid: Uint8Array;
  phase: TetrisPhase = 'ready';
  phaseMs = 0;
  clockMs = 0;
  piece!: Piece;
  next: Kind = 'I';
  score = 0;
  lines = 0;
  /** Columnas que están parpadeando antes de borrarse. */
  clearing: number[] = [];
  sinceClearMs = Infinity;
  private acc = 0;
  private bag: Kind[] = [];
  private readonly rng: () => number;

  constructor(cfg: Partial<TetrisConfig> = {}, seed = randomSeed()) {
    this.cfg = { ...TETRIS_DEFAULTS, ...cfg };
    if (this.cfg.cols % 2 !== 0 || this.cfg.cols < 8) throw new Error('cols tiene que ser par y al menos 8');
    this.grid = new Uint8Array(this.cfg.cols * this.cfg.rows);
    this.rng = mulberry32(seed);
    this.reset();
  }

  get level(): number {
    return Math.floor(this.lines / this.cfg.linesPerLevel);
  }

  get gravityMs(): number {
    return Math.max(this.cfg.gravityMinMs, this.cfg.gravityStartMs - this.level * this.cfg.gravityGainMs);
  }

  get canRestart(): boolean {
    return this.phase === 'over' && this.phaseMs >= this.cfg.restartDelayMs;
  }

  reset(): void {
    this.grid.fill(0);
    this.score = 0;
    this.lines = 0;
    this.clearing = [];
    this.sinceClearMs = Infinity;
    this.acc = 0;
    this.bag = [];
    this.next = this.draw();
    this.spawn();
    this.setPhase('ready');
  }

  /** Bloque fijo (no la pieza que cae). */
  settled(x: number, y: number): boolean {
    return this.grid[y * this.cfg.cols + x] === 1;
  }

  /** ¿La pieza que cae ocupa (x, y)? */
  inPiece(x: number, y: number): boolean {
    const p = this.piece;
    return this.phase !== 'clearing' && p.cells.some((c) => p.x + c.x === x && p.y + c.y === y);
  }

  start(): boolean {
    if (this.phase !== 'ready') return false;
    this.setPhase('playing');
    this.acc = 0;
    return true;
  }

  /** Mueve la pieza arriba (-1) o abajo (+1). */
  shift(dy: number): boolean {
    if (!this.active()) return false;
    const p = this.piece;
    if (!this.fitsAt(p.cells, p.x, p.y + dy)) return false;
    p.y += dy;
    return true;
  }

  rotate(): boolean {
    if (!this.active()) return false;
    const p = this.piece;
    const turned = rotateCells(p.cells);
    for (const [dx, dy] of KICKS) {
      if (this.fitsAt(turned, p.x + dx, p.y + dy)) {
        p.cells = turned;
        p.x += dx;
        p.y += dy;
        return true;
      }
    }
    return false;
  }

  /** Un paso hacia la izquierda ya (si no puede, se apoya). */
  softDrop(): boolean {
    if (!this.active()) return false;
    this.acc = 0;
    this.gravity();
    return true;
  }

  /** Hasta el fondo y se apoya. */
  hardDrop(): boolean {
    if (!this.active()) return false;
    const p = this.piece;
    while (this.fitsAt(p.cells, p.x - 1, p.y)) p.x--;
    this.lock();
    return true;
  }

  holdOn(ms = this.cfg.resumeGraceMs): void {
    this.acc = Math.min(this.acc, 0) - ms;
  }

  update(dtMs: number): void {
    this.phaseMs += dtMs;
    this.clockMs += dtMs;
    this.sinceClearMs += dtMs;
    if (this.phase === 'playing') {
      this.acc += dtMs;
      while (this.phase === 'playing' && this.acc >= this.gravityMs) {
        this.acc -= this.gravityMs;
        this.gravity();
      }
    } else if (this.phase === 'clearing' && this.phaseMs >= this.cfg.clearMs) {
      this.collapse();
      this.setPhase('playing');
      this.spawn();
    } else if (this.phase === 'dying' && this.phaseMs >= this.cfg.deathMs) {
      this.setPhase('over');
    }
  }

  private active(): boolean {
    if (this.phase === 'ready') this.start();
    return this.phase === 'playing';
  }

  private fitsAt(cells: readonly Cell[], x: number, y: number): boolean {
    return fits(this.grid, this.cfg.cols, this.cfg.rows, cells, x, y);
  }

  private gravity(): void {
    const p = this.piece;
    if (this.fitsAt(p.cells, p.x - 1, p.y)) p.x--;
    else this.lock();
  }

  private lock(): void {
    const { cols } = this.cfg;
    const p = this.piece;
    for (const c of p.cells) this.grid[(p.y + c.y) * cols + p.x + c.x] = 1;
    const full = fullColumns(this.grid, cols, this.cfg.rows);
    if (full.length > 0) {
      this.score += POINTS[Math.min(full.length, 4)] * (this.level + 1);
      this.lines += full.length;
      this.clearing = full;
      this.sinceClearMs = 0;
      this.setPhase('clearing');
      return;
    }
    this.spawn();
  }

  /** Saca las columnas llenas y corre todo lo que estaba a su derecha hacia el fondo. */
  private collapse(): void {
    const { cols, rows } = this.cfg;
    const keep: number[] = [];
    for (let x = 0; x < cols; x++) if (!this.clearing.includes(x)) keep.push(x);
    const old = this.grid.slice();
    this.grid.fill(0);
    keep.forEach((sx, nx) => {
      for (let y = 0; y < rows; y++) this.grid[y * cols + nx] = old[y * cols + sx];
    });
    this.clearing = [];
  }

  private spawn(): void {
    const kind = this.next;
    this.next = this.draw();
    const cells = shapeCells(kind);
    const { w, h } = size(cells);
    this.piece = { kind, cells, x: this.cfg.cols - w, y: Math.floor((this.cfg.rows - h) / 2) };
    if (!this.fitsAt(cells, this.piece.x, this.piece.y)) this.setPhase('dying');
  }

  /** Bolsa de 7: cada pieza sale una vez cada 7 (sin rachas eternas de S y Z). */
  private draw(): Kind {
    if (this.bag.length === 0) {
      this.bag = [...KINDS];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  private setPhase(phase: TetrisPhase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
