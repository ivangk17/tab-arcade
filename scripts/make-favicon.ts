// Genera public/favicon.png (el ícono de reposo) con el mismo render del juego.
// Uso: npm run favicon
import { writeFileSync } from 'node:fs';
import { PixelBuffer } from '../src/engine/pixels.ts';
import { FlappyGame } from '../src/games/flappy/flappy.ts';
import { drawFlappy } from '../src/games/flappy/render.ts';
import { encodePng } from './png.ts';

const g = new FlappyGame({}, 1);
g.flap();
g.pipes = [{ x: 11, gapTop: 4, gap: 7, scored: false }];
g.birdY = 6;
g.sinceFlapMs = Infinity;
g.clockMs = 0;
const buf = new PixelBuffer(16, 16);
drawFlappy(buf, g, { paused: false, newRecord: false });
writeFileSync('public/favicon.png', encodePng(16, 16, buf.data));
console.log('public/favicon.png listo');
