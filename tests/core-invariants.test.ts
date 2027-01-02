import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ELITE_AFFIX_IDS,
  ELITE_AFFIX_DEFS,
} from '../packages/core/src/affixes';
import {
  ALTAR_ATTACK_BONUS,
  ALTAR_PROD_BONUS,
  ALTAR_SPEED_ASPD_BONUS,
  ALTAR_SPEED_BONUS,
  DIFFICULTIES,
  FORTRESS_RETALIATION_BONUS,
  NODE_CONFIG,
  SPIRE_POWER_CAP,
} from '../packages/core/src/constants';
import { GameEngine } from '../packages/core/src/engine';
import {
  buildBattleConfig,
  enterNode,
  handleBattleDefeat,
  pickStarterSpell,
  startNewRun,
} from '../packages/core/src/expedition';
import {
  ALL_FACTION_IDS,
  getFactionDef,
  pickOpposingFactions,
} from '../packages/core/src/factions';
import { MAPS } from '../packages/core/src/maps';
import { RELIC_LIST } from '../packages/core/src/relics';
import {
  ACT_META,
  computeEnemyBoost,
  EXPEDITION_MAX_ACTS,
  EXPEDITION_MAX_DEPTH,
} from '../packages/core/src/runData';
import { BOSS_LORE_LIST } from '../packages/core/src/codexData';
import {
  ALL_SPELL_IDS,
  getSpellDef,
  SIGNATURE_SPELL_IDS,
  UNIVERSAL_SPELL_IDS,
} from '../packages/core/src/spells';
import type {
  DifficultyId,
  FactionId,
  TerrainTheme,
} from '../packages/core/src/types';

const VALID_THEMES = new Set<TerrainTheme>([
  'meadow',
  'autumn',
  'highland',
  'boss_frost',
  'boss_void',
  'boss_obsidian',
]);

test('MAPS invariant: 17 maps, valid dimensions, themes, nodes, and edges', () => {
  assert.equal(MAPS.length, 17, 'Expected exactly 17 maps');
  const seenIds = new Set<string>();
  const dims = new Set<string>();

  for (const bp of MAPS) {
    assert.ok(!seenIds.has(bp.id), `Duplicate map id: ${bp.id}`);
    seenIds.add(bp.id);
    assert.ok(VALID_THEMES.has(bp.theme), `Invalid theme on ${bp.id}: ${bp.theme}`);
    assert.ok(bp.enemies.length >= 1, `Map ${bp.id} must have >= 1 enemy`);
    assert.ok(
      bp.nodes.some((n) => n.team === 'player'),
      `Map ${bp.id} must have a player starting node`
    );

    const w = bp.width ?? 1280;
    const h = bp.height ?? 720;
    dims.add(`${w}x${h}`);

    const nodeIds = new Set(bp.nodes.map((n) => n.id));
    for (const edge of bp.edges) {
      assert.ok(nodeIds.has(edge.from), `${bp.id}: missing edge.from ${edge.from}`);
      assert.ok(nodeIds.has(edge.to), `${bp.id}: missing edge.to ${edge.to}`);
      assert.notEqual(edge.from, edge.to, `${bp.id}: self-loop on ${edge.from}`);
    }
  }

  for (const expectedDim of ['1280x720', '1520x855', '1680x945']) {
    assert.ok(dims.has(expectedDim), `Expected at least one map with ${expectedDim}`);
  }
});

