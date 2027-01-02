import { ALL_FACTION_IDS, getFactionDef } from './factions';
import { RELIC_LIST } from './relics';
import { ALL_SPELL_IDS } from './spells';
import { BattleStats, BossId, DifficultyId, FactionId, RelicId, SpellId } from './types';

export const META_STORAGE_KEY = 'mini_realm_wars_meta_v1';

export type MedalId =
  | 'blitzkrieg'
  | 'total_domination'
  | 'iron_intercept'
  | 'flawless_run'
  | 'master_strategist'
  | 'four_kings'
  | 'boss_slayer'
  | 'relic_collector';

export interface MedalDefinition {
  id: MedalId;
  name: string;
  icon: string;
  desc: string;
  category: 'battle' | 'expedition' | 'collection';
}

export const MEDAL_DEFINITIONS: readonly MedalDefinition[] = [
  {
    id: 'blitzkrieg',
    name: '闪电战',
    icon: 'sprites/ui/medal_blitzkrieg.webp',
    desc: '在 60 秒内赢下任意一场战斗。',
    category: 'battle',
  },
  {
    id: 'total_domination',
    name: '绝对统治',
    icon: 'sprites/ui/medal_total_domination.webp',
    desc: '占领全图所有据点赢得任意战斗。',
    category: 'battle',
  },
  {
    id: 'iron_intercept',
    name: '铁壁拦截',
    icon: 'sprites/ui/medal_iron_intercept.webp',
    desc: '单场战斗中半路拦截击杀 ≥ 100 名敌军。',
    category: 'battle',
  },
  {
    id: 'flawless_run',
    name: '滴水不漏',
    icon: 'sprites/ui/medal_flawless_run.webp',
    desc: '满红心状态通关整场 3 幕远征。',
    category: 'expedition',
  },
  {
    id: 'master_strategist',
    name: '智胜统帅',
    icon: 'sprites/ui/medal_master_strategist.webp',
    desc: '在大师 AI 难度下通关任意派系远征。',
    category: 'expedition',
  },
  {
    id: 'four_kings',
    name: '四王加冕',
    icon: 'sprites/ui/medal_four_kings.webp',
    desc: '人类、精灵、兽人、亡灵四大派系全部通关一次远征。',
    category: 'expedition',
  },
  {
    id: 'boss_slayer',
    name: '三王克星',
    icon: 'sprites/ui/medal_boss_slayer.webp',
    desc: '击败全部 3 位幕底 Boss。',
    category: 'expedition',
  },
  {
    id: 'relic_collector',
    name: '圣物大师',
    icon: 'sprites/ui/medal_relic_collector.webp',
    desc: '图鉴累计发现 15 件及以上肉鸽圣物。',
    category: 'collection',
  },
];

export function getMedalIconUrl(id: MedalId): string {
  return `sprites/ui/medal_${id}.webp`;
}

export function renderMedalIconHtml(id: MedalId, size = 26, extraClass = ''): string {
  const def = MEDAL_DEFINITIONS.find((m) => m.id === id);
  const alt = def?.name ?? id;
  const cls = extraClass ? `emblem-sprite-icon medal-sprite-icon ${extraClass}` : 'emblem-sprite-icon medal-sprite-icon';
  return `<img class="${cls}" src="${getMedalIconUrl(id)}" width="${size}" height="${size}" alt="${alt}" draggable="false" />`;
}

export interface MetaSaveState {
  version: 1;
  unlockedFactions: FactionId[];
  factionCrowns: Record<FactionId, Record<DifficultyId, boolean>>;
  factionFurthestFloor: Record<FactionId, number>;
  medals: MedalId[];
  discoveredRelics: RelicId[];
  discoveredSpells: SpellId[];
  bossesDefeated: BossId[];
  stats: {
    runsCompleted: number;
    runsWon: number;
    battlesWon: number;
    totalNodesCaptured: number;
    totalRoadClashKills: number;
  };
}

