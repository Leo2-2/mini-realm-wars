import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createGameApp, StageRetryBestTracker } from '../packages/core/src/app';
import { sound } from '../packages/core/src/audio';
import { FIXED_DT } from '../packages/core/src/constants';
import { DEFAULT_PC_VIEWPORT } from '../packages/core/src/contracts';
import { GameEngine } from '../packages/core/src/engine';
import { enterNode, handleBattleDefeat, pickStarterSpell, startNewRun } from '../packages/core/src/expedition';
import { ALL_FACTION_IDS } from '../packages/core/src/factions';
import { GateTransitionController } from '../packages/core/src/gateTransition';
import { MAPS } from '../packages/core/src/maps';
import {
  computeExpeditionFloor,
  createDefaultMetaSave,
  loadMetaSave,
  META_STORAGE_KEY,
  recordRunCompletionMeta,
} from '../packages/core/src/meta';
import { computeEnemyBoost } from '../packages/core/src/runData';
import type { BattleConfig } from '../packages/core/src/runTypes';
import { RunUIController } from '../packages/core/src/runUI';
import type { BattlePeakProgress, BossId, FactionId } from '../packages/core/src/types';

const REPO_ROOT = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function withFakeStorage<T>(fn: (storage: Storage) => T): T {
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const storage = createMemoryStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;
  try {
    return fn(storage);
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = origStorage;
    }
  }
}

function makeBattleConfig(overrides: Partial<BattleConfig> = {}): BattleConfig {
  return {
    mapId: MAPS[0].id,
    difficulty: 'standard',
    faction: 'human',
    enemyFactions: ['orc'],
    equippedSpells: ['holy_shield', 'meteor'],
    spellLevels: { holy_shield: 1, meteor: 1 },
    relicIds: [],
    bonusStartTroops: 0,
    enemyBoost: {
      hpAttackMult: 1,
      prodMult: 1,
      startTroopBonus: 0,
      label: '',
      escalationTier: 0,
    },
    ...overrides,
  };
}

// ============================================================================
// 1. GameEngine.peakProgress & reset()
// ============================================================================

test('GameEngine.peakProgress tracks normal/elite peak control & resets cleanly with cooldowns', () => {
  const bp = MAPS.find((m) => m.id === 'emerald_valley') ?? MAPS[0];
  const engine = new GameEngine(bp);
  const cfg = makeBattleConfig({ mapId: bp.id });
  engine.reset(bp, cfg);

  const initialTotal = engine.nodes.length;
  const initialPlayerNodes = engine.nodes.filter((n) => n.team === 'player').length;
  const initialEnemyNodes = engine.nodes.filter(
    (n) => n.team === 'enemy1' || n.team === 'enemy2'
  ).length;
  const initialEnemyTroops =
    engine.getTeamTotalTroops('enemy1') + engine.getTeamTotalTroops('enemy2');

  assert.equal(engine.peakProgress.isBoss, false);
  assert.equal(engine.peakProgress.bossId, null);
  assert.equal(engine.peakProgress.totalNodes, initialTotal);
  assert.equal(engine.peakProgress.peakPlayerNodes, initialPlayerNodes);
  assert.ok(Math.abs(engine.peakProgress.peakControlRatio - initialPlayerNodes / initialTotal) < 1e-6);
  assert.equal(engine.peakProgress.minEnemyNodes, initialEnemyNodes);
  assert.equal(engine.peakProgress.minEnemyTroops, initialEnemyTroops);

  // Capture an enemy/neutral node and drop enemy troops
  const enemyNode = engine.nodes.find((n) => n.team === 'enemy1')!;
  const neutralNodes = engine.nodes.filter((n) => n.team === 'neutral');
  enemyNode.team = 'player';
  enemyNode.garrisonHp = 200;
  for (const nn of neutralNodes.slice(0, 2)) {
    nn.team = 'player';
    nn.garrisonHp = 200;
  }
  for (const n of engine.nodes) {
    if (n.team === 'enemy1' || n.team === 'enemy2') {
      n.garrisonHp = engine.getUnitMaxHp(n.team) * 2;
      n.troops = 2;
    }
  }
  engine.step(FIXED_DT);

  const peakNodesAfterPush = engine.peakProgress.peakPlayerNodes;
  const peakRatioAfterPush = engine.peakProgress.peakControlRatio;
  const minEnemyNodesAfterPush = engine.peakProgress.minEnemyNodes;
  const minEnemyTroopsAfterPush = engine.peakProgress.minEnemyTroops;

  assert.ok(peakNodesAfterPush > initialPlayerNodes);
  assert.ok(peakRatioAfterPush > initialPlayerNodes / initialTotal);
  assert.ok(minEnemyNodesAfterPush < initialEnemyNodes);
  assert.ok(minEnemyTroopsAfterPush < initialEnemyTroops);
  assert.ok(Math.abs(engine.peakProgress.progressRatio - peakRatioAfterPush) < 1e-6);

  // Now simulate losing nodes and enemy reinforcing heavily: peak must NOT regress
  for (const n of engine.nodes) {
    if (n.id !== engine.nodes[0].id) {
      n.team = 'enemy1';
      n.garrisonHp = engine.getUnitMaxHp('enemy1') * 40;
      n.troops = 40;
    }
  }
  engine.step(FIXED_DT);

  assert.equal(engine.peakProgress.peakPlayerNodes, peakNodesAfterPush);
  assert.equal(engine.peakProgress.peakControlRatio, peakRatioAfterPush);
  assert.equal(engine.peakProgress.minEnemyNodes, minEnemyNodesAfterPush);
  assert.equal(engine.peakProgress.minEnemyTroops, minEnemyTroopsAfterPush);
  assert.equal(engine.peakProgress.progressRatio, peakRatioAfterPush);

  // Dirty sound/text cooldowns, then verify reset clears everything cleanly
  const internal = engine as unknown as {
    clashSoundCooldown: number;
    siegeSoundCooldown: number;
    shieldTextCooldown: number;
  };
  internal.clashSoundCooldown = 1.5;
  internal.siegeSoundCooldown = 2.0;
  internal.shieldTextCooldown = 3.0;

  engine.reset(bp, cfg);

  assert.equal(internal.clashSoundCooldown, 0);
  assert.equal(internal.siegeSoundCooldown, 0);
  assert.equal(internal.shieldTextCooldown, 0);
  assert.equal(engine.peakProgress.peakPlayerNodes, initialPlayerNodes);
  assert.equal(engine.peakProgress.minEnemyNodes, initialEnemyNodes);
  assert.equal(engine.peakProgress.minEnemyTroops, initialEnemyTroops);
  assert.ok(Math.abs(engine.peakProgress.progressRatio - initialPlayerNodes / initialTotal) < 1e-6);
});

