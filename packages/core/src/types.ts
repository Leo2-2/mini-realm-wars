export type TeamId = 'neutral' | 'player' | 'enemy1' | 'enemy2';

export type NodeType = 'camp' | 'tower' | 'fortress' | 'spire' | 'altar';

export type AltarBuffType = 'attack' | 'speed' | 'production';

export type DifficultyId = 'casual' | 'standard' | 'hard' | 'master';

export type AiPersonality = 'expander' | 'raider' | 'turtle';

export type EliteAffixId = 'iron_march' | 'swift_march' | 'shadow_mage' | 'fortified_wilds';

export type FactionId = 'human' | 'elf' | 'orc' | 'undead';

export type BossId = 'frost_queen' | 'void_lord' | 'obsidian_tyrant';

export type SignatureSpellId =
  | 'holy_shield'
  | 'starfall_barrage'
  | 'blood_fury'
  | 'raise_dead';

export type SpellId =
  | SignatureSpellId
  | 'meteor'
  | 'frost_nova'
  | 'tailwind'
  | 'thorns'
  | 'void_teleport'
  | 'harvest_horn'
  | 'chain_lightning'
  | 'holy_heal';

export type UniversalSpellId = Exclude<SpellId, SignatureSpellId>;

export type SpellTargetMode =
  | 'friendly_node'
  | 'any_point'
  | 'enemy_or_point'
  | 'road_edge'
  | 'two_nodes'
  | 'instant';

export type RelicRarity = 'common' | 'rare' | 'legendary';

export type RelicArchetype =
  | 'road_clash'
  | 'supply_flood'
  | 'tower_fortress'
  | 'spell_haste'
  | 'blitz_plunder'
  | 'core';

export type RelicId =
  // Common (12)
  | 'serrated_shield'
  | 'whetstone'
  | 'swift_sandals'
  | 'vanguard_banner'
  | 'courier_bell'
  | 'war_granary'
  | 'venom_arrows'
  | 'reinforced_battlements'
  | 'arcane_hourglass'
  | 'spoils_pouch'
  | 'sapper_shovel'
  | 'march_drum'
  // Rare (7)
  | 'charge_horn'
  | 'golden_postroad'
  | 'frontline_levy'
  | 'twin_crossbow'
  | 'spell_echo'
  | 'arcane_aftershock'
  | 'opportunist_plunder'
  // Legendary (7)
  | 'battlefield_reaper'
  | 'thunder_tower_core'
  | 'chronicle_grimoire'
  | 'blitz_standard'
  | 'imperial_crown'
  | 'twin_sigil'
  | 'siege_ram';

export type TerrainTheme =
  | 'meadow'
  | 'autumn'
  | 'highland'
  | 'boss_frost'
  | 'boss_void'
  | 'boss_obsidian';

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

export interface EnemyBoostConfig {
  /** Multiplier applied to enemy unit maxHp & attack (e.g. 1.18 = +18%) */
  hpAttackMult: number;
  /** Multiplier applied to enemy node production rate (e.g. 1.12 = +12%) */
  prodMult: number;
  /** Bonus starting troops added to every enemy-owned node */
  startTroopBonus: number;
  /** Human-readable transparent HUD label */
  label: string;
  /** Escalation count k used to derive this boost */
  escalationTier: number;
}

