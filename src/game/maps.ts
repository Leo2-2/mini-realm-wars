import { WORLD_HEIGHT, WORLD_WIDTH } from './constants';
import { EdgeState, MapBlueprint, NodeState, SceneryProp, Vec2 } from './types';

export const MAPS: MapBlueprint[] = [
  // 1. Emerald Valley (1v1 Classic)
  {
    id: 'emerald_valley',
    name: '翡翠河谷',
    modeTag: '1v1 经典',
    description: '流畅曲道与中路要塞争夺，含上下魔导尖塔、神殿祭坛与侧翼近道，最适合体验半路拦截与补给线。',
    theme: 'meadow',
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    symmetricNeutralPairs: [['m_west', 'm_east']],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 155, y: 360, troops: 24, level: 1 },
      { id: 'p_top', type: 'camp', team: 'player', x: 325, y: 175, troops: 12, level: 1 },
      { id: 'p_bot', type: 'tower', team: 'player', x: 340, y: 535, troops: 10, level: 1 },

      { id: 'm_altar', type: 'altar', team: 'neutral', x: 640, y: 145, troops: 14, altarBuff: 'attack' },
      { id: 'm_fort', type: 'fortress', team: 'neutral', x: 640, y: 360, troops: 18, level: 1 },
      { id: 'm_spire', type: 'spire', team: 'neutral', x: 640, y: 575, troops: 12, level: 1 },
      { id: 'm_west', type: 'camp', team: 'neutral', x: 465, y: 355, troops: 9, level: 1 },
      { id: 'm_east', type: 'camp', team: 'neutral', x: 815, y: 365, troops: 9, level: 1 },

      { id: 'e_top', type: 'tower', team: 'enemy1', x: 940, y: 185, troops: 10, level: 1 },
      { id: 'e_bot', type: 'camp', team: 'enemy1', x: 955, y: 545, troops: 12, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1125, y: 360, troops: 24, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_top', curve: -26 },
      { from: 'p_main', to: 'p_bot', curve: 26 },
      { from: 'p_main', to: 'm_west', curve: 12 },
      { from: 'p_top', to: 'm_west', curve: -16 },
      { from: 'p_bot', to: 'm_west', curve: 16 },
      { from: 'p_top', to: 'm_altar', curve: -32 },
      { from: 'p_bot', to: 'm_spire', curve: 32 },

      { from: 'm_west', to: 'm_fort', curve: -10 },
      { from: 'm_fort', to: 'm_east', curve: 10 },
      { from: 'm_altar', to: 'm_fort', curve: 18 },
      { from: 'm_spire', to: 'm_fort', curve: -18 },

      { from: 'm_altar', to: 'e_top', curve: -32 },
      { from: 'm_spire', to: 'e_bot', curve: 32 },
      { from: 'm_east', to: 'e_top', curve: -16 },
      { from: 'm_east', to: 'e_bot', curve: 16 },
      { from: 'm_east', to: 'e_main', curve: -12 },
      { from: 'e_top', to: 'e_main', curve: -26 },
      { from: 'e_bot', to: 'e_main', curve: 26 },
    ],
  },

  // 2. Twin Bridges (1v1 Siege)
  {
    id: 'twin_bridges',
    name: '双堡咽喉',
    modeTag: '1v1 攻坚',
    description: '南北两座坚石要塞锁死正面通道，中央双箭塔交叉火力网，考验连划合围与法术破局。',
    theme: 'autumn',
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    symmetricNeutralPairs: [
      ['p_spire', 'e_spire'],
      ['c_tower1', 'c_tower2'],
    ],
    nodes: [
      { id: 'p_base', type: 'camp', team: 'player', x: 145, y: 245, troops: 22, level: 1 },
      { id: 'p_low', type: 'camp', team: 'player', x: 185, y: 505, troops: 16, level: 1 },
      { id: 'p_spire', type: 'spire', team: 'neutral', x: 355, y: 375, troops: 8, level: 1 },

      { id: 'n_fort', type: 'fortress', team: 'neutral', x: 565, y: 180, troops: 16, level: 1 },
      { id: 's_fort', type: 'fortress', team: 'neutral', x: 715, y: 540, troops: 16, level: 1 },
      { id: 'c_tower1', type: 'tower', team: 'neutral', x: 540, y: 410, troops: 11, level: 1 },
      { id: 'c_tower2', type: 'tower', team: 'neutral', x: 740, y: 310, troops: 11, level: 1 },
      { id: 'c_altar', type: 'altar', team: 'neutral', x: 640, y: 360, troops: 14, altarBuff: 'production' },

      { id: 'e_spire', type: 'spire', team: 'neutral', x: 925, y: 345, troops: 8, level: 1 },
      { id: 'e_high', type: 'camp', team: 'enemy1', x: 1095, y: 215, troops: 16, level: 1 },
      { id: 'e_base', type: 'camp', team: 'enemy1', x: 1135, y: 475, troops: 22, level: 1 },
    ],
    edges: [
      { from: 'p_base', to: 'p_low', curve: -20 },
      { from: 'p_base', to: 'p_spire', curve: 18 },
      { from: 'p_low', to: 'p_spire', curve: -18 },
      { from: 'p_base', to: 'n_fort', curve: -36 },
      { from: 'p_spire', to: 'n_fort', curve: -12 },
      { from: 'p_spire', to: 'c_tower1', curve: 14 },
      { from: 'p_low', to: 'c_tower1', curve: 26 },
      { from: 'p_low', to: 's_fort', curve: 45, isShortcut: true },

      { from: 'n_fort', to: 'c_altar', curve: -15 },
      { from: 'c_tower1', to: 'c_altar', curve: 10 },
      { from: 'c_tower2', to: 'c_altar', curve: -10 },
      { from: 's_fort', to: 'c_altar', curve: 15 },
      { from: 'n_fort', to: 'c_tower2', curve: -14 },
      { from: 'c_tower1', to: 's_fort', curve: 14 },

      { from: 'n_fort', to: 'e_high', curve: -45, isShortcut: true },
      { from: 'c_tower2', to: 'e_high', curve: -22 },
      { from: 'c_tower2', to: 'e_spire', curve: -12 },
      { from: 's_fort', to: 'e_spire', curve: 14 },
      { from: 's_fort', to: 'e_base', curve: 34 },
      { from: 'e_spire', to: 'e_high', curve: 16 },
      { from: 'e_spire', to: 'e_base', curve: -16 },
      { from: 'e_high', to: 'e_base', curve: 20 },
    ],
  },

  // 3. Three Crowns (1v1v1 Free-for-all)
  {
    id: 'three_crowns',
    name: '三王逐鹿',
    modeTag: '1v1v1 混战',
    description: '人类、兽人、亡灵三方同图乱斗！AI 绝不偏袒针对玩家，善用半路拦截坐山观虎斗、黄雀在后。',
    theme: 'highland',
    enemies: [
      { team: 'enemy1', personality: 'raider' },
      { team: 'enemy2', personality: 'expander' },
    ],
    symmetricNeutralPairs: [
      ['n_nw', 'n_ne'],
      ['n_sw', 'n_se'],
    ],
    nodes: [
      { id: 'p_home', type: 'camp', team: 'player', x: 180, y: 545, troops: 24, level: 1 },
      { id: 'p_wing', type: 'camp', team: 'player', x: 255, y: 345, troops: 11, level: 1 },

      { id: 'e1_home', type: 'camp', team: 'enemy1', x: 1100, y: 545, troops: 24, level: 1 },
      { id: 'e1_wing', type: 'camp', team: 'enemy1', x: 1025, y: 345, troops: 11, level: 1 },

      { id: 'e2_home', type: 'camp', team: 'enemy2', x: 640, y: 120, troops: 24, level: 1 },
      { id: 'e2_wing', type: 'spire', team: 'enemy2', x: 640, y: 245, troops: 11, level: 1 },

      { id: 'n_center', type: 'altar', team: 'neutral', x: 640, y: 405, troops: 16, altarBuff: 'speed' },
      { id: 'n_nw', type: 'fortress', team: 'neutral', x: 435, y: 215, troops: 13, level: 1 },
      { id: 'n_ne', type: 'fortress', team: 'neutral', x: 845, y: 215, troops: 13, level: 1 },
      { id: 'n_south', type: 'fortress', team: 'neutral', x: 640, y: 575, troops: 13, level: 1 },
      { id: 'n_sw', type: 'tower', team: 'neutral', x: 445, y: 475, troops: 10, level: 1 },
      { id: 'n_se', type: 'tower', team: 'neutral', x: 835, y: 475, troops: 10, level: 1 },
    ],
    edges: [
      { from: 'p_home', to: 'p_wing', curve: -20 },
      { from: 'p_home', to: 'n_sw', curve: 16 },
      { from: 'p_home', to: 'n_south', curve: 32 },
      { from: 'p_wing', to: 'n_nw', curve: -22 },
      { from: 'p_wing', to: 'n_sw', curve: 12 },

      { from: 'e1_home', to: 'e1_wing', curve: 20 },
      { from: 'e1_home', to: 'n_se', curve: -16 },
      { from: 'e1_home', to: 'n_south', curve: -32 },
      { from: 'e1_wing', to: 'n_ne', curve: 22 },
      { from: 'e1_wing', to: 'n_se', curve: -12 },

      { from: 'e2_home', to: 'e2_wing', curve: 0 },
      { from: 'e2_home', to: 'n_nw', curve: -26 },
      { from: 'e2_home', to: 'n_ne', curve: 26 },
      { from: 'e2_wing', to: 'n_nw', curve: -10 },
      { from: 'e2_wing', to: 'n_ne', curve: 10 },
      { from: 'e2_wing', to: 'n_center', curve: 0 },

      { from: 'n_nw', to: 'n_center', curve: 14 },
      { from: 'n_ne', to: 'n_center', curve: -14 },
      { from: 'n_sw', to: 'n_center', curve: -10 },
      { from: 'n_se', to: 'n_center', curve: 10 },
      { from: 'n_sw', to: 'n_south', curve: 14 },
      { from: 'n_se', to: 'n_south', curve: -14 },
      { from: 'n_south', to: 'n_center', curve: 0 },
    ],
  },

  // 4. Windmill Cross (1v1 High-Tempo Skirmish)
  {
    id: 'windmill_cross',
    name: '风车十字',
    modeTag: '1v1 疾攻',
    description: '四角环道交汇于中央神殿祭坛，短路径高频半路拦截与反手偷家，节奏极其爽快。',
    theme: 'meadow',
    enemies: [{ team: 'enemy1', personality: 'raider' }],
    symmetricNeutralPairs: [
      ['m_nw', 'm_se'],
      ['m_sw', 'm_ne'],
    ],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 150, y: 360, troops: 24, level: 1 },
      { id: 'p_n', type: 'camp', team: 'player', x: 335, y: 165, troops: 11, level: 1 },
      { id: 'p_s', type: 'tower', team: 'player', x: 335, y: 555, troops: 11, level: 1 },

      { id: 'm_n', type: 'spire', team: 'neutral', x: 640, y: 120, troops: 12, level: 1 },
      { id: 'm_s', type: 'fortress', team: 'neutral', x: 640, y: 600, troops: 15, level: 1 },
      { id: 'm_nw', type: 'camp', team: 'neutral', x: 495, y: 225, troops: 9, level: 1 },
      { id: 'm_sw', type: 'camp', team: 'neutral', x: 495, y: 495, troops: 9, level: 1 },
      { id: 'm_altar', type: 'altar', team: 'neutral', x: 640, y: 360, troops: 14, altarBuff: 'attack' },
      { id: 'm_ne', type: 'camp', team: 'neutral', x: 785, y: 225, troops: 9, level: 1 },
      { id: 'm_se', type: 'camp', team: 'neutral', x: 785, y: 495, troops: 9, level: 1 },

      { id: 'e_n', type: 'tower', team: 'enemy1', x: 945, y: 165, troops: 11, level: 1 },
      { id: 'e_s', type: 'camp', team: 'enemy1', x: 945, y: 555, troops: 11, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1130, y: 360, troops: 24, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_n', curve: -24 },
      { from: 'p_main', to: 'p_s', curve: 24 },
      { from: 'p_main', to: 'm_nw', curve: -12 },
      { from: 'p_main', to: 'm_sw', curve: 12 },
      { from: 'p_n', to: 'm_nw', curve: 12 },
      { from: 'p_n', to: 'm_n', curve: -28 },
      { from: 'p_s', to: 'm_sw', curve: -12 },
      { from: 'p_s', to: 'm_s', curve: 28 },

      { from: 'm_nw', to: 'm_n', curve: -14 },
      { from: 'm_nw', to: 'm_altar', curve: 12 },
      { from: 'm_sw', to: 'm_s', curve: 14 },
      { from: 'm_sw', to: 'm_altar', curve: -12 },
      { from: 'm_ne', to: 'm_n', curve: 14 },
      { from: 'm_ne', to: 'm_altar', curve: -12 },
      { from: 'm_se', to: 'm_s', curve: -14 },
      { from: 'm_se', to: 'm_altar', curve: 12 },
      { from: 'm_nw', to: 'm_sw', curve: -18, isShortcut: true },
      { from: 'm_ne', to: 'm_se', curve: 18, isShortcut: true },

      { from: 'm_n', to: 'e_n', curve: -28 },
      { from: 'm_s', to: 'e_s', curve: 28 },
      { from: 'm_ne', to: 'e_n', curve: -12 },
      { from: 'm_se', to: 'e_s', curve: 12 },
      { from: 'm_ne', to: 'e_main', curve: 12 },
      { from: 'm_se', to: 'e_main', curve: -12 },
      { from: 'e_n', to: 'e_main', curve: -24 },
      { from: 'e_s', to: 'e_main', curve: 24 },
    ],
  },

  // 5. Spire Cloister (1v1 Arcane Corridor)
  {
    id: 'spire_cloister',
    name: '尖塔回廊',
    modeTag: '1v1 魔导',
    description: '上下对称魔导尖塔带与中路双箭塔长廊，法术急速流与疾风/路障博弈的主舞台。',
    theme: 'autumn',
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    symmetricNeutralPairs: [
      ['m_w_gate', 'm_e_gate'],
      ['m_t1', 'm_t2'],
    ],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 145, y: 360, troops: 24, level: 1 },
      { id: 'p_top', type: 'spire', team: 'player', x: 315, y: 170, troops: 11, level: 1 },
      { id: 'p_bot', type: 'camp', team: 'player', x: 315, y: 550, troops: 12, level: 1 },

      { id: 'm_w_gate', type: 'fortress', team: 'neutral', x: 460, y: 360, troops: 13, level: 1 },
      { id: 'm_t1', type: 'tower', team: 'neutral', x: 580, y: 265, troops: 10, level: 1 },
      { id: 'm_t2', type: 'tower', team: 'neutral', x: 700, y: 455, troops: 10, level: 1 },
      { id: 'm_e_gate', type: 'fortress', team: 'neutral', x: 820, y: 360, troops: 13, level: 1 },
      { id: 'm_top_spire', type: 'spire', team: 'neutral', x: 640, y: 130, troops: 12, level: 1 },
      { id: 'm_bot_altar', type: 'altar', team: 'neutral', x: 640, y: 590, troops: 14, altarBuff: 'speed' },

      { id: 'e_top', type: 'camp', team: 'enemy1', x: 965, y: 170, troops: 12, level: 1 },
      { id: 'e_bot', type: 'spire', team: 'enemy1', x: 965, y: 550, troops: 11, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1135, y: 360, troops: 24, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_top', curve: -24 },
      { from: 'p_main', to: 'p_bot', curve: 24 },
      { from: 'p_main', to: 'm_w_gate', curve: 8 },
      { from: 'p_top', to: 'm_w_gate', curve: -12 },
      { from: 'p_bot', to: 'm_w_gate', curve: 12 },
      { from: 'p_top', to: 'm_top_spire', curve: -30 },
      { from: 'p_bot', to: 'm_bot_altar', curve: 30 },

      { from: 'm_w_gate', to: 'm_t1', curve: -16 },
      { from: 'm_w_gate', to: 'm_t2', curve: 18 },
      { from: 'm_t1', to: 'm_t2', curve: 0 },
      { from: 'm_t1', to: 'm_top_spire', curve: -14 },
      { from: 'm_t2', to: 'm_bot_altar', curve: 14 },
      { from: 'm_t1', to: 'm_e_gate', curve: -18 },
      { from: 'm_t2', to: 'm_e_gate', curve: 16 },

      { from: 'm_top_spire', to: 'e_top', curve: -30 },
      { from: 'm_bot_altar', to: 'e_bot', curve: 30 },
      { from: 'm_e_gate', to: 'e_top', curve: -12 },
      { from: 'm_e_gate', to: 'e_bot', curve: 12 },
      { from: 'm_e_gate', to: 'e_main', curve: -8 },
      { from: 'e_top', to: 'e_main', curve: -24 },
      { from: 'e_bot', to: 'e_main', curve: 24 },
    ],
  },

  // 6. Iron Bastion (1v1 Fortress Chokepoint + Long Flanks)
  {
    id: 'iron_bastion',
    name: '铁壁关隘',
    modeTag: '1v1 阵地',
    description: '中路双层坚石要塞死磕与极长南北绕后秘道，考验持久补给洪流、连划攻坚与虚空传送破局。',
    theme: 'highland',
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    symmetricNeutralPairs: [['m_w_fort', 'm_e_fort']],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 145, y: 360, troops: 24, level: 1 },
      { id: 'p_nw', type: 'camp', team: 'player', x: 295, y: 155, troops: 12, level: 1 },
      { id: 'p_sw', type: 'camp', team: 'player', x: 295, y: 565, troops: 12, level: 1 },

      { id: 'm_w_fort', type: 'fortress', team: 'neutral', x: 485, y: 360, troops: 16, level: 1 },
      { id: 'm_e_fort', type: 'fortress', team: 'neutral', x: 795, y: 360, troops: 16, level: 1 },
      { id: 'm_n_pass', type: 'tower', team: 'neutral', x: 640, y: 130, troops: 12, level: 1 },
      { id: 'm_c_altar', type: 'altar', team: 'neutral', x: 640, y: 265, troops: 14, altarBuff: 'production' },
      { id: 'm_c_camp', type: 'camp', team: 'neutral', x: 640, y: 455, troops: 11, level: 1 },
      { id: 'm_s_pass', type: 'spire', team: 'neutral', x: 640, y: 590, troops: 12, level: 1 },

      { id: 'e_ne', type: 'camp', team: 'enemy1', x: 985, y: 155, troops: 12, level: 1 },
      { id: 'e_se', type: 'camp', team: 'enemy1', x: 985, y: 565, troops: 12, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1135, y: 360, troops: 24, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_nw', curve: -22 },
      { from: 'p_main', to: 'p_sw', curve: 22 },
      { from: 'p_main', to: 'm_w_fort', curve: 0 },
      { from: 'p_nw', to: 'm_w_fort', curve: -14 },
      { from: 'p_sw', to: 'm_w_fort', curve: 14 },
      { from: 'p_nw', to: 'm_n_pass', curve: -36, isShortcut: true },
      { from: 'p_sw', to: 'm_s_pass', curve: 36, isShortcut: true },

      { from: 'm_w_fort', to: 'm_c_altar', curve: -12 },
      { from: 'm_w_fort', to: 'm_c_camp', curve: 12 },
      { from: 'm_c_altar', to: 'm_n_pass', curve: 0 },
      { from: 'm_c_camp', to: 'm_s_pass', curve: 0 },
      { from: 'm_c_altar', to: 'm_c_camp', curve: 0 },
      { from: 'm_e_fort', to: 'm_c_altar', curve: 12 },
      { from: 'm_e_fort', to: 'm_c_camp', curve: -12 },

      { from: 'm_n_pass', to: 'e_ne', curve: -36, isShortcut: true },
      { from: 'm_s_pass', to: 'e_se', curve: 36, isShortcut: true },
      { from: 'm_e_fort', to: 'e_ne', curve: -14 },
      { from: 'm_e_fort', to: 'e_se', curve: 14 },
      { from: 'm_e_fort', to: 'e_main', curve: 0 },
      { from: 'e_ne', to: 'e_main', curve: -22 },
      { from: 'e_se', to: 'e_main', curve: 22 },
    ],
  },

  // 7. Frostmoon Isles (1v1 Wide Three-Lane Macro)
  {
    id: 'frostmoon_isles',
    name: '霜月群岛',
    modeTag: '1v1 宽域',
    description: '宽阵地三线多营地互联网络，考验多点持久补给网调度、大兵团拉扯与全局产能运营。',
    theme: 'meadow',
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    symmetricNeutralPairs: [
      ['w_top', 'e_w_bot'],
      ['w_mid', 'e_w_mid'],
      ['w_bot', 'e_w_top'],
    ],
    nodes: [
      { id: 'p_top', type: 'camp', team: 'player', x: 165, y: 175, troops: 15, level: 1 },
      { id: 'p_mid', type: 'fortress', team: 'player', x: 150, y: 360, troops: 20, level: 1 },
      { id: 'p_bot', type: 'camp', team: 'player', x: 165, y: 545, troops: 15, level: 1 },

      { id: 'w_top', type: 'camp', team: 'neutral', x: 430, y: 155, troops: 10, level: 1 },
      { id: 'w_mid', type: 'tower', team: 'neutral', x: 445, y: 360, troops: 11, level: 1 },
      { id: 'w_bot', type: 'spire', team: 'neutral', x: 430, y: 565, troops: 10, level: 1 },

      { id: 'c_top', type: 'camp', team: 'neutral', x: 640, y: 245, troops: 12, level: 1 },
      { id: 'c_bot', type: 'altar', team: 'neutral', x: 640, y: 475, troops: 14, altarBuff: 'attack' },

      { id: 'e_w_top', type: 'spire', team: 'neutral', x: 850, y: 155, troops: 10, level: 1 },
      { id: 'e_w_mid', type: 'tower', team: 'neutral', x: 835, y: 360, troops: 11, level: 1 },
      { id: 'e_w_bot', type: 'camp', team: 'neutral', x: 850, y: 565, troops: 10, level: 1 },

      { id: 'e_top', type: 'camp', team: 'enemy1', x: 1115, y: 175, troops: 15, level: 1 },
      { id: 'e_mid', type: 'fortress', team: 'enemy1', x: 1130, y: 360, troops: 20, level: 1 },
      { id: 'e_bot', type: 'camp', team: 'enemy1', x: 1115, y: 545, troops: 15, level: 1 },
    ],
    edges: [
      { from: 'p_top', to: 'p_mid', curve: -18 },
      { from: 'p_mid', to: 'p_bot', curve: 18 },
      { from: 'p_top', to: 'w_top', curve: -20 },
      { from: 'p_mid', to: 'w_mid', curve: 0 },
      { from: 'p_bot', to: 'w_bot', curve: 20 },
      { from: 'p_top', to: 'w_mid', curve: 12 },
      { from: 'p_bot', to: 'w_mid', curve: -12 },

      { from: 'w_top', to: 'c_top', curve: -16 },
      { from: 'w_mid', to: 'c_top', curve: -10 },
      { from: 'w_mid', to: 'c_bot', curve: 10 },
      { from: 'w_bot', to: 'c_bot', curve: 16 },
      { from: 'w_top', to: 'e_w_top', curve: -34, isShortcut: true },
      { from: 'w_bot', to: 'e_w_bot', curve: 34, isShortcut: true },
      { from: 'c_top', to: 'c_bot', curve: 0 },

      { from: 'c_top', to: 'e_w_top', curve: -16 },
      { from: 'c_top', to: 'e_w_mid', curve: -10 },
      { from: 'c_bot', to: 'e_w_mid', curve: 10 },
      { from: 'c_bot', to: 'e_w_bot', curve: 16 },

      { from: 'e_w_top', to: 'e_top', curve: -20 },
      { from: 'e_w_mid', to: 'e_mid', curve: 0 },
      { from: 'e_w_bot', to: 'e_bot', curve: 20 },
      { from: 'e_w_mid', to: 'e_top', curve: -12 },
      { from: 'e_w_mid', to: 'e_bot', curve: 12 },
      { from: 'e_top', to: 'e_mid', curve: 18 },
      { from: 'e_mid', to: 'e_bot', curve: -18 },
    ],
  },

  // 8. Triad Citadel (1v1v1 Symmetric Fortress Ring)
  {
    id: 'triad_citadel',
    name: '群雄分鼎',
    modeTag: '1v1v1 混战',
    description: '三方外环营地群拱卫中心坚石要塞与箭塔防线，严格三向对称，绝不偏袒任何一方。',
    theme: 'highland',
    enemies: [
      { team: 'enemy1', personality: 'turtle' },
      { team: 'enemy2', personality: 'raider' },
    ],
    symmetricNeutralPairs: [
      ['n_nw', 'n_ne'],
      ['n_sw', 'n_se'],
    ],
    nodes: [
      { id: 'p_home', type: 'camp', team: 'player', x: 165, y: 555, troops: 24, level: 1 },
      { id: 'p_out', type: 'camp', team: 'player', x: 300, y: 440, troops: 12, level: 1 },

      { id: 'e1_home', type: 'camp', team: 'enemy1', x: 1115, y: 555, troops: 24, level: 1 },
      { id: 'e1_out', type: 'camp', team: 'enemy1', x: 980, y: 440, troops: 12, level: 1 },

      { id: 'e2_home', type: 'camp', team: 'enemy2', x: 640, y: 110, troops: 24, level: 1 },
      { id: 'e2_out', type: 'camp', team: 'enemy2', x: 640, y: 240, troops: 12, level: 1 },

      { id: 'n_center', type: 'fortress', team: 'neutral', x: 640, y: 415, troops: 18, level: 1 },
      { id: 'n_nw', type: 'spire', team: 'neutral', x: 430, y: 215, troops: 11, level: 1 },
      { id: 'n_ne', type: 'spire', team: 'neutral', x: 850, y: 215, troops: 11, level: 1 },
      { id: 'n_south', type: 'altar', team: 'neutral', x: 640, y: 585, troops: 13, altarBuff: 'speed' },
      { id: 'n_sw', type: 'tower', team: 'neutral', x: 455, y: 515, troops: 10, level: 1 },
      { id: 'n_se', type: 'tower', team: 'neutral', x: 825, y: 515, troops: 10, level: 1 },
    ],
    edges: [
      { from: 'p_home', to: 'p_out', curve: -18 },
      { from: 'p_home', to: 'n_sw', curve: 18 },
      { from: 'p_out', to: 'n_nw', curve: -24 },
      { from: 'p_out', to: 'n_sw', curve: 10 },
      { from: 'p_out', to: 'n_center', curve: -12 },

      { from: 'e1_home', to: 'e1_out', curve: 18 },
      { from: 'e1_home', to: 'n_se', curve: -18 },
      { from: 'e1_out', to: 'n_ne', curve: 24 },
      { from: 'e1_out', to: 'n_se', curve: -10 },
      { from: 'e1_out', to: 'n_center', curve: 12 },

      { from: 'e2_home', to: 'e2_out', curve: 0 },
      { from: 'e2_home', to: 'n_nw', curve: -26 },
      { from: 'e2_home', to: 'n_ne', curve: 26 },
      { from: 'e2_out', to: 'n_nw', curve: -10 },
      { from: 'e2_out', to: 'n_ne', curve: 10 },
      { from: 'e2_out', to: 'n_center', curve: 0 },

      { from: 'n_nw', to: 'n_center', curve: 14 },
      { from: 'n_ne', to: 'n_center', curve: -14 },
      { from: 'n_sw', to: 'n_center', curve: -10 },
      { from: 'n_se', to: 'n_center', curve: 10 },
      { from: 'n_sw', to: 'n_south', curve: 16 },
      { from: 'n_se', to: 'n_south', curve: -16 },
      { from: 'n_south', to: 'n_center', curve: 0 },
    ],
  },

  // 9. Obsidian Citadel (Act 3 Mechanized Final Boss Arena: 黑曜暴君 · 熔岩魔堡)
  {
    id: 'obsidian_citadel',
    name: '熔岩魔堡',
    modeTag: 'Boss 机制战',
    description:
      '黑曜暴君坐镇 4 级熔岩魔堡并附带 3 层黑曜护盾：占领南北双符文祭坛可逐层削盾（或强攻破盾），并留意每 22 秒的暴君陨石点名！',
    theme: 'highland',
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 135, y: 360, troops: 28, level: 1 },
      { id: 'p_north', type: 'camp', team: 'player', x: 280, y: 175, troops: 14, level: 1 },
      { id: 'p_south', type: 'tower', team: 'player', x: 280, y: 545, troops: 12, level: 1 },

      { id: 'm_nw', type: 'camp', team: 'neutral', x: 470, y: 205, troops: 12, level: 1 },
      { id: 'm_mid', type: 'spire', team: 'neutral', x: 495, y: 360, troops: 14, level: 1 },
      { id: 'm_sw', type: 'camp', team: 'neutral', x: 470, y: 515, troops: 12, level: 1 },

      {
        id: 'seal_north',
        type: 'altar',
        team: 'neutral',
        x: 740,
        y: 135,
        troops: 16,
        altarBuff: 'attack',
        isBossSealAltar: true,
      },
      { id: 'm_gate', type: 'fortress', team: 'neutral', x: 725, y: 360, troops: 18, level: 1 },
      {
        id: 'seal_south',
        type: 'altar',
        team: 'neutral',
        x: 740,
        y: 585,
        troops: 16,
        altarBuff: 'production',
        isBossSealAltar: true,
      },

      { id: 'e_north', type: 'tower', team: 'enemy1', x: 945, y: 195, troops: 14, level: 2 },
      { id: 'e_south', type: 'camp', team: 'enemy1', x: 945, y: 525, troops: 16, level: 1 },
      {
        id: 'boss_core',
        type: 'fortress',
        team: 'enemy1',
        x: 1110,
        y: 360,
        troops: 38,
        level: 3,
        isBossCore: true,
      },
    ],
    edges: [
      { from: 'p_main', to: 'p_north', curve: -20 },
      { from: 'p_main', to: 'p_south', curve: 20 },
      { from: 'p_main', to: 'm_mid', curve: 0 },
      { from: 'p_north', to: 'm_nw', curve: -14 },
      { from: 'p_north', to: 'm_mid', curve: 10 },
      { from: 'p_south', to: 'm_sw', curve: 14 },
      { from: 'p_south', to: 'm_mid', curve: -10 },

      { from: 'm_nw', to: 'seal_north', curve: -20 },
      { from: 'm_nw', to: 'm_mid', curve: 10 },
      { from: 'm_nw', to: 'm_gate', curve: -12 },
      { from: 'm_sw', to: 'seal_south', curve: 20 },
      { from: 'm_sw', to: 'm_mid', curve: -10 },
      { from: 'm_sw', to: 'm_gate', curve: 12 },
      { from: 'm_mid', to: 'm_gate', curve: 0 },
      { from: 'seal_north', to: 'm_gate', curve: 14 },
      { from: 'seal_south', to: 'm_gate', curve: -14 },

      { from: 'seal_north', to: 'e_north', curve: -18 },
      { from: 'seal_south', to: 'e_south', curve: 18 },
      { from: 'm_gate', to: 'e_north', curve: -14 },
      { from: 'm_gate', to: 'e_south', curve: 14 },
      { from: 'm_gate', to: 'boss_core', curve: 0 },
      { from: 'e_north', to: 'boss_core', curve: -24 },
      { from: 'e_south', to: 'boss_core', curve: 24 },
    ],
  },
];

