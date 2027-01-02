# Audio SFX Attribution (CC0 1.0 Universal)

所有最终打包进 `packages/assets/audio/sfx/` 的 `.mp3` 打击音效均来自免登录、可商用的 **CC0 1.0 Universal (Public Domain)** 开源音效包，并由本地 `ffmpeg` 统一裁切前导/尾部静音、降调加重低频、动态压实、峰值标准化，压制为单声道 44.1kHz 96kbps MP3（兼容 PC / iOS Safari / Android Chrome）。

| 文件名 | 大小 | 时长 | 来源与授权 |
| :--- | ---: | ---: | :--- |
| `clash_1.mp3` | 2.45 KB | 0.21s | OpenGameArt [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) (`blade_01.ogg`, rubberduck) — CC0 1.0 |
| `clash_2.mp3` | 2.75 KB | 0.24s | OpenGameArt [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) (`blade_02.ogg`, rubberduck) — CC0 1.0 |
| `clash_3.mp3` | 4.29 KB | 0.37s | OpenGameArt [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) (`metal_02.ogg`, rubberduck) — CC0 1.0 |
| `charge_crit.mp3` | 5.82 KB | 0.50s | 混音：`bfh1_metal_hit_04.ogg` + `metal-ringing.wav` + `slam_03.ogg` — CC0 1.0 |
| `heavy_slash_1.mp3` | 2.75 KB | 0.24s | Kenney [50 RPG Sound Effects](https://opengameart.org/content/50-rpg-sound-effects) (`chop.ogg`, Kenney) — CC0 1.0 |
| `heavy_slash_2.mp3` | 3.67 KB | 0.31s | OpenGameArt [75 CC0 breaking/falling/hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) (`bfh1_metal_hit_02.ogg`, rubberduck) — CC0 1.0 |
| `siege_hit_1.mp3` | 3.37 KB | 0.29s | OpenGameArt [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) (`sfx100v2_wood_hit_01.ogg`, 降调厚重化, rubberduck) — CC0 1.0 |
| `siege_hit_2.mp3` | 6.12 KB | 0.52s | OpenGameArt [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) (`slam_03.ogg`, 降调厚重化, rubberduck) — CC0 1.0 |
| `arrow_shoot.mp3` | 2.45 KB | 0.21s | OpenGameArt [Battle Sound Effects](https://opengameart.org/content/battle-sound-effects) (`Bow.wav`, artisticdude) — CC0 1.0 |
| `arrow_hit_1.mp3` | 1.22 KB | 0.10s | OpenGameArt [75 CC0 breaking/falling/hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) (`bfh1_wood_hit_01.ogg`, rubberduck) — CC0 1.0 |
| `arrow_hit_2.mp3` | 3.06 KB | 0.26s | OpenGameArt [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) (`hit_03.ogg`, rubberduck) — CC0 1.0 |
| `thunder_zap.mp3` | 15.00 KB | 1.28s | OpenGameArt [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) (`sfx100v2_thunder_01.ogg`, 0.92s–2.15s, rubberduck) — CC0 1.0 |
| `meteor_boom.mp3` | 13.47 KB | 1.15s | 混音：`explosion.ogg` + `spell_fire_03.ogg` + `slam_02.ogg` — CC0 1.0 |
| `frost_shatter.mp3` | 7.35 KB | 0.63s | 混音：`bfh1_glass_breaking_02.ogg` + `glass_01.ogg` + `slam_03.ogg` — CC0 1.0 |
| `shield_shatter.mp3` | 10.41 KB | 0.89s | 混音：`bfh1_glass_breaking_01.ogg` + `bfh1_rock_breaking_02.ogg` + `slam_02.ogg` — CC0 1.0 |
| `siege_ram.mp3` | 10.10 KB | 0.86s | 混音：`slam_02.ogg`（降调重低频）+ `bfh1_hit_07.ogg` — CC0 1.0 |
| `capture_chime.mp3` | 4.59 KB | 0.39s | OpenGameArt [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) (`bell_02.ogg`, rubberduck) — CC0 1.0 |
| `upgrade_forge.mp3` | 5.51 KB | 0.47s | OpenGameArt [RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack) (`metal-ringing.wav`, artisticdude) — CC0 1.0 |
| `gate_slam.mp3` | 10.41 KB | 0.89s | 混音：Kenney `doorClose_4.ogg` + `door_close_03.ogg`（+18ms 双门对撞）+ `slam_02.ogg`（0.66x 超重低频）+ `sfx100v2_wood_hit_01.ogg` — CC0 1.0 |
| `gate_open.mp3` | 8.57 KB | 0.73s | Kenney [50 RPG Sound Effects](https://opengameart.org/content/50-rpg-sound-effects) (`doorOpen_1.ogg`, 降调厚重化, Kenney) — CC0 1.0 |

- 合计：**20 个 SFX 文件，126,329 字节（123.37 KB）**
- 原始压缩包归档于本地 gitignored 目录 `assets/audio_raw/`。

---

# Background Music (BGM) Provenance

以下 2 首西幻史诗管弦 BGM 存放于 `packages/assets/audio/bgm/`，由用户已授权的 **Google Flow Music（Lyria 4，经 `gflow audio generate`）** 生成，并经本地 Node PCM 采样级无缝循环拼接与 `ffmpeg` 两遍响度标准化（44.1kHz 立体声 Joint-Stereo 112kbps MP3，留出战斗 SFX 频段与动态余量）。

| 文件名 | 大小 | 循环时长 | 响度 / 真峰值 | 适用场景与作曲参数 | 来源与条款 |
| :--- | ---: | ---: | :---: | :--- | :--- |
| `bgm_title_map.mp3` | 1,578.6 KB | 115.40s | `-16.9 LUFS` / `-4.05 dBTP` | 标题页、存档/派系页、三幕远征路线图、营地/商店/奇遇/图鉴共用（`96 BPM` · `6/8` · `D Dorian` · 尾韵回绕无缝循环） | Google Flow Music (`flow-music`, Google Terms of Service & Generative AI Prohibited Use Policy) |
| `bgm_battle.mp3` | 1,594.7 KB | 116.56s | `-15.9 LUFS` / `-0.67 dBTP` | 实时战斗主旋律（`136 BPM` · `4/4` `3+3+2` · `D Minor / Dorian` · 拍点锁定无缝循环，高通 42Hz + 2.9kHz 轻让 SFX 窗口） | Google Flow Music (`flow-music`, Google Terms of Service & Generative AI Prohibited Use Policy) |
