import type { Action, InputSource } from '../../engine/input.ts';
import type { PixelBuffer } from '../../engine/pixels.ts';
import type { ScoreBook } from '../../engine/storage.ts';
import type { FrameInfo, GameResult, MirrorView, TabGame } from '../types.ts';
import { drawTetrisIcon, drawTetrisMirror, tetrisMirrorSize, wellText } from './render.ts';
import { TetrisGame, type TetrisConfig } from './tetris.ts';

export interface TetrisTabOptions {
  /** Largo del pozo en caracteres Braille (cada uno son 2 columnas). */
  chars?: number;
  /** Agrega el puntaje al final del título (navegadores donde el favicon no se actualiza). */
  scoreInTitle?: boolean;
  config?: Partial<TetrisConfig>;
  seed?: number;
}

/**
 * Adaptador del Tetris de costado: el pozo va en el título; el favicon muestra la próxima pieza y, al borrar, el puntaje.
 * Teclado: ↑ ↓ mueven, → rota, ← baja un paso, espacio la tira al fondo.
 * Celular: deslizar ↑ ↓ mueve, ← la tira al fondo, tocar rota.
 */
export class TetrisTab implements TabGame {
  readonly id = 'tetris';
  readonly name = 'Tetris';
  readonly needs = { icon: false, title: true };
  readonly hint = { keys: '↑ ↓ mover · → rotar · ← bajar · Espacio al fondo · el favicon muestra la próxima', touch: 'Deslizá ↑ ↓ para mover, ← para tirar, tocá para rotar' };
  readonly stepMs = 1000 / 60;
  readonly game: TetrisGame;
  readonly mirror: MirrorView;
  private readonly book: ScoreBook;
  private readonly scoreInTitle: boolean;
  private recorded = false;
  private newRecord = false;

  constructor(book: ScoreBook, opts: TetrisTabOptions = {}) {
    this.book = book;
    this.scoreInTitle = opts.scoreInTitle ?? false;
    const chars = Math.min(40, Math.max(4, Math.round(opts.chars ?? 12)));
    this.game = new TetrisGame({ ...opts.config, cols: chars * 2 }, opts.seed);
    const { width, height } = tetrisMirrorSize(this.game);
    this.mirror = { width, height, draw: (buf, info) => drawTetrisMirror(buf, this.game, info.paused) };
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
    const g = this.game;
    if (source === 'tap') return; // en el celu se rota al soltar, así deslizar no rota
    if (g.phase === 'over') {
      if (action === 'primary' && g.canRestart) this.reset();
      return;
    }
    const touch = source === 'swipe' || source === 'release';
    switch (action) {
      case 'primary':
        if (touch) g.rotate();
        else g.hardDrop();
        break;
      case 'up':
        g.shift(-1);
        break;
      case 'down':
        g.shift(1);
        break;
      case 'right':
        g.rotate();
        break;
      case 'left':
        if (touch) g.hardDrop();
        else g.softDrop();
        break;
    }
  }

  onResume(): void {
    this.game.holdOn();
  }

  result(): GameResult | null {
    return this.game.phase === 'over' ? { score: this.game.score, newRecord: this.newRecord } : null;
  }

  drawIcon(buf: PixelBuffer, info: FrameInfo): void {
    const best = this.book.best(this.id);
    drawTetrisIcon(buf, this.game, {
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
    let t = wellText(g);
    if (info.paused) t = `⏸${t}`;
    if (this.scoreInTitle && g.phase !== 'ready') t += ` ${g.score}`;
    return t;
  }
}
