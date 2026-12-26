# 《微境征途 / Mini Realm Wars》项目交接文档（Handoff）

> 本文件用于将当前开发进度无损交接给新对话。新对话接手后，请先阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，即可立即无缝续接开发。

---

## 1. 项目定位与当前状态

- **项目名称**：《微境征途》（暂定名 / Mini Realm Wars）
- **工作区路径**：`d:\new game`
- **技术栈**：`Vite 6 + TypeScript 5.7 + HTML5 Canvas 2D + Web Audio API`（跨端自适应网页，同时兼容 PC 鼠标与手机触屏）
- **当前阶段**：**Phase 2B 进行中（初版核心功能已实现，当前处于用户实机试玩反馈与细节打磨阶段，尚未最终封板进入 Phase 2C；当前阶段快照位于 commit `e8062c1`，`phase1-demo`、`phase2a` 基线保留）**。已完成 26 件三档肉鸽圣物、8 个通用主动法术与全局 2 槽位定型、3 幕×12 层硬核爬塔、8 张精选地图骨架与三幕微变异、公开精英/Boss 阶梯强化、端口 `5175` 独立配置与顶栏圣物悬浮详情零滚动修复。新对话接手后请先等待用户对 Phase 2B 的试玩反馈与迭代指令，**不要擅自跳入 Phase 2C**。
- **注意（Windows 环境与本地端口）**：
  - PowerShell 执行策略禁止直接运行 `npm.ps1`，所有 npm/npx 命令请使用 **`npm.cmd` / `npx.cmd`**（例如 `npm.cmd run build`、`npm.cmd run dev`）；
  - [vite.config.ts](file:///d:/new%20game/vite.config.ts) 已固定为专属开发端口 **`5175`**（`strictPort: true`，访问 `http://localhost:5175/`），避免与本机其他项目的 `5173` 端口冲突。

---

## 2. 已确认定稿的全部核心设计规则（请严格遵守，勿回退）

1. **核心玩法**：参考《虫界保卫战2》的奇幻王国据点拉线 RTS + 硬核肉鸽远征（纯图鉴解锁型局外系统，**零永久数值膨胀**）。
2. **预设功能据点 + 纯升级（不可互转）**：
   - 5 种据点：`camp`（营地）、`tower`（守望箭塔）、`fortress`（坚石要塞）、`spire`（魔导尖塔）、`altar`（神殿祭坛）。
   - 己方据点点击金色 `↑` 徽章或双击消耗兵力升至 `Lv.3`（人类圣殿被动：升级消耗 `-20%`，己方据点防御 `+15%`）。
3. **跨端操控手感**：
   - 单次拖拽**严格固定派出 50%**；支持**连划多选合围**；
   - 己方据点拖向另一己方据点**悬停 0.45 秒**建立/同向取消**持久补给线**（亦支持点击中点 `×` 取消，自动反转防成环死锁）；
   - 行军严禁越过敌方/未占领据点，拖拽后方自动改为优先攻打首个阻挡点；
   - 支持 `1x / 2x` 加速与**战术暂停（仅可查看据点详情，禁止派兵与施法）**。
4. **一字长龙个体队列 & 城门短交战**：
   - `DispatchStreamState` + `SoldierState`，按 `0.13s` 依次出城排成一字长龙，道路上无数字气泡；允许重叠切入战团，伤害优先攻击最靠前敌方前排，受伤个体显微血条；
   - 城池总血量 `garrisonHp = 驻军数 × 本族单兵满血`，画布仅显示清晰人数牌，破城瞬间城外幸存攻城兵立刻入城。
5. **主动魔法（Phase 2B 定稿：全局 2 槽位 + 启程三选一定型 + 纯 CD 冷却制）**：
   - **槽位 1**：固定派系招牌技 `holy_shield`（圣光壁垒）；
   - **槽位 2**：新远征进入 1F 前，从 **8 个通用法术**中随机 3 选 1 装入（本局定型不可更换，双法术均可升级至 `Lv.3`）：
     - `meteor`（烈焰陨石）、`frost_nova`（极寒冰封）、`tailwind`（疾风顺行 · 55px 吸附道路）、`thorns`（荆棘路障 · 55px 吸附道路）、`void_teleport`（虚空传送 · 点选/拖拽双手势兼容，Lv.3 解锁空降中立据点）、`harvest_horn`（丰收号角 · 按钮瞬发）、`chain_lightning`（连锁雷霆 · 弹射麻痹）、`holy_heal`（圣愈辉光 · 满血+减伤护盾）；
   - **冷却铁律与豁免**：被动冷却急速（魔导尖塔、`奥术沙漏`、`时间魔典`）遵守 **`有效 CD ≥ Lv.1 原 CD × 40%`** 保底；稀有圣物 **`法术回响`**（施法减另一槽位 5.0s 剩余 CD）**豁免 40% 下限限制，可直接减至 0s 就绪**。
6. **3 幕 × 12 层（共 36 层）硬核爬塔 + 公开精英/Boss 敌军强化**：
   - 依次推进 `Act 1 翠林边境 (meadow) → Act 2 烽火高地 (autumn) → Act 3 焦土王座 (highland)`，每幕 12 层无交叉羊皮纸路线图；
   - 击败 Act 1 / Act 2 幕底 Boss 弹出 **Boss 战利品三选一**（必定/高概率传说圣物 + 槽位 3 随机 4 选 1 高波动「魔王密藏」），领取后**自动回满全部红心**并进入下一幕；击败 Act 3 Boss 正式通关；
   - **敌军阶梯强化**：每通过一次精英战/Boss 战，敌军攻血/产兵/初始驻军按透明公式递增并在节点与战斗顶栏红色徽章公示；**战败重打本关绝不累加阶数**；**四档 AI 难度（休闲/标准/困难/大师）之间依然 100% 零数值差**（难度仅改变 AI 操作）。
   - **存档版本**：`localStorage` key `mini_realm_wars_active_run_v1` 已升级至 `version: 2`，自动安全废弃旧版 `v1` 存档。
7. **26 件三档肉鸽圣物（12 普通 + 7 稀有 + 7 传说）**：
   - 全部实装于 `src/game/relics.ts` 并接入 `GameEngine` 钩子与精致 SVG 矢量流光徽章（普通银蓝 / 稀有紫晶 / 传说赤金），哥布林商队实装真实普通+稀有圣物货架与重随，猩红血契可献祭 1 心换稀有/传说圣物；
   - 远征顶栏圣物详情采用**原地局部更新 + 绝对定位悬浮下拉层（带 `✕` 按钮）**，展开/切换/关闭圣物详情时下方地图滚动位置 `0px` 偏移；战斗内左上角圣物条点击以 Toast 展示详情。
8. **8 张精选地图骨架 + 确定性三幕微变异**：
   - 原有 3 张（`emerald_valley`、`twin_bridges`、`three_crowns`）+ 新增 5 张（`windmill_cross`、`spire_cloister`、`iron_bastion`、`frostmoon_isles`、`triad_citadel`，共 6 张 1v1 + 2 张 1v1v1）；
   - `src/game/mapVariants.ts` 为每场战斗固化确定性变体（随机水平镜像 + 按幕换肤 `meadow/autumn/highland` + 成对对称中立点轮换 + 中立驻军随幕 `×1.0 / ×1.15 / ×1.30` 缩放），`GameRenderer` 按 `mapCacheKey` 离屏重烘焙。

---

## 3. 代码文件结构

| 文件 | 职责 |
| :--- | :--- |
| [docs/GDD.md](file:///d:/new%20game/docs/GDD.md) | 完整游戏策划与系统设计文档（已同步 Phase 2B 全部定稿） |
| [index.html](file:///d:/new%20game/index.html) / [src/style.css](file:///d:/new%20game/src/style.css) | 跨端自适应战斗 HUD、敌军强化徽章、战斗内圣物徽章条、纯远征界面与 2 槽宽大魔法栏样式 |
| [src/main.ts](file:///d:/new%20game/src/main.ts) | 视图状态机（`title → run → battle`）、60Hz 主循环、瞬发法术、双生法印金光与圣物条绑定 |
| [src/game/spells.ts](file:///d:/new%20game/src/game/spells.ts) | 1 招牌技 + 8 通用法术（共 9 法术）完整定义、`Lv.1→Lv.3` 参数与交互模式 |
| [src/game/relics.ts](file:///d:/new%20game/src/game/relics.ts) | 26 件三档稀有度圣物定义、SVG 矢量徽章渲染器与 `RelicRuntime` 战斗聚合器 |
| [src/game/mapVariants.ts](file:///d:/new%20game/src/game/mapVariants.ts) | 确定性地图微变异转换器（水平镜像、随幕换肤、成对对称中立点置换、中立驻军缩放） |
| [src/game/maps.ts](file:///d:/new%20game/src/game/maps.ts) | 8 张精选曲道地图（6 张 1v1 + 2 张 1v1v1）与森林箱庭装饰生成 |
| [src/game/runTypes.ts](file:///d:/new%20game/src/game/runTypes.ts) | `version: 2` 远征数据结构（3 幕、`equippedSpells`、`starterSpellChoices`、`relics`、`elitesCleared`/`bossesCleared`、`EnemyBoostConfig`） |
| [src/game/runData.ts](file:///d:/new%20game/src/game/runData.ts) | 3 幕元数据、`computeEnemyBoost` 透明强化公式、商店/营地价格与 6 个奇遇事件库 |
| [src/game/expedition.ts](file:///d:/new%20game/src/game/expedition.ts) | 3 幕 × 12 层无交叉 DAG 生成器、启程三选一、三档圣物掉落、Boss 随机魔王密藏、跨幕满心与 `v2` 存档读写 |
| [src/game/runUI.ts](file:///d:/new%20game/src/game/runUI.ts) | 标题页、启程三选一、三幕路线图、圣物详情条、战后/Boss 三选一、真实圣物商店、营地、事件与三幕总结算渲染 |
| [src/game/engine.ts](file:///d:/new%20game/src/game/engine.ts) | 确定性战斗模拟：接入 26 件圣物钩子、9 个主动法术（含道路气流/荆棘路障/虚空传送/闪电链/圣愈）、敌军阶梯强化与 `法术回响` 豁免逻辑 |
| [src/game/input.ts](file:///d:/new%20game/src/game/input.ts) | 跨端统一输入：50% 派兵、连划合围、0.45s 补给线、道路 55px 吸附选路与虚空传送点选/拖拽双手势 |
| [src/game/renderer.ts](file:///d:/new%20game/src/game/renderer.ts) | Canvas 2D 渲染（按 `mapCacheKey` 离屏 2× 烘焙变体地图、疾风气流、荆棘路障、闪电链、传送光束与全法术预览） |
| [src/game/ai.ts](file:///d:/new%20game/src/game/ai.ts) | 四档纯操作 AI 指挥官（难度间零数值差 + 拟人反应延迟） |
| [src/game/audio.ts](file:///d:/new%20game/src/game/audio.ts) | Web Audio API 程序化合成音效（覆盖全部 9 个法术） |

---

## 4. 下一步规划方向（按 GDD 路线图）

1. **当前下一步 — Phase 2C：精英词条与首位机制型 Boss**：
   - 精英词条（`铁甲行军`、`疾行军`、`暗影法师`、`坚壁清野`）战前预告与实装（`BattleConfig.eliteAffixes` 已预留）；
   - 第三幕终局首位机制型 Boss「黑曜暴君 · 熔岩魔堡」（4 级核心魔堡 + 3 层黑曜护盾与双符文祭坛削盾 + 周期延迟陨石点名，可用 `gflow` 项目 `c4b5732f-fe22-4475-9d03-9a08d9e83c86` 生成熔岩魔堡精灵）。
2. **随后推进 — Phase 3：全量内容与打磨**：
   - 精灵林地、兽人部落、亡灵军团 3 大新可选派系与招牌技；
   - 补齐第 1/2 幕专属机制 Boss（永冬要塞、裂隙王座）；
   - 纯图鉴解锁系统、全难度皇冠认证与原版致敬勋章墙。
