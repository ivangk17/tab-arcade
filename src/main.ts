import './style.css';
import { detectCompat, placementFor, type Compat, type Placement } from './engine/compat.ts';
import { watchFocusLoss } from './engine/focus-guard.ts';
import { GameHost, type HostState } from './engine/host.ts';
import { bindInput } from './engine/input.ts';
import { ScoreBook } from './engine/storage.ts';
import { TabScreen } from './engine/tab-screen.ts';
import { FlappyTab } from './games/flappy/index.ts';
import { SNAKE_SIZES, SnakeTab, type SnakeSize } from './games/snake/index.ts';
import { InvadersTab } from './games/invaders/index.ts';
import { PongTab } from './games/pong/index.ts';
import { TetrisTab } from './games/tetris/index.ts';
import type { TabGame } from './games/types.ts';
import { Mirror } from './ui/mirror.ts';

const params = new URLSearchParams(location.search);
const compat = detectCompat(navigator, location.search);
const book = new ScoreBook();
const screen = new TabScreen({
  target: 'tab',
  maxFps: compat.maxFps,
  titleKick: compat.titleKick,
  kickDelayMs: 8,
});

/** Preferencias chicas en localStorage (si no hay storage, se olvidan al cerrar). */
const prefs = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`tab-arcade:${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(`tab-arcade:${key}`, value);
    } catch {
      // Sin storage no pasa nada grave.
    }
  },
};

const el = <T extends HTMLElement = HTMLElement>(id: string) => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Falta #${id} en index.html`);
  return node as T;
};

// --- juegos -------------------------------------------------------------------

const sizeInputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[name=snake-size]'));
const isSize = (v: string | null): v is SnakeSize => v !== null && v in SNAKE_SIZES;

function snakeChars(): number {
  // ?ancho=N (en caracteres) manda sobre la opción de la página.
  const fromUrl = Number(params.get('ancho'));
  if (Number.isFinite(fromUrl) && fromUrl >= 4 && fromUrl <= 40) return Math.round(fromUrl);
  const picked = sizeInputs.find((i) => i.checked)?.value ?? null;
  return SNAKE_SIZES[isSize(picked) ? picked : 'normal'];
}

const GAMES: Record<string, () => TabGame> = {
  flappy: () => new FlappyTab(book),
  // Donde el favicon no se actualiza (Safari), el puntaje del Snake va al final del título.
  snake: () => new SnakeTab(book, { chars: snakeChars(), scoreInTitle: !compat.liveIcon }),
  tetris: () => new TetrisTab(book, { chars: snakeChars(), scoreInTitle: !compat.liveIcon }),
  pong: () => new PongTab(book, { chars: snakeChars(), scoreInTitle: !compat.liveIcon }),
  invaders: () => new InvadersTab(book),
};

// --- página -------------------------------------------------------------------

const mirror = new Mirror(el<HTMLCanvasElement>('mirror'));
const mirrorToggle = el<HTMLInputElement>('mirror-toggle');
const status = el('status');
const notice = el('notice');
const idleTarget: Placement['target'] = compat.tabsVisible && compat.forced !== 'mirror' ? 'tab' : 'mirror';
let placement: Placement = { target: idleTarget, reason: null };
const showMirror = () => placement.target === 'mirror' || mirrorToggle.checked;

const host = new GameHost(screen, {
  onFrame: (buf) => {
    if (showMirror()) mirror.draw(buf);
  },
  onState: renderState,
});

function start(id: string): void {
  const make = GAMES[id];
  if (!make) return;
  const game = make();
  placement = placementFor(compat, game.needs);
  screen.setOptions({ target: placement.target });
  prefs.set('last-game', id);
  // Si el botón queda con foco, el espacio lo "clickearía" de nuevo.
  (document.activeElement as HTMLElement | null)?.blur();
  host.start(game);
}

