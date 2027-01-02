import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  findScrollableAncestor,
  isCompactLandscape,
  isMobileViewport,
  isRotatedLandscape,
  isTabletLandscape,
  syncMobileLandscapeMode,
} from '../apps/mobile/src/viewport';

const REPO_ROOT = process.env.MRW_REPO_ROOT || path.resolve(process.cwd());
const SOURCE_SPRITES_DIR = path.join(REPO_ROOT, 'packages', 'assets', 'sprites');

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.isFile()) results.push(full);
  }
  return results;
}

test('Mobile viewport.ts classifies 390x844, 844x390, 320x568, 600x960 tablet, and scrollable ancestors cleanly', () => {
  const origWin = (globalThis as Record<string, unknown>).window;
  const origDoc = (globalThis as Record<string, unknown>).document;
  const origHTMLElement = (globalThis as Record<string, unknown>).HTMLElement;

  class FakeHTMLElement {
    public id = '';
    public className = '';
    public parentElement: FakeHTMLElement | null = null;
    public scrollHeight = 0;
    public clientHeight = 0;
    public scrollWidth = 0;
    public clientWidth = 0;
    public styleObj = { overflowY: 'visible', overflowX: 'visible' };
    public style = {
      setProperty: (k: string, v: string) => {
        cssProps.set(k, v);
      },
      removeProperty: (k: string) => {
        cssProps.delete(k);
      },
    };
    public classList = {
      toggle: (name: string, force?: boolean) => {
        if (force) classes.add(name);
        else classes.delete(name);
        return force ?? false;
      },
      contains: (name: string) => classes.has(name),
    };
  }

  const classes = new Set<string>();
  const cssProps = new Map<string, string>();
  const rootEl = new FakeHTMLElement();
  const bodyEl = new FakeHTMLElement();

  let mockW = 390;
  let mockH = 844;
  let mockCoarse = true;

  (globalThis as Record<string, unknown>).HTMLElement = FakeHTMLElement;
  (globalThis as Record<string, unknown>).window = {
    get innerWidth() {
      return mockW;
    },
    get innerHeight() {
      return mockH;
    },
    matchMedia: (q: string) => ({
      matches: q.includes('coarse') ? mockCoarse : false,
    }),
    getComputedStyle: (el: FakeHTMLElement) => el.styleObj,
  };
  (globalThis as Record<string, unknown>).document = {
    documentElement: rootEl,
    body: bodyEl,
  };

  try {
    const cases = [
      {
        name: '390x844 portrait phone -> rotated compact',
        w: 390,
        h: 844,
        coarse: true,
        mobile: true,
        rotated: true,
        compact: true,
        tablet: false,
        rotW: '844px',
        rotH: '390px',
      },
      {
        name: '844x390 native landscape phone -> non-rotated compact',
        w: 844,
        h: 390,
        coarse: true,
        mobile: true,
        rotated: false,
        compact: true,
        tablet: false,
      },
      {
        name: '320x568 small portrait phone -> rotated compact',
        w: 320,
        h: 568,
        coarse: true,
        mobile: true,
        rotated: true,
        compact: true,
        tablet: false,
        rotW: '568px',
        rotH: '320px',
      },
      {
        name: '600x960 rotated tablet -> rotated tablet (NOT compact)',
        w: 600,
        h: 960,
        coarse: true,
        mobile: true,
        rotated: true,
        compact: false,
        tablet: true,
        rotW: '960px',
        rotH: '600px',
      },
      {
        name: '1440x900 desktop -> not mobile',
        w: 1440,
        h: 900,
        coarse: false,
        mobile: false,
        rotated: false,
        compact: false,
        tablet: true,
      },
    ];

    for (const tc of cases) {
      mockW = tc.w;
      mockH = tc.h;
      mockCoarse = tc.coarse;
      syncMobileLandscapeMode();

      assert.equal(isMobileViewport(), tc.mobile, `${tc.name}: isMobileViewport`);
      assert.equal(isRotatedLandscape(), tc.rotated, `${tc.name}: isRotatedLandscape`);
      assert.equal(isCompactLandscape(), tc.compact, `${tc.name}: isCompactLandscape`);
      assert.equal(isTabletLandscape(), tc.tablet, `${tc.name}: isTabletLandscape`);
      assert.equal(classes.has('mobile-landscape-rotated'), tc.rotated, `${tc.name}: class rotated`);
      assert.equal(classes.has('mobile-landscape-compact'), tc.compact, `${tc.name}: class compact`);
      assert.equal(classes.has('mobile-landscape-tablet'), tc.tablet, `${tc.name}: class tablet`);
      if (tc.rotW) {
        assert.equal(cssProps.get('--app-rot-w'), tc.rotW);
        assert.equal(cssProps.get('--app-rot-h'), tc.rotH);
      } else {
        assert.equal(cssProps.has('--app-rot-w'), false);
      }
    }

    // Scrollable ancestor checks: exclude #game-canvas, allow .codex-page-content & .codex-ribbons, no dead .codex-stage check
    const codexStage = new FakeHTMLElement();
    codexStage.className = 'codex-book-stage';
    codexStage.parentElement = bodyEl;

    const codexPageContent = new FakeHTMLElement();
    codexPageContent.className = 'codex-page-content';
    codexPageContent.parentElement = codexStage;
    codexPageContent.styleObj = { overflowY: 'auto', overflowX: 'hidden' };
    codexPageContent.scrollHeight = 800;
    codexPageContent.clientHeight = 320;

    const innerText = new FakeHTMLElement();
    innerText.parentElement = codexPageContent;
    assert.equal(findScrollableAncestor(innerText as unknown as EventTarget), codexPageContent);

    const ribbons = new FakeHTMLElement();
    ribbons.className = 'codex-ribbons';
    ribbons.parentElement = bodyEl;
    ribbons.styleObj = { overflowY: 'hidden', overflowX: 'auto' };
    ribbons.scrollWidth = 700;
    ribbons.clientWidth = 340;
    assert.equal(findScrollableAncestor(ribbons as unknown as EventTarget), ribbons);

    const scrollableParent = new FakeHTMLElement();
    scrollableParent.parentElement = bodyEl;
    scrollableParent.styleObj = { overflowY: 'auto', overflowX: 'auto' };
    scrollableParent.scrollHeight = 900;
    scrollableParent.clientHeight = 500;

    const gameCanvas = new FakeHTMLElement();
    gameCanvas.id = 'game-canvas';
    gameCanvas.parentElement = scrollableParent;
    assert.equal(findScrollableAncestor(gameCanvas as unknown as EventTarget), null);

    const viewportSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps', 'mobile', 'src', 'viewport.ts'),
      'utf8'
    );
    assert.equal(viewportSrc.includes('.codex-stage'), false, 'Dead .codex-stage check must be removed');
  } finally {
    (globalThis as Record<string, unknown>).window = origWin;
    (globalThis as Record<string, unknown>).document = origDoc;
    (globalThis as Record<string, unknown>).HTMLElement = origHTMLElement;
  }
});

