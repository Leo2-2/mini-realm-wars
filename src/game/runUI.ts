import { getEliteAffixDef, renderEliteAffixIconHtml } from './affixes';
import { CodexBookHandle, createCodexBookModal } from './codexUI';
import { DIFFICULTIES } from './constants';
import {
  getNodeEnemyBoost,
  getReachableNodeIds,
  getSpellLevel,
  getUnmaxedEquippedSpells,
  SaveSlotIndex,
} from './expedition';
import { ALL_FACTION_IDS, CROWN_META, getFactionDef, renderCrownIconHtml, renderFactionIconHtml } from './factions';
import {
  getFactionUnlockProgress,
  isFactionUnlocked,
  MEDAL_DEFINITIONS,
  MetaSaveState,
} from './meta';
import { getRelicDef, RELIC_RARITY_META, renderRelicSvg } from './relics';
import { ACT_META, CAMP_CONFIG, EXPEDITION_MAX_ACTS, EXPEDITION_MAX_DEPTH } from './runData';
import {
  ExpeditionNode,
  ExpeditionNodeType,
  RunState,
  SpellLevel,
} from './runTypes';
import {
  getSpellDef,
  getSpellSpec,
  renderSpellIconHtml,
  SIGNATURE_SPELL_BY_FACTION,
} from './spells';
import { DifficultyId, FactionId, RelicId, SpellId, UniversalSpellId } from './types';
import {
  canRequestNativeLandscapeFullscreen,
  isRotatedLandscape,
  requestNativeLandscapeFullscreen,
} from './viewport';

export type TitleScreenView = 'menu' | 'saves' | 'faction';

export interface RunUICallbacks {
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectFaction: (faction: FactionId) => void;
  onToggleMute: () => boolean;
  getMuted: () => boolean;
  onStartNewRunInSlot: (slot: SaveSlotIndex, diff: DifficultyId, faction: FactionId) => void;
  onContinueSaveSlot: (slot: SaveSlotIndex) => void;
  onDeleteSaveSlot: (slot: SaveSlotIndex) => void;
  onGateTransition: (swap: () => void) => void;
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

function renderNodeTypeIconHtml(type: ExpeditionNodeType, size = 36, extraClass = ''): string {
  const meta = NODE_TYPE_META[type];
  const cls = extraClass ? `emblem-sprite-icon node-sprite-icon ${extraClass}` : 'emblem-sprite-icon node-sprite-icon';
  return `<img class="${cls}" src="sprites/ui/node_${type}.webp" width="${size}" height="${size}" alt="${meta.badge}" draggable="false" />`;
}

const LAYER_MILESTONE_LABEL: Record<number, string> = {
  12: 'Boss',
  11: '整备',
  9: '精英',
  8: '补给',
  5: '枢纽',
  4: '精英',
};

const FACTION_FORTRESS_SPRITE: Record<FactionId, string> = {
  human: 'sprites/buildings/fortress_player_lv3.webp',
  elf: 'sprites/buildings/fortress_elf_lv3.webp',
  orc: 'sprites/buildings/fortress_orc_lv3.webp',
  undead: 'sprites/buildings/fortress_undead_lv3.webp',
};

const FACTION_UNIT_SPRITE: Record<FactionId, string> = {
  human: 'sprites/units/human_0.webp',
  elf: 'sprites/units/elf_0.webp',
  orc: 'sprites/units/orc_0.webp',
  undead: 'sprites/units/undead_0.webp',
};

const DIFF_TIER_TITLE: Record<DifficultyId, string> = {
  casual: '青铜木盾',
  standard: '精钢军盾',
  hard: '黄金骑盾',
  master: '紫晶王盾',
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
  private titleScreen: TitleScreenView = 'menu';
  private pendingNewSlot: SaveSlotIndex = 0;
  private confirmingDeleteSlot: SaveSlotIndex | null = null;
  private settingsOpen = false;
  private inspectedRelicId: RelicId | null = null;
  private codexOpen = false;
  private codexSpreadIndex = 0;
  private codexBookHandle: CodexBookHandle | null = null;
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
    if (this.codexBookHandle) {
      this.codexBookHandle.destroy();
      this.codexBookHandle = null;
    }
  }

  private setSceneClass(scene: 'title' | 'starter' | 'run'): void {
    this.container.classList.remove('kr-scene-title', 'kr-scene-starter', 'kr-scene-run');
    this.container.classList.add(`kr-scene-${scene}`);
  }

