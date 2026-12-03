import type { LevelDef } from './types';
import { ZONE1 } from './zone1';
import { ZONE2 } from './zone2';
import { ZONE3 } from './zone3';
import { ZONE4 } from './zone4';

export type { DeviceDef, LevelDef } from './types';
export { MAINFRAME_BATTERIES } from './zone4';

/** Campaign order: `1-1` … `4-5`, five levels a zone, the fifth a core. */
export const LEVELS: readonly LevelDef[] = [...ZONE1, ...ZONE2, ...ZONE3, ...ZONE4];
