export {
  getMinHitSize,
  hitTest,
  Menu,
  navTarget,
  setMinHitSize,
  type MenuHandlers,
  type MenuItem,
} from './menu';
export { isUiScene, MenuScene, sfx, type UiScene } from './menuScene';
export * from './draw';
export * from './campaign';
export * from './results';
export * from './settings';
export { applySettings } from './applySettings';
export { logoCanvases, type Logo } from './logo';
export { bindWasdNav, wasdNav } from './keys';
export { TitlePlasma } from './titlePlasma';

/** Shown on the title screen. */
export const GAME_VERSION = '1.0.0';
export const PRIVACY_URL = 'https://kaiserleib.github.io/plasmabricks/privacy.html';
