export type UiIconShortId =
  | 'gold'
  | 'heart'
  | 'timer'
  | 'banner'
  | 'pause'
  | 'play'
  | 'sound_on'
  | 'sound_off'
  | 'home'
  | 'surrender'
  | 'codex'
  | 'map'
  | 'shield'
  | 'trophy'
  | 'skull'
  | 'relic_pouch'
  | 'dice'
  | 'leave'
  | 'arcane'
  | 'scroll'
  | 'blood_drop'
  | 'anvil'
  | 'gear'
  | 'flame'
  | 'wagon'
  | 'fountain'
  | 'chest'
  | 'compass'
  | 'lock'
  | 'unlock'
  | 'check'
  | 'close'
  | 'trash'
  | 'retry'
  | 'scale'
  | 'stats'
  | 'target'
  | 'fullscreen';

export type UiIconFullId = `icon_${UiIconShortId}`;

export type UiIconSemanticAlias =
  | 'crown'
  | 'medal'
  | 'battle'
  | 'elite'
  | 'event'
  | 'camp'
  | 'shop'
  | 'boss'
  | 'frost'
  | 'void'
  | 'meteor'
  | 'lightning'
  | 'horn'
  | 'shadow'
  | 'altar'
  | 'altar_attack'
  | 'altar_speed'
  | 'altar_production'
  | 'fortress'
  | 'tower'
  | 'blast'
  | 'boss_frost'
  | 'boss_void'
  | 'boss_obsidian'
  | 'frost_nova'
  | 'void_teleport'
  | 'blitz_standard'
  | 'chronicle_grimoire'
  | 'siege_ram'
  | 'holy_shield'
  | 'starfall_barrage'
  | 'blood_fury'
  | 'raise_dead'
  | 'tailwind'
  | 'thorns'
  | 'harvest_horn'
  | 'chain_lightning'
  | 'holy_heal';

export type UiIconId = UiIconShortId | UiIconFullId | UiIconSemanticAlias;

const UI_ICON_SHORT_IDS: readonly UiIconShortId[] = [
  'gold',
  'heart',
  'timer',
  'banner',
  'pause',
  'play',
  'sound_on',
  'sound_off',
  'home',
  'surrender',
  'codex',
  'map',
  'shield',
  'trophy',
  'skull',
  'relic_pouch',
  'dice',
  'leave',
  'arcane',
  'scroll',
  'blood_drop',
  'anvil',
  'gear',
  'flame',
  'wagon',
  'fountain',
  'chest',
  'compass',
  'lock',
  'unlock',
  'check',
  'close',
  'trash',
  'retry',
  'scale',
  'stats',
  'target',
  'fullscreen',
];

const SEMANTIC_ICON_MAP: Record<UiIconSemanticAlias, string> = {
  crown: 'sprites/ui/crown_hard.webp',
  medal: 'sprites/ui/medal_four_kings.webp',
  battle: 'sprites/ui/node_battle.webp',
  elite: 'sprites/ui/node_elite.webp',
  event: 'sprites/ui/node_event.webp',
  camp: 'sprites/ui/node_camp.webp',
  shop: 'sprites/ui/node_shop.webp',
  boss: 'sprites/ui/node_boss.webp',
  frost: 'sprites/vfx/ice_cluster.webp',
  void: 'sprites/vfx/void_rift_gate.webp',
  meteor: 'sprites/vfx/meteor_rock.webp',
  lightning: 'sprites/spells/chain_lightning.webp',
  horn: 'sprites/spells/harvest_horn.webp',
  shadow: 'sprites/affixes/shadow_mage.webp',
  altar: 'sprites/buildings/altar_attack.webp',
  altar_attack: 'sprites/buildings/altar_attack.webp',
  altar_speed: 'sprites/buildings/altar_speed.webp',
  altar_production: 'sprites/buildings/altar_production.webp',
  fortress: 'sprites/buildings/fortress_player_lv3.webp',
  tower: 'sprites/buildings/tower_base_lv3.webp',
  blast: 'sprites/vfx/blast_cloud.webp',
  boss_frost: 'sprites/buildings/boss_frost.webp',
  boss_void: 'sprites/buildings/boss_void.webp',
  boss_obsidian: 'sprites/buildings/boss_obsidian.webp',
  frost_nova: 'sprites/spells/frost_nova.webp',
  void_teleport: 'sprites/spells/void_teleport.webp',
  blitz_standard: 'sprites/relics/blitz_standard.webp',
  chronicle_grimoire: 'sprites/relics/chronicle_grimoire.webp',
  siege_ram: 'sprites/relics/siege_ram.webp',
  holy_shield: 'sprites/spells/holy_shield.webp',
  starfall_barrage: 'sprites/spells/starfall_barrage.webp',
  blood_fury: 'sprites/spells/blood_fury.webp',
  raise_dead: 'sprites/spells/raise_dead.webp',
  tailwind: 'sprites/spells/tailwind.webp',
  thorns: 'sprites/spells/thorns.webp',
  harvest_horn: 'sprites/spells/harvest_horn.webp',
  chain_lightning: 'sprites/spells/chain_lightning.webp',
  holy_heal: 'sprites/spells/holy_heal.webp',
};

