import { getEliteAffixDef, renderEliteAffixIconHtml } from './affixes';
import { CodexBookHandle, createCodexBookModal } from './codexUI';
import { DIFFICULTIES } from './constants';
import type { RunUIPlatformAdapter } from './contracts';
import {
  getNodeEnemyBoost,
  getReachableNodeIds,
  getSpellLevel,
  getUnmaxedEquippedSpells,
  SaveSlotIndex,
} from './expedition';
import { ALL_FACTION_IDS, CROWN_META, getFactionDef, renderCrownIconHtml, renderFactionIconHtml } from './factions';
import {
  computeExpeditionFloor,
  getFactionUnlockProgress,
  isFactionUnlocked,
  MEDAL_DEFINITIONS,
  MetaSaveState,
} from './meta';
import { getRelicDef, RELIC_RARITY_META, renderRelicSvg } from './relics';
import { ACT_META, ADVENTURE_EVENTS, CAMP_CONFIG, EXPEDITION_MAX_ACTS, EXPEDITION_MAX_DEPTH } from './runData';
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
import { getUiIconUrl, renderUiIconHtml } from './uiIcons';

export type TitleScreenView = 'menu' | 'saves' | 'faction';

export interface RunUICallbacks {
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectFaction: (faction: FactionId) => void;
  onToggleMute: () => boolean;
  getMuted: () => boolean;
  onStartNewRunInSlot: (slot: SaveSlotIndex, diff: DifficultyId, faction: FactionId) => void;
  onReplaySameFaction?: (diff: DifficultyId, faction: FactionId) => void;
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
  battle: { icon: getUiIconUrl('battle'), badge: '遭遇战' },
  elite: { icon: getUiIconUrl('elite'), badge: '精英战' },
  event: { icon: getUiIconUrl('event'), badge: '奇遇' },
  camp: { icon: getUiIconUrl('camp'), badge: '营地' },
  shop: { icon: getUiIconUrl('shop'), badge: '商队' },
  boss: { icon: getUiIconUrl('boss'), badge: '幕底Boss' },
};

