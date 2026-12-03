import type { DrawLayer, System, World } from '../sim/world';

/**
 * How a feature plugs into the game. Each feature folder's index.ts exports one.
 * `init` runs once per world, before the first tick: subscribe to events there.
 */
export interface GameModule {
  name: string;
  init?(w: World): void;
  systems?: readonly System[];
  layers?: readonly DrawLayer[];
}
