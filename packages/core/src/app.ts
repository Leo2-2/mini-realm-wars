import { getEliteAffixDef, renderEliteAffixIconHtml } from './affixes';
import { AiCommander } from './ai';
import { sound } from './audio';
import { DIFFICULTIES, FIXED_DT, NODE_CONFIG } from './constants';
import type { GameAppHandle, GameAppPlatformConfig } from './contracts';
import { GameEngine } from './engine';
import {
  buildBattleConfig,
  buyShopItem,
  claimReward,
  clearSaveSlot,
  completeBattleVictory,
  enterNode,
  finishEvent,
  getActiveSaveSlot,
  handleBattleDefeat,
  leaveShop,
  loadActiveRun,
  loadAllSaveSlots,
  loadDifficultyPref,
  loadSaveSlot,
  pickStarterSpell,
  rerollShop,
  resolveCamp,
  resolveEvent,
  saveDifficultyPref,
  SaveSlotIndex,
  setActiveSaveSlot,
  startNewRun,
} from './expedition';
import { getFactionDef, getTeamVisualForFaction, renderFactionIconHtml } from './factions';
import { GateTransitionController } from './gateTransition';
import { InputController } from './input';
import { MAPS } from './maps';
import {
  computeExpeditionFloor,
  isFactionUnlocked,
  loadMetaSave,
  MetaSaveState,
  recordBattleVictoryMeta,
  recordDiscoveries,
  recordRunCompletionMeta,
} from './meta';
import { getRelicDef, RELIC_RARITY_META, renderRelicSvg } from './relics';
import { GameRenderer } from './renderer';
import { EXPEDITION_MAX_ACTS, EXPEDITION_MAX_DEPTH } from './runData';
import { BattleConfig, ExpeditionNode, RunState } from './runTypes';
import { RunUIController, TitleScreenView } from './runUI';
import { getSpellDef, renderSpellIconHtml, SIGNATURE_SPELL_BY_FACTION } from './spells';
import {
  BattlePeakProgress,
  DifficultyId,
  EliteAffixId,
  FactionId,
  NodeState,
  RelicId,
} from './types';
import { inferToastIconFromText, renderUiIconHtml } from './uiIcons';

export class StageRetryBestTracker {
  private state: { stageKey: string; bestRatio: number; attemptCount: number } | null = null;

  public recordAttempt(
    stageKey: string,
    peak: BattlePeakProgress
  ): {
    currentRatio: number;
    bestRatio: number;
    prevBestRatio: number;
    attemptCount: number;
    isNewBest: boolean;
  } {
    const raw = Number.isFinite(peak.progressRatio) ? peak.progressRatio : 0;
    const currentRatio = Math.max(0, Math.min(1, raw));

    if (!this.state || this.state.stageKey !== stageKey) {
      this.state = {
        stageKey,
        bestRatio: currentRatio,
        attemptCount: 1,
      };
      return {
        currentRatio,
        bestRatio: currentRatio,
        prevBestRatio: 0,
        attemptCount: 1,
        isNewBest: false,
      };
    }

    const prevBestRatio = this.state.bestRatio;
    const attemptCount = this.state.attemptCount + 1;
    const isNewBest = currentRatio > prevBestRatio;
    const bestRatio = Math.max(prevBestRatio, currentRatio);
    this.state = {
      stageKey,
      bestRatio,
      attemptCount,
    };

    return {
      currentRatio,
      bestRatio,
      prevBestRatio,
      attemptCount,
      isNewBest,
    };
  }

  public clear(): void {
    this.state = null;
  }

  public getState(): { stageKey: string; bestRatio: number; attemptCount: number } | null {
    return this.state ? { ...this.state } : null;
  }
}

export class BattlePreloadGuard {
  private loadToken = 0;
  private preloading = false;

  public get isPreloading(): boolean {
    return this.preloading;
  }

  public begin(): number {
    this.preloading = true;
    return ++this.loadToken;
  }

  public cancel(): void {
    this.loadToken++;
    this.preloading = false;
  }

  public isCurrent(token: number): boolean {
    return token === this.loadToken;
  }

  public finish(token: number): boolean {
    if (token !== this.loadToken) return false;
    this.preloading = false;
    return true;
  }
}

