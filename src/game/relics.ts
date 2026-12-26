import { RelicArchetype, RelicId, RelicRarity } from './types';

export interface RelicDefinition {
  id: RelicId;
  name: string;
  rarity: RelicRarity;
  archetype: RelicArchetype;
  archetypeLabel: string;
  shopPrice: number;
  shortDesc: string;
  desc: string;
  glyph: string;
  accent: string;
}

export const RELIC_RARITY_META: Record<
  RelicRarity,
  { label: string; border: string; bg: string; glow: string; text: string }
> = {
  common: {
    label: '普通圣物',
    border: '#5a9be8',
    bg: 'linear-gradient(145deg, #edf5ff 0%, #d4e6fc 100%)',
    glow: 'rgba(72, 148, 240, 0.32)',
    text: '#1b4a87',
  },
  rare: {
    label: '稀有圣物',
    border: '#9d59e8',
    bg: 'linear-gradient(145deg, #f6edff 0%, #e5d0ff 100%)',
    glow: 'rgba(157, 89, 232, 0.38)',
    text: '#582099',
  },
  legendary: {
    label: '传说圣物',
    border: '#e59a18',
    bg: 'linear-gradient(145deg, #fff8dc 0%, #ffe094 100%)',
    glow: 'rgba(235, 162, 24, 0.48)',
    text: '#8f4700',
  },
};

