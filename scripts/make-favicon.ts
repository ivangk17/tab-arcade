// Genera public/favicon.png (el ícono de reposo) con el mismo render del juego,
// y public/apple-touch-icon.png (180×180, el ícono de "Agregar a inicio" en iPhone).
// Uso: npm run favicon
import { writeFileSync } from 'node:fs';
import { PixelBuffer } from '../src/engine/pixels.ts';
import { FlappyGame } from '../src/games/flappy/flappy.ts';
import { drawFlappy } from '../src/games/flappy/render.ts';
import { encodePng, upscale } from './png.ts';

const g = new FlappyGame({}, 1);
g.flap();
g.pipes = [{ x: 11, gapTop: 4, gap: 7, scored: false }];
g.birdY = 6;
g.sinceFlapMs = Infinity;
g.clockMs = 0;
const buf = new PixelBuffer(16, 16);
drawFlappy(buf, g, { paused: false, newRecord: false });
writeFileSync('public/favicon.png', encodePng(16, 16, buf.data));

// iOS no acepta transparencias ni tamaños raros: 16 × 11 = 176 px, centrado en 180 con un borde del color del cielo.
const K = 11;
const SIZE = 180;
const big = upscale(16, 16, buf.data, K);
const touch = new Uint8Array(SIZE * SIZE * 4);
const sky = buf.data.subarray(0, 4);
for (let i = 0; i < SIZE * SIZE; i++) touch.set(sky, i * 4);
const pad = (SIZE - 16 * K) / 2;
for (let y = 0; y < 16 * K; y++) {
  touch.set(big.subarray(y * 16 * K * 4, (y + 1) * 16 * K * 4), ((y + pad) * SIZE + pad) * 4);
}
writeFileSync('public/apple-touch-icon.png', encodePng(SIZE, SIZE, touch));
console.log('public/favicon.png y public/apple-touch-icon.png listos');
