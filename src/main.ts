import './art';
import { installAudio, setMuted } from './audio';
import { flags } from './debug/flags';
import { Display } from './engine/display';
import { Loop } from './engine/loop';
import { SceneManager } from './engine/scene';
import { CanvasRenderer } from './gfx/canvasRenderer';
import { platform, requestPersistentStorage } from './platform';
import { registerServiceWorker, selectPlatform } from './platform/select';
import { setHudViewport } from './game/hud';
import { setHitstopSink } from './gfx/fx';
import { attachInput, input, setInputSettingsProvider } from './input';
import { getSettings, loadSave, onSaveChange, useMemorySave } from './meta';
import { BootScene } from './scenes/BootScene';
import { flow, initFlow } from './scenes/flow';
import { GameScene } from './scenes/GameScene';
import {
  applySettings,
  bindWasdNav,
  campaign,
  debugSave,
  isDebugSaveId,
  isUiScene,
  MenuScene,
  setCampaignOverride,
  setMinHitSize,
  standInCampaign,
} from './ui';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#game canvas missing');

const display = new Display(canvas, flags.h);
const renderer = new CanvasRenderer(display.ctx);
display.onResize((l) => {
  renderer.offsetY = l.playfieldOffsetY;
  setHudViewport(l);
  // Menu tap targets stay at least 44 CSS px on every display.
  setMinHitSize((44 * l.dpr * l.logicalW) / l.destW);
});

const scenes = new SceneManager();
attachInput(display);
input.onPointer = (e) => scenes.pointer(e);
initFlow(scenes);
// Menu keys go to whichever scene is on top; GameScene takes pause via `pauseRequested`.
input.onUi = (e) => {
  const top = scenes.top;
  if (isUiScene(top)) top.onUi(e);
};
bindWasdNav((dx, dy) => {
  const top = scenes.top;
  if (isUiScene(top)) top.onUi({ kind: 'nav', dx, dy });
});
setInputSettingsProvider(getSettings);

const query = new URLSearchParams(location.search);
if (import.meta.env.DEV) {
  // e2e and console access: the top scene's name, its menu items (buffer px, plus the
  // CSS-px centre to click) and the running world.
  (window as unknown as { __scene: unknown }).__scene = {
    name: (): string => scenes.top?.constructor.name ?? '',
    depth: (): number => scenes.depth,
    items: () => {
      const top = scenes.top;
      if (!(top instanceof MenuScene)) return [];
      const l = display.layout;
      const css = (v: number, dest: number): number => (dest + v * l.scale) / l.dpr;
      return top.menuItems().map(({ id, x, y, w, h }) => ({
        id,
        x,
        y,
        w,
        h,
        cssX: css(x + w / 2, l.destX),
        cssY: css(y + h / 2, l.destY),
      }));
    },
    // The run's world, also while a pause or results overlay is on top of it.
    world: () => GameScene.current?.world ?? null,
    flow,
  };
  // `?levels=20`: menus against a stand-in campaign, until the real levels exist.
  const standIn = Number(query.get('levels'));
  if (Number.isInteger(standIn) && standIn > 0) setCampaignOverride(standInCampaign(standIn));
  // `?save=fresh|all`: a throwaway in-memory save; the stored one is left alone.
  const preset = query.get('save');
  if (isDebugSaveId(preset)) useMemorySave(debugSave(preset, campaign()));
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
// Fires on load and on every change, so saved volumes reach the mixer before any sound.
onSaveChange((save) => applySettings(save.settings));
await loadSave();
applySettings(getSettings());

// Page hidden on the web, App.pause in the native shell: a run in progress gets the pause menu.
platform.lifecycle.onPause(() => {
  const top = scenes.top;
  if (top instanceof GameScene) top.pauseNow();
});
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

// `?level=N` (dev, 1-based) starts straight in a level; `?boot` shows the scaffold screen.
const startLevel = import.meta.env.DEV ? Number(query.get('level')) : NaN;
if (import.meta.env.DEV && query.has('boot')) scenes.replace(new BootScene());
else if (Number.isInteger(startLevel) && startLevel >= 1) {
  flow.launch({ levelIndex: Math.min(startLevel, campaign().length) - 1 });
} else flow.title();
loop.start();
registerServiceWorker();
