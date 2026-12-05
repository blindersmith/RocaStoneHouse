import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { stonehouseApi } from './server/vite-api';

// One id per build. The bundle carries it as __BUILD_ID__ and the build
// publishes it in version.json, so an open page can tell a new deploy has
// landed (see src/lib/update.ts).
const BUILD_ID = Date.now().toString(36);

const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) + '\n' });
  },
});

// The site lives at bradlindersmith.com/stonehouse, copied into the
// portfolio's public folder, so everything is built under /stonehouse/.
export default defineConfig(({ command }) => ({
  base: '/stonehouse/',
  plugins: [react(), versionFile(), stonehouseApi()],
  define: { __BUILD_ID__: JSON.stringify(command === 'build' ? BUILD_ID : 'dev') },
  build: {
    outDir: 'dist/stonehouse',
    emptyOutDir: true,
    // In-app browsers (Facebook, Messenger, Instagram) run on whatever WebView
    // the phone has, which can trail the current browser by a few years.
    target: ['es2019', 'safari13'],
  },
}));
