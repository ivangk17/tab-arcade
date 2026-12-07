export type FocusLossReason = 'hidden' | 'blur' | 'pagehide';

/**
 * Avisa cuando conviene pausar:
 * - visibilitychange → hidden: otra pestaña, ventana minimizada. En segundo plano
 *   los timers bajan a 1 Hz (y más todavía después de 5 minutos), así que el juego se rompería.
 * - blur de la ventana: clic en la barra de direcciones u otra app. El teclado deja de llegar.
 * - pagehide: la página se va (o entra al back/forward cache).
 */
export function watchFocusLoss(onLost: (reason: FocusLossReason) => void): () => void {
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') onLost('hidden');
  };
  const onBlur = () => onLost('blur');
  const onPageHide = () => onLost('pagehide');
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('blur', onBlur);
  window.addEventListener('pagehide', onPageHide);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('pagehide', onPageHide);
  };
}
