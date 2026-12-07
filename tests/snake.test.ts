import { describe, expect, it } from 'vitest';
import { BRAILLE_BASE, brailleLine, EDGE_LEFT, EDGE_RIGHT } from '../src/games/snake/braille.ts';
import { boardText } from '../src/games/snake/render.ts';
import { SnakeGame, type SnakeConfig } from '../src/games/snake/snake.ts';
import { STEP } from './bot.ts';
import { playSnake } from './snake-bot.ts';

/** Decodifica un carácter Braille a la lista de puntos (x, y) prendidos. */
function dots(ch: string): string[] {
  const bits = ch.charCodeAt(0) - BRAILLE_BASE;
  const map: [number, number, number][] = [
    [0x01, 0, 0], [0x02, 0, 1], [0x04, 0, 2], [0x40, 0, 3],
    [0x08, 1, 0], [0x10, 1, 1], [0x20, 1, 2], [0x80, 1, 3],
  ];
  return map.filter(([b]) => bits & b).map(([, x, y]) => `${x},${y}`).sort();
}

function advance(g: SnakeGame, ms: number): void {
  for (let t = 0; t < ms; t += STEP) g.update(STEP);
}

/** Avanza exactamente un paso de la víbora. */
function oneStep(g: SnakeGame): void {
  const before = g.body.map((c) => `${c.x},${c.y}`).join(' ');
  for (let i = 0; i < 200 && g.phase === 'playing'; i++) {
    g.update(STEP);
    if (g.body.map((c) => `${c.x},${c.y}`).join(' ') !== before) return;
  }
}

/** Una semilla con la comida lejos de las celdas que va a pisar el test. */
function gameAvoiding(cells: string[], cfg: Partial<SnakeConfig> = {}): SnakeGame {
  for (let seed = 1; seed < 500; seed++) {
    const g = new SnakeGame(cfg, seed);
    if (g.food && !cells.includes(`${g.food.x},${g.food.y}`)) return g;
  }
  throw new Error('no encontré semilla');
}

describe('Braille', () => {
  it('cada punto va al bit que dice Unicode', () => {
    expect(brailleLine(2, () => true)).toBe('⣿');
    expect(brailleLine(2, () => false)).toBe('⠀');
    expect(brailleLine(2, (x, y) => x === 0 && y === 0)).toBe('⠁');
    expect(brailleLine(2, (x, y) => x === 1 && y === 0)).toBe('⠈');
    expect(brailleLine(2, (x, y) => x === 0 && y === 3)).toBe('⡀');
    expect(brailleLine(2, (x, y) => x === 1 && y === 3)).toBe('⢀');
    expect([EDGE_LEFT, EDGE_RIGHT]).toEqual(['⡇', '⢸']);
  });

  it('ida y vuelta: lo que se prende es lo que se lee, carácter por carácter', () => {
    const on = new Set(['0,0', '3,1', '4,3', '5,2', '7,0', '7,3']);
    const line = brailleLine(8, (x, y) => on.has(`${x},${y}`));
    expect(line).toHaveLength(4);
    const back = [...line].flatMap((ch, i) => dots(ch).map((d) => {
      const [x, y] = d.split(',').map(Number);
      return `${x + i * 2},${y}`;
    }));
    expect(back.sort()).toEqual([...on].sort());
  });

  it('el ancho tiene que ser par', () => {
    expect(() => brailleLine(3, () => false)).toThrow();
  });
});

describe('Snake: arranque', () => {
  it('empieza quieta, con la comida fuera de la víbora, y una flecha la pone en marcha', () => {
    const g = new SnakeGame({}, 1);
    const start = JSON.stringify(g.body);
    advance(g, 2000);
    expect(g.phase).toBe('ready');
    expect(JSON.stringify(g.body)).toBe(start);
    expect(g.food && g.occupied(g.food.x, g.food.y)).toBe(false);
    expect(g.turn('down')).toBe(true);
    oneStep(g);
    expect(g.head).toEqual({ x: 4, y: 2 });
  });

  it('la flecha contraria al arrancar no la da vuelta: sale para donde mira', () => {
    const g = new SnakeGame({}, 2);
    g.turn('left');
    oneStep(g);
    expect(g.dir).toBe('right');
    expect(g.head).toEqual({ x: 5, y: 1 });
  });
});