function injectBaseUrlCssVars(): void {
  if (typeof document === 'undefined') return;
  const rawBase = import.meta.env?.BASE_URL ?? './';
  const baseUrl = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const baseHref =
    (typeof document !== 'undefined' && document.baseURI) ||
    (typeof window !== 'undefined' ? window.location.href : '');
  const resolveSpriteUrl = (relPath: string): string => {
    const raw = `${baseUrl}${relPath}`;
    if (!baseHref) return raw;
    try {
      return new URL(raw, baseHref).href;
    } catch {
      return raw;
    }
  };
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--kr-bg-title', `url("${resolveSpriteUrl('sprites/ui/title_backdrop.webp')}")`);
  rootStyle.setProperty('--kr-bg-starter', `url("${resolveSpriteUrl('sprites/ui/starter_backdrop.webp')}")`);
  rootStyle.setProperty('--kr-bg-map-1', `url("${resolveSpriteUrl('sprites/ui/map_act1.webp')}")`);
  rootStyle.setProperty('--kr-bg-map-2', `url("${resolveSpriteUrl('sprites/ui/map_act2.webp')}")`);
  rootStyle.setProperty('--kr-bg-map-3', `url("${resolveSpriteUrl('sprites/ui/map_act3.webp')}")`);
  rootStyle.setProperty('--kr-ui-btn-primary', `url("${resolveSpriteUrl('sprites/ui/ui_title_btn_primary.webp')}")`);
  rootStyle.setProperty('--kr-ui-btn-secondary', `url("${resolveSpriteUrl('sprites/ui/ui_title_btn_secondary.webp')}")`);
  rootStyle.setProperty('--kr-ui-bookmark', `url("${resolveSpriteUrl('sprites/ui/ui_title_bookmark.webp')}")`);
  rootStyle.setProperty('--kr-ui-round-btn', `url("${resolveSpriteUrl('sprites/ui/ui_hud_round_btn.webp')}")`);
  rootStyle.setProperty('--kr-ui-troop-crest', `url("${resolveSpriteUrl('sprites/ui/ui_hud_troop_crest.webp')}")`);
  rootStyle.setProperty('--kr-ui-spell-scroll', `url("${resolveSpriteUrl('sprites/ui/ui_hud_spell_scroll.webp')}")`);
  rootStyle.setProperty('--kr-bg-wartable', `url("${resolveSpriteUrl('sprites/ui/ui_wartable_backdrop.webp')}")`);
  rootStyle.setProperty('--kr-ui-scroll-roller', `url("${resolveSpriteUrl('sprites/ui/ui_scroll_roller.webp')}")`);
  rootStyle.setProperty('--kr-ui-wax-crest', `url("${resolveSpriteUrl('sprites/ui/ui_wax_crest.webp')}")`);
  rootStyle.setProperty('--kr-ui-reward-gold', `url("${resolveSpriteUrl('sprites/ui/ui_reward_card_gold.webp')}")`);
  rootStyle.setProperty('--kr-ui-reward-purple', `url("${resolveSpriteUrl('sprites/ui/ui_reward_card_purple.webp')}")`);
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function createGameApp(platformConfig: GameAppPlatformConfig): GameAppHandle {
  injectBaseUrlCssVars();
  const platformCleanup = platformConfig.initPlatform?.();

  // DOM refs
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const mapLabelEl = document.getElementById('map-label') as HTMLElement;
  const hudDepthEl = document.getElementById('hud-depth') as HTMLElement;
  const hudHeartsEl = document.getElementById('hud-hearts') as HTMLElement;
  const hudHeartsValEl = document.getElementById('hud-hearts-val') as HTMLElement | null;
  const hudGoldEl = document.getElementById('hud-gold') as HTMLElement;
  const hudGoldValEl = document.getElementById('hud-gold-val') as HTMLElement | null;

  const statPlayerEl = document.getElementById('stat-player') as HTMLElement;
  const statEnemyEl = document.getElementById('stat-enemy') as HTMLElement;
  const statEnemy2Wrap = document.getElementById('stat-enemy2-wrap') as HTMLElement;
  const statEnemy2El = document.getElementById('stat-enemy2') as HTMLElement;
  const troopBarPlayerEl = document.getElementById('troop-bar-player') as HTMLElement | null;
  const troopBarEnemyEl = document.getElementById('troop-bar-enemy') as HTMLElement | null;
  const btnHintToggle = document.getElementById('btn-hint-toggle') as HTMLButtonElement | null;
  const hintStripEl = document.getElementById('hint-strip') as HTMLElement | null;
  const statTimerEl = document.getElementById('stat-timer') as HTMLElement;
  const hastePillEl = document.getElementById('haste-pill') as HTMLElement;
  const statHasteEl = document.getElementById('stat-haste') as HTMLElement;
  const altarPillEl = document.getElementById('altar-pill') as HTMLElement;
  const statAltarEl = document.getElementById('stat-altar') as HTMLElement;
  const enemyBoostPillEl = document.getElementById('enemy-boost-pill') as HTMLElement;
  const statEnemyBoostEl = document.getElementById('stat-enemy-boost') as HTMLElement;
  const affixBarEl = document.getElementById('affix-bar') as HTMLElement;
  const battleRelicsBarEl = document.getElementById('battle-relics-bar') as HTMLElement;
  const bossHudBannerEl = document.getElementById('boss-hud-banner') as HTMLElement;

  const btnSpeed = document.getElementById('btn-speed') as HTMLButtonElement;
  const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;
  const btnResumeInline = document.getElementById('btn-resume-inline') as HTMLButtonElement;
  const pauseBanner = document.getElementById('pause-banner') as HTMLElement;
  const nodeInspector = document.getElementById('node-inspector') as HTMLElement;
  const toastEl = document.getElementById('toast') as HTMLElement;
  const spellsDock = document.getElementById('spells-dock') as HTMLElement;

  const runShell = document.getElementById('run-shell') as HTMLElement;

  const battlePauseModal = document.getElementById('battle-pause-modal') as HTMLElement;
  const pauseModalMetaEl = document.getElementById('pause-modal-meta') as HTMLElement;
  const btnPauseResume = document.getElementById('btn-pause-resume') as HTMLButtonElement;
  const btnPauseSurrender = document.getElementById('btn-pause-surrender') as HTMLButtonElement;
  const btnPauseTitle = document.getElementById('btn-pause-title') as HTMLButtonElement;

  const resultModal = document.getElementById('result-modal') as HTMLElement;
  const resultIconEl = document.getElementById('result-icon') as HTMLElement;
  const resultTitleEl = document.getElementById('result-title') as HTMLElement;
  const resultSubtitleEl = document.getElementById('result-subtitle') as HTMLElement;
  const resultHeartsBadgeEl = document.getElementById('result-hearts-badge') as HTMLElement;
  const resultStatsEl = document.getElementById('result-stats') as HTMLElement;
  const resultSoCloseEl = document.getElementById('result-so-close') as HTMLElement | null;
  const stageWrapEl = document.getElementById('stage-wrap') as HTMLElement | null;
  const btnResultMenu = document.getElementById('btn-result-menu') as HTMLButtonElement;
  const btnResultRetry = document.getElementById('btn-result-retry') as HTMLButtonElement;

  type ActiveView = 'title' | 'run' | 'battle';

  let metaSave: MetaSaveState = loadMetaSave();
  let saveSlots: [RunState | null, RunState | null, RunState | null] = loadAllSaveSlots();
  let activeRun: RunState | null = loadActiveRun();
  let selectedDifficulty: DifficultyId = loadDifficultyPref();
  let selectedFaction: FactionId =
    activeRun?.faction && isFactionUnlocked(metaSave, activeRun.faction)
      ? activeRun.faction
      : 'human';
  let activeView: ActiveView = 'title';
  let resultShown = false;
  let toastTimer = 0;
  let instantRetryFlashTimer: number | null = null;
  let disposed = false;

  const preloadGuard = new BattlePreloadGuard();
  const stageRetryBest = new StageRetryBestTracker();
  const appRoot = document.getElementById('app') ?? document.body;
  const gate = new GateTransitionController(appRoot);
  const engine = new GameEngine(MAPS[0]);
  let aiCommanders: AiCommander[] = [];
  const renderer = new GameRenderer(canvas, platformConfig.viewport);

  function showToast(msg: string, iconKey?: string): void {
    const resolvedIcon = iconKey ?? inferToastIconFromText(msg);
    toastEl.innerHTML = '';
    if (resolvedIcon) {
      toastEl.insertAdjacentHTML('beforeend', renderUiIconHtml(resolvedIcon, 16, '', 'toast-icon'));
    }
    const textSpan = document.createElement('span');
    textSpan.textContent = msg;
    toastEl.appendChild(textSpan);
    toastEl.classList.remove('hidden');
    toastTimer = 2.8;
  }

  function renderBattleAffixBar(affixIds: readonly EliteAffixId[]): void {
    affixBarEl.innerHTML = '';
    if (affixIds.length === 0) {
      affixBarEl.classList.add('hidden');
      return;
    }
    affixBarEl.classList.remove('hidden');
    for (const afId of affixIds) {
      const def = getEliteAffixDef(afId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'battle-affix-pill';
      btn.style.borderColor = def.color;
      btn.title = `精英词条【${def.name}】：${def.desc}`;
      btn.innerHTML = `${renderEliteAffixIconHtml(afId, 18)}<span>${def.name}</span>`;
      btn.addEventListener('click', () => {
        showToast(`精英词条【${def.name}】：${def.desc}`, def.icon);
      });
      affixBarEl.appendChild(btn);
    }
  }

  function syncBossHudBanner(): void {
    if (!engine.bossId) {
      bossHudBannerEl.classList.add('hidden');
      return;
    }
    const bossCore = engine.getBossCoreNode();
    if (!bossCore) {
      bossHudBannerEl.classList.add('hidden');
      return;
    }
    bossHudBannerEl.classList.remove('hidden');

    if (engine.bossId === 'frost_queen') {
      if (bossCore.team === 'player') {
        bossHudBannerEl.className = 'boss-hud-banner is-broken';
        bossHudBannerEl.innerHTML = `
          <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_frost', 16)}<span>永冬要塞已攻破</span></span>
          <span class="boss-hud-sep">·</span>
          <span>暴风雪已消散，清剿残敌即可进入第二幕！</span>
        `;
        return;
      }
      const warning = engine.pendingSpells.find((p) => p.spellId === 'boss_blizzard');
      const frozenCount = engine.frozenRoads.length;
      const statusText = warning
        ? `${renderUiIconHtml('frost', 15)}<span>暴风雪降临 ${warning.delay.toFixed(1)}s!</span>`
        : frozenCount > 0
          ? `${renderUiIconHtml('frost', 15)}<span>${frozenCount} 条道路冰封 · ${Math.ceil(engine.frozenRoads[0].remaining)}s</span>`
          : `${renderUiIconHtml('frost', 15)}<span>下次暴风雪 ${Math.max(1, Math.ceil(engine.bossBlizzardTimer))}s</span>`;
      bossHudBannerEl.className = `boss-hud-banner is-frost${warning ? ' is-warning' : ''}`;
      bossHudBannerEl.innerHTML = `
        <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_frost', 16)}<span>霜语女王 · 永冬要塞</span></span>
        <span class="boss-hud-sep">|</span>
        <span>绕后近道与疾风可破冰</span>
        <span class="boss-hud-sep">|</span>
        <span class="boss-hud-meteor inline-icon-label">${statusText}</span>
      `;
      return;
    }

    if (engine.bossId === 'void_lord') {
      if (bossCore.team === 'player') {
        bossHudBannerEl.className = 'boss-hud-banner is-broken';
        bossHudBannerEl.innerHTML = `
          <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_void', 16)}<span>裂隙王座已攻破</span></span>
          <span class="boss-hud-sep">·</span>
          <span>虚空裂隙永久关闭，清剿残敌即可进入第三幕！</span>
        `;
        return;
      }
      const anchors = engine.nodes.filter((n) => n.isBossAnchor);
      const held = anchors.filter((n) => n.team === 'player').length;
      const activeRift = engine.voidRifts[0];
      const riftText = activeRift
        ? `${renderUiIconHtml('void', 15)}<span>裂隙充能 ${activeRift.chargeRemaining.toFixed(1)}s (${activeRift.spawnCount}兵)!</span>`
        : held >= 2
          ? `${renderUiIconHtml('lightning', 15)}<span>双锚点压制 · ${Math.max(1, Math.ceil(engine.bossRiftTimer))}s后反噬</span>`
          : `${renderUiIconHtml('void', 15)}<span>下次裂隙 ${Math.max(1, Math.ceil(engine.bossRiftTimer))}s</span>`;
      bossHudBannerEl.className = `boss-hud-banner is-void${activeRift ? ' is-warning' : ''}`;
      bossHudBannerEl.innerHTML = `
        <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_void', 16)}<span>虚空领主 · 裂隙王座</span></span>
        <span class="boss-hud-sep">|</span>
        <span>虚空锚点 <strong>${held}/${anchors.length}</strong>${held >= 2 ? ' (共鸣反噬)' : held === 1 ? ' (涌兵减半)' : ''}</span>
        <span class="boss-hud-sep">|</span>
        <span class="boss-hud-meteor inline-icon-label">${riftText}</span>
      `;
      return;
    }

    if (bossCore.team === 'player') {
      bossHudBannerEl.className = 'boss-hud-banner is-broken';
      bossHudBannerEl.innerHTML = `
        <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_obsidian', 16)}<span>熔岩魔堡已攻破</span></span>
        <span class="boss-hud-sep">·</span>
        <span>黑曜暴君陨石已终止，清剿残敌即可通关！</span>
      `;
      return;
    }

    const layers = bossCore.bossShieldLayers ?? 0;
    const maxLayers = bossCore.bossMaxShieldLayers ?? 3;
    const drPct = Math.round(Math.min(0.75, layers * 0.25) * 100);
    const shieldIcons = layers > 0 ? renderUiIconHtml('shield', 14).repeat(layers) : '<span>已粉碎</span>';
    const activeMeteor = engine.pendingSpells.find((p) => p.spellId === 'boss_meteor');
    const meteorText = activeMeteor
      ? `${renderUiIconHtml('meteor', 15)}<span>陨石坠落 ${activeMeteor.delay.toFixed(1)}s!</span>`
      : `${renderUiIconHtml('meteor', 15)}<span>下次陨石 ${Math.max(1, Math.ceil(engine.bossMeteorTimer))}s</span>`;

    bossHudBannerEl.className = `boss-hud-banner${layers === 0 ? ' is-vulnerable' : ''}${activeMeteor ? ' is-warning' : ''}`;
    bossHudBannerEl.innerHTML = `
      <span class="boss-hud-title inline-icon-label">${renderUiIconHtml('boss_obsidian', 16)}<span>黑曜暴君 · 熔岩魔堡</span></span>
      <span class="boss-hud-sep">|</span>
      <span class="inline-icon-label"><span>黑曜护盾</span><strong class="inline-icon-label">${shieldIcons}</strong><span>${layers > 0 ? `(${layers}/${maxLayers} · 减伤${drPct}%)` : '(脆弱)'}</span></span>
      <span class="boss-hud-sep">|</span>
      <span class="boss-hud-meteor inline-icon-label">${meteorText}</span>
    `;
  }

  function renderBattleRelicsBar(relicIds: readonly RelicId[]): void {
    battleRelicsBarEl.innerHTML = '';
    if (relicIds.length === 0) {
      battleRelicsBarEl.classList.add('hidden');
      return;
    }
    battleRelicsBarEl.classList.remove('hidden');
    for (const rId of relicIds) {
      const def = getRelicDef(rId);
      const rMeta = RELIC_RARITY_META[def.rarity];
      const btn = document.createElement('button');
      btn.className = `battle-relic-badge rarity-${def.rarity}`;
      btn.title = `[${rMeta.label}] ${def.name}：${def.desc}`;
      btn.innerHTML = renderRelicSvg(rId, 26);
      btn.addEventListener('click', () => {
        showToast(`[${rMeta.label}] ${def.name}：${def.desc}`, `sprites/relics/${rId}.webp`);
      });
      battleRelicsBarEl.appendChild(btn);
    }
  }

  function renderInspector(node: NodeState | null): void {
    if (!node) {
      nodeInspector.classList.add('hidden');
      return;
    }
    const cfg = NODE_CONFIG[node.type];
    const tc = getTeamVisualForFaction(node.team, engine.playerFaction, engine.enemyFactions);
    const u = engine.getUnitStats(node.team);
    const actualHp = Math.round(engine.getUnitMaxHp(node.team));
    const actualAtk = Number(engine.getUnitAttack(node.team).toFixed(1));
    const prod = cfg.prodRates[node.level - 1] * engine.getTeamProdMult(node.team);
    const cap = engine.getNodeCap(node);
    const def = engine.getNodeDefenseMult(node);
    const upCost = engine.getUpgradeCost(node);
    const buffText =
      node.type === 'altar' && node.altarBuff
        ? node.altarBuff === 'attack'
          ? '全军攻击 +25%'
          : node.altarBuff === 'speed'
            ? '全军移速 +30% · 攻速 +15%'
            : '全图产兵 +35%'
        : '';
    const altarIcon =
      node.altarBuff === 'speed'
        ? 'altar_speed'
        : node.altarBuff === 'production'
          ? 'altar_production'
          : 'altar_attack';
    const towerNote =
      node.type === 'tower'
        ? `射程 ${Math.round(engine.getTowerRange(node))} · 射速 ${(cfg.towerFireRate![node.level - 1] * (node.team === 'player' ? engine.getPlayerFactionDef().towerFireRateMult : 1)).toFixed(2)}/秒 · 单箭 ${cfg.towerDamage![node.level - 1]} 伤`
        : '';

    const bossCoreTitle =
      engine.bossId === 'frost_queen'
        ? `${renderUiIconHtml('boss_frost', 16)}<span>永冬要塞 Lv.3</span>`
        : engine.bossId === 'void_lord'
          ? `${renderUiIconHtml('boss_void', 16)}<span>裂隙王座 Lv.3</span>`
          : `${renderUiIconHtml('boss_obsidian', 16)}<span>熔岩魔堡 Lv.4</span>`;
    const bossCoreDesc =
      engine.bossId === 'frost_queen'
        ? '每 20 秒释放暴风雪冻结主干道 6 秒，冰雪军团免疫减速。'
        : engine.bossId === 'void_lord'
          ? '虚空领主核心王座：每 18 秒开启虚空裂隙涌出突袭兵；占领南北双锚点可关闭并反噬重创王座！'
          : '黑曜暴君核心魔堡：产兵极快且附带 3 层黑曜护盾，每 22 秒向驻军最多据点点名延迟陨石。';
    const bossCoreProdBase =
      engine.bossId === 'frost_queen' ? 1.45 : engine.bossId === 'void_lord' ? 1.6 : 1.85;
    const bossCoreNote =
      node.isBossCore && node.team !== 'player' && engine.bossId === 'obsidian_tyrant'
        ? `Lv.4 熔岩魔堡 · 黑曜护盾 ${node.bossShieldLayers ?? 0}/${node.bossMaxShieldLayers ?? 3} 层，减伤 ${Math.round((node.bossShieldLayers ?? 0) * 25)}%`
        : '';
    const bossSealNote = node.isBossSealAltar
      ? node.bossSealClaimed
        ? '符文削盾祭坛 · 同占双坛粉碎全部护盾'
        : '符文削盾祭坛：首次占领击碎 1 层护盾，双坛同占粉碎全部护盾'
      : node.isBossAnchor
        ? '虚空锚点：单占 1 座使裂隙涌兵减半，同时占领南北双锚点将关闭裂隙并反噬重创裂隙王座！'
        : '';

    nodeInspector.innerHTML = `
      <div class="insp-title">
        <span class="inline-icon-label">${node.isBossCore ? bossCoreTitle : `${cfg.label}${node.type !== 'altar' ? ` Lv.${node.level}` : ''}`}</span>
        <span class="inline-icon-label" style="color:${tc.primary};font-size:12px;"><span class="dot" style="background:${tc.primary}"></span><span>${tc.name}</span></span>
      </div>
      <div>${node.isBossCore ? bossCoreDesc : cfg.shortDesc}</div>
      <div class="insp-grid">
        <div class="insp-item">驻军：<strong>${engine.getNodeDisplayTroops(node)} / ${cap}</strong></div>
        <div class="insp-item">产兵：<strong>${node.isBossCore && node.team !== 'player' ? `${(bossCoreProdBase * engine.getTeamProdMult(node.team)).toFixed(1)}/秒` : cfg.prodRates[node.level - 1] > 0 ? `${prod.toFixed(1)}/秒` : '不产兵'}</strong></div>
        <div class="insp-item">防御倍率：<strong>${def.toFixed(2)}x</strong></div>
        <div class="insp-item">升级消耗：<strong>${upCost > 0 ? `${upCost} 兵` : '已满级'}</strong></div>
      </div>
      <div class="insp-note inline-icon-label">${renderUiIconHtml('battle', 14)}<span>兵种【${u.label}】：血量 ${actualHp} · 攻击 ${actualAtk} · 攻速 ${u.attackSpeed}/秒</span></div>
      ${bossCoreNote ? `<div class="insp-note inline-icon-label">${renderUiIconHtml('boss_obsidian', 14)}<strong>${bossCoreNote}</strong></div>` : ''}
      ${bossSealNote ? `<div class="insp-note inline-icon-label">${renderUiIconHtml(node.isBossAnchor ? 'void' : 'lightning', 14)}<strong>${bossSealNote}</strong></div>` : ''}
      ${towerNote ? `<div class="insp-note inline-icon-label">${renderUiIconHtml('tower', 14)}<span>箭塔火力：<strong>${towerNote}</strong></span></div>` : ''}
      ${node.type === 'fortress' && !node.isBossCore ? `<div class="insp-note inline-icon-label">${renderUiIconHtml('fortress', 14)}<span>城墙反击：<strong>守军反击伤害 +30%</strong></span></div>` : ''}
      ${buffText ? `<div class="insp-note inline-icon-label">${renderUiIconHtml(altarIcon, 14)}<span>祭坛光环：<strong>${buffText}</strong></span></div>` : ''}
      ${node.type === 'spire' ? `<div class="insp-note inline-icon-label">${renderUiIconHtml('arcane', 14)}<span>魔导增幅：<strong>CD急速 +${Math.round(cfg.spireHaste![node.level - 1] * (node.team === 'player' ? engine.relics.spireHasteMult : 1) * 100)}% · 法强 +${Math.round(cfg.spirePower![node.level - 1] * 100)}%</strong></span></div>` : ''}
    `;
    nodeInspector.classList.remove('hidden');
  }

  const input = new InputController(
    canvas,
    engine,
    {
      onToast: showToast,
      onInspect: renderInspector,
      onSpellArmChange: () => syncSpellsDock(),
    },
    platformConfig.viewport
  );

  function triggerSpellButton(idx: number): void {
    const sp = engine.spells[idx];
    if (!sp || activeView !== 'battle' || preloadGuard.isPreloading || gate.isBusy()) return;
    sound.unlock();
    if (engine.paused) {
      showToast('暂停状态下禁止施法');
      return;
    }
    if (sp.cooldownRemaining > 0.05) {
      showToast(`${sp.name} 冷却中 ${Math.ceil(sp.cooldownRemaining)}s`, sp.icon);
      return;
    }
    if (sp.targetMode === 'instant') {
      const res = engine.castSpell(sp.id, { x: 640, y: 360 });
      if (res.ok) {
        input.setArmedSpell(null);
        syncSpellsDock();
      } else if (res.msg) {
        showToast(res.msg, sp.icon);
      }
      return;
    }
    if (input.armedSpell === sp.id) {
      input.setArmedSpell(null);
    } else {
      input.setArmedSpell(sp.id);
      const def = getSpellDef(sp.id);
      showToast(`已选中【${sp.name} Lv.${sp.level}】：${def.usageHint}`, sp.icon);
    }
  }

  interface SpellButtonRefs {
    btn: HTMLButtonElement;
    empTag: HTMLSpanElement;
    cdMask: HTMLDivElement;
    cdText: HTMLDivElement;
    wasOnCd: boolean;
  }

  let renderedSpellsSignature = '';
  let spellButtonRefs: SpellButtonRefs[] = [];

  function syncSpellsDock(): void {
    const empoweredReady = engine.isNextSpellEmpowered();
    const spireBoosted = engine.getTeamSpellPower('player') > 0;
    const sig = engine.spells.map((sp) => `${sp.id}:${sp.level}`).join('|');

    if (sig !== renderedSpellsSignature) {
      renderedSpellsSignature = sig;
      spellButtonRefs = [];
      spellsDock.innerHTML = '';

      engine.spells.forEach((sp, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'spell-btn';
        btn.dataset.spellId = sp.id;
        btn.innerHTML = `
          <div class="spell-icon" style="background:${sp.color}33">${renderSpellIconHtml(sp.id, 30, 'spell-dock-img')}</div>
          <div class="spell-meta">
            <div class="spell-name">${sp.name} <span class="spell-lv-badge">Lv.${sp.level}</span><span class="spell-emp-tag hidden">${renderUiIconHtml('arcane', 11)}<span>强化</span></span> <span class="spell-key">${idx + 1}</span></div>
            <div class="spell-sub">${sp.shortDesc}</div>
          </div>
          <div class="spell-cd-mask hidden"></div>
          <div class="spell-cd-text hidden"></div>
        `;

        let lastPointerTriggerAt = -Infinity;
        btn.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          lastPointerTriggerAt = performance.now();
          triggerSpellButton(idx);
        });
        btn.addEventListener('click', () => {
          if (performance.now() - lastPointerTriggerAt < 600) return;
          triggerSpellButton(idx);
        });

        const empTag = btn.querySelector('.spell-emp-tag') as HTMLSpanElement;
        const cdMask = btn.querySelector('.spell-cd-mask') as HTMLDivElement;
        const cdText = btn.querySelector('.spell-cd-text') as HTMLDivElement;
        spellButtonRefs.push({ btn, empTag, cdMask, cdText, wasOnCd: false });
        spellsDock.appendChild(btn);
      });
    }

    engine.spells.forEach((sp, idx) => {
      const refs = spellButtonRefs[idx];
      if (!refs) return;
      const onCd = sp.cooldownRemaining > 0.05;
      const isSel = input.armedSpell === sp.id;
      const showEmp = empoweredReady && !onCd;

      if (refs.wasOnCd && !onCd) {
        refs.btn.classList.remove('just-ready');
        void refs.btn.offsetWidth;
        refs.btn.classList.add('just-ready');
        window.setTimeout(() => refs.btn.classList.remove('just-ready'), 680);
      }
      refs.wasOnCd = onCd;

      refs.btn.classList.toggle('on-cd', onCd);
      refs.btn.classList.toggle('selected', isSel);
      refs.btn.classList.toggle('empowered-ready', showEmp);
      refs.btn.classList.toggle('spire-boosted', spireBoosted && !onCd && !showEmp);
      refs.empTag.classList.toggle('hidden', !showEmp);
      refs.cdMask.classList.toggle('hidden', !onCd);
      refs.cdText.classList.toggle('hidden', !onCd);

      if (onCd) {
        const cdRatio = Math.min(1, sp.cooldownRemaining / sp.baseCooldown);
        refs.cdMask.style.transform = `scaleY(${cdRatio})`;
        const cdLabel = `${Math.ceil(sp.cooldownRemaining)}s`;
        if (refs.cdText.textContent !== cdLabel) {
          refs.cdText.textContent = cdLabel;
        }
      }
    });
  }

  function syncPauseUI(): void {
    btnPause.innerHTML = renderUiIconHtml(engine.paused ? 'play' : 'pause', 16);
    btnPause.classList.toggle('active', engine.paused);
    pauseBanner.classList.toggle('hidden', !engine.paused);
    if (activeView === 'battle') {
      const shouldDuck =
        engine.paused ||
        !battlePauseModal.classList.contains('hidden') ||
        !resultModal.classList.contains('hidden');
      sound.setBgmDucked(shouldDuck);
    }
  }

  function syncSpeedUI(): void {
    btnSpeed.textContent = `${engine.speedMult}x`;
    btnSpeed.classList.toggle('active', engine.speedMult === 2);
  }

  function syncRunHudPill(run: RunState): void {
    const currentNode = run.currentNodeId
      ? run.nodes.find((n) => n.id === run.currentNodeId) ?? null
      : null;
    const displayDepth = currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, run.depth + 1);
    hudDepthEl.textContent = `第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 · ${displayDepth}/${EXPEDITION_MAX_DEPTH}F`;
    if (hudHeartsValEl) {
      hudHeartsValEl.textContent = `${run.hearts}/${run.maxHearts}`;
    } else {
      hudHeartsEl.innerHTML = `${renderUiIconHtml('heart', 15)}<span id="hud-hearts-val">${run.hearts}/${run.maxHearts}</span>`;
    }
    if (hudGoldValEl) {
      hudGoldValEl.textContent = `${run.gold}`;
    } else {
      hudGoldEl.innerHTML = `${renderUiIconHtml('gold', 15)}<span id="hud-gold-val">${run.gold}</span>`;
    }
  }

  function setRunOverlayActive(active: boolean): void {
    if (active) {
      appRoot?.classList?.add('is-run-overlay-active');
    } else {
      appRoot?.classList?.remove('is-run-overlay-active');
    }
  }

  function showTitleView(screenOverride?: TitleScreenView): void {
    injectBaseUrlCssVars();
    preloadGuard.cancel();
    stageRetryBest.clear();
    activeView = 'title';
    setRunOverlayActive(true);
    engine.paused = true;
    battlePauseModal.classList.add('hidden');
    resultModal.classList.add('hidden');
    resultSoCloseEl?.classList.add('hidden');
    battleRelicsBarEl.classList.add('hidden');
    bossHudBannerEl.classList.add('hidden');
    affixBarEl.classList.add('hidden');
    sound.setBgmDucked(false);
    sound.setBgm('title_map', { fadeSec: 0.95 });
    saveSlots = loadAllSaveSlots();
    activeRun = loadActiveRun();
    if (!isFactionUnlocked(metaSave, selectedFaction)) {
      selectedFaction = 'human';
    }
    runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave, screenOverride);
    runUI.show();
  }

  function showRunView(feedbackMsg?: string, prevBestFloor?: number): void {
    injectBaseUrlCssVars();
    preloadGuard.cancel();
    if (!activeRun) {
      showTitleView();
      return;
    }
    if (activeRun.phase !== 'battle') {
      stageRetryBest.clear();
    }
    activeView = 'run';
    setRunOverlayActive(true);
    engine.paused = true;
    battlePauseModal.classList.add('hidden');
    resultModal.classList.add('hidden');
    resultSoCloseEl?.classList.add('hidden');
    battleRelicsBarEl.classList.add('hidden');
    bossHudBannerEl.classList.add('hidden');
    affixBarEl.classList.add('hidden');
    sound.setBgmDucked(false);
    sound.setBgm('title_map', { fadeSec: 1.0 });
    runUI.renderRunPhase(activeRun, feedbackMsg, metaSave, prevBestFloor);
    runUI.show();
  }

  function getRunDisplayDepth(run: RunState): number {
    const currentNode = run.currentNodeId
      ? run.nodes.find((n) => n.id === run.currentNodeId) ?? null
      : null;
    return currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, run.depth + 1);
  }

  function getStageKey(run: RunState, node: ExpeditionNode): string {
    return `${run.runId}:${run.act}:${node.id}:${node.mapId}`;
  }

  function applyBattleHudSetup(
    run: RunState,
    node: ExpeditionNode,
    battleCfg: BattleConfig
  ): void {
    const diffName = DIFFICULTIES[run.difficulty].name;
    const facDef = getFactionDef(run.faction ?? 'human');
    syncRunHudPill(run);
    mapLabelEl.innerHTML = `${renderFactionIconHtml(facDef.id, 18)}<span>第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 ${node.depth}F · ${node.title} · ${diffName}AI</span>`;
    statEnemy2Wrap.classList.toggle('hidden', engine.map.enemies.length < 2);
    altarPillEl.classList.add('hidden');
    hastePillEl.classList.add('hidden');

    const pDot = document.querySelector('#top-bar .dot.blue') as HTMLElement | null;
    const eDot = document.querySelector('#top-bar .dot.red') as HTMLElement | null;
    const e2Dot = document.querySelector('#top-bar .dot.orange') as HTMLElement | null;
    const pVis = getTeamVisualForFaction('player', engine.playerFaction, engine.enemyFactions);
    const e1Vis = getTeamVisualForFaction('enemy1', engine.playerFaction, engine.enemyFactions);
    const e2Vis = getTeamVisualForFaction('enemy2', engine.playerFaction, engine.enemyFactions);
    if (pDot) {
      pDot.style.background = pVis.primary;
    }
    if (eDot) {
      eDot.style.background = e1Vis.primary;
    }
    if (e2Dot) {
      e2Dot.style.background = e2Vis.primary;
    }
    if (troopBarPlayerEl) {
      troopBarPlayerEl.style.background = `linear-gradient(90deg, ${pVis.dark}, ${pVis.primary} 75%, ${pVis.light})`;
    }
    if (troopBarEnemyEl) {
      troopBarEnemyEl.style.background = `linear-gradient(270deg, ${e1Vis.dark}, ${e1Vis.primary} 75%, ${e1Vis.light})`;
    }

    if (battleCfg.enemyBoost.label) {
      enemyBoostPillEl.classList.remove('hidden');
      const eb = battleCfg.enemyBoost;
      const hpPct = Math.round((eb.hpAttackMult - 1) * 100);
      const prodPct = Math.round((eb.prodMult - 1) * 100);
      const compact: string[] = [];
      if (hpPct > 0) compact.push(`攻血+${hpPct}%`);
      if (prodPct > 0) compact.push(`产+${prodPct}%`);
      if (eb.startTroopBonus > 0) compact.push(`+${eb.startTroopBonus}兵`);
      statEnemyBoostEl.textContent = `敌强 ${compact.join(' ')}`;
      enemyBoostPillEl.title = `远征精英/Boss 公开数值强化（四档 AI 难度间零数值差）：${eb.label}`;
    } else {
      enemyBoostPillEl.classList.add('hidden');
    }

    const pTroops0 = engine.getTeamTotalTroops('player');
    const e1Troops0 = engine.getTeamTotalTroops('enemy1');
    const e2Troops0 = engine.map.enemies.length >= 2 ? engine.getTeamTotalTroops('enemy2') : 0;
    statPlayerEl.textContent = String(pTroops0);
    statEnemyEl.textContent = String(e1Troops0);
    if (engine.map.enemies.length >= 2) {
      statEnemy2El.textContent = String(e2Troops0);
    }
    const tot0 = Math.max(1, pTroops0 + e1Troops0 + e2Troops0);
    if (troopBarPlayerEl) {
      troopBarPlayerEl.style.width = `${Math.round(Math.max(8, Math.min(100, (pTroops0 / tot0) * 100)))}%`;
    }
    if (troopBarEnemyEl) {
      troopBarEnemyEl.style.width = `${Math.round(Math.max(8, Math.min(100, ((e1Troops0 + e2Troops0) / tot0) * 100)))}%`;
    }
    hintStripEl?.classList.remove('is-open');
    btnHintToggle?.classList.remove('active');
    statTimerEl.textContent = formatTime(engine.stats.elapsed);

    // Reset rendered spell signature so frame 0 of a battle/retry never flashes .just-ready
    renderedSpellsSignature = '';

    renderBattleAffixBar(battleCfg.eliteAffixes ?? []);
    renderBattleRelicsBar(battleCfg.relicIds);
    syncBossHudBanner();
    syncPauseUI();
    syncSpeedUI();
    syncSpellsDock();
  }

  function instantRestartCurrentBattle(toastMsg?: string): boolean {
    if (
      disposed ||
      !activeRun ||
      activeRun.phase !== 'battle' ||
      activeRun.hearts <= 0 ||
      !activeRun.currentNodeId ||
      preloadGuard.isPreloading ||
      gate.isBusy()
    ) {
      return false;
    }

    const node = activeRun.nodes.find((n) => n.id === activeRun!.currentNodeId);
    if (!node) {
      return false;
    }

    battlePauseModal.classList.add('hidden');
    resultModal.classList.add('hidden');
    resultSoCloseEl?.classList.add('hidden');

    const battleCfg = buildBattleConfig(activeRun, node);
    const bp = MAPS.find((m) => m.id === battleCfg.mapId) ?? MAPS[0];

    engine.reset(bp, battleCfg);
    aiCommanders = engine.map.enemies.map(
      (e, idx) =>
        new AiCommander(
          e.team,
          battleCfg.enemyPersonalities?.[idx] ?? e.personality,
          battleCfg.difficulty
        )
    );

    input.setEngine(engine);
    input.setArmedSpell(null);
    input.inspectedNodeId = null;
    renderInspector(null);

    activeView = 'battle';
    resultShown = false;
    accumulator = 0;
    hudTick = 0;
    engine.paused = false;
    setRunOverlayActive(false);
    runUI.hide();
    sound.setBgmDucked(false);
    sound.setBgm('battle', { fadeSec: 0.85 });

    applyBattleHudSetup(activeRun, node, battleCfg);

    sound.unlock();
    sound.setBgmDucked(false);
    sound.setBgm('battle', { fadeSec: 0.4 });
    sound.playInstantRetry();

    if (stageWrapEl) {
      if (instantRetryFlashTimer !== null) {
        window.clearTimeout(instantRetryFlashTimer);
        instantRetryFlashTimer = null;
      }
      stageWrapEl.classList.remove('is-instant-retry');
      void stageWrapEl.offsetWidth;
      stageWrapEl.classList.add('is-instant-retry');
      instantRetryFlashTimer = window.setTimeout(() => {
        instantRetryFlashTimer = null;
        stageWrapEl.classList.remove('is-instant-retry');
      }, 190);
    }

    if (toastMsg) {
      showToast(toastMsg, 'surrender');
    }
    return true;
  }

  async function startBattleForCurrentNode(): Promise<void> {
    if (!activeRun || !activeRun.currentNodeId) {
      showRunView();
      return;
    }
    const node = activeRun.nodes.find((n) => n.id === activeRun!.currentNodeId);
    if (!node) {
      showRunView();
      return;
    }

    sound.unlock();
    const token = preloadGuard.begin();
    const battleCfg = buildBattleConfig(activeRun, node);
    const bp = MAPS.find((m) => m.id === battleCfg.mapId) ?? MAPS[0];

    engine.reset(bp, battleCfg);
    // Keep simulation frozen while assets warm so tick() never advances with stale AI or input.
    engine.paused = true;
    accumulator = 0;

    let preloadOk = false;
    try {
      await renderer.preloadForBattle(engine);
      preloadOk = true;
    } catch (err) {
      console.error('[app] Battle preload failed:', err);
    } finally {
      if (!preloadOk || !preloadGuard.isCurrent(token) || disposed) {
        preloadGuard.finish(token);
      }
    }

    if (!preloadOk || !preloadGuard.isCurrent(token) || disposed) {
      return;
    }

    if (!activeRun || activeRun.currentNodeId !== node.id) {
      preloadGuard.finish(token);
      return;
    }

    input.setEngine(engine);
    input.setArmedSpell(null);
    input.inspectedNodeId = null;
    renderInspector(null);

    aiCommanders = engine.map.enemies.map(
      (e, idx) =>
        new AiCommander(
          e.team,
          battleCfg.enemyPersonalities?.[idx] ?? e.personality,
          battleCfg.difficulty
        )
    );

    activeView = 'battle';
    resultShown = false;
    accumulator = 0;
    hudTick = 0;
    preloadGuard.finish(token);
    engine.paused = false;
    battlePauseModal.classList.add('hidden');
    resultModal.classList.add('hidden');
    resultSoCloseEl?.classList.add('hidden');
    setRunOverlayActive(false);
    runUI.hide();
    sound.setBgmDucked(false);
    sound.setBgm('battle', { fadeSec: 0.85 });

    applyBattleHudSetup(activeRun, node, battleCfg);
    const affixIntro =
      battleCfg.eliteAffixes && battleCfg.eliteAffixes.length > 0
        ? ` · 词条：${battleCfg.eliteAffixes.map((id) => getEliteAffixDef(id).name).join(' / ')}`
        : '';
    if (battleCfg.bossId === 'frost_queen') {
      showToast(
        '第一幕 Boss【霜语女王 · 永冬要塞】：留意每 20 秒暴风雪封道，善用绕后近道与疾风突破！',
        'boss_frost'
      );
    } else if (battleCfg.bossId === 'void_lord') {
      showToast(
        '第二幕 Boss【虚空领主 · 裂隙王座】：抢占南北双虚空锚点可关闭裂隙并反噬重创王座！',
        'boss_void'
      );
    } else if (battleCfg.bossId === 'obsidian_tyrant') {
      showToast(
        '终局决战【黑曜暴君 · 熔岩魔堡】：夺取南北双符文祭坛削盾，留意 22 秒暴君陨石！',
        'boss_obsidian'
      );
    } else {
      showToast(
        `第 ${activeRun.act}/${EXPEDITION_MAX_ACTS} 幕 ${node.depth}F · ${node.title}${affixIntro}${battleCfg.enemyBoost.label ? ` · ${battleCfg.enemyBoost.label}` : ''}`,
        battleCfg.enemyBoost.label ? 'skull' : 'battle'
      );
    }
  }

  function showDefeatRetryModal(run: RunState): void {
    const res = engine.result;
    if (!res) return;
    resultShown = true;
    const currentNode = run.currentNodeId
      ? run.nodes.find((n) => n.id === run.currentNodeId) ?? null
      : null;
    const displayDepth = getRunDisplayDepth(run);

    resultIconEl.innerHTML = renderUiIconHtml('shield', 44);
    resultTitleEl.textContent = '防线失守';
    resultSubtitleEl.textContent = `第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 ${displayDepth}F · ${engine.map.name}`;
    resultHeartsBadgeEl.innerHTML = `<span class="inline-icon-label"><span>剩余远征之心：</span>${renderUiIconHtml('heart', 15)}<span>${run.hearts}/${run.maxHearts}</span></span>`;
    resultStatsEl.innerHTML = `
      <div class="result-stat-box"><span>战斗用时</span><strong>${formatTime(res.stats.elapsed)}</strong></div>
      <div class="result-stat-box"><span class="inline-icon-label">${renderUiIconHtml('battle', 13)}<span>半路拦截击杀</span></span><strong>${res.stats.roadClashKills}</strong></div>
      <div class="result-stat-box"><span class="inline-icon-label">${renderUiIconHtml('banner', 13)}<span>占领据点</span></span><strong>${res.stats.nodesCaptured}</strong></div>
      <div class="result-stat-box"><span class="inline-icon-label">${renderUiIconHtml('arcane', 13)}<span>释放法术 / 升级</span></span><strong>${res.stats.spellsCast} / ${res.stats.upgradesDone}</strong></div>
    `;

    if (resultSoCloseEl) {
      const peak = engine.peakProgress;
      const stageKey = currentNode
        ? getStageKey(run, currentNode)
        : `${run.runId}:${run.act}:${run.currentNodeId ?? 'unknown'}:${engine.map.id}`;
      const attempt = stageRetryBest.recordAttempt(stageKey, peak);
      const pct = Math.round(attempt.currentRatio * 100);
      const bestPct = Math.round(attempt.bestRatio * 100);
      const controlPct = Math.round(peak.peakControlRatio * 100);

      let detailText: string;
      if (peak.isBoss) {
        if (peak.bossCoreCaptured) {
          detailText = '已攻破 Boss 核心，被残敌反扑';
        } else {
          const remainPct = Math.round(peak.bossCoreMinTroopRatio * 100);
          if (peak.bossHasShield) {
            detailText = `护盾最低剩 ${peak.bossMinShieldLayers}/${peak.bossMaxShieldLayers} 层 · Boss 最低残兵 ${peak.bossCoreMinTroops}/${peak.bossCoreStartTroops} · 剩 ${remainPct}%`;
          } else {
            detailText = `Boss 最低残兵 ${peak.bossCoreMinTroops}/${peak.bossCoreStartTroops} · 剩 ${remainPct}% · 最高控场 ${controlPct}%`;
          }
        }
      } else {
        detailText = `最高控场 ${controlPct}% · ${peak.peakPlayerNodes}/${peak.totalNodes} 据点 · 敌方最低 ${peak.minEnemyNodes} 城 / ${peak.minEnemyTroops} 兵`;
      }

      const badgeHtml =
        attempt.attemptCount >= 2
          ? attempt.isNewBest
            ? `<span class="so-close-best-badge is-new">新最佳推进 · ${bestPct}%</span>`
            : `<span class="so-close-best-badge">本关最佳 ${bestPct}%</span>`
          : `<span class="so-close-best-badge">本次峰值 ${pct}%</span>`;

      const bestMarkerHtml =
        attempt.attemptCount >= 2
          ? `<span class="result-so-close-best-marker" style="left:${bestPct}%" title="连续重打本关最佳：${bestPct}%"></span>`
          : '';

      resultSoCloseEl.innerHTML = `
        <div class="result-so-close-head">
          <span class="inline-icon-label">${renderUiIconHtml(peak.isBoss ? 'boss' : 'target', 14)}<span>${peak.isBoss ? 'Boss 突破进度' : '最高推进进度'}：<strong>${pct}%</strong></span></span>
          ${badgeHtml}
        </div>
        <div class="result-so-close-track">
          <div class="result-so-close-fill" style="width:${pct}%"></div>
          ${bestMarkerHtml}
        </div>
        <div class="result-so-close-detail">${detailText}</div>
      `;
      resultSoCloseEl.classList.remove('hidden');
    }

    resultModal.classList.remove('hidden');
    sound.setBgmDucked(true);
  }

  function togglePause(): void {
    if (
      activeView !== 'battle' ||
      preloadGuard.isPreloading ||
      gate.isBusy() ||
      engine.result ||
      !battlePauseModal.classList.contains('hidden') ||
      !resultModal.classList.contains('hidden')
    ) {
      return;
    }
    engine.paused = !engine.paused;
    if (engine.paused) input.setArmedSpell(null);
    syncPauseUI();
  }

  function showMetaNotices(notices: string[]): void {
    if (notices.length > 0) {
      showToast(notices.join(' · '));
    }
  }

  const runUI = new RunUIController(
    runShell,
    {
      onSelectDifficulty: (diff) => {
        selectedDifficulty = diff;
        saveDifficultyPref(diff);
        runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave);
      },
      onSelectFaction: (faction) => {
        if (!isFactionUnlocked(metaSave, faction)) return;
        selectedFaction = faction;
        runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave);
      },
      onToggleMute: () => {
        sound.muted = !sound.muted;
        if (!sound.muted) sound.unlock();
        btnMute.innerHTML = renderUiIconHtml(sound.muted ? 'sound_off' : 'sound_on', 16);
        return sound.muted;
      },
      getMuted: () => sound.muted,
      onGateTransition: (swap) => {
        sound.unlock();
        gate.run(swap);
      },
      onStartNewRunInSlot: (slot: SaveSlotIndex, diff, faction) => {
        sound.unlock();
        stageRetryBest.clear();
        selectedDifficulty = diff;
        saveDifficultyPref(diff);
        selectedFaction = faction;
        setActiveSaveSlot(slot);
        activeRun = startNewRun(diff, faction);
        saveSlots = loadAllSaveSlots();
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        gate.run(() => {
          showRunView();
          showMetaNotices(disc.notices);
        });
      },
      onReplaySameFaction: (diff, faction) => {
        if (gate.isBusy()) return;
        sound.unlock();
        stageRetryBest.clear();
        selectedDifficulty = diff;
        saveDifficultyPref(diff);
        selectedFaction = faction;
        setActiveSaveSlot(getActiveSaveSlot());
        activeRun = startNewRun(diff, faction);
        saveSlots = loadAllSaveSlots();
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        gate.run(() => {
          showRunView();
          showMetaNotices(disc.notices);
        });
      },
      onContinueSaveSlot: (slot: SaveSlotIndex) => {
        sound.unlock();
        stageRetryBest.clear();
        setActiveSaveSlot(slot);
        activeRun = loadSaveSlot(slot);
        if (!activeRun) {
          showTitleView('saves');
          return;
        }
        selectedDifficulty = activeRun.difficulty;
        selectedFaction = activeRun.faction ?? 'human';
        gate.run(() => {
          if (activeRun && activeRun.phase === 'battle') {
            return startBattleForCurrentNode();
          }
          showRunView();
        });
      },
      onDeleteSaveSlot: (slot: SaveSlotIndex) => {
        clearSaveSlot(slot);
        saveSlots = loadAllSaveSlots();
        activeRun = loadActiveRun();
        runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave);
      },
      onReturnTitle: () => {
        sound.unlock();
        gate.run(() => {
          showTitleView('menu');
        });
      },
      onPickStarterSpell: (spellId) => {
        if (!activeRun) return;
        activeRun = pickStarterSpell(activeRun, spellId);
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        gate.run(() => {
          showRunView();
          showMetaNotices(disc.notices);
        });
      },
      onEnterNode: (nodeId) => {
        if (!activeRun) return;
        stageRetryBest.clear();
        activeRun = enterNode(activeRun, nodeId, runUI.devUnlockAllNodes);
        gate.run(() => {
          if (activeRun && activeRun.phase === 'battle') {
            return startBattleForCurrentNode();
          }
          showRunView();
        });
      },
      onClaimReward: (rewardId) => {
        if (!activeRun) return;
        activeRun = claimReward(activeRun, rewardId);
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        gate.run(() => {
          showRunView();
          showMetaNotices(disc.notices);
        });
      },
      onResolveCamp: (action, spellId) => {
        if (!activeRun) return;
        activeRun = resolveCamp(activeRun, action, spellId);
        gate.run(() => {
          showRunView();
        });
      },
      onBuyShopItem: (itemId) => {
        if (!activeRun) return;
        const res = buyShopItem(activeRun, itemId);
        activeRun = res.run;
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        showMetaNotices(disc.notices);
        showRunView(res.msg);
      },
      onRerollShop: () => {
        if (!activeRun) return;
        const res = rerollShop(activeRun);
        activeRun = res.run;
        showRunView(res.msg);
      },
      onLeaveShop: () => {
        if (!activeRun) return;
        activeRun = leaveShop(activeRun);
        gate.run(() => {
          showRunView();
        });
      },
      onSelectEventChoice: (choiceId) => {
        if (!activeRun) return;
        activeRun = resolveEvent(activeRun, choiceId);
        const disc = recordDiscoveries(metaSave, activeRun.relics, activeRun.equippedSpells);
        metaSave = disc.meta;
        showMetaNotices(disc.notices);
        showRunView();
      },
      onFinishEvent: () => {
        if (!activeRun) return;
        activeRun = finishEvent(activeRun);
        gate.run(() => {
          showRunView();
        });
      },
      onFinishSummary: () => {
        stageRetryBest.clear();
        activeRun = null;
        saveSlots = loadAllSaveSlots();
        gate.run(() => {
          showTitleView('menu');
        });
      },
    },
    platformConfig.runUIAdapter
  );

  // Battle HUD & Modal Button Bindings
  btnMenu.addEventListener('click', () => {
    if (activeView !== 'battle' || preloadGuard.isPreloading || gate.isBusy()) return;
    engine.paused = true;
    input.setArmedSpell(null);
    syncPauseUI();
    if (activeRun) {
      const currentNode = activeRun.currentNodeId
        ? activeRun.nodes.find((n) => n.id === activeRun!.currentNodeId) ?? null
        : null;
      const displayDepth = currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, activeRun.depth + 1);
      pauseModalMetaEl.innerHTML = `<span>第 ${activeRun.act}/${EXPEDITION_MAX_ACTS} 幕 ${displayDepth}F · ${currentNode?.title ?? engine.map.name} · 剩余</span>${renderUiIconHtml('heart', 14)}<span>${activeRun.hearts}/${activeRun.maxHearts}</span>`;
    }
    battlePauseModal.classList.remove('hidden');
  });

  btnPauseResume.addEventListener('click', () => {
    battlePauseModal.classList.add('hidden');
    if (!preloadGuard.isPreloading) {
      engine.paused = false;
    }
    syncPauseUI();
  });

  btnPauseSurrender.addEventListener('click', () => {
    if (
      !activeRun ||
      activeRun.phase !== 'battle' ||
      preloadGuard.isPreloading ||
      gate.isBusy() ||
      Boolean(engine.result)
    ) {
      return;
    }
    battlePauseModal.classList.add('hidden');
    resultModal.classList.add('hidden');
    const currentNode = activeRun.currentNodeId
      ? activeRun.nodes.find((n) => n.id === activeRun!.currentNodeId) ?? null
      : null;
    const stageKey = currentNode
      ? getStageKey(activeRun, currentNode)
      : `${activeRun.runId}:${activeRun.act}:${activeRun.currentNodeId ?? 'unknown'}:${engine.map.id}`;
    const peakSnapshot: BattlePeakProgress = { ...engine.peakProgress };
    const preDefeatDepth = getRunDisplayDepth(activeRun);
    const preDefeatAct = activeRun.act;

    activeRun = handleBattleDefeat(activeRun, { ...engine.stats });
    syncRunHudPill(activeRun);

    if (activeRun.hearts > 0) {
      const heartsLeft = activeRun.hearts;
      const maxHearts = activeRun.maxHearts;
      stageRetryBest.recordAttempt(stageKey, peakSnapshot);
      instantRestartCurrentBattle(
        `已投降重开 · 剩余 ${heartsLeft}/${maxHearts} 心`
      );
    } else {
      stageRetryBest.clear();
      const faction: FactionId = activeRun.faction ?? 'human';
      const prevBestFloor = metaSave.factionFurthestFloor[faction] ?? 0;
      const furthestFloor = computeExpeditionFloor(preDefeatAct, preDefeatDepth);
      const doneMeta = recordRunCompletionMeta(metaSave, {
        faction,
        difficulty: activeRun.difficulty,
        won: false,
        hearts: 0,
        maxHearts: activeRun.maxHearts,
        relicIds: activeRun.relics,
        spellIds: activeRun.equippedSpells,
        furthestFloor,
      });
      metaSave = doneMeta.meta;
      gate.run(() => {
        showRunView(undefined, prevBestFloor);
        showMetaNotices(doneMeta.notices);
      });
    }
  });

  btnPauseTitle.addEventListener('click', () => {
    stageRetryBest.clear();
    battlePauseModal.classList.add('hidden');
    engine.paused = true;
    syncPauseUI();
    gate.run(() => {
      showTitleView('menu');
    });
  });

  btnSpeed.addEventListener('click', () => {
    engine.speedMult = engine.speedMult === 1 ? 2 : 1;
    syncSpeedUI();
  });

  btnPause.addEventListener('click', togglePause);
  btnResumeInline.addEventListener('click', togglePause);

  btnMute.addEventListener('click', () => {
    sound.muted = !sound.muted;
    if (!sound.muted) sound.unlock();
    btnMute.innerHTML = renderUiIconHtml(sound.muted ? 'sound_off' : 'sound_on', 16);
  });

  if (btnHintToggle && hintStripEl) {
    btnHintToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const opened = hintStripEl.classList.toggle('is-open');
      btnHintToggle.classList.toggle('active', opened);
    });
    canvas.addEventListener('pointerdown', () => {
      if (hintStripEl.classList.contains('is-open')) {
        hintStripEl.classList.remove('is-open');
        btnHintToggle.classList.remove('active');
      }
    });
  }

  btnResultRetry.addEventListener('click', () => {
    if (resultModal.classList.contains('hidden')) return;
    instantRestartCurrentBattle();
  });

  btnResultMenu.addEventListener('click', () => {
    stageRetryBest.clear();
    resultModal.classList.add('hidden');
    resultSoCloseEl?.classList.add('hidden');
    gate.run(() => {
      showTitleView('menu');
    });
  });

  // Keyboard conveniences strictly gated on activeView === 'battle' and non-busy preload/gate
  const onKeyDown = (e: KeyboardEvent) => {
    if (activeView !== 'battle' || preloadGuard.isPreloading || gate.isBusy()) return;

    const pauseModalOpen = !battlePauseModal.classList.contains('hidden');
    const resultModalOpen = !resultModal.classList.contains('hidden');

    if (e.code === 'Escape') {
      if (pauseModalOpen) {
        battlePauseModal.classList.add('hidden');
        engine.paused = false;
        syncPauseUI();
        return;
      }
      input.setArmedSpell(null);
      input.inspectedNodeId = null;
      renderInspector(null);
      return;
    }

    if (resultModalOpen && !pauseModalOpen) {
      if (
        platformConfig.platform === 'pc' &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        activeRun &&
        activeRun.phase === 'battle' &&
        activeRun.hearts > 0 &&
        engine.result?.outcome === 'defeat' &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        const isR = e.code === 'KeyR' || e.key === 'r' || e.key === 'R';
        const isEnter = e.code === 'Enter' || e.key === 'Enter';
        if (isR) {
          e.preventDefault();
          instantRestartCurrentBattle();
          return;
        }
        if (isEnter) {
          if (
            e.target instanceof Element &&
            e.target.closest('#result-modal a, #result-modal button:not(#btn-result-retry)')
          ) {
            return;
          }
          e.preventDefault();
          instantRestartCurrentBattle();
          return;
        }
      }
      return;
    }

    if (pauseModalOpen) return;

    if (e.code === 'Space') {
      e.preventDefault();
      togglePause();
    } else if (e.key === '1' || e.key === '2') {
      const idx = Number(e.key) - 1;
      triggerSpellButton(idx);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Main fixed-timestep game loop
  let lastFrame = performance.now();
  let accumulator = 0;
  let hudTick = 0;
  let rafId = 0;

  function tick(now: number): void {
    if (disposed) return;
    const realDt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (toastTimer > 0) {
      toastTimer -= realDt;
      if (toastTimer <= 0) toastEl.classList.add('hidden');
    }

    const inBattle = activeView === 'battle';
    const pauseModalOpen = !battlePauseModal.classList.contains('hidden');
    const resultModalOpen = !resultModal.classList.contains('hidden');
    const preloading = preloadGuard.isPreloading;

    if (inBattle && !preloading) {
      input.update(realDt);
    }

    if (
      inBattle &&
      !preloading &&
      !pauseModalOpen &&
      !resultModalOpen &&
      !engine.paused &&
      !engine.result
    ) {
      accumulator += realDt * engine.speedMult;
      while (accumulator >= FIXED_DT) {
        engine.step(FIXED_DT);
        for (const ai of aiCommanders) {
          ai.update(engine, FIXED_DT);
        }
        accumulator -= FIXED_DT;
      }
    }

    if (inBattle && !preloading) {
      renderer.render(canvas, engine, input, realDt);

      hudTick += realDt;
      if (hudTick >= 0.12) {
        hudTick = 0;
        const pTroops = engine.getTeamTotalTroops('player');
        const e1Troops = engine.getTeamTotalTroops('enemy1');
        const e2Troops = engine.map.enemies.length >= 2 ? engine.getTeamTotalTroops('enemy2') : 0;
        statPlayerEl.textContent = String(pTroops);
        statEnemyEl.textContent = String(e1Troops);
        if (engine.map.enemies.length >= 2) {
          statEnemy2El.textContent = String(e2Troops);
        }
        const totTroops = Math.max(1, pTroops + e1Troops + e2Troops);
        if (troopBarPlayerEl) {
          troopBarPlayerEl.style.width = `${Math.round(Math.max(8, Math.min(100, (pTroops / totTroops) * 100)))}%`;
        }
        if (troopBarEnemyEl) {
          troopBarEnemyEl.style.width = `${Math.round(Math.max(8, Math.min(100, ((e1Troops + e2Troops) / totTroops) * 100)))}%`;
        }
        statTimerEl.textContent = formatTime(engine.stats.elapsed);

        const haste = engine.getTeamSpellHaste('player');
        const spellPower = engine.getTeamSpellPower('player');
        if (haste > 0 || spellPower > 0) {
          hastePillEl.classList.remove('hidden');
          const parts: string[] = [];
          if (haste > 0) parts.push(`CD+${Math.round(haste * 100)}%`);
          if (spellPower > 0) parts.push(`法强+${Math.round(spellPower * 100)}%`);
          statHasteEl.textContent = parts.join(' · ');
        } else {
          hastePillEl.classList.add('hidden');
        }

        const altarBuffs: string[] = [];
        let atkAltars = 0;
        let spdAltars = 0;
        let prodAltars = 0;
        for (const n of engine.nodes) {
          if (n.team === 'player' && n.type === 'altar') {
            if (n.altarBuff === 'attack') atkAltars++;
            else if (n.altarBuff === 'speed') spdAltars++;
            else if (n.altarBuff === 'production') prodAltars++;
          }
        }
        if (atkAltars > 0) altarBuffs.push(`攻+${atkAltars * 25}%`);
        if (spdAltars > 0) altarBuffs.push(`速+${spdAltars * 30}%`);
        if (prodAltars > 0) altarBuffs.push(`产+${prodAltars * 35}%`);
        if (altarBuffs.length > 0) {
          altarPillEl.classList.remove('hidden');
          statAltarEl.textContent = altarBuffs.join(' · ');
        } else {
          altarPillEl.classList.add('hidden');
        }

        syncSpellsDock();
        syncBossHudBanner();

        const announcement = engine.consumeAnnouncement();
        if (announcement) {
          showToast(announcement);
        }

        if (input.inspectedNodeId) {
          renderInspector(engine.nodeMap.get(input.inspectedNodeId) ?? null);
        }

        if (engine.result && !resultShown) {
          resultShown = true;
          accumulator = 0;
          if (engine.result.outcome === 'victory') {
            if (activeRun) {
              stageRetryBest.clear();
              const battleMeta = recordBattleVictoryMeta(
                metaSave,
                engine.result.stats,
                activeRun.relics,
                activeRun.equippedSpells
              );
              metaSave = battleMeta.meta;
              activeRun = completeBattleVictory(activeRun, engine.result.stats);
              const allNotices = [...battleMeta.notices];
              let prevBestFloor: number | undefined;
              if (activeRun.phase === 'summary' && activeRun.outcome === 'victory') {
                const faction: FactionId = activeRun.faction ?? 'human';
                prevBestFloor = metaSave.factionFurthestFloor[faction] ?? 0;
                const runMeta = recordRunCompletionMeta(metaSave, {
                  faction,
                  difficulty: activeRun.difficulty,
                  won: true,
                  hearts: activeRun.hearts,
                  maxHearts: activeRun.maxHearts,
                  relicIds: activeRun.relics,
                  spellIds: activeRun.equippedSpells,
                  furthestFloor: 36,
                });
                metaSave = runMeta.meta;
                allNotices.push(...runMeta.notices);
              }
              gate.run(() => {
                showRunView(undefined, prevBestFloor);
                showMetaNotices(allNotices);
              });
            }
          } else {
            if (activeRun) {
              const preDefeatDepth = getRunDisplayDepth(activeRun);
              const preDefeatAct = activeRun.act;
              activeRun = handleBattleDefeat(activeRun, engine.result.stats);
              syncRunHudPill(activeRun);
              if (activeRun.hearts > 0) {
                showDefeatRetryModal(activeRun);
              } else {
                stageRetryBest.clear();
                const faction: FactionId = activeRun.faction ?? 'human';
                const prevBestFloor = metaSave.factionFurthestFloor[faction] ?? 0;
                const furthestFloor = computeExpeditionFloor(preDefeatAct, preDefeatDepth);
                const runMeta = recordRunCompletionMeta(metaSave, {
                  faction,
                  difficulty: activeRun.difficulty,
                  won: false,
                  hearts: 0,
                  maxHearts: activeRun.maxHearts,
                  relicIds: activeRun.relics,
                  spellIds: activeRun.equippedSpells,
                  furthestFloor,
                });
                metaSave = runMeta.meta;
                gate.run(() => {
                  showRunView(undefined, prevBestFloor);
                  showMetaNotices(runMeta.notices);
                });
              }
            }
          }
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  // Local-development-only QA / Jump-Stage Panel (loaded via platformConfig.loadDevTools only in DEV)
  if (import.meta.env.DEV && platformConfig.loadDevTools) {
    void Promise.all([
      platformConfig.loadDevTools(),
      import('./expedition'),
      import('./meta'),
    ]).then(([devMod, expMod, metaMod]) => {
      if (!devMod || disposed) return;
      const { DevToolsUI } = devMod;
      const devToolsRoot = document.createElement('div');
      devToolsRoot.id = 'dev-tools-root';
      document.getElementById('app')?.appendChild(devToolsRoot);

      const ensureDevRun = (): RunState => {
        if (!activeRun) {
          activeRun = startNewRun(selectedDifficulty, selectedFaction);
        }
        if (activeRun.phase === 'starter_spell' || activeRun.equippedSpells.length < 2) {
          const starter = activeRun.starterSpellChoices[0] ?? 'meteor';
          activeRun = pickStarterSpell(activeRun, starter);
        }
        return activeRun;
      };

      const devUI = new DevToolsUI(devToolsRoot, {
        getUnlockAllNodes: () => runUI.devUnlockAllNodes,
        onToggleUnlockAllNodes: (enabled) => {
          runUI.devUnlockAllNodes = enabled;
          if (activeView === 'run' && activeRun) {
            showRunView();
          }
        },
        onSwitchAct: (act) => {
          stageRetryBest.clear();
          const run = ensureDevRun();
          activeRun = expMod.devSwitchAct(run, act);
          gate.run(() => {
            showRunView();
          });
        },
        onJumpNodeType: (act, type) => {
          stageRetryBest.clear();
          const run = ensureDevRun();
          const targetAct = act === 'current' ? run.act : act;
          activeRun = expMod.devJumpToNodeType(run, targetAct, type);
          gate.run(() => {
            if (activeRun && activeRun.phase === 'battle') {
              return startBattleForCurrentNode();
            }
            showRunView();
          });
        },
        onStartCustomBattle: (mapId, affixes) => {
          stageRetryBest.clear();
          const run = ensureDevRun();
          activeRun = expMod.devStartCustomBattle(run, mapId, affixes);
          gate.run(() => startBattleForCurrentNode());
        },
        onForceBattleResult: (outcome) => {
          if (activeView !== 'battle') {
            devUI.setStatus('当前不在战斗中，请先进入一场战斗');
            return;
          }
          engine.devForceResult(outcome);
        },
        onResetCooldowns: () => {
          if (activeView !== 'battle') {
            devUI.setStatus('当前不在战斗中');
            return;
          }
          engine.devResetSpellCooldowns();
          syncSpellsDock();
        },
        onGrantBattleTroops: (amount) => {
          if (activeView !== 'battle') {
            devUI.setStatus('当前不在战斗中');
            return;
          }
          engine.devGrantPlayerTroops(amount);
        },
        onTriggerBossMeteor: () => {
          if (activeView !== 'battle' || !engine.devTriggerBossMeteorNow()) {
            devUI.setStatus('仅在机制 Boss 战中有效');
            return;
          }
          devUI.setStatus('已立即触发当前 Boss 专属机制');
        },
        onShatterBossShield: () => {
          if (activeView !== 'battle' || !engine.devShatterBossShieldNow()) {
            devUI.setStatus('当前无剩余黑曜护盾可削');
            return;
          }
          syncBossHudBanner();
          devUI.setStatus('已击碎 1 层黑曜护盾');
        },
        onTriggerShadowRain: () => {
          if (activeView !== 'battle') {
            devUI.setStatus('当前不在战斗中');
            return;
          }
          engine.devTriggerShadowRainNow();
          devUI.setStatus('已强制触发暗影箭雨预警（需场上有己方行军兵）');
        },
        onAddGold: (amount) => {
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            d.gold += amount;
          });
          syncRunHudPill(activeRun);
          if (activeView === 'run') showRunView();
        },
        onHealFullHearts: () => {
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            d.hearts = d.maxHearts;
          });
          syncRunHudPill(activeRun);
          if (activeView === 'run') showRunView();
        },
        onMaxAllSpells: () => {
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            for (const spId of d.equippedSpells) {
              d.spellLevels[spId] = 3;
            }
          });
          if (activeView === 'battle') {
            void startBattleForCurrentNode();
          } else if (activeView === 'run') {
            showRunView();
          }
        },
        onReturnToMap: () => {
          stageRetryBest.clear();
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            d.phase = 'map';
            d.pendingRewards = [];
            d.pendingShop = null;
            d.pendingEvent = null;
          });
          gate.run(() => {
            showRunView();
          });
        },
        onSwapSlot2Spell: (spellId) => {
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            const sigSpell = SIGNATURE_SPELL_BY_FACTION[d.faction ?? 'human'] ?? 'holy_shield';
            const prevLv = d.equippedSpells[1] ? (d.spellLevels[d.equippedSpells[1]] ?? 1) : 1;
            d.equippedSpells = [sigSpell, spellId];
            d.spellLevels[sigSpell] = d.spellLevels[sigSpell] ?? 1;
            d.spellLevels[spellId] = prevLv;
          });
          if (activeView === 'battle') {
            void startBattleForCurrentNode();
          } else if (activeView === 'run') {
            showRunView();
          }
        },
        onAddRelic: (relicId) => {
          const run = ensureDevRun();
          activeRun = expMod.devGrantRelic(run, relicId);
          if (activeView === 'battle') {
            void startBattleForCurrentNode();
          } else if (activeView === 'run') {
            showRunView();
          }
        },
        onClearRelics: () => {
          const run = ensureDevRun();
          activeRun = expMod.devModifyRun(run, (d) => {
            d.relics = [];
          });
          if (activeView === 'battle') {
            void startBattleForCurrentNode();
          } else if (activeView === 'run') {
            showRunView();
          }
        },
        onUnlockAllMeta: () => {
          metaSave = metaMod.devUnlockAllMeta(metaSave);
          if (activeView === 'title') {
            runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave);
          }
        },
        onResetMeta: () => {
          metaSave = metaMod.resetMetaSave();
          selectedFaction = 'human';
          if (activeView === 'title') {
            runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave);
          }
        },
      });
    });
  }

  // Unlock WebAudio & start queued Title/Map BGM on very first user gesture (PC + iOS Safari)
  const onFirstUserGesture = () => {
    sound.unlock();
    window.removeEventListener?.('pointerdown', onFirstUserGesture);
    window.removeEventListener?.('keydown', onFirstUserGesture);
  };
  window.addEventListener?.('pointerdown', onFirstUserGesture, { passive: true });
  window.addEventListener?.('keydown', onFirstUserGesture);

  const onVisibilityChange = () => {
    sound.setTabHidden(Boolean(document.hidden));
  };
  document.addEventListener?.('visibilitychange', onVisibilityChange);

  // Bootstrap
  showTitleView();
  lastFrame = performance.now();
  rafId = requestAnimationFrame(tick);

  return {
    destroy: () => {
      disposed = true;
      preloadGuard.cancel();
      stageRetryBest.clear();
      if (instantRetryFlashTimer !== null) {
        window.clearTimeout(instantRetryFlashTimer);
        instantRetryFlashTimer = null;
      }
      cancelAnimationFrame(rafId);
      window.removeEventListener?.('keydown', onKeyDown);
      window.removeEventListener?.('pointerdown', onFirstUserGesture);
      window.removeEventListener?.('keydown', onFirstUserGesture);
      document.removeEventListener?.('visibilitychange', onVisibilityChange);
      sound.stopBgm(0.1);
      setRunOverlayActive(false);
      runUI.hide();
      gate.destroy();
      platformCleanup?.();
    },
  };
}
