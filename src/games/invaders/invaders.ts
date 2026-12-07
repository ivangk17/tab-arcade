import { mulberry32, randomSeed } from '../../engine/random.ts';

export interface InvadersConfig {
  /** Invasores por fila y filas de la formación. Cada uno mide 2×2 con 1 px de separación. */
  cols: number;
  rows: number;
  /** Nave: px por segundo mientras mantenés la flecha. */
  shipSpeed: number;
  /** ms por píxel del disparo (sube) y de las bombas (bajan). */
  bulletMs: number;
  bombMs: number;
  /** Cada cuánto suelta una bomba la formación (baja con cada oleada hasta `bombMinMs`). */
  bombEveryMs: number;
  bombMinMs: number;
  /** Paso de la formación: más rápido cuantos menos quedan, como en el original. */
  marchBaseMs: number;
  marchPerAlienMs: number;
  lives: number;
  /** Pausas: después de que te pegan, entre oleadas, al perder. */
  hitMs: number;
  waveMs: number;
  deathMs: number;
  restartDelayMs: number;
}

export const INVADERS_DEFAULTS: InvadersConfig = {
  cols: 4,
  rows: 3,
  shipSpeed: 14,
  bulletMs: 35,
  bombMs: 95,
  bombEveryMs: 1300,
  bombMinMs: 500,
  marchBaseMs: 110,
  marchPerAlienMs: 38,
  lives: 3,
  hitMs: 1000,
  waveMs: 1000,
  deathMs: 1000,
  restartDelayMs: 350,
};

export const SIZE = 16;
/** La nave ocupa las dos últimas filas: un píxel arriba en el medio y tres abajo. */
export const SHIP_Y = 14;
/** Puntos por fila de invasores (la de arriba vale más). */
const ROW_POINTS = [30, 20, 10];

export type InvadersPhase = 'ready' | 'playing' | 'hit' | 'wave' | 'dying' | 'over';

export interface Pixel {
  x: number;
  y: number;
}

/**
 * Space Invaders en 16×16, lógica pura. Una formación de 4×3 marcha de costado y baja un píxel
 * en cada borde; vos tenés un disparo por vez y 3 vidas. Si llegan abajo, se terminó.
 */
export class InvadersGame {
  readonly cfg: InvadersConfig;
  phase: InvadersPhase = 'ready';
  phaseMs = 0;
  clockMs = 0;
  alive: boolean[] = [];
  /** Esquina de la formación y hacia dónde marcha. */
  fx = 0;
  fy = 1;
  dir = 1;
  /** Alterna las patitas en cada paso. */
  frame = 0;
  /** Borde izquierdo de la nave (subpíxeles: se dibuja redondeado). */
  shipX = 6;
  bullet: Pixel | null = null;
  bombs: Pixel[] = [];
  score = 0;
  lives = 0;
  wave = 1;
  /** Invasor recién destruido (para el destello). */
  boom: (Pixel & { ms: number }) | null = null;
  held = { left: false, right: false };
  private marchAcc = 0;
  private bulletAcc = 0;
  private bombAcc = 0;
  private bombSpawnAcc = 0;
  private readonly rng: () => number;

  constructor(cfg: Partial<InvadersConfig> = {}, seed = randomSeed()) {
    this.cfg = { ...INVADERS_DEFAULTS, ...cfg };
    this.rng = mulberry32(seed);
    this.reset();
  }

  get remaining(): number {
    return this.alive.filter(Boolean).length;
  }

  get marchMs(): number {
    return this.cfg.marchBaseMs + this.remaining * this.cfg.marchPerAlienMs / (1 + (this.wave - 1) * 0.25);
  }

  get bombEveryMs(): number {
    return Math.max(this.cfg.bombMinMs, this.cfg.bombEveryMs - (this.wave - 1) * 150);
  }

