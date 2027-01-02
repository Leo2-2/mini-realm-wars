# 《微境征途 / Mini Realm Wars》项目交接文档（Handoff）

> 本文件用于将当前开发进度无损交接给新对话。新对话接手后，请先阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，即可立即无缝续接开发。

---

## 1. 项目定位与当前状态

- **项目名称**：《微境征途》（暂定名 / Mini Realm Wars）
- **工作区路径**：`d:\new game`
- **技术栈**：`Vite 6 + TypeScript 5.7 + HTML5 Canvas 2D + Web Audio API`（`npm workspaces` 架构：共享核心 `@mini-realm-wars/core` + 独立 PC 端 `apps/pc` 与独立手机端 `apps/mobile`）
- **当前阶段**：**Phase 3 全量内容已完成并完成代码审计修复、PC / 手机双端独立拆分、真实音频/BGM 升级、战败重开体验升级与全量 UI 文案精简，现处于「双端细节精修与待封板发布」阶段；线上试玩地址：https://leo2-2.github.io/mini-realm-wars/ （注：当前 Git `HEAD` 仍停留在 `113e6fb`，`2026-12-29` 以来的双端 Monorepo 拆包、289 张 WebP 贴图、22 个 MP3 音频/BGM、`#14 极速重开 + #13 差一点进度条` 以及全量文案精简均已落盘当前工作区并通过 `npm.cmd run build` 与 `54/54` 自动化测试，尚未 `git commit` 与推送，线上 `gh-pages` 仍为 `66803c3`，待用户确认后再统一提交与发布）。新对话接手后请先完整阅读本文档与 [GDD.md](file:///d:/new%20game/docs/GDD.md)，并以当前工作区代码、Git 状态与下方开发日志为准。**
- **发布与仓库信息**：
  - GitHub 仓库：`https://github.com/Leo2-2/mini-realm-wars`；主分支 `main`，线上静态分支 `gh-pages`（纯 `dist/` 构建产物）。
  - 线上试玩：PC 主入口 `https://leo2-2.github.io/mini-realm-wars/`，手机端 `https://leo2-2.github.io/mini-realm-wars/mobile/`；本地开发：PC `http://localhost:5175/`（`npm.cmd run dev:pc`）、手机端 `http://localhost:5176/`（`npm.cmd run dev:mobile`，支持局域网 IP 访问）。
  - 发布前必须执行 `npm.cmd run build`（自动校验双端 TypeScript、同步 WebP 资源并组装 `./dist/` 与 `./dist/mobile/`）；严禁提交本地 `src/game/devUI.ts`、生图原图 `assets/` 与 `.github/workflows/deploy.yml`。
