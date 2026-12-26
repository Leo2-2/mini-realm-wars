# 《微境征途 / Mini Realm Wars》项目交接文档（Handoff）

> 本文件用于将当前开发进度无损交接给新对话。新对话接手后，请先阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，即可立即无缝续接开发。

---

## 1. 项目定位与当前状态

- **项目名称**：《微境征途》（暂定名 / Mini Realm Wars）
- **工作区路径**：`d:\new game`
- **技术栈**：`Vite 6 + TypeScript 5.7 + HTML5 Canvas 2D + Web Audio API`（跨端自适应网页，同时兼容 PC 鼠标与手机触屏）
- **当前阶段**：**Phase 2A（12 层分叉肉鸽远征骨架）已完成并完成基线封板（Git tag: `phase2a`，基线 `phase1-demo` 保留）**，所有构建检查（`tsc --noEmit && vite build`）、无头图生成/状态机压测与桌面/移动端 Playwright 实机验证均已通过。下一步正式进入 **Phase 2B 规划与实现（16 件肉鸽圣物 + 4 个新通用法术 + 地图骨架扩容）**。
- **注意（Windows 环境）**：PowerShell 执行策略禁止直接运行 `npm.ps1`，所有 npm 命令请使用 **`npm.cmd`**（例如 `npm.cmd run build`、`npm.cmd run dev`）。

---

## 2. 已确认定稿的全部核心设计规则（请严格遵守，勿回退）

1. **核心玩法**：参考《虫界保卫战2》的奇幻王国据点拉线 RTS + 硬核肉鸽远征（纯图鉴解锁型局外系统，**零永久数值膨胀**）。
2. **预设功能据点 + 纯升级（不可互转）**：
   - 5 种据点：`camp`（营地）、`tower`（守望箭塔）、`fortress`（坚石要塞）、`spire`（魔导尖塔，加速主动魔法 CD，保底不低于 40% 原 CD）、`altar`（神殿祭坛，提供攻击/移速/产兵光环）。
   - 己方据点点击金色 `↑` 徽章或双击消耗兵力升至 `Lv.3`（人类圣殿被动：升级消耗 `-20%`，己方据点防御 `+15%`）。
3. **跨端操控手感**：
   - 单次拖拽**严格固定派出 50%**（不加繁琐比例切换按钮）；
   - 支持**连划多选合围**；
   - 从己方据点拖向另一己方据点**悬停 0.45 秒**建立**持久补给线**（点击中点 `×` 或**同向再次拖向同一目标悬停 0.45 秒**均可取消，自动反转防成环死锁；取消态悬停预览切换为红橙色圆环/虚线箭头与「松手取消持久补给线 ✕」提示，松手弹出飘字与 Toast）；
   - 支持 `1x / 2x` 加速与**战术暂停（暂停时仅允许查看据点详情，禁止派兵与施法）**。
4. **行军阻挡规则（已迭代确认）**：
   - 士兵**严禁越过任何敌方或未占领据点攻击后方建筑**；
   - 当拖拽攻打后方被阻挡的建筑时，系统**自动改为优先攻打路径上首个阻挡建筑**（拖拽预览时橙色实心箭头指向前方阻挡点，淡红虚线连向原悬停点）。
5. **一字长龙个体队列 & 单兵属性重叠交战（已迭代确认）**：
   - 取消旧版“带数字气泡的打包军团”，改为 **`DispatchStreamState` + `SoldierState`**，派兵按 `0.13s` 间隔从城门依次释放等量独立士兵，排成“一字长龙”，道路上无人数气泡；
   - **三族单兵属性差异（已实装）**：
     - 人类圣殿（蓝）：`HP 34 / 攻击 9 / 攻速 1.4/s / 移速 114`
     - 赤焰兽人（红）：`HP 28 / 攻击 12 / 攻速 1.3/s / 移速 116`
     - 幽冥亡灵（橙）：`HP 25 / 攻击 9 / 攻速 1.7/s / 移速 118`
     - 中立守卫：`HP 30 / 攻击 10 / 攻速 1.35/s / 移速 115`
   - 道路交锋**允许后续士兵自然重叠推进切入战团**（不必干等前排队友阵亡），且伤害**优先攻击最靠前的敌方前排**（受伤个体头顶显示微血条，满血隐藏）。
