import { mulberry32, randomSeed } from '../../engine/random.ts';
import { BIRD_H, BIRD_HITBOX, BIRD_W } from './sprites.ts';

export { mulberry32 } from '../../engine/random.ts';

/** Todo lo que se puede ajustar del juego. Unidades: píxeles del favicon y segundos. */
export interface FlappyConfig {
  width: number;
  height: number;
  /** Filas de suelo abajo de todo. */
  groundRows: number;
  /** Columna fija del pájaro (borde izquierdo). */
  birdX: number;
  /** px/s² */
  gravity: number;
  /** Velocidad hacia arriba al aletear, px/s. */
  flapSpeed: number;
  /** Velocidad máxima de caída, px/s. */
  maxFall: number;
  pipeWidth: number;
  /** Borde de 1 px más ancho en la boca del tubo (se dibuja y choca). */
  pipeLip: boolean;
  /** Alto del hueco al empezar y mínimo al que llega. */
  gapStart: number;
  gapMin: number;
  /** Cada cuántos puntos se achica el hueco 1 px. */
  gapShrinkEvery: number;
  /** Distancia entre tubos (borde izquierdo a borde izquierdo). */
  pipeSpacing: number;
  /** Velocidad de avance, px/s. Sube `speedGain` por punto hasta `speedMax`. */
  speedStart: number;
  speedMax: number;
  speedGain: number;
  /** Diferencia máxima de altura entre huecos seguidos. */
  maxGapJump: number;
  /** Dónde aparece el primer tubo (fuera de pantalla, a la derecha). */
  firstPipeAt: number;
  /** Tiempo mínimo en la pantalla de game over antes de aceptar "reiniciar". */
  restartDelayMs: number;
}

export const FLAPPY_DEFAULTS: FlappyConfig = {
  width: 16,
  height: 16,
  groundRows: 2,
  birdX: 3,
  gravity: 60,
  flapSpeed: 16,
  maxFall: 20,
  pipeWidth: 3,
  pipeLip: true,
  gapStart: 8,
  gapMin: 6,
  gapShrinkEvery: 15,
  pipeSpacing: 12,
  speedStart: 7,
  speedMax: 10,
  speedGain: 0.1,
  maxGapJump: 3,
  firstPipeAt: 22,
  restartDelayMs: 350,
};

export type Phase = 'ready' | 'playing' | 'dying' | 'over';

export interface Pipe {
  x: number;
  gapTop: number;
  gap: number;
  scored: boolean;
}

/** Al chocar: tiempo congelado (sacudón + destello) antes de que el pájaro caiga. */
export const DYING_FREEZE_MS = 320;
const DYING_MIN_MS = 650;

/**
 * Lógica pura del Flappy (sin DOM): se puede testear y simular en Node.
 * Física en subpíxeles; el dibujo y la colisión usan la posición redondeada,
 * así lo que ves es exactamente lo que choca.
 */
export class FlappyGame {
  readonly cfg: FlappyConfig;
  phase: Phase = 'ready';
  /** ms desde que empezó la fase actual. */
  phaseMs = 0;
  /** ms desde que se creó el juego (para animaciones que no se reinician). */
  clockMs = 0;
  birdY = 0;
  vy = 0;
  pipes: Pipe[] = [];
  /** px recorridos (anima el suelo). */
  scroll = 0;
  score = 0;
  sinceFlapMs = Infinity;
  private readonly rng: () => number;

  constructor(cfg: Partial<FlappyConfig> = {}, seed = randomSeed()) {
    this.cfg = { ...FLAPPY_DEFAULTS, ...cfg };
    this.rng = mulberry32(seed);
    this.reset();
  }

  get groundTop(): number {
    return this.cfg.height - this.cfg.groundRows;
  }

  /** Fila (entera) donde se dibuja el borde de arriba del pájaro. */
  get birdRow(): number {
    return Math.round(this.birdY);
  }

  get speed(): number {
    return Math.min(this.cfg.speedMax, this.cfg.speedStart + this.score * this.cfg.speedGain);
  }

  get canRestart(): boolean {
    return this.phase === 'over' && this.phaseMs >= this.cfg.restartDelayMs;
  }

  reset(): void {
    this.setPhase('ready');
    this.birdY = this.restY();
    this.vy = 0;
    this.pipes = [];
    this.score = 0;
    this.sinceFlapMs = Infinity;
  }

