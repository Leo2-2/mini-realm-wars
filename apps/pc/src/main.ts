import './style.css';
import {
  createGameApp,
  DEFAULT_PC_VIEWPORT,
  type LocalDevToolsModule,
} from '@mini-realm-wars/core';

createGameApp({
  platform: 'pc',
  viewport: DEFAULT_PC_VIEWPORT,
  runUIAdapter: {
    platform: 'pc',
    isRotatedLandscape: () => false,
    canRequestFullscreen: () => false,
  },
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
