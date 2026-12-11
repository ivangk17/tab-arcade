import type { FrameInfo } from '../types.ts';

/**
 * Título de pausa para los juegos del favicon (los del título muestran el tablero con ⏸).
 * Sin foco, las teclas no llegan a la página: hay que volver con un clic.
 */
export function pausedTitle(info: FrameInfo): string {
  return info.focused ? '⏸ Pausa — espacio para seguir' : '⏸ Pausa — clic en la página para seguir';
}
