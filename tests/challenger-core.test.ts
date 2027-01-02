import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ALL_ELITE_AFFIX_IDS,
  getEliteAffixDef,
} from '../packages/core/src/affixes';
import { BattlePreloadGuard } from '../packages/core/src/app';
import { BOSS_LORE_LIST } from '../packages/core/src/codexData';
import { MAX_ACTIVE_SOLDIERS, NODE_CONFIG } from '../packages/core/src/constants';
import { GameEngine } from '../packages/core/src/engine';
import {
  ACTIVE_RUN_STORAGE_KEY,
  buildBattleConfig,
  enterNode,
  generateExpeditionGraph,
  handleBattleDefeat,
  loadSaveSlot,
  pickStarterSpell,
  startNewRun,
} from '../packages/core/src/expedition';
import {
  ALL_FACTION_IDS,
  getCrownIconUrl,
  getFactionDef,
  pickOpposingFactions,
} from '../packages/core/src/factions';
import { GateTransitionController } from '../packages/core/src/gateTransition';
import { InputController } from '../packages/core/src/input';
import { MAPS } from '../packages/core/src/maps';
import { RELIC_LIST } from '../packages/core/src/relics';
import { computeEnemyBoost } from '../packages/core/src/runData';
import type { BattleConfig } from '../packages/core/src/runTypes';
import { ALL_SPELL_IDS, getSpellDef, getSpellIconUrl, getSpellSpec } from '../packages/core/src/spells';
import { SpriteStore } from '../packages/core/src/sprites';
import type { SceneryKind } from '../packages/core/src/types';
import { VfxRenderer } from '../packages/core/src/vfx';

const REPO_ROOT = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());
const SPRITES_DIR = path.join(REPO_ROOT, 'packages', 'assets', 'sprites');

