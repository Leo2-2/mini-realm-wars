import './style.css';
import { getEliteAffixDef, renderEliteAffixIconHtml } from './game/affixes';
import { AiCommander } from './game/ai';
import { sound } from './game/audio';
import { DIFFICULTIES, FIXED_DT, NODE_CONFIG } from './game/constants';
import { GameEngine } from './game/engine';
import {
  buildBattleConfig,
  buyShopItem,
  claimReward,
  clearSaveSlot,
  completeBattleVictory,
  enterNode,
  finishEvent,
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
} from './game/expedition';
import { GateTransitionController } from './game/gateTransition';
import { getFactionDef, getTeamVisualForFaction, renderFactionIconHtml } from './game/factions';
import { InputController } from './game/input';
import { MAPS } from './game/maps';
import {
  isFactionUnlocked,
  loadMetaSave,
  MetaSaveState,
  recordBattleVictoryMeta,
  recordDiscoveries,
  recordRunCompletionMeta,
} from './game/meta';
import { getRelicDef, RELIC_RARITY_META, renderRelicSvg } from './game/relics';
import { GameRenderer } from './game/renderer';
import { EXPEDITION_MAX_ACTS, EXPEDITION_MAX_DEPTH } from './game/runData';
import { RunState } from './game/runTypes';
import { RunUIController, TitleScreenView } from './game/runUI';
import { getSpellDef, renderSpellIconHtml, SIGNATURE_SPELL_BY_FACTION } from './game/spells';
import { DifficultyId, EliteAffixId, FactionId, NodeState, RelicId, UniversalSpellId } from './game/types';
import { initMobileLandscapeManager } from './game/viewport';

// DOM refs
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const mapLabelEl = document.getElementById('map-label') as HTMLElement;
const hudDepthEl = document.getElementById('hud-depth') as HTMLElement;
const hudHeartsEl = document.getElementById('hud-hearts') as HTMLElement;
const hudGoldEl = document.getElementById('hud-gold') as HTMLElement;

const statPlayerEl = document.getElementById('stat-player') as HTMLElement;
const statEnemyEl = document.getElementById('stat-enemy') as HTMLElement;
const statEnemy2Wrap = document.getElementById('stat-enemy2-wrap') as HTMLElement;
const statEnemy2El = document.getElementById('stat-enemy2') as HTMLElement;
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
const btnResultMenu = document.getElementById('btn-result-menu') as HTMLButtonElement;
const btnResultRetry = document.getElementById('btn-result-retry') as HTMLButtonElement;

// App State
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

