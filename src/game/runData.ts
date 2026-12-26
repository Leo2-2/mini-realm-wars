import { BossPreviewInfo, EventChoice, ExpeditionAct } from './runTypes';
import { EnemyBoostConfig } from './types';

export const EXPEDITION_MAX_ACTS = 3;
export const EXPEDITION_MAX_DEPTH = 12;

export const ACT_META: Record<
  ExpeditionAct,
  {
    name: string;
    subtitle: string;
    themeLabel: string;
    boss: BossPreviewInfo;
    bossMapId: string;
  }
> = {
  1: {
    name: '第一幕 · 翠林边境',
    subtitle: '绿野试炼与永冬守关战',
    themeLabel: '翠绿草地',
    bossMapId: 'eternal_winter_keep',
    boss: {
      id: 'frost_queen',
      name: '霜语女王 · 永冬要塞',
      title: '霜语女王 · 永冬要塞',
      note: '机制型 Boss：每 20 秒释放暴风雪冻结随机主干道 6 秒（我军减速 -55%，冰雪军团免疫），善用侧翼近道与疾风/传送破局！',
    },
  },
  2: {
    name: '第二幕 · 烽火高地',
    subtitle: '多线攻坚与虚空裂隙决战',
    themeLabel: '黄金秋原',
    bossMapId: 'rift_throne',
    boss: {
      id: 'void_lord',
      name: '虚空领主 · 裂隙王座',
      title: '虚空领主 · 裂隙王座',
      note: '机制型 Boss：每 18 秒开启虚空裂隙涌出突袭部队；占领南北双虚空锚点可关闭裂隙并反噬重创裂隙王座！',
    },
  },
  3: {
    name: '第三幕 · 焦土王座',
    subtitle: '巅峰冲刺与机制终局 Boss 战',
    themeLabel: '高地裂谷',
    bossMapId: 'obsidian_citadel',
    boss: {
      id: 'obsidian_tyrant',
      name: '黑曜暴君 · 熔岩魔堡',
      title: '黑曜暴君 · 熔岩魔堡',
      note: '机制型终局 Boss：4 级熔岩魔堡初始带 3 层黑曜护盾（占领南北双符文祭坛可削盾，亦可强攻破盾），每 22 秒向你驻军最多据点点名延迟陨石！',
    },
  },
};

export const BATTLE_GOLD_REWARDS = {
  battle: 40,
  elite: 75,
  boss: 110,
  speedBonusSeconds: 90,
  speedBonusGold: 15,
} as const;

export const RUN_DEFAULTS = {
  initialHearts: 3,
  maxHearts: 3,
  initialGold: 0,
} as const;

export const SHOP_PRICES = {
  commonRelic: 65,
  rareRelic: 110,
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
  fullMaxBonusGold: 35,
} as const;

/**
 * Transparent, fair enemy escalation formula for the 3-act 36-layer roguelike climb.
 * - Strictly independent of the 4 AI difficulty tiers (zero difficulty stat cheating).
 * - Retrying a failed elite/boss battle NEVER increments elitesCleared/bossesCleared.
 */
export function computeEnemyBoost(
  act: ExpeditionAct,
  nodeType: 'battle' | 'elite' | 'boss',
  elitesCleared: number,
  bossesCleared: number
): EnemyBoostConfig {
  const kCleared = elitesCleared + bossesCleared;
  let hpAtkAdd = 0;
  let prodAdd = 0;
  let startBonus = 0;
  let escalationTier = kCleared;

  if (nodeType === 'battle') {
    const actBase = act === 1 ? 0 : act === 2 ? 0.1 : 0.2;
    hpAtkAdd = Math.min(0.35, actBase + bossesCleared * 0.05 + elitesCleared * 0.03);
    prodAdd = Math.min(0.24, kCleared * 0.02);
    startBonus = act === 1 ? 0 : act === 2 ? 2 : 4;
  } else if (nodeType === 'elite') {
    const k = kCleared + 1;
    escalationTier = k;
    hpAtkAdd = Math.min(0.48, 0.08 + k * 0.05);
    prodAdd = Math.min(0.32, 0.05 + k * 0.03);
    startBonus = 3 + Math.floor(k / 2);
  } else {
    const k = kCleared + 1;
    escalationTier = k;
    const actBase = act === 1 ? 0.18 : act === 2 ? 0.28 : 0.4;
    hpAtkAdd = Math.min(0.65, actBase + k * 0.03);
    prodAdd = act === 1 ? 0.12 : act === 2 ? 0.22 : 0.32;
    startBonus = act === 1 ? 5 : act === 2 ? 8 : 12;
  }

  const parts: string[] = [];
  if (hpAtkAdd > 0.001) parts.push(`攻血 +${Math.round(hpAtkAdd * 100)}%`);
  if (prodAdd > 0.001) parts.push(`产兵 +${Math.round(prodAdd * 100)}%`);
  if (startBonus > 0) parts.push(`初始 +${startBonus}兵`);

  return {
    hpAttackMult: Number((1 + hpAtkAdd).toFixed(3)),
    prodMult: Number((1 + prodAdd).toFixed(3)),
    startTroopBonus: startBonus,
    label: parts.join(' · '),
    escalationTier,
  };
}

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
      '古战场的石碑渗出暗红微光，铭文低语着等价交换的法则：以一线生机，换取尘封的稀有或传说遗物。',
    choices: [
      {
        id: 'pact',
        label: '献祭 1 颗红心',
        desc: '扣除 1 颗红心，立刻随机获得 1 件未拥有的高阶圣物（55% 传说 / 45% 稀有；若全拥有则改为 +120 金币）。',
        requiresMinHearts: 2,
      },
      {
        id: 'leave',
        label: '礼敬离开',
        desc: '不触碰禁忌契约，搜集祭坛旁散落的贡金（+25 金币）。',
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
        desc: '随机将 1 个已装备且未满级的法术提升 1 级（若双法术已满级，改为随机获赠 1 件普通圣物或 +14 开局兵）。',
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
      '翻倒在泥泞中的补给车仍留着封印遗物箱，但周围灌木丛里隐约传来游骑兵踩断枯枝的声响。',
    choices: [
      {
        id: 'safe',
        label: '稳妥搜刮',
        desc: '只拿走外层可见的军饷钱袋后迅速撤离（稳定获得 +40 金币）。',
      },
      {
        id: 'risky',
        label: '冒险撬开遗物箱',
        desc: '55% 概率满载而归（获得 1 件普通圣物 + 35 金币）；45% 概率遭遇伏击（红心 > 1 时扣 1 心并抢回 +35 金币，仅剩 1 心时险象环生逃脱并带走 +35 金币）。',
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
        desc: '以金币引动泉眼符文：随机将 1 个未满级法术提升 1 级（若双法术已满级，改为 +12 开局兵并返还 15 金币）。',
        requiresMinGold: 35,
      },
    ],
  },
  {
    id: 'goblin_gamble',
    title: '哥布林黑市赌局',
    icon: '🎲',
    description:
      '几只戴着铜丝眼镜的哥布林在篝火旁敲着骰盅，朝你的钱袋挤眉弄眼：“赢了拿走珍稀圣物和翻倍金币，输了也有老兵替你垫背！”',
    choices: [
      {
        id: 'bet',
        label: '押注 35 金币',
        desc: '投入 35 金币：50% 概率赢得 1 件随机普通圣物 + 50 金币；50% 概率失利，获赠雇佣兵（下场开局 +8 兵）。',
        requiresMinGold: 35,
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
        desc: '轻装急行军并将多余辎重折现（+35 金币）。',
      },
    ],
  },
] as const;
