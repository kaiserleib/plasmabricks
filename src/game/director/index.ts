import { LEVELS } from '../../content/levels';
import { loadBricks } from '../../sim/bricks';
import { spawnStuckBall } from '../../sim/spawn';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

/**
 * Loads a campaign level into the world and puts a ball on the paddle. Keeps
 * score and lives. The scene calls this to move on after `levelCleared`.
 */
export function startLevel(w: World, levelIndex: number): void {
  const level = LEVELS[levelIndex % LEVELS.length]!;
  w.run.levelIndex = levelIndex;
  w.run.livesLostThisLevel = 0;
  w.run.levelTime = 0;
  w.run.combo = 1;
  w.level = level;
  w.colliders.length = 0;
  w.balls.clear();
  w.capsules.clear();
  w.fluid.clear();
  loadBricks(w, level.rows);
  w.phase = 'serve';
  w.events.emit('levelStarted', { levelIndex });
  w.events.emit('songRequested', { id: level.song });
  spawnStuckBall(w);
}

/**
 * Placeholder rules so the game loops before T15: endless lives, and a cleared
 * level starts the next one at once. T15 replaces this file (keep `startLevel`).
 */
export const directorModule: GameModule = {
  name: 'director',
  init(w) {
    w.events.on('ballServed', () => {
      w.phase = 'play';
    });
    w.events.on('ballLost', (e) => {
      if (e.left > 0) return;
      w.phase = 'serve';
      spawnStuckBall(w);
    });
  },
  systems: [
    {
      name: 'director',
      update(w) {
        if (w.level === null) startLevel(w, w.run.levelIndex);
        else if (w.bricks.remaining === 0) startLevel(w, w.run.levelIndex + 1);
      },
    },
  ],
};
