import { DifficultyId, FactionId, SpellId, TeamId, UnitStatsTemplate } from './types';
import { UnitFactionKey } from './sprites';

export interface FactionVisualPalette {
  name: string;
  primary: string;
  light: string;
  dark: string;
  banner: string;
  text: string;
}

export interface FactionDefinition {
  id: FactionId;
  name: string;
  englishName: string;
  icon: string;
  archetype: string;
  signatureSpellId: SpellId;
  unitSpriteKey: UnitFactionKey;
  passiveTitle: string;
  passiveDesc: string;
  unlockSummary: string;
  visual: FactionVisualPalette;
  unitStats: UnitStatsTemplate;
  // Passive gameplay modifiers
  upgradeDiscount: number; // e.g. 0.2 for Human
  nodeDefenseBonus: number; // e.g. 0.15 for Human
  moveSpeedMult: number; // e.g. 1.22 for Elf, 0.88 for Undead
  towerRangeMult: number; // e.g. 1.2 for Elf
  towerFireRateMult: number; // e.g. 1.2 for Elf
  roadClashAttackMult: number; // e.g. 1.25 for Orc
  captureBonusTroops: number; // e.g. 4 for Orc
  necromancyPerDeaths: number; // e.g. 3 for Undead (0 = disabled)
}

export const ALL_FACTION_IDS: readonly FactionId[] = ['human', 'elf', 'orc', 'undead'];

