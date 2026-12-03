import './art';
import { installAudio, setMuted } from './audio';
import { flags } from './debug/flags';
import { Display } from './engine/display';
import { Loop } from './engine/loop';
import { SceneManager } from './engine/scene';
import { CanvasRenderer } from './gfx/canvasRenderer';
import { platform, requestPersistentStorage } from './platform';
import { selectPlatform } from './platform/select';
import { setHudViewport } from './game/hud';
import { setHitstopSink } from './gfx/fx';
import { attachInput, input } from './input';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#game canvas missing');

const display = new Display(canvas, flags.h);
const renderer = new CanvasRenderer(display.ctx);
display.onResize((l) => {
  renderer.offsetY = l.playfieldOffsetY;
  setHudViewport(l);
});

const scenes = new SceneManager();
attachInput(display);
input.onPointer = (e) => scenes.pointer(e);
if (import.meta.env.DEV) {
  // e2e and console access: the top scene's name.
  (window as unknown as { __scene: unknown }).__scene = {
    name: (): string => scenes.top?.constructor.name ?? '',
    world: () => {
      const top = scenes.top;
      return top instanceof GameScene ? top.world : null;
    },
  };
}

const loop = new Loop({
  update(dt) {
    scenes.update(dt);
    input.endTick();
  },
  render(alpha) {
    scenes.render(renderer, alpha);
    display.present();
  },
});

setHitstopSink((s) => loop.hitstop(s));

// Native shell: swap in Capacitor services before anything subscribes to the platform.
await selectPlatform();
if (platform.kind === 'native') {
  platform.lifecycle.onPause(() => loop.pause());
  platform.lifecycle.onResume(() => syncLifecycle());
} else {
  // localStorage is best-effort storage; this lowers the odds of the save being evicted.
  void requestPersistentStorage();
}

// Pause whenever the page is hidden; resume() discards the elapsed time.
function syncLifecycle(): void {
  if (document.visibilityState === 'hidden') loop.pause();
  else if (loop.paused) loop.resume();
}
document.addEventListener('visibilitychange', syncLifecycle);
window.addEventListener('pagehide', () => loop.pause());
window.addEventListener('pageshow', syncLifecycle);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// Unlocks audio on the first gesture and suspends it with the page lifecycle.
installAudio();
if (flags.mute) setMuted(true);

// Until the menus exist (T16) the game starts straight away; `?boot` shows the scaffold screen.
scenes.replace(
  new URLSearchParams(location.search).has('boot') ? new BootScene() : new GameScene(),
);
loop.start();
