import { ALL_ELITE_AFFIX_IDS, getEliteAffixDef, getEliteAffixIconUrl } from './affixes';
import { sound } from './audio';
import type { ViewportProfile } from './contracts';
import {
  AFFIX_LORE,
  BOSS_LORE_LIST,
  BUILDING_LORE,
  FACTION_LORE,
  MEDAL_LORE,
  RELIC_LORE,
  SPELL_LORE,
  UNIT_LORE,
  UnitCodexId,
} from './codexData';
import {
  ALTAR_ATTACK_BONUS,
  ALTAR_PROD_BONUS,
  ALTAR_SPEED_ASPD_BONUS,
  ALTAR_SPEED_BONUS,
  DIFFICULTIES,
  FORTRESS_RETALIATION_BONUS,
  NODE_CONFIG,
  UNIT_STATS_BY_TEAM,
} from './constants';
import {
  ALL_FACTION_IDS,
  getFactionDef,
  getFactionIconUrl,
  renderCrownIconHtml,
  renderFactionIconHtml,
} from './factions';
import {
  getFactionUnlockProgress,
  getMedalIconUrl,
  isFactionUnlocked,
  MEDAL_DEFINITIONS,
  MetaSaveState,
} from './meta';
import { getRelicDef, getRelicsByRarity, RELIC_LIST, RELIC_RARITY_META } from './relics';
import { ALL_SPELL_IDS, getSpellDef, getSpellIconUrl, getSpellSpec } from './spells';
import { BossId, DifficultyId, EliteAffixId, FactionId, NodeType, RelicId, SpellId } from './types';
import { MedalId } from './meta';
import { renderUiIconHtml, type UiIconId } from './uiIcons';

export type CodexChapterId =
  | 'factions'
  | 'units'
  | 'buildings'
  | 'spells'
  | 'relics'
  | 'bosses'
  | 'medals';

interface RenderedSpread {
  chapter: CodexChapterId;
  chapterTitle: string;
  leftTitle: string;
  rightTitle: string;
  leftHtml: string;
  rightHtml: string;
  leftFooter: string;
  rightFooter: string;
}

interface GalleryTileSpec {
  chapter: CodexChapterId;
  entryKey: string;
  name: string;
  imgSrc: string;
  badge?: string;
  accent?: string;
  locked?: boolean;
  earned?: boolean;
  rarityClass?: string;
  sizeClass?: 'xl' | 'lg' | 'md';
  terrainBg?: string;
}

const DIFF_ORDER: readonly DifficultyId[] = ['casual', 'standard', 'hard', 'master'];
const BUILDING_ORDER: readonly NodeType[] = ['camp', 'tower', 'fortress', 'spire', 'altar'];
const UNIT_ORDER: readonly UnitCodexId[] = [
  'human',
  'elf',
  'orc',
  'undead',
  'boss_frost',
  'boss_void',
  'boss_obsidian',
  'neutral',
];

const FACTION_BLD_KEY: Record<FactionId, string> = {
  human: 'player',
  elf: 'elf',
  orc: 'orc',
  undead: 'undead',
};

const FACTION_TERRAIN_BG: Record<FactionId, string> = {
  human: 'sprites/terrain/grass_meadow.webp',
  elf: 'sprites/terrain/grass_meadow.webp',
  orc: 'sprites/terrain/grass_autumn.webp',
  undead: 'sprites/terrain/grass_highland.webp',
};

const SPELL_VFX_ART: Partial<Record<SpellId, string>> = {
  meteor: 'sprites/vfx/meteor_rock.webp',
  frost_nova: 'sprites/vfx/ice_cluster.webp',
  thorns: 'sprites/vfx/thorns_barricade.webp',
  void_teleport: 'sprites/vfx/rune_void_portal.webp',
  harvest_horn: 'sprites/vfx/harvest_emblem.webp',
  chain_lightning: 'sprites/vfx/thunder_strike.webp',
  holy_heal: 'sprites/vfx/rune_holy_heal.webp',
  raise_dead: 'sprites/vfx/rune_necro_circle.webp',
};

const SPELL_TARGET_LABEL: Record<string, string> = {
  friendly_node: '点选己方据点',
  any_point: '点选战场任意区域',
  enemy_or_point: '点选敌方据点或区域',
  road_edge: '点选并自动吸附道路',
  two_nodes: '点选或拖拽起点→终点据点',
  instant: '点击按钮全图瞬发',
};

// ===================== Layer 1: Avatar-Only Gallery Tiles =====================

