export type Action = 'primary' | 'up' | 'down' | 'left' | 'right' | 'pause' | 'exit';

/** De dónde vino la acción: cada juego decide qué aceptar (Flappy ignora los deslizamientos, Snake los usa). */
export type InputSource = 'key' | 'tap' | 'swipe' | 'release';

const KEYS: Record<string, Action> = {
  Space: 'primary',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyP: 'pause',
  Escape: 'exit',
};

/** Teclas que hay que frenar para que la página no scrollee mientras se juega. */
const SWALLOW = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Distancia mínima (px) para que un arrastre cuente como deslizamiento. */
const SWIPE_MIN = 28;

export interface InputOptions {
  /** ¿Hay un juego activo? Si no, las teclas siguen su curso normal (botones, scroll). */
  isActive(): boolean;
  /** Si devuelve 'resumed', la acción solo sacó al juego de la pausa: el resto de ese toque no cuenta. */
  onAction(action: Action, source: InputSource): 'resumed' | undefined | void;
  /** Se soltó una tecla (solo teclado). */
  onRelease?(action: Action): void;
}

/**
 * Teclado + toque/clic + deslizar → acciones. Ignora la autorrepetición del teclado
 * (mantener apretado espacio no es aletear 30 veces por segundo).
 * Un toque manda 'primary' al apoyar el dedo (sin esperar a soltarlo, para que responda rápido).
 * Al soltar manda la dirección si el dedo se arrastró, o 'primary' con origen 'release' si no.
 * Cada juego elige cuál escuchar.
 */
export function bindInput(opts: InputOptions): () => void {
  let start: { x: number; y: number; id: number; resumed: boolean } | null = null;

  const onKey = (e: KeyboardEvent) => {
    if (!opts.isActive() || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = KEYS[e.code];
    if (!action) return;
    // Con el foco en un botón o link (si llegaste con Tab a "Copiar", por ejemplo), el espacio es de ese botón. Esc sale igual.
    if (action !== 'exit' && (e.target as Element | null)?.closest?.('button, a, summary')) return;
    if (SWALLOW.has(e.code) || action === 'exit') e.preventDefault();
    if (e.repeat) return;
    opts.onAction(action, 'key');
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const action = KEYS[e.code];
    if (action && opts.isActive()) opts.onRelease?.(action);
  };

  const ignored = (e: PointerEvent) =>
    !!(e.target as Element | null)?.closest('button, a, input, select, label, summary, [data-no-tap]');

  const onDown = (e: PointerEvent) => {
    if (!opts.isActive() || e.button !== 0 || ignored(e)) return;
    e.preventDefault();
    const resumed = opts.onAction('primary', 'tap') === 'resumed';
    start = { x: e.clientX, y: e.clientY, id: e.pointerId, resumed };
  };

  const onUp = (e: PointerEvent) => {
    const s = start;
    start = null;
    // Si al apoyar el dedo se salió de la pausa, soltarlo no es jugada (el Tetris rotaría).
    if (!s || s.id !== e.pointerId || s.resumed || !opts.isActive()) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    // Soltó sin arrastrar: un toque "completo" (el Tetris rota acá, para no rotar en cada deslizamiento).
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return opts.onAction('primary', 'release');
    const action: Action = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    opts.onAction(action, 'swipe');
  };

  const onCancel = () => {
    start = null;
  };

  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
  };
}
