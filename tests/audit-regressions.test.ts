import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_ELITE_AFFIX_IDS, getEliteAffixIconUrl } from '../packages/core/src/affixes';
import { BattlePreloadGuard } from '../packages/core/src/app';
import { BGM_CATALOG, SoundEngine } from '../packages/core/src/audio';
import { BOSS_LORE_LIST } from '../packages/core/src/codexData';
import { evaluateCodexSwipe } from '../packages/core/src/codexUI';
import { GameEngine } from '../packages/core/src/engine';
import { loadSaveSlot, startNewRun } from '../packages/core/src/expedition';
import { ALL_FACTION_IDS, getCrownIconUrl, getFactionIconUrl } from '../packages/core/src/factions';
import { GateTransitionController } from '../packages/core/src/gateTransition';
import { MAPS } from '../packages/core/src/maps';
import { getMedalIconUrl, MEDAL_DEFINITIONS } from '../packages/core/src/meta';
import { RELIC_LIST } from '../packages/core/src/relics';
import { ALL_SPELL_IDS, getSpellIconUrl } from '../packages/core/src/spells';
import { SpriteStore } from '../packages/core/src/sprites';
import type { SceneryKind, TerrainTheme } from '../packages/core/src/types';
import {
  getUiIconUrl,
  inferToastIconFromText,
  type UiIconId,
  type UiIconSemanticAlias,
  type UiIconShortId,
} from '../packages/core/src/uiIcons';
import { VfxRenderer } from '../packages/core/src/vfx';

const REPO_ROOT = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());
const SPRITES_DIR = path.join(REPO_ROOT, 'packages', 'assets', 'sprites');

function createClassList() {
  const set = new Set<string>();
  return {
    add: (...cls: string[]) => cls.forEach((c) => set.add(c)),
    remove: (...cls: string[]) => cls.forEach((c) => set.delete(c)),
    contains: (c: string) => set.has(c),
    snapshot: () => [...set],
  };
}

function withFakeTimers<T>(fn: (advance: (ms: number) => Promise<void>) => Promise<T>): Promise<T> {
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;

  let now = 1000;
  let nextTimerId = 1;
  const timers = new Map<number, { at: number; cb: () => void }>();

  const fakeSetTimeout = ((cb: () => void, ms = 0) => {
    const id = nextTimerId++;
    timers.set(id, { at: now + ms, cb });
    return id;
  }) as unknown as typeof setTimeout;

  const fakeClearTimeout = ((id: number) => {
    timers.delete(id);
  }) as unknown as typeof clearTimeout;

  (globalThis as Record<string, unknown>).window = {
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
  };
  globalThis.setTimeout = fakeSetTimeout;
  globalThis.clearTimeout = fakeClearTimeout;

  const advance = async (ms: number) => {
    const target = now + ms;
    while (true) {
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
      await Promise.resolve();
    }
    now = target;
  };

  return fn(advance).finally(() => {
    (globalThis as Record<string, unknown>).window = origWindow;
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  });
}

