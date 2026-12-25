import './style.css';
import { AiCommander } from './game/ai';
import { sound } from './game/audio';
import { DIFFICULTIES, FIXED_DT, NODE_CONFIG, TEAM_COLORS, UNIT_STATS_BY_TEAM } from './game/constants';
import { GameEngine } from './game/engine';
import { InputController } from './game/input';
import { MAPS } from './game/maps';
import { GameRenderer } from './game/renderer';
import { sprites } from './game/sprites';
import { DifficultyId, NodeState } from './game/types';

// DOM refs
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const mapLabelEl = document.getElementById('map-label') as HTMLElement;
const statPlayerEl = document.getElementById('stat-player') as HTMLElement;
const statEnemyEl = document.getElementById('stat-enemy') as HTMLElement;
const statEnemy2Wrap = document.getElementById('stat-enemy2-wrap') as HTMLElement;
const statEnemy2El = document.getElementById('stat-enemy2') as HTMLElement;
const statTimerEl = document.getElementById('stat-timer') as HTMLElement;
const hastePillEl = document.getElementById('haste-pill') as HTMLElement;
const statHasteEl = document.getElementById('stat-haste') as HTMLElement;

const btnSpeed = document.getElementById('btn-speed') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;
const btnResumeInline = document.getElementById('btn-resume-inline') as HTMLButtonElement;
const pauseBanner = document.getElementById('pause-banner') as HTMLElement;
const nodeInspector = document.getElementById('node-inspector') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;
const spellsDock = document.getElementById('spells-dock') as HTMLElement;

const menuModal = document.getElementById('menu-modal') as HTMLElement;
const btnCloseMenu = document.getElementById('btn-close-menu') as HTMLButtonElement;
const mapSelectorEl = document.getElementById('map-selector') as HTMLElement;
const diffSelectorEl = document.getElementById('diff-selector') as HTMLElement;
const diffDescEl = document.getElementById('diff-desc') as HTMLElement;
const btnStartBattle = document.getElementById('btn-start-battle') as HTMLButtonElement;

const resultModal = document.getElementById('result-modal') as HTMLElement;
const resultIconEl = document.getElementById('result-icon') as HTMLElement;
const resultTitleEl = document.getElementById('result-title') as HTMLElement;
const resultSubtitleEl = document.getElementById('result-subtitle') as HTMLElement;
const resultStatsEl = document.getElementById('result-stats') as HTMLElement;
const btnResultMenu = document.getElementById('btn-result-menu') as HTMLButtonElement;
const btnResultRetry = document.getElementById('btn-result-retry') as HTMLButtonElement;

// App State
let selectedMapId = MAPS[0].id;
let selectedDifficulty: DifficultyId = 'standard';
let battleStartedOnce = false;
let resultShown = false;
let toastTimer = 0;

let engine = new GameEngine(MAPS[0]);
let aiCommanders: AiCommander[] = [];
const renderer = new GameRenderer(canvas);

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  toastTimer = 2.0;
}

function renderInspector(node: NodeState | null): void {
  if (!node) {
    nodeInspector.classList.add('hidden');
    return;
  }
  const cfg = NODE_CONFIG[node.type];
  const tc = TEAM_COLORS[node.team];
  const u = UNIT_STATS_BY_TEAM[node.team];
  const prod = cfg.prodRates[node.level - 1];
  const cap = cfg.caps[node.level - 1];
  const def = engine.getNodeDefenseMult(node);
  const upCost = engine.getUpgradeCost(node);
  const buffText =
    node.type === 'altar' && node.altarBuff
      ? node.altarBuff === 'attack'
        ? '全军攻击 +15%'
        : node.altarBuff === 'speed'
          ? '全军移速 +20%'
          : '全营地产兵 +20%'
      : '';

  nodeInspector.innerHTML = `
    <div class="insp-title">
      <span>${cfg.label}${node.type !== 'altar' ? ` Lv.${node.level}` : ''}</span>
      <span style="color:${tc.primary};font-size:12px;">● ${tc.name}</span>
    </div>
    <div>${cfg.shortDesc}</div>
    <div class="insp-grid">
      <div class="insp-item">驻军：<strong>${engine.getNodeDisplayTroops(node)} / ${cap}</strong></div>
      <div class="insp-item">产兵：<strong>${prod > 0 ? `${prod.toFixed(1)}/秒` : '不产兵'}</strong></div>
      <div class="insp-item">防御倍率：<strong>${def.toFixed(2)}x</strong></div>
      <div class="insp-item">升级消耗：<strong>${upCost > 0 ? `${upCost} 兵` : '已满级'}</strong></div>
    </div>
    <div class="insp-note">⚔ 兵种【${u.label}】：血量 ${u.maxHp} · 攻击 ${u.attack} · 攻速 ${u.attackSpeed}/秒</div>
    ${buffText ? `<div class="insp-note">✦ 祭坛光环：<strong>${buffText}</strong></div>` : ''}
    ${node.type === 'spire' ? `<div class="insp-note">✦ 冷却急速：<strong>+${Math.round(cfg.spireHaste![node.level - 1] * 100)}%</strong></div>` : ''}
  `;
  nodeInspector.classList.remove('hidden');
}

