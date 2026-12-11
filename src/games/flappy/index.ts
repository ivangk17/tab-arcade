import type { Action, InputSource } from '../../engine/input.ts';
import type { PixelBuffer } from '../../engine/pixels.ts';
import type { ScoreBook } from '../../engine/storage.ts';
import { pausedTitle } from '../common/text.ts';
import type { FrameInfo, GameResult, TabGame } from '../types.ts';
import { FlappyGame, type FlappyConfig } from './flappy.ts';
import { drawFlappy } from './render.ts';

/** Adaptador: conecta la lógica del Flappy con el host (favicon, título, récords). */
export class FlappyTab implements TabGame {
  readonly id = 'flappy';
  readonly name = 'Flappy';
  readonly needs = { icon: true, title: false };
  readonly hint = { keys: 'Espacio para volar · P pausa · Esc salir', touch: 'Tocá la pantalla para volar' };
  readonly stepMs = 1000 / 60;
  readonly game: FlappyGame;
  private readonly book: ScoreBook;
  private recorded = false;
  private newRecord = false;

  constructor(book: ScoreBook, cfg: Partial<FlappyConfig> = {}) {
    this.book = book;
    this.game = new FlappyGame(cfg);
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
    // Un deslizamiento ya aleteó al apoyar el dedo: la dirección de después no cuenta.
    if (source === 'swipe' || source === 'release') return;
    if (action !== 'primary' && action !== 'up') return;
    if (this.game.phase === 'over') {
      if (this.game.canRestart) this.reset();
      return;
    }
    this.game.flap();
  }

  result(): GameResult | null {
    return this.game.phase === 'over' ? { score: this.game.score, newRecord: this.newRecord } : null;
  }

  drawIcon(buf: PixelBuffer, info: FrameInfo): void {
    drawFlappy(buf, this.game, { paused: info.paused, newRecord: this.newRecord });
  }

  title(info: FrameInfo): string {
    const g = this.game;
    const best = this.book.best(this.id);
    if (info.paused) return pausedTitle(info);
    switch (g.phase) {
      case 'ready':
        return best > 0 ? `▶ Espacio para volar · récord ${best}` : '▶ Espacio para volar';
      case 'playing':
        if (best === 0) return String(g.score);
        return g.score > best ? `${g.score} · ¡récord!` : `${g.score} · récord ${best}`;
      case 'dying':
      case 'over':
        return this.newRecord
          ? `🏆 Récord: ${g.score} — espacio para reiniciar`
          : `💀 Score: ${g.score} — espacio para reiniciar`;
    }
  }
}