test('GameEngine.peakProgress tracks all 3 Boss stages truthfully & sticky capture', () => {
  const bossCases: Array<{
    mapId: string;
    bossId: BossId;
    hasShield: boolean;
    maxShieldLayers: number;
  }> = [
    { mapId: 'eternal_winter_keep', bossId: 'frost_queen', hasShield: false, maxShieldLayers: 0 },
    { mapId: 'rift_throne', bossId: 'void_lord', hasShield: false, maxShieldLayers: 0 },
    { mapId: 'obsidian_citadel', bossId: 'obsidian_tyrant', hasShield: true, maxShieldLayers: 3 },
  ];

  for (const tc of bossCases) {
    const bp = MAPS.find((m) => m.id === tc.mapId)!;
    assert.ok(bp, `Missing boss map ${tc.mapId}`);
    const engine = new GameEngine(bp);
    const boost = computeEnemyBoost(
      tc.bossId === 'frost_queen' ? 1 : tc.bossId === 'void_lord' ? 2 : 3,
      'boss',
      2,
      tc.bossId === 'frost_queen' ? 0 : tc.bossId === 'void_lord' ? 1 : 2
    );
    const cfg = makeBattleConfig({
      mapId: bp.id,
      bossId: tc.bossId,
      enemyFactions: [],
      enemyBoost: boost,
    });
    engine.reset(bp, cfg);

    assert.equal(engine.peakProgress.isBoss, true);
    assert.equal(engine.peakProgress.bossId, tc.bossId);
    assert.equal(engine.peakProgress.bossHasShield, tc.hasShield);
    assert.equal(engine.peakProgress.bossMaxShieldLayers, tc.maxShieldLayers);
    assert.equal(engine.peakProgress.bossMinShieldLayers, tc.maxShieldLayers);
    assert.equal(engine.peakProgress.bossCoreCaptured, false);
    assert.ok(engine.peakProgress.bossCoreStartTroops > 0);
    assert.equal(engine.peakProgress.progressRatio, 0);

    const bossCore = engine.getBossCoreNode()!;
    assert.ok(bossCore);

    if (tc.hasShield) {
      // Obsidian tyrant: shatter shield 3 -> 2 -> 1 -> 0
      assert.equal(engine.devShatterBossShieldNow(), true);
      assert.equal(engine.peakProgress.bossMinShieldLayers, 2);
      assert.equal(engine.devShatterBossShieldNow(), true);
      assert.equal(engine.peakProgress.bossMinShieldLayers, 1);
      assert.equal(engine.devShatterBossShieldNow(), true);
      assert.equal(engine.peakProgress.bossMinShieldLayers, 0);
      assert.ok(engine.peakProgress.progressRatio >= 0.5 - 1e-6);
    }

    // Chip boss core down to ~25% of start troops
    const unitHp = engine.getUnitMaxHp(bossCore.team);
    const targetChipTroops = Math.max(1, Math.floor(engine.peakProgress.bossCoreStartTroops * 0.25));
    bossCore.garrisonHp = targetChipTroops * unitHp;
    bossCore.troops = targetChipTroops;
    engine.step(FIXED_DT);

    const minTroopsAfterChip = engine.peakProgress.bossCoreMinTroops;
    const minRatioAfterChip = engine.peakProgress.bossCoreMinTroopRatio;
    const progressAfterChip = engine.peakProgress.progressRatio;
    assert.ok(minTroopsAfterChip <= targetChipTroops + 1);
    assert.ok(minRatioAfterChip < 0.4);
    assert.ok(progressAfterChip > 0.5);

    // Regrow boss core troops -> peak metrics must NOT regress
    bossCore.garrisonHp = engine.peakProgress.bossCoreStartTroops * unitHp;
    bossCore.troops = engine.peakProgress.bossCoreStartTroops;
    engine.step(FIXED_DT);
    assert.equal(engine.peakProgress.bossCoreMinTroops, minTroopsAfterChip);
    assert.equal(engine.peakProgress.bossCoreMinTroopRatio, minRatioAfterChip);
    assert.equal(engine.peakProgress.progressRatio, progressAfterChip);

    // Sticky bossCoreCaptured: capture core then lose it back to enemy1
    bossCore.team = 'player';
    bossCore.garrisonHp = engine.getUnitMaxHp('player') * 15;
    engine.step(FIXED_DT);
    assert.equal(engine.peakProgress.bossCoreCaptured, true);
    assert.equal(engine.peakProgress.bossCoreMinTroops, 0);
    assert.equal(engine.peakProgress.bossCoreMinTroopRatio, 0);
    assert.equal(engine.peakProgress.bossMinShieldLayers, 0);
    assert.equal(engine.peakProgress.progressRatio, 1);

    // Even if enemy recaptures core, bossCoreCaptured & progressRatio remain sticky at 1
    bossCore.team = 'enemy1';
    bossCore.garrisonHp = unitHp * 50;
    engine.step(FIXED_DT);
    assert.equal(engine.peakProgress.bossCoreCaptured, true);
    assert.equal(engine.peakProgress.progressRatio, 1);

    // Reset clears boss peak completely
    engine.reset(bp, cfg);
    assert.equal(engine.peakProgress.bossCoreCaptured, false);
    assert.equal(engine.peakProgress.bossMinShieldLayers, tc.maxShieldLayers);
    assert.equal(engine.peakProgress.bossCoreMinTroops, engine.peakProgress.bossCoreStartTroops);
    assert.equal(engine.peakProgress.progressRatio, 0);
  }
});

test('Retries never alter enemyBoost or combat unit/production stats', () => {
  const bp = MAPS.find((m) => m.id === 'obsidian_citadel') ?? MAPS[0];
  let run = startNewRun('hard', 'elf');
  run = pickStarterSpell(run, run.starterSpellChoices[0]);
  const node = run.nodes.find((n) => n.depth === 1 && n.type === 'battle') ?? run.nodes[0];
  run = enterNode(run, node.id);
  const engine = new GameEngine(bp);
  const cfg1 = makeBattleConfig({
    mapId: bp.id,
    difficulty: 'hard',
    faction: 'elf',
    enemyBoost: computeEnemyBoost(run.act, 'elite', run.elitesCleared, run.bossesCleared),
  });
  engine.reset(bp, cfg1);

  const snapshotBefore = {
    enemyBoost: { ...engine.enemyBoost },
    playerHp: engine.getUnitMaxHp('player'),
    playerAtk: engine.getUnitAttack('player'),
    playerProd: engine.getTeamProdMult('player'),
    enemyHp: engine.getUnitMaxHp('enemy1'),
    enemyAtk: engine.getUnitAttack('enemy1'),
    enemyProd: engine.getTeamProdMult('enemy1'),
  };

  run = handleBattleDefeat(run, { ...engine.stats });
  assert.equal(run.hearts, 2);
  const cfg2 = makeBattleConfig({
    mapId: bp.id,
    difficulty: 'hard',
    faction: 'elf',
    enemyBoost: computeEnemyBoost(run.act, 'elite', run.elitesCleared, run.bossesCleared),
  });
  engine.reset(bp, cfg2);

  assert.deepEqual(engine.enemyBoost, snapshotBefore.enemyBoost);
  assert.equal(engine.getUnitMaxHp('player'), snapshotBefore.playerHp);
  assert.equal(engine.getUnitAttack('player'), snapshotBefore.playerAtk);
  assert.equal(engine.getTeamProdMult('player'), snapshotBefore.playerProd);
  assert.equal(engine.getUnitMaxHp('enemy1'), snapshotBefore.enemyHp);
  assert.equal(engine.getUnitAttack('enemy1'), snapshotBefore.enemyAtk);
  assert.equal(engine.getTeamProdMult('enemy1'), snapshotBefore.enemyProd);
  assert.ok(node);
});

