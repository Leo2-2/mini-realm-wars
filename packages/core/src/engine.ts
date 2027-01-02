import { sound } from './audio';
import {
  ALTAR_ATTACK_BONUS,
  ALTAR_PROD_BONUS,
  ALTAR_SPEED_ASPD_BONUS,
  ALTAR_SPEED_BONUS,
  FORTRESS_RETALIATION_BONUS,
  MAX_ACTIVE_SOLDIERS,
  NODE_CONFIG,
  SOLDIER_SPAWN_INTERVAL,
  SPIRE_POWER_CAP,
  SUPPLY_BATCH_SIZE,
  SUPPLY_INTERVAL,
  SUPPLY_MIN_RESERVE,
  UNIT_STATS_BY_TEAM,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import {
  EnemyFactionMap,
  FactionDefinition,
  getFactionDef,
  getTeamVisualForFaction,
  pickOpposingFactions,
} from './factions';
import { buildEdgeState, generateScenery, sampleQuadCurve } from './maps';
import { applyMapVariant } from './mapVariants';
import { createRelicRuntime, RelicRuntime } from './relics';
import { BattleConfig } from './runTypes';
import { getSpellDef, getSpellSpec, SIGNATURE_SPELL_BY_FACTION } from './spells';
import {
  ActiveAreaSpellState,
  BattlePeakProgress,
  BattleResult,
  BattleStats,
  BossId,
  DeathRecord,
  DispatchStreamState,
  EdgeState,
  EliteAffixId,
  EnemyBoostConfig,
  FactionId,
  FrozenRoadState,
  MapBlueprint,
  NodeState,
  ParticleVfx,
  PendingSpellEffect,
  ProjectileState,
  RoadBuffState,
  RoadHazardState,
  SceneryProp,
  SoldierState,
  SpellId,
  SpellSlotState,
  SupplyLineState,
  TeamId,
  UnitStatsTemplate,
  Vec2,
  VoidRiftState,
} from './types';
import { getSpireVisualSpec, VfxSystem } from './vfx';

export interface ThreatSummary {
  key: string;
  team: Exclude<TeamId, 'neutral'>;
  fromNodeId: string;
  toNodeId: string;
  edgeId: string;
  count: number;
  leadProgress: number;
}

const DEFAULT_ENEMY_BOOST: EnemyBoostConfig = {
  hpAttackMult: 1,
  prodMult: 1,
  startTroopBonus: 0,
  label: '',
  escalationTier: 0,
};

export class GameEngine {
  public map: MapBlueprint;
  public worldWidth = WORLD_WIDTH;
  public worldHeight = WORLD_HEIGHT;
  public mapCacheKey = '';
  public nodes: NodeState[] = [];
  public nodeMap = new Map<string, NodeState>();
  public edges: EdgeState[] = [];
  public edgeMap = new Map<string, EdgeState>();
  public adj = new Map<string, Array<{ to: string; edgeId: string; length: number }>>();
  public scenery: SceneryProp[] = [];

  public soldiers: SoldierState[] = [];
  public dispatchStreams: DispatchStreamState[] = [];
  public supplyLines: SupplyLineState[] = [];
  public roadBuffs: RoadBuffState[] = [];
  public roadHazards: RoadHazardState[] = [];
  public frozenRoads: FrozenRoadState[] = [];
  public voidRifts: VoidRiftState[] = [];
  public activeAreaSpells: ActiveAreaSpellState[] = [];
  public recentDeaths: DeathRecord[] = [];
  public projectiles: ProjectileState[] = [];
  public pendingSpells: PendingSpellEffect[] = [];
  public particles: ParticleVfx[] = [];
  public vfx = new VfxSystem();
  public spells: SpellSlotState[] = [];
  public activeConfig: BattleConfig | null = null;
  public playerFaction: FactionId = 'human';
  public enemyFactions: EnemyFactionMap = {};
  public relics: RelicRuntime = createRelicRuntime([]);
  public enemyBoost: EnemyBoostConfig = { ...DEFAULT_ENEMY_BOOST };
  public eliteAffixes = new Set<EliteAffixId>();
  public bossId: BossId | null = null;
  public shadowRainTimer = 15;
  public bossMeteorTimer = 16;
  public bossDualSealTimer = 0;
  public bossBlizzardTimer = 12;
  public bossRiftTimer = 11;
  public pendingAnnouncement: string | null = null;

  public harvestHornTimer = 0;
  public harvestHornBonus = 0;
  public bloodFuryTimer = 0;
  public bloodFurySpeedBonus = 0;
  public bloodFuryAttackBonus = 0;
  private undeadDeathCounter = 0;

  public paused = false;
  public speedMult: 1 | 2 = 1;
  public result: BattleResult | null = null;
  public peakProgress: BattlePeakProgress = {
    isBoss: false,
    bossId: null,
    totalNodes: 0,
    peakPlayerNodes: 0,
    peakControlRatio: 0,
    minEnemyNodes: 0,
    minEnemyTroops: 0,
    bossCoreStartTroops: 0,
    bossCoreMinTroops: 0,
    bossCoreMinTroopRatio: 1,
    bossCoreCaptured: false,
    bossHasShield: false,
    bossMaxShieldLayers: 0,
    bossMinShieldLayers: 0,
    progressRatio: 0,
  };
  public stats: BattleStats = {
    elapsed: 0,
    playerSent: 0,
    roadClashKills: 0,
    nodesCaptured: 0,
    spellsCast: 0,
    upgradesDone: 0,
  };

  private nextId = 1;
  private clashSoundCooldown = 0;
  private siegeSoundCooldown = 0;
  private shieldTextCooldown = 0;
  private poisonSlowTimers = new Map<number, number>();

  private panAt(x: number): number {
    if (this.worldWidth <= 0) return 0;
    const raw = (x / this.worldWidth - 0.5) * 1.3;
    return Math.max(-0.65, Math.min(0.65, raw));
  }

  constructor(map: MapBlueprint) {
    this.map = map;
    this.reset(map);
  }

  public getPlayerFactionDef(): FactionDefinition {
    return getFactionDef(this.playerFaction);
  }

  public getTeamFaction(team: TeamId): FactionId | null {
    if (team === 'player') return this.playerFaction;
    if (team === 'enemy1' || team === 'enemy2') {
      return this.enemyFactions[team] ?? null;
    }
    return null;
  }

  public getUnitStats(team: TeamId): UnitStatsTemplate {
    if (team === 'player') {
      return getFactionDef(this.playerFaction).unitStats;
    }
    if ((team === 'enemy1' || team === 'enemy2') && this.enemyFactions[team]) {
      return getFactionDef(this.enemyFactions[team]!).unitStats;
    }
    return UNIT_STATS_BY_TEAM[team];
  }

  public getUnitMaxHp(team: TeamId): number {
    const base = this.getUnitStats(team).maxHp;
    if (team === 'enemy1' || team === 'enemy2') {
      return base * this.enemyBoost.hpAttackMult;
    }
    return base;
  }

  public getUnitAttack(team: TeamId): number {
    const base = this.getUnitStats(team).attack;
    if (team === 'enemy1' || team === 'enemy2') {
      return base * this.enemyBoost.hpAttackMult;
    }
    return base;
  }

  public getNodeCap(node: NodeState): number {
    if (node.isBossCore && node.team !== 'player') {
      if (this.bossId === 'frost_queen') return 110;
      if (this.bossId === 'void_lord') return 125;
      return 140;
    }
    const base = NODE_CONFIG[node.type].caps[node.level - 1];
    return node.team === 'player' ? base + this.relics.nodeCapBonus : base;
  }

  public isEdgeFrozen(edgeId: string): boolean {
    return this.frozenRoads.some((fr) => fr.edgeId === edgeId && fr.remaining > 0);
  }

  public getBossCoreNode(): NodeState | null {
    return this.nodes.find((n) => n.isBossCore) ?? null;
  }

  public consumeAnnouncement(): string | null {
    const msg = this.pendingAnnouncement;
    this.pendingAnnouncement = null;
    return msg;
  }

  // ===================== Developer QA / Debug Hooks =====================

  public devForceResult(outcome: 'victory' | 'defeat'): void {
    if (this.result) return;
    this.updatePeakProgress();
    this.result = {
      outcome,
      reason: outcome === 'victory' ? '[DEV] 开发者一键胜利' : '[DEV] 开发者模拟战败',
      stats: { ...this.stats },
    };
  }

  public devResetSpellCooldowns(): void {
    for (const s of this.spells) {
      s.cooldownRemaining = 0;
    }
  }

  public devGrantPlayerTroops(amount: number): void {
    const unitHp = this.getUnitMaxHp('player');
    for (const n of this.nodes) {
      if (n.team === 'player') {
        n.garrisonHp += amount * unitHp;
        this.syncNodeTroops(n);
        n.pulseTimer = 0.35;
        this.spawnFloatText(n.x, n.y - 36, `+${amount} 兵`, '#7ef2ff', 'ui/icon_banner');
      }
    }
  }

  public devTriggerBossMeteorNow(): boolean {
    const bossCore = this.getBossCoreNode();
    if (!bossCore || bossCore.team === 'player') return false;
    if (this.bossId === 'obsidian_tyrant') {
      this.bossMeteorTimer = 0.01;
      return true;
    }
    if (this.bossId === 'frost_queen') {
      this.bossBlizzardTimer = 0.01;
      return true;
    }
    if (this.bossId === 'void_lord') {
      this.bossRiftTimer = 0.01;
      return true;
    }
    return false;
  }

  public devShatterBossShieldNow(): boolean {
    const bossCore = this.getBossCoreNode();
    if (!bossCore || bossCore.team === 'player' || (bossCore.bossShieldLayers ?? 0) <= 0) {
      return false;
    }
    this.shatterBossShieldLayer(bossCore, 'DEV 破盾测试');
    return true;
  }

  public devTriggerShadowRainNow(): boolean {
    this.eliteAffixes.add('shadow_mage');
    this.shadowRainTimer = 0.01;
    return true;
  }

  public getTowerRange(node: NodeState): number {
    const base = NODE_CONFIG.tower.towerRange![node.level - 1];
    if (node.team === 'player') {
      return base * this.relics.towerRangeMult * this.getPlayerFactionDef().towerRangeMult;
    }
    return base;
  }

  public isNextSpellEmpowered(): boolean {
    return this.relics.hasTwinSigil && this.relics.twinSigilCounter >= 3;
  }

  public reset(baseMap: MapBlueprint, config?: BattleConfig): void {
    this.activeConfig = config ?? null;
    this.playerFaction = config?.faction ?? 'human';
    this.relics = createRelicRuntime(config?.relicIds ?? []);
    this.enemyBoost = config?.enemyBoost ? { ...config.enemyBoost } : { ...DEFAULT_ENEMY_BOOST };
    this.eliteAffixes = new Set<EliteAffixId>(config?.eliteAffixes ?? []);
    this.bossId =
      config?.bossId ??
      (baseMap.id === 'obsidian_citadel'
        ? 'obsidian_tyrant'
        : baseMap.id === 'eternal_winter_keep'
          ? 'frost_queen'
          : baseMap.id === 'rift_throne'
            ? 'void_lord'
            : null);

    // Non-boss stages randomize enemy factions excluding player's faction (Boss stages keep Boss army identity)
    this.enemyFactions = {};
    if (!this.bossId) {
      const provided = (config?.enemyFactions ?? []).filter((f) => f !== this.playerFaction);
      const needed = baseMap.enemies.length;
      const resolved =
        provided.length >= needed
          ? provided.slice(0, needed)
          : pickOpposingFactions(this.playerFaction, needed);
      baseMap.enemies.forEach((e, idx) => {
        if (resolved[idx]) {
          this.enemyFactions[e.team] = resolved[idx];
        }
      });
    }
    this.shadowRainTimer = 15;
    this.bossMeteorTimer = 16;
    this.bossDualSealTimer = 0;
    this.bossBlizzardTimer = 12;
    this.bossRiftTimer = 11;
    this.pendingAnnouncement = null;

    const variantMap = applyMapVariant(baseMap, config?.mapVariant);
    const effectiveEnemies = variantMap.enemies.map((e, i) => ({
      ...e,
      personality: config?.enemyPersonalities?.[i] ?? e.personality,
    }));
    this.map = { ...variantMap, enemies: effectiveEnemies };
    this.worldWidth = this.map.width ?? WORLD_WIDTH;
    this.worldHeight = this.map.height ?? WORLD_HEIGHT;
    this.mapCacheKey =
      config?.mapVariant?.variantKey ??
      `${this.map.id}_${this.map.theme}_${this.worldWidth}x${this.worldHeight}`;

    const isObsidianBoss = this.bossId === 'obsidian_tyrant';
    this.nodes = this.map.nodes.map((n) => {
      const isEnemy = n.team === 'enemy1' || n.team === 'enemy2';
      let startTroops = isEnemy ? n.troops + this.enemyBoost.startTroopBonus : n.troops;
      if (n.team === 'neutral' && this.eliteAffixes.has('fortified_wilds')) {
        startTroops = Math.round(startTroops * 1.35);
      }
      const unitHp = this.getUnitMaxHp(n.team);
      return {
        id: n.id,
        type: n.type,
        team: n.team,
        x: n.x,
        y: n.y,
        level: n.level ?? 1,
        garrisonHp: startTroops * unitHp,
        troops: startTroops,
        altarBuff: n.altarBuff,
        shieldTimer: 0,
        frozenTimer: 0,
        towerCooldown: 0,
        towerShotCount: 0,
        siegeRetaliateTimer: 0.25,
        pulseTimer: 0,
        hitFlash: 0,
        isBossCore: n.isBossCore,
        isBossSealAltar: n.isBossSealAltar,
        isBossAnchor: n.isBossAnchor,
        bossShieldLayers: n.isBossCore && isObsidianBoss ? 3 : undefined,
        bossMaxShieldLayers: n.isBossCore && isObsidianBoss ? 3 : undefined,
        bossShieldLayerHp: n.isBossCore && isObsidianBoss ? 300 : undefined,
        bossShieldLayerMaxHp: n.isBossCore && isObsidianBoss ? 300 : undefined,
        bossSealClaimed: n.isBossSealAltar ? false : undefined,
      };
    });
    this.nodeMap = new Map(this.nodes.map((n) => [n.id, n]));
    this.edges = this.map.edges.map((e, idx) => buildEdgeState(idx, e, this.nodeMap));
    this.edgeMap = new Map(this.edges.map((e) => [e.id, e]));

    this.adj.clear();
    for (const n of this.nodes) {
      this.adj.set(n.id, []);
    }
    for (const e of this.edges) {
      this.adj.get(e.from)!.push({ to: e.to, edgeId: e.id, length: e.length });
      this.adj.get(e.to)!.push({ to: e.from, edgeId: e.id, length: e.length });
    }

    this.scenery = generateScenery(
      this.nodes,
      this.edges,
      this.mapCacheKey,
      this.worldWidth,
      this.worldHeight
    );
    this.soldiers = [];
    this.dispatchStreams = [];
    this.supplyLines = [];
    this.roadBuffs = [];
    this.roadHazards = [];
    this.frozenRoads = [];
    this.voidRifts = [];
    this.activeAreaSpells = [];
    this.recentDeaths = [];
    this.projectiles = [];
    this.pendingSpells = [];
    this.particles = [];
    this.vfx.clear();
    this.poisonSlowTimers.clear();
    this.harvestHornTimer = 0;
    this.harvestHornBonus = 0;
    this.bloodFuryTimer = 0;
    this.bloodFurySpeedBonus = 0;
    this.bloodFuryAttackBonus = 0;
    this.undeadDeathCounter = 0;

    const sigFallback = SIGNATURE_SPELL_BY_FACTION[this.playerFaction] ?? 'holy_shield';
    const equipped: SpellId[] =
      config?.equippedSpells && config.equippedSpells.length > 0
        ? config.equippedSpells
        : [sigFallback, 'meteor'];

    this.spells = equipped.map((id) => {
      const def = getSpellDef(id);
      const lv = config?.spellLevels?.[id] ?? 1;
      const spec = getSpellSpec(id, lv);
      return {
        id,
        name: def.name,
        icon: def.icon,
        shortDesc: spec.shortDesc,
        baseCooldown: spec.baseCooldown,
        cooldownRemaining: 0,
        color: def.color,
        targetMode: def.targetMode,
        radius: spec.radius,
        level: lv,
      };
    });

    this.paused = false;
    this.result = null;
    this.clashSoundCooldown = 0;
    this.siegeSoundCooldown = 0;
    this.shieldTextCooldown = 0;
    this.stats = {
      elapsed: 0,
      playerSent: 0,
      roadClashKills: 0,
      nodesCaptured: 0,
      spellsCast: 0,
      upgradesDone: 0,
    };
    this.nextId = 1;

    // Pre-battle reinforcements: one-time run bonus + C4 vanguard_banner (+10 troops)
    const totalStartBonus = (config?.bonusStartTroops ?? 0) + this.relics.startBonusTroops;
    if (totalStartBonus > 0) {
      const startNode = this.nodes.find((n) => n.team === 'player');
      if (startNode) {
        startNode.garrisonHp += totalStartBonus * this.getUnitMaxHp('player');
        this.syncNodeTroops(startNode);
        this.spawnFloatText(startNode.x, startNode.y - 44, `开局 +${totalStartBonus} 兵`, '#ffe36e', 'ui/icon_banner');
      }
    }

    this.initPeakProgress();
  }

  private initPeakProgress(): void {
    const isBoss = Boolean(this.bossId);
    const bossCore = isBoss ? this.getBossCoreNode() : null;
    const totalNodes = this.nodes.length;
    let playerNodes = 0;
    let enemyNodes = 0;
    for (const n of this.nodes) {
      if (n.team === 'player') playerNodes += 1;
      else if (n.team === 'enemy1' || n.team === 'enemy2') enemyNodes += 1;
    }
    const enemyTroops =
      this.getTeamTotalTroops('enemy1') + this.getTeamTotalTroops('enemy2');
    const bossCoreCaptured = Boolean(isBoss && bossCore && bossCore.team === 'player');
    const bossCoreStartTroops =
      isBoss && bossCore ? this.getNodeDisplayTroops(bossCore) : 0;
    const bossCoreMinTroops = bossCoreCaptured ? 0 : bossCoreStartTroops;
    const bossCoreMinTroopRatio =
      isBoss && bossCore
        ? bossCoreCaptured
          ? 0
          : Math.min(1, bossCoreMinTroops / Math.max(1, bossCoreStartTroops))
        : 1;
    const bossMaxShieldLayers =
      isBoss && bossCore ? (bossCore.bossMaxShieldLayers ?? 0) : 0;
    const bossHasShield = bossMaxShieldLayers > 0;
    const bossMinShieldLayers =
      isBoss && bossCore
        ? bossCoreCaptured
          ? 0
          : (bossCore.bossShieldLayers ?? bossMaxShieldLayers)
        : 0;

    this.peakProgress = {
      isBoss,
      bossId: this.bossId,
      totalNodes,
      peakPlayerNodes: playerNodes,
      peakControlRatio: Math.max(0, Math.min(1, playerNodes / Math.max(1, totalNodes))),
      minEnemyNodes: enemyNodes,
      minEnemyTroops: enemyTroops,
      bossCoreStartTroops,
      bossCoreMinTroops,
      bossCoreMinTroopRatio,
      bossCoreCaptured,
      bossHasShield,
      bossMaxShieldLayers,
      bossMinShieldLayers,
      progressRatio: 0,
    };
    this.updatePeakProgress();
  }

  public updatePeakProgress(): void {
    const p = this.peakProgress;
    const totalNodes = this.nodes.length;
    let playerNodes = 0;
    let enemyNodes = 0;
    for (const n of this.nodes) {
      if (n.team === 'player') playerNodes += 1;
      else if (n.team === 'enemy1' || n.team === 'enemy2') enemyNodes += 1;
    }
    const enemyTroops =
      this.getTeamTotalTroops('enemy1') + this.getTeamTotalTroops('enemy2');

    p.totalNodes = totalNodes;
    p.peakPlayerNodes = Math.max(p.peakPlayerNodes, playerNodes);
    p.peakControlRatio = Math.max(0, Math.min(1, p.peakPlayerNodes / Math.max(1, totalNodes)));
    p.minEnemyNodes = Math.min(p.minEnemyNodes, enemyNodes);
    p.minEnemyTroops = Math.min(p.minEnemyTroops, enemyTroops);

    const bossCore = p.isBoss ? this.getBossCoreNode() : null;
    if (p.isBoss && bossCore !== null) {
      if (p.bossCoreCaptured || bossCore.team === 'player') {
        p.bossCoreCaptured = true;
        p.bossCoreMinTroops = 0;
        p.bossCoreMinTroopRatio = 0;
        p.bossMinShieldLayers = 0;
        p.progressRatio = 1;
      } else {
        const currTroops = this.getNodeDisplayTroops(bossCore);
        p.bossCoreMinTroops = Math.min(p.bossCoreMinTroops, currTroops);
        p.bossCoreMinTroopRatio = Math.min(
          1,
          p.bossCoreMinTroops / Math.max(1, p.bossCoreStartTroops)
        );
        if (p.bossHasShield && p.bossMaxShieldLayers > 0) {
          p.bossMinShieldLayers = Math.min(
            p.bossMinShieldLayers,
            bossCore.bossShieldLayers ?? 0
          );
          const shieldBreakRatio =
            (p.bossMaxShieldLayers - p.bossMinShieldLayers) / p.bossMaxShieldLayers;
          const coreChipRatio = 1 - p.bossCoreMinTroopRatio;
          p.progressRatio = Math.max(0, Math.min(1, shieldBreakRatio * 0.5 + coreChipRatio * 0.5));
        } else {
          p.progressRatio = Math.max(0, Math.min(1, 1 - p.bossCoreMinTroopRatio));
        }
      }
    } else {
      p.progressRatio = Math.max(0, Math.min(1, p.peakControlRatio));
    }
  }

  private syncNodeTroops(node: NodeState): void {
    const unitHp = this.getUnitMaxHp(node.team);
    node.garrisonHp = Math.max(0, node.garrisonHp);
    node.troops = node.garrisonHp / unitHp;
  }

  public isSoldierPoisoned(soldierId: number): boolean {
    return (this.poisonSlowTimers.get(soldierId) ?? 0) > 0;
  }

  public getNodeDisplayTroops(node: NodeState): number {
    if (node.garrisonHp <= 0.01) return 0;
    return Math.max(1, Math.round(node.troops));
  }

  public getEdgeBetween(aId: string, bId: string): EdgeState | null {
    for (const e of this.edges) {
      if ((e.from === aId && e.to === bId) || (e.from === bId && e.to === aId)) {
        return e;
      }
    }
    return null;
  }

  /** Find nearest road edge to a logical world position (used by Tailwind & Thorns road-snap spells) */
  public findNearestEdge(pos: Vec2, maxDist = 55): { edge: EdgeState; dist: number; t: number } | null {
    let best: { edge: EdgeState; dist: number; t: number } | null = null;
    for (const edge of this.edges) {
      const a = this.nodeMap.get(edge.from);
      const b = this.nodeMap.get(edge.to);
      if (!a || !b) continue;
      for (let i = 2; i <= 14; i++) {
        const t = i / 16;
        const p = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, t);
        const d = Math.hypot(p.x - pos.x, p.y - pos.y);
        if (d <= maxDist && (!best || d < best.dist)) {
          best = { edge, dist: d, t };
        }
      }
    }
    return best;
  }

  public resolveDispatchRoute(
    startId: string,
    targetId: string,
    team: Exclude<TeamId, 'neutral'>
  ): { route: string[]; effectiveTargetId: string; redirected: boolean } | null {
    if (startId === targetId) return null;

    const directRoute = this.findRoute(startId, targetId, team);
    if (directRoute) {
      return { route: directRoute, effectiveTargetId: targetId, redirected: false };
    }

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const visited = new Set<string>();
    dist.set(startId, 0);

    while (visited.size < this.nodes.length) {
      let curr: string | null = null;
      let best = Infinity;
      for (const [id, d] of dist.entries()) {
        if (!visited.has(id) && d < best) {
          best = d;
          curr = id;
        }
      }
      if (!curr) break;
      if (curr === targetId) break;
      visited.add(curr);

      const neighbors = this.adj.get(curr) ?? [];
      for (const nb of neighbors) {
        if (visited.has(nb.to)) continue;
        const nbNode = this.nodeMap.get(nb.to)!;
        const edge = this.edgeMap.get(nb.edgeId)!;
        const penalty = nbNode.team === team || nb.to === targetId ? 0 : 120;
        const blockPenalty =
          this.isEdgeBlockedByEnemy(edge, curr, nb.to, team) ? 180 : 0;
        const nd = best + nb.length + penalty + blockPenalty;
        if (nd < (dist.get(nb.to) ?? Infinity)) {
          dist.set(nb.to, nd);
          prev.set(nb.to, curr);
        }
      }
    }

    if (!prev.has(targetId)) return null;
    const fullPath: string[] = [];
    let p: string | undefined = targetId;
    while (p) {
      fullPath.push(p);
      p = prev.get(p);
    }
    fullPath.reverse();

    for (let i = 1; i < fullPath.length; i++) {
      const node = this.nodeMap.get(fullPath[i])!;
      if (node.team !== team) {
        return {
          route: fullPath.slice(0, i + 1),
          effectiveTargetId: node.id,
          redirected: node.id !== targetId,
        };
      }
    }

    return { route: fullPath, effectiveTargetId: targetId, redirected: false };
  }

  public findRoute(startId: string, targetId: string, team: Exclude<TeamId, 'neutral'>): string[] | null {
    if (startId === targetId) return null;
    const direct = this.getEdgeBetween(startId, targetId);
    if (direct && !this.isEdgeBlockedByEnemy(direct, startId, targetId, team)) {
      return [startId, targetId];
    }

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const visited = new Set<string>();
    dist.set(startId, 0);

    while (visited.size < this.nodes.length) {
      let curr: string | null = null;
      let best = Infinity;
      for (const [id, d] of dist.entries()) {
        if (!visited.has(id) && d < best) {
          best = d;
          curr = id;
        }
      }
      if (!curr) break;
      if (curr === targetId) break;
      visited.add(curr);

      const neighbors = this.adj.get(curr) ?? [];
      for (const nb of neighbors) {
        if (visited.has(nb.to)) continue;
        const nbNode = this.nodeMap.get(nb.to)!;
        if (nb.to !== targetId && nbNode.team !== team) continue;
        const edge = this.edgeMap.get(nb.edgeId)!;
        if (this.isEdgeBlockedByEnemy(edge, curr, nb.to, team)) continue;

        const nd = best + nb.length;
        if (nd < (dist.get(nb.to) ?? Infinity)) {
          dist.set(nb.to, nd);
          prev.set(nb.to, curr);
        }
      }
    }

    if (!prev.has(targetId)) return null;
    const path: string[] = [];
    let p: string | undefined = targetId;
    while (p) {
      path.push(p);
      p = prev.get(p);
    }
    path.reverse();
    return path;
  }

  private isEdgeBlockedByEnemy(
    edge: EdgeState,
    fromId: string,
    toId: string,
    team: Exclude<TeamId, 'neutral'>
  ): boolean {
    const a = this.nodeMap.get(fromId);
    const b = this.nodeMap.get(toId);
    if (!a || !b) return false;
    for (let i = 2; i <= 10; i++) {
      const pt = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, i / 12);
      for (const n of this.nodes) {
        if (n.id === fromId || n.id === toId) continue;
        if (n.team === team) continue;
        if (Math.hypot(pt.x - n.x, pt.y - n.y) < NODE_CONFIG[n.type].radius + 10) {
          return true;
        }
      }
    }
    return false;
  }

  public getSoldierPosition(s: SoldierState): Vec2 {
    if (s.mode === 'sieging') {
      const target = this.nodeMap.get(s.toNodeId);
      if (target) {
        const ringR = NODE_CONFIG[target.type].radius + 8;
        return {
          x: target.x + Math.cos(s.siegeAngle) * ringR,
          y: target.y + Math.sin(s.siegeAngle) * ringR * 0.72 + 4,
        };
      }
    }
    const edge = this.edgeMap.get(s.edgeId);
    const a = this.nodeMap.get(s.fromNodeId);
    const b = this.nodeMap.get(s.toNodeId);
    if (!edge || !a || !b) return { x: 0, y: 0 };

    const p = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, s.progress);
    const p2 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, Math.min(1, s.progress + 0.02));
    const dx = p2.x - p.x;
    const dy = p2.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d;
    const ny = dx / d;
    return {
      x: p.x + nx * s.lateralOffset,
      y: p.y + ny * s.lateralOffset,
    };
  }

  public getSoldierDirection(s: SoldierState): number {
    if (s.mode === 'sieging') {
      const target = this.nodeMap.get(s.toNodeId);
      const pos = this.getSoldierPosition(s);
      if (target) return Math.atan2(target.y - pos.y, target.x - pos.x);
    }
    const edge = this.edgeMap.get(s.edgeId);
    const a = this.nodeMap.get(s.fromNodeId);
    const b = this.nodeMap.get(s.toNodeId);
    if (!edge || !a || !b) return 0;
    const p1 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, Math.max(0, s.progress - 0.01));
    const p2 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, Math.min(1, s.progress + 0.02));
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  private getEdgeDistanceFromStart(s: SoldierState, edge: EdgeState): number {
    const t = s.fromNodeId === edge.from ? s.progress : 1 - s.progress;
    return t * edge.length;
  }

  private getActiveRoadBuff(edgeId: string, team: TeamId): RoadBuffState | null {
    for (const b of this.roadBuffs) {
      if (b.edgeId === edgeId && b.team === team && b.remaining > 0) return b;
    }
    return null;
  }

  public getTeamAttackMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'attack') {
        mult += ALTAR_ATTACK_BONUS;
      }
    }
    if (team === 'player') {
      mult *= this.relics.attackMult;
      if (this.bloodFuryTimer > 0) {
        mult *= 1 + this.bloodFuryAttackBonus;
      }
    }
    return mult;
  }

  public getTeamSpeedMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'speed') {
        mult += ALTAR_SPEED_BONUS;
      }
    }
    if (team === 'player') {
      mult *= this.relics.moveSpeedMult * this.getPlayerFactionDef().moveSpeedMult;
      if (this.relics.hasBlitzStandard && this.stats.elapsed <= 45) {
        mult *= 1.25;
      }
      if (this.bloodFuryTimer > 0) {
        mult *= 1 + this.bloodFurySpeedBonus;
      }
    } else if ((team === 'enemy1' || team === 'enemy2') && this.eliteAffixes.has('swift_march')) {
      mult *= 1.2;
    }
    return mult;
  }

  public getTeamAttackSpeedMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'speed') {
        mult += ALTAR_SPEED_ASPD_BONUS;
      }
    }
    return mult;
  }

  public getTeamProdMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'production') {
        mult += ALTAR_PROD_BONUS;
      }
    }
    if (team === 'player') {
      mult += this.relics.globalProdBonus;
      if (this.harvestHornTimer > 0) {
        mult += this.harvestHornBonus;
      }
    } else if (team === 'enemy1' || team === 'enemy2') {
      mult *= this.enemyBoost.prodMult;
    }
    return mult;
  }

  public getTeamSpellHaste(team: TeamId): number {
    let haste = 0;
    const spireMult = team === 'player' ? this.relics.spireHasteMult : 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'spire' && n.frozenTimer <= 0) {
        const rates = NODE_CONFIG.spire.spireHaste!;
        haste += rates[n.level - 1] * spireMult;
      }
    }
    if (team === 'player') {
      haste += this.relics.passiveSpellHaste;
    }
    return Math.min(1.5, haste);
  }

  public getTeamSpellPower(team: TeamId): number {
    let power = 0;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'spire' && n.frozenTimer <= 0) {
        const rates = NODE_CONFIG.spire.spirePower!;
        power += rates[n.level - 1];
      }
    }
    return Math.min(SPIRE_POWER_CAP, power);
  }

  public getNodeDefenseMult(node: NodeState): number {
    if (node.isBossCore && node.team !== 'player') {
      if (this.bossId === 'frost_queen') return 1.65;
      if (this.bossId === 'void_lord') return 1.7;
      return 1.8;
    }
    const base = NODE_CONFIG[node.type].defMults[node.level - 1];
    if (node.team === 'player') {
      const facDef = this.getPlayerFactionDef().nodeDefenseBonus;
      return base * (1 + facDef + this.relics.nodeDefenseBonus);
    }
    return base;
  }

  public getUpgradeCost(node: NodeState): number {
    if (node.type === 'altar' || node.level >= 3 || node.isBossCore) return 0;
    const base = NODE_CONFIG[node.type].upgradeCosts[node.level - 1];
    if (node.team === 'player') {
      const facDiscount = this.getPlayerFactionDef().upgradeDiscount;
      const discounted = Math.ceil(
        base * (1 - facDiscount) * this.relics.upgradeDiscountMult
      );
      return this.relics.upgradeDiscountMult < 1 ? Math.max(6, discounted) : discounted;
    }
    return base;
  }

  public canUpgradeNode(node: NodeState): boolean {
    const cost = this.getUpgradeCost(node);
    return cost > 0 && node.frozenTimer <= 0 && Math.floor(node.troops) >= cost + 1;
  }

  public upgradeNode(nodeId: string, team: Exclude<TeamId, 'neutral'>): boolean {
    const node = this.nodeMap.get(nodeId);
    if (!node || node.team !== team) return false;
    if (!this.canUpgradeNode(node)) return false;

    const cost = this.getUpgradeCost(node);
    const unitHp = this.getUnitMaxHp(node.team);
    node.garrisonHp -= cost * unitHp;
    this.syncNodeTroops(node);
    node.level = (node.level + 1) as 2 | 3;
    node.pulseTimer = 0.45;
    if (team === 'player') {
      this.stats.upgradesDone++;
      sound.playUpgrade(this.panAt(node.x));
    }
    this.spawnRing(node.x, node.y, '#ffd84d', NODE_CONFIG[node.type].radius + 26, 0.48);
    this.vfx.emitUpgrade(node.x, node.y, node.level, NODE_CONFIG[node.type].radius);
    this.spawnFloatText(node.x, node.y - 36, `Lv.${node.level}!`, '#ffe36e', 'ui/icon_arcane');
    return true;
  }

  /** Standard 50% dispatch creating a continuous single-file column ("一字长龙") */
  public dispatchSquad(
    fromNodeId: string,
    targetNodeId: string,
    team: Exclude<TeamId, 'neutral'>,
    customCount?: number,
    fromSupply = false,
    freeBonusCount = 0
  ): boolean {
    if (fromNodeId === targetNodeId) return false;
    const src = this.nodeMap.get(fromNodeId);
    if (!src || src.team !== team || src.frozenTimer > 0) return false;

    const available = Math.floor(src.troops);
    const sendCount =
      customCount !== undefined
        ? Math.min(available - 1, customCount)
        : Math.floor(available * 0.5);
    if (sendCount < 1) return false;

    const route = fromSupply
      ? this.findRoute(fromNodeId, targetNodeId, team)
      : this.resolveDispatchRoute(fromNodeId, targetNodeId, team)?.route ?? null;
    if (!route || route.length < 2) return false;

    const nextHop = route[1];
    const edge = this.getEdgeBetween(fromNodeId, nextHop);
    if (!edge) return false;

    const unitHp = this.getUnitMaxHp(team);
    src.garrisonHp -= sendCount * unitHp;
    this.syncNodeTroops(src);
    src.pulseTimer = 0.22;

    const totalStreamCount = sendCount + Math.max(0, freeBonusCount);

    this.dispatchStreams.push({
      id: this.nextId++,
      team,
      fromNodeId,
      toNodeId: nextHop,
      edgeId: edge.id,
      routeRest: route.slice(2),
      remaining: totalStreamCount,
      spawnTimer: 0,
      spawnIndex: 0,
      fromSupply,
    });

    if (team === 'player') {
      this.stats.playerSent += totalStreamCount;
    }
    return true;
  }

  public hasSupplyLine(
    fromNodeId: string,
    toNodeId: string,
    team?: Exclude<TeamId, 'neutral'>
  ): boolean {
    return this.supplyLines.some(
      (l) =>
        l.fromNodeId === fromNodeId &&
        l.toNodeId === toNodeId &&
        (team === undefined || l.team === team)
    );
  }

  public setSupplyLine(fromNodeId: string, toNodeId: string, team: Exclude<TeamId, 'neutral'>): boolean {
    if (fromNodeId === toNodeId) return false;
    const src = this.nodeMap.get(fromNodeId);
    const dst = this.nodeMap.get(toNodeId);
    if (!src || !dst || src.team !== team || dst.team !== team) return false;
    if (!this.findRoute(fromNodeId, toNodeId, team)) return false;

    // Simulate resulting outgoing edges for `team` (preserving 2-node direct reverse auto-replacement)
    // and reject >=3-node directed cycles before mutating `this.supplyLines`.
    const outgoing = new Map<string, string[]>();
    for (const l of this.supplyLines) {
      if (l.team !== team) continue;
      if (l.fromNodeId === fromNodeId) continue;
      if (l.fromNodeId === toNodeId && l.toNodeId === fromNodeId) continue;
      const list = outgoing.get(l.fromNodeId);
      if (list) list.push(l.toNodeId);
      else outgoing.set(l.fromNodeId, [l.toNodeId]);
    }
    const fromList = outgoing.get(fromNodeId);
    if (fromList) fromList.push(toNodeId);
    else outgoing.set(fromNodeId, [toNodeId]);

    const visited = new Set<string>();
    const queue: string[] = [toNodeId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === fromNodeId) {
        if (team === 'player') {
          this.spawnFloatText(
            (src.x + dst.x) / 2,
            (src.y + dst.y) / 2 - 12,
            '不可形成循环补给线',
            '#ff9472',
            'ui/icon_close'
          );
        }
        return false;
      }
      if (visited.has(curr)) continue;
      visited.add(curr);
      const nexts = outgoing.get(curr);
      if (nexts) {
        for (const nxt of nexts) {
          if (!visited.has(nxt)) queue.push(nxt);
        }
      }
    }

    this.supplyLines = this.supplyLines.filter(
      (l) => !(l.fromNodeId === toNodeId && l.toNodeId === fromNodeId) && l.fromNodeId !== fromNodeId
    );
    this.supplyLines.push({
      id: `sup_${fromNodeId}_${toNodeId}`,
      team,
      fromNodeId,
      toNodeId,
      timer: 0.6,
    });
    if (team === 'player') {
      sound.playSupplyLock();
      this.spawnFloatText((src.x + dst.x) / 2, (src.y + dst.y) / 2 - 12, '补给线已建立', '#ffe678', 'ui/icon_banner');
    }
    return true;
  }

  public toggleSupplyLine(
    fromNodeId: string,
    toNodeId: string,
    team: Exclude<TeamId, 'neutral'>
  ): 'created' | 'removed' | 'none' {
    if (fromNodeId === toNodeId) return 'none';
    const existing = this.supplyLines.find(
      (l) => l.team === team && l.fromNodeId === fromNodeId && l.toNodeId === toNodeId
    );
    if (existing) {
      this.removeSupplyLine(existing.id);
      if (team === 'player') {
        const src = this.nodeMap.get(fromNodeId);
        const dst = this.nodeMap.get(toNodeId);
        sound.playSupplyCancel();
        if (src && dst) {
          this.spawnFloatText((src.x + dst.x) / 2, (src.y + dst.y) / 2 - 12, '补给线已取消', '#ff9472', 'ui/icon_close');
        }
      }
      return 'removed';
    }
    return this.setSupplyLine(fromNodeId, toNodeId, team) ? 'created' : 'none';
  }

  public removeSupplyLine(lineId: string): void {
    this.supplyLines = this.supplyLines.filter((l) => l.id !== lineId);
  }

  /** Apply universal post-cast relic hooks: Chronicle Grimoire, Spell Echo (EXEMPT from 40% floor!), Arcane Aftershock */
  private finalizeSpellCast(slot: SpellSlotState, actualCd: number, anchorPos: Vec2, wasEmpowered: boolean): void {
    let finalCd = actualCd;

    // L3: Chronicle Grimoire -> First spell cast in battle immediately refunds 60% CD
    if (this.relics.hasChronicleGrimoire && !this.relics.firstSpellUsed) {
      this.relics.firstSpellUsed = true;
      finalCd = actualCd * 0.4;
      this.spawnFloatText(anchorPos.x, anchorPos.y - 62, '时间魔典：返还 60% CD', '#ffe47a', 'relics/chronicle_grimoire');
    }

    slot.cooldownRemaining = finalCd;
    this.stats.spellsCast++;

    // Visual arcane empowerment beam from active friendly Spires to spell anchor
    const activeSpires = this.nodes.filter(
      (n) => n.team === 'player' && n.type === 'spire' && n.frozenTimer <= 0
    );
    if (activeSpires.length > 0) {
      this.vfx.emitSpireEmpowerment(activeSpires, anchorPos, this.bossId);
    }

    // L6: Twin Sigil counter progression
    if (this.relics.hasTwinSigil) {
      if (wasEmpowered) {
        this.relics.twinSigilCounter = 0;
        this.spawnRing(anchorPos.x, anchorPos.y, '#ffd84d', 110, 0.65);
        this.spawnFloatText(anchorPos.x, anchorPos.y - 80, '双生法印强化 +40%!', '#fff08a', 'ui/icon_arcane');
      } else {
        this.relics.twinSigilCounter += 1;
      }
    }

    // R5: Spell Echo -> Immediately reduce other slot's remaining CD by 5.0s (EXEMPT from 40% floor, can hit 0s!)
    if (this.relics.spellEchoReduceSec > 0) {
      let echoed = false;
      for (const other of this.spells) {
        if (other.id !== slot.id && other.cooldownRemaining > 0) {
          other.cooldownRemaining = Math.max(0, other.cooldownRemaining - this.relics.spellEchoReduceSec);
          echoed = true;
        }
      }
      if (echoed) {
        this.vfx.emitSpellEcho(anchorPos.x, anchorPos.y);
      }
    }

    // R6: Arcane Aftershock -> Every friendly node recruits +2 soldiers
    if (this.relics.aftershockRecruitPerNode > 0) {
      const addHp = this.relics.aftershockRecruitPerNode * this.getUnitMaxHp('player');
      const boosted: NodeState[] = [];
      for (const n of this.nodes) {
        if (n.team === 'player') {
          n.garrisonHp += addHp;
          this.syncNodeTroops(n);
          n.pulseTimer = Math.max(n.pulseTimer, 0.25);
          boosted.push(n);
        }
      }
      if (boosted.length > 0) {
        this.vfx.emitArcaneAftershock(boosted);
      }
    }
  }

  public castSpell(
    spellId: SpellId,
    worldPos: Vec2,
    targetNodeId?: string,
    sourceNodeId?: string
  ): { ok: boolean; msg?: string } {
    const slot = this.spells.find((s) => s.id === spellId);
    if (!slot) return { ok: false };
    if (slot.cooldownRemaining > 0.05) return { ok: false, msg: '法术冷却中' };

    const haste = this.getTeamSpellHaste('player');
    const lv1Cd = getSpellSpec(spellId, 1).baseCooldown;
    const minCd = lv1Cd * 0.4;
    const actualCd = Math.max(minCd, slot.baseCooldown / (1 + haste));

    const empowered = this.isNextSpellEmpowered();
    const spirePower = this.getTeamSpellPower('player');
    const empMult = (empowered ? 1.4 : 1.0) * (1 + spirePower);
    const spec = getSpellSpec(spellId, slot.level);

    if (spellId === 'holy_shield') {
      const node = targetNodeId
        ? this.nodeMap.get(targetNodeId)
        : this.findNearestNode(worldPos, 70, 'player');
      if (!node || node.team !== 'player') {
        return { ok: false, msg: '请选择一个己方据点释放圣光壁垒' };
      }
      const duration = (spec.duration ?? 6.0) * empMult;
      const recruit = Math.round((spec.recruitCount ?? 8) * empMult);
      node.shieldTimer = Math.max(node.shieldTimer, duration);
      node.garrisonHp += recruit * this.getUnitMaxHp('player');
      this.syncNodeTroops(node);
      node.pulseTimer = 0.45;
      this.finalizeSpellCast(slot, actualCd, { x: node.x, y: node.y }, empowered);
      sound.playSpell('holy_shield', this.panAt(node.x));
      this.vfx.emitHolyShieldCast(node.x, node.y, NODE_CONFIG[node.type].radius);
      this.spawnFloatText(node.x, node.y - 42, `圣盾 +${recruit}`, '#ffeb7a', 'spells/holy_shield');
      return { ok: true };
    }

    if (spellId === 'starfall_barrage') {
      const dur = (spec.duration ?? 4.0) * empMult;
      const dps = (spec.barrageDps ?? 18) * empMult;
      this.activeAreaSpells.push({
        id: this.nextId++,
        spellId: 'starfall_barrage',
        team: 'player',
        x: worldPos.x,
        y: worldPos.y,
        radius: slot.radius,
        remaining: dur,
        maxDuration: dur,
        dps,
        tickTimer: 0.05,
      });
      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      sound.playSpell('starfall_barrage', this.panAt(worldPos.x));
      this.spawnRing(worldPos.x, worldPos.y, '#52f5a8', slot.radius, 0.52);
      this.spawnFloatText(
        worldPos.x,
        worldPos.y - 26,
        `星陨箭雨 ${dur.toFixed(1).replace(/\.0$/, '')}s`,
        '#9bffd0',
        'spells/starfall_barrage'
      );
      return { ok: true };
    }

    if (spellId === 'blood_fury') {
      const dur = (spec.duration ?? 6.0) * empMult;
      const spdBonus = (spec.speedBonus ?? 0.3) * (empowered ? 1.2 : 1);
      const atkBonus = (spec.attackBonus ?? 0.35) * empMult;
      this.bloodFuryTimer = Math.max(this.bloodFuryTimer, dur);
      this.bloodFurySpeedBonus = Math.max(this.bloodFurySpeedBonus, spdBonus);
      this.bloodFuryAttackBonus = Math.max(this.bloodFuryAttackBonus, atkBonus);

      const anchor = this.nodes.find((n) => n.team === 'player') ?? { x: 640, y: 360 };
      this.finalizeSpellCast(slot, actualCd, { x: anchor.x, y: anchor.y }, empowered);
      sound.playSpell('blood_fury', this.panAt(anchor.x));
      const furyNodes: NodeState[] = [];
      for (const n of this.nodes) {
        if (n.team === 'player') {
          n.pulseTimer = 0.45;
          furyNodes.push(n);
        }
      }
      this.vfx.emitBloodFury(furyNodes, { x: anchor.x, y: anchor.y });
      this.spawnFloatText(
        anchor.x,
        anchor.y - 46,
        `血怒战吼 攻+${Math.round(atkBonus * 100)}% 速+${Math.round(spdBonus * 100)}%`,
        '#ff9d78',
        'spells/blood_fury'
      );
      return { ok: true };
    }

    if (spellId === 'raise_dead') {
      const radius = spec.radius;
      const minCount = spec.raiseMin ?? 6;
      const maxCount = spec.raiseMax ?? 22;
      const ratio = spec.raiseRatio ?? 0.6;
      const now = this.stats.elapsed;
      const nearbyDeaths = this.recentDeaths.filter(
        (d) => now - d.time <= 12 && Math.hypot(d.x - worldPos.x, d.y - worldPos.y) <= radius + 16
      );
      const desired = Math.round(nearbyDeaths.length * ratio * empMult);
      const spawnCount = Math.max(minCount, Math.min(maxCount, desired));

      const targetEnemyNode = this.findNearestNonPlayerNode(worldPos);
      const nearestEdgeHit = this.findNearestEdge(worldPos, 180);
      const tpl = this.getUnitStats('player');
      const unitHp = this.getUnitMaxHp('player');
      const unitAtk = this.getUnitAttack('player');

      let spawned = 0;
      for (let i = 0; i < spawnCount; i++) {
        if (this.soldiers.length >= MAX_ACTIVE_SOLDIERS) break;
        const sampleDeath = nearbyDeaths.length > 0 ? nearbyDeaths[i % nearbyDeaths.length] : null;
        const edge = sampleDeath
          ? this.edgeMap.get(sampleDeath.edgeId) ?? nearestEdgeHit?.edge ?? this.edges[0]
          : nearestEdgeHit?.edge ?? this.edges[0];
        if (!edge) break;

        let fromId = edge.from;
        let toId = edge.to;
        const nodeA = this.nodeMap.get(edge.from)!;
        const nodeB = this.nodeMap.get(edge.to)!;
        // Prefer pushing toward a non-player endpoint or toward the nearest enemy node
        if (nodeA.team !== 'player' && nodeB.team === 'player') {
          fromId = edge.to;
          toId = edge.from;
        } else if (nodeB.team !== 'player' && nodeA.team === 'player') {
          fromId = edge.from;
          toId = edge.to;
        } else if (targetEnemyNode) {
          const da = Math.hypot(nodeA.x - targetEnemyNode.x, nodeA.y - targetEnemyNode.y);
          const db = Math.hypot(nodeB.x - targetEnemyNode.x, nodeB.y - targetEnemyNode.y);
          if (da < db) {
            fromId = edge.to;
            toId = edge.from;
          }
        }

        const baseT = sampleDeath
          ? sampleDeath.fromNodeId === fromId
            ? sampleDeath.progress
            : 1 - sampleDeath.progress
          : nearestEdgeHit
            ? edge.from === fromId
              ? nearestEdgeHit.t
              : 1 - nearestEdgeHit.t
            : 0.5;
        const progress = Math.max(0.08, Math.min(0.92, baseT + (Math.random() - 0.5) * 0.14));

        const routeRest =
          targetEnemyNode && toId !== targetEnemyNode.id
            ? (this.resolveDispatchRoute(toId, targetEnemyNode.id, 'player')?.route.slice(1) ?? [])
            : [];

        this.soldiers.push({
          id: this.nextId++,
          team: 'player',
          edgeId: edge.id,
          fromNodeId: fromId,
          toNodeId: toId,
          routeRest,
          progress,
          lateralOffset: (Math.random() - 0.5) * 12,
          siegeAngle: 0,
          mode: 'marching',
          hp: unitHp,
          maxHp: unitHp,
          attack: unitAtk,
          attackSpeed: tpl.attackSpeed,
          attackCooldown: 0,
          moveSpeed: tpl.moveSpeed,
          meleeRange: tpl.meleeRange,
          spawnAge: 0,
          chargeUsed: false,
          stunTimer: 0,
          damageReductionTimer: 0,
          phase: Math.random() * Math.PI * 2,
          swingTimer: 0,
          hitFlash: 0,
          slowTimer: 0,
          fromSupply: false,
        });
        spawned++;
      }

      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      sound.playSpell('raise_dead', this.panAt(worldPos.x));
      this.vfx.emitRaiseDead(worldPos.x, worldPos.y, radius);
      this.spawnFloatText(worldPos.x, worldPos.y - 28, `亡者复苏 +${spawned} 骷髅`, '#dcb8ff', 'spells/raise_dead');
      return { ok: true };
    }

    if (spellId === 'meteor') {
      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      this.pendingSpells.push({
        id: this.nextId++,
        spellId: 'meteor',
        team: 'player',
        x: worldPos.x,
        y: worldPos.y,
        radius: slot.radius,
        delay: 0.6,
        maxDelay: 0.6,
        soldierDamage: Math.round((spec.soldierDamage ?? 45) * empMult),
        castleDamage: Math.round((spec.castleDamageHp ?? 260) * empMult),
        empowered,
      });
      this.particles.push({
        x: worldPos.x + 110,
        y: worldPos.y - 210,
        vx: -110 / 0.6,
        vy: 210 / 0.6,
        life: 0.6,
        maxLife: 0.6,
        size: empowered ? 21 : 16,
        color: '#ff6a2b',
        kind: 'meteor_fall',
      });
      return { ok: true };
    }

    if (spellId === 'frost_nova') {
      const dur = (spec.duration ?? 5.5) * empMult;
      const durLabel = dur.toFixed(1).replace(/\.0$/, '');
      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      sound.playSpell('frost_nova', this.panAt(worldPos.x));
      this.vfx.emitFrostBurst(worldPos.x, worldPos.y, slot.radius, false);

      let affected = 0;
      for (const n of this.nodes) {
        if (
          n.team !== 'player' &&
          n.team !== 'neutral' &&
          Math.hypot(n.x - worldPos.x, n.y - worldPos.y) <= slot.radius + 25
        ) {
          n.frozenTimer = Math.max(n.frozenTimer, dur);
          affected++;
          this.spawnFloatText(n.x, n.y - 40, `冰封 ${durLabel}s`, '#aef0ff', 'spells/frost_nova');
        }
      }
      for (const s of this.soldiers) {
        if (s.team !== 'player' && s.hp > 0) {
          const p = this.getSoldierPosition(s);
          if (Math.hypot(p.x - worldPos.x, p.y - worldPos.y) <= slot.radius + 16) {
            s.slowTimer = Math.max(s.slowTimer, dur);
            affected++;
          }
        }
      }
      if (affected === 0) {
        this.spawnFloatText(worldPos.x, worldPos.y - 16, '寒霜领域', '#b3f2ff', 'spells/frost_nova');
      }
      return { ok: true };
    }

    if (spellId === 'tailwind') {
      const hit = this.findNearestEdge(
        worldPos,
        Math.round(68 * Math.max(1, this.worldWidth / WORLD_WIDTH))
      );
      if (!hit) {
        return { ok: false, msg: '请点击任意道路释放疾风顺行' };
      }
      const dur = (spec.duration ?? 6.0) * empMult;
      const a = this.nodeMap.get(hit.edge.from)!;
      const b = this.nodeMap.get(hit.edge.to)!;
      const mid = sampleQuadCurve(a, { x: hit.edge.cx, y: hit.edge.cy }, b, 0.5);

      this.roadBuffs = this.roadBuffs.filter(
        (rb) => !(rb.edgeId === hit.edge.id && rb.team === 'player')
      );
      this.roadBuffs.push({
        id: this.nextId++,
        edgeId: hit.edge.id,
        team: 'player',
        remaining: dur,
        maxDuration: dur,
        speedBonus: spec.speedBonus ?? 0.8,
        immuneTowers: true,
        attackBonus: (spec.attackBonus ?? 0) * empMult,
      });

      this.finalizeSpellCast(slot, actualCd, mid, empowered);
      sound.playSpell('tailwind', this.panAt(mid.x));
      this.vfx.emitTailwindCast(mid.x, mid.y, Math.atan2(b.y - a.y, b.x - a.x));
      this.spawnFloatText(mid.x, mid.y - 24, `疾风顺行 ${dur.toFixed(1).replace(/\.0$/, '')}s`, '#8ffce0', 'spells/tailwind');
      return { ok: true };
    }

    if (spellId === 'thorns') {
      const hit = this.findNearestEdge(
        worldPos,
        Math.round(68 * Math.max(1, this.worldWidth / WORLD_WIDTH))
      );
      if (!hit) {
        return { ok: false, msg: '请点击任意道路中段立起荆棘路障' };
      }
      const dur = (spec.duration ?? 8.0) * empMult;
      const maxHp = Math.round((spec.hazardHp ?? 320) * empMult);
      const dps = (spec.hazardDps ?? 14) * empMult;
      const a = this.nodeMap.get(hit.edge.from)!;
      const b = this.nodeMap.get(hit.edge.to)!;
      const mid = sampleQuadCurve(a, { x: hit.edge.cx, y: hit.edge.cy }, b, 0.5);

      this.roadHazards = this.roadHazards.filter(
        (rh) => !(rh.edgeId === hit.edge.id && rh.team === 'player')
      );
      this.roadHazards.push({
        id: this.nextId++,
        edgeId: hit.edge.id,
        team: 'player',
        t: 0.5,
        hp: maxHp,
        maxHp,
        remaining: dur,
        maxDuration: dur,
        dps,
      });

      this.finalizeSpellCast(slot, actualCd, mid, empowered);
      sound.playSpell('thorns', this.panAt(mid.x));
      this.spawnRing(mid.x, mid.y, '#63d459', 54, 0.5);
      this.spawnFloatText(mid.x, mid.y - 24, `荆棘路障 (${maxHp}HP)`, '#9ef58e', 'spells/thorns');
      return { ok: true };
    }

    if (spellId === 'void_teleport') {
      if (!sourceNodeId || !targetNodeId) {
        return { ok: false, msg: '请先选择己方起点据点，再选择目标据点' };
      }
      if (sourceNodeId === targetNodeId) {
        return { ok: false, msg: '起点与目标据点不能相同' };
      }
      const src = this.nodeMap.get(sourceNodeId);
      const dst = this.nodeMap.get(targetNodeId);
      if (!src || src.team !== 'player') {
        return { ok: false, msg: '虚空传送的起点必须是己方据点' };
      }
      if (!dst) {
        return { ok: false, msg: '请选择有效的传送目标据点' };
      }
      const canNeutral = Boolean(spec.canTargetNeutral);
      if (dst.team !== 'player' && !(canNeutral && dst.team === 'neutral')) {
        return {
          ok: false,
          msg: canNeutral
            ? '目标必须是己方或中立据点'
            : '虚空传送 Lv.1~2 仅可传送至己方据点',
        };
      }

      const available = Math.floor(src.troops);
      if (available < 2) {
        return { ok: false, msg: '起点据点兵力不足，至少需要 2 兵' };
      }
      const ratio = Math.min(0.85, (spec.transferRatio ?? 0.5) * empMult);
      const sendCount = Math.max(1, Math.min(available - 1, Math.floor(available * ratio)));
      const unitHp = this.getUnitMaxHp('player');

      src.garrisonHp -= sendCount * unitHp;
      this.syncNodeTroops(src);
      src.pulseTimer = 0.35;

      if (dst.team === 'player') {
        dst.garrisonHp += sendCount * unitHp;
        this.syncNodeTroops(dst);
        dst.pulseTimer = 0.45;
      } else {
        // Lv.3 airborne drop onto neutral node: spawn besieging ring directly around target!
        const tpl = this.getUnitStats('player');
        const unitAtk = this.getUnitAttack('player');
        const fallbackEdge = this.edges[0]?.id ?? '';
        for (let i = 0; i < sendCount; i++) {
          const angle = (Math.PI * 2 * i) / Math.max(1, sendCount);
          this.soldiers.push({
            id: this.nextId++,
            team: 'player',
            edgeId: fallbackEdge,
            fromNodeId: src.id,
            toNodeId: dst.id,
            routeRest: [],
            progress: 1,
            lateralOffset: 0,
            siegeAngle: angle,
            mode: 'sieging',
            hp: unitHp,
            maxHp: unitHp,
            attack: unitAtk,
            attackSpeed: tpl.attackSpeed,
            attackCooldown: 0.08 + (i % 4) * 0.05,
            moveSpeed: tpl.moveSpeed,
            meleeRange: tpl.meleeRange,
            spawnAge: 0,
            chargeUsed: false,
            stunTimer: 0,
            damageReductionTimer: 0,
            phase: Math.random() * Math.PI * 2,
            swingTimer: 0,
            hitFlash: 0,
            slowTimer: 0,
            fromSupply: false,
          });
        }
      }

      this.stats.playerSent += sendCount;
      this.finalizeSpellCast(slot, actualCd, { x: dst.x, y: dst.y }, empowered);
      sound.playSpell('void_teleport', this.panAt(dst.x));
      this.vfx.emitVoidTeleport(src.x, src.y, dst.x, dst.y);
      this.spawnFloatText(dst.x, dst.y - 42, `虚空空降 +${sendCount} 兵`, '#e2b8ff', 'spells/void_teleport');
      return { ok: true };
    }

    if (spellId === 'harvest_horn') {
      const dur = (spec.duration ?? 8.0) * empMult;
      const bonus = (spec.prodBonus ?? 1.0) * empMult;
      this.harvestHornTimer = Math.max(this.harvestHornTimer, dur);
      this.harvestHornBonus = Math.max(this.harvestHornBonus, bonus);

      const anchor = this.nodes.find((n) => n.team === 'player') ?? { x: 640, y: 360 };
      this.finalizeSpellCast(slot, actualCd, { x: anchor.x, y: anchor.y }, empowered);
      sound.playSpell('harvest_horn', this.panAt(anchor.x));

      const prodNodes: NodeState[] = [];
      for (const n of this.nodes) {
        if (n.team === 'player' && NODE_CONFIG[n.type].prodRates[n.level - 1] > 0) {
          n.pulseTimer = 0.45;
          prodNodes.push(n);
        }
      }
      this.vfx.emitHarvestHorn(prodNodes, { x: anchor.x, y: anchor.y });
      this.spawnFloatText(
        anchor.x,
        anchor.y - 44,
        `丰收号角 产兵+${Math.round(bonus * 100)}% (${dur.toFixed(1).replace(/\.0$/, '')}s)`,
        '#ffe07d',
        'spells/harvest_horn'
      );
      return { ok: true };
    }

    if (spellId === 'chain_lightning') {
      const radius = spec.radius;
      let firstTarget: SoldierState | null = null;
      let bestD = radius + 16;
      for (const s of this.soldiers) {
        if (s.team === 'player' || s.hp <= 0) continue;
        const p = this.getSoldierPosition(s);
        const d = Math.hypot(p.x - worldPos.x, p.y - worldPos.y);
        if (d <= bestD) {
          bestD = d;
          firstTarget = s;
        }
      }
      if (!firstTarget) {
        return { ok: false, msg: '点击区域附近没有敌方部队，未消耗冷却' };
      }

      const maxBounces = Math.round((spec.chainBounces ?? 7) * empMult);
      const dmg = Math.round((spec.chainDamage ?? 32) * empMult);
      const stunDur =
        (spec.stunDuration ?? 1.0) * (empowered ? 1.25 : 1) * (1 + spirePower * 0.5);

      const hitIds = new Set<number>();
      const chainHops: Array<{ from: Vec2; to: Vec2 }> = [];
      let curr: SoldierState | null = firstTarget;
      let prevPos = { x: worldPos.x, y: worldPos.y };
      let hits = 0;
      let kills = 0;

      while (curr && hits < maxBounces) {
        hitIds.add(curr.id);
        const cp = this.getSoldierPosition(curr);
        chainHops.push({ from: prevPos, to: cp });

        curr.hp -= dmg;
        curr.hitFlash = 0.22;
        curr.stunTimer = Math.max(curr.stunTimer, stunDur);
        hits++;
        if (curr.hp <= 0) {
          kills++;
          this.stats.roadClashKills += 1;
        }

        prevPos = cp;
        // Find next nearest enemy within 140px
        let nextTarget: SoldierState | null = null;
        let nextBestD = 140;
        for (const cand of this.soldiers) {
          if (cand.team === 'player' || cand.hp <= 0 || hitIds.has(cand.id)) continue;
          const p = this.getSoldierPosition(cand);
          const d = Math.hypot(p.x - cp.x, p.y - cp.y);
          if (d <= nextBestD) {
            nextBestD = d;
            nextTarget = cand;
          }
        }
        curr = nextTarget;
      }

      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      sound.playSpell('chain_lightning', this.panAt(worldPos.x));
      this.vfx.emitLightningChain(chainHops, empowered);
      this.spawnRing(worldPos.x, worldPos.y, '#7cd4ff', 58, 0.42);
      this.spawnFloatText(
        worldPos.x,
        worldPos.y - 24,
        kills > 0 ? `连锁雷霆 命中${hits} 击杀${kills}` : `连锁雷霆 弹射 ${hits} 次`,
        '#a8e5ff',
        'spells/chain_lightning'
      );
      return { ok: true };
    }

    if (spellId === 'holy_heal') {
      const dur = (spec.duration ?? 4.0) * empMult;
      const nodeHeal = Math.round((spec.nodeHealTroops ?? 4) * empMult);
      this.finalizeSpellCast(slot, actualCd, worldPos, empowered);
      sound.playSpell('holy_heal', this.panAt(worldPos.x));
      this.vfx.emitHolyHeal(worldPos.x, worldPos.y, slot.radius);

      let healedSoldiers = 0;
      for (const s of this.soldiers) {
        if (s.team !== 'player' || s.hp <= 0) continue;
        const p = this.getSoldierPosition(s);
        if (Math.hypot(p.x - worldPos.x, p.y - worldPos.y) <= slot.radius + 18) {
          s.hp = s.maxHp;
          s.damageReductionTimer = Math.max(s.damageReductionTimer, dur);
          s.slowTimer = 0;
          healedSoldiers++;
        }
      }

      let healedNodes = 0;
      for (const n of this.nodes) {
        if (
          n.team === 'player' &&
          Math.hypot(n.x - worldPos.x, n.y - worldPos.y) <= slot.radius + 24
        ) {
          n.garrisonHp += nodeHeal * this.getUnitMaxHp('player');
          this.syncNodeTroops(n);
          n.pulseTimer = 0.35;
          healedNodes++;
          this.spawnFloatText(n.x, n.y - 36, `治愈 +${nodeHeal} 兵`, '#a8ffc6', 'spells/holy_heal');
        }
      }

      if (healedSoldiers > 0 || healedNodes === 0) {
        this.spawnFloatText(
          worldPos.x,
          worldPos.y - 22,
          healedSoldiers > 0 ? `圣愈 ${healedSoldiers} 兵 · 减伤护盾` : '圣愈辉光',
          '#a8ffc6',
          'spells/holy_heal'
        );
      }
      return { ok: true };
    }

    return { ok: false };
  }

  public findNearestNode(pos: Vec2, maxDist = 52, teamFilter?: TeamId): NodeState | null {
    let best: NodeState | null = null;
    let bestD = maxDist;
    for (const n of this.nodes) {
      if (teamFilter && n.team !== teamFilter) continue;
      const d = Math.hypot(n.x - pos.x, n.y - pos.y);
      if (d <= Math.max(bestD, NODE_CONFIG[n.type].radius + 12) && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  public getTeamTotalTroops(team: TeamId): number {
    let total = 0;
    for (const n of this.nodes) {
      if (n.team === team) total += this.getNodeDisplayTroops(n);
    }
    for (const s of this.soldiers) {
      if (s.team === team && s.hp > 0) total += 1;
    }
    for (const st of this.dispatchStreams) {
      if (st.team === team) total += st.remaining;
    }
    return total;
  }

  /** Aggregated marching waves for clean AI situational awareness */
  public getIncomingThreatsForTeam(defenderTeam: Exclude<TeamId, 'neutral'>): ThreatSummary[] {
    const map = new Map<string, ThreatSummary>();

    for (const s of this.soldiers) {
      if (s.team === defenderTeam || s.hp <= 0) continue;
      const target = this.nodeMap.get(s.toNodeId);
      if (!target || target.team !== defenderTeam) continue;
      const key = `${s.team}:${s.edgeId}:${s.toNodeId}`;
      const existing = map.get(key);
      const prog = s.mode === 'sieging' ? 1 : s.progress;
      if (existing) {
        existing.count += 1;
        existing.leadProgress = Math.max(existing.leadProgress, prog);
      } else {
        map.set(key, {
          key,
          team: s.team,
          fromNodeId: s.fromNodeId,
          toNodeId: s.toNodeId,
          edgeId: s.edgeId,
          count: 1,
          leadProgress: prog,
        });
      }
    }

    for (const st of this.dispatchStreams) {
      if (st.team === defenderTeam || st.remaining <= 0) continue;
      const target = this.nodeMap.get(st.toNodeId);
      if (!target || target.team !== defenderTeam) continue;
      const key = `${st.team}:${st.edgeId}:${st.toNodeId}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += st.remaining;
      } else {
        map.set(key, {
          key,
          team: st.team,
          fromNodeId: st.fromNodeId,
          toNodeId: st.toNodeId,
          edgeId: st.edgeId,
          count: st.remaining,
          leadProgress: 0.05,
        });
      }
    }

    return Array.from(map.values());
  }

  public getIncomingFriendlyCount(targetNodeId: string, team: Exclude<TeamId, 'neutral'>): number {
    let total = 0;
    for (const s of this.soldiers) {
      if (s.team === team && s.hp > 0 && s.toNodeId === targetNodeId) total += 1;
    }
    for (const st of this.dispatchStreams) {
      if (st.team === team && st.toNodeId === targetNodeId) total += st.remaining;
    }
    return total;
  }

  public isNodeUnderAttack(nodeId: string, ownerTeam: TeamId): boolean {
    return (
      this.soldiers.some((s) => s.team !== ownerTeam && s.hp > 0 && s.toNodeId === nodeId) ||
      this.dispatchStreams.some((st) => st.team !== ownerTeam && st.remaining > 0 && st.toNodeId === nodeId)
    );
  }

  public step(dt: number): void {
    if (this.paused || this.result) return;
    this.stats.elapsed += dt;
    if (this.clashSoundCooldown > 0) this.clashSoundCooldown -= dt;
    if (this.siegeSoundCooldown > 0) this.siegeSoundCooldown -= dt;
    if (this.shieldTextCooldown > 0) this.shieldTextCooldown -= dt;
    if (this.harvestHornTimer > 0) {
      this.harvestHornTimer = Math.max(0, this.harvestHornTimer - dt);
      if (this.harvestHornTimer <= 0) this.harvestHornBonus = 0;
    }
    if (this.bloodFuryTimer > 0) {
      this.bloodFuryTimer = Math.max(0, this.bloodFuryTimer - dt);
      if (this.bloodFuryTimer <= 0) {
        this.bloodFurySpeedBonus = 0;
        this.bloodFuryAttackBonus = 0;
      }
    }

    // Prune death memory older than 14 seconds (used by Undead Raise Dead)
    while (this.recentDeaths.length > 0 && this.stats.elapsed - this.recentDeaths[0].time > 14) {
      this.recentDeaths.shift();
    }

    this.updateSpells(dt);
    this.updateActiveAreaSpells(dt);
    this.updateEliteAffixes(dt);
    this.updateBossMechanics(dt);
    this.updateRoadEffects(dt);
    this.updateNodes(dt);
    this.updateSupplyLines(dt);
    this.updateDispatchStreams(dt);
    this.updateSoldiers(dt);
    this.updateSiegeRetaliation(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.vfx.step(dt);
    this.updatePeakProgress();
    this.checkVictory();
  }

  private findNearestNonPlayerNode(pos: Vec2): NodeState | null {
    let best: NodeState | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (n.team === 'player') continue;
      const d = Math.hypot(n.x - pos.x, n.y - pos.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private recordSoldierDeath(s: SoldierState, spawnedOut?: SoldierState[]): void {
    const pos = this.getSoldierPosition(s);
    this.recentDeaths.push({
      x: pos.x,
      y: pos.y,
      edgeId: s.edgeId,
      fromNodeId: s.fromNodeId,
      toNodeId: s.toNodeId,
      progress: s.progress,
      time: this.stats.elapsed,
    });

    // Undead Legion passive: every 3 deaths of ANY team raises 1 player skeleton on the spot!
    const necroThreshold = this.getPlayerFactionDef().necromancyPerDeaths;
    if (necroThreshold > 0) {
      this.undeadDeathCounter += 1;
      if (this.undeadDeathCounter >= necroThreshold) {
        this.undeadDeathCounter = 0;
        if (this.soldiers.length + (spawnedOut?.length ?? 0) < MAX_ACTIVE_SOLDIERS) {
          const tpl = this.getUnitStats('player');
          const unitHp = this.getUnitMaxHp('player');
          const unitAtk = this.getUnitAttack('player');
          const edge = this.edgeMap.get(s.edgeId) ?? this.edges[0];
          if (edge) {
            const targetEnemy = this.findNearestNonPlayerNode(pos);
            let fromId = s.fromNodeId;
            let toId = s.toNodeId;
            let progress = s.progress;
            // If dead unit was an enemy marching toward player, flip raised skeleton back toward the enemy!
            if (s.team !== 'player') {
              fromId = s.toNodeId;
              toId = s.fromNodeId;
              progress = 1 - s.progress;
            }
            const routeRest =
              targetEnemy && toId !== targetEnemy.id
                ? (this.resolveDispatchRoute(toId, targetEnemy.id, 'player')?.route.slice(1) ?? [])
                : [];
            const skel: SoldierState = {
              id: this.nextId++,
              team: 'player',
              edgeId: edge.id,
              fromNodeId: fromId,
              toNodeId: toId,
              routeRest,
              progress: Math.max(0.05, Math.min(0.95, progress)),
              lateralOffset: (Math.random() - 0.5) * 10,
              siegeAngle: s.siegeAngle,
              mode: s.mode === 'sieging' && this.nodeMap.get(toId)?.team !== 'player' ? 'sieging' : 'marching',
              hp: unitHp,
              maxHp: unitHp,
              attack: unitAtk,
              attackSpeed: tpl.attackSpeed,
              attackCooldown: 0.15,
              moveSpeed: tpl.moveSpeed,
              meleeRange: tpl.meleeRange,
              spawnAge: 0,
              chargeUsed: false,
              stunTimer: 0,
              damageReductionTimer: 0,
              phase: Math.random() * Math.PI * 2,
              swingTimer: 0,
              hitFlash: 0,
              slowTimer: 0,
              fromSupply: false,
            };
            if (spawnedOut) spawnedOut.push(skel);
            else this.soldiers.push(skel);
            this.vfx.emitNecroPassiveRaise(pos.x, pos.y);
          }
        }
      }
    }
  }

  private updateActiveAreaSpells(dt: number): void {
    for (let i = this.activeAreaSpells.length - 1; i >= 0; i--) {
      const a = this.activeAreaSpells[i];
      a.remaining -= dt;
      a.tickTimer -= dt;
      if (a.tickTimer <= 0) {
        a.tickTimer += 0.25;
        const dmg = a.dps * 0.25;
        for (const s of this.soldiers) {
          if (s.team === a.team || s.hp <= 0) continue;
          const pos = this.getSoldierPosition(s);
          if (Math.hypot(pos.x - a.x, pos.y - a.y) <= a.radius + 10) {
            s.hp -= dmg;
            s.hitFlash = 0.14;
            if (s.hp <= 0 && a.team === 'player') {
              this.stats.roadClashKills += 1;
            }
          }
        }
        // Dedicated emerald-gold Starfall falling light arrows (decoupled from lightning_arc)
        this.vfx.emitStarfallVolley(a.x, a.y, a.radius);
        sound.playStarfallTick(this.panAt(a.x));
      }
      if (a.remaining <= 0) {
        this.activeAreaSpells.splice(i, 1);
      }
    }
  }

  private updateRoadEffects(dt: number): void {
    for (let i = this.roadBuffs.length - 1; i >= 0; i--) {
      this.roadBuffs[i].remaining -= dt;
      if (this.roadBuffs[i].remaining <= 0) {
        this.roadBuffs.splice(i, 1);
      }
    }
    for (let i = this.roadHazards.length - 1; i >= 0; i--) {
      this.roadHazards[i].remaining -= dt;
      if (this.roadHazards[i].remaining <= 0 || this.roadHazards[i].hp <= 0) {
        this.roadHazards.splice(i, 1);
      }
    }
    for (let i = this.frozenRoads.length - 1; i >= 0; i--) {
      this.frozenRoads[i].remaining -= dt;
      if (this.frozenRoads[i].remaining <= 0) {
        this.frozenRoads.splice(i, 1);
      }
    }
  }

  private updateSpells(dt: number): void {
    for (const s of this.spells) {
      if (s.cooldownRemaining > 0) {
        s.cooldownRemaining = Math.max(0, s.cooldownRemaining - dt);
      }
    }

    for (let i = this.pendingSpells.length - 1; i >= 0; i--) {
      const p = this.pendingSpells[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        this.pendingSpells.splice(i, 1);
        this.applyPendingSpell(p);
      }
    }
  }

  private applyPendingSpell(p: PendingSpellEffect): void {
    if (p.spellId === 'meteor') {
      this.detonateMeteor(p);
    } else if (p.spellId === 'shadow_rain') {
      this.detonateShadowRain(p);
    } else if (p.spellId === 'boss_meteor') {
      this.detonateBossMeteor(p);
    } else if (p.spellId === 'boss_blizzard') {
      this.detonateBossBlizzard(p);
    }
  }

  private updateEliteAffixes(dt: number): void {
    if (!this.eliteAffixes.has('shadow_mage')) return;
    this.shadowRainTimer -= dt;
    if (this.shadowRainTimer > 0) return;

    // Pick densest cluster of living player soldiers on the battlefield
    const playerSoldiers = this.soldiers.filter((s) => s.team === 'player' && s.hp > 0);
    if (playerSoldiers.length === 0) {
      this.shadowRainTimer = 3;
      return;
    }

    const positions = playerSoldiers.map((s) => this.getSoldierPosition(s));
    let bestIdx = 0;
    let bestCount = -1;
    for (let i = 0; i < positions.length; i++) {
      let c = 0;
      for (let j = 0; j < positions.length; j++) {
        if (Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y) <= 92) {
          c++;
        }
      }
      if (c > bestCount) {
        bestCount = c;
        bestIdx = i;
      }
    }

    const targetPos = positions[bestIdx];
    this.shadowRainTimer = 25;
    this.pendingSpells.push({
      id: this.nextId++,
      spellId: 'shadow_rain',
      team: 'enemy1',
      x: targetPos.x,
      y: targetPos.y,
      radius: 88,
      delay: 1.4,
      maxDelay: 1.4,
      soldierDamage: 28,
    });
    this.spawnFloatText(targetPos.x, targetPos.y - 24, '暗影箭雨预警!', '#df9eff', 'affixes/shadow_mage');
    this.pendingAnnouncement = '精英词条【暗影法师】预警：1.4 秒后降下暗影箭雨！';
  }

  private detonateShadowRain(p: PendingSpellEffect): void {
    sound.playSpell('chain_lightning', this.panAt(p.x));
    this.vfx.emitShadowRainImpact(p.x, p.y, p.radius);

    const baseDmg = p.soldierDamage ?? 28;
    let hits = 0;
    let kills = 0;
    for (const s of this.soldiers) {
      if (s.team !== 'player' || s.hp <= 0) continue;
      const pos = this.getSoldierPosition(s);
      if (Math.hypot(pos.x - p.x, pos.y - p.y) <= p.radius + 10) {
        const dmg = baseDmg * this.getSoldierIncomingDamageMult(s, false);
        s.hp -= dmg;
        s.hitFlash = 0.22;
        hits++;
        if (s.hp <= 0) kills++;
      }
    }
    if (kills > 0 || hits > 0) {
      this.spawnFloatText(
        p.x,
        p.y - 18,
        kills > 0 ? `暗影箭雨 -${kills} 兵` : `暗影箭雨命中 ${hits}`,
        '#e0a6ff',
        'affixes/shadow_mage'
      );
    }
  }

  private updateBossMechanics(dt: number): void {
    const bossCore = this.getBossCoreNode();
    if (!bossCore || bossCore.team === 'player') return;

    if (this.bossId === 'frost_queen') {
      this.updateFrostQueenMechanics(dt, bossCore);
      return;
    }

    if (this.bossId === 'void_lord') {
      this.updateVoidLordMechanics(dt, bossCore);
      return;
    }

    if (this.bossId !== 'obsidian_tyrant') return;

    // Dual Rune Seal Altar resonance: holding both seal altars simultaneously shatters final shield layer
    if ((bossCore.bossShieldLayers ?? 0) > 0) {
      const sealAltars = this.nodes.filter((n) => n.isBossSealAltar);
      if (sealAltars.length >= 2 && sealAltars.every((a) => a.team === 'player')) {
        this.bossDualSealTimer += dt;
        if (this.bossDualSealTimer >= 1.2) {
          this.bossDualSealTimer = 0;
          this.vfx.emitBossResonanceStrike(
            sealAltars.map((a) => ({ x: a.x, y: a.y })),
            { x: bossCore.x, y: bossCore.y },
            'obsidian_seal'
          );
          bossCore.bossShieldLayers = 0;
          bossCore.bossShieldLayerHp = 0;
          bossCore.pulseTimer = 0.5;
          sound.playShieldShatter(true, this.panAt(bossCore.x), true);
          this.spawnRing(bossCore.x, bossCore.y, '#ffbe3d', 86, 0.65);
          this.vfx.emitBossShieldShatter(bossCore.x, bossCore.y, NODE_CONFIG[bossCore.type].radius, 0);
          this.spawnFloatText(bossCore.x, bossCore.y - 52, '双坛共鸣 · 黑曜护盾粉碎!', '#ffe47a', 'spells/chain_lightning');
          this.pendingAnnouncement = '南北双符文祭坛共鸣！黑曜护盾彻底粉碎，熔岩魔堡已失去庇护！';
        }
      } else {
        this.bossDualSealTimer = 0;
      }
    }

    // Periodic 22s Molten Meteor lock-on targeting player's highest-troop node
    // (paused while the Lava Citadel is frozen by Frost Nova!)
    if (bossCore.frozenTimer > 0) return;
    this.bossMeteorTimer -= dt;
    if (this.bossMeteorTimer <= 0) {
      const playerNodes = this.nodes.filter((n) => n.team === 'player');
      if (playerNodes.length === 0) {
        this.bossMeteorTimer = 4;
        return;
      }
      playerNodes.sort((a, b) => b.garrisonHp - a.garrisonHp);
      const target = playerNodes[0];
      this.bossMeteorTimer = 22;

      this.pendingSpells.push({
        id: this.nextId++,
        spellId: 'boss_meteor',
        team: 'enemy1',
        x: target.x,
        y: target.y,
        radius: 96,
        delay: 2.8,
        maxDelay: 2.8,
        targetNodeId: target.id,
        soldierDamage: 55,
        castleDamage: 340,
      });
      this.vfx.emitBossCastCharge(bossCore.x, bossCore.y, 'obsidian_tyrant');
      this.spawnFloatText(target.x, target.y - 44, '暴君陨石锁定 (2.8s)!', '#ff8752', 'vfx/meteor_rock');
      this.pendingAnnouncement = `黑曜暴君锁定【${NODE_CONFIG[target.type].label}】！2.8 秒后陨石坠落，可拉兵撤离或开圣光壁垒格挡！`;
    }
  }

  private updateFrostQueenMechanics(dt: number, bossCore: NodeState): void {
    if (bossCore.frozenTimer > 0) return;
    this.bossBlizzardTimer -= dt;
    if (this.bossBlizzardTimer > 0) return;

    this.bossBlizzardTimer = 20;
    // Choose 1-2 main non-shortcut roads (preferring roads with marching player troops or central choke roads)
    const candidateEdges = this.edges.filter((e) => !e.isShortcut);
    if (candidateEdges.length === 0) return;

    const scored = candidateEdges.map((e) => {
      const a = this.nodeMap.get(e.from)!;
      const b = this.nodeMap.get(e.to)!;
      const mid = sampleQuadCurve(a, { x: e.cx, y: e.cy }, b, 0.5);
      const playerCount = this.soldiers.filter(
        (s) => s.team === 'player' && s.hp > 0 && s.edgeId === e.id
      ).length;
      const centralScore = Math.max(0, 1 - Math.abs(mid.x - 640) / 560) * 3;
      const alreadyFrozen = this.isEdgeFrozen(e.id) ? -5 : 0;
      return { edge: e, mid, score: playerCount * 2.5 + centralScore + alreadyFrozen + Math.random() * 1.4 };
    });
    scored.sort((x, y) => y.score - x.score);
    const chosen = scored.slice(0, Math.min(2, scored.length));
    const anchor = chosen[0].mid;

    this.pendingSpells.push({
      id: this.nextId++,
      spellId: 'boss_blizzard',
      team: 'enemy1',
      x: anchor.x,
      y: anchor.y,
      radius: 95,
      delay: 2.0,
      maxDelay: 2.0,
      targetEdgeIds: chosen.map((c) => c.edge.id),
    });
    this.vfx.emitBossCastCharge(bossCore.x, bossCore.y, 'frost_queen');
    this.spawnFloatText(bossCore.x, bossCore.y - 52, '暴风雪降临 (2.0s)!', '#9ef0ff', 'vfx/ice_cluster');
    this.pendingAnnouncement = '霜语女王吟唱【暴风雪】！2 秒后冻结主干道 6 秒，善用侧翼近道或疾风破冰！';
  }

  private detonateBossBlizzard(p: PendingSpellEffect): void {
    sound.playSpell('frost_nova', this.panAt(p.x));
    const edgeIds = p.targetEdgeIds ?? [];
    for (const eid of edgeIds) {
      this.frozenRoads = this.frozenRoads.filter((fr) => fr.edgeId !== eid);
      this.frozenRoads.push({
        id: this.nextId++,
        edgeId: eid,
        remaining: 6.0,
        maxDuration: 6.0,
      });
      const edge = this.edgeMap.get(eid);
      if (edge) {
        const a = this.nodeMap.get(edge.from);
        const b = this.nodeMap.get(edge.to);
        if (a && b) {
          const mid = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, 0.5);
          this.vfx.emitFrostBurst(mid.x, mid.y, 76, true);
        }
      }
    }
    this.pendingAnnouncement = '暴风雪封锁主干道 6 秒：我军减速 55%，冰雪军团免疫！';
  }

  private triggerVoidAnchorBacklash(bossCore: NodeState, anchors: NodeState[]): void {
    this.voidRifts = [];
    this.bossRiftTimer = 24;
    this.vfx.emitBossResonanceStrike(
      anchors.map((a) => ({ x: a.x, y: a.y })),
      { x: bossCore.x, y: bossCore.y },
      'void_backlash'
    );
    sound.playShieldShatter(true, this.panAt(bossCore.x), true);
    const eUnitHp = this.getUnitMaxHp(bossCore.team);
    const removable = Math.max(0, bossCore.garrisonHp - eUnitHp);
    const backlashDmg = Math.min(removable, 220);
    if (backlashDmg > 0) {
      const prev = this.getNodeDisplayTroops(bossCore);
      bossCore.garrisonHp -= backlashDmg;
      this.syncNodeTroops(bossCore);
      bossCore.hitFlash = 0.35;
      const lost = Math.max(1, prev - this.getNodeDisplayTroops(bossCore));
      this.spawnFloatText(bossCore.x, bossCore.y - 52, `双锚点反噬 -${lost} 兵!`, '#e4b8ff', 'spells/chain_lightning');
    }
    bossCore.frozenTimer = Math.max(bossCore.frozenTimer, 3.5);
    this.spawnRing(bossCore.x, bossCore.y, '#c97cff', 84, 0.65);
    this.pendingAnnouncement = '南北双虚空锚点共鸣关闭裂隙！反噬重创裂隙王座并冻结 3.5 秒！';
  }

  private updateVoidLordMechanics(dt: number, bossCore: NodeState): void {
    const anchors = this.nodes.filter((n) => n.isBossAnchor);
    const playerAnchors = anchors.filter((n) => n.team === 'player');

    // Update active charging Void Rifts
    for (let i = this.voidRifts.length - 1; i >= 0; i--) {
      const rift = this.voidRifts[i];
      if (anchors.length >= 2 && playerAnchors.length >= 2) {
        this.triggerVoidAnchorBacklash(bossCore, playerAnchors);
        return;
      }
      rift.chargeRemaining -= dt;
      if (rift.chargeRemaining <= 0) {
        this.voidRifts.splice(i, 1);
        this.eruptVoidRift(rift);
      }
    }

    if (bossCore.frozenTimer > 0) return;
    this.bossRiftTimer -= dt;
    if (this.bossRiftTimer > 0) return;

    if (anchors.length >= 2 && playerAnchors.length >= 2) {
      this.triggerVoidAnchorBacklash(bossCore, playerAnchors);
      return;
    }

    // Spawn a charging Void Rift on a central road targeting nearest player node
    const playerNodes = this.nodes.filter((n) => n.team === 'player');
    if (playerNodes.length === 0) {
      this.bossRiftTimer = 4;
      return;
    }
    const centerNode = this.nodeMap.get('m_center') ?? this.nodes[Math.floor(this.nodes.length / 2)];
    playerNodes.sort(
      (a, b) =>
        Math.hypot(a.x - centerNode.x, a.y - centerNode.y) -
        Math.hypot(b.x - centerNode.x, b.y - centerNode.y)
    );
    const targetNode = playerNodes[0];

    // Find an edge connected to targetNode or nearest to center
    const connectedEdges = this.edges.filter(
      (e) => e.from === targetNode.id || e.to === targetNode.id
    );
    const riftEdge =
      connectedEdges.length > 0
        ? connectedEdges[Math.floor(Math.random() * connectedEdges.length)]
        : this.edges[0];
    const ea = this.nodeMap.get(riftEdge.from)!;
    const eb = this.nodeMap.get(riftEdge.to)!;
    const riftPos = sampleQuadCurve(ea, { x: riftEdge.cx, y: riftEdge.cy }, eb, 0.5);
    const spawnCount = playerAnchors.length === 1 ? 5 : 10;

    this.bossRiftTimer = 18;
    this.voidRifts.push({
      id: this.nextId++,
      x: riftPos.x,
      y: riftPos.y,
      edgeId: riftEdge.id,
      targetNodeId: targetNode.id,
      chargeRemaining: 3.0,
      maxCharge: 3.0,
      spawnCount,
    });
    sound.playSpell('void_teleport', this.panAt(riftPos.x));
    this.vfx.emitBossCastCharge(bossCore.x, bossCore.y, 'void_lord');
    this.spawnRing(riftPos.x, riftPos.y, '#c26bff', 66, 0.55);
    this.spawnFloatText(riftPos.x, riftPos.y - 30, `虚空裂隙充能 (3s · ${spawnCount}兵)`, '#e2b0ff', 'vfx/void_rift_gate');
    this.pendingAnnouncement = `虚空裂隙充能中，3 秒后涌出 ${spawnCount} 名突袭兵！`;
  }

  private eruptVoidRift(rift: VoidRiftState): void {
    const edge = this.edgeMap.get(rift.edgeId);
    if (!edge) return;
    const fromId = edge.from === rift.targetNodeId ? edge.to : edge.from;
    const toId = rift.targetNodeId;
    const tpl = this.getUnitStats('enemy1');
    const unitHp = this.getUnitMaxHp('enemy1');
    const unitAtk = this.getUnitAttack('enemy1');

    let spawned = 0;
    for (let i = 0; i < rift.spawnCount; i++) {
      if (this.soldiers.length >= MAX_ACTIVE_SOLDIERS) break;
      this.soldiers.push({
        id: this.nextId++,
        team: 'enemy1',
        edgeId: edge.id,
        fromNodeId: fromId,
        toNodeId: toId,
        routeRest: [],
        progress: Math.max(0.25, Math.min(0.75, 0.5 + (Math.random() - 0.5) * 0.12)),
        lateralOffset: (Math.random() - 0.5) * 12,
        siegeAngle: 0,
        mode: 'marching',
        hp: unitHp,
        maxHp: unitHp,
        attack: unitAtk,
        attackSpeed: tpl.attackSpeed,
        attackCooldown: 0,
        moveSpeed: tpl.moveSpeed,
        meleeRange: tpl.meleeRange,
        spawnAge: 0,
        chargeUsed: false,
        stunTimer: 0,
        damageReductionTimer: 0,
        phase: Math.random() * Math.PI * 2,
        swingTimer: 0,
        hitFlash: 0,
        slowTimer: 0,
        fromSupply: false,
      });
      spawned++;
    }
    sound.playSpell('void_teleport', this.panAt(rift.x));
    this.vfx.emitVoidRiftErupt(rift.x, rift.y);
    this.spawnFloatText(rift.x, rift.y - 24, `虚空突袭涌出 ${spawned} 兵!`, '#df9eff', 'vfx/void_rift_gate');
  }

  private detonateBossMeteor(p: PendingSpellEffect): void {
    sound.playSpell('meteor', this.panAt(p.x));
    this.vfx.emitMeteorImpact(p.x, p.y, p.radius, true);

    const soldierDmg = p.soldierDamage ?? 55;
    let kills = 0;
    for (const s of this.soldiers) {
      if (s.team !== 'player' || s.hp <= 0) continue;
      const pos = this.getSoldierPosition(s);
      if (Math.hypot(pos.x - p.x, pos.y - p.y) <= p.radius + 10) {
        const dmg = soldierDmg * this.getSoldierIncomingDamageMult(s, false);
        s.hp -= dmg;
        s.hitFlash = 0.24;
        if (s.hp <= 0) kills++;
      }
    }

    const castleDmg = p.castleDamage ?? 340;
    for (const n of this.nodes) {
      if (n.team !== 'player') continue;
      if (Math.hypot(n.x - p.x, n.y - p.y) <= p.radius + NODE_CONFIG[n.type].radius * 0.55) {
        if (n.shieldTimer > 0) {
          this.spawnRing(n.x, n.y, '#ffe566', 74, 0.52);
          this.spawnFloatText(n.x, n.y - 44, '圣盾完美格挡暴君陨石!', '#fff08a', 'ui/icon_shield');
          this.pendingAnnouncement = '圣光壁垒完美格挡了黑曜暴君的熔岩陨石！';
          continue;
        }
        const unitHp = this.getUnitMaxHp('player');
        const maxRemovable = Math.max(0, n.garrisonHp - unitHp);
        const dmgHp = Math.min(maxRemovable, castleDmg);
        if (dmgHp > 0) {
          const prevDisp = this.getNodeDisplayTroops(n);
          n.garrisonHp -= dmgHp;
          this.syncNodeTroops(n);
          n.hitFlash = 0.3;
          const lost = Math.max(1, prevDisp - this.getNodeDisplayTroops(n));
          this.spawnFloatText(n.x, n.y - 40, `暴君陨石 -${lost} 兵`, '#ff7759', 'vfx/meteor_rock');
        }
      }
    }
    if (kills > 0) {
      this.spawnFloatText(p.x, p.y - 18, `陨石波及 -${kills} 兵`, '#ff946b', 'vfx/meteor_rock');
    }
  }

  private shatterBossShieldLayer(bossCore: NodeState, reason: string, sourceNode?: NodeState): void {
    const layers = bossCore.bossShieldLayers ?? 0;
    if (layers <= 0) return;
    const nextLayers = Math.max(0, layers - 1);
    bossCore.bossShieldLayers = nextLayers;
    bossCore.bossShieldLayerHp = nextLayers > 0 ? (bossCore.bossShieldLayerMaxHp ?? 300) : 0;
    bossCore.pulseTimer = 0.45;
    bossCore.hitFlash = 0.25;

    if (sourceNode) {
      this.vfx.emitBossResonanceStrike(
        [{ x: sourceNode.x, y: sourceNode.y }],
        { x: bossCore.x, y: bossCore.y },
        'obsidian_seal'
      );
    }

    sound.playShieldShatter(nextLayers === 0, this.panAt(bossCore.x));
    this.spawnRing(bossCore.x, bossCore.y, '#ff9a36', 82, 0.58);
    this.vfx.emitBossShieldShatter(
      bossCore.x,
      bossCore.y,
      NODE_CONFIG[bossCore.type].radius,
      nextLayers
    );
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * 110;
      this.particles.push({
        x: bossCore.x,
        y: bossCore.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45,
        maxLife: 0.45,
        size: 5.5,
        color: i % 2 === 0 ? '#ff6a2b' : '#ffe066',
        kind: 'spark',
      });
    }

    if (nextLayers === 0) {
      this.spawnFloatText(bossCore.x, bossCore.y - 52, `${reason} · 黑曜护盾彻底粉碎!`, '#ffe47a', 'vfx/blast_cloud');
      this.pendingAnnouncement = `${reason}！熔岩魔堡黑曜护盾彻底粉碎，全军总攻！`;
    } else {
      this.spawnFloatText(
        bossCore.x,
        bossCore.y - 52,
        `${reason} · 护盾剩 ${nextLayers} 层`,
        '#ffb85c',
        'vfx/blast_cloud'
      );
      this.pendingAnnouncement = `${reason}！黑曜护盾碎裂，剩余 ${nextLayers}/${bossCore.bossMaxShieldLayers ?? 3} 层！`;
    }
    this.updatePeakProgress();
  }

  private applyBossCoreDamage(target: NodeState, rawDmg: number): number {
    if (!target.isBossCore || target.team === 'player') return rawDmg;
    const layers = target.bossShieldLayers ?? 0;
    if (layers <= 0) return rawDmg;

    const reduction = Math.min(0.75, layers * 0.25);
    const shieldHp = (target.bossShieldLayerHp ?? 300) - rawDmg;
    if (shieldHp <= 0) {
      this.shatterBossShieldLayer(target, '强攻破盾');
    } else {
      target.bossShieldLayerHp = shieldHp;
    }
    return rawDmg * (1 - reduction);
  }

  private detonateMeteor(p: PendingSpellEffect): void {
    sound.playSpell('meteor', this.panAt(p.x));
    this.vfx.emitMeteorImpact(p.x, p.y, p.radius, false);

    const soldierDmg = p.soldierDamage ?? 45;
    let kills = 0;
    for (const s of this.soldiers) {
      if (s.team === p.team || s.hp <= 0) continue;
      const pos = this.getSoldierPosition(s);
      if (Math.hypot(pos.x - p.x, pos.y - p.y) <= p.radius + 14) {
        s.hp -= soldierDmg;
        s.hitFlash = 0.2;
        if (s.hp <= 0) {
          kills++;
          if (p.team === 'player') this.stats.roadClashKills += 1;
        }
      }
    }
    if (kills > 0) {
      this.spawnFloatText(p.x, p.y - 18, `击杀 ${kills}`, '#ffae52', 'spells/meteor');
    }

    const castleDmg = p.castleDamage ?? 260;
    for (const n of this.nodes) {
      if (n.team === p.team || n.shieldTimer > 0) continue;
      if (Math.hypot(n.x - p.x, n.y - p.y) <= p.radius + NODE_CONFIG[n.type].radius * 0.6) {
        const unitHp = this.getUnitMaxHp(n.team);
        const maxRemovable = Math.max(0, n.garrisonHp - unitHp);
        const effectiveCastleDmg = this.applyBossCoreDamage(n, castleDmg);
        const dmgHp = Math.min(maxRemovable, effectiveCastleDmg);
        if (dmgHp > 0) {
          const prevDisp = this.getNodeDisplayTroops(n);
          n.garrisonHp -= dmgHp;
          this.syncNodeTroops(n);
          n.hitFlash = 0.25;
          const lostTroops = Math.max(1, prevDisp - this.getNodeDisplayTroops(n));
          this.spawnFloatText(n.x, n.y - 36, `-${lostTroops}`, '#ff944d', 'spells/meteor');
        }
      }
    }
  }

  private updateNodes(dt: number): void {
    // Count incoming player supply lines per destination node for R3: Frontline Levy
    const incomingPlayerSupplyCount = new Map<string, number>();
    if (this.relics.frontlineLevyProdBonus > 0) {
      for (const l of this.supplyLines) {
        if (l.team === 'player') {
          incomingPlayerSupplyCount.set(
            l.toNodeId,
            (incomingPlayerSupplyCount.get(l.toNodeId) ?? 0) + 1
          );
        }
      }
    }

    for (const n of this.nodes) {
      if (n.shieldTimer > 0) n.shieldTimer = Math.max(0, n.shieldTimer - dt);
      if (n.frozenTimer > 0) n.frozenTimer = Math.max(0, n.frozenTimer - dt);
      if (n.pulseTimer > 0) n.pulseTimer = Math.max(0, n.pulseTimer - dt);
      if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt);

      if (n.team === 'neutral' || n.frozenTimer > 0) continue;
      const cfg = NODE_CONFIG[n.type];
      const baseRate =
        n.isBossCore && n.team !== 'player'
          ? this.bossId === 'frost_queen'
            ? 1.45
            : this.bossId === 'void_lord'
              ? 1.6
              : 1.85
          : cfg.prodRates[n.level - 1];
      let rate = baseRate * this.getTeamProdMult(n.team);
      if (
        n.team === 'player' &&
        this.relics.frontlineLevyProdBonus > 0 &&
        (incomingPlayerSupplyCount.get(n.id) ?? 0) >= 2
      ) {
        rate *= 1 + this.relics.frontlineLevyProdBonus;
      }

      const unitHp = this.getUnitMaxHp(n.team);
      const capHp = this.getNodeCap(n) * unitHp;
      if (rate > 0 && n.garrisonHp < capHp) {
        n.garrisonHp = Math.min(capHp, n.garrisonHp + rate * unitHp * dt);
        this.syncNodeTroops(n);
      }
    }
  }

  private updateSupplyLines(dt: number): void {
    for (let i = this.supplyLines.length - 1; i >= 0; i--) {
      const line = this.supplyLines[i];
      const src = this.nodeMap.get(line.fromNodeId);
      const dst = this.nodeMap.get(line.toNodeId);
      if (!src || !dst || src.team !== line.team || dst.team !== line.team) {
        this.supplyLines.splice(i, 1);
        continue;
      }

      line.timer -= dt;
      if (line.timer <= 0) {
        const interval =
          line.team === 'player'
            ? SUPPLY_INTERVAL * this.relics.supplyIntervalMult
            : SUPPLY_INTERVAL;
        line.timer = interval;
        if (src.frozenTimer <= 0 && src.troops >= SUPPLY_MIN_RESERVE + SUPPLY_BATCH_SIZE) {
          const freeBonus =
            line.team === 'player' ? this.relics.supplyExtraFreeSoldier : 0;
          this.dispatchSquad(
            line.fromNodeId,
            line.toNodeId,
            line.team,
            SUPPLY_BATCH_SIZE,
            true,
            freeBonus
          );
        }
      }
    }
  }

  private updateDispatchStreams(dt: number): void {
    for (let i = this.dispatchStreams.length - 1; i >= 0; i--) {
      const st = this.dispatchStreams[i];
      const src = this.nodeMap.get(st.fromNodeId);
      if (!src || src.team !== st.team || st.remaining <= 0) {
        this.dispatchStreams.splice(i, 1);
        continue;
      }
      if (src.frozenTimer > 0) continue;

      st.spawnTimer -= dt;
      while (st.spawnTimer <= 0 && st.remaining > 0) {
        if (this.soldiers.length >= MAX_ACTIVE_SOLDIERS) break;

        const tpl = this.getUnitStats(st.team);
        const unitMaxHp = this.getUnitMaxHp(st.team);
        const unitAtk = this.getUnitAttack(st.team);
        const lanePattern = [0, -4.5, 4.5];
        const lat = lanePattern[st.spawnIndex % 3] + (Math.random() - 0.5) * 2.5;

        this.soldiers.push({
          id: this.nextId++,
          team: st.team,
          edgeId: st.edgeId,
          fromNodeId: st.fromNodeId,
          toNodeId: st.toNodeId,
          routeRest: [...st.routeRest],
          progress: 0.03,
          lateralOffset: lat,
          siegeAngle: 0,
          mode: 'marching',
          hp: unitMaxHp,
          maxHp: unitMaxHp,
          attack: unitAtk,
          attackSpeed: tpl.attackSpeed,
          attackCooldown: 0,
          moveSpeed: tpl.moveSpeed,
          meleeRange: tpl.meleeRange,
          spawnAge: 0,
          chargeUsed: false,
          stunTimer: 0,
          damageReductionTimer: 0,
          phase: Math.random() * Math.PI * 2,
          swingTimer: 0,
          hitFlash: 0,
          slowTimer: 0,
          fromSupply: st.fromSupply,
        });

        st.remaining--;
        st.spawnIndex++;
        st.spawnTimer += SOLDIER_SPAWN_INTERVAL;
      }

      if (st.remaining <= 0) {
        this.dispatchStreams.splice(i, 1);
      }
    }
  }

  private getSoldierEffectiveAttackSpeedMult(s: SoldierState): number {
    let mult = (s.slowTimer > 0 ? 0.65 : 1.0) * this.getTeamAttackSpeedMult(s.team);
    if (s.team === 'player' && this.relics.hasBlitzStandard && this.stats.elapsed <= 45) {
      mult *= 1.25;
    }
    return mult;
  }

  private getSoldierIncomingDamageMult(s: SoldierState, isRoadMelee: boolean): number {
    let mult = 1;
    if (s.damageReductionTimer > 0) {
      mult *= 0.7; // Holy Heal -30% damage taken shield
    }
    if (isRoadMelee && s.team === 'player') {
      mult *= this.relics.roadMeleeDmgTakenMult; // C1: Serrated Shield -18%
    } else if (isRoadMelee && (s.team === 'enemy1' || s.team === 'enemy2') && this.eliteAffixes.has('iron_march')) {
      mult *= 0.8; // Elite affix: Iron March -20% melee damage taken
    }
    return mult;
  }

  private updateSoldiers(dt: number): void {
    const byEdge = new Map<string, SoldierState[]>();
    const newlySpawnedReapers: SoldierState[] = [];

    for (const s of this.soldiers) {
      if (s.hp <= 0) continue;
      s.spawnAge += dt;
      if (s.slowTimer > 0) s.slowTimer = Math.max(0, s.slowTimer - dt);
      if (s.stunTimer > 0) s.stunTimer = Math.max(0, s.stunTimer - dt);
      if (s.damageReductionTimer > 0) {
        s.damageReductionTimer = Math.max(0, s.damageReductionTimer - dt);
      }
      if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);

      const pSlow = this.poisonSlowTimers.get(s.id);
      if (pSlow !== undefined) {
        const nextP = pSlow - dt;
        if (nextP <= 0) this.poisonSlowTimers.delete(s.id);
        else this.poisonSlowTimers.set(s.id, nextP);
      }

      if (s.stunTimer <= 0) {
        s.phase += dt * 12;
      }

      if (s.mode !== 'sieging') {
        const arr = byEdge.get(s.edgeId);
        if (arr) arr.push(s);
        else byEdge.set(s.edgeId, [s]);
      }
    }

    // 2. Road melee, Thorns barricades, and marching
    for (const [edgeId, list] of byEdge.entries()) {
      const edge = this.edgeMap.get(edgeId)!;
      const edgeHazard = this.roadHazards.find((h) => h.edgeId === edgeId && h.hp > 0) ?? null;

      for (const s of list) {
        if (s.hp <= 0) continue;
        if (s.stunTimer > 0) {
          s.mode = 'fighting';
          continue;
        }

        const sDist = this.getEdgeDistanceFromStart(s, edge);
        const sForward = s.fromNodeId === edge.from;

        // Check enemy Thorns Barricade first if blocking this soldier
        if (edgeHazard && edgeHazard.hp > 0 && edgeHazard.team !== s.team) {
          const hazardDist = edgeHazard.t * edge.length;
          if (Math.abs(sDist - hazardDist) <= 22) {
            s.mode = 'fighting';
            // Reflect thorn DPS onto enemy soldier
            const thornDmg = edgeHazard.dps * dt * this.getSoldierIncomingDamageMult(s, true);
            s.hp -= thornDmg;
            if (s.hp <= 0) {
              if (edgeHazard.team === 'player') {
                this.stats.roadClashKills += 1;
              }
              continue;
            }
            const aspdMult = this.getSoldierEffectiveAttackSpeedMult(s);
            s.attackCooldown -= dt * aspdMult;
            if (s.attackCooldown <= 0) {
              s.attackCooldown = 1 / s.attackSpeed;
              s.swingTimer = 0.22;
              edgeHazard.hp -= s.attack * this.getTeamAttackMult(s.team);
            }
            continue;
          }
        }

        let bestEnemy: SoldierState | null = null;
        let bestFrontMetric = Infinity;

        for (const e of list) {
          if (e.hp <= 0 || e.team === s.team) continue;
          const eDist = this.getEdgeDistanceFromStart(e, edge);
          if (Math.abs(eDist - sDist) > s.meleeRange) continue;

          const frontMetric = sForward ? eDist : edge.length - eDist;
          if (
            !bestEnemy ||
            frontMetric < bestFrontMetric - 3 ||
            (Math.abs(frontMetric - bestFrontMetric) <= 3 && e.hp < bestEnemy.hp)
          ) {
            bestEnemy = e;
            bestFrontMetric = frontMetric;
          }
        }

        if (bestEnemy) {
          s.mode = 'fighting';
          const aspdMult = this.getSoldierEffectiveAttackSpeedMult(s);
          s.attackCooldown -= dt * aspdMult;

          if (s.attackCooldown <= 0) {
            s.attackCooldown = 1 / s.attackSpeed;
            s.swingTimer = 0.22;

            let dmg = s.attack * this.getTeamAttackMult(s.team);

            // Orc faction passive: +25% road clash combat power!
            if (s.team === 'player') {
              dmg *= this.getPlayerFactionDef().roadClashAttackMult;
            }

            // Tailwind Lv.3 road attack bonus
            const roadBuff = this.getActiveRoadBuff(edgeId, s.team);
            if (roadBuff && roadBuff.attackBonus > 0) {
              dmg *= 1 + roadBuff.attackBonus;
            }

            // R1: Charge Horn (2.0x burst on first melee swing within 3.0s of leaving castle)
            let isChargeCrit = false;
            if (
              s.team === 'player' &&
              this.relics.hasChargeHorn &&
              !s.chargeUsed &&
              s.spawnAge <= 3.0
            ) {
              s.chargeUsed = true;
              isChargeCrit = true;
              dmg *= 2.0;
              const sp = this.getSoldierPosition(s);
              const ep = this.getSoldierPosition(bestEnemy);
              this.vfx.emitSlash(
                (sp.x + ep.x) * 0.5,
                (sp.y + ep.y) * 0.5 - 5,
                Math.atan2(ep.y - sp.y, ep.x - sp.x),
                { kind: 'crit' }
              );
            }

            const finalDmg = dmg * this.getSoldierIncomingDamageMult(bestEnemy, true);
            bestEnemy.hp -= finalDmg;
            bestEnemy.hitFlash = 0.14;

            const p1 = this.getSoldierPosition(s);
            const p2 = this.getSoldierPosition(bestEnemy);
            const mx = (p1.x + p2.x) * 0.5;
            const my = (p1.y + p2.y) * 0.5;
            const isBloodFury = s.team === 'player' && this.bloodFuryTimer > 0;
            const hitPan = this.panAt(mx);

            if (!isChargeCrit && Math.random() < 0.52) {
              const slashAng = Math.atan2(p2.y - p1.y, p2.x - p1.x);
              this.vfx.emitSlash(mx, my - 5, slashAng, {
                kind: isBloodFury ? 'blood_fury' : 'melee',
              });
            }
            if (isChargeCrit) {
              sound.playChargeCrit(hitPan);
            } else if (isBloodFury) {
              sound.playBloodFurySlash(hitPan);
            } else if (this.clashSoundCooldown <= 0) {
              sound.playClashTick(hitPan);
              this.clashSoundCooldown = 0.14;
            }

            if (bestEnemy.hp <= 0) {
              if (s.team === 'player') {
                this.stats.roadClashKills += 1;

                // L1: Battlefield Reaper (heal 35% max HP on road kill + spawn 1 full-HP ally every 5 kills)
                if (this.relics.hasReaper) {
                  s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.35);
                  this.relics.reaperKillCounter += 1;
                  if (
                    this.relics.reaperKillCounter % 5 === 0 &&
                    this.soldiers.length + newlySpawnedReapers.length < MAX_ACTIVE_SOLDIERS
                  ) {
                    const tpl = this.getUnitStats('player');
                    const unitMaxHp = this.getUnitMaxHp('player');
                    const unitAtk = this.getUnitAttack('player');
                    newlySpawnedReapers.push({
                      id: this.nextId++,
                      team: 'player',
                      edgeId: s.edgeId,
                      fromNodeId: s.fromNodeId,
                      toNodeId: s.toNodeId,
                      routeRest: [...s.routeRest],
                      progress: s.progress,
                      lateralOffset: (Math.random() - 0.5) * 10,
                      siegeAngle: 0,
                      mode: 'marching',
                      hp: unitMaxHp,
                      maxHp: unitMaxHp,
                      attack: unitAtk,
                      attackSpeed: tpl.attackSpeed,
                      attackCooldown: 0,
                      moveSpeed: tpl.moveSpeed,
                      meleeRange: tpl.meleeRange,
                      spawnAge: 0,
                      chargeUsed: false,
                      stunTimer: 0,
                      damageReductionTimer: 0,
                      phase: Math.random() * Math.PI * 2,
                      swingTimer: 0,
                      hitFlash: 0,
                      slowTimer: 0,
                      fromSupply: false,
                    });
                    const sp = this.getSoldierPosition(s);
                    this.vfx.emitReaperHarvest(sp.x, sp.y);
                    this.spawnFloatText(sp.x, sp.y - 20, '+1 收割援军', '#ff8c7a', 'ui/icon_skull');
                  }
                }
              }
              const ep = this.getSoldierPosition(bestEnemy);
              this.particles.push({
                x: ep.x,
                y: ep.y,
                vx: (Math.random() - 0.5) * 18,
                vy: -12,
                life: 0.3,
                maxLife: 0.3,
                size: 6,
                color: '#fff4d6',
                kind: 'smoke',
              });
            }
          }
        } else {
          s.mode = 'marching';
          if (s.attackCooldown > 0) {
            s.attackCooldown = Math.max(0, s.attackCooldown - dt);
          }

          let slowMove = s.slowTimer > 0 ? 0.4 : 1.0;
          if (this.poisonSlowTimers.has(s.id)) {
            slowMove = Math.min(slowMove, 0.65); // C7: Venom Arrows -35% speed
          }

          let speed = s.moveSpeed * this.getTeamSpeedMult(s.team) * slowMove;
          if (s.team === 'player') {
            if (s.fromSupply) {
              speed *= this.relics.supplyMoveSpeedMult; // C5: Courier Bell +25%
            }
            if (s.spawnAge <= 2.5 && this.relics.marchDrumSpeedBonus > 0) {
              speed *= 1 + this.relics.marchDrumSpeedBonus; // C12: March Drum +30%
            }
          }
          const roadBuff = this.getActiveRoadBuff(edgeId, s.team);
          if (roadBuff) {
            speed *= 1 + roadBuff.speedBonus; // Tailwind +80%
          }
          // Act 1 Frost Queen Blizzard frozen road: -55% speed for player (unless Tailwind active!), Ice Legion immune!
          if (s.team === 'player' && this.isEdgeFrozen(edgeId) && !roadBuff) {
            speed *= 0.45;
          }

          s.progress += (speed / Math.max(edge.length, 20)) * dt;

          // Subtle footstep dust puff for active columns (hard-capped to <=2/step inside VfxSystem)
          if (Math.random() < 0.014) {
            const dp = this.getSoldierPosition(s);
            this.vfx.emitMarchDust(dp.x, dp.y);
          }

          // Safety guard: never physically pass through a third enemy building
          if (s.progress > 0.12 && s.progress < 0.85) {
            const pos = this.getSoldierPosition(s);
            const blocker = this.nodes.find(
              (n) =>
                n.id !== s.fromNodeId &&
                n.id !== s.toNodeId &&
                n.team !== s.team &&
                n.team !== 'neutral' &&
                Math.hypot(pos.x - n.x, pos.y - n.y) <= NODE_CONFIG[n.type].radius + 8
            );
            if (blocker) {
              s.toNodeId = blocker.id;
              s.routeRest = [];
              this.enterSiegeMode(s, blocker);
              continue;
            }
          }

          const target = this.nodeMap.get(s.toNodeId);
          if (!target) {
            s.hp = 0;
            continue;
          }

          if (target.team === s.team) {
            if (s.progress >= 0.96) {
              this.handleFriendlyArrival(s, target);
            }
          } else {
            const stopRatio = Math.max(
              0.55,
              1 - (NODE_CONFIG[target.type].radius + 8) / Math.max(edge.length, 60)
            );
            if (s.progress >= stopRatio) {
              this.enterSiegeMode(s, target);
            }
          }
        }
      }
    }

    if (newlySpawnedReapers.length > 0) {
      this.soldiers.push(...newlySpawnedReapers);
    }

    // 3. Process sieging soldiers attacking enemy/neutral castle gates
    for (const s of this.soldiers) {
      if (s.hp <= 0 || s.mode !== 'sieging') continue;
      if (s.stunTimer > 0) continue;

      const target = this.nodeMap.get(s.toNodeId);
      if (!target) {
        s.hp = 0;
        continue;
      }

      if (target.team === s.team) {
        target.garrisonHp += s.hp;
        this.syncNodeTroops(target);
        s.hp = 0;
        s.hitFlash = 0;
        continue;
      }

      const aspdMult = this.getSoldierEffectiveAttackSpeedMult(s);
      s.attackCooldown -= dt * aspdMult;

      if (s.attackCooldown <= 0) {
        s.attackCooldown = 1 / s.attackSpeed;
        s.swingTimer = 0.22;

        if (target.shieldTimer > 0) {
          if (this.shieldTextCooldown <= 0) {
            this.spawnFloatText(target.x, target.y - 36, '格挡!', '#ffe26a', 'ui/icon_shield');
            this.shieldTextCooldown = 0.6;
          }
          continue;
        }

        let defMult = this.getNodeDefenseMult(target);
        // L7: Siege Ram (ignore 35% of enemy castle defense multiplier)
        if (s.team === 'player' && this.relics.siegeIgnoreDefRatio > 0) {
          defMult = Math.max(0.65, defMult * (1 - this.relics.siegeIgnoreDefRatio));
        }

        const rawDmg = (s.attack * this.getTeamAttackMult(s.team)) / defMult;
        const dmg = this.applyBossCoreDamage(target, rawDmg);
        target.garrisonHp -= dmg;
        this.syncNodeTroops(target);
        target.hitFlash = 0.14;

        if (Math.random() < 0.4) {
          const sp = this.getSoldierPosition(s);
          const mx = (sp.x + target.x) * 0.5 + (Math.random() - 0.5) * 8;
          const my = (sp.y + target.y) * 0.5 + (Math.random() - 0.5) * 8;
          const ang = Math.atan2(target.y - sp.y, target.x - sp.x);
          this.vfx.emitSlash(mx, my - 4, ang, {
            kind: s.team === 'player' && this.bloodFuryTimer > 0 ? 'blood_fury' : 'siege',
          });
        }
        if (this.siegeSoundCooldown <= 0) {
          const isHeavySiege =
            (s.team === 'player' &&
              (this.bloodFuryTimer > 0 || this.relics.siegeIgnoreDefRatio > 0)) ||
            Boolean(target.isBossCore);
          sound.playSiegeHit(this.panAt(target.x), isHeavySiege);
          this.siegeSoundCooldown = 0.16;
        }

        if (target.garrisonHp <= 0.01) {
          this.captureNode(target, s.team);
        }
      }
    }

    // 4. Prune dead/absorbed soldiers & record combat deaths for Undead mechanics
    const newlyRaised: SoldierState[] = [];
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const dead = this.soldiers[i];
      if (dead.hp <= 0) {
        // Record combat deaths (skip friendly arrivals/captures where hp was zeroed outside battle)
        if (dead.hp < 0 || dead.hitFlash > 0) {
          this.recordSoldierDeath(dead, newlyRaised);
          const dp = this.getSoldierPosition(dead);
          if (dead.team === 'enemy1' && this.bossId) {
            const bossPal =
              this.bossId === 'frost_queen'
                ? { primary: '#5ac8f5', light: '#d6f8ff' }
                : this.bossId === 'void_lord'
                  ? { primary: '#9f52ff', light: '#e8c4ff' }
                  : { primary: '#ff5d29', light: '#ffd080' };
            this.vfx.emitDeathDissipation(dp.x, dp.y, bossPal.primary, bossPal.light);
          } else {
            const vis = getTeamVisualForFaction(
              dead.team,
              this.playerFaction,
              this.enemyFactions
            );
            this.vfx.emitDeathDissipation(dp.x, dp.y, vis.primary, vis.light);
          }
        }
        this.poisonSlowTimers.delete(dead.id);
        this.soldiers.splice(i, 1);
      }
    }
    if (newlyRaised.length > 0) {
      this.soldiers.push(...newlyRaised);
    }
  }

  private handleFriendlyArrival(s: SoldierState, target: NodeState): void {
    if (s.routeRest.length > 0) {
      const nextId = s.routeRest.shift()!;
      const nextEdge = this.getEdgeBetween(target.id, nextId);
      if (nextEdge) {
        s.fromNodeId = target.id;
        s.toNodeId = nextId;
        s.edgeId = nextEdge.id;
        s.progress = 0.03;
        return;
      }
    }
    target.garrisonHp += s.hp;
    this.syncNodeTroops(target);
    target.pulseTimer = 0.14;
    const arrVis = getTeamVisualForFaction(target.team, this.playerFaction, this.enemyFactions);
    this.vfx.emitReinforceArrival(target.id, target.x, target.y, arrVis.light);
    s.hp = 0;
    s.hitFlash = 0;
  }

  private enterSiegeMode(s: SoldierState, target: NodeState): void {
    const pos = this.getSoldierPosition(s);
    const baseAngle = Math.atan2(pos.y - target.y, pos.x - target.x);
    s.mode = 'sieging';
    s.siegeAngle = baseAngle + (Math.random() - 0.5) * 0.95;
    s.attackCooldown = Math.min(s.attackCooldown, 0.12);
  }

  private captureNode(target: NodeState, conqueror: Exclude<TeamId, 'neutral'>): void {
    const prevTeam = target.team;
    const unitHp = this.getUnitMaxHp(conqueror);

    let survivorHp = 0;
    for (const s of this.soldiers) {
      if (s.hp > 0 && s.mode === 'sieging' && s.toNodeId === target.id && s.team === conqueror) {
        survivorHp += s.hp;
        s.hp = 0;
        s.hitFlash = 0;
      }
    }

    target.team = conqueror;
    target.garrisonHp = Math.max(unitHp, survivorHp);

    // R7: Opportunist Plunder (+5 soldiers) + Orc Horde Passive (+4 berserkers) on capture
    const isPlayerCap = conqueror === 'player';
    const factionCapBonus = isPlayerCap && prevTeam !== 'player' ? this.getPlayerFactionDef().captureBonusTroops : 0;
    const totalCapBonus =
      (isPlayerCap && prevTeam !== 'player' ? this.relics.captureRefundTroops : 0) + factionCapBonus;
    if (totalCapBonus > 0) {
      target.garrisonHp += totalCapBonus * unitHp;
    }

    this.syncNodeTroops(target);
    target.frozenTimer = 0;
    target.shieldTimer = 0;
    target.pulseTimer = 0.42;

    this.supplyLines = this.supplyLines.filter(
      (l) => l.fromNodeId !== target.id && l.toNodeId !== target.id
    );

    if (isPlayerCap && prevTeam !== 'player') {
      this.stats.nodesCaptured++;

      // Boss Mechanics (Act 3): Capturing a Rune Seal Altar shatters 1 Obsidian Shield layer!
      if (target.isBossSealAltar && !target.bossSealClaimed) {
        const bossCore = this.getBossCoreNode();
        if (bossCore && bossCore.team !== 'player' && (bossCore.bossShieldLayers ?? 0) > 0) {
          target.bossSealClaimed = true;
          this.shatterBossShieldLayer(bossCore, '符文祭坛削盾', target);
        }
      }

      // Boss Mechanics (Act 2): Capturing both Void Anchors immediately collapses any active rift!
      if (target.isBossAnchor && this.bossId === 'void_lord') {
        const bossCore = this.getBossCoreNode();
        const anchors = this.nodes.filter((n) => n.isBossAnchor);
        const held = anchors.filter((n) => n.team === 'player');
        if (bossCore && bossCore.team !== 'player' && anchors.length >= 2 && held.length >= 2) {
          this.triggerVoidAnchorBacklash(bossCore, held);
        } else if (held.length === 1) {
          this.pendingAnnouncement = '已占领 1 座虚空锚点，裂隙涌兵减半！';
        }
      }

      // Boss Mechanics (All 3 Acts): Capturing Boss Core ends Boss hazards & shakes remaining outposts!
      if (target.isBossCore) {
        target.bossShieldLayers = 0;
        target.bossShieldLayerHp = 0;
        this.pendingSpells = this.pendingSpells.filter(
          (ps) => ps.spellId !== 'boss_meteor' && ps.spellId !== 'boss_blizzard'
        );
        this.frozenRoads = [];
        this.voidRifts = [];
        this.pendingAnnouncement =
          this.bossId === 'frost_queen'
            ? '永冬要塞已被攻破！暴风雪消散，残敌军心大乱！'
            : this.bossId === 'void_lord'
              ? '裂隙王座已被攻破！虚空裂隙永久封闭，残敌崩溃！'
              : '熔岩魔堡已被攻破！黑曜暴君陨石停止，敌军全线动摇！';
        for (const n of this.nodes) {
          if (n.team !== 'player' && n.team !== 'neutral' && n.id !== target.id) {
            const eUnitHp = this.getUnitMaxHp(n.team);
            n.garrisonHp = Math.max(eUnitHp, n.garrisonHp * 0.5);
            this.syncNodeTroops(n);
            n.hitFlash = 0.3;
            this.spawnRing(n.x, n.y, '#ffbe3d', 52, 0.45);
          }
        }
      }

      // L7: Siege Ram shockwave to nearest enemy node on capture
      if (this.relics.siegeShockwaveDamage > 0) {
        let nearestEnemy: NodeState | null = null;
        let bestD = Infinity;
        for (const n of this.nodes) {
          if (n.team !== 'enemy1' && n.team !== 'enemy2') continue;
          const d = Math.hypot(n.x - target.x, n.y - target.y);
          if (d < bestD) {
            bestD = d;
            nearestEnemy = n;
          }
        }
        if (nearestEnemy && nearestEnemy.shieldTimer <= 0) {
          const eUnitHp = this.getUnitMaxHp(nearestEnemy.team);
          const removable = Math.max(0, nearestEnemy.garrisonHp - eUnitHp);
          const shockDmg = Math.min(removable, this.relics.siegeShockwaveDamage);
          if (shockDmg > 0) {
            const prevDisp = this.getNodeDisplayTroops(nearestEnemy);
            nearestEnemy.garrisonHp -= shockDmg;
            this.syncNodeTroops(nearestEnemy);
            nearestEnemy.hitFlash = 0.25;
            const lost = Math.max(1, prevDisp - this.getNodeDisplayTroops(nearestEnemy));
            this.vfx.emitSiegeRamShockwave(target.x, target.y, nearestEnemy.x, nearestEnemy.y);
            sound.playSiegeShockwave(this.panAt(nearestEnemy.x));
            this.spawnFloatText(nearestEnemy.x, nearestEnemy.y - 38, `震慑 -${lost}`, '#ffab5e', 'relics/siege_ram');
          }
        }
      }
    }

    sound.playCapture(isPlayerCap, this.panAt(target.x));
    const spireSpec =
      target.type === 'spire' ? getSpireVisualSpec(target, this.bossId) : null;
    const specialRingColor =
      target.type === 'altar'
        ? '#ffd859'
        : spireSpec
          ? spireSpec.primary
          : isPlayerCap
            ? '#5fb0ff'
            : '#ff6b6b';
    this.spawnRing(
      target.x,
      target.y,
      specialRingColor,
      NODE_CONFIG[target.type].radius + (target.type === 'camp' ? 26 : 38),
      0.52
    );
    const capVis = getTeamVisualForFaction(conqueror, this.playerFaction, this.enemyFactions);
    this.vfx.emitCapture(
      target.x,
      target.y,
      target.type,
      NODE_CONFIG[target.type].radius,
      capVis.primary,
      capVis.light,
      Boolean(target.isBossCore),
      spireSpec ? { primary: spireSpec.primary, bright: spireSpec.bright } : undefined
    );

    let captureText = isPlayerCap
      ? totalCapBonus > 0
        ? `占领! (+${totalCapBonus}兵)`
        : '占领成功!'
      : '据点失守';
    let captureIconPath: string = isPlayerCap ? 'ui/icon_banner' : 'ui/icon_skull';
    if (isPlayerCap && target.type === 'altar' && target.altarBuff) {
      const auraTag =
        target.altarBuff === 'attack'
          ? '全军攻+25%'
          : target.altarBuff === 'speed'
            ? '全军速+30%'
            : '全图产+35%';
      captureText = `祭坛激活 · ${auraTag}!`;
      captureIconPath = `buildings/altar_${target.altarBuff}`;
    } else if (isPlayerCap && target.type === 'spire') {
      captureText = `魔导增幅 · 法强+${Math.round(this.getTeamSpellPower('player') * 100)}%!`;
      captureIconPath = 'ui/icon_arcane';
    } else if (isPlayerCap && target.type === 'tower') {
      captureText = '箭塔火力网已接管!';
      captureIconPath = 'buildings/tower_base_lv3';
    } else if (isPlayerCap && target.type === 'fortress') {
      captureText = '坚石要塞已占领!';
      captureIconPath = `buildings/fortress_${this.playerFaction === 'human' ? 'player' : this.playerFaction}_lv3`;
    }

    this.spawnFloatText(
      target.x,
      target.y - 42,
      captureText,
      isPlayerCap ? (target.type === 'altar' ? '#ffe87a' : target.type === 'spire' ? '#dfc0ff' : '#8cd1ff') : '#ff9494',
      captureIconPath
    );
    this.updatePeakProgress();
  }

  private updateSiegeRetaliation(dt: number): void {
    for (const n of this.nodes) {
      if (n.garrisonHp <= 0.01 || n.frozenTimer > 0) continue;

      const besiegers = this.soldiers.filter(
        (s) => s.hp > 0 && s.mode === 'sieging' && s.toNodeId === n.id && s.team !== n.team
      );
      if (besiegers.length === 0) continue;

      n.siegeRetaliateTimer -= dt;
      if (n.siegeRetaliateTimer > 0) continue;

      const defStats = this.getUnitStats(n.team);
      const retaliateSpeedMult =
        (n.team === 'player' ? this.relics.siegeRetaliateSpeedMult : 1) *
        this.getTeamAttackSpeedMult(n.team);
      n.siegeRetaliateTimer = 1 / (defStats.attackSpeed * retaliateSpeedMult);

      const garrisonCount = Math.max(1, Math.ceil(n.troops));
      const activeDefenders = Math.min(garrisonCount, besiegers.length);
      const fortressRetaliateMult = n.type === 'fortress' ? 1 + FORTRESS_RETALIATION_BONUS : 1;
      const strikeDmg =
        this.getUnitAttack(n.team) * this.getTeamAttackMult(n.team) * fortressRetaliateMult;

      besiegers.sort((a, b) => a.hp - b.hp || a.id - b.id);
      let cursor = 0;
      for (let k = 0; k < activeDefenders; k++) {
        while (cursor < besiegers.length && besiegers[cursor].hp <= 0) {
          cursor++;
        }
        if (cursor >= besiegers.length) break;
        const victim = besiegers[cursor];
        victim.hp -= strikeDmg * this.getSoldierIncomingDamageMult(victim, false);
        victim.hitFlash = 0.14;
        if (k === 0 || (n.type === 'fortress' && k < 2)) {
          const vp = this.getSoldierPosition(victim);
          this.vfx.emitWallRetaliation(n.x, n.y, vp.x, vp.y, n.type === 'fortress');
          if (k === 0) {
            sound.playWallRetaliate(n.type === 'fortress', this.panAt(n.x));
          }
        }
        if (victim.hp <= 0) {
          if (n.team === 'player') {
            this.stats.roadClashKills += 1;
          }
          const vp = this.getSoldierPosition(victim);
          this.particles.push({
            x: vp.x,
            y: vp.y,
            vx: (Math.random() - 0.5) * 18,
            vy: -12,
            life: 0.28,
            maxLife: 0.28,
            size: 5.5,
            color: '#fff4d6',
            kind: 'smoke',
          });
        }
      }
    }
  }

  private updateTowers(dt: number): void {
    for (const n of this.nodes) {
      if (n.type !== 'tower' || n.team === 'neutral' || n.frozenTimer > 0) continue;
      if (n.towerCooldown > 0) {
        n.towerCooldown -= dt;
        continue;
      }

      const cfg = NODE_CONFIG.tower;
      const range = this.getTowerRange(n);
      const fireRate =
        cfg.towerFireRate![n.level - 1] *
        (n.team === 'player' ? this.getPlayerFactionDef().towerFireRateMult : 1);
      const damage = cfg.towerDamage![n.level - 1];

      const candidates: Array<{ soldier: SoldierState; score: number }> = [];
      for (const s of this.soldiers) {
        if (s.team === n.team || s.hp <= 0) continue;
        // Tailwind road buff grants immunity to enemy towers!
        const buff = this.getActiveRoadBuff(s.edgeId, s.team);
        if (buff && buff.immuneTowers && s.mode !== 'sieging') continue;

        const p = this.getSoldierPosition(s);
        const d = Math.hypot(p.x - n.x, p.y - n.y);
        if (d <= range) {
          candidates.push({ soldier: s, score: d * 0.7 + s.hp * 2 });
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => a.score - b.score);
        n.towerShotCount += 1;

        const isTwinShot =
          n.team === 'player' && this.relics.hasTwinCrossbow && n.towerShotCount % 3 === 0;
        const targets = isTwinShot
          ? [candidates[0].soldier, candidates[1]?.soldier ?? candidates[0].soldier]
          : [candidates[0].soldier];
        const isThunder = n.team === 'player' && this.relics.thunderSplashRatio > 0;
        const isVenom = n.team === 'player' && this.relics.towerPoisonSlowDuration > 0;

        for (const target of targets) {
          const tp = this.getSoldierPosition(target);
          this.projectiles.push({
            id: this.nextId++,
            team: n.team,
            x: n.x,
            y: n.y - 24,
            tx: tp.x,
            ty: tp.y,
            targetSoldierId: target.id,
            speed: 460,
            damage,
            isThunder,
            isVenom,
          });
        }
        n.towerCooldown = 1 / fireRate;
        n.pulseTimer = Math.max(n.pulseTimer, 0.08);
        this.vfx.emitTowerMuzzleFlash(n.x, n.y - 26, isThunder, isVenom, isTwinShot);
        sound.playArrow(isThunder, isVenom, this.panAt(n.x), n.team === 'player');
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const soldier = this.soldiers.find((s) => s.id === pr.targetSoldierId && s.hp > 0);
      if (soldier) {
        const p = this.getSoldierPosition(soldier);
        pr.tx = p.x;
        pr.ty = p.y;
      }
      const dx = pr.tx - pr.x;
      const dy = pr.ty - pr.y;
      const dist = Math.hypot(dx, dy);
      const step = pr.speed * dt;
      if (dist <= step + 8) {
        if (soldier) {
          const actualDmg = pr.damage * this.getSoldierIncomingDamageMult(soldier, false);
          soldier.hp -= actualDmg;
          soldier.hitFlash = 0.16;

          // C7: Venom Arrows (-35% speed for 2.2s)
          if (pr.team === 'player' && this.relics.towerPoisonSlowDuration > 0) {
            this.poisonSlowTimers.set(
              soldier.id,
              Math.max(
                this.poisonSlowTimers.get(soldier.id) ?? 0,
                this.relics.towerPoisonSlowDuration
              )
            );
          }

          if (soldier.hp <= 0 && pr.team === 'player') {
            this.stats.roadClashKills += 1;
          }

          // L2: Thunder Tower Core (55% splash arc to other enemy soldiers within 42px)
          if (pr.isThunder && pr.team === 'player' && this.relics.thunderSplashRatio > 0) {
            const splashDmg = pr.damage * this.relics.thunderSplashRatio;
            for (const other of this.soldiers) {
              if (other.id === soldier.id || other.team === 'player' || other.hp <= 0) continue;
              const op = this.getSoldierPosition(other);
              if (Math.hypot(op.x - pr.tx, op.y - pr.ty) <= this.relics.thunderSplashRadius) {
                other.hp -= splashDmg;
                other.hitFlash = 0.16;
                if (other.hp <= 0) this.stats.roadClashKills += 1;
                this.particles.push({
                  x: pr.tx,
                  y: pr.ty,
                  tx: op.x,
                  ty: op.y,
                  vx: 0,
                  vy: 0,
                  life: 0.18,
                  maxLife: 0.18,
                  size: 2.2,
                  color: '#88dcff',
                  kind: 'lightning_arc',
                });
              }
            }
          }

          const prTeamLight = pr.team === 'player' ? '#ffe57f' : '#ff9878';
          this.vfx.emitArrowHit(
            pr.tx,
            pr.ty,
            dx,
            dy,
            Boolean(pr.isThunder),
            prTeamLight,
            Boolean(pr.isVenom)
          );
          sound.playArrowHit(Boolean(pr.isThunder), Boolean(pr.isVenom), this.panAt(pr.tx));
        }
        this.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.y += (dy / dist) * step;
      }
    }
  }

  private updateParticles(dt: number): void {
    this.vfx.enforceLegacyCap(this.particles);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private checkVictory(): void {
    const playerAlive =
      this.nodes.some((n) => n.team === 'player') ||
      this.soldiers.some((s) => s.team === 'player' && s.hp > 0) ||
      this.dispatchStreams.some((st) => st.team === 'player' && st.remaining > 0);
    if (!playerAlive) {
      this.result = {
        outcome: 'defeat',
        reason: '所有己方据点已沦陷',
        stats: { ...this.stats },
      };
      sound.playDefeat();
      return;
    }

    const enemiesAlive =
      this.nodes.some((n) => n.team === 'enemy1' || n.team === 'enemy2') ||
      this.soldiers.some((s) => (s.team === 'enemy1' || s.team === 'enemy2') && s.hp > 0) ||
      this.dispatchStreams.some(
        (st) => (st.team === 'enemy1' || st.team === 'enemy2') && st.remaining > 0
      );
    if (!enemiesAlive) {
      const allOwned = this.nodes.every((n) => n.team === 'player');
      this.stats.allNodesOwned = allOwned;
      if (this.bossId) {
        this.stats.bossDefeatedId = this.bossId;
      }
      const playerNodes = this.nodes.filter((n) => n.team === 'player');
      const bossCore = this.getBossCoreNode();
      const focusPos = bossCore
        ? { x: bossCore.x, y: bossCore.y }
        : { x: this.worldWidth * 0.5, y: this.worldHeight * 0.5 };
      this.vfx.emitVictoryCelebration(playerNodes, focusPos);
      this.result = {
        outcome: 'victory',
        reason: allOwned ? '全图制霸！你占领了每一座据点！' : '敌方势力已全军覆没！',
        stats: { ...this.stats },
      };
      sound.playVictory();
    }
  }

  public spawnRing(x: number, y: number, color: string, size: number, duration = 0.45): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: duration,
      maxLife: duration,
      size,
      color,
      kind: 'ring',
    });
  }

  public spawnFloatText(
    x: number,
    y: number,
    text: string,
    color: string,
    iconPath?: string
  ): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: -28,
      life: 0.95,
      maxLife: 0.95,
      size: 14,
      color,
      kind: 'float_text',
      text,
      iconPath,
    });
  }
}
