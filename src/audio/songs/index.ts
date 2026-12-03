import type { SongDef } from '../song';
import { clear } from './clear';
import { core } from './core';
import { gameover } from './gameover';
import { title } from './title';
import { zone1 } from './zone1';
import { zone2 } from './zone2';
import { zone3 } from './zone3';
import { zone4 } from './zone4';

export const SONGS: Record<string, SongDef> = {
  title,
  zone1,
  zone2,
  zone3,
  zone4,
  core,
  clear,
  gameover,
};
export const SONG_IDS = Object.keys(SONGS);
