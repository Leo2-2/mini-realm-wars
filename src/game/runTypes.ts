import { AiPersonality, DifficultyId, SpellId } from './types';

export type SpellLevel = 1 | 2 | 3;

export type ExpeditionNodeType = 'battle' | 'elite' | 'event' | 'camp' | 'shop' | 'boss';

export type RunPhase = 'map' | 'battle' | 'reward' | 'camp' | 'shop' | 'event' | 'summary';

export interface ExpeditionNode {
  id: string;
  depth: number; // 1..12
  lane: number;  // 0..2 left-to-right index within depth layer
  type: ExpeditionNodeType;
  mapId: string; // 'emerald_valley' | 'twin_bridges' | 'three_crowns' ('' for non-combat nodes)
  enemyPersonalities: AiPersonality[];
  title: string;
  subtitle: string;
  nextIds: string[];
  visited: boolean;
  cleared: boolean;
}

export interface SpellLevelSpec {
  level: SpellLevel;
  baseCooldown: number;
  radius: number;
  shortDesc: string;
  upgradeDiff: string;
  duration?: number;
  recruitCount?: number;
  soldierDamage?: number;
  castleDamageHp?: number;
}

export type RewardKind = 'spell_upgrade' | 'gold_cache' | 'heal_heart' | 'bonus_troops';

export interface RewardOption {
  id: string;
  kind: RewardKind;
  spellId?: SpellId;
  targetLevel?: SpellLevel;
  goldAmount?: number;
  healAmount?: number;
  troopAmount?: number;
  title: string;
  subtitle: string;
  badge: string;
  icon: string;
}

export type ShopItemKind = 'spell_upgrade' | 'heal_heart' | 'bonus_troops' | 'relic_preview';

export interface ShopItem {
  id: string;
  kind: ShopItemKind;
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
  rerollCost: number;   // starts at 20, +10 per reroll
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
  mapId: string;
  difficulty: DifficultyId;
  nodeType: 'battle' | 'elite' | 'boss';
  depth: number;
  enemyPersonalities?: AiPersonality[];
  spellLevels: Record<SpellId, SpellLevel>;
  /** One-time pre-battle reinforcement added to player's first camp/node */
  bonusStartTroops?: number;
  /** Phase 2B/2C reserved extension hooks */
  relicIds?: string[];
  eliteAffixes?: string[];
}

export interface RunStats {
  battlesWon: number;
  elitesWon: number;
  retriesUsed: number;
  totalGoldEarned: number;
  totalRoadKills: number;
  totalNodesCaptured: number;
  totalElapsed: number;
}

export interface LastBattleSummary {
  nodeId: string;
  depth: number;
  nodeType: 'battle' | 'elite' | 'boss';
  baseGold: number;
  speedBonusGold: number;
  elapsed: number;
  roadKills: number;
  nodesCaptured: number;
}

export interface RunState {
  version: 1;
  runId: string;
  difficulty: DifficultyId;
  hearts: number;               // 0..3
  maxHearts: number;            // 3
  gold: number;
  depth: number;                // highest cleared depth 0..12
  currentNodeId: string | null;
  phase: RunPhase;
  nodes: ExpeditionNode[];
  spellLevels: Record<SpellId, SpellLevel>;
  relics: string[];             // Phase 2B reserved
  nextBattleBonusTroops: number;
  usedEventIds: string[];
  bossPreview: { id: string; name: string; title: string; note: string };
  pendingRewards: RewardOption[];
  pendingShop: PendingShopState | null;
  pendingEvent: PendingEventState | null;
  lastBattleSummary: LastBattleSummary | null;
  stats: RunStats;
  outcome?: 'victory' | 'defeat';
}