6. **城池总血量与城门攻城（已迭代确认）**：
   - 城池总耐久 `garrisonHp` **严格等于城内所有驻守士兵血量之和**（`garrisonHp = 驻军数 × 本族单兵满血`）；
   - **画布不显示城池血条，只显示清晰的驻军人数牌**；
   - 攻城采用**城门短交战**：攻城兵在城外弧形列阵持续挥砍扣减城池 `garrisonHp`（受城防倍率减伤），城内守军按对等活跃人数从城墙反击；破城瞬间所有城外幸存攻城兵立刻入城，将其剩余血量总和汇入新城池血量。
7. **主动魔法（纯 CD 冷却制，已支持 Lv.1 → Lv.3 真实成长）**：
   - 当前已实装 3 个并接入 `SPELL_LEVEL_CONFIG`（实际 CD 保底不低于 Lv.1 原 CD 的 `40%`）：
     - `holy_shield`（圣光壁垒）：Lv.1 `28s / 6s 无敌 / +8 兵` → Lv.2 `25s / 7s / +11 兵` → Lv.3 `22s / 8s / +14 兵`
     - `meteor`（烈焰陨石）：Lv.1 `24s / 半径 95 / 45 兵伤 / 260 城伤` → Lv.2 `21s / 108 / 60 / 370` → Lv.3 `18s / 120 / 80 / 490`
     - `frost_nova`（极寒冰封）：Lv.1 `26s / 半径 105 / 冻结 5.5s` → Lv.2 `23s / 118 / 6.8s` → Lv.3 `20s / 130 / 8.0s`
8. **四档纯 AI 操作难度（零数值作弊）**：
   - `casual`（休闲）/ `standard`（标准）/ `hard`（困难）/ `master`（大师），难度**只影响 AI 的思考频率、合围数、半路拦截反应延迟、箭塔卡点、动态补给线与侧翼偷家意识**，绝不给 AI 偷偷加产兵或攻防数值。
9. **Phase 2A 已定稿的肉鸽远征骨架规则（勿回退）**：
   - **纯远征主入口**：移除旧单关选关弹窗，主界面直接承接「开始新远征（四档难度） / 继续上次远征 / 放弃存档（二次确认）」。
   - **12 层纵向《杀戮尖塔》羊皮纸路线图**（`EXPEDITION_MAX_DEPTH = 12`，Depth 1 在底 → Depth 12 Boss 在顶，SVG 贝塞尔路径保证无交叉/无孤立/无死路/全可达 12F，未解锁节点实底低饱和不透虚线，12F 顶部留白充足）：
     - `1F` 双路普通战；`2F~3F` 普通战/奇遇；`4F（精英）` 必含精英；`5F（枢纽）` 营地+商队；`6F~7F` 中期推进（7F 含精英）；`8F（补给）` 营地+商队；`9F（精英）~10F` 后期高强战区；`11F（整备）` 战前营地+商队；`12F（终局）` 终局守关战（黑曜暴君 · 2C 预览）。
   - **3 颗远征之心容错 + 节点级友好存档**（`localStorage` key：`mini_realm_wars_active_run_v1`）：战斗失败或主动投降扣 1 心并可保留构筑重打本关，红心归零进入结算页并清档；意外刷新/切后台返回当前节点开战前且**不扣心**；旧版不兼容存档自动安全丢弃。
   - **2A 构筑范围与预留接口**：暂保留现有 3 法术全开局，战后三选一、营地、哥布林商队（含 Phase 2B 灰显圣物预告槽与递增重随）与 6 个奇遇事件（含猩红血契祭坛）已全闭环跑通并含全法术满级兜底策略；`RunState.relics`、`BattleConfig.relicIds`、`BattleConfig.eliteAffixes` 已预留好供 2B/2C 零返工接入。

---

## 3. 美工资产与 `gflow-cli` 管线信息

