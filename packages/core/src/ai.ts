import { DIFFICULTIES, NODE_CONFIG } from './constants';
import { GameEngine } from './engine';
import { AiPersonality, DifficultyId, NodeState } from './types';

interface InterceptTracker {
  key: string;
  seenAt: number;
  handled: boolean;
}

export class AiCommander {
  public readonly team: 'enemy1' | 'enemy2';
  public readonly personality: AiPersonality;
  public difficultyId: DifficultyId;

  private thinkTimer = 1.1;
  private supplyTimer = 4.5;
  private trackedThreats = new Map<string, InterceptTracker>();

  constructor(team: 'enemy1' | 'enemy2', personality: AiPersonality, difficultyId: DifficultyId) {
    this.team = team;
    this.personality = personality;
    this.difficultyId = difficultyId;
    const cfg = DIFFICULTIES[difficultyId];
    this.thinkTimer = cfg.thinkMin * (0.75 + Math.random() * 0.4);
  }

  public update(engine: GameEngine, dt: number): void {
    if (engine.paused || engine.result) return;
    const cfg = DIFFICULTIES[this.difficultyId];
    const myNodes = engine.nodes.filter((n) => n.team === this.team && n.frozenTimer <= 0);
    if (myNodes.length === 0) return;

    // 1. Reactive mid-road interception (with realistic human reaction delay!)
    if (cfg.canIntercept) {
      this.handleInterceptions(engine, myNodes, cfg);
    }

    // 2. Dynamic backline supply line maintenance
    if (cfg.canUseSupplyLines) {
      this.supplyTimer -= dt;
      if (this.supplyTimer <= 0) {
        this.supplyTimer = this.difficultyId === 'master' ? 3.5 : 5.5;
        this.manageSupplyLines(engine, myNodes);
      }
    }

    // 3. Main tactical think cycle (pure APM & decision quality, ZERO stat cheating)
    this.thinkTimer -= dt;
    if (this.thinkTimer > 0) return;
    this.thinkTimer = cfg.thinkMin + Math.random() * (cfg.thinkMax - cfg.thinkMin);

    // Try strategic upgrade first
    if (this.tryUpgrade(engine, myNodes, cfg)) {
      // On Casual/Standard, upgrading consumes this think cycle; Hard/Master can still issue orders!
      if (this.difficultyId === 'casual' || this.difficultyId === 'standard') return;
    }

    // Try flank backdoor raid on Hard/Master when opponent leaves a weak wing
    if (cfg.canFlankRaid && this.tryFlankRaid(engine, myNodes, cfg)) {
      if (this.difficultyId === 'hard') return;
    }

    // Core offensive / expansion / reinforcement move
    this.executeMainTactic(engine, myNodes, cfg);
  }

  private handleInterceptions(
    engine: GameEngine,
    myNodes: NodeState[],
    cfg: (typeof DIFFICULTIES)[DifficultyId]
  ): void {
    const now = engine.stats.elapsed;
    const threats = engine.getIncomingThreatsForTeam(this.team);
    const activeKeys = new Set<string>();

    for (const th of threats) {
      if (th.count < 3) continue;
      const target = engine.nodeMap.get(th.toNodeId);
      if (!target || target.team !== this.team) continue;

      activeKeys.add(th.key);
      let rec = this.trackedThreats.get(th.key);
      if (!rec) {
        rec = { key: th.key, seenAt: now, handled: false };
        this.trackedThreats.set(th.key, rec);
      }
      if (rec.handled) continue;
      if (now - rec.seenAt < cfg.interceptDelay) continue;

      // On Hard/Master with towerBaiting, wait slightly so clash happens under friendly tower fire
      if (cfg.towerBaiting && th.leadProgress < 0.35 && this.isNearFriendlyTower(engine, target)) {
        continue;
      }

      const neededToSurvive = th.count - target.troops * engine.getNodeDefenseMult(target) * 0.85;
      const shouldIntercept =
        neededToSurvive > 0 ||
        (this.difficultyId === 'master' && th.count >= 6 && target.troops >= th.count * 1.15);

      if (!shouldIntercept) continue;

      const canCounterFromTarget =
        target.frozenTimer <= 0 &&
        Math.floor(target.troops * 0.5) >= Math.max(3, th.count * 0.55) &&
        target.type !== 'fortress';

      if (canCounterFromTarget && th.leadProgress > 0.22 && th.leadProgress < 0.85) {
        if (engine.dispatchSquad(target.id, th.fromNodeId, this.team)) {
          rec.handled = true;
          continue;
        }
      }

      const helpers = myNodes
        .filter((n) => n.id !== target.id && n.troops >= 8 && engine.getEdgeBetween(n.id, target.id))
        .sort((a, b) => b.troops - a.troops);

      if (helpers.length > 0) {
        if (engine.dispatchSquad(helpers[0].id, target.id, this.team)) {
          rec.handled = true;
        }
      }
    }

    for (const key of this.trackedThreats.keys()) {
      if (!activeKeys.has(key)) this.trackedThreats.delete(key);
    }
  }