test('Audit A3: GateTransitionController runToken isolates concurrent async swaps & Safari-safe door preload', async () => {
  const origDoc = (globalThis as Record<string, unknown>).document;
  const origImg = (globalThis as Record<string, unknown>).Image;
  const origRIC = (globalThis as Record<string, unknown>).requestIdleCallback;

  const createdImages: Array<{ src: string; decoding: string }> = [];
  class FakeImage {
    public src = '';
    public decoding = '';
    constructor() {
      createdImages.push(this);
    }
  }

  const root = {
    id: '',
    className: '',
    classList: createClassList(),
    innerHTML: '',
    offsetWidth: 100,
    setAttribute: () => {},
  };

  (globalThis as Record<string, unknown>).document = {
    getElementById: () => null,
    createElement: () => root,
  };
  (globalThis as Record<string, unknown>).Image = FakeImage;

  try {
    // 1) Safari path: requestIdleCallback undefined -> falls back to setTimeout cleanly
    delete (globalThis as Record<string, unknown>).requestIdleCallback;
    await withFakeTimers(async (advance) => {
      const mountParent = { appendChild: () => {} } as unknown as HTMLElement;
      const gate = new GateTransitionController(mountParent);
      assert.equal(createdImages.length, 0);
      await advance(150);
      assert.equal(createdImages.length, 2);
      assert.deepEqual(
        createdImages.map((i) => i.src),
        ['sprites/ui/gate_left.webp', 'sprites/ui/gate_right.webp']
      );
      assert.ok(createdImages.every((i) => i.decoding === 'async'));

      // 2) Concurrent async runToken guard
      let resolveA!: () => void;
      const promiseA = new Promise<void>((res) => {
        resolveA = res;
      });
      let bExecuted = false;

      gate.run(() => promiseA);
      assert.equal(gate.isBusy(), true);
      // Reach closed state where promiseA is awaited
      await advance(520);
      assert.equal(root.classList.contains('is-loading'), true);

      // Interrupt with fast sync swap B while asyncA is still pending
      gate.run(() => {
        bExecuted = true;
      });
      assert.equal(bExecuted, true);
      assert.equal(gate.isBusy(), true);

      // Now stale asyncA resolves — must NOT clear busy or interfere with B's HOLD_MS/OPEN_MS!
      resolveA();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(gate.isBusy(), true);
      assert.equal(root.classList.contains('is-opening'), false);

      // Advance past B's HOLD_MS (220ms) -> B enters is-opening
      await advance(250);
      assert.equal(root.classList.contains('is-opening'), true);
      assert.equal(gate.isBusy(), true);

      // Advance past B's OPEN_MS (530ms) -> gate finishes cleanly
      await advance(550);
      assert.equal(gate.isBusy(), false);
      assert.equal(root.classList.contains('is-active'), false);
    });

    // 3) Modern browser path: requestIdleCallback is used when present
    createdImages.length = 0;
    let ricCalled = false;
    (globalThis as Record<string, unknown>).requestIdleCallback = (cb: () => void) => {
      ricCalled = true;
      cb();
      return 1;
    };
    await withFakeTimers(async () => {
      const mountParent = { appendChild: () => {} } as unknown as HTMLElement;
      new GateTransitionController(mountParent);
      assert.equal(ricCalled, true);
      assert.equal(createdImages.length, 2);
    });
  } finally {
    (globalThis as Record<string, unknown>).document = origDoc;
    (globalThis as Record<string, unknown>).Image = origImg;
    if (origRIC === undefined) {
      delete (globalThis as Record<string, unknown>).requestIdleCallback;
    } else {
      (globalThis as Record<string, unknown>).requestIdleCallback = origRIC;
    }
  }
});

test('Audit A4: VfxRenderer getVfxSprite is read-only & terminal error evicts cache for next battle retry', async () => {
  const origImg = (globalThis as Record<string, unknown>).Image;
  const loadLog: string[] = [];
  let shouldFail = true;

  class MockVfxImage {
    public decoding = '';
    public complete = false;
    public naturalWidth = 0;
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    private _src = '';

    set src(value: string) {
      this._src = value;
      loadLog.push(value);
      queueMicrotask(() => {
        if (shouldFail) {
          this.complete = true;
          this.naturalWidth = 0;
          this.onerror?.();
        } else {
          this.complete = true;
          this.naturalWidth = 64;
          this.onload?.();
        }
      });
    }
    get src() {
      return this._src;
    }
  }

  (globalThis as Record<string, unknown>).Image = MockVfxImage;
  try {
    const vfx = new VfxRenderer();

    // Calling getVfxSprite in render before preload must initiate ZERO fetches (no 60fps retry storm)
    for (let frame = 0; frame < 60; frame++) {
      assert.equal(vfx.getVfxSprite('meteor_rock'), null);
    }
    assert.equal(loadLog.length, 0);

    // Battle 1 preload fails terminally (initial + 1 retry = 2 attempts) and evicts key
    await vfx.preloadForBattle(['meteor'], null);
    const meteorLoadsBattle1 = loadLog.filter((u) => u.includes('meteor_rock')).length;
    assert.equal(meteorLoadsBattle1, 2);
    assert.equal(vfx.getVfxSprite('meteor_rock'), null);

    // Subsequent render frames STILL trigger zero fetches
    for (let frame = 0; frame < 60; frame++) {
      assert.equal(vfx.getVfxSprite('meteor_rock'), null);
    }
    assert.equal(loadLog.filter((u) => u.includes('meteor_rock')).length, 2);

    // Battle 2 recovers and retries successfully
    shouldFail = false;
    await vfx.preloadForBattle(['meteor'], null);
    assert.equal(loadLog.filter((u) => u.includes('meteor_rock')).length, 3);
    assert.ok(vfx.getVfxSprite('meteor_rock') !== null);
  } finally {
    (globalThis as Record<string, unknown>).Image = origImg;
  }
});

