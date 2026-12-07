import { mulberry32, randomSeed } from '../../engine/random.ts';

export interface PongConfig {
  /** Largo de la cancha (par: 2 columnas por carácter Braille). La columna 0 es tu paleta, la última la de la CPU. */
  cols: number;
  /** Alto: 4, lo que entra en un carácter Braille. */
  rows: number;
  /** Alto de las paletas. */
  paddle: number;
  /** ms por paso de la pelota al sacar; se acelera `ballGainMs` por golpe hasta `ballMinMs`. */
  ballStartMs: number;
  ballMinMs: number;
  ballGainMs: number;
  /** Cada cuánto se mueve la CPU (baja con tus puntos). */
  cpuStartMs: number;
  cpuMinMs: number;
  cpuGainMs: number;
  /** Probabilidad de que la CPU calcule mal un tiro (baja con tus puntos): sin esto, nunca le harías un punto. */
  cpuErrorStart: number;
  cpuErrorMin: number;
  lives: number;
  /** Pausa antes de cada saque. */
  serveMs: number;
  deathMs: number;
  restartDelayMs: number;
  resumeGraceMs: number;
}

export const PONG_DEFAULTS: PongConfig = {
  cols: 24,
  rows: 4,
  paddle: 2,
  ballStartMs: 115,
  ballMinMs: 60,
  ballGainMs: 6,
  cpuStartMs: 200,
  cpuMinMs: 110,
  cpuGainMs: 8,
  cpuErrorStart: 0.4,
  cpuErrorMin: 0.15,
  lives: 3,
  serveMs: 700,
  deathMs: 900,
  restartDelayMs: 350,
  resumeGraceMs: 500,
};

export type PongPhase = 'ready' | 'serving' | 'playing' | 'dying' | 'over';

export interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/**
 * Pong contra la CPU, lógica pura. Cada punto tuyo suma; cada punto de la CPU te saca una vida.
 * Con 3 vidas menos, se termina. La CPU se pone más rápida y precisa a medida que sumás.
 */
export class PongGame {
  readonly cfg: PongConfig;
  phase: PongPhase = 'ready';
  phaseMs = 0;
  clockMs = 0;
  /** Fila de arriba de cada paleta. */
  playerY = 1;
  cpuY = 1;
  ball: Ball = { x: 0, y: 0, dx: 1, dy: 1 };
  score = 0;
  lives = 0;
  /** Golpes en el peloteo actual (acelera la pelota). */
  rally = 0;
  /** Último punto: para que el favicon festeje o se lamente. */
  lastPoint: 'player' | 'cpu' | null = null;
  sincePointMs = Infinity;
  private ballAcc = 0;
  private cpuAcc = 0;
  private cpuTarget = 1;
  private readonly rng: () => number;

  constructor(cfg: Partial<PongConfig> = {}, seed = randomSeed()) {
    this.cfg = { ...PONG_DEFAULTS, ...cfg };
    if (this.cfg.cols % 2 !== 0 || this.cfg.cols < 8) throw new Error('cols tiene que ser par y al menos 8');
    this.rng = mulberry32(seed);
    this.reset();
  }

  get ballMs(): number {
    return Math.max(this.cfg.ballMinMs, this.cfg.ballStartMs - this.rally * this.cfg.ballGainMs);
  }

  get cpuMs(): number {
    return Math.max(this.cfg.cpuMinMs, this.cfg.cpuStartMs - this.score * this.cfg.cpuGainMs);
  }

  get cpuError(): number {
    return Math.max(this.cfg.cpuErrorMin, this.cfg.cpuErrorStart - this.score * 0.02);
  }

  get canRestart(): boolean {
    return this.phase === 'over' && this.phaseMs >= this.cfg.restartDelayMs;
  }

  reset(): void {
    this.score = 0;
    this.lives = this.cfg.lives;
    this.playerY = this.cpuY = Math.floor((this.cfg.rows - this.cfg.paddle) / 2);
    this.lastPoint = null;
    this.sincePointMs = Infinity;
    this.placeBall(1);
    this.setPhase('ready');
  }

  start(): boolean {
    if (this.phase !== 'ready') return false;
    this.serve(1);
    return true;
  }

  /** Mueve tu paleta: -1 arriba, +1 abajo. En "listo" además arranca. */
  move(dy: number): boolean {
    if (this.phase === 'ready') this.start();
    if (this.phase === 'dying' || this.phase === 'over') return false;
    const y = Math.min(this.cfg.rows - this.cfg.paddle, Math.max(0, this.playerY + dy));
    if (y === this.playerY) return false;
    this.playerY = y;
    return true;
  }

