import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  // rutas relativas: itch.io sirve el juego desde una subcarpeta
  base: './',
  plugins: [preact()],
  build: { chunkSizeWarningLimit: 1000 },
  server: { port: 5173 },
});
