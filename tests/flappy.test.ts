import { describe, expect, it } from 'vitest';
import { FlappyGame, mulberry32 } from '../src/games/flappy/flappy.ts';
import { BIRD_H } from '../src/games/flappy/sprites.ts';
import { makeBot, playUntilDeath, STEP } from './bot.ts';

function advance(g: FlappyGame, ms: number, each?: (g: FlappyGame) => void): void {
  for (let t = 0; t < ms; t += STEP) {
    each?.(g);
    g.update(STEP);
  }
}

describe('Flappy: estados', () => {
  it('arranca en "listo", sin tubos, y el primer aleteo empieza la partida', () => {
    const g = new FlappyGame({}, 1);
    expect(g.phase).toBe('ready');
    advance(g, 2000);
    expect(g.phase).toBe('ready');
    expect(g.pipes).toHaveLength(0);
    expect(g.flap()).toBe(true);
    expect(g.phase).toBe('playing');
    expect(g.pipes).toHaveLength(1);
  });

  it('sin aletear se estrella contra el suelo, muere y deja reiniciar después de una pausa', () => {
    const g = new FlappyGame({}, 2);
    g.flap();
    advance(g, 3000);
    expect(g.phase).toBe('over');
    expect(g.birdRow + BIRD_H).toBe(g.groundTop);
    expect(g.flap()).toBe(false);
    advance(g, g.cfg.restartDelayMs + STEP);
    expect(g.canRestart).toBe(true);
    g.reset();
    expect(g.phase).toBe('ready');
    expect(g.score).toBe(0);
  });
});

describe('Flappy: física', () => {
  it('aletear sube y la gravedad lo vuelve a bajar', () => {
    const g = new FlappyGame({}, 3);
    g.flap();
    const y0 = g.birdY;
    advance(g, 150);
    expect(g.birdY).toBeLessThan(y0);
    advance(g, 600);
    expect(g.birdY).toBeGreaterThan(y0);
  });

  it('no sube más allá del borde de arriba', () => {
    const g = new FlappyGame({}, 4);
    g.flap();
    g.pipes = [];
    advance(g, 800, (game) => game.flap());
    expect(g.birdY).toBeGreaterThanOrEqual(0);
  });
});

describe('Flappy: colisión por píxel', () => {
  it('choca con el tubo que se dibuja, y no con el aire del hueco', () => {
    const g = new FlappyGame({ pipeLip: false }, 5);
    g.flap();
    g.birdY = 6;
    g.vy = 0;
    // Hueco filas 5..11: el pájaro (filas 6..8) pasa limpio.
    g.pipes = [{ x: g.cfg.birdX, gapTop: 5, gap: 7, scored: false }];
    expect(g.collides()).toBe(false);
    // Hueco filas 7..13: la fila 6 del pájaro pisa el tubo de arriba.
    g.pipes = [{ x: g.cfg.birdX, gapTop: 7, gap: 7, scored: false }];
    expect(g.collides()).toBe(true);
  });

  it('la boca del tubo es 1 px más ancha y también choca', () => {
    const g = new FlappyGame({ pipeLip: true }, 6);
    expect(g.pipeAt(9, 4)).toBe(false);
    g.pipes = [{ x: 10, gapTop: 5, gap: 6, scored: false }];
    expect(g.pipeAt(9, 4)).toBe(true); // boca superior, columna extra izquierda
    expect(g.pipeAt(9, 3)).toBe(false); // arriba de la boca solo hay cuerpo (columnas 10..12)
    expect(g.pipeAt(13, 11)).toBe(true); // boca inferior, columna extra derecha
  });
});

describe('Flappy: puntaje y tubos', () => {
  it('suma un punto cuando el pájaro pasa el centro de un tubo', () => {
    const g = new FlappyGame({}, 7);
    g.flap();
    g.pipes = [{ x: 4, gapTop: 2, gap: 12, scored: false }];
    expect(g.score).toBe(0);
    advance(g, 200, (game) => {
      game.birdY = 5;
      game.vy = 0;
    });
    expect(g.score).toBe(1);
  });

  it('los huecos quedan dentro de la pantalla y no saltan más de lo permitido', () => {
    const g = new FlappyGame({}, 8);
    const seen = new Set<object>();
    let prev: number | null = null;
    playUntilDeath(g, (game) => {
      makeBotPerfect(game);
      for (const p of game.pipes) {
        if (seen.has(p)) continue;
        seen.add(p);
        expect(p.gapTop).toBeGreaterThanOrEqual(2);
        expect(p.gapTop + p.gap).toBeLessThanOrEqual(game.groundTop - 2);
        if (prev !== null) expect(Math.abs(p.gapTop - prev)).toBeLessThanOrEqual(game.cfg.maxGapJump);
        prev = p.gapTop;
      }
    }, 80);
    expect(seen.size).toBeGreaterThan(40);
  });
});

const makeBotPerfect = makeBot();

describe('Flappy: es jugable', () => {
  it('un bot que apunta al centro del hueco pasa 150 tubos con distintas semillas', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new FlappyGame({}, seed);
      expect(playUntilDeath(g, makeBot(), 150)).toBe(150);
    }
  });

  it('un bot con reacción humana (decide cada 90 ms y apunta con error) suma algunos puntos, no infinitos', () => {
    const scores: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const g = new FlappyGame({}, seed);
      scores.push(playUntilDeath(g, makeBot({ decideEveryMs: 90, aimNoise: 0.8, rng: mulberry32(seed * 99) }), 200));
    }
    const median = scores.sort((a, b) => a - b)[10];
    // Flappy tiene que ser difícil pero no imposible.
    expect(median).toBeGreaterThanOrEqual(3);
    expect(median).toBeLessThan(60);
  });
});