  get canRestart(): boolean {
    return this.phase === 'over' && this.phaseMs >= this.cfg.restartDelayMs;
  }

  get shipLeft(): number {
    return Math.round(this.shipX);
  }

  reset(): void {
    this.score = 0;
    this.lives = this.cfg.lives;
    this.wave = 1;
    this.shipX = 6;
    this.held = { left: false, right: false };
    this.newWave();
    this.setPhase('ready');
  }

  /** Posición de un invasor (esquina de arriba a la izquierda). */
  alienAt(c: number, r: number): Pixel {
    return { x: this.fx + c * 3, y: this.fy + r * 3 };
  }

  /** Índice del invasor vivo que ocupa ese píxel, o -1. */
  alienHit(x: number, y: number): number {
    for (let r = 0; r < this.cfg.rows; r++) {
      for (let c = 0; c < this.cfg.cols; c++) {
        const i = r * this.cfg.cols + c;
        if (!this.alive[i]) continue;
        const a = this.alienAt(c, r);
        if (x >= a.x && x < a.x + 2 && y >= a.y && y < a.y + 2) return i;
      }
    }
    return -1;
  }

  /** ¿El píxel es parte de la nave? */
  shipHit(x: number, y: number): boolean {
    const l = this.shipLeft;
    return (y === SHIP_Y && x === l + 1) || (y === SHIP_Y + 1 && x >= l && x <= l + 2);
  }

  start(): boolean {
    if (this.phase !== 'ready') return false;
    this.setPhase('playing');
    return true;
  }

  fire(): boolean {
    if (this.phase === 'ready') this.start();
    if (this.phase !== 'playing' || this.bullet) return false;
    this.bullet = { x: this.shipLeft + 1, y: SHIP_Y - 1 };
    this.bulletAcc = 0;
    return true;
  }

  /** Mantener o soltar una flecha. */
  hold(side: 'left' | 'right', down: boolean): void {
    if (down && this.phase === 'ready') this.start();
    this.held[side] = down;
  }

  /** Un empujón de golpe (deslizar en el celu). */
  nudge(dx: number): void {
    if (this.phase === 'ready') this.start();
    if (this.phase !== 'playing') return;
    this.shipX = Math.min(SIZE - 3, Math.max(0, this.shipX + dx));
  }

  releaseAll(): void {
    this.held = { left: false, right: false };
  }

  update(dtMs: number): void {
    this.phaseMs += dtMs;
    this.clockMs += dtMs;
    if (this.boom) {
      this.boom.ms += dtMs;
      if (this.boom.ms > 160) this.boom = null;
    }
    switch (this.phase) {
      case 'playing':
        this.play(dtMs);
        break;
      case 'hit':
        if (this.phaseMs >= this.cfg.hitMs) this.setPhase('playing');
        break;
      case 'wave':
        if (this.phaseMs >= this.cfg.waveMs) {
          this.wave++;
          this.newWave();
          this.setPhase('playing');
        }
        break;
      case 'dying':
        if (this.phaseMs >= this.cfg.deathMs) this.setPhase('over');
        break;
      default:
        break;
    }
  }

  private play(dtMs: number): void {
    const dt = dtMs / 1000;
    const move = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    this.shipX = Math.min(SIZE - 3, Math.max(0, this.shipX + move * this.cfg.shipSpeed * dt));

    if (this.bullet) {
      this.bulletAcc += dtMs;
      while (this.bullet && this.bulletAcc >= this.cfg.bulletMs) {
        this.bulletAcc -= this.cfg.bulletMs;
        this.bullet.y--;
        this.checkBullet();
      }
    }

    this.bombAcc += dtMs;
    while (this.bombAcc >= this.cfg.bombMs) {
      this.bombAcc -= this.cfg.bombMs;
      for (const b of this.bombs) b.y++;
      this.bombs = this.bombs.filter((b) => b.y < SIZE);
      if (this.bombs.some((b) => this.shipHit(b.x, b.y))) return this.shipDown();
      if (this.bullet) this.checkBullet();
    }

    this.bombSpawnAcc += dtMs;
    if (this.bombSpawnAcc >= this.bombEveryMs) {
      this.bombSpawnAcc = 0;
      this.dropBomb();
    }

    this.marchAcc += dtMs;
    if (this.marchAcc >= this.marchMs) {
      this.marchAcc = 0;
      this.march();
    }
  }

