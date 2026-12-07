import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: el mismo build sirve en Vercel (/) y en GitHub Pages (/nombre-del-repo/).
  base: './',
  // bench/index.html solo existe en `npm run dev`: el build publica únicamente index.html.
});