initMobileLandscapeManager();
const appRoot = document.getElementById('app') ?? document.body;
const gate = new GateTransitionController(appRoot);
const engine = new GameEngine(MAPS[0]);
let aiCommanders: AiCommander[] = [];
const renderer = new GameRenderer(canvas);

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  toastTimer = 2.8;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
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
      showToast(`精英词条【${def.name}】：${def.desc}`);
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
        <span class="boss-hud-title">❄ 永冬要塞已攻破</span>
        <span class="boss-hud-sep">·</span>
        <span>暴风雪已消散，清剿残敌即可进入第二幕！</span>
      `;
      return;
    }
    const warning = engine.pendingSpells.find((p) => p.spellId === 'boss_blizzard');
    const frozenCount = engine.frozenRoads.length;
    const statusText = warning
      ? `❄ 暴风雪降临 ${warning.delay.toFixed(1)}s!`
      : frozenCount > 0
        ? `❄ ${frozenCount} 条道路冰封中（残余 ${Math.ceil(engine.frozenRoads[0].remaining)}s）`
        : `❄ 下次暴风雪 ${Math.max(1, Math.ceil(engine.bossBlizzardTimer))}s`;
    bossHudBannerEl.className = `boss-hud-banner is-frost${warning ? ' is-warning' : ''}`;
    bossHudBannerEl.innerHTML = `
      <span class="boss-hud-title">❄ 霜语女王 · 永冬要塞</span>
      <span class="boss-hud-sep">|</span>
      <span>绕后近道与疾风可破冰</span>
      <span class="boss-hud-sep">|</span>
      <span class="boss-hud-meteor">${statusText}</span>
    `;
    return;
  }

  if (engine.bossId === 'void_lord') {
    if (bossCore.team === 'player') {
      bossHudBannerEl.className = 'boss-hud-banner is-broken';
      bossHudBannerEl.innerHTML = `
        <span class="boss-hud-title">🌀 裂隙王座已攻破</span>
        <span class="boss-hud-sep">·</span>
        <span>虚空裂隙永久关闭，清剿残敌即可进入第三幕！</span>
      `;
      return;
    }
    const anchors = engine.nodes.filter((n) => n.isBossAnchor);
    const held = anchors.filter((n) => n.team === 'player').length;
    const activeRift = engine.voidRifts[0];
    const riftText = activeRift
      ? `🌀 裂隙充能 ${activeRift.chargeRemaining.toFixed(1)}s (${activeRift.spawnCount}兵)!`
      : held >= 2
        ? `⚡ 双锚点压制 · ${Math.max(1, Math.ceil(engine.bossRiftTimer))}s后反噬`
        : `🌀 下次裂隙 ${Math.max(1, Math.ceil(engine.bossRiftTimer))}s`;
    bossHudBannerEl.className = `boss-hud-banner is-void${activeRift ? ' is-warning' : ''}`;
    bossHudBannerEl.innerHTML = `
      <span class="boss-hud-title">🌀 虚空领主 · 裂隙王座</span>
      <span class="boss-hud-sep">|</span>
      <span>虚空锚点 <strong>${held}/${anchors.length}</strong>${held >= 2 ? ' (共鸣反噬)' : held === 1 ? ' (涌兵减半)' : ''}</span>
      <span class="boss-hud-sep">|</span>
      <span class="boss-hud-meteor">${riftText}</span>
    `;
    return;
  }

  if (bossCore.team === 'player') {
    bossHudBannerEl.className = 'boss-hud-banner is-broken';
    bossHudBannerEl.innerHTML = `
      <span class="boss-hud-title">👑 熔岩魔堡已攻破</span>
      <span class="boss-hud-sep">·</span>
      <span>黑曜暴君陨石已终止，清剿残敌即可通关！</span>
    `;
    return;
  }

  const layers = bossCore.bossShieldLayers ?? 0;
  const maxLayers = bossCore.bossMaxShieldLayers ?? 3;
  const drPct = Math.round(Math.min(0.75, layers * 0.25) * 100);
  const shieldIcons = layers > 0 ? '🛡'.repeat(layers) : '已粉碎';
  const activeMeteor = engine.pendingSpells.find((p) => p.spellId === 'boss_meteor');
  const meteorText = activeMeteor
    ? `☄ 陨石坠落 ${activeMeteor.delay.toFixed(1)}s!`
    : `☄ 下次陨石 ${Math.max(1, Math.ceil(engine.bossMeteorTimer))}s`;

  bossHudBannerEl.className = `boss-hud-banner${layers === 0 ? ' is-vulnerable' : ''}${activeMeteor ? ' is-warning' : ''}`;
  bossHudBannerEl.innerHTML = `
    <span class="boss-hud-title">👑 黑曜暴君 · 熔岩魔堡</span>
    <span class="boss-hud-sep">|</span>
    <span>黑曜护盾 <strong>${shieldIcons}</strong>${layers > 0 ? ` (${layers}/${maxLayers} · 减伤${drPct}%)` : ' (脆弱)'}</span>
    <span class="boss-hud-sep">|</span>
    <span class="boss-hud-meteor">${meteorText}</span>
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
      showToast(`[${rMeta.label}] ${def.name}：${def.desc}`);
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
  const towerNote =
    node.type === 'tower'
      ? `射程 ${Math.round(engine.getTowerRange(node))} · 射速 ${(cfg.towerFireRate![node.level - 1] * (node.team === 'player' ? engine.getPlayerFactionDef().towerFireRateMult : 1)).toFixed(2)}/秒 · 单箭 ${cfg.towerDamage![node.level - 1]} 伤`
      : '';

  const bossCoreTitle =
    engine.bossId === 'frost_queen'
      ? '❄ 永冬要塞 Lv.3'
      : engine.bossId === 'void_lord'
        ? '🌀 裂隙王座 Lv.3'
        : '👑 熔岩魔堡 Lv.4';
  const bossCoreDesc =
    engine.bossId === 'frost_queen'
      ? '霜语女王核心要塞：每 20 秒释放暴风雪冻结主干道 6 秒（冰雪军团免疫减速）。'
      : engine.bossId === 'void_lord'
        ? '虚空领主核心王座：每 18 秒开启虚空裂隙涌出突袭兵；占领南北双锚点可关闭并反噬重创王座！'
        : '黑曜暴君核心魔堡：产兵极快且附带 3 层黑曜护盾，每 22 秒向驻军最多据点点名延迟陨石。';
  const bossCoreProdBase =
    engine.bossId === 'frost_queen' ? 1.45 : engine.bossId === 'void_lord' ? 1.6 : 1.85;
  const bossCoreNote =
    node.isBossCore && node.team !== 'player' && engine.bossId === 'obsidian_tyrant'
      ? `Lv.4 熔岩魔堡 · 剩余黑曜护盾 ${node.bossShieldLayers ?? 0}/${node.bossMaxShieldLayers ?? 3} 层（减伤 ${Math.round((node.bossShieldLayers ?? 0) * 25)}%），占领南北双符文祭坛可削盾或强攻破盾`
      : '';
  const bossSealNote = node.isBossSealAltar
    ? node.bossSealClaimed
      ? '⚡ 符文削盾祭坛（已触发削盾；同时占领南北双坛可彻底粉碎剩余黑曜护盾）'
      : '⚡ 符文削盾祭坛：首次占领立刻击碎 1 层黑曜护盾，双坛同占彻底粉碎全部护盾！'
    : node.isBossAnchor
      ? '🌀 虚空锚点：单占 1 座使裂隙涌兵减半，同时占领南北双锚点将关闭裂隙并反噬重创裂隙王座！'
      : '';

  nodeInspector.innerHTML = `
    <div class="insp-title">
      <span>${node.isBossCore ? bossCoreTitle : `${cfg.label}${node.type !== 'altar' ? ` Lv.${node.level}` : ''}`}</span>
      <span style="color:${tc.primary};font-size:12px;">● ${tc.name}</span>
    </div>
    <div>${node.isBossCore ? bossCoreDesc : cfg.shortDesc}</div>
    <div class="insp-grid">
      <div class="insp-item">驻军：<strong>${engine.getNodeDisplayTroops(node)} / ${cap}</strong></div>
      <div class="insp-item">产兵：<strong>${node.isBossCore && node.team !== 'player' ? `${(bossCoreProdBase * engine.getTeamProdMult(node.team)).toFixed(1)}/秒` : cfg.prodRates[node.level - 1] > 0 ? `${prod.toFixed(1)}/秒` : '不产兵'}</strong></div>
      <div class="insp-item">防御倍率：<strong>${def.toFixed(2)}x</strong></div>
      <div class="insp-item">升级消耗：<strong>${upCost > 0 ? `${upCost} 兵` : '已满级'}</strong></div>
    </div>
    <div class="insp-note">⚔ 兵种【${u.label}】：血量 ${actualHp} · 攻击 ${actualAtk} · 攻速 ${u.attackSpeed}/秒</div>
    ${bossCoreNote ? `<div class="insp-note">👑 <strong>${bossCoreNote}</strong></div>` : ''}
    ${bossSealNote ? `<div class="insp-note">⚡ <strong>${bossSealNote}</strong></div>` : ''}
    ${towerNote ? `<div class="insp-note">🏹 箭塔火力：<strong>${towerNote}</strong></div>` : ''}
    ${node.type === 'fortress' && !node.isBossCore ? `<div class="insp-note">🏰 城墙反击：<strong>守军反击伤害 +30%</strong></div>` : ''}
    ${buffText ? `<div class="insp-note">⛩ 祭坛光环：<strong>${buffText}</strong></div>` : ''}
    ${node.type === 'spire' ? `<div class="insp-note">✦ 魔导增幅：<strong>CD急速 +${Math.round(cfg.spireHaste![node.level - 1] * (node.team === 'player' ? engine.relics.spireHasteMult : 1) * 100)}% · 法强 +${Math.round(cfg.spirePower![node.level - 1] * 100)}%</strong></div>` : ''}
  `;
  nodeInspector.classList.remove('hidden');
}