export interface MapVariantConfig {
  mirrorX: boolean;
  theme: TerrainTheme;
  swapSeed: number;
  neutralScale: number;
  variantKey: string;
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
  towerShotCount: number;
  siegeRetaliateTimer: number;
  pulseTimer: number;
  hitFlash: number;
  /** Phase 2C/3: Boss core, Obsidian seal altar, and Void Rift anchor state */
  isBossCore?: boolean;
  isBossSealAltar?: boolean;
  isBossAnchor?: boolean;
  bossShieldLayers?: number;
  bossMaxShieldLayers?: number;
  bossShieldLayerHp?: number;
  bossShieldLayerMaxHp?: number;
  bossSealClaimed?: boolean;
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

export interface RoadBuffState {
  id: number;
  edgeId: string;
  team: Exclude<TeamId, 'neutral'>;
  remaining: number;
  maxDuration: number;
  speedBonus: number;
  immuneTowers: boolean;
  attackBonus: number;
}

export interface RoadHazardState {
  id: number;
  edgeId: string;
  team: Exclude<TeamId, 'neutral'>;
  t: number; // 0..1 along edge
  hp: number;
  maxHp: number;
  remaining: number;
  maxDuration: number;
  dps: number;
}

export interface FrozenRoadState {
  id: number;
  edgeId: string;
  remaining: number;
  maxDuration: number;
}

export interface VoidRiftState {
  id: number;
  x: number;
  y: number;
  edgeId: string;
  targetNodeId: string;
  chargeRemaining: number;
  maxCharge: number;
  spawnCount: number;
}

export interface ActiveAreaSpellState {
  id: number;
  spellId: 'starfall_barrage';
  team: Exclude<TeamId, 'neutral'>;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  maxDuration: number;
  dps: number;
  tickTimer: number;
}

export interface DeathRecord {
  x: number;
  y: number;
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  progress: number;
  time: number;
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
  /** Relic & spell combat state */
  spawnAge: number;
  chargeUsed: boolean;
  stunTimer: number;
  damageReductionTimer: number;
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
  isThunder?: boolean;
  isVenom?: boolean;
}

export interface PendingSpellEffect {
  id: number;
  spellId: SpellId | 'shadow_rain' | 'boss_meteor' | 'boss_blizzard';
  team: Exclude<TeamId, 'neutral'>;
  x: number;
  y: number;
  radius: number;
  delay: number;
  maxDelay: number;
  targetNodeId?: string;
  targetEdgeIds?: string[];
  soldierDamage?: number;
  castleDamage?: number;
  empowered?: boolean;
}

export interface SpellSlotState {
  id: SpellId;
  name: string;
  icon: string;
  shortDesc: string;
  baseCooldown: number;
  cooldownRemaining: number;
  color: string;
  targetMode: SpellTargetMode;
  radius: number;
  level: 1 | 2 | 3;
}

export interface ParticleVfx {
  x: number;
  y: number;
  tx?: number;
  ty?: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind:
    | 'spark'
    | 'smoke'
    | 'ring'
    | 'float_text'
    | 'sword_clash'
    | 'meteor_fall'
    | 'snow'
    | 'lightning_arc'
    | 'teleport_beam';
  text?: string;
  iconPath?: string;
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
  isBossCore?: boolean;
  isBossSealAltar?: boolean;
  isBossAnchor?: boolean;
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
  /** Optional logical canvas size (defaults to 1280x720; larger 16:9 maps auto-fit without panning) */
  width?: number;
  height?: number;
  enemies: Array<{ team: 'enemy1' | 'enemy2'; personality: AiPersonality }>;
  nodes: MapNodeBlueprint[];
  edges: MapEdgeBlueprint[];
  /** Paired neutral node IDs eligible for symmetric variant type rotation */
  symmetricNeutralPairs?: Array<[string, string]>;
}

export interface BattleStats {
  elapsed: number;
  playerSent: number;
  roadClashKills: number;
  nodesCaptured: number;
  spellsCast: number;
  upgradesDone: number;
  allNodesOwned?: boolean;
  bossDefeatedId?: BossId;
}

export interface BattlePeakProgress {
  isBoss: boolean;
  bossId: BossId | null;
  totalNodes: number;
  // Map control metrics (tracked on all stages, primary on Normal/Elite)
  peakPlayerNodes: number;
  peakControlRatio: number; // 0..1 (peakPlayerNodes / totalNodes)
  minEnemyNodes: number; // min count of (enemy1 | enemy2) nodes observed
  minEnemyTroops: number; // min total enemy troops (garrison + marching + streams) observed
  // Boss-specific metrics (valid when isBoss === true and bossCore exists)
  bossCoreStartTroops: number;
  bossCoreMinTroops: number;
  bossCoreMinTroopRatio: number; // 0 if captured, else min(1, bossCoreMinTroops / max(1, bossCoreStartTroops))
  bossCoreCaptured: boolean;
  bossHasShield: boolean;
  bossMaxShieldLayers: number; // 3 for obsidian_tyrant, else 0
  bossMinShieldLayers: number; // lowest bossShieldLayers reached (0..3)
  /** Normalized 0..1 single-bar breakthrough progress toward winning this battle */
  progressRatio: number;
}

export interface BattleResult {
  outcome: 'victory' | 'defeat';
  reason: string;
  stats: BattleStats;
}
