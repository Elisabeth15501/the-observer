# 《推步》初赛提交 · 独立质量门报告（T-TUIBU-QA / TB8）

- 验收人：严守真（quality-lead）
- 被测对象：`prototypes/tuibu-xuan/index.html`（零依赖单文件）
- 最终被测版本：2091 行 / 174,437 B / SHA256 `0942a956cc4c1695d8a71c9d7ef61c20a6159556996d510439b1f80a27f762a8`（mtime 2026-12-04 18:04:50）
- 配套原型：`prototypes/tuibu-xuan/sky-full.html`（tb7 覆盖）
- 验收方式：独立视角；零依赖 CDP（Node 内置 WebSocket 直连 Chrome），所有结论来自本人重跑日志与截图实看，不复用工程成员自测结论。

---

## 一、判定：**PASS（建议提交 GitHub）**

质量门通过。七套回归全绿、正常玩家路径 24/24 步通过、零 JS 错误、标签清零、零依赖与 Pages 可用性均满足。未发现任何 P0/P1（阻塞级）问题，也未发现「测试通过但玩家实际会遇到」的功能性问题。

仅有 1 项非阻塞的**测试基建抖动（P2）**与 2 项提示性观察，均不影响提交，详见第五节。

> 说明：质量门为建议性门控（advisory），最终放行由用户决定。

---

## 二、七套全量回归结果表

工作目录 `C:/Users/elisa/dev/新建文件夹/wenmai-hackathon`，逐套重跑、逐条记录。日志：`tests/qa-final-*.log`。

| # | 套件 | EXIT | 断言/检查数 | FAIL | JS 错误 | 结果 |
|---|------|------|------------|------|---------|------|
| 1 | `node tests/tb2-smoke.mjs` | 0 | 全流程冒烟 + 零依赖扫描 | 0 | none | PASS |
| 2 | `node tests/tb3-verify.mjs` | 0 | 41 | 0 | none | PASS |
| 3 | `node tests/tb3-recheck.mjs` | 0 | 16 | 0 | `errors:[]` | PASS |
| 4 | `node tests/tb5-ui.mjs` | 0 | 27 | 0 | 0 | PASS |
| 5 | `node tests/tb6-narrative.mjs` | 0 | 18 | 0 | 0 | PASS |
| 6 | `node tests/tb7-skyfull.mjs` | 0 | 16 | 0 | 0 | PASS |
| 7 | `node tests/tb8-shots.mjs` | 0 | 18 | 0 | 0 | PASS |

补充核对：
- tb2 自测零依赖扫描：`[["http://",0],["https://",0],["fetch(",0],["import ",0]]`；无参数打开无调试钩子：`typeof __tb=undefined, __tbDebug=undefined`。
- tb8 新增覆盖（本轮改动对应）：`抉择提问句已渲染`、`锁定目标仍参与 allOk 判定`、`暗纹轮廓代码路径存在` 三项均 OK。
- 汇总：7/7 EXIT=0，合计 100+ 断言零失败，全程零 JS 错误。

> 抖动说明：首次连跑时 tb2/tb3-recheck 各出现过一次非 0 退出，根因为 Chrome CDP 端口/profile 启动竞争（`targets` 未就绪、页面脚本未注入即求值），非产品缺陷。逐套单独重跑（日志 `qa-final-*`）在最终稳定版本上全部 EXIT=0 通过。

---

## 三、正常玩家路径走查（无任何 URL 参数）

脚本：`/tmp/qa-walkthrough.mjs`（临时，仓库外），日志 `tests/qa-walkthrough.log`。以可见 DOM + 真实 UI 输入（click / 滚轮 / PointerEvent）驱动，不读内部 `G`，模拟真实玩家。24/24 步通过，`STEP_FAILS: 0`。