test('Audit A8 & A1: BOSS_SCENERY loads meadow in Act 2/3, 234 WebP-only sprites, and 0 missing Codex/runtime sprites', async () => {
  const origImg = (globalThis as Record<string, unknown>).Image;
  const requestedUrls: string[] = [];

  class SuccessImage {
    public decoding = '';
    public complete = false;
    public naturalWidth = 0;
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    private _src = '';

    set src(value: string) {
      this._src = value;
      requestedUrls.push(value);
      queueMicrotask(() => {
        this.complete = true;
        this.naturalWidth = 64;
        this.onload?.();
      });
    }
    get src() {
      return this._src;
    }
  }

  (globalThis as Record<string, unknown>).Image = SuccessImage;
  try {
    const act2Map = MAPS.find((m) => m.theme === 'autumn')!;
    const act3Map = MAPS.find((m) => m.theme === 'highland')!;

    for (const bp of [act2Map, act3Map]) {
      const store = new SpriteStore();
      requestedUrls.length = 0;
      const engine = new GameEngine(bp);
      engine.scenery = [
        { kind: 'rock_large', x: 100, y: 100, scale: 1 },
        { kind: 'rock_pair', x: 200, y: 100, scale: 1 },
        { kind: 'fence', x: 300, y: 100, scale: 1 },
      ];
      await store.preloadForBattle(engine);

      for (const kind of ['rock_large', 'rock_pair', 'fence'] as const) {
        assert.ok(
          requestedUrls.includes(`sprites/scenery/${kind}.webp`),
          `Expected meadow fallback request for ${kind} on ${bp.theme}`
        );
        assert.ok(
          !requestedUrls.includes(`sprites/scenery/${kind}_${bp.theme}.webp`),
          `Must NOT request non-existent ${kind}_${bp.theme}.webp`
        );
        assert.ok(store.getScenery(kind, bp.theme) !== null);
      }
    }

    // Boss themes MUST load boss-specific BOSS_SCENERY variants
    for (const theme of ['boss_frost', 'boss_void', 'boss_obsidian'] as TerrainTheme[]) {
      const store = new SpriteStore();
      requestedUrls.length = 0;
      const bp = MAPS.find((m) => m.theme === theme)!;
      const engine = new GameEngine(bp);
      engine.scenery = [{ kind: 'rock_large', x: 100, y: 100, scale: 1 }];
      await store.preloadForBattle(engine);
      assert.ok(requestedUrls.includes(`sprites/scenery/rock_large_${theme}.webp`));
    }
  } finally {
    (globalThis as Record<string, unknown>).Image = origImg;
  }

  // Disk audit: 234 WebP files, 0 non-WebP files
  const allSpriteFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) allSpriteFiles.push(full);
    }
  };
  walk(SPRITES_DIR);

  const nonWebp = allSpriteFiles.filter((f) => path.extname(f) !== '.webp');
  assert.equal(nonWebp.length, 0, `Found non-WebP files: ${nonWebp.join(', ')}`);
  assert.ok(allSpriteFiles.length >= 234, `Expected >= 234 WebP sprites, got ${allSpriteFiles.length}`);

  const existsSprite = (relWebpPath: string) => {
    const normalized = relWebpPath.replace(/^sprites\//, '');
    return fs.existsSync(path.join(SPRITES_DIR, normalized));
  };

  for (const vfxKey of [
    'meteor_rock',
    'crater_scorch',
    'ice_cluster',
    'thorns_barricade',
    'rune_void_portal',
    'rune_necro_circle',
    'blast_cloud',
    'void_rift_gate',
    'harvest_emblem',
    'thunder_strike',
    'thunder_burst',
    'rune_holy_heal',
    'blood_fury_emblem',
    'holy_shield_crest',
    'rune_starfall',
    'starfall_bolt',
    'tailwind_gust',
  ]) {
    assert.ok(existsSprite(`sprites/vfx/${vfxKey}.webp`), `Missing VFX sprite ${vfxKey}`);
  }

  // Verify all 70 Codex entries (4 factions + 8 units + 5 buildings + 4 affixes + 12 spells + 26 relics + 3 bosses + 8 medals)
  let codexEntryCount = 0;

  // 4 Factions
  for (const f of ALL_FACTION_IDS) {
    codexEntryCount++;
    assert.ok(existsSprite(getFactionIconUrl(f)), `Missing faction icon for ${f}`);
  }
  // 8 Units (4 faction x 3 frames + 3 boss x 3 frames + 1 neutral building thumb)
  for (const u of ['human', 'elf', 'orc', 'undead', 'boss_frost', 'boss_void', 'boss_obsidian']) {
    codexEntryCount++;
    for (const frame of [0, 1, 2]) {
      assert.ok(existsSprite(`sprites/units/${u}_${frame}.webp`), `Missing unit ${u}_${frame}`);
    }
  }
  codexEntryCount++; // neutral
  assert.ok(existsSprite('sprites/buildings/fortress_neutral_lv2.webp'));

  // 5 Buildings
  for (const b of [
    'sprites/buildings/camp_player_lv3.webp',
    'sprites/buildings/tower_base_lv3.webp',
    'sprites/buildings/fortress_player_lv3.webp',
    'sprites/buildings/spire_base_lv3.webp',
    'sprites/buildings/altar_attack.webp',
  ]) {
    codexEntryCount++;
    assert.ok(existsSprite(b), `Missing building thumb ${b}`);
  }
  // 4 Affixes
  for (const a of ALL_ELITE_AFFIX_IDS) {
    codexEntryCount++;
    assert.ok(existsSprite(getEliteAffixIconUrl(a)), `Missing affix icon ${a}`);
  }
  // 12 Spells
  for (const s of ALL_SPELL_IDS) {
    codexEntryCount++;
    assert.ok(existsSprite(getSpellIconUrl(s)), `Missing spell icon ${s}`);
  }
  // 26 Relics
  for (const r of RELIC_LIST) {
    codexEntryCount++;
    assert.ok(existsSprite(`sprites/relics/${r.id}.webp`), `Missing relic icon ${r.id}`);
  }
  // 3 Bosses
  for (const boss of BOSS_LORE_LIST) {
    codexEntryCount++;
    for (const img of [boss.terrainBg, boss.coreImg, boss.vfxImg, ...boss.guardImgs, ...boss.sceneryImgs]) {
      assert.ok(existsSprite(img), `Missing boss asset ${img}`);
    }
  }
  // 8 Medals
  for (const m of MEDAL_DEFINITIONS) {
    codexEntryCount++;
    assert.ok(existsSprite(getMedalIconUrl(m.id)), `Missing medal icon ${m.id}`);
  }
  assert.equal(codexEntryCount, 70, 'Expected 70 Codex entries');

  // Verify all crown icons + all map themes/scenery combinations exist
  for (const d of ['casual', 'standard', 'hard', 'master'] as const) {
    assert.ok(existsSprite(getCrownIconUrl(d)));
  }
  const sceneryKinds: SceneryKind[] = ['tree_oak', 'tree_cluster', 'pine', 'bush', 'rock_large', 'rock_pair', 'fence'];
  for (const bp of MAPS) {
    assert.ok(existsSprite(`sprites/terrain/grass_${bp.theme}.webp`), `Missing terrain for ${bp.id}`);
    for (const k of sceneryKinds) {
      const themed =
        ['tree_oak', 'tree_cluster', 'pine', 'bush'].includes(k) ||
        (['rock_large', 'rock_pair', 'fence'].includes(k) && bp.theme.startsWith('boss_'));
      const assetTheme = themed ? bp.theme : 'meadow';
      const file = assetTheme === 'meadow' ? k : `${k}_${assetTheme}`;
      assert.ok(existsSprite(`sprites/scenery/${file}.webp`), `Missing scenery ${file} for ${bp.theme}`);
    }
  }
});