function renderNodeTypeIconHtml(type: ExpeditionNodeType, size = 36, extraClass = ''): string {
  const meta = NODE_TYPE_META[type];
  const cls = extraClass
    ? `ui-sprite-icon emblem-sprite-icon node-sprite-icon ${extraClass}`
    : 'ui-sprite-icon emblem-sprite-icon node-sprite-icon';
  return `<img class="${cls}" src="${meta.icon}" width="${size}" height="${size}" alt="${meta.badge}" draggable="false" />`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  private platformAdapter: RunUIPlatformAdapter;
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
  private latestMeta: MetaSaveState | null = null;
  public devUnlockAllNodes = false;

  constructor(
    container: HTMLElement,
    callbacks: RunUICallbacks,
    platformAdapter: RunUIPlatformAdapter = { platform: 'pc' }
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.platformAdapter = platformAdapter;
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
    this.latestMeta = meta;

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
      this.codexBookHandle = createCodexBookModal(
        meta,
        this.codexSpreadIndex,
        {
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
        },
        {
          isRotatedLandscape: () => Boolean(this.platformAdapter.isRotatedLandscape?.()),
        }
      );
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
    stage.className = 'kr-home-stage kr-home-plan-a';

    // Top-right floating round carved-wood utility buttons (Mute + PC Fullscreen)
    const topUtils = document.createElement('div');
    topUtils.className = 'kr-home-top-utils';

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.id = 'btn-home-mute';
    muteBtn.className = 'hud-round-wood-btn kr-home-util-btn';
    const syncHomeMute = () => {
      const muted = this.callbacks.getMuted();
      muteBtn.title = muted ? '取消静音' : '关闭音效';
      muteBtn.innerHTML = renderUiIconHtml(muted ? 'sound_off' : 'sound_on', 22);
      muteBtn.classList.toggle('is-muted', muted);
    };
    syncHomeMute();
    muteBtn.addEventListener('click', () => {
      this.callbacks.onToggleMute();
      syncHomeMute();
    });
    topUtils.appendChild(muteBtn);

    if (this.platformAdapter.platform === 'pc' && typeof document !== 'undefined' && document.fullscreenEnabled) {
      const fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.id = 'btn-home-fullscreen';
      fsBtn.className = 'hud-round-wood-btn kr-home-util-btn';
      fsBtn.title = '切换全屏';
      fsBtn.innerHTML = renderUiIconHtml('fullscreen', 22);
      fsBtn.addEventListener('click', () => {
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
        } else {
          void document.documentElement.requestFullscreen?.();
        }
      });
      topUtils.appendChild(fsBtn);
    }
    stage.appendChild(topUtils);

    // Left hanging red-wax-sealed parchment bookmark shortcut when an active save slot exists
    const activeSlotIdx = ([0, 1, 2] as const).find((idx) => Boolean(saveSlots[idx]));
    if (activeSlotIdx !== undefined) {
      const latestRun = saveSlots[activeSlotIdx]!;
      const facDef = getFactionDef(latestRun.faction ?? 'human');
      const dispDepth = computeDisplayDepth(latestRun);
      const bookmarkBtn = document.createElement('button');
      bookmarkBtn.type = 'button';
      bookmarkBtn.id = 'btn-home-continue-bookmark';
      bookmarkBtn.className = 'kr-home-bookmark-btn';
      bookmarkBtn.title = `继续槽位 ${activeSlotIdx + 1}：${facDef.name} · 第 ${latestRun.act} 幕 ${dispDepth}F`;
      bookmarkBtn.innerHTML = `
        <span class="kr-bookmark-tag">续玩</span>
        <span class="kr-bookmark-emblem">${renderFactionIconHtml(facDef.id, 26)}</span>
        <span class="kr-bookmark-meta">第${latestRun.act}幕<br/>${dispDepth}F</span>
      `;
      bookmarkBtn.addEventListener('click', () => {
        this.callbacks.onContinueSaveSlot(activeSlotIdx as SaveSlotIndex);
      });
      stage.appendChild(bookmarkBtn);
    }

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
    startBtn.className = 'kr-stone-menu-btn is-primary kr-oak-primary-btn';
    startBtn.innerHTML = `
      <span class="kr-oak-btn-lead">${renderUiIconHtml('battle', 28)}</span>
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

    const subRow = document.createElement('div');
    subRow.className = 'kr-home-sub-row';

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.id = 'btn-menu-settings';
    settingsBtn.className = 'kr-stone-menu-btn kr-oak-secondary-btn';
    settingsBtn.innerHTML = `
      <span class="kr-oak-sec-main">${renderUiIconHtml('gear', 22)}<span class="kr-stone-btn-label">设 置</span></span>
      <span class="kr-stone-btn-sub">${DIFFICULTIES[selectedDiff].name}AI</span>
    `;
    settingsBtn.addEventListener('click', () => {
      this.settingsOpen = true;
      this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
    });
    subRow.appendChild(settingsBtn);

    const codexBtn = document.createElement('button');
    codexBtn.type = 'button';
    codexBtn.id = 'btn-open-codex';
    codexBtn.className = 'kr-stone-menu-btn kr-oak-secondary-btn';
    codexBtn.innerHTML = `
      <span class="kr-oak-sec-main">${renderUiIconHtml('codex', 22)}<span class="kr-stone-btn-label">图 鉴</span></span>
      <span class="kr-stone-btn-sub inline-icon-label">${renderUiIconHtml('medal', 13)}<span>${meta.medals.length}/${MEDAL_DEFINITIONS.length}</span><span aria-hidden="true">·</span>${renderUiIconHtml('crown', 13)}<span>${totalCrowns}/16</span></span>
    `;
    codexBtn.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.codexOpen = true;
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    subRow.appendChild(codexBtn);

    stack.appendChild(subRow);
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
    closeBtn.className = 'kr-stone-close-tab kr-oak-close-btn';
    closeBtn.title = '返回主标题';
    closeBtn.innerHTML = renderUiIconHtml('close', 18, '关闭');
    closeBtn.addEventListener('click', () => {
      this.callbacks.onGateTransition(() => {
        this.titleScreen = 'menu';
        this.confirmingDeleteSlot = null;
        this.renderTitle(saveSlots, selectedDiff, selectedFaction, meta);
      });
    });
    wrap.appendChild(closeBtn);

    const frame = document.createElement('div');
    frame.className = 'kr-stone-panel kr-saves-panel kr-oak-vault-panel';
    frame.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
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
            <span class="kr-slot-stat inline-icon-label">${renderUiIconHtml('map', 14)}<span>第 ${slotRun.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}/${EXPEDITION_MAX_DEPTH}F</span></span>
            <span class="kr-slot-stat is-heart inline-icon-label">${renderUiIconHtml('heart', 14)}<span>${slotRun.hearts}/${slotRun.maxHearts}</span></span>
            <span class="kr-slot-stat is-gold inline-icon-label">${renderUiIconHtml('gold', 14)}<span>${slotRun.gold}</span></span>
            <span class="kr-slot-stat inline-icon-label">${renderUiIconHtml('relic_pouch', 14)}<span>${slotRun.relics.length}</span></span>
            <span class="kr-slot-stat inline-icon-label">${renderUiIconHtml('shield', 14)}<span>${diffName}AI</span></span>
          </div>
          <div class="kr-slot-bottom-row">
            <div class="kr-slot-spells-row">${spellsHtml}</div>
            <span class="kr-slot-resume-hint inline-icon-label">${renderUiIconHtml('play', 14)}<span>继续远征</span></span>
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
          trashBtn.className = 'kr-slot-trash-btn btn-with-icon';
          trashBtn.title = `清空存档 ${slotIdx + 1}`;
          trashBtn.innerHTML = renderUiIconHtml('trash', 16, '清空存档');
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
          <div class="kr-slot-empty-main inline-icon-label">${renderUiIconHtml('battle', 24)}<span>新游戏</span></div>
          <div class="kr-slot-empty-sub">存档 ${slotIdx + 1} · 空槽位</div>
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
    shell.className = 'kr-title-shell kr-faction-pick-shell kr-faction-plan-a';

    const crestBar = document.createElement('div');
    crestBar.className = 'kr-title-crest-bar';
    crestBar.innerHTML = `
      <button type="button" class="kr-top-wood-pill is-left" id="btn-faction-back">
        ← 返回存档
      </button>
      <div class="kr-hero-ribbon">
        <div class="kr-royal-crest" aria-hidden="true">${renderUiIconHtml('battle', 28)}</div>
        <div class="kr-ribbon-banner">
          <h1>选择出征王国阵营</h1>
        </div>
        <div class="kr-ribbon-subplate">
          <span>存档 ${this.pendingNewSlot + 1} · 新远征</span>
          <i>·</i>
          <span>当前难度：${DIFFICULTIES[selectedDiff].name}AI</span>
        </div>
      </div>
      <button type="button" class="kr-top-wood-pill is-right btn-with-icon" id="btn-faction-settings">
        ${renderUiIconHtml('gear', 15)}<span>难度：${DIFFICULTIES[selectedDiff].name}AI</span>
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
          <span class="kr-fac-status inline-icon-label">${facId === selectedFaction ? `${renderUiIconHtml('arcane', 13)}<span>出征中</span>` : unlocked ? '<span>可出征</span>' : `${renderUiIconHtml('lock', 13)}<span>未解锁</span>`}</span>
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
            <span>${selSigLv1.shortDesc} · CD ${selSigLv1.baseCooldown}s</span>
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
    startBtn.className = 'kr-war-cta start-run-btn kr-oak-cta-btn';
    startBtn.id = 'btn-start-new-run';
    startBtn.innerHTML = `<span class="kr-cta-main inline-icon-label">${renderUiIconHtml('battle', 22)}<span>吹响号角 · 率领${selFac.name}开启存档 ${this.pendingNewSlot + 1}</span></span>`;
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
    closeTab.className = 'kr-stone-close-tab kr-oak-close-btn';
    closeTab.title = '关闭设置';
    closeTab.innerHTML = renderUiIconHtml('close', 18, '关闭');
    closeTab.addEventListener('click', onClose);
    wrap.appendChild(closeTab);

    const panel = document.createElement('div');
    panel.className = 'kr-stone-panel kr-settings-panel kr-oak-vault-panel';
    panel.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <span class="kr-stone-corner tl"></span><span class="kr-stone-corner tr"></span>
      <span class="kr-stone-corner bl"></span><span class="kr-stone-corner br"></span>
      <div class="kr-saves-header inline-icon-label">${renderUiIconHtml('gear', 18)}<span>远征设置</span></div>
    `;

    const inner = document.createElement('div');
    inner.className = 'kr-parchment-body kr-settings-body';

    const diffSec = document.createElement('div');
    diffSec.className = 'kr-section';
    diffSec.innerHTML = `
      <div class="kr-section-head">
        <span class="kr-section-title inline-icon-label">${renderUiIconHtml('shield', 16)}<span>AI 操作难度</span></span>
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
        <strong class="inline-icon-label">${renderUiIconHtml('sound_on', 16)}<span>游戏音效</span></strong>
      </div>
    `;
    const muteToggle = document.createElement('button');
    muteToggle.type = 'button';
    muteToggle.id = 'btn-settings-mute';
    const syncMuteToggle = (muted: boolean) => {
      muteToggle.className = `kr-btn btn-with-icon ${muted ? 'kr-btn-wood' : 'kr-btn-emerald'}`;
      muteToggle.innerHTML = muted
        ? `${renderUiIconHtml('sound_off', 16)}<span>已静音</span>`
        : `${renderUiIconHtml('sound_on', 16)}<span>已开启</span>`;
    };
    syncMuteToggle(isMuted);
    muteToggle.addEventListener('click', () => {
      const nextMuted = this.callbacks.onToggleMute();
      syncMuteToggle(nextMuted);
    });
    audioRow.appendChild(muteToggle);
    inner.appendChild(audioRow);

    if (this.platformAdapter.canRequestFullscreen?.() && this.platformAdapter.requestFullscreen) {
      const requestFullscreen = this.platformAdapter.requestFullscreen;
      const fsRow = document.createElement('div');
      fsRow.className = 'kr-settings-audio-row';
      fsRow.innerHTML = `
        <div class="kr-settings-audio-label">
          <strong class="inline-icon-label">${renderUiIconHtml('fullscreen', 16)}<span>全屏横屏锁定</span></strong>
        </div>
      `;
      const fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.className = 'kr-btn kr-btn-wood btn-with-icon';
      fsBtn.innerHTML = `${renderUiIconHtml('fullscreen', 16)}<span>${document.fullscreenElement ? '已全屏' : '进入全屏横屏'}</span>`;
      fsBtn.addEventListener('click', () => {
        void requestFullscreen().then((ok) => {
          fsBtn.innerHTML = `${renderUiIconHtml('fullscreen', 16)}<span>${ok ? '已锁定全屏横屏' : '当前浏览器仅支持自动横屏'}</span>`;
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
    doneBtn.className = 'kr-btn kr-btn-emerald kr-settings-done-btn btn-with-icon';
    doneBtn.innerHTML = `${renderUiIconHtml('check', 16)}<span>保存并返回</span>`;
    doneBtn.addEventListener('click', onClose);
    doneRow.appendChild(doneBtn);
    inner.appendChild(doneRow);

    panel.appendChild(inner);
    wrap.appendChild(panel);
    backdrop.appendChild(wrap);
    return backdrop;
  }

  public renderRunPhase(
    run: RunState,
    feedbackMsg?: string,
    meta?: MetaSaveState,
    prevBestFloor?: number
  ): void {
    this.clearAsyncArtifacts();
    if (meta) {
      this.latestMeta = meta;
    }
    this.setSceneClass(run.phase === 'starter_spell' ? 'starter' : 'run');
    this.container.innerHTML = '';

    if (run.phase === 'summary') {
      this.renderSummaryView(run, meta ?? this.latestMeta, prevBestFloor);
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
    heartsPill.className = 'run-pill hearts-pill inline-icon-label';
    heartsPill.title = '远征之心：战败或投降扣 1 心，归零则结束远征；击败第 1/2 幕 Boss 自动回满';
    heartsPill.innerHTML = `${renderUiIconHtml('heart', 15)}<span>${run.hearts}/${run.maxHearts}</span>`;
    left.appendChild(heartsPill);

    const goldPill = document.createElement('div');
    goldPill.className = 'run-pill gold-pill inline-icon-label';
    goldPill.title = '当前金币';
    goldPill.innerHTML = `${renderUiIconHtml('gold', 15)}<span>${run.gold}</span>`;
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
      bonusPill.className = 'run-pill bonus-pill inline-icon-label';
      bonusPill.title = '下场战斗主城开局额外增兵';
      bonusPill.innerHTML = `${renderUiIconHtml('banner', 15)}<span>下战 +${run.nextBattleBonusTroops} 兵</span>`;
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
    titleBtn.className = 'hud-btn run-back-btn btn-with-icon';
    titleBtn.id = 'btn-run-return-title';
    titleBtn.innerHTML = `${renderUiIconHtml('home', 16)}<span>返回主界</span>`;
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
    label.className = 'run-relics-label inline-icon-label';
    label.innerHTML = `${renderUiIconHtml('relic_pouch', 16)}<span>圣物 (${run.relics.length})</span>`;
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
          <span class="relic-rarity-pill rarity-${def.rarity}">${rMeta.label}</span>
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
        <span>从 3 卷通用秘法中择一装入槽位 2</span>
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
            <span class="kr-slot-cd inline-icon-label">${renderUiIconHtml('timer', 13)}<span>${sigSpec.baseCooldown}s</span></span>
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
          <span class="kr-tablet-cd inline-icon-label">${renderUiIconHtml('timer', 13)}<span>${lv1.baseCooldown}s</span></span>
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
            <span class="kr-lv-chip lv3 inline-icon-label">${renderUiIconHtml('arcane', 12)}<span>Lv.3</span></span>
            <span>${lv3.shortDesc} · CD ${lv3.baseCooldown}s</span>
          </div>
          <div class="kr-tablet-hint inline-icon-label">${renderUiIconHtml('target', 14)}<span>${def.usageHint}</span></div>
        </div>
        <div class="kr-tablet-cta inline-icon-label">${renderUiIconHtml('arcane', 14)}<span>装入槽位 2 并启程 →</span></div>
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
      note.innerHTML = `${renderUiIconHtml('arcane', 16)}<span>${escapeHtml(run.lastRewardNote)}</span>`;
      scroll.appendChild(note);
    }

    const intro = document.createElement('div');
    intro.className = 'expedition-banner';
    intro.innerHTML = `
      <span class="banner-main inline-icon-label">${renderUiIconHtml('map', 18)}<span>${actInfo.name} · 第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕</span></span>
      <span class="banner-sub">已破精英 ${run.elitesCleared} · 已破 Boss ${run.bossesCleared}</span>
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
          ${isCleared ? `<span class="map-node-check">${renderUiIconHtml('check', 13, '已通关')}</span>` : ''}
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
            ? `<div class="node-boost-tag">${renderUiIconHtml('skull', 13)}<span>${escapeHtml(boost.label)}</span></div>`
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
            ? `<div class="node-boss-mech-tag" title="每20秒释放暴风雪冻结主干道6秒（我军减速55%，冰雪军团免疫）">${renderUiIconHtml('frost', 14)}<span>20s暴风雪封道 · 绕道破冰</span></div>`
            : node.type === 'boss' && node.bossId === 'void_lord'
              ? `<div class="node-boss-mech-tag" title="每18秒开启虚空裂隙涌出突袭军，夺取南北双虚空锚点可关闭并反噬重创王座">${renderUiIconHtml('void', 14)}<span>18s虚空裂隙 · 双锚点反噬</span></div>`
              : node.type === 'boss' && node.bossId === 'obsidian_tyrant'
                ? `<div class="node-boss-mech-tag" title="4级熔岩魔堡初始带3层黑曜护盾（占领南北双符文祭坛削盾或强攻破盾），每22秒向驻军最多据点点名延迟陨石">${renderUiIconHtml('shield', 14)}<span>3层黑曜护盾 ·</span>${renderUiIconHtml('meteor', 14)}<span>22s陨石</span></div>`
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
    const rotated = Boolean(this.platformAdapter.isRotatedLandscape?.());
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
    panel.className = `run-card phase-panel kr-scroll-panel${isBoss ? ' boss-reward-panel' : ''}`;

    const summary = run.lastBattleSummary;
    const spoilsHtml = summary
      ? `
        <div class="spoils-banner">
          <span class="inline-icon-label">${renderUiIconHtml('battle', 15)}<span>战利品结算：基础 <strong>+${summary.baseGold}G</strong></span></span>
          ${summary.speedBonusGold > 0 ? `<span class="speed-bonus inline-icon-label">${renderUiIconHtml('blitz_standard', 15)}<span>90s速通 +${summary.speedBonusGold}G</span></span>` : ''}
          ${summary.relicBonusGold > 0 ? `<span class="relic-bonus-tag inline-icon-label">${renderUiIconHtml('relic_pouch', 15)}<span>圣物加成 +${summary.relicBonusGold}G</span></span>` : ''}
          ${summary.blitzNote ? `<span class="speed-bonus inline-icon-label">${renderUiIconHtml('blitz_standard', 15)}<span>${escapeHtml(summary.blitzNote)}</span></span>` : ''}
          <span>· 用时 ${formatDuration(summary.elapsed)}</span>
          <span>· 击杀 ${summary.roadKills}</span>
          <span>· 占领 ${summary.nodesCaptured} 据点</span>
        </div>
      `
      : '';

    const nextActName = run.act < EXPEDITION_MAX_ACTS ? ACT_META[(run.act + 1) as 2 | 3].name : '';

    panel.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <div class="phase-header">
        <div class="phase-icon is-emblem-img">${isBoss ? renderNodeTypeIconHtml('boss', 46) : renderUiIconHtml('trophy', 44)}</div>
        <div>
          <h2>${isBoss ? `第 ${run.act} 幕 Boss 凯旋 · 传说圣物与魔王密藏` : '战斗胜利 · 战后三选一'}</h2>
          <p>${
            isBoss
              ? `选择 1 项战利品并回满远征之心，开启【${nextActName}】`
              : '选择 1 项战利品强化远征构筑'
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
      const isPurpleCard = Boolean(opt.isMysteryCache || opt.relicRarity === 'rare');
      btn.className = `reward-card kr-plaque-card${isPurpleCard ? ' is-purple-plaque' : ' is-gold-plaque'}${rarityClass}${mysteryClass}`;
      btn.dataset.rewardId = opt.id;
      btn.dataset.rewardKind = opt.kind;

      let lvDiffBadge = opt.badge;
      if (opt.kind === 'spell_upgrade' && opt.spellId && opt.targetLevel) {
        const curr = getSpellLevel(run, opt.spellId);
        lvDiffBadge = `Lv.${curr} → Lv.${opt.targetLevel}`;
      }

      const iconHtml =
        opt.kind === 'relic' && opt.relicId
          ? renderRelicSvg(opt.relicId, 76)
          : opt.kind === 'spell_upgrade' && opt.spellId
            ? `<span class="reward-icon is-spell-img">${renderSpellIconHtml(opt.spellId, 76)}</span>`
            : `<span class="reward-icon is-spell-img">${renderUiIconHtml(opt.icon, 74)}</span>`;

      const liveRelic = opt.kind === 'relic' && opt.relicId ? getRelicDef(opt.relicId) : null;
      const liveSpellSpec =
        opt.kind === 'spell_upgrade' && opt.spellId && opt.targetLevel
          ? getSpellSpec(opt.spellId, opt.targetLevel)
          : null;
      const displayTitle = liveRelic
        ? opt.goldAmount && opt.goldAmount > 0
          ? `${liveRelic.name} +${opt.goldAmount}G`
          : liveRelic.name
        : opt.title.replace(/（[^）]*）|\([^)]*\)/g, '').trim();
      const displaySubtitle = liveRelic
        ? liveRelic.desc
        : liveSpellSpec
          ? liveSpellSpec.upgradeDiff
          : opt.subtitle.replace(/（[^）]*）|\([^)]*\)/g, '').trim();

      btn.innerHTML = `
        <div class="reward-top">
          <span class="reward-badge${rarityClass}">${lvDiffBadge}</span>
        </div>
        <div class="reward-card-medallion">
          ${iconHtml}
        </div>
        <div class="reward-card-inscription">
          <div class="reward-title">${escapeHtml(displayTitle)}</div>
          <div class="reward-sub">${escapeHtml(displaySubtitle)}</div>
        </div>
        <div class="reward-cta"><span>${isBoss ? '领取并进入下一幕' : '点击领取'}</span></div>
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
    panel.className = 'run-card phase-panel kr-scroll-panel kr-camp-panel';

    panel.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <div class="phase-header">
        <div class="phase-icon is-emblem-img">${renderNodeTypeIconHtml('camp', 44)}</div>
        <div>
          <h2>行军营地</h2>
          <p>选择一项整备行动</p>
        </div>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'camp-grid';

    const heartsFull = run.hearts >= run.maxHearts;
    const restBtn = document.createElement('button');
    restBtn.type = 'button';
    restBtn.className = `camp-card kr-camp-plaque is-rest${heartsFull ? ' is-disabled' : ''}`;
    restBtn.disabled = heartsFull;
    restBtn.dataset.campAction = 'rest';
    restBtn.innerHTML = `
      <div class="camp-card-head">
        <span class="camp-icon">${renderNodeTypeIconHtml('camp', 22)}</span>
        <span class="camp-tag${heartsFull ? ' is-muted' : ''}">${heartsFull ? '红心已满' : '+1 远征之心'}</span>
      </div>
      <div class="kr-subcard-medallion is-warm">
        ${renderUiIconHtml('heart', 56)}
      </div>
      <div class="camp-title">营火休整</div>
      <div class="camp-sub">回复 ${CAMP_CONFIG.healAmount} 颗远征红心</div>
      <div class="kr-subcard-cta${heartsFull ? ' is-disabled' : ''}"><span>${heartsFull ? '远征之心已满' : '扎营休整'}</span></div>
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
      refineWrap.className = 'camp-card camp-refine-card kr-camp-plaque is-refine';
      refineWrap.innerHTML = `
        <div class="camp-card-head">
          <span class="camp-icon">${renderUiIconHtml('arcane', 22)}</span>
          <span class="camp-tag is-arcane">免费 +1 级</span>
        </div>
        <div class="camp-refine-header">
          <div class="camp-title">精炼法术</div>
          <div class="camp-sub">选择 1 个已装备且未满级的法术免费升阶</div>
        </div>
      `;

      const spellChoices = document.createElement('div');
      spellChoices.className = 'camp-spell-list';

      for (const spId of unmaxed) {
        const curr = getSpellLevel(run, spId);
        const nextLv = (curr + 1) as SpellLevel;
        const def = getSpellDef(spId);
        const spec = getSpellSpec(spId, nextLv);

        const spBtn = document.createElement('button');
        spBtn.type = 'button';
        spBtn.className = 'camp-spell-btn kr-spell-scroll-choice';
        spBtn.dataset.campAction = 'refine';
        spBtn.dataset.spellId = spId;
        spBtn.innerHTML = `
          <div class="camp-spell-icon-ring">${renderSpellIconHtml(spId, 34)}</div>
          <div class="camp-spell-info">
            <div class="camp-spell-row">
              <strong>${def.name}</strong>
              <span class="camp-spell-lv">Lv.${curr} → Lv.${nextLv}</span>
            </div>
            <div class="camp-spell-diff">${spec.upgradeDiff}</div>
          </div>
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
      fullBtn.type = 'button';
      fullBtn.className = 'camp-card kr-camp-plaque is-fullprep';
      fullBtn.dataset.campAction = 'full_prep';
      fullBtn.innerHTML = `
        <div class="camp-card-head">
          <span class="camp-icon">${renderUiIconHtml('banner', 22)}</span>
          <span class="camp-tag is-gold">双法术满级兜底</span>
        </div>
        <div class="kr-subcard-medallion is-gold">
          ${renderUiIconHtml('banner', 56)}
        </div>
        <div class="camp-title">全军整备</div>
        <div class="camp-sub">下场战斗主城开局 +${CAMP_CONFIG.fullMaxBonusTroops} 兵，额外 +${CAMP_CONFIG.fullMaxBonusGold} 金币。</div>
        <div class="kr-subcard-cta"><span>吹号整备</span></div>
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
    panel.className = 'run-card phase-panel kr-scroll-panel kr-shop-panel';

    panel.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <div class="phase-header shop-header">
        <div class="phase-header-left">
          <div class="phase-icon is-emblem-img">${renderNodeTypeIconHtml('shop', 44)}</div>
          <div>
            <h2>哥布林商队</h2>
          </div>
        </div>
        <div class="shop-gold-pill"><span>可用军费：</span>${renderUiIconHtml('gold', 18)}<strong>${run.gold}</strong></div>
      </div>
    `;

    if (feedbackMsg) {
      const msgBanner = document.createElement('div');
      msgBanner.className = 'shop-feedback';
      msgBanner.innerHTML = `${renderUiIconHtml('arcane', 15)}<span>${escapeHtml(feedbackMsg)}</span>`;
      panel.appendChild(msgBanner);
    }

    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const item of shop.items) {
      const cannotAfford = !item.disabled && !item.sold && run.gold < item.price;
      const isDisabled = Boolean(item.sold || item.disabled || cannotAfford);
      const rarityClass = item.relicRarity ? ` rarity-${item.relicRarity}` : '';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `shop-item-card kr-shop-plaque${rarityClass}${item.sold ? ' is-sold' : ''}${item.disabled ? ' is-locked' : ''}${cannotAfford ? ' is-unaffordable' : ''}`;
      card.disabled = isDisabled;
      card.dataset.shopItemId = item.id;
      card.dataset.shopKind = item.kind;

      let priceLabel = `<span class="inline-icon-label">${renderUiIconHtml('gold', 14)}<span>${item.price}</span></span>`;
      if (item.sold) {
        priceLabel = '已售出';
      } else if (item.disabled) {
        priceLabel = escapeHtml(item.disabledReason ?? '不可购买');
      } else if (cannotAfford) {
        priceLabel = `<span class="inline-icon-label">${renderUiIconHtml('gold', 14)}<span>${item.price} 不足</span></span>`;
      }

      const iconHtml =
        item.kind === 'relic' && item.relicId
          ? renderRelicSvg(item.relicId, 48)
          : item.kind === 'spell_upgrade' && item.spellId
            ? `<span class="shop-item-icon is-spell-img">${renderSpellIconHtml(item.spellId, 48)}</span>`
            : `<span class="shop-item-icon is-spell-img">${renderUiIconHtml(item.icon, 46)}</span>`;

      const liveShopRelic = item.kind === 'relic' && item.relicId ? getRelicDef(item.relicId) : null;
      const liveShopSpell =
        item.kind === 'spell_upgrade' && item.spellId && item.targetLevel
          ? getSpellSpec(item.spellId, item.targetLevel)
          : null;
      const shopTitle = liveShopRelic
        ? liveShopRelic.name
        : item.title.replace(/（[^）]*）|\([^)]*\)/g, '').trim();
      const shopSubtitle = liveShopRelic
        ? liveShopRelic.desc
        : liveShopSpell
          ? liveShopSpell.upgradeDiff
          : item.subtitle.replace(/（[^）]*）|\([^)]*\)/g, '').trim();

      card.innerHTML = `
        <div class="shop-item-medallion${rarityClass}">
          ${iconHtml}
        </div>
        <div class="shop-item-body">
          <div class="shop-item-top">
            <div class="shop-item-title">${escapeHtml(shopTitle)}</div>
            <span class="shop-price-tag${cannotAfford ? ' is-short' : ''}${item.sold ? ' is-sold-tag' : ''}">${priceLabel}</span>
          </div>
          <div class="shop-item-sub">${escapeHtml(shopSubtitle)}</div>
        </div>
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
    rerollBtn.type = 'button';
    rerollBtn.className = `secondary-btn shop-reroll-btn kr-oak-action-secondary btn-with-icon${!canReroll ? ' is-disabled' : ''}`;
    rerollBtn.id = 'btn-shop-reroll';
    rerollBtn.disabled = !canReroll;
    rerollBtn.innerHTML = `${renderUiIconHtml('dice', 18)}<span>刷新货架</span>${renderUiIconHtml('gold', 15)}<span>${shop.rerollCost}</span>`;
    if (canReroll) {
      rerollBtn.addEventListener('click', () => {
        this.callbacks.onRerollShop();
      });
    }
    actions.appendChild(rerollBtn);

    const leaveBtn = document.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'primary-btn shop-leave-btn kr-oak-action-primary btn-with-icon';
    leaveBtn.id = 'btn-shop-leave';
    leaveBtn.innerHTML = `${renderUiIconHtml('leave', 18)}<span>离开商队，继续前进</span>`;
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
    panel.className = 'run-card phase-panel event-panel kr-scroll-panel kr-event-panel';

    panel.innerHTML = `
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <div class="phase-header">
        <div class="phase-icon is-emblem-img">${renderUiIconHtml(ev.icon, 44)}</div>
        <div>
          <h2>${escapeHtml(ev.title)}</h2>
        </div>
      </div>
      <div class="event-desc kr-event-chronicle">
        <div class="event-desc-medallion">${renderUiIconHtml(ev.icon, 50)}</div>
        <div class="event-desc-text">${escapeHtml(ev.description)}</div>
      </div>
    `;

    if (!ev.resolvedText) {
      const choicesWrap = document.createElement('div');
      choicesWrap.className = 'event-choices';

      const liveEventDef = ADVENTURE_EVENTS.find((e) => e.id === ev.eventId);
      ev.choices.forEach((ch, idx) => {
        const liveChoice = liveEventDef?.choices.find((c) => c.id === ch.id);
        const choiceDesc = liveChoice ? liveChoice.desc : ch.desc.replace(/（[^）]*）|\([^)]*\)/g, '').trim();
        const choiceLockReason = ch.disabledReason
          ? ch.disabledReason.replace(/（[^）]*）|\([^)]*\)/g, '').trim()
          : '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `event-choice-btn kr-event-choice-plaque${ch.disabled ? ' is-disabled' : ''}`;
        btn.disabled = Boolean(ch.disabled);
        btn.dataset.choiceId = ch.id;
        btn.innerHTML = `
          <span class="event-choice-seal" aria-hidden="true">${idx + 1}</span>
          <div class="event-choice-body">
            <div class="event-choice-head">
              <strong>${ch.label}</strong>
              ${ch.disabled && choiceLockReason ? `<span class="event-lock-tag">${choiceLockReason}</span>` : ''}
            </div>
            <div class="event-choice-desc">${choiceDesc}</div>
          </div>
          <span class="event-choice-arrow" aria-hidden="true">›</span>
        `;
        if (!ch.disabled) {
          btn.addEventListener('click', () => {
            this.callbacks.onSelectEventChoice(ch.id);
          });
        }
        choicesWrap.appendChild(btn);
      });
      panel.appendChild(choicesWrap);
    } else {
      const outcomeBox = document.createElement('div');
      outcomeBox.className = 'event-outcome kr-event-outcome-plaque';
      outcomeBox.textContent = ev.resolvedText;
      panel.appendChild(outcomeBox);

      const continueRow = document.createElement('div');
      continueRow.className = 'event-actions';
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'primary-btn kr-oak-action-primary btn-with-icon';
      nextBtn.id = 'btn-event-continue';
      nextBtn.innerHTML = `${renderUiIconHtml('play', 16)}<span>继续前进</span>`;
      nextBtn.addEventListener('click', () => {
        this.callbacks.onFinishEvent();
      });
      continueRow.appendChild(nextBtn);
      panel.appendChild(continueRow);
    }

    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }

  private renderSummaryView(
    run: RunState,
    meta: MetaSaveState | null = this.latestMeta,
    prevBestFloor?: number
  ): void {
    const isVictory = run.outcome === 'victory';
    const diffName = DIFFICULTIES[run.difficulty].name;
    const faction: FactionId = run.faction ?? 'human';
    const facDef = getFactionDef(faction);
    const displayDepth = computeDisplayDepth(run);
    const stoppedFloor = isVictory ? 36 : computeExpeditionFloor(run.act, displayDepth);
    const factionBestFloor = Math.max(
      stoppedFloor,
      meta?.factionFurthestFloor?.[faction] ?? stoppedFloor
    );
    const isNewRecord = prevBestFloor !== undefined ? stoppedFloor > prevBestFloor : false;
    const currPct = Math.max(2, Math.min(100, (stoppedFloor / 36) * 100));
    const bestPct = Math.max(2, Math.min(100, (factionBestFloor / 36) * 100));
    const stoppedLabel = isVictory
      ? '通关 · 36/36 层'
      : `第 ${run.act} 幕 ${displayDepth}F · ${stoppedFloor}/36 层`;

    const scroll = document.createElement('div');
    scroll.className = 'run-center-scroll';

    const panel = document.createElement('div');
    panel.className = `run-card summary-card kr-scroll-panel kr-summary-panel ${isVictory ? 'is-victory' : 'is-defeat'}`;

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
      <div class="kr-scroll-wax-seal" aria-hidden="true"></div>
      <div class="summary-icon">${renderUiIconHtml(isVictory ? 'trophy' : 'skull', 52)}</div>
      <h2>${isVictory ? '三幕凯旋 · 征服微境！' : '远征折戟'}</h2>
      <p class="summary-subtitle">
        ${
          isVictory
            ? `率领【<span class="inline-emblem-label">${renderFactionIconHtml(facDef.id, 20)}<span>${facDef.name}</span></span>】连克 ${EXPEDITION_MAX_ACTS} 幕 ${EXPEDITION_MAX_ACTS * EXPEDITION_MAX_DEPTH} 层，斩落【${run.bossPreview.name}】 · ${diffName}AI`
            : `【<span class="inline-emblem-label">${renderFactionIconHtml(facDef.id, 20)}<span>${facDef.name}</span></span>】止步于第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}/${EXPEDITION_MAX_DEPTH}F · ${diffName}AI`
        }
      </p>
      <div class="summary-36-progress">
        <div class="summary-36-header">
          <span class="inline-icon-label">${renderUiIconHtml('banner', 14)}<span>本次止步位置：<strong>${stoppedLabel}</strong></span></span>
          <span class="inline-icon-label">${renderUiIconHtml('crown', 14)}<span>该派系历史最远记录：<strong>${factionBestFloor}/36 层</strong>${isNewRecord ? '<span class="summary-new-record">新纪录</span>' : ''}</span></span>
        </div>
        <div class="summary-36-track" aria-label="36层远征总进度">
          <div class="summary-36-best-fill" style="width:${bestPct.toFixed(1)}%"></div>
          <div class="summary-36-curr-fill" style="width:${currPct.toFixed(1)}%"></div>
          <span class="summary-36-marker is-best" style="left:${bestPct.toFixed(1)}%" title="历史最远：${factionBestFloor}/36 层"></span>
          <span class="summary-36-marker is-curr" style="left:${currPct.toFixed(1)}%" title="本次止步：${stoppedFloor}/36 层"></span>
        </div>
        <div class="summary-36-act-ticks">
          <span>1F 启程</span>
          <span>12F 第一幕</span>
          <span>24F 第二幕</span>
          <span>36F 第三幕</span>
        </div>
      </div>
      <div class="summary-stats-grid">
        <div class="result-stat-box"><span>远征进度</span><strong>第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${run.depth}/${EXPEDITION_MAX_DEPTH}F</strong></div>
        <div class="result-stat-box"><span>胜场 · 精英 / Boss</span><strong>${run.stats.battlesWon} · ${run.stats.elitesWon}/${run.stats.bossesWon}</strong></div>
        <div class="result-stat-box"><span>圣物收集 / 金币</span><strong class="inline-icon-label">${renderUiIconHtml('relic_pouch', 15)}<span>${run.relics.length}</span><span>/</span>${renderUiIconHtml('gold', 15)}<span>${run.stats.totalGoldEarned}</span></strong></div>
        <div class="result-stat-box"><span>战败重打次数</span><strong>${run.stats.retriesUsed} 次</strong></div>
        <div class="result-stat-box"><span class="inline-icon-label">${renderUiIconHtml('battle', 14)}<span>半路拦截击杀</span></span><strong>${run.stats.totalRoadKills}</strong></div>
        <div class="result-stat-box"><span class="inline-icon-label">${renderUiIconHtml('banner', 14)}<span>占领 / 总耗时</span></span><strong>${run.stats.totalNodesCaptured} / ${formatDuration(run.stats.totalElapsed)}</strong></div>
      </div>
      <div class="summary-spells">
        <span>最终双法术：</span>
        ${spellsHtml}
      </div>
      ${relicsHtml}
    `;

    const actions = document.createElement('div');
    actions.className = 'summary-actions';

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'primary-btn kr-oak-action-primary btn-with-icon';
    replayBtn.id = 'btn-summary-replay';
    replayBtn.innerHTML = `${renderUiIconHtml('battle', 18)}<span>同派系再来一局</span>`;
    replayBtn.addEventListener('click', () => {
      this.callbacks.onReplaySameFaction?.(run.difficulty, faction);
    });
    actions.appendChild(replayBtn);

    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'secondary-btn kr-oak-action-secondary btn-with-icon';
    homeBtn.id = 'btn-summary-home';
    homeBtn.innerHTML = `${renderUiIconHtml('home', 18)}<span>返回主界</span>`;
    homeBtn.addEventListener('click', () => {
      this.callbacks.onFinishSummary();
    });
    actions.appendChild(homeBtn);

    panel.appendChild(actions);
    scroll.appendChild(panel);
    this.container.appendChild(scroll);
  }
}
