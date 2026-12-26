import { BossId, EliteAffixId, FactionId, NodeType, RelicId, SpellId } from './types';
import { MedalId } from './meta';

export interface FactionLoreEntry {
  quote: string;
  background: string;
  doctrine: string;
}

export const FACTION_LORE: Record<FactionId, FactionLoreEntry> = {
  human: {
    quote: '“石墙或许会被岁月风化，但圣殿的旗帜永不倒下。”',
    background:
      '人类圣殿起源于翠林边境的古老石堡联盟。数百年来，圣殿工匠锤炼出一套精密的筑城与后勤军制——他们不以蛮力著称，而是凭借低廉高效的城防工事、严整的骑士团阵型与神圣壁垒，在一次次兽潮与暗影入侵中守住王国疆土。',
    doctrine:
      '核心打法在于发挥「升级 -20%」滚起 Lv.2/Lv.3 高产营地与坚石要塞，再以「圣光壁垒」硬吃敌方合围或 Boss 陨石，稳扎稳打压缩敌军生存空间。',
  },
  elf: {
    quote: '“在敌军看清箭矢来向之前，林地游侠早已穿过三座山口。”',
    background:
      '栖居于翡翠古林深处的精灵林地，是微境大陆最古老的守望者。他们与林风结契，步伐轻捷如鹿，在高耸的守望木塔上以银羽长弓封锁整片林道。精灵从不愿陷入泥潭般的消耗战，他们更擅长用速度撕裂防线、将敌军诱入箭塔交叉火力网。',
    doctrine:
      '利用「移速 +22%」抢占开局关键中立祭坛与魔导尖塔，并优先升级前线箭塔（射程与攻速各 +20%）；配合「星陨箭雨」在半路瞬间融化敌方大股行军纵队。',
  },
  orc: {
    quote: '“退守高墙是懦夫的把戏，真正的胜利在半路砍杀中诞生！”',
    background:
      '来自烽火高地赤岩荒原的兽人部落崇尚力量与鲜血的荣耀。每一位狂战斧手从小便在滚烫的沙砾与部落战鼓声中成长。每当攻下一座敌城，战嚎便会唤醒周围的部落勇士蜂拥集结，化作一波接一波令敌人喘不过气的赤红狂潮。',
    doctrine:
      '主动发起道路迎面拦截发挥「半路战力 +25%」优势，借「占点立即 +4 狂战士」滚出恐怖闪击雪球；集结多城主力时开启「血怒战吼」一波碾碎核心要塞。',
  },
  undead: {
    quote: '“你的每一名阵亡士兵，都将成为我军下一轮冲锋的先锋。”',
    background:
      '盘踞在焦土裂谷深处的亡灵军团由古老死灵秘术唤醒。骸骨士兵虽步伐迟缓，却不知疲倦、毫无畏惧。惨烈的道路绞肉与漫长的攻城战对生者是灾难，对亡灵却是最丰盛的盛宴——倒下的无论敌我，都会在幽紫魂火中重新站起。',
    doctrine:
      '避免分散送兵，刻意制造高伤亡的长期战团与城门拉锯，持续触发「每死 3 兵复生 1 骷髅」滚起无穷骸骨海；大战刚歇时立刻施放「亡者复苏」就地再起大军。',
  },
};

export type UnitCodexId =
  | 'human'
  | 'elf'
  | 'orc'
  | 'undead'
  | 'boss_frost'
  | 'boss_void'
  | 'boss_obsidian'
  | 'neutral';

export interface UnitLoreEntry {
  id: UnitCodexId;
  name: string;
  englishName: string;
  factionLabel: string;
  quote: string;
  background: string;
  combatTrait: string;
  tactics: string;
}

