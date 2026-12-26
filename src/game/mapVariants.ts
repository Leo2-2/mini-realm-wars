import { WORLD_WIDTH } from './constants';
import { AltarBuffType, MapBlueprint, MapVariantConfig, NodeType, TerrainTheme } from './types';

export const ACT_THEMES: Record<1 | 2 | 3, TerrainTheme> = {
  1: 'meadow',
  2: 'autumn',
  3: 'highland',
};

export const ACT_NEUTRAL_SCALE: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 1.15,
  3: 1.3,
};

const ROTATABLE_NEUTRAL_TYPES: readonly NodeType[] = ['camp', 'tower', 'fortress', 'spire'];
const ALTAR_BUFFS: readonly AltarBuffType[] = ['attack', 'speed', 'production'];

export function createMapVariantConfig(
  mapId: string,
  act: 1 | 2 | 3,
  seed: number,
  allowMirror = true
): MapVariantConfig {
  const s = Math.abs(Math.floor(seed)) >>> 0;
  const mirrorX = allowMirror ? s % 2 === 1 : false;
  const theme: TerrainTheme =
    mapId === 'eternal_winter_keep'
      ? 'boss_frost'
      : mapId === 'rift_throne'
        ? 'boss_void'
        : mapId === 'obsidian_citadel'
          ? 'boss_obsidian'
          : ACT_THEMES[act];
  const swapSeed = (s >>> 1) % 1000;
  const neutralScale = ACT_NEUTRAL_SCALE[act];
  const variantKey = `${mapId}_a${act}_m${mirrorX ? 1 : 0}_s${swapSeed}`;
  return {
    mirrorX,
    theme,
    swapSeed,
    neutralScale,
    variantKey,
  };
}

/**
 * Deterministically applies horizontal mirror, act-based terrain theme, symmetric neutral pair rotation,
 * and act-based neutral garrison scaling while strictly preserving fairness for all sides.
 */
export function applyMapVariant(base: MapBlueprint, variant?: MapVariantConfig): MapBlueprint {
  if (!variant) return base;

  const nodes = base.nodes.map((n) => ({ ...n }));
  const edges = base.edges.map((e) => ({ ...e }));

  // 1. Horizontal mirror (strict geometric symmetry across x = mapWidth / 2)
  const mapWidth = base.width ?? WORLD_WIDTH;
  if (variant.mirrorX) {
    for (const n of nodes) {
      n.x = mapWidth - n.x;
    }
    for (const e of edges) {
      if (e.curve) e.curve = -e.curve;
    }
  }

  // 2. Symmetric neutral pair type rotation (both nodes in a pair always get the exact same new type)
  if (base.symmetricNeutralPairs && base.symmetricNeutralPairs.length > 0) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    base.symmetricNeutralPairs.forEach(([idA, idB], pairIdx) => {
      const a = byId.get(idA);
      const b = byId.get(idB);
      if (!a || !b || a.team !== 'neutral' || b.team !== 'neutral') return;
      if (a.type === 'altar' || b.type === 'altar') return;
      const roll = (variant.swapSeed + pairIdx * 7) % 4;
      if (roll === 0) return; // keep blueprint default 25% of the time
      const currentIdx = ROTATABLE_NEUTRAL_TYPES.indexOf(a.type);
      const nextType =
        ROTATABLE_NEUTRAL_TYPES[(Math.max(0, currentIdx) + roll) % ROTATABLE_NEUTRAL_TYPES.length];
      a.type = nextType;
      b.type = nextType;
    });
  }

  // Rotate neutral altar buff deterministically based on swapSeed for fresh tactical priorities
  // (skip Boss Rune Seal Altars & Boss Anchor nodes so dedicated boss-fight mechanics stay intact)
  let altarIdx = 0;
  for (const n of nodes) {
    if (n.team === 'neutral' && n.type === 'altar' && !n.isBossSealAltar && !n.isBossAnchor) {
      n.altarBuff = ALTAR_BUFFS[(variant.swapSeed + altarIdx) % ALTAR_BUFFS.length];
      altarIdx++;
    }
  }

  // 3. Fair act-based neutral garrison scaling (affects neutral garrisons only)
  if (variant.neutralScale !== 1) {
    for (const n of nodes) {
      if (n.team === 'neutral') {
        n.troops = Math.max(6, Math.round(n.troops * variant.neutralScale));
      }
    }
  }

  return {
    ...base,
    theme: variant.theme,
    nodes,
    edges,
  };
}
