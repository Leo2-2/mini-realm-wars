import { NODE_CONFIG, WORLD_HEIGHT, WORLD_WIDTH } from './constants';
import { sampleQuadCurve } from './maps';
import { sprites, SpriteStore } from './sprites';
import {
  ActiveAreaSpellState,
  BossId,
  EdgeState,
  NodeState,
  NodeType,
  ParticleVfx,
  PendingSpellEffect,
  ProjectileState,
  SpellId,
  TerrainTheme,
  Vec2,
  VoidRiftState,
} from './types';

const INK = '#2a1d15';
const MAX_VFX_ITEMS = 260;
const MAX_DECALS = 12;
const MAX_LEGACY_PARTICLES = 180;
const MAX_DEATH_BURSTS_PER_STEP = 6;
const MAX_SLASH_PER_STEP = 10;

function withHexAlpha(color: string, alphaHex: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? `${color}${alphaHex}` : color;
}

interface SpireVisualSpec {
  primary: string;
  bright: string;
  deep: string;
  core: string;
  rgb: string;
  style: 'amethyst' | 'frost' | 'void' | 'obsidian';
  crystalY: number;
  isLv1Obelisk: boolean;
}

/** Match Spire VFX palette and crystal anchor height strictly to the actual sprite */
export function getSpireVisualSpec(
  node: Pick<NodeState, 'x' | 'y' | 'team' | 'level'>,
  bossId: BossId | null | undefined
): SpireVisualSpec {
  const isBossSpire = node.team === 'enemy1' && Boolean(bossId);
  const lvScale = node.level === 3 ? 1.1 : node.level === 2 ? 1.0 : 0.92;
  const drawH = 112 * lvScale;

  if (isBossSpire && bossId === 'frost_queen') {
    return {
      primary: '#22d3ee',
      bright: '#a5f3fc',
      deep: '#0369a1',
      core: '#ecfeff',
      rgb: '34, 211, 238',
      style: 'frost',
      crystalY: node.y - drawH * 0.55,
      isLv1Obelisk: false,
    };
  }
  if (isBossSpire && bossId === 'void_lord') {
    return {
      primary: '#c026d3',
      bright: '#f0abfc',
      deep: '#581c87',
      core: '#fae8ff',
      rgb: '192, 38, 211',
      style: 'void',
      crystalY: node.y - drawH * 0.56,
      isLv1Obelisk: false,
    };
  }
  if (isBossSpire && bossId === 'obsidian_tyrant') {
    return {
      primary: '#ff6b1a',
      bright: '#ffd166',
      deep: '#9a1f14',
      core: '#fff7d6',
      rgb: '255, 107, 26',
      style: 'obsidian',
      crystalY: node.y - drawH * 0.55,
      isLv1Obelisk: false,
    };
  }

  // Standard Spire (spire_base_lv1 / lv2 / lv3): vivid magenta-amethyst crystal
  const isLv1 = node.level === 1;
  const crystalY = isLv1
    ? node.y - 18
    : node.level === 3
      ? node.y - 69
      : node.y - 63;

  return {
    primary: '#d946ef',
    bright: '#f5a8ff',
    deep: '#701a75',
    core: '#fdf4ff',
    rgb: '217, 70, 239',
    style: 'amethyst',
    crystalY,
    isLv1Obelisk: isLv1,
  };
}

type VfxPriority = 0 | 1 | 2;

export type VfxItemKind =
  | 'slash'
  | 'spark'
  | 'shard'
  | 'puff'
  | 'pillar'
  | 'shockwave'
  | 'arcane_beam'
  | 'stardust'
  | 'starfall_arrow'
  | 'jagged_lightning'
  | 'soul_wisp'
  | 'frost_crystal'
  | 'heal_cross'
  | 'blast_sprite'
  | 'white_flash'
  | 'ice_spike_pop'
  | 'void_gate_sprite'
  | 'emblem_pop'
  | 'fury_emblem_pop'
  | 'shield_crest_pop'
  | 'tailwind_gust_burst'
  | 'reaper_arc'
  | 'dust_puff'
  | 'thunder_strike_sprite'
  | 'thunder_burst_sprite';

type VfxSpriteKey =
  | 'meteor_rock'
  | 'crater_scorch'
  | 'ice_cluster'
  | 'thorns_barricade'
  | 'rune_void_portal'
  | 'rune_necro_circle'
  | 'blast_cloud'
  | 'void_rift_gate'
  | 'harvest_emblem'
  | 'thunder_strike'
  | 'thunder_burst'
  | 'rune_holy_heal'
  | 'blood_fury_emblem'
  | 'holy_shield_crest'
  | 'rune_starfall'
  | 'starfall_bolt'
  | 'tailwind_gust';

const SPELL_VFX_KEYS: Partial<Record<SpellId, readonly VfxSpriteKey[]>> = {
  meteor: ['meteor_rock', 'blast_cloud', 'crater_scorch'],
  frost_nova: ['ice_cluster'],
  thorns: ['thorns_barricade'],
  void_teleport: ['rune_void_portal', 'void_rift_gate', 'blast_cloud'],
  harvest_horn: ['harvest_emblem', 'blast_cloud'],
  chain_lightning: ['thunder_strike', 'thunder_burst'],
  holy_heal: ['rune_holy_heal'],
  raise_dead: ['rune_necro_circle'],
  blood_fury: ['blood_fury_emblem'],
  holy_shield: ['holy_shield_crest'],
  starfall_barrage: ['rune_starfall', 'starfall_bolt'],
  tailwind: ['tailwind_gust'],
};

const BOSS_VFX_KEYS: Readonly<Record<BossId, readonly VfxSpriteKey[]>> = {
  frost_queen: ['ice_cluster'],
  void_lord: ['rune_void_portal', 'void_rift_gate'],
  obsidian_tyrant: ['meteor_rock', 'crater_scorch', 'blast_cloud'],
};
export type VfxDecalKind =
  | 'scorch'
  | 'frost_patch'
  | 'void_portal'
  | 'necro_circle'
  | 'holy_heal_circle'
  | 'shadow_scorch';

export interface VfxDecal {
  kind: VfxDecalKind;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  seed: number;
  color: string;
}

export interface VfxItem {
  kind: VfxItemKind;
  layer: 'ground' | 'world';
  priority: VfxPriority;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  endSize?: number;
  color: string;
  secondaryColor?: string;
  angle?: number;
  vrot?: number;
  arcSpan?: number;
  thickness?: number;
  flip?: number;
  drag?: number;
  gravity?: number;
  yScale?: number;
  // Curved arcane beam / falling arrow endpoints & control point
  cx?: number;
  cy?: number;
  tx?: number;
  ty?: number;
  twinkle?: number;
  // Pre-computed jagged lightning polylines
  points?: Vec2[];
  branchPoints?: Vec2[];
  spawnImpactRipple?: boolean;
  /** Optional sub-variant tag (e.g. 'shadow' vs 'starfall' falling bolts) */
  variant?: string;
  /** Optional pre-delay (seconds) for staggered comic multi-puff explosions */
  delay?: number;
}

export interface SlashEmitOptions {
  kind: 'melee' | 'siege' | 'crit' | 'blood_fury';
  color?: string;
}

/**
 * Simulation-side fixed-cap VFX pool owned by GameEngine.
 * Strictly bounded so 300+ soldier battles stay locked at 60fps.
 */
export class VfxSystem {
  public items: VfxItem[] = [];
  public decals: VfxDecal[] = [];
  private deathBurstsThisStep = 0;
  private slashesThisStep = 0;
  private dustThisStep = 0;
  private simTime = 0;
  private reinforceCooldowns = new Map<string, number>();

  public clear(): void {
    this.items.length = 0;
    this.decals.length = 0;
    this.deathBurstsThisStep = 0;
    this.slashesThisStep = 0;
    this.dustThisStep = 0;
    this.simTime = 0;
    this.reinforceCooldowns.clear();
  }

