const KEY = 'tab-arcade:records:v1';

type Records = Record<string, number>;

/** Récords personales en localStorage. Si el storage no está disponible (modo privado estricto), queda en memoria. */
export class ScoreBook {
  private records: Records;
  private readonly listeners = new Set<(game: string, best: number) => void>();
  private readonly storage: Storage | null;

  constructor(storage: Storage | null = safeLocalStorage()) {
    this.storage = storage;
    this.records = this.load();
  }

  best(game: string): number {
    return this.records[game] ?? 0;
  }

  /** Registra un puntaje. Devuelve true si es récord nuevo. */
  submit(game: string, score: number): boolean {
    if (score <= this.best(game)) return false;
    this.records = { ...this.records, [game]: score };
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.records));
    } catch {
      // Storage lleno o bloqueado: el récord vive hasta que se cierre la página.
    }
    for (const fn of this.listeners) fn(game, score);
    return true;
  }

  onChange(fn: (game: string, best: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private load(): Records {
    try {
      const raw = this.storage?.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== 'object') return {};
      const out: Records = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = Math.floor(v);
      }
      return out;
    } catch {
      return {};
    }
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