  holdOn(ms = this.cfg.resumeGraceMs): void {
    this.ballAcc = Math.min(this.ballAcc, 0) - ms;
  }

  covers(top: number, y: number): boolean {
    return y >= top && y < top + this.cfg.paddle;
  }

  update(dtMs: number): void {
    this.phaseMs += dtMs;
    this.clockMs += dtMs;
    this.sincePointMs += dtMs;
    switch (this.phase) {
      case 'serving':
        this.moveCpu(dtMs);
        if (this.phaseMs >= this.cfg.serveMs) {
          this.setPhase('playing');
          this.ballAcc = 0;
        }
        break;
      case 'playing':
        this.moveCpu(dtMs);
        this.ballAcc += dtMs;
        while (this.phase === 'playing' && this.ballAcc >= this.ballMs) {
          this.ballAcc -= this.ballMs;
          this.stepBall();
        }
        break;
      case 'dying':
        if (this.phaseMs >= this.cfg.deathMs) this.setPhase('over');
        break;
      default:
        break;
    }
  }

  private stepBall(): void {
    const { cols, rows } = this.cfg;
    const b = this.ball;
    let ny = b.y + b.dy;
    if (ny < 0 || ny >= rows) {
      b.dy = -b.dy;
      ny = b.y + b.dy;
    }
    const nx = b.x + b.dx;
    if (nx === 0 || nx === cols - 1) {
      const mine = nx === 0;
      const top = mine ? this.playerY : this.cpuY;
      // A vos te damos un poco de perdón: vale si la paleta cubre la fila de donde viene la pelota o a la que va.
      // La CPU tiene que cubrir exactamente la fila a la que llega.
      if (this.covers(top, ny) || (mine && this.covers(top, b.y))) {
        b.dx = -b.dx;
        b.dy = this.bounceDy(top, this.covers(top, ny) ? ny : b.y);
        this.rally++;
        if (!mine) this.planCpu();
        else this.aimCpu();
        return;
      }
      this.point(mine ? 'cpu' : 'player');
      return;
    }
    b.x = nx;
    b.y = ny;
  }

  /** Pegarle con el borde de la paleta la manda en diagonal hacia ese lado; a veces sale derecha. */
  private bounceDy(top: number, y: number): number {
    if (this.rng() < 0.2) return 0;
    const dy = y === top ? -1 : 1;
    if (this.ball.y + dy < 0 || this.ball.y + dy >= this.cfg.rows) return -dy;
    return dy;
  }

  private point(who: 'player' | 'cpu'): void {
    this.lastPoint = who;
    this.sincePointMs = 0;
    if (who === 'player') {
      this.score++;
    } else {
      this.lives--;
      if (this.lives <= 0) {
        this.setPhase('dying');
        return;
      }
    }
    // Saca el que recibió el punto en contra: la pelota va hacia él.
    this.serve(who === 'player' ? 1 : -1);
  }

  private serve(dx: number): void {
    this.placeBall(dx);
    this.rally = 0;
    this.setPhase('serving');
    if (dx > 0) this.aimCpu();
    else this.cpuTarget = 1;
  }

  private placeBall(dx: number): void {
    this.ball = {
      x: this.cfg.cols / 2,
      y: 1 + Math.floor(this.rng() * (this.cfg.rows - 2)),
      dx,
      dy: this.rng() < 0.5 ? -1 : 1,
    };
  }

  /** La pelota viene hacia la CPU: calcula dónde va a llegar (y a veces le pifia). */
  private aimCpu(): void {
    let y = this.predictY();
    if (this.rng() < this.cpuError) y = y >= 2 ? y - 2 : y + 2;
    this.cpuTarget = Math.min(this.cfg.rows - this.cfg.paddle, Math.max(0, y - 1));
  }

  /** La pelota se va: la CPU vuelve al medio. */
  private planCpu(): void {
    this.cpuTarget = Math.floor((this.cfg.rows - this.cfg.paddle) / 2);
  }

  /** Fila en la que la pelota llega a la última columna, con rebotes. */
  predictY(): number {
    const { cols, rows } = this.cfg;
    let { x, y, dy } = this.ball;
    while (x < cols - 2) {
      if (y + dy < 0 || y + dy >= rows) dy = -dy;
      y += dy;
      x++;
    }
    return y;
  }

  private moveCpu(dtMs: number): void {
    this.cpuAcc += dtMs;
    if (this.cpuAcc < this.cpuMs) return;
    this.cpuAcc = 0;
    if (this.cpuY < this.cpuTarget) this.cpuY++;
    else if (this.cpuY > this.cpuTarget) this.cpuY--;
  }

  private setPhase(phase: PongPhase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
