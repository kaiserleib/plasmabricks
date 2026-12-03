import { backgroundModule } from '../backgrounds';
import { fxModule } from '../gfx/fx';
import { plasmaModule } from '../gfx/plasma';
import { inputModule } from '../input';
import { ballModule } from './ball';
import { bossModule } from './boss';
import { bricksModule } from './bricks';
import { capsulesModule } from './capsules';
import { devicesModule } from './devices';
import { directorModule } from './director';
import { flowModule } from './flow';
import { hudModule } from './hud';
import type { GameModule } from './module';
import { paddleModule } from './paddle';
import { rivalsModule } from './rivals';

/**
 * The simulation, in system order. Headless runs (tests, bots) use exactly these
 * and write `world.input` themselves.
 */
export const SIM_MODULES: readonly GameModule[] = [
  paddleModule,
  devicesModule,
  rivalsModule,
  flowModule,
  ballModule,
  bricksModule,
  capsulesModule,
  bossModule,
  directorModule,
];

/** The game as played: input first, presentation after the sim. */
export const MODULES: readonly GameModule[] = [
  inputModule,
  ...SIM_MODULES,
  backgroundModule,
  plasmaModule,
  fxModule,
  hudModule,
];
