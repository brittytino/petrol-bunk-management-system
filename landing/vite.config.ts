import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The project's public page: static files only, no server. The app itself is
// built by the vite.config.ts in the folder above.
const path = (relative: string) => new URL(relative, import.meta.url).pathname;

export default defineConfig({
  root: path('.'),
  publicDir: path('./public'),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path('../src') } },
  server: { port: 3001 },
  build: { outDir: path('../dist-landing'), emptyOutDir: true },
});
