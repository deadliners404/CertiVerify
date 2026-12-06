import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // The API is proxied so the browser sees one origin: cookies work
      // without any CORS configuration during development.
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: false
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
