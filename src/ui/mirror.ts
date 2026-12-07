import type { PixelBuffer } from '../engine/pixels.ts';

/**
 * La pantalla del juego ampliada en la página (el CSS la escala con image-rendering: pixelated).
 * Es el modo alternativo para Safari y celulares, y sirve para debuggear en cualquier navegador.
 * Se adapta al tamaño del cuadro: 16×16 para el Flappy, una tira ancha para el tablero del Snake.
 */
export class Mirror {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No hay canvas 2D');
    this.ctx = ctx;
  }

  draw(buf: PixelBuffer): void {
    if (this.canvas.width !== buf.width || this.canvas.height !== buf.height) {
      this.canvas.width = buf.width;
      this.canvas.height = buf.height;
      this.canvas.dataset.shape = buf.width > buf.height * 2 ? 'wide' : 'square';
    }
    this.ctx.putImageData(new ImageData(buf.data, buf.width, buf.height), 0, 0);
  }
}