export const UNIT_LORE: Record<UnitCodexId, UnitLoreEntry> = {
  human: {
    id: 'human',
    name: '圣殿骑士',
    englishName: 'Sanctum Knight',
    factionLabel: '人类圣殿 · 主力步兵',
    quote: '“披甲执盾，寸步不让。”',
    background:
      '王国圣殿骑士团的中坚力量，身着皇家蓝金板甲、手持鸢盾与长剑。他们接受严格的队列训练，虽单刀爆发不及兽人斧手，却拥有四大王国中最高的单兵生命值，是正面抗线与守城的可靠基石。',
    combatTrait: '全游最高基础生命（34 HP），搭配人类城防 +15% 在城门攻防战中极耐消耗。',
    tactics: '适合作为持久补给线主力源源不断灌入前线要塞，或配合「圣愈辉光」「锯齿战盾」打造打不死的重装长龙。',
  },
  elf: {
    id: 'elf',
    name: '林地游侠',
    englishName: 'Sylvan Ranger',
    factionLabel: '精灵林地 · 疾速精锐',
    quote: '“疾风所至，箭羽必达。”',
    background:
      '身披翡翠斗篷的林地轻甲斥候，擅长穿行林间曲道与山地捷径。凭借精灵血脉对风元素的亲和，他们在道路上的推进速度远超常规步兵，经常在敌军补给尚未抵达前就已完成奇袭占城。',
    combatTrait: '叠加派系被动后实际行军移速达 139 px/s（全游第一），攻速 1.52/s 高于平均水平。',
    tactics: '多利用南北绕后秘道发动声东击西，并尽量把半路交锋点拉入己方箭塔射程内完成以小博大。',
  },
  orc: {
    id: 'orc',
    name: '狂战斧手',
    englishName: 'Crimson Berserker',
    factionLabel: '兽人部落 · 突击重步',
    quote: '“迎面撞上来吧，让我听见盾牌碎裂的声音！”',
    background:
      '赤岩部落最悍勇的先锋战士，挥舞沉重的双刃战斧冲入敌阵。狂战斧手在狭窄石板路上的迎面碰撞极具毁灭性，每一记劈砍都倾注着狂怒与冲锋势能，常能以较少兵力在半路生吞敌方大军。',
    combatTrait: '单次攻击高达 11.5（全游第一），且半路迎面拦截战力额外 +25%（等效 DPS 达 19.4）。',
    tactics: '敌方出兵时果断对冲拦截，再配合「冲锋号角」「磨刃石」与「血怒战吼」，实现极高交换比的以战养战。',
  },
  undead: {
    id: 'undead',
    name: '幽冥骷髅',
    englishName: 'Blighted Skeleton',
    factionLabel: '亡灵军团 · 骸骨海',
    quote: '“剑刃折断之前，骸骨永不止步。”',
    background:
      '被幽冥魂火驱动的古老战骸，身躯轻盈却挥砍极快。虽然单兵血量较脆且行军略慢，但亡灵军团真正可怕之处在于其近乎无穷的战场转化率——战火越惨烈，爬起来的骷髅越多。',
    combatTrait: '全游最快基础攻速（1.66/s），受派系被动影响每阵亡 3 名任意阵营士兵即复生 1 名己方骷髅。',
    tactics: '通过多条持久补给线持续向主战场输血，维持高烈度消耗战并配合「亡者复苏」瞬间逆转兵力对比。',
  },
  boss_frost: {
    id: 'boss_frost',
    name: '永冬冰卫',
    englishName: 'Frostbound Sentinel',
    factionLabel: '第一幕 Boss · 霜语女王亲卫',
    quote: '“暴风雪对生者是牢笼，对冰卫却是坦途。”',
    background:
      '霜语女王以极北永冬玄冰雕琢而成的寒霜卫队，身披冰晶铠甲、手持霜刃。极寒气息让它们在酷烈暴风雪中行动自如，是永冬要塞最棘手的反击尖刀。',
    combatTrait: '基础属性 28 HP / 12 攻 / 1.3 攻速（叠加远征阶梯强化），完全免疫暴风雪冰封道路的 55% 减速惩罚。',
    tactics: '切勿在暴风雪冻结的主干道上与永冬冰卫硬拼，应改走南北近道或用「疾风顺行」抵消减速。',
  },
  boss_void: {
    id: 'boss_void',
    name: '虚空掠夺者',
    englishName: 'Void Reaver',
    factionLabel: '第二幕 Boss · 虚空领主先锋',
    quote: '“它们不走城门，它们直接从你身后的裂隙走出。”',
    background:
      '游荡在星界夹缝中的虚空异魔，听命于裂隙王座的召唤。每当战场中央的虚空裂隙完成充能，成群的掠夺者便会撕裂空间直扑玩家防线最薄弱的据点。',
    combatTrait: '基础属性 28 HP / 12 攻 / 1.3 攻速（叠加远征阶梯强化），可无视前线防线直接由裂隙空降突袭。',
    tactics: '务必保留中段守兵防止被裂隙偷家，并优先强攻南北双「虚空锚点」从根源关闭裂隙。',
  },
  boss_obsidian: {
    id: 'boss_obsidian',
    name: '黑曜魔卫',
    englishName: 'Obsidian Dreadguard',
    factionLabel: '第三幕 Boss · 黑曜暴君魔军',
    quote: '“熔岩淬炼的黑曜石甲，只为守护终焉王座而战。”',
    background:
      '黑曜暴君亲手在火山熔炉中锻造的终局铁卫，体表流淌着炽热岩浆裂纹。它们依托 4 级熔岩魔堡的恐怖产能与外环要塞群，组成层层推进的焦土压迫阵线。',
    combatTrait: '基础属性 28 HP / 12 攻 / 1.3 攻速（叠加高阶远征强化），配合熔岩魔堡 1.85/s 高产持续压境。',
    tactics: '优先用「连锁雷霆」「烈焰陨石」清理密集魔卫长龙，腾出兵力强夺南北削盾祭坛破除魔堡 3 层护盾。',
  },
  neutral: {
    id: 'neutral',
    name: '中立守卫',
    englishName: 'Neutral Garrison',
    factionLabel: '无主城池 · 驻防民兵',
    quote: '“未举王旗之前，每一座城门都需以铁血叩开。”',
    background:
      '驻守在边境无主营地、古塔与荒废神殿中的地方守备队。他们不会主动出城扩张，但会依托城墙工事死守家园；随着远征深入第二、三幕，边疆守卫的编制也会更加精锐。',
    combatTrait: '单兵 30 HP / 10 攻 / 1.35 攻速，城门交战享受所在建筑防御倍率（要塞高达 2.0×）与反击伤害。',
    tactics: '计算城防倍率后再派兵（攻打坚石要塞至少需 2 倍以上兵力合围），注意二/三幕中立驻军分别缩放 ×1.15 / ×1.30。',
  },
};

export interface BuildingLoreEntry {
  quote: string;
  background: string;
  tactics: string;
}