function renderAvatarGridHtml(tiles: GalleryTileSpec[], cols: 2 | 3, hintText?: string): string {
  return `
    <div class="gallery-page-wrap">
      <div class="gallery-avatar-grid cols-${cols}">
        ${tiles
          .map((t) => {
            const cls = [
              'codex-avatar-tile',
              t.sizeClass ? `tile-${t.sizeClass}` : 'tile-md',
              t.locked ? 'is-locked' : '',
              t.earned ? 'is-earned' : '',
              t.rarityClass ? t.rarityClass : '',
            ]
              .filter(Boolean)
              .join(' ');
            const bgStyle = t.terrainBg
              ? `background-image:url('${t.terrainBg}');`
              : '';
            const accentStyle = t.accent ? `--tile-accent:${t.accent};` : '';
            return `
              <button
                type="button"
                class="${cls}"
                data-chapter="${t.chapter}"
                data-entry="${t.entryKey}"
                style="${accentStyle}"
                title="点击查看「${t.name}」详细图鉴与背景"
              >
                <div class="avatar-portrait-frame${t.terrainBg ? ' has-terrain' : ''}" style="${bgStyle}">
                  <img src="${t.imgSrc}" alt="${t.name}" draggable="false" />
                  ${t.locked ? `<span class="avatar-lock-pill">${renderUiIconHtml('lock', 13, '未解锁')}</span>` : ''}
                  ${t.badge ? `<span class="avatar-corner-badge">${t.badge}</span>` : ''}
                </div>
                <span class="avatar-tile-name">${t.name}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      ${hintText ? `<div class="gallery-sub-hint">${hintText}</div>` : ''}
    </div>
  `;
}

function buildGallerySpreads(meta: MetaSaveState): RenderedSpread[] {
  const factionTiles: GalleryTileSpec[] = ALL_FACTION_IDS.map((f) => {
    const def = getFactionDef(f);
    const unlocked = isFactionUnlocked(meta, f);
    const crownCnt = Object.values(meta.factionCrowns[f]).filter(Boolean).length;
    return {
      chapter: 'factions',
      entryKey: f,
      name: def.name,
      imgSrc: getFactionIconUrl(f),
      badge: unlocked ? `<span class="inline-icon-label">${renderUiIconHtml('crown', 12)}<span>${crownCnt}/4</span></span>` : '未解锁',
      accent: def.visual.primary,
      locked: !unlocked,
      earned: crownCnt > 0,
      sizeClass: 'xl',
      terrainBg: FACTION_TERRAIN_BG[f],
    };
  });

  const kingdomUnitTiles: GalleryTileSpec[] = ALL_FACTION_IDS.map((f) => {
    const def = getFactionDef(f);
    const unlocked = isFactionUnlocked(meta, f);
    return {
      chapter: 'units',
      entryKey: f,
      name: def.unitStats.label,
      imgSrc: `sprites/units/${def.unitSpriteKey}_1.webp`,
      badge: def.name.slice(0, 2),
      accent: def.visual.primary,
      locked: !unlocked,
      sizeClass: 'lg',
      terrainBg: FACTION_TERRAIN_BG[f],
    };
  });

  const enemyUnitTiles: GalleryTileSpec[] = [
    {
      chapter: 'units',
      entryKey: 'boss_frost',
      name: '永冬冰卫',
      imgSrc: 'sprites/units/boss_frost_1.webp',
      badge: meta.bossesDefeated.includes('frost_queen') ? `<span class="inline-icon-label">${renderUiIconHtml('check', 12)}<span>幕1</span></span>` : '幕1',
      accent: '#38bdf8',
      earned: meta.bossesDefeated.includes('frost_queen'),
      sizeClass: 'lg',
      terrainBg: 'sprites/terrain/grass_boss_frost.webp',
    },
    {
      chapter: 'units',
      entryKey: 'boss_void',
      name: '虚空掠夺者',
      imgSrc: 'sprites/units/boss_void_1.webp',
      badge: meta.bossesDefeated.includes('void_lord') ? `<span class="inline-icon-label">${renderUiIconHtml('check', 12)}<span>幕2</span></span>` : '幕2',
      accent: '#a855f7',
      earned: meta.bossesDefeated.includes('void_lord'),
      sizeClass: 'lg',
      terrainBg: 'sprites/terrain/grass_boss_void.webp',
    },
    {
      chapter: 'units',
      entryKey: 'boss_obsidian',
      name: '黑曜魔卫',
      imgSrc: 'sprites/units/boss_obsidian_1.webp',
      badge: meta.bossesDefeated.includes('obsidian_tyrant') ? `<span class="inline-icon-label">${renderUiIconHtml('check', 12)}<span>幕3</span></span>` : '幕3',
      accent: '#f97316',
      earned: meta.bossesDefeated.includes('obsidian_tyrant'),
      sizeClass: 'lg',
      terrainBg: 'sprites/terrain/grass_boss_obsidian.webp',
    },
    {
      chapter: 'units',
      entryKey: 'neutral',
      name: '中立守卫',
      imgSrc: 'sprites/buildings/fortress_neutral_lv2.webp',
      badge: '无主驻防',
      accent: '#8d949e',
      sizeClass: 'lg',
      terrainBg: 'sprites/terrain/grass_meadow.webp',
    },
  ];

  const buildingThumb: Record<NodeType, string> = {
    camp: 'sprites/buildings/camp_player_lv3.webp',
    tower: 'sprites/buildings/tower_base_lv3.webp',
    fortress: 'sprites/buildings/fortress_player_lv3.webp',
    spire: 'sprites/buildings/spire_base_lv3.webp',
    altar: 'sprites/buildings/altar_attack.webp',
  };

  const buildingTiles: GalleryTileSpec[] = BUILDING_ORDER.map((t) => ({
    chapter: 'buildings',
    entryKey: `bld:${t}`,
    name: NODE_CONFIG[t].label,
    imgSrc: buildingThumb[t],
    badge: t === 'altar' ? '三系光环' : 'Lv.1~3',
    accent: '#c28024',
    sizeClass: 'md',
    terrainBg: 'sprites/terrain/grass_meadow.webp',
  }));

  const affixTiles: GalleryTileSpec[] = ALL_ELITE_AFFIX_IDS.map((id) => {
    const def = getEliteAffixDef(id);
    return {
      chapter: 'buildings',
      entryKey: `affix:${id}`,
      name: def.name,
      imgSrc: getEliteAffixIconUrl(id),
      badge: '精英词条',
      accent: def.color,
      sizeClass: 'lg',
    };
  });

  const spellTiles: GalleryTileSpec[] = ALL_SPELL_IDS.map((id) => {
    const def = getSpellDef(id);
    const seen = meta.discoveredSpells.includes(id);
    return {
      chapter: 'spells',
      entryKey: id,
      name: def.name,
      imgSrc: getSpellIconUrl(id),
      badge: def.isSignature ? '招牌' : `CD ${def.levels[1].baseCooldown}s`,
      accent: def.color,
      locked: !seen,
      sizeClass: 'md',
    };
  });

  const makeRelicTile = (r: (typeof RELIC_LIST)[number], sizeClass: 'md' | 'lg' = 'md'): GalleryTileSpec => {
    const seen = meta.discoveredRelics.includes(r.id);
    return {
      chapter: 'relics',
      entryKey: r.id,
      name: r.name,
      imgSrc: `sprites/relics/${r.id}.webp`,
      badge: seen ? undefined : '未发现',
      rarityClass: `rarity-${r.rarity}`,
      locked: !seen,
      sizeClass,
    };
  };

  const commonRelicTiles = getRelicsByRarity('common').map((r) => makeRelicTile(r, 'md'));
  const rareRelicTiles = getRelicsByRarity('rare').map((r) => makeRelicTile(r, 'md'));
  const legendaryRelicTiles = getRelicsByRarity('legendary').map((r) => makeRelicTile(r, 'md'));

  const bossTiles: GalleryTileSpec[] = BOSS_LORE_LIST.map((b, idx) => {
    const defeated = meta.bossesDefeated.includes(b.id);
    return {
      chapter: 'bosses',
      entryKey: b.id,
      name: b.titleShort,
      imgSrc: b.coreImg,
      badge: defeated ? `<span class="inline-icon-label">${renderUiIconHtml('check', 12)}<span>第${idx + 1}幕</span></span>` : `第${idx + 1}幕 Boss`,
      accent: idx === 0 ? '#38bdf8' : idx === 1 ? '#a855f7' : '#f97316',
      earned: defeated,
      sizeClass: 'xl',
      terrainBg: b.terrainBg,
    };
  });

  const medalTiles: GalleryTileSpec[] = MEDAL_DEFINITIONS.map((m) => {
    const earned = meta.medals.includes(m.id);
    return {
      chapter: 'medals',
      entryKey: m.id,
      name: m.name,
      imgSrc: getMedalIconUrl(m.id),
      badge: earned ? `<span class="inline-icon-label">${renderUiIconHtml('check', 12)}<span>已铸造</span></span>` : '未达成',
      accent: '#d9961e',
      locked: !earned,
      earned,
      sizeClass: 'lg',
    };
  });

  const totalSpreads = 8;
  const totalPages = totalSpreads * 2;
  const pageFooter = (idx: number, side: 0 | 1) => `目录 · 第 ${idx * 2 + 1 + side} / ${totalPages} 页`;

  return [
    // 0: Factions Gallery
    {
      chapter: 'factions',
      chapterTitle: '王国派系目录',
      leftTitle: '王国纹章 · 圣殿与林地',
      rightTitle: '王国纹章 · 部落与亡灵',
      leftHtml: renderAvatarGridHtml(factionTiles.slice(0, 2), 2, '点击任意王国纹章，翻开完整派系图文档案'),
      rightHtml: renderAvatarGridHtml(factionTiles.slice(2, 4), 2, '含 Lv.1~3 建筑演进、兵种数值、皇冠认证与王国史志'),
      leftFooter: pageFooter(0, 0),
      rightFooter: pageFooter(0, 1),
    },
    // 1: Units Gallery
    {
      chapter: 'units',
      chapterTitle: '兵种图谱目录',
      leftTitle: '四大王国主力兵种',
      rightTitle: '魔王军团与中立守卫',
      leftHtml: renderAvatarGridHtml(kingdomUnitTiles, 2, '点击兵种立绘查看完整四维数值、DPS 与来历'),
      rightHtml: renderAvatarGridHtml(enemyUnitTiles, 2, '包含三幕 Boss 专属亲卫军团与城防中立守卫'),
      leftFooter: pageFooter(1, 0),
      rightFooter: pageFooter(1, 1),
    },
    // 2: Buildings & Affixes Gallery
    {
      chapter: 'buildings',
      chapterTitle: '据点与词条目录',
      leftTitle: '五大战略功能据点',
      rightTitle: '四大精英敌军词条',
      leftHtml: renderAvatarGridHtml(buildingTiles, 3, '点击据点查看 Lv.1→Lv.3 全等级数值与筑城渊源'),
      rightHtml: renderAvatarGridHtml(affixTiles, 2, '点击词条徽章查看触发规律与破解对策'),
      leftFooter: pageFooter(2, 0),
      rightFooter: pageFooter(2, 1),
    },
    // 3: Spells Gallery
    {
      chapter: 'spells',
      chapterTitle: '秘法典籍目录',
      leftTitle: '招牌秘法与毁灭咒术 (6)',
      rightTitle: '控路、机动与援护秘法 (6)',
      leftHtml: renderAvatarGridHtml(spellTiles.slice(0, 6), 3, '点击法术图标查看 Lv.1→Lv.3 冷却与完整威力表'),
      rightHtml: renderAvatarGridHtml(spellTiles.slice(6, 12), 3, '含施法手势、起源背景与圣物联动推荐'),
      leftFooter: pageFooter(3, 0),
      rightFooter: pageFooter(3, 1),
    },
    // 4: Relics Gallery I (Common 12)
    {
      chapter: 'relics',
      chapterTitle: '圣物宝库 · 普通卷',
      leftTitle: '普通圣物 · 上册 (6)',
      rightTitle: '普通圣物 · 下册 (6)',
      leftHtml: renderAvatarGridHtml(commonRelicTiles.slice(0, 6), 3, '点击圣物头像翻阅古物传说、精确数值与构筑搭配'),
      rightHtml: renderAvatarGridHtml(commonRelicTiles.slice(6, 12), 3, '向右翻页可继续浏览稀有与传说圣物'),
      leftFooter: pageFooter(4, 0),
      rightFooter: pageFooter(4, 1),
    },
    // 5: Relics Gallery II (Rare 7 + Legendary 7)
    {
      chapter: 'relics',
      chapterTitle: '圣物宝库 · 稀世与传说',
      leftTitle: '稀有圣物 (7)',
      rightTitle: '传说圣物 (7)',
      leftHtml: renderAvatarGridHtml(rareRelicTiles, 3, '紫晶稀有圣物：流派质变的核心拼图'),
      rightHtml: renderAvatarGridHtml(legendaryRelicTiles, 3, '赤金传说圣物：幕底 Boss 与血契奇遇的至高嘉奖'),
      leftFooter: pageFooter(5, 0),
      rightFooter: pageFooter(5, 1),
    },
    // 6: Bosses Gallery
    {
      chapter: 'bosses',
      chapterTitle: '三幕魔王目录',
      leftTitle: '第一幕与第二幕魔王',
      rightTitle: '第三幕终局魔王',
      leftHtml: renderAvatarGridHtml(bossTiles.slice(0, 2), 2, '点击魔王堡垒进入专属双页全景生态档案'),
      rightHtml: `
        ${renderAvatarGridHtml(bossTiles.slice(2, 3), 2)}
        <div class="gallery-boss-summary">
          <div class="boss-summary-title inline-icon-label">${renderUiIconHtml('flame', 18)}<span>三幕讨伐总进度：<strong>${meta.bossesDefeated.length} / 3</strong></span></div>
          <p>每位魔王均镇守专属机制战区：永冬要塞（暴风雪封道）、裂隙王座（虚空涌兵与双锚点反噬）、熔岩魔堡（3 层黑曜护盾与暴君陨石）。</p>
        </div>
      `,
      leftFooter: pageFooter(6, 0),
      rightFooter: pageFooter(6, 1),
    },
    // 7: Medals Gallery
    {
      chapter: 'medals',
      chapterTitle: '勋章殿堂目录',
      leftTitle: '经典致敬勋章 · 战功篇 (4)',
      rightTitle: '经典致敬勋章 · 荣耀篇 (4)',
      leftHtml: renderAvatarGridHtml(medalTiles.slice(0, 4), 2, '点击勋章查看达成条件、生涯进度与荣誉典故'),
      rightHtml: renderAvatarGridHtml(medalTiles.slice(4, 8), 2, `已铸造勋章：${meta.medals.length} / ${MEDAL_DEFINITIONS.length} 枚`),
      leftFooter: pageFooter(7, 0),
      rightFooter: pageFooter(7, 1),
    },
  ];
}

// ===================== Layer 2: Detailed Left-Art / Right-Lore Spreads =====================

function getChapterEntries(chapter: CodexChapterId): string[] {
  switch (chapter) {
    case 'factions':
      return [...ALL_FACTION_IDS];
    case 'units':
      return [...UNIT_ORDER];
    case 'buildings':
      return [...BUILDING_ORDER.map((b) => `bld:${b}`), ...ALL_ELITE_AFFIX_IDS.map((a) => `affix:${a}`)];
    case 'spells':
      return [...ALL_SPELL_IDS];
    case 'relics':
      return RELIC_LIST.map((r) => r.id);
    case 'bosses':
      return BOSS_LORE_LIST.map((b) => b.id);
    case 'medals':
      return MEDAL_DEFINITIONS.map((m) => m.id);
  }
}

function getGallerySpreadForEntry(chapter: CodexChapterId, entryKey: string): number {
  switch (chapter) {
    case 'factions':
      return 0;
    case 'units':
      return 1;
    case 'buildings':
      return 2;
    case 'spells':
      return 3;
    case 'relics': {
      const def = getRelicDef(entryKey as RelicId);
      return def.rarity === 'common' ? 4 : 5;
    }
    case 'bosses':
      return 6;
    case 'medals':
      return 7;
  }
}

function renderDetailStatBars(hp: number, atk: number, aspd: number, spd: number): string {
  const rows = [
    { label: '生命 HP', val: `${hp}`, pct: Math.min(100, Math.round((hp / 38) * 100)), cls: 'bar-hp' },
    { label: '攻击 ATK', val: `${atk}`, pct: Math.min(100, Math.round((atk / 13.5) * 100)), cls: 'bar-atk' },
    { label: '攻速 ASPD', val: `${aspd}/s`, pct: Math.min(100, Math.round((aspd / 1.85) * 100)), cls: 'bar-aspd' },
    { label: '移速 SPD', val: `${Math.round(spd)} px/s`, pct: Math.min(100, Math.round((spd / 148) * 100)), cls: 'bar-spd' },
  ];
  return `
    <div class="detail-bars">
      ${rows
        .map(
          (r) => `
        <div class="detail-bar-row">
          <span class="detail-bar-label">${r.label}</span>
          <div class="detail-bar-track"><div class="detail-bar-fill ${r.cls}" style="width:${r.pct}%"></div></div>
          <strong class="detail-bar-val">${r.val}</strong>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

function renderFactionDetail(meta: MetaSaveState, facId: FactionId, idx: number, total: number): RenderedSpread {
  const def = getFactionDef(facId);
  const lore = FACTION_LORE[facId];
  const unlocked = isFactionUnlocked(meta, facId);
  const sig = getSpellDef(def.signatureSpellId);
  const crowns = meta.factionCrowns[facId];
  const bKey = FACTION_BLD_KEY[facId];
  const terrainBg = FACTION_TERRAIN_BG[facId];
  const effSpd = Math.round(def.unitStats.moveSpeed * def.moveSpeedMult);
  const dps = (def.unitStats.attack * def.unitStats.attackSpeed).toFixed(1);

  const leftHtml = `
    <div class="detail-left-showcase${unlocked ? '' : ' is-locked'}" style="--accent:${def.visual.primary};--accent-dark:${def.visual.dark}">
      <div class="detail-hero-frame faction-hero" style="background-image:url('${terrainBg}')">
        <div class="hero-vignette"></div>
        <div class="hero-top-crest">
          <img src="${getFactionIconUrl(facId)}" alt="${def.name}" draggable="false" />
        </div>
        <div class="hero-bld-parade">
          <div class="hero-bld-slot"><img src="sprites/buildings/camp_${bKey}_lv1.webp" alt="Lv1营地" draggable="false" /><span>Lv.1 营地</span></div>
          <div class="hero-bld-slot"><img src="sprites/buildings/camp_${bKey}_lv2.webp" alt="Lv2营地" draggable="false" /><span>Lv.2 营地</span></div>
          <div class="hero-bld-slot"><img src="sprites/buildings/camp_${bKey}_lv3.webp" alt="Lv3营地" draggable="false" /><span>Lv.3 营地</span></div>
          <div class="hero-bld-slot big"><img src="sprites/buildings/fortress_${bKey}_lv3.webp" alt="Lv3要塞" draggable="false" /><span>Lv.3 要塞</span></div>
        </div>
        <div class="hero-unit-strip">
          <img src="sprites/units/${def.unitSpriteKey}_0.webp" alt="" draggable="false" />
          <img src="sprites/units/${def.unitSpriteKey}_1.webp" alt="" draggable="false" />
          <img src="sprites/units/${def.unitSpriteKey}_2.webp" alt="" draggable="false" />
          <span>${def.unitStats.label}</span>
        </div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${def.name}</h3>
          <span class="detail-en">${def.englishName}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">${def.archetype}</span>
          <span class="detail-pill inline-icon-label">${unlocked ? `${renderUiIconHtml('check', 13)}<span>已解锁</span>` : `${renderUiIconHtml('lock', 13)}<span>未解锁</span>`}</span>
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>

      <div class="detail-crown-box">
        <span class="detail-crown-label">四档 AI 难度通关皇冠认证</span>
        <div class="codex-crown-row">
          ${DIFF_ORDER.map(
            (d) =>
              `<span class="crown-pill lg${crowns[d] ? ' earned' : ''}">${renderCrownIconHtml(d, 20)}<span>${DIFFICULTIES[d].name}</span></span>`
          ).join('')}
        </div>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>王国背景志</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>核心数值与军制</span></h4>
        <div class="detail-kv-grid">
          <div class="kv-cell"><span>主力兵种</span><strong>${def.unitStats.label}</strong></div>
          <div class="kv-cell"><span>基础生命 / 攻击</span><strong>${def.unitStats.maxHp} HP / ${def.unitStats.attack}</strong></div>
          <div class="kv-cell"><span>攻速 / 秒伤</span><strong>${def.unitStats.attackSpeed}/s · ${dps} DPS</strong></div>
          <div class="kv-cell"><span>实际行军速度</span><strong>${effSpd} px/s</strong></div>
          <div class="kv-cell full"><span>派系被动 · ${def.passiveTitle}</span><strong>${def.passiveDesc}</strong></div>
          <div class="kv-cell full">
            <span>招牌法术 · ${sig.name} · CD ${sig.levels[1].baseCooldown}s → ${sig.levels[3].baseCooldown}s</span>
            <strong>${sig.levels[1].shortDesc}</strong>
          </div>
          ${!unlocked ? `<div class="kv-cell full warn"><span>解锁进度</span><strong>${getFactionUnlockProgress(meta, facId)}</strong></div>` : ''}
        </div>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>统帅战术纲领</span></h4>
        <p>${lore.doctrine}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'factions',
    chapterTitle: '王国派系详解',
    leftTitle: `${def.name} · 视觉档案`,
    rightTitle: `${def.name} · 史志与数值`,
    leftHtml,
    rightHtml,
    leftFooter: `派系图鉴 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻派系`,
  };
}

function renderUnitDetail(meta: MetaSaveState, unitId: UnitCodexId, idx: number, total: number): RenderedSpread {
  const lore = UNIT_LORE[unitId];
  const isFaction = unitId === 'human' || unitId === 'elf' || unitId === 'orc' || unitId === 'undead';
  const facDef = isFaction ? getFactionDef(unitId) : null;
  const stats = facDef
    ? facDef.unitStats
    : unitId === 'neutral'
      ? UNIT_STATS_BY_TEAM.neutral
      : UNIT_STATS_BY_TEAM.enemy1;
  const effSpd = facDef ? stats.moveSpeed * facDef.moveSpeedMult : stats.moveSpeed;
  const dps = (stats.attack * stats.attackSpeed).toFixed(1);

  const terrainMap: Record<UnitCodexId, string> = {
    human: 'sprites/terrain/grass_meadow.webp',
    elf: 'sprites/terrain/grass_meadow.webp',
    orc: 'sprites/terrain/grass_autumn.webp',
    undead: 'sprites/terrain/grass_highland.webp',
    boss_frost: 'sprites/terrain/grass_boss_frost.webp',
    boss_void: 'sprites/terrain/grass_boss_void.webp',
    boss_obsidian: 'sprites/terrain/grass_boss_obsidian.webp',
    neutral: 'sprites/terrain/grass_meadow.webp',
  };
  const accentMap: Record<UnitCodexId, string> = {
    human: '#2d7ef7',
    elf: '#1ea866',
    orc: '#e04a2b',
    undead: '#8748f5',
    boss_frost: '#38bdf8',
    boss_void: '#a855f7',
    boss_obsidian: '#f97316',
    neutral: '#8d949e',
  };

  const locked = isFaction ? !isFactionUnlocked(meta, unitId) : false;

  const visualInner =
    unitId === 'neutral'
      ? `
        <div class="hero-unit-trio neutral-mode">
          <div class="pose-card"><img src="sprites/buildings/camp_neutral_lv2.webp" alt="中立营地" draggable="false" /><span>中立营地守卫</span></div>
          <div class="pose-card main"><img src="sprites/buildings/fortress_neutral_lv3.webp" alt="中立要塞" draggable="false" /><span>中立要塞精锐</span></div>
        </div>
      `
      : `
        <div class="hero-unit-trio">
          <div class="pose-card"><img src="sprites/units/${unitId}_0.webp" alt="行军姿态" draggable="false" /><span>行军姿态</span></div>
          <div class="pose-card main"><img src="sprites/units/${unitId}_1.webp" alt="挥砍姿态" draggable="false" /><span>交锋攻击</span></div>
          <div class="pose-card"><img src="sprites/units/${unitId}_2.webp" alt="冲锋姿态" draggable="false" /><span>疾步冲锋</span></div>
        </div>
      `;

  const leftHtml = `
    <div class="detail-left-showcase${locked ? ' is-locked' : ''}" style="--accent:${accentMap[unitId]}">
      <div class="detail-hero-frame unit-hero" style="background-image:url('${terrainMap[unitId]}')">
        <div class="hero-vignette"></div>
        ${visualInner}
        <div class="hero-bottom-badge">理论秒伤 ${dps} DPS · 近战射程 ${stats.meleeRange} px</div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${facDef ? `${renderFactionIconHtml(facDef.id, 24)} ` : ''}${lore.name}</h3>
          <span class="detail-en">${lore.englishName}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">${lore.factionLabel}</span>
          ${unitId.startsWith('boss_') ? `<span class="detail-pill">受远征阶梯强化</span>` : ''}
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>兵种背景与来历</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>单兵精确数值面板</span></h4>
        ${renderDetailStatBars(stats.maxHp, stats.attack, stats.attackSpeed, effSpd)}
        <div class="detail-kv-grid compact-top">
          <div class="kv-cell"><span>基础秒伤 (DPS)</span><strong>${dps} / 秒</strong></div>
          <div class="kv-cell"><span>近战接触距离</span><strong>${stats.meleeRange} px</strong></div>
          <div class="kv-cell full"><span>兵种核心特性</span><strong>${lore.combatTrait}</strong></div>
        </div>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>实战运用与克制要点</span></h4>
        <p>${lore.tactics}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'units',
    chapterTitle: '兵种图谱详解',
    leftTitle: `${lore.name} · 姿态展示`,
    rightTitle: `${lore.name} · 属性与背景`,
    leftHtml,
    rightHtml,
    leftFooter: `兵种图鉴 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻兵种`,
  };
}

function renderBuildingOrAffixDetail(entryKey: string, idx: number, total: number): RenderedSpread {
  if (entryKey.startsWith('affix:')) {
    const id = entryKey.slice(6) as EliteAffixId;
    const def = getEliteAffixDef(id);
    const lore = AFFIX_LORE[id];

    const leftHtml = `
      <div class="detail-left-showcase" style="--accent:${def.color}">
        <div class="detail-hero-frame emblem-hero dark-stage">
          <div class="emblem-halo" style="background:radial-gradient(circle, ${def.color}55 0%, transparent 70%)"></div>
          <img class="hero-giant-icon" src="${getEliteAffixIconUrl(id)}" alt="${def.name}" draggable="false" />
          <div class="hero-bottom-badge">精英战专属词条 · ${def.shortTag}</div>
        </div>
        <div class="detail-hero-caption">
          <div class="detail-title-row">
            <h3>${def.name}</h3>
            <span class="detail-en">Elite Affix</span>
          </div>
          <div class="detail-sub-pills">
            <span class="detail-pill accent">${def.shortTag}</span>
            <span class="detail-pill">Act 1 带 1 条 · Act 2/3 带 2 条</span>
          </div>
          <blockquote class="detail-quote">${lore.quote}</blockquote>
        </div>
      </div>
    `;

    const rightHtml = `
      <div class="detail-right-article">
        <section class="detail-section">
          <h4>${renderUiIconHtml('scroll', 16)}<span>战场异象背景</span></h4>
          <p>${lore.background}</p>
        </section>
        <section class="detail-section stats-sec">
          <h4>${renderUiIconHtml('stats', 16)}<span>精确词条效果</span></h4>
          <div class="detail-kv-grid">
            <div class="kv-cell"><span>触发节点</span><strong>精英战</strong></div>
            <div class="kv-cell"><span>核心效果</span><strong>${def.shortTag}</strong></div>
            <div class="kv-cell full"><span>完整机制说明</span><strong>${def.desc}</strong></div>
          </div>
        </section>
        <section class="detail-section tactic-sec">
          <h4>${renderUiIconHtml('compass', 16)}<span>针对破解策略</span></h4>
          <p>${lore.counter}</p>
        </section>
      </div>
    `;

    return {
      chapter: 'buildings',
      chapterTitle: '据点与词条详解',
      leftTitle: `精英词条 · ${def.name}`,
      rightTitle: `${def.name} · 机制与破解`,
      leftHtml,
      rightHtml,
      leftFooter: `据点与词条 · ${idx + 1} / ${total}`,
      rightFooter: `← / → 切换相邻条目`,
    };
  }

  const bType = entryKey.slice(4) as NodeType;
  const cfg = NODE_CONFIG[bType];
  const lore = BUILDING_LORE[bType];

  const imgSets: Record<NodeType, Array<{ src: string; label: string }>> = {
    camp: [
      { src: 'sprites/buildings/camp_player_lv1.webp', label: 'Lv.1 营地' },
      { src: 'sprites/buildings/camp_player_lv2.webp', label: 'Lv.2 兵营' },
      { src: 'sprites/buildings/camp_player_lv3.webp', label: 'Lv.3 皇家大营' },
    ],
    tower: [
      { src: 'sprites/buildings/tower_base_lv1.webp', label: 'Lv.1 瞭望塔' },
      { src: 'sprites/buildings/tower_base_lv2.webp', label: 'Lv.2 强弩塔' },
      { src: 'sprites/buildings/tower_base_lv3.webp', label: 'Lv.3 要塞箭楼' },
    ],
    fortress: [
      { src: 'sprites/buildings/fortress_player_lv1.webp', label: 'Lv.1 石堡' },
      { src: 'sprites/buildings/fortress_player_lv2.webp', label: 'Lv.2 重装要塞' },
      { src: 'sprites/buildings/fortress_player_lv3.webp', label: 'Lv.3 雄关主堡' },
    ],
    spire: [
      { src: 'sprites/buildings/spire_base_lv1.webp', label: 'Lv.1 灵石碑' },
      { src: 'sprites/buildings/spire_base_lv2.webp', label: 'Lv.2 魔导塔' },
      { src: 'sprites/buildings/spire_base_lv3.webp', label: 'Lv.3 奥术尖塔' },
    ],
    altar: [
      { src: 'sprites/buildings/altar_attack.webp', label: '烈焰战神坛' },
      { src: 'sprites/buildings/altar_speed.webp', label: '疾风圣灵坛' },
      { src: 'sprites/buildings/altar_production.webp', label: '丰饶母神坛' },
    ],
  };

  let extraTableRows = '';
  if (bType === 'tower' && cfg.towerRange && cfg.towerFireRate && cfg.towerDamage) {
    extraTableRows = `
      <tr><td>射击射程</td><td>${cfg.towerRange[0]} px</td><td>${cfg.towerRange[1]} px</td><td>${cfg.towerRange[2]} px</td></tr>
      <tr><td>射击频率</td><td>${cfg.towerFireRate[0]}/s</td><td>${cfg.towerFireRate[1]}/s</td><td>${cfg.towerFireRate[2]}/s</td></tr>
      <tr><td>单箭伤害</td><td>${cfg.towerDamage[0]}</td><td>${cfg.towerDamage[1]}</td><td>${cfg.towerDamage[2]}</td></tr>
    `;
  } else if (bType === 'spire' && cfg.spireHaste && cfg.spirePower) {
    extraTableRows = `
      <tr><td>冷却急速</td><td>+${Math.round(cfg.spireHaste[0] * 100)}%</td><td>+${Math.round(cfg.spireHaste[1] * 100)}%</td><td>+${Math.round(cfg.spireHaste[2] * 100)}%</td></tr>
      <tr><td>法术威力</td><td>+${Math.round(cfg.spirePower[0] * 100)}%</td><td>+${Math.round(cfg.spirePower[1] * 100)}%</td><td>+${Math.round(cfg.spirePower[2] * 100)}%</td></tr>
    `;
  } else if (bType === 'fortress') {
    extraTableRows = `
      <tr><td>城墙反击</td><td colspan="3">守军反击伤害额外 <strong>+${Math.round(FORTRESS_RETALIATION_BONUS * 100)}%</strong></td></tr>
    `;
  } else if (bType === 'altar') {
    extraTableRows = `
      <tr><td>攻击光环</td><td colspan="3">全军攻击力 <strong>+${Math.round(ALTAR_ATTACK_BONUS * 100)}%</strong></td></tr>
      <tr><td>疾风光环</td><td colspan="3">全军移速 <strong>+${Math.round(ALTAR_SPEED_BONUS * 100)}%</strong>、攻速 <strong>+${Math.round(ALTAR_SPEED_ASPD_BONUS * 100)}%</strong></td></tr>
      <tr><td>丰饶光环</td><td colspan="3">全场己方产兵速率 <strong>+${Math.round(ALTAR_PROD_BONUS * 100)}%</strong></td></tr>
    `;
  }

  const leftHtml = `
    <div class="detail-left-showcase" style="--accent:#c28024">
      <div class="detail-hero-frame bld-hero" style="background-image:url('sprites/terrain/grass_meadow.webp')">
        <div class="hero-vignette"></div>
        <div class="hero-bld-trio">
          ${imgSets[bType]
            .map(
              (item, i) => `
            <div class="hero-bld-col${i === 2 ? ' featured' : ''}">
              <img src="${item.src}" alt="${item.label}" draggable="false" />
              <span>${item.label}</span>
            </div>
          `
            )
            .join('')}
        </div>
        <div class="hero-bottom-badge">预设功能据点 · 占领后仅可升级，不可互转</div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${cfg.label}</h3>
          <span class="detail-en">${bType.toUpperCase()}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">${bType === 'altar' ? '不可升级 · 全图光环' : '可消耗驻军升至 Lv.3'}</span>
          <span class="detail-pill">基础防御 ${cfg.defMults[0]}×</span>
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>建筑渊源与定位</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>Lv.1 → Lv.3 全等级数值表</span></h4>
        <table class="detail-stat-table">
          <thead>
            <tr><th>属性项</th><th>Lv.1</th><th>Lv.2</th><th>Lv.3</th></tr>
          </thead>
          <tbody>
            <tr><td>产兵速率</td><td>${cfg.prodRates[0]}/s</td><td>${cfg.prodRates[1]}/s</td><td>${cfg.prodRates[2]}/s</td></tr>
            <tr><td>自然上限</td><td>${cfg.caps[0]} 兵</td><td>${cfg.caps[1]} 兵</td><td>${cfg.caps[2]} 兵</td></tr>
            <tr><td>城防倍率</td><td>${cfg.defMults[0]}×</td><td>${cfg.defMults[1]}×</td><td>${cfg.defMults[2]}×</td></tr>
            <tr><td>升级消耗</td><td>${cfg.upgradeCosts[0] ? `${cfg.upgradeCosts[0]} 兵` : '—'}</td><td>${cfg.upgradeCosts[1] ? `${cfg.upgradeCosts[1]} 兵` : '—'}</td><td>已满级</td></tr>
            ${extraTableRows}
          </tbody>
        </table>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>战略运营指南</span></h4>
        <p>${lore.tactics}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'buildings',
    chapterTitle: '据点与词条详解',
    leftTitle: `${cfg.label} · 建筑演进`,
    rightTitle: `${cfg.label} · 数值与背景`,
    leftHtml,
    rightHtml,
    leftFooter: `据点与词条 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻条目`,
  };
}

