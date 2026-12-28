# 《微境征途 / Mini Realm Wars》项目交接文档（Handoff）

> 本文件用于将当前开发进度无损交接给新对话。新对话接手后，请先阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，即可立即无缝续接开发。

---

## 1. 项目定位与当前状态

- **项目名称**：《微境征途》（暂定名 / Mini Realm Wars）
- **工作区路径**：`d:\new game`
- **技术栈**：`Vite 6 + TypeScript 5.7 + HTML5 Canvas 2D + Web Audio API`（跨端自适应网页，同时兼容 PC 鼠标与手机触屏）
- **当前阶段**：**Phase 3 全量内容已完成并上线，现处于「游戏细节编排、移动端打磨与发布维护」阶段；线上试玩地址：https://leo2-2.github.io/mini-realm-wars/ 。截至 2026-12-27，最近功能代码提交为 `9219620`（首屏性能优化），手机端《微境王典》修复提交为 `cd32cd7`，GitHub Pages 最新静态发布提交为 `66803c3`。除 Phase 3A~3D 全量内容外，当前版本已包含：① **第二、三幕动态画布复杂大地图体系**（6 张 16~22 节点大图 + 扩容 Act 2 裂隙王座与 Act 3 熔岩魔堡，总计 17 张精选地图，采用不滚屏 16:9 等比自适配）；② **《微境王典》两层 3D 立体翻页图文图鉴及手机端紧凑适配**（7 章节大头像画廊、左图右文详情档案，覆盖全 70 个条目与 101 张手绘贴图）；③ **手机自动横屏、坐标重映射、紧凑横屏 HUD、启程法术防裁切与战场视野放大**；④ **首屏与战斗贴图分级按需加载、渲染循环立即启动、城池过场预热提示，以及全量 WebP 资源压缩**。新对话接手后请先完整阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，并以当前工作区代码、Git 历史与下方开发日志为准。**
- **发布与仓库信息**：
  - GitHub 仓库：`https://github.com/Leo2-2/mini-realm-wars`；主分支 `main`，线上静态分支 `gh-pages`（纯 `dist/` 构建产物）。
  - 线上试玩：`https://leo2-2.github.io/mini-realm-wars/`；本地开发：`http://localhost:5175/`（手机局域网访问需以 `--host 0.0.0.0` 启动并使用电脑局域网 IP）。
  - 发布前必须执行 `npm.cmd run build`；严禁提交本地 `src/game/devUI.ts`、生图原图与 `.github/workflows/deploy.yml`。
