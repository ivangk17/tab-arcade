import type { FlappyGame, Pipe } from '../src/games/flappy/flappy.ts';
import { BIRD_H } from '../src/games/flappy/sprites.ts';

export const STEP = 1000 / 60;

export interface BotOptions {
  /** Cada cuánto "decide" el bot (simula tiempo de reacción). */
  decideEveryMs?: number;
  /** Error aleatorio (en px) al apuntar al centro del hueco. */
  aimNoise?: number;
  rng?: () => number;
}

/** Bot que apunta al centro del próximo hueco. Sirve para comprobar que el juego es jugable. */
export function makeBot(opts: BotOptions = {}) {
  const { decideEveryMs = STEP, aimNoise = 0, rng = Math.random } = opts;
  let since = Infinity;
  let noise = 0;
  return (g: FlappyGame): void => {
    since += STEP;
    if (since < decideEveryMs) return;
    since = 0;
    if (g.phase === 'ready') {
      g.flap();
      return;
    }
    if (g.phase !== 'playing') return;
    const { birdX, pipeWidth } = g.cfg;
    const ahead = g.pipes.filter((p) => Math.round(p.x) + pipeWidth >= birdX);
    const [cur, nxt] = ahead;
    // Fila ideal para el borde de arriba del pájaro: centrado en el hueco.
    const center = (p: Pipe) => p.gapTop + (p.gap - BIRD_H) / 2;
    let target = cur ? center(cur) : (g.groundTop - BIRD_H) / 2;
    // Adentro del tubo actual, se acomoda hacia el próximo hueco sin salirse del margen seguro.
    if (cur && nxt && Math.round(cur.x) - 1 <= birdX + 4) {
      target = Math.min(Math.max(center(nxt), cur.gapTop + 1.4), cur.gapTop + cur.gap - BIRD_H - 0.8);
    }
    if (rng() < 0.05) noise = (rng() * 2 - 1) * aimNoise;
    target += noise;
    // Un aleteo sube ~2 px: aletear apenas pasa un poco por debajo del objetivo deja la oscilación centrada.
    const nextY = g.birdY + g.vy / 60;
    if (nextY > target + 0.9 && g.vy > 0) g.flap();
  };
}

/** Juega hasta morir o hasta `maxScore`. Devuelve el puntaje. */
export function playUntilDeath(g: FlappyGame, bot: (g: FlappyGame) => void, maxScore = 200, maxMs = 10 * 60_000): number {
  for (let t = 0; t < maxMs; t += STEP) {
    bot(g);
    g.update(STEP);
    if (g.phase === 'dying' || g.phase === 'over' || g.score >= maxScore) break;
  }
  return g.score;
}