test('Factions invariant: 4 factions & non-boss enemy faction randomization excludes player faction', () => {
  assert.deepEqual([...ALL_FACTION_IDS], ['human', 'elf', 'orc', 'undead']);

  for (const playerFaction of ALL_FACTION_IDS) {
    const def = getFactionDef(playerFaction);
    assert.equal(def.id, playerFaction);

    for (const seed of [1, 7, 42, 999]) {
      const two = pickOpposingFactions(playerFaction, 2, seed);
      assert.equal(two.length, 2);
      assert.notEqual(two[0], two[1]);
      assert.ok(!two.includes(playerFaction), `Enemy pool included ${playerFaction}`);
    }
  }

  // Non-boss expedition nodes must assign enemy factions excluding player's faction
  for (const faction of ALL_FACTION_IDS) {
    const run = startNewRun('standard', faction);
    const nonBossBattleNodes = run.nodes.filter(
      (n) => n.type === 'battle' || n.type === 'elite'
    );
    assert.ok(nonBossBattleNodes.length > 0);
    for (const node of nonBossBattleNodes) {
      assert.ok(node.enemyFactions && node.enemyFactions.length >= 1);
      for (const ef of node.enemyFactions) {
        assert.notEqual(ef, faction, `Non-boss node ${node.id} matched player faction ${faction}`);
      }
    }
  }
});

test('Preset node types & combat constants match SPEC §1.2 (Lv.1->Lv.3, no conversion)', () => {
  assert.deepEqual(Object.keys(NODE_CONFIG).sort(), ['altar', 'camp', 'fortress', 'spire', 'tower']);
  assert.deepEqual(NODE_CONFIG.tower.towerDamage, [28, 40, 56]);
  assert.deepEqual(NODE_CONFIG.tower.towerFireRate, [1.55, 2.25, 3.1]);
  assert.deepEqual(NODE_CONFIG.tower.towerRange, [220, 255, 295]);
  assert.deepEqual(NODE_CONFIG.fortress.defMults, [2.0, 2.35, 2.75]);
  assert.equal(FORTRESS_RETALIATION_BONUS, 0.3);
  assert.deepEqual(NODE_CONFIG.spire.spireHaste, [0.3, 0.5, 0.75]);
  assert.deepEqual(NODE_CONFIG.spire.spirePower, [0.15, 0.25, 0.35]);
  assert.equal(SPIRE_POWER_CAP, 0.6);
  assert.equal(ALTAR_ATTACK_BONUS, 0.25);
  assert.equal(ALTAR_SPEED_BONUS, 0.3);
  assert.equal(ALTAR_SPEED_ASPD_BONUS, 0.15);
  assert.equal(ALTAR_PROD_BONUS, 0.35);
});

