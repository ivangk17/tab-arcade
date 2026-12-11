import type { FrameInfo, GameResult, TabGame } from '../games/types.ts';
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
  /** Terminó la partida (con el resultado), o arrancó otra o se salió del juego (null). */
  onResult?(result: GameResult | null, game: TabGame | null): void;
}

export interface HostOptions {
  /** ¿La página tiene el foco del teclado? Por defecto, sí. En el navegador: () => document.hasFocus(). */
  hasFocus?(): boolean;
}

/** Une juego + loop + pestaña. Maneja pausa y la salida (que devuelve título y favicon). */
export class GameHost {
  private readonly screen: TabScreen;
  private readonly events: HostEvents;
  private readonly hasFocus: () => boolean;
  private readonly icon: PixelBuffer;
  private mirrorBuf: PixelBuffer | null = null;
  private game: TabGame | null = null;
  private loop: FixedLoop | null = null;
  private pauseReason: string | null = null;
  private lastResult: GameResult | null = null;

  constructor(screen: TabScreen, events: HostEvents = {}, opts: HostOptions = {}) {
    this.screen = screen;
    this.events = events;
    this.hasFocus = opts.hasFocus ?? (() => true);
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
    // Sin avisar 'idle' en el medio: se pasa de un juego al otro.
    if (this.game) this.teardown();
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
    this.teardown();
    this.screen.release();
    this.emit();
  }

  /** Pausa. En la pantalla de game over no hay nada que pausar: así, al volver, la primera tecla ya reinicia. */
  pause(reason: string): void {
    const game = this.game;
    if (!game || this.pauseReason !== null || game.result?.()) return;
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

  /** Vuelve a dibujar y avisar el estado (por ejemplo, porque la página recuperó o perdió el foco). */
  refresh(): void {
    if (!this.game) return;
    this.render();
    this.emit();
  }

  /**
   * Una acción del jugador. Devuelve 'resumed' si solo sirvió para salir de la pausa:
   * el resto de ese gesto (soltar el dedo, por ejemplo) tampoco tiene que contar como jugada.
   */
  action(action: Action, source: InputSource = 'key'): 'resumed' | undefined {
    const game = this.game;
    if (!game) return undefined;
    if (action === 'exit') {
      this.stop();
      return undefined;
    }
    // La tecla que saca de la pausa no cuenta como jugada: así no te morís al volver.
    if (this.pauseReason !== null) {
      this.resume();
      return 'resumed';
    }
    if (action === 'pause') {
      this.pause('manual');
      return undefined;
    }
    game.action(action, source);
    this.render();
    return undefined;
  }

  /** Se soltó una tecla: llega aunque esté en pausa, así no queda "trabada". */
  release(action: Action): void {
    this.game?.release?.(action);
  }

  private render(): void {
    const game = this.game;
    if (!game) return;
    const info: FrameInfo = { paused: this.pauseReason !== null, focused: this.hasFocus() };
    this.screen.setTitle(game.title(info));
    if (game.drawIcon) {
      game.drawIcon(this.icon, info);
      this.screen.presentIcon(this.icon);
    }
    this.checkResult();
    if (!this.events.onFrame) return;
    if (game.mirror && this.mirrorBuf) {
      game.mirror.draw(this.mirrorBuf, info);
      this.events.onFrame(this.mirrorBuf);
    } else if (game.drawIcon) {
      this.events.onFrame(this.icon);
    }
  }

  private teardown(): void {
    this.loop?.stop();
    this.loop = null;
    this.game = null;
    this.mirrorBuf = null;
    this.pauseReason = null;
    this.checkResult();
  }

  /** Avisa solo cuando el resultado cambia: al terminar la partida, al reiniciarla y al salir. */
  private checkResult(): void {
    const next = this.game?.result?.() ?? null;
    const prev = this.lastResult;
    if (next === prev || (next && prev && next.score === prev.score && next.newRecord === prev.newRecord)) return;
    this.lastResult = next;
    this.events.onResult?.(next, this.game);
  }

  private emit(): void {
    this.events.onState?.(this.state);
  }
}
