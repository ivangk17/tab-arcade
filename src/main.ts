import './style.css';
import { detectCompat, placementFor, type Compat, type Placement } from './engine/compat.ts';
import { watchFocusLoss } from './engine/focus-guard.ts';
import { GameHost, type HostState } from './engine/host.ts';
import { bindInput } from './engine/input.ts';
import { ScoreBook } from './engine/storage.ts';
import { TabScreen } from './engine/tab-screen.ts';
import { FlappyTab } from './games/flappy/index.ts';
import { InvadersTab } from './games/invaders/index.ts';
import { PongTab } from './games/pong/index.ts';
import { SNAKE_SIZES, SnakeTab } from './games/snake/index.ts';
import { TetrisTab } from './games/tetris/index.ts';
import type { GameResult, TabGame } from './games/types.ts';
import { Mirror } from './ui/mirror.ts';
import { copyText, nativeShare, scoreShare, shareLine, siteShare, whatsappUrl, xIntentUrl, type SharePayload } from './ui/share.ts';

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

// --- ancho de los tableros del título -------------------------------------------

/**
 * Ancho en caracteres Braille (cada uno son 2 columnas). En una pestaña de ancho máximo
 * de Chrome entran unos 16; con muchas pestañas abiertas, menos. Se ajusta jugando, con − y +.
 */
const BOARD = { min: 6, max: 20, step: 2, normal: 12 } as const;

function initialBoardChars(): number {
  // ?ancho=N para probar; si no, lo último que elegiste.
  const fromUrl = Number(params.get('ancho'));
  if (params.has('ancho') && Number.isFinite(fromUrl) && fromUrl >= 4 && fromUrl <= 40) return Math.round(fromUrl);
  const saved = Number(prefs.get('board-chars'));
  if (Number.isInteger(saved) && saved >= BOARD.min && saved <= BOARD.max) return saved;
  // La versión anterior guardaba chico / normal / grande.
  const old = prefs.get('snake-size');
  if (old === 'chico' || old === 'normal' || old === 'grande') return SNAKE_SIZES[old];
  return BOARD.normal;
}

let boardChars = initialBoardChars();

// --- juegos -------------------------------------------------------------------

const GAMES: Record<string, () => TabGame> = {
  flappy: () => new FlappyTab(book),
  invaders: () => new InvadersTab(book),
  // Donde el favicon no se actualiza (Safari), el puntaje de los juegos del título va al final del título.
  snake: () => new SnakeTab(book, { chars: boardChars, scoreInTitle: !compat.liveIcon }),
  tetris: () => new TetrisTab(book, { chars: boardChars, scoreInTitle: !compat.liveIcon }),
  pong: () => new PongTab(book, { chars: boardChars, scoreInTitle: !compat.liveIcon }),
};

// --- página -------------------------------------------------------------------

const mirror = new Mirror(el<HTMLCanvasElement>('mirror'));
const mirrorToggle = el<HTMLInputElement>('mirror-toggle');
const status = el('status');
const notice = el('notice');
const boardSize = el('board-size');
const boardOut = el<HTMLOutputElement>('board-chars');
const narrower = el<HTMLButtonElement>('narrower');
const wider = el<HTMLButtonElement>('wider');
const resultBox = el('result');
const resultText = el('result-text');
const shareBox = el('share');
const shareNative = el<HTMLButtonElement>('share-native');
const shareCopy = el<HTMLButtonElement>('share-copy');
const shareX = el<HTMLAnchorElement>('share-x');
const shareWa = el<HTMLAnchorElement>('share-wa');
const demo = document.querySelector<HTMLVideoElement>('.demo video');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let placement: Placement = { target: 'tab', reason: null };
let shown: { game: TabGame; result: GameResult; share: SharePayload } | null = null;
const showMirror = () => placement.target === 'mirror' || mirrorToggle.checked;
/** En el celu (y donde el sistema lo ofrece) se comparte con la hoja nativa; si no, copiar, X y WhatsApp. */
const useNativeShare = compat.mobile && typeof navigator.share === 'function';

const host = new GameHost(
  screen,
  {
    onFrame: (buf) => {
      if (showMirror()) mirror.draw(buf);
    },
    onState: renderState,
    onResult: renderResult,
  },
  { hasFocus: () => document.hasFocus() },
);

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

/** Lo que explica el cartel de arriba del menú, según el navegador. */
function introNote(c: Compat): string | null {
  if (c.forced === 'mirror') return 'Modo espejo forzado por URL: los juegos se ven acá en la página.';
  if (!c.tabsVisible) {
    return 'Estos juegos se juegan en la pestaña de la compu, como en el video. En el celu no se ven las pestañas, así que acá se juegan en la página.';
  }
  if (!c.liveIcon) {
    return 'Safari no actualiza el favicon mientras la página está abierta: Flappy e Invaders se ven acá en la página. Snake, Tetris y Pong sí van en la pestaña.';
  }
  return null;
}

