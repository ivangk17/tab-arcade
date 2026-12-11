import type { GameNeeds } from '../engine/compat.ts';
import type { Action, InputSource } from '../engine/input.ts';
import type { PixelBuffer } from '../engine/pixels.ts';

export interface FrameInfo {
  /** El host está en pausa (se perdió el foco o se apretó P). */
  paused: boolean;
  /**
   * La página tiene el foco del teclado. Sin foco (por ejemplo, después de un clic en la
   * barra de direcciones) las teclas no llegan: para seguir hay que hacer clic en la página.
   */
  focused: boolean;
}

/** Cómo terminó una partida. */
export interface GameResult {
  score: number;
  /** El puntaje es récord personal nuevo. */
  newRecord: boolean;
}

/** Pantalla ampliada en la página, para navegadores donde no se ve la pestaña. */
export interface MirrorView {
  readonly width: number;
  readonly height: number;
  draw(buf: PixelBuffer, info: FrameInfo): void;
}

/** Lo que tiene que implementar un juego para correr en la pestaña. */
export interface TabGame {
  readonly id: string;
  readonly name: string;
  /** Qué partes de la pestaña necesita (decide si se puede jugar ahí o va al espejo). */
  readonly needs: GameNeeds;
  /** Ayuda corta para la página mientras se juega. */
  readonly hint: { keys: string; touch: string };
  /** Paso fijo de simulación, en ms. */
  readonly stepMs: number;
  /** Vuelve a la pantalla inicial. */
  reset(): void;
  update(stepMs: number): void;
  action(action: Action, source: InputSource): void;
  /** Se soltó una tecla (para juegos que se mueven mientras la mantenés, como el Invaders). */
  release?(action: Action): void;
  /** Al salir de una pausa (por ejemplo, para dar un respiro antes de seguir moviéndose). */
  onResume?(): void;
  /** Dibuja el favicon (16×16). Un juego que vive solo en el título no lo necesita. */
  drawIcon?(buf: PixelBuffer, info: FrameInfo): void;
  title(info: FrameInfo): string;
  /** El resultado, una vez que terminó la partida (en la pantalla de game over); si no, null. */
  result?(): GameResult | null;
  /** Vista para el modo espejo. Si falta, se usa el favicon ampliado. */
  readonly mirror?: MirrorView;
}
