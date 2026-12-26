import { sound } from './audio';
import {
  INITIAL_SPELLS,
  MAX_ACTIVE_SOLDIERS,
  NODE_CONFIG,
  PLAYER_DEFENSE_BONUS,
  PLAYER_UPGRADE_DISCOUNT,
  SOLDIER_SPAWN_INTERVAL,
  SUPPLY_BATCH_SIZE,
  SUPPLY_INTERVAL,
  SUPPLY_MIN_RESERVE,
  UNIT_STATS_BY_TEAM,
} from './constants';
import { buildEdgeState, generateScenery, sampleQuadCurve } from './maps';
import { SPELL_LEVEL_CONFIG } from './runData';
import { BattleConfig } from './runTypes';
import {
  BattleResult,
  BattleStats,
  DispatchStreamState,
  EdgeState,
  MapBlueprint,
  NodeState,
  ParticleVfx,
  PendingSpellEffect,
  ProjectileState,
  SceneryProp,
  SoldierState,
  SpellId,
  SpellSlotState,
  SupplyLineState,
  TeamId,
  Vec2,
} from './types';

export interface ThreatSummary {
  key: string;
  team: Exclude<TeamId, 'neutral'>;
  fromNodeId: string;
  toNodeId: string;
  edgeId: string;
  count: number;
  leadProgress: number;
}

export class GameEngine {
  public map: MapBlueprint;
  public nodes: NodeState[] = [];
  public nodeMap = new Map<string, NodeState>();
  public edges: EdgeState[] = [];
  public edgeMap = new Map<string, EdgeState>();
  public adj = new Map<string, Array<{ to: string; edgeId: string; length: number }>>();
  public scenery: SceneryProp[] = [];

  public soldiers: SoldierState[] = [];
  public dispatchStreams: DispatchStreamState[] = [];
  public supplyLines: SupplyLineState[] = [];
  public projectiles: ProjectileState[] = [];
  public pendingSpells: PendingSpellEffect[] = [];
  public particles: ParticleVfx[] = [];
  public spells: SpellSlotState[] = [];
  public activeConfig: BattleConfig | null = null;

  public paused = false;
  public speedMult: 1 | 2 = 1;
  public result: BattleResult | null = null;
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
  private shieldTextCooldown = 0;

  constructor(map: MapBlueprint) {
    this.map = map;
    this.reset(map);
  }

