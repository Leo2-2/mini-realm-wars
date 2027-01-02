import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { initMobileLandscapeManager } from '../apps/mobile/src/viewport';
import { evaluateCodexSwipe } from '../packages/core/src/codexUI';

const REPO_ROOT = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());

test('Challenger: sync-assets.mjs is idempotent and prunes stale WebPs, non-WebPs, and empty dirs', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mrw-sync-reg-'));
  try {
    const scriptsDir = path.join(tmpRoot, 'scripts');
    const srcSprites = path.join(tmpRoot, 'packages', 'assets', 'sprites');
    const pcDir = path.join(tmpRoot, 'apps', 'pc');
    const mobDir = path.join(tmpRoot, 'apps', 'mobile');

    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(path.join(srcSprites, 'ui'), { recursive: true });
    fs.mkdirSync(path.join(srcSprites, 'sub', 'dir'), { recursive: true });
    fs.mkdirSync(pcDir, { recursive: true });
    fs.mkdirSync(mobDir, { recursive: true });

    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', 'sync-assets.mjs'),
      path.join(scriptsDir, 'sync-assets.mjs')
    );

    fs.writeFileSync(path.join(srcSprites, 'ui', 'crown_master.webp'), 'WEBP_A');
    fs.writeFileSync(path.join(srcSprites, 'sub', 'dir', 'icon.webp'), 'WEBP_B');
    fs.writeFileSync(path.join(srcSprites, 'ui', 'ignored.png'), 'PNG');

    const pcSprites = path.join(pcDir, 'public', 'sprites');
    fs.mkdirSync(path.join(pcSprites, 'obsolete'), { recursive: true });
    fs.writeFileSync(path.join(pcSprites, 'obsolete', 'old.webp'), 'OLD');
    fs.mkdirSync(path.join(pcSprites, 'ui'), { recursive: true });
    fs.writeFileSync(path.join(pcSprites, 'ui', 'stray.txt'), 'STRAY');

    const runSync = (args: string[] = []) =>
      execFileSync(process.execPath, [path.join(scriptsDir, 'sync-assets.mjs'), ...args], {
        encoding: 'utf8',
      });

    const out1 = runSync();
    assert.match(out1, /apps\/pc\/public\/sprites: 2 WebP ready \(2 copied, 2 pruned\)/);
    assert.match(out1, /apps\/mobile\/public\/sprites: 2 WebP ready \(2 copied, 0 pruned\)/);
    assert.equal(fs.existsSync(path.join(pcSprites, 'obsolete')), false);
    assert.equal(fs.existsSync(path.join(pcSprites, 'ui', 'stray.txt')), false);
    assert.equal(fs.existsSync(path.join(pcSprites, 'ui', 'ignored.png')), false);

    // Second run must be a strict no-op (idempotent)
    const out2 = runSync();
    assert.match(out2, /apps\/pc\/public\/sprites: 2 WebP ready \(0 copied, 0 pruned\)/);
    assert.match(out2, /apps\/mobile\/public\/sprites: 2 WebP ready \(0 copied, 0 pruned\)/);

    // Deleting canonical file prunes destination + empty dirs on next sync
    fs.rmSync(path.join(srcSprites, 'sub'), { recursive: true, force: true });
    const out3 = runSync(['--target=pc']);
    assert.match(out3, /apps\/pc\/public\/sprites: 1 WebP ready \(0 copied, 1 pruned\)/);
    assert.equal(fs.existsSync(path.join(pcSprites, 'sub')), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Challenger: rotated touch-scroll bridge handles scroll, touchcancel, and multi-touch cancellation', () => {
  const origWin = (globalThis as Record<string, unknown>).window;
  const origDoc = (globalThis as Record<string, unknown>).document;
  const origHTMLElement = (globalThis as Record<string, unknown>).HTMLElement;

  class FakeHTMLElement {
    public id = '';
    public parentElement: FakeHTMLElement | null = null;
    public scrollTop = 0;
    public scrollLeft = 0;
    public scrollHeight = 100;
    public clientHeight = 100;
    public scrollWidth = 100;
    public clientWidth = 100;
    public overflowY = 'visible';
    public overflowX = 'visible';
    public classList = {
      toggle: () => false,
    };
    public style = {
      setProperty: () => {},
      removeProperty: () => {},
    };
  }

  const docListeners = new Map<string, Set<(ev: unknown) => void>>();
  const docEl = new FakeHTMLElement();
  const bodyEl = new FakeHTMLElement();

  (globalThis as Record<string, unknown>).HTMLElement = FakeHTMLElement;
  (globalThis as Record<string, unknown>).window = {
    innerWidth: 390,
    innerHeight: 844,
    matchMedia: (q: string) => ({ matches: q.includes('coarse') }),
    getComputedStyle: (el: FakeHTMLElement) => ({
      overflowY: el.overflowY,
      overflowX: el.overflowX,
    }),
    setTimeout: () => 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).document = {
    documentElement: docEl,
    body: bodyEl,
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: unknown) => void) => {
      docListeners.get(type)?.delete(fn);
    },
  };

  const emit = (type: string, ev: unknown) => {
    for (const fn of docListeners.get(type) ?? []) {
      fn(ev);
    }
  };

  try {
    const cleanup = initMobileLandscapeManager();
    const scroller = new FakeHTMLElement();
    scroller.parentElement = bodyEl;
    scroller.overflowY = 'auto';
    scroller.scrollHeight = 800;
    scroller.clientHeight = 300;
    scroller.scrollTop = 50;

    // 1) Normal rotated drag scrolls vertically via physical clientX
    emit('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: scroller });
    emit('touchmove', {
      touches: [{ clientX: 140, clientY: 200 }],
      cancelable: true,
      preventDefault: () => {},
    });
    assert.equal(scroller.scrollTop, 90);

    // 2) touchcancel clears active drag
    emit('touchcancel', {});
    emit('touchmove', {
      touches: [{ clientX: 200, clientY: 200 }],
      cancelable: true,
      preventDefault: () => {},
    });
    assert.equal(scroller.scrollTop, 90);

    // 3) Multi-touch does not drag
    emit('touchstart', {
      touches: [
        { clientX: 100, clientY: 200 },
        { clientX: 120, clientY: 220 },
      ],
      target: scroller,
    });
    emit('touchmove', {
      touches: [{ clientX: 160, clientY: 200 }],
      cancelable: true,
      preventDefault: () => {},
    });
    assert.equal(scroller.scrollTop, 90);

    // 4) evaluateCodexSwipe boundary threshold (48px exact ignored, 49px flips)
    assert.equal(evaluateCodexSwipe({ rawDx: -48, rawDy: 0, rotatedLandscape: false }), 0);
    assert.equal(evaluateCodexSwipe({ rawDx: -49, rawDy: 0, rotatedLandscape: false }), 1);

    cleanup();
  } finally {
    (globalThis as Record<string, unknown>).window = origWin;
    (globalThis as Record<string, unknown>).document = origDoc;
    (globalThis as Record<string, unknown>).HTMLElement = origHTMLElement;
  }
});

