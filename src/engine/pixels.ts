/** Color empaquetado como 0xRRGGBB. */
export type Color = number;

export const hex = (s: string): Color => parseInt(s.replace('#', ''), 16);

/**
 * Framebuffer RGBA chiquito (pensado para el favicon de 16×16).
 * Todo el dibujo pasa por acá y recién al final se vuelca al canvas,
 * así comparar cuadros es comparar bytes y no hace falta leer el canvas.
 */
export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  fill(c: Color): void {
    this.rect(0, 0, this.width, this.height, c);
  }

  /** Pinta un píxel. `alpha` < 1 mezcla con lo que ya había. Coordenadas fuera de rango se ignoran. */
  set(x: number, y: number, c: Color, alpha = 1): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    const d = this.data;
    const r = (c >> 16) & 0xff;
    const g = (c >> 8) & 0xff;
    const b = c & 0xff;
    if (alpha >= 1) {
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    } else {
      d[i] += (r - d[i]) * alpha;
      d[i + 1] += (g - d[i + 1]) * alpha;
      d[i + 2] += (b - d[i + 2]) * alpha;
    }
    d[i + 3] = 255;
  }

  rect(x: number, y: number, w: number, h: number, c: Color, alpha = 1): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c, alpha);
    }
  }

  blit(s: Sprite, x: number, y: number, flipY = false): void {
    for (let sy = 0; sy < s.h; sy++) {
      const row = flipY ? s.h - 1 - sy : sy;
      for (let sx = 0; sx < s.w; sx++) {
        const c = s.px[row * s.w + sx];
        if (c !== null) this.set(x + sx, y + sy, c);
      }
    }
  }

  /** Corre toda la imagen (dx, dy) y rellena lo que queda al descubierto. Sirve para el sacudón. */
  offset(dx: number, dy: number, fillColor: Color): void {
    if (dx === 0 && dy === 0) return;
    const src = this.data.slice();
    this.fill(fillColor);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) continue;
        const from = (y * this.width + x) * 4;
        const to = (ty * this.width + tx) * 4;
        this.data[to] = src[from];
        this.data[to + 1] = src[from + 1];
        this.data[to + 2] = src[from + 2];
        this.data[to + 3] = src[from + 3];
      }
    }
  }

  copyFrom(other: PixelBuffer): void {
    this.data.set(other.data);
  }

  equals(other: PixelBuffer): boolean {
    const a = this.data;
    const b = other.data;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  /** Color de un píxel (sin alfa), útil para tests. */
  get(x: number, y: number): Color {
    const i = (y * this.width + x) * 4;
    return (this.data[i] << 16) | (this.data[i + 1] << 8) | this.data[i + 2];
  }
}

export interface Sprite {
  readonly w: number;
  readonly h: number;
  /** Fila por fila; `null` = transparente. */
  readonly px: readonly (Color | null)[];
}

/**
 * Arma un sprite a partir de filas de texto. Cada carácter es una clave de la paleta
 * y '.' es transparente. Ej: sprite(['.YY.', 'YYYY'], { Y: 0xffd93d })
 */
export function sprite(rows: readonly string[], palette: Readonly<Record<string, Color>>): Sprite {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const px: (Color | null)[] = [];
  for (const row of rows) {
    if (row.length !== w) throw new Error(`Sprite con filas de distinto largo: "${row}"`);
    for (const ch of row) {
      if (ch === '.') {
        px.push(null);
        continue;
      }
      const c = palette[ch];
      if (c === undefined) throw new Error(`Color "${ch}" no está en la paleta`);
      px.push(c);
    }
  }
  return { w, h, px };
}
