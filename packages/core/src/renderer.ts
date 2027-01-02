import { INITIAL_SPELLS, NODE_CONFIG, WORLD_WIDTH } from './constants';
import { DEFAULT_PC_VIEWPORT, ViewportProfile } from './contracts';
import { GameEngine } from './engine';
import { getTeamVisualForFaction, getUnitSpriteFactionForTeam } from './factions';
import { InputController } from './input';
import { sampleQuadCurve } from './maps';
import { sprites } from './sprites';
import { EdgeState, NodeState, SceneryKind, SceneryProp, SoldierState, TerrainTheme, Vec2 } from './types';
import { drawCenteredIconText, isDrawableSprite, measureIconTextWidth, VfxRenderer } from './vfx';

interface ThemePalette {
  bgFallback: string;
  vignetteColor: string;
  roadGrassShadow: string;
  roadInk: string;
  roadEdgeDirt: string;
  roadBaseDirt: string;
  roadHighlightDirt: string;
  stoneFills: [string, string, string];
  stoneStroke: string;
  stoneHighlight: string;
  tuftColor: string;
  tuftStroke: string;
}

const THEME_PALETTES: Record<TerrainTheme, ThemePalette> = {
  meadow: {
    bgFallback: '#74b838',
    vignetteColor: 'rgba(26, 62, 16, 0.22)',
    roadGrassShadow: 'rgba(34, 72, 18, 0.32)',
    roadInk: '#3d2616',
    roadEdgeDirt: '#c5853d',
    roadBaseDirt: '#e7b462',
    roadHighlightDirt: '#f4cf84',
    stoneFills: ['#e7cb93', '#dcba7b', '#efe0b3'],
    stoneStroke: '#59391f',
    stoneHighlight: 'rgba(255, 248, 224, 0.55)',
    tuftColor: '#69ad32',
    tuftStroke: '#2e5716',
  },
  autumn: {
    bgFallback: '#b88934',
    vignetteColor: 'rgba(66, 42, 12, 0.22)',
    roadGrassShadow: 'rgba(78, 48, 16, 0.30)',
    roadInk: '#3c2414',
    roadEdgeDirt: '#b87430',
    roadBaseDirt: '#e2ac5c',
    roadHighlightDirt: '#f2ca82',
    stoneFills: ['#e6c58c', '#d8b070', '#f0dbb0'],
    stoneStroke: '#58361b',
    stoneHighlight: 'rgba(255, 246, 218, 0.52)',
    tuftColor: '#a67b2a',
    tuftStroke: '#4c3412',
  },
  highland: {
    bgFallback: '#8c9472',
    vignetteColor: 'rgba(42, 38, 30, 0.24)',
    roadGrassShadow: 'rgba(48, 42, 32, 0.34)',
    roadInk: '#34261c',
    roadEdgeDirt: '#a87d4c',
    roadBaseDirt: '#d4ae76',
    roadHighlightDirt: '#e8ca96',
    stoneFills: ['#d4c7ad', '#c2b396', '#e6dcc5'],
    stoneStroke: '#4c3c2c',
    stoneHighlight: 'rgba(255, 250, 236, 0.50)',
    tuftColor: '#818c64',
    tuftStroke: '#3c422c',
  },
  boss_frost: {
    bgFallback: '#c5e8f7',
    vignetteColor: 'rgba(32, 74, 110, 0.20)',
    roadGrassShadow: 'rgba(54, 102, 142, 0.28)',
    roadInk: '#274056',
    roadEdgeDirt: '#94b8cf',
    roadBaseDirt: '#bdd7e6',
    roadHighlightDirt: '#dceef7',
    stoneFills: ['#d2e6f2', '#bdd6e6', '#e7f4fb'],
    stoneStroke: '#38556e',
    stoneHighlight: 'rgba(255, 255, 255, 0.72)',
    tuftColor: '#98cbe3',
    tuftStroke: '#3d6b87',
  },
  boss_void: {
    bgFallback: '#454368',
    vignetteColor: 'rgba(16, 10, 36, 0.32)',
    roadGrassShadow: 'rgba(18, 12, 42, 0.42)',
    roadInk: '#1e1530',
    roadEdgeDirt: '#4f4570',
    roadBaseDirt: '#695d8f',
    roadHighlightDirt: '#8274ab',
    stoneFills: ['#786c9e', '#655a8a', '#8e82b5'],
    stoneStroke: '#2b1e42',
    stoneHighlight: 'rgba(218, 198, 255, 0.42)',
    tuftColor: '#584b7d',
    tuftStroke: '#281d42',
  },
  boss_obsidian: {
    bgFallback: '#4f453e',
    vignetteColor: 'rgba(22, 12, 10, 0.34)',
    roadGrassShadow: 'rgba(20, 12, 10, 0.44)',
    roadInk: '#241814',
    roadEdgeDirt: '#594b42',
    roadBaseDirt: '#736256',
    roadHighlightDirt: '#8c786a',
    stoneFills: ['#7c6d63', '#685a51', '#918075'],
    stoneStroke: '#32231c',
    stoneHighlight: 'rgba(255, 210, 170, 0.35)',
    tuftColor: '#594d45',
    tuftStroke: '#2b201a',
  },
};

const INK = '#2a1d15';

interface RibbonSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  tx: number;
  ty: number;
  halfW: number;
  t: number;
}

interface BuiltRibbon {
  edge: EdgeState;
  samples: RibbonSample[];
}