export const BUILDING_LORE: Record<NodeType, BuildingLoreEntry> = {
  camp: {
    quote: '“兵马未动，营帐先行；每一场大胜都始于第一座升满的营地。”',
    background:
      '王国征讨军最基础也最核心的征兵营寨。从最初的木栅营棚（Lv.1）逐步扩建为石基兵营（Lv.2）乃至旗帜林立的皇家大营（Lv.3），源源不断地为前线输送生力军。',
    tactics:
      'Lv.1→2 耗 15 兵、多产 0.5/s（30s 回本）；Lv.2→3 耗 30 兵、多产 0.6/s（50s 回本）。后方安全营地优先升 Lv.2 并拉持久补给线直供前线。',
  },
  tower: {
    quote: '“百步穿杨的羽箭，能让敌军在踏近城门前便折损过半。”',
    background:
      '构筑于交通咽喉与河谷渡口的石木瞭望箭楼。虽然本身不负责征兵，但高耸箭垛上驻扎的精锐弓弩手能对射程内一切行军敌兵展开无情点杀，是封锁交叉路口的利器。',
    tactics:
      'Lv.1 单箭 28 伤即可一箭秒杀基础脆皮敌兵；升至 Lv.3 射程扩展至 295px、射速 3.1 发/秒！配合「淬毒箭矢」「双发弩机」「雷霆塔核」可化身全图炮台。',
  },
  fortress: {
    quote: '“一夫当关，万夫莫开；要塞所在之处，即是战线的锚点。”',
    background:
      '由巨型花岗岩筑成的厚重桥头堡，拥有宽阔的藏兵地窖与带射孔的城垛。不仅能极大幅度削减攻城方的伤害，城墙上的守军还能居高临下发起额外 +30% 威力的反击。',
    tactics:
      '极难正面硬拆，但一旦抢到手就是完美的后方补给终点（Lv.3 兵仓上限高达 120）。攻打敌方要塞时建议连划多城合围，或用「极寒冰封」「烈焰陨石」先削弱守军。',
  },
  spire: {
    quote: '“尖塔顶端的秘法水晶每闪烁一次，战场上的魔力潮汐便提前涌来。”',
    background:
      '奥术议会遗留在微境各处的魔力导流高塔。高塔顶端的紫晶核心能够共鸣天地灵脉，不仅显著缩短统帅施展主动法术的冷却时间，还能直接增幅所有法术的破坏力与持续效果。',
    tactics:
      '法术流必争之地！单座 Lv.3 尖塔即可提供 +75% 冷却急速与 +35% 法术威力（多座叠加威力上限 +60%）。即使前期兵力紧张，抢下一座魔导尖塔也能靠法术频率反杀。',
  },
  altar: {
    quote: '“古老神殿的祝福跨越山谷，赐予全军凌驾凡俗的锋芒。”',
    background:
      '散落在战场战略要冲的远古石雕神殿，分为烈焰战神（攻 +25%）、疾风圣灵（移速 +30% + 攻速 +15%）与丰饶母神（全营产兵 +35%）三座独立神坛，占领后即刻向全图己方单位洒下神恩光环。',
    tactics:
      '祭坛不可升级且不自然产兵，占领后切忌空城被偷！在第三幕熔岩魔堡 Boss 战中，南北两座特化「符文削盾祭坛」还肩负击碎黑曜暴君护盾的关键使命。',
  },
};

export interface AffixLoreEntry {
  quote: string;
  background: string;
  counter: string;
}

export const AFFIX_LORE: Record<EliteAffixId, AffixLoreEntry> = {
  iron_march: {
    quote: '“寒铁重甲让刀剑相交时火花四溅，却挡不住头顶的箭雨与雷霆。”',
    background:
      '这支精英敌军配备了经过锻造强化的厚重胸甲与圆盾，在狭窄道路上爆发正面近战绞肉时格外难缠，极大提升了敌方行军纵队的存活率。',
    counter: '箭塔射击与全部主动法术均无视铁甲减伤！优先争夺箭塔或以「烈焰陨石」「连锁雷霆」远距离清场。',
  },
  swift_march: {
    quote: '“战鼓急促如雷，敌军的旗帜转瞬便已逼近城下。”',
    background:
      '精英敌军受轻骑号令与疾行军纪驱策，全军行军移速骤增，不仅开局抢占中立关键点的速度极快，还常常在玩家倾巢而出时以惊人速度反手奔袭侧翼。',
    counter: '不要把前线据点兵力抽空，善用「荆棘路障」或「极寒冰封」强行打断敌方快攻节奏。',
  },
  shadow_mage: {
    quote: '“天空突然暗沉，紫色法阵正在你最拥挤的道路上悄然凝聚。”',
    background:
      '敌方精英军团随行携带着一名隐匿于幕后的暗影术士。每隔 25 秒，术士便会锁定玩家士兵最密集的道路区域引导 1.4 秒暗影箭雨，对长龙队列造成 28 点范围重创。',
    counter: '留意地面红紫预警圈！尽量分散多路进军避免全军挤在一条路上，或在落点前用「圣愈辉光」套盾硬扛。',
  },
  fortified_wilds: {
    quote: '“战火蔓延令边疆城邦草木皆兵，每一座无主城门都加固了守备。”',
    background:
      '受战乱戒严影响，本场战斗所有中立据点的初始驻军均大幅扩编（+35%）。前期单城贸然扩张极易撞得头破血流，甚至被敌方趁虚而入捡漏残血城池。',
    counter: '开局稳蓄兵力，采用「连划多选合围」一次性吃下高价值据点，或耐心等 AI 先消耗中立守军后再半路拦截截胡！',
  },
};

