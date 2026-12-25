import { sound } from './audio';
import { NODE_CONFIG, WORLD_HEIGHT, WORLD_WIDTH } from './constants';
import { GameEngine } from './engine';
import { sampleQuadCurve } from './maps';
import { NodeState, SpellId, Vec2 } from './types';

export interface DragVisualState {
  active: boolean;
  chainIds: string[];
  pointer: Vec2;
  hoverNodeId: string | null;
  supplyHoverTargetId: string | null;
  supplyHoverProgress: number; // 0..1
  supplyLocked: boolean;
  supplyAction: 'create' | 'cancel';
}

export interface ViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export class InputController {
  private canvas: HTMLCanvasElement;
  private engine: GameEngine;

  public transform: ViewportTransform = { scale: 1, offsetX: 0, offsetY: 0 };
  public drag: DragVisualState = {
    active: false,
    chainIds: [],
    pointer: { x: 0, y: 0 },
    hoverNodeId: null,
    supplyHoverTargetId: null,
    supplyHoverProgress: 0,
    supplyLocked: false,
    supplyAction: 'create',
  };

  public armedSpell: SpellId | null = null;
  public hoverWorld: Vec2 = { x: -999, y: -999 };
  public inspectedNodeId: string | null = null;

  private pointerDownPos: Vec2 | null = null;
  private activePointerId: number | null = null;
  private downNodeId: string | null = null;
  private movedFar = false;
  private lastTapNodeId: string | null = null;
  private lastTapTime = 0;

  private onToast: (msg: string) => void;
  private onInspect: (node: NodeState | null) => void;
  private onSpellArmChange: (spell: SpellId | null) => void;

  constructor(
    canvas: HTMLCanvasElement,
    engine: GameEngine,
    callbacks: {
      onToast: (msg: string) => void;
      onInspect: (node: NodeState | null) => void;
      onSpellArmChange: (spell: SpellId | null) => void;
    }
  ) {
    this.canvas = canvas;
    this.engine = engine;
    this.onToast = callbacks.onToast;
    this.onInspect = callbacks.onInspect;
    this.onSpellArmChange = callbacks.onSpellArmChange;

    this.bindEvents();
  }

  public setEngine(engine: GameEngine): void {
    this.engine = engine;
    this.resetDrag();
    this.setArmedSpell(null);
    this.inspectedNodeId = null;
    this.onInspect(null);
  }

  public setArmedSpell(spell: SpellId | null): void {
    this.armedSpell = spell;
    this.onSpellArmChange(spell);
  }