export const RELIC_LIST: readonly RelicDefinition[] = [
  // ===================== Common (12) =====================
  {
    id: 'serrated_shield',
    name: '锯齿战盾',
    rarity: 'common',
    archetype: 'road_clash',
    archetypeLabel: '道路绞肉',
    shopPrice: 65,
    shortDesc: '道路近战承伤 -18%',
    desc: '己方士兵在道路近战交锋中受到的伤害 -18%。',
    glyph: 'shield',
    accent: '#4d8ce8',
  },
  {
    id: 'whetstone',
    name: '磨刃石',
    rarity: 'common',
    archetype: 'road_clash',
    archetypeLabel: '道路绞肉',
    shopPrice: 65,
    shortDesc: '己方士兵攻击 +15%',
    desc: '所有己方士兵基础攻击力 +15%。',
    glyph: 'sword',
    accent: '#e05b46',
  },
  {
    id: 'swift_sandals',
    name: '疾步草鞋',
    rarity: 'common',
    archetype: 'blitz_plunder',
    archetypeLabel: '闪击掠夺',
    shopPrice: 65,
    shortDesc: '行军移速 +12%',
    desc: '所有己方士兵行军移速 +12%。',
    glyph: 'wing',
    accent: '#30b892',
  },
  {
    id: 'vanguard_banner',
    name: '先声夺人',
    rarity: 'common',
    archetype: 'blitz_plunder',
    archetypeLabel: '闪击掠夺',
    shopPrice: 65,
    shortDesc: '开局主城 +10 兵',
    desc: '每场战斗开局时，初始主城立刻额外获得 +10 名士兵。',
    glyph: 'flag',
    accent: '#de6936',
  },
  {
    id: 'courier_bell',
    name: '驿站铜铃',
    rarity: 'common',
    archetype: 'supply_flood',
    archetypeLabel: '补给洪流',
    shopPrice: 65,
    shortDesc: '补给线士兵移速 +25%',
    desc: '通过持久补给线派出的士兵，行军移速额外 +25%。',
    glyph: 'bell',
    accent: '#d69924',
  },
  {
    id: 'war_granary',
    name: '战备粮仓',
    rarity: 'common',
    archetype: 'supply_flood',
    archetypeLabel: '补给洪流',
    shopPrice: 65,
    shortDesc: '己方据点兵力上限 +15',
    desc: '所有己方据点的自然产兵上限 +15。',
    glyph: 'grain',
    accent: '#68ad3b',
  },
  {
    id: 'venom_arrows',
    name: '淬毒箭矢',
    rarity: 'common',
    archetype: 'tower_fortress',
    archetypeLabel: '箭塔城防',
    shopPrice: 65,
    shortDesc: '箭塔命中减速 -35%',
    desc: '己方箭塔命中的敌兵移速 -35%（持续 2.2s）。',
    glyph: 'arrow',
    accent: '#49a853',
  },
  {
    id: 'reinforced_battlements',
    name: '加固城垛',
    rarity: 'common',
    archetype: 'tower_fortress',
    archetypeLabel: '箭塔城防',
    shopPrice: 65,
    shortDesc: '城防 +15% · 反击速 +15%',
    desc: '所有己方据点防御倍率额外 +15%，城墙反击攻速 +15%。',
    glyph: 'tower',
    accent: '#6c7c94',
  },
  {
    id: 'arcane_hourglass',
    name: '奥术沙漏',
    rarity: 'common',
    archetype: 'spell_haste',
    archetypeLabel: '极速法术',
    shopPrice: 65,
    shortDesc: '法术冷却急速 +15%',
    desc: '所有主动魔法冷却急速 +15%（遵守被动急速 40% 保底）。',
    glyph: 'hourglass',
    accent: '#5496e8',
  },
  {
    id: 'spoils_pouch',
    name: '战利品袋',
    rarity: 'common',
    archetype: 'blitz_plunder',
    archetypeLabel: '闪击掠夺',
    shopPrice: 65,
    shortDesc: '每战胜利 +20 金币',
    desc: '每场战斗胜利后额外获得 +20 金币。',
    glyph: 'coin',
    accent: '#d9981e',
  },
  {
    id: 'sapper_shovel',
    name: '工兵铁铲',
    rarity: 'common',
    archetype: 'tower_fortress',
    archetypeLabel: '箭塔城防',
    shopPrice: 65,
    shortDesc: '升级消耗额外 -15%',
    desc: '己方据点升级消耗额外 -15%（与人族被动叠加，至少 6 兵）。',
    glyph: 'hammer',
    accent: '#8a6744',
  },
  {
    id: 'march_drum',
    name: '行军鼓点',
    rarity: 'common',
    archetype: 'road_clash',
    archetypeLabel: '道路绞肉',
    shopPrice: 65,
    shortDesc: '出城前 2.5s 移速 +30%',
    desc: '部队离开据点后的前 2.5s 内，移速额外 +30%。',
    glyph: 'drum',
    accent: '#c95e3a',
  },

  // ===================== Rare (7) =====================
  {
    id: 'charge_horn',
    name: '冲锋号角',
    rarity: 'rare',
    archetype: 'road_clash',
    archetypeLabel: '道路绞肉',
    shopPrice: 110,
    shortDesc: '出城 3s 内首击 2.0x 爆发',
    desc: '己方士兵离开据点前 3.0s 内的首次近战攻击造成 2.0x 爆发伤害。',
    glyph: 'horn',
    accent: '#b448d9',
  },
  {
    id: 'golden_postroad',
    name: '黄金驿道',
    rarity: 'rare',
    archetype: 'supply_flood',
    archetypeLabel: '补给洪流',
    shopPrice: 110,
    shortDesc: '补给线免费 +1 兵 · 间隔 -20%',
    desc: '持久补给线每次发兵额外免费附赠 +1 名士兵，且触发间隔缩短 20%。',
    glyph: 'road',
    accent: '#c9881e',
  },
  {
    id: 'frontline_levy',
    name: '前线征募令',
    rarity: 'rare',
    archetype: 'supply_flood',
    archetypeLabel: '补给洪流',
    shopPrice: 110,
    shortDesc: '受 ≥2 补给线据点产兵 +40%',
    desc: '当一个己方据点同时接收 ≥ 2 条持久补给线时，该据点产兵速度 +40%。',
    glyph: 'scroll',
    accent: '#8f4bd9',
  },
  {
    id: 'twin_crossbow',
    name: '双发弩机',
    rarity: 'rare',
    archetype: 'tower_fortress',
    archetypeLabel: '箭塔城防',
    shopPrice: 110,
    shortDesc: '箭塔每第 3 射发 2 支箭',
    desc: '己方箭塔每第 3 次射击同时射出 2 支箭（优先分射两个不同敌兵）。',
    glyph: 'crossbow',
    accent: '#7a52cc',
  },
  {
    id: 'spell_echo',
    name: '法术回响',
    rarity: 'rare',
    archetype: 'spell_haste',
    archetypeLabel: '极速法术',
    shopPrice: 110,
    shortDesc: '施法减另一技 5s CD（破 40% 限）',
    desc: '每次释放主动魔法后，立刻使另一个槽位的冷却中魔法减少 5.0s 剩余 CD（不受 40% CD 下限限制，可直接减至 0s）。',
    glyph: 'echo',
    accent: '#9c4ce8',
  },
  {
    id: 'arcane_aftershock',
    name: '秘法余震',
    rarity: 'rare',
    archetype: 'spell_haste',
    archetypeLabel: '极速法术',
    shopPrice: 110,
    shortDesc: '每次施法全己方据点 +2 兵',
    desc: '每次释放主动魔法时，所有己方据点立刻额外征召 +2 名士兵。',
    glyph: 'spark',
    accent: '#745ce8',
  },
  {
    id: 'opportunist_plunder',
    name: '趁火打劫',
    rarity: 'rare',
    archetype: 'blitz_plunder',
    archetypeLabel: '闪击掠夺',
    shopPrice: 110,
    shortDesc: '占领据点立刻返还 +5 兵',
    desc: '每成功占领一座中立或敌方据点，立刻向该据点返还 +5 名己方精锐驻军。',
    glyph: 'dagger',
    accent: '#b83c7a',
  },

  // ===================== Legendary (7) =====================
  {
    id: 'battlefield_reaper',
    name: '战场收割者',
    rarity: 'legendary',
    archetype: 'road_clash',
    archetypeLabel: '道路绞肉',
    shopPrice: 175,
    shortDesc: '击杀回血 35% · 每 5 杀召 1 友军',
    desc: '己方士兵在道路交锋击杀敌兵时自身回复 35% 最大生命，且每累计击杀 5 名敌兵在战场就地额外生成 1 名满血友军继续冲锋。',
    glyph: 'scythe',
    accent: '#d93d2b',
  },
  {
    id: 'thunder_tower_core',
    name: '雷霆箭塔核心',
    rarity: 'legendary',
    archetype: 'tower_fortress',
    archetypeLabel: '箭塔城防',
    shopPrice: 175,
    shortDesc: '箭塔射程 +25% · 命中电弧溅射',
    desc: '己方箭塔射程 +25%，箭矢命中后迸发小范围电弧，对目标周围 42px 内所有敌兵造成 55% 溅射伤害。',
    glyph: 'bolt',
    accent: '#d98c16',
  },
  {
    id: 'chronicle_grimoire',
    name: '时间魔典',
    rarity: 'legendary',
    archetype: 'spell_haste',
    archetypeLabel: '极速法术',
    shopPrice: 175,
    shortDesc: '首法返 60% CD · 尖塔急速翻倍',
    desc: '每场战斗首个释放的法术立刻返还 60% 冷却时间；己方魔导尖塔提供的冷却急速翻倍。',
    glyph: 'book',
    accent: '#c77d14',
  },
  {
    id: 'blitz_standard',
    name: '闪电战旗',
    rarity: 'legendary',
    archetype: 'blitz_plunder',
    archetypeLabel: '闪击掠夺',
    shopPrice: 175,
    shortDesc: '前 45s 速/攻速 +25% · 90s 胜奖心+40G',
    desc: '战斗前 45s 内，所有己方士兵移速 +25%、攻速 +25%；若在 90s 内获胜，额外获得 +40 金币并回复 1 颗红心（满心则下场开局 +10 兵）。',
    glyph: 'star',
    accent: '#e08914',
  },
  {
    id: 'imperial_crown',
    name: '帝国皇冠',
    rarity: 'legendary',
    archetype: 'core',
    archetypeLabel: '综合核心',
    shopPrice: 175,
    shortDesc: '红心上限 +1 并回 1 心 · 产兵 +15%',
    desc: '入手时立即永久增加 +1 颗最大远征之心上限并回复 1 颗心；且每场战斗所有己方据点产兵速率 +15%。',
    glyph: 'crown',
    accent: '#e89d10',
  },
  {
    id: 'twin_sigil',
    name: '双生法印',
    rarity: 'legendary',
    archetype: 'spell_haste',
    archetypeLabel: '极速法术',
    shopPrice: 175,
    shortDesc: '每第 4 次施法效果 +40%',
    desc: '每释放 3 次主动魔法，下一次主动魔法效果全面增强（伤害 / 持续时间 / 征兵量 +40%，并伴随金光特效）。',
    glyph: 'sigil',
    accent: '#d9761c',
  },
  {
    id: 'siege_ram',
    name: '破城攻城槌',
    rarity: 'legendary',
    archetype: 'road_clash',
    archetypeLabel: '道路/闪击',
    shopPrice: 175,
    shortDesc: '无视 35% 城防 · 破城震慑邻城',
    desc: '己方士兵攻城时无视敌方据点 35% 的防御倍率加成，且破城瞬间对相邻最近 1 座敌方据点造成 140 HP 震慑伤害。',
    glyph: 'ram',
    accent: '#c94c1a',
  },
];

