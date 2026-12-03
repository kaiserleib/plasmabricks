import type { GameModule } from '../../game/module';

/** Placeholder: T12 replaces this file. */
export const fxModule: GameModule = { name: 'fx' };

/** main.ts gives fx a way to freeze the loop for hitstop. */
export function setHitstopSink(_fn: (seconds: number) => void): void {}