function renderSpellDetail(meta: MetaSaveState, spId: SpellId, idx: number, total: number): RenderedSpread {
  const def = getSpellDef(spId);
  const lore = SPELL_LORE[spId];
  const lv1 = getSpellSpec(spId, 1);
  const lv2 = getSpellSpec(spId, 2);
  const lv3 = getSpellSpec(spId, 3);
  const seen = meta.discoveredSpells.includes(spId);
  const vfxArt = SPELL_VFX_ART[spId];

  const leftHtml = `
    <div class="detail-left-showcase${seen ? '' : ' is-locked'}" style="--accent:${def.color}">
      <div class="detail-hero-frame emblem-hero dark-stage">
        <div class="emblem-halo" style="background:radial-gradient(circle, ${def.color}66 0%, transparent 70%)"></div>
        ${vfxArt ? `<img class="hero-vfx-backdrop" src="${vfxArt}" alt="" draggable="false" />` : ''}
        <img class="hero-giant-icon" src="${getSpellIconUrl(spId)}" alt="${def.name}" draggable="false" />
        <div class="hero-bottom-badge">${def.isSignature ? '派系专属招牌技' : '通用法术池'} · ${SPELL_TARGET_LABEL[def.targetMode] ?? def.targetMode}</div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${def.name}</h3>
          <span class="detail-en">${def.roleTag}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">纯 CD 冷却制</span>
          <span class="detail-pill inline-icon-label">${seen ? `${renderUiIconHtml('check', 13)}<span>图鉴已收录</span>` : '<span>未曾在实战发现</span>'}</span>
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>秘法起源背景</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>Lv.1 → Lv.3 成长明细</span></h4>
        <table class="detail-stat-table spell-table">
          <thead>
            <tr><th>等级</th><th>基础 CD</th><th>范围</th><th>完整效果</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Lv.1</strong></td><td>${lv1.baseCooldown}s</td><td>${lv1.radius ? `${lv1.radius}px` : '全图/目标'}</td><td>${lv1.shortDesc}</td></tr>
            <tr><td><strong>Lv.2</strong></td><td>${lv2.baseCooldown}s</td><td>${lv2.radius ? `${lv2.radius}px` : '全图/目标'}</td><td>${lv2.shortDesc}</td></tr>
            <tr><td><strong>Lv.3</strong></td><td>${lv3.baseCooldown}s</td><td>${lv3.radius ? `${lv3.radius}px` : '全图/目标'}</td><td>${lv3.shortDesc}</td></tr>
          </tbody>
        </table>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>构筑联动与释放时机</span></h4>
        <p>${lore.synergy}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'spells',
    chapterTitle: '秘法典籍详解',
    leftTitle: `${def.name} · 奥术绘卷`,
    rightTitle: `${def.name} · 参数与背景`,
    leftHtml,
    rightHtml,
    leftFooter: `秘法图鉴 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻法术`,
  };
}

function renderRelicDetail(meta: MetaSaveState, relicId: RelicId, idx: number, total: number): RenderedSpread {
  const def = getRelicDef(relicId);
  const rm = RELIC_RARITY_META[def.rarity];
  const lore = RELIC_LORE[relicId];
  const seen = meta.discoveredRelics.includes(relicId);

  const leftHtml = `
    <div class="detail-left-showcase${seen ? '' : ' is-locked'}" style="--accent:${rm.border}">
      <div class="detail-hero-frame relic-hero rarity-${def.rarity}">
        <div class="emblem-halo" style="background:radial-gradient(circle, ${rm.glow} 0%, transparent 72%)"></div>
        <img class="hero-giant-icon relic-img" src="sprites/relics/${def.id}.webp" alt="${def.name}" draggable="false" />
        <div class="hero-bottom-badge">${rm.label}</div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${def.name}</h3>
          <span class="relic-rarity-pill rarity-${def.rarity}">${rm.label}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill inline-icon-label">${seen ? `${renderUiIconHtml('check', 13)}<span>已发掘入库</span>` : `${renderUiIconHtml('lock', 13)}<span>尚未发现</span>`}</span>
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>古物传说背景</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>圣物数值与获取信息</span></h4>
        <div class="detail-kv-grid">
          <div class="kv-cell"><span>稀有品阶</span><strong>${rm.label}</strong></div>
          <div class="kv-cell"><span>商队参考价</span><strong>${def.shopPrice} 金币</strong></div>
          <div class="kv-cell full"><span>效果</span><strong>${def.desc}</strong></div>
        </div>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>推荐流派搭配</span></h4>
        <p>${lore.synergy}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'relics',
    chapterTitle: '圣物宝库详解',
    leftTitle: `${def.name} · 圣物绘鉴`,
    rightTitle: `${def.name} · 效果与传说`,
    leftHtml,
    rightHtml,
    leftFooter: `圣物图鉴 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻圣物`,
  };
}