function spriteExistsOnDisk(url: string): boolean {
  const clean = url.split(/[?#]/)[0].replace(/^\.?\//, '').replace(/^sprites\//, '');
  return fs.existsSync(path.join(SPRITES_DIR, ...clean.split('/')));
}

async function flushMicrotasks(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

function withFakeTimers<T>(fn: (advance: (ms: number) => Promise<void>) => Promise<T>): Promise<T> {
  const origWin = (globalThis as Record<string, unknown>).window;
  const origST = globalThis.setTimeout;
  const origCT = globalThis.clearTimeout;

  let now = 1000;
  let nextId = 1;
  const timers = new Map<number, { at: number; cb: () => void }>();

  const fakeST = ((cb: () => void, ms = 0) => {
    const id = nextId++;
    timers.set(id, { at: now + ms, cb });
    return id;
  }) as unknown as typeof setTimeout;

  const fakeCT = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  (globalThis as Record<string, unknown>).window = { setTimeout: fakeST, clearTimeout: fakeCT };
  globalThis.setTimeout = fakeST;
  globalThis.clearTimeout = fakeCT;

  const advance = async (ms: number) => {
    const target = now + ms;
    while (true) {
      let pick: number | null = null;
      let minAt = Infinity;
      for (const [id, entry] of timers) {
        if (entry.at <= target && entry.at < minAt) {
          minAt = entry.at;
          pick = id;
        }
      }
      if (pick === null) break;
      const entry = timers.get(pick)!;
      timers.delete(pick);
      now = entry.at;
      entry.cb();
      await flushMicrotasks();
    }
    now = target;
  };

  return fn(advance).finally(() => {
    (globalThis as Record<string, unknown>).window = origWin;
    globalThis.setTimeout = origST;
    globalThis.clearTimeout = origCT;
  });
}

test('Challenger Probe 1: GateTransitionController handles mid-close, mid-open, triple async swaps, errors & missing requestIdleCallback', async () => {
  const origDoc = (globalThis as Record<string, unknown>).document;
  const origImg = (globalThis as Record<string, unknown>).Image;
  const origRIC = (globalThis as Record<string, unknown>).requestIdleCallback;
  const origErr = console.error;
  console.error = () => {};

  const preloaded: string[] = [];
  (globalThis as Record<string, unknown>).Image = class {
    public decoding = '';
    private _src = '';
    set src(v: string) {
      this._src = v;
      preloaded.push(v);
    }
    get src() {
      return this._src;
    }
  };

  const classes = new Set<string>();
  const root = {
    id: '',
    className: '',
    classList: {
      add: (...a: string[]) => a.forEach((x) => classes.add(x)),
      remove: (...a: string[]) => a.forEach((x) => classes.delete(x)),
      contains: (x: string) => classes.has(x),
    },
    innerHTML: '',
    offsetWidth: 100,
    setAttribute: () => {},
  };

  (globalThis as Record<string, unknown>).document = {
    getElementById: () => null,
    createElement: () => root,
  };
  delete (globalThis as Record<string, unknown>).requestIdleCallback;

  try {
    await withFakeTimers(async (advance) => {
      const gate = new GateTransitionController({ appendChild: () => {} } as unknown as HTMLElement);
      assert.equal(preloaded.length, 0);
      await advance(120);
      assert.deepEqual(preloaded, ['sprites/ui/gate_left.webp', 'sprites/ui/gate_right.webp']);

      // Mid-close interruption + triple concurrent async swaps resolving out of order
      const ran: string[] = [];
      let resolve2!: () => void;
      let resolve3!: () => void;
      gate.run(() => {
        ran.push('swap1-must-not-run');
      });
      await advance(200); // mid-close (< 500ms)
      assert.equal(ran.length, 0);

      gate.run(() => {
        ran.push('swap2');
        return new Promise<void>((res) => {
          resolve2 = res;
        });
      });
      gate.run(() => {
        ran.push('swap3');
        return new Promise<void>((res) => {
          resolve3 = res;
        });
      });
      assert.deepEqual(ran, ['swap2', 'swap3']);
      assert.equal(classes.has('is-loading'), true);

      // Stale swap2 settles early -> must NOT open or clear busy
      resolve2();
      await flushMicrotasks();
      await advance(300);
      assert.equal(classes.has('is-opening'), false);
      assert.equal(gate.isBusy(), true);

      // Current swap3 settles -> opens after HOLD_MS
      resolve3();
      await flushMicrotasks();
      await advance(250);
      assert.equal(classes.has('is-opening'), true);

      // Mid-open interruption -> resets is-opening, executes swap4, completes cleanly
      let swap4Ran = false;
      gate.run(() => {
        swap4Ran = true;
      });
      assert.equal(swap4Ran, true);
      assert.equal(classes.has('is-opening'), false);
      assert.equal(classes.has('is-closed'), true);
      await advance(250);
      assert.equal(classes.has('is-opening'), true);
      await advance(550);
      assert.equal(gate.isBusy(), false);
      assert.equal(classes.has('is-active'), false);

      // Error recovery: sync throw & async reject must not leave gate stuck busy
      gate.run(() => {
        throw new Error('sync swap failure');
      });
      await advance(1400);
      assert.equal(gate.isBusy(), false);

      gate.run(() => Promise.reject(new Error('async swap failure')));
      await advance(1400);
      assert.equal(gate.isBusy(), false);
      assert.equal(classes.has('is-loading'), false);
    });
  } finally {
    console.error = origErr;
    (globalThis as Record<string, unknown>).document = origDoc;
    (globalThis as Record<string, unknown>).Image = origImg;
    if (origRIC === undefined) {
      delete (globalThis as Record<string, unknown>).requestIdleCallback;
    } else {
      (globalThis as Record<string, unknown>).requestIdleCallback = origRIC;
    }
  }
});

test('Challenger Probe 2a: VfxRenderer.getVfxSprite() triggers 0 Image allocations/loads across 60 calls after terminal failure', async () => {
  const origImg = (globalThis as Record<string, unknown>).Image;
  const origWarn = console.warn;
  console.warn = () => {};

  let imageAllocations = 0;
  let srcAssignments = 0;
  let failMode: 'onerror' | 'zeroWidth' = 'onerror';

  (globalThis as Record<string, unknown>).Image = class {
    public decoding = '';
    public complete = false;
    public naturalWidth = 0;
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    private _src = '';
    constructor() {
      imageAllocations++;
    }
    set src(v: string) {
      this._src = v;
      srcAssignments++;
      queueMicrotask(() => {
        this.complete = true;
        this.naturalWidth = 0;
        if (failMode === 'onerror') this.onerror?.();
        else this.onload?.();
      });
    }
    get src() {
      return this._src;
    }
  };

  try {
    const vfx = new VfxRenderer();
    await vfx.preloadForBattle(['meteor'], null);
    const allocsAfterErr = imageAllocations;
    const loadsAfterErr = srcAssignments;
    for (let i = 0; i < 60; i++) {
      assert.equal(vfx.getVfxSprite('meteor_rock'), null);
    }
    assert.equal(imageAllocations, allocsAfterErr);
    assert.equal(srcAssignments, loadsAfterErr);

    failMode = 'zeroWidth';
    await vfx.preloadForBattle(['frost_nova'], null);
    const allocsAfterZero = imageAllocations;
    const loadsAfterZero = srcAssignments;
    for (let i = 0; i < 60; i++) {
      assert.equal(vfx.getVfxSprite('ice_cluster'), null);
    }
    assert.equal(imageAllocations, allocsAfterZero);
    assert.equal(srcAssignments, loadsAfterZero);
  } finally {
    console.warn = origWarn;
    (globalThis as Record<string, unknown>).Image = origImg;
  }
});

test('Challenger Probe 2b: Every SpriteStore.preloadForBattle URL & core module sprite ref resolves to a real .webp in packages/assets/sprites/', async () => {
  // 1. Static core data module refs (maps, factions, spells, relics, affixes, codexData)
  const missingStatic: string[] = [];
  const checkStatic = (url: string) => {
    if (!spriteExistsOnDisk(url)) missingStatic.push(url);
  };

  const sceneryKinds: SceneryKind[] = [
    'tree_oak',
    'tree_cluster',
    'pine',
    'bush',
    'rock_large',
    'rock_pair',
    'fence',
    'flowers',
  ];
  for (const m of MAPS) {
    checkStatic(`sprites/terrain/grass_${m.theme}.webp`);
    for (const k of sceneryKinds) {
      const themed =
        ['tree_oak', 'tree_cluster', 'pine', 'bush'].includes(k) ||
        (['rock_large', 'rock_pair', 'fence'].includes(k) && m.theme.startsWith('boss_'));
      const assetTheme = themed ? m.theme : 'meadow';
      const file = assetTheme === 'meadow' ? k : `${k}_${assetTheme}`;
      checkStatic(`sprites/scenery/${file}.webp`);
    }
  }
  for (const f of ALL_FACTION_IDS) {
    const def = getFactionDef(f);
    checkStatic(def.icon);
    for (const frame of [0, 1, 2]) checkStatic(`sprites/units/${def.unitSpriteKey}_${frame}.webp`);
  }
  for (const d of ['casual', 'standard', 'hard', 'master'] as const) checkStatic(getCrownIconUrl(d));
  for (const s of ALL_SPELL_IDS) {
    checkStatic(getSpellDef(s).icon);
    checkStatic(getSpellIconUrl(s));
  }
  for (const r of RELIC_LIST) checkStatic(`sprites/relics/${r.id}.webp`);
  for (const a of ALL_ELITE_AFFIX_IDS) checkStatic(getEliteAffixDef(a).icon);
  for (const b of BOSS_LORE_LIST) {
    checkStatic(b.terrainBg);
    checkStatic(b.coreImg);
    checkStatic(b.vfxImg);
    for (const g of b.guardImgs) checkStatic(g);
    for (const sc of b.sceneryImgs) checkStatic(sc);
    for (const frame of [0, 1, 2]) checkStatic(`${b.unitPrefix}_${frame}.webp`);
  }
  assert.deepEqual(missingStatic, [], `Missing static sprite refs: ${missingStatic.join(', ')}`);

  // 2. Runtime SpriteStore.preloadForBattle & VfxRenderer.preloadForBattle URLs must ALL exist on disk
  const origImg = (globalThis as Record<string, unknown>).Image;
  const origWarn = console.warn;
  console.warn = () => {};
  const missingRuntime = new Set<string>();

  (globalThis as Record<string, unknown>).Image = class {
    public decoding = '';
    public complete = false;
    public naturalWidth = 0;
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    private _src = '';
    set src(v: string) {
      this._src = v;
      const clean = v.split('?')[0];
      const ok = spriteExistsOnDisk(clean);
      if (!ok) missingRuntime.add(clean);
      this.complete = true;
      this.naturalWidth = ok ? 64 : 0;
      queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.()));
    }
    get src() {
      return this._src;
    }
  };

  try {
    for (const bp of MAPS) {
      for (const playerFaction of ALL_FACTION_IDS) {
        const store = new SpriteStore();
        const engine = new GameEngine(bp);
        engine.reset(bp, {
          act: 1,
          faction: playerFaction,
          mapId: bp.id,
          difficulty: 'standard',
          nodeType: bp.bossId ? 'boss' : 'battle',
          depth: 1,
          enemyFactions: bp.bossId ? undefined : pickOpposingFactions(playerFaction, bp.enemies.length, 42),
          bossId: bp.bossId,
          equippedSpells: ['holy_shield', 'meteor'],
          spellLevels: { holy_shield: 1, meteor: 1 },
          relicIds: [],
          enemyBoost: { hpAttackMult: 1, prodMult: 1, startTroopBonus: 0, label: '', escalationTier: 0 },
        });
        engine.scenery = sceneryKinds.map((kind, i) => ({ kind, x: 40 + i * 16, y: 40, scale: 1 }));
        await store.preloadForBattle(engine);
      }
    }

    const vfx = new VfxRenderer();
    await vfx.preloadForBattle(ALL_SPELL_IDS, null);
    for (const b of ['frost_queen', 'void_lord', 'obsidian_tyrant'] as const) {
      await vfx.preloadForBattle([], b);
    }
  } finally {
    console.warn = origWarn;
    (globalThis as Record<string, unknown>).Image = origImg;
  }

  assert.deepEqual(
    [...missingRuntime].sort(),
    [],
    `SpriteStore/VfxRenderer requested missing .webp files: ${[...missingRuntime].sort().join(', ')}`
  );
});

test('Challenger Probe 3: BattlePreloadGuard async race, Spell Echo 40% floor boundary (all 12 spells), & Expedition v2 DAG/defeat invariance', async () => {
  // 3A. Stale-token async resolution race
  const guard = new BattlePreloadGuard();
  const committed: string[] = [];
  const runPreload = async (delayMs: number, id: string) => {
    const token = guard.begin();
    await new Promise((r) => setTimeout(r, delayMs));
    if (!guard.isCurrent(token)) return false;
    guard.finish(token);
    committed.push(id);
    return true;
  };
  const [resSlow, resFast] = await Promise.all([runPreload(35, 'stale'), runPreload(5, 'fresh')]);
  assert.equal(resSlow, false);
  assert.equal(resFast, true);
  assert.deepEqual(committed, ['fresh']);
  assert.equal(guard.isPreloading, false);

  // 3B. Spell Echo exact 40% floor and < 40% floor across all 12 spells x 3 levels
  const bp = MAPS.find((m) => m.id === 'emerald_valley')!;
  for (const sp of ALL_SPELL_IDS) {
    const lv1Cd = getSpellSpec(sp, 1).baseCooldown;
    const exactFloor = lv1Cd * 0.4;
    for (const lv of [1, 2, 3] as const) {
      const triggerSp = sp === 'harvest_horn' ? 'blood_fury' : 'harvest_horn';
      const engine = new GameEngine(bp);
      engine.reset(bp, {
        act: 1,
        faction: 'human',
        mapId: bp.id,
        difficulty: 'standard',
        nodeType: 'battle',
        depth: 1,
        enemyFactions: ['orc'],
        equippedSpells: [sp, triggerSp],
        spellLevels: { [sp]: lv, [triggerSp]: 1 },
        relicIds: ['spell_echo'],
        enemyBoost: { hpAttackMult: 1, prodMult: 1, startTroopBonus: 0, label: '', escalationTier: 0 },
      });
      const targetSlot = engine.spells.find((s) => s.id === sp)!;
      const triggerSlot = engine.spells.find((s) => s.id === triggerSp)!;

      // Exact baseCd * 0.40 -> Spell Echo exempts from 40% floor and reduces by 5s
      targetSlot.cooldownRemaining = exactFloor;
      assert.equal(engine.castSpell(triggerSp, { x: 640, y: 360 }).ok, true);
      assert.ok(Math.abs(targetSlot.cooldownRemaining - Math.max(0, exactFloor - 5)) < 1e-9);

      // Strictly < baseCd * 0.40 -> Spell Echo reduces down to 0s
      triggerSlot.cooldownRemaining = 0;
      targetSlot.cooldownRemaining = Math.max(0.5, exactFloor - 1.0);
      const expected = Math.max(0, targetSlot.cooldownRemaining - 5);
      assert.equal(engine.castSpell(triggerSp, { x: 640, y: 360 }).ok, true);
      assert.ok(Math.abs(targetSlot.cooldownRemaining - expected) < 1e-9);
    }
  }

  // 3C. Expedition v2 DAG invariants & v1 rejection & elite defeat retry invariance
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const memStorage = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => memStorage.get(k) ?? null,
    setItem: (k: string, v: string) => memStorage.set(k, v),
    removeItem: (k: string) => memStorage.delete(k),
  };

  try {
    memStorage.set(
      'mini_realm_wars_active_run_v1',
      JSON.stringify({ version: 1, phase: 'map', difficulty: 'standard', nodes: [] })
    );
    assert.equal(loadSaveSlot(0), null);

    for (const faction of ALL_FACTION_IDS) {
      for (const act of [1, 2, 3] as const) {
        const nodes = generateExpeditionGraph('hard', act, faction);
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const inDeg = new Map(nodes.map((n) => [n.id, 0]));
        for (const n of nodes) {
          for (const nextId of n.nextIds) {
            const target = byId.get(nextId)!;
            assert.ok(target);
            assert.equal(target.depth, n.depth + 1);
            inDeg.set(nextId, (inDeg.get(nextId) ?? 0) + 1);
          }
        }
        for (const n of nodes) {
          if (n.depth > 1) assert.ok((inDeg.get(n.id) ?? 0) > 0);
          if (n.depth < 12) assert.ok(n.nextIds.length > 0);
        }
      }
    }

    let run = startNewRun('master', 'undead');
    run = pickStarterSpell(run, run.starterSpellChoices[0]);
    const elite = run.nodes.find((n) => n.type === 'elite')!;
    run = enterNode(run, elite.id, true);
    const boostBefore = computeEnemyBoost(run.act, 'elite', run.elitesCleared, run.bossesCleared);
    const afterDefeat = handleBattleDefeat(run, {
      elapsed: 25,
      playerSent: 15,
      roadClashKills: 3,
      nodesCaptured: 1,
      spellsCast: 1,
      upgradesDone: 0,
    });
    assert.equal(afterDefeat.hearts, 2);
    assert.equal(afterDefeat.elitesCleared, 0);
    assert.equal(afterDefeat.bossesCleared, 0);
    assert.equal(afterDefeat.stats.retriesUsed, 1);
    assert.deepEqual(buildBattleConfig(afterDefeat, elite).enemyBoost, boostBefore);
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = origStorage;
    }
  }
});

