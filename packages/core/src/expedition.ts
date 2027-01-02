import { isValidEliteAffixId, pickEliteAffixesForAct } from './affixes';
import { getFactionDef, isValidFactionId, pickOpposingFactions } from './factions';
import { MAPS } from './maps';
import { createMapVariantConfig } from './mapVariants';
import { getRelicDef, getRelicsByRarity, isValidRelicId, RELIC_RARITY_META } from './relics';
import {
  ACT_META,
  ADVENTURE_EVENTS,
  BATTLE_GOLD_REWARDS,
  CAMP_CONFIG,
  computeEnemyBoost,
  EXPEDITION_MAX_ACTS,
  EXPEDITION_MAX_DEPTH,
  RUN_DEFAULTS,
  SHOP_PRICES,
} from './runData';
import {
  BattleConfig,
  EventChoice,
  ExpeditionAct,
  ExpeditionNode,
  ExpeditionNodeType,
  PendingEventState,
  PendingShopState,
  RewardKind,
  RewardOption,
  RunPhase,
  RunState,
  ShopItem,
  ShopItemKind,
  SpellLevel,
} from './runTypes';
import {
  getSpellDef,
  getSpellIconUrl,
  getSpellSpec,
  isValidSpellId,
  SIGNATURE_SPELL_BY_FACTION,
  UNIVERSAL_SPELL_IDS,
} from './spells';
import {
  AiPersonality,
  BattleStats,
  BossId,
  DifficultyId,
  EliteAffixId,
  FactionId,
  RelicId,
  RelicRarity,
  SpellId,
  UniversalSpellId,
} from './types';

export const ACTIVE_RUN_STORAGE_KEY = 'mini_realm_wars_active_run_v1';

const PERSONALITY_ROTATION: readonly AiPersonality[] = ['expander', 'raider', 'turtle'];
const PERSONALITY_LABEL: Record<AiPersonality, string> = {
  expander: '扩张型 AI',
  raider: '突袭型 AI',
  turtle: '固守型 AI',
};

const VALID_DIFFICULTIES: readonly DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
const VALID_ACTIVE_PHASES: readonly RunPhase[] = [
  'starter_spell',
  'map',
  'battle',
  'reward',
  'boss_reward',
  'camp',
  'shop',
  'event',
];
const VALID_NODE_TYPES: readonly ExpeditionNodeType[] = ['battle', 'elite', 'event', 'camp', 'shop', 'boss'];
const VALID_REWARD_KINDS: readonly RewardKind[] = [
  'relic',
  'spell_upgrade',
  'gold_cache',
  'heal_heart',
  'bonus_troops',
  'boss_cache_double_relic',
  'boss_cache_resonance',
  'boss_cache_treasury',
  'boss_cache_fate',
];
const VALID_SHOP_ITEM_KINDS: readonly ShopItemKind[] = [
  'relic',
  'spell_upgrade',
  'heal_heart',
  'bonus_troops',
];

const ACT1_BATTLE_MAPS = ['emerald_valley', 'windmill_cross', 'spire_cloister', 'frostmoon_isles', 'twin_bridges'];
const ACT1_ELITE_MAPS = ['twin_bridges', 'iron_bastion', 'spire_cloister', 'windmill_cross'];

const ACT2_BATTLE_MAPS = [
  'sunspire_labyrinth',
  'crimson_delta',
  'amber_crossroads',
  'frostmoon_isles',
  'iron_bastion',
];
const ACT2_ELITE_MAPS = [
  'sunspire_labyrinth',
  'crimson_delta',
  'amber_crossroads',
  'triad_citadel',
];

const ACT3_BATTLE_MAPS = [
  'ashen_citadel_web',
  'sundered_bastions',
  'crown_of_ashes',
  'sunspire_labyrinth',
  'crimson_delta',
  'amber_crossroads',
];
const ACT3_ELITE_MAPS = [
  'ashen_citadel_web',
  'sundered_bastions',
  'crown_of_ashes',
  'amber_crossroads',
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneRun(run: RunState): RunState {
  return {
    ...run,
    nodes: run.nodes.map((n) => ({
      ...n,
      mapVariant: n.mapVariant ? { ...n.mapVariant } : undefined,
      enemyPersonalities: [...n.enemyPersonalities],
      enemyFactions: n.enemyFactions ? [...n.enemyFactions] : undefined,
      eliteAffixes: n.eliteAffixes ? [...n.eliteAffixes] : undefined,
      nextIds: [...n.nextIds],
    })),
    equippedSpells: [...run.equippedSpells],
    starterSpellChoices: [...run.starterSpellChoices],
    spellLevels: { ...run.spellLevels },
    relics: [...run.relics],
    usedEventIds: [...run.usedEventIds],
    bossPreview: { ...run.bossPreview },
    pendingRewards: run.pendingRewards.map((r) => ({ ...r })),
    pendingShop: run.pendingShop
      ? {
          ...run.pendingShop,
          items: run.pendingShop.items.map((item) => ({ ...item })),
        }
      : null,
    pendingEvent: run.pendingEvent
      ? {
          ...run.pendingEvent,
          choices: run.pendingEvent.choices.map((c) => ({ ...c })),
        }
      : null,
    lastBattleSummary: run.lastBattleSummary ? { ...run.lastBattleSummary } : null,
    stats: { ...run.stats },
  };
}

function buildEnemyPersonalities(enemyCount: number, seedOffset: number): AiPersonality[] {
  const result: AiPersonality[] = [];
  for (let i = 0; i < enemyCount; i++) {
    result.push(PERSONALITY_ROTATION[(seedOffset + i) % PERSONALITY_ROTATION.length]);
  }
  return result;
}

function chooseLayerTypes(depth: number): ExpeditionNodeType[] {
  if (depth === 1) {
    return ['battle', 'battle'];
  }
  if (depth === 2 || depth === 3) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['battle', 'event'];
    if (count === 3) {
      types.push(Math.random() < 0.55 ? 'battle' : 'event');
    }
    return shuffle(types);
  }
  if (depth === 4) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', 'battle'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'battle' : 'event');
    }
    return shuffle(types);
  }
  if (depth === 5) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['camp', 'shop'];
    if (count === 3) {
      types.push(Math.random() < 0.65 ? 'event' : 'camp');
    }
    return shuffle(types);
  }
  if (depth === 6 || depth === 7) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = [
      depth === 7 ? 'elite' : 'battle',
      Math.random() < 0.55 ? 'battle' : 'event',
    ];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'event' : 'battle');
    }
    return shuffle(types);
  }
  if (depth === 8) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['camp', 'shop'];
    if (count === 3) {
      types.push(Math.random() < 0.6 ? 'event' : 'camp');
    }
    return shuffle(types);
  }
  if (depth === 9) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', 'battle'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'event' : 'battle');
    }
    return shuffle(types);
  }
  if (depth === 10) {
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', Math.random() < 0.55 ? 'battle' : 'event'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'battle' : 'event');
    }
    return shuffle(types);
  }
  if (depth === EXPEDITION_MAX_DEPTH - 1) {
    return shuffle<ExpeditionNodeType>(['camp', 'shop']);
  }
  return ['boss'];
}

function selectLayerEdgeTemplate(n: number, m: number): number[][] {
  if (m === 1) {
    return Array.from({ length: n }, () => [0]);
  }
  if (n === 1) {
    return [Array.from({ length: m }, (_, idx) => idx)];
  }
  if (n === 2 && m === 2) {
    return pickRandom([
      [[0, 1], [1]],
      [[0], [0, 1]],
    ]);
  }
  if (n === 2 && m === 3) {
    return [
      [0, 1],
      [1, 2],
    ];
  }
  if (n === 3 && m === 2) {
    return pickRandom([
      [[0], [0, 1], [1]],
      [[0], [0, 1], [1]],
      [[0, 1], [1], [1]],
      [[0], [0], [0, 1]],
    ]);
  }
  if (n === 3 && m === 3) {
    return pickRandom([
      [[0, 1], [1], [1, 2]],
      [[0], [0, 1, 2], [2]],
      [[0, 1], [1, 2], [2]],
      [[0], [0, 1], [1, 2]],
    ]);
  }
  const edges: number[][] = [];
  let cursor = 0;
  for (let u = 0; u < n; u++) {
    const nextCursor = Math.min(m - 1, Math.floor(((u + 1) * m) / n));
    const targets: number[] = [];
    for (let v = cursor; v <= Math.max(cursor, nextCursor); v++) {
      targets.push(v);
    }
    if (targets.length === 0) targets.push(cursor);
    edges.push(targets);
    cursor = targets[targets.length - 1];
  }
  return edges;
}