test('Challenger: Vite serve mode resolves devUI.ts core imports regardless of Windows drive-letter casing', async () => {
  const viteEntry = pathToFileURL(path.join(REPO_ROOT, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href;
  const { loadConfigFromFile } = (await import(viteEntry)) as {
    loadConfigFromFile: (
      configEnv: { command: 'serve' | 'build'; mode: string },
      configFile: string,
      configRoot: string
    ) => Promise<{
      config: {
        plugins?: unknown[];
      };
    } | null>;
  };

  const expectedCoreModules = ['affixes', 'maps', 'relics', 'runTypes', 'spells', 'types'];

  for (const appName of ['pc', 'mobile'] as const) {
    const appRoot = path.join(REPO_ROOT, 'apps', appName);
    const loaded = await loadConfigFromFile(
      { command: 'serve', mode: 'development' },
      path.join(appRoot, 'vite.config.ts'),
      appRoot
    );
    assert.ok(loaded, `${appName}: failed to load vite.config.ts`);

    const plugins = (loaded.config.plugins ?? []).flat() as Array<{
      name?: string;
      resolveId?: (source: string, importer?: string) => unknown;
    }>;
    const guardPlugin = plugins.find((p) => p?.name === 'mini-realm-wars-devtools-guard');
    assert.ok(guardPlugin && typeof guardPlugin.resolveId === 'function', `${appName}: missing devtools guard plugin`);

    const canonicalDevUi = path.resolve(REPO_ROOT, 'src', 'game', 'devUI.ts').replace(/\\/g, '/');
    const importerVariants = [canonicalDevUi];
    if (process.platform === 'win32' && /^[A-Za-z]:/.test(canonicalDevUi)) {
      const upper = canonicalDevUi[0].toUpperCase() + canonicalDevUi.slice(1);
      const lower = canonicalDevUi[0].toLowerCase() + canonicalDevUi.slice(1);
      importerVariants.push(upper, lower);
    }

    for (const importer of [...new Set(importerVariants)]) {
      for (const modName of expectedCoreModules) {
        const resolved = guardPlugin.resolveId(`./${modName}`, importer);
        assert.ok(
          typeof resolved === 'string' &&
            resolved.replace(/\\/g, '/').endsWith(`/packages/core/src/${modName}.ts`),
          `${appName}: resolveId('./${modName}', '${importer}') failed (got ${String(resolved)})`
        );
      }
    }
  }
});

test('Challenger: Vite build mode stubs devUI.ts and dev.css regardless of Windows path variants', async () => {
  const viteEntry = pathToFileURL(path.join(REPO_ROOT, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href;
  const { loadConfigFromFile } = (await import(viteEntry)) as {
    loadConfigFromFile: (
      configEnv: { command: 'serve' | 'build'; mode: string },
      configFile: string,
      configRoot: string
    ) => Promise<{
      config: {
        plugins?: unknown[];
      };
    } | null>;
  };

  for (const appName of ['pc', 'mobile'] as const) {
    const appRoot = path.join(REPO_ROOT, 'apps', appName);
    const loaded = await loadConfigFromFile(
      { command: 'build', mode: 'production' },
      path.join(appRoot, 'vite.config.ts'),
      appRoot
    );
    assert.ok(loaded, `${appName}: failed to load vite.config.ts in build mode`);

    const plugins = (loaded.config.plugins ?? []).flat() as Array<{
      name?: string;
      resolveId?: (source: string, importer?: string) => unknown;
      load?: (id: string) => unknown;
    }>;
    const guardPlugin = plugins.find((p) => p?.name === 'mini-realm-wars-devtools-guard');
    assert.ok(
      guardPlugin && typeof guardPlugin.resolveId === 'function' && typeof guardPlugin.load === 'function',
      `${appName}: missing devtools guard plugin in build mode`
    );

    const stubDevUi = guardPlugin.resolveId('../../../src/game/devUI.ts', path.join(appRoot, 'src', 'main.ts'));
    assert.equal(typeof stubDevUi, 'string');
    assert.equal(guardPlugin.load(stubDevUi as string), 'export const DevToolsUI = null;');

    const stubDevUiWin = guardPlugin.resolveId('..\\..\\..\\src\\game\\devUI.ts', path.join(appRoot, 'src', 'main.ts'));
    assert.equal(stubDevUiWin, stubDevUi);

    const stubDevCss = guardPlugin.resolveId('@mini-realm-wars/core/styles/dev.css', path.join(appRoot, 'src', 'main.ts'));
    assert.equal(typeof stubDevCss, 'string');
    assert.equal(guardPlugin.load(stubDevCss as string), '');
  }
});

test('Challenger: sync-assets.mjs handles --targets=pc,mobile and skips unknown targets cleanly', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mrw-sync-targets-'));
  try {
    const scriptsDir = path.join(tmpRoot, 'scripts');
    const srcSprites = path.join(tmpRoot, 'packages', 'assets', 'sprites');
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(path.join(srcSprites, 'ui'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'apps', 'pc'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'apps', 'mobile'), { recursive: true });

    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', 'sync-assets.mjs'),
      path.join(scriptsDir, 'sync-assets.mjs')
    );
    fs.writeFileSync(path.join(srcSprites, 'ui', 'icon.webp'), 'WEBP');

    const out = execFileSync(
      process.execPath,
      [path.join(scriptsDir, 'sync-assets.mjs'), '--targets=pc,mobile,tablet'],
      { encoding: 'utf8' }
    );
    assert.match(out, /apps\/pc\/public\/sprites: 1 WebP ready \(1 copied, 0 pruned\)/);
    assert.match(out, /apps\/mobile\/public\/sprites: 1 WebP ready \(1 copied, 0 pruned\)/);
    assert.match(out, /Skipped apps\/tablet/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Challenger: build-all.mjs keeps Mobile VITE_BASE_PATH=./ under relative root and appends mobile/ only for absolute base paths', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mrw-build-all-'));
  try {
    const scriptsDir = path.join(tmpRoot, 'scripts');
    const binDir = path.join(tmpRoot, 'bin');
    const pcDist = path.join(tmpRoot, 'apps', 'pc', 'dist');
    const mobileDist = path.join(tmpRoot, 'apps', 'mobile', 'dist');
    const logFile = path.join(tmpRoot, 'invocations.log');

    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(binDir, { recursive: true });
    fs.mkdirSync(pcDist, { recursive: true });
    fs.mkdirSync(mobileDist, { recursive: true });
    fs.writeFileSync(path.join(pcDist, 'index.html'), 'PC');
    fs.writeFileSync(path.join(mobileDist, 'index.html'), 'MOBILE');

    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', 'build-all.mjs'),
      path.join(scriptsDir, 'build-all.mjs')
    );

    if (process.platform === 'win32') {
      fs.writeFileSync(
        path.join(binDir, 'npm.cmd'),
        `@echo off\r\necho %VITE_BASE_PATH%^|%*>>"${logFile}"\r\n`
      );
    } else {
      const npmShim = path.join(binDir, 'npm');
      fs.writeFileSync(npmShim, `#!/bin/sh\necho "$VITE_BASE_PATH|$*" >> "${logFile}"\n`);
      fs.chmodSync(npmShim, 0o755);
    }

    const pathSep = process.platform === 'win32' ? ';' : ':';
    const envWithShim = {
      ...process.env,
      PATH: `${binDir}${pathSep}${process.env.PATH || ''}`,
    };

    // Case 1: VITE_BASE_PATH=./ must NOT become ./mobile/
    execFileSync(process.execPath, [path.join(scriptsDir, 'build-all.mjs')], {
      env: { ...envWithShim, VITE_BASE_PATH: './' },
      encoding: 'utf8',
    });
    const relLog = fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/);
    assert.equal(relLog.length, 2);
    assert.match(relLog[0], /^\.\/\|--workspace=@mini-realm-wars\/pc run build/);
    assert.match(relLog[1], /^\.\/\|--workspace=@mini-realm-wars\/mobile run build/);
    assert.equal(relLog[1].includes('./mobile/'), false);
    assert.equal(fs.readFileSync(path.join(tmpRoot, 'dist', 'index.html'), 'utf8'), 'PC');
    assert.equal(fs.readFileSync(path.join(tmpRoot, 'dist', 'mobile', 'index.html'), 'utf8'), 'MOBILE');

    // Case 2: Non-relative subpath appends mobile/
    fs.writeFileSync(logFile, '');
    execFileSync(process.execPath, [path.join(scriptsDir, 'build-all.mjs')], {
      env: { ...envWithShim, VITE_BASE_PATH: '/mini-realm-wars' },
      encoding: 'utf8',
    });
    const subLog = fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/);
    assert.equal(subLog.length, 2);
    assert.match(subLog[0], /^\/mini-realm-wars\/\|--workspace=@mini-realm-wars\/pc run build/);
    assert.match(subLog[1], /^\/mini-realm-wars\/mobile\/\|--workspace=@mini-realm-wars\/mobile run build/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Challenger: shared.css isolates mobile-landscape rules & mobile style.css maps 90deg CW safe-area insets', () => {
  const sharedCss = fs.readFileSync(
    path.join(REPO_ROOT, 'packages', 'core', 'src', 'styles', 'shared.css'),
    'utf8'
  );
  assert.equal(
    /html\.mobile-landscape-/.test(sharedCss),
    false,
    'shared.css must not contain html.mobile-landscape-* selectors'
  );

  const mobileCss = fs.readFileSync(path.join(REPO_ROOT, 'apps', 'mobile', 'src', 'style.css'), 'utf8');
  const topbarBlock = mobileCss.match(
    /html\.mobile-landscape-rotated #top-bar,\s*html\.mobile-landscape-rotated \.run-topbar\s*\{([^}]*)\}/
  );
  assert.ok(topbarBlock, 'Missing rotated topbar safe-area rule');
  assert.match(topbarBlock[1], /padding-top:\s*max\([^)]*env\(safe-area-inset-right/);
  assert.match(topbarBlock[1], /padding-left:\s*max\([^)]*env\(safe-area-inset-top/);
  assert.match(topbarBlock[1], /padding-right:\s*max\([^)]*env\(safe-area-inset-bottom/);

  const bottomBarBlock = mobileCss.match(/html\.mobile-landscape-rotated #bottom-bar\s*\{([^}]*)\}/);
  assert.ok(bottomBarBlock, 'Missing rotated #bottom-bar safe-area rule');
  assert.match(bottomBarBlock[1], /padding-right:\s*max\([^)]*env\(safe-area-inset-bottom/);
  assert.match(bottomBarBlock[1], /padding-bottom:\s*max\([^)]*env\(safe-area-inset-left/);

  const codexBlock = mobileCss.match(/html\.mobile-landscape-rotated \.codex-backdrop\s*\{([^}]*)\}/);
  assert.ok(codexBlock, 'Missing rotated .codex-backdrop safe-area rule');
  assert.match(
    codexBlock[1],
    /padding:\s*max\([^;]*safe-area-inset-right[^;]*\)\s+max\([^;]*safe-area-inset-bottom[^;]*\)\s+max\([^;]*safe-area-inset-left[^;]*\)\s+max\([^;]*safe-area-inset-top[^;]*\)/s
  );
});

test('Challenger: built PC & Mobile dist bundles resolve --kr-bg-* via URL() and expand %BASE_URL% in HTML', () => {
  for (const distDir of [
    path.join(REPO_ROOT, 'apps', 'pc', 'dist'),
    path.join(REPO_ROOT, 'apps', 'mobile', 'dist'),
  ]) {
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    assert.equal(html.includes('%BASE_URL%'), false, `${distDir}: unexpanded %BASE_URL% in index.html`);
    assert.match(html, /<link\s+rel="icon"[^>]+href="\.\/sprites\/ui\/crown_master\.webp"/i);
    assert.match(html, /<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"/i);

    const jsFiles = fs
      .readdirSync(path.join(distDir, 'assets'))
      .filter((f) => f.endsWith('.js'))
      .map((f) => fs.readFileSync(path.join(distDir, 'assets', f), 'utf8'));
    const combinedJs = jsFiles.join('\n');
    assert.match(combinedJs, /--kr-bg-title/);
    assert.match(combinedJs, /new URL\(/);
    assert.match(combinedJs, /document\.baseURI/);
  }
});
