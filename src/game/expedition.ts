import { MAPS } from './maps';
import {
  ADVENTURE_EVENTS,
  BATTLE_GOLD_REWARDS,
  BOSS_PREVIEW_INFO,
  CAMP_CONFIG,
  EXPEDITION_MAX_DEPTH,
  RUN_DEFAULTS,
  SHOP_PRICES,
  SPELL_LEVEL_CONFIG,
} from './runData';
import {
  BattleConfig,
  EventChoice,
  ExpeditionNode,
  ExpeditionNodeType,
  PendingEventState,
  PendingShopState,
  RewardOption,
  RunPhase,
  RunState,
  ShopItem,
  SpellLevel,
} from './runTypes';
import { AiPersonality, BattleStats, DifficultyId, SpellId } from './types';

export const ACTIVE_RUN_STORAGE_KEY = 'mini_realm_wars_active_run_v1';

const SPELL_IDS: readonly SpellId[] = ['holy_shield', 'meteor', 'frost_nova'];
const SPELL_META: Record<SpellId, { name: string; icon: string }> = {
  holy_shield: { name: '圣光壁垒', icon: '🛡' },
  meteor: { name: '烈焰陨石', icon: '☄' },
  frost_nova: { name: '极寒冰封', icon: '❄' },
};

const PERSONALITY_ROTATION: readonly AiPersonality[] = ['expander', 'raider', 'turtle'];
const PERSONALITY_LABEL: Record<AiPersonality, string> = {
  expander: '扩张型 AI',
  raider: '突袭型 AI',
  turtle: '固守型 AI',
};

const VALID_DIFFICULTIES: readonly DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
const VALID_ACTIVE_PHASES: readonly RunPhase[] = ['map', 'battle', 'reward', 'camp', 'shop', 'event'];
const VALID_NODE_TYPES: readonly ExpeditionNodeType[] = ['battle', 'elite', 'event', 'camp', 'shop', 'boss'];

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
      enemyPersonalities: [...n.enemyPersonalities],
      nextIds: [...n.nextIds],
    })),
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
    // Act 1 mini-climax: guaranteed elite + safe battle branch
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', 'battle'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'battle' : 'event');
    }
    return shuffle(types);
  }
  if (depth === 5) {
    // First supply hub: guaranteed camp + goblin shop
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['camp', 'shop'];
    if (count === 3) {
      types.push(Math.random() < 0.65 ? 'event' : 'camp');
    }
    return shuffle(types);
  }
  if (depth === 6 || depth === 7) {
    // Mid-expedition push: battles, events, and occasional elite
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
    // Second supply checkpoint before late-game gauntlet
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['camp', 'shop'];
    if (count === 3) {
      types.push(Math.random() < 0.6 ? 'event' : 'camp');
    }
    return shuffle(types);
  }
  if (depth === 9) {
    // Late-game high-intensity zone: guaranteed elite
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', 'battle'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'event' : 'battle');
    }
    return shuffle(types);
  }
  if (depth === 10) {
    // Pre-finale gauntlet
    const count = randInt(2, 3);
    const types: ExpeditionNodeType[] = ['elite', Math.random() < 0.55 ? 'battle' : 'event'];
    if (count === 3) {
      types.push(Math.random() < 0.5 ? 'battle' : 'event');
    }
    return shuffle(types);
  }
  if (depth === EXPEDITION_MAX_DEPTH - 1) {
    // Final preparation before Boss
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
  // Defensive monotonic fallback for any unexpected (n, m)
  const edges: number[][] = [];
  let cursor = 0;
  for (let u = 0; u < n; u++) {
    const nextCursor = Math.min(m - 1, Math.floor(((u + 1) * m) / n));
    const targets: number[] = [];
    for (let v = cursor; v <= Math.max(cursor, nextCursor - (u < n - 1 ? 0 : 0)); v++) {
      targets.push(v);
    }
    if (targets.length === 0) targets.push(cursor);
    edges.push(targets);
    cursor = targets[targets.length - 1];
  }
  return edges;
}