function makeProbeBattleConfig(mapId: string, overrides: Partial<BattleConfig> = {}): BattleConfig {
  const bp = MAPS.find((m) => m.id === mapId)!;
  const isBoss =
    bp.id === 'eternal_winter_keep' || bp.id === 'rift_throne' || bp.id === 'obsidian_citadel';
  return {
    act: 1,
    faction: 'human',
    mapId,
    difficulty: 'standard',
    nodeType: isBoss ? 'boss' : 'battle',
    depth: 1,
    enemyFactions: isBoss ? undefined : pickOpposingFactions('human', bp.enemies.length, 42),
    equippedSpells: ['holy_shield', 'meteor'],
    spellLevels: { holy_shield: 1, meteor: 1 },
    relicIds: [],
    enemyBoost: { hpAttackMult: 1, prodMult: 1, startTroopBonus: 0, label: '', escalationTier: 0 },
    ...overrides,
  };
}

test('Challenger Probe 4: Boss combat mechanics across all 3 bosses (Frost Queen, Void Lord, Obsidian Tyrant)', () => {
  const DT = 1 / 60;

  // 1) Frost Queen: blizzard freezes non-shortcut roads, frost_nova pauses timer, bossCore capture clears hazard
  {
    const bp = MAPS.find((m) => m.id === 'eternal_winter_keep')!;
    const eng = new GameEngine(bp);
    eng.reset(
      bp,
      makeProbeBattleConfig('eternal_winter_keep', {
        act: 1,
        bossId: 'frost_queen',
        equippedSpells: ['holy_shield', 'frost_nova'],
      })
    );
    const core = eng.getBossCoreNode()!;
    assert.equal(eng.getNodeCap(core), 110);
    assert.equal(eng.getNodeDefenseMult(core), 1.65);

    for (let i = 0; i < Math.ceil(12.1 * 60); i++) eng.step(DT);
    assert.ok(eng.pendingSpells.some((p) => p.spellId === 'boss_blizzard'));

    for (let i = 0; i < Math.ceil(2.1 * 60); i++) eng.step(DT);
    assert.ok(eng.frozenRoads.length >= 1 && eng.frozenRoads.length <= 2);
    for (const fr of eng.frozenRoads) {
      assert.equal(eng.edgeMap.get(fr.edgeId)?.isShortcut ?? false, false);
    }

    const timerBefore = eng.bossBlizzardTimer;
    assert.equal(eng.castSpell('frost_nova', { x: core.x, y: core.y }).ok, true);
    assert.ok(core.frozenTimer > 0);
    for (let i = 0; i < 60; i++) eng.step(DT);
    assert.equal(eng.bossBlizzardTimer, timerBefore);
  }

  // 2) Void Lord: rift spawns 10 troops (5 with 1 anchor), dual anchors trigger backlash & freeze core
  {
    const bp = MAPS.find((m) => m.id === 'rift_throne')!;
    const eng = new GameEngine(bp);
    eng.reset(bp, makeProbeBattleConfig('rift_throne', { act: 2, bossId: 'void_lord' }));
    const core = eng.getBossCoreNode()!;
    assert.equal(eng.getNodeCap(core), 125);
    assert.equal(eng.getNodeDefenseMult(core), 1.7);

    for (let i = 0; i < Math.ceil(11.1 * 60); i++) eng.step(DT);
    assert.equal(eng.voidRifts.length, 1);
    assert.equal(eng.voidRifts[0].spawnCount, 10);

    const beforeEnemies = eng.soldiers.filter((s) => s.team === 'enemy1').length;
    for (let i = 0; i < Math.ceil(3.1 * 60); i++) eng.step(DT);
    const afterEnemies = eng.soldiers.filter((s) => s.team === 'enemy1').length;
    assert.ok(afterEnemies >= beforeEnemies + 10);

    const anchors = eng.nodes.filter((n) => n.isBossAnchor);
    assert.equal(anchors.length, 2);

    const dropCaptureSieger = (targetId: string) => {
      const target = eng.nodeMap.get(targetId)!;
      target.garrisonHp = 1;
      eng.soldiers.push({
        id: 90000 + eng.soldiers.length,
        team: 'player',
        edgeId: eng.edges[0].id,
        fromNodeId: 'p_main',
        toNodeId: targetId,
        routeRest: [],
        progress: 1,
        lateralOffset: 0,
        siegeAngle: 0,
        mode: 'sieging',
        hp: 34,
        maxHp: 34,
        attack: 999,
        attackSpeed: 2,
        attackCooldown: 0,
        moveSpeed: 100,
        meleeRange: 24,
        spawnAge: 0,
        chargeUsed: false,
        stunTimer: 0,
        damageReductionTimer: 0,
        phase: 0,
        swingTimer: 0,
        hitFlash: 0,
        slowTimer: 0,
        fromSupply: false,
      });
    };

    dropCaptureSieger(anchors[0].id);
    eng.step(DT);
    assert.equal(anchors[0].team, 'player');

    eng.bossRiftTimer = 0.01;
    eng.step(DT);
    assert.equal(eng.voidRifts[0]?.spawnCount, 5);

    const coreHpBefore = core.garrisonHp;
    dropCaptureSieger(anchors[1].id);
    eng.step(DT);
    assert.equal(anchors[1].team, 'player');
    assert.equal(eng.voidRifts.length, 0);
    assert.ok(core.garrisonHp < coreHpBefore);
    assert.ok(core.frozenTimer >= 3.4);
  }

  // 3) Obsidian Tyrant: 3 shield layers, seal altar shatter + dual resonance + holy_shield meteor block
  {
    const bp = MAPS.find((m) => m.id === 'obsidian_citadel')!;
    const eng = new GameEngine(bp);
    eng.reset(
      bp,
      makeProbeBattleConfig('obsidian_citadel', {
        act: 3,
        bossId: 'obsidian_tyrant',
        equippedSpells: ['holy_shield', 'meteor'],
      })
    );
    const core = eng.getBossCoreNode()!;
    assert.equal(eng.getNodeCap(core), 140);
    assert.equal(core.bossShieldLayers, 3);

    const seals = eng.nodes.filter((n) => n.isBossSealAltar);
    assert.equal(seals.length, 2);

    const dropCaptureSieger = (targetId: string) => {
      const target = eng.nodeMap.get(targetId)!;
      target.garrisonHp = 1;
      eng.soldiers.push({
        id: 95000 + eng.soldiers.length,
        team: 'player',
        edgeId: eng.edges[0].id,
        fromNodeId: 'p_main',
        toNodeId: targetId,
        routeRest: [],
        progress: 1,
        lateralOffset: 0,
        siegeAngle: 0,
        mode: 'sieging',
        hp: 34,
        maxHp: 34,
        attack: 999,
        attackSpeed: 2,
        attackCooldown: 0,
        moveSpeed: 100,
        meleeRange: 24,
        spawnAge: 0,
        chargeUsed: false,
        stunTimer: 0,
        damageReductionTimer: 0,
        phase: 0,
        swingTimer: 0,
        hitFlash: 0,
        slowTimer: 0,
        fromSupply: false,
      });
    };

    dropCaptureSieger(seals[0].id);
    eng.step(DT);
    assert.equal(seals[0].team, 'player');
    assert.equal(core.bossShieldLayers, 2);

    dropCaptureSieger(seals[1].id);
    eng.step(DT);
    assert.equal(seals[1].team, 'player');
    assert.equal(core.bossShieldLayers, 1);

    for (let i = 0; i < Math.ceil(1.25 * 60); i++) eng.step(DT);
    assert.equal(core.bossShieldLayers, 0);

    eng.bossMeteorTimer = 0.01;
    eng.step(DT);
    const pendingMeteor = eng.pendingSpells.find((p) => p.spellId === 'boss_meteor');
    assert.ok(pendingMeteor);
    const targetNode = eng.nodeMap.get(pendingMeteor.targetNodeId!)!;
    assert.equal(eng.castSpell('holy_shield', { x: targetNode.x, y: targetNode.y }, targetNode.id).ok, true);
    const hpWithShield = targetNode.garrisonHp;
    for (let i = 0; i < Math.ceil(2.9 * 60); i++) eng.step(DT);
    assert.ok(targetNode.garrisonHp >= hpWithShield);
  }
});