test('Audit A2: BattlePreloadGuard prevents stale await overwrites & cancel races', () => {
  const guard = new BattlePreloadGuard();
  assert.equal(guard.isPreloading, false);

  const t1 = guard.begin();
  assert.equal(guard.isPreloading, true);
  assert.equal(guard.isCurrent(t1), true);

  // Second concurrent battle start invalidates t1
  const t2 = guard.begin();
  assert.ok(t2 > t1);
  assert.equal(guard.isCurrent(t1), false);
  assert.equal(guard.isCurrent(t2), true);
  assert.equal(guard.finish(t1), false);
  assert.equal(guard.isPreloading, true);

  // Finishing t2 clears preloading cleanly
  assert.equal(guard.finish(t2), true);
  assert.equal(guard.isPreloading, false);

  // Cancel invalidates in-flight preload
  const t3 = guard.begin();
  guard.cancel();
  assert.equal(guard.isPreloading, false);
  assert.equal(guard.isCurrent(t3), false);
  assert.equal(guard.finish(t3), false);
});

test('Audit A5: evaluateCodexSwipe handles normal, rotated, scroll-conflict, and threshold cases', () => {
  const cases: Array<{
    name: string;
    input: Parameters<typeof evaluateCodexSwipe>[0];
    expected: -1 | 0 | 1;
  }> = [
    {
      name: 'normal swipe left -> next',
      input: { rawDx: -80, rawDy: 10, rotatedLandscape: false },
      expected: 1,
    },
    {
      name: 'normal swipe right -> prev',
      input: { rawDx: 80, rawDy: -10, rotatedLandscape: false },
      expected: -1,
    },
    {
      name: 'rotated 90deg CW swipe (physical up / -dy) -> next',
      input: { rawDx: 8, rawDy: -85, rotatedLandscape: true },
      expected: 1,
    },
    {
      name: 'rotated 90deg CW swipe (physical down / +dy) -> prev',
      input: { rawDx: -8, rawDy: 85, rotatedLandscape: true },
      expected: -1,
    },
    {
      name: 'vertical scroll inside codex-page-content cancels swipe',
      input: { rawDx: -90, rawDy: 0, rotatedLandscape: false, scrollDeltaY: 12 },
      expected: 0,
    },
    {
      name: 'horizontal ribbon scroll cancels swipe',
      input: { rawDx: -90, rawDy: 0, rotatedLandscape: false, scrollDeltaX: -9 },
      expected: 0,
    },
    {
      name: 'below 48px threshold ignored',
      input: { rawDx: -40, rawDy: 0, rotatedLandscape: false },
      expected: 0,
    },
    {
      name: 'diagonal / mostly vertical swipe ignored',
      input: { rawDx: -60, rawDy: 55, rotatedLandscape: false },
      expected: 0,
    },
  ];

  for (const tc of cases) {
    assert.equal(evaluateCodexSwipe(tc.input), tc.expected, tc.name);
  }
});