- **用户已审核通过的美工方案**：
  - 风格基调：《虫界保卫战2》×《王国保卫战》明快 2D 粗描边手绘卡通风；
  - 道路参考 `assets/art-samples/01_battlefield/54939373-2a5d-42a0-a214-bb7419e53e4e_2.jpg`（变体 B 流畅曲线暖黄鹅卵石土路）；
  - 建筑使用 `assets/art-samples/02_buildings/127c7b66-f53f-4e5a-b02a-61b2ce9a2c6f_1.jpg`（变体 A）切图，并已自动抠图及按阵营精确换色；
  - 兵种使用 `assets/art-samples/03_units/634ede8f-da78-485d-bae1-f70b1d14fd65_1.jpg`（变体 A）切出 4 族 × 3 帧透明 PNG（包括尚未上线的精灵弓手 `elf_0..2.png`！）。
- **已切好的游戏实机透明精灵与地形贴图**：
  - `public/sprites/buildings/`：`camp_{player,enemy1,enemy2,neutral}.png`、`fortress_{player,enemy1,enemy2,neutral}.png`、`tower_base.png`、`spire_base.png`、`altar_base.png`
  - `public/sprites/units/`：`{human,elf,orc,undead}_{0,1,2}.png`
  - `public/sprites/terrain/`：`grass_{meadow,autumn,highland}.png`（`680×680` 无缝手绘草地底纹，支持三套主题平铺与宽屏无缝延展）
  - `public/sprites/scenery/`：`tree_oak`、`tree_cluster`、`pine`、`bush`（含 `_autumn` / `_highland` 季节换色）及 `rock_large`、`rock_pair`、`fence`、`flowers` 透明精灵
- **实机地图渲染架构（已通过审核）**：
  - 离屏 `2×`（`2560×1440`）静态预烘焙底图：手绘无缝草地 + 宽阔波浪土路与据点泥土广场融合 + 错缝铺装圆角手绘大石板 + 路边草簇咬边；
  - 森林箱庭边框 + 营地旁木栅栏 + 统一 2.5D Y 轴深度遮挡排序（景物/建筑/士兵），兵力数字牌、星标、升级 `↑` 与拖拽提示文案绘制在最上层避免遮挡。
- **后续如需继续用 `gflow-cli` 生图**（如 Boss 巨堡、圣物/法术图标、地形贴图）：
  - 默认走 Flow 的 Nano Banana 额度（**不传 `--provider gemini`**），不可同一 profile 并发调用；
  - 现有已登录账号 profile：`lij299882`；
  - 本项目已建好的 Flow Project ID：`c4b5732f-fe22-4475-9d03-9a08d9e83c86`（生成新图时可直接传 `--project c4b5732f-fe22-4475-9d03-9a08d9e83c86` 保持同一项目与画风参考）。

---

## 4. 代码文件结构