export const FACTION_DEFINITIONS: Record<FactionId, FactionDefinition> = {
  human: {
    id: 'human',
    name: '人类圣殿',
    englishName: 'Human Sanctum',
    icon: 'sprites/factions/human.webp',
    archetype: '均衡稳健 · 升堡城防',
    signatureSpellId: 'holy_shield',
    unitSpriteKey: 'human',
    passiveTitle: '圣殿工匠与铁壁',
    passiveDesc: '据点升级消耗 -20%；所有己方据点防御力 +15%。',
    unlockSummary: '初始解锁',
    visual: {
      name: '人类圣殿',
      primary: '#2d7ef7',
      light: '#74b7ff',
      dark: '#184da8',
      banner: '#ffd24d',
      text: '#ffffff',
    },
    unitStats: {
      label: '圣殿骑士',
      maxHp: 34,
      attack: 9,
      attackSpeed: 1.4,
      moveSpeed: 114,
      meleeRange: 24,
    },
    upgradeDiscount: 0.2,
    nodeDefenseBonus: 0.15,
    moveSpeedMult: 1.0,
    towerRangeMult: 1.0,
    towerFireRateMult: 1.0,
    roadClashAttackMult: 1.0,
    captureBonusTroops: 0,
    necromancyPerDeaths: 0,
  },
  elf: {
    id: 'elf',
    name: '精灵林地',
    englishName: 'Sylvan Glade',
    icon: 'sprites/factions/elf.webp',
    archetype: '极速拉扯 · 箭塔压制',
    signatureSpellId: 'starfall_barrage',
    unitSpriteKey: 'elf',
    passiveTitle: '林风疾步与神射',
    passiveDesc: '部队行军移速 +22%；己方箭塔射程 +20%、攻速 +20%。',
    unlockSummary: '完成 1 次任意远征 或 累计占领 30 座据点',
    visual: {
      name: '精灵林地',
      primary: '#1ea866',
      light: '#67e8a4',
      dark: '#12643d',
      banner: '#e4fff2',
      text: '#ffffff',
    },
    unitStats: {
      label: '林地游侠',
      maxHp: 29,
      attack: 9.8,
      attackSpeed: 1.52,
      moveSpeed: 114,
      meleeRange: 24,
    },
    upgradeDiscount: 0,
    nodeDefenseBonus: 0,
    moveSpeedMult: 1.22,
    towerRangeMult: 1.2,
    towerFireRateMult: 1.2,
    roadClashAttackMult: 1.0,
    captureBonusTroops: 0,
    necromancyPerDeaths: 0,
  },
  orc: {
    id: 'orc',
    name: '兽人部落',
    englishName: 'Crimson Horde',
    icon: 'sprites/factions/orc.webp',
    archetype: '道路绞肉 · 闪击滚雪球',
    signatureSpellId: 'blood_fury',
    unitSpriteKey: 'orc',
    passiveTitle: '战斧冲阵与掠城狂潮',
    passiveDesc: '半路迎面拦截战力 +25%；每占领 1 座敌方/中立据点立即额外爆出 4 名狂战士。',
    unlockSummary: '累计半路拦截击杀 300 名敌军',
    visual: {
      name: '兽人部落',
      primary: '#e04a2b',
      light: '#ff906b',
      dark: '#8e2112',
      banner: '#ffd25c',
      text: '#ffffff',
    },
    unitStats: {
      label: '狂战斧手',
      maxHp: 32,
      attack: 11.5,
      attackSpeed: 1.35,
      moveSpeed: 116,
      meleeRange: 24,
    },
    upgradeDiscount: 0,
    nodeDefenseBonus: 0,
    moveSpeedMult: 1.0,
    towerRangeMult: 1.0,
    towerFireRateMult: 1.0,
    roadClashAttackMult: 1.25,
    captureBonusTroops: 4,
    necromancyPerDeaths: 0,
  },
  undead: {
    id: 'undead',
    name: '亡灵军团',
    englishName: 'Blighted Legion',
    icon: 'sprites/factions/undead.webp',
    archetype: '人海消耗 · 越打越多',
    signatureSpellId: 'raise_dead',
    unitSpriteKey: 'undead',
    passiveTitle: '亡骸复生',
    passiveDesc: '基础移速 -12%，但道路交火或攻城中每阵亡 3 名任意阵营士兵，就地复活 1 名己方骷髅兵继续推进。',
    unlockSummary: '击败任意 1 位幕底 Boss 或 累计拦截击杀 500 敌军',
    visual: {
      name: '亡灵军团',
      primary: '#8748f5',
      light: '#c39dff',
      dark: '#4c1f9c',
      banner: '#e9f7ff',
      text: '#ffffff',
    },
    unitStats: {
      label: '幽冥骷髅',
      maxHp: 27,
      attack: 9.2,
      attackSpeed: 1.66,
      moveSpeed: 114,
      meleeRange: 24,
    },
    upgradeDiscount: 0,
    nodeDefenseBonus: 0,
    moveSpeedMult: 0.88,
    towerRangeMult: 1.0,
    towerFireRateMult: 1.0,
    roadClashAttackMult: 1.0,
    captureBonusTroops: 0,
    necromancyPerDeaths: 3,
  },
};

export function getFactionDef(id: FactionId): FactionDefinition {
  return FACTION_DEFINITIONS[id] ?? FACTION_DEFINITIONS.human;
}

export function isValidFactionId(v: unknown): v is FactionId {
  return typeof v === 'string' && v in FACTION_DEFINITIONS;
}

export function getFactionIconUrl(id: FactionId): string {
  return `sprites/factions/${id}.webp`;
}

export function renderFactionIconHtml(id: FactionId, size = 22, extraClass = ''): string {
  const def = getFactionDef(id);
  const cls = extraClass ? `emblem-sprite-icon faction-sprite-icon ${extraClass}` : 'emblem-sprite-icon faction-sprite-icon';
  return `<img class="${cls}" src="${getFactionIconUrl(id)}" width="${size}" height="${size}" alt="${def.name}" draggable="false" />`;
}

export type EnemyFactionMap = Partial<Record<'enemy1' | 'enemy2', FactionId>>;

/**
 * Pick `count` distinct enemy factions excluding `playerFaction`.
 * When `seed` is omitted, uses Math.random(); when provided, deterministically picks from the opposing pool.
 */
