import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  loadSaveSlot,
  saveActiveRun,
  startNewRun,
} from '../packages/core/src/expedition';
import {
  getUiIconUrl,
  inferToastIconFromText,
  renderUiIconHtml,
} from '../packages/core/src/uiIcons';
import {
  drawCenteredIconText,
  isDrawableSprite,
  measureIconTextWidth,
} from '../packages/core/src/vfx';

test('Challenger Regression: uiIcons attribute escaping & variation selector stripping', () => {
  const html = renderUiIconHtml(
    'sprites/ui/icon_gold.webp" onerror="alert(1)',
    17.6,
    '" onmouseover="alert(2)" <img src=x>',
    'cls" onclick="alert(3)'
  );
  assert.ok(!html.includes(' onerror="alert'));
  assert.ok(!html.includes(' onmouseover="alert'));
  assert.ok(!html.includes(' onclick="alert'));
  assert.ok(html.includes('width="18" height="18"'));

  assert.equal(getUiIconUrl('\u2694\uFE0F'), 'sprites/ui/node_battle.webp');
  assert.equal(getUiIconUrl('\u2764\uFE0F'), 'sprites/ui/icon_heart.webp');
  assert.equal(getUiIconUrl('\u2744\uFE0F'), 'sprites/vfx/ice_cluster.webp');
  assert.equal(getUiIconUrl('\u2620\uFE0F'), 'sprites/ui/icon_skull.webp');
  assert.equal(getUiIconUrl('\u2709\uFE0F'), 'sprites/ui/icon_arcane.webp');
  assert.equal(getUiIconUrl(''), 'sprites/ui/icon_arcane.webp');
  assert.equal(renderUiIconHtml('gold', 0).includes('width="1" height="1"'), true);
});

test('Challenger Regression [BUG]: renderUiIconHtml must guard non-finite sizes (NaN/Infinity)', () => {
  const nanHtml = renderUiIconHtml('gold', Number.NaN);
  const infHtml = renderUiIconHtml('gold', Number.POSITIVE_INFINITY);
  assert.ok(!nanHtml.includes('NaN'), `Unexpected NaN width/height: ${nanHtml}`);
  assert.ok(!infHtml.includes('Infinity'), `Unexpected Infinity width/height: ${infHtml}`);
});

test('Challenger Regression [BUG]: inferToastIconFromText prioritizes Holy Shield block announcement over Meteor/Boss', () => {
  assert.equal(inferToastIconFromText(''), undefined);
  assert.equal(
    inferToastIconFromText('圣光壁垒完美格挡了黑曜暴君的熔岩陨石！'),
    'shield'
  );
});

test('Challenger Regression: drawCenteredIconText & measureIconTextWidth edge cases', () => {
  const ops: Array<Record<string, unknown>> = [];
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    measureText: (t: string) => ({ width: t.length * 10 }),
    drawImage: (img: unknown, dx: number, dy: number, dw: number, dh: number) => {
      ops.push({ type: 'drawImage', dx, dy, dw, dh });
    },
    fillText: (text: string, x: number, y: number) => {
      ops.push({ type: 'fillText', text, x, y });
    },
    strokeText: (text: string, x: number, y: number) => {
      ops.push({ type: 'strokeText', text, x, y });
    },
  } as unknown as CanvasRenderingContext2D;

  const good = { naturalWidth: 128, naturalHeight: 128, width: 128, height: 128 } as HTMLImageElement;
  const broken = { naturalWidth: 0, naturalHeight: 0, width: 0, height: 0 } as HTMLImageElement;
  assert.equal(isDrawableSprite(broken), false);
  assert.equal(isDrawableSprite(good), true);

  // All null -> 0 icons drawn, text centered
  drawCenteredIconText(ctx, 100, 50, 'ABC', [null, broken], {
    font: '12px sans-serif',
    fillStyle: '#fff',
    iconSize: 16,
    gap: 4,
  });
  assert.equal(ops.filter((o) => o.type === 'drawImage').length, 0);
  assert.equal(ops[0].x, 85);

  // Empty text + 3 icons
  ops.length = 0;
  assert.equal(measureIconTextWidth(ctx, '12px sans-serif', '', 3, 16, 4), 56);
  drawCenteredIconText(ctx, 100, 50, '', [good, null, good], {
    font: '12px sans-serif',
    fillStyle: '#fff',
    iconSize: 16,
    gap: 4,
  }, [broken, good]);
  assert.deepEqual(ops.map((o) => o.dx), [72, 92, 112]);

  // Leading + trailing icons (Boss shield case)
  ops.length = 0;
  assert.equal(measureIconTextWidth(ctx, '12px sans-serif', 'BOSS', 4, 15, 5), 120);
  drawCenteredIconText(ctx, 200, 100, 'BOSS', [good], {
    font: '12px sans-serif',
    fillStyle: '#fff',
    iconSize: 15,
    gap: 5,
  }, [good, good, good]);
  assert.deepEqual(ops.filter((o) => o.type === 'drawImage').map((o) => o.dx), [140, 205, 225, 245]);
  assert.equal(ops.find((o) => o.type === 'fillText')?.x, 160);
});

test('Challenger Regression [BUG]: legacy savedata strips variation selectors in subtitle and is strictly idempotent', () => {
  const origStorage = (globalThis as Record<string, unknown>).localStorage;
  const mem = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
  };

  try {
    const run = startNewRun('standard', 'human');
    run.phase = 'map';
    run.equippedSpells = ['holy_shield', 'meteor'];
    run.spellLevels = { holy_shield: 1, meteor: 1 };
    run.nodes[0].subtitle = '⚔️ 圣盾🛡️ · 🏹 精灵 · 🪓 兽人 · 💀 亡灵';
    run.lastRewardNote = '🎲 ❤️ 远征补给（♥ +1 红心）';

    mem.set('mini_realm_wars_save_slot_0', JSON.stringify(run));
    const first = loadSaveSlot(0);
    assert.ok(first !== null);
    assert.ok(!first.nodes[0].subtitle.includes('\uFE0F'), 'Stray \\uFE0F remained in node subtitle');
    assert.ok(!first.nodes[0].subtitle.includes('\u2694'), 'Legacy ⚔ remained in node subtitle');

    saveActiveRun(first, 0);
    const second = loadSaveSlot(0);
    assert.deepEqual(second, first, 'Repeated loadSaveSlot must be idempotent');
  } finally {
    (globalThis as Record<string, unknown>).localStorage = origStorage;
  }
});

test('Challenger Regression [BUG]: every var(--kr-*) in shared.css must declare a fallback to prevent CSS IACVT transparency', () => {
  const repoRoot = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());
  const sharedCss = fs.readFileSync(
    path.join(repoRoot, 'packages', 'core', 'src', 'styles', 'shared.css'),
    'utf8'
  );
  const bareVars = [...sharedCss.matchAll(/var\(\s*(--kr-[a-z0-9-]+)\s*\)/gi)].map((m) => m[0]);
  assert.deepEqual(
    bareVars,
    [],
    `Found var(--kr-*) without fallback (causes IACVT transparent background): ${bareVars.join(', ')}`
  );
});
