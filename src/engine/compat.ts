export type Engine = 'chromium' | 'gecko' | 'webkit' | 'unknown';

/** Lo que el navegador deja hacer con la pestaña. */
export interface Compat {
  engine: Engine;
  mobile: boolean;
  /** Se ven las pestañas, y con ellas el título (en celulares no). */
  tabsVisible: boolean;
  /** La pestaña muestra los cambios de favicon mientras la página está abierta (Safari no). */
  liveIcon: boolean;
  /** Tope de cambios de favicon por segundo. */
  maxFps: number;
  /** Truco del título para repintar la pestaña al instante (solo sirve en Chromium). */
  titleKick: boolean;
  /** Modo forzado por URL (?target=tab|mirror). */
  forced: 'tab' | 'mirror' | null;
}

/** Qué usa cada juego para mostrarse. */
export interface GameNeeds {
  icon: boolean;
  title: boolean;
}

export interface Placement {
  /** 'tab': se juega mirando la pestaña. 'mirror': la pantalla se muestra ampliada en la página. */
  target: 'tab' | 'mirror';
  /** Por qué no se juega en la pestaña, si aplica. */
  reason: string | null;
}

/** Lo mínimo de `navigator` que necesitamos (así se puede testear con objetos falsos). */
export interface NavigatorLike {
  userAgent: string;
  maxTouchPoints?: number;
  userAgentData?: { brands?: { brand: string }[]; mobile?: boolean };
}

/**
 * No existe una API para saber qué muestra la pestaña, así que decidimos por navegador:
 * - Chromium (Chrome, Edge, Brave, Opera, Arc): favicon a 30 fps con el truco del título.
 * - Firefox: cambiar el href funciona desde Firefox 33, pero procesa los íconos en tandas
 *   de 100 ms, así que más de ~10 fps no tiene sentido. El truco del título no aplica.
 * - Safari: el título se actualiza, el favicon no.
 * - Celulares: no se ven las pestañas.
 */
export function detectCompat(nav: NavigatorLike, search = ''): Compat {
  const ua = nav.userAgent;
  const brands = nav.userAgentData?.brands ?? [];
  const iPadOS = /Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1;
  const mobile = nav.userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || iPadOS);

  const chromium =
    brands.some((b) => /Chromium|Google Chrome|Microsoft Edge|Opera|Brave/i.test(b.brand)) ||
    /\b(Chrome|Chromium|CriOS|Edg|EdgiOS|OPR)\//.test(ua);
  const gecko = !chromium && /\b(Firefox|FxiOS)\//.test(ua);
  const webkit = !chromium && !gecko && /AppleWebKit/.test(ua);
  const engine: Engine = chromium ? 'chromium' : gecko ? 'gecko' : webkit ? 'webkit' : 'unknown';

  const base: Compat = {
    engine,
    mobile,
    tabsVisible: !mobile,
    liveIcon: engine !== 'webkit',
    maxFps: engine === 'chromium' ? 30 : engine === 'gecko' ? 10 : 15,
    titleKick: engine === 'chromium' || engine === 'unknown',
    forced: null,
  };
  return applyOverrides(base, search);
}

/** Dónde se juega un juego en este navegador, y por qué si no es en la pestaña. */
export function placementFor(c: Compat, needs: GameNeeds): Placement {
  if (c.forced) return { target: c.forced, reason: c.forced === 'mirror' ? 'Modo espejo forzado por URL.' : null };
  if (!c.tabsVisible) return { target: 'mirror', reason: 'En el celu no se ven las pestañas, así que el juego se ve acá en la página.' };
  if (needs.icon && !c.liveIcon) {
    return { target: 'mirror', reason: 'Safari no actualiza el favicon mientras la página está abierta, así que este juego se ve acá en la página.' };
  }
  return { target: 'tab', reason: null };
}

/** Overrides por URL para probar: ?target=mirror|tab  ?fps=N  ?kick=0|1 */
function applyOverrides(c: Compat, search: string): Compat {
  const p = new URLSearchParams(search);
  const target = p.get('target');
  if (target === 'tab' || target === 'mirror') c = { ...c, forced: target };
  const fps = Number(p.get('fps'));
  if (Number.isFinite(fps) && fps >= 1 && fps <= 120) c = { ...c, maxFps: Math.round(fps) };
  const kick = p.get('kick');
  if (kick === '0' || kick === '1') c = { ...c, titleKick: kick === '1' };
  return c;
}
