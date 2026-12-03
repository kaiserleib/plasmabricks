import { DEVICES, ventAccel, vortexAccel } from '../../content/devices';
import type { DeviceDef } from '../../content/levels/types';
import { CHROME, CYAN, MAGENTA, PINK, VIOLET, WHITE } from '../../gfx/palette';
import type { Renderer, SpriteOpts } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import type { Ball, Collider } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

const { vent: VENT, vortex: VORTEX, bumper: BUMPER } = DEVICES;
const TAU = Math.PI * 2;

/** One slot of the fixed device list. Exposed read-only for tests and tools. */
export interface Device {
  kind: DeviceDef['kind'];
  x: number;
  y: number;
  /** vent: unit jet direction and its angle. */
  dir: number;
  dx: number;
  dy: number;
  /** vent/vortex: acceleration per second (signed for vortex spin). */
  accel: number;
  spin: 1 | -1;
  radius: number;
  dyeR: number;
  dyeG: number;
  dyeB: number;
  /** Pulse timing, seconds; `period` 0 = always on. */
  on: number;
  period: number;
  /** Output right now, 0..1. */
  level: number;
  /** Sprite animation clock, in frames. */
  anim: number;
  /** bumper: seconds of light left. */
  lit: number;
  /** bumper: its entry in `world.colliders`. One per slot, reused across levels. */
  collider: Collider;
}

interface DeviceState {
  list: Device[];
  count: number;
}

const states = new WeakMap<World, DeviceState>();

function findDevice(w: World, c: Collider): Device | null {
  const s = states.get(w);
  if (!s) return null;
  for (let i = 0; i < s.count; i++) {
    const d = s.list[i] as Device;
    if (d.collider === c) return d;
  }
  return null;
}

function onBumperHit(w: World, ball: Ball, c: Collider): void {
  const d = findDevice(w, c);
  if (!d) return;
  d.lit = BUMPER.litTime;
  w.events.emit('sfx', { id: 'bumper', x: c.x });
  let nx = ball.x - c.x;
  let ny = ball.y - c.y;
  const len = Math.hypot(nx, ny);
  if (len > 0.001) {
    nx /= len;
    ny /= len;
  } else {
    nx = 0;
    ny = -1;
  }
  // Pushed from the contact point: a shove centered on the post would be purely
  // divergent and the solver would project nearly all of it away.
  const px = c.x + nx * (c.r + 2);
  const py = c.y + ny * (c.r + 2);
  w.fluid.addForce(px, py, nx * BUMPER.puffSpeed, ny * BUMPER.puffSpeed, BUMPER.puffRadius);
  const k = BUMPER.puffDye;
  w.fluid.addDye(px, py, d.dyeR * k, d.dyeG * k, d.dyeB * k, BUMPER.puffRadius);
}

function createDevice(): Device {
  return {
    kind: 'vent',
    x: 0,
    y: 0,
    dir: 0,
    dx: 1,
    dy: 0,
    accel: 0,
    spin: 1,
    radius: 0,
    dyeR: 0,
    dyeG: 0,
    dyeB: 0,
    on: 0,
    period: 0,
    level: 1,
    anim: 0,
    lit: 0,
    collider: {
      active: false,
      shape: 'circle',
      x: 0,
      y: 0,
      hw: 0,
      hh: 0,
      r: 0,
      kick: 0,
      onHit: onBumperHit,
    },
  };
}

function build(w: World, s: DeviceState): void {
  for (let i = 0; i < s.count; i++) (s.list[i] as Device).collider.active = false;
  s.count = 0;
  const level = w.level;
  const defs = level?.devices;
  if (!level || !defs) return;
  const zoneDye = DEVICES.zoneDye[(level.zone - 1) % DEVICES.zoneDye.length] ?? DEVICES.zoneDye[0]!;
  const n = Math.min(defs.length, DEVICES.max);
  for (let i = 0; i < n; i++) {
    const def = defs[i] as DeviceDef;
    const d = s.list[i] as Device;
    const dye = def.dye ?? zoneDye;
    d.kind = def.kind;
    d.x = def.x;
    d.y = def.y;
    d.dir = def.dir ?? 0;
    d.dx = Math.cos(d.dir);
    d.dy = Math.sin(d.dir);
    d.spin = def.spin ?? 1;
    d.dyeR = dye[0];
    d.dyeG = dye[1];
    d.dyeB = dye[2];
    d.on = def.on ?? 0;
    d.period = d.on > 0 && def.off !== undefined && def.off > 0 ? d.on + def.off : 0;
    d.level = d.period > 0 ? 0 : 1;
    d.anim = 0;
    d.lit = 0;
    if (def.kind === 'vent') {
      d.radius = def.radius ?? VENT.radius;
      d.accel = ventAccel(def.power ?? VENT.power, d.radius);
    } else if (def.kind === 'vortex') {
      d.radius = def.radius ?? VORTEX.radius;
      d.accel = vortexAccel(def.power ?? VORTEX.power, d.radius) * d.spin;
    } else {
      d.radius = def.radius ?? BUMPER.radius;
      d.accel = 0;
      const c = d.collider;
      c.active = true;
      c.x = d.x;
      c.y = d.y;
      c.r = d.radius;
      c.kick = BUMPER.kick;
      if (!w.colliders.includes(c)) w.colliders.push(c);
    }
    s.count++;
  }
}