| 步 | 场景 | 结果 | 证据 |
|----|------|------|------|
| 1 | 标题页按钮可见可点击 | OK | `hitOk(#btn-start)=true` |
| 2 | 无叙事开关 DOM | OK | 无 `#btn-narr`/`.narr-toggle` |
| 3 | 冷开场尚未显示 | OK | — |
| 4 | 点「开始推步」→ 进冷开场 | OK | `#scr-prologue` 可见 |
| 5 | 冷开场第一镜头可见 | OK | `.pro-shot[data-k="0"].on` |
| 6 | 跳过 → 主剧情首卡 | OK | `sp=徐光启` |
| 7 | 抵达首个抉择卡 c1s2 | OK | — |
| 8 | **抉择提问句渲染于选项上方** | OK | `奏折边上的数字似乎不对。你怎么说？`；`prompt.bottom ≤ choices.top` |
| 9 | 抉择卡无标签 token | OK | 0 命中 |
| 10 | 选一次抉择 → 内心戏浮层出现 | OK | `inner-line.show`；文本「徐先生说『不敢』时看的是纸，不是人……」 |
| 11 | 私册可回看内心戏条目 | OK | `ji-t` 存在 |
| 12 | 私册无旧开关文案 | OK | 无「开启叙事增强」 |
| 13 | 走完文本卡到候簿 intro | OK | — |
| 14 | 候簿面板可见 | OK | — |
| 15 | 候簿三格落位成功 | OK | 交·井宿 / 地·顺天府 / 时·实见二分 |
| 16 | 冲突双时签触发覆核按钮 | OK | `#hb-review` 可见 |
| 17 | 进入星盘（play） | OK | — |
| 18 | 目标列表 3 条 | OK | — |
| 19 | 初始目标误差 | OK | `差 30° / 差 115° / 差 75°` |
| 20 | 滚轮解第一关 → 三目标入容差 | OK | `✓ 0° / ✓ 1° / ✓ 1°` |
| 21 | 验天成功 → 静观 gaze | OK | 星链演出后进入 |
| 22 | 进入章末邸报 | OK | `#scr-chapter` 可见 |
| 23 | 章末无标签 token | OK | 0 命中 |
| 24 | 全程无 JS 错误 | OK | `errors=[]` |

**卡顿 / 遮挡**：无。真实滚轮驱动星环解算正常，验天→静观→章末链路按设计演出（稳定 0.45s + 星链 2.4s + 淡出 0.9s）连贯，无卡死。内心戏浮层与候簿面板均在视口内、无越界遮挡。

---

## 四、考据页 / 图鉴页 / 标签 / 零依赖验收

### 4.1 史实考据页（sources，默认页签）
- 16 条文献全部渲染（tb8：`.src-item`=16），含徐光启奏疏、李亮《光明日报》报道、《熙朝崇正集》等关键出处。
- 独立 DOM 检查（`/tmp/qa-domcheck.mjs`，日志 `qa-domcheck.log`）：四页签均无 `undefined`/`null`、无标签 token；考据页滚到底 `scrollTop=2245=max`，末条完整无截断。
- 布局：桌面 `{right:1242,bottom:688,vw:1254,vh:700,overX:0,tabs:4}`；移动端 390×844 `{right:384,bottom:832,vw:390,vh:844,overX:0,tabs:4}` —— 均无横向溢出。
- 截图实看：`tb8-02-cogency.png`、`tb8-06-mobile-cogency.png` 文字可读、无溢出、无 `undefined`。

### 4.2 图鉴总览页（terms）
- 进度计数 `名词图鉴 · 已收录 0 / 70`、分组总览（717/0/15、天象与历法 0/19 等分组）、`未收录 · 继续游玩` 均正常。
- 悬停气泡 / 点按进完整词条 / 渐进收录由 tb5（27 项）覆盖通过。
- 截图实看：`tb8-03-glossary.png` 分组与计数清晰、无截断。

### 4.3 标签清零复验
- 源码 grep `※|◇|⌀|需核实|虚构|存疑` = **0** 处。
- 可见 DOM 文本扫描：标题页、考据页、图鉴页、玩法页、本段选项页、冷开场、抉择卡、章末 —— 全部 0 命中。
- 未误报：「史实考据」为页名、「所据史事见右上角『考据·图鉴』」为自然措辞，均非标签。

### 4.4 零依赖与 GitHub Pages 可用性
- `http(s)://`=0、`fetch(`=0、`import`/外链 `<script src>`=0。
- favicon 为内联 SVG data-URI（`rel="icon" href="data:image/svg+xml,..."`），不产生 `/favicon.ico` 404。
- 无相对路径外部资源依赖；`file://` 直开可玩（走查已证），Pages 静态托管同样可用。
- 无参数打开不暴露 `__tb`/`__tbDebug` 调试钩子（tb2 验证）。

### 4.5 本轮改动专项
- 叙事开关删除、冷开场+内心戏默认必播：`tb6-narrative` 18 项通过；重开档仍进冷开场、存档不写 `narr`。
- 抉择提问句渲染：截图 `tb8-07-choice-prompt.png` + 走查第 8 步 + tb8 专项断言，三处印证。
- 锁定目标暗纹轮廓但保留 `allOk()` 判定：`tb8` 两项断言 OK，截图 `tb8-08-locked-ghost.png` 暗纹虚线轮廓清晰、未读线索目标显示「？…（未读线索）」，判定语义不变（滚轮解锁后正常验天通过，走查第 20-21 步印证）。

---