export function pickOpposingFactions(
  playerFaction: FactionId,
  count: number,
  seed?: number
): FactionId[] {
  const pool = ALL_FACTION_IDS.filter((f) => f !== playerFaction);
  if (count <= 0) return [];

  if (seed !== undefined) {
    let s = Math.abs(Math.floor(seed)) >>> 0;
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(count, copy.length));
  }

  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

/**
 * Pick non-conflicting enemy unit sprites: uses assigned per-stage opposing faction on non-boss stages,
 * and falls back to non-conflicting defaults on Boss stages.
 */
export function getUnitSpriteFactionForTeam(
  team: Exclude<TeamId, 'neutral'>,
  playerFaction: FactionId,
  enemyFactions?: EnemyFactionMap
): UnitFactionKey {
  if (team === 'player') {
    return getFactionDef(playerFaction).unitSpriteKey;
  }
  const assigned = enemyFactions?.[team];
  if (assigned && assigned !== playerFaction) {
    return getFactionDef(assigned).unitSpriteKey;
  }
  if (team === 'enemy1') {
    return playerFaction === 'orc' ? 'human' : 'orc';
  }
  return playerFaction === 'undead' ? 'elf' : 'undead';
}

/**
 * Pick high-contrast visual colors for each team depending on player's faction and assigned enemy factions.
 */
export function getTeamVisualForFaction(
  team: TeamId,
  playerFaction: FactionId,
  enemyFactions?: EnemyFactionMap
): FactionVisualPalette {
  if (team === 'neutral') {
    return {
      name: '中立',
      primary: '#979ca3',
      light: '#c9ced4',
      dark: '#63686f',
      banner: '#b8bdc4',
      text: '#2b211b',
    };
  }
  if (team === 'player') {
    return getFactionDef(playerFaction).visual;
  }
  const assigned = enemyFactions?.[team];
  if (assigned && assigned !== playerFaction) {
    return getFactionDef(assigned).visual;
  }
  if (team === 'enemy1') {
    if (playerFaction === 'orc') {
      // Contrast crimson Orc player with steel-cobalt enemy
      return {
        name: '铁卫叛军',
        primary: '#2c78e8',
        light: '#78b8ff',
        dark: '#174596',
        banner: '#d9ecff',
        text: '#ffffff',
      };
    }
    return {
      name: '赤焰兽人',
      primary: '#e54646',
      light: '#ff857a',
      dark: '#9b1f24',
      banner: '#ffca57',
      text: '#ffffff',
    };
  }
  // enemy2
  if (playerFaction === 'undead') {
    return {
      name: '烈阳游侠',
      primary: '#e08a19',
      light: '#ffc966',
      dark: '#8f4d06',
      banner: '#fff0b3',
      text: '#ffffff',
    };
  }
  return {
    name: '幽冥亡灵',
    primary: '#ef861f',
    light: '#ffc166',
    dark: '#9f4c09',
    banner: '#fff0b3',
    text: '#ffffff',
  };
}

export const CROWN_META: Record<DifficultyId, { icon: string; label: string; color: string }> = {
  casual: { icon: 'sprites/ui/crown_casual.webp', label: '铜冠 · 休闲', color: '#cd853f' },
  standard: { icon: 'sprites/ui/crown_standard.webp', label: '银冠 · 标准', color: '#c4cdd6' },
  hard: { icon: 'sprites/ui/crown_hard.webp', label: '金冠 · 困难', color: '#ffd24d' },
  master: { icon: 'sprites/ui/crown_master.webp', label: '紫晶冠 · 大师', color: '#c77dff' },
};

export function getCrownIconUrl(diff: DifficultyId): string {
  return `sprites/ui/crown_${diff}.webp`;
}

export function renderCrownIconHtml(diff: DifficultyId, size = 18, extraClass = ''): string {
  const meta = CROWN_META[diff];
  const cls = extraClass ? `emblem-sprite-icon crown-sprite-icon ${extraClass}` : 'emblem-sprite-icon crown-sprite-icon';
  return `<img class="${cls}" src="${getCrownIconUrl(diff)}" width="${size}" height="${size}" alt="${meta.label}" draggable="false" />`;
}