  private isNearFriendlyTower(engine: GameEngine, target: NodeState): boolean {
    for (const n of engine.nodes) {
      if (
        n.team === this.team &&
        n.type === 'tower' &&
        Math.hypot(n.x - target.x, n.y - target.y) <= engine.getTowerRange(n)
      ) {
        return true;
      }
    }
    return false;
  }

  private manageSupplyLines(engine: GameEngine, myNodes: NodeState[]): void {
    // Identify frontline nodes (directly adjacent to non-friendly nodes)
    const frontline = new Set<string>();
    for (const n of myNodes) {
      const nbs = engine.adj.get(n.id) ?? [];
      if (nbs.some((nb) => engine.nodeMap.get(nb.to)?.team !== this.team)) {
        frontline.add(n.id);
      }
    }

    // Backline producing nodes establish supply lines toward the closest frontline node
    for (const n of myNodes) {
      if (frontline.has(n.id) || n.type === 'tower' || n.type === 'altar') continue;
      const alreadyHas = engine.supplyLines.some((l) => l.fromNodeId === n.id);
      if (alreadyHas) continue;

      let bestFront: NodeState | null = null;
      let bestDist = Infinity;
      for (const fId of frontline) {
        const fNode = engine.nodeMap.get(fId)!;
        const d = Math.hypot(fNode.x - n.x, fNode.y - n.y);
        if (d < bestDist) {
          bestDist = d;
          bestFront = fNode;
        }
      }
      if (bestFront) {
        engine.setSupplyLine(n.id, bestFront.id, this.team);
      }
    }
  }

  private tryUpgrade(
    engine: GameEngine,
    myNodes: NodeState[],
    cfg: (typeof DIFFICULTIES)[DifficultyId]
  ): boolean {
    const candidates = myNodes.filter((n) => engine.canUpgradeNode(n));
    if (candidates.length === 0) return false;

    for (const n of candidates) {
      const cap = NODE_CONFIG[n.type].caps[n.level - 1];
      const cost = engine.getUpgradeCost(n);
      const underAttack = engine.isNodeUnderAttack(n.id, this.team);
      if (underAttack) continue;

      if (!cfg.smartUpgrades) {
        // Casual: only upgrades occasionally when nearly capped
        if (n.troops >= cap * 0.9 && Math.random() < 0.35) {
          return engine.upgradeNode(n.id, this.team);
        }
      } else {
        // Smart upgrade: prioritize camps, towers near front, fortresses when safe buffer remains
        const buffer = this.personality === 'turtle' ? 5 : 8;
        if (n.troops >= cost + buffer) {
          if (n.type === 'camp' || n.type === 'tower' || n.type === 'spire' || this.personality === 'turtle') {
            return engine.upgradeNode(n.id, this.team);
          }
        }
      }
    }
    return false;
  }

  private tryFlankRaid(
    engine: GameEngine,
    myNodes: NodeState[],
    cfg: (typeof DIFFICULTIES)[DifficultyId]
  ): boolean {
    const enemyTargets = engine.nodes.filter((n) => n.team !== this.team && n.team !== 'neutral' && n.shieldTimer <= 0);
    for (const target of enemyTargets) {
      if (target.troops > 10) continue; // Only raid genuinely vulnerable undefended flanks
      const adjacentMine = myNodes.filter(
        (n) => n.troops >= 10 && engine.getEdgeBetween(n.id, target.id)
      );
      if (adjacentMine.length === 0) continue;
      const needed = target.troops * engine.getNodeDefenseMult(target) + 2;
      const ready = adjacentMine.find((n) => Math.floor(n.troops * 0.5) >= needed);
      if (ready && cfg.canFlankRaid) {
        return engine.dispatchSquad(ready.id, target.id, this.team);
      }
    }
    return false;
  }

