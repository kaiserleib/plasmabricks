import type { SongDef } from '../song';

// Empty until the game's music ticket adds songs, one file per song in this folder.
export const SONGS: Record<string, SongDef> = {};
export const SONG_IDS = Object.keys(SONGS);
