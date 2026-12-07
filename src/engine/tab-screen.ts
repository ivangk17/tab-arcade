import { PixelBuffer } from './pixels.ts';

export interface TabScreenOptions {
  /** 'tab': el juego se ve en el favicon. 'mirror': el navegador no lo muestra, solo se usa el título. */
  target: 'tab' | 'mirror';
  /** Tope de cambios de favicon por segundo. */
  maxFps: number;
  /**
   * Truco para Chrome: después de cambiar el favicon, alternar un espacio de ancho cero
   * al final del título. Chrome agrupa los cambios de favicon en tandas de ~200 ms
   * (techo real ~5 fps), pero un cambio de título repinta la pestaña al instante
   * y de paso levanta el favicon nuevo. Medido: ~30 fps reales en vez de ~4,5.
   */
  titleKick: boolean;
  /** Espera entre poner el favicon y alternar el título, para que Chrome alcance a decodificarlo. */
  kickDelayMs: number;
}

export interface TabScreenStats {
  presented: number;
  lastCostMs: number;
}

const ZWSP = '​';

interface RemovedIcon {
  el: HTMLLinkElement;
  parent: Node;
  next: Node | null;
}

type IconAttr = 'href' | 'type' | 'sizes';

/**
 * Dueño del favicon y del título mientras se juega.
 *
 * - Usa un único <link rel="icon"> y solo cambia su href. Reemplazar el elemento da
 *   el mismo techo de fps con más latencia, y agregar uno nuevo Chrome lo ignora.
 * - Solo codifica y manda un cuadro si cambió algún píxel, y nunca más rápido que maxFps.
 *   Si un cuadro llega antes de tiempo, queda pendiente y sale en cuanto se puede.
 * - claim() guarda el título y los íconos originales; release() los devuelve.
 */
export class TabScreen {
  readonly size: number;
  readonly stats: TabScreenStats = { presented: 0, lastCostMs: 0 };
  private opts: TabScreenOptions;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly shown: PixelBuffer;
  private readonly pending: PixelBuffer;

  private claimed = false;
  private link: HTMLLinkElement | null = null;
  private createdLink = false;
  private savedAttrs: Record<IconAttr, string | null> | null = null;
  private removedIcons: RemovedIcon[] = [];
  private savedTitle = '';

  private hasPending = false;
  private forceNext = true;
  private lastPresent = -Infinity;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private kickTimer: ReturnType<typeof setTimeout> | null = null;

  private baseTitle = '';
  private flip = false;
  private appliedTitle = '';

  constructor(opts: TabScreenOptions, size = 16) {
    this.opts = { ...opts };
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('No hay canvas 2D');
    this.ctx = ctx;
    this.shown = new PixelBuffer(size, size);
    this.pending = new PixelBuffer(size, size);
  }

  get options(): Readonly<TabScreenOptions> {
    return this.opts;
  }

  get isClaimed(): boolean {
    return this.claimed;
  }

  setOptions(partial: Partial<TabScreenOptions>): void {
    this.opts = { ...this.opts, ...partial };
  }

  /** Toma el favicon y el título. Guarda lo que había para devolverlo después. */
  claim(): void {
    if (this.claimed) return;
    this.claimed = true;
    this.savedTitle = document.title;

    const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
    const [first, ...rest] = icons;
    if (first) {
      this.link = first;
      this.createdLink = false;
      this.savedAttrs = {
        href: first.getAttribute('href'),
        type: first.getAttribute('type'),
        sizes: first.getAttribute('sizes'),
      };
    } else {
      this.link = document.createElement('link');
      this.link.rel = 'icon';
      document.head.appendChild(this.link);
      this.createdLink = true;
      this.savedAttrs = null;
    }
    // Con más de un ícono el navegador elige uno por tamaño/orden y puede ignorar el nuestro.
    this.removedIcons = rest.map((el) => ({ el, parent: el.parentNode as Node, next: el.nextSibling }));
    for (const { el } of this.removedIcons) el.remove();

    this.link.type = 'image/png';
    this.link.removeAttribute('sizes');

    this.forceNext = true;
    this.hasPending = false;
    this.lastPresent = -Infinity;
    this.flip = false;
    this.baseTitle = this.savedTitle;
    this.appliedTitle = this.savedTitle;
  }

  /** Devuelve el favicon y el título originales. */
  release(): void {
    if (!this.claimed) return;
    this.claimed = false;
    this.clearTimers();
    const link = this.link;
    if (link) {
      if (this.createdLink) {
        link.remove();
      } else if (this.savedAttrs) {
        for (const [name, value] of Object.entries(this.savedAttrs)) {
          if (value === null) link.removeAttribute(name);
          else link.setAttribute(name, value);
        }
      }
    }
    for (const { el, parent, next } of this.removedIcons) {
      parent.insertBefore(el, next && next.parentNode === parent ? next : null);
    }
    this.removedIcons = [];
    this.link = null;
    document.title = this.savedTitle;
  }

  setTitle(text: string): void {
    this.baseTitle = text;
    if (this.claimed) this.applyTitle();
  }

  /** Muestra un cuadro en el favicon (si cambió y si el tope de fps lo permite). */
  presentIcon(buf: PixelBuffer): void {
    if (!this.claimed || this.opts.target !== 'tab') return;
    if (!this.forceNext && buf.equals(this.shown)) {
      this.hasPending = false;
      this.clearFlush();
      return;
    }
    this.pending.copyFrom(buf);
    this.hasPending = true;
    const wait = this.lastPresent + 1000 / this.opts.maxFps - performance.now();
    if (wait > 0) {
      if (this.flushTimer === null) this.flushTimer = setTimeout(this.flush, wait);
      return;
    }
    this.flush();
  }

  private readonly flush = (): void => {
    this.flushTimer = null;
    const link = this.link;
    if (!this.claimed || !this.hasPending || !link) return;
    const t0 = performance.now();
    this.ctx.putImageData(new ImageData(this.pending.data, this.size, this.size), 0, 0);
    link.href = this.canvas.toDataURL('image/png');
    this.shown.copyFrom(this.pending);
    this.hasPending = false;
    this.forceNext = false;
    this.lastPresent = performance.now();
    this.stats.presented++;
    this.stats.lastCostMs = this.lastPresent - t0;
    if (this.opts.titleKick) {
      if (this.kickTimer !== null) clearTimeout(this.kickTimer);
      this.kickTimer = setTimeout(this.kick, this.opts.kickDelayMs);
    }
  };

  private readonly kick = (): void => {
    this.kickTimer = null;
    if (!this.claimed) return;
    this.flip = !this.flip;
    this.applyTitle();
  };

  private applyTitle(): void {
    const t = this.baseTitle + (this.flip ? ZWSP : '');
    if (t === this.appliedTitle) return;
    document.title = t;
    this.appliedTitle = t;
  }

  private clearFlush(): void {
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = null;
  }

  private clearTimers(): void {
    this.clearFlush();
    if (this.kickTimer !== null) clearTimeout(this.kickTimer);
    this.kickTimer = null;
  }
}
