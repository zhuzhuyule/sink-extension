import { defineConfig } from 'vite';
import { resolve } from 'path';
import preact from '@preact/preset-vite';
import svgr from 'vite-plugin-svgr';
import makeManifest from './scripts/make-manifest';
import type { BrowserTarget } from './src/manifest';

const target: BrowserTarget =
  process.env.TARGET === 'firefox' ? 'firefox' : 'chrome';

const src = resolve(__dirname, 'src');
const assetsDir = resolve(src, 'assets');
const outDir = resolve(
  __dirname,
  target === 'firefox' ? 'sink-tool-firefox' : 'sink-tool'
);
const publicDir = resolve(__dirname, 'public');

export default defineConfig({
  resolve: {
    alias: {
      '@src': src,
      '@assets': assetsDir,
    },
  },
  plugins: [svgr(), preact(), makeManifest(target, outDir)],
  publicDir,
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(src, 'background', 'index.ts'),
        popup: resolve(src, 'popup', 'index.html'),
        sidepanel: resolve(src, 'sidepanel', 'index.html'),
        options: resolve(src, 'options', 'index.html'),
      },
      output: {
        entryFileNames: chunk => `src/${chunk.name}/index.js`,
      },
    },
  },
});