export function computeExpeditionFloor(act: 1 | 2 | 3, depth: number): number {
  const safeAct = Number.isFinite(act) ? Math.max(1, Math.min(3, Math.floor(act))) : 1;
  const safeDepth = Number.isFinite(depth) ? Math.max(1, Math.min(12, Math.floor(depth))) : 1;
  return (safeAct - 1) * 12 + safeDepth;
}

function emptyCrowns(): Record<DifficultyId, boolean> {
  return { casual: false, standard: false, hard: false, master: false };
}

function clampFurthestFloor(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(36, Math.floor(n)));
}

export function createDefaultMetaSave(): MetaSaveState {
  return {
    version: 1,
    unlockedFactions: ['human'],
    factionCrowns: {
      human: emptyCrowns(),
      elf: emptyCrowns(),
      orc: emptyCrowns(),
      undead: emptyCrowns(),
    },
    factionFurthestFloor: {
      human: 0,
      elf: 0,
      orc: 0,
      undead: 0,
    },
    medals: [],
    discoveredRelics: [],
    discoveredSpells: ['holy_shield'],
    bossesDefeated: [],
    stats: {
      runsCompleted: 0,
      runsWon: 0,
      battlesWon: 0,
      totalNodesCaptured: 0,
      totalRoadClashKills: 0,
    },
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadMetaSave(): MetaSaveState {
  const storage = getStorage();
  const base = createDefaultMetaSave();
  if (!storage) return base;
  try {
    const raw = storage.getItem(META_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<MetaSaveState>;
    if (!parsed || typeof parsed !== 'object') return base;

    const merged: MetaSaveState = {
      version: 1,
      unlockedFactions: Array.isArray(parsed.unlockedFactions)
        ? Array.from(new Set<FactionId>(['human', ...parsed.unlockedFactions.filter((f): f is FactionId => ALL_FACTION_IDS.includes(f))]))
        : ['human'],
      factionCrowns: {
        human: { ...emptyCrowns(), ...(parsed.factionCrowns?.human ?? {}) },
        elf: { ...emptyCrowns(), ...(parsed.factionCrowns?.elf ?? {}) },
        orc: { ...emptyCrowns(), ...(parsed.factionCrowns?.orc ?? {}) },
        undead: { ...emptyCrowns(), ...(parsed.factionCrowns?.undead ?? {}) },
      },
      factionFurthestFloor: {
        human: clampFurthestFloor(parsed.factionFurthestFloor?.human),
        elf: clampFurthestFloor(parsed.factionFurthestFloor?.elf),
        orc: clampFurthestFloor(parsed.factionFurthestFloor?.orc),
        undead: clampFurthestFloor(parsed.factionFurthestFloor?.undead),
      },
      medals: Array.isArray(parsed.medals) ? Array.from(new Set(parsed.medals)) : [],
      discoveredRelics: Array.isArray(parsed.discoveredRelics)
        ? Array.from(new Set(parsed.discoveredRelics))
        : [],
      discoveredSpells: Array.isArray(parsed.discoveredSpells)
        ? Array.from(new Set<SpellId>(['holy_shield', ...parsed.discoveredSpells]))
        : ['holy_shield'],
      bossesDefeated: Array.isArray(parsed.bossesDefeated)
        ? Array.from(new Set(parsed.bossesDefeated))
        : [],
      stats: {
        runsCompleted: Math.max(0, Number(parsed.stats?.runsCompleted ?? 0) || 0),
        runsWon: Math.max(0, Number(parsed.stats?.runsWon ?? 0) || 0),
        battlesWon: Math.max(0, Number(parsed.stats?.battlesWon ?? 0) || 0),
        totalNodesCaptured: Math.max(0, Number(parsed.stats?.totalNodesCaptured ?? 0) || 0),
        totalRoadClashKills: Math.max(0, Number(parsed.stats?.totalRoadClashKills ?? 0) || 0),
      },
    };
    for (const f of ALL_FACTION_IDS) {
      if (Object.values(merged.factionCrowns[f]).some(Boolean)) {
        merged.factionFurthestFloor[f] = Math.max(36, merged.factionFurthestFloor[f]);
      }
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveMetaSave(meta: MetaSaveState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetMetaSave(): MetaSaveState {
  const fresh = createDefaultMetaSave();
  saveMetaSave(fresh);
  return fresh;
}

export function devUnlockAllMeta(meta: MetaSaveState): MetaSaveState {
  const next: MetaSaveState = {
    ...meta,
    unlockedFactions: [...ALL_FACTION_IDS],
    discoveredRelics: RELIC_LIST.map((r) => r.id),
    discoveredSpells: [...ALL_SPELL_IDS],
    bossesDefeated: ['frost_queen', 'void_lord', 'obsidian_tyrant'],
  };
  saveMetaSave(next);
  return next;
}

export function isFactionUnlocked(meta: MetaSaveState, faction: FactionId): boolean {
  return faction === 'human' || meta.unlockedFactions.includes(faction);
}

export function getFactionUnlockProgress(meta: MetaSaveState, faction: FactionId): string {
  if (isFactionUnlocked(meta, faction)) return '已解锁';
  if (faction === 'elf') {
    return `远征完成 ${meta.stats.runsCompleted}/1 或 占领据点 ${meta.stats.totalNodesCaptured}/30`;
  }
  if (faction === 'orc') {
    return `半路拦截击杀 ${meta.stats.totalRoadClashKills}/300`;
  }
  return `击败 Boss ${meta.bossesDefeated.length}/1 或 拦截击杀 ${meta.stats.totalRoadClashKills}/500`;
}

function checkFactionAndCollectionUnlocks(meta: MetaSaveState, notices: string[]): void {
  const tryUnlockFaction = (f: FactionId, cond: boolean) => {
    if (cond && !meta.unlockedFactions.includes(f)) {
      meta.unlockedFactions.push(f);
      const def = getFactionDef(f);
      notices.push(`解锁新派系：【${def.name}】！`);
    }
  };

  tryUnlockFaction(
    'elf',
    meta.stats.runsCompleted >= 1 || meta.stats.totalNodesCaptured >= 30
  );
  tryUnlockFaction('orc', meta.stats.totalRoadClashKills >= 300);
  tryUnlockFaction(
    'undead',
    meta.bossesDefeated.length >= 1 || meta.stats.totalRoadClashKills >= 500
  );

  const tryMedal = (id: MedalId, cond: boolean) => {
    if (cond && !meta.medals.includes(id)) {
      meta.medals.push(id);
      const def = MEDAL_DEFINITIONS.find((m) => m.id === id);
      if (def) notices.push(`达成勋章：【${def.name}】！`);
    }
  };

  tryMedal(
    'boss_slayer',
    meta.bossesDefeated.includes('frost_queen') &&
      meta.bossesDefeated.includes('void_lord') &&
      meta.bossesDefeated.includes('obsidian_tyrant')
  );
  tryMedal('relic_collector', meta.discoveredRelics.length >= 15);
  tryMedal(
    'four_kings',
    ALL_FACTION_IDS.every((f) => Object.values(meta.factionCrowns[f]).some(Boolean))
  );
}

export function recordDiscoveries(
  meta: MetaSaveState,
  relicIds: readonly RelicId[],
  spellIds: readonly SpellId[]
): { meta: MetaSaveState; notices: string[] } {
  const notices: string[] = [];
  let changed = false;
  for (const r of relicIds) {
    if (!meta.discoveredRelics.includes(r)) {
      meta.discoveredRelics.push(r);
      changed = true;
    }
  }
  for (const s of spellIds) {
    if (!meta.discoveredSpells.includes(s)) {
      meta.discoveredSpells.push(s);
      changed = true;
    }
  }
  if (changed) {
    checkFactionAndCollectionUnlocks(meta, notices);
    saveMetaSave(meta);
  }
  return { meta, notices };
}

export function recordBattleVictoryMeta(
  meta: MetaSaveState,
  stats: BattleStats,
  relicIds: readonly RelicId[],
  spellIds: readonly SpellId[]
): { meta: MetaSaveState; notices: string[] } {
  const notices: string[] = [];
  meta.stats.battlesWon += 1;
  meta.stats.totalNodesCaptured += stats.nodesCaptured;
  meta.stats.totalRoadClashKills += stats.roadClashKills;

  if (stats.bossDefeatedId && !meta.bossesDefeated.includes(stats.bossDefeatedId)) {
    meta.bossesDefeated.push(stats.bossDefeatedId);
  }
  for (const r of relicIds) {
    if (!meta.discoveredRelics.includes(r)) meta.discoveredRelics.push(r);
  }
  for (const s of spellIds) {
    if (!meta.discoveredSpells.includes(s)) meta.discoveredSpells.push(s);
  }

  const tryMedal = (id: MedalId, cond: boolean) => {
    if (cond && !meta.medals.includes(id)) {
      meta.medals.push(id);
      const def = MEDAL_DEFINITIONS.find((m) => m.id === id);
      if (def) notices.push(`达成勋章：【${def.name}】！`);
    }
  };

  tryMedal('blitzkrieg', stats.elapsed <= 60);
  tryMedal('total_domination', Boolean(stats.allNodesOwned));
  tryMedal('iron_intercept', stats.roadClashKills >= 100);

  checkFactionAndCollectionUnlocks(meta, notices);
  saveMetaSave(meta);
  return { meta, notices };
}

export function recordRunCompletionMeta(
  meta: MetaSaveState,
  params: {
    faction: FactionId;
    difficulty: DifficultyId;
    won: boolean;
    hearts: number;
    maxHearts: number;
    relicIds: readonly RelicId[];
    spellIds: readonly SpellId[];
    furthestFloor?: number;
  }
): { meta: MetaSaveState; notices: string[] } {
  const notices: string[] = [];
  meta.stats.runsCompleted += 1;
  if (!meta.factionFurthestFloor) {
    meta.factionFurthestFloor = { human: 0, elf: 0, orc: 0, undead: 0 };
  }
  const rawAchieved = params.won ? 36 : (params.furthestFloor ?? 1);
  const achieved = Number.isFinite(rawAchieved)
    ? Math.max(1, Math.min(36, Math.floor(rawAchieved)))
    : 1;
  meta.factionFurthestFloor[params.faction] = Math.max(
    meta.factionFurthestFloor[params.faction] ?? 0,
    achieved
  );
  if (params.won) {
    meta.stats.runsWon += 1;
    if (!meta.factionCrowns[params.faction][params.difficulty]) {
      meta.factionCrowns[params.faction][params.difficulty] = true;
      const fName = getFactionDef(params.faction).name;
      notices.push(`获得【${fName}】新难度通关皇冠！`);
    }
  }
  for (const r of params.relicIds) {
    if (!meta.discoveredRelics.includes(r)) meta.discoveredRelics.push(r);
  }
  for (const s of params.spellIds) {
    if (!meta.discoveredSpells.includes(s)) meta.discoveredSpells.push(s);
  }

  const tryMedal = (id: MedalId, cond: boolean) => {
    if (cond && !meta.medals.includes(id)) {
      meta.medals.push(id);
      const def = MEDAL_DEFINITIONS.find((m) => m.id === id);
      if (def) notices.push(`达成勋章：【${def.name}】！`);
    }
  };

  if (params.won) {
    tryMedal('flawless_run', params.hearts >= params.maxHearts);
    tryMedal('master_strategist', params.difficulty === 'master');
  }

  checkFactionAndCollectionUnlocks(meta, notices);
  saveMetaSave(meta);
  return { meta, notices };
}