  public reset(map: MapBlueprint, config?: BattleConfig): void {
    this.activeConfig = config ?? null;
    const effectiveEnemies = map.enemies.map((e, i) => ({
      ...e,
      personality: config?.enemyPersonalities?.[i] ?? e.personality,
    }));
    this.map = { ...map, enemies: effectiveEnemies };

    this.nodes = this.map.nodes.map((n) => {
      const unitHp = UNIT_STATS_BY_TEAM[n.team].maxHp;
      return {
        id: n.id,
        type: n.type,
        team: n.team,
        x: n.x,
        y: n.y,
        level: n.level ?? 1,
        garrisonHp: n.troops * unitHp,
        troops: n.troops,
        altarBuff: n.altarBuff,
        shieldTimer: 0,
        frozenTimer: 0,
        towerCooldown: 0,
        siegeRetaliateTimer: 0.25,
        pulseTimer: 0,
        hitFlash: 0,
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

    this.scenery = generateScenery(this.nodes, this.edges, this.map.id);
    this.soldiers = [];
    this.dispatchStreams = [];
    this.supplyLines = [];
    this.projectiles = [];
    this.pendingSpells = [];
    this.particles = [];
    this.spells = INITIAL_SPELLS.map((s) => {
      const lv = config?.spellLevels?.[s.id] ?? 1;
      const spec = SPELL_LEVEL_CONFIG[s.id][lv];
      return {
        ...s,
        level: lv,
        baseCooldown: spec.baseCooldown,
        radius: spec.radius,
        shortDesc: spec.shortDesc,
        cooldownRemaining: 0,
      };
    });

    this.paused = false;
    this.result = null;
    this.stats = {
      elapsed: 0,
      playerSent: 0,
      roadClashKills: 0,
      nodesCaptured: 0,
      spellsCast: 0,
      upgradesDone: 0,
    };
    this.nextId = 1;

    const bonus = config?.bonusStartTroops ?? 0;
    if (bonus > 0) {
      const startNode = this.nodes.find((n) => n.team === 'player');
      if (startNode) {
        startNode.garrisonHp += bonus * UNIT_STATS_BY_TEAM.player.maxHp;
        this.syncNodeTroops(startNode);
        this.spawnFloatText(startNode.x, startNode.y - 46, `✦ 援军集结 +${bonus}`, '#ffe36e');
      }
    }
  }

  private syncNodeTroops(node: NodeState): void {
    if (node.garrisonHp < 0) node.garrisonHp = 0;
    const unitHp = UNIT_STATS_BY_TEAM[node.team].maxHp;
    node.troops = node.garrisonHp / unitHp;
  }

  public getNodeDisplayTroops(node: NodeState): number {
    if (node.garrisonHp <= 0.01) return 0;
    const unitHp = UNIT_STATS_BY_TEAM[node.team].maxHp;
    return Math.ceil(node.garrisonHp / unitHp);
  }

  public getEdgeBetween(aId: string, bId: string): EdgeState | null {
    const list = this.adj.get(aId);
    if (!list) return null;
    const found = list.find((item) => item.to === bId);
    return found ? this.edgeMap.get(found.edgeId) ?? null : null;
  }

  /**
   * Resolves a dispatch order from startId toward targetId.
   * - If reachable cleanly via friendly territory, returns the direct/friendly-transit route.
   * - If blocked behind enemy or neutral buildings, automatically redirects the attack to
   *   the FIRST blocking building along the shortest road path.
   */
  public resolveDispatchRoute(
    startId: string,
    targetId: string,
    team: Exclude<TeamId, 'neutral'>
  ): { route: string[]; effectiveTargetId: string; redirected: boolean } | null {
    if (startId === targetId) return null;

    const clean = this.findRoute(startId, targetId, team);
    if (clean && clean.length >= 2) {
      return { route: clean, effectiveTargetId: targetId, redirected: false };
    }

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const unvisited = new Set<string>(this.nodes.map((n) => n.id));
    dist.set(startId, 0);

    while (unvisited.size > 0) {
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id) ?? Infinity;
        if (d < bestDist) {
          bestDist = d;
          bestId = id;
        }
      }
      if (!bestId || bestDist === Infinity) break;
      unvisited.delete(bestId);
      if (bestId === targetId) break;

      const neighbors = this.adj.get(bestId) ?? [];
      for (const nb of neighbors) {
        if (!unvisited.has(nb.to)) continue;
        const nbNode = this.nodeMap.get(nb.to)!;
        const weight = nb.length + (nb.to !== targetId && nbNode.team !== team ? 120 : 0);
        const alt = bestDist + weight;
        if (alt < (dist.get(nb.to) ?? Infinity)) {
          dist.set(nb.to, alt);
          prev.set(nb.to, bestId);
        }
      }
    }

    if (!prev.has(targetId)) return null;
    const fullPath: string[] = [];
    let cur: string | undefined = targetId;
    while (cur) {
      fullPath.push(cur);
      cur = prev.get(cur);
    }
    fullPath.reverse();
    if (fullPath.length < 2) return null;

    let cutIdx = fullPath.length - 1;
    for (let i = 1; i < fullPath.length; i++) {
      const node = this.nodeMap.get(fullPath[i])!;
      if (node.team !== team) {
        cutIdx = i;
        break;
      }
    }

    const truncated = fullPath.slice(0, cutIdx + 1);
    const effectiveTargetId = truncated[truncated.length - 1];
    return {
      route: truncated,
      effectiveTargetId,
      redirected: effectiveTargetId !== targetId,
    };
  }

  /**
   * Shortest road path from start to target using ONLY friendly intermediate nodes.
   */
  public findRoute(startId: string, targetId: string, team: Exclude<TeamId, 'neutral'>): string[] | null {
    if (startId === targetId) return null;
    const direct = this.getEdgeBetween(startId, targetId);
    if (direct && !this.isEdgeBlockedByEnemy(direct, team, startId, targetId)) {
      return [startId, targetId];
    }

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const unvisited = new Set<string>(this.nodes.map((n) => n.id));
    dist.set(startId, 0);

    while (unvisited.size > 0) {
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id) ?? Infinity;
        if (d < bestDist) {
          bestDist = d;
          bestId = id;
        }
      }
      if (!bestId || bestDist === Infinity) break;
      unvisited.delete(bestId);
      if (bestId === targetId) break;

      const curNode = this.nodeMap.get(bestId)!;
      if (bestId !== startId && curNode.team !== team) continue;

      const neighbors = this.adj.get(bestId) ?? [];
      for (const nb of neighbors) {
        if (!unvisited.has(nb.to)) continue;
        const nbNode = this.nodeMap.get(nb.to)!;
        if (nb.to !== targetId && nbNode.team !== team) continue;
        const edge = this.edgeMap.get(nb.edgeId);
        if (edge && this.isEdgeBlockedByEnemy(edge, team, bestId, nb.to)) continue;

        const alt = bestDist + nb.length;
        if (alt < (dist.get(nb.to) ?? Infinity)) {
          dist.set(nb.to, alt);
          prev.set(nb.to, bestId);
        }
      }
    }

