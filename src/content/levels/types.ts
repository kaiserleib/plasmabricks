export interface DeviceDef {
  /**
   * vent: a steady jet of plasma along `dir`. vortex: swirls the plasma around
   * itself. bumper: a round post the ball bounces off with a kick.
   */
  kind: 'vent' | 'vortex' | 'bumper';
  /** Playfield px. */
  x: number;
  y: number;
  /** vent: jet direction in radians (0 = right, PI/2 = down). */
  dir?: number;
  /** vent/vortex strength, px/s of flow near the device. Default 120. */
  power?: number;
  /** vortex: 1 = clockwise, -1 = counter-clockwise. */
  spin?: 1 | -1;
  /** Reach of the effect (vent/vortex) or body radius (bumper), px. */
  radius?: number;
  /** Dye color 0..1 rgb; defaults to the zone's accent. */
  dye?: readonly [number, number, number];
  /** Pulsing devices: seconds on / seconds off. Omit for always-on. */
  on?: number;
  off?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  /** 1..4 */
  zone: number;
  /**
   * Brick layout, top row first: up to BRICK_ROWS strings of BRICK_COLS characters
   * from content/bricks.ts ('.' = empty). Short rows and missing rows are empty.
   */
  rows: readonly string[];
  devices?: readonly DeviceDef[];
  /** Base ball speed, px/s. */
  ballSpeed: number;
  /** Song id (falls back silently if the song is missing). */
  song: string;
  /** Background theme id. */
  bg: string;
  /** Boss id for core levels (src/game/boss); the boss spawns at level start. */
  boss?: string;
  /** Chance a destroyed brick drops a capsule. Default 0.12. */
  capsuleRate?: number;
  /** Score needed for the second star. */
  starScore?: number;
}
