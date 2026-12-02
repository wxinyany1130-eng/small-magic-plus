---
kind: game
engine: three.js
license: MIT
---

# Small Magic Plus

第一人称巫师物理破坏沙盒与本地魔法对决网页游戏，基于 Blendi / Patch 开源 MIT 版本（`v2.2.1`）构建与全面扩展。所有新增角色造型、石像守卫、法术特效、昼夜雨幕天气与音效均 **100% 纯代码程序化生成**（无新增外部 3D 模型或贴图），在集成显卡笔记本上可达 **30–50+ FPS**。

First-person wizard physics destruction sandbox & local Best-of-3 wizard duel built on Blendi / Patch's MIT-licensed `v2.2.1` base. All new wizards, stone guardians, extra spells, day/dusk/night + rain weather, and audio cues are **100% procedurally generated in code** with zero external 3D models or textures.

---

## 快速开始 Quick Start

> 需要 Node.js 20+ 与支持 WebGL2 + WebGPU（物理引擎所需）的现代 Chromium / Edge 浏览器。

```sh
npm install
npm run dev      # 启动 Vite 本地开发服务器（打开即玩，默认进入自由沙盒）
# 或生产构建与预览：
npm run build    # 构建 dist/（含 THIRD-PARTY-NOTICES.md 与 MIT 署名）
npm run serve    # 在 http://127.0.0.1:5550/ 提供静态服务
```

URL 启动参数：
- 默认根路径 `/`：直接进入 **自由沙盒模式**（第一人称视角、12 种法术、4 座可破坏建筑共 2,265 个物理构件）。
- `?duel`：直接进入 **本地 1v1 三局两胜对决模式**（也可在封面按钮或 `P / Esc` 暂停菜单一键切换）。
- `?bot=easy|normal|hard`：预设对决 AI 难度（默认 `normal`）。
- `?sandbox` / `?first` / `?nosound` / `?nomusic`：强制沙盒 / 默认第一人称 / 静音 / 关背景音乐。

---

## 完整操作表 Complete Controls Table

### 1. 自由沙盒基础操作 Sandbox Movement & System

| 功能 Action | 键鼠 Keyboard & Mouse | 手柄 Controller | 说明 Description |
| --- | --- | --- | --- |
| 移动 Move | `W A S D` / 方向键 | Left Stick | 贴合草地地形行走；默认第一人称 |
| 视角 Look / Aim | 鼠标移动 (Pointer Lock) | Right Stick | 锁定视角；`Esc` 释放鼠标并暂停 |
| 跳跃 Jump | `Space` | South (A / ×) | 起跳并附带落地法杖轻震动画 |
| 冲刺 / 疾跑 Dash & Sprint | 点按 `Shift` 冲刺；按住疾跑 | East (B / ○) / L3 | 配合 `Space` 按住可腾空风跃 |
| 施放法术 Cast | 鼠标左键（点按 / 长按蓄力） | Right Trigger (RT/R2) | 投射型松手释放（满蓄有金光与提示音）；引导型持续施放 |
| 切换法术 Switch Spell | 数字键 `1`–`9` `0` `-` `=` / 滚轮 | LB / RB (L1 / R1) | 切换全部 12 种沙盒法术 |
| 场景一键复原 Reset | `R` | 长按 North (Y / △) | 瞬间恢复所有损毁建筑、焦土、冰霜、树木与法术状态 |
| 法术图鉴 Codex | `C` | 暂停菜单打开 | 查看 12 法术详表、熟练度等级与 `3+1` 组合技配方/线索 |
| 挑战试炼 Trials | `T` | 暂停菜单打开 | 进入 5 关限时试炼（含巡逻修缮的石像守卫） |
| 昼夜切换 Time | `N` | 设置菜单切换 | 循环切换：`白昼 Day` → `黄昏 Dusk` → `夜晚 Night` |
| 天气切换 Weather | `U` | 设置菜单切换 | 切换：`晴朗 Clear` ↔ `小雨 Rain`（附真实物理增益/衰减） |
| 视角切换 View | `V` | R3 | 第一人称法杖视角 ↔ 第三人称过肩巫师视角 |
| 跳过引导 Skip Tutorial | `F1` 或点击面板「跳过」 | — | 跳过 P0 四步 30 秒新手引导 |
| 暂停 / 静音 / 隐藏提示 | `P` / `Esc` · `M` · `H` | Start | 暂停菜单 / 全局静音 / 隐藏底部操作提示 |

---

### 2. 12 种沙盒法术一览 12 Sandbox Spells

