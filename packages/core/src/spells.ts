import { SpellLevel } from './runTypes';
import { FactionId, SignatureSpellId, SpellId, SpellTargetMode, UniversalSpellId } from './types';

export interface SpellLevelSpec {
  level: SpellLevel;
  baseCooldown: number;
  radius: number;
  shortDesc: string;
  upgradeDiff: string;
  duration?: number;
  recruitCount?: number;
  soldierDamage?: number;
  castleDamageHp?: number;
  speedBonus?: number;
  attackBonus?: number;
  hazardHp?: number;
  hazardDps?: number;
  transferRatio?: number;
  canTargetNeutral?: boolean;
  prodBonus?: number;
  chainBounces?: number;
  chainDamage?: number;
  stunDuration?: number;
  shieldReduction?: number;
  nodeHealTroops?: number;
  barrageDps?: number;
  raiseRatio?: number;
  raiseMin?: number;
  raiseMax?: number;
}

export interface SpellDefinition {
  id: SpellId;
  name: string;
  icon: string;
  color: string;
  isSignature: boolean;
  factionId?: FactionId;
  targetMode: SpellTargetMode;
  roleTag: string;
  usageHint: string;
  levels: Record<SpellLevel, SpellLevelSpec>;
}

export const SIGNATURE_SPELL_ID: SpellId = 'holy_shield';

export const SIGNATURE_SPELL_BY_FACTION: Record<FactionId, SignatureSpellId> = {
  human: 'holy_shield',
  elf: 'starfall_barrage',
  orc: 'blood_fury',
  undead: 'raise_dead',
};

export const SIGNATURE_SPELL_IDS: readonly SignatureSpellId[] = [
  'holy_shield',
  'starfall_barrage',
  'blood_fury',
  'raise_dead',
];

export const UNIVERSAL_SPELL_IDS: readonly UniversalSpellId[] = [
  'meteor',
  'frost_nova',
  'tailwind',
  'thorns',
  'void_teleport',
  'harvest_horn',
  'chain_lightning',
  'holy_heal',
];

export const ALL_SPELL_IDS: readonly SpellId[] = [...SIGNATURE_SPELL_IDS, ...UNIVERSAL_SPELL_IDS];

