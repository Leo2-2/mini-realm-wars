export type TeamId = 'neutral' | 'player' | 'enemy1' | 'enemy2';

export type NodeType = 'camp' | 'tower' | 'fortress' | 'spire' | 'altar';

export type AltarBuffType = 'attack' | 'speed' | 'production';

export type DifficultyId = 'casual' | 'standard' | 'hard' | 'master';

export type AiPersonality = 'expander' | 'raider' | 'turtle';

export type SpellId = 'holy_shield' | 'meteor' | 'frost_nova';

export type TerrainTheme = 'meadow' | 'autumn' | 'highland';

export interface Vec2 {
  x: number;
  y: number;
}

export interface UnitStatsTemplate {
  label: string;
  maxHp: number;
  attack: number;
  attackSpeed: number; // swings per second
  moveSpeed: number; // logical px per second
  meleeRange: number; // logical px
}

export interface NodeState {
  id: string;
  type: NodeType;
  team: TeamId;
  x: number;
  y: number;
  level: 1 | 2 | 3;
  /** Exact total HP of all garrison soldiers inside this castle */
  garrisonHp: number;
  /** Derived troop count (garrisonHp / unitMaxHp), kept in strict sync */
  troops: number;
  altarBuff?: AltarBuffType;
  // Status timers (seconds)
  shieldTimer: number;
  frozenTimer: number;
  towerCooldown: number;
  siegeRetaliateTimer: number;
  pulseTimer: number;
  hitFlash: number;
}

export interface EdgeState {
  id: string;
  from: string;
  to: string;
  length: number;
  // Control point for slightly curved organic cartoon roads
  cx: number;
  cy: number;
  isShortcut?: boolean;
}

export type SoldierMode = 'marching' | 'fighting' | 'sieging';

export interface SoldierState {
  id: number;
  team: Exclude<TeamId, 'neutral'>;
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  /** Remaining planned nodes AFTER reaching toNodeId (for multi-hop road routing) */
  routeRest: string[];
  /** 0..1 progress from fromNodeId toward toNodeId along edge */
  progress: number;
  /** Gentle perpendicular offset along road so columns & overlapping clashes feel organic */
  lateralOffset: number;
  /** Siege ring angle around target node gate when mode === 'sieging' */
  siegeAngle: number;
  /** Current state */
  mode: SoldierMode;
  /** Individual combat attributes */
  hp: number;
  maxHp: number;
  attack: number;
  attackSpeed: number;
  attackCooldown: number;
  moveSpeed: number;
  meleeRange: number;
  /** Animation & VFX timers */
  phase: number;
  swingTimer: number;
  hitFlash: number;
  slowTimer: number;
  fromSupply: boolean;
}

export interface DispatchStreamState {
  id: number;
  team: Exclude<TeamId, 'neutral'>;
  fromNodeId: string;
  toNodeId: string;
  edgeId: string;
  routeRest: string[];
  remaining: number;
  spawnTimer: number;
  spawnIndex: number;
  fromSupply: boolean;
}

export interface SupplyLineState {
  id: string;
  team: Exclude<TeamId, 'neutral'>;
  fromNodeId: string;
  toNodeId: string;
  timer: number;
}

export interface ProjectileState {
  id: number;
  team: Exclude<TeamId, 'neutral'>;
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetSoldierId: number;
  speed: number;
  damage: number;
}

export interface PendingSpellEffect {
  id: number;
  spellId: SpellId;
  team: Exclude<TeamId, 'neutral'>;
  x: number;
  y: number;
  radius: number;
  delay: number;
  maxDelay: number;
  targetNodeId?: string;
  soldierDamage?: number;
  castleDamage?: number;
}

export interface SpellSlotState {
  id: SpellId;
  name: string;
  icon: string;
  shortDesc: string;
  baseCooldown: number;
  cooldownRemaining: number;
  color: string;
  targetMode: 'friendly_node' | 'any_point' | 'enemy_or_point';
  radius: number;
  level: 1 | 2 | 3;
}

export interface ParticleVfx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'smoke' | 'ring' | 'float_text' | 'sword_clash' | 'meteor_fall' | 'snow';
  text?: string;
  rotation?: number;
}

export type SceneryKind =
  | 'tree_oak'
  | 'tree_cluster'
  | 'pine'
  | 'bush'
  | 'rock_large'
  | 'rock_pair'
  | 'fence'
  | 'flowers';

export interface SceneryProp {
  kind: SceneryKind;
  x: number;
  y: number;
  scale: number;
  seed: number;
  flip?: boolean;
}

export interface MapNodeBlueprint {
  id: string;
  type: NodeType;
  team: TeamId;
  x: number;
  y: number;
  troops: number;
  level?: 1 | 2 | 3;
  altarBuff?: AltarBuffType;
}

export interface MapEdgeBlueprint {
  from: string;
  to: string;
  curve?: number;
  isShortcut?: boolean;
}

export interface MapBlueprint {
  id: string;
  name: string;
  modeTag: string;
  description: string;
  theme: TerrainTheme;
  enemies: Array<{ team: 'enemy1' | 'enemy2'; personality: AiPersonality }>;
  nodes: MapNodeBlueprint[];
  edges: MapEdgeBlueprint[];
}

export interface BattleStats {
  elapsed: number;
  playerSent: number;
  roadClashKills: number;
  nodesCaptured: number;
  spellsCast: number;
  upgradesDone: number;
}

export interface BattleResult {
  outcome: 'victory' | 'defeat';
  reason: string;
  stats: BattleStats;
}
