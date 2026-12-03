// Scene routing. Scenes call these instead of importing each other, and main.ts hands
// over the SceneManager once at boot.
import type { LevelDef } from '../content/levels';
import type { SceneManager } from '../engine/scene';
import type { ResultSummary } from '../ui';
import { GameOverOverlay } from './GameOverOverlay';
import { GameScene, type GameSceneData } from './GameScene';
import { LevelSelectScene } from './LevelSelectScene';
import { PauseOverlay } from './PauseOverlay';
import { ResultsOverlay } from './ResultsOverlay';
import { SettingsOverlay } from './SettingsOverlay';
import { TitleScene } from './TitleScene';

export interface ResultsData {
  game: GameScene;
  levelIndex: number;
  level: LevelDef;
  /** Scores in here are the level's own (clear bonus included), as the save keeps them. */
  summary: ResultSummary;
  /** The whole run's score so far. */
  runScore: number;
  /** The last level of the campaign: the overlay becomes the victory screen. */
  victory: boolean;
  /** The last level of the web demo: no NEXT, and a line about the full game. */
  demoEnd: boolean;
  /** Stars held across the campaign after this clear, and the most there are. */
  totalStars: number;
  maxStars: number;
}

export interface GameOverData {
  levelIndex: number;
  level: LevelDef | null;
  score: number;
}

let sm: SceneManager | null = null;

export function initFlow(scenes: SceneManager): void {
  sm = scenes;
}

function scenes(): SceneManager {
  if (!sm) throw new Error('initFlow() has not been called');
  return sm;
}

export const flow = {
  title: (): void => scenes().replace(new TitleScene()),
  /** Opens on the page holding campaign level `focusIndex` (default: where PLAY would go). */
  levels: (focusIndex?: number): void => scenes().replace(new LevelSelectScene(), focusIndex),
  /** A fresh run (3 lives, score 0) starting at `data.levelIndex`. */
  launch: (data: GameSceneData): void => scenes().replace(new GameScene(), data),
  /** Overlays push over the current scene, which keeps rendering underneath, frozen. */
  pause: (game: GameScene): void => scenes().push(new PauseOverlay(), game),
  settings: (): void => scenes().push(new SettingsOverlay()),
  results: (data: ResultsData): void => scenes().push(new ResultsOverlay(), data),
  gameOver: (data: GameOverData): void => scenes().push(new GameOverOverlay(), data),
  closeOverlay: (): void => scenes().pop(),
};
