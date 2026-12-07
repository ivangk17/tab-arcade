import { hex, sprite } from '../../engine/pixels.ts';
import { UI } from '../common/hud.ts';

export const SNAKE_PAL = {
  body: hex('#57D163'),
  head: hex('#A6F27C'),
  food: hex('#F0304A'),
  /** Puntos apagados del espejo (para que se vea la grilla). */
  dot: hex('#2A2045'),
} as const;

/** Ícono de la pantalla "listo": una S con cabeza, ojo y lengua, y una comida a la izquierda. */
export const SNAKE_LOGO = sprite(
  [
    '................',
    '................',
    '....ggggggggLE..',
    '...gggggggggLLT.',
    '...gg...........',
    '...gg...........',
    '...gggggggggg...',
    '....gggggggggg..',
    '.R..........gg..',
    '............gg..',
    '...ggggggggggg..',
    '..ggggggggggg...',
    '................',
    '................',
    '................',
    '................',
  ],
  { g: SNAKE_PAL.body, L: SNAKE_PAL.head, E: UI.night, T: SNAKE_PAL.food, R: SNAKE_PAL.food },
);