test('Challenger Probe 5: Supply line 2-node reverse, no-bypass routing, and 3-node anti-loop invariant', () => {
  const bp = MAPS.find((m) => m.id === 'emerald_valley')!;
  const eng = new GameEngine(bp);
  eng.reset(bp, makeProbeBattleConfig('emerald_valley', { relicIds: ['golden_postroad'] }));

  // 2-node reverse replaces A->B with B->A
  assert.equal(eng.setSupplyLine('p_main', 'p_top', 'player'), true);
  assert.equal(eng.setSupplyLine('p_top', 'p_main', 'player'), true);
  assert.equal(eng.supplyLines.length, 1);
  assert.equal(eng.supplyLines[0].fromNodeId, 'p_top');
  assert.equal(eng.supplyLines[0].toNodeId, 'p_main');

  // Strict no-bypass: dragging from p_main to neutral m_fort redirects through m_west
  const resolved = eng.resolveDispatchRoute('p_main', 'm_fort', 'player');
  assert.ok(resolved);
  assert.equal(resolved.effectiveTargetId, 'm_west');
  assert.equal(resolved.redirected, true);

  // Multi-hop supply line A->B through intermediate friendly node stops dispatching if intermediate turns enemy
  eng.supplyLines = [];
  const mWest = eng.nodeMap.get('m_west')!;
  mWest.team = 'player';
  mWest.garrisonHp = 10 * eng.getUnitMaxHp('player');
  assert.equal(eng.setSupplyLine('p_main', 'm_west', 'player'), true);
  mWest.team = 'enemy1';
  eng.step(1 / 60);
  assert.equal(eng.supplyLines.length, 0);

  // Anti-loop invariant: 3 friendly nodes must NOT form a closed directed cycle A -> B -> C -> A
  eng.supplyLines = [];
  const unitHp = eng.getUnitMaxHp('player');
  for (const id of ['p_main', 'p_top', 'p_bot']) {
    const n = eng.nodeMap.get(id)!;
    n.type = 'tower'; // 0 natural production
    n.garrisonHp = 20 * unitHp;
    n.troops = 20;
  }
  assert.equal(eng.setSupplyLine('p_main', 'p_top', 'player'), true);
  assert.equal(eng.setSupplyLine('p_top', 'p_bot', 'player'), true);
  eng.setSupplyLine('p_bot', 'p_main', 'player');

  // Check whether supplyLines has a directed cycle
  const adj = new Map<string, string>();
  for (const l of eng.supplyLines) {
    if (l.team === 'player') adj.set(l.fromNodeId, l.toNodeId);
  }
  let hasCycle = false;
  for (const start of adj.keys()) {
    const seen = new Set<string>();
    let cur: string | undefined = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      cur = adj.get(cur);
    }
    if (cur === start) {
      hasCycle = true;
      break;
    }
  }
  assert.equal(
    hasCycle,
    false,
    `Supply lines formed a closed loop (${eng.supplyLines.map((l) => `${l.fromNodeId}->${l.toNodeId}`).join(', ')})`
  );
});