describe('Snake: movimiento', () => {
  it('es un toro: lo que sale por un borde entra por el opuesto', () => {
    const g = gameAvoiding(['4,0', '4,3']);
    g.turn('up');
    oneStep(g);
    expect(g.head).toEqual({ x: 4, y: 0 });
    oneStep(g);
    expect(g.head).toEqual({ x: 4, y: 3 });

    const h = gameAvoiding(Array.from({ length: 24 }, (_, x) => `${x},1`), { cols: 8 });
    h.start();
    for (let i = 0; i < 4; i++) oneStep(h);
    expect(h.head).toEqual({ x: 0, y: 1 });
  });

  it('no se puede dar vuelta sobre sí misma, pero sí encolar dos giros para una U', () => {
    const g = gameAvoiding(['5,1', '5,0', '4,0']);
    g.start();
    oneStep(g);
    expect(g.turn('left')).toBe(false);
    expect(g.turn('up')).toBe(true);
    expect(g.turn('left')).toBe(true);
    oneStep(g);
    expect(g.head).toEqual({ x: 5, y: 0 });
    oneStep(g);
    expect(g.head).toEqual({ x: 4, y: 0 });
  });

  it('puede pisar la celda que la cola libera en ese mismo paso', () => {
    // Largo 4 en una columna de 4 filas: da vueltas para siempre mordiéndose la cola sin morir.
    const column = ['4,0', '4,1', '4,2', '4,3'];
    const g = gameAvoiding(column);
    g.turn('up');
    for (let i = 0; i < 12; i++) oneStep(g);
    expect(g.phase).toBe('playing');
    expect(g.body).toHaveLength(4);
  });

  it('chocar con el cuerpo la mata, parpadea y después deja reiniciar', () => {
    const g = gameAvoiding(['6,0', '5,0', '5,1'], { startLength: 6 });
    g.turn('up');
    oneStep(g);
    g.turn('left');
    oneStep(g);
    g.turn('down');
    oneStep(g);
    expect(g.phase).toBe('dying');
    advance(g, g.cfg.deathMs);
    expect(g.phase).toBe('over');
    expect(g.canRestart).toBe(false);
    advance(g, g.cfg.restartDelayMs);
    expect(g.canRestart).toBe(true);
  });
});

describe('Snake: comida y velocidad', () => {
  it('comer suma un punto, alarga la víbora y la comida reaparece en una celda libre', () => {
    let g: SnakeGame | null = null;
    for (let seed = 1; seed < 2000 && !g; seed++) {
      const t = new SnakeGame({}, seed);
      if (t.food && t.food.y === 1 && t.food.x > 4) g = t;
    }
    if (!g) throw new Error('no encontré semilla');
    const steps = g.food!.x - 4;
    g.start();
    for (let i = 0; i < steps; i++) oneStep(g);
    expect(g.score).toBe(1);
    expect(g.body).toHaveLength(5);
    expect(g.food && g.occupied(g.food.x, g.food.y)).toBe(false);
  });

  it('se acelera con cada comida hasta un mínimo', () => {
    const g = new SnakeGame({}, 3);
    const first = g.stepMs;
    g.score = 5;
    expect(g.stepMs).toBeLessThan(first);
    g.score = 1000;
    expect(g.stepMs).toBe(g.cfg.stepMinMs);
  });

  it('al volver de una pausa espera un respiro antes de moverse', () => {
    const g = new SnakeGame({}, 4);
    g.start();
    oneStep(g);
    const head = { ...g.head };
    g.holdOn(500);
    advance(g, 400);
    expect(g.head).toEqual(head);
    advance(g, 600);
    expect(g.head).not.toEqual(head);
  });
});

describe('Snake: título', () => {
  it('el tablero tiene un carácter cada 2 columnas, más los dos bordes', () => {
    const g = new SnakeGame({ cols: 24 }, 5);
    const t = boardText(g);
    expect([...t]).toHaveLength(14);
    expect(t.startsWith('⡇')).toBe(true);
    expect(t.endsWith('⢸')).toBe(true);
  });

  it('la comida titila', () => {
    const g = new SnakeGame({}, 6);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      seen.add(boardText(g));
      g.update(STEP);
    }
    expect(seen.size).toBe(2); // con y sin comida
  });

  it('al chocar la víbora parpadea y la comida desaparece', () => {
    const g = gameAvoiding(['6,0', '5,0', '5,1'], { startLength: 6 });
    g.turn('up');
    oneStep(g);
    g.turn('left');
    oneStep(g);
    g.turn('down');
    oneStep(g);
    expect(g.phase).toBe('dying');
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      seen.add(boardText(g));
      g.update(STEP);
    }
    expect(seen).toContain('⡇' + '⠀'.repeat(12) + '⢸');
    expect(seen.size).toBe(2);
  });
});

describe('Snake: es jugable', () => {
  it('un bot que va directo a la comida suma bastante en los tres tamaños de tablero', () => {
    for (const cols of [16, 24, 32]) {
      const scores = Array.from({ length: 12 }, (_, i) => playSnake(new SnakeGame({ cols }, i + 1))).sort((a, b) => a - b);
      expect(scores[6]).toBeGreaterThanOrEqual(20);
    }
  });
});
