import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameHost } from '../src/engine/host.ts';
import { ScoreBook } from '../src/engine/storage.ts';
import type { TabScreen } from '../src/engine/tab-screen.ts';
import { FlappyTab } from '../src/games/flappy/index.ts';
import type { GameResult } from '../src/games/types.ts';
import { gameUrl, scoreShare, shareLine, siteShare, whatsappUrl, xIntentUrl } from '../src/ui/share.ts';
import { STEP } from './bot.ts';

/** Una pestaña de mentira: guarda los títulos, ignora el favicon. */
function fakeScreen() {
  const titles: string[] = [];
  const screen = {
    size: 16,
    claim() {},
    release() {},
    setTitle(t: string) {
      titles.push(t);
    },
    presentIcon() {},
  };
  return { screen: screen as unknown as TabScreen, titles };
}

/** Sin aletear, el pájaro se cae: avanza hasta la pantalla de game over. */
function crash(tab: FlappyTab): void {
  for (let i = 0; i < 60 * 30 && !tab.game.canRestart; i++) tab.update(STEP);
}

describe('GameHost', () => {
  // El loop corre con setTimeout: congelado, el test maneja el juego a mano.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('avisa el resultado al terminar la partida, y null al reiniciar y al salir', () => {
    const { screen } = fakeScreen();
    const results: (GameResult | null)[] = [];
    const host = new GameHost(screen, { onResult: (r) => results.push(r) });
    const tab = new FlappyTab(new ScoreBook(null));
    host.start(tab);
    host.action('primary'); // primer aleteo: arranca
    expect(results).toEqual([]);

    crash(tab);
    host.refresh();
    expect(tab.game.phase).toBe('over');
    expect(results).toEqual([{ score: 0, newRecord: false }]);

    host.refresh(); // mismo resultado: no se repite el aviso
    expect(results).toHaveLength(1);

    host.action('primary'); // reinicia
    expect(tab.game.phase).toBe('ready');
    expect(results).toEqual([{ score: 0, newRecord: false }, null]);

    host.stop(); // ya estaba en null: no avisa de nuevo
    expect(results).toHaveLength(2);
  });

  it('salir del juego en el game over avisa null', () => {
    const { screen } = fakeScreen();
    const results: (GameResult | null)[] = [];
    const host = new GameHost(screen, { onResult: (r) => results.push(r) });
    const tab = new FlappyTab(new ScoreBook(null));
    host.start(tab);
    host.action('primary');
    crash(tab);
    host.refresh();
    host.action('exit');
    expect(host.state.kind).toBe('idle');
    expect(results.at(-1)).toBeNull();
  });

  it('en el game over no pausa: al volver, la primera tecla ya reinicia', () => {
    const { screen } = fakeScreen();
    const host = new GameHost(screen);
    const tab = new FlappyTab(new ScoreBook(null));
    host.start(tab);
    host.action('primary');
    crash(tab);
    host.pause('hidden');
    expect(host.state.kind).toBe('playing');
    expect(host.action('primary')).toBeUndefined();
    expect(tab.game.phase).toBe('ready');
  });

  it('la tecla o el toque que saca de la pausa no cuenta como jugada', () => {
    const { screen } = fakeScreen();
    const host = new GameHost(screen);
    const tab = new FlappyTab(new ScoreBook(null));
    host.start(tab);
    host.pause('blur');
    expect(host.action('primary', 'tap')).toBe('resumed');
    expect(host.state.kind).toBe('playing');
    expect(tab.game.phase).toBe('ready'); // no aleteó
  });

  it('el título de pausa dice cómo seguir según el foco de la página', () => {
    const { screen, titles } = fakeScreen();
    let focused = false;
    const host = new GameHost(screen, {}, { hasFocus: () => focused });
    host.start(new FlappyTab(new ScoreBook(null)));
    host.pause('blur');
    expect(titles.at(-1)).toBe('⏸ Pausa — clic en la página para seguir');
    focused = true;
    host.refresh();
    expect(titles.at(-1)).toBe('⏸ Pausa — espacio para seguir');
  });
});

describe('compartir', () => {
  const page = 'https://ivangk17.github.io/tab-arcade/?debug&ancho=10#algo';
  const flappy = { id: 'flappy', name: 'Flappy' };

  it('el link va directo al juego, sin los otros parámetros', () => {
    expect(gameUrl(page, 'pong')).toBe('https://ivangk17.github.io/tab-arcade/?play=pong');
    expect(siteShare(page).url).toBe('https://ivangk17.github.io/tab-arcade/');
  });

  it('arma el texto con el puntaje, en singular y con récord', () => {
    expect(scoreShare(page, flappy, { score: 23, newRecord: false }).text).toBe(
      'Hice 23 puntos en Flappy jugando adentro de la pestaña del navegador 🕹️ ¿Me ganás?',
    );
    expect(scoreShare(page, flappy, { score: 1, newRecord: true }).text).toBe(
      '¡Récord! Hice 1 punto en Flappy jugando adentro de la pestaña del navegador 🕹️ ¿Me ganás?',
    );
  });

  it('X y WhatsApp reciben el texto y el link codificados', () => {
    const p = scoreShare(page, flappy, { score: 7, newRecord: false });
    const x = new URL(xIntentUrl(p));
    expect(x.origin + x.pathname).toBe('https://x.com/intent/tweet');
    expect(x.searchParams.get('text')).toBe(p.text);
    expect(x.searchParams.get('url')).toBe('https://ivangk17.github.io/tab-arcade/?play=flappy');
    const wa = new URL(whatsappUrl(p));
    expect(wa.origin).toBe('https://wa.me');
    expect(wa.searchParams.get('text')).toBe(shareLine(p));
    expect(shareLine(p).endsWith(' https://ivangk17.github.io/tab-arcade/?play=flappy')).toBe(true);
  });
});
