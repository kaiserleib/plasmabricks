import {
  createWorld,
  type DrawLayer,
  type System,
  type World,
  type WorldOptions,
} from '../sim/world';
import type { Renderer } from '../gfx/renderer';
import type { GameModule } from './module';
import { MODULES, SIM_MODULES } from './modules';

export interface Game {
  readonly world: World;
  /** Advances one fixed tick. */
  step(dt: number): void;
  render(r: Renderer, alpha: number): void;
}

export interface GameOptions extends WorldOptions {
  /** Default: the full game. Pass `SIM_MODULES` for a headless run. */
  modules?: readonly GameModule[];
}

/** Builds a world and wires the modules to it. The only place system order is decided. */
export function createGame(opts: GameOptions = {}): Game {
  const modules = opts.modules ?? MODULES;
  const world = createWorld(opts);
  const systems: System[] = [];
  const layers: DrawLayer[] = [];
  for (const m of modules) {
    m.init?.(world);
    if (m.systems) systems.push(...m.systems);
    if (m.layers) layers.push(...m.layers);
  }
  layers.sort((a, b) => a.z - b.z);
  return {
    world,
    step(dt) {
      world.tick++;
      world.time += dt;
      for (let i = 0; i < systems.length; i++) (systems[i] as System).update(world, dt);
      world.balls.compact();
      world.capsules.compact();
      world.input.launch = false;
    },
    render(r, alpha) {
      for (let i = 0; i < layers.length; i++) (layers[i] as DrawLayer).draw(world, r, alpha);
    },
  };
}

/** A headless game: sim modules only. Write `game.world.input` before each `step`. */
export function createHeadlessGame(opts: WorldOptions = {}): Game {
  return createGame({ ...opts, modules: SIM_MODULES });
}