const ICON_URL_LOOKUP: Record<string, string> = (() => {
  const map: Record<string, string> = { ...SEMANTIC_ICON_MAP };
  for (const shortId of UI_ICON_SHORT_IDS) {
    const url = `sprites/ui/icon_${shortId}.webp`;
    map[shortId] = url;
    map[`icon_${shortId}`] = url;
  }
  return map;
})();

const LEGACY_EMOJI_MAP: Record<string, string> = {
  '\u{1F4B0}': 'sprites/ui/icon_gold.webp',
  '\u2665': 'sprites/ui/icon_heart.webp',
  '\u2764': 'sprites/ui/icon_heart.webp',
  '\u{1F496}': 'sprites/ui/icon_heart.webp',
  '\u23F1': 'sprites/ui/icon_timer.webp',
  '\u23F3': 'sprites/ui/icon_timer.webp',
  '\u{1F6A9}': 'sprites/ui/icon_banner.webp',
  '\u2691': 'sprites/ui/icon_banner.webp',
  '\u23F8': 'sprites/ui/icon_pause.webp',
  '\u25B6': 'sprites/ui/icon_play.webp',
  '\u25C0': 'sprites/ui/icon_play.webp',
  '\u{1F50A}': 'sprites/ui/icon_sound_on.webp',
  '\u{1F3B5}': 'sprites/ui/icon_sound_on.webp',
  '\u{1F507}': 'sprites/ui/icon_sound_off.webp',
  '\u{1F3E0}': 'sprites/ui/icon_home.webp',
  '\u{1F3F3}': 'sprites/ui/icon_surrender.webp',
  '\u{1F4D6}': 'sprites/ui/icon_codex.webp',
  '\u{1F5FA}': 'sprites/ui/icon_map.webp',
  '\u{1F6E1}': 'sprites/ui/icon_shield.webp',
  '\u{1F3C6}': 'sprites/ui/icon_trophy.webp',
  '\u{1F480}': 'sprites/ui/icon_skull.webp',
  '\u2620': 'sprites/ui/icon_skull.webp',
  '\u{1F3FA}': 'sprites/ui/icon_relic_pouch.webp',
  '\u{1F3B2}': 'sprites/ui/icon_dice.webp',
  '\u{1F6B6}': 'sprites/ui/icon_leave.webp',
  '\u2728': 'sprites/ui/icon_arcane.webp',
  '\u2726': 'sprites/ui/icon_arcane.webp',
  '\u2605': 'sprites/ui/icon_arcane.webp',
  '\u{1F4DC}': 'sprites/ui/icon_scroll.webp',
  '\u{1FA78}': 'sprites/ui/icon_blood_drop.webp',
  '\u2692': 'sprites/ui/icon_anvil.webp',
  '\u2699': 'sprites/ui/icon_gear.webp',
  '\u{1F6E0}': 'sprites/ui/icon_gear.webp',
  '\u{1F525}': 'sprites/ui/icon_flame.webp',
  '\u{1F6D2}': 'sprites/ui/icon_wagon.webp',
  '\u26F2': 'sprites/ui/icon_fountain.webp',
  '\u{1F381}': 'sprites/ui/icon_chest.webp',
  '\u{1F48E}': 'sprites/ui/icon_chest.webp',
  '\u{1F9ED}': 'sprites/ui/icon_compass.webp',
  '\u{1F512}': 'sprites/ui/icon_lock.webp',
  '\u{1F513}': 'sprites/ui/icon_unlock.webp',
  '\u2713': 'sprites/ui/icon_check.webp',
  '\u2714': 'sprites/ui/icon_check.webp',
  '\u2715': 'sprites/ui/icon_close.webp',
  '\u{1F5D1}': 'sprites/ui/icon_trash.webp',
  '\u21BB': 'sprites/ui/icon_retry.webp',
  '\u2696': 'sprites/ui/icon_scale.webp',
  '\u{1F4CA}': 'sprites/ui/icon_stats.webp',
  '\u{1F3AF}': 'sprites/ui/icon_target.webp',
  '\u{1F4F1}': 'sprites/ui/icon_fullscreen.webp',
  '\u26F6': 'sprites/ui/icon_fullscreen.webp',
  '\u{1F451}': 'sprites/ui/crown_hard.webp',
  '\u265B': 'sprites/ui/crown_hard.webp',
  '\u{1F389}': 'sprites/ui/crown_hard.webp',
  '\u{1F3C5}': 'sprites/ui/medal_four_kings.webp',
  '\u2694': 'sprites/ui/node_battle.webp',
  '\u2753': 'sprites/ui/node_event.webp',
  '\u{1F3F0}': 'sprites/buildings/fortress_player_lv3.webp',
  '\u{1F3F9}': 'sprites/buildings/tower_base_lv3.webp',
  '\u26E9': 'sprites/buildings/altar_attack.webp',
  '\u{1F4A5}': 'sprites/vfx/blast_cloud.webp',
  '\u{1F40F}': 'sprites/relics/siege_ram.webp',
  '\u{1F52E}': 'sprites/affixes/shadow_mage.webp',
  '\u{1F4EF}': 'sprites/spells/harvest_horn.webp',
  '\u{1F320}': 'sprites/spells/starfall_barrage.webp',
  '\u2604': 'sprites/vfx/meteor_rock.webp',
  '\u2744': 'sprites/vfx/ice_cluster.webp',
  '\u{1F32A}': 'sprites/spells/tailwind.webp',
  '\u{1F33F}': 'sprites/spells/thorns.webp',
  '\u{1F300}': 'sprites/vfx/void_rift_gate.webp',
  '\u26A1': 'sprites/spells/chain_lightning.webp',
  '\u{1F947}': 'sprites/ui/crown_hard.webp',
  '\u{1F948}': 'sprites/ui/crown_standard.webp',
  '\u{1F949}': 'sprites/ui/crown_casual.webp',
  '\u{1FA93}': 'sprites/factions/orc.webp',
  '\u{1F4A8}': 'sprites/affixes/swift_march.webp',
  '\u{1F9F1}': 'sprites/affixes/fortified_wilds.webp',
};

