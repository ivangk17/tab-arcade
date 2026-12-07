export interface LoopHandlers {
  /** Avanza la simulación exactamente `stepMs`. */
  update(stepMs: number): void;
  /** Se llama una vez por vuelta del loop, después de los updates que tocaban. */
  render(): void;
}

/**
 * Loop de paso fijo con acumulador.
 *
 * Usa setTimeout en vez de requestAnimationFrame: lo que dibujamos va a la pestaña,
 * no a la página, así que no hay nada que sincronizar con el refresco del monitor,
 * y el ritmo del juego queda igual en 60 o 144 Hz. El acumulador absorbe el jitter
 * de los timers; si el hilo se trabó, recuperamos como mucho `maxCatchUp` pasos
 * en vez de "teletransportar" el juego.
 */
export class FixedLoop {
  readonly stepMs: number;
  private readonly handlers: LoopHandlers;
  private readonly maxCatchUp: number;
  private acc = 0;
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(stepMs: number, handlers: LoopHandlers, maxCatchUp = 5) {
    this.stepMs = stepMs;
    this.handlers = handlers;
    this.maxCatchUp = maxCatchUp;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.acc = 0;
    this.last = performance.now();
    this.schedule(this.stepMs);
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay: number): void {
    this.timer = setTimeout(this.tick, delay);
  }

  private readonly tick = (): void => {
    if (!this.running) return;
    const now = performance.now();
    const elapsed = Math.min(now - this.last, this.stepMs * this.maxCatchUp);
    this.last = now;
    this.acc += elapsed;
    let steps = 0;
    while (this.acc >= this.stepMs) {
      this.handlers.update(this.stepMs);
      this.acc -= this.stepMs;
      steps++;
    }
    if (steps > 0) this.handlers.render();
    // Apuntamos al próximo borde de paso para no acumular deriva.
    if (this.running) this.schedule(Math.max(1, this.stepMs - this.acc));
  };
}
