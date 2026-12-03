import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { pwa } from './tools/pwa/plugin.ts';

// Shown in debug output so a pasted log says which build it came from.
function buildId(): string {
  const day = new Date().toISOString().slice(0, 10);
  try {
    return `${execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()} ${day}`;
  } catch {
    return day;
  }
}

// Every tools/*.html page is built automatically: add a page by adding the file.
function toolPages(): Record<string, string> {
  const pages: Record<string, string> = {};
  for (const f of readdirSync('tools'))
    if (f.endsWith('.html')) pages[f.slice(0, -5)] = `tools/${f}`;
  return pages;
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(buildId()) },
  // Relative asset URLs work under any path (LAN dev, static hosting, the Capacitor shell).
  base: './',
  server: { host: true },
  // Icons and the service worker; it precaches the game, not the dev tool pages.
  plugins: [pwa({ entry: 'main', root: fileURLToPath(new URL('.', import.meta.url)) })],
  build: {
    target: 'es2022',
    // Multi-page so the dev gallery ships alongside the game.
    rollupOptions: {
      input: { main: 'index.html', ...toolPages() },
    },
  },
});