- **注意（Windows 环境与本地端口）**：
  - PowerShell 执行策略禁止直接运行 `npm.ps1`，所有 npm/npx 命令请使用 **`npm.cmd` / `npx.cmd`**（例如 `npm.cmd run build`、`npm.cmd run dev:pc`、`npm.cmd run dev:mobile`）；
  - [apps/pc/vite.config.ts](file:///d:/new%20game/apps/pc/vite.config.ts) 固定为端口 **`5175`**（`strictPort: true`），[apps/mobile/vite.config.ts](file:///d:/new%20game/apps/mobile/vite.config.ts) 固定为端口 **`5176`**（`strictPort: true`），避免与本机其他项目的 `5173` 端口冲突；共享资源由 `scripts/sync-assets.mjs` 从 `packages/assets/sprites/` 自动增量同步到双端 `public/sprites/`。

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
   - 全部实装于 [packages/core/src/relics.ts](file:///d:/new%20game/packages/core/src/relics.ts) 并接入 `GameEngine` 钩子与精致 SVG 矢量流光徽章（普通银蓝 / 稀有紫晶 / 传说赤金），哥布林商队实装真实普通+稀有圣物货架与重随，猩红血契可献祭 1 心换稀有/传说圣物；
   - 远征顶栏圣物详情采用**原地局部更新 + 无缝贴合下拉层**，点击外部任意区域自动收起，零滚动偏移；战斗内左上角圣物条点击以 Toast 展示详情。
8. **9 张精选地图骨架（8 张常规 + 1 张 Boss 机制图）+ 确定性三幕微变异**：
   - 原有 3 张（`emerald_valley`、`twin_bridges`、`three_crowns`）+ 新增 5 张（`windmill_cross`、`spire_cloister`、`iron_bastion`、`frostmoon_isles`、`triad_citadel`）+ Phase 2C 第三幕专属 Boss 机制图 `obsidian_citadel`（熔岩魔堡）；
   - [packages/core/src/mapVariants.ts](file:///d:/new%20game/packages/core/src/mapVariants.ts) 为每场战斗固化确定性变体（随机水平镜像 + 按幕换肤 `meadow/autumn/highland` + 成对对称中立点轮换 + 中立驻军随幕 `×1.0 / ×1.15 / ×1.30` 缩放），`GameRenderer` 按 `mapCacheKey` 离屏重烘焙。
9. **Phase 2C 四大精英词条与机制型终局 Boss「黑曜暴君 · 熔岩魔堡」**：
   - **精英词条**（[packages/core/src/affixes.ts](file:///d:/new%20game/packages/core/src/affixes.ts)）：`iron_march`（铁甲行军 · 敌兵道路近战减伤 20%）、`swift_march`（疾行军 · 敌军移速 +20%）、`shadow_mage`（暗影法师 · 每 25s 预警 1.4s 暗影箭雨 28 伤）、`fortified_wilds`（坚壁清野 · 中立驻军 +35%）；Act 1 精英带 1 条、Act 2/3 带 2 条，路线图节点战前预告 + 战斗顶栏可点击徽章公示；
   - **黑曜暴君 · 熔岩魔堡**（Act 3 12F 专属图 `obsidian_citadel`）：4 级核心魔堡（上限 140、产兵 `1.85/s`）初始带 **3 层黑曜护盾**（每层减伤 25%）；首次占领南北任一**符文削盾祭坛**立刻击碎 1 层护盾，同时占领双坛 1.2s 共鸣粉碎全部剩余护盾，亦可每造成 300 伤害强攻破盾；每 22s（首轮 16s，冰封期间暂停计时）向玩家驻军最多据点点名 `2.8s` 延迟熔岩陨石（可拉兵躲避或圣光壁垒完美格挡）；攻破魔堡后停止陨石并震慑残余敌点减半驻军。
10. **内置开发者跳关与测试面板（[src/game/devUI.ts](file:///d:/new%20game/src/game/devUI.ts)）**：
    - 右下角悬浮按钮 **`🛠 DEV`** 或快捷键 **`F9`** / **`Ctrl+Shift+D`** 开关；支持路线图全节点自由点击、一键切幕/直达黑曜暴君、任意地图+任意精英词条自定义测试战、战斗内一键胜负/零 CD/+30 兵/触发陨石或削盾、以及金币/红心/Lv.3 法术/槽位 2 法术切换/26 圣物增删（待正式发布前可按需隐藏）。
11. **Phase 3A 四大王国派系与专属招牌技（[packages/core/src/factions.ts](file:///d:/new%20game/packages/core/src/factions.ts)）**：
    - 人类圣殿（升级 -20% / 防御 +15% / 圣光壁垒）、精灵林地（移速 +22% / 箭塔射程&攻速 +20% / 星陨箭雨）、兽人部落（半路拦截战力 +25% / 占点 +4 狂战士 / 血怒战吼）、亡灵军团（移速 -12% / 每阵亡 3 兵就地复生 1 骷髅 / 亡者复苏）；
    - **非 Boss 关敌方种族随机规则**：除三幕 Boss 关保留各自 Boss 专属军团外，所有普通战、精英战与自定义测试战的敌方阵营均从“除玩家当前派系外的其余 3 族”中洗牌抽取（1v1v1 抽取 2 个互不相同且异于玩家的种族），建筑（Lv.1~3）、兵种精灵、兵种基础模板、阵营色、顶栏圆点与路线图预告全同步；兼容老版 `version: 2` 存档。
    - 标题页派系说明栏 `.faction-bar` / `.faction-badge` 已精修为柔和暖羊皮纸融合配色（胶囊圆角 + 左侧派系色细竖条）。
12. **Phase 3B 全三幕机制型 Boss（11 张地图骨架）**：
    - Act 1 12F `eternal_winter_keep`（霜语女王 · 永冬要塞：每 20s 预警 2s 暴风雪冻结主干道 6s，我军减速 55%，冰雪军团免疫，绕后近道与疾风可破冰）；
    - Act 2 12F `rift_throne`（虚空领主 · 裂隙王座：每 18s 虚空裂隙充能 3s 涌出 10 突袭兵，单占 1 座锚点减半，双锚点同占立刻关闭裂隙并反噬重创王座 -220 血 + 冻结 3.5s）；
    - Act 3 12F `obsidian_citadel`（黑曜暴君 · 熔岩魔堡：3 层黑曜护盾 + 双符文祭坛削盾 + 22s 暴君陨石）；
13. **Phase 3C 纯图鉴解锁、全难度皇冠与勋章墙（[packages/core/src/meta.ts](file:///d:/new%20game/packages/core/src/meta.ts)）**：
    - 独立持久化 `localStorage` key `mini_realm_wars_meta_v1`，严格零永久数值膨胀；
    - 包含 4 派系里程碑解锁、4×4 全难度皇冠认证（铜/银/金/紫晶）、8 枚原版致敬勋章、标题页 5 分页「📖 图鉴与勋章墙」弹窗与 DEV 面板一键解锁/重置开关。
14. **Phase 3D 全量美术与 VFX 资产落盘（[packages/core/src/sprites.ts](file:///d:/new%20game/packages/core/src/sprites.ts)、[packages/core/src/vfx.ts](file:///d:/new%20game/packages/core/src/vfx.ts)）**：
    - 已落盘三座 Boss 核心与全套主题地貌/景物/建筑/兵种（`boss_frost / boss_void / boss_obsidian`）、四大派系与中立营地/要塞 Lv.1~Lv.3 分级贴图、三类神殿祭坛独立贴图（`altar_attack / speed / production`）以及 `packages/assets/sprites/vfx/` 特效序列。
15. **第二、三幕复杂大地图体系与 Boss 地图扩容（总计 17 张精选地图，[packages/core/src/maps.ts](file:///d:/new%20game/packages/core/src/maps.ts)）**：
    - 底层支持 `MapBlueprint.width / height` 动态世界尺寸（默认 `1280×720`），采用**不滚屏 16:9 等比全图自适配**（优先保拉线/连划/补给线手感）；大图自动补偿数字牌/升级 `↑` 徽章字号与触控/道路吸附容差，同屏士兵软上限放宽至 `500`，离屏烘焙按 `3200px` 宽自适应显存保护；
    - **Act 2 扩容（`1520×855`）**：新增 `sunspire_labyrinth`（曜塔迷城 17点/38路）、`crimson_delta`（赤河三角洲 16点/33路）、`amber_crossroads`（琥珀九衢 1v1v1 18点/35路），并将 Act 2 Boss `rift_throne`（裂隙王座）扩容至 `1520×855`（16点/35路、4v4 均衡起手）；
    - **Act 3 史诗宏图（`1680×945`）**：新增 `ashen_citadel_web`（灰烬蛛网城 21点/52路）、`sundered_bastions`（裂域双城 22点/46路）、`crown_of_ashes`（余烬王冠 1v1v1 22点/45路），并将 Act 3 Boss `obsidian_citadel`（熔岩魔堡）扩容至 `1680×945`（19点/44路、四层防线 4v4 起手）；
    - 远征地图池重排（[packages/core/src/expedition.ts](file:///d:/new%20game/packages/core/src/expedition.ts)）：Act 2 以新大图为主力，Act 3 常规与精英 100% 采用新大型/史诗图；`🛠 DEV` 下拉列表同步标注节点数与画布尺寸。
16. **《微境王典》两层 3D 翻页大画幅图文图鉴（[packages/core/src/codexUI.ts](file:///d:/new%20game/packages/core/src/codexUI.ts)、[packages/core/src/codexData.ts](file:///d:/new%20game/packages/core/src/codexData.ts)）**：
    - 精装皮质烫金古书外观、7 枚彩色织布章节书签（`👑 派系` / `⚔ 兵种` / `🏰 据点词条` / `✨ 秘法` / `🏺 圣物` / `🔥 魔王` / `🏅 勋章`）、书脊阴影、动态纸叠厚度、书角折耳、双面 3D 翻页动画（`perspective: 2200px`）、键盘 `← / → / Backspace / Esc`、触屏左右滑动与 Web Audio 合成翻页声 `sound.playPageFlip()`；
    - **两层大画幅结构**：第一层为 8 个纯大头像画廊目录跨页（仅展示 `112~185px` 大头像 + 名称 + 角标）；点击任意头像 3D 翻页进入第二层 **「左页巨幅艺术插画/生态画框 + 右页大号字体详尽百科」**（含全部 70 条精确动态数值表/对比条、奇幻背景志与战术/搭配攻略），详情页内可直接左右连续翻阅同章条目或一键翻回头像目录。

---

## 3. 代码文件结构（Monorepo 双端拆分架构）

| 文件 / 目录 | 职责 |
| :--- | :--- |
| [docs/GDD.md](file:///d:/new%20game/docs/GDD.md) | 完整游戏策划与系统设计文档 |
| [package.json](file:///d:/new%20game/package.json) / [tsconfig.base.json](file:///d:/new%20game/tsconfig.base.json) | `npm workspaces` 根配置：编排 `sync:assets`、`dev:pc`、`dev:mobile`、`typecheck:all`、`build:pc`、`build:mobile`、`build:all`、`build`、`test:all` |
| [scripts/sync-assets.mjs](file:///d:/new%20game/scripts/sync-assets.mjs) / [scripts/build-all.mjs](file:///d:/new%20game/scripts/build-all.mjs) / [scripts/run-tests.mjs](file:///d:/new%20game/scripts/run-tests.mjs) | 唯一源 `packages/assets/sprites/`（`289` 张 WebP）与 `packages/assets/audio/`（`20` 个 CC0 SFX MP3 + `2` 首西幻史诗 BGM MP3）增量镜像同步至双端 `public/{sprites,audio}/`，组装 `./dist/`（PC）与 `./dist/mobile/`（Mobile），并执行全量自动化测试（`54/54`） |
| [tests/](file:///d:/new%20game/tests/) | 自动化回归测试套件（核心规则与引擎边界、资源一致性、移动端视口与受保护文件守卫、双端构建产物零 `devUI` 残留校验） |
| [apps/pc/](file:///d:/new%20game/apps/pc/package.json) | 独立 PC 桌面端应用（端口 `5175`）：`index.html`、`src/main.ts`、`src/style.css`（PC 窄窗图鉴规则）、`vite.config.ts`、`public/manifest.webmanifest` |
| [apps/mobile/](file:///d:/new%20game/apps/mobile/package.json) | 独立手机端应用（端口 `5176`）：`index.html`、`src/main.ts`、`src/viewport.ts`（自动竖屏顺时针横屏、原生全屏锁定、旋转触控滚动桥接、紧凑手机/旋转平板分级）、`src/style.css`（右侧拇指技能栏、刘海安全区、图鉴表格换行与防遮挡）、`vite.config.ts`、`public/manifest.webmanifest` |
| [packages/core/src/contracts.ts](file:///d:/new%20game/packages/core/src/contracts.ts) / [packages/core/src/app.ts](file:///d:/new%20game/packages/core/src/app.ts) | 双端平台契约（`ViewportProfile`、`RunUIPlatformAdapter`、`GameAppPlatformConfig`）与共享运行时 `createGameApp`（含 `BattlePreloadGuard` 防旧局偷跑与异步竞态隔离） |
| [packages/core/src/styles/shared.css](file:///d:/new%20game/packages/core/src/styles/shared.css) / [dev.css](file:///d:/new%20game/packages/core/src/styles/dev.css) | 共享基础视觉与战斗/远征/图鉴样式（CSS 变量驱动 `BASE_URL` 背景图，零硬编码根路径）；`dev.css` 仅在 `import.meta.env.DEV` 下加载 |
| [packages/core/src/gateTransition.ts](file:///d:/new%20game/packages/core/src/gateTransition.ts) | 双开城门过场控制器：`runToken` 世代防并发撕裂、Safari 安全空闲预热 `gate_left/right.webp` 与等待预热提示 |
| [packages/core/src/factions.ts](file:///d:/new%20game/packages/core/src/factions.ts) | 四大王国派系定义、被动参数、兵种属性、动态敌我防撞色与皇冠元数据 |
| [packages/core/src/meta.ts](file:///d:/new%20game/packages/core/src/meta.ts) | 纯图鉴解锁局外存档（`mini_realm_wars_meta_v1`）、派系解锁判定、4×4 皇冠认证与 8 枚经典勋章 |
| [packages/core/src/codexData.ts](file:///d:/new%20game/packages/core/src/codexData.ts) / [codexUI.ts](file:///d:/new%20game/packages/core/src/codexUI.ts) | 《微境王典》全 70 条目背景志/战术数据与两层 3D 翻页大画幅图文图鉴书控制器（含滑动翻页与正文滚动防冲突保护） |
| [packages/core/src/spells.ts](file:///d:/new%20game/packages/core/src/spells.ts) | 4 派系招牌技 + 8 通用法术（共 12 法术）完整定义、`Lv.1→Lv.3` 参数与交互模式 |
| [packages/core/src/affixes.ts](file:///d:/new%20game/packages/core/src/affixes.ts) | 4 大精英词条定义、随机抽取规则与战前/战斗公示元数据 |
| [src/game/devUI.ts](file:///d:/new%20game/src/game/devUI.ts) | **受保护本地文件**（gitignored）：开发者跳关与测试面板（`🛠 DEV` / `F9`，仅 dev server 通过 Vite 插件挂载，生产构建零残留） |
| [packages/core/src/relics.ts](file:///d:/new%20game/packages/core/src/relics.ts) | 26 件三档稀有度圣物定义、徽章渲染器与 `RelicRuntime` 战斗聚合器 |
| [packages/core/src/mapVariants.ts](file:///d:/new%20game/packages/core/src/mapVariants.ts) | 确定性地图微变异转换器（按动态 `worldWidth` 水平镜像、随幕换肤、成对对称中立点置换、中立驻军缩放，保护 Boss 节点） |
| [packages/core/src/maps.ts](file:///d:/new%20game/packages/core/src/maps.ts) | **17 张精选曲道地图**与自适应面积森林箱庭装饰生成 |
| [packages/core/src/runTypes.ts](file:///d:/new%20game/packages/core/src/runTypes.ts) / [runData.ts](file:///d:/new%20game/packages/core/src/runData.ts) | `version: 2` 远征数据结构、3 幕元数据、`computeEnemyBoost` 透明强化公式与 6 个奇遇事件库 |
| [packages/core/src/expedition.ts](file:///d:/new%20game/packages/core/src/expedition.ts) / [runUI.ts](file:///d:/new%20game/packages/core/src/runUI.ts) | 3 幕 × 12 层无交叉 DAG 生成器、启程三选一、圣物商店/营地/事件及路线图 UI |
| [packages/core/src/engine.ts](file:///d:/new%20game/packages/core/src/engine.ts) | 确定性战斗模拟：支持动态 `worldWidth/worldHeight`、26 件圣物钩子、12 个主动法术、500 兵软上限、敌军阶梯强化与 `法术回响` 豁免逻辑 |
| [packages/core/src/input.ts](file:///d:/new%20game/packages/core/src/input.ts) | 跨端统一输入：支持 `ViewportProfile` 紧凑裁切与触控容差、50% 派兵、连划合围、0.45s 补给线与虚空传送双手势 |
| [packages/core/src/renderer.ts](file:///d:/new%20game/packages/core/src/renderer.ts) | Canvas 2D 渲染（按动态尺寸与 `3200px` 显存上限离屏烘焙变体地图、`ViewportProfile` 缩放与清晰度补偿） |
| [packages/core/src/sprites.ts](file:///d:/new%20game/packages/core/src/sprites.ts) / [vfx.ts](file:///d:/new%20game/packages/core/src/vfx.ts) | 建筑/兵种/地貌/景物精灵与 VFX 渲染管理（修正 Act 2/3 `BOSS_SCENERY` 路径、只读缓存渲染查询与失败重试清理） |
| [packages/core/src/ai.ts](file:///d:/new%20game/packages/core/src/ai.ts) / [audio.ts](file:///d:/new%20game/packages/core/src/audio.ts) | 四档纯操作 AI 指挥官（难度间零数值差）与双总线音频引擎：SFX 总线（20 个 CC0 Foley MP3、±10% 变调轮询、StereoPanner、WaveShaper + Compressor 与低频重拳）与独立纯净 BGM 总线（2 首西幻史诗管弦无缝循环 MP3、场景交叉淡入淡出、暂停/胜负压低与切后台自动暂停） |

---

## 4. 下一步规划方向（游戏细节编排与设计优化打磨）

1. **当前交接任务 — 游戏细节编排与体验精修**：
   - 新对话接手后，专注响应用户的游戏细节编排修改需求（包括关卡节奏、地图路网与出生点编排、派系/圣物/法术手感与数值平衡、Boss 演出与提示可读性、UI 排版交互细节、音频/VFX 反馈打磨等）；
   - 待用户验收满意后，统一整理并封板提交 Phase 3（同时确认是否保留或隐藏开发者面板 `🛠 DEV`）。

---

## 5. 开发日志

### 2026-12-28
- `3593ca3`：完成 Phase 3 全量内容、17 张地图、两层 3D《微境王典》、Kingdom Rush 风格三阶段入口、3 个独立存档槽与城堡双开门过场。
- `71ebe70`：资源 URL 与 Vite `base: './'` 适配 GitHub Pages 子路径部署。
- `318dc47`：加入手机竖持自动顺时针横屏、Canvas/指针/路线图/图鉴触控坐标重映射与紧凑横屏 HUD。
- `3192367`：修复手机紧凑横屏下启程法术三选一裁切，并放大有效作战区视野。
- `cd32cd7`：手机端《微境王典》适配——修复紧凑横屏下顶栏、书签与底栏挤占全部正文高度的问题；改为近全屏双页书本布局、单行可横滑章节书签、正文独立滚动、头像与详情页紧凑排版，并恢复半页宽度 3D 翻页动画与旋转平板适配。
- `4a50d71`（`gh-pages`）：以 `cd32cd7` 的干净 `dist/` 构建产物更新 GitHub Pages，线上试玩地址已切换至包含手机图鉴修复的版本。
- `086ee5e`：补充 `HANDOFF.md` 开发日志与图鉴交付说明。
- `9219620`：首屏性能优化——移除启动时对全局贴图的并发预加载；标题页改为首屏按需加载并立即启动渲染循环；战斗仅加载当前地图、阵营、Boss 与已装备法术所需 WebP 贴图，城门关闭等待预热时显示“正在展开战场…”；234 张贴图转为 WebP（4.78 MB）。
- `113e6fb`：更新 `HANDOFF.md` 性能日志。

### 2026-12-29
- **审计修复与双端独立拆包**：
  - **资源唯一源去重**：移除历史遗留 `.png` / `.jpg` 冗余副本，以 `packages/assets/sprites/` 唯一 277 张唯一源 WebP 贴图 / `5.23 MB`（234 原贴图 + 5 额外 VFX + 38 UI 图标）经 `scripts/sync-assets.mjs` 同步至双端。
  - **核心运行时与交互修复**：新增 `BattlePreloadGuard`（禁止战斗预加载完成前推进 `engine.step`/`input.update`）、`GateTransitionController` `runToken` 并发隔离与 Safari 安全空闲门扉预热、`VfxRenderer.getVfxSprite()` 只读查询与失败清理重试、Act 2/3 `BOSS_SCENERY` 路径修正、CSS `BASE_URL` 变量化适配任意子路径部署，以及《微境王典》触控滑动与正文滚动隔离。
  - **PC / 手机双端独立拆分与专项适配**：拆分 `packages/core`（共享引擎/UI/样式）+ `apps/pc`（端口 `5175`）+ `apps/mobile`（端口 `5176`），支持 `npm.cmd run build` 一键构建并输出 `./dist/`（PC）与 `./dist/mobile/`（Mobile）；手机端补全刘海安全区、`touch-action`、无粘滞 `:active`、小屏 `320×568` 图鉴底栏防溢出、数值表换行与英雄阵营徽章防遮挡，并彻底分离旋转平板（`> 540px`）与紧凑手机（`≤ 540px`）样式；生产构建保证零 `devUI` JS/CSS 残留。
- **方案 B：真实 CC0 打击 Foley 音频 + WebAudio 混音引擎升级**：
  - **CC0 1.0 真实采样精修**：从 OpenGameArt / Kenney 免费可商用 CC0 音频包采集素材（原始包归档于 gitignored `assets/audio_raw/`），经本地 `ffmpeg` 裁切静音、降调厚重化、低频加固、动态压实及峰值标准化，产出 **20 个单声道 44.1kHz 96kbps MP3（总计 123.37 KB，兼容 iOS Safari）** 存放于 `packages/assets/audio/sfx/`，授权清单见 `packages/assets/audio/ATTRIBUTION.md`；`scripts/sync-assets.mjs` 已同步扩展镜像 `.mp3` 至双端 `public/audio/` 与 `dist/`（忽略 `.md`）。
  - **混合混音引擎（`packages/core/src/audio.ts`）**：`unlock()` 后按 `document.baseURI` 异步预加载并解码 `AudioBuffer`（失败或未就绪无缝回退合成音，SSR 零抛错）；播放链路含多变体 round-robin 轮询 + `±10%` 变调 + `StereoPannerNode`（钳制 `[-0.65, 0.65]`）+ `masterGain (1.45x)` + `WaveShaperNode (drive=1.75)` + `DynamicsCompressorNode (-6dB, 5:1)` + 同类短冷却节流 + 双层低频重拳（`playImpactPunch` + `playSubWeight`）。
  - **全场景打击触发补齐（`packages/core/src/engine.ts`）**：道路近战与攻城砸门彻底分离，补齐冲锋号角 2x 暴击、血怒重斩、箭矢命中（普通/雷霆/淬毒）、星陨箭雨落点、城墙守军反击、Boss 双坛/双锚点共鸣重击、攻城冲车震慑与全局战场 `panAt(x)` 立体声像。
  - **双扇厚木门猛合转场**：定制四层降调实木双门合拢采样 `gate_slam.mp3`（`0.39s` 撞击点对准 500ms 动画中缝合拢）与 `gate_open.mp3`，移除旧版电子合成锯齿/方波；全量 `npm.cmd run build`、`npm.cmd run test:all`（43/43）与 Node/SSR 音频冒烟测试均已通过。

### 2027-01-01
- **西幻史诗管弦 BGM 制作与双总线场景切歌接入**：
  - 通过用户授权的 Google Flow Music（Lyria 4 / `gflow audio generate`）按 `compose-game-music` 规范生成 2 首纯器乐西幻史诗管弦 BGM，并经本地 Node PCM 采样级无缝循环拼接与 `ffmpeg` 两遍响度标准化落盘至 `packages/assets/audio/bgm/`（44.1kHz 立体声 112kbps Joint-Stereo MP3）：
    - `bgm_title_map.mp3`（`1,578.6 KB` / `115.40s` / `-16.92 LUFS` / `96 BPM` `6/8` `D Dorian`）：标题页、存档/派系页与三幕远征路线图/营地/商店/奇遇/图鉴共用，切页连续不重头播放；
    - `bgm_battle.mp3`（`1,594.7 KB` / `116.56s` / `-15.90 LUFS` / `136 BPM` `4/4` `3+3+2` `D Minor/Dorian`）：实时战斗主旋律，开场第 1 秒即入战、拍点锁定无缝循环，高通 42Hz 并于 2.9kHz 轻让 SFX 频段窗口。
  - `packages/core/src/audio.ts` 新增独立纯净 BGM 混音总线（完全绕开 SFX 的 WaveShaper/Compressor），支持 `AudioBufferSourceNode` 采样级无缝循环、`title_map ↔ battle` 交叉淡入淡出、后台预热另一曲、暂停/胜负弹窗平滑压低音量（ducking）、`muted` 启停联动与 `visibilitychange` 切后台挂起；`packages/core/src/app.ts` 接入全视图切歌与首次交互自动解锁。
- **战败/重开体验升级（#14 Instant Retry + #13 So Close，零数值变动）**：
  - **#14 极速重开**：`packages/core/src/app.ts` 新增 `instantRestartCurrentBattle()` 与 `audio.ts` 的 `playInstantRetry()`，战败弹窗重打（`#btn-result-retry`）与暂停菜单投降重打（`#btn-pause-surrender`）均改为 `< 0.3s` 内存原地重置（跨场景跳转仍保留 `1.22s` 双开门过场）；PC 端战败弹窗支持 `R` / `Enter` 一键重开（带防重入与焦点保护）；`engine.reset()` 补全冷却计时器清零；折戟结算页新增主按钮「⚔ 同派系再来一局」（`#btn-summary-replay`，复用空出存档槽、同派系、同难度直达启程秘法三选一）。
  - **#13 差一点就赢了**：`engine.ts` 新增真实峰值追踪 `BattlePeakProgress`（绝不伪造，普通/精英记录峰值控场占比与敌方最低城/兵，Boss 记录护盾最低层数与核心最低残兵比例）；`app.ts` 新增 `StageRetryBestTracker`（仅记录本次连续重打该关最佳，过关/离关清空）并在战败弹窗重开按钮上方展示 `#result-so-close` 进度条；`meta.ts` 新增纯记录字段 `factionFurthestFloor`（0..36，零数值膨胀），折戟结算页顶部展示 36 层远征进度条与该派系历史最远记录/新纪录徽章。
  - 新增 `tests/so-close-instant-retry.test.ts`，双端（PC `1280×720` 与手机 `844×390` / `390×844` / `320×568`）无头 Edge 实机验收与全量测试全部通过。

### 2027-01-02
- **全量 UI 文案精简与旧存档实时文案水合**：
  - 全面移除战后三选一、哥布林商队、远征顶栏圣物详情条及《微境王典》中的圣物流派前缀/角标（如「道路绞肉 ·」「极速法术 ·」等）；
  - 清理 `relics.ts`、`spells.ts`、`expedition.ts`、`runData.ts`、`affixes.ts`、`constants.ts`、`meta.ts`、`engine.ts`、`app.ts`、`runUI.ts`、`codexUI.ts` 及双端 `index.html` 中所有括号补充说明与多余解释性文案（保留核心机制数值与精准提示）；
  - `runUI.ts` 的 `renderRewardView` / `renderShopView` / `renderEventView` 改为渲染时优先从最新配置表实时读取文案并剥离旧存档残余括号，确保浏览器 `localStorage` 旧存档刷新后立刻显示清爽版文案；`npm.cmd run typecheck:all`、`npm.cmd run build` 与 `npm.cmd run test:all`（`54/54`）全部通过。
