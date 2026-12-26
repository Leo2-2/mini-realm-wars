import { DIFFICULTIES } from './constants';
import { getReachableNodeIds } from './expedition';
import { CAMP_CONFIG, EXPEDITION_MAX_DEPTH, SPELL_LEVEL_CONFIG } from './runData';
import {
  ExpeditionNode,
  ExpeditionNodeType,
  RunState,
  SpellLevel,
} from './runTypes';
import { DifficultyId, SpellId } from './types';

export interface RunUICallbacks {
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStartNewRun: (diff: DifficultyId) => void;
  onContinueRun: () => void;
  onAbandonRun: () => void;
  onReturnTitle: () => void;
  onEnterNode: (nodeId: string) => void;
  onClaimReward: (rewardId: string) => void;
  onResolveCamp: (action: 'rest' | 'refine' | 'full_prep', spellId?: SpellId) => void;
  onBuyShopItem: (itemId: string) => void;
  onRerollShop: () => void;
  onLeaveShop: () => void;
  onSelectEventChoice: (choiceId: string) => void;
  onFinishEvent: () => void;
  onFinishSummary: () => void;
}

const DIFF_ORDER: readonly DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
const SPELL_ORDER: readonly SpellId[] = ['holy_shield', 'meteor', 'frost_nova'];

const SPELL_META: Record<SpellId, { name: string; icon: string }> = {
  holy_shield: { name: '圣光壁垒', icon: '🛡' },
  meteor: { name: '烈焰陨石', icon: '☄' },
  frost_nova: { name: '极寒冰封', icon: '❄' },
};

const NODE_TYPE_META: Record<ExpeditionNodeType, { icon: string; badge: string }> = {
  battle: { icon: '⚔', badge: '遭遇战' },
  elite: { icon: '💀', badge: '精英战' },
  event: { icon: '❓', badge: '奇遇' },
  camp: { icon: '🔥', badge: '营地' },
  shop: { icon: '💰', badge: '商队' },
  boss: { icon: '👑', badge: '终局战' },
};

const LAYER_MILESTONE_LABEL: Record<number, string> = {
  12: '终局',
  11: '整备',
  9: '精英',
  8: '补给',
  5: '枢纽',
  4: '精英',
};