// ============================================================================
// 2. MetaSaveState.factionFurthestFloor & computeExpeditionFloor
// ============================================================================

test('computeExpeditionFloor & MetaSaveState.factionFurthestFloor clamp, infer, persist, and grant zero combat buffs', () => {
  assert.equal(computeExpeditionFloor(1, 1), 1);
  assert.equal(computeExpeditionFloor(1, 12), 12);
  assert.equal(computeExpeditionFloor(2, 1), 13);
  assert.equal(computeExpeditionFloor(2, 12), 24);
  assert.equal(computeExpeditionFloor(3, 1), 25);
  assert.equal(computeExpeditionFloor(3, 12), 36);
  // Clamping out-of-range inputs
  assert.equal(computeExpeditionFloor(0 as 1, 0), 1);
  assert.equal(computeExpeditionFloor(99 as 3, 99), 36);
  assert.equal(computeExpeditionFloor(2, -5), 13);
  assert.equal(computeExpeditionFloor(Number.NaN as 1, Number.NaN), 1);

  const def = createDefaultMetaSave();
  for (const f of ALL_FACTION_IDS) {
    assert.equal(def.factionFurthestFloor[f], 0);
  }

  withFakeStorage((storage) => {
    // Corrupted / out-of-range values & pre-existing crown inference -> 36
    const seeded = createDefaultMetaSave();
    seeded.factionCrowns.elf.standard = true;
    (seeded.factionFurthestFloor as Record<string, unknown>) = {
      human: -3,
      elf: 5, // should be promoted to 36 because elf has a crown
      orc: 99,
      undead: 'not-a-number',
    };
    storage.setItem(META_STORAGE_KEY, JSON.stringify(seeded));

    const loaded = loadMetaSave();
    assert.equal(loaded.factionFurthestFloor.human, 0);
    assert.equal(loaded.factionFurthestFloor.elf, 36);
    assert.equal(loaded.factionFurthestFloor.orc, 36);
    assert.equal(loaded.factionFurthestFloor.undead, 0);

    // Monotonic updates on recordRunCompletionMeta
    recordRunCompletionMeta(loaded, {
      faction: 'human',
      difficulty: 'standard',
      won: false,
      hearts: 0,
      maxHearts: 3,
      relicIds: [],
      spellIds: ['holy_shield'],
      furthestFloor: 17,
    });
    assert.equal(loaded.factionFurthestFloor.human, 17);

    // Lower floor later must not overwrite 17
    recordRunCompletionMeta(loaded, {
      faction: 'human',
      difficulty: 'hard',
      won: false,
      hearts: 0,
      maxHearts: 3,
      relicIds: [],
      spellIds: ['holy_shield'],
      furthestFloor: 9,
    });
    assert.equal(loaded.factionFurthestFloor.human, 17);

    // Winning sets floor to 36
    recordRunCompletionMeta(loaded, {
      faction: 'undead',
      difficulty: 'master',
      won: true,
      hearts: 3,
      maxHearts: 3,
      relicIds: [],
      spellIds: ['death_coil'],
    });
    assert.equal(loaded.factionFurthestFloor.undead, 36);

    const reloaded = loadMetaSave();
    assert.equal(reloaded.factionFurthestFloor.human, 17);
    assert.equal(reloaded.factionFurthestFloor.undead, 36);

    // Strictly archival: zero combat/stat modifiers in GameEngine
    const bp = MAPS[0];
    const engFresh = new GameEngine(bp);
    engFresh.reset(bp, makeBattleConfig({ faction: 'human' }));
    const engProgressed = new GameEngine(bp);
    engProgressed.reset(bp, makeBattleConfig({ faction: 'undead' }));
    const engBaseHuman = new GameEngine(bp);
    engBaseHuman.reset(bp, makeBattleConfig({ faction: 'human' }));
    assert.equal(engFresh.getUnitMaxHp('player'), engBaseHuman.getUnitMaxHp('player'));
    assert.equal(engFresh.getUnitAttack('player'), engBaseHuman.getUnitAttack('player'));
    assert.equal(engFresh.getTeamProdMult('player'), engBaseHuman.getTeamProdMult('player'));
    assert.equal(
      engFresh.getNodeCap(engFresh.nodes[0]),
      engBaseHuman.getNodeCap(engBaseHuman.nodes[0])
    );
  });
});

// ============================================================================
// 3. StageRetryBestTracker
// ============================================================================

test('StageRetryBestTracker tracks consecutive attempts, detects new best, and resets on stage change or clear()', () => {
  const tracker = new StageRetryBestTracker();
  assert.equal(tracker.getState(), null);

  const makePeak = (ratio: number): BattlePeakProgress => ({
    isBoss: false,
    bossId: null,
    totalNodes: 8,
    peakPlayerNodes: Math.round(ratio * 8),
    peakControlRatio: ratio,
    minEnemyNodes: 1,
    minEnemyTroops: 10,
    bossCoreStartTroops: 0,
    bossCoreMinTroops: 0,
    bossCoreMinTroopRatio: 1,
    bossCoreCaptured: false,
    bossHasShield: false,
    bossMaxShieldLayers: 0,
    bossMinShieldLayers: 0,
    progressRatio: ratio,
  });

  const a1 = tracker.recordAttempt('run1:1:a1_n1:emerald_valley', makePeak(0.35));
  assert.deepEqual(a1, {
    currentRatio: 0.35,
    bestRatio: 0.35,
    prevBestRatio: 0,
    attemptCount: 1,
    isNewBest: false,
  });

  const a2 = tracker.recordAttempt('run1:1:a1_n1:emerald_valley', makePeak(0.625));
  assert.deepEqual(a2, {
    currentRatio: 0.625,
    bestRatio: 0.625,
    prevBestRatio: 0.35,
    attemptCount: 2,
    isNewBest: true,
  });

  const a3 = tracker.recordAttempt('run1:1:a1_n1:emerald_valley', makePeak(0.5));
  assert.deepEqual(a3, {
    currentRatio: 0.5,
    bestRatio: 0.625,
    prevBestRatio: 0.625,
    attemptCount: 3,
    isNewBest: false,
  });

  // Different mapId on same nodeId resets streak
  const b1 = tracker.recordAttempt('run1:1:a1_n1:autumn_ridge', makePeak(0.25));
  assert.deepEqual(b1, {
    currentRatio: 0.25,
    bestRatio: 0.25,
    prevBestRatio: 0,
    attemptCount: 1,
    isNewBest: false,
  });

  tracker.clear();
  assert.equal(tracker.getState(), null);
});

// ============================================================================
// 4. sound.playInstantRetry()
// ============================================================================

test('sound.playInstantRetry executes cleanly in muted and headless Node environments', () => {
  const prevMuted = sound.muted;
  try {
    sound.muted = false;
    assert.doesNotThrow(() => sound.playInstantRetry());
    sound.muted = true;
    assert.doesNotThrow(() => sound.playInstantRetry());
  } finally {
    sound.muted = prevMuted;
  }
});

// ============================================================================
// Lightweight Fake DOM Infrastructure for RunUIController & createGameApp
// ============================================================================