export interface SpellLoreEntry {
  quote: string;
  background: string;
  synergy: string;
}

export const SPELL_LORE: Record<SpellId, SpellLoreEntry> = {
  holy_shield: {
    quote: '“圣光垂落之处，刀剑折锋，陨石亦难撼动分毫。”',
    background:
      '人类圣殿大牧首代代相传的守护祷言。咏唱瞬间，耀眼的金色穹顶将整座城池笼罩其中，令城墙在数秒内免疫一切攻城与陨石伤害，同时召来圣殿骑士团紧急驰援。',
    synergy: '应对敌方多点合围、偷家奇袭或黑曜暴君点名陨石的终极反制技，搭配「魔导尖塔」可高频保住核心要塞。',
  },
  starfall_barrage: {
    quote: '“繁星自翡翠天穹坠落，将整条大道化作矢雨之森。”',
    background:
      '精灵林地星辰德鲁伊召唤的秘传箭阵。数秒内，密集的银辉星矢倾泻在指定圆域，专门穿透密集排队的敌方行军长龙，在半路交火中制造毁灭性清场效果。',
    synergy: '配合「荆棘路障」或「极寒冰封」把敌军聚在圆域中吃满 4 秒持续箭雨，可瞬间蒸发整支大军。',
  },
  blood_fury: {
    quote: '“红雾涌上双眸，战斧挥舞的节奏比心跳更快！”',
    background:
      '兽人萨满敲响巨型战鼓释放的古老战吼。赤红战意瞬间席卷战场上的每一名己方行军士兵，令他们进入狂暴冲锋状态，移速与攻击力同时暴涨。',
    synergy: '连划全图多座营地同时倾巢总攻的瞬间按下「血怒战吼」，配合「冲锋号角」与「磨刃石」可一举打穿坚石要塞。',
  },
  raise_dead: {
    quote: '“战场上的哀嚎尚未散去，新生的骸骨便已重新握紧长剑。”',
    background:
      '亡灵大巫妖最令生者胆寒的禁术。法术汲取最近 10 秒内目标区域残留的阵亡魂火，当场召起大批骷髅战士继续沿路推进，哪怕己方刚刚全军覆没也能立刻原地反扑。',
    synergy: '专门在大规模道路绞肉或攻城惨烈消耗后瞬间释放，配合「秘法余震」形成令人绝望的双重暴兵。',
  },
  meteor: {
    quote: '“听见天空撕裂的呼啸了吗？那是城墙化作焦土的前奏。”',
    background:
      '赤焰法师团引动天外火石的经典毁灭秘法。历经 0.6 秒炽热下坠后轰然炸裂，不仅能清空地面敌军纵队，更能对坚石要塞造成极为可观的直接城池爆破伤害。',
    synergy: '最泛用的攻坚与清场王牌！叠加「魔导尖塔」法术威力与「双生魔印」时，单发陨石即可炸穿敌方前线核心。',
  },
  frost_nova: {
    quote: '“一念之间，整座沸腾的敌营连同箭塔皆化作死寂冰雕。”',
    background:
      '源自凛冬学院的寒冰控场术。刺骨霜环瞬间冻结敌方据点，令其彻底停止产兵与箭塔开火，同时对范围内敌军施加大幅减速与减攻速，是强拆高等级箭塔的绝佳钥匙。',
    synergy: '对黑曜暴君的熔岩魔堡施放还能暂停其陨石倒计时！搭配「奥术沙漏」「时间魔典」可连续锁死敌方主城。',
  },
  tailwind: {
    quote: '“顺风而行，连箭塔的羽箭也只能追着我们的残影落空。”',
    background:
      '风语者铭刻于石板大道上的翠绿气流符文。激活期间，沿该条道路行军的己方部队获得惊人加速且完全免疫箭塔伤害，升至 Lv.3 更附带全军攻击加成。',
    synergy: '第一幕霜语女王暴风雪封道时的绝佳破冰利器，也极度契合「黄金驿道」「信使铜铃」补给洪流构筑。',
  },
  thorns: {
    quote: '“想增援前线？先踏过这片会吸血的带刺丛林吧。”',
    background:
      '德鲁伊催生出的巨型倒刺荆棘壁垒，直接横亘在选定道路中段。友军可顺畅通行，而敌军则会被牢牢阻挡并持续承受反刺伤害，直至砍碎路障或法术到期。',
    synergy: '在敌方主力必经咽喉立起路障，借己方箭塔白嫖输出或趁敌军被拖住时从另一路直接偷家！',
  },
  void_teleport: {
    quote: '“距离在虚空面前毫无意义——只需一眼，千军便已降临敌后。”',
    background:
      '星界秘术师掌握的空间折跃禁咒。可将己方后方囤积的大批兵力无视道路与箭塔瞬间投送至前线据点；升至 Lv.3 后更可破例直接空降无主中立据点发起奇袭！',
    synergy: '在第二、三幕超复杂大地图中战略价值无与伦比：瞬间救援濒危前线、绕过冰封大道或 Lv.3 直接空降偷取神殿祭坛。',
  },
  harvest_horn: {
    quote: '“金麦号角响彻疆域，每一座军营都爆发出前所未有的征兵热潮！”',
    background:
      '丰饶王庭用于战时总动员的黄金圣号。无需指定目标，吹响瞬间即可让全图所有己方可产兵据点进入狂飙产兵状态，在数秒内凭空拉出压倒性的兵力总差。',
    synergy: '占领的营地/要塞越多收益越恐怖！搭配「军粮仓」「前线征募令」和「法术回响」可打出铺满全屏的兵海。',
  },
  chain_lightning: {
    quote: '“只要敌兵排成一字长龙，一道雷霆便足以串联起整支军团的覆灭。”',
    background:
      '风暴祭司掌控的高压雷弧秘术。命中一名敌兵后电弧会在邻近敌兵之间连续弹射多达 14 次，每次跳跃均附带高额伤害与 1 秒麻痹眩晕，专克密集行军纵队。',
    synergy: '半路拦截神器！敌军大兵团排成长龙压境时一发电链瞬间打残并麻痹整队，我军迎面撞上零损收割。',
  },
  holy_heal: {
    quote: '“圣泉辉光洒向激战的战团，濒死勇士瞬间重焕锋芒。”',
    background:
      '光明圣院的群体战地复苏神术。光柱笼罩范围内所有己方士兵立刻恢复满血并披上 -30% 减伤光盾，若光柱覆盖己方据点还能额外唤醒数名生力军入城。',
    synergy: '在惨烈的道路迎面拦截或强攻坚石要塞时于城门释放，能让残血前排瞬间满血续命，交换比直接翻倍！',
  },
};

