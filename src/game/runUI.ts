import { getEliteAffixDef } from './affixes';
import { DIFFICULTIES } from './constants';
import {
  getNodeEnemyBoost,
  getReachableNodeIds,
  getSpellLevel,
  getUnmaxedEquippedSpells,
} from './expedition';
import { getRelicDef, RELIC_RARITY_META, renderRelicSvg } from './relics';
import { ACT_META, CAMP_CONFIG, EXPEDITION_MAX_ACTS, EXPEDITION_MAX_DEPTH } from './runData';
import {
  ExpeditionNode,
  ExpeditionNodeType,
  RunState,
  SpellLevel,
} from './runTypes';
import { getSpellDef, getSpellSpec, SIGNATURE_SPELL_ID } from './spells';
import { DifficultyId, RelicId, SpellId, UniversalSpellId } from './types';

export interface RunUICallbacks {
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStartNewRun: (diff: DifficultyId) => void;
  onContinueRun: () => void;
  onAbandonRun: () => void;
  onReturnTitle: () => void;
  onPickStarterSpell: (spellId: UniversalSpellId) => void;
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

const NODE_TYPE_META: Record<ExpeditionNodeType, { icon: string; badge: string }> = {
  battle: { icon: '⚔', badge: '遭遇战' },
  elite: { icon: '💀', badge: '精英战' },
  event: { icon: '❓', badge: '奇遇' },
  camp: { icon: '🔥', badge: '营地' },
  shop: { icon: '💰', badge: '商队' },
  boss: { icon: '👑', badge: '幕底Boss' },
};

const LAYER_MILESTONE_LABEL: Record<number, string> = {
  12: 'Boss',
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
  private inspectedRelicId: RelicId | null = null;
  private mapObserver: ResizeObserver | null = null;
  private pendingRafId: number | null = null;
  private relicDismissCleanup: (() => void) | null = null;
  public devUnlockAllNodes = false;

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
    if (this.relicDismissCleanup) {
      this.relicDismissCleanup();
      this.relicDismissCleanup = null;
    }
  }