class FakeClassList {
  private set = new Set<string>();
  constructor(initial = '') {
    this.syncFromString(initial);
  }
  syncFromString(cls: string): void {
    this.set = new Set(cls.split(/\s+/).filter(Boolean));
  }
  toString(): string {
    return [...this.set].join(' ');
  }
  add(...tokens: string[]): void {
    for (const t of tokens) {
      if (t) this.set.add(t);
    }
  }
  remove(...tokens: string[]): void {
    for (const t of tokens) this.set.delete(t);
  }
  toggle(token: string, force?: boolean): boolean {
    const next = force !== undefined ? force : !this.set.has(token);
    if (next) this.set.add(token);
    else this.set.delete(token);
    return next;
  }
  contains(token: string): boolean {
    return this.set.has(token);
  }
}

class FakeElement {
  public tagName: string;
  public id = '';
  public type = '';
  public title = '';
  public disabled = false;
  public dataset: Record<string, string> = {};
  public children: FakeElement[] = [];
  public parentElement: FakeElement | null = null;
  public styleProps = new Map<string, string>();
  public style = {
    background: '',
    borderColor: '',
    transform: '',
    setProperty: (k: string, v: string) => {
      this.styleProps.set(k, v);
    },
    removeProperty: (k: string) => {
      this.styleProps.delete(k);
    },
  };
  public classList = new FakeClassList();
  public attributes = new Map<string, string>();
  public listeners = new Map<string, Array<(ev: unknown) => void>>();
  public offsetWidth = 100;
  public clientWidth = 1280;
  public clientHeight = 720;
  public scrollTop = 0;
  public scrollLeft = 0;
  public scrollHeight = 400;
  public scrollWidth = 800;
  private _innerHTML = '';
  private _textContent = '';
  private _virtualBySelector = new Map<string, FakeElement>();

  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
  }

  get className(): string {
    return this.classList.toString();
  }
  set className(val: string) {
    this.classList.syncFromString(val);
  }

  get textContent(): string {
    const childText = this.children.map((c) => c.textContent).join('');
    const htmlText = this._innerHTML.replace(/<[^>]+>/g, '');
    return (this._textContent || htmlText) + childText;
  }
  set textContent(val: string) {
    this._textContent = String(val ?? '');
    this._innerHTML = '';
    this.children = [];
    this._virtualBySelector.clear();
  }

  get innerHTML(): string {
    const childHtml = this.children.map((c) => c.outerHTML()).join('');
    return this._innerHTML + childHtml;
  }
  set innerHTML(val: string) {
    this._innerHTML = String(val ?? '');
    this._textContent = '';
    this.children = [];
    this._virtualBySelector.clear();
  }

  outerHTML(): string {
    const cls = this.className ? ` class="${this.className}"` : '';
    const id = this.id ? ` id="${this.id}"` : '';
    return `<${this.tagName.toLowerCase()}${id}${cls}>${this.innerHTML || this._textContent}</${this.tagName.toLowerCase()}>`;
  }

  setAttribute(k: string, v: string): void {
    this.attributes.set(k, String(v));
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k: string): string | null {
    return this.attributes.get(k) ?? null;
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  insertAdjacentHTML(_pos: string, html: string): void {
    this._innerHTML += html;
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type)!.push(fn);
  }

  removeEventListener(type: string, fn: (ev: unknown) => void): void {
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx >= 0) list.splice(idx, 1);
  }

  dispatchEvent(ev: Record<string, unknown>): void {
    const type = String(ev.type);
    for (const fn of [...(this.listeners.get(type) ?? [])]) {
      fn(ev);
    }
  }

  click(): void {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', target: this, preventDefault: () => {} });
  }

  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    const visit = (el: FakeElement) => {
      for (const ch of el.children) {
        if (matchesSimpleSelector(ch, selector)) out.push(ch);
        visit(ch);
      }
    };
    visit(this);
    return out;
  }

  querySelector(selector: string): FakeElement | null {
    const direct = this.querySelectorAll(selector)[0];
    if (direct) return direct;
    if (this._innerHTML) {
      const existing = this._virtualBySelector.get(selector);
      if (existing) return existing;
      const clsMatch = selector.startsWith('.') ? selector.slice(1) : null;
      const idMatch = selector.startsWith('#') ? selector.slice(1) : null;
      const matched =
        (clsMatch && new RegExp(`class="[^"]*\\b${clsMatch}\\b`).test(this._innerHTML)) ||
        (idMatch && new RegExp(`id="${idMatch}"`).test(this._innerHTML));
      if (matched) {
        const v = new FakeElement('div');
        if (clsMatch) v.classList.add(clsMatch);
        if (idMatch) v.id = idMatch;
        v.parentElement = this;
        this._virtualBySelector.set(selector, v);
        return v;
      }
    }
    return null;
  }

  closest(selector: string): FakeElement | null {
    for (const part of selector.split(',').map((s) => s.trim()).filter(Boolean)) {
      let cur: FakeElement | null = this;
      while (cur) {
        if (matchesChainSelector(cur, part)) return cur;
        cur = cur.parentElement;
      }
    }
    return null;
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight };
  }

  scrollIntoView(): void {}
}

class FakeCanvasElement extends FakeElement {
  public width = 1280;
  public height = 720;
  private ctxProxy: unknown;
  constructor() {
    super('canvas');
    const noop = () => {};
    const grad = { addColorStop: noop };
    this.ctxProxy = new Proxy(
      {
        canvas: this,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        globalAlpha: 1,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        lineCap: 'butt',
        lineJoin: 'miter',
        shadowBlur: 0,
        shadowColor: '',
        measureText: (t: string) => ({ width: t.length * 7 }),
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        createPattern: () => ({}),
      },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
          return noop;
        },
        set(target, prop, val) {
          (target as Record<PropertyKey, unknown>)[prop] = val;
          return true;
        },
      }
    );
  }
  getContext(type: string) {
    return type === '2d' ? this.ctxProxy : null;
  }
}

class FakeHTMLInputElement extends FakeElement {
  constructor() {
    super('input');
  }
}
class FakeHTMLTextAreaElement extends FakeElement {
  constructor() {
    super('textarea');
  }
}
class FakeHTMLSelectElement extends FakeElement {
  constructor() {
    super('select');
  }
}

function matchesSimpleSelector(el: FakeElement, selector: string): boolean {
  if (selector.startsWith('#')) return el.id === selector.slice(1);
  if (selector.startsWith('.')) return el.classList.contains(selector.slice(1));
  return el.tagName.toLowerCase() === selector.toLowerCase();
}

function matchesChainSelector(el: FakeElement, chain: string): boolean {
  const parts = chain.trim().split(/\s+/);
  const tail = parts[parts.length - 1];
  const notMatch = tail.match(/^(.*):not\(([^)]+)\)$/);
  const base = notMatch ? notMatch[1] : tail;
  const excluded = notMatch ? notMatch[2] : null;
  if (base && !matchesSimpleSelector(el, base)) return false;
  if (excluded && matchesSimpleSelector(el, excluded)) return false;
  if (parts.length === 1) return true;
  let anc = el.parentElement;
  while (anc) {
    if (matchesSimpleSelector(anc, parts[0])) return true;
    anc = anc.parentElement;
  }
  return false;
}

// ============================================================================
// 5. RunUIController.renderSummaryView (36-Floor Progress & Replay CTA)
// ============================================================================

