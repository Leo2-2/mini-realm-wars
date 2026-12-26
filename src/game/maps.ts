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

  // 9. Obsidian Citadel (Act 3 Mechanized Final Boss Arena: 黑曜暴君 · 熔岩魔堡, Expanded 1680x945)
  {
    id: 'obsidian_citadel',
    name: '熔岩魔堡',
    modeTag: 'Boss 机制战',
    description:
      '黑曜暴君坐镇 4 级熔岩魔堡并附带 3 层黑曜护盾：穿越四层焦土防线夺取南北双符文祭坛削盾（或强攻破盾），并留意每 22 秒的暴君陨石点名！',
    theme: 'boss_obsidian',
    width: 1680,
    height: 945,
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    nodes: [
      // Player western expedition camp (4 nodes: 3 producers + 1 tower)
      { id: 'p_main', type: 'camp', team: 'player', x: 135, y: 472, troops: 30, level: 1 },
      { id: 'p_north', type: 'camp', team: 'player', x: 295, y: 225, troops: 15, level: 1 },
      { id: 'p_mid', type: 'camp', team: 'player', x: 330, y: 472, troops: 14, level: 1 },
      { id: 'p_south', type: 'tower', team: 'player', x: 295, y: 720, troops: 14, level: 1 },

      // Line 1: Western scorched outposts (4 neutral)
      { id: 'm_w_top', type: 'camp', team: 'neutral', x: 535, y: 190, troops: 12, level: 1 },
      { id: 'm_w_un', type: 'tower', team: 'neutral', x: 540, y: 370, troops: 12, level: 1 },
      { id: 'm_w_ls', type: 'spire', team: 'neutral', x: 540, y: 575, troops: 13, level: 1 },
      { id: 'm_w_bot', type: 'camp', team: 'neutral', x: 535, y: 755, troops: 12, level: 1 },

      // Line 2: Rune-seal belt & central bastion (5 neutral, incl. 2 Boss Seal Altars)
      {
        id: 'seal_north',
        type: 'altar',
        team: 'neutral',
        x: 870,
        y: 155,
        troops: 17,
        altarBuff: 'attack',
        isBossSealAltar: true,
      },
      { id: 'm_c_top', type: 'camp', team: 'neutral', x: 755, y: 325, troops: 13, level: 1 },
      { id: 'm_gate', type: 'fortress', team: 'neutral', x: 890, y: 472, troops: 20, level: 1 },
      { id: 'm_c_bot', type: 'camp', team: 'neutral', x: 755, y: 620, troops: 13, level: 1 },
      {
        id: 'seal_south',
        type: 'altar',
        team: 'neutral',
        x: 870,
        y: 790,
        troops: 17,
        altarBuff: 'production',
        isBossSealAltar: true,
      },

      // Line 3: Volcanic inner ring (2 neutral contested forts + 3 enemy guards)
      { id: 'm_e_top', type: 'camp', team: 'neutral', x: 1110, y: 295, troops: 14, level: 1 },
      { id: 'm_e_bot', type: 'camp', team: 'neutral', x: 1110, y: 650, troops: 14, level: 1 },
      { id: 'e_north', type: 'tower', team: 'enemy1', x: 1275, y: 205, troops: 15, level: 2 },
      { id: 'e_mid', type: 'fortress', team: 'enemy1', x: 1265, y: 472, troops: 16, level: 1 },
      { id: 'e_south', type: 'camp', team: 'enemy1', x: 1275, y: 740, troops: 16, level: 1 },

      // Line 4: Obsidian Tyrant Boss Core
      {
        id: 'boss_core',
        type: 'fortress',
        team: 'enemy1',
        x: 1515,
        y: 472,
        troops: 40,
        level: 3,
        isBossCore: true,
      },
    ],
    edges: [
      // Player backline network
      { from: 'p_main', to: 'p_north', curve: -22 },
      { from: 'p_main', to: 'p_mid', curve: 0 },
      { from: 'p_main', to: 'p_south', curve: 22 },
      { from: 'p_north', to: 'p_mid', curve: 14 },
      { from: 'p_south', to: 'p_mid', curve: -14 },

      // Player -> Line 1
      { from: 'p_north', to: 'm_w_top', curve: -16 },
      { from: 'p_north', to: 'm_w_un', curve: 12 },
      { from: 'p_mid', to: 'm_w_un', curve: -10 },
      { from: 'p_mid', to: 'm_w_ls', curve: 10 },
      { from: 'p_south', to: 'm_w_ls', curve: -12 },
      { from: 'p_south', to: 'm_w_bot', curve: 16 },

      // Line 1 internal & -> Line 2
      { from: 'm_w_top', to: 'm_w_un', curve: 10 },
      { from: 'm_w_un', to: 'm_w_ls', curve: 0 },
      { from: 'm_w_ls', to: 'm_w_bot', curve: -10 },
      { from: 'm_w_top', to: 'seal_north', curve: -24 },
      { from: 'm_w_top', to: 'm_c_top', curve: 12 },
      { from: 'm_w_un', to: 'm_c_top', curve: -10 },
      { from: 'm_w_un', to: 'm_gate', curve: 14 },
      { from: 'm_w_ls', to: 'm_gate', curve: -14 },
      { from: 'm_w_ls', to: 'm_c_bot', curve: 10 },
      { from: 'm_w_bot', to: 'm_c_bot', curve: -12 },
      { from: 'm_w_bot', to: 'seal_south', curve: 24 },

      // Line 2 internal & -> Line 3
      { from: 'seal_north', to: 'm_c_top', curve: -10 },
      { from: 'seal_south', to: 'm_c_bot', curve: 10 },
      { from: 'm_c_top', to: 'm_gate', curve: 12 },
      { from: 'm_c_bot', to: 'm_gate', curve: -12 },
      { from: 'seal_north', to: 'm_e_top', curve: -16 },
      { from: 'seal_north', to: 'e_north', curve: -34, isShortcut: true },
      { from: 'm_c_top', to: 'm_e_top', curve: -12 },
      { from: 'm_gate', to: 'm_e_top', curve: -14 },
      { from: 'm_gate', to: 'm_e_bot', curve: 14 },
      { from: 'm_gate', to: 'e_mid', curve: 0 },
      { from: 'm_c_bot', to: 'm_e_bot', curve: 12 },
      { from: 'seal_south', to: 'm_e_bot', curve: 16 },
      { from: 'seal_south', to: 'e_south', curve: 34, isShortcut: true },

      // Line 3 -> Boss Core
      { from: 'm_e_top', to: 'e_north', curve: -12 },
      { from: 'm_e_top', to: 'e_mid', curve: 12 },
      { from: 'm_e_bot', to: 'e_mid', curve: -12 },
      { from: 'm_e_bot', to: 'e_south', curve: 12 },
      { from: 'e_north', to: 'e_mid', curve: 14 },
      { from: 'e_south', to: 'e_mid', curve: -14 },
      { from: 'e_north', to: 'boss_core', curve: -28 },
      { from: 'e_mid', to: 'boss_core', curve: 0 },
      { from: 'e_south', to: 'boss_core', curve: 28 },
    ],
  },

  // 10. Eternal Winter Keep (Act 1 Mechanized Boss Arena: 霜语女王 · 永冬要塞)
  {
    id: 'eternal_winter_keep',
    name: '永冬要塞',
    modeTag: 'Act 1 Boss 机制战',
    description:
      '霜语女王镇守永冬要塞：每 20 秒释放暴风雪冻结 1~2 条随机主干道 6 秒（我军大幅减速，冰雪军团免疫）！善用南北绕后近道、疾风顺行或补给改道突破！',
    theme: 'boss_frost',
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 140, y: 360, troops: 26, level: 1 },
      { id: 'p_top', type: 'camp', team: 'player', x: 285, y: 175, troops: 14, level: 1 },
      { id: 'p_bot', type: 'camp', team: 'player', x: 285, y: 545, troops: 14, level: 1 },

      { id: 'w_north', type: 'tower', team: 'neutral', x: 505, y: 155, troops: 11, level: 1 },
      { id: 'w_mid', type: 'fortress', team: 'neutral', x: 490, y: 360, troops: 14, level: 1 },
      { id: 'w_south', type: 'spire', team: 'neutral', x: 505, y: 565, troops: 11, level: 1 },

      { id: 'c_north', type: 'camp', team: 'neutral', x: 745, y: 185, troops: 12, level: 1 },
      { id: 'c_altar', type: 'altar', team: 'neutral', x: 730, y: 360, troops: 13, altarBuff: 'speed' },
      { id: 'c_south', type: 'camp', team: 'neutral', x: 745, y: 535, troops: 12, level: 1 },

      { id: 'e_top', type: 'tower', team: 'enemy1', x: 955, y: 205, troops: 12, level: 1 },
      { id: 'e_bot', type: 'camp', team: 'enemy1', x: 955, y: 515, troops: 14, level: 1 },
      {
        id: 'boss_core',
        type: 'fortress',
        team: 'enemy1',
        x: 1115,
        y: 360,
        troops: 30,
        level: 3,
        isBossCore: true,
      },
    ],
    edges: [
      { from: 'p_main', to: 'p_top', curve: -20 },
      { from: 'p_main', to: 'p_bot', curve: 20 },
      { from: 'p_main', to: 'w_mid', curve: 0 },
      { from: 'p_top', to: 'w_north', curve: -18 },
      { from: 'p_top', to: 'w_mid', curve: 10 },
      { from: 'p_bot', to: 'w_south', curve: 18 },
      { from: 'p_bot', to: 'w_mid', curve: -10 },

      // Twin flank shortcuts to bypass Blizzard-frozen main roads!
      { from: 'w_north', to: 'c_north', curve: -26, isShortcut: true },
      { from: 'w_south', to: 'c_south', curve: 26, isShortcut: true },
      { from: 'w_north', to: 'w_mid', curve: 10 },
      { from: 'w_south', to: 'w_mid', curve: -10 },
      { from: 'w_mid', to: 'c_altar', curve: 0 },
      { from: 'w_mid', to: 'c_north', curve: -12 },
      { from: 'w_mid', to: 'c_south', curve: 12 },

      { from: 'c_north', to: 'c_altar', curve: 12 },
      { from: 'c_south', to: 'c_altar', curve: -12 },
      { from: 'c_north', to: 'e_top', curve: -16 },
      { from: 'c_south', to: 'e_bot', curve: 16 },
      { from: 'c_altar', to: 'e_top', curve: -14 },
      { from: 'c_altar', to: 'e_bot', curve: 14 },
      { from: 'c_altar', to: 'boss_core', curve: 0 },
      { from: 'e_top', to: 'boss_core', curve: -22 },
      { from: 'e_bot', to: 'boss_core', curve: 22 },
    ],
  },

  // 11. Rift Throne (Act 2 Mechanized Boss Arena: 虚空领主 · 裂隙王座, Expanded 1520x855)
  {
    id: 'rift_throne',
    name: '裂隙王座',
    modeTag: 'Act 2 Boss 机制战',
    description:
      '虚空领主开启周期性虚空裂隙，每 18 秒涌出虚空突袭军！沿多路网夺取南北双「虚空锚点」可削弱裂隙，双锚点同占将直接关闭裂隙并反噬重创裂隙王座！',
    theme: 'boss_void',
    width: 1520,
    height: 855,
    enemies: [{ team: 'enemy1', personality: 'raider' }],
    nodes: [
      // Player western front (4 nodes: 3 producers + 1 tower)
      { id: 'p_main', type: 'camp', team: 'player', x: 130, y: 430, troops: 28, level: 1 },
      { id: 'p_north', type: 'camp', team: 'player', x: 285, y: 195, troops: 15, level: 1 },
      { id: 'p_outpost', type: 'camp', team: 'player', x: 315, y: 430, troops: 12, level: 1 },
      { id: 'p_south', type: 'tower', team: 'player', x: 285, y: 665, troops: 13, level: 1 },

      // West neutral belt (3 nodes)
      { id: 'm_w_top', type: 'camp', team: 'neutral', x: 505, y: 205, troops: 11, level: 1 },
      { id: 'm_w_mid', type: 'fortress', team: 'neutral', x: 505, y: 430, troops: 15, level: 1 },
      { id: 'm_w_bot', type: 'camp', team: 'neutral', x: 505, y: 655, troops: 11, level: 1 },

      // Central rift maze & dual Void Anchors (5 nodes)
      { id: 'm_c_top', type: 'tower', team: 'neutral', x: 705, y: 310, troops: 12, level: 1 },
      { id: 'm_c_bot', type: 'camp', team: 'neutral', x: 705, y: 550, troops: 12, level: 1 },
      {
        id: 'anchor_north',
        type: 'spire',
        team: 'neutral',
        x: 865,
        y: 150,
        troops: 15,
        level: 1,
        isBossAnchor: true,
      },
      { id: 'm_center', type: 'altar', team: 'neutral', x: 900, y: 430, troops: 16, altarBuff: 'attack' },
      {
        id: 'anchor_south',
        type: 'spire',
        team: 'neutral',
        x: 865,
        y: 710,
        troops: 15,
        level: 1,
        isBossAnchor: true,
      },

      // Enemy void vanguard + Boss Core (4 nodes: 3 producers + 1 tower)
      { id: 'e_north', type: 'camp', team: 'enemy1', x: 1140, y: 205, troops: 15, level: 1 },
      { id: 'e_mid', type: 'fortress', team: 'enemy1', x: 1125, y: 430, troops: 15, level: 1 },
      { id: 'e_south', type: 'tower', team: 'enemy1', x: 1140, y: 655, troops: 14, level: 2 },
      {
        id: 'boss_core',
        type: 'fortress',
        team: 'enemy1',
        x: 1360,
        y: 430,
        troops: 36,
        level: 3,
        isBossCore: true,
      },
    ],
    edges: [
      { from: 'p_main', to: 'p_north', curve: -20 },
      { from: 'p_main', to: 'p_outpost', curve: 0 },
      { from: 'p_main', to: 'p_south', curve: 20 },
      { from: 'p_north', to: 'p_outpost', curve: 12 },
      { from: 'p_south', to: 'p_outpost', curve: -12 },

      { from: 'p_north', to: 'm_w_top', curve: -14 },
      { from: 'p_outpost', to: 'm_w_top', curve: -12 },
      { from: 'p_outpost', to: 'm_w_mid', curve: 0 },
      { from: 'p_outpost', to: 'm_w_bot', curve: 12 },
      { from: 'p_south', to: 'm_w_bot', curve: 14 },

      { from: 'm_w_top', to: 'm_w_mid', curve: 10 },
      { from: 'm_w_bot', to: 'm_w_mid', curve: -10 },
      { from: 'm_w_top', to: 'anchor_north', curve: -24, isShortcut: true },
      { from: 'm_w_top', to: 'm_c_top', curve: 12 },
      { from: 'm_w_mid', to: 'm_c_top', curve: -10 },
      { from: 'm_w_mid', to: 'm_c_bot', curve: 10 },
      { from: 'm_w_bot', to: 'm_c_bot', curve: -12 },
      { from: 'm_w_bot', to: 'anchor_south', curve: 24, isShortcut: true },

      { from: 'm_c_top', to: 'anchor_north', curve: -12 },
      { from: 'm_c_top', to: 'm_c_bot', curve: 0 },
      { from: 'm_c_top', to: 'm_center', curve: 12 },
      { from: 'm_c_bot', to: 'm_center', curve: -12 },
      { from: 'm_c_bot', to: 'anchor_south', curve: 12 },
      { from: 'anchor_north', to: 'm_center', curve: 14 },
      { from: 'anchor_south', to: 'm_center', curve: -14 },

      { from: 'anchor_north', to: 'e_north', curve: -18 },
      { from: 'anchor_south', to: 'e_south', curve: 18 },
      { from: 'm_center', to: 'e_north', curve: -16 },
      { from: 'm_center', to: 'e_mid', curve: 0 },
      { from: 'm_center', to: 'e_south', curve: 16 },
      { from: 'e_north', to: 'e_mid', curve: 12 },
      { from: 'e_south', to: 'e_mid', curve: -12 },
      { from: 'e_north', to: 'boss_core', curve: -26 },
      { from: 'e_mid', to: 'boss_core', curve: 0 },
      { from: 'e_south', to: 'boss_core', curve: 26 },
    ],
  },

  // ==================== Act 2 Large Complex Maps (1520x855) ====================

  // 12. Sunspire Labyrinth (Act 2 1v1 Deep Ring Maze)
  {
    id: 'sunspire_labyrinth',
    name: '曜塔迷城',
    modeTag: '1v1 大图环网',
    description:
      '南北双魔导尖塔与中央神殿构成多层交错环廊，外翼隐藏两条长程奇袭秘道，考验法术压制与多线防偷家。',
    theme: 'autumn',
    width: 1520,
    height: 855,
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    symmetricNeutralPairs: [
      ['w_n', 'e_w_s'],
      ['w_s', 'e_w_n'],
      ['c_nw', 'c_se'],
      ['c_sw', 'c_ne'],
    ],
    nodes: [
      { id: 'p_main', type: 'camp', team: 'player', x: 135, y: 430, troops: 26, level: 1 },
      { id: 'p_n', type: 'camp', team: 'player', x: 290, y: 215, troops: 13, level: 1 },
      { id: 'p_s', type: 'tower', team: 'player', x: 290, y: 645, troops: 12, level: 1 },

      { id: 'w_n', type: 'fortress', team: 'neutral', x: 455, y: 295, troops: 15, level: 1 },
      { id: 'w_s', type: 'camp', team: 'neutral', x: 455, y: 565, troops: 11, level: 1 },

      { id: 'c_top', type: 'spire', team: 'neutral', x: 760, y: 148, troops: 13, level: 1 },
      { id: 'c_nw', type: 'tower', team: 'neutral', x: 645, y: 295, troops: 12, level: 1 },
      { id: 'c_ne', type: 'camp', team: 'neutral', x: 875, y: 295, troops: 11, level: 1 },
      { id: 'c_core', type: 'altar', team: 'neutral', x: 760, y: 430, troops: 16, altarBuff: 'production' },
      { id: 'c_sw', type: 'camp', team: 'neutral', x: 645, y: 565, troops: 11, level: 1 },
      { id: 'c_se', type: 'tower', team: 'neutral', x: 875, y: 565, troops: 12, level: 1 },
      { id: 'c_bot', type: 'spire', team: 'neutral', x: 760, y: 712, troops: 13, level: 1 },

      { id: 'e_w_n', type: 'camp', team: 'neutral', x: 1065, y: 295, troops: 11, level: 1 },
      { id: 'e_w_s', type: 'fortress', team: 'neutral', x: 1065, y: 565, troops: 15, level: 1 },

      { id: 'e_n', type: 'tower', team: 'enemy1', x: 1230, y: 215, troops: 12, level: 1 },
      { id: 'e_s', type: 'camp', team: 'enemy1', x: 1230, y: 645, troops: 13, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1385, y: 430, troops: 26, level: 1 },
    ],
    edges: [
      { from: 'p_main', to: 'p_n', curve: -22 },
      { from: 'p_main', to: 'p_s', curve: 22 },
      { from: 'p_main', to: 'w_n', curve: -12 },
      { from: 'p_main', to: 'w_s', curve: 12 },
      { from: 'p_n', to: 'w_n', curve: 12 },
      { from: 'p_s', to: 'w_s', curve: -12 },
      { from: 'p_n', to: 'c_top', curve: -38, isShortcut: true },
      { from: 'p_s', to: 'c_bot', curve: 38, isShortcut: true },

      { from: 'w_n', to: 'w_s', curve: -14 },
      { from: 'w_n', to: 'c_nw', curve: -8 },
      { from: 'w_s', to: 'c_sw', curve: 8 },
      { from: 'w_n', to: 'c_top', curve: -36 },
      { from: 'w_s', to: 'c_bot', curve: 36 },

      { from: 'c_top', to: 'c_nw', curve: -12 },
      { from: 'c_top', to: 'c_ne', curve: 12 },
      { from: 'c_nw', to: 'c_ne', curve: -10 },
      { from: 'c_nw', to: 'c_sw', curve: -12 },
      { from: 'c_ne', to: 'c_se', curve: 12 },
      { from: 'c_sw', to: 'c_se', curve: 10 },
      { from: 'c_nw', to: 'c_core', curve: 8 },
      { from: 'c_ne', to: 'c_core', curve: -8 },
      { from: 'c_sw', to: 'c_core', curve: -8 },
      { from: 'c_se', to: 'c_core', curve: 8 },
      { from: 'c_sw', to: 'c_bot', curve: 12 },
      { from: 'c_se', to: 'c_bot', curve: -12 },

      { from: 'c_top', to: 'e_w_n', curve: -36 },
      { from: 'c_bot', to: 'e_w_s', curve: 36 },
      { from: 'c_ne', to: 'e_w_n', curve: -8 },
      { from: 'c_se', to: 'e_w_s', curve: 8 },
      { from: 'e_w_n', to: 'e_w_s', curve: 14 },

      { from: 'c_top', to: 'e_n', curve: -38, isShortcut: true },
      { from: 'c_bot', to: 'e_s', curve: 38, isShortcut: true },
      { from: 'e_w_n', to: 'e_n', curve: -12 },
      { from: 'e_w_s', to: 'e_s', curve: 12 },
      { from: 'e_w_n', to: 'e_main', curve: 12 },
      { from: 'e_w_s', to: 'e_main', curve: -12 },
      { from: 'e_n', to: 'e_main', curve: -22 },
      { from: 'e_s', to: 'e_main', curve: 22 },
    ],
  },

  // 13. Crimson Delta (Act 2 1v1 Three-River Crossings)
  {
    id: 'crimson_delta',
    name: '赤河三角洲',
    modeTag: '1v1 大图渡口',
    description:
      '三道长河分割出上中下三路独立战区，中央双要塞桥头堡与南北双神殿由斜向渡桥互联，极度考验多级补给网。',
    theme: 'autumn',
    width: 1520,
    height: 855,
    enemies: [{ team: 'enemy1', personality: 'turtle' }],
    symmetricNeutralPairs: [
      ['w_n', 'e_w_s'],
      ['w_mid', 'e_w_mid'],
      ['w_s', 'e_w_n'],
      ['d_w', 'd_e'],
    ],
    nodes: [
      { id: 'p_n', type: 'camp', team: 'player', x: 155, y: 200, troops: 16, level: 1 },
      { id: 'p_mid', type: 'fortress', team: 'player', x: 135, y: 430, troops: 22, level: 1 },
      { id: 'p_s', type: 'camp', team: 'player', x: 155, y: 660, troops: 16, level: 1 },

      { id: 'w_n', type: 'tower', team: 'neutral', x: 410, y: 175, troops: 11, level: 1 },
      { id: 'w_mid', type: 'camp', team: 'neutral', x: 405, y: 430, troops: 11, level: 1 },
      { id: 'w_s', type: 'spire', team: 'neutral', x: 410, y: 685, troops: 11, level: 1 },

      { id: 'd_n', type: 'altar', team: 'neutral', x: 760, y: 165, troops: 15, altarBuff: 'attack' },
      { id: 'd_w', type: 'fortress', team: 'neutral', x: 645, y: 430, troops: 16, level: 1 },
      { id: 'd_e', type: 'fortress', team: 'neutral', x: 875, y: 430, troops: 16, level: 1 },
      { id: 'd_s', type: 'altar', team: 'neutral', x: 760, y: 695, troops: 15, altarBuff: 'speed' },

      { id: 'e_w_n', type: 'spire', team: 'neutral', x: 1110, y: 175, troops: 11, level: 1 },
      { id: 'e_w_mid', type: 'camp', team: 'neutral', x: 1115, y: 430, troops: 11, level: 1 },
      { id: 'e_w_s', type: 'tower', team: 'neutral', x: 1110, y: 685, troops: 11, level: 1 },

      { id: 'e_n', type: 'camp', team: 'enemy1', x: 1365, y: 200, troops: 16, level: 1 },
      { id: 'e_mid', type: 'fortress', team: 'enemy1', x: 1385, y: 430, troops: 22, level: 1 },
      { id: 'e_s', type: 'camp', team: 'enemy1', x: 1365, y: 660, troops: 16, level: 1 },
    ],
    edges: [
      { from: 'p_n', to: 'p_mid', curve: -18 },
      { from: 'p_mid', to: 'p_s', curve: 18 },
      { from: 'p_n', to: 'w_n', curve: -16 },
      { from: 'p_n', to: 'w_mid', curve: 14 },
      { from: 'p_mid', to: 'w_mid', curve: 0 },
      { from: 'p_s', to: 'w_mid', curve: -14 },
      { from: 'p_s', to: 'w_s', curve: 16 },

      { from: 'w_n', to: 'w_mid', curve: -12 },
      { from: 'w_mid', to: 'w_s', curve: 12 },
      { from: 'w_n', to: 'd_n', curve: -24 },
      { from: 'w_n', to: 'd_w', curve: 16, isShortcut: true },
      { from: 'w_mid', to: 'd_w', curve: 0 },
      { from: 'w_s', to: 'd_w', curve: -16, isShortcut: true },
      { from: 'w_s', to: 'd_s', curve: 24 },

      { from: 'd_n', to: 'd_w', curve: -14 },
      { from: 'd_n', to: 'd_e', curve: 14 },
      { from: 'd_w', to: 'd_e', curve: 0 },
      { from: 'd_s', to: 'd_w', curve: 14 },
      { from: 'd_s', to: 'd_e', curve: -14 },

      { from: 'd_n', to: 'e_w_n', curve: -24 },
      { from: 'd_e', to: 'e_w_n', curve: -16, isShortcut: true },
      { from: 'd_e', to: 'e_w_mid', curve: 0 },
      { from: 'd_e', to: 'e_w_s', curve: 16, isShortcut: true },
      { from: 'd_s', to: 'e_w_s', curve: 24 },
      { from: 'e_w_n', to: 'e_w_mid', curve: 12 },
      { from: 'e_w_mid', to: 'e_w_s', curve: -12 },

      { from: 'e_w_n', to: 'e_n', curve: -16 },
      { from: 'e_w_mid', to: 'e_n', curve: -14 },
      { from: 'e_w_mid', to: 'e_mid', curve: 0 },
      { from: 'e_w_mid', to: 'e_s', curve: 14 },
      { from: 'e_w_s', to: 'e_s', curve: 16 },
      { from: 'e_n', to: 'e_mid', curve: 18 },
      { from: 'e_mid', to: 'e_s', curve: -18 },
    ],
  },

  // 14. Amber Crossroads (Act 2 1v1v1 Large Three-Way Network)
  {
    id: 'amber_crossroads',
    name: '琥珀九衢',
    modeTag: '1v1v1 大图混战',
    description:
      '三方各拥三座纵深据点，外环尖塔游击圈、中环三要塞防线与核心神殿交织，三方拉扯纵深更深、局势瞬息万变。',
    theme: 'autumn',
    width: 1520,
    height: 855,
    enemies: [
      { team: 'enemy1', personality: 'raider' },
      { team: 'enemy2', personality: 'expander' },
    ],
    symmetricNeutralPairs: [
      ['o_nw', 'o_ne'],
      ['m_sw', 'm_se'],
      ['c_nw', 'c_ne'],
    ],
    nodes: [
      { id: 'p_home', type: 'camp', team: 'player', x: 165, y: 690, troops: 26, level: 1 },
      { id: 'p_w', type: 'camp', team: 'player', x: 215, y: 470, troops: 12, level: 1 },
      { id: 'p_s', type: 'tower', team: 'player', x: 415, y: 725, troops: 11, level: 1 },

      { id: 'e1_home', type: 'camp', team: 'enemy1', x: 1355, y: 690, troops: 26, level: 1 },
      { id: 'e1_e', type: 'camp', team: 'enemy1', x: 1305, y: 470, troops: 12, level: 1 },
      { id: 'e1_s', type: 'tower', team: 'enemy1', x: 1105, y: 725, troops: 11, level: 1 },

      { id: 'e2_home', type: 'camp', team: 'enemy2', x: 760, y: 135, troops: 26, level: 1 },
      { id: 'e2_w', type: 'camp', team: 'enemy2', x: 540, y: 165, troops: 12, level: 1 },
      { id: 'e2_e', type: 'tower', team: 'enemy2', x: 980, y: 165, troops: 11, level: 1 },

      // Outer shared contested spires (3)
      { id: 'o_nw', type: 'spire', team: 'neutral', x: 350, y: 290, troops: 11, level: 1 },
      { id: 'o_ne', type: 'spire', team: 'neutral', x: 1170, y: 290, troops: 11, level: 1 },
      { id: 'o_s', type: 'spire', team: 'neutral', x: 760, y: 725, troops: 11, level: 1 },

      // Mid ring fortresses (3)
      { id: 'm_n', type: 'fortress', team: 'neutral', x: 760, y: 310, troops: 15, level: 1 },
      { id: 'm_sw', type: 'fortress', team: 'neutral', x: 525, y: 535, troops: 15, level: 1 },
      { id: 'm_se', type: 'fortress', team: 'neutral', x: 995, y: 535, troops: 15, level: 1 },

      // Inner triangle (3)
      { id: 'c_nw', type: 'camp', team: 'neutral', x: 585, y: 355, troops: 11, level: 1 },
      { id: 'c_ne', type: 'camp', team: 'neutral', x: 935, y: 355, troops: 11, level: 1 },
      { id: 'c_core', type: 'altar', team: 'neutral', x: 760, y: 515, troops: 16, altarBuff: 'production' },
    ],
    edges: [
      // Player SW
      { from: 'p_home', to: 'p_w', curve: -18 },
      { from: 'p_home', to: 'p_s', curve: 18 },
      { from: 'p_w', to: 'o_nw', curve: -20 },
      { from: 'p_w', to: 'm_sw', curve: 10 },
      { from: 'p_s', to: 'm_sw', curve: -10 },
      { from: 'p_s', to: 'o_s', curve: 22 },

      // Enemy 1 SE
      { from: 'e1_home', to: 'e1_e', curve: 18 },
      { from: 'e1_home', to: 'e1_s', curve: -18 },
      { from: 'e1_e', to: 'o_ne', curve: 20 },
      { from: 'e1_e', to: 'm_se', curve: -10 },
      { from: 'e1_s', to: 'm_se', curve: 10 },
      { from: 'e1_s', to: 'o_s', curve: -22 },

      // Enemy 2 N
      { from: 'e2_home', to: 'e2_w', curve: -16 },
      { from: 'e2_home', to: 'e2_e', curve: 16 },
      { from: 'e2_home', to: 'm_n', curve: 0 },
      { from: 'e2_w', to: 'o_nw', curve: -18 },
      { from: 'e2_w', to: 'c_nw', curve: 10 },
      { from: 'e2_e', to: 'o_ne', curve: 18 },
      { from: 'e2_e', to: 'c_ne', curve: -10 },

      // Outer <-> Mid / Inner ring
      { from: 'o_nw', to: 'c_nw', curve: -10 },
      { from: 'o_nw', to: 'm_sw', curve: 18, isShortcut: true },
      { from: 'o_ne', to: 'c_ne', curve: 10 },
      { from: 'o_ne', to: 'm_se', curve: -18, isShortcut: true },
      { from: 'o_s', to: 'm_sw', curve: 14 },
      { from: 'o_s', to: 'm_se', curve: -14 },
      { from: 'o_s', to: 'c_core', curve: 0 },

      // Mid & Inner core web
      { from: 'm_n', to: 'c_nw', curve: -10 },
      { from: 'm_n', to: 'c_ne', curve: 10 },
      { from: 'm_n', to: 'c_core', curve: 0 },
      { from: 'c_nw', to: 'm_sw', curve: -10 },
      { from: 'c_nw', to: 'c_core', curve: 10 },
      { from: 'c_ne', to: 'm_se', curve: 10 },
      { from: 'c_ne', to: 'c_core', curve: -10 },
      { from: 'm_sw', to: 'c_core', curve: -10 },
      { from: 'm_se', to: 'c_core', curve: 10 },
    ],
  },

  // ==================== Act 3 Epic Complex Maps (1680x945) ====================

  // 15. Ashen Citadel Web (Act 3 1v1 Epic 21-Node Fortress Web)
  {
    id: 'ashen_citadel_web',
    name: '灰烬蛛网城',
    modeTag: '1v1 史诗大图',
    description:
      '21 座建筑与五层纵深交织的宏大蛛网防线：四座交叉箭塔、双神殿与四条奇袭秘道，真正的多线大兵团决战！',
    theme: 'highland',
    width: 1680,
    height: 945,
    enemies: [{ team: 'enemy1', personality: 'expander' }],
    symmetricNeutralPairs: [
      ['w_n', 'e_w_s'],
      ['w_mid', 'e_w_mid'],
      ['w_s', 'e_w_n'],
      ['c_nw', 'c_se'],
      ['c_sw', 'c_ne'],
    ],
    nodes: [
      // Player 4-node rear depth
      { id: 'p_main', type: 'camp', team: 'player', x: 140, y: 472, troops: 28, level: 1 },
      { id: 'p_n', type: 'camp', team: 'player', x: 295, y: 220, troops: 14, level: 1 },
      { id: 'p_mid', type: 'fortress', team: 'player', x: 330, y: 472, troops: 16, level: 1 },
      { id: 'p_s', type: 'camp', team: 'player', x: 295, y: 725, troops: 14, level: 1 },

      // West outer line (3 neutral)
      { id: 'w_n', type: 'camp', team: 'neutral', x: 525, y: 255, troops: 11, level: 1 },
      { id: 'w_mid', type: 'tower', team: 'neutral', x: 530, y: 472, troops: 12, level: 1 },
      { id: 'w_s', type: 'spire', team: 'neutral', x: 525, y: 690, troops: 11, level: 1 },

      // Central 7-node spiderweb
      { id: 'c_top', type: 'altar', team: 'neutral', x: 840, y: 155, troops: 15, altarBuff: 'attack' },
      { id: 'c_nw', type: 'tower', team: 'neutral', x: 705, y: 325, troops: 12, level: 1 },
      { id: 'c_sw', type: 'camp', team: 'neutral', x: 705, y: 620, troops: 12, level: 1 },
      { id: 'c_core', type: 'fortress', team: 'neutral', x: 840, y: 472, troops: 20, level: 1 },
      { id: 'c_ne', type: 'camp', team: 'neutral', x: 975, y: 325, troops: 12, level: 1 },
      { id: 'c_se', type: 'tower', team: 'neutral', x: 975, y: 620, troops: 12, level: 1 },
      { id: 'c_bot', type: 'altar', team: 'neutral', x: 840, y: 790, troops: 15, altarBuff: 'production' },

      // East outer line (3 neutral)
      { id: 'e_w_n', type: 'spire', team: 'neutral', x: 1155, y: 255, troops: 11, level: 1 },
      { id: 'e_w_mid', type: 'tower', team: 'neutral', x: 1150, y: 472, troops: 12, level: 1 },
      { id: 'e_w_s', type: 'camp', team: 'neutral', x: 1155, y: 690, troops: 11, level: 1 },

      // Enemy 4-node rear depth
      { id: 'e_n', type: 'camp', team: 'enemy1', x: 1385, y: 220, troops: 14, level: 1 },
      { id: 'e_mid', type: 'fortress', team: 'enemy1', x: 1350, y: 472, troops: 16, level: 1 },
      { id: 'e_s', type: 'camp', team: 'enemy1', x: 1385, y: 725, troops: 14, level: 1 },
      { id: 'e_main', type: 'camp', team: 'enemy1', x: 1540, y: 472, troops: 28, level: 1 },
    ],
    edges: [
      // Player rear
      { from: 'p_main', to: 'p_n', curve: -22 },
      { from: 'p_main', to: 'p_mid', curve: 0 },
      { from: 'p_main', to: 'p_s', curve: 22 },
      { from: 'p_n', to: 'p_mid', curve: 14 },
      { from: 'p_s', to: 'p_mid', curve: -14 },

      // Player -> West line
      { from: 'p_n', to: 'w_n', curve: -16 },
      { from: 'p_mid', to: 'w_n', curve: -14 },
      { from: 'p_mid', to: 'w_mid', curve: 0 },
      { from: 'p_mid', to: 'w_s', curve: 14 },
      { from: 'p_s', to: 'w_s', curve: 16 },

      // West line -> Center
      { from: 'w_n', to: 'w_mid', curve: -12 },
      { from: 'w_mid', to: 'w_s', curve: 12 },
      { from: 'w_n', to: 'c_top', curve: -26 },
      { from: 'w_n', to: 'c_nw', curve: 10 },
      { from: 'w_mid', to: 'c_nw', curve: -12 },
      { from: 'w_mid', to: 'c_sw', curve: 12 },
      { from: 'w_s', to: 'c_sw', curve: -10 },
      { from: 'w_s', to: 'c_bot', curve: 26 },
      { from: 'p_n', to: 'c_top', curve: -72, isShortcut: true },
      { from: 'p_s', to: 'c_bot', curve: 72, isShortcut: true },

      // Center spiderweb
      { from: 'c_top', to: 'c_nw', curve: -12 },
      { from: 'c_top', to: 'c_ne', curve: 12 },
      { from: 'c_nw', to: 'c_ne', curve: -10 },
      { from: 'c_nw', to: 'c_sw', curve: -14 },
      { from: 'c_ne', to: 'c_se', curve: 14 },
      { from: 'c_sw', to: 'c_se', curve: 10 },
      { from: 'c_nw', to: 'c_core', curve: 8 },
      { from: 'c_ne', to: 'c_core', curve: -8 },
      { from: 'c_sw', to: 'c_core', curve: -8 },
      { from: 'c_se', to: 'c_core', curve: 8 },
      { from: 'c_sw', to: 'c_bot', curve: 12 },
      { from: 'c_se', to: 'c_bot', curve: -12 },

      // Center -> East line
      { from: 'c_top', to: 'e_w_n', curve: -26 },
      { from: 'c_ne', to: 'e_w_n', curve: -10 },
      { from: 'c_ne', to: 'e_w_mid', curve: 12 },
      { from: 'c_se', to: 'e_w_mid', curve: -12 },
      { from: 'c_se', to: 'e_w_s', curve: 10 },
      { from: 'c_bot', to: 'e_w_s', curve: 26 },
      { from: 'e_w_n', to: 'e_w_mid', curve: 12 },
      { from: 'e_w_mid', to: 'e_w_s', curve: -12 },
      { from: 'c_top', to: 'e_n', curve: -72, isShortcut: true },
      { from: 'c_bot', to: 'e_s', curve: 72, isShortcut: true },

      // East line -> Enemy rear
      { from: 'e_w_n', to: 'e_n', curve: -16 },
      { from: 'e_w_n', to: 'e_mid', curve: 14 },
      { from: 'e_w_mid', to: 'e_mid', curve: 0 },
      { from: 'e_w_s', to: 'e_mid', curve: -14 },
      { from: 'e_w_s', to: 'e_s', curve: 16 },
      { from: 'e_n', to: 'e_mid', curve: -14 },
      { from: 'e_s', to: 'e_mid', curve: 14 },
      { from: 'e_n', to: 'e_main', curve: -22 },
      { from: 'e_mid', to: 'e_main', curve: 0 },
      { from: 'e_s', to: 'e_main', curve: 22 },
    ],
  },

  // 16. Sundered Bastions (Act 3 1v1 Dual-Theater Twin Cities, 22 Nodes)
  {
    id: 'sundered_bastions',
    name: '裂域双城',
    modeTag: '1v1 双城拉扯',
    description:
      '南北两座高产复合城邦由裂谷交叉箭塔廊桥斜向联通：必须同时经营双战场、掌控转线补给与跨翼奇袭！',
    theme: 'highland',
    width: 1680,
    height: 945,
    enemies: [{ team: 'enemy1', personality: 'raider' }],
    symmetricNeutralPairs: [
      ['w_n_mid', 'e_s_mid'],
      ['w_s_mid', 'e_n_mid'],
      ['n_w', 's_e'],
      ['n_e', 's_w'],
      ['mid_w', 'mid_e'],
    ],
    nodes: [
      // Player split wings (4)
      { id: 'p_nw', type: 'camp', team: 'player', x: 150, y: 240, troops: 22, level: 1 },
      { id: 'p_n_out', type: 'camp', team: 'player', x: 340, y: 175, troops: 13, level: 1 },
      { id: 'p_s_out', type: 'tower', team: 'player', x: 340, y: 770, troops: 12, level: 1 },
      { id: 'p_sw', type: 'camp', team: 'player', x: 150, y: 705, troops: 22, level: 1 },

      // Western connector hubs (2 neutral)
      { id: 'w_n_mid', type: 'spire', team: 'neutral', x: 365, y: 365, troops: 11, level: 1 },
      { id: 'w_s_mid', type: 'camp', team: 'neutral', x: 365, y: 580, troops: 11, level: 1 },

      // Northern Citadel Theater (4 neutral)
      { id: 'n_w', type: 'camp', team: 'neutral', x: 605, y: 195, troops: 12, level: 1 },
      { id: 'n_fort', type: 'fortress', team: 'neutral', x: 840, y: 175, troops: 18, level: 1 },
      { id: 'n_e', type: 'camp', team: 'neutral', x: 1075, y: 195, troops: 12, level: 1 },
      { id: 'n_altar', type: 'altar', team: 'neutral', x: 840, y: 355, troops: 15, altarBuff: 'attack' },

      // Central Rift Crossing Towers (2 neutral)
      { id: 'mid_w', type: 'tower', team: 'neutral', x: 625, y: 472, troops: 13, level: 1 },
      { id: 'mid_e', type: 'tower', team: 'neutral', x: 1055, y: 472, troops: 13, level: 1 },

      // Southern Citadel Theater (4 neutral)
      { id: 's_altar', type: 'altar', team: 'neutral', x: 840, y: 590, troops: 15, altarBuff: 'speed' },
      { id: 's_w', type: 'camp', team: 'neutral', x: 605, y: 750, troops: 12, level: 1 },
      { id: 's_fort', type: 'fortress', team: 'neutral', x: 840, y: 770, troops: 18, level: 1 },
      { id: 's_e', type: 'camp', team: 'neutral', x: 1075, y: 750, troops: 12, level: 1 },

      // Eastern connector hubs (2 neutral)
      { id: 'e_n_mid', type: 'camp', team: 'neutral', x: 1315, y: 365, troops: 11, level: 1 },
      { id: 'e_s_mid', type: 'spire', team: 'neutral', x: 1315, y: 580, troops: 11, level: 1 },

      // Enemy split wings (4, point-symmetric)
      { id: 'e_n_out', type: 'tower', team: 'enemy1', x: 1340, y: 175, troops: 12, level: 1 },
      { id: 'e_ne', type: 'camp', team: 'enemy1', x: 1530, y: 240, troops: 22, level: 1 },
      { id: 'e_s_out', type: 'camp', team: 'enemy1', x: 1340, y: 770, troops: 13, level: 1 },
      { id: 'e_se', type: 'camp', team: 'enemy1', x: 1530, y: 705, troops: 22, level: 1 },
    ],
    edges: [
      // West vertical & wings
      { from: 'p_nw', to: 'p_n_out', curve: -18 },
      { from: 'p_nw', to: 'w_n_mid', curve: 14 },
      { from: 'p_n_out', to: 'w_n_mid', curve: -10 },
      { from: 'w_n_mid', to: 'w_s_mid', curve: -14 },
      { from: 'p_sw', to: 'w_s_mid', curve: -14 },
      { from: 'p_sw', to: 'p_s_out', curve: 18 },
      { from: 'p_s_out', to: 'w_s_mid', curve: 10 },

      // West -> North & South & Rift
      { from: 'p_n_out', to: 'n_w', curve: -16 },
      { from: 'w_n_mid', to: 'n_w', curve: -12 },
      { from: 'w_n_mid', to: 'mid_w', curve: 12 },
      { from: 'w_s_mid', to: 'mid_w', curve: -12 },
      { from: 'w_s_mid', to: 's_w', curve: 12 },
      { from: 'p_s_out', to: 's_w', curve: 16 },

      // North city internal
      { from: 'n_w', to: 'n_fort', curve: -16 },
      { from: 'n_fort', to: 'n_e', curve: -16 },
      { from: 'n_w', to: 'n_altar', curve: 14 },
      { from: 'n_e', to: 'n_altar', curve: -14 },
      { from: 'n_fort', to: 'n_altar', curve: 0 },

      // Central rift bridges connecting North & South theaters
      { from: 'n_w', to: 'mid_w', curve: -12 },
      { from: 'mid_w', to: 's_w', curve: 12 },
      { from: 'n_altar', to: 'mid_w', curve: -10 },
      { from: 'n_altar', to: 'mid_e', curve: 10 },
      { from: 's_altar', to: 'mid_w', curve: 10 },
      { from: 's_altar', to: 'mid_e', curve: -10 },
      { from: 'n_altar', to: 's_altar', curve: 0, isShortcut: true },
      { from: 'mid_w', to: 'mid_e', curve: 0 },
      { from: 'n_e', to: 'mid_e', curve: 12 },
      { from: 'mid_e', to: 's_e', curve: -12 },

      // South city internal
      { from: 's_w', to: 's_fort', curve: 16 },
      { from: 's_fort', to: 's_e', curve: 16 },
      { from: 's_w', to: 's_altar', curve: -14 },
      { from: 's_e', to: 's_altar', curve: 14 },
      { from: 's_fort', to: 's_altar', curve: 0 },

      // North & South & Rift -> East
      { from: 'n_e', to: 'e_n_out', curve: -16 },
      { from: 'n_e', to: 'e_n_mid', curve: 12 },
      { from: 'mid_e', to: 'e_n_mid', curve: -12 },
      { from: 'mid_e', to: 'e_s_mid', curve: 12 },
      { from: 's_e', to: 'e_s_mid', curve: -12 },
      { from: 's_e', to: 'e_s_out', curve: 16 },

      // East vertical & wings
      { from: 'e_n_mid', to: 'e_s_mid', curve: 14 },
      { from: 'e_n_mid', to: 'e_n_out', curve: 10 },
      { from: 'e_n_mid', to: 'e_ne', curve: -14 },
      { from: 'e_n_out', to: 'e_ne', curve: -18 },
      { from: 'e_s_mid', to: 'e_s_out', curve: -10 },
      { from: 'e_s_mid', to: 'e_se', curve: 14 },
      { from: 'e_s_out', to: 'e_se', curve: 18 },
    ],
  },

  // 17. Crown of Ashes (Act 3 1v1v1 Grand 22-Node Three-Kingdom Battle)
  {
    id: 'crown_of_ashes',
    name: '余烬王冠',
    modeTag: '1v1v1 史诗混战',
    description:
      '22 座建筑构成的终局三王大盘！三方各据三城，外圈尖塔、中圈要塞箭塔带与内核三神殿层层拱卫中央王冠要塞。',
    theme: 'highland',
    width: 1680,
    height: 945,
    enemies: [
      { team: 'enemy1', personality: 'turtle' },
      { team: 'enemy2', personality: 'raider' },
    ],
    symmetricNeutralPairs: [
      ['o_nw', 'o_ne'],
      ['m_nw', 'm_ne'],
      ['m_w', 'm_e'],
      ['m_sw', 'm_se'],
    ],
    nodes: [
      // Player SW (3)
      { id: 'p_home', type: 'camp', team: 'player', x: 155, y: 765, troops: 26, level: 1 },
      { id: 'p_w', type: 'camp', team: 'player', x: 195, y: 530, troops: 13, level: 1 },
      { id: 'p_s', type: 'tower', team: 'player', x: 415, y: 795, troops: 12, level: 1 },

      // Enemy 1 SE (3)
      { id: 'e1_home', type: 'camp', team: 'enemy1', x: 1525, y: 765, troops: 26, level: 1 },
      { id: 'e1_e', type: 'camp', team: 'enemy1', x: 1485, y: 530, troops: 13, level: 1 },
      { id: 'e1_s', type: 'tower', team: 'enemy1', x: 1265, y: 795, troops: 12, level: 1 },

      // Enemy 2 N (3)
      { id: 'e2_home', type: 'camp', team: 'enemy2', x: 840, y: 140, troops: 26, level: 1 },
      { id: 'e2_w', type: 'camp', team: 'enemy2', x: 595, y: 165, troops: 13, level: 1 },
      { id: 'e2_e', type: 'tower', team: 'enemy2', x: 1085, y: 165, troops: 12, level: 1 },

      // Outer contested spires (3)
      { id: 'o_nw', type: 'spire', team: 'neutral', x: 355, y: 315, troops: 12, level: 1 },
      { id: 'o_ne', type: 'spire', team: 'neutral', x: 1325, y: 315, troops: 12, level: 1 },
      { id: 'o_s', type: 'spire', team: 'neutral', x: 840, y: 800, troops: 12, level: 1 },

      // Mid ring (6: 4 camps + 2 towers)
      { id: 'm_nw', type: 'camp', team: 'neutral', x: 585, y: 330, troops: 12, level: 1 },
      { id: 'm_ne', type: 'camp', team: 'neutral', x: 1095, y: 330, troops: 12, level: 1 },
      { id: 'm_w', type: 'tower', team: 'neutral', x: 455, y: 565, troops: 12, level: 1 },
      { id: 'm_e', type: 'tower', team: 'neutral', x: 1225, y: 565, troops: 12, level: 1 },
      { id: 'm_sw', type: 'camp', team: 'neutral', x: 620, y: 735, troops: 12, level: 1 },
      { id: 'm_se', type: 'camp', team: 'neutral', x: 1060, y: 735, troops: 12, level: 1 },

      // Inner Crown: 3 Altars + 1 Grand Central Fortress
      { id: 'i_n', type: 'altar', team: 'neutral', x: 840, y: 315, troops: 15, altarBuff: 'attack' },
      { id: 'i_sw', type: 'altar', team: 'neutral', x: 670, y: 565, troops: 15, altarBuff: 'speed' },
      { id: 'i_se', type: 'altar', team: 'neutral', x: 1010, y: 565, troops: 15, altarBuff: 'production' },
      { id: 'c_throne', type: 'fortress', team: 'neutral', x: 840, y: 495, troops: 20, level: 1 },
    ],
    edges: [
      // Player SW
      { from: 'p_home', to: 'p_w', curve: -18 },
      { from: 'p_home', to: 'p_s', curve: 18 },
      { from: 'p_w', to: 'o_nw', curve: -20 },
      { from: 'p_w', to: 'm_w', curve: 10 },
      { from: 'p_s', to: 'm_w', curve: -12 },
      { from: 'p_s', to: 'm_sw', curve: 10 },

      // Enemy 1 SE
      { from: 'e1_home', to: 'e1_e', curve: 18 },
      { from: 'e1_home', to: 'e1_s', curve: -18 },
      { from: 'e1_e', to: 'o_ne', curve: 20 },
      { from: 'e1_e', to: 'm_e', curve: -10 },
      { from: 'e1_s', to: 'm_e', curve: 12 },
      { from: 'e1_s', to: 'm_se', curve: -10 },

      // Enemy 2 N
      { from: 'e2_home', to: 'e2_w', curve: -16 },
      { from: 'e2_home', to: 'e2_e', curve: 16 },
      { from: 'e2_home', to: 'i_n', curve: 0 },
      { from: 'e2_w', to: 'o_nw', curve: -18 },
      { from: 'e2_w', to: 'm_nw', curve: 10 },
      { from: 'e2_e', to: 'o_ne', curve: 18 },
      { from: 'e2_e', to: 'm_ne', curve: -10 },

      // Outer <-> Mid ring
      { from: 'o_nw', to: 'm_nw', curve: -10 },
      { from: 'o_nw', to: 'm_w', curve: 14 },
      { from: 'o_ne', to: 'm_ne', curve: 10 },
      { from: 'o_ne', to: 'm_e', curve: -14 },
      { from: 'o_s', to: 'm_sw', curve: 12 },
      { from: 'o_s', to: 'm_se', curve: -12 },

      // Mid ring circulation
      { from: 'm_nw', to: 'm_w', curve: -14 },
      { from: 'm_w', to: 'm_sw', curve: 14 },
      { from: 'm_ne', to: 'm_e', curve: 14 },
      { from: 'm_e', to: 'm_se', curve: -14 },
      { from: 'm_nw', to: 'i_n', curve: -10 },
      { from: 'm_ne', to: 'i_n', curve: 10 },
      { from: 'm_w', to: 'i_sw', curve: -8 },
      { from: 'm_sw', to: 'i_sw', curve: 10 },
      { from: 'm_e', to: 'i_se', curve: 8 },
      { from: 'm_se', to: 'i_se', curve: -10 },

      // Shortcut diagonals across mid-ring
      { from: 'm_nw', to: 'i_sw', curve: -14, isShortcut: true },
      { from: 'm_ne', to: 'i_se', curve: 14, isShortcut: true },
      { from: 'o_s', to: 'i_sw', curve: -16, isShortcut: true },
      { from: 'o_s', to: 'i_se', curve: 16, isShortcut: true },

      // Inner Crown & Throne
      { from: 'i_n', to: 'c_throne', curve: 0 },
      { from: 'i_sw', to: 'c_throne', curve: -10 },
      { from: 'i_se', to: 'c_throne', curve: 10 },
      { from: 'i_n', to: 'i_sw', curve: -18 },
      { from: 'i_n', to: 'i_se', curve: 18 },
      { from: 'i_sw', to: 'i_se', curve: 42 },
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

export function generateScenery(
  nodes: NodeState[],
  edges: EdgeState[],
  seedStr: string,
  worldWidth = WORLD_WIDTH,
  worldHeight = WORLD_HEIGHT
): SceneryProp[] {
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
  const topHudLeft = worldWidth * 0.26;
  const topHudRight = worldWidth * 0.74;
  for (let x = 25; x <= worldWidth - 25; x += 68) {
    if (x < topHudLeft || x > topHudRight) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: 24 + rand() * 32 });
    } else if (rand() < 0.35) {
      perimeterPoints.push({ x: x + (rand() - 0.5) * 20, y: 18 + rand() * 16 });
    }
    perimeterPoints.push({ x: x + (rand() - 0.5) * 24, y: worldHeight - 16 - rand() * 34 });
  }
  for (let y = 78; y <= worldHeight - 78; y += 72) {
    perimeterPoints.push({ x: 8 + rand() * 34, y: y + (rand() - 0.5) * 22 });
    perimeterPoints.push({ x: worldWidth - 8 - rand() * 34, y: y + (rand() - 0.5) * 22 });
    if (rand() < 0.65) {
      perimeterPoints.push({ x: -38 + rand() * 22, y: y + (rand() - 0.5) * 28 });
      perimeterPoints.push({ x: worldWidth + 16 + rand() * 22, y: y + (rand() - 0.5) * 28 });
    }
  }
  const corners: Vec2[] = [
    { x: 65, y: 78 },
    { x: 118, y: 60 },
    { x: worldWidth - 65, y: 78 },
    { x: worldWidth - 118, y: 60 },
    { x: 70, y: worldHeight - 70 },
    { x: worldWidth - 70, y: worldHeight - 70 },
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
      if (fx < 50 || fx > worldWidth - 50 || fy < 60 || fy > worldHeight - 50) continue;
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

  // Layer 3: Interior scenic landmarks (scaled proportionally for larger Act 2/3 maps)
  const areaScale = Math.max(1, (worldWidth * worldHeight) / (WORLD_WIDTH * WORLD_HEIGHT));
  const maxInterior = Math.round(24 * areaScale);
  const maxInteriorAttempts = Math.round(260 * areaScale);
  let interiorCount = 0;
  for (let attempt = 0; attempt < maxInteriorAttempts && interiorCount < maxInterior; attempt++) {
    const x = 90 + rand() * (worldWidth - 180);
    const y = 78 + rand() * (worldHeight - 156);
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
  const maxFlowers = Math.round(22 * areaScale);
  const maxFlowerAttempts = Math.round(160 * areaScale);
  let flowerCount = 0;
  for (let attempt = 0; attempt < maxFlowerAttempts && flowerCount < maxFlowers; attempt++) {
    const x = 60 + rand() * (worldWidth - 120);
    const y = 60 + rand() * (worldHeight - 120);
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