  /** Aletea. En la pantalla inicial además arranca la partida. Devuelve false si no hizo nada. */
  flap(): boolean {
    if (this.phase === 'ready') {
      this.setPhase('playing');
      this.spawn(this.cfg.firstPipeAt);
    } else if (this.phase !== 'playing') {
      return false;
    }
    this.vy = -this.cfg.flapSpeed;
    this.sinceFlapMs = 0;
    return true;
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    this.phaseMs += dtMs;
    this.clockMs += dtMs;
    this.sinceFlapMs += dtMs;

    switch (this.phase) {
      case 'ready':
        this.scroll += this.cfg.speedStart * dt;
        this.birdY = this.restY() + Math.sin((this.phaseMs / 900) * Math.PI * 2) * 0.9;
        break;
      case 'playing':
        this.fall(dt);
        this.advance(dt);
        if (this.collides()) this.setPhase('dying');
        break;
      case 'dying':
        if (this.phaseMs > DYING_FREEZE_MS) this.fall(dt);
        if (this.onGround() && this.phaseMs > DYING_MIN_MS) this.setPhase('over');
        break;
      case 'over':
        break;
    }
  }

  /** ¿El pájaro (en su posición dibujada) pisa tubo o suelo? */
  collides(): boolean {
    const top = this.birdRow;
    for (let y = 0; y < BIRD_H; y++) {
      for (let x = 0; x < BIRD_W; x++) {
        if (BIRD_HITBOX[y][x] !== '#') continue;
        const py = top + y;
        if (py >= this.groundTop || this.pipeAt(this.cfg.birdX + x, py)) return true;
      }
    }
    return false;
  }

  /** ¿Hay tubo en el píxel (x, y)? Misma geometría que dibuja el render. */
  pipeAt(x: number, y: number): boolean {
    if (y >= this.groundTop) return false;
    const w = this.cfg.pipeWidth;
    for (const p of this.pipes) {
      const left = Math.round(p.x);
      const bottom = p.gapTop + p.gap;
      if (x >= left && x < left + w && (y < p.gapTop || y >= bottom)) return true;
      if (this.cfg.pipeLip && x >= left - 1 && x <= left + w && (y === p.gapTop - 1 || y === bottom)) return true;
    }
    return false;
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }

  private restY(): number {
    return (this.groundTop - BIRD_H) / 2;
  }

  private onGround(): boolean {
    return this.birdY >= this.groundTop - BIRD_H - 1e-6;
  }

  private fall(dt: number): void {
    this.vy = Math.min(this.vy + this.cfg.gravity * dt, this.cfg.maxFall);
    this.birdY += this.vy * dt;
    if (this.birdY < 0) {
      this.birdY = 0;
      if (this.vy < 0) this.vy = 0;
    }
    const floor = this.groundTop - BIRD_H;
    if (this.phase === 'dying' && this.birdY > floor) {
      this.birdY = floor;
      this.vy = 0;
    }
  }

  private advance(dt: number): void {
    const { pipeWidth, pipeSpacing, width, birdX } = this.cfg;
    const step = this.speed * dt;
    this.scroll += step;
    for (const p of this.pipes) p.x -= step;
    this.pipes = this.pipes.filter((p) => p.x + pipeWidth + 1 >= 0);
    const last = this.pipes[this.pipes.length - 1];
    if (!last) this.spawn(width + 2);
    else if (last.x + pipeSpacing <= width + 1) this.spawn(last.x + pipeSpacing);
    for (const p of this.pipes) {
      // Se suma cuando el centro del pájaro pasa el centro del tubo.
      if (!p.scored && p.x + pipeWidth / 2 < birdX + BIRD_W / 2) {
        p.scored = true;
        this.score++;
      }
    }
  }

  private spawn(x: number): void {
    const { gapStart, gapMin, gapShrinkEvery, maxGapJump } = this.cfg;
    const gap = Math.max(gapMin, gapStart - Math.floor(this.score / gapShrinkEvery));
    // Siempre queda al menos boca + 1 fila de tubo arriba y abajo.
    let lo = 2;
    let hi = this.groundTop - gap - 2;
    const last = this.pipes[this.pipes.length - 1];
    if (last) {
      lo = Math.max(lo, last.gapTop - maxGapJump);
      hi = Math.min(hi, last.gapTop + maxGapJump);
    }
    if (hi < lo) hi = lo;
    const gapTop = lo + Math.floor(this.rng() * (hi - lo + 1));
    this.pipes.push({ x, gapTop, gap, scored: false });
  }
}