function renderBossDetail(meta: MetaSaveState, bossId: BossId, idx: number, total: number): RenderedSpread {
  const b = BOSS_LORE_LIST.find((x) => x.id === bossId) ?? BOSS_LORE_LIST[0];
  const defeated = meta.bossesDefeated.includes(b.id);

  const leftHtml = `
    <div class="detail-left-showcase">
      <div class="book-boss-diorama large-diorama" style="background-image:url('${b.terrainBg}')">
        <div class="boss-diorama-vignette"></div>
        <img class="boss-scenery s-left" src="${b.sceneryImgs[0]}" alt="" draggable="false" />
        <img class="boss-scenery s-right" src="${b.sceneryImgs[1]}" alt="" draggable="false" />
        <img class="boss-guard g-left" src="${b.guardImgs[0]}" alt="" draggable="false" />
        <img class="boss-guard g-right" src="${b.guardImgs[1]}" alt="" draggable="false" />
        <img class="boss-vfx-float" src="${b.vfxImg}" alt="" draggable="false" />
        <img class="boss-core-hero" src="${b.coreImg}" alt="${b.name}" draggable="false" />
        <div class="boss-unit-line">
          <img src="${b.unitPrefix}_0.webp" alt="Boss军团" draggable="false" />
          <img src="${b.unitPrefix}_1.webp" alt="Boss军团" draggable="false" />
          <img src="${b.unitPrefix}_2.webp" alt="Boss军团" draggable="false" />
        </div>
        <div class="boss-wax-seal${defeated ? ' defeated' : ''} inline-icon-label">
          ${defeated ? `${renderUiIconHtml('check', 14)}<span>已讨伐认证</span>` : `${renderUiIconHtml('battle', 14)}<span>待挑战</span>`}
        </div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${b.name}</h3>
          <span class="detail-en">${b.actLabel}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">${b.mapName}</span>
          <span class="detail-pill">${b.arenaSpec}</span>
        </div>
        <blockquote class="detail-quote">${b.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>魔王史诗背景</span></h4>
        <p>${b.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>核心数值与机制拆解</span></h4>
        <div class="detail-kv-grid">
          <div class="kv-cell full"><span>魔堡核心规格</span><strong>${b.coreStats}</strong></div>
          <div class="kv-cell full"><span>机制详解</span><strong>${b.mechanic}</strong></div>
        </div>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>统帅破局手册</span></h4>
        <p>${b.counter}</p>
        <div class="detail-reward-note inline-icon-label">${renderUiIconHtml('crown', 15)}<span>${b.rewardTip}</span></div>
      </section>
    </div>
  `;

  return {
    chapter: 'bosses',
    chapterTitle: '魔王档案详解',
    leftTitle: `${b.titleShort} · 战区全景`,
    rightTitle: `${b.mapName} · 机制与史志`,
    leftHtml,
    rightHtml,
    leftFooter: `魔王档案 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻魔王`,
  };
}

