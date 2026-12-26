import { ALL_ELITE_AFFIX_IDS, getEliteAffixDef } from './affixes';
import { MAPS } from './maps';
import { RELIC_LIST, RELIC_RARITY_META } from './relics';
import { ExpeditionAct, ExpeditionNodeType } from './runTypes';
import { getSpellDef, UNIVERSAL_SPELL_IDS } from './spells';
import { EliteAffixId, RelicId, UniversalSpellId } from './types';

export interface DevToolsCallbacks {
  getUnlockAllNodes: () => boolean;
  onToggleUnlockAllNodes: (enabled: boolean) => void;
  onSwitchAct: (act: ExpeditionAct) => void;
  onJumpNodeType: (act: ExpeditionAct | 'current', type: ExpeditionNodeType) => void;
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
}

export class DevToolsUI {
  private root: HTMLElement;
  private drawer: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private statusLine: HTMLElement;
  private unlockCheckbox: HTMLInputElement;
  private callbacks: DevToolsCallbacks;
  private isOpen = false;

  constructor(root: HTMLElement, callbacks: DevToolsCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'dev-fab-btn';
    this.toggleBtn.title = '打开/收起开发者跳关与测试面板（快捷键 F9）';
    this.toggleBtn.textContent = '🛠 DEV';
    this.toggleBtn.addEventListener('click', () => this.toggle());

    this.drawer = document.createElement('aside');
    this.drawer.className = 'dev-drawer hidden';
    this.drawer.innerHTML = this.buildDrawerHtml();

    this.statusLine = this.drawer.querySelector('.dev-status-line') as HTMLElement;
    this.unlockCheckbox = this.drawer.querySelector('#dev-unlock-all') as HTMLInputElement;

    this.bindDrawerEvents();
    this.root.appendChild(this.toggleBtn);
    this.root.appendChild(this.drawer);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'F9' || (e.ctrlKey && e.shiftKey && e.code === 'KeyD')) {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  public toggle(force?: boolean): void {
    this.isOpen = force !== undefined ? force : !this.isOpen;
    this.drawer.classList.toggle('hidden', !this.isOpen);
    this.toggleBtn.classList.toggle('active', this.isOpen);
    if (this.isOpen) {
      this.unlockCheckbox.checked = this.callbacks.getUnlockAllNodes();
    }
  }

  public setStatus(msg: string): void {
    this.statusLine.textContent = msg;
  }

  private buildDrawerHtml(): string {
    const mapOptions = MAPS.map(
      (m) => `<option value="${m.id}">${m.name} (${m.modeTag})</option>`
    ).join('');

    const affixChecks = ALL_ELITE_AFFIX_IDS.map((id) => {
      const def = getEliteAffixDef(id);
      return `<label class="dev-check-chip"><input type="checkbox" class="dev-affix-chk" value="${id}" /><span>${def.icon} ${def.name}</span></label>`;
    }).join('');

    const spellOptions = UNIVERSAL_SPELL_IDS.map((id) => {
      const def = getSpellDef(id);
      return `<option value="${id}">${def.icon} ${def.name}</option>`;
    }).join('');

    const relicOptions = RELIC_LIST.map((r) => {
      const rm = RELIC_RARITY_META[r.rarity];
      return `<option value="${r.id}">[${rm.label.slice(0, 2)}] ${r.name} · ${r.shortDesc}</option>`;
    }).join('');

    return `
      <div class="dev-drawer-head">
        <span>🛠 开发者测试面板 <small>(F9)</small></span>
        <button type="button" class="dev-close-btn" id="dev-close-btn">✕</button>
      </div>
      <div class="dev-status-line">开发者权限已就绪：可自由跳关、直达 Boss、自选词条与改构筑</div>
      <div class="dev-drawer-body">
        <section class="dev-sec">
          <div class="dev-sec-title">1. 自由跳关与路线图</div>
          <label class="dev-toggle-row">
            <input type="checkbox" id="dev-unlock-all" />
            <span>🔓 路线图全节点自由点击（1F~12F 任意直进）</span>
          </label>
          <div class="dev-btn-grid four">
            <button type="button" class="dev-btn" data-act="1">跳第 1 幕</button>
            <button type="button" class="dev-btn" data-act="2">跳第 2 幕</button>
            <button type="button" class="dev-btn" data-act="3">跳第 3 幕</button>
            <button type="button" class="dev-btn" id="dev-return-map">🗺 回路线图</button>
          </div>
          <div class="dev-btn-grid three">
            <button type="button" class="dev-btn" data-jump-type="elite">⚔ 任意精英</button>
            <button type="button" class="dev-btn" data-jump-type="boss">👑 本幕 Boss</button>
            <button type="button" class="dev-btn accent" id="dev-jump-obsidian">🔥 黑曜暴君</button>
            <button type="button" class="dev-btn" data-jump-type="shop">💰 商队</button>
            <button type="button" class="dev-btn" data-jump-type="camp">🔥 营地</button>
            <button type="button" class="dev-btn" data-jump-type="event">❓ 奇遇</button>
          </div>
        </section>

        <section class="dev-sec">
          <div class="dev-sec-title">2. 自定义测试战（任意图 + 词条）</div>
          <select id="dev-map-select" class="dev-select">${mapOptions}</select>
          <div class="dev-affix-grid">${affixChecks}</div>
          <button type="button" class="dev-btn primary full" id="dev-start-custom">▶ 立即开打自定义测试战</button>
        </section>

        <section class="dev-sec">
          <div class="dev-sec-title">3. 战斗内实时控制</div>
          <div class="dev-btn-grid two">
            <button type="button" class="dev-btn primary" id="dev-win-battle">🏆 一键胜利</button>
            <button type="button" class="dev-btn danger" id="dev-lose-battle">💀 模拟战败</button>
            <button type="button" class="dev-btn" id="dev-zero-cd">⚡ 法术零 CD</button>
            <button type="button" class="dev-btn" id="dev-add-troops">🚩 全据点 +30兵</button>
          </div>
          <div class="dev-btn-grid three">
            <button type="button" class="dev-btn" id="dev-boss-meteor">☄ 暴君陨石</button>
            <button type="button" class="dev-btn" id="dev-boss-shatter">💥 削 1 盾</button>
            <button type="button" class="dev-btn" id="dev-shadow-rain">🔮 暗影箭雨</button>
          </div>
        </section>

        <section class="dev-sec">
          <div class="dev-sec-title">4. 远征构筑与数据修改</div>
          <div class="dev-btn-grid three">
            <button type="button" class="dev-btn" id="dev-add-gold">💰 +500G</button>
            <button type="button" class="dev-btn" id="dev-full-hearts">❤ 回满心</button>
            <button type="button" class="dev-btn" id="dev-max-spells">★ 法术 Lv.3</button>
          </div>
          <div class="dev-inline-row">
            <select id="dev-spell-select" class="dev-select">${spellOptions}</select>
            <button type="button" class="dev-btn" id="dev-swap-spell">换 2 槽技</button>
          </div>
          <div class="dev-inline-row">
            <select id="dev-relic-select" class="dev-select">${relicOptions}</select>
            <button type="button" class="dev-btn" id="dev-add-relic">➕ 圣物</button>
            <button type="button" class="dev-btn danger" id="dev-clear-relics">清空</button>
          </div>
        </section>
      </div>
    `;
  }

  private bindDrawerEvents(): void {
    this.drawer.querySelector('#dev-close-btn')?.addEventListener('click', () => this.toggle(false));

    this.unlockCheckbox.addEventListener('change', () => {
      const enabled = this.unlockCheckbox.checked;
      this.callbacks.onToggleUnlockAllNodes(enabled);
      this.setStatus(enabled ? '已开启路线图全节点自由点击' : '已恢复正常路线图连线限制');
    });

    this.drawer.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = Number(btn.dataset.act) as ExpeditionAct;
        this.callbacks.onSwitchAct(act);
        this.setStatus(`已切换至第 ${act} 幕路线图`);
      });
    });

    this.drawer.querySelector('#dev-return-map')?.addEventListener('click', () => {
      this.callbacks.onReturnToMap();
      this.setStatus('已返回当前幕路线图');
    });

    this.drawer.querySelectorAll<HTMLButtonElement>('[data-jump-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.jumpType as ExpeditionNodeType;
        this.callbacks.onJumpNodeType('current', type);
        this.setStatus(`已跳入当前幕【${btn.textContent?.trim()}】节点`);
      });
    });

    this.drawer.querySelector('#dev-jump-obsidian')?.addEventListener('click', () => {
      this.callbacks.onJumpNodeType(3, 'boss');
      this.setStatus('已直达第 3 幕 12F【黑曜暴君 · 熔岩魔堡】');
    });

    this.drawer.querySelector('#dev-start-custom')?.addEventListener('click', () => {
      const mapSelect = this.drawer.querySelector('#dev-map-select') as HTMLSelectElement;
      const checked = Array.from(
        this.drawer.querySelectorAll<HTMLInputElement>('.dev-affix-chk:checked')
      ).map((el) => el.value as EliteAffixId);
      this.callbacks.onStartCustomBattle(mapSelect.value, checked);
      this.setStatus(`已开启测试战：${mapSelect.options[mapSelect.selectedIndex]?.text ?? mapSelect.value}`);
    });

    this.drawer.querySelector('#dev-win-battle')?.addEventListener('click', () => {
      this.callbacks.onForceBattleResult('victory');
      this.setStatus('已触发战斗一键胜利');
    });
    this.drawer.querySelector('#dev-lose-battle')?.addEventListener('click', () => {
      this.callbacks.onForceBattleResult('defeat');
      this.setStatus('已触发战斗模拟战败');
    });
    this.drawer.querySelector('#dev-zero-cd')?.addEventListener('click', () => {
      this.callbacks.onResetCooldowns();
      this.setStatus('双法术 CD 已清零');
    });
    this.drawer.querySelector('#dev-add-troops')?.addEventListener('click', () => {
      this.callbacks.onGrantBattleTroops(30);
      this.setStatus('己方所有据点已 +30 兵');
    });
    this.drawer.querySelector('#dev-boss-meteor')?.addEventListener('click', () => {
      this.callbacks.onTriggerBossMeteor();
    });
    this.drawer.querySelector('#dev-boss-shatter')?.addEventListener('click', () => {
      this.callbacks.onShatterBossShield();
    });
    this.drawer.querySelector('#dev-shadow-rain')?.addEventListener('click', () => {
      this.callbacks.onTriggerShadowRain();
    });

    this.drawer.querySelector('#dev-add-gold')?.addEventListener('click', () => {
      this.callbacks.onAddGold(500);
      this.setStatus('远征金币 +500G');
    });
    this.drawer.querySelector('#dev-full-hearts')?.addEventListener('click', () => {
      this.callbacks.onHealFullHearts();
      this.setStatus('远征红心已回满');
    });
    this.drawer.querySelector('#dev-max-spells')?.addEventListener('click', () => {
      this.callbacks.onMaxAllSpells();
      this.setStatus('双法术已全部升至满级 Lv.3');
    });
    this.drawer.querySelector('#dev-swap-spell')?.addEventListener('click', () => {
      const sel = this.drawer.querySelector('#dev-spell-select') as HTMLSelectElement;
      this.callbacks.onSwapSlot2Spell(sel.value as UniversalSpellId);
      this.setStatus(`槽位 2 法术已切换为【${sel.options[sel.selectedIndex]?.text}】`);
    });
    this.drawer.querySelector('#dev-add-relic')?.addEventListener('click', () => {
      const sel = this.drawer.querySelector('#dev-relic-select') as HTMLSelectElement;
      this.callbacks.onAddRelic(sel.value as RelicId);
      this.setStatus(`已添加圣物：${sel.options[sel.selectedIndex]?.text}`);
    });
    this.drawer.querySelector('#dev-clear-relics')?.addEventListener('click', () => {
      this.callbacks.onClearRelics();
      this.setStatus('已清空当前所有圣物');
    });
  }
}