const input = new InputController(canvas, engine, {
  onToast: showToast,
  onInspect: renderInspector,
  onSpellArmChange: () => syncSpellsDock(),
});

function triggerSpellButton(idx: number): void {
  const sp = engine.spells[idx];
  if (!sp || activeView !== 'battle') return;
  sound.unlock();
  if (engine.paused) {
    showToast('暂停状态下禁止施法');
    return;
  }
  if (sp.cooldownRemaining > 0.05) {
    showToast(`${sp.name} 冷却中（剩余 ${Math.ceil(sp.cooldownRemaining)} 秒）`);
    return;
  }
  if (sp.targetMode === 'instant') {
    const res = engine.castSpell(sp.id, { x: 640, y: 360 });
    if (res.ok) {
      input.setArmedSpell(null);
      syncSpellsDock();
    } else if (res.msg) {
      showToast(res.msg);
    }
    return;
  }
  if (input.armedSpell === sp.id) {
    input.setArmedSpell(null);
  } else {
    input.setArmedSpell(sp.id);
    const def = getSpellDef(sp.id);
    showToast(`已选中【${sp.name} Lv.${sp.level}】：${def.usageHint}`);
  }
}

interface SpellButtonRefs {
  btn: HTMLButtonElement;
  empTag: HTMLSpanElement;
  cdMask: HTMLDivElement;
  cdText: HTMLDivElement;
}

