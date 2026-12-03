import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Lifecycle, StorageAdapter } from '../platform/platform';
import { MemoryStorage } from '../platform/web/storage';
import { CORRUPT_BACKUP_KEY, SAVE_DEBOUNCE_MS, SAVE_KEY, SaveStore } from './save';
import { createDefaultSave, type SaveData } from './schema';

// Drains the write chain's microtasks (setTimeout is faked in these tests).
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

function withUnlocked(save: SaveData, unlocked: number): SaveData {
  return { ...save, progress: { ...save.progress, unlocked } };
}

function fakeLifecycle(): Lifecycle & { pause(): void; pauseCbs: Set<() => void> } {
  const pauseCbs = new Set<() => void>();
  return {
    pauseCbs,
    pause: () => pauseCbs.forEach((cb) => cb()),
    onPause(cb) {
      pauseCbs.add(cb);
      return () => pauseCbs.delete(cb);
    },
    onResume: () => () => {},
  };
}

describe('SaveStore', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('uses the plasmabricks keys and a ~300 ms debounce', () => {
    expect(SAVE_KEY).toBe('plasmabricks.save');
    expect(CORRUPT_BACKUP_KEY).toBe('plasmabricks.save.corrupt');
    expect(SAVE_DEBOUNCE_MS).toBe(300);
  });

  it('loads defaults from empty storage without writing', async () => {
    const mem = new MemoryStorage();
    const store = new SaveStore(mem);
    expect(await store.load()).toEqual(createDefaultSave());
    expect(mem.data.size).toBe(0);
    expect(store.recovered).toBe(false);
  });

  it('round-trips save → load', async () => {
    const mem = new MemoryStorage();
    const a = new SaveStore(mem);
    await a.load();
    a.set(withUnlocked(a.data, 6));
    await a.saveNow();

    const b = new SaveStore(mem);
    expect((await b.load()).progress.unlocked).toBe(6);
  });

  it('repairs a malformed but parseable save on load', async () => {
    const mem = new MemoryStorage();
    await mem.set(SAVE_KEY, JSON.stringify({ settings: { musicVolume: 5 }, junk: 1 }));
    const store = new SaveStore(mem);
    const save = await store.load();
    expect(save.settings.musicVolume).toBe(1);
    expect(save.progress.unlocked).toBe(1);
    expect(store.recovered).toBe(false);
    expect(mem.data.has(CORRUPT_BACKUP_KEY)).toBe(false);
  });

  it('debounces writes', async () => {
    const mem = new MemoryStorage();
    const setSpy = vi.spyOn(mem, 'set');
    const store = new SaveStore(mem);
    await store.load();
    store.set(withUnlocked(store.data, 2));
    store.set(withUnlocked(store.data, 3));
    store.set(withUnlocked(store.data, 4));
    expect(store.pending).toBe(true);
    vi.advanceTimersByTime(SAVE_DEBOUNCE_MS - 1);
    expect(setSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(store.pending).toBe(false);
    expect(JSON.parse(mem.data.get(SAVE_KEY) as string).progress.unlocked).toBe(4);
  });

  it('saveNow writes immediately and cancels the pending debounce', async () => {
    const mem = new MemoryStorage();
    const setSpy = vi.spyOn(mem, 'set');
    const store = new SaveStore(mem);
    await store.load();
    store.set(withUnlocked(store.data, 5));
    await store.saveNow();
    expect(setSpy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
  });

  it('flush writes only when something is pending', async () => {
    const mem = new MemoryStorage();
    const setSpy = vi.spyOn(mem, 'set');
    const store = new SaveStore(mem);
    await store.load();
    await store.flush();
    expect(setSpy).not.toHaveBeenCalled();
    store.set(withUnlocked(store.data, 2));
    await store.flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(store.pending).toBe(false);
  });

  it('flushes on lifecycle pause', async () => {
    const mem = new MemoryStorage();
    const lifecycle = fakeLifecycle();
    const store = new SaveStore(mem);
    await store.load();
    const off = store.bindLifecycle(lifecycle);

    lifecycle.pause();
    await flush();
    expect(mem.data.has(SAVE_KEY)).toBe(false);

    store.set(withUnlocked(store.data, 9));
    lifecycle.pause();
    await flush();
    expect(JSON.parse(mem.data.get(SAVE_KEY) as string).progress.unlocked).toBe(9);
    expect(store.pending).toBe(false);

    off();
    expect(lifecycle.pauseCbs.size).toBe(0);
  });

  it('dispose drops the pending write and the lifecycle hook', async () => {
    const mem = new MemoryStorage();
    const lifecycle = fakeLifecycle();
    const store = new SaveStore(mem);
    await store.load();
    store.bindLifecycle(lifecycle);
    store.set(withUnlocked(store.data, 3));
    store.dispose();
    expect(lifecycle.pauseCbs.size).toBe(0);
    vi.advanceTimersByTime(5000);
    await flush();
    expect(mem.data.has(SAVE_KEY)).toBe(false);
  });

  it('backs up a corrupt save and replaces it with defaults', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const blob of ['{not json', '[1,2,3]', 'null']) {
      const mem = new MemoryStorage();
      await mem.set(SAVE_KEY, blob);
      const store = new SaveStore(mem);
      expect(await store.load()).toEqual(createDefaultSave());
      expect(store.recovered).toBe(true);
      expect(mem.data.get(CORRUPT_BACKUP_KEY)).toBe(blob);
      expect(JSON.parse(mem.data.get(SAVE_KEY) as string)).toEqual(createDefaultSave());
    }
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('boots with defaults when storage read fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken: StorageAdapter = {
      get: () => Promise.reject(new Error('boom')),
      set: () => Promise.reject(new Error('boom')),
      remove: () => Promise.resolve(),
    };
    const store = new SaveStore(broken);
    expect(await store.load()).toEqual(createDefaultSave());
    store.set(withUnlocked(store.data, 2));
    await expect(store.saveNow()).resolves.toBeUndefined();
    warn.mockRestore();
  });

  it('keeps writes in order on a slow adapter', async () => {
    const mem = new MemoryStorage();
    const resolvers: (() => void)[] = [];
    const slow: StorageAdapter = {
      get: (k) => mem.get(k),
      remove: (k) => mem.remove(k),
      set: (k, v) =>
        new Promise<void>((resolve) => {
          resolvers.push(() => {
            void mem.set(k, v).then(resolve);
          });
        }),
    };
    const store = new SaveStore(slow);
    await store.load();
    store.set(withUnlocked(store.data, 2));
    const first = store.saveNow();
    store.set(withUnlocked(store.data, 3));
    const second = store.saveNow();
    await flush();
    expect(resolvers.length).toBe(1);
    resolvers[0]?.();
    await first;
    await flush();
    expect(resolvers.length).toBe(2);
    resolvers[1]?.();
    await second;
    expect(JSON.parse(mem.data.get(SAVE_KEY) as string).progress.unlocked).toBe(3);
  });

  it('notifies listeners on load and set, until unsubscribed', async () => {
    const store = new SaveStore(new MemoryStorage());
    const seen: number[] = [];
    const off = store.onChange((s) => seen.push(s.progress.unlocked));
    await store.load();
    store.set(withUnlocked(store.data, 2));
    store.update((s) => withUnlocked(s, 3));
    off();
    store.set(withUnlocked(store.data, 4));
    expect(seen).toEqual([1, 2, 3]);
  });
});