  private checkBullet(): void {
    const b = this.bullet;
    if (!b) return;
    if (b.y < 0) {
      this.bullet = null;
      return;
    }
    const hit = this.alienHit(b.x, b.y);
    if (hit >= 0) {
      this.alive[hit] = false;
      this.score += ROW_POINTS[Math.floor(hit / this.cfg.cols)] ?? 10;
      this.boom = { x: b.x, y: b.y, ms: 0 };
      this.bullet = null;
      if (this.remaining === 0) {
        this.bombs = [];
        this.setPhase('wave');
      }
      return;
    }
    // El disparo choca con las bombas y se anulan.
    const bomb = this.bombs.findIndex((m) => m.x === b.x && (m.y === b.y || m.y === b.y + 1));
    if (bomb >= 0) {
      this.bombs.splice(bomb, 1);
      this.bullet = null;
    }
  }

  private march(): void {
    this.frame ^= 1;
    const cols = [...Array(this.cfg.cols).keys()].filter((c) => [...Array(this.cfg.rows).keys()].some((r) => this.alive[r * this.cfg.cols + c]));
    if (cols.length === 0) return;
    const left = this.fx + Math.min(...cols) * 3;
    const right = this.fx + Math.max(...cols) * 3 + 1;
    if (left + this.dir < 0 || right + this.dir > SIZE - 1) {
      this.dir = -this.dir;
      this.fy++;
      if (this.bottomRow() >= SHIP_Y - 1) this.setPhase('dying');
    } else {
      this.fx += this.dir;
    }
  }

  /** Última fila ocupada por un invasor vivo. */
  bottomRow(): number {
    let bottom = -1;
    for (let r = 0; r < this.cfg.rows; r++) {
      for (let c = 0; c < this.cfg.cols; c++) if (this.alive[r * this.cfg.cols + c]) bottom = Math.max(bottom, this.alienAt(c, r).y + 1);
    }
    return bottom;
  }

  private dropBomb(): void {
    const shooters: Pixel[] = [];
    for (let c = 0; c < this.cfg.cols; c++) {
      for (let r = this.cfg.rows - 1; r >= 0; r--) {
        if (this.alive[r * this.cfg.cols + c]) {
          const a = this.alienAt(c, r);
          shooters.push({ x: a.x + (this.rng() < 0.5 ? 0 : 1), y: a.y + 2 });
          break;
        }
      }
    }
    if (shooters.length === 0) return;
    // Preferimos al que tiene la nave más cerca abajo: así las bombas son un peligro real.
    shooters.sort((a, b) => Math.abs(a.x - this.shipLeft - 1) - Math.abs(b.x - this.shipLeft - 1));
    const pick = this.rng() < 0.6 ? shooters[0] : shooters[Math.floor(this.rng() * shooters.length)];
    this.bombs.push({ ...pick });
  }

  private shipDown(): void {
    this.lives--;
    this.bombs = [];
    this.bullet = null;
    this.setPhase(this.lives <= 0 ? 'dying' : 'hit');
  }

  private newWave(): void {
    this.alive = Array(this.cfg.cols * this.cfg.rows).fill(true);
    this.fx = 0;
    this.fy = Math.min(1 + (this.wave - 1), 4);
    this.dir = 1;
    this.bullet = null;
    this.bombs = [];
    this.marchAcc = 0;
    this.bombSpawnAcc = 0;
  }

  private setPhase(phase: InvadersPhase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
