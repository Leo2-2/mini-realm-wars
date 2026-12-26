import { ALL_SPELL_IDS, SPELL_DEFINITIONS } from './spells';
import { DifficultyId, NodeType, SpellId, SpellTargetMode, TeamId, UnitStatsTemplate } from './types';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const FIXED_DT = 1 / 60;

// Column dispatch & individual soldier combat tuning
export const SOLDIER_SPAWN_INTERVAL = 0.13; // ~15px spacing -> crisp continuous column ("一字长龙")
export const MAX_ACTIVE_SOLDIERS = 500; // performance safety soft cap for Act 2/3 large multi-lane maps
export const SIEGE_MAX_DEFENDERS = 3; // max simultaneous gate defenders retaliating per cycle
export const SUPPLY_INTERVAL = 2.6; // seconds between persistent supply dispatches
export const SUPPLY_MIN_RESERVE = 6; // keep minimum garrison on supply source
export const SUPPLY_BATCH_SIZE = 5;

// Human Sanctum starter faction passives (matches GDD)
export const PLAYER_UPGRADE_DISCOUNT = 0.2; // -20% upgrade cost
export const PLAYER_DEFENSE_BONUS = 0.15; // +15% node defense

// Special building aura & trait constants
export const FORTRESS_RETALIATION_BONUS = 0.3; // +30% wall retaliation damage
export const ALTAR_ATTACK_BONUS = 0.25; // +25% army attack
export const ALTAR_SPEED_BONUS = 0.3; // +30% army move speed
export const ALTAR_SPEED_ASPD_BONUS = 0.15; // +15% army attack speed
export const ALTAR_PROD_BONUS = 0.35; // +35% global node production rate
export const SPIRE_POWER_CAP = 0.6; // max +60% spell power from Spires

/** Per-faction individual soldier attributes */
export const UNIT_STATS_BY_TEAM: Record<TeamId, UnitStatsTemplate> = {
  player: {
    label: '圣殿骑士',
    maxHp: 34,
    attack: 9,
    attackSpeed: 1.4,
    moveSpeed: 114,
    meleeRange: 24,
  },
  enemy1: {
    label: '赤焰兽人',
    maxHp: 28,
    attack: 12,
    attackSpeed: 1.3,
    moveSpeed: 116,
    meleeRange: 24,
  },
  enemy2: {
    label: '幽冥骷髅',
    maxHp: 25,
    attack: 9,
    attackSpeed: 1.7,
    moveSpeed: 118,
    meleeRange: 24,
  },
  neutral: {
    label: '中立守卫',
    maxHp: 30,
    attack: 10,
    attackSpeed: 1.35,
    moveSpeed: 115,
    meleeRange: 24,
  },
};

export interface NodeTypeConfig {
  label: string;
  shortDesc: string;
  radius: number;
  prodRates: [number, number, number];
  caps: [number, number, number];
  defMults: [number, number, number];
  upgradeCosts: [number, number, number]; // [lv1->2, lv2->3, 0]
  towerRange?: [number, number, number];
  towerFireRate?: [number, number, number];
  towerDamage?: [number, number, number];
  spireHaste?: [number, number, number];
  spirePower?: [number, number, number];
}

export const NODE_CONFIG: Record<NodeType, NodeTypeConfig> = {
  camp: {
    label: '军事营地',
    shortDesc: '主力兵源据点，升级可大幅提升产兵速率与上限。',
    radius: 37,
    prodRates: [1.0, 1.5, 2.1],
    caps: [30, 50, 80],
    defMults: [1.0, 1.0, 1.0],
    upgradeCosts: [15, 30, 0],
  },
  tower: {
    label: '守望箭塔',
    shortDesc: '高伤远程点杀射程内敌兵（Lv.1即可一箭击杀基础敌兵），强力封锁咽喉要道。',
    radius: 34,
    prodRates: [0, 0, 0],
    caps: [20, 35, 50],
    defMults: [1.35, 1.45, 1.55],
    upgradeCosts: [12, 24, 0],
    towerRange: [220, 255, 295],
    towerFireRate: [1.55, 2.25, 3.1],
    towerDamage: [28, 40, 56],
  },
  fortress: {
    label: '坚石要塞',
    shortDesc: '超高城防与大兵仓桥头堡，城墙守军反击伤害额外 +30%，极难正面攻破。',
    radius: 42,
    prodRates: [0.75, 1.1, 1.5],
    caps: [55, 85, 120],
    defMults: [2.0, 2.35, 2.75],
    upgradeCosts: [20, 35, 0],
  },
  spire: {
    label: '魔导尖塔',
    shortDesc: '占领期间大幅加速全魔法冷却，并直接增幅全主动法术威力（最高 +60%）。',
    radius: 35,
    prodRates: [0.55, 0.8, 1.1],
    caps: [25, 35, 45],
    defMults: [1.2, 1.25, 1.3],
    upgradeCosts: [15, 25, 0],
    spireHaste: [0.3, 0.5, 0.75],
    spirePower: [0.15, 0.25, 0.35],
  },
  altar: {
    label: '神殿祭坛',
    shortDesc: '高价值全图战略点，占领后赋予全军强力神殿光环（攻+25% / 速+30%攻速+15% / 产+35%）。',
    radius: 36,
    prodRates: [0, 0, 0],
    caps: [28, 28, 28],
    defMults: [1.45, 1.45, 1.45],
    upgradeCosts: [0, 0, 0],
  },
};

