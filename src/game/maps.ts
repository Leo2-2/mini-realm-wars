import { WORLD_HEIGHT, WORLD_WIDTH } from './constants';
import { EdgeState, MapBlueprint, NodeState, SceneryProp, Vec2 } from './types';

export const MAPS: MapBlueprint[] = [
  {
    id: 'emerald_valley',
    name: '翡翠河谷',
    modeTag: '1v1 经典',
    description: '流畅曲道与中路要塞争夺，含上下魔导尖塔、神殿祭坛与侧翼近道，最适合体验半路拦截与补给线。',
    theme: 'meadow',
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 155, y: 360, troops: 24, level: 1 },
      { id: 'p_top', type: 'camp', team: 'player', x: 325, y: 175, troops: 12, level: 1 },
      { id: 'p_bot', type: 'tower', team: 'player', x: 340, y: 535, troops: 10, level: 1 },

      { id: 'm_altar', type: 'altar', team: 'neutral', x: 640, y: 145, troops: 14, altarBuff: 'attack' },
      { id: 'm_fort', type: 'fortress', team: 'neutral', x: 640, y: 360, troops: 18, level: 1 },
      { id: 'm_spire', type: 'spire', team: 'neutral', x: 640, y: 575, troops: 12, level: 1 },
      { id: 'm_west', type: 'camp', team: 'neutral', x: 465, y: 355, troops: 9, level: 1 },
      { id: 'm_east', type: 'camp', team: 'neutral', x: 815, y: 365, troops: 9, level: 1 },

      { id: 'e_top', type: 'tower', team: 'enemy1', x: 940, y: 185, troops: 10, level: 1 },
      { id: 'e_bot', type: 'camp', team: 'enemy1', x: 955, y: 545, troops: 12, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1125, y: 360, troops: 24, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_top', curve: -26 },
      { from: 'p_main', to: 'p_bot', curve: 26 },
      { from: 'p_main', to: 'm_west', curve: 12 },
      { from: 'p_top', to: 'm_west', curve: -16 },
      { from: 'p_bot', to: 'm_west', curve: 16 },
      { from: 'p_top', to: 'm_altar', curve: -32 },
      { from: 'p_bot', to: 'm_spire', curve: 32 },

      { from: 'm_west', to: 'm_fort', curve: -10 },
      { from: 'm_fort', to: 'm_east', curve: 10 },
      { from: 'm_altar', to: 'm_fort', curve: 18 },
      { from: 'm_spire', to: 'm_fort', curve: -18 },

      { from: 'm_altar', to: 'e_top', curve: -32 },
      { from: 'm_spire', to: 'e_bot', curve: 32 },
      { from: 'm_east', to: 'e_top', curve: -16 },
      { from: 'm_east', to: 'e_bot', curve: 16 },
      { from: 'm_east', to: 'e_main', curve: -12 },
      { from: 'e_top', to: 'e_main', curve: -26 },
      { from: 'e_bot', to: 'e_main', curve: 26 },
    ],
  },
  {
    id: 'twin_bridges',
    name: '双堡咽喉',
    modeTag: '1v1 攻坚',
    description: '南北两座坚石要塞锁死正面通道，中央双箭塔交叉火力网，考验连划合围与法术破局。',
    theme: 'autumn',
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    nodes: [
      { id: 'p_base', type: 'camp', team: 'player', x: 145, y: 245, troops: 22, level: 1 },
      { id: 'p_low', type: 'camp', team: 'player', x: 185, y: 505, troops: 16, level: 1 },
      { id: 'p_spire', type: 'spire', team: 'neutral', x: 355, y: 375, troops: 8, level: 1 },

      { id: 'n_fort', type: 'fortress', team: 'neutral', x: 565, y: 180, troops: 16, level: 1 },
      { id: 's_fort', type: 'fortress', team: 'neutral', x: 715, y: 540, troops: 16, level: 1 },
      { id: 'c_tower1', type: 'tower', team: 'neutral', x: 540, y: 410, troops: 11, level: 1 },
      { id: 'c_tower2', type: 'tower', team: 'neutral', x: 740, y: 310, troops: 11, level: 1 },
      { id: 'c_altar', type: 'altar', team: 'neutral', x: 640, y: 360, troops: 14, altarBuff: 'production' },

      { id: 'e_spire', type: 'spire', team: 'neutral', x: 925, y: 345, troops: 8, level: 1 },
      { id: 'e_high', type: 'camp', team: 'enemy1', x: 1095, y: 215, troops: 16, level: 1 },
      { id: 'e_base', type: 'camp', team: 'enemy1', x: 1135, y: 475, troops: 22, level: 1 },
    ],
    edges: [
      { from: 'p_base', to: 'p_low', curve: -20 },
      { from: 'p_base', to: 'p_spire', curve: 18 },
      { from: 'p_low', to: 'p_spire', curve: -18 },
      { from: 'p_base', to: 'n_fort', curve: -36 },
      { from: 'p_spire', to: 'n_fort', curve: -12 },
      { from: 'p_spire', to: 'c_tower1', curve: 14 },
      { from: 'p_low', to: 'c_tower1', curve: 26 },
      { from: 'p_low', to: 's_fort', curve: 45, isShortcut: true },

      { from: 'n_fort', to: 'c_altar', curve: -15 },
      { from: 'c_tower1', to: 'c_altar', curve: 10 },
      { from: 'c_tower2', to: 'c_altar', curve: -10 },
      { from: 's_fort', to: 'c_altar', curve: 15 },
      { from: 'n_fort', to: 'c_tower2', curve: -14 },
      { from: 'c_tower1', to: 's_fort', curve: 14 },

      { from: 'n_fort', to: 'e_high', curve: -45, isShortcut: true },
      { from: 'c_tower2', to: 'e_high', curve: -22 },
      { from: 'c_tower2', to: 'e_spire', curve: -12 },
      { from: 's_fort', to: 'e_spire', curve: 14 },
      { from: 's_fort', to: 'e_base', curve: 34 },
      { from: 'e_spire', to: 'e_high', curve: 16 },
      { from: 'e_spire', to: 'e_base', curve: -16 },
      { from: 'e_high', to: 'e_base', curve: 20 },
    ],
  },
  {
    id: 'three_crowns',
    name: '三王逐鹿',
    modeTag: '1v1v1 混战',
    description: '人类、兽人、亡灵三方同图乱斗！AI 绝不偏袒针对玩家，善用半路拦截坐山观虎斗、黄雀在后。',
    theme: 'highland',
    enemies: [
      { team: 'enemy1', personality: 'raider' },
      { team: 'enemy2', personality: 'expander' },
    ],
    nodes: [
      // Player bottom-left
      { id: 'p_home', type: 'camp', team: 'player', x: 180, y: 545, troops: 24, level: 1 },
      { id: 'p_wing', type: 'camp', team: 'player', x: 255, y: 345, troops: 11, level: 1 },

      // Enemy 1 bottom-right (Orcs)
      { id: 'e1_home', type: 'camp', team: 'enemy1', x: 1100, y: 545, troops: 24, level: 1 },
      { id: 'e1_wing', type: 'camp', team: 'enemy1', x: 1025, y: 345, troops: 11, level: 1 },

      // Enemy 2 top-center (Undead)
      { id: 'e2_home', type: 'camp', team: 'enemy2', x: 640, y: 120, troops: 24, level: 1 },
      { id: 'e2_wing', type: 'spire', team: 'enemy2', x: 640, y: 245, troops: 11, level: 1 },

      // Neutral ring & center
      { id: 'n_center', type: 'altar', team: 'neutral', x: 640, y: 405, troops: 16, altarBuff: 'speed' },
      { id: 'n_nw', type: 'fortress', team: 'neutral', x: 435, y: 215, troops: 13, level: 1 },
      { id: 'n_ne', type: 'fortress', team: 'neutral', x: 845, y: 215, troops: 13, level: 1 },
      { id: 'n_south', type: 'fortress', team: 'neutral', x: 640, y: 575, troops: 13, level: 1 },
      { id: 'n_sw', type: 'tower', team: 'neutral', x: 445, y: 475, troops: 10, level: 1 },
      { id: 'n_se', type: 'tower', team: 'neutral', x: 835, y: 475, troops: 10, level: 1 },
    ],
    edges: [
      { from: 'p_home', to: 'p_wing', curve: -20 },
      { from: 'p_home', to: 'n_sw', curve: 16 },
      { from: 'p_home', to: 'n_south', curve: 32 },
      { from: 'p_wing', to: 'n_nw', curve: -22 },
      { from: 'p_wing', to: 'n_sw', curve: 12 },

      { from: 'e1_home', to: 'e1_wing', curve: 20 },
      { from: 'e1_home', to: 'n_se', curve: -16 },
      { from: 'e1_home', to: 'n_south', curve: -32 },
      { from: 'e1_wing', to: 'n_ne', curve: 22 },
      { from: 'e1_wing', to: 'n_se', curve: -12 },

      { from: 'e2_home', to: 'e2_wing', curve: 0 },
      { from: 'e2_home', to: 'n_nw', curve: -26 },
      { from: 'e2_home', to: 'n_ne', curve: 26 },
      { from: 'e2_wing', to: 'n_nw', curve: -10 },
      { from: 'e2_wing', to: 'n_ne', curve: 10 },
      { from: 'e2_wing', to: 'n_center', curve: 0 },

      { from: 'n_nw', to: 'n_center', curve: 14 },
      { from: 'n_ne', to: 'n_center', curve: -14 },
      { from: 'n_sw', to: 'n_center', curve: -10 },
      { from: 'n_se', to: 'n_center', curve: 10 },
      { from: 'n_sw', to: 'n_south', curve: 14 },
      { from: 'n_se', to: 'n_south', curve: -14 },
      { from: 'n_south', to: 'n_center', curve: 0 },
    ],
  },
];