export function generateExpeditionGraph(
  difficulty: DifficultyId,
  act: ExpeditionAct = 1,
  playerFaction: FactionId = 'human'
): ExpeditionNode[] {
  const diffOffset = Math.max(0, VALID_DIFFICULTIES.indexOf(difficulty));
  const battlePool = shuffle(
    act === 1 ? ACT1_BATTLE_MAPS : act === 2 ? ACT2_BATTLE_MAPS : ACT3_BATTLE_MAPS
  );
  const elitePool = shuffle(
    act === 1 ? ACT1_ELITE_MAPS : act === 2 ? ACT2_ELITE_MAPS : ACT3_ELITE_MAPS
  );
  const actMeta = ACT_META[act];

  let battleCursor = 0;
  let eliteCursor = 0;
  let personalityCursor = diffOffset + act * 2;
  let variantSeedBase = randInt(100, 99999);

  // Shuffled deck of opposing races (excluding player's faction) so consecutive non-boss stages feel diverse
  let opposingDeck = pickOpposingFactions(playerFaction, 3);
  const drawOpposingFactions = (enemyCount: number): FactionId[] => {
    if (enemyCount <= 0) return [];
    if (enemyCount >= 2) {
      return pickOpposingFactions(playerFaction, enemyCount);
    }
    if (opposingDeck.length === 0) {
      opposingDeck = pickOpposingFactions(playerFaction, 3);
    }
    return [opposingDeck.pop()!];
  };

  const layers: ExpeditionNode[][] = [];

  for (let depth = 1; depth <= EXPEDITION_MAX_DEPTH; depth++) {
    const types = chooseLayerTypes(depth);
    const layerNodes: ExpeditionNode[] = [];

    for (let lane = 0; lane < types.length; lane++) {
      const type = types[lane];
      const id = `a${act}_d${depth}_l${lane}`;
      let mapId = '';
      let mapVariant: ExpeditionNode['mapVariant'];
      let enemyPersonalities: AiPersonality[] = [];
      let enemyFactions: FactionId[] | undefined;
      let eliteAffixes: EliteAffixId[] | undefined;
      let bossId: BossId | undefined;
      let title = '';
      let subtitle = '';

      if (type === 'battle' || type === 'elite' || type === 'boss') {
        if (type === 'boss') {
          mapId = actMeta.bossMapId;
          bossId = act === 1 ? 'frost_queen' : act === 2 ? 'void_lord' : 'obsidian_tyrant';
        } else if (type === 'elite') {
          mapId = elitePool[eliteCursor % elitePool.length];
          eliteCursor++;
          eliteAffixes = pickEliteAffixesForAct(act);
        } else {
          mapId = battlePool[battleCursor % battlePool.length];
          battleCursor++;
        }

        const mapBp = MAPS.find((m) => m.id === mapId) ?? MAPS[0];
        mapId = mapBp.id;

        variantSeedBase += 17 + depth * 3 + lane * 5;
        const allowMirror = type !== 'boss';
        mapVariant = createMapVariantConfig(mapId, act, variantSeedBase, allowMirror);

        if (type === 'boss') {
          enemyPersonalities = mapBp.enemies.length === 2 ? ['raider', 'turtle'] : [mapBp.enemies[0]?.personality ?? 'turtle'];
          title = actMeta.boss.title;
          subtitle =
            act === 1
              ? '永冬要塞 · 暴风雪封道 · 绕道破冰'
              : act === 2
                ? '裂隙王座 · 虚空突袭 · 双锚点反噬'
                : '熔岩魔堡 · 3层黑曜护盾 · 暴君陨石';
        } else {
          enemyPersonalities = buildEnemyPersonalities(mapBp.enemies.length, personalityCursor);
          personalityCursor++;
          enemyFactions = drawOpposingFactions(mapBp.enemies.length);
          const enemyFacText = enemyFactions
            .map((f) => getFactionDef(f).name)
            .join(' / ');
          const aiDesc = enemyPersonalities.map((p) => PERSONALITY_LABEL[p]).join(' / ');
          const mirrorTag = mapVariant.mirrorX ? '镜像' : '';
          if (type === 'elite') {
            title = `精英 · ${mapBp.name}`;
            subtitle = `${enemyFacText} · ${mapBp.modeTag}${mirrorTag ? `(${mirrorTag})` : ''} · ${aiDesc} · ${BATTLE_GOLD_REWARDS.elite}G`;
          } else {
            title = mapBp.name;
            subtitle = `${enemyFacText} · ${mapBp.modeTag}${mirrorTag ? `(${mirrorTag})` : ''} · ${aiDesc}`;
          }
        }
      } else if (type === 'camp') {
        title = '行军营地';
        subtitle = '休整回复红心 · 精炼升级法术';
      } else if (type === 'shop') {
        title = '哥布林商队';
        subtitle = '稀有/普通圣物 · 法术升级 · 灵药';
      } else {
        title = '未知奇遇';
        subtitle = '随机事件 · 抉择与机缘';
      }

      layerNodes.push({
        id,
        act,
        depth,
        lane,
        type,
        mapId,
        mapVariant,
        enemyPersonalities,
        enemyFactions,
        eliteAffixes,
        bossId,
        title,
        subtitle,
        nextIds: [],
        visited: false,
        cleared: false,
      });
    }

    layers.push(layerNodes);
  }

  // Connect adjacent layers with guaranteed non-crossing monotonic templates
  for (let i = 0; i < layers.length - 1; i++) {
    const curr = layers[i];
    const next = layers[i + 1];
    const template = selectLayerEdgeTemplate(curr.length, next.length);
    for (let u = 0; u < curr.length; u++) {
      curr[u].nextIds = template[u].map((v) => next[v].id);
    }
  }

  return layers.flat();
}