function hash2(a: number, b: number): number {
  let n = Math.imul(Math.floor(a * 131 + b * 977), 374761393);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private animTime = 0;
  private vfxRenderer = new VfxRenderer();
  private viewport: ViewportProfile;

  // Offscreen high-DPI baked static map (grass + hand-inked cobble roads + castle dirt plazas)
  private terrainCache: HTMLCanvasElement | null = null;
  private cachedMapId = '';
  private cachedSpriteVersion = -1;
  private cachedGrassPattern: CanvasPattern | null = null;
  private cachedPatternTheme: TerrainTheme | null = null;
  private cachedPatternVersion = -1;

  constructor(canvas: HTMLCanvasElement, viewport: ViewportProfile = DEFAULT_PC_VIEWPORT) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.viewport = viewport;
  }

  /** Warm only the current battle's map sprites and selected spell VFX. */
  public async preloadForBattle(engine: GameEngine): Promise<void> {
    await Promise.all([
      sprites.preloadForBattle(engine),
      this.vfxRenderer.preloadForBattle(
        engine.spells.map((spell) => spell.id),
        engine.bossId
      ),
    ]);
  }

  public render(
    canvas: HTMLCanvasElement,
    engine: GameEngine,
    input: InputController,
    dt: number
  ): void {
    this.animTime += dt;
    const worldW = engine.worldWidth;
    const worldH = engine.worldHeight;
    this.vfxRenderer.updateAmbient(engine.map.theme, dt, engine.paused, worldW, worldH);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(320, canvas.clientWidth);
    const cssH = Math.max(240, canvas.clientHeight);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);

    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    input.updateViewport(cssW, cssH);
    const { scale, offsetX, offsetY } = input.transform;
    const pal = THEME_PALETTES[engine.map.theme];
    const ctx = this.ctx;

    // Ensure high-res baked terrain canvas is fresh for current map & loaded sprites
    this.ensureTerrainBaked(engine, pal);

    ctx.save();
    ctx.scale(dpr, dpr);

    // Seamless grass bleed outside 16:9 logical frame using the same hand-drawn tile
    ctx.fillStyle = pal.bgFallback;
    ctx.fillRect(0, 0, cssW, cssH);

    // Enter logical world space (1280x720 default, up to 1680x945 on Act 3 grand maps)
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const bleedPattern = this.getGrassPattern(engine.map.theme);
    if (bleedPattern) {
      ctx.fillStyle = bleedPattern;
      ctx.fillRect(-800, -600, worldW + 1600, worldH + 1200);
    }

    // 1. Draw pre-baked hand-drawn meadow + curved cobble roads + castle dirt plazas
    if (this.terrainCache) {
      ctx.drawImage(this.terrainCache, 0, 0, worldW, worldH);
    }

    // 1.5 Subtle theme atmosphere backdrop (cold wind ribbons, void peripheral rifts, lava edge glow)
    this.vfxRenderer.drawAmbientBack(ctx, engine.map.theme, this.animTime, worldW, worldH);

    // 2. Ground overlays (flowers, tower ranges, boss seal/anchor chains, road buffs/hazards/frozen roads, void rifts, supply lines, active/pending spells, drag preview)
    this.drawGroundFlowers(engine.scenery, engine.map.theme);
    this.drawTowerRanges(engine, input);
    this.drawBossSealChains(engine);
    this.drawRoadEffects(engine);
    this.drawVoidRifts(engine);
    this.drawSupplyLines(engine);
    this.drawDragPreview(engine, input);
    this.drawActiveAreaSpells(engine);
    this.drawPendingSpells(engine);

    // 3. Ground faction ownership rings & ground-plane VFX ripples/decals under buildings
    this.drawNodeGroundRings(engine, input);
    this.vfxRenderer.drawGroundVfx(ctx, engine.vfx, this.animTime);

    // 4. Unified 2.5D Y-sorted world entities (scenery props, buildings, marching/fighting soldiers)
    this.drawSortedWorldEntities(engine);

    // 4.5 Mid-air combat & building VFX (upgrade light pillars, slashes, sparks, death shards, spire beams, siege smoke, full-cap shimmer, boss living cores)
    const siegedNodeIds = new Set<string>();
    for (const s of engine.soldiers) {
      if (s.hp > 0 && s.mode === 'sieging' && s.team !== 'player') {
        const tn = engine.nodeMap.get(s.toNodeId);
        if (tn && tn.team === 'player') siegedNodeIds.add(tn.id);
      }
    }
    const fullCapNodeIds = new Set<string>();
    for (const n of engine.nodes) {
      if (
        n.team === 'player' &&
        NODE_CONFIG[n.type].prodRates[n.level - 1] > 0 &&
        n.troops >= engine.getNodeCap(n) - 0.05
      ) {
        fullCapNodeIds.add(n.id);
      }
    }
    const bossCharging =
      Boolean(engine.bossId) &&
      (engine.voidRifts.length > 0 ||
        engine.pendingSpells.some(
          (ps) => ps.spellId === 'boss_meteor' || ps.spellId === 'boss_blizzard'
        ));

    this.vfxRenderer.drawWorldVfx(
      ctx,
      engine.vfx,
      engine.nodes,
      engine.bossId,
      this.animTime,
      engine.harvestHornTimer,
      engine.bloodFuryTimer,
      siegedNodeIds,
      fullCapNodeIds,
      bossCharging
    );

    // 5. Crisp gameplay HUD overlays above buildings/trees (troop count pills, stars, upgrade arrow, shields)
    this.drawNodeOverlays(engine, input);
    this.drawDragPreviewLabels(engine, input);

    // 6. Air layer (projectiles with trails, legacy particles, foreground theme ambient, global buff vignette, crisp float text, spell cursor)
    this.drawProjectiles(engine);
    this.drawParticles(engine);
    this.vfxRenderer.drawAmbientFront(ctx, engine.map.theme, this.animTime, worldW, worldH);
    this.vfxRenderer.drawScreenBuffVignette(
      ctx,
      worldW,
      worldH,
      engine.bloodFuryTimer,
      engine.harvestHornTimer,
      this.animTime
    );
    this.vfxRenderer.drawLegacyFloatTexts(ctx, engine.particles, sprites);
    this.drawSpellCursorPreview(engine, input);

    ctx.restore();
  }

  private getGrassPattern(theme: TerrainTheme): CanvasPattern | null {
    if (
      this.cachedGrassPattern &&
      this.cachedPatternTheme === theme &&
      this.cachedPatternVersion === sprites.version
    ) {
      return this.cachedGrassPattern;
    }
    const tile = sprites.getTerrain(theme);
    if (!tile) return null;
    this.cachedGrassPattern = this.ctx.createPattern(tile, 'repeat');
    this.cachedPatternTheme = theme;
    this.cachedPatternVersion = sprites.version;
    return this.cachedGrassPattern;
  }

  private ensureTerrainBaked(engine: GameEngine, pal: ThemePalette): void {
    const cacheKey = engine.mapCacheKey || engine.map.id;
    if (
      this.terrainCache &&
      this.cachedMapId === cacheKey &&
      this.cachedSpriteVersion === sprites.version
    ) {
      return;
    }

    const worldW = engine.worldWidth;
    const worldH = engine.worldHeight;
    const bakeScale = Math.min(2, 3200 / Math.max(WORLD_WIDTH, worldW)); // crisp retina cache within 3200px GPU safety cap
    const targetPxW = Math.round(worldW * bakeScale);
    const targetPxH = Math.round(worldH * bakeScale);
    if (!this.terrainCache) {
      this.terrainCache = document.createElement('canvas');
    }
    if (this.terrainCache.width !== targetPxW || this.terrainCache.height !== targetPxH) {
      this.terrainCache.width = targetPxW;
      this.terrainCache.height = targetPxH;
    }
    const bctx = this.terrainCache.getContext('2d');
    if (!bctx) return;

    bctx.save();
    bctx.setTransform(bakeScale, 0, 0, bakeScale, 0, 0);

    // Step 1: Tile hand-drawn meadow texture
    const tile = sprites.getTerrain(engine.map.theme);
    if (tile) {
      const pat = bctx.createPattern(tile, 'repeat');
      if (pat) {
        bctx.fillStyle = pat;
        bctx.fillRect(0, 0, worldW, worldH);
      }
    } else {
      bctx.fillStyle = pal.bgFallback;
      bctx.fillRect(0, 0, worldW, worldH);
    }

    // Very gentle sunlit lift in upper-left center only (transparent at edges so outer bleed stays 100% seamless!)
    const sunGrad = bctx.createRadialGradient(
      worldW * 0.45,
      worldH * 0.42,
      40,
      worldW * 0.5,
      worldH * 0.5,
      worldW * 0.48
    );
    sunGrad.addColorStop(0, 'rgba(255, 250, 196, 0.12)');
    sunGrad.addColorStop(0.75, 'rgba(255, 250, 196, 0.03)');
    sunGrad.addColorStop(1, 'rgba(255, 250, 196, 0)');
    bctx.fillStyle = sunGrad;
    bctx.fillRect(0, 0, worldW, worldH);

    // Step 2: Bake unified hand-inked organic dirt & flagstone road network + castle dirt plazas
    this.bakeRoadNetwork(bctx, engine, pal);

    bctx.restore();

    this.cachedMapId = cacheKey;
    this.cachedSpriteVersion = sprites.version;
  }

  private buildEdgeRibbon(engine: GameEngine, edge: EdgeState, idx: number): BuiltRibbon {
    const a = engine.nodeMap.get(edge.from)!;
    const b = engine.nodeMap.get(edge.to)!;
    const c = { x: edge.cx, y: edge.cy };
    const steps = Math.max(18, Math.ceil(edge.length / 8));
    const baseHalfW = edge.isShortcut ? 15.5 : 22.5;
    const samples: RibbonSample[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = sampleQuadCurve(a, c, b, t);
      const pPrev = sampleQuadCurve(a, c, b, Math.max(0, t - 0.015));
      const pNext = sampleQuadCurve(a, c, b, Math.min(1, t + 0.015));
      let tx = pNext.x - pPrev.x;
      let ty = pNext.y - pPrev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const nx = -ty;
      const ny = tx;

      // Gentle organic hand-drawn width wobble along the path (wider slightly near gates)
      const endFlare = Math.pow(Math.abs(t * 2 - 1), 3) * 3.8;
      const wobble =
        Math.sin(t * Math.PI * 5 + idx * 1.9) * 1.9 +
        Math.sin(t * Math.PI * 13 + idx * 3.1) * 0.9;
      samples.push({
        x: p.x,
        y: p.y,
        nx,
        ny,
        tx,
        ty,
        halfW: baseHalfW + endFlare + wobble,
        t,
      });
    }
    return { edge, samples };
  }

  private traceRibbonPolygon(
    ctx: CanvasRenderingContext2D,
    ribbon: BuiltRibbon,
    extraHalfW: number,
    edgeIndex: number
  ): void {
    const pts = ribbon.samples;
    if (pts.length < 2) return;

    ctx.beginPath();
    // Left bank forward
    for (let i = 0; i < pts.length; i++) {
      const s = pts[i];
      const jag = Math.sin(i * 1.45 + edgeIndex * 2.3) * 1.3;
      const w = s.halfW + extraHalfW + jag;
      const px = s.x + s.nx * w;
      const py = s.y + s.ny * w;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    // Right bank backward
    for (let i = pts.length - 1; i >= 0; i--) {
      const s = pts[i];
      const jag = Math.cos(i * 1.35 + edgeIndex * 1.7) * 1.3;
      const w = s.halfW + extraHalfW + jag;
      const px = s.x - s.nx * w;
      const py = s.y - s.ny * w;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private traceNodePlaza(
    ctx: CanvasRenderingContext2D,
    node: NodeState,
    extraR: number,
    nodeIdx: number
  ): void {
    const cfg = NODE_CONFIG[node.type];
    const rx = cfg.radius * 1.18 + extraR;
    const ry = cfg.radius * 0.72 + extraR * 0.72;
    const cy = node.y + 10;
    const segs = 28;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const wob =
        1 +
        Math.sin(ang * 3 + nodeIdx * 1.7) * 0.055 +
        Math.cos(ang * 7 + nodeIdx * 2.9) * 0.025;
      const px = node.x + Math.cos(ang) * rx * wob;
      const py = cy + Math.sin(ang) * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private bakeRoadNetwork(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: ThemePalette
  ): void {
    const ribbons = engine.edges.map((e, idx) => this.buildEdgeRibbon(engine, e, idx));

    // Helper: fill all roads + all node dirt plazas in a single unified color pass (zero seam overlap!)
    const fillUnifiedPass = (extraW: number, fillStyle: string) => {
      ctx.fillStyle = fillStyle;
      for (let i = 0; i < ribbons.length; i++) {
        this.traceRibbonPolygon(ctx, ribbons[i], extraW, i);
        ctx.fill();
      }
      for (let i = 0; i < engine.nodes.length; i++) {
        this.traceNodePlaza(ctx, engine.nodes[i], extraW, i);
        ctx.fill();
      }
    };

    // Pass 1: Soft sunken grass rim shadow outside roads & plazas
    fillUnifiedPass(7.5, pal.roadGrassShadow);

    // Pass 2: Crisp hand-drawn dark brown ink outer border (same ink weight as buildings!)
    fillUnifiedPass(2.8, pal.roadInk);

    // Pass 3: Warm darker ochre soil shoulder along road edges
    fillUnifiedPass(0.2, pal.roadEdgeDirt);

    // Pass 4: Vibrant warm honey-ochre dirt main surface (concept art Variant B palette)
    fillUnifiedPass(-3.6, pal.roadBaseDirt);

    // Pass 5: Bright warm sunlit center dirt core
    fillUnifiedPass(-9.2, pal.roadHighlightDirt);

    // Pass 6: Soft curved hand-drawn soil contour strokes along non-cobble dirt sections
    ctx.save();
    ctx.lineCap = 'round';
    for (let idx = 0; idx < ribbons.length; idx++) {
      const r = ribbons[idx];
      const pts = r.samples;
      for (let lane = -1; lane <= 1; lane += 2) {
        ctx.strokeStyle = 'rgba(155, 96, 38, 0.25)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        let penDown = false;
        for (let i = 2; i < pts.length - 2; i++) {
          const s = pts[i];
          const drawSeg = Math.sin(s.t * 17 + idx * 3.3 + lane) > -0.15;
          const off = lane * s.halfW * 0.48 + Math.sin(i * 0.7) * 1.4;
          const px = s.x + s.nx * off;
          const py = s.y + s.ny * off;
          if (drawSeg) {
            if (!penDown) {
              ctx.moveTo(px, py);
              penDown = true;
            } else {
              ctx.lineTo(px, py);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // Pass 7: Clustered hand-inked irregular cobblestone / flagstone patches (Variant B signature!)
    this.bakeCobblestoneClusters(ctx, ribbons, engine.nodes, pal);

    // Pass 8: Tiny pebbles & warm dirt specks for organic texture
    ctx.save();
    for (let idx = 0; idx < ribbons.length; idx++) {
      const r = ribbons[idx];
      for (let i = 2; i < r.samples.length - 2; i += 2) {
        const s = r.samples[i];
        if (hash2(idx * 17 + i, 51) > 0.48) continue;
        const off = (hash2(idx, i * 13) * 2 - 1) * (s.halfW - 6);
        const px = s.x + s.nx * off;
        const py = s.y + s.ny * off;
        const rad = 1.1 + hash2(i, idx * 7) * 1.4;
        ctx.fillStyle = hash2(i * 3, idx) > 0.5 ? 'rgba(92, 56, 26, 0.45)' : 'rgba(255, 244, 210, 0.55)';
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Pass 9: Hand-inked little grass tufts biting softly into road borders
    this.bakeRoadEdgeGrassTufts(ctx, ribbons, engine.nodes, pal);
  }

  private bakeCobblestoneClusters(
    ctx: CanvasRenderingContext2D,
    ribbons: BuiltRibbon[],
    nodes: NodeState[],
    pal: ThemePalette
  ): void {
    // Hand-drawn rounded irregular masonry flagstone matching Concept Art Variant B
    const drawFlagstone = (
      cx: number,
      cy: number,
      ang: number,
      halfL: number,
      halfW: number,
      seedA: number,
      seedB: number
    ) => {
      const fill = pal.stoneFills[Math.floor(hash2(seedA, seedB) * pal.stoneFills.length)];
      // 4 slightly warped corners -> rounded organic paving slab (not tiny oval rice grains!)
      const corners: Vec2[] = [
        {
          x: -halfL * (0.86 + hash2(seedA + 1, seedB) * 0.24),
          y: -halfW * (0.84 + hash2(seedA, seedB + 1) * 0.26),
        },
        {
          x: halfL * (0.86 + hash2(seedA + 2, seedB) * 0.24),
          y: -halfW * (0.84 + hash2(seedA, seedB + 2) * 0.26),
        },
        {
          x: halfL * (0.86 + hash2(seedA + 3, seedB) * 0.24),
          y: halfW * (0.84 + hash2(seedA, seedB + 3) * 0.26),
        },
        {
          x: -halfL * (0.86 + hash2(seedA + 4, seedB) * 0.24),
          y: halfW * (0.84 + hash2(seedA, seedB + 4) * 0.26),
        },
      ];

      const traceRoundedQuad = (ox: number, oy: number) => {
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const prev = corners[(k + 3) % 4];
          const cur = corners[k];
          const nxt = corners[(k + 1) % 4];
          const pInX = cur.x + (prev.x - cur.x) * 0.28 + ox;
          const pInY = cur.y + (prev.y - cur.y) * 0.28 + oy;
          const pOutX = cur.x + (nxt.x - cur.x) * 0.28 + ox;
          const pOutY = cur.y + (nxt.y - cur.y) * 0.28 + oy;
          if (k === 0) ctx.moveTo(pInX, pInY);
          else ctx.lineTo(pInX, pInY);
          ctx.quadraticCurveTo(cur.x + ox, cur.y + oy, pOutX, pOutY);
        }
        ctx.closePath();
      };

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);

      // Soft warm dirt crevice drop shadow
      traceRoundedQuad(0.8, 1.3);
      ctx.fillStyle = 'rgba(116, 68, 26, 0.30)';
      ctx.fill();

      // Flagstone main body
      traceRoundedQuad(0, 0);
      ctx.fillStyle = fill;
      ctx.fill();

      // Subtle upper-left cel highlight + lower-right warm shade
      ctx.save();
      ctx.clip();
      ctx.fillStyle = pal.stoneHighlight;
      ctx.fillRect(-halfL * 1.2, -halfW * 1.2, halfL * 2.4, halfW * 0.85);
      ctx.fillStyle = 'rgba(130, 82, 34, 0.14)';
      ctx.fillRect(-halfL * 1.2, halfW * 0.35, halfL * 2.4, halfW * 0.9);
      ctx.restore();

      // Soft warm-brown hand-inked outline (integrated into dirt, never harsh black!)
      traceRoundedQuad(0, 0);
      ctx.strokeStyle = pal.stoneStroke;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 1.35;
      ctx.stroke();

      ctx.restore();
    };

    // Staggered interlocking masonry stone patches near gates and organic mid-road stretches
    for (let idx = 0; idx < ribbons.length; idx++) {
      const r = ribbons[idx];
      const pts = r.samples;
      const isShort = Boolean(r.edge.isShortcut);
      const rowStep = isShort ? 13 : 15.5;

      let distAcc = rowStep * 0.5;
      let rowIdx = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const prev = pts[i - 1];
        const s = pts[i];
        distAcc += Math.hypot(s.x - prev.x, s.y - prev.y);
        if (distAcc < rowStep) continue;
        distAcc = 0;
        rowIdx++;

        // Cluster stones near gateways and in natural cobblestone bands along the road
        const nearEnd = s.t < 0.27 || s.t > 0.73;
        const midCluster = Math.sin(s.t * Math.PI * 2.8 + idx * 1.6) > 0.25;
        if (!nearEnd && !midCluster) continue;
        if (isShort && hash2(idx, rowIdx) > 0.6) continue;

        const ang = Math.atan2(s.ty, s.tx);
        // Brick-staggered rows: alternate 2 wide slabs and 3 interlocking slabs!
        const evenRow = rowIdx % 2 === 0;
        const usableW = Math.max(12, (s.halfW - 4.5) * 2);
        const colCount = isShort ? (evenRow ? 2 : 1) : evenRow ? 2 : 3;
        const slabW = usableW / colCount;

        for (let ci = 0; ci < colCount; ci++) {
          const skipProb = nearEnd ? 0.10 : 0.24;
          if (hash2(idx * 47 + rowIdx * 11, ci * 29 + 5) < skipProb) continue;

          const laneCenter = -usableW * 0.5 + slabW * (ci + 0.5);
          const jitterAcross = (hash2(ci * 17, rowIdx + idx) - 0.5) * 2.2;
          const jitterAlong = (hash2(rowIdx * 13, ci + idx) - 0.5) * 2.6;
          const cx = s.x + s.nx * (laneCenter + jitterAcross) + s.tx * jitterAlong;
          const cy = s.y + s.ny * (laneCenter + jitterAcross) + s.ty * jitterAlong;

          const halfL = (rowStep * 0.43) * (0.86 + hash2(rowIdx, idx * 3 + ci) * 0.24);
          const halfW = (slabW * 0.42) * (0.86 + hash2(ci, idx * 7 + rowIdx) * 0.22);
          const rot = ang + (hash2(rowIdx * 5, ci * 9 + idx) - 0.5) * 0.18;

          drawFlagstone(cx, cy, rot, halfL, halfW, idx * 131 + rowIdx * 7, ci * 41 + rowIdx);
        }
      }
    }

    // Welcoming ring of flagstones around each castle/fortress/altar courtyard
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      const cfg = NODE_CONFIG[n.type];
      const ringCount = 10;
      for (let k = 0; k < ringCount; k++) {
        if (hash2(ni * 19, k * 7) < 0.2) continue;
        const a = (k / ringCount) * Math.PI * 2 + ni * 0.35;
        const px = n.x + Math.cos(a) * (cfg.radius * 0.88);
        const py = n.y + 10 + Math.sin(a) * (cfg.radius * 0.52);
        drawFlagstone(
          px,
          py,
          a + Math.PI * 0.5,
          7.2 + hash2(ni, k) * 2.4,
          4.8 + hash2(k, ni) * 1.6,
          ni * 53 + k,
          k * 17
        );
      }
    }
  }

  private bakeRoadEdgeGrassTufts(
    ctx: CanvasRenderingContext2D,
    ribbons: BuiltRibbon[],
    nodes: NodeState[],
    pal: ThemePalette
  ): void {
    const drawTuft = (x: number, y: number, scale: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Tiny 3-blade hand-inked grass tuft biting over the road ink edge
      ctx.fillStyle = pal.tuftColor;
      ctx.strokeStyle = pal.tuftStroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-5, 2);
      ctx.quadraticCurveTo(-6, -4, -3, -6);
      ctx.lineTo(-1, -1);
      ctx.quadraticCurveTo(0, -6, 1, -8);
      ctx.lineTo(2.5, -1);
      ctx.quadraticCurveTo(5, -5, 6, -5);
      ctx.lineTo(4.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const isInsideAnyNodePlaza = (x: number, y: number) => {
      for (const n of nodes) {
        const cfg = NODE_CONFIG[n.type];
        const dx = (x - n.x) / (cfg.radius * 1.15);
        const dy = (y - (n.y + 10)) / (cfg.radius * 0.7);
        if (dx * dx + dy * dy < 0.92) return true;
      }
      return false;
    };

    for (let idx = 0; idx < ribbons.length; idx++) {
      const r = ribbons[idx];
      for (let i = 4; i < r.samples.length - 4; i += 6) {
        const s = r.samples[i];
        for (const side of [-1, 1]) {
          if (hash2(idx * 29 + i, side + 2) > 0.28) continue;
          const w = s.halfW + 3.0;
          const tx = s.x + s.nx * side * w;
          const ty = s.y + s.ny * side * w;
          if (isInsideAnyNodePlaza(tx, ty)) continue;
          let insideOther = false;
          for (let oi = 0; oi < ribbons.length; oi++) {
            if (oi === idx) continue;
            const orib = ribbons[oi];
            for (let k = 0; k < orib.samples.length; k += 3) {
              const os = orib.samples[k];
              if (Math.hypot(tx - os.x, ty - os.y) < os.halfW - 1) {
                insideOther = true;
                break;
              }
            }
            if (insideOther) break;
          }
          if (!insideOther) {
            drawTuft(tx, ty, 0.62 + hash2(i, idx + side) * 0.28);
          }
        }
      }
    }
  }

  private drawGroundFlowers(props: SceneryProp[], theme: TerrainTheme): void {
    if (theme === 'boss_frost' || theme === 'boss_void' || theme === 'boss_obsidian') {
      return;
    }
    const ctx = this.ctx;
    const img = sprites.getScenery('flowers', theme);
    const windAmp = theme === 'highland' ? 0.07 : 0.045;
    for (const p of props) {
      if (p.kind !== 'flowers') continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      const sway = Math.sin(this.animTime * 2.4 + p.seed * 6.2 + p.x * 0.015) * windAmp;
      ctx.transform(1, 0, sway, 1, 0, 0);
      if (p.flip) ctx.scale(-p.scale, p.scale);
      else ctx.scale(p.scale, p.scale);

      if (img) {
        const h = 28;
        const w = h * (img.width / Math.max(1, img.height));
        ctx.drawImage(img, -w / 2, -h * 0.78, w, h);
      }
      ctx.restore();
    }
  }

  private drawSceneryProp(p: SceneryProp, theme: TerrainTheme): void {
    const ctx = this.ctx;
    const img = sprites.getScenery(p.kind, theme);

    ctx.save();
    ctx.translate(p.x, p.y);

    // Target heights proportioned cleanly to 96-110px buildings and 27px soldiers
    const sizeMap: Record<SceneryKind, { h: number; anchorY: number; shadowRx: number; shadowRy: number; shadowY: number }> = {
      tree_oak: { h: 98, anchorY: 0.88, shadowRx: 32, shadowRy: 13, shadowY: 2 },
      tree_cluster: { h: 112, anchorY: 0.88, shadowRx: 40, shadowRy: 15, shadowY: 2 },
      pine: { h: 102, anchorY: 0.90, shadowRx: 26, shadowRy: 11, shadowY: 1 },
      bush: { h: 48, anchorY: 0.84, shadowRx: 24, shadowRy: 10, shadowY: 2 },
      rock_large: { h: 46, anchorY: 0.84, shadowRx: 29, shadowRy: 11, shadowY: 2 },
      rock_pair: { h: 38, anchorY: 0.84, shadowRx: 27, shadowRy: 10, shadowY: 2 },
      fence: { h: 44, anchorY: 0.86, shadowRx: 22, shadowRy: 8, shadowY: 2 },
      flowers: { h: 28, anchorY: 0.78, shadowRx: 0, shadowRy: 0, shadowY: 0 },
    };
    const spec = sizeMap[p.kind];

    // Soft grounded shadow matching upper-left sunlight (falls slightly to lower-right)
    if (spec.shadowRx > 0) {
      ctx.fillStyle = 'rgba(22, 48, 14, 0.30)';
      ctx.beginPath();
      ctx.ellipse(
        5 * p.scale,
        spec.shadowY * p.scale,
        spec.shadowRx * p.scale,
        spec.shadowRy * p.scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const isFoliage =
      p.kind === 'tree_oak' ||
      p.kind === 'tree_cluster' ||
      p.kind === 'pine' ||
      p.kind === 'bush';
    if (isFoliage && theme !== 'boss_obsidian' && theme !== 'boss_void') {
      const windSpeed = theme === 'boss_frost' ? 3.2 : theme === 'highland' ? 2.6 : 1.85;
      const baseAmp =
        theme === 'boss_frost' ? 0.044 : theme === 'highland' ? 0.036 : 0.026;
      const amp = p.kind === 'bush' ? baseAmp * 1.15 : baseAmp;
      const phase = this.animTime * windSpeed + p.seed * 7.1 + p.x * 0.008;
      const shear = (Math.sin(phase) * 0.72 + Math.sin(phase * 1.9 + 1.3) * 0.28) * amp;
      ctx.transform(1, 0, shear, 1, 0, 0);
    }

    if (p.flip) ctx.scale(-p.scale, p.scale);
    else ctx.scale(p.scale, p.scale);

    if (img) {
      const drawH = spec.h;
      const drawW = drawH * (img.width / Math.max(1, img.height));
      ctx.drawImage(img, -drawW / 2, -drawH * spec.anchorY, drawW, drawH);
    }

    ctx.restore();
  }

  private drawNodeGroundRings(engine: GameEngine, input: InputController): void {
    const ctx = this.ctx;
    for (const n of engine.nodes) {
      const cfg = NODE_CONFIG[n.type];
      const tc = getTeamVisualForFaction(n.team, engine.playerFaction, engine.enemyFactions);
      const isSelected = input.drag.chainIds.includes(n.id);
      const isHovered = input.drag.hoverNodeId === n.id;
      const isInspected = input.inspectedNodeId === n.id;

      ctx.save();
      ctx.translate(n.x, n.y);

      // Soft building contact shadow grounded on the dirt plaza
      ctx.fillStyle = 'rgba(48, 30, 14, 0.28)';
      ctx.beginPath();
      ctx.ellipse(4, 18, cfg.radius * 0.98, cfg.radius * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Special building ground presence auras
      if (n.type === 'fortress' && n.team !== 'neutral') {
        this.vfxRenderer.drawFortressGroundAura(ctx, n, tc.primary, tc.light, this.animTime);
      } else if (n.type === 'spire') {
        this.vfxRenderer.drawSpireGroundCircle(ctx, n, engine.bossId, this.animTime);
      } else if (n.type === 'altar' && n.altarBuff) {
        this.vfxRenderer.drawAltarGroundAura(ctx, n, this.animTime);
      }

      // Subtle painted territory ring (highlights vividly on selection/hover without clashing with hand-drawn ground)
      if (n.team !== 'neutral' || isSelected || isHovered || isInspected) {
        const ringRx = cfg.radius * 1.02;
        const ringRy = cfg.radius * 0.48;
        ctx.beginPath();
        ctx.ellipse(0, 16, ringRx, ringRy, 0, 0, Math.PI * 2);

        if (n.team !== 'neutral') {
          ctx.fillStyle = tc.primary;
          ctx.globalAlpha = isSelected || isHovered ? 0.22 : 0.13;
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = isSelected
          ? '#ffe55c'
          : isHovered || isInspected
            ? '#fff3a8'
            : tc.primary;
        ctx.globalAlpha = isSelected || isHovered || isInspected ? 0.95 : 0.72;
        ctx.lineWidth = isSelected || isHovered || isInspected ? 4.2 : 2.8;
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawSortedWorldEntities(engine: GameEngine): void {
    type DrawEntry =
      | { sortY: number; kind: 'scenery'; prop: SceneryProp }
      | { sortY: number; kind: 'node'; node: NodeState }
      | { sortY: number; kind: 'soldier'; soldier: SoldierState; pos: Vec2 };

    const list: DrawEntry[] = [];

    for (const prop of engine.scenery) {
      if (prop.kind === 'flowers') continue;
      list.push({ sortY: prop.y, kind: 'scenery', prop });
    }

    for (const node of engine.nodes) {
      list.push({ sortY: node.y + 12, kind: 'node', node });
    }

    for (const s of engine.soldiers) {
      if (s.hp <= 0) continue;
      const pos = engine.getSoldierPosition(s);
      list.push({ sortY: pos.y + 6, kind: 'soldier', soldier: s, pos });
    }

    list.sort((a, b) => a.sortY - b.sortY);

    for (const item of list) {
      if (item.kind === 'scenery') {
        this.drawSceneryProp(item.prop, engine.map.theme);
      } else if (item.kind === 'node') {
        this.drawNodeSprite(engine, item.node);
      } else {
        this.drawSoldierEntity(engine, item.soldier, item.pos);
      }
    }
  }

  private drawNodeSprite(engine: GameEngine, n: NodeState): void {
    const ctx = this.ctx;
    const cfg = NODE_CONFIG[n.type];
    const tc = getTeamVisualForFaction(n.team, engine.playerFaction, engine.enemyFactions);
    const bounce = n.pulseTimer > 0 ? 1 + Math.sin((n.pulseTimer / 0.45) * Math.PI) * 0.1 : 1;

    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(bounce, bounce);

    if (n.isBossCore) {
      const bossImg = sprites.getBossSprite(engine.bossId);
      if (bossImg) {
        const targetH = 142;
        const aspect = bossImg.width / Math.max(1, bossImg.height);
        const drawW = targetH * aspect;
        ctx.drawImage(bossImg, -drawW / 2, -targetH * 0.72, drawW, targetH);
      } else if (engine.bossId === 'frost_queen') {
        this.drawEternalWinterKeepCartoon(n);
      } else if (engine.bossId === 'void_lord') {
        this.drawRiftThroneCartoon(n);
      } else {
        this.drawObsidianCitadelCartoon(n);
      }
      if (n.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, n.hitFlash * 2.5)})`;
        ctx.beginPath();
        ctx.arc(0, -14, cfg.radius * 1.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const teamFaction = engine.getTeamFaction(n.team);
    const img = sprites.getBuilding(
      n.type,
      n.team,
      teamFaction,
      n.level,
      engine.bossId,
      n.altarBuff
    );
    if (img) {
      const baseH =
        n.type === 'fortress'
          ? 108
          : n.type === 'tower'
            ? 110
            : n.type === 'spire'
              ? 112
              : n.type === 'altar'
                ? 80
                : 98;
      const levelScale =
        n.type === 'altar' ? 1 : n.level === 3 ? 1.1 : n.level === 2 ? 1.0 : 0.92;
      const targetH = baseH * levelScale;
      const aspect = img.width / Math.max(1, img.height);
      const drawW = targetH * aspect;
      const drawH = targetH;
      ctx.drawImage(img, -drawW / 2, -drawH * 0.72, drawW, drawH);
    } else {
      ctx.fillStyle = tc.primary;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, cfg.radius * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (n.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, n.hitFlash * 2.5)})`;
      ctx.beginPath();
      ctx.arc(0, -10, cfg.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fluttering faction flag on neutral-colored buildings (Tower / Spire / Altar) once captured
    if ((n.type === 'tower' || n.type === 'spire' || n.type === 'altar') && n.team !== 'neutral') {
      this.drawMiniFlag(cfg.radius * 0.65, -26, tc.primary, tc.banner);
    }

    ctx.restore();
  }

  private drawNodeOverlays(engine: GameEngine, input: InputController): void {
    const ctx = this.ctx;
    const sorted = [...engine.nodes].sort((a, b) => a.y - b.y);

    for (const n of sorted) {
      const cfg = NODE_CONFIG[n.type];
      const tc = getTeamVisualForFaction(n.team, engine.playerFaction, engine.enemyFactions);

      ctx.save();
      ctx.translate(n.x, n.y);

      // Boss Core status crown (Frost Queen / Void Lord / Obsidian Tyrant)
      if (n.isBossCore && n.team !== 'player') {
        const isObsidian = engine.bossId === 'obsidian_tyrant';
        const layers = n.bossShieldLayers ?? 0;
        if (isObsidian && layers > 0) {
          const layerRatio =
            n.bossShieldLayerMaxHp && n.bossShieldLayerHp !== undefined
              ? Math.max(0, Math.min(1, n.bossShieldLayerHp / n.bossShieldLayerMaxHp))
              : 1;
          this.vfxRenderer.drawBossObsidianShield(ctx, cfg.radius, layers, layerRatio, this.animTime);
        }

        const bossFont = '900 12px system-ui, sans-serif';
        const bossIconSize = 15;
        const bossGap = 4;
        const bossSpritePath =
          engine.bossId === 'frost_queen'
            ? 'buildings/boss_frost'
            : engine.bossId === 'void_lord'
              ? 'buildings/boss_void'
              : 'buildings/boss_obsidian';
        const bossIcon = sprites.getByPath(bossSpritePath);
        const shieldIcon =
          !isObsidian || layers <= 0 ? null : sprites.getByPath('ui/icon_shield');
        const shieldIcons =
          isObsidian && layers > 0 && isDrawableSprite(shieldIcon)
            ? Array.from({ length: Math.min(3, layers) }, () => shieldIcon)
            : [];
        const bossText =
          engine.bossId === 'frost_queen'
            ? '永冬要塞 · 霜语女王'
            : engine.bossId === 'void_lord'
              ? '裂隙王座 · 虚空领主'
              : layers > 0
                ? shieldIcons.length > 0
                  ? 'Lv.4 熔岩魔堡 ·'
                  : `Lv.4 熔岩魔堡 · ${layers}层盾`
                : 'Lv.4 熔岩魔堡 · 破盾!';
        const pillBg =
          engine.bossId === 'frost_queen'
            ? 'rgba(18, 42, 64, 0.94)'
            : engine.bossId === 'void_lord'
              ? 'rgba(38, 18, 64, 0.94)'
              : layers > 0
                ? 'rgba(42, 16, 20, 0.94)'
                : 'rgba(64, 34, 10, 0.94)';
        const pillStroke =
          engine.bossId === 'frost_queen'
            ? '#74e0ff'
            : engine.bossId === 'void_lord'
              ? '#c57aff'
              : layers > 0
                ? '#ff6a33'
                : '#ffd84d';

        ctx.save();
        const leadingBossIcons = isDrawableSprite(bossIcon) ? [bossIcon] : [];
        const contentW = measureIconTextWidth(
          ctx,
          bossFont,
          bossText,
          leadingBossIcons.length + shieldIcons.length,
          bossIconSize,
          bossGap
        );
        const pw = contentW + 18;
        const ph = 24;
        const py = -105;
        ctx.fillStyle = pillBg;
        ctx.strokeStyle = pillStroke;
        ctx.lineWidth = 2.2;
        this.roundRect(-pw / 2, py, pw, ph, 12);
        ctx.fill();
        ctx.stroke();
        drawCenteredIconText(
          ctx,
          0,
          py + ph / 2 + 0.5,
          bossText,
          leadingBossIcons,
          {
            font: bossFont,
            fillStyle: '#fff5e6',
            iconSize: bossIconSize,
            gap: bossGap,
          },
          shieldIcons
        );

        // Shield layer brute-force wear micro bar when damaged (Obsidian Tyrant)
        if (isObsidian && layers > 0 && n.bossShieldLayerMaxHp && n.bossShieldLayerHp !== undefined) {
          const ratio = Math.max(0, Math.min(1, n.bossShieldLayerHp / n.bossShieldLayerMaxHp));
          if (ratio < 0.995) {
            const bw = 64;
            ctx.fillStyle = 'rgba(20, 10, 14, 0.85)';
            this.roundRect(-bw / 2, py + ph + 4, bw, 5, 2.5);
            ctx.fill();
            ctx.fillStyle = '#ff8b3d';
            this.roundRect(-bw / 2, py + ph + 4, bw * ratio, 5, 2.5);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Act 2 Void Anchor badge tag
      if (n.isBossAnchor && engine.bossId === 'void_lord') {
        const isControlled = n.team === 'player';
        const label = isControlled ? '锚点已控 · 压制裂隙' : '虚空锚点 · 夺取封印';
        const anchorIcon = sprites.getByPath(
          isControlled ? 'ui/icon_unlock' : 'vfx/void_rift_gate'
        );
        const readyIcons = isDrawableSprite(anchorIcon) ? [anchorIcon] : [];
        const anchorFont = '900 11.5px system-ui, sans-serif';
        const iconSize = 14;
        const gap = 4;
        ctx.save();
        const contentW = measureIconTextWidth(
          ctx,
          anchorFont,
          label,
          readyIcons.length,
          iconSize,
          gap
        );
        const pw = contentW + 16;
        const ph = 22;
        const py = -85;
        ctx.fillStyle = isControlled ? 'rgba(22, 46, 36, 0.94)' : 'rgba(42, 18, 66, 0.94)';
        ctx.strokeStyle = isControlled ? '#63f0b0' : '#c67aff';
        ctx.lineWidth = 2.2;
        this.roundRect(-pw / 2, py, pw, ph, 11);
        ctx.fill();
        ctx.stroke();
        drawCenteredIconText(ctx, 0, py + ph / 2 + 0.5, label, readyIcons, {
          font: anchorFont,
          fillStyle: '#f8f0ff',
          iconSize,
          gap,
        });
        ctx.restore();
      }

      // Altar buff clear readable pill tag (highlights Rune Seal Altars in Boss Arena)
      if (n.type === 'altar' && n.altarBuff) {
        const isAtk = n.altarBuff === 'attack';
        const isSpd = n.altarBuff === 'speed';
        const bossCore = engine.getBossCoreNode();
        const isActiveSeal =
          Boolean(n.isBossSealAltar) &&
          Boolean(bossCore && bossCore.team !== 'player' && (bossCore.bossShieldLayers ?? 0) > 0);
        const baseTag = isAtk ? '攻+25%' : isSpd ? '速+30%' : '产+35%';
        const label = isActiveSeal
          ? n.team === 'player'
            ? `已破封 · ${baseTag}`
            : `削盾祭坛 · ${baseTag}`
          : baseTag;
        const altarIcon = sprites.getByPath(`buildings/altar_${n.altarBuff}`);
        const sealIcon = isActiveSeal
          ? sprites.getByPath(n.team === 'player' ? 'ui/icon_unlock' : 'spells/chain_lightning')
          : null;
        const readyIcons = [sealIcon, altarIcon].filter(isDrawableSprite);
        const accent = isActiveSeal ? '#ffb738' : isAtk ? '#ff8b47' : isSpd ? '#4ee4ff' : '#63ed82';
        const altarFont = '900 11.5px system-ui, sans-serif';
        const iconSize = 14;
        const gap = 4;
        ctx.save();
        const contentW = measureIconTextWidth(
          ctx,
          altarFont,
          label,
          readyIcons.length,
          iconSize,
          gap
        );
        const pw = contentW + 16;
        const ph = 22;
        const py = -73;
        ctx.fillStyle = n.team === 'neutral' ? 'rgba(34, 24, 18, 0.86)' : 'rgba(28, 20, 14, 0.95)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = isActiveSeal ? 2.4 : 2;
        this.roundRect(-pw / 2, py, pw, ph, 11);
        ctx.fill();
        ctx.stroke();
        drawCenteredIconText(ctx, 0, py + ph / 2 + 0.5, label, readyIcons, {
          font: altarFont,
          fillStyle: '#fff9e6',
          iconSize,
          gap,
        });
        ctx.restore();
      }

      // Holy Shield dome (P2 translucent barrier + sweeping golden sheen)
      if (n.shieldTimer > 0) {
        this.vfxRenderer.drawHolyShieldDome(ctx, cfg.radius, this.animTime);
      }

      // Frost Frozen ice shell (hand-drawn ice crystal clusters encasing building)
      if (n.frozenTimer > 0) {
        this.vfxRenderer.drawFrozenBuildingShell(ctx, cfg.radius, n.frozenTimer, this.animTime);
      }

      // Level stars above building (4 lava-gold stars for Boss Core)
      if (n.type !== 'altar') {
        const starCount = n.isBossCore ? 4 : n.level;
        const starY = n.isBossCore ? -80 : n.type === 'tower' || n.type === 'spire' ? -78 : -68;
        for (let i = 0; i < starCount; i++) {
          const sx = (i - (starCount - 1) / 2) * 13;
          ctx.fillStyle = n.isBossCore ? '#ff6a33' : '#ffd43b';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(sx, starY, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Golden upgrade badge on player's upgradeable nodes (scales mildly on large Act 2/3 maps & mobile for crisp touch legibility)
      const compactMult = this.viewport.uiScaleMult
        ? this.viewport.uiScaleMult()
        : this.viewport.isCompactViewport()
          ? 1.18
          : 1;
      const uiScale =
        (1 + Math.max(0, engine.worldWidth / WORLD_WIDTH - 1) * 0.65) *
        compactMult;
      if (n.team === 'player' && engine.canUpgradeNode(n) && !engine.paused) {
        const upBob = Math.sin(this.animTime * 5.5) * 2.5;
        const bx = cfg.radius * 0.78 * uiScale;
        const by = -cfg.radius * 0.88 * uiScale + upBob;
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(uiScale, uiScale);
        ctx.fillStyle = '#ffd036';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(6, 1);
        ctx.lineTo(2.4, 1);
        ctx.lineTo(2.4, 6);
        ctx.lineTo(-2.4, 6);
        ctx.lineTo(-2.4, 1);
        ctx.lineTo(-6, 1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Supply line hover lock radial progress ring
      if (input.drag.supplyHoverTargetId === n.id && input.drag.supplyHoverProgress > 0) {
        const isCancel = input.drag.supplyAction === 'cancel';
        ctx.save();
        ctx.strokeStyle = isCancel
          ? input.drag.supplyLocked
            ? '#ff5c4d'
            : '#ff9a52'
          : input.drag.supplyLocked
            ? '#6bff87'
            : '#ffe359';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
          0,
          -4,
          cfg.radius + 14,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * input.drag.supplyHoverProgress
        );
        ctx.stroke();
        ctx.restore();
      }

      // High-contrast troop count pill badge ONLY (no castle HP bar on canvas per user preference)
      const displayCount = engine.getNodeDisplayTroops(n);
      const cap = engine.getNodeCap(n);
      const fillRatio = Math.min(1, n.troops / Math.max(1, cap));

      ctx.save();
      ctx.translate(0, 29.5);
      ctx.scale(uiScale, uiScale);
      ctx.translate(0, -29.5);

      ctx.fillStyle = n.team === 'neutral' ? '#f5efe1' : tc.dark;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      this.roundRect(-24, 18, 48, 23, 11);
      ctx.fill();
      ctx.stroke();

      if (n.team !== 'neutral' && cfg.prodRates[n.level - 1] > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        this.roundRect(-18, 36.5, 36, 2.5, 1.2);
        ctx.fill();
        ctx.fillStyle = '#ffe36e';
        this.roundRect(-18, 36.5, 36 * fillRatio, 2.5, 1.2);
        ctx.fill();
      }

      ctx.fillStyle = n.team === 'neutral' ? INK : '#ffffff';
      ctx.font = '900 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(displayCount), 0, 29.5);
      ctx.restore();

      ctx.restore();
    }
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private drawSupplyLines(engine: GameEngine): void {
    const ctx = this.ctx;
    for (const line of engine.supplyLines) {
      const a = engine.nodeMap.get(line.fromNodeId);
      const b = engine.nodeMap.get(line.toNodeId);
      if (!a || !b) continue;
      const edge = engine.getEdgeBetween(a.id, b.id);
      const cx = edge ? edge.cx : (a.x + b.x) / 2;
      const cy = edge ? edge.cy : (a.y + b.y) / 2;
      const color =
        line.team === 'player'
          ? '#ffe052'
          : getTeamVisualForFaction(line.team, engine.playerFaction, engine.enemyFactions).light;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.strokeStyle = color;
      ctx.globalAlpha = line.team === 'player' ? 0.85 : 0.45;
      ctx.lineWidth = 4.5;
      ctx.setLineDash([11, 11]);
      ctx.lineDashOffset = -this.animTime * 48;
      ctx.stroke();
      ctx.setLineDash([]);

      for (let k = 0; k < 2; k++) {
        const t = ((this.animTime * 0.42 + k * 0.5) % 0.84) + 0.08;
        const p = sampleQuadCurve(a, { x: cx, y: cy }, b, t);
        const p2 = sampleQuadCurve(a, { x: cx, y: cy }, b, Math.min(1, t + 0.02));
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (line.team === 'player') {
        const mid = sampleQuadCurve(a, { x: cx, y: cy }, b, 0.5);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#fff8e7';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const closeIcon = sprites.getByPath('ui/icon_close');
        if (isDrawableSprite(closeIcon)) {
          const box = 13;
          const iw = closeIcon.naturalWidth || closeIcon.width || box;
          const ih = closeIcon.naturalHeight || closeIcon.height || box;
          const scale = Math.min(box / Math.max(1, iw), box / Math.max(1, ih));
          const dw = iw * scale;
          const dh = ih * scale;
          ctx.drawImage(closeIcon, mid.x - dw * 0.5, mid.y - dh * 0.5, dw, dh);
        } else {
          ctx.strokeStyle = '#c9382b';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mid.x - 3.6, mid.y - 3.6);
          ctx.lineTo(mid.x + 3.6, mid.y + 3.6);
          ctx.moveTo(mid.x + 3.6, mid.y - 3.6);
          ctx.lineTo(mid.x - 3.6, mid.y + 3.6);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private drawRoadEffects(engine: GameEngine): void {
    const ctx = this.ctx;

    // 1. Tailwind flowing cyan wind ribbons along buffed road edges
    for (const rb of engine.roadBuffs) {
      const edge = engine.edgeMap.get(rb.edgeId);
      if (!edge) continue;
      const a = engine.nodeMap.get(edge.from);
      const b = engine.nodeMap.get(edge.to);
      if (!a || !b) continue;
      this.vfxRenderer.drawTailwindRoad(ctx, a, edge, b, this.animTime);
    }

    // 2. Thorns briar barricades at road midpoints (hand-drawn thorns_barricade.webp)
    for (const rh of engine.roadHazards) {
      const edge = engine.edgeMap.get(rh.edgeId);
      if (!edge) continue;
      const a = engine.nodeMap.get(edge.from);
      const b = engine.nodeMap.get(edge.to);
      if (!a || !b) continue;

      const p = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, rh.t);
      const p2 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, Math.min(1, rh.t + 0.03));
      const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
      this.vfxRenderer.drawThornsBarricade(
        ctx,
        p,
        ang,
        rh.hp,
        rh.maxHp,
        rh.remaining,
        rh.maxDuration,
        this.animTime
      );
    }

    // 3. Act 1 Frost Queen Blizzard Frozen Roads (crystalline glaze + edge spikes)
    for (const fr of engine.frozenRoads) {
      const edge = engine.edgeMap.get(fr.edgeId);
      if (!edge) continue;
      const a = engine.nodeMap.get(edge.from);
      const b = engine.nodeMap.get(edge.to);
      if (!a || !b) continue;
      this.vfxRenderer.drawFrozenRoad(ctx, a, edge, b, fr.remaining, this.animTime);
    }
  }

  private drawVoidRifts(engine: GameEngine): void {
    const ctx = this.ctx;
    for (const rift of engine.voidRifts) {
      this.vfxRenderer.drawVoidRift(ctx, rift, this.animTime);
    }
  }

  private drawActiveAreaSpells(engine: GameEngine): void {
    const ctx = this.ctx;
    for (const a of engine.activeAreaSpells) {
      if (a.spellId === 'starfall_barrage') {
        this.vfxRenderer.drawStarfallArea(ctx, a, this.animTime);
      }
    }
  }

  private drawTowerRanges(engine: GameEngine, input: InputController): void {
    const ctx = this.ctx;
    for (const n of engine.nodes) {
      if (n.type !== 'tower') continue;
      const showFull =
        input.inspectedNodeId === n.id ||
        input.drag.hoverNodeId === n.id ||
        (n.team === 'player' && input.drag.chainIds.includes(n.id));
      const range = engine.getTowerRange(n);
      ctx.save();
      ctx.beginPath();
      ctx.arc(n.x, n.y, range, 0, Math.PI * 2);
      if (showFull) {
        ctx.fillStyle = 'rgba(255, 232, 128, 0.1)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
      } else if (n.team !== 'neutral') {
        ctx.fillStyle =
          n.team === 'player' ? 'rgba(92, 168, 255, 0.065)' : 'rgba(255, 110, 98, 0.055)';
        ctx.fill();
        ctx.strokeStyle =
          n.team === 'player' ? 'rgba(128, 196, 255, 0.44)' : 'rgba(255, 138, 128, 0.36)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 7]);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawMiniFlag(x: number, y: number, primary: string, emblem: string): void {
    const ctx = this.ctx;
    const wave = Math.sin(this.animTime * 6 + x) * 2.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -14);
    ctx.stroke();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(9, -17 + wave, 18, -11 + wave);
    ctx.lineTo(14, -7 + wave * 0.7);
    ctx.lineTo(18, -3 + wave);
    ctx.quadraticCurveTo(9, -5 + wave * 0.4, 0, -3);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = emblem;
    ctx.beginPath();
    ctx.arc(6.5, -8.5 + wave * 0.4, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSoldierEntity(engine: GameEngine, s: SoldierState, pos: Vec2): void {
    const ctx = this.ctx;
    const dir = engine.getSoldierDirection(s);
    const facingLeft = Math.cos(dir) < 0;
    const tc = getTeamVisualForFaction(s.team, engine.playerFaction, engine.enemyFactions);

    const isAttacking = s.swingTimer > 0;
    const frame: 0 | 1 | 2 = isAttacking ? 1 : Math.floor(s.phase * 0.85) % 2 === 0 ? 0 : 2;
    const unitFac = getUnitSpriteFactionForTeam(s.team, engine.playerFaction, engine.enemyFactions);
    const img =
      s.team === 'enemy1' && engine.bossId
        ? (sprites.getBossUnit(engine.bossId, frame) ?? sprites.getUnitByFaction(unitFac, frame))
        : sprites.getUnitByFaction(unitFac, frame);
    const bob =
      s.mode === 'marching'
        ? Math.abs(Math.sin(s.phase)) * 3.8
        : Math.abs(Math.sin(s.phase * 0.7)) * 1.4;
    const lunge = isAttacking ? (facingLeft ? -2.8 : 2.8) : 0;

    ctx.save();
    ctx.translate(pos.x + lunge, pos.y);

    // Ground contact shadow
    ctx.fillStyle = 'rgba(42, 26, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 8.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Orc Blood Fury crimson aura + tiny flickering flame wisps
    if (s.team === 'player' && engine.bloodFuryTimer > 0) {
      const fp = 0.8 + Math.sin(this.animTime * 11 + s.id) * 0.2;
      ctx.strokeStyle = '#ff5433';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.85 * fp;
      ctx.beginPath();
      ctx.ellipse(0, 8, 12.6, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      const fy = -2 - ((this.animTime * 28 + s.id * 5) % 14);
      ctx.fillStyle = '#ffd25c';
      ctx.beginPath();
      ctx.arc(Math.sin(this.animTime * 9 + s.id) * 6, fy, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Frost slow ring + rotating tiny ice glints
    if (s.slowTimer > 0) {
      ctx.strokeStyle = '#8ce8ff';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(0, 8, 10.6, 4.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ia = this.animTime * 3.6 + s.id;
      ctx.fillStyle = '#e8fbff';
      ctx.fillRect(Math.cos(ia) * 10 - 1.5, 8 + Math.sin(ia) * 4.5 - 1.5, 3, 3);
    }

    // Venom Arrows poison slow ring + rising emerald toxic micro-bubbles
    if (engine.isSoldierPoisoned(s.id)) {
      ctx.strokeStyle = '#52e064';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(0, 8, 11.4, 5.0, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let pb = 0; pb < 2; pb++) {
        const cyc = (this.animTime * 1.15 + pb * 0.5 + (s.id % 7) * 0.13) % 1;
        const px = Math.sin(this.animTime * 5 + pb * 3 + s.id) * 6.5;
        const py = 4 - cyc * 18;
        ctx.fillStyle = pb === 0 ? '#8cff66' : '#3ed457';
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.88;
        ctx.beginPath();
        ctx.arc(px, py, 2.0 * (1 - cyc * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Holy Heal damage-reduction emerald shield ring
    if (s.damageReductionTimer > 0) {
      ctx.strokeStyle = '#74f7a6';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 8, 12.2, 5.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Chain Lightning stun orbiting electric arc halo
    if (s.stunTimer > 0) {
      ctx.save();
      ctx.translate(0, -25 - bob);
      const rot = this.animTime * 7 + s.id;
      ctx.strokeStyle = '#7ce3ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 3.2, 0, rot, rot + Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#fff580';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 3.2, 0, rot + Math.PI, rot + Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(0, -bob);
    if (facingLeft) ctx.scale(-1, 1);

    if (img) {
      const size = 27;
      const aspect = img.width / Math.max(1, img.height);
      const w = size * aspect;
      ctx.drawImage(img, -w / 2, -size * 0.74, w, size);
    } else {
      ctx.fillStyle = tc.primary;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (s.hitFlash > 0) {
      const a = Math.min(0.68, s.hitFlash * 4.2);
      const g = ctx.createRadialGradient(0, -7, 1, 0, -7, 11);
      g.addColorStop(0, `rgba(255, 255, 240, ${a.toFixed(3)})`);
      g.addColorStop(0.65, `rgba(255, 240, 200, ${(a * 0.45).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -7, 10, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Compact micro HP bar ONLY when injured (hidden at full HP)
    if (s.hp < s.maxHp - 0.1) {
      const ratio = Math.max(0, Math.min(1, s.hp / s.maxHp));
      const bw = 16;
      const bh = 3;
      const bx = -bw / 2;
      const by = -23 - bob;
      ctx.fillStyle = 'rgba(24, 16, 12, 0.78)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = ratio > 0.55 ? '#57e36b' : ratio > 0.28 ? '#ffd43b' : '#ff5252';
      ctx.fillRect(bx, by, bw * ratio, bh);
    }

    ctx.restore();
  }

  private drawProjectiles(engine: GameEngine): void {
    this.vfxRenderer.drawProjectiles(this.ctx, engine.projectiles, this.animTime);
  }

  private drawBossSealChains(engine: GameEngine): void {
    const bossCore = engine.getBossCoreNode();
    if (!bossCore || bossCore.team === 'player') return;
    this.vfxRenderer.drawBossSealChains(
      this.ctx,
      bossCore,
      engine.nodes,
      engine.bossId,
      this.animTime
    );
  }

  private drawEternalWinterKeepCartoon(n: NodeState): void {
    const ctx = this.ctx;
    const frostPulse = 0.78 + Math.sin(this.animTime * 3.8) * 0.22;
    const isPlayerOwned = n.team === 'player';

    ctx.save();
    // Frost aura ring
    ctx.fillStyle = isPlayerOwned ? 'rgba(82, 212, 255, 0.28)' : `rgba(128, 228, 255, ${0.32 * frostPulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 16, 60, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9beeff';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Icestone base plinth
    ctx.fillStyle = '#47769c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-46, 12);
    ctx.lineTo(-40, -24);
    ctx.lineTo(40, -24);
    ctx.lineTo(46, 12);
    ctx.quadraticCurveTo(0, 26, -46, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin crystal ice spires
    for (const side of [-1, 1]) {
      const tx = side * 32;
      ctx.fillStyle = '#8ad6f5';
      ctx.beginPath();
      ctx.moveTo(tx - 12, 6);
      ctx.lineTo(tx - 10, -40);
      ctx.lineTo(tx, -64);
      ctx.lineTo(tx + 10, -40);
      ctx.lineTo(tx + 12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gleaming snow highlight
      ctx.fillStyle = '#ebfbff';
      ctx.beginPath();
      ctx.moveTo(tx - 8, -38);
      ctx.lineTo(tx, -60);
      ctx.lineTo(tx + 3, -38);
      ctx.closePath();
      ctx.fill();
    }

    // Central grand glacier keep
    ctx.fillStyle = '#6dbbe6';
    ctx.beginPath();
    ctx.moveTo(-24, 10);
    ctx.lineTo(-22, -48);
    ctx.lineTo(0, -76);
    ctx.lineTo(22, -48);
    ctx.lineTo(24, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central radiant frost star crystal
    ctx.fillStyle = '#e8fcff';
    ctx.strokeStyle = '#38a6e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(9, -34);
    ctx.lineTo(0, -20);
    ctx.lineTo(-9, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Frosted archway gate
    ctx.fillStyle = '#1b3552';
    ctx.beginPath();
    ctx.arc(0, 8, 12, Math.PI, 0);
    ctx.lineTo(12, 16);
    ctx.lineTo(-12, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b4f2ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawRiftThroneCartoon(n: NodeState): void {
    const ctx = this.ctx;
    const voidPulse = 0.75 + Math.sin(this.animTime * 5) * 0.25;
    const isPlayerOwned = n.team === 'player';

    ctx.save();
    // Swirling void moat
    ctx.fillStyle = isPlayerOwned ? 'rgba(92, 232, 196, 0.28)' : `rgba(146, 62, 245, ${0.34 * voidPulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 16, 60, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isPlayerOwned ? '#68f2c8' : '#c67aff';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Runic obsidian base
    ctx.fillStyle = '#2a1d3d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-46, 12);
    ctx.lineTo(-38, -22);
    ctx.lineTo(38, -22);
    ctx.lineTo(46, 12);
    ctx.quadraticCurveTo(0, 25, -46, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Floating side obelisks
    const hover = Math.sin(this.animTime * 3.6) * 4;
    for (const side of [-1, 1]) {
      const tx = side * 34;
      ctx.fillStyle = '#432863';
      ctx.beginPath();
      ctx.moveTo(tx, -64 + hover * side);
      ctx.lineTo(tx + 11, -34 + hover * side);
      ctx.lineTo(tx, -6 + hover * side);
      ctx.lineTo(tx - 11, -34 + hover * side);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isPlayerOwned ? '#75ffd6' : '#e4a8ff';
      ctx.beginPath();
      ctx.arc(tx, -34 + hover * side, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Central rift arch throne
    ctx.fillStyle = '#382054';
    ctx.beginPath();
    ctx.moveTo(-24, 12);
    ctx.lineTo(-22, -52);
    ctx.lineTo(-10, -72);
    ctx.lineTo(10, -72);
    ctx.lineTo(22, -52);
    ctx.lineTo(24, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central swirling rift portal eye
    const grad = ctx.createRadialGradient(0, -34, 2, 0, -34, 16);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, isPlayerOwned ? '#68f2c8' : '#d27cff');
    grad.addColorStop(1, '#3b1069');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -34, 13 * (0.92 + voidPulse * 0.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Gate
    ctx.fillStyle = '#180d29';
    ctx.beginPath();
    ctx.arc(0, 8, 12, Math.PI, 0);
    ctx.lineTo(12, 16);
    ctx.lineTo(-12, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d494ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawObsidianCitadelCartoon(n: NodeState): void {
    const ctx = this.ctx;
    const lavaPulse = 0.72 + Math.sin(this.animTime * 4.5) * 0.28;
    const isPlayerOwned = n.team === 'player';

    // Molten lava moat ring
    ctx.save();
    ctx.fillStyle = isPlayerOwned ? 'rgba(65, 165, 255, 0.35)' : `rgba(255, 82, 24, ${0.35 * lavaPulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 16, 62, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isPlayerOwned ? '#5fb4ff' : '#ff6b2b';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Base dark obsidian plinth
    ctx.fillStyle = '#2d2430';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-48, 12);
    ctx.lineTo(-42, -26);
    ctx.lineTo(42, -26);
    ctx.lineTo(48, 12);
    ctx.quadraticCurveTo(0, 26, -48, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left & right spiky obsidian flanking towers
    for (const side of [-1, 1]) {
      const tx = side * 34;
      ctx.fillStyle = '#3b2e40';
      ctx.beginPath();
      ctx.moveTo(tx - 13, 6);
      ctx.lineTo(tx - 11, -42);
      ctx.lineTo(tx, -62);
      ctx.lineTo(tx + 11, -42);
      ctx.lineTo(tx + 13, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing magma slit
      ctx.fillStyle = isPlayerOwned ? '#74d1ff' : `rgba(255, 132, 38, ${lavaPulse})`;
      ctx.fillRect(tx - 2.5, -34, 5, 15);
    }

    // Central grand obsidian keep with volcanic crown horns
    ctx.fillStyle = '#47364d';
    ctx.beginPath();
    ctx.moveTo(-25, 10);
    ctx.lineTo(-22, -52);
    ctx.lineTo(-12, -74);
    ctx.lineTo(0, -56);
    ctx.lineTo(12, -74);
    ctx.lineTo(22, -52);
    ctx.lineTo(25, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central molten furnace eye / volcanic core
    const coreGrad = ctx.createRadialGradient(0, -34, 2, 0, -34, 15);
    if (isPlayerOwned) {
      coreGrad.addColorStop(0, '#e6f7ff');
      coreGrad.addColorStop(0.5, '#59baff');
      coreGrad.addColorStop(1, '#1d5bbf');
    } else {
      coreGrad.addColorStop(0, '#fff29e');
      coreGrad.addColorStop(0.5, '#ff7e29');
      coreGrad.addColorStop(1, '#b81d18');
    }
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, -34, 11 * (0.94 + lavaPulse * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Arched iron gate at base
    ctx.fillStyle = '#1b1218';
    ctx.beginPath();
    ctx.arc(0, 8, 12, Math.PI, 0);
    ctx.lineTo(12, 16);
    ctx.lineTo(-12, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isPlayerOwned ? '#75c4ff' : '#ff8a3d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawPendingSpells(engine: GameEngine): void {
    this.vfxRenderer.drawPendingSpells(
      this.ctx,
      engine.pendingSpells,
      engine.edgeMap,
      engine.nodeMap,
      this.animTime
    );
  }

  private drawParticles(engine: GameEngine): void {
    this.vfxRenderer.drawLegacyParticles(this.ctx, engine.particles, this.animTime);
  }

  private drawDragPreview(engine: GameEngine, input: InputController): void {
    if (!input.drag.active || input.drag.chainIds.length === 0) return;
    const ctx = this.ctx;
    const targetNode = input.drag.hoverNodeId ? engine.nodeMap.get(input.drag.hoverNodeId) : null;
    const redirectedBlockers = new Set<string>();

    for (const srcId of input.drag.chainIds) {
      if (targetNode && srcId === targetNode.id) continue;
      const src = engine.nodeMap.get(srcId);
      if (!src) continue;

      const resolved = targetNode ? engine.resolveDispatchRoute(srcId, targetNode.id, 'player') : null;
      const actualTarget = resolved ? engine.nodeMap.get(resolved.effectiveTargetId) ?? targetNode : targetNode;
      const isRedirected = Boolean(resolved && resolved.redirected && actualTarget && targetNode);
      if (isRedirected && actualTarget) {
        redirectedBlockers.add(actualTarget.id);
      }

      const endX = actualTarget ? actualTarget.x : input.drag.pointer.x;
      const endY = actualTarget ? actualTarget.y : input.drag.pointer.y;

      const isSupply =
        !isRedirected &&
        input.drag.supplyLocked &&
        input.drag.chainIds.length === 1 &&
        targetNode?.id === input.drag.supplyHoverTargetId;
      const isSupplyCancel = isSupply && input.drag.supplyAction === 'cancel';
      const color = isSupply
        ? isSupplyCancel
          ? '#ff6b57'
          : '#6bff87'
        : isRedirected
          ? '#ff9f43'
          : '#ffe359';

      if (isRedirected && actualTarget && targetNode) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 120, 100, 0.55)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(actualTarget.x, actualTarget.y);
        ctx.lineTo(targetNode.x, targetNode.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      const pulseR = NODE_CONFIG[src.type].radius * (1.12 + ((this.animTime * 1.4) % 1) * 0.25);
      const pulseA = 1 - ((this.animTime * 1.4) % 1);
      ctx.strokeStyle = color;
      ctx.globalAlpha = pulseA * 0.65;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(src.x, src.y + 16, pulseR, pulseR * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = INK;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.setLineDash(isSupply ? [10, 8] : []);
      ctx.lineDashOffset = -this.animTime * 44;
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      const dist = Math.hypot(endX - src.x, endY - src.y);
      const ang = Math.atan2(endY - src.y, endX - src.x);
      if (dist > 48) {
        const chevCount = Math.min(4, Math.max(1, Math.floor(dist / 78)));
        for (let ci = 0; ci < chevCount; ci++) {
          const u = ((this.animTime * 1.25 + ci / chevCount) % 0.82) + 0.08;
          const cx = src.x + (endX - src.x) * u;
          const cy = src.y + (endY - src.y) * u;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.globalAlpha = Math.sin(((u - 0.08) / 0.82) * Math.PI) * 0.92;
          ctx.strokeStyle = '#fffef0';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-5, -4.5);
          ctx.lineTo(3, 0);
          ctx.lineTo(-5, 4.5);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.translate(endX, endY);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(-16, -10);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-16, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDragPreviewLabels(engine: GameEngine, input: InputController): void {
    if (!input.drag.active || input.drag.chainIds.length === 0) return;
    const ctx = this.ctx;
    const targetNode = input.drag.hoverNodeId ? engine.nodeMap.get(input.drag.hoverNodeId) : null;
    if (!targetNode) return;

    const redirectedBlockers = new Set<string>();
    for (const srcId of input.drag.chainIds) {
      if (srcId === targetNode.id) continue;
      const resolved = engine.resolveDispatchRoute(srcId, targetNode.id, 'player');
      if (resolved && resolved.redirected) {
        redirectedBlockers.add(resolved.effectiveTargetId);
      }
    }

    if (redirectedBlockers.size > 0) {
      for (const bId of redirectedBlockers) {
        const bNode = engine.nodeMap.get(bId);
        if (!bNode) continue;
        const r = NODE_CONFIG[bNode.type].radius + 10 + Math.sin(this.animTime * 9) * 3;
        ctx.save();
        ctx.strokeStyle = '#ff9f43';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(bNode.x, bNode.y, r, 0, Math.PI * 2);
        ctx.stroke();

        const closeIcon = sprites.getByPath('ui/icon_close');
        drawCenteredIconText(
          ctx,
          bNode.x,
          bNode.y - 84,
          '先攻打前方阻挡据点',
          [closeIcon],
          {
            font: '900 13px system-ui, sans-serif',
            fillStyle: '#ffd08a',
            strokeStyle: INK,
            lineWidth: 3.5,
            iconSize: 16,
            gap: 4,
          }
        );
        ctx.restore();
      }
    } else if (
      input.drag.supplyLocked &&
      targetNode.id === input.drag.supplyHoverTargetId
    ) {
      const isCancel = input.drag.supplyAction === 'cancel';
      const label = isCancel ? '松手取消持久补给线' : '松手建立持久补给线';
      const supplyIcon = sprites.getByPath(isCancel ? 'ui/icon_close' : 'ui/icon_banner');
      ctx.save();
      drawCenteredIconText(
        ctx,
        targetNode.x,
        targetNode.y - 84,
        label,
        [supplyIcon],
        {
          font: '900 13px system-ui, sans-serif',
          fillStyle: isCancel ? '#ff9e8a' : '#85ff9e',
          strokeStyle: INK,
          lineWidth: 3.5,
          iconSize: 16,
          gap: 4,
        }
      );
      ctx.restore();
    }
  }

  private drawSpellCursorPreview(engine: GameEngine, input: InputController): void {
    if (!input.armedSpell || engine.paused) return;
    const tpl =
      engine.spells.find((s) => s.id === input.armedSpell) ??
      INITIAL_SPELLS.find((s) => s.id === input.armedSpell);
    if (!tpl) return;
    const ctx = this.ctx;

    // Mode 1: Road-snapping spells (Tailwind / Thorns)
    if (tpl.targetMode === 'road_edge') {
      const snapDist = 60 * Math.max(1, engine.worldWidth / WORLD_WIDTH);
      const snapped = input.hoverEdgeId
        ? engine.edgeMap.get(input.hoverEdgeId) ?? null
        : engine.findNearestEdge(input.hoverWorld, snapDist)?.edge ?? null;
      if (snapped) {
        const a = engine.nodeMap.get(snapped.from);
        const b = engine.nodeMap.get(snapped.to);
        if (a && b) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(snapped.cx, snapped.cy, b.x, b.y);
          ctx.strokeStyle = tpl.color;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 24;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = 5;
          ctx.setLineDash([12, 8]);
          ctx.stroke();
          ctx.setLineDash([]);

          const mid = sampleQuadCurve(a, { x: snapped.cx, y: snapped.cy }, b, 0.5);
          ctx.fillStyle = tpl.color;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(mid.x, mid.y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          return;
        }
      }
    }

    // Mode 2: Two-node Void Teleport preview
    if (tpl.targetMode === 'two_nodes') {
      const srcNode = input.teleportSourceNodeId
        ? engine.nodeMap.get(input.teleportSourceNodeId) ?? null
        : null;
      if (srcNode) {
        const end = input.hoverWorld;
        const cx = (srcNode.x + end.x) / 2;
        const cy = Math.min(srcNode.y, end.y) - 70;
        ctx.save();
        ctx.strokeStyle = '#c485ff';
        ctx.lineWidth = 5;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.moveTo(srcNode.x, srcNode.y);
        ctx.quadraticCurveTo(cx, cy, end.x, end.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#e7c4ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(srcNode.x, srcNode.y, NODE_CONFIG[srcNode.type].radius + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }
      // Highlight eligible friendly source nodes before picking source
      for (const n of engine.nodes) {
        if (n.team !== 'player') continue;
        ctx.save();
        ctx.strokeStyle = '#c485ff';
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(n.x, n.y, NODE_CONFIG[n.type].radius + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    const { x, y } = input.hoverWorld;
    if (x < -100 || y < -100) return;

    this.vfxRenderer.drawSpellCursorPreview(
      ctx,
      tpl.id,
      tpl.color,
      tpl.radius,
      x,
      y,
      this.animTime
    );
  }
}
