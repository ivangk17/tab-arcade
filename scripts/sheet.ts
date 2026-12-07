// Hoja de contacto: los cuadros clave de los juegos ampliados, para revisar los sprites sin abrir el navegador.
// Uso: npm run sheet  →  sheet.png  (fila 1-3: Flappy · fila 4: favicon del Snake · abajo: espejo del Snake)
import { writeFileSync } from 'node:fs';
import { PixelBuffer } from '../src/engine/pixels.ts';
import { FlappyGame } from '../src/games/flappy/flappy.ts';
import { drawFlappy } from '../src/games/flappy/render.ts';
import { drawSnakeIcon, drawSnakeMirror, mirrorSize } from '../src/games/snake/render.ts';
import { SnakeGame } from '../src/games/snake/snake.ts';
import { makeBot, STEP } from '../tests/bot.ts';
import { playSnake } from '../tests/snake-bot.ts';
import { encodePng, upscale } from './png.ts';

const SCALE = 10;
const COLS = 6;
const GAP = 8;
const frames: PixelBuffer[] = [];

function run<T extends { update(ms: number): void }>(g: T, ms: number, each?: (g: T) => void): void {
  for (let t = 0; t < ms; t += STEP) {
    each?.(g);
    g.update(STEP);
  }
}

// --- Flappy ---
function snapFlappy(g: FlappyGame, paused = false, newRecord = false): void {
  const b = new PixelBuffer(16, 16);
  drawFlappy(b, g, { paused, newRecord });
  frames.push(b);
}

const g = new FlappyGame({}, 42);
snapFlappy(g);
run(g, 230);
snapFlappy(g);
const bot = makeBot();
run(g, 1800, bot);
for (let i = 0; i < 7; i++) {
  run(g, 420, bot);
  snapFlappy(g);
}
snapFlappy(g, true);
while (g.phase === 'playing') g.update(STEP);
for (const at of [30, 150, 260, 480]) {
  run(g, at - g.phaseMs);
  snapFlappy(g);
}
while (g.phase !== 'over') g.update(STEP);
for (const at of [150, 300, 700, 1500]) {
  run(g, at - g.phaseMs);
  snapFlappy(g);
}
snapFlappy(g, false, true);
while (frames.length % COLS) {
  const pad = new PixelBuffer(16, 16);
  pad.fill(0x282438);
  frames.push(pad);
}

// --- Snake (favicon) ---
function snapSnake(s: SnakeGame, o: { paused?: boolean; newRecord?: boolean; beatingRecord?: boolean } = {}): void {
  const b = new PixelBuffer(16, 16);
  drawSnakeIcon(b, s, { paused: false, newRecord: false, beatingRecord: false, ...o });
  frames.push(b);
}

const s = new SnakeGame({}, 7);
snapSnake(s);
s.start();
run(s, 400);
snapSnake(s);
s.score = 7;
s.sinceEatMs = 0;
snapSnake(s);
s.sinceEatMs = Infinity;
s.score = 23;
snapSnake(s, { beatingRecord: true });
snapSnake(s, { paused: true });
s.score = 0;
playSnake(s);
run(s, 40);
snapSnake(s);
const dyingScore = s.score;
while (s.phase !== 'over') s.update(STEP);
for (const at of [200, 800, 1600]) {
  run(s, at - s.phaseMs);
  snapSnake(s, { newRecord: at === 1600 });
}

// --- armado ---
const rows = Math.ceil(frames.length / COLS);
const tile = 16 * SCALE;
const mirror = new PixelBuffer(mirrorSize(s).width, mirrorSize(s).height);
const s2 = new SnakeGame({}, 11);
s2.start();
run(s2, 2500, (x) => {
  if (x.pendingTurns === 0 && x.phase === 'playing') x.turn(x.clockMs % 1600 < 800 ? 'down' : 'right');
});
drawSnakeMirror(mirror, s2, false);
const MS = 5;
const W = COLS * tile + (COLS + 1) * GAP;
const H = rows * tile + (rows + 1) * GAP + mirror.height * MS + GAP;
const out = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) out.set([40, 36, 56, 255], i * 4);
const paste = (rgba: Uint8Array, w: number, h: number, ox: number, oy: number) => {
  for (let y = 0; y < h; y++) out.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * W + ox) * 4);
};
frames.forEach((f, i) => {
  paste(upscale(16, 16, f.data, SCALE), tile, tile, GAP + (i % COLS) * (tile + GAP), GAP + Math.floor(i / COLS) * (tile + GAP));
});
paste(upscale(mirror.width, mirror.height, mirror.data, MS), mirror.width * MS, mirror.height * MS, GAP, rows * (tile + GAP) + GAP);
writeFileSync('sheet.png', encodePng(W, H, out));
console.log(`sheet.png: ${frames.length} cuadros (puntaje del Snake al chocar: ${dyingScore})`);
