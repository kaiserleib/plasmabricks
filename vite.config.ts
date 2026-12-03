import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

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

export default defineConfig({
  define: { __BUILD__: JSON.stringify(buildId()) },
  // Relative asset URLs work under any path (LAN dev, static hosting, the Capacitor shell).
  base: './',
  server: { host: true },
  build: {
    target: 'es2022',
    // Multi-page so the dev gallery ships alongside the game.
    rollupOptions: {
      input: {
        main: 'index.html',
        gallery: 'tools/gallery.html',
      },
    },
  },
});