  public renderTitle(
    saveSlots: readonly [RunState | null, RunState | null, RunState | null],
    selectedDiff: DifficultyId,
    selectedFaction: FactionId,
    meta: MetaSaveState,
    screenOverride?: TitleScreenView
  ): void {
    this.clearAsyncArtifacts();
    this.setSceneClass('title');
    this.inspectedRelicId = null;

    if (screenOverride) {
      this.titleScreen = screenOverride;
      this.confirmingDeleteSlot = null;
      this.settingsOpen = false;
      this.codexOpen = false;
    }

    this.container.innerHTML = '';

    const rerenderSelf = () => {
      this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
    };

    const totalCrowns = ALL_FACTION_IDS.reduce(
      (sum, f) => sum + Object.values(meta.factionCrowns[f]).filter(Boolean).length,
      0
    );

    if (this.titleScreen === 'menu') {
      this.renderHomeMenuScreen(saveSlots, selectedDiff, selectedFaction, meta, totalCrowns);
    } else if (this.titleScreen === 'saves') {
      this.renderSaveSlotsScreen(saveSlots, selectedDiff, selectedFaction, meta);
    } else {
      this.renderFactionSelectScreen(saveSlots, selectedDiff, selectedFaction, meta);
    }

    if (this.settingsOpen) {
      this.container.appendChild(
        this.buildSettingsModal(selectedDiff, selectedFaction, meta, () => {
          this.settingsOpen = false;
          rerenderSelf();
        })
      );
    }

    if (this.codexOpen) {
      this.codexBookHandle = createCodexBookModal(meta, this.codexSpreadIndex, {
        onSpreadChange: (idx) => {
          this.codexSpreadIndex = idx;
        },
        onClose: () => {
          this.callbacks.onGateTransition(() => {
            this.codexOpen = false;
            this.codexBookHandle = null;
            rerenderSelf();
          });
        },
      });
      this.container.appendChild(this.codexBookHandle.element);
    }
  }

  private renderHomeMenuScreen(
    saveSlots: readonly [RunState | null, RunState | null, RunState | null],
    selectedDiff: DifficultyId,
    selectedFaction: FactionId,
    meta: MetaSaveState,
    totalCrowns: number
  ): void {
    const stage = document.createElement('div');
    stage.className = 'kr-home-stage';

    const col = document.createElement('div');
    col.className = 'kr-home-center-col';

    const logoWrap = document.createElement('div');
    logoWrap.className = 'kr-home-logo-wrap';
    logoWrap.innerHTML = `
      <img class="kr-home-logo-img" src="sprites/ui/title_logo.webp" alt="微境征途" draggable="false" decoding="async" />
    `;
    col.appendChild(logoWrap);

    const stack = document.createElement('div');
    stack.className = 'kr-home-btn-stack';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.id = 'btn-menu-start';
    startBtn.className = 'kr-stone-menu-btn is-primary';
    startBtn.innerHTML = `
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <span class="kr-stone-btn-label">开始游戏</span>
    `;
    startBtn.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.titleScreen = 'saves';
        this.confirmingDeleteSlot = null;
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    stack.appendChild(startBtn);

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.id = 'btn-menu-settings';
    settingsBtn.className = 'kr-stone-menu-btn';
    settingsBtn.innerHTML = `
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <span class="kr-stone-btn-label">设　置</span>
      <span class="kr-stone-btn-sub">当前难度：${DIFFICULTIES[selectedDiff].name}AI</span>
    `;
    settingsBtn.addEventListener('click', () => {
      this.settingsOpen = true;
      this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
    });
    stack.appendChild(settingsBtn);

    const codexBtn = document.createElement('button');
    codexBtn.type = 'button';
    codexBtn.id = 'btn-open-codex';
    codexBtn.className = 'kr-stone-menu-btn';
    codexBtn.innerHTML = `
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <span class="kr-stone-btn-label">图　鉴</span>
      <span class="kr-stone-btn-sub">🏅 ${meta.medals.length}/${MEDAL_DEFINITIONS.length} · 👑 ${totalCrowns}/16</span>
    `;
    codexBtn.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.codexOpen = true;
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    stack.appendChild(codexBtn);

    col.appendChild(stack);
    stage.appendChild(col);
    this.container.appendChild(stage);
  }