let renderedSpellsSignature = '';
let spellButtonRefs: SpellButtonRefs[] = [];

function syncSpellsDock(): void {
  const empoweredReady = engine.isNextSpellEmpowered();
  const sig = engine.spells.map((sp) => `${sp.id}:${sp.level}`).join('|');

  // Rebuild DOM only when the equipped spell list or levels actually change;
  // updating in place prevents the 120ms HUD tick from destroying buttons mid-click.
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
          <div class="spell-name">${sp.name} <span class="spell-lv-badge">Lv.${sp.level}</span><span class="spell-emp-tag hidden">✦强化</span> <span class="spell-key">${idx + 1}</span></div>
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
      spellButtonRefs.push({ btn, empTag, cdMask, cdText });
      spellsDock.appendChild(btn);
    });
  }

  engine.spells.forEach((sp, idx) => {
    const refs = spellButtonRefs[idx];
    if (!refs) return;
    const onCd = sp.cooldownRemaining > 0.05;
    const isSel = input.armedSpell === sp.id;
    const showEmp = empoweredReady && !onCd;

    refs.btn.classList.toggle('on-cd', onCd);
    refs.btn.classList.toggle('selected', isSel);
    refs.btn.classList.toggle('empowered-ready', showEmp);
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
  btnPause.textContent = engine.paused ? '▶' : '⏸';
  btnPause.classList.toggle('active', engine.paused);
  pauseBanner.classList.toggle('hidden', !engine.paused);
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
  hudHeartsEl.textContent = `♥ ${run.hearts}/${run.maxHearts}`;
  hudGoldEl.textContent = `💰 ${run.gold}`;
}

function showTitleView(screenOverride?: TitleScreenView): void {
  activeView = 'title';
  engine.paused = true;
  battlePauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  battleRelicsBarEl.classList.add('hidden');
  bossHudBannerEl.classList.add('hidden');
  affixBarEl.classList.add('hidden');
  saveSlots = loadAllSaveSlots();
  activeRun = loadActiveRun();
  if (!isFactionUnlocked(metaSave, selectedFaction)) {
    selectedFaction = 'human';
  }
  runUI.renderTitle(saveSlots, selectedDifficulty, selectedFaction, metaSave, screenOverride);
  runUI.show();
}

function showRunView(feedbackMsg?: string): void {
  if (!activeRun) {
    showTitleView();
    return;
  }
  activeView = 'run';
  engine.paused = true;
  battlePauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  battleRelicsBarEl.classList.add('hidden');
  bossHudBannerEl.classList.add('hidden');
  affixBarEl.classList.add('hidden');
  runUI.renderRunPhase(activeRun, feedbackMsg);
  runUI.show();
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
  const battleCfg = buildBattleConfig(activeRun, node);
  const bp = MAPS.find((m) => m.id === battleCfg.mapId) ?? MAPS[0];

  engine.reset(bp, battleCfg);
  // Hold the castle gate closed until this map's sprites and selected spell VFX are warm.
  await renderer.preloadForBattle(engine);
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
  battlePauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  runUI.hide();

  const diffName = DIFFICULTIES[activeRun.difficulty].name;
  const facDef = getFactionDef(activeRun.faction ?? 'human');
  syncRunHudPill(activeRun);
  mapLabelEl.innerHTML = `${renderFactionIconHtml(facDef.id, 18)}<span>第 ${activeRun.act}/${EXPEDITION_MAX_ACTS} 幕 ${node.depth}F · ${node.title} · ${diffName}AI</span>`;
  statEnemy2Wrap.classList.toggle('hidden', engine.map.enemies.length < 2);
  altarPillEl.classList.add('hidden');
  hastePillEl.classList.add('hidden');

  const pDot = document.querySelector('#top-bar .dot.blue') as HTMLElement | null;
  const eDot = document.querySelector('#top-bar .dot.red') as HTMLElement | null;
  const e2Dot = document.querySelector('#top-bar .dot.orange') as HTMLElement | null;
  if (pDot) {
    pDot.style.background = getTeamVisualForFaction('player', engine.playerFaction, engine.enemyFactions).primary;
  }
  if (eDot) {
    eDot.style.background = getTeamVisualForFaction('enemy1', engine.playerFaction, engine.enemyFactions).primary;
  }
  if (e2Dot) {
    e2Dot.style.background = getTeamVisualForFaction('enemy2', engine.playerFaction, engine.enemyFactions).primary;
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

  renderBattleAffixBar(battleCfg.eliteAffixes ?? []);
  renderBattleRelicsBar(battleCfg.relicIds);
  syncBossHudBanner();
  syncPauseUI();
  syncSpeedUI();
  syncSpellsDock();
  const affixIntro =
    battleCfg.eliteAffixes && battleCfg.eliteAffixes.length > 0
      ? ` · 词条：${battleCfg.eliteAffixes.map((id) => getEliteAffixDef(id).name).join(' / ')}`
      : '';
  showToast(
    battleCfg.bossId === 'frost_queen'
      ? '❄ 第一幕 Boss【霜语女王 · 永冬要塞】：留意每 20 秒暴风雪封道，善用绕后近道与疾风突破！'
      : battleCfg.bossId === 'void_lord'
        ? '🌀 第二幕 Boss【虚空领主 · 裂隙王座】：抢占南北双虚空锚点可关闭裂隙并反噬重创王座！'
        : battleCfg.bossId === 'obsidian_tyrant'
          ? '👑 终局决战【黑曜暴君 · 熔岩魔堡】：夺取南北双符文祭坛削盾，留意 22 秒暴君陨石！'
          : `第 ${activeRun.act}/${EXPEDITION_MAX_ACTS} 幕 ${node.depth}F · ${node.title}${affixIntro}${battleCfg.enemyBoost.label ? `（☠ ${battleCfg.enemyBoost.label}）` : ''}`
  );
}

function showDefeatRetryModal(run: RunState): void {
  const res = engine.result;
  if (!res) return;
  resultShown = true;
  const currentNode = run.currentNodeId
    ? run.nodes.find((n) => n.id === run.currentNodeId) ?? null
    : null;
  const displayDepth = currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, run.depth + 1);

  resultIconEl.textContent = '🛡';
  resultTitleEl.textContent = '防线失守';
  resultSubtitleEl.textContent = `${res.reason}（第 ${run.act}/${EXPEDITION_MAX_ACTS} 幕 ${displayDepth}F · ${engine.map.name} · 已扣除 1 颗远征之心，重打不增加敌军强化）`;
  resultHeartsBadgeEl.textContent = `剩余远征之心：♥ ${run.hearts}/${run.maxHearts}`;
  resultStatsEl.innerHTML = `
    <div class="result-stat-box"><span>战斗用时</span><strong>${formatTime(res.stats.elapsed)}</strong></div>
    <div class="result-stat-box"><span>⚔ 半路拦截击杀</span><strong>${res.stats.roadClashKills}</strong></div>
    <div class="result-stat-box"><span>⚑ 占领据点</span><strong>${res.stats.nodesCaptured}</strong></div>
    <div class="result-stat-box"><span>✦ 释放法术 / 升级</span><strong>${res.stats.spellsCast} / ${res.stats.upgradesDone}</strong></div>
  `;
  resultModal.classList.remove('hidden');
}

function togglePause(): void {
  if (
    activeView !== 'battle' ||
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

const runUI = new RunUIController(runShell, {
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
    btnMute.textContent = sound.muted ? '🔇' : '🔊';
    return sound.muted;
  },
  getMuted: () => sound.muted,
  onGateTransition: (swap) => {
    sound.unlock();
    gate.run(swap);
  },
  onStartNewRunInSlot: (slot: SaveSlotIndex, diff, faction) => {
    sound.unlock();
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
  onContinueSaveSlot: (slot: SaveSlotIndex) => {
    sound.unlock();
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
    activeRun = null;
    saveSlots = loadAllSaveSlots();
    gate.run(() => {
      showTitleView('menu');
    });
  },
});

// Battle HUD & Modal Button Bindings
btnMenu.addEventListener('click', () => {
  if (activeView !== 'battle') return;
  engine.paused = true;
  input.setArmedSpell(null);
  syncPauseUI();
  if (activeRun) {
    const currentNode = activeRun.currentNodeId
      ? activeRun.nodes.find((n) => n.id === activeRun!.currentNodeId) ?? null
      : null;
    const displayDepth = currentNode?.depth ?? Math.min(EXPEDITION_MAX_DEPTH, activeRun.depth + 1);
    pauseModalMetaEl.textContent = `第 ${activeRun.act}/${EXPEDITION_MAX_ACTS} 幕 ${displayDepth}F · ${currentNode?.title ?? engine.map.name} · 剩余 ♥ ${activeRun.hearts}/${activeRun.maxHearts}`;
  }
  battlePauseModal.classList.remove('hidden');
});

btnPauseResume.addEventListener('click', () => {
  battlePauseModal.classList.add('hidden');
  engine.paused = false;
  syncPauseUI();
});

btnPauseSurrender.addEventListener('click', () => {
  if (!activeRun || activeRun.phase !== 'battle') return;
  battlePauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  activeRun = handleBattleDefeat(activeRun, { ...engine.stats });
  syncRunHudPill(activeRun);

  if (activeRun.hearts > 0) {
    const heartsLeft = activeRun.hearts;
    const maxHearts = activeRun.maxHearts;
    gate.run(async () => {
      await startBattleForCurrentNode();
      showToast(
        `已投降撤退，扣除 1 颗远征之心（剩余 ♥ ${heartsLeft}/${maxHearts}），重新布阵！`
      );
    });
  } else {
    const doneMeta = recordRunCompletionMeta(metaSave, {
      faction: activeRun.faction ?? 'human',
      difficulty: activeRun.difficulty,
      won: false,
      hearts: 0,
      maxHearts: activeRun.maxHearts,
      relicIds: activeRun.relics,
      spellIds: activeRun.equippedSpells,
    });
    metaSave = doneMeta.meta;
    gate.run(() => {
      showRunView();
      showMetaNotices(doneMeta.notices);
    });
  }
});

btnPauseTitle.addEventListener('click', () => {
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
  btnMute.textContent = sound.muted ? '🔇' : '🔊';
});

btnResultRetry.addEventListener('click', () => {
  resultModal.classList.add('hidden');
  gate.run(() => startBattleForCurrentNode());
});

btnResultMenu.addEventListener('click', () => {
  resultModal.classList.add('hidden');
  gate.run(() => {
    showTitleView('menu');
  });
});

// Keyboard conveniences strictly gated on activeView === 'battle'
window.addEventListener('keydown', (e) => {
  if (activeView !== 'battle') return;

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

  if (pauseModalOpen || resultModalOpen) return;

  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  } else if (e.key === '1' || e.key === '2') {
    const idx = Number(e.key) - 1;
    triggerSpellButton(idx);
  }
});

// Main fixed-timestep game loop
let lastFrame = performance.now();
let accumulator = 0;
let hudTick = 0;

function tick(now: number): void {
  const realDt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (toastTimer > 0) {
    toastTimer -= realDt;
    if (toastTimer <= 0) toastEl.classList.add('hidden');
  }

  const inBattle = activeView === 'battle';
  const pauseModalOpen = !battlePauseModal.classList.contains('hidden');
  const resultModalOpen = !resultModal.classList.contains('hidden');

  if (inBattle) {
    input.update(realDt);
  }

  if (inBattle && !pauseModalOpen && !resultModalOpen && !engine.paused && !engine.result) {
    accumulator += realDt * engine.speedMult;
    while (accumulator >= FIXED_DT) {
      engine.step(FIXED_DT);
      for (const ai of aiCommanders) {
        ai.update(engine, FIXED_DT);
      }
      accumulator -= FIXED_DT;
    }
  }

  if (inBattle) {
    renderer.render(canvas, engine, input, realDt);

    hudTick += realDt;
    if (hudTick >= 0.12) {
      hudTick = 0;
      statPlayerEl.textContent = String(engine.getTeamTotalTroops('player'));
      statEnemyEl.textContent = String(engine.getTeamTotalTroops('enemy1'));
      if (engine.map.enemies.length >= 2) {
        statEnemy2El.textContent = String(engine.getTeamTotalTroops('enemy2'));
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
            const battleMeta = recordBattleVictoryMeta(
              metaSave,
              engine.result.stats,
              activeRun.relics,
              activeRun.equippedSpells
            );
            metaSave = battleMeta.meta;
            activeRun = completeBattleVictory(activeRun, engine.result.stats);
            const allNotices = [...battleMeta.notices];
            if (activeRun.phase === 'summary' && activeRun.outcome === 'victory') {
              const runMeta = recordRunCompletionMeta(metaSave, {
                faction: activeRun.faction ?? 'human',
                difficulty: activeRun.difficulty,
                won: true,
                hearts: activeRun.hearts,
                maxHearts: activeRun.maxHearts,
                relicIds: activeRun.relics,
                spellIds: activeRun.equippedSpells,
              });
              metaSave = runMeta.meta;
              allNotices.push(...runMeta.notices);
            }
            gate.run(() => {
              showRunView();
              showMetaNotices(allNotices);
            });
          }
        } else {
          if (activeRun) {
            activeRun = handleBattleDefeat(activeRun, engine.result.stats);
            syncRunHudPill(activeRun);
            if (activeRun.hearts > 0) {
              showDefeatRetryModal(activeRun);
            } else {
              const runMeta = recordRunCompletionMeta(metaSave, {
                faction: activeRun.faction ?? 'human',
                difficulty: activeRun.difficulty,
                won: false,
                hearts: 0,
                maxHearts: activeRun.maxHearts,
                relicIds: activeRun.relics,
                spellIds: activeRun.equippedSpells,
              });
              metaSave = runMeta.meta;
              gate.run(() => {
                showRunView();
                showMetaNotices(runMeta.notices);
              });
            }
          }
        }
      }
    }
  }

  requestAnimationFrame(tick);
}