function renderMedalDetail(meta: MetaSaveState, medalId: MedalId, idx: number, total: number): RenderedSpread {
  const m = MEDAL_DEFINITIONS.find((x) => x.id === medalId) ?? MEDAL_DEFINITIONS[0];
  const lore = MEDAL_LORE[medalId];
  const earned = meta.medals.includes(m.id);
  const catLabel = m.category === 'battle' ? '战役壮举' : m.category === 'expedition' ? '远征伟业' : '博物收藏';

  const leftHtml = `
    <div class="detail-left-showcase${earned ? '' : ' is-locked'}" style="--accent:#d9961e">
      <div class="detail-hero-frame medal-hero${earned ? ' is-earned' : ''}">
        <div class="emblem-halo" style="background:radial-gradient(circle, rgba(246, 194, 62, 0.52) 0%, transparent 70%)"></div>
        <img class="hero-giant-icon medal-img" src="${getMedalIconUrl(m.id)}" alt="${m.name}" draggable="false" />
        <div class="hero-bottom-badge inline-icon-label">${earned ? `${renderUiIconHtml('check', 13)}<span>已铸造荣耀勋章</span>` : '<span>尚未达成 · 继续征途</span>'}</div>
      </div>

      <div class="detail-hero-caption">
        <div class="detail-title-row">
          <h3>${m.name}</h3>
          <span class="codex-tag${earned ? ' earned' : ''} inline-icon-label">${earned ? `${renderUiIconHtml('check', 13)}<span>已获得</span>` : '<span>未达成</span>'}</span>
        </div>
        <div class="detail-sub-pills">
          <span class="detail-pill accent">${catLabel}</span>
          <span class="detail-pill">纯荣誉认证 · 零属性膨胀</span>
        </div>
        <blockquote class="detail-quote">${lore.quote}</blockquote>
      </div>
    </div>
  `;

  const rightHtml = `
    <div class="detail-right-article">
      <section class="detail-section">
        <h4>${renderUiIconHtml('scroll', 16)}<span>荣誉典故背景</span></h4>
        <p>${lore.background}</p>
      </section>

      <section class="detail-section stats-sec">
        <h4>${renderUiIconHtml('stats', 16)}<span>达成标准与生涯关联</span></h4>
        <div class="detail-kv-grid">
          <div class="kv-cell"><span>勋章分类</span><strong>${catLabel}</strong></div>
          <div class="kv-cell"><span>当前状态</span><strong>${earned ? '已永久铭刻' : '待解锁'}</strong></div>
          <div class="kv-cell full"><span>硬性达成条件</span><strong>${m.desc}</strong></div>
        </div>
      </section>

      <section class="detail-section tactic-sec">
        <h4>${renderUiIconHtml('compass', 16)}<span>推荐达成攻略</span></h4>
        <p>${lore.tip}</p>
      </section>
    </div>
  `;

  return {
    chapter: 'medals',
    chapterTitle: '勋章殿堂详解',
    leftTitle: `${m.name} · 荣耀纹章`,
    rightTitle: `${m.name} · 典故与条件`,
    leftHtml,
    rightHtml,
    leftFooter: `勋章殿堂 · ${idx + 1} / ${total}`,
    rightFooter: `← / → 切换相邻勋章`,
  };
}