test('Challenger Probe 6: Multi-node chain-select dispatch must include 2nd friendly node on fast swipe and direct target move', () => {
  const bp = MAPS.find((m) => m.id === 'emerald_valley')!;

  const runSwipeScenario = (withFrameTickOnSecondNode: boolean) => {
    const eng = new GameEngine(bp);
    const listeners = new Map<string, Array<(e: unknown) => void>>();
    const fakeCanvas = {
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type)!.push(fn);
      },
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        right: 1280,
        bottom: 720,
        width: 1280,
        height: 720,
      }),
      setPointerCapture: () => {},
    } as unknown as HTMLCanvasElement;

    const input = new InputController(fakeCanvas, eng, {
      onToast: () => {},
      onInspect: () => {},
      onSpellArmChange: () => {},
    });
    input.updateViewport(1280, 720);

    const emit = (type: string, x: number, y: number) => {
      const ev = { button: 0, pointerId: 1, clientX: x, clientY: y, preventDefault: () => {} };
      for (const fn of listeners.get(type) ?? []) fn(ev);
    };

    const pMain = eng.nodeMap.get('p_main')!;
    const pTop = eng.nodeMap.get('p_top')!;
    const mWest = eng.nodeMap.get('m_west')!;

    emit('pointerdown', pMain.x, pMain.y);
    emit('pointermove', pTop.x, pTop.y);
    if (withFrameTickOnSecondNode) {
      input.update(1 / 60);
    }
    emit('pointermove', mWest.x, mWest.y);
    emit('pointerup', mWest.x, mWest.y);

    return eng.dispatchStreams.map((s) => s.fromNodeId).sort();
  };

  assert.deepEqual(
    runSwipeScenario(false),
    ['p_main', 'p_top'],
    'Fast single-frame chain-select dropped p_top'
  );
  assert.deepEqual(
    runSwipeScenario(true),
    ['p_main', 'p_top'],
    'Direct friendly->target chain-select dropped p_top'
  );
});