  private renderSaveSlotsScreen(
    saveSlots: readonly [RunState | null, RunState | null, RunState | null],
    selectedDiff: DifficultyId,
    selectedFaction: FactionId,
    meta: MetaSaveState
  ): void {
    const stage = document.createElement('div');
    stage.className = 'kr-saves-stage';

    const wrap = document.createElement('div');
    wrap.className = 'kr-saves-wrap';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-saves-close';
    closeBtn.className = 'kr-stone-close-tab';
    closeBtn.title = '返回主标题';
    closeBtn.innerHTML = '<span>✕</span>';
    closeBtn.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.titleScreen = 'menu';
        this.confirmingDeleteSlot = null;
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    wrap.appendChild(closeBtn);

    const frame = document.createElement('div');
    frame.className = 'kr-stone-panel kr-saves-panel';
    frame.innerHTML = `
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <div class="kr-saves-header">选择远征存档</div>
    `;

    const slotList = document.createElement('div');
    slotList.className = 'kr-saves-list';

    const slotIndices: readonly SaveSlotIndex[] = [0, 1, 2];
    for (const slotIdx of slotIndices) {
      const slotRun = saveSlots[slotIdx];
      const slotEl = document.createElement('div');
      slotEl.className = `kr-save-slot-card${slotRun ? ' is-occupied' : ' is-empty'}`;
      slotEl.dataset.saveSlot = String(slotIdx);
      slotEl.setAttribute('role', 'button');
      slotEl.tabIndex = 0;

      if (slotRun) {
        const displayDepth = computeDisplayDepth(slotRun);
        const diffName = DIFFICULTIES[slotRun.difficulty].name;
        const savedFac = getFactionDef(slotRun.faction ?? 'human');
        const spellsHtml = slotRun.equippedSpells
          .map((spId) => {
            const def = getSpellDef(spId);
            return `<span class="kr-slot-spell-pill">${renderSpellIconHtml(spId, 16)}<span>${def.name} Lv.${getSpellLevel(slotRun, spId)}</span></span>`;
          })
          .join('');

        slotEl.innerHTML = `
          <div class="kr-slot-occupied-head">
            <div class="kr-slot-title-group">
              <span class="kr-slot-num-title">存档 ${slotIdx + 1}</span>
              <span class="kr-slot-fac-badge">${renderFactionIconHtml(savedFac.id, 20)}<span>${savedFac.name}</span></span>
            </div>
            <div class="kr-slot-del-zone"></div>
          </div>
          <div class="kr-slot-stats-row">
            <span class="kr-slot-stat">🗺 第 ${slotRun.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}/${EXPEDITION_MAX_DEPTH}F</span>
            <span class="kr-slot-stat is-heart">♥ ${slotRun.hearts}/${slotRun.maxHearts}</span>
            <span class="kr-slot-stat is-gold">💰 ${slotRun.gold}</span>
            <span class="kr-slot-stat">🏺 ${slotRun.relics.length}</span>
            <span class="kr-slot-stat">🛡 ${diffName}AI</span>
          </div>
          <div class="kr-slot-bottom-row">
            <div class="kr-slot-spells-row">${spellsHtml}</div>
            <span class="kr-slot-resume-hint">▶ 继续远征</span>
          </div>
        `;

        const delZone = slotEl.querySelector('.kr-slot-del-zone') as HTMLElement;
        if (this.confirmingDeleteSlot === slotIdx) {
          const yesBtn = document.createElement('button');
          yesBtn.type = 'button';
          yesBtn.className = 'kr-slot-mini-btn is-danger';
          yesBtn.textContent = '确认删除';
          yesBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.confirmingDeleteSlot = null;
            this.callbacks.onDeleteSaveSlot(slotIdx);
          });

          const noBtn = document.createElement('button');
          noBtn.type = 'button';
          noBtn.className = 'kr-slot-mini-btn';
          noBtn.textContent = '取消';
          noBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.confirmingDeleteSlot = null;
            this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
          });
          delZone.appendChild(yesBtn);
          delZone.appendChild(noBtn);
        } else {
          const trashBtn = document.createElement('button');
          trashBtn.type = 'button';
          trashBtn.className = 'kr-slot-trash-btn';
          trashBtn.title = `清空存档 ${slotIdx + 1}`;
          trashBtn.textContent = '🗑';
          trashBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.confirmingDeleteSlot = slotIdx;
            this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
          });
          delZone.appendChild(trashBtn);
        }

        const triggerContinue = () => {
          this.confirmingDeleteSlot = null;
          this.callbacks.onContinueSaveSlot(slotIdx);
        };
        slotEl.addEventListener('click', triggerContinue);
        slotEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerContinue();
          }
        });
      } else {
        slotEl.innerHTML = `
          <div class="kr-slot-empty-main">新游戏</div>
          <div class="kr-slot-empty-sub">存档 ${slotIdx + 1} · 空槽位（点击选择阵营出征）</div>
        `;
        const triggerNewSlot = () => {
          this.confirmingDeleteSlot = null;
          this.callbacks.onGateTransition(() => {
            this.pendingNewSlot = slotIdx;
            this.titleScreen = 'faction';
            this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
          });
        };
        slotEl.addEventListener('click', triggerNewSlot);
        slotEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerNewSlot();
          }
        });
      }

      slotList.appendChild(slotEl);
    }

    frame.appendChild(slotList);
    wrap.appendChild(frame);
    stage.appendChild(wrap);
    this.container.appendChild(stage);
  }

  private renderFactionSelectScreen(
    saveSlots: readonly [RunState | null, RunState | null, RunState | null],
    selectedDiff: DifficultyId,
    selectedFaction: FactionId,
    meta: MetaSaveState
  ): void {
    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'run-center-scroll title-scroll kr-title-stage';

    const shell = document.createElement('div');
    shell.className = 'kr-title-shell kr-faction-pick-shell';

    const crestBar = document.createElement('div');
    crestBar.className = 'kr-title-crest-bar';
    crestBar.innerHTML = `
      <button type="button" class="kr-top-wood-pill is-left" id="btn-faction-back">
        ← 返回存档
      </button>
      <div class="kr-hero-ribbon">
        <div class="kr-royal-crest" aria-hidden="true">⚔</div>
        <div class="kr-ribbon-banner">
          <h1>选择出征王国阵营</h1>
        </div>
        <div class="kr-ribbon-subplate">
          <span>存档 ${this.pendingNewSlot + 1} · 新远征</span>
          <i>·</i>
          <span>当前难度：${DIFFICULTIES[selectedDiff].name}AI</span>
          <i>·</i>
          <span>纯图鉴解锁 · 零永久数值膨胀</span>
        </div>
      </div>
      <button type="button" class="kr-top-wood-pill is-right" id="btn-faction-settings">
        ⚙ 难度：${DIFFICULTIES[selectedDiff].name}AI
      </button>
    `;
    crestBar.querySelector('#btn-faction-back')?.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.titleScreen = 'saves';
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    crestBar.querySelector('#btn-faction-settings')?.addEventListener('click', () => {
      this.settingsOpen = true;
      this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
    });
    shell.appendChild(crestBar);

    const card = document.createElement('div');
    card.className = 'kr-wood-panel kr-title-board';
    card.innerHTML = `
      <span class="kr-rivet tl" aria-hidden="true"></span>
      <span class="kr-rivet tr" aria-hidden="true"></span>
      <span class="kr-rivet bl" aria-hidden="true"></span>
      <span class="kr-rivet br" aria-hidden="true"></span>
    `;

    const body = document.createElement('div');
    body.className = 'kr-parchment-body';

    const factionSection = document.createElement('div');
    factionSection.className = 'kr-section';

    const factionGrid = document.createElement('div');
    factionGrid.className = 'kr-faction-grid';
    for (const facId of ALL_FACTION_IDS) {
      const def = getFactionDef(facId);
      const unlocked = isFactionUnlocked(meta, facId);
      const sigDef = getSpellDef(def.signatureSpellId);
      const crowns = meta.factionCrowns[facId];
      const crownHtml = DIFF_ORDER.map((d) =>
        crowns[d]
          ? `<span class="mini-crown earned" title="已获${CROWN_META[d].label}">${renderCrownIconHtml(d, 15)}</span>`
          : `<span class="mini-crown" title="未获${CROWN_META[d].label}">·</span>`
      ).join('');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `kr-faction-card faction-card${facId === selectedFaction ? ' active' : ''}${!unlocked ? ' is-locked' : ''}`;
      btn.dataset.faction = facId;
      btn.style.setProperty('--faction-accent', def.visual.primary);
      btn.style.setProperty('--faction-dark', def.visual.dark);
      btn.innerHTML = `
        <div class="kr-fac-banner-top">
          <span class="kr-fac-status">${facId === selectedFaction ? '★ 出征中' : unlocked ? '可出征' : '🔒 未解锁'}</span>
          <span class="faction-crowns-mini">${crownHtml}</span>
        </div>
        <div class="kr-fac-showcase">
          <div class="kr-fac-emblem-ring">${renderFactionIconHtml(facId, 44)}</div>
          <img class="kr-fac-unit-sprite" src="${FACTION_UNIT_SPRITE[facId]}" alt="${def.unitStats.label}" draggable="false" />
        </div>
        <div class="kr-fac-name">${def.name}</div>
        <div class="kr-fac-sub">${unlocked ? def.archetype : getFactionUnlockProgress(meta, facId)}</div>
        <div class="kr-fac-sig">${renderSpellIconHtml(def.signatureSpellId, 18)}<span>${sigDef.name}</span></div>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.callbacks.onSelectFaction(facId);
        });
      } else {
        btn.disabled = true;
        btn.title = `未解锁：${def.unlockSummary}`;
      }
      factionGrid.appendChild(btn);
    }
    factionSection.appendChild(factionGrid);

    const selFac = getFactionDef(selectedFaction);
    const selSig = getSpellDef(selFac.signatureSpellId);
    const selSigLv1 = getSpellSpec(selFac.signatureSpellId, 1);
    const factionBar = document.createElement('div');
    factionBar.className = 'kr-faction-dossier';
    factionBar.style.setProperty('--faction-accent', selFac.visual.primary);
    factionBar.style.setProperty('--faction-dark', selFac.visual.dark);
    factionBar.innerHTML = `
      <div class="kr-dossier-diorama">
        <img class="kr-dossier-fortress" src="${FACTION_FORTRESS_SPRITE[selFac.id]}" alt="${selFac.name}要塞" draggable="false" />
        <img class="kr-dossier-unit" src="${FACTION_UNIT_SPRITE[selFac.id]}" alt="${selFac.unitStats.label}" draggable="false" />
        <span class="kr-dossier-plate">${selFac.name}</span>
      </div>
      <div class="kr-dossier-body">
        <div class="kr-dossier-row">
          <span class="kr-dossier-tag is-passive">派系被动 · ${selFac.passiveTitle}</span>
          <span class="kr-dossier-desc">${selFac.passiveDesc}</span>
        </div>
        <div class="kr-dossier-row">
          <span class="kr-dossier-tag is-sig">槽位 1 招牌技</span>
          <span class="kr-dossier-spell">
            ${renderSpellIconHtml(selFac.signatureSpellId, 20)}
            <strong>${selSig.name}</strong>
            <span>（${selSigLv1.shortDesc}，CD ${selSigLv1.baseCooldown}s）</span>
            <em class="kr-slot2-hint">· 槽位 2 启程 8选3 定型</em>
          </span>
        </div>
      </div>
    `;
    factionSection.appendChild(factionBar);
    body.appendChild(factionSection);

    const footer = document.createElement('div');
    footer.className = 'kr-title-cta';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'kr-war-cta start-run-btn';
    startBtn.id = 'btn-start-new-run';
    startBtn.innerHTML = `<span class="kr-cta-main">⚔ 吹响号角 · 率领${selFac.name}开启存档 ${this.pendingNewSlot + 1}</span>`;
    startBtn.addEventListener('click', () => {
      this.callbacks.onStartNewRunInSlot(this.pendingNewSlot, selectedDiff, selectedFaction);
    });
    footer.appendChild(startBtn);
    body.appendChild(footer);

    card.appendChild(body);
    shell.appendChild(card);
    scrollWrap.appendChild(shell);
    this.container.appendChild(scrollWrap);
  }

  private buildSettingsModal(
    selectedDiff: DifficultyId,
    selectedFaction: FactionId,
    meta: MetaSaveState,
    onClose: () => void
  ): HTMLElement {
    const backdrop = document.createElement('div');
    backdrop.className = 'kr-settings-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onClose();
    });

    const wrap = document.createElement('div');
    wrap.className = 'kr-settings-wrap';

    const closeTab = document.createElement('button');
    closeTab.type = 'button';
    closeTab.id = 'btn-settings-close';
    closeTab.className = 'kr-stone-close-tab';
    closeTab.title = '关闭设置';
    closeTab.innerHTML = '<span>✕</span>';
    closeTab.addEventListener('click', onClose);
    wrap.appendChild(closeTab);

    const panel = document.createElement('div');
    panel.className = 'kr-stone-panel kr-settings-panel';
    panel.innerHTML = `
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <div class="kr-saves-header">⚙ 远征设置</div>
    `;

    const inner = document.createElement('div');
    inner.className = 'kr-parchment-body kr-settings-body';

    const diffSec = document.createElement('div');
    diffSec.className = 'kr-section';
    diffSec.innerHTML = `
      <div class="kr-section-head">
        <span class="kr-section-title">🛡 AI 操作难度</span>
        <span class="kr-fair-seal">⚖ 四档难度零数值差 · 仅改 AI 操作与意识</span>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'kr-diff-grid kr-settings-diff-grid';
    for (const diffId of DIFF_ORDER) {
      const d = DIFFICULTIES[diffId];
      const hasCrown = meta.factionCrowns[selectedFaction][diffId];
      const choiceBtn = document.createElement('button');
      choiceBtn.type = 'button';
      choiceBtn.className = `kr-diff-card tier-${diffId}${diffId === selectedDiff ? ' active' : ''}`;
      choiceBtn.dataset.difficulty = diffId;
      choiceBtn.innerHTML = `
        <div class="kr-diff-shield ${hasCrown ? 'earned' : 'unearned'}" title="${DIFF_TIER_TITLE[diffId]}${hasCrown ? '（已通关）' : ''}">
          ${renderCrownIconHtml(diffId, 24)}
        </div>
        <div class="kr-diff-info">
          <div class="kr-diff-top">
            <span class="kr-diff-name">${d.name}</span>
            <span class="kr-diff-tag">${d.badge}</span>
          </div>
          <div class="kr-diff-sub">${d.summary}</div>
        </div>
      `;
      choiceBtn.addEventListener('click', () => {
        this.callbacks.onSelectDifficulty(diffId);
      });
      grid.appendChild(choiceBtn);
    }
    diffSec.appendChild(grid);

    const diffDesc = document.createElement('div');
    diffDesc.className = 'kr-diff-inscription';
    diffDesc.innerHTML = `<strong>【${DIFFICULTIES[selectedDiff].name}】</strong>${DIFFICULTIES[selectedDiff].detail}`;
    diffSec.appendChild(diffDesc);
    inner.appendChild(diffSec);

    const audioRow = document.createElement('div');
    audioRow.className = 'kr-settings-audio-row';
    const isMuted = this.callbacks.getMuted();
    audioRow.innerHTML = `
      <div class="kr-settings-audio-label">
        <strong>🎵 游戏音效</strong>
        <span>包含行军、法术、大门过场与图鉴翻页音效</span>
      </div>
    `;
    const muteToggle = document.createElement('button');
    muteToggle.type = 'button';
    muteToggle.id = 'btn-settings-mute';
    muteToggle.className = `kr-btn ${isMuted ? 'kr-btn-wood' : 'kr-btn-emerald'}`;
    muteToggle.textContent = isMuted ? '🔇 已静音（点击开启）' : '🔊 已开启（点击静音）';
    muteToggle.addEventListener('click', () => {
      const nextMuted = this.callbacks.onToggleMute();
      muteToggle.className = `kr-btn ${nextMuted ? 'kr-btn-wood' : 'kr-btn-emerald'}`;
      muteToggle.textContent = nextMuted ? '🔇 已静音（点击开启）' : '🔊 已开启（点击静音）';
    });
    audioRow.appendChild(muteToggle);
    inner.appendChild(audioRow);

    if (canRequestNativeLandscapeFullscreen()) {
      const fsRow = document.createElement('div');
      fsRow.className = 'kr-settings-audio-row';
      fsRow.innerHTML = `
        <div class="kr-settings-audio-label">
          <strong>📱 全屏横屏锁定</strong>
          <span>安卓浏览器可一键进入原生全屏横屏（iOS 已自动横屏适配）</span>
        </div>
      `;
      const fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.className = 'kr-btn kr-btn-wood';
      fsBtn.textContent = document.fullscreenElement ? '⛶ 已全屏' : '⛶ 进入全屏横屏';
      fsBtn.addEventListener('click', () => {
        void requestNativeLandscapeFullscreen().then((ok) => {
          fsBtn.textContent = ok ? '⛶ 已锁定全屏横屏' : '⛶ 当前浏览器仅支持自动横屏';
        });
      });
      fsRow.appendChild(fsBtn);
      inner.appendChild(fsRow);
    }

    const doneRow = document.createElement('div');
    doneRow.className = 'kr-settings-footer';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.id = 'btn-settings-done';
    doneBtn.className = 'kr-btn kr-btn-emerald kr-settings-done-btn';
    doneBtn.textContent = '✔ 保存并返回';
    doneBtn.addEventListener('click', onClose);
    doneRow.appendChild(doneBtn);
    inner.appendChild(doneRow);

    panel.appendChild(inner);
    wrap.appendChild(panel);
    backdrop.appendChild(wrap);
    return backdrop;
  }

  public renderRunPhase(run: RunState, feedbackMsg?: string): void {
    this.clearAsyncArtifacts();
    this.setSceneClass(run.phase === 'starter_spell' ? 'starter' : 'run');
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
    const facDef = getFactionDef(run.faction ?? 'human');
    diffBadge.innerHTML = `${renderFactionIconHtml(facDef.id, 18)}<span>${facDef.name} · ${diffName}AI</span>`;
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
      spBadge.innerHTML = `${renderSpellIconHtml(spId, 18)}<span>${def.name} Lv.${lv}</span>`;
      center.appendChild(spBadge);
    }

    const right = document.createElement('div');
    right.className = 'run-topbar-group run-topbar-right';

    const bossBadge = document.createElement('div');
    bossBadge.className = 'run-pill boss-preview-pill';
    bossBadge.title = actInfo.boss.note;
    bossBadge.innerHTML = `${renderNodeTypeIconHtml('boss', 18)}<span>${actInfo.boss.title}</span>`;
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
    scroll.className = 'run-center-scroll kr-starter-stage';

    const facDef = getFactionDef(run.faction ?? 'human');
    const sigSpellId = SIGNATURE_SPELL_BY_FACTION[run.faction ?? 'human'] ?? 'holy_shield';
    const sigDef = getSpellDef(sigSpellId);
    const sigSpec = getSpellSpec(sigSpellId, 1);

    const shell = document.createElement('div');
    shell.className = 'kr-starter-shell';
    shell.style.setProperty('--faction-accent', facDef.visual.primary);
    shell.style.setProperty('--faction-dark', facDef.visual.dark);

    const ribbonWrap = document.createElement('div');
    ribbonWrap.className = 'kr-starter-ribbon-wrap';
    ribbonWrap.innerHTML = `
      <div class="kr-starter-emblem-crest">${renderFactionIconHtml(facDef.id, 42)}</div>
      <div class="kr-ribbon-banner is-arcane">
        <h2>${facDef.name} · 启程秘法三选一</h2>
      </div>
      <div class="kr-ribbon-subplate is-arcane">
        <span>从 3 卷通用秘法中择一装入槽位 2 · 本局定型 · 可精炼升至 Lv.3</span>
      </div>
    `;
    shell.appendChild(ribbonWrap);

    const panel = document.createElement('div');
    panel.className = 'kr-wood-panel kr-starter-board';
    panel.innerHTML = `
      <span class="kr-rivet tl" aria-hidden="true"></span>
      <span class="kr-rivet tr" aria-hidden="true"></span>
      <span class="kr-rivet bl" aria-hidden="true"></span>
      <span class="kr-rivet br" aria-hidden="true"></span>
    `;

    const body = document.createElement('div');
    body.className = 'kr-parchment-body';

    const loadout = document.createElement('div');
    loadout.className = 'kr-loadout-rack';
    loadout.innerHTML = `
      <div class="kr-slot-box is-filled">
        <div class="kr-slot-icon-frame">${renderSpellIconHtml(sigSpellId, 44)}</div>
        <div class="kr-slot-info">
          <div class="kr-slot-head">
            <span class="kr-slot-tag is-locked">槽位 1 · ${facDef.name}招牌技</span>
            <span class="kr-slot-cd">⏳ ${sigSpec.baseCooldown}s</span>
          </div>
          <div class="kr-slot-title"><strong>${sigDef.name}</strong> <span class="kr-lv-chip lv1">Lv.1</span></div>
          <div class="kr-slot-desc">${sigSpec.shortDesc}</div>
        </div>
      </div>
      <div class="kr-slot-plus" aria-hidden="true">＋</div>
      <div class="kr-slot-box is-pending">
        <div class="kr-slot-icon-frame is-empty">?</div>
        <div class="kr-slot-info">
          <div class="kr-slot-head">
            <span class="kr-slot-tag is-open">槽位 2 · 待装配</span>
          </div>
          <div class="kr-slot-title"><strong>点击下方任一秘法石碑</strong></div>
          <div class="kr-slot-desc">双法术独立纯 CD 轮转，搭配圣物可形成连招构筑</div>
        </div>
      </div>
    `;
    body.appendChild(loadout);

    const grid = document.createElement('div');
    grid.className = 'kr-spell-grid';

    for (const spId of run.starterSpellChoices) {
      const def = getSpellDef(spId);
      const lv1 = getSpellSpec(spId, 1);
      const lv3 = getSpellSpec(spId, 3);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'kr-spell-tablet starter-spell-card';
      card.dataset.starterSpellId = spId;
      card.style.setProperty('--spell-accent', def.color);
      card.innerHTML = `
        <div class="kr-tablet-stage">
          <span class="kr-tablet-cd">⏳ ${lv1.baseCooldown}s</span>
          <div class="kr-spell-medallion">
            ${renderSpellIconHtml(spId, 86, 'kr-spell-hero-img')}
          </div>
          <span class="kr-tablet-role">${def.roleTag}</span>
        </div>
        <div class="kr-tablet-body">
          <div class="kr-tablet-name">${def.name}</div>
          <div class="kr-tablet-lv1">
            <span class="kr-lv-chip lv1">Lv.1</span>
            <span>${lv1.shortDesc}</span>
          </div>
          <div class="kr-tablet-lv3">
            <span class="kr-lv-chip lv3">★ Lv.3</span>
            <span>${lv3.shortDesc}（CD ${lv3.baseCooldown}s）</span>
          </div>
          <div class="kr-tablet-hint">🎯 ${def.usageHint}</div>
        </div>
        <div class="kr-tablet-cta">✦ 装入槽位 2 并启程 →</div>
      `;
      card.addEventListener('click', () => {
        this.callbacks.onPickStarterSpell(spId);
      });
      grid.appendChild(card);
    }

    body.appendChild(grid);
    panel.appendChild(body);
    shell.appendChild(panel);
    scroll.appendChild(shell);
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
          <span class="map-node-icon">${renderNodeTypeIconHtml(node.type, node.type === 'boss' ? 46 : 36)}</span>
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
                  return `<span class="node-affix-chip" style="border-color:${af.color}" title="${af.name}：${af.desc}">${renderEliteAffixIconHtml(afId, 16)}<span>${af.name}</span></span>`;
                })
                .join('')}</div>`
            : '';

        const bossMechLine =
          node.type === 'boss' && node.bossId === 'frost_queen'
            ? `<div class="node-boss-mech-tag" title="每20秒释放暴风雪冻结主干道6秒（我军减速55%，冰雪军团免疫）">❄ 20s暴风雪封道 · 绕道破冰</div>`
            : node.type === 'boss' && node.bossId === 'void_lord'
              ? `<div class="node-boss-mech-tag" title="每18秒开启虚空裂隙涌出突袭军，夺取南北双虚空锚点可关闭并反噬重创王座">🌀 18s虚空裂隙 · 双锚点反噬</div>`
              : node.type === 'boss' && node.bossId === 'obsidian_tyrant'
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
    const rotated = isRotatedLandscape();
    const boardW = rotated ? boardRect.height : boardRect.width;
    const boardH = rotated ? boardRect.width : boardRect.height;
    if (boardW <= 0 || boardH <= 0) return;

    svg.setAttribute('viewBox', `0 0 ${boardW} ${boardH}`);
    svg.setAttribute('width', String(boardW));
    svg.setAttribute('height', String(boardH));
    svg.innerHTML = '';

    const toBoardCenter = (r: DOMRect): { x: number; y: number } => {
      if (rotated) {
        return {
          x: r.top + r.height / 2 - boardRect.top,
          y: boardRect.right - (r.left + r.width / 2),
        };
      }
      return {
        x: r.left + r.width / 2 - boardRect.left,
        y: r.top + r.height / 2 - boardRect.top,
      };
    };

    const svgNS = 'http://www.w3.org/2000/svg';
    const nodeMap = new Map<string, ExpeditionNode>(run.nodes.map((n) => [n.id, n]));

    for (const fromNode of run.nodes) {
      const fromBtn = btnById.get(fromNode.id);
      if (!fromBtn) continue;
      const p1 = toBoardCenter(fromBtn.getBoundingClientRect());
      const x1 = p1.x;
      const y1 = p1.y;

      for (const nextId of fromNode.nextIds) {
        const toNode = nodeMap.get(nextId);
        const toBtn = btnById.get(nextId);
        if (!toNode || !toBtn) continue;

        const p2 = toBoardCenter(toBtn.getBoundingClientRect());
        const x2 = p2.x;
        const y2 = p2.y;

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
        <div class="phase-icon${isBoss ? ' is-emblem-img' : ''}">${isBoss ? renderNodeTypeIconHtml('boss', 46) : '🏆'}</div>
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
          : opt.kind === 'spell_upgrade' && opt.spellId
            ? `<span class="reward-icon is-spell-img">${renderSpellIconHtml(opt.spellId, 42)}</span>`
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
        <div class="phase-icon is-emblem-img">${renderNodeTypeIconHtml('camp', 44)}</div>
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
            <strong class="inline-spell-label">${renderSpellIconHtml(spId, 22)}<span>${def.name}</span></strong>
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
          <div class="phase-icon is-emblem-img">${renderNodeTypeIconHtml('shop', 44)}</div>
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
          : item.kind === 'spell_upgrade' && item.spellId
            ? `<span class="shop-item-icon is-spell-img">${renderSpellIconHtml(item.spellId, 38)}</span>`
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
    const facDef = getFactionDef(run.faction ?? 'human');
    const displayDepth = computeDisplayDepth(run);

    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = `run-card summary-card ${isVictory ? 'is-victory' : 'is-defeat'}`;

    const spellsHtml = run.equippedSpells
      .map((spId) => {
        const def = getSpellDef(spId);
        return `<span class="inline-spell-label">${renderSpellIconHtml(spId, 20)}<span>${def.name} Lv.${getSpellLevel(run, spId)}</span></span>`;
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
            ? `你率领【<span class="inline-emblem-label">${renderFactionIconHtml(facDef.id, 20)}<span>${facDef.name}</span></span>】连克 ${EXPEDITION_MAX_ACTS} 幕 ${EXPEDITION_MAX_ACTS * EXPEDITION_MAX_DEPTH} 层，斩落终局【${run.bossPreview.name}】（${diffName}AI · 已授予 <span class="inline-emblem-label">${renderCrownIconHtml(run.difficulty, 18)}<span>皇冠认证</span></span>）！`
            : `远征之心已耗尽，【<span class="inline-emblem-label">${renderFactionIconHtml(facDef.id, 20)}<span>${facDef.name}</span></span>】止步于第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · 第 ${displayDepth}/${EXPEDITION_MAX_DEPTH} 层（${diffName}AI）。整顿军备再次向巅峰进发！`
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
