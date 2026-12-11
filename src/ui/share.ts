import type { GameResult } from '../games/types.ts';

/** Lo que se comparte: el formato de navigator.share. */
export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/** La página sin parámetros ni ancla (https://…/tab-arcade/). */
export function siteUrl(pageUrl: string): string {
  const u = new URL(pageUrl);
  u.search = '';
  u.hash = '';
  return u.toString();
}

/** Link directo a un juego: la página lo arranca sola (?play=id). */
export function gameUrl(pageUrl: string, gameId: string): string {
  const u = new URL(siteUrl(pageUrl));
  u.searchParams.set('play', gameId);
  return u.toString();
}

/** "Hice 23 puntos en Flappy…" con el link a ese juego. */
export function scoreShare(pageUrl: string, game: { id: string; name: string }, result: GameResult): SharePayload {
  const points = `${result.score} ${result.score === 1 ? 'punto' : 'puntos'}`;
  const brag = result.newRecord ? `¡Récord! Hice ${points}` : `Hice ${points}`;
  return {
    title: `Tab Arcade · ${game.name}`,
    text: `${brag} en ${game.name} jugando adentro de la pestaña del navegador 🕹️ ¿Me ganás?`,
    url: gameUrl(pageUrl, game.id),
  };
}

/** Para mandarse el link desde el celu a la compu. */
export function siteShare(pageUrl: string): SharePayload {
  return {
    title: 'Tab Arcade',
    text: 'Tab Arcade: juegos que se juegan adentro de la pestaña del navegador. Para abrir en la compu:',
    url: siteUrl(pageUrl),
  };
}

/** Texto y link juntos, para copiar o para WhatsApp. */
export function shareLine(p: SharePayload): string {
  return `${p.text} ${p.url}`;
}

/** Web intent de X (docs.x.com: x.com/intent/tweet con text y url). */
export function xIntentUrl(p: SharePayload): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(p.text)}&url=${encodeURIComponent(p.url)}`;
}

export function whatsappUrl(p: SharePayload): string {
  return `https://wa.me/?text=${encodeURIComponent(shareLine(p))}`;
}

/** Copia al portapapeles. Devuelve false si el navegador no dejó. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Sin la API moderna (o sin permiso): el método viejo, con un textarea invisible.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** La hoja de compartir del sistema (celulares y algunos escritorios). */
export async function nativeShare(p: SharePayload): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator.share !== 'function' || (navigator.canShare && !navigator.canShare(p))) return 'unsupported';
  try {
    await navigator.share(p);
    return 'shared';
  } catch (err) {
    return err instanceof DOMException && err.name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}