test('Challenger Probe 7: MAX_ACTIVE_SOLDIERS soft cap & relic stacking interactions', () => {
  const bp = MAPS.find((m) => m.id === 'crown_of_ashes')!;
  const eng = new GameEngine(bp);
  eng.reset(
    bp,
    makeProbeBattleConfig('crown_of_ashes', {
      act: 3,
      faction: 'human',
      equippedSpells: ['holy_shield', 'meteor'],
      spellLevels: { holy_shield: 1, meteor: 3 },
      relicIds: [
        'sapper_shovel',
        'chronicle_grimoire',
        'arcane_hourglass',
        'spell_echo',
        'twin_sigil',
        'arcane_aftershock',
        'thunder_tower_core',
        'twin_crossbow',
        'venom_arrows',
      ],
    })
  );

  // 1) Human (-20%) + Sapper Shovel (0.85x) upgrade cost stacking
  const pHome = eng.nodeMap.get('p_home')!;
  const pS = eng.nodeMap.get('p_s')!;
  assert.equal(eng.getUpgradeCost(pHome), Math.ceil(NODE_CONFIG.camp.upgradeCosts[0] * 0.8 * 0.85)); // 11
  assert.equal(eng.getUpgradeCost(pS), Math.ceil(NODE_CONFIG.tower.upgradeCosts[0] * 0.8 * 0.85)); // 9

  // 2) Twin Sigil (4th cast empowered) + Chronicle Grimoire (first cast 60% refund) + Arcane Aftershock (+2 troops)
  const troopsBefore = eng.getNodeDisplayTroops(pHome);
  assert.equal(eng.castSpell('meteor', { x: 840, y: 495 }).ok, true);
  assert.equal(eng.getNodeDisplayTroops(pHome), troopsBefore + 2);
  const meteorSlot = eng.spells.find((s) => s.id === 'meteor')!;
  const meteorLv1Cd = getSpellSpec('meteor', 1).baseCooldown;
  // First cast gets 60% refund from Chronicle Grimoire (40% of actualCd)
  assert.ok(meteorSlot.cooldownRemaining <= meteorLv1Cd * 0.4 + 1e-6);

  // Cast 2, 3, 4 -> 4th cast empowered by Twin Sigil
  assert.equal(eng.isNextSpellEmpowered(), false);
  meteorSlot.cooldownRemaining = 0;
  assert.equal(eng.castSpell('meteor', { x: 840, y: 495 }).ok, true);
  meteorSlot.cooldownRemaining = 0;
  assert.equal(eng.castSpell('meteor', { x: 840, y: 495 }).ok, true);
  assert.equal(eng.isNextSpellEmpowered(), true);
  assert.equal(eng.castSpell('holy_shield', { x: pHome.x, y: pHome.y }, pHome.id).ok, true);
  assert.equal(eng.isNextSpellEmpowered(), false);
  // Twin Sigil empowered Lv.1 Holy Shield duration = 6.0 * 1.4 = 8.4s
  assert.ok(Math.abs(pHome.shieldTimer - 8.4) < 1e-6);

  // 3) Thunder Tower Core (+25% range) & Twin Crossbow (3rd shot fires 2 projectiles)
  assert.equal(eng.getTowerRange(pS), NODE_CONFIG.tower.towerRange![0] * 1.25);

  // 4) MAX_ACTIVE_SOLDIERS (500) soft cap under massive multi-node dispatch stream stress
  eng.devGrantPlayerTroops(1200);
  eng.dispatchSquad('p_home', 'm_sw', 'player');
  eng.dispatchSquad('p_w', 'o_nw', 'player');
  eng.dispatchSquad('p_s', 'm_w', 'player');
  for (let i = 0; i < 600; i++) {
    eng.step(1 / 60);
    assert.ok(
      eng.soldiers.length <= MAX_ACTIVE_SOLDIERS,
      `Soldiers exceeded soft cap: ${eng.soldiers.length} > ${MAX_ACTIVE_SOLDIERS}`
    );
  }
});

