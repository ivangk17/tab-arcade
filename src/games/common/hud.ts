import { hex, sprite, type Color, type PixelBuffer } from '../../engine/pixels.ts';

/** Colores compartidos por todos los juegos (pantallas de pausa, game over, puntajes). */
export const UI = {
  night: hex('#170F2B'),
  bone: hex('#F5F1E6'),
  blood: hex('#F0304A'),
  gold: hex('#FFD83A'),
  white: hex('#FFFFFF'),
  black: hex('#000000'),
} as const;

export const SKULL = sprite(
  [
    '..BBBBBB..',
    '.BBBBBBBB.',
    'BBBBBBBBBB',
    'BRRBBBBRRB',
    'BRRBBBBRRB',
    'BBBBRRBBBB',
    '.BBBBBBBB.',
    '..BRBBRB..',
    '..BBBBBB..',
  ],
  { B: UI.bone, R: UI.blood },
);

export const CROWN = sprite(['G..G..G', 'GG.G.GG', 'GGGGGGG'], { G: UI.gold });

/** Dígitos de 3×5. */
export const DIGITS: readonly (readonly string[])[] = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '.##', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '..#', '.#.', '.#.'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
];

/** Número centrado. `scale` 2 dibuja dígitos de 6×10 (entran dos en 16 px). */
export function drawNumber(buf: PixelBuffer, n: number, color: Color, y: number, scale = 1): void {
  const digits = String(Math.max(0, Math.floor(n))).split('').map(Number);
  const step = 4 * scale;
  const width = digits.length * step - scale;
  let x = Math.floor((buf.width - width) / 2);
  for (const d of digits) {
    DIGITS[d].forEach((row, dy) => {
      for (let dx = 0; dx < 3; dx++) {
        if (row[dx] === '#') buf.rect(x + dx * scale, y + dy * scale, scale, scale, color);
      }
    });
    x += step;
  }
}

/** Oscurece y dibuja ⏸. */
export function drawPause(buf: PixelBuffer): void {
  buf.rect(0, 0, buf.width, buf.height, UI.black, 0.55);
  buf.rect(5, 5, 2, 6, UI.white);
  buf.rect(9, 5, 2, 6, UI.white);
}

/** Game over: primero baja una cortina, después alterna calavera y puntaje. */
export const WIPE_MS = 420;
const SKULL_MS = 750;
const SCORE_MS = 1000;

/**
 * Dibuja la pantalla de game over para `ms` milisegundos desde que terminó la partida.
 * Mientras `ms < WIPE_MS` solo tapa filas: el que llama dibuja antes el último cuadro del juego.
 */
export function drawGameOver(buf: PixelBuffer, ms: number, score: number, newRecord: boolean): void {
  if (ms < WIPE_MS) {
    buf.rect(0, 0, buf.width, Math.ceil((ms / WIPE_MS) * buf.height), UI.night);
    return;
  }
  buf.fill(UI.night);
  const t = (ms - WIPE_MS) % (SKULL_MS + SCORE_MS);
  if (t < SKULL_MS) {
    buf.blit(SKULL, 3, 3);
  } else {
    drawNumber(buf, Math.min(score, 9999), newRecord ? UI.gold : UI.white, newRecord ? 8 : 5);
    if (newRecord) buf.blit(CROWN, 4, 3);
  }
}
