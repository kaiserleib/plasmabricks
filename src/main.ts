import { installAudio, setMuted } from './audio';
import { flags } from './debug/flags';
import { Display } from './engine/display';
import { Loop } from './engine/loop';
import { SceneManager } from './engine/scene';
import { CanvasRenderer } from './gfx/canvasRenderer';
import { platform, requestPersistentStorage } from './platform';
import { selectPlatform } from './platform/select';
import { BootScene } from './scenes/BootScene';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#game canvas missing');

const display = new Display(canvas, flags.h);
const renderer = new CanvasRenderer(display.ctx);
display.onResize((l) => {
  renderer.offsetY = l.playfieldOffsetY;
});

const scenes = new SceneManager();
if (import.meta.env.DEV) {
  // e2e and console access: the top scene's name.
  (window as unknown as { __scene: unknown }).__scene = {
    name: (): string => scenes.top?.constructor.name ?? '',
  };
}

const loop = new Loop({
  update(dt) {
    scenes.update(dt);
  },
  render(alpha) {
    scenes.render(renderer, alpha);
    display.present();
  },
});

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

scenes.replace(new BootScene());
loop.start();