test('Challenger Probe 8: Savedata v2 legacy migration & corrupted phase payload rejection', () => {
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const mem = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
  };

  try {
    // 1) Legacy ACTIVE_RUN_STORAGE_KEY migrates to slot 0 & fills missing faction -> 'human'
    const baseRun = startNewRun('standard', 'human');
    baseRun.phase = 'map';
    baseRun.equippedSpells = ['holy_shield', 'meteor'];
    baseRun.spellLevels = { holy_shield: 1, meteor: 1 };
    const legacyObj = JSON.parse(JSON.stringify(baseRun)) as Record<string, unknown>;
    delete legacyObj.faction;
    mem.clear();
    mem.set(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(legacyObj));

    const migrated = loadSaveSlot(0);
    assert.ok(migrated);
    assert.equal(migrated.faction, 'human');
    assert.equal(mem.has(ACTIVE_RUN_STORAGE_KEY), false);

    // 2) Corrupted shop / reward / event payloads must be rejected (null), not loaded into UI
    const corruptShop = JSON.parse(JSON.stringify(baseRun)) as typeof baseRun;
    corruptShop.phase = 'shop';
    corruptShop.pendingShop = {
      nodeId: corruptShop.nodes[0].id,
      rerollCost: -50,
      rerollCount: 0,
      items: [null as unknown as NonNullable<typeof corruptShop.pendingShop>['items'][number]],
    };
    mem.set('mini_realm_wars_save_slot_0', JSON.stringify(corruptShop));
    assert.equal(loadSaveSlot(0), null, 'Corrupted shop save with negative rerollCost & null item must be rejected');

    const corruptReward = JSON.parse(JSON.stringify(baseRun)) as typeof baseRun;
    corruptReward.phase = 'reward';
    corruptReward.pendingRewards = [null as unknown as typeof corruptReward.pendingRewards[number]];
    mem.set('mini_realm_wars_save_slot_0', JSON.stringify(corruptReward));
    assert.equal(loadSaveSlot(0), null, 'Corrupted reward save with null item must be rejected');
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = origStorage;
    }
  }
});