test('Audit A5: codexUI stage touch handler excludes .codex-ribbons & resets on touchcancel', () => {
  const codexSource = fs.readFileSync(
    path.join(REPO_ROOT, 'packages', 'core', 'src', 'codexUI.ts'),
    'utf8'
  );
  assert.match(codexSource, /targetEl\?\.closest\('\.codex-ribbons'\)/);
  assert.match(codexSource, /addEventListener\('touchcancel',\s*cancelSwipe/);
  assert.match(codexSource, /e\.touches\.length\s*!==\s*1/);
});

test('UI Icons: all 38 new ui/icon_*.webp & semantic aliases resolve to existing WebP sprites', () => {
  const shortIds: readonly UiIconShortId[] = [
    'gold',
    'heart',
    'timer',
    'banner',
    'pause',
    'play',
    'sound_on',
    'sound_off',
    'home',
    'surrender',
    'codex',
    'map',
    'shield',
    'trophy',
    'skull',
    'relic_pouch',
    'dice',
    'leave',
    'arcane',
    'scroll',
    'blood_drop',
    'anvil',
    'gear',
    'flame',
    'wagon',
    'fountain',
    'chest',
    'compass',
    'lock',
    'unlock',
    'check',
    'close',
    'trash',
    'retry',
    'scale',
    'stats',
    'target',
    'fullscreen',
  ];

  const semanticAliases: readonly UiIconSemanticAlias[] = [
    'crown',
    'medal',
    'battle',
    'elite',
    'event',
    'camp',
    'shop',
    'boss',
    'frost',
    'void',
    'meteor',
    'lightning',
    'horn',
    'shadow',
    'altar',
    'altar_attack',
    'altar_speed',
    'altar_production',
    'fortress',
    'tower',
    'blast',
    'boss_frost',
    'boss_void',
    'boss_obsidian',
    'frost_nova',
    'void_teleport',
    'blitz_standard',
    'chronicle_grimoire',
    'siege_ram',
    'holy_shield',
    'starfall_barrage',
    'blood_fury',
    'raise_dead',
    'tailwind',
    'thorns',
    'harvest_horn',
    'chain_lightning',
    'holy_heal',
  ];

  assert.equal(shortIds.length, 38);

  const assertSpriteExists = (id: UiIconId, expectedPrefix?: string) => {
    const url = getUiIconUrl(id);
    assert.ok(url.startsWith('sprites/') && url.endsWith('.webp'), `Invalid url for ${id}: ${url}`);
    if (expectedPrefix) {
      assert.ok(url.startsWith(expectedPrefix), `Unexpected path for ${id}: ${url}`);
    }
    const diskPath = path.join(SPRITES_DIR, url.replace(/^sprites\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing sprite on disk for ${id}: ${diskPath}`);
  };

  for (const id of shortIds) {
    assertSpriteExists(id, `sprites/ui/icon_${id}.webp`);
    assertSpriteExists(`icon_${id}`, `sprites/ui/icon_${id}.webp`);
  }
  for (const alias of semanticAliases) {
    assertSpriteExists(alias);
  }
});

test('SpriteStore.getByPath is strictly read-only when uncached and resolves normalized paths after preload', async () => {
  const origImg = (globalThis as Record<string, unknown>).Image;
  const requestedUrls: string[] = [];

  class MockSpriteImage {
    public decoding = '';
    public complete = false;
    public naturalWidth = 0;
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    private _src = '';

    set src(value: string) {
      this._src = value;
      requestedUrls.push(value);
      queueMicrotask(() => {
        this.complete = true;
        this.naturalWidth = 128;
        this.onload?.();
      });
    }
    get src() {
      return this._src;
    }
  }

  (globalThis as Record<string, unknown>).Image = MockSpriteImage;
  try {
    const store = new SpriteStore();
    for (let frame = 0; frame < 60; frame++) {
      assert.equal(store.getByPath('sprites/ui/icon_shield.webp'), null);
      assert.equal(store.getByPath('ui/icon_shield'), null);
    }
    assert.equal(requestedUrls.length, 0, 'getByPath must initiate 0 Image fetches when uncached');

    const bp = MAPS[0];
    const engine = new GameEngine(bp);
    await store.preloadForBattle(engine);

    const byFullUrl = store.getByPath('sprites/ui/icon_shield.webp');
    const byShortPath = store.getByPath('ui/icon_shield');
    assert.ok(byFullUrl !== null, 'Expected icon_shield resolved via full sprites/*.webp path');
    assert.equal(byFullUrl, byShortPath, 'Normalized paths must resolve to the same cached Image');

    const countAfterPreload = requestedUrls.length;
    assert.equal(store.getByPath('ui/non_existent_icon'), null);
    assert.equal(requestedUrls.length, countAfterPreload, 'Uncached miss after preload must initiate 0 fetches');
  } finally {
    (globalThis as Record<string, unknown>).Image = origImg;
  }
});

test('Savedata migration: parseAndValidateRun via loadSaveSlot sanitizes legacy emojis across run fields', () => {
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const mem = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };

  try {
    const baseRun = startNewRun('standard', 'human');
    baseRun.phase = 'map';
    baseRun.equippedSpells = ['holy_shield', 'meteor'];
    baseRun.spellLevels = { holy_shield: 1, meteor: 1 };
    baseRun.nodes[0].subtitle = '🛡 圣盾人族 · 1v1 · 扩张型 AI';
    baseRun.nodes[1].subtitle = '🏹 精灵 · 🪓 兽人 · 💀 亡灵';
    baseRun.pendingRewards = [
      {
        id: 'reward_relic_war_drum',
        kind: 'relic',
        relicId: 'war_drum',
        title: '🎲 战鼓',
        subtitle: '全军加速',
        badge: '普通',
        icon: '🏺',
      },
      {
        id: 'boss_cache_resonance',
        kind: 'relic',
        relicId: 'arcane_lens',
        title: '共鸣秘宝',
        subtitle: '法术增益',
        badge: '稀有',
        icon: '🔮',
      },
      {
        id: 'reward_spell_meteor_2',
        kind: 'spell_upgrade',
        spellId: 'meteor',
        targetLevel: 2,
        title: '陨石 Lv.1 → Lv.2',
        subtitle: '伤害提升',
        badge: '法术升阶 Lv.2',
        icon: '☄️',
      },
    ];
    baseRun.pendingShop = {
      nodeId: baseRun.nodes[0].id,
      rerollCost: 20,
      rerollCount: 0,
      items: [
        {
          id: 'shop_relic_old',
          kind: 'relic',
          relicId: 'iron_heart',
          price: 60,
          title: '铁心',
          subtitle: '加护甲',
          icon: '🎁',
          sold: false,
        },
        {
          id: 'shop_heal_heart',
          kind: 'heal_heart',
          healAmount: 1,
          price: 45,
          title: '生命灵药',
          subtitle: '回血',
          icon: '❤️',
          sold: false,
        },
      ],
    };
    baseRun.pendingEvent = {
      nodeId: baseRun.nodes[0].id,
      eventId: 'ancient_fountain',
      title: '古圣殿灵泉',
      icon: '⛲',
      description: '泉水闪烁',
      choices: [],
      resolvedText: '❤️ 恢复了 1 颗红心',
    };
    baseRun.lastRewardNote = '🎲 远征补给：额外获得（♥ +1 红心）';
    baseRun.lastBattleSummary = {
      nodeTitle: '翡翠谷',
      nodeType: 'battle',
      elapsed: 45,
      goldEarned: 35,
      blitzBonusGold: 15,
      blitzNote: '⚡ 速通奖励 +15G',
      roadKills: 12,
      nodesCaptured: 3,
      playerPower: 40,
    };

    mem.set('mini_realm_wars_save_slot_0', JSON.stringify(baseRun));
    const loaded = loadSaveSlot(0);
    assert.ok(loaded !== null, 'Legacy v2 save should parse and validate cleanly');
    assert.equal(loaded.nodes[0].subtitle, ' 圣盾人族 · 1v1 · 扩张型 AI');
    assert.equal(loaded.nodes[1].subtitle, ' 精灵 ·  兽人 ·  亡灵');
    assert.equal(loaded.pendingRewards[0].title, '战鼓');
    assert.equal(loaded.pendingRewards[0].icon, 'relic_pouch');
    assert.equal(loaded.pendingRewards[1].icon, 'arcane');
    assert.equal(loaded.pendingRewards[2].icon, 'sprites/spells/meteor.webp');
    assert.equal(loaded.pendingShop?.items[0].icon, 'chest');
    assert.equal(loaded.pendingShop?.items[1].icon, 'heart');
    assert.equal(loaded.pendingEvent?.icon, 'fountain');
    assert.equal(loaded.pendingEvent?.resolvedText, '恢复了 1 颗红心');
    assert.equal(loaded.lastRewardNote, '远征补给：额外获得（+1 红心）');
    assert.equal(loaded.lastBattleSummary?.blitzNote, '速通奖励 +15G');
  } finally {
    (globalThis as Record<string, unknown>).localStorage = origStorage;
  }
});

test('inferToastIconFromText maps representative Chinese notices to expected icon keys', () => {
  const cases: ReadonlyArray<[string, string | undefined]> = [
    ['达成勋章：四王克星', 'medal'],
    ['获得新难度通关皇冠！', 'crown'],
    ['暴君陨石即将坠落！', 'meteor'],
    ['霜语女王释放暴风雪封锁道路', 'frost'],
    ['虚空裂隙已开启，注意防线', 'void'],
    ['黑曜护盾碎裂，核心暴露！', 'blast'],
    ['暗影法师吟唱暗影箭雨', 'shadow'],
    ['圣光壁垒格挡了敌军攻势', 'shield'],
    ['产兵祭坛已被我方占领', 'altar_production'],
    ['购买成功，消耗 60 金币', 'gold'],
    ['法术冷却中，请稍候', 'timer'],
    ['战斗已暂停', 'pause'],
    ['无关提示文本', undefined],
  ];

  for (const [msg, expected] of cases) {
    assert.equal(inferToastIconFromText(msg), expected, `Notice: ${msg}`);
  }
});

test('BGM: canonical MP3 assets exist & SoundEngine isolates BGM bus, preserves title/map continuity, crossfades battle, handles mute/duck/tab-hide safely', async () => {
  // 1) Canonical MP3 files exist on disk and are non-empty
  for (const [id, relPath] of Object.entries(BGM_CATALOG)) {
    const absPath = path.join(REPO_ROOT, 'packages', 'assets', ...relPath.split('/'));
    assert.ok(fs.existsSync(absPath), `Missing canonical BGM asset ${id}: ${absPath}`);
    assert.ok(fs.statSync(absPath).size > 100_000, `BGM asset ${id} unexpectedly small`);
  }

  // 2) SSR / headless safety (no window/AudioContext/fetch)
  const ssrEngine = new SoundEngine();
  ssrEngine.setBgm('title_map');
  assert.equal(ssrEngine.getDesiredBgm(), 'title_map');
  ssrEngine.setBgm('battle');
  assert.equal(ssrEngine.getDesiredBgm(), 'battle');
  ssrEngine.setBgmDucked(true);
  ssrEngine.setTabHidden(true);
  ssrEngine.muted = true;
  ssrEngine.muted = false;
  ssrEngine.stopBgm();
  assert.equal(ssrEngine.getDesiredBgm(), null);

  // 3) Mock WebAudio lifecycle: verify BGM bypasses SFX WaveShaper, title_map no-ops across repeated calls, battle crossfades, mute stops & resumes
  const origWin = (globalThis as Record<string, unknown>).window;
  const origFetch = (globalThis as Record<string, unknown>).fetch;

  const createdSources: Array<{
    buffer: unknown;
    loop: boolean;
    started: boolean;
    stopped: boolean;
    connectedTo: unknown[];
    onended: (() => void) | null;
  }> = [];
  const waveShaperConnections: unknown[] = [];
  const createdGains: FakeGainNode[] = [];

  class FakeAudioParam {
    public value = 1;
    setValueAtTime(v: number) {
      this.value = v;
    }
    linearRampToValueAtTime(v: number) {
      this.value = v;
    }
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    }
    setTargetAtTime(v: number) {
      this.value = v;
    }
    cancelScheduledValues() {}
  }

  class FakeNode {
    public connectedTo: unknown[] = [];
    connect(dest: unknown) {
      this.connectedTo.push(dest);
    }
    disconnect() {}
  }

  class FakeGainNode extends FakeNode {
    public gain = new FakeAudioParam();
  }

  class FakeBufferSource extends FakeNode {
    public buffer: unknown = null;
    public loop = false;
    public started = false;
    public stopped = false;
    public onended: (() => void) | null = null;
    public playbackRate = new FakeAudioParam();
    start() {
      this.started = true;
    }
    stop() {
      this.stopped = true;
      this.onended?.();
    }
  }

  class FakeAudioContext {
    public state: 'running' | 'suspended' = 'running';
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = new FakeNode();
    public suspendCalls = 0;
    public resumeCalls = 0;

    createGain() {
      const g = new FakeGainNode();
      createdGains.push(g);
      return g;
    }
    createDynamicsCompressor() {
      const node = new FakeNode() as FakeNode & {
        threshold: FakeAudioParam;
        knee: FakeAudioParam;
        ratio: FakeAudioParam;
        attack: FakeAudioParam;
        release: FakeAudioParam;
      };
      node.threshold = new FakeAudioParam();
      node.knee = new FakeAudioParam();
      node.ratio = new FakeAudioParam();
      node.attack = new FakeAudioParam();
      node.release = new FakeAudioParam();
      return node;
    }
    createWaveShaper() {
      const node = new FakeNode() as FakeNode & { curve: unknown; oversample: string };
      node.oversample = '2x';
      waveShaperConnections.push(node);
      return node;
    }
    createBufferSource() {
      const src = new FakeBufferSource();
      createdSources.push(src);
      return src;
    }
    async decodeAudioData(buf: ArrayBuffer) {
      return { byteLength: buf.byteLength, duration: 115 } as unknown as AudioBuffer;
    }
    async suspend() {
      this.suspendCalls++;
      this.state = 'suspended';
    }
    async resume() {
      this.resumeCalls++;
      this.state = 'running';
    }
  }

  let ctxInstance: FakeAudioContext | null = null;
  (globalThis as Record<string, unknown>).window = {
    AudioContext: class extends FakeAudioContext {
      constructor() {
        super();
        ctxInstance = this;
      }
    },
  };
  (globalThis as Record<string, unknown>).fetch = async (url: string) => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new TextEncoder().encode(url).buffer,
  });

  const flush = async () => {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  };

  try {
    const eng = new SoundEngine();
    // Queue title_map before gesture unlock -> does not play yet
    eng.setBgm('title_map');
    assert.equal(eng.getDesiredBgm(), 'title_map');
    assert.equal(eng.getActiveBgm(), null);
    assert.equal(createdSources.length, 0);

    // First user gesture unlocks & begins looping title_map
    eng.unlock();
    await flush();
    assert.equal(eng.getActiveBgm(), 'title_map');
    assert.equal(createdSources.length, 1);
    assert.equal(createdSources[0].loop, true);
    assert.equal(createdSources[0].started, true);
    // Verify BGM track gain connects to bgmDuckGain -> bgmMasterGain -> destination (NOT through WaveShaper)
    const trackGain = createdSources[0].connectedTo[0] as FakeGainNode;
    const duckGain = trackGain.connectedTo[0] as FakeGainNode;
    const masterBgmGain = duckGain.connectedTo[0] as FakeGainNode;
    assert.equal(masterBgmGain.connectedTo[0], ctxInstance!.destination);
    assert.ok(!waveShaperConnections.includes(trackGain));
    assert.ok(!waveShaperConnections.includes(duckGain));
    assert.ok(!waveShaperConnections.includes(masterBgmGain));

    // Navigating Title -> Save Slots -> Expedition Map calls setBgm('title_map') again -> NO restart!
    eng.setBgm('title_map');
    await flush();
    assert.equal(createdSources.length, 1, 'Title/Map shared BGM must NOT restart on same-cue call');

    // Entering battle crossfades out title_map and starts looping battle
    eng.setBgm('battle');
    await flush();
    assert.equal(eng.getActiveBgm(), 'battle');
    assert.equal(createdSources.length, 2);
    assert.equal(createdSources[0].stopped, true);
    assert.equal(createdSources[1].loop, true);
    assert.equal(createdSources[1].started, true);

    // Pause ducking lowers duckGain and restores on unpause
    eng.setBgmDucked(true);
    assert.ok(duckGain.gain.value < 0.6);
    eng.setBgmDucked(false);
    assert.equal(duckGain.gain.value, 1);

    // Mute stops active BGM; unmute resumes battle
    eng.muted = true;
    assert.equal(createdSources[1].stopped, true);
    assert.equal(eng.getActiveBgm(), null);
    eng.muted = false;
    await flush();
    assert.equal(eng.getActiveBgm(), 'battle');
    assert.equal(createdSources.length, 3);

    // Tab hidden suspends context; tab visible resumes
    eng.setTabHidden(true);
    assert.equal(ctxInstance!.suspendCalls, 1);
    eng.setTabHidden(false);
    assert.equal(ctxInstance!.resumeCalls, 1);

    // Verify combat SFX routes through the 0.5x post-trim combatOut bus while default/UI SFX stays at 1.0x
    const combatTrimGains = createdGains.filter((g) => g.gain.value === 0.5);
    assert.equal(combatTrimGains.length, 1, 'Expected dedicated 0.5x post-limiter combat SFX trim node');

    // Clean stop on destroy
    eng.stopBgm();
    assert.equal(createdSources[2].stopped, true);
    assert.equal(eng.getDesiredBgm(), null);
  } finally {
    (globalThis as Record<string, unknown>).window = origWin;
    (globalThis as Record<string, unknown>).fetch = origFetch;
  }
});
