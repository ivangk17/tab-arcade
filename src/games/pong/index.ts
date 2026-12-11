import type { Action, InputSource } from '../../engine/input.ts';
import type { PixelBuffer } from '../../engine/pixels.ts';
import type { ScoreBook } from '../../engine/storage.ts';
import type { FrameInfo, GameResult, MirrorView, TabGame } from '../types.ts';
import { courtText, drawPongIcon, drawPongMirror, pongMirrorSize } from './render.ts';
import { PongGame, type PongConfig } from './pong.ts';

export interface PongTabOptions {
  /** Largo de la cancha en caracteres Braille. */
  chars?: number;
  /** Agrega puntos y vidas al final del título (si el favicon no se actualiza). */
  scoreInTitle?: boolean;
  config?: Partial<PongConfig>;
  seed?: number;
}

/** Pong en el título: tu paleta a la izquierda, la CPU a la derecha. El favicon lleva los puntos y las vidas. */
export class PongTab implements TabGame {
  readonly id = 'pong';
  readonly name = 'Pong';
  readonly needs = { icon: false, title: true };
  readonly hint = { keys: '↑ ↓ mover la paleta (la de la izquierda) · P pausa · Esc salir', touch: 'Deslizá ↑ ↓ para mover la paleta' };
  readonly stepMs = 1000 / 60;
  readonly game: PongGame;
  readonly mirror: MirrorView;
  private readonly book: ScoreBook;
  private readonly scoreInTitle: boolean;
  private recorded = false;
  private newRecord = false;

  constructor(book: ScoreBook, opts: PongTabOptions = {}) {
    this.book = book;
    this.scoreInTitle = opts.scoreInTitle ?? false;
    const chars = Math.min(40, Math.max(4, Math.round(opts.chars ?? 12)));
    this.game = new PongGame({ ...opts.config, cols: chars * 2 }, opts.seed);
    const { width, height } = pongMirrorSize(this.game);
    this.mirror = { width, height, draw: (buf, info) => drawPongMirror(buf, this.game, info.paused) };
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
      if (g.phase === 'over' && g.canRestart) this.reset();
      else g.start();
      return;
    }
    if (action === 'up') g.move(-1);
    if (action === 'down') g.move(1);
  }

  onResume(): void {
    this.game.holdOn();
  }

  result(): GameResult | null {
    return this.game.phase === 'over' ? { score: this.game.score, newRecord: this.newRecord } : null;
  }

  drawIcon(buf: PixelBuffer, info: FrameInfo): void {
    const best = this.book.best(this.id);
    drawPongIcon(buf, this.game, {
      paused: info.paused,
      newRecord: this.newRecord,
      beatingRecord: !this.recorded && best > 0 && this.game.score > best,
    });
  }

  title(info: FrameInfo): string {
    const g = this.game;
    if (g.phase === 'over') {
      return this.newRecord
        ? `🏆 Récord: ${g.score} — espacio para reiniciar`
        : `💀 Score: ${g.score} — espacio para reiniciar`;
    }
    let t = courtText(g);
    if (info.paused) t = `⏸${t}`;
    if (this.scoreInTitle && g.phase !== 'ready') t += ` ${g.score} ${'♥'.repeat(Math.max(0, g.lives))}`;
    return t;
  }
}