export function sampleQuadCurve(a: Vec2, c: Vec2, b: Vec2, t: number): Vec2 {
  const inv = 1 - t;
  return {
    x: inv * inv * a.x + 2 * inv * t * c.x + t * t * b.x,
    y: inv * inv * a.y + 2 * inv * t * c.y + t * t * b.y,
  };
}

export function estimateQuadLength(a: Vec2, c: Vec2, b: Vec2): number {
  let len = 0;
  let prev = a;
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const pt = sampleQuadCurve(a, c, b, i / steps);
    len += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    prev = pt;
  }
  return len;
}

export function buildEdgeState(
  idx: number,
  bp: MapBlueprint['edges'][number],
  nodeMap: Map<string, NodeState>
): EdgeState {
  const a = nodeMap.get(bp.from)!;
  const b = nodeMap.get(bp.to)!;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  const curve = bp.curve ?? 0;
  const cx = mx + nx * curve;
  const cy = my + ny * curve;
  return {
    id: `e_${idx}_${bp.from}_${bp.to}`,
    from: bp.from,
    to: bp.to,
    cx,
    cy,
    length: estimateQuadLength(a, { x: cx, y: cy }, b),
    isShortcut: bp.isShortcut,
  };
}

export function generateScenery(nodes: NodeState[], edges: EdgeState[], seedStr: string): SceneryProp[] {
  let seed = 1337;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const roadSamples: Vec2[] = [];
  for (const e of edges) {
    const a = nodeMap.get(e.from)!;
    const b = nodeMap.get(e.to)!;
    for (let i = 0; i <= 18; i++) {
      roadSamples.push(sampleQuadCurve(a, { x: e.cx, y: e.cy }, b, i / 18));
    }
  }

  const props: SceneryProp[] = [];
  const isClear = (
    x: number,
    y: number,
    minNodeDist: number,
    minRoadDist: number,
    minPropDist: number
  ) => {
    for (const n of nodes) {
      if (Math.hypot(x - n.x, y - n.y) < minNodeDist) return false;
    }
    for (const rp of roadSamples) {
      if (Math.hypot(x - rp.x, y - rp.y) < minRoadDist) return false;
    }
    for (const p of props) {
      if (p.kind === 'flowers') continue;
      if (Math.hypot(x - p.x, y - p.y) < minPropDist) return false;
    }
    return true;
  };

  // Layer 1: Lush perimeter forest framing
  const perimeterPoints: Vec2[] = [];
  for (let x = 25; x <= WORLD_WIDTH - 25; x += 68) {
    if (x < 340 || x > 940) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: 24 + rand() * 32 });
    } else if (rand() < 0.35) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 20, y: 18 + rand() * 16 });
    }
    perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: WORLD_HEIGHT - 16 - rand() * 34 });
  }
  for (let y = 78; y <= WORLD_HEIGHT - 78; y += 72) {
    perimeterPoints.push({ x: 8 + rand() * 34, y: y + (rand() - 0.5) * 22 });
    perimeterPoints.push({ x: WORLD_WIDTH - 8 - rand() * 34, y: y + (rand() - 0.5) * 22 });
    if (rand() < 0.65) {
      perimeterPoints.push({ x: -38 + rand() * 22, y: y + (rand() - 0.5) * 28 });
      perimeterPoints.push({ x: WORLD_WIDTH + 16 + rand() * 22, y: y + (rand() - 0.5) * 28 });
    }
  }
  const corners: Vec2[] = [
    { x: 65, y: 78 },
    { x: 118, y: 60 },
    { x: WORLD_WIDTH - 65, y: 78 },
    { x: WORLD_WIDTH - 118, y: 60 },
    { x: 70, y: WORLD_HEIGHT - 70 },
    { x: WORLD_WIDTH - 70, y: WORLD_HEIGHT - 70 },
  ];
  perimeterPoints.push(...corners);

  for (const pt of perimeterPoints) {
    const roll = rand();
    const kind: SceneryProp['kind'] =
      roll < 0.36 ? 'tree_cluster' : roll < 0.68 ? 'tree_oak' : roll < 0.88 ? 'pine' : 'bush';
    const minNode = kind === 'bush' ? 88 : 102;
    const minRoad = kind === 'bush' ? 48 : 58;
    const minProp = kind === 'bush' ? 38 : 48;
    if (isClear(pt.x, pt.y, minNode, minRoad, minProp)) {
      props.push({
        kind,
        x: pt.x,
        y: pt.y,
        scale: (kind === 'bush' ? 0.85 : 0.92) + rand() * 0.28,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
    }
  }

  // Layer 2: Rustic wooden fences tucked near camps
  for (const n of nodes) {
    if (n.type !== 'camp') continue;
    const offsets: Vec2[] = [
      { x: -64, y: 36 },
      { x: 64, y: 36 },
      { x: -58, y: -28 },
      { x: 58, y: -28 },
    ];
    for (const off of offsets) {
      const fx = n.x + off.x;
      const fy = n.y + off.y;
      if (fx < 50 || fx > WORLD_WIDTH - 50 || fy < 60 || fy > WORLD_HEIGHT - 50) continue;
      if (isClear(fx, fy, 56, 46, 42)) {
        props.push({
          kind: 'fence',
          x: fx,
          y: fy,
          scale: 0.86 + rand() * 0.16,
          seed: rand() * 100,
          flip: off.x > 0,
        });
        break;
      }
    }
  }

  // Layer 3: Interior scenic landmarks
  let interiorCount = 0;
  for (let attempt = 0; attempt < 260 && interiorCount < 24; attempt++) {
    const x = 90 + rand() * (WORLD_WIDTH - 180);
    const y = 78 + rand() * (WORLD_HEIGHT - 156);
    const roll = rand();
    const kind: SceneryProp['kind'] =
      roll < 0.24
        ? 'rock_large'
        : roll < 0.44
          ? 'rock_pair'
          : roll < 0.64
            ? 'bush'
            : roll < 0.84
              ? 'tree_oak'
              : 'pine';
    const isTree = kind === 'tree_oak' || kind === 'pine';
    const minN = isTree ? 108 : 88;
    const minR = isTree ? 60 : 48;
    const minP = isTree ? 64 : 52;
    if (isClear(x, y, minN, minR, minP)) {
      props.push({
        kind,
        x,
        y,
        scale: (isTree ? 0.84 : 0.78) + rand() * 0.26,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
      interiorCount++;
    }
  }

  // Layer 4: Scattered wildflower tufts
  let flowerCount = 0;
  for (let attempt = 0; attempt < 160 && flowerCount < 22; attempt++) {
    const x = 60 + rand() * (WORLD_WIDTH - 120);
    const y = 60 + rand() * (WORLD_HEIGHT - 120);
    if (isClear(x, y, 74, 34, 24)) {
      props.push({
        kind: 'flowers',
        x,
        y,
        scale: 0.72 + rand() * 0.34,
        seed: rand() * 100,
        flip: rand() < 0.5,
      });
      flowerCount++;
    }
  }

  props.sort((a, b) => a.y - b.y);
  return props;
}