test('12 spells (Lv.1->Lv.3) & Spell Echo 40% CD floor exemption + 5s CD reduction', () => {
  assert.equal(ALL_SPELL_IDS.length, 12);
  assert.equal(SIGNATURE_SPELL_IDS.length, 4);
  assert.equal(UNIVERSAL_SPELL_IDS.length, 8);

  for (const spellId of ALL_SPELL_IDS) {
    const def = getSpellDef(spellId);
    assert.ok(def.levels[1].baseCooldown > def.levels[2].baseCooldown);
    assert.ok(def.levels[2].baseCooldown > def.levels[3].baseCooldown);
  }

  // Test 40% CD floor without Spell Echo vs exemption with Spell Echo
  const bp = MAPS.find((m) => m.id === 'emerald_valley')!;

  // Case 1: Extreme haste (multiple relics/spires) still respects Lv1BaseCD * 40% on cast
  const engineNoEcho = new GameEngine(bp);
  engineNoEcho.reset(bp, {
    act: 1,
    faction: 'orc',
    mapId: bp.id,
    difficulty: 'standard',
    nodeType: 'battle',
    depth: 1,
    enemyFactions: ['human'],
    equippedSpells: ['blood_fury', 'harvest_horn'],
    spellLevels: { blood_fury: 3, harvest_horn: 1 },
    relicIds: ['chronicle_grimoire', 'arcane_hourglass'],
    enemyBoost: { hpAttackMult: 1, prodMult: 1, startTroopBonus: 0, label: '', escalationTier: 0 },
  });
  for (const n of engineNoEcho.nodes) {
    if (n.type === 'spire') {
      n.team = 'player';
      n.level = 3;
    }
  }
  const lv1BloodFuryCd = getSpellDef('blood_fury').levels[1].baseCooldown;
  // Clear first-spell grimoire refund by casting harvest_horn first
  assert.equal(engineNoEcho.castSpell('harvest_horn', { x: 640, y: 360 }).ok, true);
  assert.equal(engineNoEcho.castSpell('blood_fury', { x: 640, y: 360 }).ok, true);
  const bfSlot = engineNoEcho.spells.find((s) => s.id === 'blood_fury')!;
  assert.ok(
    bfSlot.cooldownRemaining >= lv1BloodFuryCd * 0.4 - 1e-6,
    `Expected cooldown >= 40% floor (${lv1BloodFuryCd * 0.4}), got ${bfSlot.cooldownRemaining}`
  );

  // Case 2: Spell Echo reduces the OTHER slot's remaining CD by 5.0s down to 0s, EXEMPT from 40% floor
  const engineWithEcho = new GameEngine(bp);
  engineWithEcho.reset(bp, {
    act: 1,
    faction: 'orc',
    mapId: bp.id,
    difficulty: 'standard',
    nodeType: 'battle',
    depth: 1,
    enemyFactions: ['human'],
    equippedSpells: ['blood_fury', 'harvest_horn'],
    spellLevels: { blood_fury: 1, harvest_horn: 1 },
    relicIds: ['spell_echo'],
    enemyBoost: { hpAttackMult: 1, prodMult: 1, startTroopBonus: 0, label: '', escalationTier: 0 },
  });
  const bfEcho = engineWithEcho.spells.find((s) => s.id === 'blood_fury')!;
  // Put blood_fury just above 0 (3.5s, already well below 40% floor of 10s)
  bfEcho.cooldownRemaining = 3.5;
  assert.equal(engineWithEcho.castSpell('harvest_horn', { x: 640, y: 360 }).ok, true);
  assert.equal(bfEcho.cooldownRemaining, 0, 'Spell Echo must reduce other slot by 5s all the way to 0s');

  // And when remaining CD is 12s (40% floor = 10s), Spell Echo drops it below the 40% floor to 7s
  const hhEcho = engineWithEcho.spells.find((s) => s.id === 'harvest_horn')!;
  hhEcho.cooldownRemaining = 0;
  bfEcho.cooldownRemaining = 12;
  assert.equal(engineWithEcho.castSpell('harvest_horn', { x: 640, y: 360 }).ok, true);
  assert.equal(bfEcho.cooldownRemaining, 7, 'Spell Echo must reduce 12s -> 7s exempt from 40% floor');
});

test('26 relics (12 common / 7 rare / 7 legendary), 4 affixes, 3 Bosses', () => {
  assert.equal(RELIC_LIST.length, 26);
  const counts = { common: 0, rare: 0, legendary: 0 };
  const ids = new Set<string>();
  for (const r of RELIC_LIST) {
    assert.ok(!ids.has(r.id), `Duplicate relic id: ${r.id}`);
    ids.add(r.id);
    counts[r.rarity]++;
  }
  assert.deepEqual(counts, { common: 12, rare: 7, legendary: 7 });

  assert.equal(ALL_ELITE_AFFIX_IDS.length, 4);
  for (const id of ALL_ELITE_AFFIX_IDS) {
    assert.ok(ELITE_AFFIX_DEFS[id], `Missing affix def ${id}`);
  }

  assert.equal(BOSS_LORE_LIST.length, 3);
  assert.deepEqual(
    [ACT_META[1].boss.id, ACT_META[2].boss.id, ACT_META[3].boss.id],
    ['frost_queen', 'void_lord', 'obsidian_tyrant']
  );
});