  public renderTitle(savedRun: RunState | null, selectedDiff: DifficultyId): void {
    this.clearAsyncArtifacts();
    this.inspectedRelicId = null;
    if (!savedRun) {
      this.confirmingAbandon = false;
    }

    this.container.innerHTML = '';

    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'run-center-scroll title-scroll';

    const card = document.createElement('div');
    card.className = 'run-card title-card';

    const header = document.createElement('div');
    header.className = 'title-hero';
    header.innerHTML = `
      <div class="title-emblem">♛</div>
      <div class="title-hero-text">
        <h1>微境征途 · 肉鸽远征</h1>
        <p>${EXPEDITION_MAX_ACTS}幕 × ${EXPEDITION_MAX_DEPTH}层羊皮纸爬塔 · 26件肉鸽圣物 · 8张精选地图骨架</p>
      </div>
    `;
    card.appendChild(header);

    if (savedRun) {
      const displayDepth = computeDisplayDepth(savedRun);
      const diffName = DIFFICULTIES[savedRun.difficulty].name;

      const savePanel = document.createElement('div');
      savePanel.className = 'saved-run-panel';

      const spellsHtml = savedRun.equippedSpells
        .map((spId) => {
          const def = getSpellDef(spId);
          return `<span>${def.icon} ${def.name} Lv.${getSpellLevel(savedRun, spId)}</span>`;
        })
        .join('');

      const info = document.createElement('div');
      info.className = 'saved-run-info';
      info.innerHTML = `
        <div class="saved-run-badge">📜 发现未完成的远征存档</div>
        <div class="saved-run-meta">
          <span>第 ${savedRun.act}/${EXPEDITION_MAX_ACTS} 幕 · 第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层</span>
          <span>·</span>
          <span>♥ ${savedRun.hearts}/${savedRun.maxHearts}</span>
          <span>·</span>
          <span>💰 ${savedRun.gold}</span>
          <span>·</span>
          <span>🏺 ${savedRun.relics.length} 圣物</span>
          <span>·</span>
          <span>${diffName}AI</span>
        </div>
        <div class="saved-run-spells">${spellsHtml}</div>
      `;
      savePanel.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'saved-run-actions';

      const continueBtn = document.createElement('button');
      continueBtn.className = 'primary-btn continue-run-btn';
      continueBtn.id = 'btn-continue-run';
      continueBtn.textContent = `▶ 继续远征（第 ${savedRun.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}F · ♥ ${savedRun.hearts}/${savedRun.maxHearts} · 🏺 ${savedRun.relics.length}）`;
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

    const diffSection = document.createElement('div');
    diffSection.className = 'modal-section';

    const label = document.createElement('div');
    label.className = 'section-label';
    label.innerHTML = `
      <span>选择 AI 操作难度</span>
      <span class="fair-tag">四档难度间零数值差 · 仅改 AI 操作与意识</span>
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

    const factionBar = document.createElement('div');
    factionBar.className = 'faction-bar';
    factionBar.innerHTML = `
      <div class="faction-badge">🛡 人类圣殿（2 槽位构筑远征）</div>
      <div class="faction-passive">
        升级消耗 <strong>-20%</strong> · 己方防御 <strong>+15%</strong> · 槽位 1 固定 <strong>🛡 圣光壁垒</strong>，槽位 2 启程 <strong>8 选 3 抽 1</strong> 定型
      </div>
    `;
    card.appendChild(factionBar);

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

    this.container.appendChild(this.buildRunTopbar(run));

    if (run.relics.length > 0) {
      this.container.appendChild(this.buildRunRelicsStrip(run));
    }

    switch (run.phase) {
      case 'starter_spell':
        this.renderStarterSpellView(run);
        break;
      case 'map':
        this.renderMapView(run);
        break;
      case 'reward':
      case 'boss_reward':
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
    const actInfo = ACT_META[run.act];

    const topbar = document.createElement('header');
    topbar.className = 'run-topbar';

    const left = document.createElement('div');
    left.className = 'run-topbar-group';

    const heartsPill = document.createElement('div');
    heartsPill.className = 'run-pill hearts-pill';
    heartsPill.title = '远征之心：战败或投降扣 1 心，归零则结束远征；击败第 1/2 幕 Boss 自动回满';
    heartsPill.textContent = `♥ ${run.hearts}/${run.maxHearts}`;
    left.appendChild(heartsPill);

    const goldPill = document.createElement('div');
    goldPill.className = 'run-pill gold-pill';
    goldPill.title = '当前金币';
    goldPill.textContent = `💰 ${run.gold}`;
    left.appendChild(goldPill);

    const depthPill = document.createElement('div');
    depthPill.className = 'run-pill depth-pill';
    depthPill.textContent = `第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}/${EXPEDITION_MAX_DEPTH}F`;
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
    for (const spId of run.equippedSpells) {
      const lv = getSpellLevel(run, spId);
      const def = getSpellDef(spId);
      const spec = getSpellSpec(spId, lv);
      const spBadge = document.createElement('span');
      spBadge.className = `run-spell-chip lv-${lv}`;
      spBadge.title = `${def.name} Lv.${lv}：${spec.shortDesc}`;
      spBadge.textContent = `${def.icon} ${def.name} Lv.${lv}`;
      center.appendChild(spBadge);
    }

    const right = document.createElement('div');
    right.className = 'run-topbar-group run-topbar-right';

    const bossBadge = document.createElement('div');
    bossBadge.className = 'run-pill boss-preview-pill';
    bossBadge.title = actInfo.boss.note;
    bossBadge.textContent = `👑 ${actInfo.boss.title}`;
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

  private buildRunRelicsStrip(run: RunState): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'run-relics-strip';

    const label = document.createElement('span');
    label.className = 'run-relics-label';
    label.textContent = `🏺 圣物 (${run.relics.length})`;
    wrap.appendChild(label);

    const list = document.createElement('div');
    list.className = 'run-relics-list';

    const detail = document.createElement('div');
    detail.className = 'relic-detail-pop hidden';

    const syncRelicDetail = () => {
      const chips = list.querySelectorAll<HTMLButtonElement>('.relic-chip');
      chips.forEach((c) => {
        c.classList.toggle('active', c.dataset.relicId === this.inspectedRelicId);
      });

      if (this.inspectedRelicId && run.relics.includes(this.inspectedRelicId)) {
        const def = getRelicDef(this.inspectedRelicId);
        const rMeta = RELIC_RARITY_META[def.rarity];
        detail.className = `relic-detail-pop rarity-${def.rarity}`;
        detail.innerHTML = `
          <strong>${def.name}</strong>
          <span class="relic-rarity-pill rarity-${def.rarity}">${rMeta.label} · ${def.archetypeLabel}</span>
          <span>${def.desc}</span>
        `;
      } else {
        detail.className = 'relic-detail-pop hidden';
        detail.innerHTML = '';
      }
    };

    const onOutsidePointerDown = (e: PointerEvent) => {
      if (!this.inspectedRelicId) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (detail.contains(target)) return;
      if (target instanceof Element && target.closest('.relic-chip')) return;
      this.inspectedRelicId = null;
      syncRelicDetail();
    };
    document.addEventListener('pointerdown', onOutsidePointerDown);
    this.relicDismissCleanup = () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown);
    };

    for (const rId of run.relics) {
      const def = getRelicDef(rId);
      const rMeta = RELIC_RARITY_META[def.rarity];
      const chip = document.createElement('button');
      chip.className = `relic-chip rarity-${def.rarity}${this.inspectedRelicId === rId ? ' active' : ''}`;
      chip.dataset.relicId = rId;
      chip.title = `[${rMeta.label}] ${def.name}：${def.desc}`;
      chip.innerHTML = `${renderRelicSvg(rId, 24)}<span>${def.name}</span>`;
      chip.addEventListener('click', () => {
        this.inspectedRelicId = this.inspectedRelicId === rId ? null : rId;
        syncRelicDetail();
      });
      list.appendChild(chip);
    }

    wrap.appendChild(list);
    wrap.appendChild(detail);
    syncRelicDetail();

    return wrap;
  }

  private renderStarterSpellView(run: RunState): void {
    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = 'run-card phase-panel starter-panel';

    const sigDef = getSpellDef(SIGNATURE_SPELL_ID);
    const sigSpec = getSpellSpec(SIGNATURE_SPELL_ID, 1);

    panel.innerHTML = `
      <div class="phase-header">
        <div class="phase-icon">✨</div>
        <div>
          <h2>启程法术三选一 · 定型本局双技组合</h2>
          <p>全局共 2 个主动法术槽位：槽位 1 固定为派系招牌技，请从以下 3 个随机通用法术中挑选 1 个装入槽位 2（本局定型不可更换，可升至 Lv.3）。</p>
        </div>
      </div>
      <div class="starter-signature-banner">
        <span class="sig-slot-tag">槽位 1（固定招牌技）</span>
        <strong>${sigDef.icon} ${sigDef.name} Lv.1</strong>
        <span>· ${sigSpec.shortDesc}（CD ${sigSpec.baseCooldown}s）</span>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'reward-grid starter-spell-grid';

    for (const spId of run.starterSpellChoices) {
      const def = getSpellDef(spId);
      const lv1 = getSpellSpec(spId, 1);
      const lv3 = getSpellSpec(spId, 3);

      const card = document.createElement('button');
      card.className = 'reward-card starter-spell-card';
      card.dataset.starterSpellId = spId;
      card.innerHTML = `
        <div class="reward-top">
          <span class="reward-icon">${def.icon}</span>
          <span class="reward-badge">${def.roleTag}</span>
        </div>
        <div class="reward-title">${def.name} <small>CD ${lv1.baseCooldown}s</small></div>
        <div class="reward-sub">
          <div><strong>Lv.1：</strong>${lv1.shortDesc}</div>
          <div class="starter-lv3-preview"><strong>满级 Lv.3：</strong>${lv3.shortDesc}（CD ${lv3.baseCooldown}s）</div>
          <div class="starter-hint">操作：${def.usageHint}</div>
        </div>
        <div class="reward-cta">装入槽位 2 并启程 →</div>
      `;
      card.addEventListener('click', () => {
        this.callbacks.onPickStarterSpell(spId);
      });
      grid.appendChild(card);
    }

    panel.appendChild(grid);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderMapView(run: RunState): void {
    const reachableIds = new Set(getReachableNodeIds(run));
    const actInfo = ACT_META[run.act];

    const scroll = document.createElement('div');
    scroll.className = 'expedition-scroll';

    if (run.lastRewardNote) {
      const note = document.createElement('div');
      note.className = 'reward-note-banner';
      note.textContent = `✦ ${run.lastRewardNote}`;
      scroll.appendChild(note);
    }

    const intro = document.createElement('div');
    intro.className = 'expedition-banner';
    intro.innerHTML = `
      <span class="banner-main">🗺 ${actInfo.name}（第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${actInfo.themeLabel}）</span>
      <span class="banner-sub">已破精英 ${run.elitesCleared} · 已破 Boss ${run.bossesCleared} · 点击脉冲高亮节点出发</span>
    `;
    scroll.appendChild(intro);

    const board = document.createElement('div');
    board.className = `expedition-board act-board-${run.act}`;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('expedition-svg');
    svg.setAttribute('aria-hidden', 'true');
    board.appendChild(svg);

    const layersWrap = document.createElement('div');
    layersWrap.className = 'expedition-layers';

    const btnById = new Map<string, HTMLButtonElement>();
    let scrollTargetEl: HTMLElement | null = null;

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
        const canEnter = isReachable || this.devUnlockAllNodes;
        const isCurrent = run.currentNodeId === node.id;
        const isCleared = node.cleared;

        const nodeWrap = document.createElement('div');
        nodeWrap.className = `map-node-wrap${isReachable ? ' is-reachable' : ''}${this.devUnlockAllNodes && !isReachable ? ' is-dev-unlocked' : ''}${isCleared ? ' is-cleared' : ''}${isCurrent ? ' is-current' : ''}`;

        const btn = document.createElement('button');
        const stateClass = isReachable
          ? 'reachable'
          : isCurrent
            ? 'current'
            : isCleared
              ? 'cleared'
              : this.devUnlockAllNodes
                ? 'dev-unlocked'
                : 'locked';

        const isCombat = node.type === 'battle' || node.type === 'elite' || node.type === 'boss';
        const boost = isCombat ? getNodeEnemyBoost(run, node) : null;

        btn.className = `map-node-btn type-${node.type} ${stateClass}`;
        btn.disabled = !canEnter;
        btn.dataset.nodeId = node.id;
        btn.dataset.depth = String(node.depth);
        btn.dataset.nodeType = node.type;
        btn.dataset.reachable = canEnter ? 'true' : 'false';
        btn.dataset.cleared = isCleared ? 'true' : 'false';
        btn.dataset.current = isCurrent ? 'true' : 'false';
        btn.title = `${node.title} — ${node.subtitle}${boost?.label ? ` | 敌军强化：${boost.label}` : ''}`;

        const meta = NODE_TYPE_META[node.type];
        btn.innerHTML = `
          <span class="map-node-icon">${meta.icon}</span>
          ${isCleared ? '<span class="map-node-check">✓</span>' : ''}
        `;

        if (canEnter) {
          btn.addEventListener('click', () => {
            this.callbacks.onEnterNode(node.id);
          });
          if (isReachable && !scrollTargetEl) {
            scrollTargetEl = nodeWrap;
          }
        } else if (isCurrent && !scrollTargetEl) {
          scrollTargetEl = nodeWrap;
        }

        const boostLine =
          boost && boost.label && (node.type === 'elite' || node.type === 'boss' || isReachable)
            ? `<div class="node-boost-tag">☠ ${boost.label}</div>`
            : '';

        const affixLine =
          node.type === 'elite' && node.eliteAffixes && node.eliteAffixes.length > 0
            ? `<div class="node-affixes-row">${node.eliteAffixes
                .map((afId) => {
                  const af = getEliteAffixDef(afId);
                  return `<span class="node-affix-chip" style="border-color:${af.color}" title="${af.name}：${af.desc}">${af.icon} ${af.name}</span>`;
                })
                .join('')}</div>`
            : '';

        const bossMechLine =
          node.type === 'boss' && node.bossId === 'obsidian_tyrant'
            ? `<div class="node-boss-mech-tag" title="4级熔岩魔堡初始带3层黑曜护盾（占领南北双符文祭坛削盾或强攻破盾），每22秒向驻军最多据点点名延迟陨石">🛡 3层黑曜护盾 · ☄ 22s陨石</div>`
            : '';

        const affixTooltip =
          node.eliteAffixes && node.eliteAffixes.length > 0
            ? ` | 精英词条：${node.eliteAffixes.map((id) => `${getEliteAffixDef(id).name}(${getEliteAffixDef(id).shortTag})`).join('、')}`
            : '';
        btn.title = `${node.title} — ${node.subtitle}${boost?.label ? ` | 敌军强化：${boost.label}` : ''}${affixTooltip}`;

        const label = document.createElement('div');
        label.className = 'map-node-label';
        label.innerHTML = `
          <div class="map-node-title">${node.title}</div>
          <div class="map-node-sub">${meta.badge}${node.type === 'elite' ? ' · 75G' : node.type === 'battle' ? ' · 40G' : node.type === 'boss' ? ' · 110G' : ''}</div>
          ${affixLine}
          ${bossMechLine}
          ${boostLine}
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
    const isBoss = run.phase === 'boss_reward';
    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = `run-card phase-panel${isBoss ? ' boss-reward-panel' : ''}`;

    const summary = run.lastBattleSummary;
    const spoilsHtml = summary
      ? `
        <div class="spoils-banner">
          <span>⚔ 战利品结算：基础 <strong>+${summary.baseGold}G</strong></span>
          ${summary.speedBonusGold > 0 ? `<span class="speed-bonus">⚡ 90s速通 +${summary.speedBonusGold}G</span>` : ''}
          ${summary.relicBonusGold > 0 ? `<span class="relic-bonus-tag">🏺 圣物加成 +${summary.relicBonusGold}G</span>` : ''}
          ${summary.blitzNote ? `<span class="speed-bonus">${summary.blitzNote}</span>` : ''}
          <span>· 用时 ${formatDuration(summary.elapsed)}</span>
          <span>· 击杀 ${summary.roadKills}</span>
          <span>· 占领 ${summary.nodesCaptured} 据点</span>
        </div>
      `
      : '';

    const nextActName = run.act < EXPEDITION_MAX_ACTS ? ACT_META[(run.act + 1) as 2 | 3].name : '';

    panel.innerHTML = `
      <div class="phase-header">
        <div class="phase-icon">${isBoss ? '👑' : '🏆'}</div>
        <div>
          <h2>${isBoss ? `第 ${run.act} 幕 Boss 凯旋 · 传说圣物与魔王密藏` : '战斗胜利 · 战后三选一'}</h2>
          <p>${
            isBoss
              ? `挑选 1 项 Boss 战利品后将自动回满全部远征之心（♥ ${run.maxHearts}/${run.maxHearts}），开启【${nextActName}】！`
              : '选择 1 项战利品强化你的远征构筑（领取后自动保存进度）'
          }</p>
        </div>
      </div>
      ${spoilsHtml}
    `;

    const grid = document.createElement('div');
    grid.className = 'reward-grid';

    for (const opt of run.pendingRewards) {
      const btn = document.createElement('button');
      const rarityClass = opt.relicRarity ? ` rarity-${opt.relicRarity}` : '';
      const mysteryClass = opt.isMysteryCache ? ' is-mystery-cache' : '';
      btn.className = `reward-card${rarityClass}${mysteryClass}`;
      btn.dataset.rewardId = opt.id;
      btn.dataset.rewardKind = opt.kind;

      let lvDiffBadge = opt.badge;
      if (opt.kind === 'spell_upgrade' && opt.spellId && opt.targetLevel) {
        const curr = getSpellLevel(run, opt.spellId);
        lvDiffBadge = `Lv.${curr} → Lv.${opt.targetLevel}`;
      }

      const iconHtml =
        opt.kind === 'relic' && opt.relicId
          ? renderRelicSvg(opt.relicId, 38)
          : `<span class="reward-icon">${opt.icon}</span>`;

      btn.innerHTML = `
        <div class="reward-top">
          ${iconHtml}
          <span class="reward-badge${rarityClass}">${lvDiffBadge}</span>
        </div>
        <div class="reward-title">${opt.title}</div>
        <div class="reward-sub">${opt.subtitle}</div>
        <div class="reward-cta">${isBoss ? '领取并进入下一幕 →' : '点击领取 →'}</div>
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

    const unmaxed = getUnmaxedEquippedSpells(run);
    if (unmaxed.length > 0) {
      const refineWrap = document.createElement('div');
      refineWrap.className = 'camp-card camp-refine-card';
      refineWrap.innerHTML = `
        <div class="camp-card-head">
          <span class="camp-icon">✨</span>
          <span class="camp-tag">免费 +1 级</span>
        </div>
        <div class="camp-title">精炼法术</div>
        <div class="camp-sub">选择 1 个已装备且未满级的法术免费升阶</div>
      `;

      const spellChoices = document.createElement('div');
      spellChoices.className = 'camp-spell-list';

      for (const spId of unmaxed) {
        const curr = getSpellLevel(run, spId);
        const nextLv = (curr + 1) as SpellLevel;
        const def = getSpellDef(spId);
        const spec = getSpellSpec(spId, nextLv);

        const spBtn = document.createElement('button');
        spBtn.className = 'camp-spell-btn';
        spBtn.dataset.campAction = 'refine';
        spBtn.dataset.spellId = spId;
        spBtn.innerHTML = `
          <div class="camp-spell-row">
            <strong>${def.icon} ${def.name}</strong>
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
          <span class="camp-tag">双法术满级兜底</span>
        </div>
        <div class="camp-title">全军整备</div>
        <div class="camp-sub">双法术已达 Lv.3！改为下场战斗主城开局 +${CAMP_CONFIG.fullMaxBonusTroops} 兵，并额外获得 +${CAMP_CONFIG.fullMaxBonusGold} 金币。</div>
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
            <p>可采购稀有/普通圣物、升级法术或刷新货架，完成后点击离店继续进军</p>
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
      const rarityClass = item.relicRarity ? ` rarity-${item.relicRarity}` : '';

      const card = document.createElement('button');
      card.className = `shop-item-card${rarityClass}${item.sold ? ' is-sold' : ''}${item.disabled ? ' is-locked' : ''}${cannotAfford ? ' is-unaffordable' : ''}`;
      card.disabled = isDisabled;
      card.dataset.shopItemId = item.id;
      card.dataset.shopKind = item.kind;

      let priceLabel = `💰 ${item.price}`;
      if (item.sold) {
        priceLabel = '已售出';
      } else if (item.disabled) {
        priceLabel = item.disabledReason ?? '不可购买';
      } else if (cannotAfford) {
        priceLabel = `💰 ${item.price}（金币不足）`;
      }

      const iconHtml =
        item.kind === 'relic' && item.relicId
          ? renderRelicSvg(item.relicId, 34)
          : `<span class="shop-item-icon">${item.icon}</span>`;

      card.innerHTML = `
        <div class="shop-item-top">
          ${iconHtml}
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

    const spellsHtml = run.equippedSpells
      .map((spId) => {
        const def = getSpellDef(spId);
        return `<span>${def.icon} ${def.name} Lv.${getSpellLevel(run, spId)}</span>`;
      })
      .join('');

    const relicsHtml =
      run.relics.length > 0
        ? `<div class="summary-relics-wall">${run.relics
            .map((rId) => {
              const d = getRelicDef(rId);
              return `<span class="summary-relic-pill rarity-${d.rarity}" title="${d.desc}">${renderRelicSvg(rId, 22)}${d.name}</span>`;
            })
            .join('')}</div>`
        : '<div class="summary-relics-empty">本局尚未收集圣物</div>';

    panel.innerHTML = `
      <div class="summary-icon">${isVictory ? '🏆' : '💀'}</div>
      <h2>${isVictory ? '三幕凯旋 · 征服微境！' : '远征折戟'}</h2>
      <p class="summary-subtitle">
        ${
          isVictory
            ? `你率领人类圣殿连克 ${EXPEDITION_MAX_ACTS} 幕 ${EXPEDITION_MAX_ACTS * EXPEDITION_MAX_DEPTH} 层，斩落终局【${run.bossPreview.name}】（${diffName}AI）！`
            : `远征之心已耗尽，止步于第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · 第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层（${diffName}AI）。整顿军备再次向巅峰进发！`
        }
      </p>
      <div class="summary-stats-grid">
        <div class="result-stat-box"><span>远征进度</span><strong>第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${run.depth}/${EXPEDITION_MAX_DEPTH}F</strong></div>
        <div class="result-stat-box"><span>胜场（精英 / Boss）</span><strong>${run.stats.battlesWon}（${run.stats.elitesWon} / ${run.stats.bossesWon}）</strong></div>
        <div class="result-stat-box"><span>圣物收集 / 金币</span><strong>🏺 ${run.relics.length} / 💰 ${run.stats.totalGoldEarned}</strong></div>
        <div class="result-stat-box"><span>战败重打次数</span><strong>${run.stats.retriesUsed} 次</strong></div>
        <div class="result-stat-box"><span>⚔ 半路拦截击杀</span><strong>${run.stats.totalRoadKills}</strong></div>
        <div class="result-stat-box"><span>⚑ 占领 / 总耗时</span><strong>${run.stats.totalNodesCaptured} / ${formatDuration(run.stats.totalElapsed)}</strong></div>
      </div>
      <div class="summary-spells">
        <span>最终双法术：</span>
        ${spellsHtml}
      </div>
      ${relicsHtml}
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
