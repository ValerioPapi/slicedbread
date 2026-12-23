import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const service = `http://127.0.0.1:${process.env.STUDIO_PORT ?? 4517}`;

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 4518, proxy: { '/api': service, '/files': service } },
  build: { outDir: 'dist', emptyOutDir: true },
});