// Local-development-only QA / Jump-Stage Panel (loaded optionally only when present in local dev; stripped in production & excluded from repo)
if (import.meta.env.DEV) {
  interface LocalDevToolsCallbacks {
    getUnlockAllNodes: () => boolean;
    onToggleUnlockAllNodes: (enabled: boolean) => void;
    onSwitchAct: (act: 1 | 2 | 3) => void;
    onJumpNodeType: (act: 1 | 2 | 3 | 'current', type: 'battle' | 'elite' | 'event' | 'camp' | 'shop' | 'boss') => void;
    onStartCustomBattle: (mapId: string, affixes: EliteAffixId[]) => void;
    onForceBattleResult: (outcome: 'victory' | 'defeat') => void;
    onResetCooldowns: () => void;
    onGrantBattleTroops: (amount: number) => void;
    onTriggerBossMeteor: () => void;
    onShatterBossShield: () => void;
    onTriggerShadowRain: () => void;
    onAddGold: (amount: number) => void;
    onHealFullHearts: () => void;
    onMaxAllSpells: () => void;
    onReturnToMap: () => void;
    onSwapSlot2Spell: (spellId: UniversalSpellId) => void;
    onAddRelic: (relicId: RelicId) => void;
    onClearRelics: () => void;
    onUnlockAllMeta: () => void;
    onResetMeta: () => void;
  }
  interface LocalDevToolsModule {
    DevToolsUI: new (
      root: HTMLElement,
      callbacks: LocalDevToolsCallbacks
    ) => { setStatus: (msg: string) => void };
  }

  const devModules = import.meta.glob('./game/devUI.ts');
  const loadDevUI = devModules['./game/devUI.ts'] as (() => Promise<LocalDevToolsModule>) | undefined;
  if (loadDevUI) {
    void Promise.all([
      loadDevUI(),
      import('./game/expedition'),
      import('./game/meta'),
    ]).then(([{ DevToolsUI }, expMod, metaMod]) => {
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
          const run = ensureDevRun();
          activeRun = expMod.devSwitchAct(run, act);
          gate.run(() => {
            showRunView();
          });
        },
        onJumpNodeType: (act, type) => {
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
}

// Bootstrap: the title screen and render loop start immediately; battle assets are warmed per map.
showTitleView();
// syncSpellsDock() is deferred until a battle starts.
lastFrame = performance.now();
requestAnimationFrame(tick);