const input = new InputController(canvas, engine, {
  onToast: showToast,
  onInspect: renderInspector,
  onSpellArmChange: () => syncSpellsDock(),
});

function syncSpellsDock(): void {
  spellsDock.innerHTML = '';
  engine.spells.forEach((sp, idx) => {
    const btn = document.createElement('button');
    const onCd = sp.cooldownRemaining > 0.05;
    const isSel = input.armedSpell === sp.id;
    btn.className = `spell-btn${onCd ? ' on-cd' : ''}${isSel ? ' selected' : ''}`;
    const cdRatio = onCd ? Math.min(1, sp.cooldownRemaining / sp.baseCooldown) : 0;

    btn.innerHTML = `
      <div class="spell-icon" style="background:${sp.color}33">${sp.icon}</div>
      <div class="spell-meta">
        <div class="spell-name">${sp.name} <span class="spell-key">${idx + 1}</span></div>
        <div class="spell-sub">${sp.shortDesc}</div>
      </div>
      ${onCd ? `<div class="spell-cd-mask" style="transform:scaleY(${cdRatio})"></div><div class="spell-cd-text">${Math.ceil(sp.cooldownRemaining)}s</div>` : ''}
    `;

    btn.addEventListener('click', () => {
      sound.unlock();
      if (engine.paused) {
        showToast('暂停状态下禁止施法');
        return;
      }
      if (sp.cooldownRemaining > 0.05) {
        showToast(`${sp.name} 冷却中（剩余 ${Math.ceil(sp.cooldownRemaining)} 秒）`);
        return;
      }
      if (input.armedSpell === sp.id) {
        input.setArmedSpell(null);
      } else {
        input.setArmedSpell(sp.id);
        showToast(
          sp.targetMode === 'friendly_node'
            ? `已选中【${sp.name}】：点击任意己方据点释放`
            : `已选中【${sp.name}】：点击战场目标区域释放`
        );
      }
    });
    spellsDock.appendChild(btn);
  });
}

function buildMenuOptions(): void {
  mapSelectorEl.innerHTML = '';
  for (const m of MAPS) {
    const card = document.createElement('button');
    card.className = `choice-card${m.id === selectedMapId ? ' active' : ''}`;
    card.innerHTML = `
      <div class="choice-title">
        <span>${m.name}</span>
        <span class="choice-tag">${m.modeTag}</span>
      </div>
      <div class="choice-sub">${m.description}</div>
    `;
    card.addEventListener('click', () => {
      selectedMapId = m.id;
      buildMenuOptions();
    });
    mapSelectorEl.appendChild(card);
  }

  diffSelectorEl.innerHTML = '';
  const diffList: DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
  for (const id of diffList) {
    const d = DIFFICULTIES[id];
    const card = document.createElement('button');
    card.className = `choice-card${id === selectedDifficulty ? ' active' : ''}`;
    card.innerHTML = `
      <div class="choice-title">
        <span>${d.name}</span>
        <span class="choice-tag">${d.badge}</span>
      </div>
      <div class="choice-sub">${d.summary}</div>
    `;
    card.addEventListener('click', () => {
      selectedDifficulty = id;
      buildMenuOptions();
    });
    diffSelectorEl.appendChild(card);
  }

  diffDescEl.textContent = `【${DIFFICULTIES[selectedDifficulty].name}】${DIFFICULTIES[selectedDifficulty].detail}`;
}

