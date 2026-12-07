import type { PixelBuffer, Sprite } from '../../engine/pixels.ts';
import { drawGameOver, drawPause, UI, WIPE_MS } from '../common/hud.ts';
import { DYING_FREEZE_MS, type FlappyGame, type Pipe } from './flappy.ts';
import { BIRD_FRAMES, PAL } from './sprites.ts';

export interface FlappyDrawOptions {
  paused: boolean;
  newRecord: boolean;
}

export function drawFlappy(buf: PixelBuffer, g: FlappyGame, o: FlappyDrawOptions): void {
  const overMs = g.phase === 'over' ? g.phaseMs : -1;
  if (overMs >= WIPE_MS) {
    drawGameOver(buf, overMs, g.score, o.newRecord);
  } else {
    drawWorld(buf, g);
    // La cortina baja sobre el último cuadro de la partida.
    if (overMs >= 0) drawGameOver(buf, overMs, g.score, o.newRecord);
  }
  if (o.paused) drawPause(buf);
}

function drawWorld(buf: PixelBuffer, g: FlappyGame): void {
  buf.fill(PAL.sky);
  for (const p of g.pipes) drawPipe(buf, g, p);
  drawGround(buf, g);

  const dead = g.phase === 'dying' || g.phase === 'over';
  buf.blit(dead ? BIRD_FRAMES.mid : birdFrame(g), g.cfg.birdX, g.birdRow, dead);

  if (g.phase === 'dying' && g.phaseMs < DYING_FREEZE_MS) {
    if (g.phaseMs < 90) buf.rect(0, 0, buf.width, buf.height, UI.white, 0.7);
    buf.offset(Math.floor(g.phaseMs / 45) % 2 === 0 ? 1 : -1, 0, UI.night);
  }
}

/** Aleteo continuo, más rápido justo después de cada salto. */
function birdFrame(g: FlappyGame): Sprite {
  const cycle = [BIRD_FRAMES.mid, BIRD_FRAMES.down, BIRD_FRAMES.mid, BIRD_FRAMES.up];
  const frameMs = g.sinceFlapMs < 300 ? 55 : 120;
  return cycle[Math.floor(g.clockMs / frameMs) % cycle.length];
}

function drawPipe(buf: PixelBuffer, g: FlappyGame, p: Pipe): void {
  const left = Math.round(p.x);
  const w = g.cfg.pipeWidth;
  const bottom = p.gapTop + p.gap;
  const colors = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? PAL.pipeHi : i === n - 1 ? PAL.pipeLo : PAL.pipe));
  const body = colors(w);
  for (let y = 0; y < g.groundTop; y++) {
    if (y >= p.gapTop && y < bottom) continue;
    body.forEach((c, i) => buf.set(left + i, y, c));
  }
  if (g.cfg.pipeLip) {
    const lip = colors(w + 2);
    for (const y of [p.gapTop - 1, bottom]) lip.forEach((c, i) => buf.set(left - 1 + i, y, c));
  }
}

function drawGround(buf: PixelBuffer, g: FlappyGame): void {
  const top = g.groundTop;
  const off = Math.floor(g.scroll);
  for (let x = 0; x < buf.width; x++) {
    buf.set(x, top, (x + off) % 4 < 2 ? PAL.grass : PAL.grassDark);
    for (let y = top + 1; y < buf.height; y++) buf.set(x, y, (x + off) % 6 === 0 ? PAL.dirtDark : PAL.dirt);
  }
}
