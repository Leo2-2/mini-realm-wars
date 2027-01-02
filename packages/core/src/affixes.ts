import { ExpeditionAct } from './runTypes';
import { EliteAffixId } from './types';

export interface EliteAffixDef {
  id: EliteAffixId;
  name: string;
  icon: string;
  color: string;
  shortTag: string;
  desc: string;
}

export const ALL_ELITE_AFFIX_IDS: readonly EliteAffixId[] = [
  'iron_march',
  'swift_march',
  'shadow_mage',
  'fortified_wilds',
];

export const ELITE_AFFIX_DEFS: Record<EliteAffixId, EliteAffixDef> = {
  iron_march: {
    id: 'iron_march',
    name: '铁甲行军',
    icon: 'sprites/affixes/iron_march.webp',
    color: '#6b9be8',
    shortTag: '敌兵近战减伤 20%',
    desc: '敌方士兵在道路近战交锋中受到的伤害 -20%。',
  },
  swift_march: {
    id: 'swift_march',
    name: '疾行军',
    icon: 'sprites/affixes/swift_march.webp',
    color: '#f5a638',
    shortTag: '敌军移速 +20%',
    desc: '所有敌方部队行军移速额外 +20%，抢点与回防速度更快。',
  },
  shadow_mage: {
    id: 'shadow_mage',
    name: '暗影法师',
    icon: 'sprites/affixes/shadow_mage.webp',
    color: '#b46bff',
    shortTag: '25s 暗影箭雨预警',
    desc: '敌方每 25 秒对密集道路释放暗影箭雨，造成 28 点范围伤害。',
  },
  fortified_wilds: {
    id: 'fortified_wilds',
    name: '坚壁清野',
    icon: 'sprites/affixes/fortified_wilds.webp',
    color: '#d97a4a',
    shortTag: '中立驻军 +35%',
    desc: '本场所有中立据点初始驻军 +35%，抢占中立关键点需要更强合围或法术破局。',
  },
};

export function getEliteAffixDef(id: EliteAffixId): EliteAffixDef {
  return ELITE_AFFIX_DEFS[id];
}

export function isValidEliteAffixId(v: unknown): v is EliteAffixId {
  return typeof v === 'string' && v in ELITE_AFFIX_DEFS;
}

export function getEliteAffixIconUrl(id: EliteAffixId): string {
  return `sprites/affixes/${id}.webp`;
}

export function renderEliteAffixIconHtml(id: EliteAffixId, size = 18, extraClass = ''): string {
  const def = getEliteAffixDef(id);
  const cls = extraClass ? `emblem-sprite-icon affix-sprite-icon ${extraClass}` : 'emblem-sprite-icon affix-sprite-icon';
  return `<img class="${cls}" src="${getEliteAffixIconUrl(id)}" width="${size}" height="${size}" alt="${def.name}" draggable="false" />`;
}

export function pickEliteAffixesForAct(act: ExpeditionAct): EliteAffixId[] {
  const count = act === 1 ? 1 : 2;
  const copy = [...ALL_ELITE_AFFIX_IDS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}
