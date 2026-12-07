import { hex, PixelBuffer } from '../src/engine/pixels.ts';
import { TabScreen } from '../src/engine/tab-screen.ts';

const screen = new TabScreen({ target: 'tab', maxFps: 30, titleKick: true, kickDelayMs: 8 });
const buf = new PixelBuffer(16, 16);
const toggle = document.getElementById('toggle') as HTMLButtonElement;
const fpsSelect = document.getElementById('fps') as HTMLSelectElement;
const stats = document.getElementById('stats') as HTMLElement;

let timer: ReturnType<typeof setInterval> | null = null;
let frame = 0;
let costSum = 0;
let startedAt = 0;

function settings() {
  const mode = (document.querySelector('input[name=mode]:checked') as HTMLInputElement).value;
  return { fps: Number(fpsSelect.value), kick: mode === 'kick' };
}

function draw(): void {
  buf.fill(hex('#101018'));
  const x = frame % 16;
  buf.rect((x + 15) % 16, 0, 1, 16, hex('#6b5a1a'));
  buf.rect(x, 0, 1, 16, hex('#ffd83a'));
  buf.rect(0, 15, ((frame >> 4) % 16) + 1, 1, hex('#5cc236'));
}

function start(): void {
  const { fps, kick } = settings();
  screen.setOptions({ maxFps: fps, titleKick: kick });
  screen.claim();
  screen.setTitle(kick ? 'Banco · con truco' : 'Banco · solo href');
  frame = 0;
  costSum = 0;
  startedAt = performance.now();
  timer = setInterval(() => {
    frame++;
    draw();
    const before = screen.stats.presented;
    screen.presentIcon(buf);
    if (screen.stats.presented > before) costSum += screen.stats.lastCostMs;
    if (frame % 15 === 0) {
      const secs = (performance.now() - startedAt) / 1000;
      const sent = screen.stats.presented;
      stats.textContent =
        `Pedidos: ${fps} fps · enviados a la pestaña: ${(sent / secs).toFixed(1)} fps\n` +
        `Costo por cuadro (canvas + toDataURL + href): ${(costSum / Math.max(1, sent)).toFixed(2)} ms\n` +
        (kick ? 'Con el truco, Chrome debería mostrar casi todos.' : 'Sin el truco, Chrome muestra ~5 por segundo aunque mandes más.');
    }
  }, 1000 / fps);
  toggle.textContent = 'Parar';
}

function stop(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
  screen.release();
  toggle.textContent = 'Empezar';
}

toggle.addEventListener('click', () => (timer === null ? start() : stop()));
for (const input of document.querySelectorAll('input[name=mode], #fps')) {
  input.addEventListener('change', () => {
    if (timer !== null) {
      stop();
      start();
    }
  });
}
