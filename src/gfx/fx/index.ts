import type { GameModule } from '../../game/module';
import { fxLayers, fxSystem, initFx } from './fxSystem';

export {
  BOSS_BURST_PARTICLES,
  BOSS_BURST_TIME,
  CAPSULE_TOASTS,
  CONFETTI_COUNT,
  FLOOR_Y,
  FX_OVERLAY_Z,
  FX_Z,
  Fx,
  SHARDS_PER_BRICK,
  fxFor,
  hapticsAreEnabled,
  setHapticsEnabled,
  type FxOptions,
} from './fxSystem';
export { HITSTOP_MAX, HitstopGate, requestHitstop, setHitstopSink } from './hitstop';
export {
  PARTICLE_CAPACITY,
  PK,
  ParticlePool,
  RAMP,
  SPARK_SOFT_CAP,
  type ParticleKind,
  type RampId,
} from './particles';
export { SHAKE_MAX, Shake } from './shake';
export { TOAST_TIME, Toasts } from './toasts';

/**
 * Presentation only: listens to events, never writes world state, and is not in
 * SIM_MODULES, so headless runs behave identically without it.
 */
export const fxModule: GameModule = {
  name: 'fx',
  init: initFx,
  systems: [fxSystem],
  layers: fxLayers,
};