test('Challenger Probe 9: Subpath VITE_BASE_PATH initializes CSS background variables under PC & Mobile subpaths', () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'mrw-subpath-css-'));
  try {
    const pcOut = path.join(tmpOut, 'pc');
    const mobileOut = path.join(tmpOut, 'mobile');
    const viteBin = path.join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

    execFileSync(process.execPath, [viteBin, 'build', 'apps/pc', '--outDir', pcOut, '--emptyOutDir'], {
      cwd: REPO_ROOT,
      env: { ...process.env, VITE_BASE_PATH: '/mini-realm-wars/' },
      stdio: 'pipe',
    });
    execFileSync(process.execPath, [viteBin, 'build', 'apps/mobile', '--outDir', mobileOut, '--emptyOutDir'], {
      cwd: REPO_ROOT,
      env: { ...process.env, VITE_BASE_PATH: '/mini-realm-wars/mobile/' },
      stdio: 'pipe',
    });

    const readAssetsText = (dir: string) => {
      const assetsDir = path.join(dir, 'assets');
      return fs
        .readdirSync(assetsDir)
        .filter((f) => f.endsWith('.js'))
        .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8'))
        .join('\n');
    };

    const pcJs = readAssetsText(pcOut);
    const mobileJs = readAssetsText(mobileOut);

    assert.ok(pcJs.includes('"/mini-realm-wars/"'), 'PC bundle missing baked BASE_URL /mini-realm-wars/');
    assert.ok(mobileJs.includes('"/mini-realm-wars/mobile/"'), 'Mobile bundle missing baked BASE_URL /mini-realm-wars/mobile/');

    for (const bg of ['title_backdrop.webp', 'starter_backdrop.webp', 'map_act1.webp', 'map_act2.webp', 'map_act3.webp']) {
      assert.ok(pcJs.includes(`sprites/ui/${bg}`), `PC bundle missing subpath bg ${bg}`);
      assert.ok(mobileJs.includes(`sprites/ui/${bg}`), `Mobile bundle missing subpath bg ${bg}`);
    }
    for (const cssVar of ['--kr-bg-title', '--kr-bg-starter', '--kr-bg-map-1', '--kr-bg-map-2', '--kr-bg-map-3']) {
      assert.ok(pcJs.includes(cssVar), `PC bundle missing CSS var ${cssVar}`);
      assert.ok(mobileJs.includes(cssVar), `Mobile bundle missing CSS var ${cssVar}`);
    }
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});
