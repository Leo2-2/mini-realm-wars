import { EventChoice, SpellLevel, SpellLevelSpec } from './runTypes';
import { SpellId } from './types';

export const EXPEDITION_MAX_DEPTH = 12;

export const SPELL_LEVEL_CONFIG: Record<SpellId, Record<SpellLevel, SpellLevelSpec>> = {
  holy_shield: {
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
  meteor: {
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
      shortDesc: '0.6s后大范围轰杀敌兵并重创城池(~12城伤)',
      upgradeDiff: '冷却 24s→21s · 半径 95→108 · 兵伤 45→60 · 城伤 ~8→~12',
    },
    3: {
      level: 3,
      baseCooldown: 18,
      radius: 120,
      soldierDamage: 80,
      castleDamageHp: 490,
      shortDesc: '0.6s后超大范围轰杀敌兵并毁灭城池(~16城伤)',
      upgradeDiff: '冷却 21s→18s · 半径 108→120 · 兵伤 60→80 · 城伤 ~12→~16',
    },
  },
  frost_nova: {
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
};

export const BATTLE_GOLD_REWARDS = {
  battle: 40,
  elite: 75,
  boss: 100,
  speedBonusSeconds: 90,
  speedBonusGold: 15,
} as const;

export const RUN_DEFAULTS = {
  initialHearts: 3,
  maxHearts: 3,
  initialGold: 0,
} as const;

export const SHOP_PRICES = {
  spellUpgrade: 55,
  fullMaxSupplyOrder: 45,
  healHeart: 60,
  bonusTroops: 35,
  initialReroll: 20,
  rerollStep: 10,
} as const;

export const CAMP_CONFIG = {
  healAmount: 1,
  fullMaxBonusTroops: 12,
  fullMaxBonusGold: 30,
} as const;

export const BOSS_PREVIEW_INFO = {
  id: 'obsidian_tyrant',
  name: '黑曜暴君 · 终局守关战',
  title: '黑曜暴君 · 熔岩魔堡',
  note: 'Phase 2A 为终局守关战；Phase 2C 升级为黑曜护盾与陨石机制 Boss',
} as const;

export interface AdventureEventDefinition {
  id: string;
  title: string;
  icon: string;
  description: string;
  choices: readonly EventChoice[];
}

export const ADVENTURE_EVENTS: readonly AdventureEventDefinition[] = [
  {
    id: 'blood_pact_altar',
    title: '猩红血契祭坛',
    icon: '🩸',
    description:
      '古战场的石碑渗出暗红微光，铭文低语着等价交换的法则：以一线生机，换取足以撕裂防线的秘术升华。',
    choices: [
      {
        id: 'pact',
        label: '献祭 1 颗红心',
        desc: '扣除 1 颗红心，随机使 1 个未满级法术连升 2 级（若原为 Lv.2 则升至 Lv.3 并补偿 45 金币；全满级则获 90 金币）。',
        requiresMinHearts: 2,
      },
      {
        id: 'leave',
        label: '礼敬离开',
        desc: '不触碰禁忌契约，搜集祭坛旁散落的贡金（+20 金币）。',
      },
    ],
  },
  {
    id: 'wandering_smith',
    title: '流浪魔导工匠',
    icon: '⚒',
    description:
      '一位背着熔炉与符文刻刀的老工匠停在岔路口，愿意在行军间隙为你重铸法杖或磨砺锋刃。',
    choices: [
      {
        id: 'forge_spell',
        label: '花费 45 金币淬炼法术',
        desc: '随机将 1 个未满级法术提升 1 级（若全法术已满级，改为下场开局 +14 兵）。',
        requiresMinGold: 45,
      },
      {
        id: 'sharpen',
        label: '免费打磨兵器',
        desc: '工匠顺手替先锋校准刃口：下场战斗主城开局 +8 兵。',
      },
    ],
  },
  {
    id: 'abandoned_wagon',
    title: '废弃军需马车',
    icon: '🛒',
    description:
      '翻倒在泥泞中的补给车仍留着封印箱，但周围灌木丛里隐约传来游骑兵踩断枯枝的声响。',
    choices: [
      {
        id: 'safe',
        label: '稳妥搜刮',
        desc: '只拿走外层可见的军饷钱袋后迅速撤离（稳定获得 +35 金币）。',
      },
      {
        id: 'risky',
        label: '冒险深入搬运',
        desc: '50% 概率满载而归（+75 金币）；50% 概率遭遇伏击（红心 > 1 时扣 1 心并抢回 +30 金币，仅剩 1 心时险象环生逃脱并带走 +30 金币）。',
      },
    ],
  },
  {
    id: 'sanctum_spring',
    title: '古圣殿泉水',
    icon: '⛲',
    description:
      '苔藓覆满的断壁之间涌动着清澈灵泉，水面泛起淡金与冰蓝交织的魔力涟漪。',
    choices: [
      {
        id: 'drink_heal',
        label: '饮用圣泉',
        desc: '回复 1 颗红心（若红心已满，改为鼓舞士气使下场开局 +10 兵）。',
      },
      {
        id: 'arcane_infuse',
        label: '花费 35 金币魔力灌注',
        desc: '以金币引动泉眼符文：随机将 1 个未满级法术提升 1 级（全满级则改为下场开局 +12 兵）。',
        requiresMinGold: 35,
      },
    ],
  },
  {
    id: 'goblin_gamble',
    title: '哥布林黑市赌局',
    icon: '🎲',
    description:
      '几只戴着铜丝眼镜的哥布林在篝火旁敲着骰盅，朝你的钱袋挤眉弄眼：“赢了翻倍拿走，输了也有老兵替你垫背！”',
    choices: [
      {
        id: 'bet',
        label: '押注 30 金币',
        desc: '投入 30 金币：50% 概率赢得 +70 金币；50% 概率失利，哥布林塞给你一批雇佣兵作安慰（下场开局 +6 兵）。',
        requiresMinGold: 30,
      },
      {
        id: 'walk_away',
        label: '直接离去',
        desc: '不参与黑市博弈，保全军费继续赶路。',
      },
    ],
  },
  {
    id: 'scout_intel',
    title: '前线哨兵情报',
    icon: '📯',
    description:
      '一名风尘仆仆的斥候骑兵截住你的队伍，带来了附近据点的兵力布防与一条隐秘军需小道的消息。',
    choices: [
      {
        id: 'reinforce',
        label: '集结游骑兵',
        desc: '依哨兵指引收拢散落友军：下场战斗主城开局 +10 兵。',
      },
      {
        id: 'sell_supplies',
        label: '变卖冗余补给',
        desc: '轻装急行军并将多余辎重折现（+30 金币）。',
      },
    ],
  },
] as const;