/** Sin foco las teclas no llegan a la página (por ejemplo, después de un clic en la barra de direcciones). */
function pausedText(reason: string): string {
  const why = reason === 'manual' ? 'En pausa.' : 'Se pausó porque saliste de la página.';
  if (compat.mobile) return `${why} Tocá la pantalla para seguir.`;
  return document.hasFocus() ? `${why} Cualquier tecla o un clic para seguir.` : `${why} Hacé clic acá para seguir.`;
}

function renderState(state: HostState): void {
  const body = document.body;
  const game = state.kind === 'idle' ? null : state.game;
  body.dataset.state = state.kind;
  if (game) body.dataset.target = placement.target;
  else delete body.dataset.target;

  el('mirror').hidden = !(game && showMirror());
  mirrorToggle.closest('label')!.hidden = compat.mobile || placement.target === 'mirror';

  // En el celu ya lo explica el cartel del menú.
  const reason = game && !compat.mobile ? placement.reason : null;
  notice.textContent = reason ?? '';
  notice.hidden = !reason;

  // El ancho del tablero se ajusta jugando: solo tiene sentido si el tablero está en la pestaña.
  boardSize.hidden = !(game?.needs.title && placement.target === 'tab');
  renderBoardSize();

  if (state.kind === 'paused') status.textContent = pausedText(state.reason);
  else if (game) status.textContent = compat.mobile ? game.hint.touch : game.hint.keys;
  status.hidden = shown !== null;

  playDemo(state.kind === 'idle');
}

function renderResult(result: GameResult | null, game: TabGame | null): void {
  shown = result && game ? { game, result, share: scoreShare(location.href, game, result) } : null;
  resultBox.hidden = !shown;
  status.hidden = shown !== null;
  if (!shown) return;

  const { score, newRecord } = shown.result;
  const strong = document.createElement('strong');
  strong.textContent = String(score);
  const points = score === 1 ? 'punto' : 'puntos';
  if (newRecord) resultText.replaceChildren('🏆 ¡Récord nuevo! ', strong, ` ${points} en ${shown.game.name}`);
  else if (score === 0) resultText.replaceChildren(strong, ` puntos en ${shown.game.name}. ¡La próxima sale!`);
  else resultText.replaceChildren('Hiciste ', strong, ` ${points} en ${shown.game.name}`);

  // Un cero no se comparte.
  shareBox.hidden = score === 0;
  shareNative.hidden = !useNativeShare;
  shareCopy.hidden = useNativeShare;
  shareX.hidden = useNativeShare;
  shareWa.hidden = useNativeShare;
  shareX.href = xIntentUrl(shown.share);
  shareWa.href = whatsappUrl(shown.share);
  shareCopy.textContent = 'Copiar';
}

function renderBoardSize(): void {
  boardOut.value = String(boardChars);
  narrower.disabled = boardChars <= BOARD.min;
  wider.disabled = boardChars >= BOARD.max;
}

/** Cambia el ancho y, si estás en un juego del título, lo arranca de nuevo con el tablero nuevo. */
function changeBoard(delta: number): void {
  const next = Math.min(BOARD.max, Math.max(BOARD.min, boardChars + delta));
  if (next === boardChars) return;
  boardChars = next;
  prefs.set('board-chars', String(next));
  const game = host.current;
  if (game?.needs.title) start(game.id);
  else renderBoardSize();
}

function renderBest(): void {
  for (const node of document.querySelectorAll<HTMLElement>('[data-best]')) {
    node.textContent = String(book.best(node.dataset.best ?? ''));
  }
}

/** El video del menú: se pausa mientras jugás (y no arranca solo si pediste menos movimiento). */
function playDemo(on: boolean): void {
  if (!demo) return;
  if (on && !reduceMotion.matches) demo.play().catch(() => {});
  else demo.pause();
}

function flash(button: HTMLElement, text: string, back: string): void {
  button.textContent = text;
  setTimeout(() => {
    if (button.textContent === text) button.textContent = back;
  }, 2200);
}

function describe(c: Compat): string {
  const name = { chromium: 'Chromium', gecko: 'Firefox', webkit: 'Safari/WebKit', unknown: 'navegador desconocido' }[c.engine];
  if (!c.tabsVisible) return `${name} · modo espejo`;
  if (!c.liveIcon) return `${name} · favicon fijo, título en vivo`;
  return `${name} · favicon hasta ${c.maxFps} fps${c.titleKick ? ' · truco del título activo' : ''}`;
}

// --- cableado -----------------------------------------------------------------

