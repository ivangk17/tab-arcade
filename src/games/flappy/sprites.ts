import { hex, sprite } from '../../engine/pixels.ts';

/**
 * Paleta pensada para 16×16: pocos colores, bien separados en tono y brillo.
 * El cielo es un azul medio para que el pájaro amarillo (su complementario) resalte,
 * y el ícono se lea igual sobre una barra de pestañas clara u oscura.
 */
export const PAL = {
  sky: hex('#3E9EE0'),
  grass: hex('#A3E35E'),
  grassDark: hex('#5DAA34'),
  dirt: hex('#E0B96F'),
  dirtDark: hex('#B6823F'),
  pipeHi: hex('#C3F57A'),
  pipe: hex('#5CC236'),
  pipeLo: hex('#24701C'),
  bird: hex('#FFD83A'),
  wing: hex('#FFFFFF'),
  eye: hex('#101018'),
  beak: hex('#FF5722'),
} as const;

export const BIRD_W = 4;
export const BIRD_H = 3;

const BIRD = { Y: PAL.bird, W: PAL.wing, E: PAL.eye, O: PAL.beak };

/** Pájaro de 4×3 mirando a la derecha: ojo negro arriba, pico naranja adelante, ala blanca que aletea. */
export const BIRD_FRAMES = {
  up: sprite(['WYE.', 'YYYO', '.YY.'], BIRD),
  mid: sprite(['.YE.', 'WYYO', '.YY.'], BIRD),
  down: sprite(['.YE.', 'YYYO', 'WYY.'], BIRD),
} as const;

/** Píxeles que chocan. Coincide con el cuerpo dibujado; el ala de arriba/abajo no cuenta (un poco de perdón). */
export const BIRD_HITBOX: readonly string[] = ['.##.', '####', '.##.'];
