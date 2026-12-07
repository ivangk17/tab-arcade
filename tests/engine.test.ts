import { describe, expect, it } from 'vitest';
import { detectCompat, placementFor } from '../src/engine/compat.ts';
import { hex, PixelBuffer, sprite } from '../src/engine/pixels.ts';
import { ScoreBook } from '../src/engine/storage.ts';

const UA = {
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36',
};

const FLAPPY = { icon: true, title: false };
const SNAKE = { icon: false, title: true };

describe('detectCompat + placementFor', () => {
  it('Chrome y Edge: los dos juegos en la pestaña, favicon a 30 fps con el truco del título', () => {
    for (const ua of [UA.chrome, UA.edge]) {
      const c = detectCompat({ userAgent: ua });
      expect(c).toMatchObject({ engine: 'chromium', liveIcon: true, tabsVisible: true, maxFps: 30, titleKick: true });
      expect(placementFor(c, FLAPPY).target).toBe('tab');
      expect(placementFor(c, SNAKE).target).toBe('tab');
    }
  });

  it('Firefox: pestaña, 10 fps, sin truco', () => {
    const c = detectCompat({ userAgent: UA.firefox });
    expect(c).toMatchObject({ engine: 'gecko', maxFps: 10, titleKick: false });
    expect(placementFor(c, FLAPPY).target).toBe('tab');
  });

  it('Safari de escritorio: el Flappy va al espejo, el Snake sí se juega en la pestaña', () => {
    const c = detectCompat({ userAgent: UA.safari });
    expect(c.liveIcon).toBe(false);
    expect(placementFor(c, FLAPPY)).toMatchObject({ target: 'mirror' });
    expect(placementFor(c, FLAPPY).reason).toMatch(/Safari/);
    expect(placementFor(c, SNAKE)).toEqual({ target: 'tab', reason: null });
  });

  it('iPhone y Android: todo al espejo, con aviso', () => {
    for (const ua of [UA.iphone, UA.android]) {
      const c = detectCompat({ userAgent: ua });
      expect(c.tabsVisible).toBe(false);
      for (const needs of [FLAPPY, SNAKE]) {
        const p = placementFor(c, needs);
        expect(p.target).toBe('mirror');
        expect(p.reason).toBeTruthy();
      }
    }
  });

  it('un iPad que se presenta como Mac cuenta como celular', () => {
    expect(detectCompat({ userAgent: UA.safari, maxTouchPoints: 5 }).mobile).toBe(true);
  });

  it('userAgentData manda por sobre el UA', () => {
    const c = detectCompat({ userAgent: 'raro', userAgentData: { brands: [{ brand: 'Google Chrome' }], mobile: false } });
    expect(c.engine).toBe('chromium');
  });

  it('se puede forzar por URL', () => {
    const c = detectCompat({ userAgent: UA.chrome }, '?target=mirror&fps=12&kick=0');
    expect(c).toMatchObject({ forced: 'mirror', maxFps: 12, titleKick: false });
    expect(placementFor(c, SNAKE).target).toBe('mirror');
  });
});

describe('PixelBuffer', () => {
  it('dibuja sprites con transparencia, los da vuelta y compara cuadros', () => {
    const a = new PixelBuffer(4, 4);
    const b = new PixelBuffer(4, 4);
    a.fill(hex('#000000'));
    b.fill(hex('#000000'));
    const s = sprite(['R.', '.G'], { R: 0xff0000, G: 0x00ff00 });
    a.blit(s, 1, 1);
    expect(a.get(1, 1)).toBe(0xff0000);
    expect(a.get(2, 1)).toBe(0x000000);
    expect(a.get(2, 2)).toBe(0x00ff00);
    expect(a.equals(b)).toBe(false);
    b.blit(s, 1, 1, true);
    expect(b.get(2, 1)).toBe(0x00ff00);
    b.copyFrom(a);
    expect(b.equals(a)).toBe(true);
  });

  it('offset corre la imagen y rellena el hueco', () => {
    const a = new PixelBuffer(3, 1);
    a.set(0, 0, 0xffffff);
    a.offset(1, 0, 0x111111);
    expect(a.get(0, 0)).toBe(0x111111);
    expect(a.get(1, 0)).toBe(0xffffff);
  });

  it('sprite() avisa si falta un color o las filas no coinciden', () => {
    expect(() => sprite(['X'], {})).toThrow();
    expect(() => sprite(['AA', 'A'], { A: 1 })).toThrow();
  });
});

describe('ScoreBook', () => {
  it('guarda solo récords y sobrevive a datos corruptos', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as unknown as Storage;
    const book = new ScoreBook(storage);
    expect(book.submit('flappy', 5)).toBe(true);
    expect(book.submit('flappy', 3)).toBe(false);
    expect(new ScoreBook(storage).best('flappy')).toBe(5);
    store.set('tab-arcade:records:v1', '{roto');
    expect(new ScoreBook(storage).best('flappy')).toBe(0);
  });
});