function computeDisplayDepth(run: RunState): number {
  const currentNode = run.currentNodeId
    ? run.nodes.find((n) => n.id === run.currentNodeId) ?? null
    : null;
  return currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, run.depth + 1);
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class RunUIController {
  private container: HTMLElement;
  private callbacks: RunUICallbacks;
  private confirmingAbandon = false;
  private mapObserver: ResizeObserver | null = null;
  private pendingRafId: number | null = null;

  constructor(container: HTMLElement, callbacks: RunUICallbacks) {
    this.container = container;
    this.callbacks = callbacks;
  }

  public show(): void {
    this.container.classList.remove('hidden');
  }

  public hide(): void {
    this.clearAsyncArtifacts();
    this.container.classList.add('hidden');
  }

  private clearAsyncArtifacts(): void {
    if (this.mapObserver) {
      this.mapObserver.disconnect();
      this.mapObserver = null;
    }
    if (this.pendingRafId !== null) {
      cancelAnimationFrame(this.pendingRafId);
      this.pendingRafId = null;
    }
  }

  public renderTitle(savedRun: RunState | null, selectedDiff: DifficultyId): void {
    this.clearAsyncArtifacts();
    if (!savedRun) {
      this.confirmingAbandon = false;
    }

    this.container.innerHTML = '';

    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'run-center-scroll title-scroll';

    const card = document.createElement('div');
    card.className = 'run-card title-card';

    // Header & Emblem
    const header = document.createElement('div');
    header.className = 'title-hero';
    header.innerHTML = `
      <div class="title-emblem">♛</div>
      <div class="title-hero-text">
        <h1>微境征途 · 肉鸽远征</h1>
        <p>${EXPEDITION_MAX_DEPTH}层羊皮纸分叉远征 · 预设道路半路拦截 · 纯 AI 零数值作弊</p>
      </div>
    `;
    card.appendChild(header);

    // Saved Run Banner (if present)
    if (savedRun) {
      const displayDepth = computeDisplayDepth(savedRun);
      const diffName = DIFFICULTIES[savedRun.difficulty].name;

      const savePanel = document.createElement('div');
      savePanel.className = 'saved-run-panel';

      const info = document.createElement('div');
      info.className = 'saved-run-info';
      info.innerHTML = `
        <div class="saved-run-badge">📜 发现未完成的远征存档</div>
        <div class="saved-run-meta">
          <span>第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层</span>
          <span>·</span>
          <span>♥ ${savedRun.hearts}/${savedRun.maxHearts}</span>
          <span>·</span>
          <span>💰 ${savedRun.gold}</span>
          <span>·</span>
          <span>${diffName}AI</span>
        </div>
        <div class="saved-run-spells">
          <span>🛡 Lv.${savedRun.spellLevels.holy_shield}</span>
          <span>☄ Lv.${savedRun.spellLevels.meteor}</span>
          <span>❄ Lv.${savedRun.spellLevels.frost_nova}</span>
        </div>
      `;
      savePanel.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'saved-run-actions';

      const continueBtn = document.createElement('button');
      continueBtn.className = 'primary-btn continue-run-btn';
      continueBtn.id = 'btn-continue-run';
      continueBtn.textContent = `▶ 继续远征（第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层 · ♥ ${savedRun.hearts}/${savedRun.maxHearts} · 💰 ${savedRun.gold} · ${diffName}）`;
      continueBtn.addEventListener('click', () => {
        this.confirmingAbandon = false;
        this.callbacks.onContinueRun();
      });
      actions.appendChild(continueBtn);

      if (!this.confirmingAbandon) {
        const abandonBtn = document.createElement('button');
        abandonBtn.className = 'secondary-btn abandon-btn';
        abandonBtn.id = 'btn-abandon-run';
        abandonBtn.textContent = '🗑 放弃存档';
        abandonBtn.addEventListener('click', () => {
          this.confirmingAbandon = true;
          this.renderTitle(savedRun, selectedDiff);
        });
        actions.appendChild(abandonBtn);
      } else {
        const confirmRow = document.createElement('div');
        confirmRow.className = 'abandon-confirm-row';

        const promptLabel = document.createElement('span');
        promptLabel.className = 'abandon-confirm-label';
        promptLabel.textContent = '确认删除当前远征存档？';
        confirmRow.appendChild(promptLabel);

        const confirmYes = document.createElement('button');
        confirmYes.className = 'danger-btn';
        confirmYes.id = 'btn-confirm-abandon';
        confirmYes.textContent = '确认放弃';
        confirmYes.addEventListener('click', () => {
          this.confirmingAbandon = false;
          this.callbacks.onAbandonRun();
        });
        confirmRow.appendChild(confirmYes);

        const confirmCancel = document.createElement('button');
        confirmCancel.className = 'secondary-btn';
        confirmCancel.id = 'btn-cancel-abandon';
        confirmCancel.textContent = '取消';
        confirmCancel.addEventListener('click', () => {
          this.confirmingAbandon = false;
          this.renderTitle(savedRun, selectedDiff);
        });
        confirmRow.appendChild(confirmCancel);

        actions.appendChild(confirmRow);
      }

      savePanel.appendChild(actions);
      card.appendChild(savePanel);
    }

    // Difficulty Selection
    const diffSection = document.createElement('div');
    diffSection.className = 'modal-section';

    const label = document.createElement('div');
    label.className = 'section-label';
    label.innerHTML = `
      <span>选择 AI 操作难度</span>
      <span class="fair-tag">零数值作弊 · 仅改 AI 操作与意识</span>
    `;
    diffSection.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'option-grid four-col';

    for (const diffId of DIFF_ORDER) {
      const d = DIFFICULTIES[diffId];
      const choiceBtn = document.createElement('button');
      choiceBtn.className = `choice-card${diffId === selectedDiff ? ' active' : ''}`;
      choiceBtn.dataset.difficulty = diffId;
      choiceBtn.innerHTML = `
        <div class="choice-title">
          <span>${d.name}</span>
          <span class="choice-tag">${d.badge}</span>
        </div>
        <div class="choice-sub">${d.summary}</div>
      `;
      choiceBtn.addEventListener('click', () => {
        this.callbacks.onSelectDifficulty(diffId);
      });
      grid.appendChild(choiceBtn);
    }
    diffSection.appendChild(grid);

    const diffDesc = document.createElement('div');
    diffDesc.className = 'diff-desc';
    diffDesc.textContent = `【${DIFFICULTIES[selectedDiff].name}】${DIFFICULTIES[selectedDiff].detail}`;
    diffSection.appendChild(diffDesc);
    card.appendChild(diffSection);

    // Faction Passive Summary
    const factionBar = document.createElement('div');
    factionBar.className = 'faction-bar';
    factionBar.innerHTML = `
      <div class="faction-badge">🛡 人类圣殿（首发远征派系）</div>
      <div class="faction-passive">
        据点升级消耗 <strong>-20%</strong> · 己方防御 <strong>+15%</strong> · 开局解锁 <strong>圣光 / 陨石 / 冰封</strong>
      </div>
    `;
    card.appendChild(factionBar);

    // Start CTA
    const footer = document.createElement('div');
    footer.className = 'title-cta-row';

    const startBtn = document.createElement('button');
    startBtn.className = 'primary-btn start-run-btn';
    startBtn.id = 'btn-start-new-run';
    startBtn.textContent = savedRun ? '⚔ 开始新远征（将覆盖旧档）' : '⚔ 开始新远征';
    startBtn.addEventListener('click', () => {
      this.confirmingAbandon = false;
      this.callbacks.onStartNewRun(selectedDiff);
    });
    footer.appendChild(startBtn);
    card.appendChild(footer);

    scrollWrap.appendChild(card);
    this.container.appendChild(scrollWrap);
  }

  public renderRunPhase(run: RunState, feedbackMsg?: string): void {
    this.clearAsyncArtifacts();
    this.container.innerHTML = '';

    if (run.phase === 'summary') {
      this.renderSummaryView(run);
      return;
    }

    // Persistent Expedition Topbar for map / reward / camp / shop / event
    this.container.appendChild(this.buildRunTopbar(run));

    switch (run.phase) {
      case 'map':
        this.renderMapView(run);
        break;
      case 'reward':
        this.renderRewardView(run);
        break;
      case 'camp':
        this.renderCampView(run);
        break;
      case 'shop':
        this.renderShopView(run, feedbackMsg);
        break;
      case 'event':
        this.renderEventView(run);
        break;
      default:
        this.renderMapView(run);
        break;
    }
  }

  private buildRunTopbar(run: RunState): HTMLElement {
    const displayDepth = computeDisplayDepth(run);
    const diffName = DIFFICULTIES[run.difficulty].name;

    const topbar = document.createElement('header');
    topbar.className = 'run-topbar';

    const left = document.createElement('div');
    left.className = 'run-topbar-group';

    const heartsPill = document.createElement('div');
    heartsPill.className = 'run-pill hearts-pill';
    heartsPill.title = '远征之心：战败或投降扣 1 心，归零则结束远征';
    heartsPill.textContent = `♥ ${run.hearts}/${run.maxHearts}`;
    left.appendChild(heartsPill);

    const goldPill = document.createElement('div');
    goldPill.className = 'run-pill gold-pill';
    goldPill.title = '当前金币';
    goldPill.textContent = `💰 ${run.gold}`;
    left.appendChild(goldPill);

    const depthPill = document.createElement('div');
    depthPill.className = 'run-pill depth-pill';
    depthPill.textContent = `第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层`;
    left.appendChild(depthPill);

    const diffBadge = document.createElement('div');
    diffBadge.className = 'run-pill diff-pill';
    diffBadge.textContent = `${diffName}AI`;
    left.appendChild(diffBadge);

    if (run.nextBattleBonusTroops > 0) {
      const bonusPill = document.createElement('div');
      bonusPill.className = 'run-pill bonus-pill';
      bonusPill.title = '下场战斗主城开局额外增兵';
      bonusPill.textContent = `🚩 下战 +${run.nextBattleBonusTroops} 兵`;
      left.appendChild(bonusPill);
    }

    const center = document.createElement('div');
    center.className = 'run-topbar-spells';
    for (const spId of SPELL_ORDER) {
      const lv = run.spellLevels[spId];
      const meta = SPELL_META[spId];
      const spec = SPELL_LEVEL_CONFIG[spId][lv];
      const spBadge = document.createElement('span');
      spBadge.className = `run-spell-chip lv-${lv}`;
      spBadge.title = `${meta.name} Lv.${lv}：${spec.shortDesc}`;
      spBadge.textContent = `${meta.icon} Lv.${lv}`;
      center.appendChild(spBadge);
    }

    const right = document.createElement('div');
    right.className = 'run-topbar-group run-topbar-right';

    const bossBadge = document.createElement('div');
    bossBadge.className = 'run-pill boss-preview-pill';
    bossBadge.title = run.bossPreview.note;
    bossBadge.textContent = '👑 黑曜暴君 · 2C预览';
    right.appendChild(bossBadge);

    const titleBtn = document.createElement('button');
    titleBtn.className = 'hud-btn run-back-btn';
    titleBtn.id = 'btn-run-return-title';
    titleBtn.textContent = '🏠 返回主界';
    titleBtn.addEventListener('click', () => {
      this.callbacks.onReturnTitle();
    });
    right.appendChild(titleBtn);

    topbar.appendChild(left);
    topbar.appendChild(center);
    topbar.appendChild(right);
    return topbar;
  }

  private renderMapView(run: RunState): void {
    const reachableIds = new Set(getReachableNodeIds(run));

    const scroll = document.createElement('div');
    scroll.className = 'expedition-scroll';

    const intro = document.createElement('div');
    intro.className = 'expedition-banner';
    intro.innerHTML = `
      <span class="banner-main">🗺 远征路线图 · 自下而上进军（Depth 1 → Depth ${EXPEDITION_MAX_DEPTH}）</span>
      <span class="banner-sub">点击脉冲高亮节点出发 · 节点进度自动存档</span>
    `;
    scroll.appendChild(intro);

    const board = document.createElement('div');
    board.className = 'expedition-board';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('expedition-svg');
    svg.setAttribute('aria-hidden', 'true');
    board.appendChild(svg);

    const layersWrap = document.createElement('div');
    layersWrap.className = 'expedition-layers';

    const btnById = new Map<string, HTMLButtonElement>();
    let scrollTargetEl: HTMLElement | null = null;

    // Depth 12 (Boss) at top down to Depth 1 at bottom
    for (let depth = EXPEDITION_MAX_DEPTH; depth >= 1; depth--) {
      const layerNodes = run.nodes
        .filter((n) => n.depth === depth)
        .sort((a, b) => a.lane - b.lane);

      const row = document.createElement('div');
      row.className = `expedition-layer${depth === EXPEDITION_MAX_DEPTH ? ' boss-layer' : ''}`;
      row.dataset.depth = String(depth);

      const depthTag = document.createElement('div');
      depthTag.className = 'layer-depth-tag';
      const milestone = LAYER_MILESTONE_LABEL[depth];
      depthTag.innerHTML = `
        <strong>${depth}F</strong>
        ${milestone ? `<span>${milestone}</span>` : ''}
      `;
      row.appendChild(depthTag);

      const nodesRow = document.createElement('div');
      nodesRow.className = 'layer-nodes';

      for (const node of layerNodes) {
        const isReachable = reachableIds.has(node.id);
        const isCurrent = run.currentNodeId === node.id;
        const isCleared = node.cleared;

        const nodeWrap = document.createElement('div');
        nodeWrap.className = `map-node-wrap${isReachable ? ' is-reachable' : ''}${isCleared ? ' is-cleared' : ''}${isCurrent ? ' is-current' : ''}`;

        const btn = document.createElement('button');
        const stateClass = isReachable
          ? 'reachable'
          : isCurrent
            ? 'current'
            : isCleared
              ? 'cleared'
              : 'locked';

        btn.className = `map-node-btn type-${node.type} ${stateClass}`;
        btn.disabled = !isReachable;
        btn.dataset.nodeId = node.id;
        btn.dataset.depth = String(node.depth);
        btn.dataset.nodeType = node.type;
        btn.dataset.reachable = isReachable ? 'true' : 'false';
        btn.dataset.cleared = isCleared ? 'true' : 'false';
        btn.dataset.current = isCurrent ? 'true' : 'false';
        btn.title = `${node.title} — ${node.subtitle}`;

        const meta = NODE_TYPE_META[node.type];
        btn.innerHTML = `
          <span class="map-node-icon">${meta.icon}</span>
          ${isCleared ? '<span class="map-node-check">✓</span>' : ''}
        `;

        if (isReachable) {
          btn.addEventListener('click', () => {
            this.callbacks.onEnterNode(node.id);
          });
          if (!scrollTargetEl) {
            scrollTargetEl = nodeWrap;
          }
        } else if (isCurrent && !scrollTargetEl) {
          scrollTargetEl = nodeWrap;
        }

        const label = document.createElement('div');
        label.className = 'map-node-label';
        label.innerHTML = `
          <div class="map-node-title">${node.title}</div>
          <div class="map-node-sub">${meta.badge}${node.type === 'elite' ? ' · 75G' : node.type === 'battle' ? ' · 40G' : ''}</div>
        `;

        nodeWrap.appendChild(btn);
        nodeWrap.appendChild(label);
        nodesRow.appendChild(nodeWrap);
        btnById.set(node.id, btn);
      }

      row.appendChild(nodesRow);
      layersWrap.appendChild(row);
    }

    board.appendChild(layersWrap);
    scroll.appendChild(board);
    this.container.appendChild(scroll);

    const redrawSvg = () => {
      this.drawMapEdges(board, svg, run, reachableIds, btnById);
    };

    if (typeof ResizeObserver !== 'undefined') {
      this.mapObserver = new ResizeObserver(() => {
        redrawSvg();
      });
      this.mapObserver.observe(board);
    }

    this.pendingRafId = requestAnimationFrame(() => {
      this.pendingRafId = null;
      redrawSvg();
      if (scrollTargetEl) {
        scrollTargetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  }

  private drawMapEdges(
    board: HTMLElement,
    svg: SVGSVGElement,
    run: RunState,
    reachableIds: Set<string>,
    btnById: Map<string, HTMLButtonElement>
  ): void {
    const boardRect = board.getBoundingClientRect();
    if (boardRect.width <= 0 || boardRect.height <= 0) return;

    svg.setAttribute('viewBox', `0 0 ${boardRect.width} ${boardRect.height}`);
    svg.setAttribute('width', String(boardRect.width));
    svg.setAttribute('height', String(boardRect.height));
    svg.innerHTML = '';

    const svgNS = 'http://www.w3.org/2000/svg';
    const nodeMap = new Map<string, ExpeditionNode>(run.nodes.map((n) => [n.id, n]));

    for (const fromNode of run.nodes) {
      const fromBtn = btnById.get(fromNode.id);
      if (!fromBtn) continue;
      const fromRect = fromBtn.getBoundingClientRect();
      const x1 = fromRect.left - boardRect.left + fromRect.width / 2;
      const y1 = fromRect.top - boardRect.top + fromRect.height / 2;

      for (const nextId of fromNode.nextIds) {
        const toNode = nodeMap.get(nextId);
        const toBtn = btnById.get(nextId);
        if (!toNode || !toBtn) continue;

        const toRect = toBtn.getBoundingClientRect();
        const x2 = toRect.left - boardRect.left + toRect.width / 2;
        const y2 = toRect.top - boardRect.top + toRect.height / 2;

        const dy = y2 - y1;
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy * 0.45).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy * 0.45).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d);

        const isClearedEdge =
          fromNode.cleared && (toNode.cleared || toNode.id === run.currentNodeId);
        const isReachableEdge =
          fromNode.id === run.currentNodeId &&
          fromNode.cleared &&
          reachableIds.has(toNode.id);

        path.setAttribute(
          'class',
          `map-edge${isClearedEdge ? ' cleared' : isReachableEdge ? ' reachable' : ''}`
        );
        svg.appendChild(path);
      }
    }
  }

  private renderRewardView(run: RunState): void {
    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = 'run-card phase-panel';

    const summary = run.lastBattleSummary;
    const spoilsHtml = summary
      ? `
        <div class="spoils-banner">
          <span>⚔ 战利品结算：基础 <strong>+${summary.baseGold}G</strong></span>
          ${summary.speedBonusGold > 0 ? `<span class="speed-bonus">⚡ 90s速通 +${summary.speedBonusGold}G</span>` : ''}
          <span>· 用时 ${formatDuration(summary.elapsed)}</span>
          <span>· 击杀 ${summary.roadKills}</span>
          <span>· 占领 ${summary.nodesCaptured} 据点</span>
        </div>
      `
      : '';

    panel.innerHTML = `
      <div class="phase-header">
        <div class="phase-icon">🏆</div>
        <div>
          <h2>战斗胜利 · 战后三选一</h2>
          <p>选择 1 项战利品强化你的远征构筑（领取后自动保存进度）</p>
        </div>
      </div>
      ${spoilsHtml}
    `;

    const grid = document.createElement('div');
    grid.className = 'reward-grid';

    for (const opt of run.pendingRewards) {
      const btn = document.createElement('button');
      btn.className = 'reward-card';
      btn.dataset.rewardId = opt.id;
      btn.dataset.rewardKind = opt.kind;

      let lvDiffBadge = opt.badge;
      if (opt.kind === 'spell_upgrade' && opt.spellId && opt.targetLevel) {
        const curr = run.spellLevels[opt.spellId];
        lvDiffBadge = `Lv.${curr} → Lv.${opt.targetLevel}`;
      }

      btn.innerHTML = `
        <div class="reward-top">
          <span class="reward-icon">${opt.icon}</span>
          <span class="reward-badge">${lvDiffBadge}</span>
        </div>
        <div class="reward-title">${opt.title}</div>
        <div class="reward-sub">${opt.subtitle}</div>
        <div class="reward-cta">点击领取 →</div>
      `;

      btn.addEventListener('click', () => {
        this.callbacks.onClaimReward(opt.id);
      });
      grid.appendChild(btn);
    }

    panel.appendChild(grid);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderCampView(run: RunState): void {
    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = 'run-card phase-panel';

    panel.innerHTML = `
      <div class="phase-header">
        <div class="phase-icon">🔥</div>
        <div>
          <h2>行军营地 · 战间整备</h2>
          <p>在篝火旁休整队伍，选择一项整备行动</p>
        </div>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'camp-grid';

    // Option 1: Rest
    const heartsFull = run.hearts >= run.maxHearts;
    const restBtn = document.createElement('button');
    restBtn.className = `camp-card${heartsFull ? ' is-disabled' : ''}`;
    restBtn.disabled = heartsFull;
    restBtn.dataset.campAction = 'rest';
    restBtn.innerHTML = `
      <div class="camp-card-head">
        <span class="camp-icon">❤</span>
        <span class="camp-tag">${heartsFull ? '红心已满' : '+1 远征之心'}</span>
      </div>
      <div class="camp-title">营火休整</div>
      <div class="camp-sub">回复 ${CAMP_CONFIG.healAmount} 颗远征红心（当前 ♥ ${run.hearts}/${run.maxHearts}）</div>
    `;
    if (!heartsFull) {
      restBtn.addEventListener('click', () => {
        this.callbacks.onResolveCamp('rest');
      });
    }
    grid.appendChild(restBtn);

    // Option 2: Refine spell OR Full Prep fallback
    const unmaxed = SPELL_ORDER.filter((id) => run.spellLevels[id] < 3);
    if (unmaxed.length > 0) {
      const refineWrap = document.createElement('div');
      refineWrap.className = 'camp-card camp-refine-card';
      refineWrap.innerHTML = `
        <div class="camp-card-head">
          <span class="camp-icon">✨</span>
          <span class="camp-tag">免费 +1 级</span>
        </div>
        <div class="camp-title">精炼法术</div>
        <div class="camp-sub">选择 1 个未满级法术免费升阶</div>
      `;

      const spellChoices = document.createElement('div');
      spellChoices.className = 'camp-spell-list';

      for (const spId of unmaxed) {
        const curr = run.spellLevels[spId];
        const nextLv = (curr + 1) as SpellLevel;
        const meta = SPELL_META[spId];
        const spec = SPELL_LEVEL_CONFIG[spId][nextLv];

        const spBtn = document.createElement('button');
        spBtn.className = 'camp-spell-btn';
        spBtn.dataset.campAction = 'refine';
        spBtn.dataset.spellId = spId;
        spBtn.innerHTML = `
          <div class="camp-spell-row">
            <strong>${meta.icon} ${meta.name}</strong>
            <span class="camp-spell-lv">Lv.${curr} → Lv.${nextLv}</span>
          </div>
          <div class="camp-spell-diff">${spec.upgradeDiff}</div>
        `;
        spBtn.addEventListener('click', () => {
          this.callbacks.onResolveCamp('refine', spId);
        });
        spellChoices.appendChild(spBtn);
      }

      refineWrap.appendChild(spellChoices);
      grid.appendChild(refineWrap);
    } else {
      const fullBtn = document.createElement('button');
      fullBtn.className = 'camp-card';
      fullBtn.dataset.campAction = 'full_prep';
      fullBtn.innerHTML = `
        <div class="camp-card-head">
          <span class="camp-icon">🚩</span>
          <span class="camp-tag">全法术满级兜底</span>
        </div>
        <div class="camp-title">全军整备</div>
        <div class="camp-sub">全法术已达 Lv.3！改为下场战斗主城开局 +${CAMP_CONFIG.fullMaxBonusTroops} 兵，并额外获得 +${CAMP_CONFIG.fullMaxBonusGold} 金币。</div>
      `;
      fullBtn.addEventListener('click', () => {
        this.callbacks.onResolveCamp('full_prep');
      });
      grid.appendChild(fullBtn);
    }

    panel.appendChild(grid);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderShopView(run: RunState, feedbackMsg?: string): void {
    const shop = run.pendingShop;
    if (!shop) return;

    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = 'run-card phase-panel';

    panel.innerHTML = `
      <div class="phase-header shop-header">
        <div class="phase-header-left">
          <div class="phase-icon">💰</div>
          <div>
            <h2>哥布林商队</h2>
            <p>可多次采购货品或刷新货架，完成后点击离店继续进军</p>
          </div>
        </div>
        <div class="shop-gold-pill">可用军费：<strong>💰 ${run.gold}</strong></div>
      </div>
    `;

    if (feedbackMsg) {
      const msgBanner = document.createElement('div');
      msgBanner.className = 'shop-feedback';
      msgBanner.textContent = feedbackMsg;
      panel.appendChild(msgBanner);
    }

    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const item of shop.items) {
      const cannotAfford = !item.disabled && !item.sold && run.gold < item.price;
      const isDisabled = Boolean(item.sold || item.disabled || cannotAfford);

      const card = document.createElement('button');
      card.className = `shop-item-card${item.sold ? ' is-sold' : ''}${item.disabled ? ' is-locked' : ''}${cannotAfford ? ' is-unaffordable' : ''}`;
      card.disabled = isDisabled;
      card.dataset.shopItemId = item.id;
      card.dataset.shopKind = item.kind;

      let priceLabel = `💰 ${item.price}`;
      if (item.sold) {
        priceLabel = '已售出';
      } else if (item.disabled) {
        priceLabel = item.disabledReason ?? '暂未开放';
      } else if (cannotAfford) {
        priceLabel = `💰 ${item.price}（金币不足）`;
      }

      card.innerHTML = `
        <div class="shop-item-top">
          <span class="shop-item-icon">${item.icon}</span>
          <span class="shop-price-tag">${priceLabel}</span>
        </div>
        <div class="shop-item-title">${item.title}</div>
        <div class="shop-item-sub">${item.subtitle}</div>
      `;

      if (!isDisabled) {
        card.addEventListener('click', () => {
          this.callbacks.onBuyShopItem(item.id);
        });
      }
      grid.appendChild(card);
    }
    panel.appendChild(grid);

    const actions = document.createElement('div');
    actions.className = 'shop-actions';

    const canReroll = run.gold >= shop.rerollCost;
    const rerollBtn = document.createElement('button');
    rerollBtn.className = `secondary-btn shop-reroll-btn${!canReroll ? ' is-disabled' : ''}`;
    rerollBtn.id = 'btn-shop-reroll';
    rerollBtn.disabled = !canReroll;
    rerollBtn.textContent = `🎲 刷新货架（💰 ${shop.rerollCost}）`;
    if (canReroll) {
      rerollBtn.addEventListener('click', () => {
        this.callbacks.onRerollShop();
      });
    }
    actions.appendChild(rerollBtn);

    const leaveBtn = document.createElement('button');
    leaveBtn.className = 'primary-btn shop-leave-btn';
    leaveBtn.id = 'btn-shop-leave';
    leaveBtn.textContent = '🚶 离开商队，继续前进';
    leaveBtn.addEventListener('click', () => {
      this.callbacks.onLeaveShop();
    });
    actions.appendChild(leaveBtn);

    panel.appendChild(actions);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderEventView(run: RunState): void {
    const ev = run.pendingEvent;
    if (!ev) return;

    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = 'run-card phase-panel event-panel';

    panel.innerHTML = `
      <div class="phase-header">
        <div class="phase-icon">${ev.icon}</div>
        <div>
          <h2>${ev.title}</h2>
          <p>未知奇遇 · 抉择结果即时生效并存档</p>
        </div>
      </div>
      <div class="event-desc">${ev.description}</div>
    `;

    if (!ev.resolvedText) {
      const choicesWrap = document.createElement('div');
      choicesWrap.className = 'event-choices';

      for (const ch of ev.choices) {
        const btn = document.createElement('button');
        btn.className = `event-choice-btn${ch.disabled ? ' is-disabled' : ''}`;
        btn.disabled = Boolean(ch.disabled);
        btn.dataset.choiceId = ch.id;
        btn.innerHTML = `
          <div class="event-choice-head">
            <strong>${ch.label}</strong>
            ${ch.disabled && ch.disabledReason ? `<span class="event-lock-tag">${ch.disabledReason}</span>` : ''}
          </div>
          <div class="event-choice-desc">${ch.desc}</div>
        `;
        if (!ch.disabled) {
          btn.addEventListener('click', () => {
            this.callbacks.onSelectEventChoice(ch.id);
          });
        }
        choicesWrap.appendChild(btn);
      }
      panel.appendChild(choicesWrap);
    } else {
      const outcomeBox = document.createElement('div');
      outcomeBox.className = 'event-outcome';
      outcomeBox.textContent = ev.resolvedText;
      panel.appendChild(outcomeBox);

      const continueRow = document.createElement('div');
      continueRow.className = 'event-actions';
      const nextBtn = document.createElement('button');
      nextBtn.className = 'primary-btn';
      nextBtn.id = 'btn-event-continue';
      nextBtn.textContent = '▶ 继续前进';
      nextBtn.addEventListener('click', () => {
        this.callbacks.onFinishEvent();
      });
      continueRow.appendChild(nextBtn);
      panel.appendChild(continueRow);
    }

    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderSummaryView(run: RunState): void {
    const isVictory = run.outcome === 'victory';
    const diffName = DIFFICULTIES[run.difficulty].name;
    const displayDepth = computeDisplayDepth(run);

    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = `run-card summary-card ${isVictory ? 'is-victory' : 'is-defeat'}`;

    panel.innerHTML = `
      <div class="summary-icon">${isVictory ? '🏆' : '💀'}</div>
      <h2>${isVictory ? '远征凯旋！' : '远征折戟'}</h2>
      <p class="summary-subtitle">
        ${
          isVictory
            ? `你率领人类圣殿攻克第 ${EXPEDITION_MAX_DEPTH} 层【${run.bossPreview.name}】（${diffName}AI）！Phase 2C 将在此解锁黑曜护盾与陨石 Boss 机制。`
            : `远征之心已耗尽，止步于第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层（${diffName}AI）。整顿军备再次向巅峰进发！`
        }
      </p>
      <div class="summary-stats-grid">
        <div class="result-stat-box"><span>通关深度</span><strong>第 ${run.depth}/${EXPEDITION_MAX_DEPTH} 层</strong></div>
        <div class="result-stat-box"><span>胜场（精英）</span><strong>${run.stats.battlesWon}（${run.stats.elitesWon}）</strong></div>
        <div class="result-stat-box"><span>累计获取金币</span><strong>💰 ${run.stats.totalGoldEarned}</strong></div>
        <div class="result-stat-box"><span>战败重打次数</span><strong>${run.stats.retriesUsed} 次</strong></div>
        <div class="result-stat-box"><span>⚔ 半路拦截击杀</span><strong>${run.stats.totalRoadKills}</strong></div>
        <div class="result-stat-box"><span>⚑ 占领 / 总耗时</span><strong>${run.stats.totalNodesCaptured} / ${formatDuration(run.stats.totalElapsed)}</strong></div>
      </div>
      <div class="summary-spells">
        <span>最终法术等级：</span>
        <span>🛡 圣光壁垒 Lv.${run.spellLevels.holy_shield}</span>
        <span>☄ 烈焰陨石 Lv.${run.spellLevels.meteor}</span>
        <span>❄ 极寒冰封 Lv.${run.spellLevels.frost_nova}</span>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'summary-actions';

    const homeBtn = document.createElement('button');
    homeBtn.className = 'primary-btn';
    homeBtn.id = 'btn-summary-home';
    homeBtn.textContent = '🏠 返回主界';
    homeBtn.addEventListener('click', () => {
      this.callbacks.onFinishSummary();
    });
    actions.appendChild(homeBtn);

    panel.appendChild(actions);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }
}
