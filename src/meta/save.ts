// Save persistence through a StorageAdapter. No DOM: storage and lifecycle are injected.
import type { Lifecycle, StorageAdapter } from '../platform/platform';
import {
  SaveFormatError,
  createDefaultSave,
  parseSave,
  serializeSave,
  type SaveData,
} from './schema';

export const SAVE_KEY = 'plasmabricks.save';
/** Where an unreadable save is copied before defaults replace it. */
export const CORRUPT_BACKUP_KEY = `${SAVE_KEY}.corrupt`;
export const SAVE_DEBOUNCE_MS = 300;

export interface SaveStoreOptions {
  key?: string;
  backupKey?: string;
  debounceMs?: number;
}

export class SaveStore {
  private current: SaveData;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private unbindLifecycle: (() => void) | null = null;
  private readonly listeners = new Set<(save: SaveData) => void>();
  private readonly key: string;
  private readonly backupKey: string;
  private readonly debounceMs: number;
  /** True when the last load found corrupt data (and backed it up). */
  recovered = false;

  constructor(
    private readonly storage: StorageAdapter,
    opts: SaveStoreOptions = {},
    initial: SaveData = createDefaultSave(),
  ) {
    this.current = initial;
    this.key = opts.key ?? SAVE_KEY;
    this.backupKey = opts.backupKey ?? CORRUPT_BACKUP_KEY;
    this.debounceMs = opts.debounceMs ?? SAVE_DEBOUNCE_MS;
  }

  get data(): SaveData {
    return this.current;
  }

  /** True while a debounced write is waiting. */
  get pending(): boolean {
    return this.timer !== null;
  }

  async load(): Promise<SaveData> {
    this.recovered = false;
    let raw: string | null = null;
    try {
      raw = await this.storage.get(this.key);
    } catch (e) {
      console.warn('Save read failed; using defaults', e);
    }
    if (raw === null) {
      this.current = createDefaultSave();
    } else {
      try {
        this.current = parseSave(raw);
      } catch (e) {
        if (!(e instanceof SaveFormatError)) throw e;
        console.warn('Corrupt save backed up and reset', e.message);
        this.recovered = true;
        this.current = createDefaultSave();
        try {
          await this.storage.set(this.backupKey, raw);
        } catch {
          // Losing the backup is better than failing to boot.
        }
        await this.saveNow();
      }
    }
    this.notify();
    return this.current;
  }

  /** Replaces the save and schedules a debounced write. */
  set(next: SaveData): void {
    this.current = next;
    this.notify();
    this.save();
  }

  update(fn: (save: SaveData) => SaveData): SaveData {
    this.set(fn(this.current));
    return this.current;
  }

  /** Schedules a debounced write of the current save. */
  save(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.write();
    }, this.debounceMs);
  }

  /** Writes immediately. Resolves once stored. */
  saveNow(): Promise<void> {
    this.cancelTimer();
    return this.write();
  }

  /** Writes only if a debounced write is waiting (app backgrounded). */
  flush(): Promise<void> {
    return this.timer !== null ? this.saveNow() : this.writing;
  }

  /** Calls `cb` whenever the save is loaded or replaced. Returns an unsubscribe function. */
  onChange(cb: (save: SaveData) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Flushes pending writes when the app is backgrounded. Returns an unsubscribe function. */
  bindLifecycle(lifecycle: Lifecycle): () => void {
    this.unbindLifecycle?.();
    const off = lifecycle.onPause(() => {
      void this.flush();
    });
    this.unbindLifecycle = off;
    return off;
  }

  /** Drops the pending write, listeners and lifecycle hook; for a store being replaced. */
  dispose(): void {
    this.cancelTimer();
    this.unbindLifecycle?.();
    this.unbindLifecycle = null;
    this.listeners.clear();
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private write(): Promise<void> {
    // Chain writes so a slow adapter can't land an older snapshot after a newer one.
    const json = serializeSave(this.current);
    this.writing = this.writing
      .then(() => this.storage.set(this.key, json))
      .catch((e: unknown) => console.warn('Save write failed', e));
    return this.writing;
  }

  private notify(): void {
    for (const cb of this.listeners) cb(this.current);
  }
}
