/**
 * Cada carácter Braille (U+2800–U+28FF) es una grilla de 2×4 puntos, así que una sola
 * línea de texto alcanza para dibujar 4 filas. Es el truco de URL Snake, pero en el título.
 *
 * Bit de cada punto según Unicode:
 *   col 0  col 1
 *   0x01   0x08   fila 0
 *   0x02   0x10   fila 1
 *   0x04   0x20   fila 2
 *   0x40   0x80   fila 3
 *
 * Todos los patrones (incluido el vacío, U+2800) tienen el mismo ancho dentro de una fuente,
 * y el vacío no cuenta como espacio en blanco, así que el título no lo recorta ni lo junta.
 */
const DOT: readonly (readonly [number, number])[] = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

export const BRAILLE_ROWS = 4;
export const BRAILLE_BASE = 0x2800;

/** Borde izquierdo y derecho del tablero: una columna llena de puntos. */
export const EDGE_LEFT = '⡇';
export const EDGE_RIGHT = '⢸';

/** Una fila de texto Braille de `cols` columnas (par) × 4 filas. */
export function brailleLine(cols: number, isOn: (x: number, y: number) => boolean): string {
  if (cols % 2 !== 0) throw new Error('El ancho tiene que ser par: 2 columnas por carácter');
  let out = '';
  for (let cx = 0; cx < cols; cx += 2) {
    let bits = 0;
    for (let y = 0; y < BRAILLE_ROWS; y++) {
      if (isOn(cx, y)) bits |= DOT[y][0];
      if (isOn(cx + 1, y)) bits |= DOT[y][1];
    }
    out += String.fromCharCode(BRAILLE_BASE + bits);
  }
  return out;
}