## 五、发现的问题与分级

### P0 / P1：无。

### P2-1（非阻塞）测试基建抖动：CDP 启动竞争导致偶发非 0 退出
- 现象：快速连跑时 tb2-smoke 曾 1 次 EXIT=1（报 `__tbDebug.audio().pressureGain` 为 null、`story: title`），tb3-recheck 曾 1 次 EXIT=1（报 `__tbDebug is not defined`）。
- 复现：多个 CDP 测试套件在数秒内连续启动，共用 Chrome 默认 profile / 相邻调试端口时偶发。
- 根因：Chrome 实例尚未就绪（`/json` 未返回 page target）或页面脚本未注入完成即 `Runtime.evaluate`，属测试脚手架时序问题；逐套单独重跑在相同文件 hash 上全部 EXIT=0，产品行为不受影响。
- 建议修法（可选，不阻塞提交）：各测试入口增加 CDP 就绪重试与 `document.readyState`/`__tb` 就绪轮询；CI 串行执行并为每套指定独立 `--user-data-dir`。此为工程基建改进，非本轮交付缺陷。

### 提示性观察（不计缺陷）
1. 验收期间 `index.html` mtime 变化 3 次（17:46→17:50→18:04，行数 2089→2091），早期日志落在中间版本。**本报告全部结论基于最终稳定 hash `0942a95` 上 18:06–18:10 重跑的 `qa-final-*` 日志与 18:09–18:10 重拍的截图**。建议 engineering-lead 确认该 hash 之后不再改动；若有新改动需针对性复验。
2. 内心戏浮层文案在窄屏下折为两行（`tb8-05-inner.png`：top 475 / bottom 553 / vh 700），仍在视口内、可读，属可接受的排版表现，非遮挡缺陷。

---

## 六、截图清单（均已实看）

核心交付截图（18:09–18:10 重拍，覆盖最终 hash）：

| 文件 | 内容 | 实看结论 |
|------|------|----------|
| `tests/screenshots/tb8-01-title.png` | 桌面标题页 | 「？考据·图鉴」按钮在右上，无叙事开关，无标签 ✓ |
| `tests/screenshots/tb8-02-cogency.png` | 桌面史实考据页 | 4 页签、16 条文献、滚动条，文字可读无 undefined ✓ |
| `tests/screenshots/tb8-03-glossary.png` | 桌面图鉴总览 | 已收录 0/70、分组、`未收录` 提示清晰 ✓ |
| `tests/screenshots/tb8-04-prologue.png` | 冷开场 | 三镜头叙事，无标签，暗底白字可读 ✓ |
| `tests/screenshots/tb8-05-inner.png` | 内心戏浮层 | 浮层在视口内，文案可读 ✓ |
| `tests/screenshots/tb8-06-mobile-cogency.png` | 移动端考据页 390×844 | 无横向溢出，全文可读 ✓ |
| `tests/screenshots/tb8-07-choice-prompt.png` | 抉择提问句 | 问句位于选项上方、无重叠 ✓ |
| `tests/screenshots/tb8-08-locked-ghost.png` | 锁定目标暗纹 | 虚线暗纹轮廓清晰，未读线索标注正常 ✓ |

本人补拍的正常玩家路径证据（18:01，`tests/screenshots/tb8-qa-*.png`）：
`tb8-qa-01-title-normal` / `02-prologue-normal` / `03-choice-prompt` / `04-inner-normal` / `05-journal` / `06-houbu` / `07-astrolabe` / `08-gaze` / `09-chapter-end` —— 覆盖从 file:// 冷启动到章末的完整链路，逐张可读、无遮挡。

---

## 七、是否建议提交 GitHub

**建议提交。** 理由：
1. 七套回归在最终稳定版本上全部 EXIT=0、零失败、零 JS 错误。
2. 无参数正常玩家路径 24/24 步通过，第一幕可完整走通（候选/星盘/验天/章末链路无卡死）。
3. 本轮 6 项改动（叙事正式化、考据/图鉴重构、标签清零、抉择提问句、锁定暗纹、favicon）均有专项断言或截图印证。
4. 零依赖、file:// 可玩、Pages 静态托管可用，无外链/fetch/import/404 风险。
5. 唯一 P2 为测试基建抖动，非产品缺陷，不阻塞交付。

提交前请确认两项（非阻塞）：engineering-lead 确认 `index.html` 在 hash `0942a95` 后不再改动；如改则对改动点做针对性复验。

---

*报告生成：T-TUIBU-QA · 证据日志 `tests/qa-final-*.log`、`tests/qa-walkthrough.log`、`tests/qa-domcheck.log` · 判定 PASS*