export const RELIC_MAP: Record<RelicId, RelicDefinition> = Object.fromEntries(
  RELIC_LIST.map((r) => [r.id, r])
) as Record<RelicId, RelicDefinition>;

export function getRelicDef(id: RelicId): RelicDefinition {
  return RELIC_MAP[id];
}

export function isValidRelicId(v: unknown): v is RelicId {
  return typeof v === 'string' && v in RELIC_MAP;
}

export function getRelicsByRarity(rarity: RelicRarity): RelicDefinition[] {
  return RELIC_LIST.filter((r) => r.rarity === rarity);
}

/** Compiled combat-time modifiers & mutable per-battle counters for equipped relics */
export interface RelicRuntime {
  ids: Set<RelicId>;
  // Static combat modifiers
  roadMeleeDmgTakenMult: number;
  attackMult: number;
  moveSpeedMult: number;
  startBonusTroops: number;
  supplyMoveSpeedMult: number;
  nodeCapBonus: number;
  towerPoisonSlowDuration: number;
  nodeDefenseBonus: number;
  siegeRetaliateSpeedMult: number;
  passiveSpellHaste: number;
  victoryBonusGold: number;
  upgradeDiscountMult: number;
  marchDrumSpeedBonus: number;
  hasChargeHorn: boolean;
  supplyExtraFreeSoldier: number;
  supplyIntervalMult: number;
  frontlineLevyProdBonus: number;
  hasTwinCrossbow: boolean;
  spellEchoReduceSec: number;
  aftershockRecruitPerNode: number;
  captureRefundTroops: number;
  hasReaper: boolean;
  towerRangeMult: number;
  thunderSplashRatio: number;
  thunderSplashRadius: number;
  hasChronicleGrimoire: boolean;
  spireHasteMult: number;
  hasBlitzStandard: boolean;
  globalProdBonus: number;
  hasTwinSigil: boolean;
  siegeIgnoreDefRatio: number;
  siegeShockwaveDamage: number;
  // Mutable per-battle counters
  reaperKillCounter: number;
  firstSpellUsed: boolean;
  twinSigilCounter: number;
}

