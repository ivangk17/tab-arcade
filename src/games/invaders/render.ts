import { hex, sprite, type PixelBuffer } from '../../engine/pixels.ts';
import { drawGameOver, drawNumber, drawPause, UI, WIPE_MS } from '../common/hud.ts';
import { SHIP_Y, type InvadersGame } from './invaders.ts';

export const INV_PAL = {
  rows: [hex('#FF6BD6'), hex('#4FC3F7'), hex('#FFD83A')],
  ship: hex('#57D163'),
  bullet: hex('#FFFFFF'),
  bomb: hex('#FF9B3A'),
  boom: hex('#FFFFFF'),
  fire: hex('#FFD83A'),
  star: hex('#3A2F5C'),
} as const;

/** Invasores de 2×2: alternan las patitas en cada paso de la formación. */
const LEGS = [
  ['##', '#.'],
  ['##', '.#'],
];

const SHIP = sprite(['.G.', 'GGG'], { G: INV_PAL.ship });

/** Unas estrellas fijas de fondo: el favicon no queda como un cuadrado vacío. */
const STARS = [
  [2, 11],
  [13, 9],
  [9, 12],
  [5, 2],
  [14, 1],
];

export interface InvadersIconOptions {
  paused: boolean;
  newRecord: boolean;
}

export function drawInvaders(buf: PixelBuffer, g: InvadersGame, o: InvadersIconOptions): void {
  const overMs = g.phase === 'over' ? g.phaseMs : -1;
  if (overMs >= WIPE_MS) {
    drawGameOver(buf, overMs, g.score, o.newRecord);
  } else {
    drawScene(buf, g);
    if (overMs >= 0) drawGameOver(buf, overMs, g.score, o.newRecord);
  }
  if (o.paused) drawPause(buf);
}

function drawScene(buf: PixelBuffer, g: InvadersGame): void {
  buf.fill(UI.night);
  for (const [x, y] of STARS) buf.set(x, y, INV_PAL.star);

  if (g.phase === 'wave') {
    // Entre oleadas: el número de la que viene.
    if (Math.floor(g.phaseMs / 200) % 2 === 0) drawNumber(buf, g.wave + 1, UI.gold, 4, 1);
  } else {
    for (let r = 0; r < g.cfg.rows; r++) {
      for (let c = 0; c < g.cfg.cols; c++) {
        if (!g.alive[r * g.cfg.cols + c]) continue;
        const a = g.alienAt(c, r);
        LEGS[g.frame].forEach((row, dy) => [...row].forEach((ch, dx) => ch === '#' && buf.set(a.x + dx, a.y + dy, INV_PAL.rows[r % 3])));
      }
    }
  }

  if (g.boom) {
    const { x, y } = g.boom;
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) buf.set(x + dx, y + dy, INV_PAL.boom);
  }
  if (g.bullet) buf.set(g.bullet.x, g.bullet.y, INV_PAL.bullet);
  for (const b of g.bombs) buf.set(b.x, b.y, INV_PAL.bomb);

  const exploding = g.phase === 'hit' || g.phase === 'dying' || g.phase === 'over';
  if (exploding) {
    // La nave estalla: chispas que titilan.
    const l = g.shipLeft;
    const on = Math.floor(g.phaseMs / 90) % 2 === 0;
    const sparks: [number, number][] = on ? [[l, SHIP_Y], [l + 2, SHIP_Y], [l + 1, SHIP_Y + 1]] : [[l + 1, SHIP_Y - 1], [l - 1, SHIP_Y + 1], [l + 3, SHIP_Y + 1], [l + 1, SHIP_Y]];
    for (const [x, y] of sparks) buf.set(x, y, on ? UI.blood : INV_PAL.fire);
  } else {
    buf.blit(SHIP, g.shipLeft, SHIP_Y);
  }
}