- **注意（Windows 环境与本地端口）**：
  - PowerShell 执行策略禁止直接运行 `npm.ps1`，所有 npm/npx 命令请使用 **`npm.cmd` / `npx.cmd`**（例如 `npm.cmd run build`、`npm.cmd run dev`）；
  - [vite.config.ts](file:///d:/new%20game/vite.config.ts) 已固定为专属开发端口 **`5175`**（`strictPort: true`，访问 `http://localhost:5175/`），避免与本机其他项目的 `5173` 端口冲突。

---

## 2. 已确认定稿的全部核心设计规则（请严格遵守，勿回退）

1. **核心玩法**：参考《虫界保卫战2》的奇幻王国据点拉线 RTS + 硬核肉鸽远征（纯图鉴解锁型局外系统，**零永久数值膨胀**）。
2. **预设功能据点 + 纯升级（不可互转，Phase 2B 终版加强）**：
   - 5 种据点：`camp`（营地）、`tower`（守望箭塔：单箭 `28/40/56`、射速 `1.55/2.25/3.1`、射程 `220/255/295`）、`fortress`（坚石要塞：防御 `2.0/2.35/2.75x` + 城墙反击 `+30%`）、`spire`（魔导尖塔：CD 急速 `+30%/+50%/+75%` + 全主动法术威力 `+15%/+25%/+35%`，上限 `+60%`）、`altar`（神殿祭坛：攻 `+25%` / 移速 `+30%`+攻速 `+15%` / 产兵 `+35%` + 地图名牌胶囊与顶栏状态徽章）。
   - 己方据点点击金色 `↑` 徽章或双击消耗兵力升至 `Lv.3`（人类圣殿被动：升级消耗 `-20%`，己方据点防御 `+15%`）。
3. **跨端操控手感**：
   - 单次拖拽**严格固定派出 50%**；支持**连划多选合围**；
   - 己方据点拖向另一己方据点**悬停 0.45 秒**建立/同向取消**持久补给线**（亦支持点击中点 `×` 取消，自动反转防成环死锁）；
   - 行军严禁越过敌方/未占领据点，拖拽后方自动改为优先攻打首个阻挡点；
   - 支持 `1x / 2x` 加速与**战术暂停（仅可查看据点详情，禁止派兵与施法）**。
4. **一字长龙个体队列 & 城门短交战**：
   - `DispatchStreamState` + `SoldierState`，按 `0.13s` 依次出城排成一字长龙，道路上无数字气泡；允许重叠切入战团，伤害优先攻击最靠前敌方前排，受伤个体显微血条；
   - 城池总血量 `garrisonHp = 驻军数 × 本族单兵满血`，画布仅显示清晰人数牌，破城瞬间城外幸存攻城兵立刻入城。
5. **主动魔法（全局 2 槽位 + 启程三选一定型 + 纯 CD 冷却制，共 12 法术）**：
   - **槽位 1**：固定当前所选派系的专属招牌技（人族 `holy_shield` 圣光壁垒 / 精灵 `starfall_barrage` 星陨箭雨 / 兽人 `blood_fury` 血怒战吼 / 亡灵 `raise_dead` 亡者复苏）；
   - **槽位 2**：新远征进入 1F 前，从 **8 个通用法术**中随机 3 选 1 装入（本局定型不可更换，双法术均可升级至 `Lv.3`）：
     - `meteor`（烈焰陨石）、`frost_nova`（极寒冰封）、`tailwind`（疾风顺行 · 自动吸附道路）、`thorns`（荆棘路障 · 自动吸附道路）、`void_teleport`（虚空传送 · 点选/拖拽双手势兼容，Lv.3 解锁空降中立据点）、`harvest_horn`（丰收号角 · 按钮瞬发）、`chain_lightning`（连锁雷霆 · 弹射麻痹）、`holy_heal`（圣愈辉光 · 满血+减伤护盾）；
   - **冷却铁律与豁免**：被动冷却急速（魔导尖塔、`奥术沙漏`、`时间魔典`）遵守 **`有效 CD ≥ Lv.1 原 CD × 40%`** 保底；稀有圣物 **`法术回响`**（施法减另一槽位 5.0s 剩余 CD）**豁免 40% 下限限制，可直接减至 0s 就绪**。
6. **3 幕 × 12 层（共 36 层）硬核爬塔 + 公开精英/Boss 敌军强化**：
   - 依次推进 `Act 1 翠林边境 (meadow) → Act 2 烽火高地 (autumn) → Act 3 焦土王座 (highland)`，每幕 12 层无交叉羊皮纸路线图；
   - 击败 Act 1 / Act 2 幕底 Boss 弹出 **Boss 战利品三选一**（必定/高概率传说圣物 + 槽位 3 随机 4 选 1 高波动「魔王密藏」），领取后**自动回满全部红心**并进入下一幕；击败 Act 3 Boss 正式通关；
   - **敌军阶梯强化**：每通过一次精英战/Boss 战，敌军攻血/产兵/初始驻军按透明公式递增并在节点与战斗顶栏红色徽章公示；**战败重打本关绝不累加阶数**；**四档 AI 难度（休闲/标准/困难/大师）之间依然 100% 零数值差**（难度仅改变 AI 操作）。
   - **存档版本**：`localStorage` key `mini_realm_wars_active_run_v1` 已升级至 `version: 2`，自动安全废弃旧版 `v1` 存档。
7. **26 件三档肉鸽圣物（12 普通 + 7 稀有 + 7 传说）**：
   - 全部实装于 `src/game/relics.ts` 并接入 `GameEngine` 钩子与精致 SVG 矢量流光徽章（普通银蓝 / 稀有紫晶 / 传说赤金），哥布林商队实装真实普通+稀有圣物货架与重随，猩红血契可献祭 1 心换稀有/传说圣物；
   - 远征顶栏圣物详情采用**原地局部更新 + 无缝贴合下拉层**，点击外部任意区域自动收起，零滚动偏移；战斗内左上角圣物条点击以 Toast 展示详情。
8. **9 张精选地图骨架（8 张常规 + 1 张 Boss 机制图）+ 确定性三幕微变异**：
   - 原有 3 张（`emerald_valley`、`twin_bridges`、`three_crowns`）+ 新增 5 张（`windmill_cross`、`spire_cloister`、`iron_bastion`、`frostmoon_isles`、`triad_citadel`）+ Phase 2C 第三幕专属 Boss 机制图 `obsidian_citadel`（熔岩魔堡）；
   - `src/game/mapVariants.ts` 为每场战斗固化确定性变体（随机水平镜像 + 按幕换肤 `meadow/autumn/highland` + 成对对称中立点轮换 + 中立驻军随幕 `×1.0 / ×1.15 / ×1.30` 缩放），`GameRenderer` 按 `mapCacheKey` 离屏重烘焙。
9. **Phase 2C 四大精英词条与机制型终局 Boss「黑曜暴君 · 熔岩魔堡」**：
   - **精英词条**（[src/game/affixes.ts](file:///d:/new%20game/src/game/affixes.ts)）：`iron_march`（铁甲行军 · 敌兵道路近战减伤 20%）、`swift_march`（疾行军 · 敌军移速 +20%）、`shadow_mage`（暗影法师 · 每 25s 预警 1.4s 暗影箭雨 28 伤）、`fortified_wilds`（坚壁清野 · 中立驻军 +35%）；Act 1 精英带 1 条、Act 2/3 带 2 条，路线图节点战前预告 + 战斗顶栏可点击徽章公示；
   - **黑曜暴君 · 熔岩魔堡**（Act 3 12F 专属图 `obsidian_citadel`）：4 级核心魔堡（上限 140、产兵 `1.85/s`）初始带 **3 层黑曜护盾**（每层减伤 25%）；首次占领南北任一**符文削盾祭坛**立刻击碎 1 层护盾，同时占领双坛 1.2s 共鸣粉碎全部剩余护盾，亦可每造成 300 伤害强攻破盾；每 22s（首轮 16s，冰封期间暂停计时）向玩家驻军最多据点点名 `2.8s` 延迟熔岩陨石（可拉兵躲避或圣光壁垒完美格挡）；攻破魔堡后停止陨石并震慑残余敌点减半驻军。
10. **内置开发者跳关与测试面板（[src/game/devUI.ts](file:///d:/new%20game/src/game/devUI.ts)）**：
    - 右下角悬浮按钮 **`🛠 DEV`** 或快捷键 **`F9`** / **`Ctrl+Shift+D`** 开关；支持路线图全节点自由点击、一键切幕/直达黑曜暴君、任意地图+任意精英词条自定义测试战、战斗内一键胜负/零 CD/+30 兵/触发陨石或削盾、以及金币/红心/Lv.3 法术/槽位 2 法术切换/26 圣物增删（待正式发布前可按需隐藏）。
11. **Phase 3A 四大王国派系与专属招牌技（[src/game/factions.ts](file:///d:/new%20game/src/game/factions.ts)）**：
    - 人类圣殿（升级 -20% / 防御 +15% / 圣光壁垒）、精灵林地（移速 +22% / 箭塔射程&攻速 +20% / 星陨箭雨）、兽人部落（半路拦截战力 +25% / 占点 +4 狂战士 / 血怒战吼）、亡灵军团（移速 -12% / 每阵亡 3 兵就地复生 1 骷髅 / 亡者复苏）；
    - **非 Boss 关敌方种族随机规则**：除三幕 Boss 关保留各自 Boss 专属军团外，所有普通战、精英战与自定义测试战的敌方阵营均从“除玩家当前派系外的其余 3 族”中洗牌抽取（1v1v1 抽取 2 个互不相同且异于玩家的种族），建筑（Lv.1~3）、兵种精灵、兵种基础模板、阵营色、顶栏圆点与路线图预告全同步；兼容老版 `version: 2` 存档。
    - 标题页派系说明栏 `.faction-bar` / `.faction-badge` 已精修为柔和暖羊皮纸融合配色（胶囊圆角 + 左侧派系色细竖条）。
12. **Phase 3B 全三幕机制型 Boss（11 张地图骨架）**：
    - Act 1 12F `eternal_winter_keep`（霜语女王 · 永冬要塞：每 20s 预警 2s 暴风雪冻结主干道 6s，我军减速 55%，冰雪军团免疫，绕后近道与疾风可破冰）；
    - Act 2 12F `rift_throne`（虚空领主 · 裂隙王座：每 18s 虚空裂隙充能 3s 涌出 10 突袭兵，单占 1 座锚点减半，双锚点同占立刻关闭裂隙并反噬重创王座 -220 血 + 冻结 3.5s）；
    - Act 3 12F `obsidian_citadel`（黑曜暴君 · 熔岩魔堡：3 层黑曜护盾 + 双符文祭坛削盾 + 22s 暴君陨石）；
13. **Phase 3C 纯图鉴解锁、全难度皇冠与勋章墙（[src/game/meta.ts](file:///d:/new%20game/src/game/meta.ts)）**：
    - 独立持久化 `localStorage` key `mini_realm_wars_meta_v1`，严格零永久数值膨胀；
    - 包含 4 派系里程碑解锁、4×4 全难度皇冠认证（铜/银/金/紫晶）、8 枚原版致敬勋章、标题页 5 分页「📖 图鉴与勋章墙」弹窗与 DEV 面板一键解锁/重置开关。
14. **Phase 3D 全量美术与 VFX 资产落盘（[src/game/sprites.ts](file:///d:/new%20game/src/game/sprites.ts)、[src/game/vfx.ts](file:///d:/new%20game/src/game/vfx.ts)）**：
    - 已落盘三座 Boss 核心与全套主题地貌/景物/建筑/兵种（`boss_frost / boss_void / boss_obsidian`）、四大派系与中立营地/要塞 Lv.1~Lv.3 分级贴图、三类神殿祭坛独立贴图（`altar_attack / speed / production`）以及 `public/sprites/vfx/` 特效序列。
15. **第二、三幕复杂大地图体系与 Boss 地图扩容（总计 17 张精选地图，[src/game/maps.ts](file:///d:/new%20game/src/game/maps.ts)）**：
    - 底层支持 `MapBlueprint.width / height` 动态世界尺寸（默认 `1280×720`），采用**不滚屏 16:9 等比全图自适配**（优先保拉线/连划/补给线手感）；大图自动补偿数字牌/升级 `↑` 徽章字号与触控/道路吸附容差，同屏士兵软上限放宽至 `500`，离屏烘焙按 `3200px` 宽自适应显存保护；
    - **Act 2 扩容（`1520×855`）**：新增 `sunspire_labyrinth`（曜塔迷城 17点/38路）、`crimson_delta`（赤河三角洲 16点/33路）、`amber_crossroads`（琥珀九衢 1v1v1 18点/35路），并将 Act 2 Boss `rift_throne`（裂隙王座）扩容至 `1520×855`（16点/35路、4v4 均衡起手）；
    - **Act 3 史诗宏图（`1680×945`）**：新增 `ashen_citadel_web`（灰烬蛛网城 21点/52路）、`sundered_bastions`（裂域双城 22点/46路）、`crown_of_ashes`（余烬王冠 1v1v1 22点/45路），并将 Act 3 Boss `obsidian_citadel`（熔岩魔堡）扩容至 `1680×945`（19点/44路、四层防线 4v4 起手）；
    - 远征地图池重排（[src/game/expedition.ts](file:///d:/new%20game/src/game/expedition.ts)）：Act 2 以新大图为主力，Act 3 常规与精英 100% 采用新大型/史诗图；`🛠 DEV` 下拉列表同步标注节点数与画布尺寸。
16. **《微境王典》两层 3D 翻页大画幅图文图鉴（[src/game/codexUI.ts](file:///d:/new%20game/src/game/codexUI.ts)、[src/game/codexData.ts](file:///d:/new%20game/src/game/codexData.ts)）**：
    - 精装皮质烫金古书外观、7 枚彩色织布章节书签（`👑 派系` / `⚔ 兵种` / `🏰 据点词条` / `✨ 秘法` / `🏺 圣物` / `🔥 魔王` / `🏅 勋章`）、书脊阴影、动态纸叠厚度、书角折耳、双面 3D 翻页动画（`perspective: 2200px`）、键盘 `← / → / Backspace / Esc`、触屏左右滑动与 Web Audio 合成翻页声 `sound.playPageFlip()`；
    - **两层大画幅结构**：第一层为 8 个纯大头像画廊目录跨页（仅展示 `112~185px` 大头像 + 名称 + 角标）；点击任意头像 3D 翻页进入第二层 **「左页巨幅艺术插画/生态画框 + 右页大号字体详尽百科」**（含全部 70 条精确动态数值表/对比条、奇幻背景志与战术/搭配攻略），详情页内可直接左右连续翻阅同章条目或一键翻回头像目录。

---

## 3. 代码文件结构

| 文件 | 职责 |
| :--- | :--- |
| [docs/GDD.md](file:///d:/new%20game/docs/GDD.md) | 完整游戏策划与系统设计文档 |
| [index.html](file:///d:/new%20game/index.html) / [src/style.css](file:///d:/new%20game/src/style.css) | 跨端自适应战斗 HUD、祭坛光环/精英词条/Boss 状态条、开发者面板、远征界面与《微境王典》两层 3D 古书图鉴样式 |
| [src/main.ts](file:///d:/new%20game/src/main.ts) | 视图状态机（`title → run → battle`）、60Hz 主循环、原地更新技能栏（`pointerdown` 即时响应）、Boss 状态栏与开发者面板绑定 |
| [src/game/factions.ts](file:///d:/new%20game/src/game/factions.ts) | 四大王国派系定义、被动参数、兵种属性、动态敌我防撞色与皇冠元数据 |
| [src/game/meta.ts](file:///d:/new%20game/src/game/meta.ts) | 纯图鉴解锁局外存档（`mini_realm_wars_meta_v1`）、派系解锁判定、4×4 皇冠认证与 8 枚经典勋章 |
| [src/game/codexData.ts](file:///d:/new%20game/src/game/codexData.ts) / [src/game/codexUI.ts](file:///d:/new%20game/src/game/codexUI.ts) | 《微境王典》全 70 条目背景志/战术数据与两层 3D 翻页大画幅图文图鉴书控制器（7 章节含独立兵种图谱，101 张贴图零缺失） |
| [src/game/spells.ts](file:///d:/new%20game/src/game/spells.ts) | 4 派系招牌技 + 8 通用法术（共 12 法术）完整定义、`Lv.1→Lv.3` 参数与交互模式 |
| [src/game/affixes.ts](file:///d:/new%20game/src/game/affixes.ts) | 4 大精英词条定义、随机抽取规则与战前/战斗公示元数据 |
| [src/game/devUI.ts](file:///d:/new%20game/src/game/devUI.ts) | 开发者跳关与测试面板（`🛠 DEV` / `F9`，自由跳关、自定义词条测试战、战斗调试与构筑修改） |
| [src/game/relics.ts](file:///d:/new%20game/src/game/relics.ts) | 26 件三档稀有度圣物定义、徽章渲染器与 `RelicRuntime` 战斗聚合器 |
| [src/game/mapVariants.ts](file:///d:/new%20game/src/game/mapVariants.ts) | 确定性地图微变异转换器（按动态 `worldWidth` 水平镜像、随幕换肤、成对对称中立点置换、中立驻军缩放，保护 Boss 节点） |
| [src/game/maps.ts](file:///d:/new%20game/src/game/maps.ts) | **17 张精选曲道地图**（Act 1 `1280×720` 6 张 + 永冬要塞；Act 2 `1520×855` 3 新大图 + 扩容裂隙王座；Act 3 `1680×945` 3 史诗大图 + 扩容熔岩魔堡等）与自适应面积森林箱庭装饰生成 |
| [src/game/runTypes.ts](file:///d:/new%20game/src/game/runTypes.ts) | `version: 2` 远征数据结构（3 幕、`equippedSpells`、`starterSpellChoices`、`relics`、`elitesCleared`/`bossesCleared`、`EnemyBoostConfig`） |
| [src/game/runData.ts](file:///d:/new%20game/src/game/runData.ts) | 3 幕元数据、`computeEnemyBoost` 透明强化公式、商店/营地价格与 6 个奇遇事件库 |
| [src/game/expedition.ts](file:///d:/new%20game/src/game/expedition.ts) | 3 幕 × 12 层无交叉 DAG 生成器（二三幕已接入新大图池）、启程三选一、三档圣物掉落、Boss 随机魔王密藏、跨幕满心与 `v2` 存档读写 |
| [src/game/runUI.ts](file:///d:/new%20game/src/game/runUI.ts) | 标题页（挂载 `codexUI`）、启程三选一、三幕路线图、圣物详情条、战后/Boss 三选一、真实圣物商店、营地、事件与三幕总结算渲染 |
| [src/game/engine.ts](file:///d:/new%20game/src/game/engine.ts) | 确定性战斗模拟：支持动态 `worldWidth/worldHeight`、26 件圣物钩子、12 个主动法术、500 兵软上限、敌军阶梯强化与 `法术回响` 豁免逻辑 |
| [src/game/input.ts](file:///d:/new%20game/src/game/input.ts) | 跨端统一输入：按动态画布等比自适配（不滚屏）、大图触控与道路吸附容差补偿、50% 派兵、连划合围、0.45s 补给线与虚空传送双手势 |
| [src/game/renderer.ts](file:///d:/new%20game/src/game/renderer.ts) | Canvas 2D 渲染（按动态尺寸与 `3200px` 显存上限离屏烘焙变体地图、大图数字牌/升级徽章清晰度补偿、全主题贴图与法术预览） |
| [src/game/sprites.ts](file:///d:/new%20game/src/game/sprites.ts) / [src/game/vfx.ts](file:///d:/new%20game/src/game/vfx.ts) | 建筑/兵种/地貌/景物精灵加载管理及动态画布适配的 VFX 渲染模块 |
| [src/game/ai.ts](file:///d:/new%20game/src/game/ai.ts) | 四档纯操作 AI 指挥官（难度间零数值差 + 拟人反应延迟） |
| [src/game/audio.ts](file:///d:/new%20game/src/game/audio.ts) | Web Audio API 程序化合成音效（覆盖全部 12 法术与图鉴羊皮纸翻页声 `playPageFlip`） |

---

## 4. 下一步规划方向（游戏细节编排与设计优化打磨）

1. **当前交接任务 — 游戏细节编排与体验精修**：
   - 新对话接手后，专注响应用户的游戏细节编排修改需求（包括关卡节奏、地图路网与出生点编排、派系/圣物/法术手感与数值平衡、Boss 演出与提示可读性、UI 排版交互细节、音频/VFX 反馈打磨等）；
   - 待用户验收满意后，统一整理并封板提交 Phase 3（同时确认是否保留或隐藏开发者面板 `🛠 DEV`）。

---

## 5. 开发日志

### 2026-12-27
- `3593ca3`：完成 Phase 3 全量内容、17 张地图、两层 3D《微境王典》、Kingdom Rush 风格三阶段入口、3 个独立存档槽与城堡双开门过场。
- `71ebe70`：资源 URL 与 Vite `base: './'` 适配 GitHub Pages 子路径部署。
- `318dc47`：加入手机竖持自动顺时针横屏、Canvas/指针/路线图/图鉴触控坐标重映射与紧凑横屏 HUD。
- `3192367`：修复手机紧凑横屏下启程法术三选一裁切，并放大有效作战区视野。
- `cd32cd7`：手机端《微境王典》适配——修复紧凑横屏下顶栏、书签与底栏挤占全部正文高度的问题；改为近全屏双页书本布局、单行可横滑章节书签、正文独立滚动、头像与详情页紧凑排版，并恢复半页宽度 3D 翻页动画与旋转平板适配。
- `4a50d71`（`gh-pages`）：以 `cd32cd7` 的干净 `dist/` 构建产物更新 GitHub Pages，线上试玩地址已切换至包含手机图鉴修复的版本。
- 发布核验：`npm.cmd run build` 通过；已在 390×844 自动旋转竖屏、844×390 原生横屏、360×640、320×568 与 600×960 旋转平板尺寸下核对全部 7 章目录及详情页。
- `9219620`：首屏性能优化——移除启动时对 217 张、15.55 MB 贴图的全局并发预加载；标题页改为 4 张图片/约 480 KB 并立即启动渲染循环；战斗仅加载当前地图、阵营、Boss 与已装备法术所需 WebP 贴图，城门关闭等待预热时显示“正在展开战场…”；234 张贴图由 PNG/JPG 转为 WebP，总大小 18.55 MB → 4.78 MB。已校验 17 张地图与图鉴资源均无缺失。
- `66803c3`（`gh-pages`）：以 `9219620` 的干净 `dist/` 构建产物更新 GitHub Pages，线上试玩地址已切换至包含首屏分级加载与 WebP 资源优化的版本。