bindInput({ isActive: () => host.isActive, onAction: (a, source) => host.action(a, source), onRelease: (a) => host.release(a) });

// En el menú: 1–5 (o F, I, S, T) eligen juego, espacio repite el último que jugaste.
const MENU_KEYS: Record<string, string> = {
  Digit1: 'flappy', Digit2: 'invaders', Digit3: 'snake', Digit4: 'tetris', Digit5: 'pong',
  Numpad1: 'flappy', Numpad2: 'invaders', Numpad3: 'snake', Numpad4: 'tetris', Numpad5: 'pong',
  KeyF: 'flappy', KeyI: 'invaders', KeyS: 'snake', KeyT: 'tetris',
};

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (host.isActive) {
    // Jugando: − y + cambian el ancho del tablero (si se ve el control).
    if (boardSize.hidden) return;
    if (e.key === '-' || e.key === '_') changeBoard(-BOARD.step);
    else if (e.key === '+' || e.key === '=') changeBoard(BOARD.step);
    else return;
    e.preventDefault();
    return;
  }
  if ((e.target as Element | null)?.closest?.('button, a, input, select, summary')) return;
  const id = e.code === 'Space' ? (prefs.get('last-game') ?? 'flappy') : (MENU_KEYS[e.code] ?? null);
  if (!id || !GAMES[id]) return;
  e.preventDefault();
  start(id);
});

watchFocusLoss((reason) => host.pause(reason));
// Con el juego ya en pausa, el texto igual tiene que cambiar: ¿anda el teclado o hay que hacer clic?
for (const type of ['focus', 'blur'] as const) {
  window.addEventListener(type, () => {
    if (host.state.kind === 'paused') host.refresh();
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-game]')) {
  btn.addEventListener('click', () => start(btn.dataset.game ?? ''));
}
el('exit').addEventListener('click', () => host.stop());
narrower.addEventListener('click', () => changeBoard(-BOARD.step));
wider.addEventListener('click', () => changeBoard(BOARD.step));
mirrorToggle.addEventListener('change', () => {
  mirrorToggle.blur(); // si no, el espacio lo destilda en vez de jugar
  renderState(host.state);
});
book.onChange(renderBest);

// Compartir el puntaje. Después de cada clic se saca el foco del botón: el espacio es para jugar.
shareCopy.addEventListener('click', async () => {
  shareCopy.blur();
  if (!shown) return;
  flash(shareCopy, (await copyText(shareLine(shown.share))) ? '¡Copiado!' : 'No se pudo copiar', 'Copiar');
});
shareNative.addEventListener('click', async () => {
  shareNative.blur();
  if (!shown) return;
  const outcome = await nativeShare(shown.share);
  if (outcome === 'unsupported') {
    flash(shareNative, (await copyText(shareLine(shown.share))) ? '¡Link copiado!' : 'No se pudo compartir', 'Compartir');
  }
});
for (const link of [shareX, shareWa]) link.addEventListener('click', () => link.blur());

// Cartel de arriba del menú (celu, Safari) y "Mandátelo a la compu".
const intro = introNote(compat);
if (intro) {
  el('intro-text').textContent = intro;
  el('intro-note').hidden = false;
}
if (!compat.tabsVisible && compat.forced !== 'mirror') {
  const send = el<HTMLButtonElement>('send-to-pc');
  const sendStatus = el('send-status');
  send.hidden = false;
  send.addEventListener('click', async () => {
    const payload = siteShare(location.href);
    const outcome = await nativeShare(payload);
    if (outcome !== 'unsupported') return;
    sendStatus.textContent = (await copyText(shareLine(payload)))
      ? '¡Link copiado! Pegalo en un chat o un mail para abrirlo en la compu.'
      : `Abrí ${payload.url} en la compu.`;
  });
}

if (reduceMotion.matches && demo) {
  demo.removeAttribute('autoplay');
  demo.controls = true;
}

if (compat.mobile) document.body.dataset.mobile = '';
if (params.has('debug') || import.meta.env.DEV) {
  const debug = el('debug');
  debug.hidden = false;
  debug.textContent = describe(compat);
  if (import.meta.env.DEV) debug.insertAdjacentHTML('beforeend', ' · <a href="./bench/">banco de pruebas</a>');
}

renderBest();
renderState(host.state);

// ?debug: deja el motor a mano en la consola (window.tabArcade) para inspeccionar o automatizar.
if (params.has('debug')) {
  Object.assign(window, {
    tabArcade: { host, screen, compat, book, start, changeBoard, get placement() { return placement; }, get boardChars() { return boardChars; } },
  });
}

// Link directo a un juego (el que se comparte): ?play=flappy | invaders | snake | tetris | pong
const play = params.get('play');
if (play && GAMES[play]) start(play);
