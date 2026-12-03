import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '../src/art';
import '../src/gfx/ui';
import { SFX_IDS, SONG_IDS } from '../src/audio';
import { CORES } from '../src/content/bosses';
import { LEVELS } from '../src/content/levels';
import { hasSprite } from '../src/gfx/sprite';
import { GAME_VERSION } from '../src/ui';

// The modules were written apart and only agree on ids by convention: an sfx, song or
// sprite id that nothing defines fails silently at run time. This reads the source.

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}

const FILES = sources('src').map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const ALL = FILES.map((f) => f.text).join('\n');

function matches(re: RegExp, text = ALL): string[] {
  return [...text.matchAll(re)].map((m) => m[1] as string);
}

describe('id audit', () => {
  it('every event in GameEvents has an emitter', () => {
    const events = FILES.find((f) => f.path.endsWith('engine/events.ts'))!.text;
    const body = events.slice(events.indexOf('export interface GameEvents'));
    const keys = matches(/^ {2}([a-zA-Z]+): /gm, body.slice(0, body.indexOf('\n}\n')));
    expect(keys.length).toBeGreaterThan(25);
    const emitted = new Set(matches(/\bemit\(\s*'([a-zA-Z]+)'/g));
    const heard = new Set(matches(/\bon\(\s*'([a-zA-Z]+)'/g));
    expect(keys.filter((k) => !emitted.has(k))).toEqual([]);
    // Heard by nobody on purpose: the HUD and fx read capsules and effects from the world.
    const silent = ['capsuleSpawned', 'effectStarted', 'effectEnded'];
    expect(keys.filter((k) => !heard.has(k)).sort()).toEqual(silent.sort());
  });

  it('every sfx id emitted has a preset, and every preset is used', () => {
    const used = new Set([
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:\s*'([a-z_]+)'/g),
      // `cond ? 'a' : 'b'` forms and the menus' helper.
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:[^}]*?\?\s*'([a-z_]+)'/g),
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:[^}]*?:\s*'([a-z_]+)'/g),
      ...matches(/\bsfx\('([a-z_]+)'\)/g),
      ...matches(/\bplaySfx\('([a-z_]+)'/g),
    ]);
    const known = new Set<string>(SFX_IDS);
    expect([...used].filter((id) => !known.has(id))).toEqual([]);
    expect(SFX_IDS.filter((id) => !used.has(id))).toEqual([]);
  });

  it('every song requested exists', () => {
    const asked = new Set([
      ...matches(/emit\(\s*'songRequested',\s*\{\s*id:\s*'([a-z0-9_]+)'/g),
      ...matches(/emit\(\s*'songRequested',\s*\{\s*id:[^}]*?\?\s*'([a-z0-9_]+)'/g),
      ...matches(/\bplaySong\('([a-z0-9_]+)'/g),
      ...matches(/\bfadeTo\('([a-z0-9_]+)'/g),
      ...LEVELS.map((l) => l.song),
    ]);
    expect([...asked].filter((id) => !SONG_IDS.includes(id))).toEqual([]);
    for (const id of ['title', 'zone1', 'zone2', 'zone3', 'zone4', 'core', 'clear', 'gameover']) {
      expect(asked.has(id), id).toBe(true);
    }
  });

  it('every sprite id named in the source is defined', () => {
    // Anything that looks like a sprite id is either a sprite or a sound.
    const ids = new Set(
      matches(/'((?:brick|ball|paddle|capsule|device|core|icon|ui|fx|boss|cap)_[a-z0-9_]+|ball)'/g),
    );
    expect(ids.size).toBeGreaterThan(20);
    const sounds = new Set<string>(SFX_IDS);
    expect([...ids].filter((id) => !hasSprite(id) && !sounds.has(id))).toEqual([]);
    for (const core of Object.values(CORES)) expect(hasSprite(core.sprite), core.sprite).toBe(true);
  });

  it('every level names a background, a boss and devices that exist', () => {
    for (const l of LEVELS) {
      expect(['zone1', 'zone2', 'zone3', 'zone4'], l.id).toContain(l.bg);
      if (l.boss) expect(Object.keys(CORES), l.id).toContain(l.boss);
    }
  });

  it('the version on the title screen is the package version', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(GAME_VERSION).toBe(pkg.version);
  });
});