function menuNotice(c: Compat): string | null {
  if (c.forced === 'mirror') return 'Modo espejo forzado por URL.';
  if (!c.tabsVisible) return 'En el celu no se ven las pestañas, así que los juegos se ven acá en la página.';
  if (!c.liveIcon) return 'Safari no actualiza el favicon mientras la página está abierta: el Flappy y el Invaders se ven acá en la página. Snake, Tetris y Pong sí van en la pestaña.';
  return null;
}

function renderState(state: HostState): void {
  const body = document.body;
  body.dataset.state = state.kind;
  body.dataset.target = state.kind === 'idle' ? idleTarget : placement.target;
  el('mirror').hidden = !(showMirror() && state.kind !== 'idle');
  mirrorToggle.closest('label')!.hidden = compat.mobile || (state.kind !== 'idle' && placement.target === 'mirror');

  const text = state.kind === 'idle' ? menuNotice(compat) : placement.reason;
  notice.textContent = text ?? '';
  notice.hidden = !text;

  if (state.kind === 'paused') {
    status.textContent = state.reason === 'manual' ? 'En pausa. Cualquier tecla para seguir.' : 'Pausado porque se fue el foco. Cualquier tecla para seguir.';
  } else if (state.kind === 'playing') {
    status.textContent = compat.mobile ? state.game.hint.touch : state.game.hint.keys;
  }
}

function renderBest(): void {
  for (const node of document.querySelectorAll<HTMLElement>('[data-best]')) {
    node.textContent = String(book.best(node.dataset.best ?? ''));
  }
}

function describe(c: Compat): string {
  const name = { chromium: 'Chromium', gecko: 'Firefox', webkit: 'Safari/WebKit', unknown: 'navegador desconocido' }[c.engine];
  if (!c.tabsVisible) return `${name} · modo espejo`;
  if (!c.liveIcon) return `${name} · favicon fijo, título en vivo`;
  return `${name} · favicon hasta ${c.maxFps} fps${c.titleKick ? ' · truco del título activo' : ''}`;
}

// --- cableado -----------------------------------------------------------------

bindInput({ isActive: () => host.isActive, onAction: (a, source) => host.action(a, source), onRelease: (a) => host.release(a) });

// En el menú: 1–5 (o F, S, T) eligen juego, espacio repite el último que jugaste.
window.addEventListener('keydown', (e) => {
  if (host.isActive || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.target as Element | null)?.closest?.('button, a, input, select')) return;
  const keys: Record<string, string> = {
    Digit1: 'flappy', Digit2: 'snake', Digit3: 'tetris', Digit4: 'pong', Digit5: 'invaders',
    KeyF: 'flappy', KeyS: 'snake', KeyT: 'tetris',
  };
  const id = e.code === 'Space' ? (prefs.get('last-game') ?? 'flappy') : (keys[e.code] ?? null);
  if (!id || !GAMES[id]) return;
  e.preventDefault();
  start(id);
});

watchFocusLoss((reason) => host.pause(reason));

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-game]')) {
  btn.addEventListener('click', () => start(btn.dataset.game ?? ''));
}
el('exit').addEventListener('click', () => host.stop());
mirrorToggle.addEventListener('change', () => renderState(host.state));
book.onChange(renderBest);

const savedSize = prefs.get('snake-size');
for (const input of sizeInputs) {
  if (isSize(savedSize)) input.checked = input.value === savedSize;
  input.addEventListener('change', () => {
    prefs.set('snake-size', input.value);
    input.blur();
  });
}

if (compat.mobile) document.body.dataset.mobile = '';
el('info').textContent = describe(compat);
if (import.meta.env.DEV) {
  el('info').insertAdjacentHTML('beforeend', ' · <a href="./bench/">banco de pruebas</a>');
}

renderBest();
renderState(host.state);

// ?debug: deja el motor a mano en la consola (window.tabArcade) para inspeccionar o automatizar.
if (params.has('debug')) {
  Object.assign(window, { tabArcade: { host, screen, compat, book, start, get placement() { return placement; } } });
}

// Link directo a un juego: ?play=flappy | snake | tetris | pong | invaders
const play = params.get('play');
if (play && GAMES[play]) start(play);