function startBattle(): void {
  sound.unlock();
  const bp = MAPS.find((m) => m.id === selectedMapId) ?? MAPS[0];
  engine.reset(bp);
  input.setEngine(engine);
  aiCommanders = bp.enemies.map((e) => new AiCommander(e.team, e.personality, selectedDifficulty));

  battleStartedOnce = true;
  resultShown = false;
  menuModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  btnCloseMenu.classList.remove('hidden');

  const diffName = DIFFICULTIES[selectedDifficulty].name;
  mapLabelEl.textContent = `${bp.name} · ${bp.modeTag} · ${diffName}AI`;
  statEnemy2Wrap.classList.toggle('hidden', bp.enemies.length < 2);
  syncPauseUI();
  syncSpeedUI();
  syncSpellsDock();
  showToast(`开战！当前为【${diffName}】纯操作 AI（零数值加成）`);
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

function togglePause(): void {
  if (!battleStartedOnce || engine.result || !menuModal.classList.contains('hidden')) return;
  engine.paused = !engine.paused;
  if (engine.paused) input.setArmedSpell(null);
  syncPauseUI();
}

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function showResultModal(): void {
  const res = engine.result;
  if (!res) return;
  resultShown = true;
  const win = res.outcome === 'victory';
  resultIconEl.textContent = win ? '🏆' : '🛡';
  resultTitleEl.textContent = win ? '战役大捷！' : '防线失守';
  resultSubtitleEl.textContent = `${res.reason}（${engine.map.name} · ${DIFFICULTIES[selectedDifficulty].name}AI）`;
  resultStatsEl.innerHTML = `
    <div class="result-stat-box"><span>战斗用时</span><strong>${formatTime(res.stats.elapsed)}</strong></div>
    <div class="result-stat-box"><span>⚔ 半路拦截击杀</span><strong>${res.stats.roadClashKills}</strong></div>
    <div class="result-stat-box"><span>⚑ 占领据点</span><strong>${res.stats.nodesCaptured}</strong></div>
    <div class="result-stat-box"><span>✦ 释放法术 / 升级</span><strong>${res.stats.spellsCast} / ${res.stats.upgradesDone}</strong></div>
  `;
  resultModal.classList.remove('hidden');
}

// Button bindings
btnStartBattle.addEventListener('click', startBattle);
btnCloseMenu.addEventListener('click', () => {
  menuModal.classList.add('hidden');
  engine.paused = false;
  syncPauseUI();
});
btnMenu.addEventListener('click', () => {
  engine.paused = true;
  syncPauseUI();
  buildMenuOptions();
  menuModal.classList.remove('hidden');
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
btnResultRetry.addEventListener('click', startBattle);
btnResultMenu.addEventListener('click', () => {
  resultModal.classList.add('hidden');
  buildMenuOptions();
  menuModal.classList.remove('hidden');
});

// Keyboard conveniences for PC (100% optional, mobile works identically without them)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  } else if (e.code === 'Escape') {
    input.setArmedSpell(null);
    input.inspectedNodeId = null;
    renderInspector(null);
  } else if (e.key === '1' || e.key === '2' || e.key === '3') {
    const idx = Number(e.key) - 1;
    const sp = engine.spells[idx];
    if (sp && !engine.paused && sp.cooldownRemaining <= 0.05) {
      input.setArmedSpell(input.armedSpell === sp.id ? null : sp.id);
    }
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

  // Input hover timers run in real time (not slowed by 2x or stopped weirdly)
  input.update(realDt);

  const menuOpen = !menuModal.classList.contains('hidden');
  if (battleStartedOnce && !menuOpen && !engine.paused && !engine.result) {
    accumulator += realDt * engine.speedMult;
    while (accumulator >= FIXED_DT) {
      engine.step(FIXED_DT);
      for (const ai of aiCommanders) {
        ai.update(engine, FIXED_DT);
      }
      accumulator -= FIXED_DT;
    }
  }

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
    if (haste > 0) {
      hastePillEl.classList.remove('hidden');
      statHasteEl.textContent = `CD加速 +${Math.round(haste * 100)}%`;
    } else {
      hastePillEl.classList.add('hidden');
    }

    syncSpellsDock();

    if (input.inspectedNodeId) {
      renderInspector(engine.nodeMap.get(input.inspectedNodeId) ?? null);
    }
    if (engine.result && !resultShown) {
      showResultModal();
    }
  }

  requestAnimationFrame(tick);
}

// Bootstrap
buildMenuOptions();
syncSpellsDock();
sprites.loadAll().then(() => {
  requestAnimationFrame(tick);
});