export function generateExpeditionGraph(difficulty: DifficultyId): ExpeditionNode[] {
  const diffOffset = Math.max(0, VALID_DIFFICULTIES.indexOf(difficulty));
  const earlyBattleMaps = ['emerald_valley', 'twin_bridges'];
  const midBattleRotation = shuffle(['emerald_valley', 'twin_bridges', 'three_crowns']);
  const eliteRotation = shuffle(['twin_bridges', 'three_crowns', 'emerald_valley']);

  let midBattleCursor = 0;
  let eliteCursor = 0;
  let personalityCursor = diffOffset;

  const layers: ExpeditionNode[][] = [];

  for (let depth = 1; depth <= EXPEDITION_MAX_DEPTH; depth++) {
    const types = chooseLayerTypes(depth);
    const depth1Maps = shuffle(earlyBattleMaps);
    const layerNodes: ExpeditionNode[] = [];

    for (let lane = 0; lane < types.length; lane++) {
      const type = types[lane];
      const id = `d${depth}_l${lane}`;
      let mapId = '';
      let enemyPersonalities: AiPersonality[] = [];
      let title = '';
      let subtitle = '';

      if (type === 'battle' || type === 'elite' || type === 'boss') {
        if (type === 'boss') {
          mapId = 'three_crowns';
        } else if (type === 'elite') {
          mapId = eliteRotation[eliteCursor % eliteRotation.length];
          eliteCursor++;
        } else if (depth === 1) {
          mapId = depth1Maps[lane % depth1Maps.length];
        } else if (depth <= 3) {
          mapId = earlyBattleMaps[(depth + lane + diffOffset) % earlyBattleMaps.length];
        } else {
          mapId = midBattleRotation[midBattleCursor % midBattleRotation.length];
          midBattleCursor++;
        }

        const mapBp = MAPS.find((m) => m.id === mapId) ?? MAPS[0];
        mapId = mapBp.id;

        if (type === 'boss') {
          enemyPersonalities = mapBp.enemies.length === 2 ? ['raider', 'turtle'] : ['raider'];
          title = '终局守关战';
          subtitle = '三王逐鹿 · 黑曜暴君（2C 预览）';
        } else {
          enemyPersonalities = buildEnemyPersonalities(mapBp.enemies.length, personalityCursor);
          personalityCursor++;
          const aiDesc = enemyPersonalities.map((p) => PERSONALITY_LABEL[p]).join(' / ');
          if (type === 'elite') {
            title = `精英 · ${mapBp.name}`;
            subtitle = `${mapBp.modeTag} · ${aiDesc} · 赏金 ${BATTLE_GOLD_REWARDS.elite}G`;
          } else {
            title = mapBp.name;
            subtitle = `${mapBp.modeTag} · ${aiDesc}`;
          }
        }
      } else if (type === 'camp') {
        title = '行军营地';
        subtitle = '休整回复红心 · 精炼升级法术';
      } else if (type === 'shop') {
        title = '哥布林商队';
        subtitle = '法术升级 · 生命灵药 · 援军密令';
      } else {
        title = '未知奇遇';
        subtitle = '随机事件 · 抉择与机缘';
      }

      layerNodes.push({
        id,
        depth,
        lane,
        type,
        mapId,
        enemyPersonalities,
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

export function startNewRun(difficulty: DifficultyId): RunState {
  const run: RunState = {
    version: 1,
    runId: `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    difficulty,
    hearts: RUN_DEFAULTS.initialHearts,
    maxHearts: RUN_DEFAULTS.maxHearts,
    gold: RUN_DEFAULTS.initialGold,
    depth: 0,
    currentNodeId: null,
    phase: 'map',
    nodes: generateExpeditionGraph(difficulty),
    spellLevels: {
      holy_shield: 1,
      meteor: 1,
      frost_nova: 1,
    },
    relics: [],
    nextBattleBonusTroops: 0,
    usedEventIds: [],
    bossPreview: { ...BOSS_PREVIEW_INFO },
    pendingRewards: [],
    pendingShop: null,
    pendingEvent: null,
    lastBattleSummary: null,
    stats: {
      battlesWon: 0,
      elitesWon: 0,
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

export function getReachableNodeIds(run: RunState): string[] {
  if (run.phase === 'summary') return [];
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

function getUnmaxedSpells(spellLevels: Record<SpellId, SpellLevel>): SpellId[] {
  return SPELL_IDS.filter((id) => spellLevels[id] < 3);
}

function createShopItems(run: RunState, excludeSpellId?: SpellId): ShopItem[] {
  const unmaxed = getUnmaxedSpells(run.spellLevels);
  let slot1: ShopItem;

  if (unmaxed.length > 0) {
    const candidates =
      excludeSpellId && unmaxed.length > 1
        ? unmaxed.filter((id) => id !== excludeSpellId)
        : unmaxed;
    const spellId = pickRandom(candidates);
    const currLv = run.spellLevels[spellId];
    const targetLevel = Math.min(3, currLv + 1) as SpellLevel;
    const spec = SPELL_LEVEL_CONFIG[spellId][targetLevel];
    const meta = SPELL_META[spellId];
    slot1 = {
      id: `shop_spell_${spellId}_${targetLevel}`,
      kind: 'spell_upgrade',
      spellId,
      targetLevel,
      price: SHOP_PRICES.spellUpgrade,
      title: `${meta.name} Lv.${currLv} → Lv.${targetLevel}`,
      subtitle: spec.upgradeDiff,
      icon: meta.icon,
      sold: false,
    };
  } else {
    slot1 = {
      id: 'shop_fullmax_supply_14',
      kind: 'bonus_troops',
      troopAmount: 14,
      price: SHOP_PRICES.fullMaxSupplyOrder,
      title: '强力征召密令（全满级特供）',
      subtitle: '下场战斗主城开局额外 +14 兵力',
      icon: '🚩',
      sold: false,
    };
  }

  const fullHearts = run.hearts >= run.maxHearts;
  const slot2: ShopItem = {
    id: 'shop_heal_heart',
    kind: 'heal_heart',
    healAmount: 1,
    price: SHOP_PRICES.healHeart,
    title: '生命灵药',
    subtitle: '回复 1 颗远征红心（不超过上限 3 颗）',
    icon: '❤',
    sold: false,
    disabled: fullHearts,
    disabledReason: fullHearts ? '红心已满' : undefined,
  };

  const slot3: ShopItem = {
    id: 'shop_bonus_troops_10',
    kind: 'bonus_troops',
    troopAmount: 10,
    price: SHOP_PRICES.bonusTroops,
    title: '前线援军令',
    subtitle: '下场战斗主城开局额外 +10 兵力',
    icon: '⚔',
    sold: false,
  };

  const slot4: ShopItem = {
    id: 'shop_relic_preview',
    kind: 'relic_preview',
    price: 0,
    title: '稀有圣物槽位（Phase 2B 预告）',
    subtitle: '将在 Phase 2B 实装 16 件远征圣物，敬请期待',
    icon: '🏺',
    sold: false,
    disabled: true,
    disabledReason: 'Phase 2B 解锁',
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
    disabledReason = `金币不足（需 ${choice.requiresMinGold}G）`;
  }

  return {
    ...choice,
    disabled,
    disabledReason,
  };
}

function createPendingEvent(run: RunState, nodeId: string): { eventState: PendingEventState; usedEventIds: string[] } {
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

export function enterNode(run: RunState, nodeId: string): RunState {
  if (run.phase !== 'map') return run;
  const reachable = getReachableNodeIds(run);
  if (!reachable.includes(nodeId)) return run;

  const next = cloneRun(run);
  const node = next.nodes.find((n) => n.id === nodeId);
  if (!node) return run;

  node.visited = true;
  next.currentNodeId = node.id;
  next.pendingRewards = [];
  next.pendingShop = null;
  next.pendingEvent = null;
  next.lastBattleSummary = null;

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

export function buildBattleConfig(run: RunState, node: ExpeditionNode): BattleConfig {
  const nodeType: BattleConfig['nodeType'] =
    node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'battle';
  return {
    mapId: node.mapId,
    difficulty: run.difficulty,
    nodeType,
    depth: node.depth,
    enemyPersonalities: [...node.enemyPersonalities],
    spellLevels: { ...run.spellLevels },
    bonusStartTroops: run.nextBattleBonusTroops,
    relicIds: [...run.relics],
    eliteAffixes: [],
  };
}

function makeSpellUpgradeReward(spellId: SpellId, currLv: SpellLevel): RewardOption {
  const targetLevel = Math.min(3, currLv + 1) as SpellLevel;
  const spec = SPELL_LEVEL_CONFIG[spellId][targetLevel];
  const meta = SPELL_META[spellId];
  return {
    id: `reward_spell_${spellId}_${targetLevel}`,
    kind: 'spell_upgrade',
    spellId,
    targetLevel,
    title: `${meta.name} Lv.${currLv} → Lv.${targetLevel}`,
    subtitle: spec.upgradeDiff,
    badge: `法术升阶 Lv.${targetLevel}`,
    icon: meta.icon,
  };
}

function generateRewardOptions(run: RunState, nodeType: 'battle' | 'elite' | 'boss'): RewardOption[] {
  const unmaxed = getUnmaxedSpells(run.spellLevels);

  // Full-Lv.3 fallback: 3 non-empty fallback options
  if (unmaxed.length === 0) {
    const cacheGold = nodeType === 'elite' ? 75 : 55;
    const slot1: RewardOption = {
      id: `reward_fullmax_gold_${cacheGold}`,
      kind: 'gold_cache',
      goldAmount: cacheGold,
      title: `战利品金库 +${cacheGold} 金币`,
      subtitle: '全法术已满级，收缴敌军战备金库充实军费。',
      badge: '满级金币补给',
      icon: '💰',
    };

    const slot2: RewardOption =
      run.hearts < run.maxHearts
        ? {
            id: 'reward_fullmax_heal_1',
            kind: 'heal_heart',
            healAmount: 1,
            title: '圣殿军医包（+1 红心）',
            subtitle: '回复 1 颗远征红心（不超过上限 3 颗）。',
            badge: '续航恢复',
            icon: '❤',
          }
        : {
            id: 'reward_fullmax_troops_10',
            kind: 'bonus_troops',
            troopAmount: 10,
            title: '战前增援令（+10 兵）',
            subtitle: '下场战斗主城开局额外集结 10 名精锐士兵。',
            badge: '先手优势',
            icon: '⚔',
          };

    const slot3: RewardOption = {
      id: 'reward_fullmax_vanguard_6_20',
      kind: 'bonus_troops',
      troopAmount: 6,
      goldAmount: 20,
      title: '精锐先锋队（+6 兵 & +20 金币）',
      subtitle: '下场战斗开局额外 +6 兵力，并同步缴获 +20 金币。',
      badge: '混合补给',
      icon: '🛡',
    };

    return [slot1, slot2, slot3];
  }

  const options: RewardOption[] = [];
  const shuffledSpells = shuffle(unmaxed);
  const spellPickCount = Math.min(2, shuffledSpells.length);
  for (let i = 0; i < spellPickCount; i++) {
    const id = shuffledSpells[i];
    options.push(makeSpellUpgradeReward(id, run.spellLevels[id]));
  }

  const goldAmount = nodeType === 'elite' ? 45 : 30;
  const utilities: RewardOption[] = [
    {
      id: `reward_gold_${goldAmount}`,
      kind: 'gold_cache',
      goldAmount,
      title: `军需钱袋 +${goldAmount} 金币`,
      subtitle: `额外获得 ${goldAmount} 金币，可用于哥布林商队采购或重随。`,
      badge: '军费扩充',
      icon: '💰',
    },
    {
      id: 'reward_troops_8',
      kind: 'bonus_troops',
      troopAmount: 8,
      title: '前线增援令（+8 兵）',
      subtitle: '下场战斗主城开局额外获得 8 名初始士兵。',
      badge: '开局增兵',
      icon: '⚔',
    },
  ];
  if (run.hearts < run.maxHearts) {
    utilities.unshift({
      id: 'reward_heal_1',
      kind: 'heal_heart',
      healAmount: 1,
      title: '战地包扎（+1 红心）',
      subtitle: '回复 1 颗远征红心（不超过上限 3 颗）。',
      badge: '回复生机',
      icon: '❤',
    });
  }

  const chosenUtilities = shuffle(utilities);
  for (const util of chosenUtilities) {
    if (options.length >= 3) break;
    options.push(util);
  }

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
  const speedBonusGold =
    battleStats.elapsed <= BATTLE_GOLD_REWARDS.speedBonusSeconds
      ? BATTLE_GOLD_REWARDS.speedBonusGold
      : 0;
  const gainedGold = baseGold + speedBonusGold;

  next.gold += gainedGold;
  next.nextBattleBonusTroops = 0;

  next.stats.battlesWon += 1;
  if (nodeType === 'elite') {
    next.stats.elitesWon += 1;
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
    depth: node.depth,
    nodeType,
    baseGold,
    speedBonusGold,
    elapsed: battleStats.elapsed,
    roadKills: battleStats.roadClashKills,
    nodesCaptured: battleStats.nodesCaptured,
  };

  if (node.depth >= EXPEDITION_MAX_DEPTH || node.type === 'boss') {
    next.phase = 'summary';
    next.outcome = 'victory';
    next.pendingRewards = [];
    next.pendingShop = null;
    next.pendingEvent = null;
    clearActiveRun();
    return next;
  }

  next.pendingRewards = generateRewardOptions(next, nodeType);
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

  if (next.hearts <= 0) {
    next.phase = 'summary';
    next.outcome = 'defeat';
    next.pendingRewards = [];
    next.pendingShop = null;
    next.pendingEvent = null;
    clearActiveRun();
    return next;
  }

  // Keep phase = 'battle', currentNodeId, and nextBattleBonusTroops intact for retry
  next.phase = 'battle';
  saveActiveRun(next);
  return next;
}

export function claimReward(run: RunState, rewardId: string): RunState {
  if (run.phase !== 'reward') return run;
  const option = run.pendingRewards.find((r) => r.id === rewardId);
  if (!option) return run;

  const next = cloneRun(run);

  if (option.spellId) {
    const currLv = next.spellLevels[option.spellId];
    const desired = option.targetLevel ?? Math.min(3, currLv + 1);
    const clamped = Math.max(currLv, Math.min(3, desired)) as SpellLevel;
    next.spellLevels[option.spellId] = clamped;
  }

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

  next.pendingRewards = [];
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
    const unmaxed = getUnmaxedSpells(next.spellLevels);
    if (action === 'refine' && unmaxed.length > 0) {
      const target = spellId && next.spellLevels[spellId] < 3 ? spellId : unmaxed[0];
      next.spellLevels[target] = Math.min(3, next.spellLevels[target] + 1) as SpellLevel;
    } else {
      // Full-Lv.3 fallback or explicit 'full_prep'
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
    return { run, ok: false, msg: `金币不足（需要 ${existingItem.price} 金币）` };
  }

  const next = cloneRun(run);
  const item = next.pendingShop!.items.find((i) => i.id === itemId)!;

  next.gold -= item.price;
  if (item.kind === 'spell_upgrade' && item.spellId) {
    const currLv = next.spellLevels[item.spellId];
    const target = item.targetLevel ?? Math.min(3, currLv + 1);
    next.spellLevels[item.spellId] = Math.max(currLv, Math.min(3, target)) as SpellLevel;
  } else if (item.kind === 'heal_heart') {
    next.hearts = Math.min(next.maxHearts, next.hearts + (item.healAmount ?? 1));
  } else if (item.kind === 'bonus_troops') {
    next.nextBattleBonusTroops += item.troopAmount ?? 10;
  }

  item.sold = true;

  // Keep heal_heart disabled state in sync if hearts reached max
  for (const sItem of next.pendingShop!.items) {
    if (sItem.kind === 'heal_heart' && !sItem.sold && next.hearts >= next.maxHearts) {
      sItem.disabled = true;
      sItem.disabledReason = '红心已满';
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
    return { run, ok: false, msg: `金币不足（重随需要 ${cost} 金币）` };
  }

  const next = cloneRun(run);
  const prevSpellItem = next.pendingShop!.items.find((i) => i.kind === 'spell_upgrade');
  next.gold -= cost;
  next.pendingShop = {
    nodeId: next.pendingShop!.nodeId,
    items: createShopItems(next, prevSpellItem?.spellId),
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
        const unmaxed = getUnmaxedSpells(next.spellLevels);
        if (unmaxed.length > 0) {
          const picked = pickRandom(unmaxed);
          const prevLv = next.spellLevels[picked];
          next.spellLevels[picked] = 3;
          if (prevLv === 1) {
            resolvedText = `你献祭了 1 颗红心，【${SPELL_META[picked].name}】直接升华至 Lv.3！`;
          } else {
            addEventGold(next, 45);
            resolvedText = `你献祭了 1 颗红心，【${SPELL_META[picked].name}】升至 Lv.3，多余契约之力化作 +45 金币！`;
          }
        } else {
          addEventGold(next, 90);
          resolvedText = '你献祭了 1 颗红心；全法术已达 Lv.3，祭坛赐予 +90 金币作为补偿！';
        }
      } else {
        addEventGold(next, 20);
        resolvedText = '你向石碑致意后离开，在祭坛角落拾得 +20 金币。';
      }
      break;
    }

    case 'wandering_smith': {
      if (choiceId === 'forge_spell') {
        next.gold -= 45;
        const unmaxed = getUnmaxedSpells(next.spellLevels);
        if (unmaxed.length > 0) {
          const picked = pickRandom(unmaxed);
          const nextLv = (next.spellLevels[picked] + 1) as SpellLevel;
          next.spellLevels[picked] = nextLv;
          resolvedText = `花费 45 金币，工匠为【${SPELL_META[picked].name}】刻下新符文，升至 Lv.${nextLv}！`;
        } else {
          next.nextBattleBonusTroops += 14;
          resolvedText = '花费 45 金币；全法术已满级，工匠改为精铸军备：下场开局 +14 兵！';
        }
      } else {
        next.nextBattleBonusTroops += 8;
        resolvedText = '老工匠顺手磨利了先锋的刀剑：下场战斗主城开局 +8 兵！';
      }
      break;
    }

    case 'abandoned_wagon': {
      if (choiceId === 'safe') {
        addEventGold(next, 35);
        resolvedText = '你快速取走外层军饷钱袋并撤离，稳稳获得 +35 金币。';
      } else {
        if (Math.random() < 0.5) {
          addEventGold(next, 75);
          resolvedText = '运气极佳！你撬开内层铁箱且未惊动敌人，获得 +75 金币！';
        } else if (next.hearts > 1) {
          next.hearts -= 1;
          addEventGold(next, 30);
          resolvedText = '潜伏的游骑兵突然杀出！你负伤扣除 1 颗红心，但仍抢回 +30 金币。';
        } else {
          addEventGold(next, 30);
          resolvedText = '遭遇游骑兵伏击！你在最后关头绝境脱身（未损失最后红心），仍带走 +30 金币。';
        }
      }
      break;
    }

    case 'sanctum_spring': {
      if (choiceId === 'drink_heal') {
        if (next.hearts < next.maxHearts) {
          next.hearts += 1;
          resolvedText = `甘甜的泉水抚平了伤势，回复 1 颗红心（当前 ♥ ${next.hearts}/${next.maxHearts}）。`;
        } else {
          next.nextBattleBonusTroops += 10;
          resolvedText = '你的红心已满，圣泉光辉化作士气鼓舞：下场战斗主城开局 +10 兵！';
        }
      } else {
        next.gold -= 35;
        const unmaxed = getUnmaxedSpells(next.spellLevels);
        if (unmaxed.length > 0) {
          const picked = pickRandom(unmaxed);
          const nextLv = (next.spellLevels[picked] + 1) as SpellLevel;
          next.spellLevels[picked] = nextLv;
          resolvedText = `花费 35 金币引动灵泉魔力，【${SPELL_META[picked].name}】提升至 Lv.${nextLv}！`;
        } else {
          next.nextBattleBonusTroops += 12;
          resolvedText = '花费 35 金币；全法术已满级，圣泉转为祝福军阵：下场开局 +12 兵！';
        }
      }
      break;
    }

    case 'goblin_gamble': {
      if (choiceId === 'bet') {
        next.gold -= 30;
        if (Math.random() < 0.5) {
          addEventGold(next, 70);
          resolvedText = '骰盅揭开——双六大胜！你净赚波澜，赢得 +70 金币！';
        } else {
          next.nextBattleBonusTroops += 6;
          resolvedText = '骰运略差，失利 30 金币。哥布林按规矩拨给你一队雇佣兵：下场开局 +6 兵。';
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
        addEventGold(next, 30);
        resolvedText = '你将冗余辎重转交沿途商队折现，获得 +30 金币。';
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

export function saveActiveRun(run: RunState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(run));
  } catch {
    // Ignore quota or storage restriction errors safely
  }
}

export function clearActiveRun(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    // Ignore storage errors safely
  }
}

function isSpellLevel(v: unknown): v is SpellLevel {
  return v === 1 || v === 2 || v === 3;
}

function isNonNegFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isValidNode(n: unknown): n is ExpeditionNode {
  if (!n || typeof n !== 'object') return false;
  const obj = n as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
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
    typeof obj.title === 'string' &&
    typeof obj.subtitle === 'string' &&
    Array.isArray(obj.nextIds) &&
    typeof obj.visited === 'boolean' &&
    typeof obj.cleared === 'boolean'
  );
}

export function loadActiveRun(): RunState | null {
  const storage = getStorage();
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      clearActiveRun();
      return null;
    }

    const obj = parsed as Record<string, unknown>;

    if (obj.version !== 1 || typeof obj.runId !== 'string' || obj.runId.length === 0) {
      clearActiveRun();
      return null;
    }

    if (typeof obj.difficulty !== 'string' || !VALID_DIFFICULTIES.includes(obj.difficulty as DifficultyId)) {
      clearActiveRun();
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
      clearActiveRun();
      return null;
    }

    if (!isNonNegFinite(obj.gold)) {
      clearActiveRun();
      return null;
    }

    if (
      typeof obj.depth !== 'number' ||
      !Number.isFinite(obj.depth) ||
      obj.depth < 0 ||
      obj.depth > EXPEDITION_MAX_DEPTH
    ) {
      clearActiveRun();
      return null;
    }

    if (!isNonNegFinite(obj.nextBattleBonusTroops)) {
      clearActiveRun();
      return null;
    }

    if (!Array.isArray(obj.nodes) || obj.nodes.length === 0 || !obj.nodes.every(isValidNode)) {
      clearActiveRun();
      return null;
    }

    // Discard legacy 9-layer saves cleanly so players always get a valid 12-layer expedition graph
    const hasTopBoss = (obj.nodes as ExpeditionNode[]).some(
      (n) => n.depth === EXPEDITION_MAX_DEPTH && n.type === 'boss'
    );
    if (!hasTopBoss) {
      clearActiveRun();
      return null;
    }

    if (!obj.spellLevels || typeof obj.spellLevels !== 'object') {
      clearActiveRun();
      return null;
    }
    const sl = obj.spellLevels as Record<string, unknown>;
    if (!isSpellLevel(sl.holy_shield) || !isSpellLevel(sl.meteor) || !isSpellLevel(sl.frost_nova)) {
      clearActiveRun();
      return null;
    }

    if (typeof obj.phase !== 'string' || !VALID_ACTIVE_PHASES.includes(obj.phase as RunPhase)) {
      clearActiveRun();
      return null;
    }

    if (!Array.isArray(obj.relics) || !Array.isArray(obj.usedEventIds)) {
      clearActiveRun();
      return null;
    }

    if (!obj.stats || typeof obj.stats !== 'object') {
      clearActiveRun();
      return null;
    }
    const st = obj.stats as Record<string, unknown>;
    if (
      !isNonNegFinite(st.battlesWon) ||
      !isNonNegFinite(st.elitesWon) ||
      !isNonNegFinite(st.retriesUsed) ||
      !isNonNegFinite(st.totalGoldEarned) ||
      !isNonNegFinite(st.totalRoadKills) ||
      !isNonNegFinite(st.totalNodesCaptured) ||
      !isNonNegFinite(st.totalElapsed)
    ) {
      clearActiveRun();
      return null;
    }

    if (!obj.bossPreview || typeof obj.bossPreview !== 'object') {
      clearActiveRun();
      return null;
    }

    const nodeIds = new Set((obj.nodes as ExpeditionNode[]).map((n) => n.id));
    if (obj.currentNodeId !== null && (typeof obj.currentNodeId !== 'string' || !nodeIds.has(obj.currentNodeId))) {
      clearActiveRun();
      return null;
    }

    if (obj.phase === 'battle' || obj.phase === 'camp') {
      if (typeof obj.currentNodeId !== 'string' || !nodeIds.has(obj.currentNodeId)) {
        clearActiveRun();
        return null;
      }
    }

    if (obj.phase === 'reward') {
      if (!Array.isArray(obj.pendingRewards) || obj.pendingRewards.length === 0) {
        clearActiveRun();
        return null;
      }
    }

    if (obj.phase === 'shop') {
      if (
        !obj.pendingShop ||
        typeof obj.pendingShop !== 'object' ||
        !Array.isArray((obj.pendingShop as Record<string, unknown>).items) ||
        typeof (obj.pendingShop as Record<string, unknown>).rerollCost !== 'number'
      ) {
        clearActiveRun();
        return null;
      }
    }

    if (obj.phase === 'event') {
      if (
        !obj.pendingEvent ||
        typeof obj.pendingEvent !== 'object' ||
        !Array.isArray((obj.pendingEvent as Record<string, unknown>).choices) ||
        typeof (obj.pendingEvent as Record<string, unknown>).eventId !== 'string'
      ) {
        clearActiveRun();
        return null;
      }
    }

    return parsed as RunState;
  } catch {
    clearActiveRun();
    return null;
  }
}
