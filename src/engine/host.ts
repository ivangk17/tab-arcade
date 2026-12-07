import type { FrameInfo, TabGame } from '../games/types.ts';
import type { Action, InputSource } from './input.ts';
import { FixedLoop } from './loop.ts';
import { PixelBuffer } from './pixels.ts';
import type { TabScreen } from './tab-screen.ts';

export type HostState =
  | { kind: 'idle' }
  | { kind: 'playing'; game: TabGame }
  | { kind: 'paused'; game: TabGame; reason: string };

export interface HostEvents {
  /** Cada cuadro para el espejo de la página: la vista propia del juego o, si no tiene, el favicon. */
  onFrame?(buf: PixelBuffer): void;
  onState?(state: HostState): void;
}

/** Une juego + loop + pestaña. Maneja pausa y la salida (que devuelve título y favicon). */
export class GameHost {
  private readonly screen: TabScreen;
  private readonly events: HostEvents;
  private readonly icon: PixelBuffer;
  private mirrorBuf: PixelBuffer | null = null;
  private game: TabGame | null = null;
  private loop: FixedLoop | null = null;
  private pauseReason: string | null = null;

  constructor(screen: TabScreen, events: HostEvents = {}) {
    this.screen = screen;
    this.events = events;
    this.icon = new PixelBuffer(screen.size, screen.size);
  }

  get isActive(): boolean {
    return this.game !== null;
  }

  get current(): TabGame | null {
    return this.game;
  }

  get state(): HostState {
    if (!this.game) return { kind: 'idle' };
    if (this.pauseReason !== null) return { kind: 'paused', game: this.game, reason: this.pauseReason };
    return { kind: 'playing', game: this.game };
  }

  start(game: TabGame): void {
    this.stop();
    this.game = game;
    this.pauseReason = null;
    this.mirrorBuf = game.mirror ? new PixelBuffer(game.mirror.width, game.mirror.height) : null;
    game.reset();
    this.screen.claim();
    this.loop = new FixedLoop(game.stepMs, {
      update: (dt) => game.update(dt),
      render: () => this.render(),
    });
    this.loop.start();
    this.render();
    this.emit();
  }

  /** Sale del juego y devuelve el título y el favicon originales. */
  stop(): void {
    if (!this.game) return;
    this.loop?.stop();
    this.loop = null;
    this.game = null;
    this.mirrorBuf = null;
    this.pauseReason = null;
    this.screen.release();
    this.emit();
  }

  pause(reason: string): void {
    if (!this.game || this.pauseReason !== null) return;
    this.pauseReason = reason;
    this.loop?.stop();
    this.render();
    this.emit();
  }

  resume(): void {
    const game = this.game;
    if (!game || this.pauseReason === null) return;
    this.pauseReason = null;
    game.onResume?.();
    this.loop?.start();
    this.render();
    this.emit();
  }

  action(action: Action, source: InputSource = 'key'): void {
    const game = this.game;
    if (!game) return;
    if (action === 'exit') return this.stop();
    // La tecla que saca de la pausa no cuenta como jugada: así no te morís al volver.
    if (this.pauseReason !== null) return this.resume();
    if (action === 'pause') return this.pause('manual');
    game.action(action, source);
    this.render();
  }

  /** Se soltó una tecla: llega aunque esté en pausa, así no queda "trabada". */
  release(action: Action): void {
    this.game?.release?.(action);
  }

  private render(): void {
    const game = this.game;
    if (!game) return;
    const info: FrameInfo = { paused: this.pauseReason !== null };
    this.screen.setTitle(game.title(info));
    if (game.drawIcon) {
      game.drawIcon(this.icon, info);
      this.screen.presentIcon(this.icon);
    }
    if (!this.events.onFrame) return;
    if (game.mirror && this.mirrorBuf) {
      game.mirror.draw(this.mirrorBuf, info);
      this.events.onFrame(this.mirrorBuf);
    } else if (game.drawIcon) {
      this.events.onFrame(this.icon);
    }
  }

  private emit(): void {
    this.events.onState?.(this.state);
  }
}