export const SPELL_DEFINITIONS: Record<SpellId, SpellDefinition> = {
  holy_shield: {
    id: 'holy_shield',
    name: '圣光壁垒',
    icon: 'sprites/spells/holy_shield.webp',
    color: '#ffd24d',
    isSignature: true,
    factionId: 'human',
    targetMode: 'friendly_node',
    roleTag: '人族招牌技 · 守城征兵',
    usageHint: '点击任意己方据点释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 28,
        radius: 56,
        duration: 6.0,
        recruitCount: 8,
        shortDesc: '己方据点6秒无敌 + 征召8兵',
        upgradeDiff: '基础形态：28s 冷却 · 6秒无敌 · +8兵',
      },
      2: {
        level: 2,
        baseCooldown: 25,
        radius: 56,
        duration: 7.0,
        recruitCount: 11,
        shortDesc: '己方据点7秒无敌 + 征召11兵',
        upgradeDiff: '冷却 28s→25s · 无敌 6s→7s · 征召 +8→+11兵',
      },
      3: {
        level: 3,
        baseCooldown: 22,
        radius: 56,
        duration: 8.0,
        recruitCount: 14,
        shortDesc: '己方据点8秒无敌 + 征召14兵',
        upgradeDiff: '冷却 25s→22s · 无敌 7s→8s · 征召 +11→+14兵',
      },
    },
  },
  starfall_barrage: {
    id: 'starfall_barrage',
    name: '星陨箭雨',
    icon: 'sprites/spells/starfall_barrage.webp',
    color: '#4cf0a1',
    isSignature: true,
    factionId: 'elf',
    targetMode: 'any_point',
    roleTag: '精灵招牌技 · 持续箭雨',
    usageHint: '点击敌军行军集群或交战路段持续降下星陨箭雨',
    levels: {
      1: {
        level: 1,
        baseCooldown: 22,
        radius: 115,
        duration: 4.0,
        barrageDps: 18,
        shortDesc: '指定圆域 4s 降下穿透星陨箭雨，总伤 72',
        upgradeDiff: '基础形态：22s 冷却 · 半径115 · 持续4s · 18/秒穿透箭伤',
      },
      2: {
        level: 2,
        baseCooldown: 19,
        radius: 128,
        duration: 4.5,
        barrageDps: 23,
        shortDesc: '大圆域 4.5s 降下穿透星陨箭雨，总伤 104',
        upgradeDiff: '冷却 22s→19s · 半径 115→128 · 持续 4→4.5s · 伤 18→23/s',
      },
      3: {
        level: 3,
        baseCooldown: 16,
        radius: 142,
        duration: 5.0,
        barrageDps: 29,
        shortDesc: '超大圆域 5s 降下穿透星陨箭雨，总伤 145',
        upgradeDiff: '冷却 19s→16s · 半径 128→142 · 持续 4.5→5s · 伤 23→29/s',
      },
    },
  },
  blood_fury: {
    id: 'blood_fury',
    name: '血怒战吼',
    icon: 'sprites/spells/blood_fury.webp',
    color: '#ff5d3b',
    isSignature: true,
    factionId: 'orc',
    targetMode: 'instant',
    roleTag: '兽人招牌技 · 全军狂暴',
    usageHint: '点击按钮立即释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 25,
        radius: 0,
        duration: 6.0,
        speedBonus: 0.3,
        attackBonus: 0.35,
        shortDesc: '瞬发：6s全军移速+30%、攻击+35%',
        upgradeDiff: '基础形态：25s 冷却 · 持续6s · 移速+30% / 攻+35%',
      },
      2: {
        level: 2,
        baseCooldown: 22,
        radius: 0,
        duration: 7.5,
        speedBonus: 0.35,
        attackBonus: 0.45,
        shortDesc: '瞬发：7.5s全军移速+35%、攻击+45%',
        upgradeDiff: '冷却 25s→22s · 持续 6→7.5s · 移速+35% / 攻+45%',
      },
      3: {
        level: 3,
        baseCooldown: 19,
        radius: 0,
        duration: 9.0,
        speedBonus: 0.4,
        attackBonus: 0.55,
        shortDesc: '瞬发：9s全军移速+40%、攻击+55%',
        upgradeDiff: '冷却 22s→19s · 持续 7.5→9s · 移速+40% / 攻+55%',
      },
    },
  },
  raise_dead: {
    id: 'raise_dead',
    name: '亡者复苏',
    icon: 'sprites/spells/raise_dead.webp',
    color: '#b57cff',
    isSignature: true,
    factionId: 'undead',
    targetMode: 'any_point',
    roleTag: '亡灵招牌技 · 战场召骸',
    usageHint: '点击近期交战的道路或城门区域，就地召起大军骷髅兵',
    levels: {
      1: {
        level: 1,
        baseCooldown: 30,
        radius: 138,
        raiseRatio: 0.6,
        raiseMin: 6,
        raiseMax: 22,
        shortDesc: '召起近期阵亡 60% 骷髅兵，6~22 名',
        upgradeDiff: '基础形态：30s 冷却 · 半径138 · 召骸 6~22 名骷髅兵',
      },
      2: {
        level: 2,
        baseCooldown: 26,
        radius: 152,
        raiseRatio: 0.7,
        raiseMin: 8,
        raiseMax: 28,
        shortDesc: '召起近期阵亡 70% 骷髅兵，8~28 名',
        upgradeDiff: '冷却 30s→26s · 半径 138→152 · 召骸 8~28 名骷髅兵',
      },
      3: {
        level: 3,
        baseCooldown: 22,
        radius: 168,
        raiseRatio: 0.8,
        raiseMin: 10,
        raiseMax: 34,
        shortDesc: '召起近期阵亡 80% 骷髅兵，10~34 名',
        upgradeDiff: '冷却 26s→22s · 半径 152→168 · 召骸 10~34 名骷髅兵',
      },
    },
  },
  meteor: {
    id: 'meteor',
    name: '烈焰陨石',
    icon: 'sprites/spells/meteor.webp',
    color: '#ff6933',
    isSignature: false,
    targetMode: 'any_point',
    roleTag: '范围轰炸 · 破城收割',
    usageHint: '点击战场目标区域释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 24,
        radius: 95,
        soldierDamage: 45,
        castleDamageHp: 260,
        shortDesc: '0.6s后轰杀敌兵集群并重创城池',
        upgradeDiff: '基础形态：24s 冷却 · 半径95 · 45兵伤/260城伤',
      },
      2: {
        level: 2,
        baseCooldown: 21,
        radius: 108,
        soldierDamage: 60,
        castleDamageHp: 370,
        shortDesc: '0.6s 后大范围轰杀敌兵并重创城池',
        upgradeDiff: '冷却 24s→21s · 半径 95→108 · 兵伤 45→60 · 城伤 ~8→~12',
      },
      3: {
        level: 3,
        baseCooldown: 18,
        radius: 120,
        soldierDamage: 80,
        castleDamageHp: 490,
        shortDesc: '0.6s 后超大范围轰杀敌兵并重创城池',
        upgradeDiff: '冷却 21s→18s · 半径 108→120 · 兵伤 60→80 · 城伤 ~12→~16',
      },
    },
  },
  frost_nova: {
    id: 'frost_nova',
    name: '极寒冰封',
    icon: 'sprites/spells/frost_nova.webp',
    color: '#63d5ff',
    isSignature: false,
    targetMode: 'enemy_or_point',
    roleTag: '控场封锁 · 停产停火',
    usageHint: '点击敌方据点或道路区域释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 26,
        radius: 105,
        duration: 5.5,
        shortDesc: '冻结敌据点5.5s并减速减攻速',
        upgradeDiff: '基础形态：26s 冷却 · 半径105 · 冻结 5.5s',
      },
      2: {
        level: 2,
        baseCooldown: 23,
        radius: 118,
        duration: 6.8,
        shortDesc: '冻结敌据点6.8s并大范围减速减攻速',
        upgradeDiff: '冷却 26s→23s · 半径 105→118 · 冻结 5.5s→6.8s',
      },
      3: {
        level: 3,
        baseCooldown: 20,
        radius: 130,
        duration: 8.0,
        shortDesc: '冻结敌据点8.0s并超大范围减速减攻速',
        upgradeDiff: '冷却 23s→20s · 半径 118→130 · 冻结 6.8s→8.0s',
      },
    },
  },
  tailwind: {
    id: 'tailwind',
    name: '疾风顺行',
    icon: 'sprites/spells/tailwind.webp',
    color: '#4de3c1',
    isSignature: false,
    targetMode: 'road_edge',
    roleTag: '道路提速 · 免疫箭塔',
    usageHint: '点击任意道路释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 18,
        radius: 55,
        duration: 6.0,
        speedBonus: 0.8,
        attackBonus: 0,
        shortDesc: '选定道路6s己方移速+80%且免箭塔伤',
        upgradeDiff: '基础形态：18s 冷却 · 持续 6s · 移速+80% 免箭塔',
      },
      2: {
        level: 2,
        baseCooldown: 16,
        radius: 55,
        duration: 7.5,
        speedBonus: 0.8,
        attackBonus: 0,
        shortDesc: '选定道路7.5s己方移速+80%且免箭塔伤',
        upgradeDiff: '冷却 18s→16s · 持续 6.0s→7.5s',
      },
      3: {
        level: 3,
        baseCooldown: 14,
        radius: 55,
        duration: 9.0,
        speedBonus: 0.8,
        attackBonus: 0.15,
        shortDesc: '选定道路9s移速+80%、免箭塔且攻+15%',
        upgradeDiff: '冷却 16s→14s · 持续 7.5s→9.0s · 附加攻击 +15%',
      },
    },
  },
  thorns: {
    id: 'thorns',
    name: '荆棘路障',
    icon: 'sprites/spells/thorns.webp',
    color: '#63d459',
    isSignature: false,
    targetMode: 'road_edge',
    roleTag: '道路拦截 · 阻敌反伤',
    usageHint: '点击任意道路中段立起荆棘路障',
    levels: {
      1: {
        level: 1,
        baseCooldown: 20,
        radius: 55,
        duration: 8.0,
        hazardHp: 320,
        hazardDps: 14,
        shortDesc: '8s 道路路障，320HP 阻截敌军并反伤',
        upgradeDiff: '基础形态：20s 冷却 · 持续 8s · 320HP / 14反伤',
      },
      2: {
        level: 2,
        baseCooldown: 18,
        radius: 55,
        duration: 10.0,
        hazardHp: 480,
        hazardDps: 18,
        shortDesc: '10s 道路路障，480HP 阻截敌军并反伤',
        upgradeDiff: '冷却 20s→18s · 持续 8s→10s · 耐久 320→480HP · 反伤 14→18',
      },
      3: {
        level: 3,
        baseCooldown: 16,
        radius: 55,
        duration: 12.0,
        hazardHp: 680,
        hazardDps: 22,
        shortDesc: '12s 道路路障，680HP 阻截敌军并高反伤',
        upgradeDiff: '冷却 18s→16s · 持续 10s→12s · 耐久 480→680HP · 反伤 18→22',
      },
    },
  },
  void_teleport: {
    id: 'void_teleport',
    name: '虚空传送',
    icon: 'sprites/spells/void_teleport.webp',
    color: '#b472ff',
    isSignature: false,
    targetMode: 'two_nodes',
    roleTag: '全图空降 · 极限救火',
    usageHint: '点起点己方据点→点目标据点，或直接从起点拖向终点',
    levels: {
      1: {
        level: 1,
        baseCooldown: 32,
        radius: 58,
        transferRatio: 0.5,
        canTargetNeutral: false,
        shortDesc: '瞬移己方据点50%兵力至任意己方据点',
        upgradeDiff: '32s 冷却 · 传送 50% 驻军至己方据点',
      },
      2: {
        level: 2,
        baseCooldown: 28,
        radius: 58,
        transferRatio: 0.6,
        canTargetNeutral: false,
        shortDesc: '瞬移己方据点60%兵力至任意己方据点',
        upgradeDiff: '冷却 32s→28s · 传送比例 50%→60%',
      },
      3: {
        level: 3,
        baseCooldown: 24,
        radius: 58,
        transferRatio: 0.65,
        canTargetNeutral: true,
        shortDesc: '瞬移65%兵力至己方或任意中立据点攻城',
        upgradeDiff: '冷却 28s→24s · 比例 60%→65% · 解锁空降中立据点！',
      },
    },
  },
  harvest_horn: {
    id: 'harvest_horn',
    name: '丰收号角',
    icon: 'sprites/spells/harvest_horn.webp',
    color: '#ffb938',
    isSignature: false,
    targetMode: 'instant',
    roleTag: '瞬发爆兵 · 产能爆发',
    usageHint: '点击按钮立即释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 28,
        radius: 0,
        duration: 8.0,
        prodBonus: 1.0,
        shortDesc: '瞬发：8s全己方产兵据点产兵+100%',
        upgradeDiff: '基础形态：28s 冷却 · 持续 8s · 产兵 +100%',
      },
      2: {
        level: 2,
        baseCooldown: 25,
        radius: 0,
        duration: 9.5,
        prodBonus: 1.4,
        shortDesc: '瞬发：9.5s全己方产兵据点产兵+140%',
        upgradeDiff: '冷却 28s→25s · 持续 8s→9.5s · 产兵 +100%→+140%',
      },
      3: {
        level: 3,
        baseCooldown: 22,
        radius: 0,
        duration: 11.0,
        prodBonus: 1.8,
        shortDesc: '瞬发：11s全己方产兵据点产兵+180%',
        upgradeDiff: '冷却 25s→22s · 持续 9.5s→11s · 产兵 +140%→+180%',
      },
    },
  },
  chain_lightning: {
    id: 'chain_lightning',
    name: '连锁雷霆',
    icon: 'sprites/spells/chain_lightning.webp',
    color: '#6ec5ff',
    isSignature: false,
    targetMode: 'any_point',
    roleTag: '长龙清道 · 弹射麻痹',
    usageHint: '点击敌军行军队列附近释放闪电链',
    levels: {
      1: {
        level: 1,
        baseCooldown: 20,
        radius: 110,
        chainBounces: 7,
        chainDamage: 32,
        stunDuration: 1.0,
        shortDesc: '弹射7名敌兵各32伤并麻痹1秒',
        upgradeDiff: '基础形态：20s 冷却 · 7次弹射 · 32伤 + 1s麻痹',
      },
      2: {
        level: 2,
        baseCooldown: 18,
        radius: 118,
        chainBounces: 10,
        chainDamage: 38,
        stunDuration: 1.0,
        shortDesc: '弹射10名敌兵各38伤并麻痹1秒',
        upgradeDiff: '冷却 20s→18s · 弹射 7→10次 · 伤害 32→38',
      },
      3: {
        level: 3,
        baseCooldown: 15,
        radius: 126,
        chainBounces: 14,
        chainDamage: 46,
        stunDuration: 1.0,
        shortDesc: '弹射14名敌兵各46伤并麻痹1秒',
        upgradeDiff: '冷却 18s→15s · 弹射 10→14次 · 伤害 38→46',
      },
    },
  },
  holy_heal: {
    id: 'holy_heal',
    name: '圣愈辉光',
    icon: 'sprites/spells/holy_heal.webp',
    color: '#7ef2a6',
    isSignature: false,
    targetMode: 'any_point',
    roleTag: '团战翻盘 · 满血减伤',
    usageHint: '点击道路战团或攻城友军区域释放',
    levels: {
      1: {
        level: 1,
        baseCooldown: 22,
        radius: 110,
        duration: 4.0,
        shieldReduction: 0.3,
        nodeHealTroops: 4,
        shortDesc: '范围内友军满血、4s 减伤 30%，城池 +4 兵',
        upgradeDiff: '基础形态：22s 冷却 · 半径110 · 4s减伤30% · 城+4兵',
      },
      2: {
        level: 2,
        baseCooldown: 19,
        radius: 125,
        duration: 5.0,
        shieldReduction: 0.3,
        nodeHealTroops: 6,
        shortDesc: '大范围友军满血、5s 减伤 30%，城池 +6 兵',
        upgradeDiff: '冷却 22s→19s · 半径 110→125 · 持续 4s→5s · 城+4→+6兵',
      },
      3: {
        level: 3,
        baseCooldown: 16,
        radius: 140,
        duration: 6.0,
        shieldReduction: 0.3,
        nodeHealTroops: 8,
        shortDesc: '超大范围友军满血、6s 减伤 30%，城池 +8 兵',
        upgradeDiff: '冷却 19s→16s · 半径 125→140 · 持续 5s→6s · 城+6→+8兵',
      },
    },
  },
};

export function getSpellDef(id: SpellId): SpellDefinition {
  return SPELL_DEFINITIONS[id];
}

export function getSpellSpec(id: SpellId, level: SpellLevel): SpellLevelSpec {
  return SPELL_DEFINITIONS[id].levels[level];
}

export function isValidSpellId(v: unknown): v is SpellId {
  return typeof v === 'string' && v in SPELL_DEFINITIONS;
}

export function getSpellIconUrl(id: SpellId): string {
  return `sprites/spells/${id}.webp`;
}

export function renderSpellIconHtml(id: SpellId, size = 24, extraClass = ''): string {
  const def = SPELL_DEFINITIONS[id];
  const cls = extraClass ? `spell-sprite-icon ${extraClass}` : 'spell-sprite-icon';
  return `<img class="${cls}" src="${getSpellIconUrl(id)}" width="${size}" height="${size}" alt="${def.name}" draggable="false" />`;
}
