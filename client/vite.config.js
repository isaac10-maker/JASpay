import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // Autorise l'hote de previsualisation de l'environnement de test.
    // Fichier de developpement uniquement : n'affecte pas le build de production.
    allowedHosts: ['.e2b.app'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