test('RunUIController.renderSummaryView renders 36-floor progress, new-record badge, sprite icons, and replay CTA', () => {
  const origDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) => new FakeElement(tag),
  };

  try {
    const container = new FakeElement('div');
    let replayed: { diff: string; faction: string } | null = null;
    let wentHome = false;

    const ui = new RunUIController(
      container as unknown as HTMLElement,
      {
        onSelectDifficulty: () => {},
        onSelectFaction: () => {},
        onToggleMute: () => false,
        getMuted: () => false,
        onStartNewRunInSlot: () => {},
        onReplaySameFaction: (diff, faction) => {
          replayed = { diff, faction };
        },
        onContinueSaveSlot: () => {},
        onDeleteSaveSlot: () => {},
        onGateTransition: (swap) => swap(),
        onReturnTitle: () => {},
        onPickStarterSpell: () => {},
        onEnterNode: () => {},
        onClaimReward: () => {},
        onResolveCamp: () => {},
        onBuyShopItem: () => {},
        onRerollShop: () => {},
        onLeaveShop: () => {},
        onSelectEventChoice: () => {},
        onFinishEvent: () => {},
        onFinishSummary: () => {
          wentHome = true;
        },
      },
      { platform: 'pc' }
    );

    const run = startNewRun('hard', 'elf');
    run.act = 2;
    run.depth = 5;
    run.currentNodeId = null;
    run.hearts = 0;
    run.phase = 'summary';
    run.outcome = 'defeat'; // stoppedFloor = computeExpeditionFloor(2, 6) = 18

    const meta = createDefaultMetaSave();
    meta.factionFurthestFloor.elf = 18;

    // Case A: stoppedFloor (18) > prevBestFloor (12) -> shows "新纪录"
    ui.renderRunPhase(run, undefined, meta, 12);
    const htmlNew = container.innerHTML;
    assert.match(htmlNew, /class="summary-36-progress"/);
    assert.match(htmlNew, /本次止步位置/);
    assert.match(htmlNew, /18\/36 层/);
    assert.match(htmlNew, /该派系历史最远记录/);
    assert.match(htmlNew, /class="summary-new-record">新纪录</);
    assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(htmlNew), false, 'Must use sprite icons, not raw emojis');

    const replayBtn = container.querySelector('#btn-summary-replay');
    const homeBtn = container.querySelector('#btn-summary-home');
    assert.ok(replayBtn);
    assert.ok(homeBtn);
    assert.ok(replayBtn.classList.contains('primary-btn'));
    assert.match(replayBtn.textContent, /同派系再来一局/);
    assert.ok(homeBtn.classList.contains('secondary-btn'));
    assert.match(homeBtn.textContent, /返回主界/);

    replayBtn.click();
    assert.deepEqual(replayed, { diff: 'hard', faction: 'elf' });
    homeBtn.click();
    assert.equal(wentHome, true);

    // Case B: stoppedFloor (18) <= prevBestFloor (25) -> no "新纪录" badge, best shows 25/36
    meta.factionFurthestFloor.elf = 25;
    ui.renderRunPhase(run, undefined, meta, 25);
    const htmlExisting = container.innerHTML;
    assert.equal(htmlExisting.includes('summary-new-record'), false);
    assert.match(htmlExisting, /25\/36 层/);
  } finally {
    if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = origDoc;
  }
});

// ============================================================================
// 6. App-level Instant Retry, Shortcuts, & Summary Replay Integration
// ============================================================================