/** 0..1 output of a pulsing device at `time`: on for `on` s of every `period`, with soft edges. */
export function pulseLevel(time: number, on: number, period: number): number {
  if (period <= 0) return 1;
  const t = time % period;
  if (t >= on) return 0;
  const ramp = Math.min(VENT.ramp, on / 2);
  const edge = Math.min(t, on - t) / ramp;
  if (edge >= 1) return 1;
  // Smoothstep, so the jet breathes instead of switching.
  return edge * edge * (3 - 2 * edge);
}

function updateVent(w: World, d: Device, dt: number): void {
  const k = d.level;
  if (k <= 0) return;
  const mx = d.x + d.dx * VENT.mouth;
  const my = d.y + d.dy * VENT.mouth;
  const a = d.accel * k * dt;
  w.fluid.addForce(mx, my, d.dx * a, d.dy * a, d.radius);
  const dye = VENT.dyeRate * k * dt;
  w.fluid.addDye(mx, my, d.dyeR * dye, d.dyeG * dye, d.dyeB * dye, VENT.dyeRadius);
}

function updateVortex(w: World, d: Device, dt: number): void {
  const k = d.level;
  if (k <= 0) return;
  const ring = d.radius * VORTEX.ring;
  const splat = d.radius * VORTEX.splat;
  const dyeSplat = d.radius * VORTEX.dyeSplat;
  const a = d.accel * k * dt;
  const dye = VORTEX.dyeRate * k * dt;
  for (let i = 0; i < VORTEX.points; i++) {
    const ang = (i / VORTEX.points) * TAU;
    const cx = Math.cos(ang);
    const cy = Math.sin(ang);
    const px = d.x + cx * ring;
    const py = d.y + cy * ring;
    // +y is down, so (-sin, cos) is the clockwise tangent on screen.
    w.fluid.addForce(px, py, -cy * a, cx * a, splat);
    w.fluid.addDye(px, py, d.dyeR * dye, d.dyeG * dye, d.dyeB * dye, dyeSplat);
  }
}

function update(w: World, dt: number): void {
  const s = states.get(w);
  if (!s) return;
  for (let i = 0; i < s.count; i++) {
    const d = s.list[i] as Device;
    if (d.kind === 'bumper') {
      if (d.lit > 0) d.lit -= dt;
      continue;
    }
    d.level = pulseLevel(w.time, d.on, d.period);
    if (d.kind === 'vent') {
      updateVent(w, d, dt);
      d.anim += VENT.animFps * d.level * dt;
    } else {
      updateVortex(w, d, dt);
      d.anim += VORTEX.animFps * d.level * d.spin * dt;
    }
  }
}

const opts: SpriteOpts = {};

function draw(w: World, r: Renderer): void {
  const s = states.get(w);
  if (!s) return;
  for (let i = 0; i < s.count; i++) {
    const d = s.list[i] as Device;
    if (d.kind === 'vent') {
      if (hasSprite('device_vent')) {
        opts.rot = d.dir;
        opts.frame = d.anim;
        r.sprite('device_vent', d.x, d.y, opts);
      } else {
        r.rect(d.x - 6, d.y - 6, 12, 12, CHROME.dark);
        r.rect(d.x - 5, d.y - 5, 10, 10, CHROME.base);
        r.rect(d.x + d.dx * 4 - 2, d.y + d.dy * 4 - 2, 4, 4, d.level > 0 ? CYAN.hot : CYAN.dark);
      }
    } else if (d.kind === 'vortex') {
      if (hasSprite('device_vortex')) {
        opts.rot = 0;
        opts.frame = d.anim;
        r.sprite('device_vortex', d.x, d.y, opts);
      } else {
        const a = (d.anim / 4) * TAU;
        r.circle(d.x, d.y, 7, VIOLET.dark);
        r.circle(d.x, d.y, 7, MAGENTA.base, false);
        r.rect(d.x + Math.cos(a) * 4 - 1, d.y + Math.sin(a) * 4 - 1, 2, 2, MAGENTA.hot);
        r.rect(d.x - Math.cos(a) * 4 - 1, d.y - Math.sin(a) * 4 - 1, 2, 2, MAGENTA.hot);
      }
    } else if (hasSprite('device_bumper')) {
      opts.rot = 0;
      opts.frame = d.lit > 0 ? 1 : 0;
      r.sprite('device_bumper', d.x, d.y, opts);
    } else {
      r.circle(d.x, d.y, d.radius, CHROME.base);
      r.circle(d.x, d.y, d.radius - 3, d.lit > 0 ? WHITE : PINK.base);
    }
  }
}

/** The live devices of this world's level, in `LevelDef.devices` order. Read-only. */
export function deviceCount(w: World): number {
  return states.get(w)?.count ?? 0;
}

export function deviceAt(w: World, i: number): Device | null {
  const s = states.get(w);
  return s && i >= 0 && i < s.count ? (s.list[i] as Device) : null;
}

export const devicesModule: GameModule = {
  name: 'devices',
  init(w) {
    const s: DeviceState = { list: [], count: 0 };
    for (let i = 0; i < DEVICES.max; i++) s.list.push(createDevice());
    states.set(w, s);
    w.events.on('levelStarted', () => build(w, s));
  },
  systems: [{ name: 'devices', update }],
  layers: [{ name: 'devices', z: 20, draw }],
};