export interface TeamVisualConfig {
  name: string;
  primary: string;
  light: string;
  dark: string;
  banner: string;
  text: string;
}

export const TEAM_COLORS: Record<TeamId, TeamVisualConfig> = {
  neutral: {
    name: '中立',
    primary: '#979ca3',
    light: '#c9ced4',
    dark: '#63686f',
    banner: '#b8bdc4',
    text: '#2b211b',
  },
  player: {
    name: '人类圣殿',
    primary: '#2d7ef7',
    light: '#74b7ff',
    dark: '#184da8',
    banner: '#ffd24d',
    text: '#ffffff',
  },
  enemy1: {
    name: '赤焰兽人',
    primary: '#e54646',
    light: '#ff857a',
    dark: '#9b1f24',
    banner: '#ffca57',
    text: '#ffffff',
  },
  enemy2: {
    name: '幽冥亡灵',
    primary: '#ef861f',
    light: '#ffc166',
    dark: '#9f4c09',
    banner: '#fff0b3',
    text: '#ffffff',
  },
};

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  badge: string;
  summary: string;
  detail: string;
  thinkMin: number;
  thinkMax: number;
  maxSyncNodes: number;
  canIntercept: boolean;
  interceptDelay: number;
  towerBaiting: boolean;
  canUseSupplyLines: boolean;
  smartUpgrades: boolean;
  canFlankRaid: boolean;
  evalNoise: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  casual: {
    id: 'casual',
    name: '休闲',
    badge: '慢手速',
    summary: '单线出兵 · 不拦截 · 不建补给线',
    detail:
      'AI 每 2.8~3.5 秒决策一次，只单据点派兵，不做半路拦截与偷家，偶尔误判要塞防御。适合熟悉操作与节奏。',
    thinkMin: 2.8,
    thinkMax: 3.5,
    maxSyncNodes: 1,
    canIntercept: false,
    interceptDelay: 99,
    towerBaiting: false,
    canUseSupplyLines: false,
    smartUpgrades: false,
    canFlankRaid: false,
    evalNoise: 0.28,
  },
  standard: {
    id: 'standard',
    name: '标准',
    badge: '推荐',
    summary: '双点合围 · 基础拦截 · 后方补给',
    detail:
      'AI 每 1.6~2.2 秒决策一次，会 2 点合围、高价值据点遇袭时半路拦截（0.8s 反应延迟），并建立基础补给线与常规升堡。',
    thinkMin: 1.6,
    thinkMax: 2.2,
    maxSyncNodes: 2,
    canIntercept: true,
    interceptDelay: 0.8,
    towerBaiting: false,
    canUseSupplyLines: true,
    smartUpgrades: true,
    canFlankRaid: false,
    evalNoise: 0.1,
  },
  hard: {
    id: 'hard',
    name: '困难',
    badge: '高强度',
    summary: '多点齐射 · 箭塔卡点 · 反手偷家',
    detail:
      'AI 每 0.9~1.3 秒决策一次，支持多据点同步齐射、0.35s 精准拦截并善用箭塔火力网消耗主力，且会趁你出兵时反手偷袭空虚侧翼。',
    thinkMin: 0.9,
    thinkMax: 1.3,
    maxSyncNodes: 4,
    canIntercept: true,
    interceptDelay: 0.35,
    towerBaiting: true,
    canUseSupplyLines: true,
    smartUpgrades: true,
    canFlankRaid: true,
    evalNoise: 0.03,
  },
  master: {
    id: 'master',
    name: '大师',
    badge: '统帅级',
    summary: '极限多线 · 精准控兵 · 声东击西',
    detail:
      'AI 每 0.45~0.7 秒决策一次（保留 ≥0.25s 拟人反应底线，四档难度间零数值差），全图多线协同、ETA 精算半路拦截、动态重构补给网并懂得佯攻牵制。',
    thinkMin: 0.45,
    thinkMax: 0.7,
    maxSyncNodes: 6,
    canIntercept: true,
    interceptDelay: 0.25,
    towerBaiting: true,
    canUseSupplyLines: true,
    smartUpgrades: true,
    canFlankRaid: true,
    evalNoise: 0,
  },
};

export interface SpellTemplate {
  id: SpellId;
  name: string;
  icon: string;
  shortDesc: string;
  baseCooldown: number;
  color: string;
  targetMode: SpellTargetMode;
  radius: number;
}

export const INITIAL_SPELLS: SpellTemplate[] = ALL_SPELL_IDS.map((id) => {
  const def = SPELL_DEFINITIONS[id];
  const lv1 = def.levels[1];
  return {
    id,
    name: def.name,
    icon: def.icon,
    shortDesc: lv1.shortDesc,
    baseCooldown: lv1.baseCooldown,
    color: def.color,
    targetMode: def.targetMode,
    radius: lv1.radius,
  };
});