| 键位 | 名称 Spell | 类型 | 机制与破坏特性 Mechanics & Physics |
| --- | --- | --- | --- |
| `1` | 火焰 Fire | 蓄力投射 | 引燃木构、草地与树木并蔓延，地面留焦痕；**+Wind** 吹飞火星引燃前方草地 |
| `2` | 冰霜 Frost | 持续喷流 | 冻结地面、水面与建筑砖石（摩擦降至滑行且脆弱）；配合爆炸/重击触发 **2.2× 脆裂击碎** |
| `3` | 风 Wind | 蓄力冲击 | 推飞轻木构与掀落高处塔顶石块；在雨天/火场中可助燃扩散 |
| `4` | 生长 Growth | 持续引导 | 净化焦土与消融冰霜，催生花草，施放时触发 **+12 MP/s 魔力回流**；**+Time** 触发隐藏彩蛋 |
| `5` | 爆炸 Explosion | 蓄力引导 | 召唤 6 层符文阵后落下核爆冲击波，炸毁建筑、掘出弹坑与泥块并触发顿帧 |
| `6` | 奇点 Singularity | 持续吸附 | 撕裂周边砖石、树木与草叶绕黑洞旋转，松手坍缩后猛烈向外甩飞 |
| `7` | 龙卷风 Tornado | 持续牵引 | 召唤移动风眼卷起碎片与树叶，天气转暗，**与火焰交汇形成火焰龙卷组合技** |
| `8` | 时间 Time | 定身/倒带 | 点按冻结万物（玩家可自由穿行），长按回溯倒带刚才的所有物理破坏与时间流逝 |
| `9` | 斩击 Cleave | 划线切割 | 点击定格时空，拖拽拉出光刃轨迹，松手沿截面一分为二精准剖开整栋建筑与山丘 |
| `0` | 聚拢重组 Gather | 蓄力引导 | 将散落砖石碎块强力吸回空中聚拢成团，松手/满蓄如陨石重砸冲击或击晕石像守卫 |
| `-` | 天降光柱 Zenith | 蓄力定点 | 蓄力后在目标区域召唤垂直通天光柱，瞬间净化/击碎并伴随天地暗沉冲击波 |
| `=` | 穿透钻洞弹 Hollow | 蓄力穿刺 | 射出高速钻孔光弹，无视外墙直接凿穿多层建筑内部承重结构并连续穿刺 |

---

### 3. 技能体系、组合技与挑战玩法 Progression, Combos & Trials

- **魔力与冷却（Skills）**：沙盒内拥有 100 MP 魔力条（基础回复 `14 MP/s`，生长施放期间额外 `+12 MP/s` 回流）、单法术独立冷却遮罩，以及设置菜单中的 **无限魔力（自由沙盒）开关**。
- **三级熟练度（Lv1 → Lv2 → Lv3）**：命中木/石构件累积经验（`3 次升 Lv2`，`8 次升 Lv3 MAX`），直接放大法术半径、威力、蓄力速度与粒子阶梯特效，并持久化于 `localStorage`。
- **3+1 元素组合技**：
  - `火焰龙卷`：龙卷风席卷燃烧区域或火球命中风眼，触发烈焰龙卷与二次爆燃。
  - `奇点爆裂`：奇点吸附期接爆炸（或爆炸接奇点），引发超大范围引力冲击。
  - `暴风雪`：风系吹拂大面积冻结区或冰霜接风，掀翻冰封脆化构件并散落冰晶。
  - `瞬息古林`（隐藏彩蛋）：施放生长的短窗口内立即催动时间，净化大范围焦土并原地拔起 3 株古树。
- **破坏度计量 & 5 关试炼（`T`）**：
  - 沙盒右上角实时统计全村破坏度（≥95% 自动释放烟花庆典）。
  - 五关独立试炼（塔顶借风 / 六十秒拆迁队 / 一线双落 / 残垣抢修战 / 终末崩塌），后两关包含 **代码生成的石像守卫**（巡逻、修缮残垣、靠近预警震退，可用聚拢/冰霜/爆炸/时间等击晕反制），支持三星评分持久化。
- **昼夜 & 雨天真实机制增益（`N` / `U`）**：
  - 小雨（`GPU Shader 220 条雨丝`）：火势蔓延降为 `0.5×`（烧旺后燃烧加快并弹湿草提示），冰霜半径 `1.2×`、冻结速率 `1.25×`。

---

### 4. 本地巫师 1v1 对决模式 Local Best-of-3 Duel (`?duel`)

无需任何外部角色模型文件（内置 Sapphire 蓝金玩家法师与 Crimson 紫红对手巫师，纯代码关节驱动 + SVG 头像框），支持 **三局两胜制** 与 **三档 AI（简单 Easy / 普通 Normal / 困难 Hard）**：