async function withAppHarness(
  platform: 'pc' | 'mobile',
  fn: (ctx: {
    elements: Map<string, FakeElement>;
    runShell: FakeElement;
    windowDispatch: (ev: Record<string, unknown>) => void;
    stepFrame: (ms?: number) => void;
    advanceTimers: (ms: number) => Promise<void>;
    gateRunCalls: Array<unknown>;
    instantRetrySounds: number[];
    engineResetCalls: number[];
    cleanup: () => void;
  }) => Promise<void>
): Promise<void> {
  const origWin = (globalThis as Record<string, unknown>).window;
  const origDoc = (globalThis as Record<string, unknown>).document;
  const origElement = (globalThis as Record<string, unknown>).Element;
  const origInput = (globalThis as Record<string, unknown>).HTMLInputElement;
  const origTextarea = (globalThis as Record<string, unknown>).HTMLTextAreaElement;
  const origSelect = (globalThis as Record<string, unknown>).HTMLSelectElement;
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const origImg = (globalThis as Record<string, unknown>).Image;
  const origRAF = globalThis.requestAnimationFrame;
  const origCAF = globalThis.cancelAnimationFrame;
  const origST = globalThis.setTimeout;
  const origCT = globalThis.clearTimeout;
  const origPerfNow = performance.now.bind(performance);
  const origGateRun = GateTransitionController.prototype.run;
  const origPlayInstantRetry = sound.playInstantRetry;
  const origEngineReset = GameEngine.prototype.reset;
  const im = import.meta as unknown as { env?: { DEV?: boolean; BASE_URL?: string } };
  const origImportMetaEnv = im.env;
  im.env = { DEV: false, BASE_URL: './' };

  const storage = createMemoryStorage();
  const elements = new Map<string, FakeElement>();
  const register = (id: string, el?: FakeElement) => {
    const node = el ?? new FakeElement('div');
    node.id = id;
    elements.set(id, node);
    return node;
  };

  const appRoot = register('app');
  const topBar = register('top-bar');
  const pDot = new FakeElement('span');
  pDot.className = 'dot blue';
  const eDot = new FakeElement('span');
  eDot.className = 'dot red';
  const e2Dot = new FakeElement('span');
  e2Dot.className = 'dot orange';
  topBar.appendChild(pDot);
  topBar.appendChild(eDot);
  topBar.appendChild(e2Dot);

  register('game-canvas', new FakeCanvasElement());
  register('map-label');
  register('hud-depth');
  register('hud-hearts');
  register('hud-hearts-val');
  register('hud-gold');
  register('hud-gold-val');
  register('stat-player');
  register('stat-enemy');
  register('stat-enemy2-wrap');
  register('stat-enemy2');
  register('stat-timer');
  register('haste-pill');
  register('stat-haste');
  register('altar-pill');
  register('stat-altar');
  register('enemy-boost-pill');
  register('stat-enemy-boost');
  register('affix-bar');
  register('battle-relics-bar');
  register('boss-hud-banner');
  register('btn-speed', new FakeElement('button'));
  register('btn-pause', new FakeElement('button'));
  register('btn-mute', new FakeElement('button'));
  register('btn-menu', new FakeElement('button'));
  register('btn-resume-inline', new FakeElement('button'));
  register('pause-banner');
  register('node-inspector');
  register('toast');
  register('spells-dock');
  const runShell = register('run-shell');
  register('stage-wrap');

  const pauseModal = register('battle-pause-modal');
  pauseModal.classList.add('hidden');
  register('pause-modal-meta');
  register('btn-pause-resume', new FakeElement('button'));
  register('btn-pause-surrender', new FakeElement('button'));
  register('btn-pause-title', new FakeElement('button'));

  const resultModal = register('result-modal');
  resultModal.classList.add('hidden');
  const resultCard = new FakeElement('div');
  resultCard.className = 'modal-card result-card';
  resultCard.appendChild(register('result-icon'));
  resultCard.appendChild(register('result-title'));
  resultCard.appendChild(register('result-subtitle'));
  resultCard.appendChild(register('result-hearts-badge'));
  resultCard.appendChild(register('result-stats'));
  const soClose = register('result-so-close');
  soClose.classList.add('hidden');
  resultCard.appendChild(soClose);
  const modalActions = new FakeElement('div');
  modalActions.className = 'modal-actions';
  const btnMenu = register('btn-result-menu', new FakeElement('button'));
  const btnRetry = register('btn-result-retry', new FakeElement('button'));
  modalActions.appendChild(btnMenu);
  modalActions.appendChild(btnRetry);
  resultCard.appendChild(modalActions);
  resultModal.appendChild(resultCard);

  const rootDocEl = new FakeElement('html');
  const bodyEl = new FakeElement('body');
  bodyEl.appendChild(appRoot);

  const winListeners = new Map<string, Array<(ev: unknown) => void>>();
  let now = 1000;
  performance.now = () => now;
  let nextTimerId = 1;
  const timers = new Map<number, { at: number; cb: () => void }>();
  let nextRafId = 1;
  const rafCbs = new Map<number, (ts: number) => void>();

  const fakeSetTimeout = ((cb: () => void, ms = 0) => {
    const id = nextTimerId++;
    timers.set(id, { at: now + ms, cb });
    return id;
  }) as unknown as typeof setTimeout;
  const fakeClearTimeout = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  (globalThis as Record<string, unknown>).Element = FakeElement;
  (globalThis as Record<string, unknown>).HTMLInputElement = FakeHTMLInputElement;
  (globalThis as Record<string, unknown>).HTMLTextAreaElement = FakeHTMLTextAreaElement;
  (globalThis as Record<string, unknown>).HTMLSelectElement = FakeHTMLSelectElement;
  (globalThis as Record<string, unknown>).localStorage = storage;
  (globalThis as Record<string, unknown>).Image = class FakeImage {
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    public decoding = '';
    public complete = true;
    public naturalWidth = 64;
    public naturalHeight = 64;
    public width = 64;
    public height = 64;
    private _src = '';
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      queueMicrotask(() => this.onload?.());
    }
  };
  (globalThis as Record<string, unknown>).window = {
    location: { href: 'http://localhost:5175/' },
    devicePixelRatio: 1,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type)!.push(fn);
    },
    removeEventListener: (type: string, fn: (ev: unknown) => void) => {
      const arr = winListeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
  };
  (globalThis as Record<string, unknown>).document = {
    baseURI: 'http://localhost:5175/',
    documentElement: rootDocEl,
    body: bodyEl,
    getElementById: (id: string) => elements.get(id) ?? null,
    querySelector: (sel: string) => {
      if (sel === '#top-bar .dot.blue') return pDot;
      if (sel === '#top-bar .dot.red') return eDot;
      if (sel === '#top-bar .dot.orange') return e2Dot;
      return null;
    },
    createElement: (tag: string) => {
      if (tag.toLowerCase() === 'canvas') return new FakeCanvasElement();
      return new FakeElement(tag);
    },
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
  };
  globalThis.setTimeout = fakeSetTimeout;
  globalThis.clearTimeout = fakeClearTimeout;
  globalThis.requestAnimationFrame = ((cb: (ts: number) => void) => {
    const id = nextRafId++;
    rafCbs.set(id, cb);
    return id;
  }) as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = ((id: number) => {
    rafCbs.delete(id);
  }) as typeof cancelAnimationFrame;

  const gateRunCalls: Array<unknown> = [];
  GateTransitionController.prototype.run = function (onSwap) {
    gateRunCalls.push(onSwap);
    return origGateRun.call(this, onSwap);
  };

  const instantRetrySounds: number[] = [];
  sound.playInstantRetry = function () {
    instantRetrySounds.push(1);
    return origPlayInstantRetry.call(this);
  };

  let lastEngine: GameEngine | null = null;
  const engineResetCalls: number[] = [];
  GameEngine.prototype.reset = function (baseMap, config) {
    lastEngine = this;
    engineResetCalls.push(1);
    return origEngineReset.call(this, baseMap, config);
  };

  const advanceTimers = async (ms: number) => {
    const target = now + ms;
    while (true) {
      for (let i = 0; i < 8; i++) {
        await Promise.resolve();
      }
      let nextId: number | null = null;
      let nextAt = Infinity;
      for (const [id, t] of timers) {
        if (t.at <= target && t.at < nextAt) {
          nextAt = t.at;
          nextId = id;
        }
      }
      if (nextId === null) break;
      const entry = timers.get(nextId)!;
      timers.delete(nextId);
      now = entry.at;
      entry.cb();
      for (let i = 0; i < 8; i++) {
        await Promise.resolve();
      }
    }
    now = target;
  };

  const stepFrame = (ms = 140) => {
    const entries = [...rafCbs.entries()];
    rafCbs.clear();
    now += ms;
    for (const [, cb] of entries) {
      cb(now);
    }
  };

  const handle = createGameApp({
    platform,
    viewport: DEFAULT_PC_VIEWPORT,
    runUIAdapter: { platform },
  });

  const cleanup = () => {
    handle.destroy();
    GateTransitionController.prototype.run = origGateRun;
    sound.playInstantRetry = origPlayInstantRetry;
    GameEngine.prototype.reset = origEngineReset;
    if (origImportMetaEnv === undefined) delete im.env;
    else im.env = origImportMetaEnv;
    if (origWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = origWin;
    if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = origDoc;
    if (origElement === undefined) delete (globalThis as Record<string, unknown>).Element;
    else (globalThis as Record<string, unknown>).Element = origElement;
    if (origInput === undefined) delete (globalThis as Record<string, unknown>).HTMLInputElement;
    else (globalThis as Record<string, unknown>).HTMLInputElement = origInput;
    if (origTextarea === undefined) delete (globalThis as Record<string, unknown>).HTMLTextAreaElement;
    else (globalThis as Record<string, unknown>).HTMLTextAreaElement = origTextarea;
    if (origSelect === undefined) delete (globalThis as Record<string, unknown>).HTMLSelectElement;
    else (globalThis as Record<string, unknown>).HTMLSelectElement = origSelect;
    if (origStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else (globalThis as Record<string, unknown>).localStorage = origStorage;
    if (origImg === undefined) delete (globalThis as Record<string, unknown>).Image;
    else (globalThis as Record<string, unknown>).Image = origImg;
    globalThis.requestAnimationFrame = origRAF;
    globalThis.cancelAnimationFrame = origCAF;
    globalThis.setTimeout = origST;
    globalThis.clearTimeout = origCT;
    performance.now = origPerfNow;
  };

  try {
    // Helper exposed via getter on lastEngine? Pass elements + helpers directly
    await fn({
      elements,
      runShell,
      windowDispatch: (ev) => {
        const list = winListeners.get(String(ev.type)) ?? [];
        for (const l of [...list]) l(ev);
      },
      stepFrame,
      advanceTimers,
      gateRunCalls,
      instantRetrySounds,
      engineResetCalls,
      cleanup,
    });
    void lastEngine;
  } finally {
    cleanup();
  }
}

test('App-level Instant Retry (btnResultRetry, btnPauseSurrender), PC R/Enter shortcut, & Summary Replay', async () => {
  await withAppHarness('pc', async (h) => {
    const {
      elements,
      runShell,
      windowDispatch,
      stepFrame,
      advanceTimers,
      gateRunCalls,
      instantRetrySounds,
      engineResetCalls,
    } = h;

    // 1. Navigate Title -> Saves -> Slot 0 -> Start Run -> Pick Starter Spell -> Enter 1st Battle (all cross-scene use gate.run)
    const homePlayBtn = runShell.querySelector('#btn-menu-start');
    assert.ok(homePlayBtn);
    homePlayBtn.click();
    await advanceTimers(1300);

    const slot0Card = runShell.querySelector('.kr-save-slot-card');
    assert.ok(slot0Card);
    slot0Card.click();
    await advanceTimers(1300);

    const startRunBtn = runShell.querySelector('#btn-start-new-run');
    assert.ok(startRunBtn);
    const gateCountBeforeStart = gateRunCalls.length;
    startRunBtn.click();
    assert.equal(gateRunCalls.length, gateCountBeforeStart + 1);
    await advanceTimers(1300);

    // Starter spell 3-pick
    const spellBtn = runShell.querySelector('.starter-spell-card');
    assert.ok(spellBtn);
    spellBtn.click();
    await advanceTimers(1300);

    // Enter first reachable battle node on the map
    const battleNodeBtn = runShell.querySelectorAll('.map-node-btn').find((b) => !b.disabled);
    assert.ok(battleNodeBtn);
    battleNodeBtn.click();
    await advanceTimers(1400);
    await Promise.resolve();

    const resultModal = elements.get('result-modal')!;
    const resultSoClose = elements.get('result-so-close')!;
    const pauseModal = elements.get('battle-pause-modal')!;
    const btnResultRetry = elements.get('btn-result-retry')!;
    const btnResultMenu = elements.get('btn-result-menu')!;
    const btnPauseSurrender = elements.get('btn-pause-surrender')!;

    // Normal battle R/Enter must NOT trigger retry while resultModal is hidden
    const resetsBeforeBattleKey = engineResetCalls.length;
    windowDispatch({ type: 'keydown', code: 'KeyR', key: 'r', preventDefault: () => {} });
    windowDispatch({ type: 'keydown', code: 'Enter', key: 'Enter', preventDefault: () => {} });
    assert.equal(engineResetCalls.length, resetsBeforeBattleKey);

    // 2. Capture active engine via GameEngine.prototype.step spy for clean defeat trigger
    let capturedEngine: GameEngine | null = null;
    const origStep = GameEngine.prototype.step;
    GameEngine.prototype.step = function (dt: number) {
      capturedEngine = this;
      return origStep.call(this, dt);
    };
    try {
      stepFrame(140);
    } finally {
      GameEngine.prototype.step = origStep;
    }
    assert.ok(capturedEngine, 'Expected active GameEngine inside tick()');

    // Force defeat with hearts remaining (3 -> 2)
    capturedEngine!.devForceResult('defeat');
    stepFrame(50);
    stepFrame(50);
    stepFrame(50);

    assert.equal(resultModal.classList.contains('hidden'), false);
    assert.equal(resultSoClose.classList.contains('hidden'), false);
    assert.match(resultSoClose.innerHTML, /最高推进进度/);
    assert.match(resultSoClose.innerHTML, /本次峰值/);

    // 3. Click btnResultRetry -> synchronous <0.3s instant reset, NO gate.run, plays instantRetry sound
    const gateCountBeforeRetry = gateRunCalls.length;
    const resetCountBeforeRetry = engineResetCalls.length;
    const soundCountBeforeRetry = instantRetrySounds.length;
    const t0 = performance.now();
    btnResultRetry.click();
    const dtMs = performance.now() - t0;

    assert.ok(dtMs < 300, `Instant retry took too long: ${dtMs}ms`);
    assert.equal(gateRunCalls.length, gateCountBeforeRetry, 'Instant retry must NOT invoke gate.run');
    assert.equal(engineResetCalls.length, resetCountBeforeRetry + 1);
    assert.equal(instantRetrySounds.length, soundCountBeforeRetry + 1);
    assert.equal(resultModal.classList.contains('hidden'), true);
    assert.equal(resultSoClose.classList.contains('hidden'), true);

    // 4. Test pause surrender with hearts > 0 (2 -> 1) -> also synchronous instant restart, NO gate.run
    const gateBeforeSurrender = gateRunCalls.length;
    const resetsBeforeSurrender = engineResetCalls.length;
    const soundsBeforeSurrender = instantRetrySounds.length;
    btnPauseSurrender.click();
    assert.equal(gateRunCalls.length, gateBeforeSurrender);
    assert.equal(engineResetCalls.length, resetsBeforeSurrender + 1);
    assert.equal(instantRetrySounds.length, soundsBeforeSurrender + 1);
    assert.match(elements.get('hud-hearts-val')!.textContent, /1\/3/);

    // Wait — hearts is now 1/3, so one more defeat in engine tick would drop hearts to 0 -> summary!
    // Before losing the last heart, test PC keyboard shortcuts by stepping back into a fresh 3-heart run?
    // Actually let's finish this run into summary first (hearts 1 -> 0 -> gate.run -> summary -> onReplaySameFaction)!
    capturedEngine!.devForceResult('defeat');
    const gateBeforeGameOver = gateRunCalls.length;
    stepFrame(50);
    stepFrame(50);
    stepFrame(50);
    assert.equal(gateRunCalls.length, gateBeforeGameOver + 1, 'Game-over transition must use gate.run');
    await advanceTimers(1300);

    assert.equal(runShell.classList.contains('hidden'), false);
    assert.match(runShell.innerHTML, /summary-36-progress/);
    const replaySummaryBtn = runShell.querySelector('#btn-summary-replay');
    assert.ok(replaySummaryBtn);

    // Click #btn-summary-replay -> gate.run -> lands directly in starter_spell phase (same faction & diff)
    const gateBeforeReplay = gateRunCalls.length;
    replaySummaryBtn.click();
    assert.equal(gateRunCalls.length, gateBeforeReplay + 1, 'Summary replay must use gate.run');
    await advanceTimers(1300);
    assert.match(runShell.innerHTML, /starter-spell-card/, 'Summary replay must enter starter_spell 3-pick');

    // Enter battle again on new run (3 hearts) to test PC R / Enter shortcut & retry >= 2 best marker
    runShell.querySelector('.starter-spell-card')!.click();
    await advanceTimers(1300);
    runShell.querySelectorAll('.map-node-btn').find((b) => !b.disabled)!.click();
    await advanceTimers(1400);
    await Promise.resolve();

    const origStep2 = GameEngine.prototype.step;
    GameEngine.prototype.step = function (dt: number) {
      capturedEngine = this;
      return origStep2.call(this, dt);
    };
    try {
      stepFrame(140);
    } finally {
      GameEngine.prototype.step = origStep2;
    }

    // Attempt 1 defeat -> open resultModal
    capturedEngine!.devForceResult('defeat');
    stepFrame(50);
    stepFrame(50);
    stepFrame(50);
    assert.equal(resultModal.classList.contains('hidden'), false);

    // Guarded cases that must NOT trigger shortcut:
    // a) isComposing / keyCode 229
    const resetsGuard = engineResetCalls.length;
    windowDispatch({ type: 'keydown', code: 'KeyR', key: 'r', isComposing: true, preventDefault: () => {} });
    windowDispatch({ type: 'keydown', code: 'Enter', key: 'Enter', keyCode: 229, preventDefault: () => {} });
    assert.equal(engineResetCalls.length, resetsGuard);

    // b) typing in input element
    windowDispatch({
      type: 'keydown',
      code: 'KeyR',
      key: 'r',
      target: new FakeHTMLInputElement(),
      preventDefault: () => {},
    });
    assert.equal(engineResetCalls.length, resetsGuard);

    // c) Enter when #btn-result-menu has focus
    windowDispatch({
      type: 'keydown',
      code: 'Enter',
      key: 'Enter',
      target: btnResultMenu,
      preventDefault: () => {},
    });
    assert.equal(engineResetCalls.length, resetsGuard);

    // d) pauseModal open
    pauseModal.classList.remove('hidden');
    windowDispatch({ type: 'keydown', code: 'KeyR', key: 'r', preventDefault: () => {} });
    assert.equal(engineResetCalls.length, resetsGuard);
    pauseModal.classList.add('hidden');

    // Now valid KeyR -> instant retry!
    let rPrevented = false;
    windowDispatch({
      type: 'keydown',
      code: 'KeyR',
      key: 'r',
      preventDefault: () => {
        rPrevented = true;
      },
    });
    assert.equal(rPrevented, true);
    assert.equal(engineResetCalls.length, resetsGuard + 1);
    assert.equal(resultModal.classList.contains('hidden'), true);

    // Attempt 2 defeat -> shows best marker on retry >= 2, then test Enter shortcut!
    capturedEngine!.devForceResult('defeat');
    stepFrame(50);
    stepFrame(50);
    stepFrame(50);
    assert.equal(resultModal.classList.contains('hidden'), false);
    assert.match(resultSoClose.innerHTML, /result-so-close-best-marker/);

    let enterPrevented = false;
    const resetsBeforeEnter = engineResetCalls.length;
    windowDispatch({
      type: 'keydown',
      code: 'Enter',
      key: 'Enter',
      target: btnRetryRef(elements),
      preventDefault: () => {
        enterPrevented = true;
      },
    });
    assert.equal(enterPrevented, true);
    assert.equal(engineResetCalls.length, resetsBeforeEnter + 1);
    assert.equal(resultModal.classList.contains('hidden'), true);
  });

  // Mobile platform must NOT trigger R / Enter instant retry shortcut
  await withAppHarness('mobile', async (h) => {
    const { elements, runShell, windowDispatch, stepFrame, advanceTimers, engineResetCalls } = h;
    runShell.querySelector('#btn-menu-start')!.click();
    await advanceTimers(1300);
    runShell.querySelector('.kr-save-slot-card')!.click();
    await advanceTimers(1300);
    runShell.querySelector('#btn-start-new-run')!.click();
    await advanceTimers(1300);
    runShell.querySelector('.starter-spell-card')!.click();
    await advanceTimers(1300);
    runShell.querySelectorAll('.map-node-btn').find((b) => !b.disabled)!.click();
    await advanceTimers(1400);
    await Promise.resolve();

    let capturedEngine: GameEngine | null = null;
    const origStep = GameEngine.prototype.step;
    GameEngine.prototype.step = function (dt: number) {
      capturedEngine = this;
      return origStep.call(this, dt);
    };
    try {
      stepFrame(140);
    } finally {
      GameEngine.prototype.step = origStep;
    }

    capturedEngine!.devForceResult('defeat');
    stepFrame(50);
    stepFrame(50);
    stepFrame(50);
    assert.equal(elements.get('result-modal')!.classList.contains('hidden'), false);

    const resetsBefore = engineResetCalls.length;
    windowDispatch({ type: 'keydown', code: 'KeyR', key: 'r', preventDefault: () => {} });
    windowDispatch({ type: 'keydown', code: 'Enter', key: 'Enter', preventDefault: () => {} });
    assert.equal(engineResetCalls.length, resetsBefore, 'Mobile must ignore R/Enter instant retry shortcut');
  });
});

function btnRetryRef(elements: Map<string, FakeElement>): FakeElement {
  return elements.get('btn-result-retry')!;
}

// ============================================================================
// 7. Dual-Platform HTML / CSS & Production Build Compliance
// ============================================================================

test('Dual-platform HTML, CSS isolation, compact landscape rules, and dist output compliance', () => {
  const pcHtml = fs.readFileSync(path.join(REPO_ROOT, 'apps', 'pc', 'index.html'), 'utf8');
  const mobHtml = fs.readFileSync(path.join(REPO_ROOT, 'apps', 'mobile', 'index.html'), 'utf8');
  const sharedCss = fs.readFileSync(
    path.join(REPO_ROOT, 'packages', 'core', 'src', 'styles', 'shared.css'),
    'utf8'
  );
  const mobileCss = fs.readFileSync(
    path.join(REPO_ROOT, 'apps', 'mobile', 'src', 'style.css'),
    'utf8'
  );

  // Both HTMLs must place #result-so-close directly above .modal-actions inside #result-modal
  const soCloseOrderRe =
    /<div class="result-so-close hidden" id="result-so-close"><\/div>\s*<div class="modal-actions">/;
  assert.match(pcHtml, soCloseOrderRe);
  assert.match(mobHtml, soCloseOrderRe);

  // PC has .pc-key-hint inside #btn-result-retry; Mobile does not
  assert.match(pcHtml, /id="btn-result-retry"[\s\S]*?<span class="pc-key-hint">\[R \/ Enter\]<\/span>/);
  assert.equal(mobHtml.includes('pc-key-hint'), false);

  // shared.css must NEVER contain html.mobile-landscape-* selectors
  assert.equal(
    /html\.mobile-landscape-/.test(sharedCss),
    false,
    'shared.css must remain free of html.mobile-landscape-* selectors'
  );

  // mobile style.css must include compact landscape overrides for result & summary cards
  const requiredCompactSelectors = [
    /html\.mobile-landscape-compact\s+\.result-card\b/,
    /html\.mobile-landscape-compact\s+#result-so-close\b/,
    /html\.mobile-landscape-compact\s+\.summary-card\b/,
    /html\.mobile-landscape-compact\s+\.summary-36-progress\b/,
    /html\.mobile-landscape-compact\s+\.summary-stats-grid\b/,
    /html\.mobile-landscape-compact\s+\.summary-actions\b/,
  ];
  for (const re of requiredCompactSelectors) {
    assert.match(mobileCss, re);
  }

  // Production dist outputs (when present) must have zero devUI residue
  for (const distDir of [
    path.join(REPO_ROOT, 'dist'),
    path.join(REPO_ROOT, 'dist', 'mobile'),
  ]) {
    if (!fs.existsSync(distDir)) continue;
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      for (const file of fs.readdirSync(assetsDir)) {
        if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
        const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        assert.equal(content.includes('dev-fab-btn'), false, `Found dev-fab-btn in ${distDir}/${file}`);
        assert.equal(content.includes('dev-drawer'), false, `Found dev-drawer in ${distDir}/${file}`);
      }
    }
  }
});
