import type { Action, InputSource } from '../../engine/input.ts';
import type { PixelBuffer } from '../../engine/pixels.ts';
import type { ScoreBook } from '../../engine/storage.ts';
import { pausedTitle } from '../common/text.ts';
import type { FrameInfo, GameResult, TabGame } from '../types.ts';
import { InvadersGame, type InvadersConfig } from './invaders.ts';
import { drawInvaders } from './render.ts';

/** Space Invaders en el favicon. El título lleva puntos, vidas y la oleada. */
export class InvadersTab implements TabGame {
  readonly id = 'invaders';
  readonly name = 'Invaders';
  readonly needs = { icon: true, title: false };
  readonly hint = { keys: '← → mover (mantené) · Espacio disparar · P pausa · Esc salir', touch: 'Deslizá ← → para mover, tocá para disparar' };
  readonly stepMs = 1000 / 60;
  readonly game: InvadersGame;
  private readonly book: ScoreBook;
  private recorded = false;
  private newRecord = false;

  constructor(book: ScoreBook, cfg: Partial<InvadersConfig> = {}, seed?: number) {
    this.book = book;
    this.game = new InvadersGame(cfg, seed);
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
    if (g.phase === 'over') {
      if (action === 'primary' && g.canRestart) this.reset();
      return;
    }
    if (action === 'primary' || action === 'up') g.fire();
    else if (action === 'left' || action === 'right') {
      if (source === 'swipe') g.nudge(action === 'left' ? -4 : 4);
      else g.hold(action, true);
    }
  }

  release(action: Action): void {
    if (action === 'left' || action === 'right') this.game.hold(action, false);
  }

  onResume(): void {
    // Si soltaste la flecha mientras estaba en pausa, el keyup nunca llegó.
    this.game.releaseAll();
  }

  result(): GameResult | null {
    return this.game.phase === 'over' ? { score: this.game.score, newRecord: this.newRecord } : null;
  }

  drawIcon(buf: PixelBuffer, info: FrameInfo): void {
    drawInvaders(buf, this.game, { paused: info.paused, newRecord: this.newRecord });
  }

  title(info: FrameInfo): string {
    const g = this.game;
    if (info.paused) return pausedTitle(info);
    switch (g.phase) {
      case 'ready':
        return '👾 ← → mover · espacio disparar';
      case 'over':
        return this.newRecord
          ? `🏆 Récord: ${g.score} — espacio para reiniciar`
          : `💀 Score: ${g.score} — espacio para reiniciar`;
      case 'wave':
        return `👾 ${g.score} · ¡oleada ${g.wave + 1}!`;
      default:
        return `👾 ${g.score} ${'♥'.repeat(Math.max(0, g.lives))}${g.wave > 1 ? ` · oleada ${g.wave}` : ''}`;
    }
  }
}