test('4 AI difficulties have zero stat cheat & expedition v2 DAG (3 Acts x 12 floors)', () => {
  const diffs: DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
  assert.deepEqual(Object.keys(DIFFICULTIES), diffs);

  const bp = MAPS[0];
  const statSnapshots = diffs.map((difficulty) => {
    const engine = new GameEngine(bp);
    const boost = computeEnemyBoost(2, 'elite', 1, 1);
    engine.reset(bp, {
      act: 2,
      faction: 'human',
      mapId: bp.id,
      difficulty,
      nodeType: 'elite',
      depth: 4,
      enemyFactions: ['orc'],
      equippedSpells: ['holy_shield', 'meteor'],
      spellLevels: { holy_shield: 1, meteor: 1 },
      relicIds: [],
      enemyBoost: boost,
    });
    const enemyNode = engine.nodes.find((n) => n.team === 'enemy1')!;
    return {
      hp: engine.getUnitMaxHp('enemy1'),
      atk: engine.getUnitAttack('enemy1'),
      prod: engine.getTeamProdMult('enemy1'),
      def: engine.getNodeDefenseMult(enemyNode),
    };
  });

  for (let i = 1; i < statSnapshots.length; i++) {
    assert.deepEqual(statSnapshots[i], statSnapshots[0], 'AI difficulty must not change enemy stats');
  }

  // Expedition v2 DAG invariants
  assert.equal(EXPEDITION_MAX_ACTS, 3);
  assert.equal(EXPEDITION_MAX_DEPTH, 12);

  let run = startNewRun('hard', 'elf');
  assert.equal(run.version, 2);
  assert.equal(run.phase, 'starter_spell');
  assert.equal(run.hearts, 3);
  assert.equal(run.maxHearts, 3);
  run = pickStarterSpell(run, run.starterSpellChoices[0]);
  assert.equal(run.phase, 'map');
  const depths = new Set(run.nodes.map((n) => n.depth));
  assert.equal(depths.size, 12, 'Each Act DAG must span 12 floors');
  assert.ok(run.nodes.some((n) => n.depth === 12 && n.type === 'boss'));

  // Defeat retry must NOT increment elitesCleared/bossesCleared or escalate enemyBoost
  const depth1Node = run.nodes.find((n) => n.depth === 1)!;
  run = enterNode(run, depth1Node.id);
  assert.equal(run.phase, 'battle');
  const boostBefore = buildBattleConfig(run, depth1Node).enemyBoost;
  const runAfterDefeat = handleBattleDefeat(run, {
    elapsed: 45,
    playerSent: 20,
    roadClashKills: 5,
    nodesCaptured: 1,
    spellsCast: 2,
    upgradesDone: 0,
  });
  assert.equal(runAfterDefeat.hearts, 2);
  assert.equal(runAfterDefeat.elitesCleared, run.elitesCleared);
  assert.equal(runAfterDefeat.bossesCleared, run.bossesCleared);
  assert.deepEqual(buildBattleConfig(runAfterDefeat, depth1Node).enemyBoost, boostBefore);
});

test('Core engine invariants: 50% dispatch, garrisonHp consistency, no-bypass on enemy node', () => {
  const bp = MAPS.find((m) => m.id === 'emerald_valley')!;
  const engine = new GameEngine(bp);
  const pMain = engine.nodeMap.get('p_main')!;
  const unitHp = engine.getUnitMaxHp('player');
  assert.equal(pMain.garrisonHp, pMain.troops * unitHp);

  const initialTroops = Math.floor(pMain.troops);
  const expectedSend = Math.floor(initialTroops * 0.5);
  assert.equal(engine.dispatchSquad('p_main', 'm_west', 'player'), true);
  assert.equal(Math.floor(pMain.troops), initialTroops - expectedSend);
  assert.equal(engine.dispatchStreams[0].remaining, expectedSend);

  // Supply line cannot target non-friendly node directly (no-bypass)
  assert.equal(engine.setSupplyLine('p_main', 'm_west', 'player'), false);
});
