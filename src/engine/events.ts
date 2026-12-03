import type { Ball, Capsule, CapsuleKind } from '../sim/types';

type Listener<P> = (payload: P) => void;
type ListenerMap<E> = { [K in keyof E]?: Listener<E[K]>[] };

/**
 * Synchronous typed event bus. Listener arrays are copy-on-write, so `emit`
 * doesn't allocate and listeners may subscribe or unsubscribe mid-dispatch
 * (the change takes effect on the next emit).
 */
export class EventBus<E extends object> {
  private listeners: ListenerMap<E> = {};

  on<K extends keyof E>(type: K, fn: Listener<E[K]>): () => void {
    this.listeners[type] = [...(this.listeners[type] ?? []), fn];
    return () => this.off(type, fn);
  }

  off<K extends keyof E>(type: K, fn: Listener<E[K]>): void {
    const list = this.listeners[type];
    if (!list) return;
    const i = list.indexOf(fn);
    if (i < 0) return;
    this.listeners[type] = list.length === 1 ? undefined : list.filter((_, j) => j !== i);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const list = this.listeners[type];
    if (!list) return;
    for (let i = 0; i < list.length; i++) (list[i] as Listener<E[K]>)(payload);
  }

  /** Removes listeners for one event type, or all of them. */
  clear(type?: keyof E): void {
    if (type === undefined) this.listeners = {};
    else this.listeners[type] = undefined;
  }
}

/** Payload for events that carry no data; emit them with `{}`. */
export type NoPayload = Record<string, never>;

/**
 * Everything modules say to each other. Add events at the end; never change a payload.
 * Positions are playfield px.
 */
export interface GameEvents {
  // --- Bricks (emitted by sim/bricks.ts) ---
  /** A hit that did not destroy the brick (or hit steel: `hpLeft` = -1). */
  brickHit: { col: number; row: number; type: number; hpLeft: number; x: number; y: number };
  brickDestroyed: {
    col: number;
    row: number;
    type: number;
    x: number;
    y: number;
    cause: DamageCause;
    /** The ball that did it, when cause is 'ball' or 'fire'. */
    ball: Ball | null;
  };
  // --- Ball (ball module) ---
  ballServed: { ball: Ball };
  ballPaddle: { ball: Ball };
  ballWall: { ball: Ball; x: number; y: number };
  /** A ball fell off the bottom. `left` = balls still in play. */
  ballLost: { x: number; left: number };
  /** The barrier effect saved a ball at the floor. */
  barrierSaved: { x: number };
  ballCollider: { ball: Ball; x: number; y: number };
  // --- Paddle / plasma ---
  /** The applied emission, sent when it starts, stops, flips sign, or moves by 0.1 or more. */
  plasmaChanged: { emit: number };
  energyEmpty: NoPayload;
  // --- Capsules ---
  capsuleSpawned: { capsule: Capsule };
  capsuleCollected: { kind: CapsuleKind; x: number; y: number };
  effectStarted: { kind: CapsuleKind };
  effectEnded: { kind: CapsuleKind };
  // --- Run flow (director) ---
  /** Bricks, devices and colliders for `world.level` are about to be used: set yours up. */
  levelStarted: { levelIndex: number };
  /** All destructible bricks gone (and the boss, if any). */
  levelCleared: { levelIndex: number; score: number; stars: number };
  lifeLost: { livesLeft: number };
  scoreChanged: { score: number; delta: number; x: number; y: number; combo: number };
  comboChanged: { combo: number };
  runOver: { victory: boolean };
  // --- Boss ---
  bossSpawned: { id: string; maxHp?: number };
  bossHit: { id: string; hpLeft: number; x: number; y: number };
  bossDefeated: { id: string; x: number; y: number };
  // --- Presentation ---
  songRequested: { id: string };
  /** `pitch` multiplies the preset's frequencies (1 = as written). */
  sfx: { id: string; x?: number; pitch?: number };
  shake: { mag: number; dur: number };
  hitstop: { dur: number };
  haptic: { kind: 'light' | 'medium' | 'heavy' };
  toast: { text: string };
  pauseRequested: NoPayload;
}

export type DamageCause = 'ball' | 'fire' | 'bomb' | 'boss' | 'script';