export function createRelicRuntime(relicIds: readonly RelicId[] = []): RelicRuntime {
  const ids = new Set<RelicId>(relicIds);
  const has = (id: RelicId) => ids.has(id);

  return {
    ids,
    roadMeleeDmgTakenMult: has('serrated_shield') ? 0.82 : 1,
    attackMult: has('whetstone') ? 1.15 : 1,
    moveSpeedMult: has('swift_sandals') ? 1.12 : 1,
    startBonusTroops: has('vanguard_banner') ? 10 : 0,
    supplyMoveSpeedMult: has('courier_bell') ? 1.25 : 1,
    nodeCapBonus: has('war_granary') ? 15 : 0,
    towerPoisonSlowDuration: has('venom_arrows') ? 2.2 : 0,
    nodeDefenseBonus: has('reinforced_battlements') ? 0.15 : 0,
    siegeRetaliateSpeedMult: has('reinforced_battlements') ? 1.15 : 1,
    passiveSpellHaste: has('arcane_hourglass') ? 0.15 : 0,
    victoryBonusGold: has('spoils_pouch') ? 20 : 0,
    upgradeDiscountMult: has('sapper_shovel') ? 0.85 : 1,
    marchDrumSpeedBonus: has('march_drum') ? 0.3 : 0,
    hasChargeHorn: has('charge_horn'),
    supplyExtraFreeSoldier: has('golden_postroad') ? 1 : 0,
    supplyIntervalMult: has('golden_postroad') ? 0.8 : 1,
    frontlineLevyProdBonus: has('frontline_levy') ? 0.4 : 0,
    hasTwinCrossbow: has('twin_crossbow'),
    spellEchoReduceSec: has('spell_echo') ? 5.0 : 0,
    aftershockRecruitPerNode: has('arcane_aftershock') ? 2 : 0,
    captureRefundTroops: has('opportunist_plunder') ? 5 : 0,
    hasReaper: has('battlefield_reaper'),
    towerRangeMult: has('thunder_tower_core') ? 1.25 : 1,
    thunderSplashRatio: has('thunder_tower_core') ? 0.55 : 0,
    thunderSplashRadius: 42,
    hasChronicleGrimoire: has('chronicle_grimoire'),
    spireHasteMult: has('chronicle_grimoire') ? 2 : 1,
    hasBlitzStandard: has('blitz_standard'),
    globalProdBonus: has('imperial_crown') ? 0.15 : 0,
    hasTwinSigil: has('twin_sigil'),
    siegeIgnoreDefRatio: has('siege_ram') ? 0.35 : 0,
    siegeShockwaveDamage: has('siege_ram') ? 140 : 0,
    reaperKillCounter: 0,
    firstSpellUsed: false,
    twinSigilCounter: 0,
  };
}