test('Protected files (devUI.ts, assets/, .github/workflows/deploy.yml) remain intact and untracked/gitignored', () => {
  const devUiPath = path.join(REPO_ROOT, 'src', 'game', 'devUI.ts');
  const assetsDir = path.join(REPO_ROOT, 'assets');
  const deployYml = path.join(REPO_ROOT, '.github', 'workflows', 'deploy.yml');

  assert.ok(fs.existsSync(devUiPath), 'Protected src/game/devUI.ts must exist');
  assert.ok(fs.statSync(devUiPath).size > 0, 'Protected src/game/devUI.ts must not be empty');
  assert.ok(fs.existsSync(assetsDir), 'Protected assets/ directory must exist');
  assert.ok(walkFiles(assetsDir).length >= 90, 'Protected assets/ must retain raw artwork');
  assert.ok(fs.existsSync(deployYml), 'Protected .github/workflows/deploy.yml must exist');
  assert.ok(fs.statSync(deployYml).size > 0, 'Protected .github/workflows/deploy.yml must not be empty');

  const trackedCheck = (relPath: string) =>
    spawnSync('git', ['ls-files', '--', relPath], { cwd: REPO_ROOT, encoding: 'utf8' });

  assert.equal(trackedCheck('src/game/devUI.ts').stdout.trim(), '', 'devUI.ts must not be tracked');
  assert.equal(
    trackedCheck('.github/workflows/deploy.yml').stdout.trim(),
    '',
    'deploy.yml must not be tracked'
  );

  // assets/ is gitignored (only legacy assets/art-samples/ was previously tracked); verify zero modifications or newly staged assets
  const nonSampleTrackedAssets = trackedCheck('assets')
    .stdout.trim()
    .split(/\r?\n/)
    .filter((line) => line.length > 0 && !line.startsWith('assets/art-samples/'));
  assert.deepEqual(nonSampleTrackedAssets, [], 'No raw assets outside legacy art-samples may be tracked');

  const statusProtected = spawnSync(
    'git',
    ['status', '--porcelain', '--', 'src/game/devUI.ts', 'assets'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  );
  assert.equal(statusProtected.stdout.trim(), '', 'Protected devUI.ts and assets/ must have zero git changes');

  const stagedDeploy = spawnSync(
    'git',
    ['diff', '--cached', '--name-only', '--', '.github/workflows/deploy.yml'],
    { cwd: REPO_ROOT, encoding: 'utf8' }
  );
  assert.equal(stagedDeploy.stdout.trim(), '', '.github/workflows/deploy.yml must not be staged');

  const ignoreCheck = spawnSync('git', ['check-ignore', 'src/game/devUI.ts', 'assets/'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(ignoreCheck.status, 0, 'src/game/devUI.ts and assets/ must stay gitignored');
});

test('Dist outputs (apps/pc/dist, apps/mobile/dist, ./dist, ./dist/mobile) have zero dev residue, WebP parity, relative CSS urls, icon & manifest', () => {
  const sourceWebps = walkFiles(SOURCE_SPRITES_DIR)
    .map((f) => path.relative(SOURCE_SPRITES_DIR, f).replace(/\\/g, '/'))
    .sort();
  assert.ok(sourceWebps.length >= 234);

  const targets = [
    { name: 'apps/pc/dist', dir: path.join(REPO_ROOT, 'apps', 'pc', 'dist'), isMobile: false },
    { name: 'apps/mobile/dist', dir: path.join(REPO_ROOT, 'apps', 'mobile', 'dist'), isMobile: true },
    { name: './dist', dir: path.join(REPO_ROOT, 'dist'), isMobile: false },
    { name: './dist/mobile', dir: path.join(REPO_ROOT, 'dist', 'mobile'), isMobile: true },
  ];

  for (const target of targets) {
    assert.ok(fs.existsSync(target.dir), `Missing build output directory: ${target.name}`);
    const indexHtmlPath = path.join(target.dir, 'index.html');
    const manifestPath = path.join(target.dir, 'manifest.webmanifest');
    const assetsDir = path.join(target.dir, 'assets');
    const spritesDir = path.join(target.dir, 'sprites');

    assert.ok(fs.existsSync(indexHtmlPath), `${target.name}: missing index.html`);
    assert.ok(fs.existsSync(manifestPath), `${target.name}: missing manifest.webmanifest`);
    assert.ok(fs.existsSync(assetsDir), `${target.name}: missing assets/`);
    assert.ok(fs.existsSync(spritesDir), `${target.name}: missing sprites/`);

    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    assert.match(html, /<link\s+rel="icon"[^>]+crown_master\.webp/i, `${target.name}: missing favicon`);
    assert.equal(html.includes('devUI'), false, `${target.name}: index.html contains devUI`);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      start_url?: string;
      scope?: string;
      display?: string;
      orientation?: string;
      icons?: Array<{ src: string; type?: string }>;
    };
    assert.equal(manifest.start_url, './', `${target.name}: manifest start_url`);
    assert.equal(manifest.scope, './', `${target.name}: manifest scope`);
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, `${target.name}: manifest icons`);
    if (target.isMobile) {
      assert.equal(manifest.orientation, 'landscape', `${target.name}: mobile orientation`);
      assert.equal(manifest.display, 'fullscreen', `${target.name}: mobile display`);
    }

    const builtAssets = walkFiles(assetsDir);
    const jsFiles = builtAssets.filter((f) => f.endsWith('.js'));
    const cssFiles = builtAssets.filter((f) => f.endsWith('.css'));
    assert.ok(jsFiles.length > 0, `${target.name}: expected built JS bundles`);
    assert.ok(cssFiles.length > 0, `${target.name}: expected built CSS bundles`);

    for (const jsFile of jsFiles) {
      const js = fs.readFileSync(jsFile, 'utf8');
      assert.equal(js.includes('devUI'), false, `${target.name} ${path.basename(jsFile)}: devUI leaked`);
      assert.equal(js.includes('dev-fab-btn'), false, `${target.name} ${path.basename(jsFile)}: dev-fab-btn leaked`);
      assert.equal(js.includes('dev-drawer'), false, `${target.name} ${path.basename(jsFile)}: dev-drawer leaked`);
    }

    for (const cssFile of cssFiles) {
      const css = fs.readFileSync(cssFile, 'utf8');
      assert.equal(css.includes('dev-fab-btn'), false, `${target.name} ${path.basename(cssFile)}: dev-fab-btn CSS leaked`);
      assert.equal(css.includes('dev-drawer'), false, `${target.name} ${path.basename(cssFile)}: dev-drawer CSS leaked`);
      assert.equal(
        /url\(\s*['"]?\/sprites\//.test(css),
        false,
        `${target.name} ${path.basename(cssFile)}: root-absolute url('/sprites/...) found`
      );
    }

    const distSpriteFiles = walkFiles(spritesDir);
    const nonWebp = distSpriteFiles.filter((f) => path.extname(f) !== '.webp');
    assert.equal(nonWebp.length, 0, `${target.name}: non-WebP files in sprites/: ${nonWebp.join(', ')}`);

    const distWebps = distSpriteFiles
      .map((f) => path.relative(spritesDir, f).replace(/\\/g, '/'))
      .sort();
    assert.deepEqual(distWebps, sourceWebps, `${target.name}: sprites/ WebP parity mismatch`);

    const audioDir = path.join(target.dir, 'audio');
    assert.ok(fs.existsSync(audioDir), `${target.name}: missing audio/`);
    assert.ok(
      fs.existsSync(path.join(audioDir, 'bgm', 'bgm_title_map.mp3')),
      `${target.name}: missing audio/bgm/bgm_title_map.mp3`
    );
    assert.ok(
      fs.existsSync(path.join(audioDir, 'bgm', 'bgm_battle.mp3')),
      `${target.name}: missing audio/bgm/bgm_battle.mp3`
    );
  }
});