| 文件 | 职责 |
| :--- | :--- |
| [docs/GDD.md](file:///d:/new%20game/docs/GDD.md) | 完整游戏策划与系统设计文档（已同步 12 层远征与全部最新迭代规则） |
| [index.html](file:///d:/new%20game/index.html) / [src/style.css](file:///d:/new%20game/src/style.css) | 跨端自适应战斗 HUD、`#run-shell` 纯远征羊皮纸界面、12 层纵向路线图、暂停撤退与结算弹窗样式 |
| [src/main.ts](file:///d:/new%20game/src/main.ts) | 视图状态机（`title → run → battle`）、固定步长 60Hz 主循环、远征 HUD/法术 `Lv.X` 角标/据点详情绑定 |
| [src/game/runTypes.ts](file:///d:/new%20game/src/game/runTypes.ts) | 远征数据结构（`RunState`、`ExpeditionNode`、`BattleConfig`、商店/事件/奖励/结算，预留 `relics` 与 `eliteAffixes`） |
| [src/game/runData.ts](file:///d:/new%20game/src/game/runData.ts) | `EXPEDITION_MAX_DEPTH = 12`、`SPELL_LEVEL_CONFIG`（Lv.1→Lv.3）、金币回报、商店/营地配置与 6 个奇遇事件库 |
| [src/game/expedition.ts](file:///d:/new%20game/src/game/expedition.ts) | 12 层无交叉纵向 DAG 生成器、远征状态机、满级兜底逻辑与 `localStorage` 友好存档/损坏自愈 |
| [src/game/runUI.ts](file:///d:/new%20game/src/game/runUI.ts) | 纯远征主界、12 层羊皮纸 SVG 路线图、战后三选一、营地、哥布林商队、奇遇事件与远征总结算渲染 |
| [src/game/types.ts](file:///d:/new%20game/src/game/types.ts) | 战斗核心数据结构（`NodeState`、`SoldierState`、`DispatchStreamState`、`SpellSlotState.level` 等） |
| [src/game/constants.ts](file:///d:/new%20game/src/game/constants.ts) | 建筑/法术/四档 AI 难度/三族单兵属性常量 |
| [src/game/maps.ts](file:///d:/new%20game/src/game/maps.ts) | 3 张精选曲道地图（翡翠河谷 1v1、双堡咽喉 1v1、三王逐鹿 1v1v1）与森林箱庭装饰生成 |
| [src/game/engine.ts](file:///d:/new%20game/src/game/engine.ts) | 确定性战斗模拟：`reset(map, config?)` 兼容 `BattleConfig`、法术 Lv.1→Lv.3 生效、开局增兵、阻挡改打、一字长龙、城门短交战、补给线（`toggleSupplyLine` / `setSupplyLine` 解耦）、箭塔与魔法 |
| [src/game/ai.ts](file:///d:/new%20game/src/game/ai.ts) | 四档纯操作 AI 指挥官（零数值作弊 + 拟人反应延迟 + 性格标签） |
| [src/game/input.ts](file:///d:/new%20game/src/game/input.ts) | 统一 Pointer Events 鼠标/触屏交互（50% 拖拽、连划合围、0.45s 悬停建立/同向取消补给线、双击/点箭头升级、施法） |
| [src/game/renderer.ts](file:///d:/new%20game/src/game/renderer.ts) | Canvas 2D 实机渲染（离屏 2× 预烘焙草地与错缝石板土路、手绘树石栅栏精灵、统一 2.5D Y 轴遮挡、长龙个体与微血条、城池数字牌、补给线建立/取消区分预览、动态法术半径预警与阻挡改打预览） |
| [src/game/sprites.ts](file:///d:/new%20game/src/game/sprites.ts) | 建筑/兵种/地形贴图/季节环境精灵异步预加载与版本号触发重烘焙 |
| [src/game/audio.ts](file:///d:/new%20game/src/game/audio.ts) | Web Audio API 轻量程序化合成音效（含 `playSupplyCancel`） |

---

## 5. 下一步规划方向（按 GDD 路线图）

1. **当前立刻推进 — Phase 2B：肉鸽构筑系统与地图池扩容**（交由新对话启动规划与实施）：
   - **首批 16 件肉鸽圣物系统**：在 `engine.ts` 外层建立干净的 `RunModifiers / RelicHooks` 钩子层，覆盖道路绞肉、补给洪流、箭塔城防、极速法术、闪击掠夺 5 大流派；激活哥布林商队中已预留的稀有圣物槽位与战后三选一圣物池、顶栏圣物展示条；
   - **补齐 4 个通用主动法术**：实装 `疾风顺行`、`荆棘路障`、`虚空传送`、`丰收号角`（含 `Lv.1→Lv.3` 数值），确认并实装「开局 1 派系招牌技 + 远征获取填满 3 槽 / 满槽替换」机制；
   - **地图骨架池扩容**：从 3 张扩充至 6~8 张平衡验证的骨架地图（并可选微变异），显著消除 12 层远征的重复感。
2. **随后推进 — Phase 2C：精英词条与首位机制型 Boss**：
   - 精英词条（`铁甲行军`、`疾行军`、`暗影法师`、`坚壁清野`）战前预告与实装；
   - 第 12 层首位机制型 Boss「黑曜暴君 · 熔岩魔堡」（4 级魔堡 + 3 层黑曜护盾与双符文祭坛削盾 + 周期延迟陨石点名，可用 `gflow` 同项目生成熔岩魔堡精灵）。
3. **最终推进 — Phase 3：全量内容与打磨**：
   - 实装精灵林地、兽人部落、亡灵军团 3 大新可选派系与招牌技；
   - 补齐其余 2 位 Boss（裂隙王座、永冬要塞）；
   - 纯图鉴解锁系统、全难度皇冠认证与原版致敬勋章墙。