const FALLBACK_ICON_URL = 'sprites/ui/icon_arcane.webp';

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function getUiIconUrl(keyOrEmoji: string): string {
  const cleaned = keyOrEmoji.replace(/\uFE0F/g, '').trim();
  if (!cleaned) return FALLBACK_ICON_URL;

  if (cleaned.startsWith('sprites/')) {
    return cleaned.endsWith('.webp') ? cleaned : `${cleaned}.webp`;
  }

  const fromId = ICON_URL_LOOKUP[cleaned];
  if (fromId) return fromId;

  const fromEmoji = LEGACY_EMOJI_MAP[cleaned];
  if (fromEmoji) return fromEmoji;

  return FALLBACK_ICON_URL;
}

export function renderUiIconHtml(
  keyOrEmoji: string,
  size = 18,
  alt = '',
  extraClass = ''
): string {
  const url = escapeAttr(getUiIconUrl(keyOrEmoji));
  const safeAlt = escapeAttr(alt);
  const trimmedExtra = extraClass.trim();
  const cls = trimmedExtra ? `ui-sprite-icon ${escapeAttr(trimmedExtra)}` : 'ui-sprite-icon';
  const safeSize = Number.isFinite(size) ? Math.max(1, Math.round(size)) : 18;
  return `<img class="${cls}" src="${url}" width="${safeSize}" height="${safeSize}" alt="${safeAlt}" draggable="false" />`;
}

export function inferToastIconFromText(msg: string): string | undefined {
  const text = msg.trim();
  if (!text) return undefined;

  if (text.includes('达成勋章') || text.includes('勋章')) return 'medal';
  if (
    text.includes('通关皇冠') ||
    text.includes('新难度通关皇冠') ||
    text.includes('解锁新派系') ||
    text.includes('已被攻破')
  ) {
    return 'crown';
  }
  if (text.includes('圣光壁垒') || text.includes('格挡')) return 'shield';
  if (text.includes('陨石')) return 'meteor';
  if (text.includes('暴风雪') || text.includes('霜语女王') || text.includes('冰封')) return 'frost';
  if (text.includes('虚空锚点') || text.includes('虚空裂隙') || text.includes('虚空领主')) return 'void';
  if (text.includes('黑曜护盾') || text.includes('碎裂')) return 'blast';
  if (text.includes('黑曜暴君') || text.includes('熔岩魔堡')) return 'boss_obsidian';
  if (text.includes('暗影法师') || text.includes('暗影箭雨')) return 'shadow';
  if (text.includes('时间魔典')) return 'chronicle_grimoire';
  if (text.includes('攻城槌') || text.includes('震慑')) return 'siege_ram';
  if (text.includes('闪电战旗')) return 'blitz_standard';
  if (text.includes('连锁雷霆') || text.includes('雷霆') || text.includes('共鸣')) return 'lightning';
  if (text.includes('丰收号角') || text.includes('号角')) return 'horn';
  if (text.includes('祭坛')) {
    if (text.includes('产兵') || text.includes('产能')) return 'altar_production';
    if (text.includes('移速') || text.includes('攻速')) return 'altar_speed';
    return 'altar_attack';
  }
  if (text.includes('精英词条')) return 'elite';
  if (text.includes('冷却中')) return 'timer';
  if (text.includes('暂停')) return 'pause';
  if (text.includes('投降') || text.includes('撤退')) return 'surrender';
  if (text.includes('购买成功') || text.includes('金币') || text.includes('军费')) return 'gold';
  if (text.includes('远征之心') || text.includes('红心')) return 'heart';
  if (text.includes('刷新商队') || text.includes('货架')) return 'dice';
  if (text.includes('战败') || text.includes('失守')) return 'skull';
  if (text.includes('胜利')) return 'trophy';
  if (text.includes('增兵') || text.includes('开局 +')) return 'banner';
  if (text.includes('已选中') || text.includes('法术') || text.includes('圣物')) return 'arcane';

  return undefined;
}