export interface RelicLoreEntry {
  quote: string;
  background: string;
  synergy: string;
}

export const RELIC_LORE: Record<RelicId, RelicLoreEntry> = {
  serrated_shield: {
    quote: '“盾缘的锯齿不仅能格挡刀锋，更能绞碎冲锋者的势头。”',
    background: '古老步兵方阵流传下来的重型锯齿塔盾，专为狭窄石道上的正面肉搏打造。',
    synergy: '道路绞肉流核心基石，与兽人部落、「战场收割者」「圣愈辉光」相性极佳。',
  },
  whetstone: {
    quote: '“出征前多磨一刻刀锋，战场上便少流一分血。”',
    background: '采自烽火高地黑曜河床的细腻磨刀石，经它打磨的兵刃无坚不摧。',
    synergy: '全流派万金油增伤件，对攻速极快的亡灵骷髅与精灵游侠收益尤其显著。',
  },
  swift_sandals: {
    quote: '“轻便的编草战靴，让重甲步兵也能健步如飞。”',
    background: '边境斥候以韧性草藤编织的行军草鞋，能大幅减轻长途奔袭的疲惫。',
    synergy: '开局抢点与跨路支援利器，弥补亡灵军团移速短板或将精灵机动推向极致。',
  },
  vanguard_banner: {
    quote: '“第一声号角吹响时，先锋营早已在城门列阵完毕。”',
    background: '绣有金狮纹章的王室先锋战旗，象征每场战役绝对的先手主动权。',
    synergy: '开局主城直接 +10 兵，能让你在第 1 秒便闪电抢下核心祭坛或魔导尖塔。',
  },
  courier_bell: {
    quote: '“清脆铜铃沿驿道回荡，后方援军正日夜兼程奔赴前线。”',
    background: '帝国驿站专用的黄铜传令铃，摇响时驿道上的补给部队会自动加快脚步。',
    synergy: '第二/三幕大地图神件！与「黄金驿道」「前线征募令」组成丝滑多级输血网。',
  },
  war_granary: {
    quote: '“兵马未动，粮草先行；满仓的谷物就是永不枯竭的兵源。”',
    background: '高耸防潮的军用石砌粮仓，保障城池即便囤积重兵也不会陷入补给瓶颈。',
    synergy: '扩大所有据点上限 +10 并提升产兵 +10%，配合「丰收号角」中后期兵力压制力拉满。',
  },
  venom_arrows: {
    quote: '“翡翠林地淬炼的麻痹箭毒，让敌军每迈出一步都如陷泥潭。”',
    background: '涂抹了森林毒藤汁液的倒钩箭矢，被箭塔射中的敌兵瞬间陷入迟缓。',
    synergy: '箭塔控场神器，与精灵箭塔被动、「双发弩机」「星陨箭雨」完美联动。',
  },
  reinforced_battlements: {
    quote: '“加厚一尺城垛，便能让攻城者的鲜血多流三成。”',
    background: '圣殿工匠改良的玄武岩加厚女墙蓝图，大幅提升城池整体抗打击能力。',
    synergy: '稳健防线必备，与人类圣殿被动叠加后连普通营地都具备惊人的抗压能力。',
  },
  arcane_hourglass: {
    quote: '“细沙逆流而上，法术的余韵尚未消散便已再度就绪。”',
    background: '奥术议会以星尘玻璃吹制的便携沙漏，能温和加快施法者的魔力回流。',
    synergy: '极速法术流基础配件，与魔导尖塔、「时间魔典」叠加直逼 40% CD 下限。',
  },
  spoils_pouch: {
    quote: '“每一次胜利都不应只是荣誉，更要化作充盈的军饷。”',
    background: '哥布林商队赠予老主顾的烫金战利品钱袋，能从战后缴获中提炼额外金币。',
    synergy: '前期拿到收益巨大，能让你在三幕商队中轻松扫光稀有圣物与法术升级。',
  },
  sapper_shovel: {
    quote: '“熟练的工兵总能用更少的劳力筑起更坚固的工事。”',
    background: '帝国工程兵团标配的精钢工兵铲，显著降低升级营地与要塞所需的人力投入。',
    synergy: '与人类圣殿「升级 -20%」叠加后升级近乎白菜价，前期迅速立起全图 Lv.3 大营。',
  },
  march_drum: {
    quote: '“咚、咚、咚——激昂的军鼓让新征召的城池立刻进入备战状态。”',
    background: '蒙着蛮牛皮革的重型行军战鼓，每当城池完成升级便会振奋全城士气。',
    synergy: '升级即赠兵的节奏神件，与「工兵铁铲」配合实现无痛速升不亏前线兵力。',
  },
  charge_horn: {
    quote: '“出城三秒之内，无人敢直面这股摧枯拉朽的铁骑冲锋！”',
    background: '由远古猛犸象牙雕琢的冲锋号角，赋予刚踏出城门的士兵短暂疾速与致命首击。',
    synergy: '近距离短道半路拦截神级圣物，兽人部落拿到几乎可以正面打穿任何同兵力部队。',
  },
  golden_postroad: {
    quote: '“铺满金沙的王家驿道，甚至能吸引沿途豪杰顺路参军。”',
    background: '象征帝国鼎盛通商的黄金路标，大幅强化持久补给线输送效率并沿途增兵。',
    synergy: '补给洪流核心！在大地图建立多级补给链，后方小队一路跑向最前线竟越跑人越多。',
  },
  frontline_levy: {
    quote: '“多路补给汇聚之处，便是全军士气最鼎盛的征募大营。”',
    background: '前线元帅颁发的紧急征募令，当一座据点汇聚 2 条以上补给线时产兵暴增。',
    synergy: '让前线要塞化身超级兵工厂，配合「黄金驿道」「信使铜铃」彻底锁死正面战场。',
  },
  twin_crossbow: {
    quote: '“一次拉弦，两箭齐发——箭塔的封锁火力瞬间翻倍。”',
    background: '矮人机关大师研制的连发双槽重弩，每第 3 轮射击便会同时倾泻双矢。',
    synergy: '箭塔流核心输出件，搭配「淬毒箭矢」与「雷霆塔核」可令敌军寸步难行。',
  },
  spell_echo: {
    quote: '“法术的共鸣击碎了时间铁律，让双法术如暴雨般倾泻！”',
    background: '罕见的双生回音水晶，每次施法都能把余波导入另一法术槽，直接削去 5 秒冷却。',
    synergy: '全游唯一豁免 40% 冷却下限的神器！搭配低 CD 法术（疾风/荆棘/星陨）可打出无缝双技能连招。',
  },
  arcane_aftershock: {
    quote: '“每当秘法轰鸣，全境营地都会因魔力激荡而涌出新兵。”',
    background: '封存着召唤余震符文的秘银护符，将每一次主动施法都转化为全图暴兵。',
    synergy: '极速法术流与人海流的桥梁，高频率施法下相当于白嫖数座高等级营地。',
  },
  opportunist_plunder: {
    quote: '“攻下无主城池的瞬间，当地民兵立刻倒戈加入胜者麾下。”',
    background: '象征审时度势的掠夺徽记，攻占中立据点后立刻返还相当比例的攻城消耗。',
    synergy: '开局闪电铺图神器，大幅加速第一、二幕前 30 秒的领土滚雪球节奏。',
  },
  battlefield_reaper: {
    quote: '“每一场半路拦截的胜出，都会化作生生不息的战地狂潮。”',
    background: '传说染满百战之血的收割者镰印，在道路近战大胜后令幸存部队汲取战意壮大编制。',
    synergy: '道路绞肉流终极传说圣物！配合兽人被动或亡灵人海，经常出现半路越打越多的名场面。',
  },
  thunder_tower_core: {
    quote: '“高塔不再只射木箭，而是引动九天连锁雷电劈碎敌阵！”',
    background: '嵌于箭塔顶部的远古风暴核心，赋予箭塔周期性释放范围弹射雷霆的恐怖威能。',
    synergy: '箭塔流终极传说！在第二/三幕多交叉路口地图占住中央箭塔即可一人守住三条大道。',
  },
  chronicle_grimoire: {
    quote: '“翻开这本记录万古时间的魔典，连光阴都要向统帅俯首。”',
    background: '记载着失落时间法则的传说典籍，大幅提供法术冷却急速与法术威力双重增幅。',
    synergy: '法术流终极核心，与「法术回响」「魔导尖塔」「双生魔印」构成毁天灭地的奥术机关枪。',
  },
  blitz_standard: {
    quote: '“九十秒内鸣金收兵者，将获赐双倍荣光与宝库秘藏！”',
    background: '只授予闪电战统帅的赤金疾风军旗，鼓励以雷霆之势在 90 秒内速战速决。',
    synergy: '快攻流经济与构筑引擎，连续速通可迅速滚起碾压性的金币与圣物优势。',
  },
  imperial_crown: {
    quote: '“加冕帝国皇冠的远征军，将拥有超越凡俗的韧性与底气。”',
    background: '微境古帝国失落的赤金王冠，获得即刻提升最大远征红心上限并回复生命，同时赋予全军加成。',
    synergy: '容错与续航兼备的传说重器，让你在血契事件与三幕高压 Boss 战中游刃有余。',
  },
  twin_sigil: {
    quote: '“蓄能三次，第四道秘法将以毁灭性的双倍之姿降临！”',
    background: '两枚互相旋转的赤金奥术印玺，每累计施放 3 次主动法术，下一次施法将触发强力双重增幅。',
    synergy: '精准卡好第 4 次强化法术放出「烈焰陨石」「丰收号角」或「连锁雷霆」，瞬间一锤定音！',
  },
  siege_ram: {
    quote: '“铁木攻城锤撞上石门的那一刻，再坚固的要塞也会剧烈颤抖。”',
    background: '以黑铁包覆千年巨木打造的攻城重锤，专门瓦解高防要塞与 Boss 魔堡的厚重城防。',
    synergy: '攻坚流与第三幕黑曜暴君的克星，极大缩短拆城耗时并显著降低城门反击战损。',
  },
};