export function sampleQuadCurve(a: Vec2, c: Vec2, b: Vec2, t: number): Vec2 {
  const inv = 1 - t;
  return {
    x: inv * inv * a.x + 2 * inv * t * c.x + t * t * b.x,
    y: inv * inv * a.y + 2 * inv * t * c.y + t * t * b.y,
  };
}

export function estimateQuadLength(a: Vec2, c: Vec2, b: Vec2): number {
  let len = 0;
  let prev = a;
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const pt = sampleQuadCurve(a, c, b, i / steps);
    len += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    prev = pt;
  }
  return len;
}

export function buildEdgeState(
  idx: number,
  bp: MapBlueprint['edges'][number],
  nodeMap: Map<string, NodeState>
): EdgeState {
  const a = nodeMap.get(bp.from)!;
  const b = nodeMap.get(bp.to)!;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  const curve = bp.curve ?? 0;
  const cx = mx + nx * curve;
  const cy = my + ny * curve;
  return {
    id: `e_${idx}_${bp.from}_${bp.to}`,
    from: bp.from,
    to: bp.to,
    cx,
    cy,
    length: estimateQuadLength(a, { x: cx, y: cy }, b),
    isShortcut: bp.isShortcut,
  };
}

export function generateScenery(nodes: NodeState[], edges: EdgeState[], seedStr: string): SceneryProp[] {
  let seed = 1337;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const roadSamples: Vec2[] = [];
  for (const e of edges) {
    const a = nodeMap.get(e.from)!;
    const b = nodeMap.get(e.to)!;
    for (let i = 0; i <= 18; i++) {
      roadSamples.push(sampleQuadCurve(a, { x: e.cx, y: e.cy }, b, i / 18));
    }
  }

  const props: SceneryProp[] = [];
  const isClear = (
    x: number,
    y: number,
    minNodeDist: number,
    minRoadDist: number,
    minPropDist: number
  ) => {
    for (const n of nodes) {
      if (Math.hypot(x - n.x, y - n.y) < minNodeDist) return false;
    }
    for (const rp of roadSamples) {
      if (Math.hypot(x - rp.x, y - rp.y) < minRoadDist) return false;
    }
    for (const p of props) {
      if (p.kind === 'flowers') continue;
      if (Math.hypot(x - p.x, y - p.y) < minPropDist) return false;
    }
    return true;
  };

  // Layer 1: Lush perimeter forest framing (concept art Variant B box-garden look)
  const perimeterPoints: Vec2[] = [];
  // Top & bottom edges
  for (let x = 25; x <= WORLD_WIDTH - 25; x += 68) {
    // Keep top center clean enough for top HUD bar
    if (x < 340 || x > 940) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: 24 + rand() * 32 });
    } else if (rand() < 0.35) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 20, y: 18 + rand() * 16 });
    }
    perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: WORLD_HEIGHT - 16 - rand() * 34 });
  }
  // Left & right edges (extend slightly into outer bleed for seamless wide-screen forest framing)
  for (let y = 78; y <= WORLD_HEIGHT - 78; y += 72) {
    perimeterPoints.push({ x: 8 + rand() * 34, y: y + (rand() - 0.5) * 22 });
    perimeterPoints.push({ x: WORLD_WIDTH - 8 - rand() * 34, y: y + (rand() - 0.5) * 22 });
    if (rand() < 0.65) {
      perimeterPoints.push({ x: -38 + rand() * 22, y: y + (rand() - 0.5) * 28 });
      perimeterPoints.push({ x: WORLD_WIDTH + 16 + rand() * 22, y: y + (rand() - 0.5) * 28 });
    }
  }
  // Corner dense forest pockets
  const corners: Vec2[] = [
    { x: 65, y: 78 },
    { x: 118, y: 60 },
    { x: WORLD_WIDTH - 65, y: 78 },
    { x: WORLD_WIDTH - 118, y: 60 },
    { x: 70, y: WORLD_HEIGHT - 70 },
    { x: WORLD_WIDTH - 70, y: WORLD_HEIGHT - 70 },
  ];
  perimeterPoints.push(...corners);

  for (const pt of perimeterPoints) {
    const roll = rand();
    const kind: SceneryProp['kind'] =
      roll < 0.36 ? 'tree_cluster' : roll < 0.68 ? 'tree_oak' : roll < 0.88 ? 'pine' : 'bush';
    const minNode = kind === 'bush' ? 88 : 102;
    const minRoad = kind === 'bush' ? 48 : 58;
    const minProp = kind === 'bush' ? 38 : 48;
    if (isClear(pt.x, pt.y, minNode, minRoad, minProp)) {
      props.push({
        kind,
        x: pt.x,
        y: pt.y,
        scale: (kind === 'bush' ? 0.85 : 0.92) + rand() * 0.28,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
    }
  }

  // Layer 2: Rustic wooden fences tucked near friendly/neutral camps (homage to Variant B)
  for (const n of nodes) {
    if (n.type !== 'camp') continue;
    const offsets: Vec2[] = [
      { x: -64, y: 36 },
      { x: 64, y: 36 },
      { x: -58, y: -28 },
      { x: 58, y: -28 },
    ];
    for (const off of offsets) {
      const fx = n.x + off.x;
      const fy = n.y + off.y;
      if (fx < 50 || fx > WORLD_WIDTH - 50 || fy < 60 || fy > WORLD_HEIGHT - 50) continue;
      if (isClear(fx, fy, 56, 46, 42)) {
        props.push({
          kind: 'fence',
          x: fx,
          y: fy,
          scale: 0.86 + rand() * 0.16,
          seed: rand() * 100,
          flip: off.x > 0,
        });
        break;
      }
    }
  }

  // Layer 3: Interior scenic landmarks (boulders, rock pairs, accent trees & berry bushes)
  let interiorCount = 0;
  for (let attempt = 0; attempt < 260 && interiorCount < 24; attempt++) {
    const x = 90 + rand() * (WORLD_WIDTH - 180);
    const y = 78 + rand() * (WORLD_HEIGHT - 156);
    const roll = rand();
    const kind: SceneryProp['kind'] =
      roll < 0.24
        ? 'rock_large'
        : roll < 0.44
          ? 'rock_pair'
          : roll < 0.64
            ? 'bush'
            : roll < 0.84
              ? 'tree_oak'
              : 'pine';
    const isTree = kind === 'tree_oak' || kind === 'pine';
    const minN = isTree ? 108 : 88;
    const minR = isTree ? 60 : 48;
    const minP = isTree ? 64 : 52;
    if (isClear(x, y, minN, minR, minP)) {
      props.push({
        kind,
        x,
        y,
        scale: (isTree ? 0.84 : 0.78) + rand() * 0.26,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
      interiorCount++;
    }
  }

  // Layer 4: Scattered hand-drawn wildflower tufts near roads & clearings
  let flowerCount = 0;
  for (let attempt = 0; attempt < 160 && flowerCount < 22; attempt++) {
    const x = 60 + rand() * (WORLD_WIDTH - 120);
    const y = 60 + rand() * (WORLD_HEIGHT - 120);
    if (isClear(x, y, 74, 34, 24)) {
      props.push({
        kind: 'flowers',
        x,
        y,
        scale: 0.72 + rand() * 0.34,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
      flowerCount++;
    }
  }

  props.sort((a, b) => a.y - b.y);
  return props;
}