function renderDetailSpread(
  meta: MetaSaveState,
  chapter: CodexChapterId,
  entryKey: string
): RenderedSpread {
  const list = getChapterEntries(chapter);
  const idx = Math.max(0, list.indexOf(entryKey));
  const total = list.length;

  switch (chapter) {
    case 'factions':
      return renderFactionDetail(meta, entryKey as FactionId, idx, total);
    case 'units':
      return renderUnitDetail(meta, entryKey as UnitCodexId, idx, total);
    case 'buildings':
      return renderBuildingOrAffixDetail(entryKey, idx, total);
    case 'spells':
      return renderSpellDetail(meta, entryKey as SpellId, idx, total);
    case 'relics':
      return renderRelicDetail(meta, entryKey as RelicId, idx, total);
    case 'bosses':
      return renderBossDetail(meta, entryKey as BossId, idx, total);
    case 'medals':
      return renderMedalDetail(meta, entryKey as MedalId, idx, total);
  }
}

// ===================== Page Frame & Two-Level 3D Book Controller =====================

function buildPageInnerHtml(
  side: 'left' | 'right',
  title: string,
  chapterTitle: string,
  contentHtml: string,
  footerLabel: string
): string {
  return `
    <div class="codex-page-inner side-${side}">
      <div class="codex-page-header">
        <span class="codex-page-chapter">${chapterTitle}</span>
        <span class="codex-page-title">${title}</span>
      </div>
      <div class="codex-page-content">${contentHtml}</div>
      <div class="codex-page-footer">
        <span class="codex-page-ornament">${renderUiIconHtml('arcane', 12, '', 'codex-ornament-icon')}</span>
        <span class="codex-page-num">${footerLabel}</span>
        <span class="codex-page-ornament">${renderUiIconHtml('arcane', 12, '', 'codex-ornament-icon')}</span>
      </div>
    </div>
  `;
}

export interface CodexBookHandle {
  element: HTMLElement;
  destroy: () => void;
}

export interface CodexSwipeEvaluationInput {
  rawDx: number;
  rawDy: number;
  rotatedLandscape: boolean;
  scrollDeltaX?: number;
  scrollDeltaY?: number;
}

export function evaluateCodexSwipe(input: CodexSwipeEvaluationInput): -1 | 0 | 1 {
  if (
    Math.abs(input.scrollDeltaX ?? 0) > 4 ||
    Math.abs(input.scrollDeltaY ?? 0) > 4
  ) {
    return 0;
  }
  const dx = input.rotatedLandscape ? input.rawDy : input.rawDx;
  const dy = input.rotatedLandscape ? -input.rawDx : input.rawDy;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    return dx < 0 ? 1 : -1;
  }
  return 0;
}

type BookViewState =
  | { mode: 'gallery'; spreadIdx: number }
  | { mode: 'detail'; chapter: CodexChapterId; entryKey: string; returnSpreadIdx: number };