export function startNewRun(difficulty: DifficultyId, faction: FactionId = 'human'): RunState {
  const starterChoices = shuffle(UNIVERSAL_SPELL_IDS).slice(0, 3) as UniversalSpellId[];
  const act: ExpeditionAct = 1;
  const sigSpell = SIGNATURE_SPELL_BY_FACTION[faction] ?? getFactionDef('human').signatureSpellId;

  const run: RunState = {
    version: 2,
    runId: `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    faction,
    difficulty,
    act,
    maxActs: EXPEDITION_MAX_ACTS,
    hearts: RUN_DEFAULTS.initialHearts,
    maxHearts: RUN_DEFAULTS.maxHearts,
    gold: RUN_DEFAULTS.initialGold,
    depth: 0,
    currentNodeId: null,
    phase: 'starter_spell',
    nodes: generateExpeditionGraph(difficulty, act, faction),
    equippedSpells: [sigSpell],
    starterSpellChoices: starterChoices,
    spellLevels: {
      [sigSpell]: 1,
    },
    relics: [],
    elitesCleared: 0,
    bossesCleared: 0,
    nextBattleBonusTroops: 0,
    usedEventIds: [],
    bossPreview: { ...ACT_META[act].boss },
    pendingRewards: [],
    pendingShop: null,
    pendingEvent: null,
    lastBattleSummary: null,
    stats: {
      battlesWon: 0,
      elitesWon: 0,
      bossesWon: 0,
      relicsCollected: 0,
      retriesUsed: 0,
      totalGoldEarned: 0,
      totalRoadKills: 0,
      totalNodesCaptured: 0,
      totalElapsed: 0,
    },
  };
  saveActiveRun(run);
  return run;
}

export function pickStarterSpell(run: RunState, spellId: UniversalSpellId): RunState {
  if (run.phase !== 'starter_spell') return run;
  if (!run.starterSpellChoices.includes(spellId)) return run;

  const next = cloneRun(run);
  const sigSpell = SIGNATURE_SPELL_BY_FACTION[next.faction] ?? 'holy_shield';
  next.equippedSpells = [sigSpell, spellId];
  next.spellLevels = {
    [sigSpell]: 1,
    [spellId]: 1,
  };
  next.phase = 'map';
  saveActiveRun(next);
  return next;
}

export function getReachableNodeIds(run: RunState): string[] {
  if (run.phase === 'summary' || run.phase === 'starter_spell') return [];
  if (run.currentNodeId === null) {
    return run.nodes.filter((n) => n.depth === 1).map((n) => n.id);
  }
  const current = run.nodes.find((n) => n.id === run.currentNodeId);
  if (!current) return [];
  if (!current.cleared) {
    return [current.id];
  }
  const nodeIds = new Set(run.nodes.map((n) => n.id));
  return current.nextIds.filter((id) => nodeIds.has(id));
}

export function getSpellLevel(run: RunState, spellId: SpellId): SpellLevel {
  return run.spellLevels[spellId] ?? 1;
}

export function getUnmaxedEquippedSpells(run: RunState): SpellId[] {
  return run.equippedSpells.filter((id) => getSpellLevel(run, id) < 3);
}

function getUnownedRelics(run: RunState, rarity?: RelicRarity, excludeIds?: Set<RelicId>): RelicId[] {
  const owned = new Set(run.relics);
  const pool = rarity ? getRelicsByRarity(rarity) : [
    ...getRelicsByRarity('common'),
    ...getRelicsByRarity('rare'),
    ...getRelicsByRarity('legendary'),
  ];
  return pool
    .map((r) => r.id)
    .filter((id) => !owned.has(id) && (!excludeIds || !excludeIds.has(id)));
}

function pickUnownedRelic(
  run: RunState,
  preferredOrder: readonly RelicRarity[],
  excludeIds?: Set<RelicId>
): RelicId | null {
  for (const rarity of preferredOrder) {
    const candidates = getUnownedRelics(run, rarity, excludeIds);
    if (candidates.length > 0) {
      return pickRandom(candidates);
    }
  }
  return null;
}

function grantRelicToRun(run: RunState, relicId: RelicId): boolean {
  if (run.relics.includes(relicId)) return false;
  run.relics.push(relicId);
  run.stats.relicsCollected += 1;
  if (relicId === 'imperial_crown') {
    run.maxHearts += 1;
    run.hearts = Math.min(run.maxHearts, run.hearts + 1);
  }
  return true;
}

function makeRelicReward(relicId: RelicId, extraGold = 0): RewardOption {
  const def = getRelicDef(relicId);
  const rMeta = RELIC_RARITY_META[def.rarity];
  return {
    id: `reward_relic_${relicId}`,
    kind: 'relic',
    relicId,
    relicRarity: def.rarity,
    goldAmount: extraGold > 0 ? extraGold : undefined,
    title: extraGold > 0 ? `${def.name} +${extraGold}G` : def.name,
    subtitle: def.desc,
    badge: rMeta.label,
    icon: def.rarity === 'legendary' ? 'crown' : def.rarity === 'rare' ? 'chest' : 'relic_pouch',
  };
}

function makeSpellUpgradeReward(spellId: SpellId, currLv: SpellLevel): RewardOption {
  const targetLevel = Math.min(3, currLv + 1) as SpellLevel;
  const def = getSpellDef(spellId);
  const spec = getSpellSpec(spellId, targetLevel);
  return {
    id: `reward_spell_${spellId}_${targetLevel}`,
    kind: 'spell_upgrade',
    spellId,
    targetLevel,
    title: `${def.name} Lv.${currLv} → Lv.${targetLevel}`,
    subtitle: spec.upgradeDiff,
    badge: `法术升阶 Lv.${targetLevel}`,
    icon: def.icon,
  };
}

function createShopItems(run: RunState, excludeIds?: Set<string>): ShopItem[] {
  const usedRelics = new Set<RelicId>();
  const excludeRelicSet = new Set<RelicId>();
  if (excludeIds) {
    for (const id of excludeIds) {
      if (isValidRelicId(id)) excludeRelicSet.add(id);
    }
  }

  // Slot 1: Rare Relic (preferred) -> fallback Common Relic -> fallback strong troops
  let rareRelic = pickUnownedRelic(run, ['rare', 'common'], excludeRelicSet);
  if (!rareRelic) rareRelic = pickUnownedRelic(run, ['rare', 'common']);
  let slot1: ShopItem;
  if (rareRelic) {
    usedRelics.add(rareRelic);
    const def = getRelicDef(rareRelic);
    slot1 = {
      id: `shop_relic_${rareRelic}`,
      kind: 'relic',
      relicId: rareRelic,
      relicRarity: def.rarity,
      price: def.rarity === 'rare' ? SHOP_PRICES.rareRelic : SHOP_PRICES.commonRelic,
      title: def.name,
      subtitle: def.desc,
      icon: def.rarity === 'rare' ? 'chest' : 'relic_pouch',
      sold: false,
    };
  } else {
    slot1 = {
      id: 'shop_supply_order_14',
      kind: 'bonus_troops',
      troopAmount: 14,
      price: SHOP_PRICES.fullMaxSupplyOrder,
      title: '精锐征召密令',
      subtitle: '下场战斗主城开局额外 +14 兵力',
      icon: 'banner',
      sold: false,
    };
  }

  // Slot 2: Common Relic (preferred) -> fallback Rare Relic -> fallback troops
  const excludeForSlot2 = new Set<RelicId>([...usedRelics, ...excludeRelicSet]);
  let commonRelic = pickUnownedRelic(run, ['common', 'rare'], excludeForSlot2);
  if (!commonRelic) commonRelic = pickUnownedRelic(run, ['common', 'rare'], usedRelics);
  let slot2: ShopItem;
  if (commonRelic) {
    usedRelics.add(commonRelic);
    const def = getRelicDef(commonRelic);
    slot2 = {
      id: `shop_relic_${commonRelic}`,
      kind: 'relic',
      relicId: commonRelic,
      relicRarity: def.rarity,
      price: def.rarity === 'rare' ? SHOP_PRICES.rareRelic : SHOP_PRICES.commonRelic,
      title: def.name,
      subtitle: def.desc,
      icon: def.rarity === 'rare' ? 'chest' : 'relic_pouch',
      sold: false,
    };
  } else {
    slot2 = {
      id: 'shop_bonus_troops_10',
      kind: 'bonus_troops',
      troopAmount: 10,
      price: SHOP_PRICES.bonusTroops,
      title: '前线援军令',
      subtitle: '下场战斗主城开局额外 +10 兵力',
      icon: 'battle',
      sold: false,
    };
  }

  // Slot 3: Equipped Spell Upgrade (fallback supply order)
  const unmaxed = getUnmaxedEquippedSpells(run);
  let slot3: ShopItem;
  if (unmaxed.length > 0) {
    const filtered =
      excludeIds && unmaxed.length > 1
        ? unmaxed.filter((id) => !excludeIds.has(id))
        : unmaxed;
    const spellId = pickRandom(filtered.length > 0 ? filtered : unmaxed);
    const currLv = getSpellLevel(run, spellId);
    const targetLevel = Math.min(3, currLv + 1) as SpellLevel;
    const def = getSpellDef(spellId);
    const spec = getSpellSpec(spellId, targetLevel);
    slot3 = {
      id: `shop_spell_${spellId}_${targetLevel}`,
      kind: 'spell_upgrade',
      spellId,
      targetLevel,
      price: SHOP_PRICES.spellUpgrade,
      title: `${def.name} Lv.${currLv} → Lv.${targetLevel}`,
      subtitle: spec.upgradeDiff,
      icon: def.icon,
      sold: false,
    };
  } else {
    slot3 = {
      id: 'shop_fullmax_supply_14',
      kind: 'bonus_troops',
      troopAmount: 14,
      price: SHOP_PRICES.fullMaxSupplyOrder,
      title: '强力征召密令',
      subtitle: '下场战斗主城开局额外 +14 兵力',
      icon: 'banner',
      sold: false,
    };
  }

  // Slot 4: Heal Heart Elixir
  const fullHearts = run.hearts >= run.maxHearts;
  const slot4: ShopItem = {
    id: 'shop_heal_heart',
    kind: 'heal_heart',
    healAmount: 1,
    price: SHOP_PRICES.healHeart,
    title: '生命灵药',
    subtitle: '回复 1 颗远征红心',
    icon: 'heart',
    sold: false,
    disabled: fullHearts,
    disabledReason: fullHearts ? '红心已满' : undefined,
  };

  return [slot1, slot2, slot3, slot4];
}

function createShopState(run: RunState, nodeId: string): PendingShopState {
  return {
    nodeId,
    items: createShopItems(run),
    rerollCost: SHOP_PRICES.initialReroll,
    rerollCount: 0,
  };
}

function buildEventChoice(choice: EventChoice, run: RunState): EventChoice {
  let disabled = false;
  let disabledReason: string | undefined;

  if (choice.requiresMinHearts !== undefined && run.hearts < choice.requiresMinHearts) {
    disabled = true;
    disabledReason = '至少需保留 1 颗红心';
  } else if (choice.requiresMinGold !== undefined && run.gold < choice.requiresMinGold) {
    disabled = true;
    disabledReason = `需 ${choice.requiresMinGold}G`;
  }

  return {
    ...choice,
    disabled,
    disabledReason,
  };
}

function createPendingEvent(
  run: RunState,
  nodeId: string
): { eventState: PendingEventState; usedEventIds: string[] } {
  let pool = ADVENTURE_EVENTS.filter((e) => !run.usedEventIds.includes(e.id));
  let nextUsed = [...run.usedEventIds];
  if (pool.length === 0) {
    pool = [...ADVENTURE_EVENTS];
    nextUsed = [];
  }
  const picked = pickRandom(pool);
  nextUsed.push(picked.id);

  return {
    eventState: {
      nodeId,
      eventId: picked.id,
      title: picked.title,
      icon: picked.icon,
      description: picked.description,
      choices: picked.choices.map((c) => buildEventChoice(c, run)),
    },
    usedEventIds: nextUsed,
  };
}

export function enterNode(run: RunState, nodeId: string, bypassReachability = false): RunState {
  if (!bypassReachability && run.phase !== 'map') return run;
  const reachable = getReachableNodeIds(run);
  if (!bypassReachability && !reachable.includes(nodeId)) return run;

  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === nodeId);
  if (!node) return run;

  node.visited = true;
  next.currentNodeId = node.id;
  next.pendingRewards = [];
  next.pendingShop = null;
  next.pendingEvent = null;
  next.lastBattleSummary = null;
  next.lastRewardNote = undefined;

  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    next.phase = 'battle';
  } else if (node.type === 'camp') {
    next.phase = 'camp';
  } else if (node.type === 'shop') {
    next.phase = 'shop';
    next.pendingShop = createShopState(next, node.id);
  } else if (node.type === 'event') {
    next.phase = 'event';
    const { eventState, usedEventIds } = createPendingEvent(next, node.id);
    next.pendingEvent = eventState;
    next.usedEventIds = usedEventIds;
  }

  saveActiveRun(next);
  return next;
}

export function getNodeEnemyBoost(run: RunState, node: ExpeditionNode) {
  const nodeType: 'battle' | 'elite' | 'boss' =
    node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'battle';
  return computeEnemyBoost(run.act, nodeType, run.elitesCleared, run.bossesCleared);
}

export function buildBattleConfig(run: RunState, node: ExpeditionNode): BattleConfig {
  const nodeType: BattleConfig['nodeType'] =
    node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'battle';
  const playerFaction: FactionId = run.faction ?? 'human';
  const defaultBossId: BossId | undefined =
    nodeType === 'boss'
      ? run.act === 1
        ? 'frost_queen'
        : run.act === 2
          ? 'void_lord'
          : 'obsidian_tyrant'
      : undefined;

  let enemyFactions: FactionId[] | undefined;
  if (nodeType !== 'boss') {
    const validStored = node.enemyFactions?.filter(
      (f) => isValidFactionId(f) && f !== playerFaction
    );
    if (validStored && validStored.length > 0) {
      enemyFactions = validStored;
    } else {
      // Deterministic fallback for pre-existing saved nodes so every non-boss stage still varies by node
      const mapBp = MAPS.find((m) => m.id === node.mapId) ?? MAPS[0];
      let seed = 0;
      for (let i = 0; i < node.id.length; i++) {
        seed = (seed * 31 + node.id.charCodeAt(i)) >>> 0;
      }
      enemyFactions = pickOpposingFactions(playerFaction, mapBp.enemies.length, seed);
    }
  }

  return {
    act: run.act,
    faction: playerFaction,
    mapId: node.mapId,
    mapVariant: node.mapVariant ? { ...node.mapVariant } : undefined,
    difficulty: run.difficulty,
    nodeType,
    depth: node.depth,
    enemyPersonalities: [...node.enemyPersonalities],
    enemyFactions,
    equippedSpells: [...run.equippedSpells],
    spellLevels: { ...run.spellLevels },
    bonusStartTroops: run.nextBattleBonusTroops,
    relicIds: [...run.relics],
    enemyBoost: computeEnemyBoost(run.act, nodeType, run.elitesCleared, run.bossesCleared),
    eliteAffixes: node.eliteAffixes ? [...node.eliteAffixes] : [],
    bossId: node.bossId ?? defaultBossId,
  };
}

function generateRewardOptions(run: RunState, nodeType: 'battle' | 'elite'): RewardOption[] {
  const options: RewardOption[] = [];
  const usedRelics = new Set<RelicId>();
  const unmaxed = getUnmaxedEquippedSpells(run);

  if (nodeType === 'elite') {
    // Slot 1: Guaranteed Rare (70%) or Legendary (30%) relic
    const rollLegend = Math.random() < 0.3;
    const r1 = pickUnownedRelic(
      run,
      rollLegend ? ['legendary', 'rare', 'common'] : ['rare', 'legendary', 'common'],
      usedRelics
    );
    if (r1) {
      usedRelics.add(r1);
      options.push(makeRelicReward(r1));
    } else {
      options.push({
        id: 'reward_elite_gold_95',
        kind: 'gold_cache',
        goldAmount: 95,
        title: '精英金库 +95 金币',
        subtitle: '全圣物已集齐！改为收缴大额精英战备金库。',
        badge: '全收集补偿',
        icon: 'gold',
      });
    }

    // Slot 2: Spell upgrade or second relic
    if (unmaxed.length > 0 && Math.random() < 0.55) {
      const spId = pickRandom(unmaxed);
      options.push(makeSpellUpgradeReward(spId, getSpellLevel(run, spId)));
    } else {
      const r2 = pickUnownedRelic(run, ['common', 'rare', 'legendary'], usedRelics);
      if (r2) {
        usedRelics.add(r2);
        options.push(makeRelicReward(r2));
      } else if (unmaxed.length > 0) {
        const spId = pickRandom(unmaxed);
        options.push(makeSpellUpgradeReward(spId, getSpellLevel(run, spId)));
      }
    }

    // Slot 3: High-value utility
    const eliteUtils: RewardOption[] = [
      {
        id: 'reward_elite_gold_70',
        kind: 'gold_cache',
        goldAmount: 70,
        title: '精英赏金袋 +70 金币',
        subtitle: '获得 70 金币。',
        badge: '精英军费',
        icon: 'gold',
      },
      {
        id: 'reward_elite_vanguard_12_25',
        kind: 'bonus_troops',
        troopAmount: 12,
        goldAmount: 25,
        title: '精锐先锋队',
        subtitle: '下场战斗主城开局 +12 兵，额外 +25 金币。',
        badge: '混合战备',
        icon: 'battle',
      },
    ];
    if (run.hearts < run.maxHearts) {
      eliteUtils.push({
        id: 'reward_elite_heal_1',
        kind: 'heal_heart',
        healAmount: 1,
        title: '圣殿军医包',
        subtitle: '回复 1 颗远征红心。',
        badge: '续航恢复',
        icon: 'heart',
      });
    }
    options.push(pickRandom(eliteUtils));
  } else {
    // Normal battle:
    // Slot 1: Relic (85% Common / 15% Rare)
    const rollRare = Math.random() < 0.15;
    const r1 = pickUnownedRelic(
      run,
      rollRare ? ['rare', 'common', 'legendary'] : ['common', 'rare', 'legendary'],
      usedRelics
    );
    if (r1) {
      usedRelics.add(r1);
      options.push(makeRelicReward(r1));
    }

    // Slot 2: Equipped spell upgrade (if unmaxed) OR second relic
    if (unmaxed.length > 0) {
      const spId = pickRandom(unmaxed);
      options.push(makeSpellUpgradeReward(spId, getSpellLevel(run, spId)));
    } else {
      const r2 = pickUnownedRelic(run, ['common', 'rare', 'legendary'], usedRelics);
      if (r2) {
        usedRelics.add(r2);
        options.push(makeRelicReward(r2));
      }
    }

    // Slot 3: Strategic supply OR 25% extra common relic
    if (Math.random() < 0.25) {
      const r3 = pickUnownedRelic(run, ['common', 'rare'], usedRelics);
      if (r3) {
        usedRelics.add(r3);
        options.push(makeRelicReward(r3));
      }
    }

    const goldAmt = randInt(35, 50);
    const utils: RewardOption[] = [
      {
        id: `reward_gold_${goldAmt}`,
        kind: 'gold_cache',
        goldAmount: goldAmt,
        title: `军需钱袋 +${goldAmt} 金币`,
        subtitle: `获得 ${goldAmt} 金币。`,
        badge: '军费扩充',
        icon: 'gold',
      },
      {
        id: 'reward_troops_9',
        kind: 'bonus_troops',
        troopAmount: 9,
        title: '前线增援令',
        subtitle: '下场战斗主城开局 +9 兵。',
        badge: '开局增兵',
        icon: 'battle',
      },
    ];
    if (run.hearts < run.maxHearts) {
      utils.push({
        id: 'reward_heal_1',
        kind: 'heal_heart',
        healAmount: 1,
        title: '战地包扎',
        subtitle: '回复 1 颗远征红心。',
        badge: '回复生机',
        icon: 'heart',
      });
    }

    for (const u of shuffle(utils)) {
      if (options.length >= 3) break;
      options.push(u);
    }
  }

  return options.slice(0, 3);
}

function generateBossRewardOptions(run: RunState): RewardOption[] {
  const options: RewardOption[] = [];
  const usedRelics = new Set<RelicId>();

  // Slot 1: Guaranteed Legendary relic (fallback Rare + 90G)
  const leg1 = pickUnownedRelic(run, ['legendary'], usedRelics);
  if (leg1) {
    usedRelics.add(leg1);
    options.push(makeRelicReward(leg1));
  } else {
    const fallback1 = pickUnownedRelic(run, ['rare', 'common'], usedRelics);
    if (fallback1) {
      usedRelics.add(fallback1);
      options.push(makeRelicReward(fallback1, 90));
    } else {
      options.push({
        id: 'boss_fallback_gold_160',
        kind: 'gold_cache',
        goldAmount: 160,
        title: '魔王宝库 +160 金币',
        subtitle: '全圣物已集齐！直接收缴巨额魔王宝库金币。',
        badge: '全收集补偿',
        icon: 'crown',
      });
    }
  }

  // Slot 2: 75% second Legendary relic / 25% Rare relic + 50G
  const trySecondLegend = Math.random() < 0.75;
  const r2 = trySecondLegend
    ? pickUnownedRelic(run, ['legendary', 'rare', 'common'], usedRelics)
    : pickUnownedRelic(run, ['rare', 'legendary', 'common'], usedRelics);
  if (r2) {
    usedRelics.add(r2);
    const isLeg = getRelicDef(r2).rarity === 'legendary';
    options.push(makeRelicReward(r2, isLeg ? 0 : 50));
  } else {
    options.push({
      id: 'boss_fallback_vanguard',
      kind: 'bonus_troops',
      troopAmount: 16,
      goldAmount: 80,
      title: '王牌军团令',
      subtitle: '下一幕首战主城开局 +16 兵，额外 +80 金币。',
      badge: '幕间军备',
      icon: 'banner',
    });
  }

  // Slot 3: Randomized Mystery Boss Cache (pick 1 of 4 high-variance caches!)
  const mysteryPool: RewardOption[] = [
    {
      id: 'boss_cache_double_relic',
      kind: 'boss_cache_double_relic',
      isMysteryCache: true,
      title: '双重遗物箱',
      subtitle: '随机开启 2 件未拥有的普通或稀有圣物。',
      badge: '魔王密藏',
      icon: 'chest',
    },
    {
      id: 'boss_cache_resonance',
      kind: 'boss_cache_resonance',
      isMysteryCache: true,
      title: '秘术共鸣石',
      subtitle: '当前装备的 2 个法术全部 +1 级。',
      badge: '魔王密藏',
      icon: 'arcane',
    },
    {
      id: 'boss_cache_treasury',
      kind: 'boss_cache_treasury',
      isMysteryCache: true,
      title: '暴君金库',
      subtitle: '随机获得 110 ~ 170 金币，下一幕首战开局 +10 兵。',
      badge: '魔王密藏',
      icon: 'chest',
    },
    {
      id: 'boss_cache_fate',
      kind: 'boss_cache_fate',
      isMysteryCache: true,
      title: '命运魔骰',
      subtitle: '随机获得 1 件稀有圣物及 1 项随机祝福。',
      badge: '魔王密藏',
      icon: 'dice',
    },
  ];
  options.push(pickRandom(mysteryPool));

  return options;
}

export function completeBattleVictory(run: RunState, battleStats: BattleStats): RunState {
  if (run.phase !== 'battle' || !run.currentNodeId) return run;
  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === next.currentNodeId);
  if (!node) return run;

  const nodeType: 'battle' | 'elite' | 'boss' =
    node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'battle';

  const baseGold = BATTLE_GOLD_REWARDS[nodeType];
  const isSpeedClear = battleStats.elapsed <= BATTLE_GOLD_REWARDS.speedBonusSeconds;
  const speedBonusGold = isSpeedClear ? BATTLE_GOLD_REWARDS.speedBonusGold : 0;

  let relicBonusGold = 0;
  let blitzNote: string | undefined;

  // C10: spoils_pouch (+20G on every victory)
  if (next.relics.includes('spoils_pouch')) {
    relicBonusGold += 20;
  }

  // L4: blitz_standard (90s speed clear -> +40G & heal 1 heart or +10 bonus troops if full)
  if (next.relics.includes('blitz_standard') && isSpeedClear) {
    relicBonusGold += 40;
    if (next.hearts < next.maxHearts) {
      next.hearts = Math.min(next.maxHearts, next.hearts + 1);
      blitzNote = '闪电战旗触发：90s速胜 +40G & 回复 1 心';
    } else {
      next.nextBattleBonusTroops += 10;
      blitzNote = '闪电战旗触发：90s速胜 +40G & 下战 +10 兵';
    }
  }

  const gainedGold = baseGold + speedBonusGold + relicBonusGold;
  next.gold += gainedGold;
  // Consume prior pre-battle troops AFTER blitz_standard check? No: prior bonus was already used in THIS battle.
  // So reset prior bonus before adding any newly earned blitz_standard troops!
  next.nextBattleBonusTroops =
    next.relics.includes('blitz_standard') && isSpeedClear && blitzNote?.includes('+10 兵') ? 10 : 0;

  next.stats.battlesWon += 1;
  if (nodeType === 'elite') {
    next.stats.elitesWon += 1;
    next.elitesCleared += 1;
  } else if (nodeType === 'boss') {
    next.stats.bossesWon += 1;
    next.bossesCleared += 1;
  }
  next.stats.totalGoldEarned += gainedGold;
  next.stats.totalRoadKills += battleStats.roadClashKills;
  next.stats.totalNodesCaptured += battleStats.nodesCaptured;
  next.stats.totalElapsed += battleStats.elapsed;

  node.visited = true;
  node.cleared = true;
  next.depth = Math.max(next.depth, node.depth);

  next.lastBattleSummary = {
    nodeId: node.id,
    act: next.act,
    depth: node.depth,
    nodeType,
    baseGold,
    speedBonusGold,
    relicBonusGold,
    blitzNote,
    elapsed: battleStats.elapsed,
    roadKills: battleStats.roadClashKills,
    nodesCaptured: battleStats.nodesCaptured,
  };

  if (node.depth >= EXPEDITION_MAX_DEPTH || node.type === 'boss') {
    if (next.act >= EXPEDITION_MAX_ACTS) {
      // Cleared Act 3 Boss -> Full 3-Act Victory!
      next.phase = 'summary';
      next.outcome = 'victory';
      next.pendingRewards = [];
      next.pendingShop = null;
      next.pendingEvent = null;
      clearActiveRun();
      return next;
    }

    // Cleared Act 1 or Act 2 Boss -> Boss Legendary Relic + Mystery Cache reward!
    next.pendingRewards = generateBossRewardOptions(next);
    next.phase = 'boss_reward';
    saveActiveRun(next);
    return next;
  }

  next.pendingRewards = generateRewardOptions(next, nodeType === 'elite' ? 'elite' : 'battle');
  next.phase = 'reward';
  saveActiveRun(next);
  return next;
}

export function handleBattleDefeat(run: RunState, battleStats: BattleStats): RunState {
  if (run.phase !== 'battle' || !run.currentNodeId) return run;
  const next = cloneRun(run);
  next.hearts = Math.max(0, next.hearts - 1);
  next.stats.retriesUsed += 1;
  next.stats.totalRoadKills += battleStats.roadClashKills;
  next.stats.totalNodesCaptured += battleStats.nodesCaptured;
  next.stats.totalElapsed += battleStats.elapsed;

  // CRITICAL: Do NOT increment elitesCleared/bossesCleared on defeat so retrying never escalates enemy stats!
  if (next.hearts <= 0) {
    next.phase = 'summary';
    next.outcome = 'defeat';
    next.pendingRewards = [];
    next.pendingShop = null;
    next.pendingEvent = null;
    clearActiveRun();
    return next;
  }

  next.phase = 'battle';
  saveActiveRun(next);
  return next;
}

export function claimReward(run: RunState, rewardId: string): RunState {
  if (run.phase !== 'reward' && run.phase !== 'boss_reward') return run;
  const option = run.pendingRewards.find((r) => r.id === rewardId);
  if (!option) return run;

  const isBossReward = run.phase === 'boss_reward';
  const next = cloneRun(run);
  let rewardNote: string | undefined;

  if (option.kind === 'relic' && option.relicId) {
    grantRelicToRun(next, option.relicId);
    rewardNote = `获得圣物【${getRelicDef(option.relicId).name}】`;
    if (option.goldAmount && option.goldAmount > 0) {
      next.gold += option.goldAmount;
      next.stats.totalGoldEarned += option.goldAmount;
      rewardNote += ` 与 +${option.goldAmount} 金币`;
    }
  } else if (option.kind === 'spell_upgrade' && option.spellId) {
    const currLv = getSpellLevel(next, option.spellId);
    const desired = option.targetLevel ?? Math.min(3, currLv + 1);
    const clamped = Math.max(currLv, Math.min(3, desired)) as SpellLevel;
    next.spellLevels[option.spellId] = clamped;
    rewardNote = `【${getSpellDef(option.spellId).name}】升阶至 Lv.${clamped}`;
  } else if (option.kind === 'boss_cache_double_relic') {
    const gainedNames: string[] = [];
    let fallbackGold = 0;
    for (let i = 0; i < 2; i++) {
      const picked = pickUnownedRelic(next, ['rare', 'common', 'legendary']);
      if (picked) {
        grantRelicToRun(next, picked);
        gainedNames.push(getRelicDef(picked).name);
      } else {
        fallbackGold += 75;
      }
    }
    if (fallbackGold > 0) {
      next.gold += fallbackGold;
      next.stats.totalGoldEarned += fallbackGold;
    }
    rewardNote =
      gainedNames.length > 0
        ? `双重遗物箱开出：${gainedNames.map((n) => `【${n}】`).join(' + ')}${fallbackGold > 0 ? ` + ${fallbackGold}G` : ''}`
        : `双重遗物箱折现 +${fallbackGold} 金币`;
  } else if (option.kind === 'boss_cache_resonance') {
    const upgraded: string[] = [];
    let overflowGold = 0;
    for (const spId of next.equippedSpells) {
      const curr = getSpellLevel(next, spId);
      if (curr < 3) {
        const nextLv = (curr + 1) as SpellLevel;
        next.spellLevels[spId] = nextLv;
        upgraded.push(`${getSpellDef(spId).name}→Lv.${nextLv}`);
      } else {
        overflowGold += 65;
      }
    }
    if (overflowGold > 0) {
      next.gold += overflowGold;
      next.stats.totalGoldEarned += overflowGold;
    }
    rewardNote = `秘术共鸣：${upgraded.length > 0 ? upgraded.join('、') : '双法术已满级'}${overflowGold > 0 ? ` · +${overflowGold}G` : ''}`;
  } else if (option.kind === 'boss_cache_treasury') {
    const g = randInt(110, 170);
    next.gold += g;
    next.stats.totalGoldEarned += g;
    next.nextBattleBonusTroops += 10;
    rewardNote = `暴君金库开启：获得 +${g} 金币 & 下战开局 +10 兵！`;
  } else if (option.kind === 'boss_cache_fate') {
    const notes: string[] = [];
    const r = pickUnownedRelic(next, ['rare', 'common', 'legendary']);
    if (r) {
      grantRelicToRun(next, r);
      notes.push(`获得【${getRelicDef(r).name}】`);
    } else {
      next.gold += 70;
      next.stats.totalGoldEarned += 70;
      notes.push('+70 金币');
    }
    const roll = randInt(0, 2);
    if (roll === 0) {
      next.maxHearts += 1;
      next.hearts = Math.min(next.maxHearts, next.hearts + 1);
      notes.push('命运祝福：最大红心上限 +1！');
    } else if (roll === 1) {
      next.gold += 80;
      next.stats.totalGoldEarned += 80;
      notes.push('命运祝福：额外 +80 金币！');
    } else {
      const unmaxed = getUnmaxedEquippedSpells(next);
      if (unmaxed.length > 0) {
        const sp = pickRandom(unmaxed);
        const nl = (getSpellLevel(next, sp) + 1) as SpellLevel;
        next.spellLevels[sp] = nl;
        notes.push(`命运祝福：【${getSpellDef(sp).name}】升至 Lv.${nl}！`);
      } else {
        next.gold += 80;
        next.stats.totalGoldEarned += 80;
        notes.push('命运祝福：法术全满折现 +80 金币！');
      }
    }
    rewardNote = `命运魔骰：${notes.join(' · ')}`;
  } else {
    if (option.goldAmount && option.goldAmount > 0) {
      next.gold += option.goldAmount;
      next.stats.totalGoldEarned += option.goldAmount;
    }
    if (option.healAmount && option.healAmount > 0) {
      next.hearts = Math.min(next.maxHearts, next.hearts + option.healAmount);
    }
    if (option.troopAmount && option.troopAmount > 0) {
      next.nextBattleBonusTroops += option.troopAmount;
    }
  }

  next.pendingRewards = [];

  if (isBossReward && next.act < EXPEDITION_MAX_ACTS) {
    // Advance to next Act and restore hearts to full!
    const nextAct = (next.act + 1) as ExpeditionAct;
    next.act = nextAct;
    next.depth = 0;
    next.currentNodeId = null;
    next.hearts = next.maxHearts;
    next.nodes = generateExpeditionGraph(next.difficulty, nextAct, next.faction ?? 'human');
    next.bossPreview = { ...ACT_META[nextAct].boss };
    next.lastRewardNote = `${rewardNote ? `${rewardNote} · ` : ''}已进入【${ACT_META[nextAct].name}】，远征之心已回满！`;
  } else {
    next.lastRewardNote = rewardNote;
  }

  next.phase = 'map';
  saveActiveRun(next);
  return next;
}

export function resolveCamp(
  run: RunState,
  action: 'rest' | 'refine' | 'full_prep',
  spellId?: SpellId
): RunState {
  if (run.phase !== 'camp' || !run.currentNodeId) return run;
  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === next.currentNodeId);
  if (!node) return run;

  if (action === 'rest') {
    next.hearts = Math.min(next.maxHearts, next.hearts + CAMP_CONFIG.healAmount);
  } else {
    const unmaxed = getUnmaxedEquippedSpells(next);
    if (action === 'refine' && unmaxed.length > 0) {
      const target =
        spellId && next.equippedSpells.includes(spellId) && getSpellLevel(next, spellId) < 3
          ? spellId
          : unmaxed[0];
      next.spellLevels[target] = Math.min(3, getSpellLevel(next, target) + 1) as SpellLevel;
    } else {
      next.nextBattleBonusTroops += CAMP_CONFIG.fullMaxBonusTroops;
      next.gold += CAMP_CONFIG.fullMaxBonusGold;
      next.stats.totalGoldEarned += CAMP_CONFIG.fullMaxBonusGold;
    }
  }

  node.visited = true;
  node.cleared = true;
  next.depth = Math.max(next.depth, node.depth);
  next.phase = 'map';
  saveActiveRun(next);
  return next;
}

export function buyShopItem(
  run: RunState,
  itemId: string
): { run: RunState; ok: boolean; msg?: string } {
  if (run.phase !== 'shop' || !run.pendingShop) {
    return { run, ok: false, msg: '当前不在商店阶段' };
  }
  const existingItem = run.pendingShop.items.find((i) => i.id === itemId);
  if (!existingItem) {
    return { run, ok: false, msg: '商品不存在' };
  }
  if (existingItem.sold) {
    return { run, ok: false, msg: '该商品已售出' };
  }
  if (existingItem.disabled) {
    return { run, ok: false, msg: existingItem.disabledReason ?? '当前不可购买' };
  }
  if (run.gold < existingItem.price) {
    return { run, ok: false, msg: `金币不足，需要 ${existingItem.price} 金币` };
  }

  const next = cloneRun(run);
  const item = next.pendingShop!.items.find((i) => i.id === itemId)!;

  next.gold -= item.price;
  if (item.kind === 'relic' && item.relicId) {
    grantRelicToRun(next, item.relicId);
  } else if (item.kind === 'spell_upgrade' && item.spellId) {
    const currLv = getSpellLevel(next, item.spellId);
    const target = item.targetLevel ?? Math.min(3, currLv + 1);
    next.spellLevels[item.spellId] = Math.max(currLv, Math.min(3, target)) as SpellLevel;
  } else if (item.kind === 'heal_heart') {
    next.hearts = Math.min(next.maxHearts, next.hearts + (item.healAmount ?? 1));
  } else if (item.kind === 'bonus_troops') {
    next.nextBattleBonusTroops += item.troopAmount ?? 10;
  }

  item.sold = true;

  for (const sItem of next.pendingShop!.items) {
    if (sItem.kind === 'heal_heart' && !sItem.sold && next.hearts >= next.maxHearts) {
      sItem.disabled = true;
      sItem.disabledReason = '红心已满';
    }
    if (sItem.kind === 'relic' && !sItem.sold && sItem.relicId && next.relics.includes(sItem.relicId)) {
      sItem.sold = true;
    }
  }

  saveActiveRun(next);
  return { run: next, ok: true, msg: `购买成功：${item.title}` };
}

export function rerollShop(run: RunState): { run: RunState; ok: boolean; msg?: string } {
  if (run.phase !== 'shop' || !run.pendingShop) {
    return { run, ok: false, msg: '当前不在商店阶段' };
  }
  const cost = run.pendingShop.rerollCost;
  if (run.gold < cost) {
    return { run, ok: false, msg: `金币不足，刷新需要 ${cost} 金币` };
  }

  const next = cloneRun(run);
  const excludeIds = new Set<string>();
  for (const it of next.pendingShop!.items) {
    if (it.relicId) excludeIds.add(it.relicId);
    if (it.spellId) excludeIds.add(it.spellId);
  }

  next.gold -= cost;
  next.pendingShop = {
    nodeId: next.pendingShop!.nodeId,
    items: createShopItems(next, excludeIds),
    rerollCount: next.pendingShop!.rerollCount + 1,
    rerollCost: cost + SHOP_PRICES.rerollStep,
  };

  saveActiveRun(next);
  return { run: next, ok: true, msg: '已刷新商队货架' };
}

export function leaveShop(run: RunState): RunState {
  if (run.phase !== 'shop' || !run.currentNodeId) return run;
  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === next.currentNodeId);
  if (!node) return run;

  node.visited = true;
  node.cleared = true;
  next.depth = Math.max(next.depth, node.depth);
  next.pendingShop = null;
  next.phase = 'map';
  saveActiveRun(next);
  return next;
}

function addEventGold(run: RunState, amount: number): void {
  if (amount <= 0) return;
  run.gold += amount;
  run.stats.totalGoldEarned += amount;
}

export function resolveEvent(run: RunState, choiceId: string): RunState {
  if (run.phase !== 'event' || !run.pendingEvent) return run;
  if (run.pendingEvent.resolvedText) return run;

  const choice = run.pendingEvent.choices.find((c) => c.id === choiceId);
  if (!choice || choice.disabled) return run;
  if (choice.requiresMinHearts !== undefined && run.hearts < choice.requiresMinHearts) return run;
  if (choice.requiresMinGold !== undefined && run.gold < choice.requiresMinGold) return run;

  const next = cloneRun(run);
  const ev = next.pendingEvent!;
  let resolvedText = '';

  switch (ev.eventId) {
    case 'blood_pact_altar': {
      if (choiceId === 'pact') {
        next.hearts = Math.max(1, next.hearts - 1);
        const preferLegend = Math.random() < 0.55;
        const pickedRelic = pickUnownedRelic(
          next,
          preferLegend ? ['legendary', 'rare', 'common'] : ['rare', 'legendary', 'common']
        );
        if (pickedRelic) {
          grantRelicToRun(next, pickedRelic);
          const def = getRelicDef(pickedRelic);
          resolvedText = `你献祭了 1 颗红心，祭坛赐予你${RELIC_RARITY_META[def.rarity].label}【${def.name}】：${def.desc}`;
        } else {
          addEventGold(next, 120);
          resolvedText = '你献祭了 1 颗红心；所有圣物已收集齐全，祭坛化作 +120 金币回应契约！';
        }
      } else {
        addEventGold(next, 25);
        resolvedText = '你向石碑致意后离开，在祭坛角落拾得 +25 金币。';
      }
      break;
    }

    case 'wandering_smith': {
      if (choiceId === 'forge_spell') {
        next.gold -= 45;
        const unmaxed = getUnmaxedEquippedSpells(next);
        if (unmaxed.length > 0) {
          const picked = pickRandom(unmaxed);
          const nextLv = (getSpellLevel(next, picked) + 1) as SpellLevel;
          next.spellLevels[picked] = nextLv;
          resolvedText = `花费 45 金币，工匠为【${getSpellDef(picked).name}】刻下新符文，升至 Lv.${nextLv}！`;
        } else {
          const r = pickUnownedRelic(next, ['common', 'rare']);
          if (r) {
            grantRelicToRun(next, r);
            resolvedText = `双法术已满级！工匠改赠你一件精工圣物【${getRelicDef(r).name}】！`;
          } else {
            next.nextBattleBonusTroops += 14;
            resolvedText = '双法术已满级，工匠改为精铸军备：下场开局 +14 兵！';
          }
        }
      } else {
        next.nextBattleBonusTroops += 8;
        resolvedText = '老工匠顺手磨利了先锋的刀剑：下场战斗主城开局 +8 兵！';
      }
      break;
    }

    case 'abandoned_wagon': {
      if (choiceId === 'safe') {
        addEventGold(next, 40);
        resolvedText = '你快速取走外层军饷钱袋并撤离，稳稳获得 +40 金币。';
      } else {
        if (Math.random() < 0.55) {
          addEventGold(next, 35);
          const r = pickUnownedRelic(next, ['common', 'rare']);
          if (r) {
            grantRelicToRun(next, r);
            resolvedText = `运气极佳！你撬开内层遗物箱且未惊动敌人，获得圣物【${getRelicDef(r).name}】与 +35 金币！`;
          } else {
            addEventGold(next, 55);
            resolvedText = '运气极佳！你撬开内层铁箱，额外收获 +90 金币！';
          }
        } else if (next.hearts > 1) {
          next.hearts -= 1;
          addEventGold(next, 35);
          resolvedText = '潜伏的游骑兵突然杀出！你负伤扣除 1 颗红心，但仍抢回 +35 金币。';
        } else {
          addEventGold(next, 35);
          resolvedText = '遭遇游骑兵伏击，惊险脱身并带走 +35 金币。';
        }
      }
      break;
    }

    case 'sanctum_spring': {
      if (choiceId === 'drink_heal') {
        if (next.hearts < next.maxHearts) {
          next.hearts += 1;
          resolvedText = `甘甜的泉水抚平了伤势，回复 1 颗红心，当前 ${next.hearts}/${next.maxHearts}。`;
        } else {
          next.nextBattleBonusTroops += 10;
          resolvedText = '你的红心已满，圣泉光辉化作士气鼓舞：下场战斗主城开局 +10 兵！';
        }
      } else {
        next.gold -= 35;
        const unmaxed = getUnmaxedEquippedSpells(next);
        if (unmaxed.length > 0) {
          const picked = pickRandom(unmaxed);
          const nextLv = (getSpellLevel(next, picked) + 1) as SpellLevel;
          next.spellLevels[picked] = nextLv;
          resolvedText = `花费 35 金币引动灵泉魔力，【${getSpellDef(picked).name}】提升至 Lv.${nextLv}！`;
        } else {
          next.nextBattleBonusTroops += 12;
          addEventGold(next, 15);
          resolvedText = '双法术已满级，圣泉转为祝福军阵：下场开局 +12 兵并返还 +15 金币！';
        }
      }
      break;
    }

    case 'goblin_gamble': {
      if (choiceId === 'bet') {
        next.gold -= 35;
        if (Math.random() < 0.5) {
          addEventGold(next, 50);
          const r = pickUnownedRelic(next, ['common', 'rare']);
          if (r) {
            grantRelicToRun(next, r);
            resolvedText = `双六大胜！赢得圣物【${getRelicDef(r).name}】与 +50 金币！`;
          } else {
            addEventGold(next, 45);
            resolvedText = '双六大胜！净赚 +95 金币！';
          }
        } else {
          next.nextBattleBonusTroops += 8;
          resolvedText = '骰运略差，失利 35 金币。哥布林按规矩拨给你一队雇佣兵：下场开局 +8 兵。';
        }
      } else {
        resolvedText = '你摇了摇头婉拒赌局，保存实力继续行军。';
      }
      break;
    }

    case 'scout_intel': {
      if (choiceId === 'reinforce') {
        next.nextBattleBonusTroops += 10;
        resolvedText = '依据斥候提供的路线，你收拢了一支散落游骑兵：下场战斗开局 +10 兵！';
      } else {
        addEventGold(next, 35);
        resolvedText = '你将冗余辎重转交沿途商队折现，获得 +35 金币。';
      }
      break;
    }

    default:
      return run;
  }

  ev.resolvedText = resolvedText;
  saveActiveRun(next);
  return next;
}

// ===================== Developer QA / Debug Helpers =====================

export function devSwitchAct(run: RunState, targetAct: ExpeditionAct): RunState {
  const next = cloneRun(run);
  next.act = targetAct;
  next.depth = 0;
  next.currentNodeId = null;
  next.phase = 'map';
  next.nodes = generateExpeditionGraph(next.difficulty, targetAct, next.faction ?? 'human');
  next.bossPreview = { ...ACT_META[targetAct].boss };
  next.pendingRewards = [];
  next.pendingShop = null;
  next.pendingEvent = null;
  next.lastBattleSummary = null;
  next.lastRewardNote = undefined;
  if (next.equippedSpells.length < 2) {
    const sigSpell = SIGNATURE_SPELL_BY_FACTION[next.faction ?? 'human'] ?? 'holy_shield';
    const fallback = next.starterSpellChoices[0] ?? 'meteor';
    next.equippedSpells = [sigSpell, fallback];
    next.spellLevels[sigSpell] = next.spellLevels[sigSpell] ?? 1;
    next.spellLevels[fallback] = next.spellLevels[fallback] ?? 1;
  }
  saveActiveRun(next);
  return next;
}

export function devJumpToNodeType(
  run: RunState,
  targetAct: ExpeditionAct,
  targetType: ExpeditionNodeType
): RunState {
  let working = run.act === targetAct ? cloneRun(run) : devSwitchAct(run, targetAct);
  if (working.equippedSpells.length < 2) {
    const sigSpell = SIGNATURE_SPELL_BY_FACTION[working.faction ?? 'human'] ?? 'holy_shield';
    const fallback = working.starterSpellChoices[0] ?? 'meteor';
    working.equippedSpells = [sigSpell, fallback];
    working.spellLevels[sigSpell] = working.spellLevels[sigSpell] ?? 1;
    working.spellLevels[fallback] = working.spellLevels[fallback] ?? 1;
  }
  const target =
    working.nodes.find((n) => n.type === targetType && !n.cleared) ??
    working.nodes.find((n) => n.type === targetType);
  if (!target) {
    working.phase = 'map';
    saveActiveRun(working);
    return working;
  }
  return enterNode(working, target.id, true);
}

export function devStartCustomBattle(
  run: RunState,
  mapId: string,
  affixes: EliteAffixId[]
): RunState {
  const customBossId: BossId | undefined =
    mapId === 'eternal_winter_keep'
      ? 'frost_queen'
      : mapId === 'rift_throne'
        ? 'void_lord'
        : mapId === 'obsidian_citadel'
          ? 'obsidian_tyrant'
          : undefined;
  const targetAct: ExpeditionAct =
    customBossId === 'frost_queen'
      ? 1
      : customBossId === 'void_lord'
        ? 2
        : customBossId === 'obsidian_tyrant'
          ? 3
          : run.act;
  const next = run.act === targetAct ? cloneRun(run) : devSwitchAct(run, targetAct);
  if (next.equippedSpells.length < 2) {
    const sigSpell = SIGNATURE_SPELL_BY_FACTION[next.faction ?? 'human'] ?? 'holy_shield';
    const fallback = next.starterSpellChoices[0] ?? 'meteor';
    next.equippedSpells = [sigSpell, fallback];
    next.spellLevels[sigSpell] = next.spellLevels[sigSpell] ?? 1;
    next.spellLevels[fallback] = next.spellLevels[fallback] ?? 1;
  }

  const bp = MAPS.find((m) => m.id === mapId) ?? MAPS[0];
  const nodeType: 'battle' | 'elite' | 'boss' = customBossId
    ? 'boss'
    : affixes.length > 0
      ? 'elite'
      : 'battle';
  const anchor =
    next.nodes.find((n) => n.type === nodeType) ??
    next.nodes.find((n) => n.depth === 1) ??
    next.nodes[0];

  anchor.type = nodeType;
  anchor.mapId = bp.id;
  anchor.mapVariant = createMapVariantConfig(bp.id, next.act, randInt(1, 9999), !customBossId);
  anchor.enemyPersonalities = bp.enemies.map((e) => e.personality);
  anchor.enemyFactions = customBossId
    ? undefined
    : pickOpposingFactions(next.faction ?? 'human', bp.enemies.length);
  anchor.eliteAffixes = [...affixes];
  anchor.bossId = customBossId;
  anchor.title = customBossId ? ACT_META[targetAct].boss.title : `[DEV] ${bp.name}`;
  anchor.subtitle = customBossId
    ? `开发者直达 · ${ACT_META[targetAct].boss.title}`
    : `开发者测试战 · ${bp.modeTag}`;
  anchor.visited = true;
  anchor.cleared = false;

  next.currentNodeId = anchor.id;
  next.phase = 'battle';
  next.pendingRewards = [];
  next.pendingShop = null;
  next.pendingEvent = null;
  saveActiveRun(next);
  return next;
}

export function devModifyRun(
  run: RunState,
  mutator: (draft: RunState) => void
): RunState {
  const next = cloneRun(run);
  mutator(next);
  saveActiveRun(next);
  return next;
}

export function devGrantRelic(run: RunState, relicId: RelicId): RunState {
  const next = cloneRun(run);
  grantRelicToRun(next, relicId);
  saveActiveRun(next);
  return next;
}

export function finishEvent(run: RunState): RunState {
  if (run.phase !== 'event' || !run.currentNodeId) return run;
  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === next.currentNodeId);
  if (!node) return run;

  node.visited = true;
  node.cleared = true;
  next.depth = Math.max(next.depth, node.depth);
  next.pendingEvent = null;
  next.phase = 'map';
  saveActiveRun(next);
  return next;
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

export const SAVE_SLOT_COUNT = 3 as const;
export type SaveSlotIndex = 0 | 1 | 2;

const SAVE_SLOT_KEYS: readonly [string, string, string] = [
  'mini_realm_wars_save_slot_0',
  'mini_realm_wars_save_slot_1',
  'mini_realm_wars_save_slot_2',
];
const PREFS_STORAGE_KEY = 'mini_realm_wars_prefs_v1';

let activeSaveSlot: SaveSlotIndex = 0;

export function getActiveSaveSlot(): SaveSlotIndex {
  return activeSaveSlot;
}

export function setActiveSaveSlot(slot: SaveSlotIndex): void {
  activeSaveSlot = slot;
}

export function loadDifficultyPref(): DifficultyId {
  const storage = getStorage();
  if (!storage) return 'standard';
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return 'standard';
    const parsed = JSON.parse(raw) as { difficulty?: unknown };
    if (typeof parsed.difficulty === 'string' && VALID_DIFFICULTIES.includes(parsed.difficulty as DifficultyId)) {
      return parsed.difficulty as DifficultyId;
    }
  } catch {
    // ignore
  }
  return 'standard';
}

export function saveDifficultyPref(diff: DifficultyId): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ difficulty: diff }));
  } catch {
    // ignore
  }
}

function getSlotKey(slot: SaveSlotIndex): string {
  return SAVE_SLOT_KEYS[slot];
}

function migrateLegacySingleSaveIfNeeded(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const legacyRaw = storage.getItem(ACTIVE_RUN_STORAGE_KEY);
    if (!legacyRaw) return;
    if (!storage.getItem(SAVE_SLOT_KEYS[0])) {
      storage.setItem(SAVE_SLOT_KEYS[0], legacyRaw);
    }
    storage.removeItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveActiveRun(run: RunState, slot: SaveSlotIndex = activeSaveSlot): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(getSlotKey(slot), JSON.stringify(run));
  } catch {
    // Ignore quota/storage errors safely
  }
}

export function clearSaveSlot(slot: SaveSlotIndex): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(getSlotKey(slot));
  } catch {
    // Ignore storage errors safely
  }
}

export function clearActiveRun(): void {
  clearSaveSlot(activeSaveSlot);
}

function isSpellLevel(v: unknown): v is SpellLevel {
  return v === 1 || v === 2 || v === 3;
}

function isNonNegFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidRewardOption(item: unknown): item is RewardOption {
  if (!isPlainObject(item)) return false;
  if (
    typeof item.id !== 'string' ||
    item.id.length === 0 ||
    typeof item.kind !== 'string' ||
    !VALID_REWARD_KINDS.includes(item.kind as RewardKind) ||
    typeof item.title !== 'string' ||
    typeof item.subtitle !== 'string' ||
    typeof item.badge !== 'string' ||
    typeof item.icon !== 'string'
  ) {
    return false;
  }
  if (item.goldAmount !== undefined && !isNonNegFinite(item.goldAmount)) return false;
  if (item.healAmount !== undefined && !isNonNegFinite(item.healAmount)) return false;
  if (item.troopAmount !== undefined && !isNonNegFinite(item.troopAmount)) return false;

  if (item.kind === 'relic' && (typeof item.relicId !== 'string' || item.relicId.length === 0)) {
    return false;
  }
  if (item.kind === 'spell_upgrade') {
    if (!isValidSpellId(item.spellId)) return false;
    if (item.targetLevel !== undefined && !isSpellLevel(item.targetLevel)) return false;
  }
  if (item.kind === 'gold_cache' && !isNonNegFinite(item.goldAmount)) return false;
  if (item.kind === 'heal_heart' && !isNonNegFinite(item.healAmount)) return false;
  if (item.kind === 'bonus_troops' && !isNonNegFinite(item.troopAmount)) return false;
  return true;
}

function isValidShopItem(it: unknown): it is ShopItem {
  if (!isPlainObject(it)) return false;
  if (
    typeof it.id !== 'string' ||
    it.id.length === 0 ||
    typeof it.kind !== 'string' ||
    !VALID_SHOP_ITEM_KINDS.includes(it.kind as ShopItemKind) ||
    !isNonNegFinite(it.price) ||
    typeof it.sold !== 'boolean' ||
    typeof it.title !== 'string' ||
    typeof it.subtitle !== 'string' ||
    typeof it.icon !== 'string'
  ) {
    return false;
  }
  if (it.healAmount !== undefined && !isNonNegFinite(it.healAmount)) return false;
  if (it.troopAmount !== undefined && !isNonNegFinite(it.troopAmount)) return false;
  if (it.kind === 'relic' && (typeof it.relicId !== 'string' || it.relicId.length === 0)) {
    return false;
  }
  if (it.kind === 'spell_upgrade') {
    if (!isValidSpellId(it.spellId)) return false;
    if (it.targetLevel !== undefined && !isSpellLevel(it.targetLevel)) return false;
  }
  return true;
}

function isValidPendingShop(shop: unknown, nodeIds: Set<string>): shop is PendingShopState {
  if (!isPlainObject(shop)) return false;
  if (
    typeof shop.nodeId !== 'string' ||
    !nodeIds.has(shop.nodeId) ||
    !isNonNegFinite(shop.rerollCost) ||
    !isNonNegFinite(shop.rerollCount) ||
    !Array.isArray(shop.items) ||
    !shop.items.every(isValidShopItem)
  ) {
    return false;
  }
  return true;
}

function isValidEventChoice(c: unknown): c is EventChoice {
  if (!isPlainObject(c)) return false;
  if (
    typeof c.id !== 'string' ||
    c.id.length === 0 ||
    typeof c.label !== 'string' ||
    (c.desc !== undefined && typeof c.desc !== 'string')
  ) {
    return false;
  }
  return true;
}

function isValidPendingEvent(ev: unknown, nodeIds: Set<string>): ev is PendingEventState {
  if (!isPlainObject(ev)) return false;
  if (
    typeof ev.nodeId !== 'string' ||
    !nodeIds.has(ev.nodeId) ||
    typeof ev.eventId !== 'string' ||
    ev.eventId.length === 0 ||
    typeof ev.title !== 'string' ||
    typeof ev.description !== 'string' ||
    !Array.isArray(ev.choices) ||
    !ev.choices.every(isValidEventChoice)
  ) {
    return false;
  }
  return true;
}

function isValidNode(n: unknown): n is ExpeditionNode {
  if (!n || typeof n !== 'object') return false;
  const obj = n as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    (obj.act === 1 || obj.act === 2 || obj.act === 3) &&
    typeof obj.depth === 'number' &&
    Number.isInteger(obj.depth) &&
    obj.depth >= 1 &&
    obj.depth <= EXPEDITION_MAX_DEPTH &&
    typeof obj.lane === 'number' &&
    Number.isInteger(obj.lane) &&
    obj.lane >= 0 &&
    typeof obj.type === 'string' &&
    VALID_NODE_TYPES.includes(obj.type as ExpeditionNodeType) &&
    typeof obj.mapId === 'string' &&
    Array.isArray(obj.enemyPersonalities) &&
    (obj.enemyFactions === undefined ||
      (Array.isArray(obj.enemyFactions) && obj.enemyFactions.every(isValidFactionId))) &&
    (obj.eliteAffixes === undefined ||
      (Array.isArray(obj.eliteAffixes) && obj.eliteAffixes.every(isValidEliteAffixId))) &&
    typeof obj.title === 'string' &&
    typeof obj.subtitle === 'string' &&
    Array.isArray(obj.nextIds) &&
    typeof obj.visited === 'boolean' &&
    typeof obj.cleared === 'boolean'
  );
}

export function loadSaveSlot(slot: SaveSlotIndex): RunState | null {
  migrateLegacySingleSaveIfNeeded();
  const storage = getStorage();
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(getSlotKey(slot));
  } catch {
    return null;
  }
  if (!raw) return null;

  const parsed = parseAndValidateRun(raw);
  if (!parsed) {
    clearSaveSlot(slot);
    return null;
  }
  return parsed;
}

export function loadAllSaveSlots(): [RunState | null, RunState | null, RunState | null] {
  return [loadSaveSlot(0), loadSaveSlot(1), loadSaveSlot(2)];
}

export function loadActiveRun(): RunState | null {
  return loadSaveSlot(activeSaveSlot);
}

const LEGACY_DATA_ICON_MAP: Record<string, string> = {
  '\u{1F4B0}': 'gold',
  '\u2665': 'heart',
  '\u2764': 'heart',
  '\u{1F496}': 'heart',
  '\u{1FA78}': 'blood_drop',
  '\u2692': 'anvil',
  '\u{1F6D2}': 'wagon',
  '\u26F2': 'fountain',
  '\u{1F3B2}': 'dice',
  '\u{1F4EF}': 'horn',
  '\u{1F451}': 'crown',
  '\u{1F48E}': 'chest',
  '\u{1F3FA}': 'relic_pouch',
  '\u{1F6A9}': 'banner',
  '\u2691': 'banner',
  '\u2694': 'battle',
  '\u{1F381}': 'chest',
  '\u{1F52E}': 'arcane',
  '\u{1F6E1}': 'shield',
  '\u{1F525}': 'flame',
  '\u26A1': 'lightning',
  '\u2728': 'arcane',
  '\u2726': 'arcane',
};

function normalizeLegacyStoredIcon(
  icon: unknown,
  contextId?: string,
  spellId?: SpellId
): string {
  if (
    contextId === 'boss_cache_resonance' &&
    (icon === '\u{1F52E}' || icon === 'shadow' || icon === 'shadow_mage')
  ) {
    return 'arcane';
  }
  if (spellId && isValidSpellId(spellId)) {
    return getSpellIconUrl(spellId);
  }
  if (typeof icon !== 'string') return 'arcane';
  const cleaned = icon.replace(/\uFE0F/g, '').trim();
  if (!cleaned) return 'arcane';
  if (LEGACY_DATA_ICON_MAP[cleaned]) return LEGACY_DATA_ICON_MAP[cleaned];
  if (/^[\u2000-\u3300\uD83C-\uDBFF]/u.test(cleaned)) {
    return 'arcane';
  }
  return cleaned;
}

function sanitizeLegacyRunData(run: RunState): RunState {
  for (const node of run.nodes) {
    node.subtitle = node.subtitle.replace(/[\u{1F6E1}\u{1F3F9}\u{1FA93}\u{1F480}\u2694]\uFE0F?/gu, '');
  }

  if (Array.isArray(run.pendingRewards)) {
    for (const r of run.pendingRewards) {
      if (!r || typeof r !== 'object') continue;
      if (typeof r.title === 'string') {
        r.title = r.title.replace(/^((\u{1F3B2}|\u26A1|\u2665|\u2764)\uFE0F?\s*)+/u, '');
      }
      r.icon = normalizeLegacyStoredIcon(
        r.icon,
        r.id,
        r.kind === 'spell_upgrade' ? r.spellId : undefined
      );
    }
  }

  if (run.pendingShop && Array.isArray(run.pendingShop.items)) {
    for (const item of run.pendingShop.items) {
      if (!item || typeof item !== 'object') continue;
      item.icon = normalizeLegacyStoredIcon(
        item.icon,
        item.id,
        item.kind === 'spell_upgrade' ? item.spellId : undefined
      );
    }
  }

  if (run.pendingEvent && typeof run.pendingEvent === 'object') {
    run.pendingEvent.icon = normalizeLegacyStoredIcon(
      run.pendingEvent.icon,
      run.pendingEvent.eventId
    );
    if (typeof run.pendingEvent.resolvedText === 'string') {
      run.pendingEvent.resolvedText = run.pendingEvent.resolvedText.replace(
        /(\u2665|\u2764)\uFE0F?\s*/gu,
        ''
      );
    }
  }

  if (typeof run.lastRewardNote === 'string') {
    run.lastRewardNote = run.lastRewardNote
      .replace(/^((\u{1F3B2}|\u26A1|\u2665|\u2764)\uFE0F?\s*)+/u, '')
      .replace(/（((\u2665|\u2764)\uFE0F?\s*)+/gu, '（');
  }

  if (run.lastBattleSummary && typeof run.lastBattleSummary.blitzNote === 'string') {
    run.lastBattleSummary.blitzNote = run.lastBattleSummary.blitzNote.replace(
      /^((\u{1F3B2}|\u26A1|\u2665|\u2764)\uFE0F?\s*)+/u,
      ''
    );
  }

  return run;
}

function parseAndValidateRun(raw: string): RunState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const obj = parsed as Record<string, unknown>;

    // Strictly require version 2 (cleanly discards legacy Phase 2A v1 saves)
    if (obj.version !== 2 || typeof obj.runId !== 'string' || obj.runId.length === 0) {
      return null;
    }

    // Backwards-compatible default for Phase 2B/2C saves before multi-faction Phase 3
    if (obj.faction === undefined) {
      obj.faction = 'human';
    } else if (!isValidFactionId(obj.faction)) {
      return null;
    }

    if (obj.act !== 1 && obj.act !== 2 && obj.act !== 3) {
      return null;
    }
    if (obj.maxActs !== EXPEDITION_MAX_ACTS) {
      return null;
    }

    if (typeof obj.difficulty !== 'string' || !VALID_DIFFICULTIES.includes(obj.difficulty as DifficultyId)) {
      return null;
    }

    if (
      typeof obj.hearts !== 'number' ||
      !Number.isFinite(obj.hearts) ||
      obj.hearts <= 0 ||
      typeof obj.maxHearts !== 'number' ||
      !Number.isFinite(obj.maxHearts) ||
      obj.maxHearts < 1 ||
      obj.hearts > obj.maxHearts
    ) {
      return null;
    }

    if (!isNonNegFinite(obj.gold) || !isNonNegFinite(obj.elitesCleared) || !isNonNegFinite(obj.bossesCleared)) {
      return null;
    }

    if (
      typeof obj.depth !== 'number' ||
      !Number.isFinite(obj.depth) ||
      obj.depth < 0 ||
      obj.depth > EXPEDITION_MAX_DEPTH
    ) {
      return null;
    }

    if (!isNonNegFinite(obj.nextBattleBonusTroops)) {
      return null;
    }

    if (!Array.isArray(obj.nodes) || obj.nodes.length === 0 || !obj.nodes.every(isValidNode)) {
      return null;
    }

    const hasTopBoss = (obj.nodes as ExpeditionNode[]).some(
      (n) => n.depth === EXPEDITION_MAX_DEPTH && n.type === 'boss'
    );
    if (!hasTopBoss) {
      return null;
    }

    if (!Array.isArray(obj.equippedSpells) || obj.equippedSpells.length < 1 || obj.equippedSpells.length > 2) {
      return null;
    }
    if (!obj.equippedSpells.every(isValidSpellId)) {
      return null;
    }

    if (!Array.isArray(obj.starterSpellChoices) || !obj.starterSpellChoices.every(isValidSpellId)) {
      return null;
    }

    if (!obj.spellLevels || typeof obj.spellLevels !== 'object') {
      return null;
    }
    const sl = obj.spellLevels as Record<string, unknown>;
    for (const spId of obj.equippedSpells as SpellId[]) {
      if (!isSpellLevel(sl[spId])) {
        return null;
      }
    }

    if (!Array.isArray(obj.relics) || !obj.relics.every(isValidRelicId)) {
      return null;
    }
    if (!Array.isArray(obj.usedEventIds)) {
      return null;
    }

    if (typeof obj.phase !== 'string' || !VALID_ACTIVE_PHASES.includes(obj.phase as RunPhase)) {
      return null;
    }

    if (obj.phase !== 'starter_spell' && (obj.equippedSpells as SpellId[]).length !== 2) {
      return null;
    }

    if (!obj.stats || typeof obj.stats !== 'object') {
      return null;
    }
    const st = obj.stats as Record<string, unknown>;
    if (
      !isNonNegFinite(st.battlesWon) ||
      !isNonNegFinite(st.elitesWon) ||
      !isNonNegFinite(st.bossesWon) ||
      !isNonNegFinite(st.relicsCollected) ||
      !isNonNegFinite(st.retriesUsed) ||
      !isNonNegFinite(st.totalGoldEarned) ||
      !isNonNegFinite(st.totalRoadKills) ||
      !isNonNegFinite(st.totalNodesCaptured) ||
      !isNonNegFinite(st.totalElapsed)
    ) {
      return null;
    }

    if (!obj.bossPreview || typeof obj.bossPreview !== 'object') {
      return null;
    }

    const nodeIds = new Set((obj.nodes as ExpeditionNode[]).map((n) => n.id));
    if (obj.currentNodeId !== null && (typeof obj.currentNodeId !== 'string' || !nodeIds.has(obj.currentNodeId))) {
      return null;
    }

    if (obj.phase === 'battle' || obj.phase === 'camp') {
      if (typeof obj.currentNodeId !== 'string' || !nodeIds.has(obj.currentNodeId)) {
        return null;
      }
    }

    if (obj.phase === 'reward' || obj.phase === 'boss_reward') {
      if (
        !Array.isArray(obj.pendingRewards) ||
        obj.pendingRewards.length === 0 ||
        !obj.pendingRewards.every(isValidRewardOption)
      ) {
        return null;
      }
    } else if (
      obj.pendingRewards !== undefined &&
      (!Array.isArray(obj.pendingRewards) || !obj.pendingRewards.every(isValidRewardOption))
    ) {
      return null;
    }

    if (obj.phase === 'shop') {
      if (!isValidPendingShop(obj.pendingShop, nodeIds)) {
        return null;
      }
    } else if (
      obj.pendingShop !== null &&
      obj.pendingShop !== undefined &&
      !isValidPendingShop(obj.pendingShop, nodeIds)
    ) {
      return null;
    }

    if (obj.phase === 'event') {
      if (!isValidPendingEvent(obj.pendingEvent, nodeIds)) {
        return null;
      }
    } else if (
      obj.pendingEvent !== null &&
      obj.pendingEvent !== undefined &&
      !isValidPendingEvent(obj.pendingEvent, nodeIds)
    ) {
      return null;
    }

    return sanitizeLegacyRunData(parsed as RunState);
  } catch {
    return null;
  }
}