  public step(dt: number): void {
    this.simTime += dt;
    this.deathBurstsThisStep = 0;
    this.slashesThisStep = 0;
    this.dustThisStep = 0;

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) {
        this.decals.splice(i, 1);
      }
    }

    const landedArrows: Array<{ x: number; y: number; color: string; secondary: string }> = [];

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.delay && it.delay > 0) {
        it.delay -= dt;
        continue;
      }
      it.life -= dt;
      if (it.life <= 0) {
        if (it.kind === 'starfall_arrow' && it.spawnImpactRipple && it.tx !== undefined && it.ty !== undefined) {
          landedArrows.push({
            x: it.tx,
            y: it.ty,
            color: it.color,
            secondary: it.secondaryColor ?? '#ffffff',
          });
        }
        this.items.splice(i, 1);
        continue;
      }

      if (it.drag && it.drag > 0) {
        const damp = Math.exp(-it.drag * dt);
        it.vx *= damp;
        it.vy *= damp;
      }
      if (it.gravity) {
        it.vy += it.gravity * dt;
      }
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      if (it.vrot && it.angle !== undefined) {
        it.angle += it.vrot * dt;
      }
    }

    for (const hit of landedArrows) {
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 0,
        x: hit.x,
        y: hit.y,
        vx: 0,
        vy: 0,
        life: 0.24,
        maxLife: 0.24,
        size: 3,
        endSize: 18,
        yScale: 0.55,
        thickness: 2,
        color: hit.color,
        secondaryColor: hit.secondary,
      });
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 0,
        x: hit.x,
        y: hit.y - 2,
        vx: (Math.random() - 0.5) * 32,
        vy: -18 - Math.random() * 22,
        life: 0.24,
        maxLife: 0.24,
        size: 3.4,
        color: hit.secondary,
        drag: 3,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  private pushDecal(decal: VfxDecal): void {
    if (this.decals.length >= MAX_DECALS) {
      this.decals.shift();
    }
    this.decals.push(decal);
  }

  /** Keep legacy engine.particles bounded while never dropping float_text */
  public enforceLegacyCap(particles: ParticleVfx[]): void {
    if (particles.length <= MAX_LEGACY_PARTICLES) return;
    let excess = particles.length - MAX_LEGACY_PARTICLES;
    for (let i = 0; i < particles.length && excess > 0; ) {
      if (particles[i].kind !== 'float_text') {
        particles.splice(i, 1);
        excess--;
      } else {
        i++;
      }
    }
  }

  private push(item: VfxItem): void {
    if (this.items.length >= MAX_VFX_ITEMS) {
      // Evict oldest lowest-priority item first
      let evictIdx = -1;
      for (let p = 0; p <= item.priority; p++) {
        for (let i = 0; i < this.items.length; i++) {
          if (this.items[i].priority === p) {
            evictIdx = i;
            break;
          }
        }
        if (evictIdx >= 0) break;
      }
      if (evictIdx < 0) return;
      this.items.splice(evictIdx, 1);
    }
    this.items.push(item);
  }

  public emitSlash(x: number, y: number, angle: number, opts: SlashEmitOptions): void {
    if (opts.kind !== 'crit' && this.slashesThisStep >= MAX_SLASH_PER_STEP) return;
    this.slashesThisStep++;

    const isCrit = opts.kind === 'crit';
    const isFury = opts.kind === 'blood_fury';
    const isSiege = opts.kind === 'siege';

    const color =
      opts.color ??
      (isCrit ? '#ffe14d' : isFury ? '#ff643d' : isSiege ? '#ffcf70' : '#ffe899');
    const coreColor = isFury ? '#fff0d6' : '#ffffff';

    this.push({
      kind: 'slash',
      layer: 'world',
      priority: isCrit ? 2 : 1,
      x,
      y,
      vx: Math.cos(angle) * (isCrit ? 22 : 12),
      vy: Math.sin(angle) * (isCrit ? 22 : 12) - 4,
      life: isCrit ? 0.24 : 0.17,
      maxLife: isCrit ? 0.24 : 0.17,
      size: isCrit ? 19 : isFury ? 15.5 : isSiege ? 14 : 13,
      color,
      secondaryColor: coreColor,
      angle,
      arcSpan: isCrit ? 2.15 : 1.75,
      thickness: isCrit ? 5.6 : isFury ? 4.5 : 3.8,
      flip: Math.random() < 0.5 ? 1 : -1,
    });

    // Directional hit sparks
    const sparkCount = isCrit ? 5 : isSiege ? 3 : 2;
    for (let i = 0; i < sparkCount; i++) {
      const spread = angle + (Math.random() - 0.5) * 1.9;
      const spd = (isCrit ? 85 : 55) + Math.random() * 65;
      this.push({
        kind: 'spark',
        layer: 'world',
        priority: 0,
        x,
        y,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd - 16,
        life: 0.16 + Math.random() * 0.12,
        maxLife: 0.28,
        size: isCrit ? 3.2 : 2.3,
        color: i === 0 ? '#ffffff' : color,
        drag: 5.5,
        gravity: 95,
      });
    }

    // Siege hits chip off tiny masonry stone specks
    if (isSiege && Math.random() < 0.7) {
      for (let i = 0; i < 2; i++) {
        const a = angle + Math.PI + (Math.random() - 0.5) * 1.5;
        const spd = 35 + Math.random() * 50;
        this.push({
          kind: 'shard',
          layer: 'world',
          priority: 0,
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 36,
          life: 0.28 + Math.random() * 0.14,
          maxLife: 0.42,
          size: 2.6 + Math.random() * 1.6,
          color: i === 0 ? '#d9cbb3' : '#9c8b76',
          secondaryColor: INK,
          angle: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          drag: 2.2,
          gravity: 210,
        });
      }
    }
  }

  public emitDeathDissipation(
    x: number,
    y: number,
    primaryColor: string,
    lightColor: string
  ): void {
    if (this.deathBurstsThisStep >= MAX_DEATH_BURSTS_PER_STEP) return;
    this.deathBurstsThisStep++;

    // Soft rising dissipation puff
    this.push({
      kind: 'puff',
      layer: 'world',
      priority: 0,
      x,
      y: y - 4,
      vx: (Math.random() - 0.5) * 14,
      vy: -20 - Math.random() * 14,
      life: 0.34,
      maxLife: 0.34,
      size: 4.5,
      endSize: 12.5,
      color: lightColor,
      drag: 2.5,
    });

    // Faction-tinted light shards scattering & fading
    const count = 3;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.9;
      const spd = 28 + Math.random() * 44;
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 0,
        x: x + (Math.random() - 0.5) * 4,
        y: y - 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        life: 0.3 + Math.random() * 0.14,
        maxLife: 0.44,
        size: 2.5 + Math.random() * 1.5,
        color: i === 0 ? lightColor : primaryColor,
        secondaryColor: INK,
        angle: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        drag: 3.4,
        gravity: 135,
      });
    }
  }

  public emitArrowHit(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    isThunder: boolean,
    teamLightColor: string,
    isVenom = false
  ): void {
    const baseAng = Math.atan2(dirY, dirX);
    const ringColor = isThunder ? '#7ce3ff' : isVenom ? '#5ce66e' : teamLightColor;

    // Crisp mini impact burst ring
    this.push({
      kind: 'shockwave',
      layer: 'world',
      priority: 1,
      x,
      y: y - 4,
      vx: 0,
      vy: 0,
      life: isThunder ? 0.24 : isVenom ? 0.22 : 0.17,
      maxLife: isThunder ? 0.24 : isVenom ? 0.22 : 0.17,
      size: isThunder ? 7 : 4,
      endSize: isThunder ? 32 : isVenom ? 22 : 17,
      yScale: 1,
      thickness: isThunder ? 2.8 : 2,
      color: ringColor,
      secondaryColor: isVenom ? '#d6ff9e' : '#ffffff',
    });

    const sparkCount = isThunder ? 6 : isVenom ? 4 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const ang = baseAng + Math.PI + (Math.random() - 0.5) * 2.2;
      const spd = (isThunder ? 68 : 44) + Math.random() * 58;
      this.push({
        kind: isVenom && i % 2 === 1 ? 'puff' : 'spark',
        layer: 'world',
        priority: 0,
        x,
        y: y - 4,
        vx: Math.cos(ang) * spd * (isVenom && i % 2 === 1 ? 0.45 : 1),
        vy: Math.sin(ang) * spd * (isVenom && i % 2 === 1 ? 0.45 : 1) - 14,
        life: 0.2 + Math.random() * 0.12,
        maxLife: 0.32,
        size: isThunder ? 2.8 : isVenom && i % 2 === 1 ? 4.2 : 2.1,
        endSize: isVenom && i % 2 === 1 ? 9.5 : undefined,
        color: i % 2 === 0 ? (isVenom ? '#b4ff70' : '#ffffff') : ringColor,
        drag: 4.5,
      });
    }
  }

  /** Tower rooftop firing flash (differentiated for standard / twin crossbow / thunder / venom) */
  public emitTowerMuzzleFlash(
    x: number,
    y: number,
    isThunder: boolean,
    isVenom: boolean,
    isTwin: boolean
  ): void {
    const main = isThunder ? '#66e0ff' : isVenom ? '#5ce66e' : '#ffe575';
    const bright = isThunder ? '#e8fbff' : isVenom ? '#d8ff99' : '#fffbe0';

    this.push({
      kind: 'shockwave',
      layer: 'world',
      priority: 0,
      x,
      y,
      vx: 0,
      vy: 0,
      life: isTwin ? 0.24 : 0.18,
      maxLife: isTwin ? 0.24 : 0.18,
      size: 4,
      endSize: isTwin ? 26 : isThunder ? 22 : 16,
      yScale: 1,
      thickness: isTwin ? 2.8 : 2.0,
      color: main,
      secondaryColor: bright,
    });

    const count = isTwin ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.1;
      const spd = 34 + Math.random() * 48;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 0,
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 8,
        life: 0.22,
        maxLife: 0.22,
        size: isTwin ? 3.8 : 3.0,
        color: i % 2 === 0 ? bright : main,
        drag: 4.2,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  /** Battlement wall defense counter-strike visual (highlights Fortress +30% retaliation) */
  public emitWallRetaliation(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    isFortress: boolean
  ): void {
    if (this.slashesThisStep >= MAX_SLASH_PER_STEP) return;
    this.slashesThisStep++;

    const ang = Math.atan2(toY - fromY, toX - fromX);
    const color = isFortress ? '#ffbe47' : '#ffe899';

    // Short descending defense counter bolt / stone streak from wall to besieger
    this.push({
      kind: 'starfall_arrow',
      layer: 'world',
      priority: 0,
      x: fromX + (Math.random() - 0.5) * 14,
      y: fromY - 22,
      tx: toX,
      ty: toY - 4,
      vx: 0,
      vy: 0,
      life: 0.12,
      maxLife: 0.12,
      size: isFortress ? 3.2 : 2.3,
      color,
      secondaryColor: '#ffffff',
      variant: 'shadow',
    });

    if (isFortress) {
      // Heavy fortress bastion counter-impact stone chips
      for (let i = 0; i < 2; i++) {
        const spread = ang + (Math.random() - 0.5) * 1.4;
        const spd = 42 + Math.random() * 44;
        this.push({
          kind: 'shard',
          layer: 'world',
          priority: 0,
          x: toX,
          y: toY - 4,
          vx: Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd - 35,
          life: 0.26,
          maxLife: 0.26,
          size: 3.0,
          color: i === 0 ? '#ffd873' : '#b8a996',
          secondaryColor: INK,
          angle: spread,
          vrot: (Math.random() - 0.5) * 14,
          drag: 2.5,
          gravity: 190,
        });
      }
    }
  }

  /** Relic L7 Siege Ram: orange-gold shockwave beam launched from newly captured castle to nearest enemy castle */
  public emitSiegeRamShockwave(fromX: number, fromY: number, toX: number, toY: number): void {
    const midX = (fromX + toX) * 0.5;
    const midY = Math.min(fromY, toY) - 42;

    this.push({
      kind: 'arcane_beam',
      layer: 'world',
      priority: 2,
      x: fromX,
      y: fromY - 8,
      cx: midX,
      cy: midY,
      tx: toX,
      ty: toY - 8,
      vx: 0,
      vy: 0,
      life: 0.5,
      maxLife: 0.5,
      size: 6.2,
      color: '#ff7b29',
      secondaryColor: '#ffe47a',
    });
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x: toX,
      y: toY - 8,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      delay: 0.07,
      size: 56,
      color: '#fffef0',
      secondaryColor: '#ff8e3c',
      angle: 0.4,
    });
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x: toX,
      y: toY + 14,
      vx: 0,
      vy: 0,
      life: 0.55,
      maxLife: 0.55,
      delay: 0.06,
      size: 16,
      endSize: 88,
      yScale: 0.54,
      thickness: 4.6,
      color: '#ff842b',
      secondaryColor: '#ffe885',
    });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
      const spd = 55 + Math.random() * 75;
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 1,
        x: toX,
        y: toY - 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.55 - 52,
        life: 0.44,
        maxLife: 0.44,
        delay: 0.06,
        size: 3.8,
        color: i % 2 === 0 ? '#ff9d3b' : '#7a685b',
        secondaryColor: INK,
        angle: a,
        vrot: (Math.random() - 0.5) * 14,
        drag: 2.0,
        gravity: 210,
      });
    }
  }

  /** High-impact braided resonance beam from Seal Altars / Void Anchors striking Boss Core */
  public emitBossResonanceStrike(
    sources: ReadonlyArray<Vec2>,
    target: Vec2,
    style: 'obsidian_seal' | 'void_backlash'
  ): void {
    const isVoid = style === 'void_backlash';
    const main = isVoid ? '#c45cff' : '#ffb838';
    const bright = isVoid ? '#74ffd8' : '#fff5b8';

    for (const src of sources) {
      const midX = (src.x + target.x) * 0.5;
      const midY = (src.y + target.y) * 0.5 + (src.y < target.y ? -52 : 52);

      // Twin braided resonance energy beams
      this.push({
        kind: 'arcane_beam',
        layer: 'world',
        priority: 2,
        x: src.x,
        y: src.y - 10,
        cx: midX,
        cy: midY,
        tx: target.x,
        ty: target.y - 16,
        vx: 0,
        vy: 0,
        life: 0.74,
        maxLife: 0.74,
        size: 7.4,
        color: main,
        secondaryColor: bright,
      });
      this.push({
        kind: 'arcane_beam',
        layer: 'world',
        priority: 2,
        x: src.x,
        y: src.y - 4,
        cx: midX,
        cy: midY * 0.96 + target.y * 0.04,
        tx: target.x,
        ty: target.y - 12,
        vx: 0,
        vy: 0,
        life: 0.62,
        maxLife: 0.62,
        delay: 0.06,
        size: 4.2,
        color: bright,
        secondaryColor: '#ffffff',
      });
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x: src.x,
        y: src.y + 14,
        vx: 0,
        vy: 0,
        life: 0.5,
        maxLife: 0.5,
        size: 16,
        endSize: 78,
        yScale: 0.52,
        thickness: 3.8,
        color: main,
        secondaryColor: bright,
      });
    }

    // Impact flash + double concentric shockwave at Boss Core
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x: target.x,
      y: target.y - 16,
      vx: 0,
      vy: 0,
      life: 0.075,
      maxLife: 0.075,
      delay: 0.06,
      size: 78,
      color: '#fffef0',
      secondaryColor: main,
      angle: 0.2,
    });
    for (let w = 0; w < 2; w++) {
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x: target.x,
        y: target.y + 12,
        vx: 0,
        vy: 0,
        life: 0.68,
        maxLife: 0.68,
        delay: 0.06 + w * 0.1,
        size: 24,
        endSize: 126 + w * 32,
        yScale: 0.54,
        thickness: 5.0 - w * 1.2,
        color: main,
        secondaryColor: bright,
      });
    }
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const spd = 65 + Math.random() * 90;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x: target.x,
        y: target.y - 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.58 - 35,
        life: 0.56 + Math.random() * 0.2,
        maxLife: 0.76,
        delay: 0.06,
        size: 4.6,
        color: i % 2 === 0 ? bright : main,
        drag: 2.2,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitUpgrade(x: number, y: number, newLevel: 2 | 3, radius: number): void {
    const isLv3 = newLevel === 3;
    const pillarW = isLv3 ? radius * 1.45 : radius * 1.15;
    const pillarH = isLv3 ? 175 : 140;

    // Ascending golden light pillar
    this.push({
      kind: 'pillar',
      layer: 'world',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: isLv3 ? 0.75 : 0.62,
      maxLife: isLv3 ? 0.75 : 0.62,
      size: pillarW,
      endSize: pillarH,
      color: isLv3 ? '#ffbe30' : '#ffd84d',
      secondaryColor: '#fff9cc',
    });

    // Double ground perspective ripple rings
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: 0.58,
      maxLife: 0.58,
      size: radius * 0.7,
      endSize: radius * (isLv3 ? 2.45 : 2.05),
      yScale: 0.52,
      thickness: isLv3 ? 4.4 : 3.6,
      color: '#ffd84d',
      secondaryColor: '#fff5b8',
    });
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: 0.42,
      maxLife: 0.42,
      size: radius * 0.45,
      endSize: radius * (isLv3 ? 1.75 : 1.5),
      yScale: 0.52,
      thickness: 2.6,
      color: '#fff7c2',
    });

    // Golden stardust fountain
    const starCount = isLv3 ? 18 : 13;
    for (let i = 0; i < starCount; i++) {
      const spreadX = (Math.random() - 0.5) * radius * 1.35;
      const spreadY = (Math.random() - 0.5) * 16;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x: x + spreadX,
        y: y + 8 + spreadY,
        vx: spreadX * 1.15 + (Math.random() - 0.5) * 28,
        vy: -65 - Math.random() * (isLv3 ? 95 : 70),
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        size: (isLv3 ? 4.6 : 3.8) + Math.random() * 2.4,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#ffe566' : '#ffbd38',
        drag: 1.8,
        gravity: 22,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitCapture(
    x: number,
    y: number,
    nodeType: NodeType,
    radius: number,
    primaryColor: string,
    lightColor: string,
    isBossCore = false,
    overrideAccent?: { primary: string; bright: string }
  ): void {
    const isAltar = nodeType === 'altar';
    const isSpire = nodeType === 'spire';
    const accent = overrideAccent
      ? overrideAccent.primary
      : isBossCore
        ? '#ffd84d'
        : isAltar
          ? '#ffd954'
          : isSpire
            ? '#d946ef'
            : primaryColor;
    const secondary = overrideAccent
      ? overrideAccent.bright
      : isBossCore || isAltar
        ? '#fff8cc'
        : isSpire
          ? '#f5a8ff'
          : lightColor;

    // Ground double expanding capture shockwave
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: isBossCore ? 0.78 : 0.55,
      maxLife: isBossCore ? 0.78 : 0.55,
      size: radius * 0.65,
      endSize: radius * (isBossCore ? 3.1 : 2.2),
      yScale: 0.52,
      thickness: isBossCore ? 5.2 : 4,
      color: accent,
      secondaryColor: secondary,
    });

    if (isBossCore || isAltar || isSpire) {
      this.push({
        kind: 'pillar',
        layer: 'world',
        priority: 2,
        x,
        y: y + 14,
        vx: 0,
        vy: 0,
        life: isBossCore ? 0.9 : 0.62,
        maxLife: isBossCore ? 0.9 : 0.62,
        size: radius * (isBossCore ? 1.8 : 1.2),
        endSize: isBossCore ? 210 : 145,
        color: accent,
        secondaryColor: '#ffffff',
      });
    }

    // Celebratory bursts / faction confetti shards & stardust
    const burstCount = isBossCore ? 22 : 12;
    for (let i = 0; i < burstCount; i++) {
      const ang = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.35;
      const spd = (isBossCore ? 85 : 52) + Math.random() * (isBossCore ? 115 : 68);
      const useStar = isBossCore || isAltar || isSpire || i % 3 === 0;
      if (useStar) {
        this.push({
          kind: 'stardust',
          layer: 'world',
          priority: 1,
          x: x + Math.cos(ang) * 10,
          y: y - 4 + Math.sin(ang) * 6,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.6 - 52 - Math.random() * 45,
          life: 0.48 + Math.random() * 0.3,
          maxLife: 0.78,
          size: (isBossCore ? 5 : 3.8) + Math.random() * 2,
          color: i % 2 === 0 ? secondary : accent,
          drag: 2.3,
          gravity: 55,
          twinkle: Math.random() * Math.PI * 2,
        });
      } else {
        this.push({
          kind: 'shard',
          layer: 'world',
          priority: 0,
          x: x + Math.cos(ang) * 12,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.55 - 58 - Math.random() * 42,
          life: 0.44 + Math.random() * 0.24,
          maxLife: 0.68,
          size: 3.4 + Math.random() * 2,
          color: i % 2 === 0 ? primaryColor : lightColor,
          secondaryColor: INK,
          angle: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          drag: 2.1,
          gravity: 195,
        });
      }
    }
  }

  /** Cel-shaded multi-layer staggered blast_cloud burst + 2-frame white core flash */
  private emitBlastCloudCluster(
    x: number,
    y: number,
    baseSize: number,
    subCount: number,
    accentColor: string
  ): void {
    // 2-frame bright white starburst core flash (cel-shaded impact punch)
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x,
      y: y - 4,
      vx: 0,
      vy: 0,
      life: 0.055,
      maxLife: 0.055,
      size: baseSize * 0.92,
      color: '#ffffff',
      secondaryColor: accentColor,
      angle: Math.random() * Math.PI,
    });

    // Primary centered comic explosion cloud
    this.push({
      kind: 'blast_sprite',
      layer: 'world',
      priority: 2,
      x,
      y: y - 6,
      vx: 0,
      vy: -14,
      life: 0.52,
      maxLife: 0.52,
      size: baseSize * 0.42,
      endSize: baseSize * 1.18,
      color: accentColor,
      angle: (Math.random() - 0.5) * 0.7,
      vrot: (Math.random() - 0.5) * 0.9,
      flip: Math.random() < 0.5 ? 1 : -1,
      drag: 2.0,
    });

    // Staggered offset outer puffs for hand-animated comic burst richness
    for (let i = 0; i < subCount; i++) {
      const ang = (Math.PI * 2 * i) / subCount + (Math.random() - 0.5) * 0.55;
      const dist = baseSize * (0.28 + Math.random() * 0.22);
      const puffSize = baseSize * (0.64 + Math.random() * 0.22);
      const dur = 0.46 + i * 0.06;
      this.push({
        kind: 'blast_sprite',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(ang) * dist,
        y: y - 4 + Math.sin(ang) * dist * 0.65,
        vx: Math.cos(ang) * 28,
        vy: Math.sin(ang) * 16 - 22,
        life: dur,
        maxLife: dur,
        delay: 0.04 + i * 0.035,
        size: puffSize * 0.36,
        endSize: puffSize,
        color: accentColor,
        angle: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.3,
        flip: i % 2 === 0 ? 1 : -1,
        drag: 2.2,
      });
    }
  }

  public emitBossShieldShatter(
    x: number,
    y: number,
    radius: number,
    remainingLayers: number
  ): void {
    const isFinalBreak = remainingLayers <= 0;

    // Multi-layered hand-drawn blast cloud + 2-frame white impact flash
    this.emitBlastCloudCluster(
      x,
      y - 10,
      radius * (isFinalBreak ? 2.45 : 1.95),
      isFinalBreak ? 3 : 2,
      isFinalBreak ? '#ffd84d' : '#ff7b2e'
    );

    // Dramatic molten-orange & gold double shockwave
    this.push({
      kind: 'shockwave',
      layer: 'world',
      priority: 2,
      x,
      y: y - 10,
      vx: 0,
      vy: 0,
      life: isFinalBreak ? 0.68 : 0.54,
      maxLife: isFinalBreak ? 0.68 : 0.54,
      size: radius * 0.9,
      endSize: radius * (isFinalBreak ? 3.2 : 2.45),
      yScale: 0.85,
      thickness: isFinalBreak ? 5.6 : 4.4,
      color: isFinalBreak ? '#ffd84d' : '#ff7b2e',
      secondaryColor: '#fff5cc',
    });

    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: 0.6,
      maxLife: 0.6,
      size: radius * 0.7,
      endSize: radius * 2.8,
      yScale: 0.5,
      thickness: 3.6,
      color: '#ff5126',
    });

    // Shattering obsidian/magma barrier shards flying outward
    const shardCount = isFinalBreak ? 22 : 15;
    for (let i = 0; i < shardCount; i++) {
      const ang = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.25;
      const spd = 75 + Math.random() * (isFinalBreak ? 145 : 105);
      const isHot = i % 3 !== 0;
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(ang) * (radius * 0.95),
        y: y - 10 + Math.sin(ang) * (radius * 0.72),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8,
        size: 4.2 + Math.random() * 3.4,
        color: isHot ? (i % 2 === 0 ? '#ff8b33' : '#ffe066') : '#4d3a59',
        secondaryColor: isHot ? '#fff3c4' : '#c084ff',
        angle: ang,
        vrot: (Math.random() - 0.5) * 16,
        drag: 2.2,
        gravity: 165,
      });
    }

    // Molten spark burst
    const sparkCount = isFinalBreak ? 14 : 9;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 95 + Math.random() * 140;
      this.push({
        kind: 'spark',
        layer: 'world',
        priority: 0,
        x,
        y: y - 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0.32 + Math.random() * 0.18,
        maxLife: 0.5,
        size: 3.4,
        color: i % 2 === 0 ? '#fff5b8' : '#ff6b2b',
        drag: 3.8,
      });
    }
  }

  public emitSpireEmpowerment(
    spires: ReadonlyArray<Pick<NodeState, 'x' | 'y' | 'team' | 'level'>>,
    target: Vec2,
    bossId?: BossId | null
  ): void {
    if (spires.length === 0) return;

    for (const sp of spires) {
      const spec = getSpireVisualSpec(sp, bossId);
      const startX = sp.x;
      const startY = spec.crystalY;
      const midX = (startX + target.x) * 0.5;
      const midY =
        Math.min(startY, target.y) -
        52 -
        Math.min(48, Math.hypot(target.x - startX, target.y - startY) * 0.13);

      // Ground rune circle resonance pulse at Spire base
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x: sp.x,
        y: sp.y + 16,
        vx: 0,
        vy: 0,
        life: 0.42,
        maxLife: 0.42,
        size: NODE_CONFIG.spire.radius * 0.85,
        endSize: NODE_CONFIG.spire.radius * 1.9,
        yScale: 0.48,
        thickness: 3.2,
        color: spec.primary,
        secondaryColor: spec.bright,
      });

      this.push({
        kind: 'arcane_beam',
        layer: 'world',
        priority: 2,
        x: startX,
        y: startY,
        cx: midX,
        cy: midY,
        tx: target.x,
        ty: target.y,
        vx: 0,
        vy: 0,
        life: 0.48,
        maxLife: 0.48,
        size: 4.8,
        color: spec.primary,
        secondaryColor: spec.bright,
      });

      // Faceted crystal resonance burst around Spire crystal
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.45;
        const spd = 26 + Math.random() * 38;
        this.push({
          kind: 'stardust',
          layer: 'world',
          priority: 1,
          x: startX,
          y: startY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          life: 0.4 + Math.random() * 0.18,
          maxLife: 0.58,
          size: 3.6 + Math.random() * 1.6,
          color: i % 2 === 0 ? spec.bright : spec.primary,
          drag: 2.8,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  // ===================== P2 Spell & Boss Mechanism Emitters =====================

  public emitMeteorImpact(x: number, y: number, radius: number, isBoss: boolean): void {
    // Ground scorch crater decal with cooling magma cracks (hand-drawn crater_scorch.webp)
    this.pushDecal({
      kind: 'scorch',
      x,
      y,
      radius: radius * (isBoss ? 0.92 : 0.78),
      life: isBoss ? 6.2 : 5.0,
      maxLife: isBoss ? 6.2 : 5.0,
      seed: Math.random() * 100,
      color: isBoss ? '#ff3d1f' : '#ff7a2b',
    });

    // Layered comic blast_cloud burst + 2-frame white core flash
    this.emitBlastCloudCluster(
      x,
      y,
      radius * (isBoss ? 1.55 : 1.3),
      isBoss ? 3 : 2,
      isBoss ? '#ff461f' : '#ff7a26'
    );

    // Double perspective shockwaves
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: isBoss ? 0.65 : 0.52,
      maxLife: isBoss ? 0.65 : 0.52,
      size: radius * 0.25,
      endSize: radius * (isBoss ? 1.48 : 1.32),
      yScale: 0.58,
      thickness: isBoss ? 6 : 4.8,
      color: isBoss ? '#ff3d1f' : '#ff7b29',
      secondaryColor: '#fff099',
    });
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.38,
      maxLife: 0.38,
      size: 12,
      endSize: radius * 0.96,
      yScale: 0.58,
      thickness: 3.4,
      color: '#ffe880',
    });

    // Brief fiery vertical blast pillar
    this.push({
      kind: 'pillar',
      layer: 'world',
      priority: 2,
      x,
      y: y + 6,
      vx: 0,
      vy: 0,
      life: isBoss ? 0.45 : 0.36,
      maxLife: isBoss ? 0.45 : 0.36,
      size: radius * (isBoss ? 0.72 : 0.58),
      endSize: isBoss ? 155 : 125,
      color: isBoss ? '#ff461f' : '#ff7a26',
      secondaryColor: '#fff5b8',
    });

    // Rising billowing smoke puffs
    const smokeCount = isBoss ? 7 : 5;
    for (let i = 0; i < smokeCount; i++) {
      const ang = (Math.PI * 2 * i) / smokeCount + Math.random() * 0.6;
      const spd = 25 + Math.random() * 48;
      this.push({
        kind: 'puff',
        layer: 'world',
        priority: 0,
        x: x + Math.cos(ang) * 14,
        y: y + Math.sin(ang) * 8,
        vx: Math.cos(ang) * spd,
        vy: -26 - Math.random() * 34,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        size: isBoss ? 12 : 9,
        endSize: isBoss ? 30 : 24,
        color: i % 2 === 0 ? '#3a2b28' : '#5e433a',
        drag: 2.4,
      });
    }

    // Tumbling molten basalt shards
    const shardCount = isBoss ? 14 : 10;
    for (let i = 0; i < shardCount; i++) {
      const ang = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.4;
      const spd = 65 + Math.random() * (isBoss ? 135 : 105);
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 1,
        x,
        y: y - 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.55 - 68 - Math.random() * 55,
        life: 0.46 + Math.random() * 0.28,
        maxLife: 0.74,
        size: (isBoss ? 4.4 : 3.4) + Math.random() * 2.4,
        color: i % 3 === 0 ? '#ff9d2e' : i % 3 === 1 ? '#4a3531' : '#ff4d24',
        secondaryColor: INK,
        angle: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        drag: 1.8,
        gravity: 245,
      });
    }

    // High-speed fire sparks
    const sparkCount = isBoss ? 16 : 12;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 160;
      this.push({
        kind: 'spark',
        layer: 'world',
        priority: 0,
        x,
        y: y - 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.7 - 35,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
        size: isBoss ? 3.5 : 2.9,
        color: i % 2 === 0 ? '#fff29c' : '#ff6a26',
        drag: 3.6,
        gravity: 95,
      });
    }
  }

  public emitFrostBurst(x: number, y: number, radius: number, isBlizzard = false): void {
    this.pushDecal({
      kind: 'frost_patch',
      x,
      y,
      radius: radius * (isBlizzard ? 0.76 : 0.88),
      life: isBlizzard ? 4.2 : 3.4,
      maxLife: isBlizzard ? 4.2 : 3.4,
      seed: Math.random() * 100,
      color: '#7ce3ff',
    });

    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.58,
      maxLife: 0.58,
      size: 16,
      endSize: radius * 1.12,
      yScale: 0.62,
      thickness: 4.5,
      color: '#6ee2ff',
      secondaryColor: '#e8fbff',
    });

    // Erupting hand-drawn glacial ice clusters around impact ring
    const spireCount = isBlizzard ? 4 : 5;
    for (let i = 0; i < spireCount; i++) {
      const ang = (Math.PI * 2 * i) / spireCount + (Math.random() - 0.5) * 0.4;
      const dist = radius * (0.28 + Math.random() * 0.36);
      const dur = isBlizzard ? 1.35 : 1.15;
      this.push({
        kind: 'ice_spike_pop',
        layer: 'world',
        priority: 2,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist * 0.58 + 6,
        vx: 0,
        vy: 0,
        life: dur,
        maxLife: dur,
        delay: i * 0.025,
        size: (isBlizzard ? 38 : 42) + Math.random() * 14,
        color: '#7ce3ff',
        angle: (Math.cos(ang) * 0.24),
        flip: i % 2 === 0 ? 1 : -1,
      });
    }

    const crystalCount = isBlizzard ? 12 : 16;
    for (let i = 0; i < crystalCount; i++) {
      const ang = (Math.PI * 2 * i) / crystalCount + (Math.random() - 0.5) * 0.35;
      const spd = 48 + Math.random() * (radius * 0.95);
      this.push({
        kind: 'frost_crystal',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(ang) * 10,
        y: y + Math.sin(ang) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.68 - 16,
        life: 0.52 + Math.random() * 0.3,
        maxLife: 0.82,
        size: 4.6 + Math.random() * 3.6,
        color: i % 2 === 0 ? '#b8f3ff' : '#5ed8ff',
        secondaryColor: '#ffffff',
        angle: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 5.2,
        drag: 2.8,
      });
    }

    // Cold mist clouds
    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI * 2 * i) / 4 + Math.random();
      this.push({
        kind: 'puff',
        layer: 'world',
        priority: 0,
        x: x + Math.cos(ang) * 20,
        y: y + Math.sin(ang) * 12,
        vx: Math.cos(ang) * 26,
        vy: -12,
        life: 0.55,
        maxLife: 0.55,
        size: 10,
        endSize: 28,
        color: '#d8f7ff',
        drag: 2.5,
      });
    }
  }

  public emitStarfallVolley(x: number, y: number, radius: number): void {
    const count = 4;
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius * 0.9;
      const tx = x + Math.cos(ang) * r;
      const ty = y + Math.sin(ang) * r;
      const sx = tx + 52 + (Math.random() - 0.5) * 16;
      const sy = ty - 125 - Math.random() * 25;
      const dur = 0.2 + Math.random() * 0.06;

      this.push({
        kind: 'starfall_arrow',
        layer: 'world',
        priority: 1,
        x: sx,
        y: sy,
        tx,
        ty,
        vx: 0,
        vy: 0,
        life: dur,
        maxLife: dur,
        size: 3.6,
        color: k % 2 === 0 ? '#4ff5a8' : '#b8ff6b',
        secondaryColor: '#fffbd1',
        spawnImpactRipple: true,
        variant: 'starfall',
      });
    }
  }

  public emitTailwindCast(x: number, y: number, angle: number): void {
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.52,
      maxLife: 0.52,
      size: 12,
      endSize: 74,
      yScale: 0.56,
      thickness: 3.8,
      color: '#4de3c1',
      secondaryColor: '#d2fff5',
    });

    // Twin hand-drawn wind-gust burst ribbons shooting along the buffed road
    for (let g = 0; g < 2; g++) {
      const spd = 85 + g * 35;
      this.push({
        kind: 'tailwind_gust_burst',
        layer: 'world',
        priority: 2,
        x: x - Math.cos(angle) * (18 - g * 12),
        y: y - Math.sin(angle) * (18 - g * 12) - 4,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.55,
        maxLife: 0.55,
        delay: g * 0.08,
        size: 74 + g * 16,
        color: '#7efae0',
        angle,
        flip: g === 0 ? 1 : -1,
        drag: 1.8,
      });
    }

    for (let i = 0; i < 10; i++) {
      const spread = angle + (Math.random() - 0.5) * 0.65;
      const spd = 95 + Math.random() * 90;
      this.push({
        kind: i % 3 === 0 ? 'shard' : 'spark',
        layer: 'world',
        priority: 1,
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd - 8,
        life: 0.4 + Math.random() * 0.18,
        maxLife: 0.58,
        size: i % 3 === 0 ? 3.8 : 3.0,
        color: i % 3 === 0 ? '#5be678' : i % 2 === 0 ? '#a8ffeb' : '#42e8c4',
        secondaryColor: INK,
        angle: spread,
        vrot: (Math.random() - 0.5) * 10,
        drag: 2.2,
      });
    }
  }

  private buildJaggedPolyline(from: Vec2, to: Vec2, segments: number, dispScale: number): Vec2[] {
    const pts: Vec2[] = [];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const env = Math.sin(u * Math.PI);
      const jitter =
        i === 0 || i === segments
          ? 0
          : (Math.random() - 0.5) * 2 * Math.min(26, len * dispScale) * (0.45 + env * 0.65);
      pts.push({
        x: from.x + dx * u + nx * jitter,
        y: from.y + dy * u + ny * jitter,
      });
    }
    return pts;
  }

  public emitLightningChain(
    hops: ReadonlyArray<{ from: Vec2; to: Vec2 }>,
    empowered: boolean
  ): void {
    const scaleMult = empowered ? 1.26 : 1.0;

    // Sky-splitting hand-drawn thunderbolt on the first struck target + 2-frame blinding flash
    if (hops.length > 0) {
      const firstHit = hops[0].to;
      this.push({
        kind: 'white_flash',
        layer: 'world',
        priority: 2,
        x: firstHit.x,
        y: firstHit.y - 6,
        vx: 0,
        vy: 0,
        life: 0.055,
        maxLife: 0.055,
        size: 56 * scaleMult,
        color: '#ffffff',
        secondaryColor: '#5ed4ff',
        angle: Math.random() * Math.PI,
      });

      this.push({
        kind: 'thunder_strike_sprite',
        layer: 'world',
        priority: 2,
        x: firstHit.x,
        y: firstHit.y + 4,
        vx: 0,
        vy: 0,
        life: 0.28,
        maxLife: 0.28,
        size: 185 * scaleMult,
        color: '#5ed4ff',
        flip: Math.random() < 0.5 ? 1 : -1,
      });
    }

    for (let h = 0; h < hops.length; h++) {
      const { from, to } = hops[h];
      const stagger = h * 0.028;
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const segs = Math.max(4, Math.min(7, Math.round(dist / 24)));
      const points = this.buildJaggedPolyline(from, to, segs, 0.22);

      // Occasional secondary side fork off midpoint
      let branchPoints: Vec2[] | undefined;
      if (points.length >= 4 && Math.random() < 0.65) {
        const mid = points[Math.floor(points.length * 0.5)];
        const bAng = Math.atan2(to.y - from.y, to.x - from.x) + (Math.random() < 0.5 ? 0.65 : -0.65);
        const bEnd = {
          x: mid.x + Math.cos(bAng) * (20 + Math.random() * 18),
          y: mid.y + Math.sin(bAng) * (20 + Math.random() * 18),
        };
        branchPoints = this.buildJaggedPolyline(mid, bEnd, 3, 0.25);
      }

      this.push({
        kind: 'jagged_lightning',
        layer: 'world',
        priority: 2,
        x: from.x,
        y: from.y,
        vx: 0,
        vy: 0,
        life: 0.34,
        maxLife: 0.34,
        delay: stagger,
        size: empowered ? 4.4 : 3.2,
        color: '#5ed4ff',
        secondaryColor: '#ffffff',
        points,
        branchPoints,
      });

      // Hand-drawn comic radial thunder_burst.webp popping at each struck enemy
      const burstSize = (h === 0 ? 64 : 46) * scaleMult;
      this.push({
        kind: 'thunder_burst_sprite',
        layer: 'world',
        priority: h === 0 ? 2 : 1,
        x: to.x,
        y: to.y - 6,
        vx: 0,
        vy: 0,
        life: 0.28,
        maxLife: 0.28,
        delay: stagger,
        size: burstSize * 0.38,
        endSize: burstSize,
        color: '#6ce2ff',
        angle: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2.4,
        flip: h % 2 === 0 ? 1 : -1,
      });

      // Electric pop ring & sparks at struck soldier
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 1,
        x: to.x,
        y: to.y + 4,
        vx: 0,
        vy: 0,
        life: 0.24,
        maxLife: 0.24,
        delay: stagger,
        size: 5,
        endSize: (h === 0 ? 36 : 24) * scaleMult,
        yScale: 0.58,
        thickness: 2.6,
        color: '#80e2ff',
        secondaryColor: '#ffffff',
      });

      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 58 + Math.random() * 78;
        this.push({
          kind: 'spark',
          layer: 'world',
          priority: 0,
          x: to.x,
          y: to.y - 4,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 15,
          life: 0.2 + Math.random() * 0.1,
          maxLife: 0.3,
          delay: stagger,
          size: 2.6,
          color: i === 0 ? '#ffffff' : '#7ae3ff',
          drag: 4.8,
        });
      }
    }
  }

  public emitVoidTeleport(srcX: number, srcY: number, dstX: number, dstY: number): void {
    // Swirling ground rune_void_portal.webp decals at both source & destination
    this.pushDecal({
      kind: 'void_portal',
      x: srcX,
      y: srcY + 12,
      radius: 48,
      life: 1.05,
      maxLife: 1.05,
      seed: Math.random() * 50,
      color: '#b762ff',
    });
    this.pushDecal({
      kind: 'void_portal',
      x: dstX,
      y: dstY + 12,
      radius: 58,
      life: 1.25,
      maxLife: 1.25,
      seed: Math.random() * 50,
      color: '#d978ff',
    });

    // Standing vertical dimensional void_rift_gate.webp tearing open at departure & arrival
    this.push({
      kind: 'void_gate_sprite',
      layer: 'world',
      priority: 2,
      x: srcX,
      y: srcY - 14,
      vx: 0,
      vy: 0,
      life: 0.88,
      maxLife: 0.88,
      size: 86,
      color: '#b854ff',
      flip: 1,
    });
    this.push({
      kind: 'void_gate_sprite',
      layer: 'world',
      priority: 2,
      x: dstX,
      y: dstY - 16,
      vx: 0,
      vy: 0,
      life: 1.0,
      maxLife: 1.0,
      delay: 0.08,
      size: 102,
      color: '#df78ff',
      flip: -1,
    });

    // 2-frame violet-white spatial arrival flash at destination gate
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x: dstX,
      y: dstY - 14,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      delay: 0.08,
      size: 62,
      color: '#fdf4ff',
      secondaryColor: '#d946ef',
      angle: Math.random() * Math.PI,
    });

    // Twin braided violet-gold dimensional warp arcs linking the two gates
    const midX = (srcX + dstX) * 0.5;
    const midY = Math.min(srcY, dstY) - 96;
    this.push({
      kind: 'arcane_beam',
      layer: 'world',
      priority: 2,
      x: srcX,
      y: srcY - 14,
      cx: midX,
      cy: midY,
      tx: dstX,
      ty: dstY - 14,
      vx: 0,
      vy: 0,
      life: 0.62,
      maxLife: 0.62,
      size: 6.6,
      color: '#c05cff',
      secondaryColor: '#f6d2ff',
    });
    this.push({
      kind: 'arcane_beam',
      layer: 'world',
      priority: 2,
      x: srcX,
      y: srcY - 4,
      cx: midX,
      cy: midY + 26,
      tx: dstX,
      ty: dstY - 4,
      vx: 0,
      vy: 0,
      life: 0.52,
      maxLife: 0.52,
      delay: 0.06,
      size: 3.8,
      color: '#ffd25c',
      secondaryColor: '#fff5cc',
    });

    // Inward pull sparks at source
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const r = 40 + Math.random() * 14;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x: srcX + Math.cos(a) * r,
        y: srcY - 6 + Math.sin(a) * r * 0.55,
        vx: -Math.cos(a) * r * 2.1,
        vy: -Math.sin(a) * r * 1.1 - 14,
        life: 0.42,
        maxLife: 0.42,
        size: 4.2,
        color: i % 2 === 0 ? '#e8baff' : '#9f52ff',
        drag: 1.5,
        twinkle: Math.random() * Math.PI * 2,
      });
    }

    // Outward eruption at destination
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x: dstX,
      y: dstY + 12,
      vx: 0,
      vy: 0,
      life: 0.58,
      maxLife: 0.58,
      delay: 0.08,
      size: 16,
      endSize: 84,
      yScale: 0.52,
      thickness: 4.4,
      color: '#d278ff',
      secondaryColor: '#ffe08a',
    });
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const spd = 48 + Math.random() * 68;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x: dstX,
        y: dstY - 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6 - 34,
        life: 0.48 + Math.random() * 0.2,
        maxLife: 0.68,
        size: 4.2 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#f6d6ff' : '#c05cff',
        drag: 2.5,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitVoidRiftErupt(x: number, y: number): void {
    this.pushDecal({
      kind: 'void_portal',
      x,
      y,
      radius: 52,
      life: 1.1,
      maxLife: 1.1,
      seed: Math.random() * 100,
      color: '#c64dff',
    });
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.52,
      maxLife: 0.52,
      size: 14,
      endSize: 76,
      yScale: 0.56,
      thickness: 4.4,
      color: '#c85aff',
      secondaryColor: '#ff9ce6',
    });
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.25;
      const spd = 55 + Math.random() * 80;
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 1,
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65 - 30,
        life: 0.44 + Math.random() * 0.18,
        maxLife: 0.62,
        size: 3.6 + Math.random() * 2,
        color: i % 2 === 0 ? '#e39eff' : '#7b2cbf',
        secondaryColor: '#ffffff',
        angle: a,
        vrot: (Math.random() - 0.5) * 14,
        drag: 2.6,
      });
    }
  }

  public emitRaiseDead(x: number, y: number, radius: number): void {
    this.pushDecal({
      kind: 'necro_circle',
      x,
      y,
      radius: radius * 0.92,
      life: 1.85,
      maxLife: 1.85,
      seed: Math.random() * 100,
      color: '#9d5cff',
    });

    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.6,
      maxLife: 0.6,
      size: 18,
      endSize: radius * 1.05,
      yScale: 0.58,
      thickness: 3.8,
      color: '#a86bff',
      secondaryColor: '#63f5d0',
    });

    // Rising phantom cyan & necromantic violet soul wisps
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const r = 14 + Math.random() * (radius * 0.78);
      const isCyan = i % 2 === 0;
      this.push({
        kind: 'soul_wisp',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.62,
        vx: (Math.random() - 0.5) * 16,
        vy: -42 - Math.random() * 38,
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.2,
        size: 4.8 + Math.random() * 2.6,
        color: isCyan ? '#4ef2d2' : '#b774ff',
        secondaryColor: isCyan ? '#e0fff9' : '#f3e3ff',
        twinkle: Math.random() * Math.PI * 2,
        drag: 0.8,
      });
    }
  }

  public emitNecroPassiveRaise(x: number, y: number): void {
    for (let i = 0; i < 2; i++) {
      this.push({
        kind: 'soul_wisp',
        layer: 'world',
        priority: 0,
        x: x + (Math.random() - 0.5) * 10,
        y: y - 2,
        vx: (Math.random() - 0.5) * 12,
        vy: -34 - Math.random() * 22,
        life: 0.52,
        maxLife: 0.52,
        size: 3.8,
        color: i === 0 ? '#52f2d2' : '#c084ff',
        secondaryColor: '#e8fffb',
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitHolyShieldCast(x: number, y: number, radius: number): void {
    // 2-frame radiant gold-white flash
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x,
      y: y - 16,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      size: radius * 1.45,
      color: '#fffef0',
      secondaryColor: '#ffe066',
      angle: 0,
    });

    // Descending golden sanctuary pillar
    this.push({
      kind: 'pillar',
      layer: 'world',
      priority: 2,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: 0.62,
      maxLife: 0.62,
      size: radius * 1.35,
      endSize: 155,
      color: '#ffd24d',
      secondaryColor: '#fffbe0',
    });

    // Elastic paladin angel-wing shield crest popping above the protected castle
    this.push({
      kind: 'shield_crest_pop',
      layer: 'world',
      priority: 2,
      x,
      y: y - radius * 1.05 - 12,
      vx: 0,
      vy: -10,
      life: 1.05,
      maxLife: 1.05,
      size: 62,
      color: '#ffe066',
      secondaryColor: '#fffbe0',
    });

    // Double golden sanctuary ground ripples
    for (let w = 0; w < 2; w++) {
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x,
        y: y + 14,
        vx: 0,
        vy: 0,
        life: 0.56,
        maxLife: 0.56,
        delay: w * 0.09,
        size: radius * (0.65 + w * 0.2),
        endSize: radius * (2.05 + w * 0.35),
        yScale: 0.52,
        thickness: 4.2 - w * 1.0,
        color: '#ffe066',
        secondaryColor: '#fffbe0',
      });
    }

    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(a) * (radius * 0.92),
        y: y + 4 + Math.sin(a) * (radius * 0.44),
        vx: Math.cos(a) * 24,
        vy: -52 - Math.random() * 42,
        life: 0.6 + Math.random() * 0.22,
        maxLife: 0.82,
        size: 4.4,
        color: i % 2 === 0 ? '#fff6bd' : '#ffd242',
        drag: 1.7,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitHolyHeal(x: number, y: number, radius: number): void {
    // Hand-drawn golden-emerald sacred healing sanctuary circle on ground
    this.pushDecal({
      kind: 'holy_heal_circle',
      x,
      y,
      radius: radius * 0.96,
      life: 2.3,
      maxLife: 2.3,
      seed: Math.random() * 100,
      color: '#63f09c',
    });

    // Brief radiant gold-emerald flash + sacred ascending light pillar
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x,
      y: y - 4,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      size: radius * 0.72,
      color: '#fffef0',
      secondaryColor: '#74f7a6',
      angle: 0,
    });
    this.push({
      kind: 'pillar',
      layer: 'world',
      priority: 2,
      x,
      y: y + 8,
      vx: 0,
      vy: 0,
      life: 0.72,
      maxLife: 0.72,
      size: radius * 0.86,
      endSize: 155,
      color: '#5ef098',
      secondaryColor: '#fff8cc',
    });

    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.65,
      maxLife: 0.65,
      size: 18,
      endSize: radius * 1.12,
      yScale: 0.6,
      thickness: 4.0,
      color: '#63f09c',
      secondaryColor: '#fff5b8',
    });

    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const r = Math.random() * radius * 0.85;
      this.push({
        kind: i % 2 === 0 ? 'heal_cross' : 'stardust',
        layer: 'world',
        priority: 1,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.62,
        vx: (Math.random() - 0.5) * 14,
        vy: -42 - Math.random() * 34,
        life: 0.68 + Math.random() * 0.32,
        maxLife: 1.0,
        size: 4.5 + Math.random() * 2.0,
        color: i % 3 === 0 ? '#ffe566' : '#6bffa6',
        secondaryColor: '#ffffff',
        drag: 1.3,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitBloodFury(
    nodes: ReadonlyArray<Pick<NodeState, 'x' | 'y'>>,
    anchor?: Vec2
  ): void {
    const hero = anchor ?? nodes[0];
    if (hero) {
      // 2-frame crimson-gold warcry burst flash
      this.push({
        kind: 'white_flash',
        layer: 'world',
        priority: 2,
        x: hero.x,
        y: hero.y - 42,
        vx: 0,
        vy: 0,
        life: 0.06,
        maxLife: 0.06,
        size: 68,
        color: '#fff6e0',
        secondaryColor: '#ff4b2b',
        angle: 0.2,
      });
      // Elastic hand-drawn Orc Blood Fury warcry totem emblem popping overhead
      this.push({
        kind: 'fury_emblem_pop',
        layer: 'world',
        priority: 2,
        x: hero.x,
        y: hero.y - 48,
        vx: 0,
        vy: -12,
        life: 1.25,
        maxLife: 1.25,
        size: 76,
        color: '#ff4b2b',
        secondaryColor: '#ffd25c',
      });
      // Dual crimson warcry acoustic shockwaves
      for (let w = 0; w < 2; w++) {
        this.push({
          kind: 'shockwave',
          layer: 'world',
          priority: 2,
          x: hero.x,
          y: hero.y - 34,
          vx: 0,
          vy: 0,
          life: 0.62,
          maxLife: 0.62,
          delay: w * 0.11,
          size: 22,
          endSize: 148 + w * 32,
          yScale: 0.7,
          thickness: 4.4 - w * 1.0,
          color: '#ff4226',
          secondaryColor: '#ffca5c',
        });
      }
    }

    for (const n of nodes) {
      this.push({
        kind: 'pillar',
        layer: 'world',
        priority: 2,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.56,
        maxLife: 0.56,
        size: 44,
        endSize: 122,
        color: '#ff4424',
        secondaryColor: '#ffd466',
      });
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.54,
        maxLife: 0.54,
        size: 20,
        endSize: 82,
        yScale: 0.52,
        thickness: 4.4,
        color: '#ff4b2b',
        secondaryColor: '#ffbe5c',
      });
      for (let i = 0; i < 6; i++) {
        const ox = (Math.random() - 0.5) * 46;
        this.push({
          kind: 'spark',
          layer: 'world',
          priority: 1,
          x: n.x + ox,
          y: n.y + 6,
          vx: ox * 0.65,
          vy: -68 - Math.random() * 52,
          life: 0.44 + Math.random() * 0.18,
          maxLife: 0.62,
          size: 3.6,
          color: i % 2 === 0 ? '#ff643d' : '#ffd25c',
          drag: 2.0,
        });
      }
    }
  }

  public emitHarvestHorn(
    nodes: ReadonlyArray<Pick<NodeState, 'x' | 'y'>>,
    anchor?: Vec2
  ): void {
    const hero = anchor ?? nodes[0];
    if (hero) {
      // Grand hand-drawn golden war horn + wheat crest popping triumphantly above anchor castle
      this.push({
        kind: 'white_flash',
        layer: 'world',
        priority: 2,
        x: hero.x,
        y: hero.y - 42,
        vx: 0,
        vy: 0,
        life: 0.06,
        maxLife: 0.06,
        size: 62,
        color: '#fffef0',
        secondaryColor: '#ffd24d',
        angle: 0,
      });
      this.push({
        kind: 'emblem_pop',
        layer: 'world',
        priority: 2,
        x: hero.x,
        y: hero.y - 46,
        vx: 0,
        vy: -14,
        life: 1.25,
        maxLife: 1.25,
        size: 74,
        color: '#ffd24d',
        secondaryColor: '#fff5b8',
      });

      // Expanding golden war-horn acoustic soundwave rings
      for (let w = 0; w < 2; w++) {
        this.push({
          kind: 'shockwave',
          layer: 'world',
          priority: 2,
          x: hero.x,
          y: hero.y - 36,
          vx: 0,
          vy: 0,
          life: 0.62,
          maxLife: 0.62,
          delay: w * 0.12,
          size: 20,
          endSize: 138 + w * 26,
          yScale: 0.72,
          thickness: 3.8 - w * 0.8,
          color: '#ffd652',
          secondaryColor: '#fff7cc',
        });
      }
    }

    for (const n of nodes) {
      // Warm honey-gold blessing light pillar & ground ripple on every producing castle
      this.push({
        kind: 'pillar',
        layer: 'world',
        priority: 2,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.68,
        maxLife: 0.68,
        size: 46,
        endSize: 130,
        color: '#ffbe38',
        secondaryColor: '#fff8cc',
      });
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.62,
        maxLife: 0.62,
        size: 18,
        endSize: 82,
        yScale: 0.52,
        thickness: 4.0,
        color: '#ffc43d',
        secondaryColor: '#fff5ba',
      });
      for (let i = 0; i < 6; i++) {
        const ox = (Math.random() - 0.5) * 46;
        this.push({
          kind: 'stardust',
          layer: 'world',
          priority: 1,
          x: n.x + ox,
          y: n.y + 4,
          vx: ox * 0.45,
          vy: -52 - Math.random() * 40,
          life: 0.58 + Math.random() * 0.25,
          maxLife: 0.83,
          size: 4.3,
          color: i % 2 === 0 ? '#ffe875' : '#ffad33',
          drag: 1.5,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  public emitShadowRainImpact(x: number, y: number, radius: number): void {
    this.pushDecal({
      kind: 'shadow_scorch',
      x,
      y,
      radius: radius * 0.84,
      life: 2.8,
      maxLife: 2.8,
      seed: Math.random() * 100,
      color: '#a84dff',
    });
    this.push({
      kind: 'white_flash',
      layer: 'world',
      priority: 2,
      x,
      y: y - 4,
      vx: 0,
      vy: 0,
      life: 0.06,
      maxLife: 0.06,
      size: radius * 0.65,
      color: '#fdf0ff',
      secondaryColor: '#c44dff',
      angle: Math.random() * Math.PI,
    });
    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 2,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.54,
      maxLife: 0.54,
      size: 16,
      endSize: radius * 1.15,
      yScale: 0.58,
      thickness: 4.2,
      color: '#b854ff',
      secondaryColor: '#ff70b8',
    });

    // Two staggered volleys of plunging dark-violet shadow arrows
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius * 0.88;
      const tx = x + Math.cos(a) * r;
      const ty = y + Math.sin(a) * r;
      this.push({
        kind: 'starfall_arrow',
        layer: 'world',
        priority: 1,
        x: tx - 44 + (Math.random() - 0.5) * 14,
        y: ty - 125 - Math.random() * 22,
        tx,
        ty,
        vx: 0,
        vy: 0,
        life: 0.15 + Math.random() * 0.07,
        maxLife: 0.22,
        delay: i >= 5 ? 0.09 + (i - 5) * 0.015 : i * 0.014,
        size: 3.6,
        color: i % 2 === 0 ? '#b84dff' : '#ff4fa3',
        secondaryColor: '#ffe0f4',
        spawnImpactRipple: true,
        variant: 'shadow',
      });
    }

    // Billowing dark-violet shadow smoke puffs & shards
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 + Math.random() * 0.5;
      const spd = 24 + Math.random() * 40;
      this.push({
        kind: 'puff',
        layer: 'world',
        priority: 0,
        x: x + Math.cos(a) * (radius * 0.3),
        y: y + Math.sin(a) * (radius * 0.18),
        vx: Math.cos(a) * spd,
        vy: -22 - Math.random() * 28,
        life: 0.52 + Math.random() * 0.24,
        maxLife: 0.76,
        size: 10,
        endSize: 28,
        color: i % 2 === 0 ? '#39145c' : '#5e1e8a',
        drag: 2.3,
      });
    }
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 75;
      this.push({
        kind: 'shard',
        layer: 'world',
        priority: 0,
        x,
        y: y - 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6 - 48,
        life: 0.36 + Math.random() * 0.18,
        maxLife: 0.54,
        size: 3.4 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#d270ff' : '#ff5ca8',
        secondaryColor: '#260b3d',
        angle: a,
        vrot: (Math.random() - 0.5) * 14,
        drag: 2.4,
        gravity: 170,
      });
    }
  }

  /** Boss Core cast telegraph burst when Boss launches Blizzard / Void Rift / Molten Meteor */
  public emitBossCastCharge(x: number, y: number, bossId: BossId): void {
    const pal =
      bossId === 'frost_queen'
        ? { main: '#4ce0ff', bright: '#e8fbff' }
        : bossId === 'void_lord'
          ? { main: '#c45cff', bright: '#f5d6ff' }
          : { main: '#ff5d26', bright: '#ffe680' };

    this.push({
      kind: 'pillar',
      layer: 'world',
      priority: 2,
      x,
      y: y + 12,
      vx: 0,
      vy: 0,
      life: 0.65,
      maxLife: 0.65,
      size: 62,
      endSize: 165,
      color: pal.main,
      secondaryColor: pal.bright,
    });
    for (let w = 0; w < 2; w++) {
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 2,
        x,
        y: y + 14,
        vx: 0,
        vy: 0,
        life: 0.6,
        maxLife: 0.6,
        delay: w * 0.12,
        size: 26,
        endSize: 112 + w * 28,
        yScale: 0.52,
        thickness: 4.5 - w,
        color: pal.main,
        secondaryColor: pal.bright,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      const spd = 48 + Math.random() * 64;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 1,
        x,
        y: y - 24,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.55 - 32,
        life: 0.52 + Math.random() * 0.2,
        maxLife: 0.72,
        size: 4.4,
        color: i % 2 === 0 ? pal.bright : pal.main,
        drag: 2.2,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  /** Relic signature: Spell Echo dual violet-cyan resonance rings */
  public emitSpellEcho(x: number, y: number): void {
    for (let w = 0; w < 2; w++) {
      this.push({
        kind: 'shockwave',
        layer: 'world',
        priority: 1,
        x,
        y: y - 6,
        vx: 0,
        vy: 0,
        life: 0.48,
        maxLife: 0.48,
        delay: w * 0.1,
        size: 16,
        endSize: 78 + w * 24,
        yScale: 0.68,
        thickness: 3.2 - w * 0.8,
        color: w === 0 ? '#a855f7' : '#38bdf8',
        secondaryColor: '#f5e8ff',
      });
    }
  }

  /** Relic signature: Arcane Aftershock synchronized recruit shimmer across friendly nodes */
  public emitArcaneAftershock(nodes: ReadonlyArray<Pick<NodeState, 'x' | 'y'>>): void {
    for (const n of nodes) {
      this.push({
        kind: 'shockwave',
        layer: 'ground',
        priority: 0,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.38,
        maxLife: 0.38,
        size: 16,
        endSize: 58,
        yScale: 0.5,
        thickness: 2.8,
        color: '#c084fc',
        secondaryColor: '#ffe580',
      });
    }
  }

  /** Relic signature: Battlefield Reaper crimson-gold scythe slash + soul spark */
  public emitReaperHarvest(x: number, y: number): void {
    this.push({
      kind: 'reaper_arc',
      layer: 'world',
      priority: 1,
      x,
      y: y - 6,
      vx: 0,
      vy: -8,
      life: 0.34,
      maxLife: 0.34,
      size: 24,
      color: '#ff3b5c',
      secondaryColor: '#ffe07d',
      angle: (Math.random() - 0.5) * 1.4,
      flip: Math.random() < 0.5 ? 1 : -1,
    });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      this.push({
        kind: 'stardust',
        layer: 'world',
        priority: 0,
        x,
        y: y - 6,
        vx: Math.cos(a) * 34,
        vy: -36 - Math.random() * 24,
        life: 0.42,
        maxLife: 0.42,
        size: 3.6,
        color: i % 2 === 0 ? '#ff6b8b' : '#ffe680',
        drag: 2.2,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  /** Friendly reinforcement arrival subtle gate pulse (throttled per node) */
  public emitReinforceArrival(nodeId: string, x: number, y: number, color: string): void {
    const last = this.reinforceCooldowns.get(nodeId) ?? -10;
    if (this.simTime - last < 0.28) return;
    this.reinforceCooldowns.set(nodeId, this.simTime);

    this.push({
      kind: 'shockwave',
      layer: 'ground',
      priority: 0,
      x,
      y: y + 14,
      vx: 0,
      vy: 0,
      life: 0.32,
      maxLife: 0.32,
      size: 16,
      endSize: 48,
      yScale: 0.48,
      thickness: 2.4,
      color,
      secondaryColor: '#ffffff',
    });
  }

  /** Subtle footstep dust puff for marching columns (strictly capped per step) */
  public emitMarchDust(x: number, y: number): void {
    if (this.dustThisStep >= 2) return;
    this.dustThisStep++;
    this.push({
      kind: 'dust_puff',
      layer: 'ground',
      priority: 0,
      x: x + (Math.random() - 0.5) * 6,
      y: y + 7,
      vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 8,
      life: 0.34,
      maxLife: 0.34,
      size: 3.2,
      endSize: 8.5,
      color: '#d9c29c',
      drag: 2.8,
    });
  }

  /** Grand triumph wave + golden confetti burst on battle victory */
  public emitVictoryCelebration(
    nodes: ReadonlyArray<Pick<NodeState, 'x' | 'y'>>,
    focus?: Vec2
  ): void {
    const center = focus ?? nodes[0];
    if (center) {
      for (let w = 0; w < 3; w++) {
        this.push({
          kind: 'shockwave',
          layer: 'ground',
          priority: 2,
          x: center.x,
          y: center.y + 10,
          vx: 0,
          vy: 0,
          life: 0.85,
          maxLife: 0.85,
          delay: w * 0.14,
          size: 28,
          endSize: 195 + w * 45,
          yScale: 0.58,
          thickness: 5.0 - w * 1.1,
          color: w === 1 ? '#5ce1ff' : '#ffd84d',
          secondaryColor: '#fffbe0',
        });
      }
      const confettiColors = ['#ffd84d', '#6bffb8', '#74b7ff', '#ff85a2', '#fff7cc'];
      for (let i = 0; i < 22; i++) {
        const a = (Math.PI * 2 * i) / 22 + Math.random() * 0.25;
        const spd = 75 + Math.random() * 145;
        this.push({
          kind: i % 3 === 0 ? 'stardust' : 'shard',
          layer: 'world',
          priority: 2,
          x: center.x,
          y: center.y - 16,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd * 0.55 - 95 - Math.random() * 65,
          life: 0.9 + Math.random() * 0.45,
          maxLife: 1.35,
          size: 4.5 + Math.random() * 2.5,
          color: confettiColors[i % confettiColors.length],
          secondaryColor: '#ffffff',
          angle: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          drag: 1.4,
          gravity: 165,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    }

    for (let i = 0; i < Math.min(8, nodes.length); i++) {
      const n = nodes[i];
      this.push({
        kind: 'pillar',
        layer: 'world',
        priority: 2,
        x: n.x,
        y: n.y + 14,
        vx: 0,
        vy: 0,
        life: 0.72,
        maxLife: 0.72,
        delay: i * 0.04,
        size: 42,
        endSize: 135,
        color: '#ffd84d',
        secondaryColor: '#fffbe0',
      });
    }
  }
}

// ============================================================================
// Render-side Ambient Atmosphere + Projectile Trails + Pure Canvas 2D VFX Draw
// ============================================================================

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rot: number;
  vrot: number;
  variant: number; // 0..2 sub-style (e.g. dot vs crystal flake, leaf color, ember vs ash)
  layer: 0 | 1; // 0 = far/subtle, 1 = near/crisp
}

interface WindRibbon {
  x: number;
  y: number;
  len: number;
  amp: number;
  speed: number;
  alpha: number;
  phase: number;
}

interface VoidMicroRift {
  x: number;
  y: number;
  angle: number;
  length: number;
  timer: number;
  duration: number;
  cooldown: number;
  seed: number;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void {
  const inner = r * 0.28;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + inner, y - inner);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + inner, y + inner);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - inner, y + inner);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - inner, y - inner);
  ctx.closePath();
}

export interface CanvasIconTextOptions {
  font: string;
  fillStyle: string;
  strokeStyle?: string;
  lineWidth?: number;
  iconSize?: number;
  gap?: number;
}

export function isDrawableSprite(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && (img.naturalWidth || img.width) > 0);
}

export function measureIconTextWidth(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string,
  readyIconCount: number,
  iconSize: number,
  gap: number
): number {
  ctx.font = font;
  const textWidth = text ? ctx.measureText(text).width : 0;
  if (textWidth > 0) {
    return readyIconCount * (iconSize + gap) + textWidth;
  }
  return readyIconCount > 0
    ? readyIconCount * iconSize + Math.max(0, readyIconCount - 1) * gap
    : 0;
}

export function drawCenteredIconText(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  leadingIcons: ReadonlyArray<HTMLImageElement | null | undefined>,
  opts: CanvasIconTextOptions,
  trailingIcons: ReadonlyArray<HTMLImageElement | null | undefined> = []
): void {
  const iconSize = opts.iconSize ?? 16;
  const gap = opts.gap ?? 4;
  const readyLeading = leadingIcons.filter(isDrawableSprite);
  const readyTrailing = trailingIcons.filter(isDrawableSprite);

  ctx.font = opts.font;
  const textWidth = text ? ctx.measureText(text).width : 0;
  const totalWidth = measureIconTextWidth(
    ctx,
    opts.font,
    text,
    readyLeading.length + readyTrailing.length,
    iconSize,
    gap
  );

  let cursorX = cx - totalWidth * 0.5;

  const drawOneIcon = (img: HTMLImageElement) => {
    const iw = img.naturalWidth || img.width || iconSize;
    const ih = img.naturalHeight || img.height || iconSize;
    const scale = Math.min(iconSize / Math.max(1, iw), iconSize / Math.max(1, ih));
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, cursorX + (iconSize - dw) * 0.5, cy - dh * 0.5, dw, dh);
    cursorX += iconSize + gap;
  };

  for (const img of readyLeading) {
    drawOneIcon(img);
  }

  if (text) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (opts.strokeStyle && (opts.lineWidth ?? 0) > 0) {
      ctx.strokeStyle = opts.strokeStyle;
      ctx.lineWidth = opts.lineWidth!;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, cursorX, cy);
    }
    ctx.fillStyle = opts.fillStyle;
    ctx.fillText(text, cursorX, cy);
    cursorX += textWidth + gap;
  }

  for (const img of readyTrailing) {
    drawOneIcon(img);
  }
}

function drawSnowCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, r * 0.28), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export class VfxRenderer {
  private glowCache = new Map<string, HTMLCanvasElement>();
  private projectileTrails = new Map<number, Vec2[]>();
  private vfxSprites = new Map<VfxSpriteKey, HTMLImageElement>();
  private vfxLoads = new Map<VfxSpriteKey, Promise<void>>();

  private activeThemeKey = '';
  private ambientParticles: AmbientParticle[] = [];
  private windRibbons: WindRibbon[] = [];
  private voidRifts: VoidMicroRift[] = [];

  /** Load a VFX texture during battle preloading (never called from render). */
  private ensureVfxSprite(key: VfxSpriteKey): HTMLImageElement {
    const existing = this.vfxSprites.get(key);
    if (existing) {
      if ((existing.complete && existing.naturalWidth > 0) || this.vfxLoads.has(key)) {
        return existing;
      }
      this.vfxSprites.delete(key);
    }
    if (typeof Image === 'undefined') {
      const placeholder = {} as HTMLImageElement;
      this.vfxSprites.set(key, placeholder);
      return placeholder;
    }
    const img = new Image();
    img.decoding = 'async';
    this.vfxSprites.set(key, img);
    let retried = false;
    const url = `sprites/vfx/${key}.webp`;
    const task = new Promise<void>((resolve) => {
      img.onload = () => {
        if (img.naturalWidth === 0) {
          this.vfxSprites.delete(key);
        }
        this.vfxLoads.delete(key);
        resolve();
      };
      img.onerror = () => {
        if (!retried) {
          retried = true;
          img.src = `${url}?retry=${Date.now()}`;
          return;
        }
        console.warn(`[vfx] failed to load ${url}`);
        this.vfxSprites.delete(key);
        this.vfxLoads.delete(key);
        resolve();
      };
    });
    this.vfxLoads.set(key, task);
    img.src = url;
    return img;
  }

  private loadVfxSprite(key: VfxSpriteKey): Promise<void> {
    this.ensureVfxSprite(key);
    return this.vfxLoads.get(key) ?? Promise.resolve();
  }

  public async preloadForBattle(spellIds: readonly SpellId[], bossId: BossId | null): Promise<void> {
    const keys = new Set<VfxSpriteKey>();
    for (const spellId of spellIds) {
      for (const key of SPELL_VFX_KEYS[spellId] ?? []) keys.add(key);
    }
    if (bossId) {
      for (const key of BOSS_VFX_KEYS[bossId]) keys.add(key);
    }
    await Promise.all([...keys].map((key) => this.loadVfxSprite(key)));
  }

  /** Pure read-only cache lookup so render() never initiates network fetches. */
  public getVfxSprite(key: VfxSpriteKey): HTMLImageElement | null {
    const img = this.vfxSprites.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  /** Pre-baked 64x64 soft radial glow sprite (replaces expensive shadowBlur) */
  private getGlowSprite(color: string): HTMLCanvasElement {
    const cached = this.glowCache.get(color);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext('2d');
    if (gctx) {
      const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, color);
      grad.addColorStop(0.68, withHexAlpha(color, '55'));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);
    }
    this.glowCache.set(color, c);
    return c;
  }

  private drawGlow(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    radius: number,
    alpha: number
  ): void {
    if (alpha <= 0.01 || radius <= 0.5) return;
    const sprite = this.getGlowSprite(color);
    const prevAlpha = ctx.globalAlpha;
    const prevComp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalCompositeOperation = prevComp;
    ctx.globalAlpha = prevAlpha;
  }

  private ensureThemeAmbient(theme: TerrainTheme, worldW: number, worldH: number): void {
    const dimKey = `${theme}_${worldW}x${worldH}`;
    if (this.activeThemeKey === dimKey) return;
    this.activeThemeKey = dimKey;
    this.ambientParticles = [];
    this.windRibbons = [];
    this.voidRifts = [];

    if (theme === 'boss_frost') {
      // 72 snowflakes + frost crystal sparkles
      for (let i = 0; i < 72; i++) {
        const isGlint = i >= 64;
        const layer: 0 | 1 = i % 3 === 0 ? 1 : 0;
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: isGlint ? (Math.random() - 0.5) * 6 : -22 - Math.random() * (layer ? 34 : 18),
          vy: isGlint ? -3 + Math.random() * 6 : 24 + Math.random() * (layer ? 38 : 22),
          size: isGlint ? 3.8 + Math.random() * 2.4 : (layer ? 3.2 : 1.7) + Math.random() * 2.2,
          alpha: isGlint ? 0.55 : layer ? 0.68 : 0.42,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.4,
          variant: isGlint ? 2 : i % 4 === 0 ? 1 : 0, // 0=soft dot, 1=crystal, 2=glint star
          layer,
        });
      }
      // 3 gentle sweeping cold wind ribbons
      for (let i = 0; i < 3; i++) {
        this.windRibbons.push({
          x: Math.random() * worldW,
          y: worldH * 0.15 + i * (worldH * 0.32) + (Math.random() - 0.5) * 60,
          len: 170 + Math.random() * 110,
          amp: 12 + Math.random() * 10,
          speed: 105 + Math.random() * 55,
          alpha: 0.14 + Math.random() * 0.08,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (theme === 'boss_void') {
      // 56 drifting astral violet/cyan dust motes
      for (let i = 0; i < 56; i++) {
        const layer: 0 | 1 = i % 3 === 0 ? 1 : 0;
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: (Math.random() - 0.5) * 14,
          vy: -8 - Math.random() * (layer ? 18 : 11),
          size: (layer ? 2.8 : 1.6) + Math.random() * 2.4,
          alpha: layer ? 0.55 : 0.34,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.9,
          variant: i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1, // 0=violet, 1=lavender, 2=cyan glint
          layer,
        });
      }
      // 3 peripheral spatial micro-rift arcs
      for (let i = 0; i < 3; i++) {
        this.voidRifts.push(this.createVoidRift(1.2 + i * 1.9, worldW, worldH));
      }
    } else if (theme === 'boss_obsidian') {
      // 64 slowly rising hot magma embers & dark ash specks
      for (let i = 0; i < 64; i++) {
        const isAsh = i % 5 === 0;
        const layer: 0 | 1 = i % 3 === 0 ? 1 : 0;
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: (Math.random() - 0.5) * 16,
          vy: isAsh ? -14 - Math.random() * 14 : -22 - Math.random() * (layer ? 34 : 22),
          size: isAsh ? 2.1 + Math.random() * 1.6 : (layer ? 2.6 : 1.5) + Math.random() * 2.1,
          alpha: isAsh ? 0.35 : layer ? 0.78 : 0.48,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 2.2,
          variant: isAsh ? 2 : i % 3 === 0 ? 1 : 0, // 0=orange ember, 1=gold-hot ember, 2=ash
          layer,
        });
      }
    } else if (theme === 'autumn') {
      // 28 gentle tumbling autumn leaves
      for (let i = 0; i < 28; i++) {
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: 18 + Math.random() * 20,
          vy: 12 + Math.random() * 16,
          size: 4.2 + Math.random() * 2.6,
          alpha: 0.62 + Math.random() * 0.2,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 2.4,
          variant: i % 3, // russet / amber / gold
          layer: i % 2 === 0 ? 1 : 0,
        });
      }
    } else if (theme === 'highland') {
      // 24 crisp mountain breeze motes + 2 faint wind wisps
      for (let i = 0; i < 24; i++) {
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: 26 + Math.random() * 24,
          vy: -4 + Math.random() * 12,
          size: 1.8 + Math.random() * 1.8,
          alpha: 0.34 + Math.random() * 0.2,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vrot: 0,
          variant: i % 2,
          layer: i % 3 === 0 ? 1 : 0,
        });
      }
      for (let i = 0; i < 2; i++) {
        this.windRibbons.push({
          x: Math.random() * worldW,
          y: worldH * 0.25 + i * (worldH * 0.44),
          len: 145 + Math.random() * 80,
          amp: 9 + Math.random() * 6,
          speed: 88 + Math.random() * 35,
          alpha: 0.1 + Math.random() * 0.05,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else {
      // meadow: 26 sunlit warm pollen / dandelion seeds
      for (let i = 0; i < 26; i++) {
        this.ambientParticles.push({
          x: Math.random() * worldW,
          y: Math.random() * worldH,
          vx: 10 + Math.random() * 14,
          vy: -4 + Math.random() * 10,
          size: 1.8 + Math.random() * 1.7,
          alpha: 0.38 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vrot: 0,
          variant: i % 2,
          layer: i % 3 === 0 ? 1 : 0,
        });
      }
    }
  }

  private createVoidRift(
    initialCooldown: number,
    worldW = WORLD_WIDTH,
    worldH = WORLD_HEIGHT
  ): VoidMicroRift {
    // Keep micro-rifts near outer edges/corners so central gameplay stays clean
    const side = Math.floor(Math.random() * 4);
    let x = 80;
    let y = 80;
    if (side === 0) {
      x = 50 + Math.random() * (worldW - 100);
      y = 35 + Math.random() * 85;
    } else if (side === 1) {
      x = 50 + Math.random() * (worldW - 100);
      y = worldH - 35 - Math.random() * 85;
    } else if (side === 2) {
      x = 35 + Math.random() * 110;
      y = 90 + Math.random() * (worldH - 180);
    } else {
      x = worldW - 35 - Math.random() * 110;
      y = 90 + Math.random() * (worldH - 180);
    }
    return {
      x,
      y,
      angle: Math.random() * Math.PI * 2,
      length: 34 + Math.random() * 38,
      timer: 0,
      duration: 0.75 + Math.random() * 0.55,
      cooldown: initialCooldown,
      seed: Math.random() * 100,
    };
  }

  public updateAmbient(
    theme: TerrainTheme,
    dt: number,
    paused: boolean,
    worldW = WORLD_WIDTH,
    worldH = WORLD_HEIGHT
  ): void {
    this.ensureThemeAmbient(theme, worldW, worldH);
    const stepDt = Math.min(dt, 0.05) * (paused ? 0.22 : 1);
    const margin = 28;

    for (const p of this.ambientParticles) {
      p.phase += stepDt * (theme === 'boss_obsidian' ? 2.4 : 1.7);
      p.rot += p.vrot * stepDt;

      const sway =
        theme === 'boss_obsidian'
          ? Math.sin(p.phase) * 16
          : theme === 'boss_frost'
            ? Math.sin(p.phase) * 14
            : theme === 'autumn'
              ? Math.sin(p.phase) * 18
              : Math.sin(p.phase) * 10;

      p.x += (p.vx + sway) * stepDt;
      p.y += p.vy * stepDt;

      if (p.x < -margin) p.x = worldW + margin;
      else if (p.x > worldW + margin) p.x = -margin;

      if (p.y < -margin) {
        p.y = worldH + margin;
        p.x = Math.random() * worldW;
      } else if (p.y > worldH + margin) {
        p.y = -margin;
        p.x = Math.random() * worldW;
      }
    }

    for (const r of this.windRibbons) {
      r.phase += stepDt * 2.1;
      if (theme === 'boss_frost') {
        r.x -= r.speed * stepDt;
        r.y += r.speed * 0.22 * stepDt;
        if (r.x < -r.len - 40 || r.y > worldH + 60) {
          r.x = worldW + 60 + Math.random() * 120;
          r.y = 40 + Math.random() * (worldH * 0.75);
        }
      } else {
        r.x += r.speed * stepDt;
        if (r.x > worldW + r.len + 40) {
          r.x = -r.len - 40;
          r.y = 80 + Math.random() * (worldH - 160);
        }
      }
    }

    for (let i = 0; i < this.voidRifts.length; i++) {
      const vr = this.voidRifts[i];
      if (vr.cooldown > 0) {
        vr.cooldown -= stepDt;
      } else {
        vr.timer += stepDt;
        if (vr.timer >= vr.duration) {
          this.voidRifts[i] = this.createVoidRift(1.8 + Math.random() * 2.8, worldW, worldH);
        }
      }
    }
  }

  /** Subtle backdrop theme aura (edge glow, cold wind ribbons, peripheral void micro-rifts) */
  public drawAmbientBack(
    ctx: CanvasRenderingContext2D,
    theme: TerrainTheme,
    animTime: number,
    worldW = WORLD_WIDTH,
    worldH = WORLD_HEIGHT
  ): void {
    if (theme === 'boss_obsidian') {
      const pulse = 0.75 + Math.sin(animTime * 2.1) * 0.25;
      ctx.save();
      const bottomGlow = ctx.createLinearGradient(0, worldH * 0.62, 0, worldH);
      bottomGlow.addColorStop(0, 'rgba(255, 76, 20, 0)');
      bottomGlow.addColorStop(1, `rgba(255, 86, 24, ${(0.14 * pulse).toFixed(3)})`);
      ctx.fillStyle = bottomGlow;
      ctx.fillRect(0, worldH * 0.62, worldW, worldH * 0.38);

      const cornerGlow = ctx.createRadialGradient(
        worldW * 0.92,
        worldH * 0.5,
        20,
        worldW * 0.92,
        worldH * 0.5,
        380
      );
      cornerGlow.addColorStop(0, `rgba(255, 110, 32, ${(0.12 * pulse).toFixed(3)})`);
      cornerGlow.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = cornerGlow;
      ctx.fillRect(worldW * 0.5, 0, worldW * 0.5, worldH);
      ctx.restore();
    } else if (theme === 'boss_void') {
      const pulse = 0.78 + Math.sin(animTime * 1.9) * 0.22;
      ctx.save();
      const edgeMist = ctx.createRadialGradient(
        worldW * 0.5,
        worldH * 0.5,
        worldW * 0.28,
        worldW * 0.5,
        worldH * 0.5,
        worldW * 0.64
      );
      edgeMist.addColorStop(0, 'rgba(130, 56, 235, 0)');
      edgeMist.addColorStop(1, `rgba(116, 44, 214, ${(0.16 * pulse).toFixed(3)})`);
      ctx.fillStyle = edgeMist;
      ctx.fillRect(0, 0, worldW, worldH);

      // Subtle peripheral spatial rift micro-arcs
      for (const vr of this.voidRifts) {
        if (vr.cooldown > 0) continue;
        const p = vr.timer / vr.duration;
        const fade = Math.sin(p * Math.PI);
        if (fade <= 0.02) continue;

        const dx = Math.cos(vr.angle) * vr.length;
        const dy = Math.sin(vr.angle) * vr.length;
        const nx = -Math.sin(vr.angle);
        const ny = Math.cos(vr.angle);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const segs = 4;
        const pts: Vec2[] = [];
        for (let k = 0; k <= segs; k++) {
          const t = k / segs;
          const jitter =
            k === 0 || k === segs
              ? 0
              : Math.sin(vr.seed + k * 4.3 + animTime * 16) * 7.5;
          pts.push({
            x: vr.x + dx * (t - 0.5) + nx * jitter,
            y: vr.y + dy * (t - 0.5) + ny * jitter,
          });
        }

        ctx.strokeStyle = `rgba(196, 114, 255, ${(0.42 * fade).toFixed(3)})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();

        ctx.strokeStyle = `rgba(246, 232, 255, ${(0.75 * fade).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (theme === 'boss_frost' || theme === 'highland') {
      if (this.windRibbons.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      for (const r of this.windRibbons) {
        const yOff = Math.sin(r.phase) * r.amp;
        const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.len, r.y + yOff);
        const rgb = theme === 'boss_frost' ? '228, 248, 255' : '242, 255, 244';
        grad.addColorStop(0, `rgba(${rgb}, 0)`);
        grad.addColorStop(0.5, `rgba(${rgb}, ${r.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.strokeStyle = grad;
        ctx.lineWidth = theme === 'boss_frost' ? 2.4 : 1.8;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.quadraticCurveTo(
          r.x + r.len * 0.5,
          r.y - r.amp + yOff * 0.5,
          r.x + r.len,
          r.y + yOff
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Foreground lightweight ambient particles (drawn below float_text) */
  public drawAmbientFront(
    ctx: CanvasRenderingContext2D,
    theme: TerrainTheme,
    animTime: number,
    _worldW = WORLD_WIDTH,
    worldH = WORLD_HEIGHT
  ): void {
    if (this.ambientParticles.length === 0) return;
    ctx.save();

    if (theme === 'boss_frost') {
      for (const p of this.ambientParticles) {
        if (p.variant === 2) {
          // Twinkling ice crystal glint
          const tw = Math.max(0, Math.sin(animTime * 3.1 + p.phase));
          const a = p.alpha * tw * tw;
          if (a < 0.05) continue;
          ctx.globalAlpha = a;
          ctx.fillStyle = '#e8fbff';
          drawFourPointStar(ctx, p.x, p.y, p.size * (0.7 + tw * 0.5));
          ctx.fill();
        } else if (p.variant === 1) {
          ctx.globalAlpha = p.alpha * 0.9;
          ctx.strokeStyle = '#e8f9ff';
          ctx.fillStyle = '#ffffff';
          ctx.lineWidth = 1.15;
          drawSnowCrystal(ctx, p.x, p.y, p.size, p.rot);
        } else {
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = '#f2fbff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme === 'boss_void') {
      for (const p of this.ambientParticles) {
        const tw = 0.55 + 0.45 * Math.sin(animTime * 2.6 + p.phase);
        const a = p.alpha * tw;
        const col = p.variant === 2 ? '#88e8ff' : p.variant === 1 ? '#dfb3ff' : '#b26bff';
        if (p.layer === 1) {
          this.drawGlow(ctx, col, p.x, p.y, p.size * 3.2, a * 0.48);
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = col;
        if (p.variant === 2) {
          drawFourPointStar(ctx, p.x, p.y, p.size * 1.15);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme === 'boss_obsidian') {
      for (const p of this.ambientParticles) {
        if (p.variant === 2) {
          // Dark volcanic ash fleck
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = '#2b201c';
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
          ctx.restore();
        } else {
          const flicker = 0.65 + 0.35 * Math.sin(animTime * 6.5 + p.phase);
          // Fade softly as embers rise high
          const heightFade = Math.min(1, Math.max(0.2, p.y / (worldH * 0.85)));
          const a = p.alpha * flicker * heightFade;
          const glowCol = p.variant === 1 ? '#ffd052' : '#ff6a26';
          if (p.layer === 1) {
            this.drawGlow(ctx, glowCol, p.x, p.y, p.size * 3.6, a * 0.52);
          }
          ctx.globalAlpha = a;
          ctx.fillStyle = p.variant === 1 ? '#fff2a6' : '#ff8c38';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme === 'autumn') {
      const leafColors = ['#e66e2c', '#f2a738', '#cf482d'];
      for (const p of this.ambientParticles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + Math.sin(p.phase) * 0.35);
        ctx.fillStyle = leafColors[p.variant % leafColors.length];
        ctx.strokeStyle = 'rgba(58, 30, 14, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (theme === 'highland') {
      for (const p of this.ambientParticles) {
        const tw = 0.6 + 0.4 * Math.sin(animTime * 2.2 + p.phase);
        ctx.globalAlpha = p.alpha * tw;
        ctx.fillStyle = p.variant === 0 ? '#f0fff4' : '#c2f0cb';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // meadow pollen
      for (const p of this.ambientParticles) {
        const tw = 0.65 + 0.35 * Math.sin(animTime * 2.4 + p.phase);
        ctx.globalAlpha = p.alpha * tw;
        ctx.fillStyle = p.variant === 0 ? '#fff9cc' : '#e8ffba';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /** Ground-plane VFX layer (decals + perspective shockwave ripples under buildings/soldiers) */
  public drawGroundVfx(ctx: CanvasRenderingContext2D, vfx: VfxSystem, animTime = 0): void {
    for (const d of vfx.decals) {
      this.drawDecal(ctx, d, animTime);
    }
    for (const it of vfx.items) {
      if (it.layer !== 'ground') continue;
      this.drawSingleItem(ctx, it, animTime);
    }
  }

  private drawDecal(ctx: CanvasRenderingContext2D, d: VfxDecal, animTime: number): void {
    const t = Math.max(0, Math.min(1, d.life / d.maxLife));
    const prog = 1 - t;

    ctx.save();
    ctx.translate(d.x, d.y);

    if (d.kind === 'scorch') {
      const fade = Math.min(1, t * 2.2);
      const pop = 0.72 + Math.min(1, prog * 18) * 0.28;
      const craterImg = this.getVfxSprite('crater_scorch');
      if (craterImg) {
        const w = d.radius * 2.15 * pop;
        const h = w * (craterImg.naturalHeight / Math.max(1, craterImg.naturalWidth));
        ctx.save();
        ctx.globalAlpha = fade * 0.94;
        ctx.drawImage(craterImg, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();

        // Subtle cooling magma breath over the hand-drawn crater cracks
        const emberFade = Math.max(0, Math.min(1, (t - 0.3) / 0.7));
        if (emberFade > 0.03) {
          const pulse = 0.72 + Math.sin(animTime * 5.2 + d.seed) * 0.28;
          this.drawGlow(ctx, d.color, 0, 0, d.radius * 0.72 * pop, emberFade * 0.36 * pulse);
        }
      } else {
        ctx.save();
        ctx.scale(1, 0.58);
        const grad = ctx.createRadialGradient(0, 0, d.radius * 0.12, 0, 0, d.radius);
        grad.addColorStop(0, `rgba(24, 15, 12, ${(0.62 * fade).toFixed(3)})`);
        grad.addColorStop(0.62, `rgba(42, 24, 18, ${(0.36 * fade).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(24, 15, 12, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (d.kind === 'frost_patch') {
      const fade = Math.min(1, t * 2.4);
      ctx.save();
      ctx.scale(1, 0.6);

      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, d.radius);
      grad.addColorStop(0, `rgba(186, 245, 255, ${(0.36 * fade).toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(116, 224, 255, ${(0.22 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(116, 224, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Radiating frost crystal cracks
      ctx.strokeStyle = '#e8fbff';
      ctx.globalAlpha = fade * 0.58;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        const a = d.seed + (k * Math.PI) / 3;
        const len = d.radius * 0.76;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();
    } else if (d.kind === 'void_portal') {
      const openScale = Math.min(1, prog * 6.5) * Math.min(1, t * 3.5);
      const r = d.radius * openScale;
      if (r > 2) {
        const portalImg = this.getVfxSprite('rune_void_portal');
        this.drawGlow(ctx, d.color, 0, 0, r * 1.15, openScale * 0.42);
        ctx.save();
        ctx.scale(1, 0.56);
        ctx.rotate(-animTime * 2.1 + d.seed);
        if (portalImg) {
          ctx.globalAlpha = Math.min(1, openScale * 1.05);
          ctx.drawImage(portalImg, -r, -r, r * 2, r * 2);
        } else {
          const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
          grad.addColorStop(0, 'rgba(24, 6, 46, 0.92)');
          grad.addColorStop(0.55, withHexAlpha(d.color, '99'));
          grad.addColorStop(1, 'rgba(130, 48, 220, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (d.kind === 'necro_circle') {
      const fade = Math.min(1, prog * 5.5) * Math.min(1, t * 2.1);
      const necroImg = this.getVfxSprite('rune_necro_circle');
      ctx.save();
      ctx.scale(1, 0.6);
      ctx.rotate(animTime * 0.45 + d.seed);

      if (necroImg) {
        const r = d.radius * (0.86 + Math.min(1, prog * 4) * 0.14);
        ctx.globalAlpha = fade * 0.92;
        ctx.drawImage(necroImg, -r, -r, r * 2, r * 2);

        // Soft luminous additive bloom pass so runes glow richly over grass or dark stone
        const prevComp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fade * (0.3 + Math.sin(animTime * 6 + d.seed) * 0.12);
        ctx.drawImage(necroImg, -r * 1.03, -r * 1.03, r * 2.06, r * 2.06);
        ctx.globalCompositeOperation = prevComp;
      } else {
        ctx.strokeStyle = '#c894ff';
        ctx.globalAlpha = fade * 0.72;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.92, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (d.kind === 'holy_heal_circle') {
      const fade = Math.min(1, prog * 5.5) * Math.min(1, t * 2.0);
      const pop = 0.72 + Math.min(1, prog * 8) * 0.28;
      const healImg = this.getVfxSprite('rune_holy_heal');
      ctx.save();
      ctx.scale(1, 0.62);
      ctx.rotate(animTime * 0.34 + d.seed);

      if (healImg) {
        const r = d.radius * pop;
        ctx.globalAlpha = fade * 0.92;
        ctx.drawImage(healImg, -r, -r, r * 2, r * 2);

        // Luminous sacred additive bloom shimmer
        const prevComp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fade * (0.28 + Math.sin(animTime * 5.5 + d.seed) * 0.1);
        ctx.drawImage(healImg, -r * 1.03, -r * 1.03, r * 2.06, r * 2.06);
        ctx.globalCompositeOperation = prevComp;
      } else {
        ctx.strokeStyle = '#6bffa6';
        ctx.globalAlpha = fade * 0.75;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * pop, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (d.kind === 'shadow_scorch') {
      const fade = Math.min(1, t * 2.2);
      ctx.save();
      ctx.scale(1, 0.58);
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, d.radius);
      grad.addColorStop(0, `rgba(54, 14, 92, ${(0.52 * fade).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(150, 56, 224, ${(0.22 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(150, 56, 224, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /** P2: Flowing multi-ribbon Tailwind wind streams along road curve */
  public drawTailwindRoad(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    edge: EdgeState,
    b: Vec2,
    animTime: number
  ): void {
    const c = { x: edge.cx, y: edge.cy };
    ctx.save();

    // Soft mint-cyan wind lane glow
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    ctx.strokeStyle = 'rgba(77, 227, 193, 0.24)';
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 3 flowing animated wind ribbons gliding along the Bézier curve
    const segs = 16;
    for (let lane = -1; lane <= 1; lane++) {
      const flowShift = (animTime * (1.35 + Math.abs(lane) * 0.2) + (lane + 1) * 0.33) % 1;
      const startU = Math.max(0.03, flowShift - 0.36);
      const endU = Math.min(0.97, flowShift);
      if (endU <= startU + 0.04) continue;

      ctx.beginPath();
      let first = true;
      for (let i = 0; i <= segs; i++) {
        const u = startU + ((endU - startU) * i) / segs;
        const p = sampleQuadCurve(a, c, b, u);
        const pNext = sampleQuadCurve(a, c, b, Math.min(1, u + 0.02));
        const dx = pNext.x - p.x;
        const dy = pNext.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const lateral = lane * 7.5 + Math.sin(u * 14 - animTime * 9 + lane) * 2.6;
        const wx = p.x + nx * lateral;
        const wy = p.y + ny * lateral;
        if (first) {
          ctx.moveTo(wx, wy);
          first = false;
        } else {
          ctx.lineTo(wx, wy);
        }
      }
      ctx.strokeStyle = lane === 0 ? '#d2fff5' : '#7efae0';
      ctx.globalAlpha = lane === 0 ? 0.85 : 0.62;
      ctx.lineWidth = lane === 0 ? 3.0 : 2.1;
      ctx.stroke();
    }

    // Hand-drawn tailwind_gust wind-curl & leaf sprites gliding smoothly along the Bézier curve
    const gustImg = this.getVfxSprite('tailwind_gust');
    const gustCount = Math.max(2, Math.min(4, Math.round(edge.length / 110)));
    for (let k = 0; k < gustCount; k++) {
      const u = ((animTime * 0.72 + k / gustCount) % 0.88) + 0.06;
      const p = sampleQuadCurve(a, c, b, u);
      const p2 = sampleQuadCurve(a, c, b, Math.min(1, u + 0.03));
      const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
      const env = Math.sin(((u - 0.06) / 0.88) * Math.PI);
      const waveOff = Math.sin(animTime * 6 + k * 2.1) * 5.5;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);

      ctx.save();
      ctx.translate(p.x + nx * waveOff, p.y + ny * waveOff);
      ctx.rotate(ang);
      ctx.globalAlpha = env * 0.9;
      if (gustImg) {
        const w = 54 + (k % 2) * 10;
        const h = w * (gustImg.naturalHeight / Math.max(1, gustImg.naturalWidth));
        ctx.drawImage(gustImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.strokeStyle = '#e8fff9';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-10, -5);
        ctx.lineTo(5, 0);
        ctx.lineTo(-10, 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fluttering fresh green wind leaves drifting along the slipstream
    for (let lf = 0; lf < 4; lf++) {
      const u = ((animTime * 0.92 + lf * 0.25 + 0.12) % 0.9) + 0.05;
      const p = sampleQuadCurve(a, c, b, u);
      const p2 = sampleQuadCurve(a, c, b, Math.min(1, u + 0.02));
      const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
      const side = (lf % 2 === 0 ? 1 : -1) * (10 + Math.sin(animTime * 5 + lf) * 5);
      ctx.save();
      ctx.translate(p.x - Math.sin(ang) * side, p.y + Math.cos(ang) * side);
      ctx.rotate(ang + Math.sin(animTime * 9 + lf * 1.7) * 0.7);
      ctx.globalAlpha = Math.sin(u * Math.PI) * 0.85;
      ctx.fillStyle = lf % 2 === 0 ? '#5ce67b' : '#96ffb3';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.4, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** P2: Crystalline Blizzard frozen road with edge ice spikes & cold mist shimmer */
  public drawFrozenRoad(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    edge: EdgeState,
    b: Vec2,
    remaining: number,
    animTime: number
  ): void {
    const c = { x: edge.cx, y: edge.cy };
    ctx.save();

    // Frosted glacier sheet
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    ctx.strokeStyle = 'rgba(116, 224, 255, 0.44)';
    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(228, 251, 255, 0.52)';
    ctx.lineWidth = 14;
    ctx.stroke();

    // Hand-drawn ice crystal clusters lining both road banks + twinkling frost glints
    const iceImg = this.getVfxSprite('ice_cluster');
    const spikeCount = Math.max(4, Math.min(8, Math.round(edge.length / 44)));
    for (let i = 1; i < spikeCount; i++) {
      const u = i / spikeCount;
      const p = sampleQuadCurve(a, c, b, u);
      const p2 = sampleQuadCurve(a, c, b, Math.min(1, u + 0.02));
      const dx = p2.x - p.x;
      const dy = p2.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const side = i % 2 === 0 ? 1 : -1;
      const sx = p.x + nx * side * 14;
      const sy = p.y + ny * side * 14;

      ctx.save();
      ctx.translate(sx, sy);
      if (iceImg) {
        const h = 24 + (i % 3) * 4;
        const w = h * (iceImg.naturalWidth / Math.max(1, iceImg.naturalHeight));
        if (side < 0) ctx.scale(-1, 1);
        ctx.rotate(side * 0.14);
        ctx.drawImage(iceImg, -w * 0.5, -h * 0.85, w, h);
      } else {
        ctx.fillStyle = '#c4f4ff';
        ctx.strokeStyle = '#3b8db8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4, 2);
        ctx.lineTo(0, -11);
        ctx.lineTo(4.5, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Occasional sparkling frost glint along road centerline
      const glint = Math.sin(animTime * 4.2 + i * 2.1);
      if (glint > 0.35) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = (glint - 0.35) * 1.4;
        drawFourPointStar(ctx, p.x, p.y, 4.5);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Crisp countdown label
    const mid = sampleQuadCurve(a, c, b, 0.5);
    const iceLabelIcon = sprites.getByPath('vfx/ice_cluster') ?? this.getVfxSprite('ice_cluster');
    drawCenteredIconText(
      ctx,
      mid.x,
      mid.y - 16,
      `冰封 ${Math.ceil(remaining)}s`,
      [iceLabelIcon],
      {
        font: '900 11.5px system-ui, sans-serif',
        fillStyle: '#d4f7ff',
        strokeStyle: INK,
        lineWidth: 3.2,
        iconSize: 14,
        gap: 3,
      }
    );
    ctx.restore();
  }

  /** Hand-drawn thorny briar vine road barricade with elastic sprout-in & HP bar */
  public drawThornsBarricade(
    ctx: CanvasRenderingContext2D,
    pos: Vec2,
    roadAngle: number,
    hp: number,
    maxHp: number,
    remaining: number,
    maxDuration: number,
    animTime: number
  ): void {
    const age = Math.max(0, maxDuration - remaining);
    // Elastic sprout-in over first 0.22s
    const sprout =
      age < 0.22
        ? 0.2 + 0.8 * (1 - Math.pow(1 - age / 0.22, 2.4)) + Math.sin((age / 0.22) * Math.PI) * 0.14
        : 1.0;
    const sway = Math.sin(animTime * 3.4 + pos.x * 0.05) * 0.03;
    const thornsImg = this.getVfxSprite('thorns_barricade');

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(roadAngle + Math.PI / 2 + sway);
    ctx.scale(sprout, sprout);

    // Grounded contact shadow
    ctx.fillStyle = 'rgba(24, 38, 14, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 27, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (thornsImg) {
      const drawW = 62;
      const drawH = drawW * (thornsImg.naturalHeight / Math.max(1, thornsImg.naturalWidth));
      ctx.drawImage(thornsImg, -drawW * 0.5, -drawH * 0.56, drawW, drawH);
    } else {
      for (const ox of [-14, -5, 5, 14]) {
        ctx.fillStyle = ox % 2 === 0 ? '#3f9938' : '#58bd4a';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ox, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Compact HP bar above barricade
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.save();
    ctx.fillStyle = 'rgba(24, 16, 12, 0.84)';
    ctx.fillRect(pos.x - 19, pos.y - 26, 38, 5);
    ctx.fillStyle = '#6be65c';
    ctx.fillRect(pos.x - 18, pos.y - 25, 36 * ratio, 3);
    ctx.restore();
  }

  /** Hand-drawn ice crystal clusters encasing a frozen building (replaces crude polygon) */
  public drawFrozenBuildingShell(
    ctx: CanvasRenderingContext2D,
    radius: number,
    frozenTimer: number,
    animTime: number
  ): void {
    const meltFade = Math.min(1, frozenTimer * 1.8);
    const iceImg = this.getVfxSprite('ice_cluster');
    ctx.save();

    // Cold frost mist aura at castle base
    this.drawGlow(ctx, '#66e3ff', 0, -4, radius * 1.45, 0.34 * meltFade);

    if (iceImg) {
      const aspect = iceImg.naturalWidth / Math.max(1, iceImg.naturalHeight);
      ctx.globalAlpha = 0.86 * meltFade;

      // Left & right flanking crystal clusters hugging the castle walls
      for (const side of [-1, 1]) {
        const fh = radius * 1.38;
        const fw = fh * aspect;
        ctx.save();
        ctx.translate(side * radius * 0.56, 18);
        if (side < 0) ctx.scale(-1, 1);
        ctx.rotate(0.2);
        ctx.drawImage(iceImg, -fw * 0.5, -fh * 0.88, fw, fh);
        ctx.restore();
      }

      // Central tall translucent glacier cluster over the castle facade
      const ch = radius * 1.62;
      const cw = ch * aspect;
      ctx.globalAlpha = 0.72 * meltFade;
      ctx.drawImage(iceImg, -cw * 0.5, 22 - ch * 0.88, cw, ch);

      // Periodic crisp specular ice sparkle
      const tw = Math.sin(animTime * 4.5);
      if (tw > 0.1) {
        ctx.globalAlpha = tw * meltFade;
        ctx.fillStyle = '#ffffff';
        drawFourPointStar(ctx, -6, -radius * 0.55, 5.5);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(116, 224, 255, 0.38)';
      ctx.strokeStyle = '#c8f5ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-34, 22);
      ctx.lineTo(-26, -34);
      ctx.lineTo(0, -52);
      ctx.lineTo(28, -32);
      ctx.lineTo(34, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** P2 + Path B: Ornate spinning hand-drawn Void Rift charging portal */
  public drawVoidRift(
    ctx: CanvasRenderingContext2D,
    rift: VoidRiftState,
    animTime: number
  ): void {
    const prog = Math.max(0, Math.min(1, 1 - rift.chargeRemaining / Math.max(0.1, rift.maxCharge)));
    const pulse = 1 + Math.sin(animTime * (6 + prog * 9)) * 0.08;
    const portalImg = this.getVfxSprite('rune_void_portal');

    ctx.save();
    ctx.translate(rift.x, rift.y);

    // Soft additive violet bloom
    this.drawGlow(ctx, '#b84dff', 0, 0, 44 * pulse, 0.44 + prog * 0.28);

    if (portalImg) {
      const r = (28 + prog * 6) * pulse;
      ctx.save();
      ctx.rotate(-animTime * (1.5 + prog * 3.8));
      ctx.drawImage(portalImg, -r, -r, r * 2, r * 2);
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, 34 * pulse);
      grad.addColorStop(0, 'rgba(18, 4, 34, 0.98)');
      grad.addColorStop(0.5, 'rgba(142, 48, 240, 0.78)');
      grad.addColorStop(1, 'rgba(148, 64, 245, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 34 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inward-pulling void dust motes
    for (let m = 0; m < 6; m++) {
      const cyc = (animTime * 0.95 + m * 0.166) % 1;
      const ang = m * 1.15 + animTime * 2.4;
      const dist = (1 - cyc) * 36 + 6;
      ctx.fillStyle = m % 2 === 0 ? '#f7d6ff' : '#ffd26b';
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.92;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Charge progress ring
    ctx.strokeStyle = 'rgba(255, 112, 200, 0.28)';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ff70c8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 29, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
    ctx.stroke();

    const voidGateIcon = sprites.getByPath('vfx/void_rift_gate') ?? this.getVfxSprite('void_rift_gate');
    drawCenteredIconText(
      ctx,
      0,
      -36,
      `裂隙 ${rift.chargeRemaining.toFixed(1)}s (${rift.spawnCount}兵)`,
      [voidGateIcon],
      {
        font: '900 12px system-ui, sans-serif',
        fillStyle: '#f2ccff',
        strokeStyle: INK,
        lineWidth: 3.5,
        iconSize: 15,
        gap: 4,
      }
    );
    ctx.restore();
  }

  /** P2 + Path B: Luminous hand-drawn Elven Starfall Barrage magic circle */
  public drawStarfallArea(
    ctx: CanvasRenderingContext2D,
    a: ActiveAreaSpellState,
    animTime: number
  ): void {
    const pulse = 0.97 + Math.sin(animTime * 6.5) * 0.03;
    const fade = Math.min(1, a.remaining * 2.2) * Math.min(1, (a.maxDuration - a.remaining + 0.12) * 5);
    const r = a.radius * pulse;
    const runeImg = this.getVfxSprite('rune_starfall');

    ctx.save();
    ctx.translate(a.x, a.y);

    // Subtle emerald sanctuary floor glow
    const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    grad.addColorStop(0, `rgba(82, 245, 168, ${(0.07 * fade).toFixed(3)})`);
    grad.addColorStop(0.78, `rgba(82, 245, 168, ${(0.18 * fade).toFixed(3)})`);
    grad.addColorStop(1, `rgba(184, 255, 128, ${(0.28 * fade).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (runeImg) {
      ctx.save();
      ctx.rotate(animTime * 0.42);
      ctx.globalAlpha = 0.86 * fade;
      ctx.drawImage(runeImg, -r * 1.04, -r * 1.04, r * 2.08, r * 2.08);

      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.24 + Math.sin(animTime * 5.2) * 0.08) * fade;
      ctx.drawImage(runeImg, -r * 1.07, -r * 1.07, r * 2.14, r * 2.14);
      ctx.globalCompositeOperation = prevComp;
      ctx.restore();
    } else {
      ctx.save();
      ctx.rotate(animTime * 0.85);
      ctx.strokeStyle = '#6bffbc';
      ctx.globalAlpha = fade;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a0 = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + Math.PI * 0.22);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6 orbiting starlight perimeter glints
    ctx.save();
    ctx.rotate(-animTime * 0.65);
    ctx.globalAlpha = 0.92 * fade;
    ctx.fillStyle = '#fffbd1';
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 + Math.PI * 0.25;
      drawFourPointStar(ctx, Math.cos(ang) * r, Math.sin(ang) * r, 4.5);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  /** P2 + Path B: Hand-drawn Holy Shield crest + luminous translucent sanctuary dome */
  public drawHolyShieldDome(
    ctx: CanvasRenderingContext2D,
    radius: number,
    animTime: number
  ): void {
    const pulse = 0.94 + Math.sin(animTime * 5.8) * 0.06;
    const r = radius * 1.28 * pulse;
    const crestImg = this.getVfxSprite('holy_shield_crest');

    ctx.save();

    // Rotating perspective golden sanctuary base halo
    ctx.save();
    ctx.translate(0, 16);
    ctx.scale(1, 0.48);
    ctx.rotate(animTime * 0.9);
    ctx.strokeStyle = '#ffe566';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.6;
    for (let k = 0; k < 4; k++) {
      const a0 = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.32, a0, a0 + Math.PI * 0.34);
      ctx.stroke();
    }
    ctx.restore();

    ctx.translate(0, -12);

    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 252, 214, 0.30)');
    grad.addColorStop(0.68, 'rgba(255, 224, 102, 0.15)');
    grad.addColorStop(1, 'rgba(255, 214, 72, 0.44)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Sweeping diagonal light sheen clipped inside dome
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    const sweep = ((animTime * 0.85) % 1) * (r * 3.4) - r * 1.7;
    ctx.rotate(-0.55);
    const sheen = ctx.createLinearGradient(sweep - 14, 0, sweep + 14, 0);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 252, 224, 0.42)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(sweep - 14, -r * 1.4, 28, r * 2.8);
    ctx.restore();

    // Outer crisp rim + dual counter-rotating inner light arcs
    ctx.strokeStyle = '#ffe566';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fff9d6';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    const arcA = animTime * 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, arcA, arcA + Math.PI * 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, arcA + Math.PI, arcA + Math.PI * 1.38);
    ctx.stroke();

    // Floating hand-drawn Paladin angel-wing shield crest crowning the dome
    const crestBob = Math.sin(animTime * 4.2) * 2.4;
    const crestY = -r * 0.72 + crestBob;
    this.drawGlow(ctx, '#ffd84d', 0, crestY, 26, 0.46);
    if (crestImg) {
      const ch = 36;
      const cw = ch * (crestImg.naturalWidth / Math.max(1, crestImg.naturalHeight));
      ctx.globalAlpha = 0.96;
      ctx.drawImage(crestImg, -cw * 0.5, crestY - ch * 0.5, cw, ch);
    } else {
      ctx.fillStyle = '#ffe566';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, crestY - 11);
      ctx.lineTo(10, crestY - 6);
      ctx.lineTo(8, crestY + 5);
      ctx.lineTo(0, crestY + 12);
      ctx.lineTo(-8, crestY + 5);
      ctx.lineTo(-10, crestY - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** P2: Rich meteor/boss_meteor/blizzard/shadow_rain telegraph warnings & descending magma comet */
  public drawPendingSpells(
    ctx: CanvasRenderingContext2D,
    pendingSpells: ReadonlyArray<PendingSpellEffect>,
    edgeMap: ReadonlyMap<string, EdgeState>,
    nodeMap: ReadonlyMap<string, NodeState>,
    animTime: number
  ): void {
    for (const p of pendingSpells) {
      const progress = Math.max(0, Math.min(1, 1 - p.delay / Math.max(0.01, p.maxDelay)));
      ctx.save();
      ctx.translate(p.x, p.y);

      if (p.spellId === 'boss_blizzard') {
        ctx.restore();
        const edgeIds = p.targetEdgeIds ?? [];
        for (const eid of edgeIds) {
          const edge = edgeMap.get(eid);
          if (!edge) continue;
          const a = nodeMap.get(edge.from);
          const b = nodeMap.get(edge.to);
          if (!a || !b) continue;
          const c = { x: edge.cx, y: edge.cy };

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
          ctx.strokeStyle = `rgba(116, 226, 255, ${(0.28 + progress * 0.44).toFixed(3)})`;
          ctx.lineWidth = 28;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Swirling icy wind lines along target road
          ctx.strokeStyle = '#e8fbff';
          ctx.lineWidth = 3.2;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -animTime * 85;
          ctx.stroke();
          ctx.setLineDash([]);

          // Pulsing frost star markers along road
          for (let k = 1; k <= 3; k++) {
            const pt = sampleQuadCurve(a, c, b, k / 4);
            ctx.strokeStyle = '#ffffff';
            ctx.fillStyle = '#aef0ff';
            ctx.lineWidth = 1.4;
            drawSnowCrystal(ctx, pt.x, pt.y, 6 + progress * 5, animTime * 3 + k);
          }

          const mid = sampleQuadCurve(a, c, b, 0.5);
          const iceWarnIcon = sprites.getByPath('vfx/ice_cluster') ?? this.getVfxSprite('ice_cluster');
          drawCenteredIconText(
            ctx,
            mid.x,
            mid.y - 16,
            `暴风雪封道 ${p.delay.toFixed(1)}s`,
            [iceWarnIcon],
            {
              font: '900 13px system-ui, sans-serif',
              fillStyle: '#c8f6ff',
              strokeStyle: INK,
              lineWidth: 3.8,
              iconSize: 15,
              gap: 4,
            }
          );
          ctx.restore();
        }
        continue;
      }

      if (p.spellId === 'shadow_rain') {
        const pulse = 0.96 + Math.sin(animTime * 12) * 0.04;
        const r = p.radius * pulse;
        ctx.fillStyle = `rgba(110, 26, 185, ${(0.16 + progress * 0.2).toFixed(3)})`;
        ctx.strokeStyle = '#c46bff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotating inner dark-violet arcane rune segments
        ctx.save();
        ctx.rotate(-animTime * 1.8);
        ctx.strokeStyle = 'rgba(240, 170, 255, 0.72)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 6; k++) {
          const a0 = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, a0, a0 + Math.PI * 0.18);
          ctx.stroke();
        }
        ctx.restore();

        // Contracting magenta danger ring
        ctx.strokeStyle = '#ff5ca8';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, p.radius * (1 - progress * 0.88)), 0, Math.PI * 2);
        ctx.stroke();

        // 8 crosshair danger ticks
        ctx.strokeStyle = '#f0c2ff';
        ctx.lineWidth = 2;
        for (let k = 0; k < 8; k++) {
          const a = animTime * 1.4 + (k * Math.PI) / 4;
          const inner = k % 2 === 0 ? r - 11 : r - 6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
          ctx.stroke();
        }

        // Precursor descending dark-violet shadow arrows during final 0.45s
        if (p.delay <= 0.45) {
          const ft = 1 - p.delay / 0.45;
          ctx.save();
          ctx.lineCap = 'round';
          for (let k = 0; k < 4; k++) {
            const tx = Math.cos(k * 1.7 + p.id) * (p.radius * 0.52);
            const ty = Math.sin(k * 2.1 + p.id) * (p.radius * 0.36);
            const ax = tx - (1 - ft) * 56;
            const ay = ty - (1 - ft) * 145;
            ctx.strokeStyle = k % 2 === 0 ? '#d26bff' : '#ff5ca8';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(ax - 12, ay - 30);
            ctx.lineTo(ax, ay);
            ctx.stroke();
            ctx.fillStyle = '#ffe8fa';
            ctx.beginPath();
            ctx.arc(ax, ay, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        const shadowIcon = sprites.getByPath('affixes/shadow_mage');
        drawCenteredIconText(
          ctx,
          0,
          -p.radius - 10,
          `暗影箭雨 ${p.delay.toFixed(1)}s`,
          [shadowIcon],
          {
            font: '900 12.5px system-ui, sans-serif',
            fillStyle: '#f0c2ff',
            strokeStyle: INK,
            lineWidth: 3.5,
            iconSize: 15,
            gap: 4,
          }
        );
      } else if (p.spellId === 'boss_meteor') {
        const pulse = 0.92 + Math.sin(animTime * 14) * 0.08;
        const r = p.radius * pulse;

        // Scaling dark ground shadow directly at impact center
        const shadowScale = 0.25 + progress * 0.75;
        ctx.fillStyle = `rgba(20, 8, 6, ${(0.12 + progress * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 4, p.radius * 0.42 * shadowScale, p.radius * 0.24 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Deep molten warning field
        ctx.fillStyle = `rgba(255, 42, 22, ${(0.15 + progress * 0.22).toFixed(3)})`;
        ctx.strokeStyle = '#ff3d24';
        ctx.lineWidth = 3.8;
        ctx.setLineDash([12, 7]);
        ctx.lineDashOffset = -animTime * 42;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        // 4 targeting lock-on brackets
        ctx.strokeStyle = '#ffdf5e';
        ctx.lineWidth = 3;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
          ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6));
          ctx.stroke();
        }

        // Contracting impact ring
        ctx.strokeStyle = '#ffdf5e';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, p.radius * (1 - progress)), 0, Math.PI * 2);
        ctx.stroke();

        // Blazing magma comet boulder descending during final 0.85s
        if (p.delay <= 0.85) {
          const ft = 1 - p.delay / 0.85;
          const mx = (1 - ft) * 145;
          const my = -(1 - ft) * 265;
          this.drawCometMeteor(ctx, mx, my, -145, 265, 20, true, animTime);
        }

        const meteorWarnIcon = sprites.getByPath('vfx/meteor_rock') ?? this.getVfxSprite('meteor_rock');
        drawCenteredIconText(
          ctx,
          0,
          -p.radius - 12,
          `暴君陨石 ${p.delay.toFixed(1)}s`,
          [meteorWarnIcon],
          {
            font: '900 13.5px system-ui, sans-serif',
            fillStyle: '#ffbe70',
            strokeStyle: INK,
            lineWidth: 4,
            iconSize: 16,
            gap: 4,
          }
        );
      } else {
        // Player Meteor telegraph + shrinking impact shadow
        const shadowScale = 0.25 + progress * 0.75;
        ctx.fillStyle = `rgba(24, 12, 8, ${(0.14 + progress * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 4, p.radius * 0.38 * shadowScale, p.radius * 0.22 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 88, 36, ${(0.16 + progress * 0.16).toFixed(3)})`;
        ctx.strokeStyle = '#ff6229';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#ffe57a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(6, p.radius * (1 - progress * 0.88)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Blazing falling meteor: hand-drawn meteor_rock.webp + dynamic flame bloom & smoke trail */
  private drawCometMeteor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    isBoss: boolean,
    animTime: number
  ): void {
    const spd = Math.hypot(vx, vy) || 1;
    const dx = -vx / spd; // tail direction (opposite velocity)
    const dy = -vy / spd;
    const nx = -dy;
    const ny = dx;
    const tailLen = radius * (isBoss ? 5.2 : 4.4);
    const meteorImg = this.getVfxSprite('meteor_rock');

    ctx.save();
    // Trailing dark smoke puffs behind flight path
    for (let s = 1; s <= 3; s++) {
      const dist = tailLen * (0.42 + s * 0.22);
      const wobble = Math.sin(animTime * 22 + s * 2.1) * 5;
      ctx.fillStyle = 'rgba(46, 32, 28, 0.42)';
      ctx.beginPath();
      ctx.arc(
        x + dx * dist + nx * wobble,
        y + dy * dist + ny * wobble,
        radius * (0.42 + s * 0.16),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Soft additive fire bloom
    this.drawGlow(ctx, isBoss ? '#ff461f' : '#ff8426', x, y, radius * 2.5, 0.62);

    if (meteorImg) {
      const velAng = Math.atan2(vy, vx);
      // meteor_rock.webp nose points down-left (+135 deg = 3π/4)
      const rot = velAng - (Math.PI * 3) / 4 + Math.sin(animTime * 28) * 0.04;
      const pulse = 1 + Math.sin(animTime * 24) * 0.045;
      const drawSize = radius * (isBoss ? 4.3 : 3.9) * pulse;
      const aspect = meteorImg.naturalWidth / Math.max(1, meteorImg.naturalHeight);
      const drawW = drawSize * aspect;
      const drawH = drawSize;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      // Offset so the boulder head sits dead-center at (x, y) while flames trail behind
      ctx.drawImage(meteorImg, -drawW * 0.36, -drawH * 0.64, drawW, drawH);
      ctx.restore();
      ctx.restore();
      return;
    }

    // Procedural fallback before texture loads
    const outerGrad = ctx.createLinearGradient(x, y, x + dx * tailLen, y + dy * tailLen);
    outerGrad.addColorStop(0, isBoss ? 'rgba(255, 70, 24, 0.92)' : 'rgba(255, 118, 34, 0.9)');
    outerGrad.addColorStop(0.55, 'rgba(255, 178, 52, 0.55)');
    outerGrad.addColorStop(1, 'rgba(255, 100, 24, 0)');
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(x + nx * radius * 0.95, y + ny * radius * 0.95);
    ctx.lineTo(x + dx * tailLen, y + dy * tailLen);
    ctx.lineTo(x - nx * radius * 0.95, y - ny * radius * 0.95);
    ctx.closePath();
    ctx.fill();

    const coreGrad = ctx.createRadialGradient(x - radius * 0.25, y - radius * 0.25, 2, x, y, radius);
    coreGrad.addColorStop(0, '#fffbe0');
    coreGrad.addColorStop(0.45, '#ff9d2e');
    coreGrad.addColorStop(0.85, isBoss ? '#c91d14' : '#d9441e');
    coreGrad.addColorStop(1, '#3d1c16');
    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Layered perspective arcane magic circle under Spires (matched to sprite crystal color) */
  public drawSpireGroundCircle(
    ctx: CanvasRenderingContext2D,
    n: NodeState,
    bossId: BossId | null,
    animTime: number
  ): void {
    const spec = getSpireVisualSpec(n, bossId);
    const isNeutral = n.team === 'neutral';
    const isFrozen = n.frozenTimer > 0;
    const cfg = NODE_CONFIG.spire;
    const rx = cfg.radius * (n.level === 3 ? 1.34 : 1.24);
    const ry = rx * 0.47;
    const pulse = 0.86 + Math.sin(animTime * 2.8 + n.x * 0.03) * 0.14;
    const baseAlpha = isNeutral ? 0.28 : isFrozen ? 0.35 : 0.92;

    ctx.save();
    ctx.translate(0, 16);

    // 1. Soft radial ground light spill (perspective-squashed)
    ctx.save();
    ctx.scale(1, ry / rx);
    const floorGrad = ctx.createRadialGradient(0, 0, rx * 0.18, 0, 0, rx * 1.12);
    floorGrad.addColorStop(0, `rgba(${spec.rgb}, ${(isNeutral ? 0.08 : 0.22 * pulse).toFixed(3)})`);
    floorGrad.addColorStop(0.72, `rgba(${spec.rgb}, ${(isNeutral ? 0.04 : 0.11 * pulse).toFixed(3)})`);
    floorGrad.addColorStop(1, `rgba(${spec.rgb}, 0)`);
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Outer rune ring: 4 segmented rotating arcs (crisp hand-crafted geometry, no cheap dashed oval)
    const rotOuter = animTime * (isNeutral ? 0.18 : 0.45 + n.level * 0.1);
    ctx.save();
    ctx.scale(1, ry / rx);

    // Subtle deep rim shadow ring for definition over bright terrain
    ctx.strokeStyle = spec.deep;
    ctx.globalAlpha = baseAlpha * 0.55;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.stroke();

    // 4 luminous segmented outer arcs
    ctx.strokeStyle = spec.primary;
    ctx.globalAlpha = baseAlpha * 0.88;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    const arcSpan = Math.PI * 0.36;
    for (let k = 0; k < 4; k++) {
      const a0 = rotOuter + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, rx, a0, a0 + arcSpan);
      ctx.stroke();
    }

    // Inner slender concentric ring
    ctx.strokeStyle = spec.bright;
    ctx.globalAlpha = baseAlpha * 0.45;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.84, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Counter-rotating inscribed geometric sigil (diamond for Lv1/2, hexagram for Lv3)
    if (!isNeutral) {
      const rotInner = -animTime * (0.32 + n.level * 0.06);
      const rSig = rx * 0.82;
      ctx.strokeStyle = spec.bright;
      ctx.globalAlpha = baseAlpha * 0.36 * pulse;
      ctx.lineWidth = 1.2;

      const drawPoly = (sides: number, offset: number) => {
        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
          const a = rotInner + offset + (i / sides) * Math.PI * 2;
          const px = Math.cos(a) * rSig;
          const py = Math.sin(a) * rSig;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };

      if (n.level >= 3) {
        drawPoly(3, 0);
        drawPoly(3, Math.PI);
      } else {
        drawPoly(4, 0);
      }
    }
    ctx.restore();

    // 4. Faceted orbiting rune crystals riding along the outer ring in true screen perspective
    if (!isNeutral && !isFrozen) {
      const gemCount = n.level === 3 ? 6 : 4;
      for (let k = 0; k < gemCount; k++) {
        const ang = rotOuter + (k * Math.PI * 2) / gemCount + Math.PI * 0.18;
        const gx = Math.cos(ang) * rx;
        const gy = Math.sin(ang) * ry;
        // Front gems slightly brighter & larger for 2.5D depth
        const depth = 0.65 + 0.35 * ((Math.sin(ang) + 1) * 0.5);
        const gs = (2.6 + n.level * 0.35) * depth;

        ctx.save();
        ctx.translate(gx, gy);
        ctx.globalAlpha = baseAlpha * depth;
        ctx.fillStyle = spec.core;
        ctx.strokeStyle = spec.primary;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -gs * 1.2);
        ctx.lineTo(gs * 0.85, 0);
        ctx.lineTo(0, gs * 1.2);
        ctx.lineTo(-gs * 0.85, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /** Mid-air world VFX layer (pillars, slashes, sparks, shards, puffs, beams, stardust) */
  public drawWorldVfx(
    ctx: CanvasRenderingContext2D,
    vfx: VfxSystem,
    nodes: ReadonlyArray<NodeState>,
    bossId: BossId | null,
    animTime: number,
    harvestHornTimer = 0,
    bloodFuryTimer = 0,
    siegedNodeIds?: ReadonlySet<string>,
    fullCapNodeIds?: ReadonlySet<string>,
    bossCharging = false
  ): void {
    this.drawSpireArcaneVfx(ctx, nodes, bossId, animTime);
    this.drawBossCoreAuras(ctx, nodes, bossId, animTime, bossCharging);
    if (harvestHornTimer > 0) {
      this.drawHarvestBuffAuras(ctx, nodes, harvestHornTimer, animTime);
    }
    if (bloodFuryTimer > 0) {
      this.drawBloodFuryBuffAuras(ctx, nodes, bloodFuryTimer, animTime);
    }
    if (siegedNodeIds && siegedNodeIds.size > 0) {
      this.drawSiegeSmokeOverlays(ctx, nodes, siegedNodeIds, animTime);
    }
    if (fullCapNodeIds && fullCapNodeIds.size > 0) {
      this.drawFullCapOverlays(ctx, nodes, fullCapNodeIds, animTime);
    }
    for (const it of vfx.items) {
      if (it.layer !== 'world') continue;
      this.drawSingleItem(ctx, it, animTime);
    }
  }

  /** Crimson rising battle-flame motes on friendly nodes while Orc Blood Fury is active */
  private drawBloodFuryBuffAuras(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    bloodFuryTimer: number,
    animTime: number
  ): void {
    const fade = Math.min(1, bloodFuryTimer * 1.5);
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (n.team !== 'player') continue;
      const pulse = 0.72 + Math.sin(animTime * 7.2 + ni * 1.3) * 0.28;
      this.drawGlow(ctx, '#ff4624', n.x, n.y + 6, NODE_CONFIG[n.type].radius * 1.18, 0.24 * pulse * fade);

      ctx.save();
      for (let k = 0; k < 3; k++) {
        const cyc = (animTime * 0.85 + k / 3 + ni * 0.23) % 1;
        const a = Math.sin(cyc * Math.PI) * 0.88 * fade;
        const mx = n.x + Math.sin(animTime * 4.5 + k * 2.2 + ni) * 22;
        const my = n.y + 12 - cyc * 58;
        const r = 3.2 * (1 - cyc * 0.45);
        ctx.globalAlpha = a;
        ctx.fillStyle = k % 2 === 0 ? '#ff5d33' : '#ffd25c';
        ctx.beginPath();
        ctx.moveTo(mx, my - r * 1.6);
        ctx.quadraticCurveTo(mx + r, my, mx, my + r);
        ctx.quadraticCurveTo(mx - r, my, mx, my - r * 1.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Deterministic zero-allocation rising smoke & embers on player nodes under active enemy siege */
  private drawSiegeSmokeOverlays(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    siegedNodeIds: ReadonlySet<string>,
    animTime: number
  ): void {
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (!siegedNodeIds.has(n.id)) continue;

      ctx.save();
      for (let k = 0; k < 4; k++) {
        const cyc = (animTime * 0.52 + k * 0.25 + ni * 0.17) % 1;
        const a = Math.sin(cyc * Math.PI) * 0.48;
        const sx = n.x + Math.sin(cyc * 4 + k * 2 + ni) * 14 + (k % 2 === 0 ? -8 : 8);
        const sy = n.y - 14 - cyc * 54;
        const rad = 5 + cyc * 13;
        ctx.globalAlpha = a;
        ctx.fillStyle = k % 2 === 0 ? '#3a2c29' : '#57433c';
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let e = 0; e < 2; e++) {
        const cyc = (animTime * 0.95 + e * 0.5 + ni * 0.31) % 1;
        const ex = n.x + Math.cos(animTime * 5 + e * 3 + ni) * 18;
        const ey = n.y - 6 - cyc * 48;
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.92;
        ctx.fillStyle = e === 0 ? '#ff6b2b' : '#ffe066';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Gentle golden full-garrison shimmer alerting player to dispatch or upgrade */
  private drawFullCapOverlays(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    fullCapNodeIds: ReadonlySet<string>,
    animTime: number
  ): void {
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (!fullCapNodeIds.has(n.id)) continue;
      const cfg = NODE_CONFIG[n.type];
      const pulse = 0.55 + Math.sin(animTime * 3.6 + ni) * 0.45;
      ctx.save();
      ctx.translate(n.x, n.y + 16);
      ctx.strokeStyle = '#ffe566';
      ctx.globalAlpha = 0.25 + pulse * 0.32;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, cfg.radius * (1.06 + pulse * 0.06), cfg.radius * (0.5 + pulse * 0.03), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.78;
      ctx.fillStyle = '#fff5b8';
      for (let k = 0; k < 2; k++) {
        const a = animTime * 1.1 + k * Math.PI + ni;
        const gx = Math.cos(a) * cfg.radius * 1.05;
        const gy = Math.sin(a) * cfg.radius * 0.48 - 10;
        drawFourPointStar(ctx, gx, gy, 3.2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Living energy cores + cast-charge rings overlaid onto the 3 Boss Citadel sprites */
  private drawBossCoreAuras(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    bossId: BossId | null,
    animTime: number,
    bossCharging: boolean
  ): void {
    if (!bossId) return;
    for (const n of nodes) {
      if (!n.isBossCore || n.team === 'player') continue;
      const chargeBoost = bossCharging ? 1.55 : 1.0;
      const pulse = 0.75 + Math.sin(animTime * (bossCharging ? 10 : 3.8)) * 0.25;

      if (bossId === 'frost_queen') {
        const coreY = n.y - 46;
        this.drawGlow(ctx, '#4ce0ff', n.x, coreY, 34 * chargeBoost, 0.36 * pulse);
        ctx.save();
        ctx.translate(n.x, coreY);
        ctx.strokeStyle = '#c8f8ff';
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.72 * pulse;
        ctx.lineWidth = 1.6;
        drawSnowCrystal(ctx, 0, 0, 10 + pulse * 3, animTime * 0.9);
        if (bossCharging) {
          ctx.strokeStyle = '#7ce8ff';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, 26 + Math.sin(animTime * 12) * 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (bossId === 'void_lord') {
        const coreY = n.y - 42;
        this.drawGlow(ctx, '#b84dff', n.x, coreY, 36 * chargeBoost, 0.42 * pulse);
        ctx.save();
        ctx.translate(n.x, coreY);
        const prevComp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        for (const tilt of [-0.42, 0.42]) {
          ctx.save();
          ctx.rotate(tilt);
          ctx.strokeStyle = tilt < 0 ? '#d980ff' : '#ffd26b';
          ctx.globalAlpha = 0.6 * pulse;
          ctx.lineWidth = 2;
          const a = animTime * (tilt < 0 ? 2.4 : -2.1);
          ctx.beginPath();
          ctx.ellipse(0, 0, 24 * chargeBoost, 8.5 * chargeBoost, 0, a, a + Math.PI * 1.15);
          ctx.stroke();
          ctx.restore();
        }
        ctx.globalCompositeOperation = prevComp;
        ctx.restore();
      } else {
        const coreY = n.y - 36;
        this.drawGlow(ctx, '#ff5d24', n.x, coreY, 38 * chargeBoost, 0.44 * pulse);
        ctx.save();
        for (let k = 0; k < 4; k++) {
          const cyc = (animTime * 0.65 + k * 0.25) % 1;
          const ex = n.x + Math.sin(animTime * 3.5 + k * 2.1) * 22;
          const ey = n.y - 26 - cyc * 68;
          ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.82;
          ctx.fillStyle = k % 2 === 0 ? '#ffe066' : '#ff6a26';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.4 * (1 - cyc * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        if (bossCharging) {
          ctx.strokeStyle = '#ff9d3b';
          ctx.globalAlpha = 0.78;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(n.x, coreY, 30 + Math.sin(animTime * 14) * 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  /** High-craft perspective ground rune aura for Shrines / Altars (matched to Spire quality) */
  public drawAltarGroundAura(
    ctx: CanvasRenderingContext2D,
    n: NodeState,
    animTime: number
  ): void {
    if (!n.altarBuff) return;
    const cfg = NODE_CONFIG.altar;
    const isNeutral = n.team === 'neutral';
    const spec =
      n.altarBuff === 'attack'
        ? { main: '#ff7d3b', bright: '#ffd28a', deep: '#a63414', rgb: '255, 125, 59' }
        : n.altarBuff === 'speed'
          ? { main: '#38e2ff', bright: '#ccfbff', deep: '#0c7fa6', rgb: '56, 226, 255' }
          : { main: '#54e878', bright: '#d4ffe0', deep: '#1b853c', rgb: '84, 232, 120' };

    const pulse = 1 + Math.sin(animTime * 3.6 + n.x * 0.02) * 0.045;
    const rx = cfg.radius * 1.34 * pulse;
    const ry = cfg.radius * 0.62 * pulse;
    const baseAlpha = isNeutral ? 0.5 : 0.94;

    ctx.save();
    ctx.translate(0, 16);

    ctx.save();
    ctx.scale(1, ry / rx);
    const spill = ctx.createRadialGradient(0, 0, rx * 0.16, 0, 0, rx * 1.18);
    spill.addColorStop(0, `rgba(${spec.rgb}, ${(isNeutral ? 0.12 : 0.24).toFixed(3)})`);
    spill.addColorStop(0.7, `rgba(${spec.rgb}, ${(isNeutral ? 0.05 : 0.11).toFixed(3)})`);
    spill.addColorStop(1, `rgba(${spec.rgb}, 0)`);
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.scale(1, ry / rx);
    const rot = animTime * (n.altarBuff === 'speed' ? 0.95 : 0.48);

    ctx.strokeStyle = spec.deep;
    ctx.globalAlpha = baseAlpha * 0.48;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = spec.main;
    ctx.globalAlpha = baseAlpha * 0.92;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    const segs = n.altarBuff === 'attack' ? 4 : n.altarBuff === 'speed' ? 3 : 6;
    const step = (Math.PI * 2) / segs;
    for (let k = 0; k < segs; k++) {
      const a0 = rot + k * step + 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, rx, a0, a0 + step * 0.68);
      ctx.stroke();
    }

    if (!isNeutral) {
      ctx.strokeStyle = spec.bright;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 1.5;
      const rIn = rx * 0.72;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = -rot * 0.8 + (i / segs) * Math.PI * 2;
        const px = Math.cos(a) * rIn;
        const py = Math.sin(a) * rIn;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (!isNeutral) {
      for (let k = 0; k < 4; k++) {
        const ang = animTime * (n.altarBuff === 'speed' ? 2.4 : 1.5) + (k * Math.PI) / 2;
        const mx = Math.cos(ang) * rx;
        const my = Math.sin(ang) * ry;
        const depth = 0.65 + 0.35 * ((Math.sin(ang) + 1) * 0.5);
        ctx.globalAlpha = 0.95 * depth;
        ctx.fillStyle = spec.bright;
        drawFourPointStar(ctx, mx, my, 4.4 * depth);
        ctx.fill();
      }
      for (let s = 0; s < 3; s++) {
        const cyc = (animTime * 0.55 + s / 3) % 1;
        const sx = Math.sin(animTime * 2 + s * 2.3) * 20;
        const sy = -cyc * 54;
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.85;
        ctx.fillStyle = s % 2 === 0 ? spec.bright : spec.main;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** High-craft bastion ground presence for Fortresses (stone octagon + golden shield corners) */
  public drawFortressGroundAura(
    ctx: CanvasRenderingContext2D,
    n: NodeState,
    primary: string,
    light: string,
    animTime: number
  ): void {
    const cfg = NODE_CONFIG.fortress;
    const fx = cfg.radius * 1.2;
    const fy = cfg.radius * 0.57;
    const pulse = 0.82 + Math.sin(animTime * 2.6 + n.x * 0.02) * 0.18;

    ctx.save();
    ctx.translate(0, 16);

    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.42 * pulse;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * fx;
      const py = Math.sin(a) * fy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = light;
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.globalAlpha = 0.96;
    for (const [tx, ty] of [
      [-fx, 0],
      [fx, 0],
      [0, -fy],
      [0, fy],
    ]) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = '#ffe28a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4.5, -2);
      ctx.lineTo(3.5, 3.5);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(-3.5, 3.5);
      ctx.lineTo(-4.5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** High-craft braided energy tether chains linking Seal Altars / Void Anchors to Boss Core */
  public drawBossSealChains(
    ctx: CanvasRenderingContext2D,
    bossCore: NodeState,
    nodes: ReadonlyArray<NodeState>,
    bossId: BossId | null,
    animTime: number
  ): void {
    const drawEnergyTether = (
      ax: number,
      ay: number,
      cx: number,
      cy: number,
      bx: number,
      by: number,
      mainColor: string,
      brightColor: string,
      dirSign: number,
      isElectric: boolean
    ) => {
      const segs = 18;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, cy, bx, by);
      ctx.strokeStyle = withHexAlpha(mainColor, '44');
      ctx.lineWidth = 10;
      ctx.stroke();

      for (const strand of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const inv = 1 - u;
          const px = inv * inv * ax + 2 * inv * u * cx + u * u * bx;
          const py = inv * inv * ay + 2 * inv * u * cy + u * u * by;
          const dux = 2 * inv * (cx - ax) + 2 * u * (bx - cx);
          const duy = 2 * inv * (cy - ay) + 2 * u * (by - cy);
          const len = Math.hypot(dux, duy) || 1;
          const nx = -duy / len;
          const ny = dux / len;
          const env = Math.sin(u * Math.PI);
          const wave = isElectric
            ? Math.sin(u * 22 - animTime * 11 * dirSign + strand * 2.5) * 6.5 * env
            : Math.sin(u * Math.PI * 6 - animTime * 5.5 * dirSign + (strand > 0 ? 0 : Math.PI)) * 5.2 * env;
          const wx = px + nx * wave;
          const wy = py + ny * wave;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.strokeStyle = strand > 0 ? mainColor : brightColor;
        ctx.globalAlpha = strand > 0 ? 0.85 : 0.65;
        ctx.lineWidth = strand > 0 ? 2.8 : 1.7;
        ctx.stroke();
      }

      ctx.globalAlpha = 0.96;
      for (let k = 0; k < 3; k++) {
        let u = (animTime * 0.42 * dirSign + k / 3) % 1;
        if (u < 0) u += 1;
        const inv = 1 - u;
        const ox = inv * inv * ax + 2 * inv * u * cx + u * u * bx;
        const oy = inv * inv * ay + 2 * inv * u * cy + u * u * by;
        this.drawGlow(ctx, mainColor, ox, oy, 11, 0.55);
        ctx.fillStyle = brightColor;
        drawFourPointStar(ctx, ox, oy, 4.2);
        ctx.fill();
      }
      ctx.restore();
    };

    if (bossId === 'obsidian_tyrant' && (bossCore.bossShieldLayers ?? 0) > 0) {
      for (const altar of nodes) {
        if (!altar.isBossSealAltar) continue;
        const isPlayerHeld = altar.team === 'player';
        const mx = (altar.x + bossCore.x) / 2;
        const my = (altar.y + bossCore.y) / 2 + (altar.y < bossCore.y ? -32 : 32);
        drawEnergyTether(
          altar.x,
          altar.y - 6,
          mx,
          my,
          bossCore.x,
          bossCore.y - 12,
          isPlayerHeld ? '#ffd84d' : '#ff5224',
          isPlayerHeld ? '#fffbe0' : '#ffbe5c',
          1,
          false
        );
      }
    }

    if (bossId === 'void_lord') {
      for (const anchor of nodes) {
        if (!anchor.isBossAnchor) continue;
        const isPlayerHeld = anchor.team === 'player';
        const mx = (anchor.x + bossCore.x) / 2;
        const my = (anchor.y + bossCore.y) / 2 + (anchor.y < bossCore.y ? -34 : 34);
        drawEnergyTether(
          anchor.x,
          anchor.y - 6,
          mx,
          my,
          bossCore.x,
          bossCore.y - 12,
          isPlayerHeld ? '#4cf0b8' : '#b854ff',
          isPlayerHeld ? '#e0fff6' : '#f2ccff',
          isPlayerHeld ? 1 : -1,
          true
        );
      }
    }
  }

  /** Layered rotating rune-carved Obsidian Tyrant shield rings (replaces dashed circles) */
  public drawBossObsidianShield(
    ctx: CanvasRenderingContext2D,
    radius: number,
    layers: number,
    layerRatio: number,
    animTime: number
  ): void {
    if (layers <= 0) return;
    ctx.save();
    ctx.translate(0, -12);

    for (let li = 0; li < layers; li++) {
      const isOuter = li === layers - 1;
      const rad = radius * (1.28 + li * 0.17);
      const dir = li % 2 === 0 ? 1 : -1;
      const rot = animTime * (0.65 + li * 0.18) * dir;
      const segs = 4 + li;
      const step = (Math.PI * 2) / segs;
      const wearFlicker =
        isOuter && layerRatio < 0.75
          ? 0.65 + 0.35 * Math.sin(animTime * 18)
          : 1.0;

      ctx.save();
      ctx.rotate(rot);
      ctx.lineCap = 'round';
      for (let k = 0; k < segs; k++) {
        const a0 = k * step + 0.14;
        const a1 = a0 + step * 0.62;

        ctx.strokeStyle = INK;
        ctx.globalAlpha = 0.85 * wearFlicker;
        ctx.lineWidth = 7.2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, a0, a1);
        ctx.stroke();

        ctx.strokeStyle = isOuter ? '#ff7426' : '#b86bff';
        ctx.globalAlpha = (0.9 - li * 0.1) * wearFlicker;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(0, 0, rad, a0, a1);
        ctx.stroke();

        ctx.strokeStyle = isOuter ? '#ffe899' : '#f2d6ff';
        ctx.globalAlpha = 0.8 * wearFlicker;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, rad, a0 + 0.06, a1 - 0.06);
        ctx.stroke();

        const midA = (a0 + a1) * 0.5;
        const sx = Math.cos(midA) * rad;
        const sy = Math.sin(midA) * rad;
        ctx.fillStyle = isOuter ? '#ffdf6b' : '#e6b8ff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Subtle screen-edge atmospheric vignette during active global buffs (Blood Fury / Harvest Horn) */
  public drawScreenBuffVignette(
    ctx: CanvasRenderingContext2D,
    worldW: number,
    worldH: number,
    bloodFuryTimer: number,
    harvestHornTimer: number,
    animTime: number
  ): void {
    const drawRim = (rgb: string, alpha: number) => {
      if (alpha <= 0.005) return;
      ctx.save();
      const grad = ctx.createRadialGradient(
        worldW * 0.5,
        worldH * 0.5,
        Math.min(worldW, worldH) * 0.34,
        worldW * 0.5,
        worldH * 0.5,
        Math.max(worldW, worldH) * 0.64
      );
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(0.72, `rgba(${rgb}, ${(alpha * 0.35).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgb}, ${alpha.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, worldW, worldH);
      ctx.restore();
    };

    if (bloodFuryTimer > 0) {
      const fade = Math.min(1, bloodFuryTimer * 1.4);
      const pulse = 0.78 + Math.sin(animTime * 6.2) * 0.22;
      drawRim('225, 42, 24', 0.22 * fade * pulse);
    }
    if (harvestHornTimer > 0) {
      const fade = Math.min(1, harvestHornTimer * 1.4);
      const pulse = 0.8 + Math.sin(animTime * 4.0) * 0.2;
      drawRim('255, 198, 56', 0.17 * fade * pulse);
    }
  }

  /** Spell-specific aiming reticle preview replacing generic flat dashed circles */
  public drawSpellCursorPreview(
    ctx: CanvasRenderingContext2D,
    spellId: SpellId,
    color: string,
    radius: number,
    x: number,
    y: number,
    animTime: number
  ): void {
    const breath = 1 + Math.sin(animTime * 5.2) * 0.025;
    const r = radius * breath;

    ctx.save();
    ctx.translate(x, y);

    const fill = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    fill.addColorStop(0, withHexAlpha(color, '14'));
    fill.addColorStop(0.8, withHexAlpha(color, '2e'));
    fill.addColorStop(1, withHexAlpha(color, '48'));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -animTime * 28;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (spellId === 'meteor') {
      ctx.strokeStyle = '#ffe57a';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 4; k++) {
        const a = animTime * 0.9 + (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
        ctx.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 224, 120, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (spellId === 'frost_nova') {
      ctx.strokeStyle = '#d8f8ff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      drawSnowCrystal(ctx, 0, 0, Math.min(26, r * 0.28), animTime * 0.8);
      for (let k = 0; k < 6; k++) {
        const a = -animTime * 0.6 + (k * Math.PI) / 3;
        drawFourPointStar(ctx, Math.cos(a) * r, Math.sin(a) * r, 4.2);
        ctx.fill();
      }
    } else if (spellId === 'starfall_barrage') {
      ctx.save();
      ctx.rotate(animTime * 0.7);
      ctx.strokeStyle = '#b8ffcf';
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 6; k++) {
        const a0 = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, a0, a0 + Math.PI * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fffbd1';
      drawFourPointStar(ctx, 0, 0, 11);
      ctx.fill();
      ctx.restore();
    } else if (spellId === 'holy_heal') {
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e8fff2';
      ctx.fillRect(-4, -14, 8, 28);
      ctx.fillRect(-14, -4, 28, 8);
    } else if (spellId === 'raise_dead') {
      ctx.save();
      ctx.rotate(-animTime * 0.55);
      ctx.strokeStyle = '#63f5d0';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.8;
      const rIn = r * 0.68;
      for (const off of [0, Math.PI]) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = off + (i / 3) * Math.PI * 2;
          const px = Math.cos(a) * rIn;
          const py = Math.sin(a) * rIn;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (spellId === 'chain_lightning') {
      ctx.strokeStyle = '#fff8a8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(3, -15);
      ctx.lineTo(-5, 0);
      ctx.lineTo(3, 0);
      ctx.lineTo(-4, 15);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Subtle warm golden rising motes on producing castles while Harvest Horn is active */
  private drawHarvestBuffAuras(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    harvestHornTimer: number,
    animTime: number
  ): void {
    const fade = Math.min(1, harvestHornTimer * 1.4);
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (n.team !== 'player' || NODE_CONFIG[n.type].prodRates[n.level - 1] <= 0) continue;

      const pulse = 0.72 + Math.sin(animTime * 4.8 + ni) * 0.28;
      this.drawGlow(ctx, '#ffd24d', n.x, n.y + 8, NODE_CONFIG[n.type].radius * 1.15, 0.22 * pulse * fade);

      ctx.save();
      for (let k = 0; k < 3; k++) {
        const cyc = (animTime * 0.58 + k / 3 + ni * 0.19) % 1;
        const a = Math.sin(cyc * Math.PI) * 0.85 * fade;
        const mx = n.x + Math.sin(animTime * 2.2 + k * 2.1 + ni) * 24;
        const my = n.y + 12 - cyc * 62;
        ctx.globalAlpha = a;
        ctx.fillStyle = k % 2 === 0 ? '#fff5b8' : '#ffc43d';
        drawFourPointStar(ctx, mx, my, 2.6 + (1 - cyc) * 1.6);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * High-craft color-matched Spire resonance VFX:
   * - Twin 3D-perspective helical energy conduits rising from rune base to exact crystal anchor
   * - Soft sprite-colored crystal bloom + tilted gyroscope orbit arcs (replaces flat purple dot)
   * - Faceted crystal glints / style-specific motes (amethyst / frost / void / obsidian)
   */
  private drawSpireArcaneVfx(
    ctx: CanvasRenderingContext2D,
    nodes: ReadonlyArray<NodeState>,
    bossId: BossId | null,
    animTime: number
  ): void {
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (n.type !== 'spire' || n.team === 'neutral' || n.frozenTimer > 0) continue;

      const spec = getSpireVisualSpec(n, bossId);
      const cy = spec.crystalY;
      const pulse = 0.78 + Math.sin(animTime * 3.4 + ni * 1.7) * 0.22;

      // 1. Subtle soft bloom centered on the actual floating crystal (never washes out ink lines)
      const bloomR = (spec.isLv1Obelisk ? 18 : n.level === 3 ? 28 : 23) + pulse * 4;
      this.drawGlow(ctx, spec.primary, n.x, cy, bloomR, 0.28 * pulse);

      // For Lv1 obelisk: faint vertical energy link between the mid-crystal and the carved obelisk runes
      if (spec.isLv1Obelisk) {
        const prevComp = ctx.globalCompositeOperation;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const linkGrad = ctx.createLinearGradient(n.x, cy, n.x, cy - 36);
        linkGrad.addColorStop(0, withHexAlpha(spec.bright, '88'));
        linkGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = linkGrad;
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.45 * pulse;
        ctx.beginPath();
        ctx.moveTo(n.x, cy - 2);
        ctx.lineTo(n.x, cy - 34);
        ctx.stroke();
        ctx.restore();
        ctx.globalCompositeOperation = prevComp;
      }

      // 2. Twin delicate helical mana wisps spiraling up from base circle -> crystal anchor
      ctx.save();
      const baseY = n.y + 12;
      const spanY = Math.max(26, baseY - cy);
      const wispCount = n.level === 3 ? 3 : 2;
      for (let w = 0; w < wispCount; w++) {
        const cycle = (animTime * 0.46 + w / wispCount + ni * 0.23) % 1;
        const fade = Math.sin(cycle * Math.PI);
        if (fade < 0.04) continue;

        // Draw short tapered helical tail (6 micro-segments, 0 heap allocations)
        const segs = 6;
        const trailStep = 0.045;
        ctx.lineCap = 'round';
        for (let s = 0; s < segs; s++) {
          const u0 = Math.max(0, cycle - (s + 1) * trailStep);
          const u1 = Math.max(0, cycle - s * trailStep);
          if (u1 <= u0) continue;

          const r0 = (1 - u0 * 0.62) * (spec.isLv1Obelisk ? 22 : 25);
          const r1 = (1 - u1 * 0.62) * (spec.isLv1Obelisk ? 22 : 25);
          const a0 = u0 * Math.PI * 3.2 + animTime * 1.5 + w * ((Math.PI * 2) / wispCount) + ni;
          const a1 = u1 * Math.PI * 3.2 + animTime * 1.5 + w * ((Math.PI * 2) / wispCount) + ni;

          const x0 = n.x + Math.cos(a0) * r0;
          const y0 = baseY - u0 * spanY + Math.sin(a0) * 4.5;
          const x1 = n.x + Math.cos(a1) * r1;
          const y1 = baseY - u1 * spanY + Math.sin(a1) * 4.5;

          // Subtle depth cue: front of spiral slightly brighter than back
          const front = 0.48 + 0.52 * ((Math.sin(a1) + 1) * 0.5);
          const segAlpha = fade * (1 - s / segs) * front * 0.72;

          ctx.globalAlpha = segAlpha;
          ctx.strokeStyle = s < 2 ? spec.bright : spec.primary;
          ctx.lineWidth = (2.2 - s * 0.28) * front;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        // Crisp faceted diamond head at tip of spiral
        const headR = (1 - cycle * 0.62) * (spec.isLv1Obelisk ? 22 : 25);
        const headA = cycle * Math.PI * 3.2 + animTime * 1.5 + w * ((Math.PI * 2) / wispCount) + ni;
        const hx = n.x + Math.cos(headA) * headR;
        const hy = baseY - cycle * spanY + Math.sin(headA) * 4.5;
        const front = 0.5 + 0.5 * ((Math.sin(headA) + 1) * 0.5);
        const hs = (2.3 + (1 - cycle) * 1.2) * front;

        ctx.globalAlpha = fade * front * 0.95;
        ctx.fillStyle = spec.core;
        ctx.beginPath();
        ctx.moveTo(hx, hy - hs * 1.2);
        ctx.lineTo(hx + hs * 0.8, hy);
        ctx.lineTo(hx, hy + hs * 1.2);
        ctx.lineTo(hx - hs * 0.8, hy);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Tilted arcane gyroscope orbital arcs framing the floating crystal
      const drawCrystalOrbit = (
        tilt: number,
        radiusX: number,
        radiusY: number,
        rotSpeed: number,
        alphaMult: number
      ) => {
        ctx.save();
        ctx.translate(n.x, cy);
        ctx.rotate(tilt);
        const prevComp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        ctx.scale(1, radiusY / radiusX);

        const baseRot = animTime * rotSpeed + ni * 1.3;
        ctx.lineCap = 'round';
        for (let k = 0; k < 2; k++) {
          const aStart = baseRot + k * Math.PI;
          // Outer colored arc
          ctx.strokeStyle = spec.primary;
          ctx.globalAlpha = 0.56 * pulse * alphaMult;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, radiusX, aStart, aStart + Math.PI * 0.58);
          ctx.stroke();

          // Bright specular highlight along leading half
          ctx.strokeStyle = spec.core;
          ctx.globalAlpha = 0.72 * pulse * alphaMult;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, radiusX, aStart + Math.PI * 0.24, aStart + Math.PI * 0.56);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = prevComp;
        ctx.restore();
      };

      const orbitRx = spec.isLv1Obelisk ? 14 : n.level === 3 ? 23 : 19;
      drawCrystalOrbit(-0.26, orbitRx, orbitRx * 0.34, 1.55, 1.0);
      if (n.level >= 3 || spec.style === 'void') {
        drawCrystalOrbit(0.32, orbitRx * 0.92, orbitRx * 0.32, -1.25, 0.72);
      }

      // 4. Crisp periodic facet gleam glints on the crystal edges (never muddy)
      const glintCount = n.level === 3 ? 3 : 2;
      for (let g = 0; g < glintCount; g++) {
        const tw = Math.sin(animTime * 2.9 + g * 2.2 + ni * 1.1);
        if (tw <= 0.15) continue;
        const intensity = (tw - 0.15) / 0.85;
        const gx = n.x + Math.cos(g * 2.4 + ni) * (spec.isLv1Obelisk ? 7 : 10);
        const gy = cy + Math.sin(g * 2.9 + ni) * (spec.isLv1Obelisk ? 7 : 12);

        if (spec.style === 'frost') {
          ctx.globalAlpha = intensity * 0.9;
          ctx.strokeStyle = spec.bright;
          ctx.fillStyle = spec.core;
          ctx.lineWidth = 1.1;
          drawSnowCrystal(ctx, gx, gy, 3.2 + intensity * 2.4, animTime * 0.9 + g);
        } else if (spec.style === 'obsidian') {
          // Rising hot flame ember around magma orb
          const rise = ((animTime * 0.8 + g * 0.37 + ni) % 1);
          const ey = cy + 6 - rise * 26;
          const ex = n.x + Math.sin(animTime * 5 + g * 2.1) * 9;
          ctx.globalAlpha = Math.sin(rise * Math.PI) * 0.9;
          ctx.fillStyle = g % 2 === 0 ? spec.core : spec.bright;
          ctx.beginPath();
          ctx.arc(ex, ey, 1.8 + (1 - rise) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Sharp faceted crystal specular glint
          ctx.globalAlpha = intensity * 0.92;
          ctx.fillStyle = spec.core;
          drawFourPointStar(ctx, gx, gy, 2.4 + intensity * 3.8);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private drawSingleItem(
    ctx: CanvasRenderingContext2D,
    it: VfxItem,
    animTime = 0
  ): void {
    if (it.delay && it.delay > 0) return;
    const t = Math.max(0, Math.min(1, it.life / it.maxLife)); // 1 -> 0
    const prog = 1 - t; // 0 -> 1

    ctx.save();

    if (it.kind === 'shockwave') {
      const ease = 1 - Math.pow(1 - prog, 2.4);
      const r = it.size + ((it.endSize ?? it.size * 2) - it.size) * ease;
      const ys = it.yScale ?? 1;
      const lw = Math.max(1, (it.thickness ?? 3.5) * t);

      ctx.globalAlpha = Math.min(1, t * 1.15);
      ctx.strokeStyle = it.color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(it.x, it.y, r, r * ys, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (it.secondaryColor && t > 0.25) {
        ctx.globalAlpha = (t - 0.25) * 0.95;
        ctx.strokeStyle = it.secondaryColor;
        ctx.lineWidth = Math.max(1, lw * 0.55);
        ctx.beginPath();
        ctx.ellipse(it.x, it.y, r * 0.86, r * ys * 0.86, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (it.kind === 'pillar') {
      const fadeIn = Math.min(1, prog * 5.5);
      const fadeOut = Math.pow(t, 1.35);
      const alpha = fadeIn * fadeOut;
      const w = it.size * (0.72 + prog * 0.35);
      const h = (it.endSize ?? 150) * (0.65 + Math.min(1, prog * 2.4) * 0.35);

      // Soft ground bloom
      this.drawGlow(ctx, it.color, it.x, it.y - 6, w * 0.9, alpha * 0.55);

      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';

      const outerGrad = ctx.createLinearGradient(it.x, it.y, it.x, it.y - h);
      outerGrad.addColorStop(0, it.color);
      outerGrad.addColorStop(0.55, withHexAlpha(it.color, '88'));
      outerGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha * 0.52;
      ctx.fillStyle = outerGrad;
      ctx.fillRect(it.x - w * 0.5, it.y - h, w, h);

      const coreW = w * 0.36;
      const coreColor = it.secondaryColor ?? '#ffffff';
      const coreGrad = ctx.createLinearGradient(it.x, it.y, it.x, it.y - h * 0.92);
      coreGrad.addColorStop(0, coreColor);
      coreGrad.addColorStop(0.5, withHexAlpha(coreColor, '88'));
      coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = coreGrad;
      ctx.fillRect(it.x - coreW * 0.5, it.y - h * 0.92, coreW, h * 0.92);

      ctx.globalCompositeOperation = prevComp;
    } else if (it.kind === 'slash') {
      const ease = 1 - Math.pow(1 - prog, 2);
      const ang = it.angle ?? 0;
      const span = it.arcSpan ?? 1.75;
      const r = it.size * (0.8 + ease * 0.32);
      const thick = (it.thickness ?? 4) * (0.35 + t * 0.85);
      const flip = it.flip ?? 1;

      ctx.translate(it.x, it.y);
      ctx.rotate(ang);
      if (flip < 0) ctx.scale(1, -1);

      const startA = -span * 0.52 + ease * 0.25;
      const endA = span * 0.48 + ease * 0.25;
      const midA = (startA + endA) * 0.5;

      // Tapered crescent polygon
      ctx.globalAlpha = Math.min(1, t * 1.35);
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(0, 0, r + thick * 0.55, startA, endA);
      ctx.arc(
        Math.cos(midA) * (-thick * 0.55),
        Math.sin(midA) * (-thick * 0.55),
        Math.max(2, r - thick * 0.45),
        endA,
        startA,
        true
      );
      ctx.closePath();
      ctx.fill();

      // Bright white inner core edge
      ctx.strokeStyle = it.secondaryColor ?? '#ffffff';
      ctx.lineWidth = Math.max(1.2, thick * 0.38);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r + thick * 0.1, startA + 0.14, endA - 0.14);
      ctx.stroke();
    } else if (it.kind === 'spark') {
      const spd = Math.hypot(it.vx, it.vy);
      const tailScale = Math.min(14, Math.max(3.5, spd * 0.065));
      const nx = spd > 0.1 ? it.vx / spd : 1;
      const ny = spd > 0.1 ? it.vy / spd : 0;

      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.strokeStyle = it.color;
      ctx.lineWidth = Math.max(1.1, it.size * t + 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(it.x - nx * tailScale, it.y - ny * tailScale);
      ctx.lineTo(it.x, it.y);
      ctx.stroke();
    } else if (it.kind === 'shard') {
      ctx.globalAlpha = Math.min(1, t * 1.3);
      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      const s = it.size * (0.55 + t * 0.45);
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.85, -s * 0.15);
      ctx.lineTo(s * 0.3, s * 0.9);
      ctx.lineTo(-s * 0.8, s * 0.25);
      ctx.closePath();
      ctx.fill();
      if (it.secondaryColor) {
        ctx.strokeStyle = it.secondaryColor;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    } else if (it.kind === 'puff') {
      const r = it.size + ((it.endSize ?? it.size * 2.2) - it.size) * prog;
      ctx.globalAlpha = t * 0.52;
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'stardust') {
      const tw = 0.65 + 0.35 * Math.sin(animTime * 14 + (it.twinkle ?? 0));
      const s = it.size * (0.45 + t * 0.75) * tw;
      this.drawGlow(ctx, it.color, it.x, it.y, s * 2.4, t * 0.45);
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.fillStyle = it.color;
      drawFourPointStar(ctx, it.x, it.y, s);
      ctx.fill();
    } else if (
      it.kind === 'arcane_beam' &&
      it.cx !== undefined &&
      it.cy !== undefined &&
      it.tx !== undefined &&
      it.ty !== undefined
    ) {
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Outer magenta-amethyst aura stream
      ctx.globalAlpha = t * 0.58;
      ctx.strokeStyle = it.color;
      ctx.lineWidth = it.size * t + 3.4;
      ctx.beginPath();
      ctx.moveTo(it.x, it.y);
      ctx.quadraticCurveTo(it.cx, it.cy, it.tx, it.ty);
      ctx.stroke();

      // Braided harmonic energy filament weaving gently around the main arc
      ctx.globalAlpha = t * 0.78;
      ctx.strokeStyle = it.secondaryColor ?? '#f5a8ff';
      ctx.lineWidth = Math.max(1.2, it.size * 0.44 * t);
      ctx.beginPath();
      const braidSegs = 12;
      for (let k = 0; k <= braidSegs; k++) {
        const u = k / braidSegs;
        const inv = 1 - u;
        const px = inv * inv * it.x + 2 * inv * u * it.cx + u * u * it.tx;
        const py = inv * inv * it.y + 2 * inv * u * it.cy + u * u * it.ty;
        // Tangent for perpendicular weave
        const dux = 2 * inv * (it.cx - it.x) + 2 * u * (it.tx - it.cx);
        const duy = 2 * inv * (it.cy - it.y) + 2 * u * (it.ty - it.cy);
        const dlen = Math.hypot(dux, duy) || 1;
        const nx = -duy / dlen;
        const ny = dux / dlen;
        const env = Math.sin(u * Math.PI);
        const wave = Math.sin(u * Math.PI * 5 - prog * 18) * 6.5 * env;
        const wx = px + nx * wave;
        const wy = py + ny * wave;
        if (k === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // Crisp white-orchid core thread
      ctx.globalAlpha = t * 0.92;
      ctx.strokeStyle = '#fdf4ff';
      ctx.lineWidth = Math.max(1.1, it.size * 0.28 * t);
      ctx.beginPath();
      ctx.moveTo(it.x, it.y);
      ctx.quadraticCurveTo(it.cx, it.cy, it.tx, it.ty);
      ctx.stroke();

      // Traveling luminous diamond orb racing from Spire -> Cast Target
      const u = Math.min(1, prog * 1.45);
      const inv = 1 - u;
      const bx = inv * inv * it.x + 2 * inv * u * it.cx + u * u * it.tx;
      const by = inv * inv * it.y + 2 * inv * u * it.cy + u * u * it.ty;
      ctx.globalCompositeOperation = prevComp;

      this.drawGlow(ctx, it.color, bx, by, 16 * t + 5, t * 0.85);
      ctx.globalAlpha = t;
      ctx.fillStyle = '#fdf4ff';
      drawFourPointStar(ctx, bx, by, 6 * t + 2.2);
      ctx.fill();
    } else if (it.kind === 'starfall_arrow' && it.tx !== undefined && it.ty !== undefined) {
      const headX = it.x + (it.tx - it.x) * prog;
      const headY = it.y + (it.ty - it.y) * prog;
      const tailProg = Math.max(0, prog - 0.44);
      const tailX = it.x + (it.tx - it.x) * tailProg;
      const tailY = it.y + (it.ty - it.y) * tailProg;
      const ang = Math.atan2(it.ty - it.y, it.tx - it.x);
      const isShadow = it.variant === 'shadow';
      const boltImg = !isShadow ? this.getVfxSprite('starfall_bolt') : null;

      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, it.color);
      grad.addColorStop(1, it.secondaryColor ?? '#ffffff');
      ctx.globalAlpha = isShadow ? 0.94 : 0.88;
      ctx.strokeStyle = grad;
      ctx.lineWidth = isShadow ? it.size * 1.15 : it.size;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();
      ctx.globalCompositeOperation = prevComp;

      if (boltImg) {
        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(ang - Math.PI / 2);
        const h = 44;
        const w = h * (boltImg.naturalWidth / Math.max(1, boltImg.naturalHeight));
        ctx.globalAlpha = 0.96;
        ctx.drawImage(boltImg, -w * 0.5, -h * 0.86, w, h);
        ctx.restore();
      } else if (isShadow) {
        this.drawGlow(ctx, it.color, headX, headY, 10, 0.58);
        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(ang);
        ctx.fillStyle = it.secondaryColor ?? '#ffe0f4';
        ctx.strokeStyle = '#2d0b4a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-6, -4.4);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-6, 4.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        this.drawGlow(ctx, it.color, headX, headY, 9, 0.55);
        ctx.fillStyle = it.secondaryColor ?? '#ffffff';
        drawFourPointStar(ctx, headX, headY, 4.4);
        ctx.fill();
      }
    } else if (it.kind === 'fury_emblem_pop') {
      const bounce =
        prog < 0.16
          ? 0.2 + 0.8 * (1 - Math.pow(1 - prog / 0.16, 2.4)) + Math.sin((prog / 0.16) * Math.PI) * 0.22
          : 1.0 + Math.sin(animTime * 9.5) * 0.04;
      const fadeOut = t < 0.28 ? t / 0.28 : 1.0;
      const rock = Math.sin(animTime * 11) * 0.08 * Math.min(1, t * 2);
      const furyImg = this.getVfxSprite('blood_fury_emblem');

      this.drawGlow(ctx, '#ff4624', it.x, it.y, it.size * 0.92 * bounce, fadeOut * 0.62);
      ctx.translate(it.x, it.y);
      ctx.rotate(rock);
      ctx.scale(bounce, bounce);
      ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));

      if (furyImg) {
        const w = it.size;
        const h = w * (furyImg.naturalHeight / Math.max(1, furyImg.naturalWidth));
        ctx.drawImage(furyImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = '#ff4624';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, it.size * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (it.kind === 'shield_crest_pop') {
      const bounce =
        prog < 0.18
          ? 0.25 + 0.75 * (1 - Math.pow(1 - prog / 0.18, 2.4)) + Math.sin((prog / 0.18) * Math.PI) * 0.16
          : 1.0;
      const fadeOut = t < 0.34 ? t / 0.34 : 1.0;
      const crestImg = this.getVfxSprite('holy_shield_crest');

      this.drawGlow(ctx, '#ffe066', it.x, it.y, it.size * 0.85 * bounce, fadeOut * 0.6);
      ctx.translate(it.x, it.y);
      ctx.scale(bounce, bounce);
      ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));

      if (crestImg) {
        const h = it.size;
        const w = h * (crestImg.naturalWidth / Math.max(1, crestImg.naturalHeight));
        ctx.drawImage(crestImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = '#ffe566';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, it.size * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (it.kind === 'tailwind_gust_burst') {
      const gustImg = this.getVfxSprite('tailwind_gust');
      const alpha = prog < 0.18 ? prog / 0.18 : t / 0.82;
      const scale = 0.7 + prog * 0.55;
      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      if (it.flip && it.flip < 0) ctx.scale(1, -1);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.92));

      if (gustImg) {
        const w = it.size;
        const h = w * (gustImg.naturalHeight / Math.max(1, gustImg.naturalWidth));
        ctx.drawImage(gustImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.strokeStyle = '#9effeb';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-it.size * 0.4, 0);
        ctx.quadraticCurveTo(0, -10, it.size * 0.4, 0);
        ctx.stroke();
      }
    } else if (it.kind === 'reaper_arc') {
      const r = it.size * (0.75 + prog * 0.5);
      ctx.translate(it.x, it.y);
      ctx.rotate((it.angle ?? 0) + prog * 0.9 * (it.flip ?? 1));
      ctx.scale(1, it.flip ?? 1);
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 5.2 * t + 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = it.secondaryColor ?? '#ffe680';
      ctx.lineWidth = 2.2 * t;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, -0.9, 0.9);
      ctx.stroke();
    } else if (it.kind === 'dust_puff') {
      const rad = it.size + ((it.endSize ?? it.size * 2.5) - it.size) * prog;
      ctx.globalAlpha = t * 0.36;
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(it.x, it.y, rad, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'jagged_lightning' && it.points && it.points.length >= 2) {
      const flicker = 0.75 + 0.25 * Math.sin(animTime * 75 + it.x);
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const tracePoly = (pts: Vec2[], jitterAmp: number) => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const jx =
            i === 0 || i === pts.length - 1
              ? 0
              : Math.sin(animTime * 60 + i * 3.7 + it.y) * jitterAmp;
          const jy =
            i === 0 || i === pts.length - 1
              ? 0
              : Math.cos(animTime * 54 + i * 2.9 + it.x) * jitterAmp;
          const px = pts[i].x + jx;
          const py = pts[i].y + jy;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };

      // Layer 1: wide electric halo
      ctx.globalAlpha = t * 0.45 * flicker;
      ctx.strokeStyle = it.color;
      ctx.lineWidth = it.size * 2.5;
      tracePoly(it.points, 2.2);

      // Layer 2: crisp cyan bolt
      ctx.globalAlpha = t * 0.92 * flicker;
      ctx.strokeStyle = '#9ce8ff';
      ctx.lineWidth = it.size * 1.15;
      tracePoly(it.points, 2.2);

      // Layer 3: pure white hot core
      ctx.globalAlpha = t * flicker;
      ctx.strokeStyle = it.secondaryColor ?? '#ffffff';
      ctx.lineWidth = Math.max(1.1, it.size * 0.45);
      tracePoly(it.points, 2.2);

      // Optional side branch fork
      if (it.branchPoints && it.branchPoints.length >= 2) {
        ctx.globalAlpha = t * 0.72 * flicker;
        ctx.strokeStyle = it.color;
        ctx.lineWidth = Math.max(1.2, it.size * 0.65);
        tracePoly(it.branchPoints, 1.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        tracePoly(it.branchPoints, 1.5);
      }
      ctx.globalCompositeOperation = prevComp;
    } else if (it.kind === 'soul_wisp') {
      const sway = Math.sin(animTime * 7.5 + (it.twinkle ?? 0)) * 5.5;
      const sx = it.x + sway;
      const sy = it.y;
      const r = it.size * (0.55 + t * 0.55);

      this.drawGlow(ctx, it.color, sx, sy, r * 2.6, t * 0.58);

      // Teardrop ghost flame + trailing wisp
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.45);
      ctx.quadraticCurveTo(sx + r * 0.95, sy - r * 0.1, sx, sy + r * 1.2);
      ctx.quadraticCurveTo(sx - r * 0.95, sy - r * 0.1, sx, sy - r * 1.45);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = it.secondaryColor ?? '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy + r * 0.1, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'frost_crystal') {
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.strokeStyle = it.color;
      ctx.fillStyle = it.secondaryColor ?? '#ffffff';
      ctx.lineWidth = 1.6;
      drawSnowCrystal(ctx, it.x, it.y, it.size * (0.65 + t * 0.45), it.angle ?? 0);
    } else if (it.kind === 'heal_cross') {
      const s = it.size * (0.6 + t * 0.5);
      const arm = s * 0.34;
      this.drawGlow(ctx, it.color, it.x, it.y, s * 2.2, t * 0.48);
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.fillStyle = it.color;
      ctx.fillRect(it.x - arm, it.y - s, arm * 2, s * 2);
      ctx.fillRect(it.x - s, it.y - arm, s * 2, arm * 2);
      ctx.fillStyle = it.secondaryColor ?? '#ffffff';
      ctx.fillRect(it.x - arm * 0.5, it.y - s * 0.65, arm, s * 1.3);
      ctx.fillRect(it.x - s * 0.65, it.y - arm * 0.5, s * 1.3, arm);
    } else if (it.kind === 'white_flash') {
      // Crisp 2-frame pure-white cel-shaded impact starburst
      const r = it.size * (0.7 + prog * 0.55);
      this.drawGlow(ctx, it.secondaryColor ?? '#ffe680', it.x, it.y, r * 1.3, t * 0.9);
      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.fillStyle = '#fffef0';
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? r : r * 0.38;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (it.kind === 'blast_sprite') {
      // Hand-drawn comic cel-shaded explosion cloud with snappy elastic pop-out
      const ease = 1 - Math.pow(1 - prog, 2.8);
      const curSize = it.size + ((it.endSize ?? it.size * 2.4) - it.size) * ease;
      const alpha = prog < 0.14 ? prog / 0.14 : Math.pow(t / 0.86, 1.35);
      const blastImg = this.getVfxSprite('blast_cloud');

      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      if (it.flip && it.flip < 0) ctx.scale(-1, 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      if (blastImg) {
        const aspect = blastImg.naturalWidth / Math.max(1, blastImg.naturalHeight);
        const w = curSize * aspect;
        const h = curSize;
        ctx.drawImage(blastImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(0, 0, curSize * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (it.kind === 'ice_spike_pop') {
      // Elastic erupting hand-drawn ice crystal cluster (pops up fast, melts cleanly)
      const popScale =
        prog < 0.14
          ? 0.15 + 0.85 * (1 - Math.pow(1 - prog / 0.14, 2.2)) + Math.sin((prog / 0.14) * Math.PI) * 0.14
          : 1.0;
      const meltAlpha = t < 0.35 ? t / 0.35 : 1.0;
      const iceImg = this.getVfxSprite('ice_cluster');

      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      const flip = it.flip ?? 1;
      ctx.scale(flip * (0.75 + popScale * 0.25), popScale);
      ctx.globalAlpha = Math.max(0, Math.min(1, meltAlpha * 0.94));

      if (iceImg) {
        const h = it.size;
        const w = h * (iceImg.naturalWidth / Math.max(1, iceImg.naturalHeight));
        ctx.drawImage(iceImg, -w * 0.5, -h * 0.88, w, h);
      } else {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(0, -it.size * 0.8);
        ctx.lineTo(7, 0);
        ctx.closePath();
        ctx.fill();
      }
    } else if (it.kind === 'void_gate_sprite') {
      // Standing dimensional void_rift_gate.webp tearing open horizontally then snapping shut
      const openX =
        prog < 0.16
          ? 0.08 + 0.92 * (1 - Math.pow(1 - prog / 0.16, 2.2)) + Math.sin((prog / 0.16) * Math.PI) * 0.15
          : t < 0.22
            ? Math.max(0.02, t / 0.22)
            : 1.0;
      const hoverY = Math.sin(animTime * 9 + it.x) * 2.5;
      const gateImg = this.getVfxSprite('void_rift_gate');

      this.drawGlow(ctx, it.color, it.x, it.y + hoverY, it.size * 0.65 * openX, Math.min(1, openX) * 0.52);

      ctx.translate(it.x, it.y + hoverY);
      const flip = it.flip ?? 1;
      ctx.scale(flip * openX, 0.92 + Math.min(1, openX) * 0.08);
      ctx.globalAlpha = Math.min(1, openX * 1.1);

      if (gateImg) {
        const h = it.size;
        const w = h * (gateImg.naturalWidth / Math.max(1, gateImg.naturalHeight));
        ctx.drawImage(gateImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = '#a84dff';
        ctx.beginPath();
        ctx.ellipse(0, 0, it.size * 0.26, it.size * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (it.kind === 'emblem_pop') {
      // Triumphant elastic pop-in golden harvest_emblem.webp with sunbeam glow & gentle rock
      const bounce =
        prog < 0.18
          ? 0.22 + 0.78 * (1 - Math.pow(1 - prog / 0.18, 2.4)) + Math.sin((prog / 0.18) * Math.PI) * 0.18
          : 1.0 + Math.sin(animTime * 7) * 0.03;
      const fadeOut = t < 0.28 ? t / 0.28 : 1.0;
      const rock = Math.sin(animTime * 8.5) * 0.075 * Math.min(1, t * 2);
      const embImg = this.getVfxSprite('harvest_emblem');

      this.drawGlow(ctx, it.color, it.x, it.y, it.size * 0.85 * bounce, fadeOut * 0.58);

      ctx.translate(it.x, it.y);
      ctx.rotate(rock);
      ctx.scale(bounce, bounce);
      ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));

      if (embImg) {
        const w = it.size;
        const h = w * (embImg.naturalHeight / Math.max(1, embImg.naturalWidth));
        ctx.drawImage(embImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(0, 0, it.size * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (it.kind === 'thunder_strike_sprite') {
      // Dramatic vertical sky-splitting thunder_strike.webp anchored at impact bottom
      const flicker = 0.72 + 0.28 * Math.sin(animTime * 85 + it.x);
      const scaleX = 0.55 + t * 0.72;
      const strikeImg = this.getVfxSprite('thunder_strike');

      this.drawGlow(ctx, '#5ed4ff', it.x, it.y - 12, 42 * t + 10, t * 0.72 * flicker);

      ctx.translate(it.x, it.y);
      const flip = it.flip ?? 1;
      ctx.scale(flip * scaleX, 1);
      ctx.globalAlpha = Math.min(1, t * 1.5) * flicker;

      if (strikeImg) {
        const h = it.size;
        const w = h * (strikeImg.naturalWidth / Math.max(1, strikeImg.naturalHeight));
        ctx.drawImage(strikeImg, -w * 0.5, -h * 0.96, w, h);
      } else {
        ctx.strokeStyle = '#7ce3ff';
        ctx.lineWidth = 6 * t;
        ctx.beginPath();
        ctx.moveTo(0, -it.size);
        ctx.lineTo(0, 0);
        ctx.stroke();
      }
    } else if (it.kind === 'thunder_burst_sprite') {
      // Comic radial thunder_burst.webp popping crisply on each chain target
      const ease = 1 - Math.pow(1 - prog, 2.6);
      const curSize = it.size + ((it.endSize ?? it.size * 2.4) - it.size) * ease;
      const flicker = 0.78 + 0.22 * Math.sin(animTime * 75 + it.y);
      const alpha = (prog < 0.14 ? prog / 0.14 : Math.pow(t / 0.86, 1.25)) * flicker;
      const burstImg = this.getVfxSprite('thunder_burst');

      this.drawGlow(ctx, '#66e0ff', it.x, it.y, curSize * 0.58, alpha * 0.55);

      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle ?? 0);
      if (it.flip && it.flip < 0) ctx.scale(-1, 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      if (burstImg) {
        const w = curSize;
        const h = curSize * (burstImg.naturalHeight / Math.max(1, burstImg.naturalWidth));
        ctx.drawImage(burstImg, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.strokeStyle = '#7ce3ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, curSize * 0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /** Enhanced projectiles with smooth flight-history trails and thunder arcs */
  public drawProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: ReadonlyArray<ProjectileState>,
    animTime: number
  ): void {
    // Prune stale trail IDs cleanly
    const activeIds = new Set<number>();
    for (const pr of projectiles) activeIds.add(pr.id);
    for (const id of this.projectileTrails.keys()) {
      if (!activeIds.has(id)) this.projectileTrails.delete(id);
    }

    for (const pr of projectiles) {
      let trail = this.projectileTrails.get(pr.id);
      if (!trail) {
        trail = [{ x: pr.x, y: pr.y }];
        this.projectileTrails.set(pr.id, trail);
      } else {
        const last = trail[trail.length - 1];
        if (Math.hypot(pr.x - last.x, pr.y - last.y) >= 3) {
          trail.push({ x: pr.x, y: pr.y });
          if (trail.length > 6) trail.shift();
        }
      }

      const ang = Math.atan2(pr.ty - pr.y, pr.tx - pr.x);
      const trailColor = pr.isThunder
        ? '#7ce3ff'
        : pr.isVenom
          ? '#5ce66e'
          : pr.team === 'player'
            ? '#ffe57a'
            : '#ff8e70';

      // Smooth tapered trajectory tail
      if (trail.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          const frac = i / trail.length;
          const p0 = trail[i - 1];
          const p1 = trail[i];
          ctx.globalAlpha = frac * (pr.isThunder ? 0.78 : pr.isVenom ? 0.72 : 0.58);
          ctx.strokeStyle = trailColor;
          ctx.lineWidth = (pr.isThunder ? 5.2 : pr.isVenom ? 4.4 : 3.6) * frac;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        // Thunder Tower crackling arc ribbon along trail
        if (pr.isThunder) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = '#e8fbff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i < trail.length; i++) {
            const pt = trail[i];
            const jitter =
              i === 0 || i === trail.length - 1
                ? 0
                : Math.sin(animTime * 48 + pr.id * 3 + i * 2.7) * 4.5;
            const jx = pt.x - Math.sin(ang) * jitter;
            const jy = pt.y + Math.cos(ang) * jitter;
            if (i === 0) ctx.moveTo(jx, jy);
            else ctx.lineTo(jx, jy);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Soft arrowhead/thunder/venom glow
      if (pr.isThunder) {
        this.drawGlow(ctx, '#66d9ff', pr.x, pr.y, 13, 0.55);
      } else if (pr.isVenom) {
        this.drawGlow(ctx, '#4ee668', pr.x, pr.y, 11, 0.48);
      }

      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);

      // Fallback short streak for brand-new frame-1 arrow
      if (trail.length < 2) {
        ctx.strokeStyle = pr.isThunder
          ? 'rgba(124, 224, 255, 0.78)'
          : pr.isVenom
            ? 'rgba(92, 230, 110, 0.75)'
            : pr.team === 'player'
              ? 'rgba(255, 232, 130, 0.65)'
              : 'rgba(255, 148, 120, 0.62)';
        ctx.lineWidth = pr.isThunder ? 4.4 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(2, 0);
        ctx.stroke();
      }

      // Arrow shaft
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();

      // Tiny feather fletching accent
      ctx.strokeStyle = pr.isThunder
        ? '#b8f2ff'
        : pr.isVenom
          ? '#a8ff80'
          : pr.team === 'player'
            ? '#fff4bd'
            : '#ffb8a6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-14, -3.5);
      ctx.moveTo(-10, 0);
      ctx.lineTo(-14, 3.5);
      ctx.stroke();

      // Crisp metallic arrowhead
      ctx.fillStyle = pr.isThunder ? '#ccf6ff' : pr.isVenom ? '#9eff6b' : '#fff5cc';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(4, -4.8);
      ctx.lineTo(4, 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Renders legacy engine.particles (excluding float_text, drawn separately on top).
   * Fixes the previously missing `snow` rendering branch!
   */
  public drawLegacyParticles(
    ctx: CanvasRenderingContext2D,
    particles: ReadonlyArray<ParticleVfx>,
    animTime: number
  ): void {
    for (const pt of particles) {
      if (pt.kind === 'float_text') continue;
      const t = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.save();
      ctx.globalAlpha = t;

      if (pt.kind === 'ring') {
        const r = pt.size * (0.45 + (1 - t) * 0.75);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 4 * t + 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'sword_clash') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation ?? 0);
        const s = pt.size * (0.75 + (1 - t) * 0.35);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6 * t + 0.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-s, -s);
        ctx.lineTo(s, s);
        ctx.moveTo(s, -s);
        ctx.lineTo(-s, s);
        ctx.stroke();
        ctx.fillStyle = pt.color;
        drawFourPointStar(ctx, 0, 0, s * 0.78);
        ctx.fill();
      } else if (pt.kind === 'snow') {
        // Fixed: proper rotating 6-point frost crystal instead of plain dot
        const rot = (pt.rotation ?? 0) + (1 - t) * 2.4 + animTime * 0.8;
        const r = pt.size * (0.65 + t * 0.45);
        ctx.strokeStyle = pt.color;
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        drawSnowCrystal(ctx, pt.x, pt.y, r, rot);
      } else if (pt.kind === 'smoke') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.2 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'meteor_fall') {
        this.drawCometMeteor(ctx, pt.x, pt.y, pt.vx, pt.vy, pt.size, false, animTime);
      } else if (pt.kind === 'lightning_arc' && pt.tx !== undefined && pt.ty !== undefined) {
        // Upgraded multi-segment jagged arc for Thunder Tower splash & legacy lightning
        const dx = pt.tx - pt.x;
        const dy = pt.ty - pt.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const segs = 4;
        const pts: Vec2[] = [];
        for (let k = 0; k <= segs; k++) {
          const u = k / segs;
          const jitter =
            k === 0 || k === segs
              ? 0
              : Math.sin(animTime * 68 + pt.x + k * 4.3) * Math.min(12, len * 0.16);
          pts.push({
            x: pt.x + dx * u + nx * jitter,
            y: pt.y + dy * u + ny * jitter,
          });
        }
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size + 1.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, pt.size * 0.5);
        ctx.stroke();
      } else if (pt.kind === 'teleport_beam' && pt.tx !== undefined && pt.ty !== undefined) {
        const cx = (pt.x + pt.tx) / 2;
        const cy = Math.min(pt.y, pt.ty) - 90;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size * t + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.quadraticCurveTo(cx, cy, pt.tx, pt.ty);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, pt.size * 0.35 * t);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * t + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Always drawn above foreground ambient so damage/status labels stay 100% crisp */
  public drawLegacyFloatTexts(
    ctx: CanvasRenderingContext2D,
    particles: ReadonlyArray<ParticleVfx>,
    spriteStore: SpriteStore = sprites
  ): void {
    for (const pt of particles) {
      if (pt.kind !== 'float_text' || !pt.text) continue;
      const t = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.save();
      ctx.globalAlpha = t;
      const iconImg = pt.iconPath ? spriteStore.getByPath(pt.iconPath) : null;
      drawCenteredIconText(
        ctx,
        pt.x,
        pt.y,
        pt.text,
        [iconImg],
        {
          font: '900 15px system-ui, sans-serif',
          fillStyle: pt.color,
          strokeStyle: INK,
          lineWidth: 4,
          iconSize: 17,
          gap: 4,
        }
      );
      ctx.restore();
    }
  }
}
