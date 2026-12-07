import { describe, expect, it } from 'vitest';
import { InvadersGame, SHIP_Y } from '../src/games/invaders/invaders.ts';
import { PongGame } from '../src/games/pong/pong.ts';
import { courtText } from '../src/games/pong/render.ts';
import { STEP } from './bot.ts';

function advance(g: { update(ms: number): void }, ms: number, each?: () => void): void {
  for (let t = 0; t < ms; t += STEP) {
    each?.();
    g.update(STEP);
  }
}

describe('Pong', () => {
  it('la cancha es una línea de Braille con las dos paletas en los bordes', () => {
    const g = new PongGame({ cols: 24 }, 1);
    const t = courtText(g);
    expect([...t]).toHaveLength(12);
    // Paleta del jugador: filas 1-2 de la columna izquierda del primer carácter (bits 0x02 y 0x04).
    expect(t.charCodeAt(0) - 0x2800 & 0x06).toBe(0x06);
    // Paleta de la CPU: filas 1-2 de la columna derecha del último carácter (bits 0x10 y 0x20).
    expect(t.charCodeAt(11) - 0x2800 & 0x30).toBe(0x30);
  });

  it('la paleta no se sale de la cancha', () => {
    const g = new PongGame({}, 2);
    g.start();
    for (let i = 0; i < 5; i++) g.move(-1);
    expect(g.playerY).toBe(0);
    for (let i = 0; i < 5; i++) g.move(1);
    expect(g.playerY).toBe(2);
  });

  it('la pelota rebota arriba y abajo y nunca sale de las 4 filas', () => {
    const g = new PongGame({}, 3);
    g.start();
    advance(g, 20_000, () => {
      expect(g.ball.y).toBeGreaterThanOrEqual(0);
      expect(g.ball.y).toBeLessThan(4);
      // Seguimos la pelota para que el peloteo dure.
      if (g.ball.y < g.playerY) g.move(-1);
      else if (g.ball.y > g.playerY + 1) g.move(1);
    });
  });

  it('si no te movés, la CPU te saca las 3 vidas y se termina', () => {
    const g = new PongGame({}, 4);
    g.start();
    g.move(-1);
    g.move(-1);
    advance(g, 120_000, () => {
      // Paleta siempre arriba: tarde o temprano la pelota pasa por abajo.
      if (g.playerY !== 0) g.move(-1);
    });
    expect(g.lives).toBe(0);
    expect(g.phase).toBe('over');
  });

  it('siguiendo la pelota no perdés nunca y la CPU a veces erra: se puede sumar', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const g = new PongGame({}, seed);
      g.start();
      advance(g, 3 * 60_000, () => {
        const target = g.ball.dx < 0 ? g.ball.y : g.ball.y;
        if (target < g.playerY) g.move(-1);
        else if (target > g.playerY + 1) g.move(1);
      });
      expect(g.lives).toBe(3);
      expect(g.score).toBeGreaterThanOrEqual(10);
    }
  });
});

describe('Space Invaders', () => {
  it('un disparo derriba al invasor de abajo de la nave y suma según la fila', () => {
    const g = new InvadersGame({}, 1);
    g.start();
    g.shipX = 0; // columna 0 de la formación: x 0-1
    g.fire();
    advance(g, 600);
    expect(g.alive[2 * 4 + 0]).toBe(false); // fila de abajo
    expect(g.score).toBe(10);
  });

  it('mantener la flecha mueve la nave de a poco, y soltarla la frena', () => {
    const g = new InvadersGame({}, 2);
    g.hold('right', true);
    const x0 = g.shipX;
    advance(g, 300);
    expect(g.shipX).toBeGreaterThan(x0 + 3);
    g.hold('right', false);
    const x1 = g.shipX;
    advance(g, 300);
    expect(g.shipX).toBe(x1);
    advance(g, 3000, () => g.hold('right', true));
    expect(g.shipLeft).toBe(13);
  });

  it('una bomba sobre la nave saca una vida', () => {
    const g = new InvadersGame({ bombEveryMs: 1e9 }, 3);
    g.start();
    g.bombs.push({ x: g.shipLeft + 1, y: SHIP_Y - 2 });
    advance(g, 400);
    expect(g.lives).toBe(2);
    expect(g.phase).toBe('hit');
  });

  it('si la formación llega abajo, se termina', () => {
    const g = new InvadersGame({ bombEveryMs: 1e9 }, 4);
    g.start();
    advance(g, 120_000);
    expect(['dying', 'over']).toContain(g.phase);
    expect(g.lives).toBe(3);
  });

  it('un bot que apunta abajo del invasor más cercano limpia oleadas', () => {
    let cleared = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = new InvadersGame({}, seed);
      g.start();
      advance(g, 90_000, () => {
        if (g.phase !== 'playing') return;
        // Apunta a la columna viva más cercana y dispara cuando está debajo.
        let best = Infinity;
        let targetX = g.shipLeft + 1;
        for (let r = 0; r < g.cfg.rows; r++) for (let c = 0; c < g.cfg.cols; c++) {
          if (!g.alive[r * g.cfg.cols + c]) continue;
          const x = g.alienAt(c, r).x;
          if (Math.abs(x - g.shipLeft - 1) < best) { best = Math.abs(x - g.shipLeft - 1); targetX = x; }
        }
        // Esquiva bombas que caen justo encima.
        const danger = g.bombs.some((b) => b.y > 9 && Math.abs(b.x - g.shipLeft - 1) <= 1);
        const want = danger ? (g.shipLeft > 7 ? 0 : 13) : targetX - 1;
        g.hold('left', want < g.shipLeft);
        g.hold('right', want > g.shipLeft);
        if (!danger && Math.abs(g.shipLeft + 1 - targetX) <= 0) g.fire();
      });
      cleared += g.wave - 1;
    }
    expect(cleared).toBeGreaterThanOrEqual(3);
  });
});