function getGlyphSvgInner(glyph: string, color: string): string {
  switch (glyph) {
    case 'shield':
      return `<path d="M16 5 L25 9 V16 C25 22 21 26 16 28 C11 26 7 22 7 16 V9 Z" fill="${color}" stroke="#2a1d15" stroke-width="2"/><path d="M16 9 V24 M11 14 H21" stroke="#fff7df" stroke-width="2" stroke-linecap="round"/>`;
    case 'sword':
      return `<path d="M9 23 L22 10 L25 7 L23 12 L12 24 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><path d="M10 18 L15 23 M7 25 L11 21" stroke="#2a1d15" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'wing':
      return `<path d="M7 22 C10 11 19 8 26 9 C22 14 21 17 19 20 C16 22 11 23 7 22 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><path d="M11 19 C15 15 19 13 23 12" stroke="#fff7df" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'flag':
      return `<path d="M10 26 V7" stroke="#2a1d15" stroke-width="2.5" stroke-linecap="round"/><path d="M11 8 L24 11 L21 15 L24 19 L11 18 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/>`;
    case 'bell':
      return `<path d="M16 7 C11 7 9 12 9 18 L7 21 H25 L23 18 C23 12 21 7 16 7 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><circle cx="16" cy="24" r="2.4" fill="#2a1d15"/>`;
    case 'grain':
      return `<path d="M16 26 V8" stroke="#2a1d15" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="12" cy="13" rx="3.2" ry="1.9" transform="rotate(-35 12 13)" fill="${color}" stroke="#2a1d15" stroke-width="1.4"/><ellipse cx="20" cy="13" rx="3.2" ry="1.9" transform="rotate(35 20 13)" fill="${color}" stroke="#2a1d15" stroke-width="1.4"/><ellipse cx="12" cy="19" rx="3.4" ry="2" transform="rotate(-35 12 19)" fill="${color}" stroke="#2a1d15" stroke-width="1.4"/><ellipse cx="20" cy="19" rx="3.4" ry="2" transform="rotate(35 20 19)" fill="${color}" stroke="#2a1d15" stroke-width="1.4"/>`;
    case 'arrow':
      return `<path d="M8 24 L23 9" stroke="#2a1d15" stroke-width="2.4" stroke-linecap="round"/><path d="M16 9 H24 V17 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.6"/><circle cx="11" cy="21" r="2.6" fill="#63e86f" stroke="#2a1d15" stroke-width="1.4"/>`;
    case 'tower':
      return `<path d="M10 25 V12 H8 V8 H12 V10 H14 V8 H18 V10 H20 V8 H24 V12 H22 V25 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/><rect x="14" y="17" width="4" height="8" rx="1" fill="#2a1d15"/>`;
    case 'hourglass':
      return `<path d="M9 7 H23 M9 25 H23" stroke="#2a1d15" stroke-width="2.4" stroke-linecap="round"/><path d="M11 8 L21 8 L17 16 L21 24 L11 24 L15 16 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.7"/>`;
    case 'coin':
      return `<circle cx="16" cy="16" r="9.5" fill="${color}" stroke="#2a1d15" stroke-width="2"/><circle cx="16" cy="16" r="6" fill="none" stroke="#fff4c4" stroke-width="1.6"/><path d="M16 12 V20" stroke="#2a1d15" stroke-width="2" stroke-linecap="round"/>`;
    case 'hammer':
      return `<path d="M9 24 L20 13" stroke="#2a1d15" stroke-width="2.6" stroke-linecap="round"/><rect x="16" y="7" width="10" height="6" rx="1.5" transform="rotate(42 21 10)" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/>`;
    case 'drum':
      return `<ellipse cx="16" cy="13" rx="9" ry="4" fill="#fff2cf" stroke="#2a1d15" stroke-width="1.8"/><path d="M7 13 V21 C7 23.5 11 25 16 25 C21 25 25 23.5 25 21 V13" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/><path d="M10 17 L16 23 L22 17" fill="none" stroke="#ffe58f" stroke-width="1.7"/>`;
    case 'horn':
      return `<path d="M8 21 C10 14 15 10 24 8 L25 16 C18 16 14 19 12 24 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><ellipse cx="24" cy="12" rx="2.2" ry="4.2" fill="#ffe799" stroke="#2a1d15" stroke-width="1.5"/>`;
    case 'road':
      return `<path d="M8 25 C12 20 11 15 16 12 C20 10 21 8 24 7" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/><path d="M8 25 C12 20 11 15 16 12 C20 10 21 8 24 7" fill="none" stroke="#2a1d15" stroke-width="1.6" stroke-dasharray="3 3"/>`;
    case 'scroll':
      return `<rect x="9" y="8" width="14" height="16" rx="2.5" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><path d="M12 13 H20 M12 17 H20 M12 21 H17" stroke="#fff6e0" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'crossbow':
      return `<path d="M8 15 C12 9 20 9 24 15" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/><path d="M16 7 V25 M10 15 H22" stroke="#2a1d15" stroke-width="2" stroke-linecap="round"/>`;
    case 'echo':
      return `<circle cx="16" cy="16" r="9" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="4 2"/><circle cx="16" cy="16" r="5" fill="${color}" stroke="#2a1d15" stroke-width="1.7"/><circle cx="16" cy="16" r="2" fill="#ffffff"/>`;
    case 'spark':
      return `<path d="M16 6 L19 13 L26 16 L19 19 L16 26 L13 19 L6 16 L13 13 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/>`;
    case 'dagger':
      return `<path d="M10 23 L23 8 L20 16 L14 21 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/><path d="M9 19 L14 24" stroke="#2a1d15" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'scythe':
      return `<path d="M10 25 L20 9" stroke="#2a1d15" stroke-width="2.4" stroke-linecap="round"/><path d="M19 9 C13 6 8 9 7 15 C12 12 16 12 20 14 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/>`;
    case 'bolt':
      return `<path d="M18 6 L9 17 H15 L13 26 L23 14 H17 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8" stroke-linejoin="round"/>`;
    case 'book':
      return `<rect x="8" y="7" width="16" height="18" rx="2" fill="${color}" stroke="#2a1d15" stroke-width="1.9"/><path d="M12 7 V25 M15 13 H21 M15 17 H20" stroke="#fff7d6" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'star':
      return `<path d="M16 6 L19 12.5 L26 13.5 L21 18.2 L22.2 25 L16 21.8 L9.8 25 L11 18.2 L6 13.5 L13 12.5 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.8" stroke-linejoin="round"/>`;
    case 'crown':
      return `<path d="M7 22 L9 10 L14 15 L16 8 L18 15 L23 10 L25 22 Z" fill="${color}" stroke="#2a1d15" stroke-width="1.9" stroke-linejoin="round"/><rect x="8" y="22" width="16" height="3" rx="1" fill="#ffec99" stroke="#2a1d15" stroke-width="1.5"/>`;
    case 'sigil':
      return `<polygon points="16,6 25,22 7,22" fill="none" stroke="${color}" stroke-width="2.4"/><polygon points="16,26 25,10 7,10" fill="none" stroke="#2a1d15" stroke-width="1.8"/><circle cx="16" cy="16" r="3" fill="${color}" stroke="#2a1d15" stroke-width="1.5"/>`;
    case 'ram':
      return `<rect x="7" y="13" width="14" height="7" rx="2" fill="${color}" stroke="#2a1d15" stroke-width="1.8"/><path d="M21 11 L26 16.5 L21 22 Z" fill="#ffe184" stroke="#2a1d15" stroke-width="1.8"/><circle cx="11" cy="23" r="2.2" fill="#2a1d15"/><circle cx="18" cy="23" r="2.2" fill="#2a1d15"/>`;
    default:
      return `<circle cx="16" cy="16" r="8" fill="${color}" stroke="#2a1d15" stroke-width="2"/>`;
  }
}

export function renderRelicSvg(id: RelicId, size = 32): string {
  const def = RELIC_MAP[id];
  const rm = RELIC_RARITY_META[def.rarity];
  return `<svg class="relic-svg-icon rarity-${def.rarity}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#fffaf0" stroke="${rm.border}" stroke-width="2.4"/>
    ${getGlyphSvgInner(def.glyph, def.accent)}
  </svg>`;
}
