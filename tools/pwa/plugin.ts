import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport, type Plugin, type Rollup } from 'vite';
import type { IconStyle } from './icons.ts';
import { encodePng } from './png.ts';

type IconsModule = typeof import('./icons.ts');

// The renderer imports game sources (extensionless TS), so it goes through Vite's module
// runner instead of being imported by the config, which Node's native loader can't handle.
let iconsModule: Promise<IconsModule> | null = null;
function loadIcons(root: string): Promise<IconsModule> {
  iconsModule ??= runnerImport<IconsModule>(join(root, 'tools/pwa/icons.ts'), {
    configFile: false,
    root,
    logLevel: 'warn',
  }).then((r) => r.module);
  return iconsModule;
}

/** PWA icons, by published path. Referenced from index.html and manifest.webmanifest. */
export const WEB_ICONS: Record<string, { size: number; style: IconStyle }> = {
  'icons/icon-192.png': { size: 192, style: 'square' },
  'icons/icon-512.png': { size: 512, style: 'square' },
  'icons/maskable-512.png': { size: 512, style: 'maskable' },
  'icons/apple-touch-icon.png': { size: 180, style: 'square' },
  'icons/favicon-32.png': { size: 32, style: 'square' },
};

const MANIFEST = 'manifest.webmanifest';

/** Precached besides the hashed entry assets. All relative, so any deploy path works. */
export const STATIC_PRECACHE = ['./', 'index.html', MANIFEST, ...Object.keys(WEB_ICONS)];

async function webIcon(root: string, path: string): Promise<Buffer | null> {
  const def = WEB_ICONS[path];
  if (!def) return null;
  const { renderIcon } = await loadIcons(root);
  return encodePng(renderIcon(def.size, def.style));
}

type OutputChunk = Rollup.OutputChunk;

/**
 * The game's entry chunk plus everything it imports statically and its CSS: not the
 * lazy Capacitor chunk, and not the dev tool pages' own chunks.
 */
export function entryFiles(bundle: Rollup.OutputBundle, entryName: string): string[] {
  const chunks = new Map<string, OutputChunk>();
  for (const item of Object.values(bundle)) {
    if (item.type === 'chunk') chunks.set(item.fileName, item);
  }
  const entry = [...chunks.values()].find((c) => c.isEntry && c.name === entryName);
  if (!entry) throw new Error(`pwa: entry chunk "${entryName}" not found`);
  const out = new Set<string>();
  const visit = (c: OutputChunk): void => {
    if (out.has(c.fileName)) return;
    out.add(c.fileName);
    const meta = (c as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata;
    for (const css of meta?.importedCss ?? []) out.add(css);
    for (const dep of c.imports) {
      const d = chunks.get(dep);
      if (d) visit(d);
    }
  };
  visit(entry);
  return [...out].sort();
}

/**
 * Hand-rolled PWA support (smaller than vite-plugin-pwa/Workbox for one cache-first
 * worker): serves and emits the generated icons, and emits `sw.js` with a precache
 * list of the hashed entry assets.
 */
export function pwa(opts: { entry: string; root: string }): Plugin {
  return {
    name: 'plasmabricks-pwa',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0]?.replace(/^\//, '') ?? '';
        if (!(path in WEB_ICONS)) return next();
        webIcon(opts.root, path).then((png) => {
          res.setHeader('Content-Type', 'image/png');
          res.end(png);
        }, next);
      });
    },
    async generateBundle(_options, bundle) {
      const files = [...STATIC_PRECACHE, ...entryFiles(bundle, opts.entry)];
      const template = readFileSync(join(opts.root, 'tools/pwa/sw.js'), 'utf8');
      // Hashed file names change with content; the unhashed files (icons, manifest) are
      // hashed here, so any change to what is precached names a new cache.
      const hash = createHash('sha256').update(files.join('\n')).update(template);
      for (const fileName of Object.keys(WEB_ICONS)) {
        const source = (await webIcon(opts.root, fileName)) as Buffer;
        hash.update(source);
        this.emitFile({ type: 'asset', fileName, source });
      }
      hash.update(readFileSync(join(opts.root, 'public', MANIFEST)));
      const version = hash.digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `self.__PRECACHE = ${JSON.stringify({ version, files })};\n${template}`,
      });
    },
  };
}