export interface BossLoreEntry {
  id: BossId;
  actLabel: string;
  name: string;
  titleShort: string;
  mapName: string;
  arenaSpec: string;
  coreStats: string;
  terrainBg: string;
  coreImg: string;
  guardImgs: string[];
  unitPrefix: string;
  vfxImg: string;
  sceneryImgs: string[];
  quote: string;
  background: string;
  mechanic: string;
  counter: string;
  rewardTip: string;
}

export const BOSS_LORE_LIST: readonly BossLoreEntry[] = [
  {
    id: 'frost_queen',
    actLabel: '第一幕 12F · 凛冬霸主',
    name: '霜语女王 · 永冬要塞',
    titleShort: '霜语女王',
    mapName: '永冬要塞',
    arenaSpec: '12 座据点 · 1280×720 · 南北双绕后近道',
    coreStats: '核心兵仓上限 110 · 产兵 1.5/s · 暴风雪周期 20s（冻结 6s）',
    terrainBg: '/sprites/terrain/grass_boss_frost.png',
    coreImg: '/sprites/buildings/boss_frost.png',
    guardImgs: ['/sprites/buildings/tower_boss_frost.png', '/sprites/buildings/camp_boss_frost.png'],
    unitPrefix: '/sprites/units/boss_frost',
    vfxImg: '/sprites/vfx/ice_cluster.png',
    sceneryImgs: ['/sprites/scenery/pine_boss_frost.png', '/sprites/scenery/rock_large_boss_frost.png'],
    quote: '“寒风会冻结一切迟疑的军阵，唯有绕开冰封大道的统帅方能踏入永冬核心。”',
    background:
      '曾是翠林边境北境冰湖的守望圣女，因拒绝让古林在寒潮中消逝而以自身血脉献祭永冬核心，最终化作执掌极寒的霜语女王。她以永不停歇的暴风雪封锁山道，考验每一位企图迈向高地的远征统帅。',
    mechanic:
      '每 20 秒预警 2 秒后降下暴风雪，随机冻结 1~2 条主干道长达 6 秒。冰封道路上我军移速锐减 55%，但永冬冰卫完全免疫减速。',
    counter:
      '尽早抢占南北外翼绕后近道与中央速度神殿，主干道结冰时立刻从侧翼改道突进；使用「疾风顺行」或「虚空传送」可无视冰面直插腹地。',
    rewardTip: '击败后必掉 Boss 战利品三选一（高概率传说圣物 + 魔王密藏），并自动回满全部红心迈入第二幕。',
  },
  {
    id: 'void_lord',
    actLabel: '第二幕 12F · 裂隙主宰',
    name: '虚空领主 · 裂隙王座',
    titleShort: '虚空领主',
    mapName: '裂隙王座',
    arenaSpec: '16 座据点 · 1520×855 扩容战区 · 五层纵深网',
    coreStats: '核心兵仓上限 125 · 产兵 1.65/s · 虚空裂隙周期 18s（涌出 10 兵）',
    terrainBg: '/sprites/terrain/grass_boss_void.png',
    coreImg: '/sprites/buildings/boss_void.png',
    guardImgs: ['/sprites/buildings/spire_boss_void.png', '/sprites/buildings/fortress_boss_void.png'],
    unitPrefix: '/sprites/units/boss_void',
    vfxImg: '/sprites/vfx/void_rift_gate.png',
    sceneryImgs: ['/sprites/scenery/tree_oak_boss_void.png', '/sprites/scenery/rock_large_boss_void.png'],
    quote: '“撕裂空间并不需要大军压境，只需在你防线最薄弱的一瞬敞开裂隙。”',
    background:
      '诞生于烽火高地古战场奥术大爆炸的星界主宰。虚空领主盘踞在悬浮紫晶构筑的裂隙王座之中，能够随时折叠空间将虚空掠夺者直接投送至战场腹地，唯有彻底掌控南北双虚空锚点才能反噬其本源。',
    mechanic:
      '每 18 秒在战场中段开启虚空裂隙，充能 3 秒后涌出 10 名虚空掠夺者直扑玩家最近据点；扩容后的 16 点纵深路网极大考验多线防守。',
    counter:
      '优先强夺南北两座「虚空锚点」：单占 1 座使裂隙涌兵减半，同时占领 2 座立刻关闭裂隙并触发虚空反噬，重创王座 -220 血并冻结 3.5 秒！',
    rewardTip: '击败后开启第二幕 Boss 战利品三选一并自动回满全部红心，正式踏入第三幕焦土王座。',
  },
  {
    id: 'obsidian_tyrant',
    actLabel: '第三幕 12F · 终局魔王',
    name: '黑曜暴君 · 熔岩魔堡',
    titleShort: '黑曜暴君',
    mapName: '熔岩魔堡',
    arenaSpec: '19 座据点 · 1680×945 终局要塞 · 四层防线',
    coreStats: 'Lv.4 魔堡上限 140 · 产兵 1.85/s · 3 层黑曜护盾（每层 -25% 伤）· 22s 陨石',
    terrainBg: '/sprites/terrain/grass_boss_obsidian.png',
    coreImg: '/sprites/buildings/boss_obsidian.png',
    guardImgs: ['/sprites/buildings/tower_boss_obsidian.png', '/sprites/buildings/fortress_boss_obsidian.png'],
    unitPrefix: '/sprites/units/boss_obsidian',
    vfxImg: '/sprites/vfx/meteor_rock.png',
    sceneryImgs: ['/sprites/scenery/rock_large_boss_obsidian.png', '/sprites/scenery/pine_boss_obsidian.png'],
    quote: '“三层黑曜魔盾与天降熔岩铸就的终焉王座，唯有最强构筑与多线统帅方能夷平。”',
    background:
      '曾统御旧帝国火山铁军的暴虐古王，以熔岩之火重铸身躯与城塞，立誓用绝对的毁灭统合微境大陆。四层焦土外城拱卫着自带三层符文护盾的巨型熔岩魔堡，是整场 36 层硬核远征的最终试炼。',
    mechanic:
      '4 级核心魔堡初始带 3 层黑曜护盾（每层减伤 25%）；每 22 秒向玩家驻军最多据点点名 2.8 秒延迟熔岩陨石（极寒冰封期间暂停计时）。',
    counter:
      '首占南北双「符文削盾祭坛」各碎 1 层护盾，双坛同占 1.2s 共鸣粉碎全部剩余护盾（亦可每 300 伤害强攻破盾）；陨石预警时拉兵疏散或开「圣光壁垒」格挡。',
    rewardTip: '攻破熔岩魔堡即正式通关 3 幕 36 层远征，授予当前派系对应 AI 难度的通关皇冠认证！',
  },
];

