import { sound } from './audio';
import { NODE_CONFIG, WORLD_WIDTH } from './constants';
import { DEFAULT_PC_VIEWPORT, ViewportProfile } from './contracts';
import { GameEngine } from './engine';
import { sampleQuadCurve } from './maps';
import { getSpellDef } from './spells';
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
  public teleportSourceNodeId: string | null = null;
  public hoverEdgeId: string | null = null;
  public hoverWorld: Vec2 = { x: -999, y: -999 };
  public inspectedNodeId: string | null = null;

  private pointerDownPos: Vec2 | null = null;
  private activePointerId: number | null = null;
  private downNodeId: string | null = null;
  private movedFar = false;
  private teleportDragging = false;
  private lastTapNodeId: string | null = null;
  private lastTapTime = 0;

  private onToast: (msg: string) => void;
  private onInspect: (node: NodeState | null) => void;
  private onSpellArmChange: (spell: SpellId | null) => void;
  private viewport: ViewportProfile;

  constructor(
    canvas: HTMLCanvasElement,
    engine: GameEngine,
    callbacks: {
      onToast: (msg: string) => void;
      onInspect: (node: NodeState | null) => void;
      onSpellArmChange: (spell: SpellId | null) => void;
    },
    viewport: ViewportProfile = DEFAULT_PC_VIEWPORT
  ) {
    this.canvas = canvas;
    this.engine = engine;
    this.onToast = callbacks.onToast;
    this.onInspect = callbacks.onInspect;
    this.onSpellArmChange = callbacks.onSpellArmChange;
    this.viewport = viewport;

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
    this.teleportSourceNodeId = null;
    this.teleportDragging = false;
    this.hoverEdgeId = null;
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
    let sx: number;
    let sy: number;
    if (this.viewport.isRotatedLandscape()) {
      sx = clientY - rect.top;
      sy = rect.right - clientX;
    } else {
      sx = clientX - rect.left;
      sy = clientY - rect.top;
    }
    return {
      x: (sx - this.transform.offsetX) / this.transform.scale,
      y: (sy - this.transform.offsetY) / this.transform.scale,
    };
  }

  public updateViewport(cssWidth: number, cssHeight: number): void {
    const worldW = this.engine.worldWidth;
    const worldH = this.engine.worldHeight;

    if (this.viewport.isCompactViewport() && this.engine.nodes.length > 0) {
      // Smart mobile framing: crop excess decorative forest margins so nodes, roads & soldiers
      // fill the compact phone landscape viewport (~60-85% larger linear scale!)
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const n of this.engine.nodes) {
        const r = NODE_CONFIG[n.type].radius;
        const padX = r + (n.isBossCore ? 58 : 42);
        const padTop = r + (n.isBossCore ? 76 : n.type === 'altar' || n.isBossAnchor ? 60 : 52);
        const padBot = r + 38;
        if (n.x - padX < minX) minX = n.x - padX;
        if (n.x + padX > maxX) maxX = n.x + padX;
        if (n.y - padTop < minY) minY = n.y - padTop;
        if (n.y + padBot > maxY) maxY = n.y + padBot;
      }

      for (const e of this.engine.edges) {
        const a = this.engine.nodeMap.get(e.from);
        const b = this.engine.nodeMap.get(e.to);
        if (!a || !b) continue;
        const mid = sampleQuadCurve(a, { x: e.cx, y: e.cy }, b, 0.5);
        if (mid.x - 32 < minX) minX = mid.x - 32;
        if (mid.x + 32 > maxX) maxX = mid.x + 32;
        if (mid.y - 32 < minY) minY = mid.y - 32;
        if (mid.y + 32 > maxY) maxY = mid.y + 32;
      }

      if (this.engine.bossId) {
        minY -= 20;
      }

      minX = Math.max(0, minX);
      maxX = Math.min(worldW, maxX);
      minY = Math.max(0, minY);
      maxY = Math.min(worldH, maxY);

      const viewW = Math.max(320, maxX - minX);
      const viewH = Math.max(240, maxY - minY);
      const scale = Math.min(cssWidth / viewW, cssHeight / viewH);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const offsetX = cssWidth / 2 - cx * scale;
      const offsetY = cssHeight / 2 - cy * scale;
      this.transform = { scale, offsetX, offsetY };
      return;
    }

    const scale = Math.min(cssWidth / worldW, cssHeight / worldH);
    const offsetX = (cssWidth - worldW * scale) / 2;
    const offsetY = (cssHeight - worldH * scale) / 2;
    this.transform = { scale, offsetX, offsetY };
  }

  private getMapUiScale(): number {
    const base = Math.max(1, this.engine.worldWidth / WORLD_WIDTH);
    const mult = this.viewport.uiScaleMult
      ? this.viewport.uiScaleMult()
      : this.viewport.isCompactViewport()
        ? 1.18
        : 1;
    return base * mult;
  }

  private getUpgradeBadgePos(n: NodeState): Vec2 {
    const r = NODE_CONFIG[n.type].radius;
    const uiScale = 1 + (this.getMapUiScale() - 1) * 0.65;
    return { x: n.x + r * 0.78 * uiScale, y: n.y - r * 0.88 * uiScale };
  }

  private hitUpgradeBadge(pos: Vec2): NodeState | null {
    const hitR = 18 * this.getMapUiScale();
    for (const n of this.engine.nodes) {
      if (n.team !== 'player' || !this.engine.canUpgradeNode(n)) continue;
      const bp = this.getUpgradeBadgePos(n);
      if (Math.hypot(pos.x - bp.x, pos.y - bp.y) <= hitR) {
        return n;
      }
    }
    return null;
  }

  private hitSupplyCancel(pos: Vec2): string | null {
    const hitR = 18 * this.getMapUiScale();
    for (const line of this.engine.supplyLines) {
      if (line.team !== 'player') continue;
      const edge = this.engine.getEdgeBetween(line.fromNodeId, line.toNodeId);
      const a = this.engine.nodeMap.get(line.fromNodeId);
      const b = this.engine.nodeMap.get(line.toNodeId);
      if (!a || !b) continue;
      const mid = edge
        ? sampleQuadCurve(a, { x: edge.cx, y: edge.cy }, b, 0.5)
        : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (Math.hypot(pos.x - mid.x, pos.y - mid.y) <= hitR) {
        return line.id;
      }
    }
    return null;
  }

  private hitNode(pos: Vec2, extraPad = 10): NodeState | null {
    const uiScale = this.getMapUiScale();
    const touchBonus = this.viewport.hitPadBonus
      ? this.viewport.hitPadBonus()
      : this.viewport.isCompactViewport()
        ? 6
        : 0;
    let best: NodeState | null = null;
    let bestD = Infinity;
    for (const n of this.engine.nodes) {
      const hitR = NODE_CONFIG[n.type].radius + (extraPad + touchBonus) * uiScale;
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
    this.teleportDragging = false;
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

      // Handle armed spells
      if (this.armedSpell) {
        const def = getSpellDef(this.armedSpell);

        // Two-node spell (Void Teleport): supports BOTH tap-source->tap-dest AND drag-source->dest
        if (def.targetMode === 'two_nodes') {
          const hitN = this.hitNode(pos, 18);
          if (!this.teleportSourceNodeId) {
            if (hitN && hitN.team === 'player') {
              this.teleportSourceNodeId = hitN.id;
              this.teleportDragging = true;
              this.activePointerId = e.pointerId;
              this.canvas.setPointerCapture(e.pointerId);
              this.pointerDownPos = pos;
              this.movedFar = false;
              sound.playChainSelect(2);
              this.onToast('已锁定传送起点：点击或直接拖向目标据点释放！');
            } else {
              this.onToast('请先点击一个己方据点作为虚空传送起点');
            }
            return;
          }

          if (!hitN) {
            this.teleportSourceNodeId = null;
            this.onToast('已取消起点选择，请重新点击己方起点据点');
            return;
          }
          if (hitN.id === this.teleportSourceNodeId) {
            this.teleportSourceNodeId = null;
            this.onToast('已取消传送起点选择');
            return;
          }

          const res = this.engine.castSpell(
            this.armedSpell,
            pos,
            hitN.id,
            this.teleportSourceNodeId
          );
          if (res.ok) {
            this.setArmedSpell(null);
          } else if (res.msg) {
            this.onToast(res.msg);
          }
          return;
        }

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

      if (this.armedSpell) {
        const def = getSpellDef(this.armedSpell);
        if (def.targetMode === 'road_edge') {
          const nearest = this.engine.findNearestEdge(pos, 60 * this.getMapUiScale());
          this.hoverEdgeId = nearest?.edge.id ?? null;
        } else {
          this.hoverEdgeId = null;
        }
      } else {
        this.hoverEdgeId = null;
      }

      if (this.activePointerId !== e.pointerId) return;

      if (
        this.pointerDownPos &&
        Math.hypot(pos.x - this.pointerDownPos.x, pos.y - this.pointerDownPos.y) > 12
      ) {
        this.movedFar = true;
      }

      if (this.teleportDragging) {
        return;
      }

      if (!this.drag.active) return;
      this.drag.pointer = pos;

      const hover = this.hitNode(pos, 14);
      this.drag.hoverNodeId = hover?.id ?? null;

      if (this.drag.supplyHoverTargetId && hover?.id !== this.drag.supplyHoverTargetId) {
        if (!this.drag.supplyLocked && this.drag.supplyHoverProgress < 0.75) {
          const sweptId = this.drag.supplyHoverTargetId;
          if (!this.drag.chainIds.includes(sweptId)) {
            this.drag.chainIds.push(sweptId);
            sound.playChainSelect(this.drag.chainIds.length - 1);
          }
        }
        this.drag.supplyHoverTargetId = null;
        this.drag.supplyHoverProgress = 0;
        this.drag.supplyLocked = false;
        this.drag.supplyAction = 'create';
      }

      if (hover && hover.team === 'player' && !this.drag.chainIds.includes(hover.id)) {
        if (this.drag.chainIds.length >= 2) {
          this.drag.chainIds.push(hover.id);
          sound.playChainSelect(this.drag.chainIds.length - 1);
        } else if (this.drag.supplyHoverTargetId !== hover.id) {
          this.drag.supplyHoverTargetId = hover.id;
          this.drag.supplyHoverProgress = 0;
          this.drag.supplyLocked = false;
          this.drag.supplyAction = this.engine.hasSupplyLine(
            this.drag.chainIds[0],
            hover.id,
            'player'
          )
            ? 'cancel'
            : 'create';
        }
      }
    });

    const finishPointer = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      const pos = this.screenToWorld(e.clientX, e.clientY);

      // Complete Void Teleport drag gesture if user dragged from source to target node!
      if (this.teleportDragging && this.armedSpell && this.teleportSourceNodeId) {
        const wasDrag = this.movedFar;
        const srcId = this.teleportSourceNodeId;
        this.activePointerId = null;
        this.pointerDownPos = null;
        this.movedFar = false;
        this.teleportDragging = false;

        if (wasDrag) {
          const target = this.hitNode(pos, 24);
          if (target && target.id !== srcId) {
            const res = this.engine.castSpell(this.armedSpell, pos, target.id, srcId);
            if (res.ok) {
              this.setArmedSpell(null);
            } else if (res.msg) {
              this.onToast(res.msg);
            }
          }
        }
        return;
      }

      if (!this.movedFar) {
        const tapped = this.downNodeId ? this.engine.nodeMap.get(this.downNodeId) ?? null : null;
        if (tapped) {
          const now = performance.now();
          if (
            tapped.team === 'player' &&
            this.lastTapNodeId === tapped.id &&
            now - this.lastTapTime < 340
          ) {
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

      if (this.drag.active) {
        const target = this.hitNode(pos, 22);
        if (target) {
          if (
            this.drag.supplyLocked &&
            this.drag.chainIds.length === 1 &&
            target.team === 'player' &&
            target.id === this.drag.supplyHoverTargetId
          ) {
            const toggleRes = this.engine.toggleSupplyLine(
              this.drag.chainIds[0],
              target.id,
              'player'
            );
            if (toggleRes === 'removed') {
              this.onToast('已取消该条持久补给线');
            }
          } else {
            if (
              this.drag.chainIds.length === 1 &&
              this.drag.supplyHoverTargetId &&
              target.id !== this.drag.supplyHoverTargetId &&
              !this.drag.supplyLocked &&
              this.drag.supplyHoverProgress < 0.75
            ) {
              const sweptId = this.drag.supplyHoverTargetId;
              if (!this.drag.chainIds.includes(sweptId)) {
                this.drag.chainIds.push(sweptId);
              }
            }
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
