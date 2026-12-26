import {
  AiPersonality,
  BossId,
  DifficultyId,
  EliteAffixId,
  EnemyBoostConfig,
  FactionId,
  MapVariantConfig,
  RelicId,
  RelicRarity,
  SpellId,
  UniversalSpellId,
} from './types';

export type SpellLevel = 1 | 2 | 3;

export type ExpeditionAct = 1 | 2 | 3;

export type ExpeditionNodeType = 'battle' | 'elite' | 'event' | 'camp' | 'shop' | 'boss';

export type RunPhase =
  | 'starter_spell'
  | 'map'
  | 'battle'
  | 'reward'
  | 'boss_reward'
  | 'camp'
  | 'shop'
  | 'event'
  | 'summary';

export interface ExpeditionNode {
  id: string;
  act: ExpeditionAct;
  depth: number; // 1..12 within current act
  lane: number; // 0..2 left-to-right index within depth layer
  type: ExpeditionNodeType;
  mapId: string;
  mapVariant?: MapVariantConfig;
  enemyPersonalities: AiPersonality[];
  enemyFactions?: FactionId[];
  eliteAffixes?: EliteAffixId[];
  bossId?: BossId;
  title: string;
  subtitle: string;
  nextIds: string[];
  visited: boolean;
  cleared: boolean;
}

export type RewardKind =
  | 'relic'
  | 'spell_upgrade'
  | 'gold_cache'
  | 'heal_heart'
  | 'bonus_troops'
  | 'boss_cache_double_relic'
  | 'boss_cache_resonance'
  | 'boss_cache_treasury'
  | 'boss_cache_fate';

export interface RewardOption {
  id: string;
  kind: RewardKind;
  relicId?: RelicId;
  relicRarity?: RelicRarity;
  spellId?: SpellId;
  targetLevel?: SpellLevel;
  goldAmount?: number;
  healAmount?: number;
  troopAmount?: number;
  isMysteryCache?: boolean;
  title: string;
  subtitle: string;
  badge: string;
  icon: string;
}

export type ShopItemKind = 'relic' | 'spell_upgrade' | 'heal_heart' | 'bonus_troops';

export interface ShopItem {
  id: string;
  kind: ShopItemKind;
  relicId?: RelicId;
  relicRarity?: RelicRarity;
  spellId?: SpellId;
  targetLevel?: SpellLevel;
  healAmount?: number;
  troopAmount?: number;
  price: number;
  title: string;
  subtitle: string;
  icon: string;
  sold: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

export interface PendingShopState {
  nodeId: string;
  items: ShopItem[];
  rerollCost: number; // starts at 20, +10 per reroll
  rerollCount: number;
}

export interface EventChoice {
  id: string;
  label: string;
  desc: string;
  requiresMinHearts?: number;
  requiresMinGold?: number;
  disabled?: boolean;
  disabledReason?: string;
}

export interface PendingEventState {
  nodeId: string;
  eventId: string;
  title: string;
  icon: string;
  description: string;
  choices: EventChoice[];
  resolvedText?: string;
}

export interface BattleConfig {
  act: ExpeditionAct;
  faction: FactionId;
  mapId: string;
  mapVariant?: MapVariantConfig;
  difficulty: DifficultyId;
  nodeType: 'battle' | 'elite' | 'boss';
  depth: number;
  enemyPersonalities?: AiPersonality[];
  enemyFactions?: FactionId[];
  equippedSpells: SpellId[];
  spellLevels: Partial<Record<SpellId, SpellLevel>>;
  /** One-time pre-battle reinforcement added to player's first camp/node */
  bonusStartTroops?: number;
  /** Equipped relic IDs active in this battle */
  relicIds: RelicId[];
  /** Transparent enemy escalation boost */
  enemyBoost: EnemyBoostConfig;
  /** Phase 2C: Elite affixes active in this battle */
  eliteAffixes?: EliteAffixId[];
  /** Phase 2C/3: Mechanized boss encounter identifier */
  bossId?: BossId;
}

export interface RunStats {
  battlesWon: number;
  elitesWon: number;
  bossesWon: number;
  relicsCollected: number;
  retriesUsed: number;
  totalGoldEarned: number;
  totalRoadKills: number;
  totalNodesCaptured: number;
  totalElapsed: number;
}

export interface LastBattleSummary {
  nodeId: string;
  act: ExpeditionAct;
  depth: number;
  nodeType: 'battle' | 'elite' | 'boss';
  baseGold: number;
  speedBonusGold: number;
  relicBonusGold: number;
  blitzNote?: string;
  elapsed: number;
  roadKills: number;
  nodesCaptured: number;
}

export interface BossPreviewInfo {
  id: string;
  name: string;
  title: string;
  note: string;
}

export interface RunState {
  version: 2;
  runId: string;
  faction: FactionId;
  difficulty: DifficultyId;
  act: ExpeditionAct; // 1..3
  maxActs: 3;
  hearts: number; // 0..maxHearts
  maxHearts: number; // starts 3, can grow via Imperial Crown / Fate Die
  gold: number;
  depth: number; // highest cleared depth in current act (0..12)
  currentNodeId: string | null;
  phase: RunPhase;
  nodes: ExpeditionNode[];
  equippedSpells: SpellId[]; // [signature] before pick -> [signature, universal] after pick
  starterSpellChoices: UniversalSpellId[];
  spellLevels: Partial<Record<SpellId, SpellLevel>>;
  relics: RelicId[];
  elitesCleared: number;
  bossesCleared: number;
  nextBattleBonusTroops: number;
  usedEventIds: string[];
  bossPreview: BossPreviewInfo;
  pendingRewards: RewardOption[];
  pendingShop: PendingShopState | null;
  pendingEvent: PendingEventState | null;
  lastBattleSummary: LastBattleSummary | null;
  lastRewardNote?: string;
  stats: RunStats;
  outcome?: 'victory' | 'defeat';
}
