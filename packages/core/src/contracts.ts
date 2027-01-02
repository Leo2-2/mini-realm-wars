import type { EliteAffixId, RelicId, UniversalSpellId } from './types';

export interface ViewportProfile {
  isRotatedLandscape: () => boolean;
  isCompactViewport: () => boolean;
  uiScaleMult?: () => number;
  hitPadBonus?: () => number;
}

export const DEFAULT_PC_VIEWPORT: ViewportProfile = {
  isRotatedLandscape: () => false,
  isCompactViewport: () => false,
  uiScaleMult: () => 1,
  hitPadBonus: () => 0,
};

export interface RunUIPlatformAdapter {
  platform: 'pc' | 'mobile';
  isRotatedLandscape?: () => boolean;
  canRequestFullscreen?: () => boolean;
  requestFullscreen?: () => Promise<boolean>;
}

export interface LocalDevToolsCallbacks {
  getUnlockAllNodes: () => boolean;
  onToggleUnlockAllNodes: (enabled: boolean) => void;
  onSwitchAct: (act: 1 | 2 | 3) => void;
  onJumpNodeType: (
    act: 1 | 2 | 3 | 'current',
    type: 'battle' | 'elite' | 'event' | 'camp' | 'shop' | 'boss'
  ) => void;
  onStartCustomBattle: (mapId: string, affixes: EliteAffixId[]) => void;
  onForceBattleResult: (outcome: 'victory' | 'defeat') => void;
  onResetCooldowns: () => void;
  onGrantBattleTroops: (amount: number) => void;
  onTriggerBossMeteor: () => void;
  onShatterBossShield: () => void;
  onTriggerShadowRain: () => void;
  onAddGold: (amount: number) => void;
  onHealFullHearts: () => void;
  onMaxAllSpells: () => void;
  onReturnToMap: () => void;
  onSwapSlot2Spell: (spellId: UniversalSpellId) => void;
  onAddRelic: (relicId: RelicId) => void;
  onClearRelics: () => void;
  onUnlockAllMeta: () => void;
  onResetMeta: () => void;
}

export interface LocalDevToolsModule {
  DevToolsUI: new (
    root: HTMLElement,
    callbacks: LocalDevToolsCallbacks
  ) => { setStatus: (msg: string) => void };
}

export interface GameAppPlatformConfig {
  platform: 'pc' | 'mobile';
  viewport: ViewportProfile;
  runUIAdapter: RunUIPlatformAdapter;
  initPlatform?: () => (() => void) | void;
  loadDevTools?: () => Promise<LocalDevToolsModule | null>;
}

export interface GameAppHandle {
  destroy: () => void;
}