export interface MedalLoreEntry {
  quote: string;
  background: string;
  tip: string;
}

export const MEDAL_LORE: Record<MedalId, MedalLoreEntry> = {
  blitzkrieg: {
    quote: '“在战局尚未展开之前，胜负便已写定。”',
    background: '致敬经典据点拉线 RTS 的极限速通徽章，专为懂得抓准开局窗口闪电破城的锐利统帅铸造。',
    tip: '搭配「先声夺人」「冲锋号角」与兽人部落，在第一幕 1F~3F 短路径地图上极易 60 秒内速胜。',
  },
  total_domination: {
    quote: '“疆土之上，不容许任何一座无主之城或异族旗帜。”',
    background: '象征绝对领土掌控的铁血勋章——不仅要击溃敌军，更要让全图每一座建筑都插上己方战旗。',
    tip: '拿下最后一座敌方主城前，记得先顺手派兵占领场上残余的所有中立营地、箭塔与祭坛！',
  },
  iron_intercept: {
    quote: '“真正的防线不在石墙之后，而在刀剑相交的大道中央。”',
    background: '褒奖精通道路半路拦截艺术的大师级勋章，记录你在单场战役中于大道之上斩敌过百的赫赫战功。',
    tip: '在第二/三幕大型多路地图或 1v1v1 三王混战中，使用兽人部落或高产补给流持续对冲即可达成。',
  },
  flawless_run: {
    quote: '“三十六层征途，寸步不失，一滴热血亦未白流。”',
    background: '远征军最高纪律的象征。即便历经三幕精英词条与三位魔王试炼，仍能以满红心姿态凯旋。',
    tip: '若中途因血契或苦战掉心，务必在第三幕 11F 战前营地或商队生命灵药回满红心后再战黑曜暴君。',
  },
  master_strategist: {
    quote: '“同一起跑线、零数值让步，以纯粹谋略击败大师级统帅。”',
    background: '纯技术认证的紫晶荣誉！大师 AI 具备 0.45s 极速多线调度与 ETA 精算拦截，且与玩家 100% 数值公平。',
    tip: '面对大师 AI 善用「声东击西」骗其拦截出兵，再凭「虚空传送」「荆棘路障」与圣物构筑打出战术时差。',
  },
  four_kings: {
    quote: '“圣殿、林地、部落、亡灵——四大王旗皆曾听你号令。”',
    background: '唯有精通四族迥异军制并分别率军打通三幕远征的传奇大统帅，方能佩戴的四王加冕徽记。',
    tip: '按序解锁精灵、兽人、亡灵派系后，各完成一次任意难度三幕通关即可点亮。',
  },
  boss_slayer: {
    quote: '“极寒、虚空与熔岩——三座魔王堡垒皆已化作你的阶下尘埃。”',
    background: '铭刻着三幕霸主碎裂纹章的屠王勋章，见证你逐一破解暴风雪、裂隙反噬与黑曜护盾的全过程。',
    tip: '完整打通一次三幕 36 层远征（依次击败 Act 1/2/3 Boss）即可一次性解锁！',
  },
  relic_collector: {
    quote: '“每一件远古遗物背后，都藏着一套足以逆转战局的构筑流派。”',
    background: '微境博物学者协会授予资深藏家的黄金徽章，表彰你在远征中发掘 15 件以上肉鸽圣物的博闻广识。',
    tip: '多走精英战节点与哥布林商队（适度重随货架），两三局远征即可轻松收集过半图鉴。',
  },
};
