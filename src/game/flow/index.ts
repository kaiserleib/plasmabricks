import type { GameModule } from '../module';

/** Steps the plasma once per tick. T02 owns this file and src/sim/fluid/. */
export const flowModule: GameModule = {
  name: 'flow',
  systems: [{ name: 'fluid', update: (w, dt) => w.fluid.step(dt) }],
};