    if (!prev.has(targetId)) return null;
    const path: string[] = [];
    let cur: string | undefined = targetId;
    while (cur) {
      path.push(cur);
      cur = prev.get(cur);
    }
    path.reverse();
    return path;
  }

  private isEdgeBlockedByEnemy(
    edge: EdgeState,
    team: Exclude<TeamId, 'neutral'>,
    fromId: string,
    toId: string
  ): boolean {
    const a = this.nodeMap.get(edge.from)!;
    const b = this.nodeMap.get(edge.to)!;
    for (const n of this.nodes) {
      if (n.id === fromId || n.id === toId) continue;
      if (n.team === team || n.team === 'neutral') continue;
      const blockR = NODE_CONFIG[n.type].radius + 10;
      for (let i = 1; i < 10; i++) {
        const pt = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, i / 10);
        if (Math.hypot(pt.x - n.x, pt.y - n.y) <= blockR) {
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
        const r = NODE_CONFIG[target.type].radius + 7;
        return {
          x: target.x + Math.cos(s.siegeAngle) * r,
          y: target.y + Math.sin(s.siegeAngle) * r * 0.72 + 4,
        };
      }
    }

    const edge = this.edgeMap.get(s.edgeId)!;
    const a = this.nodeMap.get(edge.from)!;
    const b = this.nodeMap.get(edge.to)!;
    const forward = s.fromNodeId === edge.from;
    const t = forward ? s.progress : 1 - s.progress;
    const base = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, t);

    // Apply subtle perpendicular offset so long column & overlapping clash look lively
    const t2 = Math.min(1, Math.max(0, t + (forward ? 0.02 : -0.02)));
    const next = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, t2);
    const dx = next.x - base.x;
    const dy = next.y - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    return {
      x: base.x + nx * s.lateralOffset,
      y: base.y + ny * s.lateralOffset,
    };
  }

  public getSoldierDirection(s: SoldierState): number {
    if (s.mode === 'sieging') {
      const target = this.nodeMap.get(s.toNodeId);
      if (target) {
        const pos = this.getSoldierPosition(s);
        return Math.atan2(target.y - pos.y, target.x - pos.x);
      }
    }
    const edge = this.edgeMap.get(s.edgeId)!;
    const a = this.nodeMap.get(edge.from)!;
    const b = this.nodeMap.get(edge.to)!;
    const forward = s.fromNodeId === edge.from;
    const t = forward ? s.progress : 1 - s.progress;
    const t2 = Math.min(1, Math.max(0, t + (forward ? 0.03 : -0.03)));
    const p1 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, t);
    const p2 = sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, t2);
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  private getEdgeDistanceFromStart(s: SoldierState, edge: EdgeState): number {
    const t = s.fromNodeId === edge.from ? s.progress : 1 - s.progress;
    return t * edge.length;
  }

  public getTeamAttackMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'attack') {
        mult += 0.15;
      }
    }
    return mult;
  }

  public getTeamSpeedMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'speed') {
        mult += 0.2;
      }
    }
    return mult;
  }

  public getTeamProdMult(team: TeamId): number {
    if (team === 'neutral') return 1;
    let mult = 1;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'altar' && n.altarBuff === 'production') {
        mult += 0.2;
      }
    }
    return mult;
  }

  public getTeamSpellHaste(team: TeamId): number {
    let haste = 0;
    for (const n of this.nodes) {
      if (n.team === team && n.type === 'spire' && n.frozenTimer <= 0) {
        const rates = NODE_CONFIG.spire.spireHaste!;
        haste += rates[n.level - 1];
      }
    }
    return Math.min(1.5, haste);
  }

  public getNodeDefenseMult(node: NodeState): number {
    const base = NODE_CONFIG[node.type].defMults[node.level - 1];
    return node.team === 'player' ? base * (1 + PLAYER_DEFENSE_BONUS) : base;
  }

  public getUpgradeCost(node: NodeState): number {
    if (node.type === 'altar' || node.level >= 3) return 0;
    const base = NODE_CONFIG[node.type].upgradeCosts[node.level - 1];
    if (node.team === 'player') {
      return Math.ceil(base * (1 - PLAYER_UPGRADE_DISCOUNT));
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
    const unitHp = UNIT_STATS_BY_TEAM[node.team].maxHp;
    node.garrisonHp -= cost * unitHp;
    this.syncNodeTroops(node);
    node.level = (node.level + 1) as 2 | 3;
    node.pulseTimer = 0.45;
    if (team === 'player') {
      this.stats.upgradesDone++;
      sound.playUpgrade();
    }
    this.spawnRing(node.x, node.y, '#ffd84d', NODE_CONFIG[node.type].radius + 26, 0.48);
    this.spawnFloatText(node.x, node.y - 36, `★ Lv.${node.level}!`, '#ffe36e');
    return true;
  }

  /** Standard 50% dispatch creating a continuous single-file column ("一字长龙") */
  public dispatchSquad(
    fromNodeId: string,
    targetNodeId: string,
    team: Exclude<TeamId, 'neutral'>,
    customCount?: number,
    fromSupply = false
  ): boolean {
    if (fromNodeId === targetNodeId) return false;
    const src = this.nodeMap.get(fromNodeId);
    if (!src || src.team !== team || src.frozenTimer > 0) return false;

    const available = Math.floor(src.troops);
    const sendCount = customCount !== undefined ? Math.min(available - 1, customCount) : Math.floor(available * 0.5);
    if (sendCount < 1) return false;

    const route = fromSupply
      ? this.findRoute(fromNodeId, targetNodeId, team)
      : this.resolveDispatchRoute(fromNodeId, targetNodeId, team)?.route ?? null;
    if (!route || route.length < 2) return false;

    const nextHop = route[1];
    const edge = this.getEdgeBetween(fromNodeId, nextHop);
    if (!edge) return false;

    const unitHp = UNIT_STATS_BY_TEAM[team].maxHp;
    src.garrisonHp -= sendCount * unitHp;
    this.syncNodeTroops(src);
    src.pulseTimer = 0.22;

    this.dispatchStreams.push({
      id: this.nextId++,
      team,
      fromNodeId,
      toNodeId: nextHop,
      edgeId: edge.id,
      routeRest: route.slice(2),
      remaining: sendCount,
      spawnTimer: 0,
      spawnIndex: 0,
      fromSupply,
    });

    if (team === 'player') {
      this.stats.playerSent += sendCount;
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
      this.spawnFloatText((src.x + dst.x) / 2, (src.y + dst.y) / 2 - 12, '⇄ 补给线已建立', '#ffe678');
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
          this.spawnFloatText((src.x + dst.x) / 2, (src.y + dst.y) / 2 - 12, '✕ 补给线已取消', '#ff9472');
        }
      }
      return 'removed';
    }
    return this.setSupplyLine(fromNodeId, toNodeId, team) ? 'created' : 'none';
  }

  public removeSupplyLine(lineId: string): void {
    this.supplyLines = this.supplyLines.filter((l) => l.id !== lineId);
  }

  public castSpell(spellId: SpellId, worldPos: Vec2, targetNodeId?: string): { ok: boolean; msg?: string } {
    const slot = this.spells.find((s) => s.id === spellId);
    if (!slot) return { ok: false };
    if (slot.cooldownRemaining > 0) return { ok: false, msg: '法术冷却中' };

    const haste = this.getTeamSpellHaste('player');
    const minCd = SPELL_LEVEL_CONFIG[spellId][1].baseCooldown * 0.4;
    const actualCd = Math.max(minCd, slot.baseCooldown / (1 + haste));

    if (spellId === 'holy_shield') {
      const node = targetNodeId ? this.nodeMap.get(targetNodeId) : this.findNearestNode(worldPos, 70, 'player');
      if (!node || node.team !== 'player') {
        return { ok: false, msg: '请选择一个己方据点释放圣光壁垒' };
      }
      const spec = SPELL_LEVEL_CONFIG.holy_shield[slot.level];
      const duration = spec.duration ?? 6.0;
      const recruit = spec.recruitCount ?? 8;
      node.shieldTimer = duration;
      node.garrisonHp += recruit * UNIT_STATS_BY_TEAM.player.maxHp;
      this.syncNodeTroops(node);
      node.pulseTimer = 0.45;
      slot.cooldownRemaining = actualCd;
      this.stats.spellsCast++;
      sound.playSpell('holy_shield');
      this.spawnRing(node.x, node.y, '#ffe066', 64, 0.55);
      this.spawnFloatText(node.x, node.y - 42, `🛡 圣盾 +${recruit}`, '#ffeb7a');
      return { ok: true };
    }

    if (spellId === 'meteor') {
      const spec = SPELL_LEVEL_CONFIG.meteor[slot.level];
      slot.cooldownRemaining = actualCd;
      this.stats.spellsCast++;
      this.pendingSpells.push({
        id: this.nextId++,
        spellId: 'meteor',
        team: 'player',
        x: worldPos.x,
        y: worldPos.y,
        radius: slot.radius,
        delay: 0.6,
        maxDelay: 0.6,
        soldierDamage: spec.soldierDamage ?? 45,
        castleDamage: spec.castleDamageHp ?? 260,
      });
      this.particles.push({
        x: worldPos.x + 110,
        y: worldPos.y - 210,
        vx: -110 / 0.6,
        vy: 210 / 0.6,
        life: 0.6,
        maxLife: 0.6,
        size: 16,
        color: '#ff6a2b',
        kind: 'meteor_fall',
      });
      return { ok: true };
    }

    if (spellId === 'frost_nova') {
      const spec = SPELL_LEVEL_CONFIG.frost_nova[slot.level];
      const dur = spec.duration ?? 5.5;
      const durLabel = dur.toFixed(1).replace(/\.0$/, '');
      slot.cooldownRemaining = actualCd;
      this.stats.spellsCast++;
      sound.playSpell('frost_nova');
      this.spawnRing(worldPos.x, worldPos.y, '#7ce3ff', slot.radius, 0.55);

      let affected = 0;
      for (const n of this.nodes) {
        if (n.team !== 'player' && n.team !== 'neutral' && Math.hypot(n.x - worldPos.x, n.y - worldPos.y) <= slot.radius + 25) {
          n.frozenTimer = dur;
          affected++;
          this.spawnFloatText(n.x, n.y - 40, `❄ 冰封 ${durLabel}s`, '#aef0ff');
        }
      }
      for (const s of this.soldiers) {
        if (s.team !== 'player' && s.hp > 0) {
          const p = this.getSoldierPosition(s);
          if (Math.hypot(p.x - worldPos.x, p.y - worldPos.y) <= slot.radius + 16) {
            s.slowTimer = dur;
            affected++;
          }
        }
      }
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16;
        const spd = 45 + Math.random() * 55;
        this.particles.push({
          x: worldPos.x,
          y: worldPos.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.65,
          maxLife: 0.65,
          size: 4 + Math.random() * 3,
          color: '#ccf6ff',
          kind: 'snow',
        });
      }
      if (affected === 0) {
        this.spawnFloatText(worldPos.x, worldPos.y - 16, '❄ 寒霜领域', '#b3f2ff');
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

  /** Aggregated marching waves for clean AI situational awareness (zero cheating) */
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
    if (this.shieldTextCooldown > 0) this.shieldTextCooldown -= dt;

    this.updateSpells(dt);
    this.updateNodes(dt);
    this.updateSupplyLines(dt);
    this.updateDispatchStreams(dt);
    this.updateSoldiers(dt);
    this.updateSiegeRetaliation(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.checkVictory();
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
    }
  }

  private detonateMeteor(p: PendingSpellEffect): void {
    sound.playSpell('meteor');
    this.spawnRing(p.x, p.y, '#ff6e2b', p.radius, 0.52);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 5 + Math.random() * 6,
        color: i % 2 === 0 ? '#ff9d2e' : '#ff472b',
        kind: 'spark',
      });
    }

    // Blast all enemy individual soldiers in radius (kills full-HP enemy troops in zone)
    const soldierDmg = p.soldierDamage ?? 45;
    let kills = 0;
    for (const s of this.soldiers) {
      if (s.team === p.team || s.hp <= 0) continue;
      const pos = this.getSoldierPosition(s);
      if (Math.hypot(pos.x - p.x, pos.y - p.y) <= p.radius + 14) {
        s.hp -= soldierDmg;
        s.hitFlash = 0.2;
        if (s.hp <= 0) kills++;
      }
    }
    if (kills > 0) {
      this.spawnFloatText(p.x, p.y - 18, `☄ 击杀 ${kills}`, '#ffae52');
    }

    // Damage enemy/neutral castle garrison HP (leaving at least 1 soldier)
    const castleDmg = p.castleDamage ?? 260;
    for (const n of this.nodes) {
      if (n.team === p.team || n.shieldTimer > 0) continue;
      if (Math.hypot(n.x - p.x, n.y - p.y) <= p.radius + NODE_CONFIG[n.type].radius * 0.6) {
        const unitHp = UNIT_STATS_BY_TEAM[n.team].maxHp;
        const maxRemovable = Math.max(0, n.garrisonHp - unitHp);
        const dmgHp = Math.min(maxRemovable, castleDmg);
        if (dmgHp > 0) {
          const prevDisp = this.getNodeDisplayTroops(n);
          n.garrisonHp -= dmgHp;
          this.syncNodeTroops(n);
          n.hitFlash = 0.25;
          const lostTroops = Math.max(1, prevDisp - this.getNodeDisplayTroops(n));
          this.spawnFloatText(n.x, n.y - 36, `☄ -${lostTroops}`, '#ff944d');
        }
      }
    }
  }

  private updateNodes(dt: number): void {
    for (const n of this.nodes) {
      if (n.shieldTimer > 0) n.shieldTimer = Math.max(0, n.shieldTimer - dt);
      if (n.frozenTimer > 0) n.frozenTimer = Math.max(0, n.frozenTimer - dt);
      if (n.pulseTimer > 0) n.pulseTimer = Math.max(0, n.pulseTimer - dt);
      if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt);

      if (n.team === 'neutral' || n.frozenTimer > 0) continue;
      const cfg = NODE_CONFIG[n.type];
      const rate = cfg.prodRates[n.level - 1] * this.getTeamProdMult(n.team);
      const unitHp = UNIT_STATS_BY_TEAM[n.team].maxHp;
      const capHp = cfg.caps[n.level - 1] * unitHp;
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
        line.timer = SUPPLY_INTERVAL;
        if (src.frozenTimer <= 0 && src.troops >= SUPPLY_MIN_RESERVE + SUPPLY_BATCH_SIZE) {
          this.dispatchSquad(line.fromNodeId, line.toNodeId, line.team, SUPPLY_BATCH_SIZE, true);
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

        const tpl = UNIT_STATS_BY_TEAM[st.team];
        // Slight organic zig-zag offset along road center so column feels alive like Bug War 2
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
          hp: tpl.maxHp,
          maxHp: tpl.maxHp,
          attack: tpl.attack,
          attackSpeed: tpl.attackSpeed,
          attackCooldown: 0,
          moveSpeed: tpl.moveSpeed,
          meleeRange: tpl.meleeRange,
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

  private updateSoldiers(dt: number): void {
    // 1. Bucket active road soldiers by edge for fast O(k^2) per-edge melee lookup
    const byEdge = new Map<string, SoldierState[]>();
    for (const s of this.soldiers) {
      if (s.hp <= 0) continue;
      if (s.slowTimer > 0) s.slowTimer = Math.max(0, s.slowTimer - dt);
      if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
      s.phase += dt * 12;

      if (s.mode !== 'sieging') {
        const arr = byEdge.get(s.edgeId);
        if (arr) arr.push(s);
        else byEdge.set(s.edgeId, [s]);
      }
    }

    // 2. Road individual attribute combat (overlapping allowed, ALWAYS prioritizes frontmost enemy!)
    for (const [edgeId, list] of byEdge.entries()) {
      const edge = this.edgeMap.get(edgeId)!;

      for (const s of list) {
        if (s.hp <= 0) continue;
        const sDist = this.getEdgeDistanceFromStart(s, edge);
        const sForward = s.fromNodeId === edge.from;

        // Find all enemy soldiers on this edge within meleeRange; pick the FRONTMOST enemy!
        let bestEnemy: SoldierState | null = null;
        let bestFrontMetric = Infinity;

        for (const e of list) {
          if (e.hp <= 0 || e.team === s.team) continue;
          const eDist = this.getEdgeDistanceFromStart(e, edge);
          if (Math.abs(eDist - sDist) > s.meleeRange) continue;

          // Frontmost enemy: if s moves forward (0 -> len), enemy with SMALLEST eDist is the enemy front;
          // if s moves backward (len -> 0), enemy with LARGEST eDist is the enemy front!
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
          const aspdMult = s.slowTimer > 0 ? 0.65 : 1.0;
          s.attackCooldown -= dt * aspdMult;

          if (s.attackCooldown <= 0) {
            s.attackCooldown = 1 / s.attackSpeed;
            s.swingTimer = 0.22;

            const dmg = s.attack * this.getTeamAttackMult(s.team);
            bestEnemy.hp -= dmg;
            bestEnemy.hitFlash = 0.14;

            // Clash VFX & throttled SFX
            if (Math.random() < 0.48) {
              const p1 = this.getSoldierPosition(s);
              const p2 = this.getSoldierPosition(bestEnemy);
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              this.particles.push({
                x: mx + (Math.random() - 0.5) * 6,
                y: my - 4 + (Math.random() - 0.5) * 6,
                vx: (Math.random() - 0.5) * 26,
                vy: -14 - Math.random() * 18,
                life: 0.2,
                maxLife: 0.2,
                size: 8.5,
                color: '#ffe14d',
                kind: 'sword_clash',
                rotation: Math.random() * Math.PI,
              });
            }
            if (this.clashSoundCooldown <= 0) {
              sound.playClashTick();
              this.clashSoundCooldown = 0.14;
            }

            if (bestEnemy.hp <= 0) {
              if (s.team === 'player') {
                this.stats.roadClashKills += 1;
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
          // No enemy in melee range -> keep marching forward (teammates overlap naturally into the front!)
          s.mode = 'marching';
          if (s.attackCooldown > 0) {
            s.attackCooldown = Math.max(0, s.attackCooldown - dt);
          }

          const slowMove = s.slowTimer > 0 ? 0.4 : 1.0;
          const speed = s.moveSpeed * this.getTeamSpeedMult(s.team) * slowMove;
          s.progress += (speed / Math.max(edge.length, 20)) * dt;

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

    // 3. Process sieging soldiers attacking enemy/neutral castle gates
    for (const s of this.soldiers) {
      if (s.hp <= 0 || s.mode !== 'sieging') continue;
      const target = this.nodeMap.get(s.toNodeId);
      if (!target) {
        s.hp = 0;
        continue;
      }

      // If castle already fell to our team this frame, march right inside!
      if (target.team === s.team) {
        target.garrisonHp += s.hp;
        this.syncNodeTroops(target);
        s.hp = 0;
        continue;
      }

      const aspdMult = s.slowTimer > 0 ? 0.65 : 1.0;
      s.attackCooldown -= dt * aspdMult;

      if (s.attackCooldown <= 0) {
        s.attackCooldown = 1 / s.attackSpeed;
        s.swingTimer = 0.22;

        if (target.shieldTimer > 0) {
          if (this.shieldTextCooldown <= 0) {
            this.spawnFloatText(target.x, target.y - 36, '🛡 格挡!', '#ffe26a');
            this.shieldTextCooldown = 0.6;
          }
          continue;
        }

        const defMult = this.getNodeDefenseMult(target);
        const dmg = (s.attack * this.getTeamAttackMult(s.team)) / defMult;
        target.garrisonHp -= dmg;
        this.syncNodeTroops(target);
        target.hitFlash = 0.14;

        if (Math.random() < 0.35) {
          const sp = this.getSoldierPosition(s);
          this.particles.push({
            x: (sp.x + target.x) / 2 + (Math.random() - 0.5) * 10,
            y: (sp.y + target.y) / 2 + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 24,
            vy: -16,
            life: 0.2,
            maxLife: 0.2,
            size: 7.5,
            color: '#ffe14d',
            kind: 'sword_clash',
            rotation: Math.random() * Math.PI,
          });
        }
        if (this.clashSoundCooldown <= 0) {
          sound.playClashTick();
          this.clashSoundCooldown = 0.16;
        }

        // Castle HP depleted -> Capture! All surviving besiegers of s.team occupy the castle!
        if (target.garrisonHp <= 0.01) {
          this.captureNode(target, s.team);
        }
      }
    }

    // 4. Prune dead/absorbed soldiers
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      if (this.soldiers[i].hp <= 0) {
        this.soldiers.splice(i, 1);
      }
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
    // Absorb soldier's remaining HP into friendly castle total HP
    target.garrisonHp += s.hp;
    this.syncNodeTroops(target);
    target.pulseTimer = 0.14;
    s.hp = 0;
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
    const unitHp = UNIT_STATS_BY_TEAM[conqueror].maxHp;

    // Gather all surviving besiegers of conqueror around this castle and convert their HP into new garrisonHp
    let survivorHp = 0;
    for (const s of this.soldiers) {
      if (s.hp > 0 && s.mode === 'sieging' && s.toNodeId === target.id && s.team === conqueror) {
        survivorHp += s.hp;
        s.hp = 0;
      }
    }

    target.team = conqueror;
    target.garrisonHp = Math.max(unitHp, survivorHp);
    this.syncNodeTroops(target);
    target.frozenTimer = 0;
    target.shieldTimer = 0;
    target.pulseTimer = 0.42;

    // Sever old supply lines attached to this captured node
    this.supplyLines = this.supplyLines.filter((l) => l.fromNodeId !== target.id && l.toNodeId !== target.id);

    const isPlayerCap = conqueror === 'player';
    if (isPlayerCap && prevTeam !== 'player') {
      this.stats.nodesCaptured++;
    }
    sound.playCapture(isPlayerCap);
    this.spawnRing(target.x, target.y, isPlayerCap ? '#5fb0ff' : '#ff6b6b', NODE_CONFIG[target.type].radius + 26, 0.45);
    this.spawnFloatText(target.x, target.y - 40, isPlayerCap ? '⚑ 占领成功!' : '⚑ 据点失守', isPlayerCap ? '#8cd1ff' : '#ff9494');
  }

  /** Garrison soldiers inside a besieged castle fight back against gate besiegers */
  private updateSiegeRetaliation(dt: number): void {
    for (const n of this.nodes) {
      if (n.garrisonHp <= 0.01 || n.frozenTimer > 0) continue;

      const besiegers = this.soldiers.filter(
        (s) => s.hp > 0 && s.mode === 'sieging' && s.toNodeId === n.id && s.team !== n.team
      );
      if (besiegers.length === 0) continue;

      n.siegeRetaliateTimer -= dt;
      if (n.siegeRetaliateTimer > 0) continue;

      const defStats = UNIT_STATS_BY_TEAM[n.team];
      n.siegeRetaliateTimer = 1 / defStats.attackSpeed;

      // Active defenders match attacking pressure up to current garrison count (preserves intuitive troop-count outcomes!)
      const garrisonCount = Math.max(1, Math.ceil(n.troops));
      const activeDefenders = Math.min(garrisonCount, besiegers.length);
      const strikeDmg = defStats.attack * this.getTeamAttackMult(n.team);

      // Focus fire frontmost / lowest-HP besiegers cleanly
      besiegers.sort((a, b) => a.hp - b.hp || a.id - b.id);
      let cursor = 0;
      for (let k = 0; k < activeDefenders; k++) {
        while (cursor < besiegers.length && besiegers[cursor].hp <= 0) {
          cursor++;
        }
        if (cursor >= besiegers.length) break;
        const victim = besiegers[cursor];
        victim.hp -= strikeDmg;
        victim.hitFlash = 0.14;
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
      const range = cfg.towerRange![n.level - 1];
      const fireRate = cfg.towerFireRate![n.level - 1];
      const damage = cfg.towerDamage![n.level - 1];

      let bestTarget: SoldierState | null = null;
      let bestScore = Infinity;
      for (const s of this.soldiers) {
        if (s.team === n.team || s.hp <= 0) continue;
        const p = this.getSoldierPosition(s);
        const d = Math.hypot(p.x - n.x, p.y - n.y);
        if (d <= range) {
          // Prefer closest / lowest-HP enemy in range
          const score = d * 0.7 + s.hp * 2;
          if (score < bestScore) {
            bestScore = score;
            bestTarget = s;
          }
        }
      }

      if (bestTarget) {
        const tp = this.getSoldierPosition(bestTarget);
        this.projectiles.push({
          id: this.nextId++,
          team: n.team,
          x: n.x,
          y: n.y - 24,
          tx: tp.x,
          ty: tp.y,
          targetSoldierId: bestTarget.id,
          speed: 460,
          damage,
        });
        n.towerCooldown = 1 / fireRate;
        if (n.team === 'player') {
          sound.playArrow();
        }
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
          soldier.hp -= pr.damage;
          soldier.hitFlash = 0.16;
          if (soldier.hp <= 0 && pr.team === 'player') {
            this.stats.roadClashKills += 1;
          }
          this.particles.push({
            x: pr.tx,
            y: pr.ty,
            vx: (Math.random() - 0.5) * 40,
            vy: -20 - Math.random() * 20,
            life: 0.22,
            maxLife: 0.22,
            size: 5,
            color: '#ffe57f',
            kind: 'spark',
          });
        }
        this.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.y += (dy / dist) * step;
      }
    }
  }

  private updateParticles(dt: number): void {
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
      this.dispatchStreams.some((st) => (st.team === 'enemy1' || st.team === 'enemy2') && st.remaining > 0);
    if (!enemiesAlive) {
      const allOwned = this.nodes.every((n) => n.team === 'player');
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

  public spawnFloatText(x: number, y: number, text: string, color: string): void {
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
    });
  }
}