  private executeMainTactic(
    engine: GameEngine,
    myNodes: NodeState[],
    cfg: (typeof DIFFICULTIES)[DifficultyId]
  ): void {
    const potentialTargets = engine.nodes.filter((n) => n.team !== this.team && n.shieldTimer <= 0);
    if (potentialTargets.length === 0) return;

    let bestTarget: NodeState | null = null;
    let bestScore = -Infinity;
    let bestAttackers: NodeState[] = [];

    for (const target of potentialTargets) {
      // Find friendly nodes directly connected to target (or 1 hop away)
      const directSources = myNodes
        .filter((n) => n.troops >= 6 && engine.getEdgeBetween(n.id, target.id))
        .sort((a, b) => b.troops - a.troops);

      if (directSources.length === 0) continue;

      const selected = directSources.slice(0, cfg.maxSyncNodes);
      const totalSend = selected.reduce((acc, n) => acc + Math.floor(n.troops * 0.5), 0);

      // Estimate effective garrison (with deliberate noise on Casual/Standard!)
      const noiseFactor = 1 + (Math.random() * 2 - 1) * cfg.evalNoise;
      const incomingFriendly = engine.getIncomingFriendlyCount(target.id, this.team);
      const effectiveCost = target.troops * engine.getNodeDefenseMult(target) * noiseFactor;

      // Require winnable attack (unless Casual misjudges!)
      if (totalSend + incomingFriendly < effectiveCost + (this.difficultyId === 'casual' ? -1 : 2)) {
        continue;
      }

      // Pure fair tactical value scoring (NO hidden player bias in 1v1v1!)
      let value = 30;
      if (target.type === 'camp') value += 26;
      if (target.type === 'altar') value += 42;
      if (target.type === 'spire') value += 30;
      if (target.type === 'fortress') value += 28;
      if (target.type === 'tower') value += 28;
      if (target.team === 'neutral') {
        value += this.personality === 'expander' ? 24 : 12;
      } else {
        value += this.personality === 'raider' ? 22 : 14;
      }

      const avgDist =
        selected.reduce((acc, n) => acc + Math.hypot(n.x - target.x, n.y - target.y), 0) / selected.length;
      const score = value * 2.2 - effectiveCost * 1.4 - avgDist * 0.06 + (totalSend - effectiveCost) * 0.5;

      if (score > bestScore) {
        bestScore = score;
        bestTarget = target;
        bestAttackers = selected;
      }
    }

    if (bestTarget && bestAttackers.length > 0) {
      // On Master, don't overkill with 5 nodes when 1-2 nodes easily take it!
      let sentSoFar = 0;
      const targetNeed = bestTarget.troops * engine.getNodeDefenseMult(bestTarget) + 4;
      for (const src of bestAttackers) {
        if (this.difficultyId === 'master' && sentSoFar >= targetNeed) break;
        const amt = Math.floor(src.troops * 0.5);
        if (engine.dispatchSquad(src.id, bestTarget.id, this.team)) {
          sentSoFar += amt;
        }
      }
      return;
    }

    // Fallback: push troops from capped/rich backline nodes toward the front
    const frontline = myNodes.filter((n) =>
      (engine.adj.get(n.id) ?? []).some((nb) => engine.nodeMap.get(nb.to)?.team !== this.team)
    );
    const backline = myNodes
      .filter((n) => !frontline.includes(n) && n.troops >= 14)
      .sort((a, b) => b.troops - a.troops);

    if (backline.length > 0 && frontline.length > 0) {
      const src = backline[0];
      const dst = frontline.sort(
        (a, b) => Math.hypot(a.x - src.x, a.y - src.y) - Math.hypot(b.x - src.x, b.y - src.y)
      )[0];
      engine.dispatchSquad(src.id, dst.id, this.team);
    }
  }
}
