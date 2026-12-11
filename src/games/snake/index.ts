import type { Action, InputSource } from '../../engine/input.ts';
import type { PixelBuffer } from '../../engine/pixels.ts';
import type { ScoreBook } from '../../engine/storage.ts';
import type { FrameInfo, GameResult, MirrorView, TabGame } from '../types.ts';
import { boardText, drawSnakeIcon, drawSnakeMirror, mirrorSize } from './render.ts';
import { SnakeGame, type SnakeConfig } from './snake.ts';

/**
 * Anchos de tablero en caracteres Braille (cada uno son 2 columnas) que ofrecía el menú viejo.
 * Hoy el ancho se ajusta jugando (BOARD en main.ts); esto queda para el ancho por defecto
 * y para traducir lo que tenía guardado quien eligió chico / normal / grande.
 */
export const SNAKE_SIZES = { chico: 8, normal: 12, grande: 16 } as const;
export type SnakeSize = keyof typeof SNAKE_SIZES;

export interface SnakeTabOptions {
  /** Ancho del tablero en caracteres (cada carácter = 2 columnas). */
  chars?: number;
  /** Agrega el puntaje al final del título (para navegadores donde el favicon no se actualiza). */
  scoreInTitle?: boolean;
  config?: Partial<SnakeConfig>;
  seed?: number;
}

/** Adaptador: el tablero va en el título, el puntaje en el favicon. */
export class SnakeTab implements TabGame {
  readonly id = 'snake';
  readonly name = 'Snake';
  readonly needs = { icon: false, title: true };
  readonly hint = { keys: 'Flechas para moverte · P pausa · Esc salir', touch: 'Deslizá para moverte' };
  readonly stepMs = 1000 / 60;
  readonly game: SnakeGame;
  readonly mirror: MirrorView;
  private readonly book: ScoreBook;
  private readonly scoreInTitle: boolean;
  private recorded = false;
  private newRecord = false;

  constructor(book: ScoreBook, opts: SnakeTabOptions = {}) {
    this.book = book;
    this.scoreInTitle = opts.scoreInTitle ?? false;
    const chars = Math.round(opts.chars ?? SNAKE_SIZES.normal);
    this.game = new SnakeGame({ ...opts.config, cols: Math.min(40, Math.max(4, chars)) * 2 }, opts.seed);
    const { width, height } = mirrorSize(this.game);
    this.mirror = { width, height, draw: (buf, info) => drawSnakeMirror(buf, this.game, info.paused) };
  }

  reset(): void {
    this.game.reset();
    this.recorded = false;
    this.newRecord = false;
  }

  update(stepMs: number): void {
    this.game.update(stepMs);
    const ended = this.game.phase === 'dying' || this.game.phase === 'over';
    if (ended && !this.recorded) {
      this.recorded = true;
      this.newRecord = this.book.submit(this.id, this.game.score);
    }
  }

  action(action: Action, source: InputSource): void {
    if (source === 'release') return;
    const g = this.game;
    if (action === 'primary') {
      if (g.phase === 'over') {
        if (g.canRestart) this.reset();
      } else {
        g.start();
      }
      return;
    }
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') g.turn(action);
  }

  onResume(): void {
    this.game.holdOn();
  }

  result(): GameResult | null {
    return this.game.phase === 'over' ? { score: this.game.score, newRecord: this.newRecord } : null;
  }

  drawIcon(buf: PixelBuffer, info: FrameInfo): void {
    const best = this.book.best(this.id);
    drawSnakeIcon(buf, this.game, {
      paused: info.paused,
      newRecord: this.newRecord,
      beatingRecord: !this.recorded && best > 0 && this.game.score > best,
    });
  }

  title(info: FrameInfo): string {
    const g = this.game;
    if (g.phase === 'over') {
      if (g.won) return `🏆 ¡Llenaste el tablero! ${g.score} — espacio para reiniciar`;
      return this.newRecord
        ? `🏆 Récord: ${g.score} — espacio para reiniciar`
        : `💀 Score: ${g.score} — espacio para reiniciar`;
    }
    // Solo el tablero: cualquier texto extra competiría por el poco ancho que tiene la pestaña.
    let t = boardText(g);
    if (info.paused) t = `⏸${t}`;
    if (this.scoreInTitle && g.phase !== 'ready') t += ` ${g.score}`;
    return t;
  }
}