| 对决操作 Action | 按键 / 鼠标 Keyboard & Mouse | 机制 Mechanics |
| --- | --- | --- |
| 闪电 Lightning | 鼠标左键 **轻点** | 瞬发命中，造成 8 伤害并打断对手正在蓄力的火球或爆炸 |
| 火焰弹 Firebolt | 鼠标左键 **按住蓄力** | 抛物线飞行，蓄力越高伤害越大（16–36 伤害）并留地面灼痕 |
| 魔法护盾 Ward | 鼠标右键 **按住** | 展开六芒符文盾抵挡火焰/冰霜；**精准招架可反弹敌方火球！** |
| 石墙 Stone Wall | `F` | 在身前地面拔起 7 块粗粝石板阻挡弹道与视线 |
| 爆炸圈 Explosion | `Q` 或鼠标中键 **点按** | 在目标地面刻画符文阵，1.25 秒后大范围爆裂（受击会被打断） |
| 寒霜喷流 Frost | `E` **按住** | 持续减速并侵蚀敌方生命；高等级 AI 会在冻结后接爆炸压制 |
| 疾风冲刺 / 跳跃 | `Shift` / `Space` (支持二段跳) | 快速躲避火球或脱离地面爆炸圈；`Shift+Space` 可向斜上方风跃 |

---

## 性能实测对比 Benchmarks

测试环境：Windows + Headless Edge D3D11 + **Intel(R) UHD Graphics**（集显笔记本，1280×720 分辨率）：

| 场景 / 档位 | 平均帧率 Avg FPS | p95 帧耗时 | 说明 |
| --- | --- | --- | --- |
| 原版基准 `v2.2.1`（高画质，2,265 构件） | **4.2 FPS** | 449.9 ms | 全量草叶+4×MSAA Bloom+全分辨率 |
| 自由沙盒 · **中画质（Medium，推荐）** | **39.0 FPS** | 33.5 ms | 清晰草地与投影，建筑倒塌流畅（`p2-verify.mjs`） |
| 自由沙盒 · 夜晚 + GPU 小雨（Medium） | **40.1 FPS** | 33.4 ms | 220 条 GPU 顶点雨丝，零 CPU 上传（`p2-verify.mjs`） |
| 自由沙盒 · 12 法术 + 图鉴 UI（Medium） | **37.2 FPS** | 33.5 ms | 技能/冷却/组合技启用下实测（`p1b-verify.mjs`） |
| 本地 1v1 对决 · 程序化双巫师（Medium） | **34.5 FPS** | 33.4 ms | 双程序化巫师+对决 HUD（`p3-verify.mjs`） |
| 自由沙盒 · **低画质（Low）** | **50.8 FPS** | 25.0 ms | 集成显卡高流畅模式（`p0-verify.mjs`） |

> 默认启用 **Auto 自动画质**：若连续采样帧率 `< 28 FPS`，游戏将自动平稳降档（高 → 中 → 低）并弹出提示。

---

## 目录结构说明 Key Modules

- `src/main.js`：主循环、场景/模式路由（默认沙盒 / `?duel` 对决）、菜单、设置持久化（`small-magic.settings`）。
- `src/quality.js`：高/中/低三档渲染策略与 `<28 FPS` 自动降档控制器。
- `src/tutorial.js` & `src/data/game-config.js`：P0 四步 30 秒新手引导与全量文案/数值配置中心。
- `src/spells.js` & `src/spells-extra.js`：12 种法术核心实现（含 `Gather`/`Zenith`/`Hollow`、四层受击反馈与元素反应）。
- `src/skills.js`：魔力、冷却、Lv1–Lv3 熟练度持久化、3+1 组合技识别、Pause 图鉴渲染。
- `src/trials.js` & `src/env.js`：5 关试炼、程序化石像守卫、烟花庆典、昼夜光照调色与 GPU 下雨特效。
- `src/procedural-wizard.js`、`src/duel.js` & `src/duel-hud.js`：纯代码程序化巫师、三档 AI 对手、三局两胜对决规则与无 404 SVG 头像 HUD。

---

## 开源许可与署名 License & Attribution

- **Code License**: **MIT License**（见 [`LICENSE`](LICENSE) 与 [`LICENCE-NOTES.md`](LICENCE-NOTES.md)）。
- **Upstream Base**: 基于 **Blendi (@BlendiByl) / Patch** 发布的 *Small Magic* `v2.2.1` MIT 开源版扩展；所有 Phase 2 新增与改写模块（`src/quality.js`、`src/tutorial.js`、`src/spells-extra.js`、`src/skills.js`、`src/env.js`、`src/trials.js`、`src/procedural-wizard.js`、`src/data/game-config.js` 等）均按 MIT 原创编写，未引用后续非 MIT 版本资源。
- **Third-Party Libraries & Audio**:
  - `three.js` (MIT) & `three-avbd` by Steven Bobyn (MIT).
  - Grass footsteps (`public/sfx/step1.ogg`–`step5.ogg`): Kenney Impact Sounds (`CC0-1.0`).
  - Title/Menu Music (`public/music/*.ogg`): Kevin MacLeod (*Achaidh Cheide*, *Enchanted Valley*, *Evening Fall*), licensed under `CC-BY-4.0` (`public/LICENSES/CC-BY-4.0.txt`, 详见 [`public/CREDITS.md`](public/CREDITS.md)).
