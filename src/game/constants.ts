import { DifficultyId, NodeType, SpellId, TeamId, UnitStatsTemplate } from './types';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const FIXED_DT = 1 / 60;

// Column dispatch & individual soldier combat tuning
export const SOLDIER_SPAWN_INTERVAL = 0.13; // ~15px spacing -> crisp continuous column ("一字长龙")
export const MAX_ACTIVE_SOLDIERS = 340; // performance safety soft cap without losing queued troops
export const SIEGE_MAX_DEFENDERS = 3; // max simultaneous gate defenders retaliating per cycle
export const SUPPLY_INTERVAL = 2.6; // seconds between persistent supply dispatches
export const SUPPLY_MIN_RESERVE = 6; // keep minimum garrison on supply source
export const SUPPLY_BATCH_SIZE = 5;

// Human Sanctum starter faction passives (matches GDD)
export const PLAYER_UPGRADE_DISCOUNT = 0.2; // -20% upgrade cost
export const PLAYER_DEFENSE_BONUS = 0.15; // +15% node defense

/** Per-faction individual soldier attributes (Option B: 3 distinct faction identities!) */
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
    shortDesc: '不产兵，但自动射杀射程内路过敌兵，封锁咽喉利器。',
    radius: 34,
    prodRates: [0, 0, 0],
    caps: [20, 35, 50],
    defMults: [1.2, 1.25, 1.3],
    upgradeCosts: [12, 24, 0],
    towerRange: [195, 225, 255],
    towerFireRate: [1.3, 1.85, 2.5],
    towerDamage: [16, 22, 30],
  },
  fortress: {
    label: '坚石要塞',
    shortDesc: '极高防御倍率的桥头堡，极难被正面攻破，适合做补给终点。',
    radius: 42,
    prodRates: [0.6, 0.9, 1.2],
    caps: [45, 70, 100],
    defMults: [1.6, 1.8, 2.0],
    upgradeCosts: [20, 35, 0],
  },
  spire: {
    label: '魔导尖塔',
    shortDesc: '占领期间加速己方全部主动魔法冷却（上限压缩至 40% 原 CD）。',
    radius: 35,
    prodRates: [0.4, 0.6, 0.8],
    caps: [25, 35, 45],
    defMults: [1.1, 1.15, 1.2],
    upgradeCosts: [15, 25, 0],
    spireHaste: [0.15, 0.25, 0.35],
  },
  altar: {
    label: '神殿祭坛',
    shortDesc: '不可升级的高价值战略点，占领后赋予全军强力光环。',
    radius: 36,
    prodRates: [0, 0, 0],
    caps: [20, 20, 20],
    defMults: [1.3, 1.3, 1.3],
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
      'AI 每 0.45~0.7 秒决策一次（保留 ≥0.25s 拟人反应底线，零数值作弊），全图多线协同、ETA 精算半路拦截、动态重构补给网并懂得佯攻牵制。',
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
  targetMode: 'friendly_node' | 'any_point' | 'enemy_or_point';
  radius: number;
}

export const INITIAL_SPELLS: SpellTemplate[] = [
  {
    id: 'holy_shield',
    name: '圣光壁垒',
    icon: '🛡',
    shortDesc: '己方据点6秒无敌 + 征召8兵',
    baseCooldown: 28,
    color: '#ffd24d',
    targetMode: 'friendly_node',
    radius: 56,
  },
  {
    id: 'meteor',
    name: '烈焰陨石',
    icon: '☄',
    shortDesc: '0.6s后轰杀敌兵集群并重创城池',
    baseCooldown: 24,
    color: '#ff6933',
    targetMode: 'any_point',
    radius: 95,
  },
  {
    id: 'frost_nova',
    name: '极寒冰封',
    icon: '❄',
    shortDesc: '冻结敌据点5.5s并减速减攻速',
    baseCooldown: 26,
    color: '#63d5ff',
    targetMode: 'enemy_or_point',
    radius: 105,
  },
];