export function createCodexBookModal(
  meta: MetaSaveState,
  initialSpreadIndex: number,
  callbacks: {
    onSpreadChange: (index: number) => void;
    onClose: () => void;
  },
  viewport?: Pick<ViewportProfile, 'isRotatedLandscape'>
): CodexBookHandle {
  const gallerySpreads = buildGallerySpreads(meta);
  const totalGallerySpreads = gallerySpreads.length;

  let view: BookViewState = {
    mode: 'gallery',
    spreadIdx: Math.max(0, Math.min(totalGallerySpreads - 1, initialSpreadIndex)),
  };

  let isTurning = false;
  let turnTimer: number | null = null;
  let activeLeafEl: HTMLElement | null = null;

  const chapters: Array<{ id: CodexChapterId; icon: UiIconId; label: string; startSpread: number; badge?: string }> = [
    { id: 'factions', icon: 'crown', label: '派系', startSpread: 0, badge: `${meta.unlockedFactions.length}/4` },
    { id: 'units', icon: 'battle', label: '兵种', startSpread: 1, badge: '8' },
    { id: 'buildings', icon: 'fortress', label: '据点词条', startSpread: 2, badge: '9' },
    { id: 'spells', icon: 'arcane', label: '秘法', startSpread: 3, badge: `${meta.discoveredSpells.length}/${ALL_SPELL_IDS.length}` },
    { id: 'relics', icon: 'relic_pouch', label: '圣物', startSpread: 4, badge: `${meta.discoveredRelics.length}/${RELIC_LIST.length}` },
    { id: 'bosses', icon: 'flame', label: '魔王', startSpread: 6, badge: `${meta.bossesDefeated.length}/3` },
    { id: 'medals', icon: 'medal', label: '勋章', startSpread: 7, badge: `${meta.medals.length}/${MEDAL_DEFINITIONS.length}` },
  ];

  const totalCrowns = ALL_FACTION_IDS.reduce(
    (sum, f) => sum + Object.values(meta.factionCrowns[f]).filter(Boolean).length,
    0
  );

  const backdrop = document.createElement('div');
  backdrop.className = 'codex-backdrop codex-book-backdrop';

  const shell = document.createElement('div');
  shell.className = 'codex-book-shell';

  // Top ornate bar
  const topBar = document.createElement('div');
  topBar.className = 'codex-book-topbar';
  topBar.innerHTML = `
    <div class="codex-book-heading">
      <h2 class="inline-icon-label">${renderUiIconHtml('codex', 22)}<span>微境王典 · 精装图文百科</span></h2>
      <div class="codex-book-career-chips">
        <span>远征通关 <b>${meta.stats.runsWon}/${meta.stats.runsCompleted}</b></span>
        <span>胜场 <b>${meta.stats.battlesWon}</b></span>
        <span>占领 <b>${meta.stats.totalNodesCaptured}</b></span>
        <span>拦截 <b>${meta.stats.totalRoadClashKills}</b></span>
        <span>皇冠 <b>${totalCrowns}/16</b></span>
      </div>
    </div>
    <div class="codex-top-actions">
      <button type="button" class="secondary-btn codex-back-btn hidden" id="btn-codex-back">← 返回头像目录</button>
      <button type="button" class="secondary-btn codex-close-btn btn-with-icon" id="btn-close-codex">${renderUiIconHtml('close', 15)}<span>合上典籍</span></button>
    </div>
  `;
  shell.appendChild(topBar);

  const backBtn = topBar.querySelector('#btn-codex-back') as HTMLButtonElement;

  // Colored Ribbon Bookmarks
  const ribbonBar = document.createElement('div');
  ribbonBar.className = 'codex-ribbons';
  const ribbonBtns: Array<{ btn: HTMLButtonElement; chapter: CodexChapterId; startSpread: number }> = [];
  for (const ch of chapters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `codex-ribbon-btn ch-${ch.id}`;
    btn.innerHTML = `${renderUiIconHtml(ch.icon, 15)}<span>${ch.label}</span>${ch.badge ? `<small>${ch.badge}</small>` : ''}`;
    btn.addEventListener('click', () => {
      const currAnchor = view.mode === 'gallery' ? view.spreadIdx : view.returnSpreadIdx;
      const dir: 'next' | 'prev' =
        view.mode === 'detail' ? 'prev' : ch.startSpread >= currAnchor ? 'next' : 'prev';
      transitionTo({ mode: 'gallery', spreadIdx: ch.startSpread }, dir);
    });
    ribbonBar.appendChild(btn);
    ribbonBtns.push({ btn, chapter: ch.id, startSpread: ch.startSpread });
  }
  shell.appendChild(ribbonBar);

  // Hardcover Leather Book Frame + 3D Stage
  const cover = document.createElement('div');
  cover.className = 'codex-leather-cover';

  const stage = document.createElement('div');
  stage.className = 'codex-book-stage';

  const stackLeft = document.createElement('div');
  stackLeft.className = 'codex-paper-stack stack-left';
  const stackRight = document.createElement('div');
  stackRight.className = 'codex-paper-stack stack-right';
  stage.appendChild(stackLeft);
  stage.appendChild(stackRight);

  const baseSpread = document.createElement('div');
  baseSpread.className = 'codex-spread-base';

  const leftPage = document.createElement('div');
  leftPage.className = 'codex-page page-left';
  const rightPage = document.createElement('div');
  rightPage.className = 'codex-page page-right';

  const spine = document.createElement('div');
  spine.className = 'codex-spine-crease';

  const cornerPrev = document.createElement('button');
  cornerPrev.type = 'button';
  cornerPrev.className = 'codex-corner-turn corner-prev';
  cornerPrev.title = '向前翻页（快捷键 ←）';
  cornerPrev.innerHTML = '<span>‹</span>';
  cornerPrev.addEventListener('click', () => stepPage(-1));

  const cornerNext = document.createElement('button');
  cornerNext.type = 'button';
  cornerNext.className = 'codex-corner-turn corner-next';
  cornerNext.title = '向后翻页（快捷键 →）';
  cornerNext.innerHTML = '<span>›</span>';
  cornerNext.addEventListener('click', () => stepPage(1));

  baseSpread.appendChild(leftPage);
  baseSpread.appendChild(rightPage);
  stage.appendChild(baseSpread);
  stage.appendChild(spine);
  stage.appendChild(cornerPrev);
  stage.appendChild(cornerNext);
  cover.appendChild(stage);
  shell.appendChild(cover);

  // Bottom Book Navigation Bar
  const footerNav = document.createElement('div');
  footerNav.className = 'codex-book-nav';
  footerNav.innerHTML = `
    <button type="button" class="secondary-btn codex-nav-btn btn-with-icon" id="codex-prev-btn">${renderUiIconHtml('play', 14, '', 'is-flip-x')}<span>上一页</span></button>
    <div class="codex-nav-center">
      <div class="codex-spread-indicator" id="codex-spread-indicator"></div>
      <div class="codex-nav-hint" id="codex-nav-hint">点击任意大头像翻开详尽图文档案 · 支持书角、书签与 ← / → 键翻页</div>
    </div>
    <button type="button" class="secondary-btn codex-nav-btn btn-with-icon" id="codex-next-btn"><span>下一页</span>${renderUiIconHtml('play', 14)}</button>
  `;
  shell.appendChild(footerNav);

  const prevBtn = footerNav.querySelector('#codex-prev-btn') as HTMLButtonElement;
  const nextBtn = footerNav.querySelector('#codex-next-btn') as HTMLButtonElement;
  const indicatorEl = footerNav.querySelector('#codex-spread-indicator') as HTMLElement;
  const navHintEl = footerNav.querySelector('#codex-nav-hint') as HTMLElement;

  prevBtn.addEventListener('click', () => stepPage(-1));
  nextBtn.addEventListener('click', () => stepPage(1));

  backBtn.addEventListener('click', () => {
    if (view.mode === 'detail') {
      transitionTo({ mode: 'gallery', spreadIdx: view.returnSpreadIdx }, 'prev');
    }
  });

  // Delegate clicks on Layer-1 avatar tiles -> 3D flip into Layer-2 detail view
  baseSpread.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement | null)?.closest('.codex-avatar-tile') as HTMLElement | null;
    if (!target) return;
    const ch = target.dataset.chapter as CodexChapterId | undefined;
    const key = target.dataset.entry;
    if (!ch || !key) return;
    const returnIdx =
      view.mode === 'gallery' ? view.spreadIdx : getGallerySpreadForEntry(ch, key);
    transitionTo({ mode: 'detail', chapter: ch, entryKey: key, returnSpreadIdx: returnIdx }, 'next');
  });

  const renderSpreadForState = (st: BookViewState): { spread: RenderedSpread; left: string; right: string } => {
    const spread =
      st.mode === 'gallery'
        ? gallerySpreads[st.spreadIdx]
        : renderDetailSpread(meta, st.chapter, st.entryKey);
    return {
      spread,
      left: buildPageInnerHtml('left', spread.leftTitle, spread.chapterTitle, spread.leftHtml, spread.leftFooter),
      right: buildPageInnerHtml('right', spread.rightTitle, spread.chapterTitle, spread.rightHtml, spread.rightFooter),
    };
  };

  const syncChrome = () => {
    const rendered = renderSpreadForState(view);
    const activeChapter = rendered.spread.chapter;

    for (const rb of ribbonBtns) {
      rb.btn.classList.toggle('active', rb.chapter === activeChapter);
    }

    if (view.mode === 'gallery') {
      const idx = view.spreadIdx;
      backBtn.classList.add('hidden');
      prevBtn.innerHTML = `${renderUiIconHtml('play', 14, '', 'is-flip-x')}<span>上一目录</span>`;
      nextBtn.innerHTML = `<span>下一目录</span>${renderUiIconHtml('play', 14)}`;
      prevBtn.disabled = idx <= 0;
      nextBtn.disabled = idx >= totalGallerySpreads - 1;
      cornerPrev.classList.toggle('hidden', idx <= 0);
      cornerNext.classList.toggle('hidden', idx >= totalGallerySpreads - 1);

      const leftDepth = Math.min(10, Math.max(2, Math.round((idx / Math.max(1, totalGallerySpreads - 1)) * 10)));
      const rightDepth = Math.min(
        10,
        Math.max(2, Math.round(((totalGallerySpreads - 1 - idx) / Math.max(1, totalGallerySpreads - 1)) * 10))
      );
      stackLeft.style.setProperty('--stack-px', `${leftDepth}px`);
      stackRight.style.setProperty('--stack-px', `${rightDepth}px`);

      indicatorEl.innerHTML = `
        <span class="codex-chapter-pill">第一层目录 · ${rendered.spread.chapterTitle} (${idx + 1}/${totalGallerySpreads})</span>
        <div class="codex-page-dots">
          ${gallerySpreads
            .map(
              (item, i) =>
                `<button type="button" class="codex-dot${i === idx ? ' active' : ''}" data-spread="${i}" title="${item.chapterTitle}"></button>`
            )
            .join('')}
        </div>
      `;
      indicatorEl.querySelectorAll<HTMLButtonElement>('.codex-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
          const target = Number(dot.dataset.spread);
          if (!Number.isNaN(target) && target !== idx) {
            transitionTo({ mode: 'gallery', spreadIdx: target }, target > idx ? 'next' : 'prev');
          }
        });
      });
      navHintEl.textContent = '点击任意大头像翻开「左图右文」详尽档案 · 支持书角、书签与 ← / → 键翻页';
    } else {
      const entries = getChapterEntries(view.chapter);
      const pos = Math.max(0, entries.indexOf(view.entryKey));
      backBtn.classList.remove('hidden');
      prevBtn.innerHTML = `${renderUiIconHtml('play', 14, '', 'is-flip-x')}<span>上一条目</span>`;
      nextBtn.innerHTML = `<span>下一条目</span>${renderUiIconHtml('play', 14)}`;
      prevBtn.disabled = pos <= 0;
      nextBtn.disabled = pos >= entries.length - 1;
      cornerPrev.classList.toggle('hidden', pos <= 0);
      cornerNext.classList.toggle('hidden', pos >= entries.length - 1);

      const ratio = entries.length > 1 ? pos / (entries.length - 1) : 0.5;
      stackLeft.style.setProperty('--stack-px', `${Math.min(10, Math.max(3, Math.round(ratio * 10)))}px`);
      stackRight.style.setProperty('--stack-px', `${Math.min(10, Math.max(3, Math.round((1 - ratio) * 10)))}px`);

      indicatorEl.innerHTML = `
        <span class="codex-chapter-pill">详情档案 · ${rendered.spread.chapterTitle} (${pos + 1}/${entries.length})</span>
        <button type="button" class="codex-inline-back-chip" id="codex-inline-back">← 返回头像目录</button>
      `;
      indicatorEl.querySelector('#codex-inline-back')?.addEventListener('click', () => {
        if (view.mode === 'detail') {
          transitionTo({ mode: 'gallery', spreadIdx: view.returnSpreadIdx }, 'prev');
        }
      });
      navHintEl.textContent = '按 ← / → 连续翻阅本章全部条目，按 Backspace / Esc 返回头像目录';
    }
  };

  const finishTurnImmediately = () => {
    if (turnTimer !== null) {
      window.clearTimeout(turnTimer);
      turnTimer = null;
    }
    if (activeLeafEl) {
      activeLeafEl.remove();
      activeLeafEl = null;
    }
    isTurning = false;
    const rendered = renderSpreadForState(view);
    leftPage.innerHTML = rendered.left;
    rightPage.innerHTML = rendered.right;
    syncChrome();
  };

  const transitionTo = (nextView: BookViewState, direction: 'next' | 'prev') => {
    if (
      !isTurning &&
      view.mode === nextView.mode &&
      ((view.mode === 'gallery' && nextView.mode === 'gallery' && view.spreadIdx === nextView.spreadIdx) ||
        (view.mode === 'detail' &&
          nextView.mode === 'detail' &&
          view.chapter === nextView.chapter &&
          view.entryKey === nextView.entryKey))
    ) {
      return;
    }

    if (isTurning) {
      finishTurnImmediately();
    }

    const fromRendered = renderSpreadForState(view);
    view = nextView;
    if (view.mode === 'gallery') {
      callbacks.onSpreadChange(view.spreadIdx);
    } else {
      callbacks.onSpreadChange(view.returnSpreadIdx);
    }

    const toRendered = renderSpreadForState(view);

    sound.unlock();
    sound.playPageFlip();

    const leaf = document.createElement('div');
    leaf.className = `codex-turn-leaf turn-${direction}`;

    const frontFace = document.createElement('div');
    frontFace.className = 'codex-leaf-face leaf-front';
    const backFace = document.createElement('div');
    backFace.className = 'codex-leaf-face leaf-back';

    if (direction === 'next') {
      frontFace.innerHTML = fromRendered.right;
      backFace.innerHTML = toRendered.left;
      leftPage.innerHTML = fromRendered.left;
      rightPage.innerHTML = toRendered.right;
    } else {
      frontFace.innerHTML = fromRendered.left;
      backFace.innerHTML = toRendered.right;
      leftPage.innerHTML = toRendered.left;
      rightPage.innerHTML = fromRendered.right;
    }

    const shadeFront = document.createElement('div');
    shadeFront.className = 'codex-leaf-shade';
    const shadeBack = document.createElement('div');
    shadeBack.className = 'codex-leaf-shade';
    frontFace.appendChild(shadeFront);
    backFace.appendChild(shadeBack);

    leaf.appendChild(frontFace);
    leaf.appendChild(backFace);
    stage.appendChild(leaf);
    activeLeafEl = leaf;
    isTurning = true;
    syncChrome();

    void leaf.offsetWidth;
    leaf.classList.add('is-flipping');

    turnTimer = window.setTimeout(() => {
      finishTurnImmediately();
    }, 560);
  };

  const stepPage = (delta: -1 | 1) => {
    const dir: 'next' | 'prev' = delta > 0 ? 'next' : 'prev';
    if (view.mode === 'gallery') {
      const target = Math.max(0, Math.min(totalGallerySpreads - 1, view.spreadIdx + delta));
      if (target !== view.spreadIdx) {
        transitionTo({ mode: 'gallery', spreadIdx: target }, dir);
      }
    } else {
      const entries = getChapterEntries(view.chapter);
      const curr = Math.max(0, entries.indexOf(view.entryKey));
      const next = curr + delta;
      if (next >= 0 && next < entries.length) {
        const nextKey = entries[next];
        transitionTo(
          {
            mode: 'detail',
            chapter: view.chapter,
            entryKey: nextKey,
            returnSpreadIdx: getGallerySpreadForEntry(view.chapter, nextKey),
          },
          dir
        );
      }
    }
  };

  // Initial render
  const initRendered = renderSpreadForState(view);
  leftPage.innerHTML = initRendered.left;
  rightPage.innerHTML = initRendered.right;
  syncChrome();

  // Keyboard navigation
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      stepPage(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      stepPage(-1);
    } else if (e.key === 'Backspace') {
      if (view.mode === 'detail') {
        e.preventDefault();
        transitionTo({ mode: 'gallery', spreadIdx: view.returnSpreadIdx }, 'prev');
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (view.mode === 'detail') {
        transitionTo({ mode: 'gallery', spreadIdx: view.returnSpreadIdx }, 'prev');
      } else {
        cleanup();
        callbacks.onClose();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Touch swipe navigation (guarded against ribbon touches, inner scrolling, multi-touch & touchcancel)
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeActive = false;
  let swipeScrollEl: HTMLElement | null = null;
  let swipeStartScrollTop = 0;
  let swipeStartScrollLeft = 0;

  const cancelSwipe = () => {
    swipeActive = false;
    swipeScrollEl = null;
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) {
      cancelSwipe();
      return;
    }
    const targetEl = e.target instanceof Element ? e.target : null;
    if (targetEl?.closest('.codex-ribbons')) {
      cancelSwipe();
      return;
    }
    const scroller = targetEl?.closest('.codex-page-content, .codex-spread-base') as HTMLElement | null;
    swipeScrollEl = scroller;
    swipeStartScrollTop = scroller ? scroller.scrollTop : 0;
    swipeStartScrollLeft = scroller ? scroller.scrollLeft : 0;
    swipeStartX = e.touches[0].clientX;
    swipeStartY = e.touches[0].clientY;
    swipeActive = true;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!swipeActive) return;
    if (e.touches.length !== 1) {
      cancelSwipe();
      return;
    }
    if (swipeScrollEl) {
      const dsTop = Math.abs(swipeScrollEl.scrollTop - swipeStartScrollTop);
      const dsLeft = Math.abs(swipeScrollEl.scrollLeft - swipeStartScrollLeft);
      if (dsTop > 4 || dsLeft > 4) {
        cancelSwipe();
      }
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (!swipeActive || e.changedTouches.length === 0) {
      cancelSwipe();
      return;
    }
    const scrollDeltaY = swipeScrollEl ? swipeScrollEl.scrollTop - swipeStartScrollTop : 0;
    const scrollDeltaX = swipeScrollEl ? swipeScrollEl.scrollLeft - swipeStartScrollLeft : 0;
    cancelSwipe();

    const rawDx = e.changedTouches[0].clientX - swipeStartX;
    const rawDy = e.changedTouches[0].clientY - swipeStartY;
    const dir = evaluateCodexSwipe({
      rawDx,
      rawDy,
      rotatedLandscape: Boolean(viewport?.isRotatedLandscape()),
      scrollDeltaX,
      scrollDeltaY,
    });
    if (dir !== 0) {
      stepPage(dir);
    }
  };

  stage.addEventListener('touchstart', onTouchStart, { passive: true });
  stage.addEventListener('touchmove', onTouchMove, { passive: true });
  stage.addEventListener('touchend', onTouchEnd, { passive: true });
  stage.addEventListener('touchcancel', cancelSwipe, { passive: true });

  const cleanup = () => {
    if (turnTimer !== null) {
      window.clearTimeout(turnTimer);
      turnTimer = null;
    }
    window.removeEventListener('keydown', onKeyDown);
    stage.removeEventListener('touchstart', onTouchStart);
    stage.removeEventListener('touchmove', onTouchMove);
    stage.removeEventListener('touchend', onTouchEnd);
    stage.removeEventListener('touchcancel', cancelSwipe);
  };

  topBar.querySelector('#btn-close-codex')?.addEventListener('click', () => {
    cleanup();
    callbacks.onClose();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      cleanup();
      callbacks.onClose();
    }
  });

  backdrop.appendChild(shell);
  return { element: backdrop, destroy: cleanup };
}
