import './style.css';
import { createGameApp, type LocalDevToolsModule } from '@mini-realm-wars/core';
import {
  canRequestNativeLandscapeFullscreen,
  initMobileLandscapeManager,
  isCompactLandscape,
  isRotatedLandscape,
  requestNativeLandscapeFullscreen,
} from './viewport';

createGameApp({
  platform: 'mobile',
  viewport: {
    isRotatedLandscape,
    isCompactViewport: isCompactLandscape,
    uiScaleMult: () => (isCompactLandscape() ? 1.18 : 1),
    hitPadBonus: () => (isCompactLandscape() ? 6 : 0),
  },
  runUIAdapter: {
    platform: 'mobile',
    isRotatedLandscape,
    canRequestFullscreen: canRequestNativeLandscapeFullscreen,
    requestFullscreen: requestNativeLandscapeFullscreen,
  },
  initPlatform: initMobileLandscapeManager,
  loadDevTools: import.meta.env.DEV
    ? async () => {
        await import('@mini-realm-wars/core/styles/dev.css');
        const modules = import.meta.glob('../../../src/game/devUI.ts');
        const loader = Object.values(modules)[0];
        if (!loader) return null;
        return (await loader()) as LocalDevToolsModule;
      }
    : undefined,
});