  public update(dt: number): void {
    // Track 0.45s hover over another friendly node to lock creating or canceling a persistent supply line
    if (this.drag.active && this.drag.chainIds.length === 1 && this.drag.hoverNodeId) {
      const srcId = this.drag.chainIds[0];
      const hovId = this.drag.hoverNodeId;
      const hovNode = this.engine.nodeMap.get(hovId);
      if (hovId !== srcId && hovNode && hovNode.team === 'player') {
        const action: 'create' | 'cancel' = this.engine.hasSupplyLine(srcId, hovId, 'player')
          ? 'cancel'
          : 'create';
        this.drag.supplyAction = action;
        if (this.drag.supplyHoverTargetId === hovId) {
          this.drag.supplyHoverProgress = Math.min(1, this.drag.supplyHoverProgress + dt / 0.45);
          if (this.drag.supplyHoverProgress >= 1 && !this.drag.supplyLocked) {
            this.drag.supplyLocked = true;
            sound.playChainSelect(action === 'cancel' ? 1 : 4);
          }
        } else {
          this.drag.supplyHoverTargetId = hovId;
          this.drag.supplyHoverProgress = 0;
          this.drag.supplyLocked = false;
        }
        return;
      }
    }
    this.drag.supplyHoverTargetId = null;
    this.drag.supplyHoverProgress = 0;
    this.drag.supplyLocked = false;
    this.drag.supplyAction = 'create';
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.transform.offsetX) / this.transform.scale,
      y: (sy - this.transform.offsetY) / this.transform.scale,
    };
  }

  public updateViewport(cssWidth: number, cssHeight: number): void {
    const scale = Math.min(cssWidth / WORLD_WIDTH, cssHeight / WORLD_HEIGHT);
    const offsetX = (cssWidth - WORLD_WIDTH * scale) / 2;
    const offsetY = (cssHeight - WORLD_HEIGHT * scale) / 2;
    this.transform = { scale, offsetX, offsetY };
  }

  private getUpgradeBadgePos(n: NodeState): Vec2 {
    const r = NODE_CONFIG[n.type].radius;
    return { x: n.x + r * 0.78, y: n.y - r * 0.88 };
  }

  private hitUpgradeBadge(pos: Vec2): NodeState | null {
    for (const n of this.engine.nodes) {
      if (n.team !== 'player' || !this.engine.canUpgradeNode(n)) continue;
      const bp = this.getUpgradeBadgePos(n);
      if (Math.hypot(pos.x - bp.x, pos.y - bp.y) <= 18) {
        return n;
      }
    }
    return null;
  }

  private hitSupplyCancel(pos: Vec2): string | null {
    for (const line of this.engine.supplyLines) {
      if (line.team !== 'player') continue;
      const edge = this.engine.getEdgeBetween(line.fromNodeId, line.toNodeId);
      const a = this.engine.nodeMap.get(line.fromNodeId);
      const b = this.engine.nodeMap.get(line.toNodeId);
      if (!a || !b) continue;
      const mid = edge
        ? sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, 0.5)
        : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (Math.hypot(pos.x - mid.x, pos.y - mid.y) <= 18) {
        return line.id;
      }
    }
    return null;
  }

  private hitNode(pos: Vec2, extraPad = 10): NodeState | null {
    let best: NodeState | null = null;
    let bestD = Infinity;
    for (const n of this.engine.nodes) {
      const hitR = NODE_CONFIG[n.type].radius + extraPad;
      const d = Math.hypot(pos.x - n.x, pos.y - n.y);
      if (d <= hitR && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private resetDrag(): void {
    this.drag.active = false;
    this.drag.chainIds = [];
    this.drag.hoverNodeId = null;
    this.drag.supplyHoverTargetId = null;
    this.drag.supplyHoverProgress = 0;
    this.drag.supplyLocked = false;
    this.drag.supplyAction = 'create';
    this.pointerDownPos = null;
    this.activePointerId = null;
    this.downNodeId = null;
    this.movedFar = false;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      sound.unlock();
      if (e.button === 2) {
        this.resetDrag();
        this.setArmedSpell(null);
        return;
      }
      if (this.activePointerId !== null) return;
      const pos = this.screenToWorld(e.clientX, e.clientY);
      this.hoverWorld = pos;

      // While paused: ONLY allow inspecting nodes, never dispatch or cast spells!
      if (this.engine.paused) {
        const node = this.hitNode(pos, 14);
        this.inspectedNodeId = node ? node.id : null;
        this.onInspect(node);
        return;
      }
      if (this.engine.result) return;

      // Cast armed spell on tap
      if (this.armedSpell) {
        const hitN = this.hitNode(pos, 16);
        const res = this.engine.castSpell(this.armedSpell, pos, hitN?.id);
        if (res.ok) {
          this.setArmedSpell(null);
        } else if (res.msg) {
          this.onToast(res.msg);
        }
        return;
      }

      // Check golden upgrade arrow tap first
      const upNode = this.hitUpgradeBadge(pos);
      if (upNode) {
        if (this.engine.upgradeNode(upNode.id, 'player')) {
          this.inspectedNodeId = upNode.id;
          this.onInspect(upNode);
        }
        return;
      }

      // Check supply line midpoint cancel tap
      const cancelLineId = this.hitSupplyCancel(pos);
      if (cancelLineId) {
        this.engine.removeSupplyLine(cancelLineId);
        this.onToast('已断开该条持久补给线');
        return;
      }

      const hit = this.hitNode(pos, 12);
      this.activePointerId = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
      this.pointerDownPos = pos;
      this.movedFar = false;
      this.downNodeId = hit?.id ?? null;

      if (hit && hit.team === 'player') {
        this.drag.active = true;
        this.drag.chainIds = [hit.id];
        this.drag.pointer = pos;
        this.drag.hoverNodeId = hit.id;
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pos = this.screenToWorld(e.clientX, e.clientY);
      this.hoverWorld = pos;
      if (this.activePointerId !== e.pointerId) return;

      if (this.pointerDownPos && Math.hypot(pos.x - this.pointerDownPos.x, pos.y - this.pointerDownPos.y) > 12) {
        this.movedFar = true;
      }

      if (!this.drag.active) return;
      this.drag.pointer = pos;

      const hover = this.hitNode(pos, 14);
      this.drag.hoverNodeId = hover?.id ?? null;

      // Multi-node chain swipe: passing over additional friendly nodes adds them unless locking a 1-to-1 supply line!
      if (hover && hover.team === 'player' && !this.drag.chainIds.includes(hover.id)) {
        // Wait briefly before chaining when hovering only 1 node? No: chain immediately ONLY if we drag *through*
        // We allow 1-to-1 hover supply lock on the hovered target (so keep hover as target, and chain when user moves out of hover!)
        if (this.drag.chainIds.length >= 2) {
          this.drag.chainIds.push(hover.id);
          sound.playChainSelect(this.drag.chainIds.length - 1);
        } else if (this.drag.supplyHoverTargetId && this.drag.supplyHoverTargetId !== hover.id) {
          // User swept past a friendly node onto another node -> convert previous friendly node into chain!
          const prevFriendly = this.drag.supplyHoverTargetId;
          if (!this.drag.chainIds.includes(prevFriendly)) {
            this.drag.chainIds.push(prevFriendly);
            sound.playChainSelect(this.drag.chainIds.length - 1);
          }
        }
      } else if (!hover && this.drag.supplyHoverTargetId && !this.drag.supplyLocked && this.drag.supplyHoverProgress < 0.75) {
        // Swept THROUGH a friendly node toward an enemy/neutral target -> add that swept friendly node to chain!
        const sweptId = this.drag.supplyHoverTargetId;
        if (!this.drag.chainIds.includes(sweptId)) {
          this.drag.chainIds.push(sweptId);
          sound.playChainSelect(this.drag.chainIds.length - 1);
        }
        this.drag.supplyHoverTargetId = null;
        this.drag.supplyHoverProgress = 0;
      }
    });

    const finishPointer = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      const pos = this.screenToWorld(e.clientX, e.clientY);

      if (!this.movedFar) {
        // Clean tap (not a drag)
        const tapped = this.downNodeId ? this.engine.nodeMap.get(this.downNodeId) ?? null : null;
        if (tapped) {
          const now = performance.now();
          if (tapped.team === 'player' && this.lastTapNodeId === tapped.id && now - this.lastTapTime < 340) {
            // Double-tap friendly node to quick-upgrade!
            if (this.engine.upgradeNode(tapped.id, 'player')) {
              this.lastTapNodeId = null;
            }
          } else {
            this.lastTapNodeId = tapped.id;
            this.lastTapTime = now;
          }
        }
        this.inspectedNodeId = tapped ? tapped.id : null;
        this.onInspect(tapped);
        this.resetDrag();
        return;
      }

      // Drag release
      if (this.drag.active) {
        const target = this.hitNode(pos, 22);
        if (target) {
          // Case 1: 0.45s hover locked -> toggle persistent friendly supply line (create or cancel same-direction line)
          if (
            this.drag.supplyLocked &&
            this.drag.chainIds.length === 1 &&
            target.team === 'player' &&
            target.id === this.drag.supplyHoverTargetId
          ) {
            const toggleRes = this.engine.toggleSupplyLine(this.drag.chainIds[0], target.id, 'player');
            if (toggleRes === 'removed') {
              this.onToast('已取消该条持久补给线');
            }
          } else {
            // Case 2: Standard 50% dispatch from all chained friendly nodes (auto-redirects to front blocker if behind enemy lines)
            let sentAny = 0;
            for (const srcId of this.drag.chainIds) {
              if (srcId === target.id) continue;
              if (this.engine.dispatchSquad(srcId, target.id, 'player')) {
                sentAny++;
              }
            }
            if (sentAny > 0) {
              sound.playDispatch(sentAny);
            }
          }
        }
      }
      this.resetDrag();
    };

    this.canvas.addEventListener('pointerup', finishPointer);
    this.canvas.addEventListener('pointercancel', finishPointer);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
