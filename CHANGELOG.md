# Changelog

本项目的版本号由维护者统一控制，当前为 **0.1.6**。

## 0.1.6 — 2026-12-26

适配 DSH 0.4，恢复对旧版 DSH（0.2.1-rc.2 ~ 0.2.2）的兼容，并补齐英文 README 与市场截图。

### 兼容性

- **DSH 0.4（0.4.0-alpha.2）实测通过**：`pele_draw` 出现在工具表；提示段经 `ToolDefinition.guidance` 进入系统提示；客户端的 `tool.call.toolview` / key=`pele_draw` 注册为 active；会话内渲染出内联卡片，标题栏、下载与全屏按钮齐全。对照 0.3.0-rc.5 → 0.4.0-alpha.2：`dsh-tools` 的 `defineTool` / `guidance` / `presentationMeta` 契约、`tool.call.toolview` 槽位与 `dsh.client` 清单解析都没有破坏性变化；0.4 的升级指南（v0.3.0-rc.4 ~ v0.4.0-alpha.2）也没有触及本插件用到的面。
- **工具声明 `host: 'independent'`**：渲染在 Host 进程内完成，不依赖会话绑定的执行主机；DSH 0.3+ 的会话绑定到执行主机时，不声明会在策略前以 `HOST_UNSUPPORTED` 拒绝调用。0.2.1-rc.2 ~ 0.2.2 的 `defineTool` 不认识该字段、直接忽略。
- **按注册表形态自动选提示链路**（恢复 0.2.1-rc.2 ~ 0.2.2 的兼容）：`ctx.tools.include` 存在（0.2.3-alpha.2 起的根注册表，含 0.3/0.4）时用 `ToolDefinition.guidance`；不存在（0.2.1-rc.2 ~ 0.2.2 的执行器）时退回 `ctx.systemPrompt.section()` + `ctx.tools.get(name, scope, toolSet)` 判可见性。同一段提示文本走两条链路，两种环境下的提示内容一致。
- **`engines.dsh` 从 `>=0.2.3-alpha.2` 放宽到 `>=0.2.1-rc.2`**，与 README 一直宣称的支持范围一致。
- 验证矩阵：`dsh-tools` **0.2.3-alpha.4** 与 **0.3.0-alpha.1** 两个真实包 × 根注册表/旧执行器两种形态，四种组合都能加载，`guidance` 与旧 `section` 各自只在对应形态下出现。

### 文档与市场可见性

- 新增 `plugin/README.en.md`：市场详情页的英文版此前只会渲染中文 README，并把页面标注为「README 只有中文版本」；英文页现在有完整内容，中文版保持不变。
- `plugin/package.json` 的 `description` 改为英文，`dsh plugin` 列表与将来的 npm 包共用这一段描述；`files` 同时纳入两份 README 与 `screenshots.json`。
- 新增 `plugin/screenshots.json`：向市场商店声明 3 张效果图。此前插件 README 里没有图片，商店会退回「从 README 抽图」而拿到空集。

### 工程

- Host 契约测试从 10 条增加到 13 条：新增「旧执行器退回 systemPrompt + tools.get」「作用域看不到工具时提示为空」「执行主机：纯渲染工具声明 host: independent」三条。

## 0.1.5 — 2026-12-12

适配 DSH 0.3，并修复查看器缩放/平移时的偏移。

### 适配 DSH 0.3

- **系统提示段改走 `ToolDefinition.guidance`**：0.3 把工具执行器改成根注册表后，`ctx.tools.get(name, scope, toolSet)` 不再按作用域读取已注册工具（见 `docs/upgrade-guide/v0.2.3-alpha.2/tool-registry-roots`）。原来的 `ctx.systemPrompt.section()` + 手工可见性判断整段删除，提示文本移到工具的 `guidance`（`order: TOOL_WEB_FETCH`，`retirement` 说明工具消失后的收尾），`config.prompt: false` 时不声明 `guidance`。行为等价：注册表只为能解析到该工具的作用域渲染提示。
- **客户端按 React 19 复核**：DSH 0.3 的浏览器模块表提供 React 19.3，不再支持 React 18（见 `react-19-client-runtime`）。`client.js` 只用 `React.createElement` 与函数组件，没有 `react-dom/test-utils`、`findDOMNode`、`defaultProps` 等已移除 API，无需改代码；测试升级到 React 19 后全部通过。
- **清单声明 `engines.dsh: ">=0.2.3-alpha.2"`**：声明 `guidance` 与 React 19 所在的最低 DSH 版本，让 Plugin Manager 的兼容性检查有依据（见 `client-module-metadata` 第 6 条）。
- 新增 `scripts/host-contract-test.mjs`（`npm run test:host`）：用 `node:module` 的 `registerHooks` 把 `@deepseek-ai/dsh-tools` 换成桩，真实 import `plugin/index.js`，10 条用例覆盖 `guidance` 位置与文本、`prompt:false`、参数/输出 schema、`render` 摘要不含 SVG、`presentationMeta` 内联与超限降级、`execute` 空源码报错、`presentCall`、配置校验。

### 修复

- **缩放后不居中**：滚轮缩放的锚点固定在光标处，即使某一轴还有大片空白，画面也会朝光标方向漂移——高瘦图（时序图）最明显。现在两个轴分别处理：内容仍小于视口时强制居中，只有内容溢出该轴时才跟随光标，并把位移夹在「铺满视口」的范围内。
- **平移拖出空白**：右键拖动同样加了夹紧；内容小于视口时锁定居中，内容溢出时停在边缘，不会把图拖到视窗外。
- **选框放大**：框选结果同样走这套夹紧，放大后边缘不露白。
- **首帧未布局**：容器首次测量为 0 宽/高时补一次 `requestAnimationFrame` 重试，避免停在未居中的 1:1 状态。

### 工程

- 双击交互测试扩到 10 条：新增「缩放不漂移」（偏右上/偏左下多个锚点反复缩放 + 逐级缩小）与「平移不拖出空白」两条用例；在修复前的 `client.js` 上这两条分别以 `dy=103.8px`、`dx=380px` 失败，修复后通过。

## 0.1.4 — 2026-11-28

复制 PNG，并适配新版 DSH。

### 新增

- **复制为 PNG**：卡片右上角新增复制按钮（与下载按钮并排）。PNG 面积取「屏幕像素总数 / 4」（含 `devicePixelRatio` 折算，最多放大 4×，保留 4096 边长 / 16MP 上限），按图比例自适应；直接写入剪贴板，成功显示绿色对勾、失败显示红色感叹号（可改用下载）。
- 复制与下载共用同一条 SVG→PNG 管线：克隆当前渲染的 SVG、固化 `--pele-*` 主题变量、填充卡片底色，产物与当前明暗主题一致。

### 兼容性

- 在 **DSH 0.2.3-alpha.2** 实测通过：`pele_draw` 工具可见可调用，`tool.call.toolview` 中 `pele_draw` 卡片 active，使用的 `--dsw-alias-*` 主题 token 均存在。
- 系统提示 section 改为按当前 API 传入 `toolSet`（`tools.get(name, scope, toolSet)`），与 v0.2.1-rc.2 起的 step admission 约定一致。
- 未声明 `engines.dsh`：预发布版本按 semver 规则可能被 caret 范围拒绝，保持不锁版本以覆盖 0.2.1-rc.2 → 0.2.3-alpha.2。

### 工程

- 卡片 SSR 测试 16/16（新增复制按钮断言）；`selftest` PASS、交互测试 8/8。
- 中英文 README 更新目标 DSH 版本、市场收录链接与复制按钮说明。

## 0.1.3 — 2026-11-08

### 新增

- **标题栏显示图表类型**：在「Pele 图表」后显示当前图的类型（流程图 / 时序图 / 饼图 / 思维导图 …，共 33 类，跟随 UI 语言），例如「Pele 图表 · 流程图 · dsh-pele 渲染链路」。
- **双击图表切换全屏**：查看器未激活时双击会先激活、再直接进入全屏（少一次瞄准右上角小按钮）；全屏层里再双击 = 退出，与 `Esc` / 右上角 × 等价。
- 交互提示同步更新：未激活提示、激活态手势提示、全屏层提示都会写明「双击全屏 / 双击或 Esc 退出全屏」。

### 变更

- 原「双击图表复位（适应窗口）」取消，复位保留在**中键单击**与工具栏「适应窗口」按钮上——避免「双击复位」和「双击全屏」抢同一个手势。
- 手势仲裁（防误触）：双击的第二次 `mousedown`（`detail=2`）不再开始框选；真实拖拽结束后的 400ms 内忽略 `dblclick`；工具栏按钮上的双击不触发全屏。
- 框选反馈更安静：鼠标移动超过 3px 才显示选框，按下瞬间不再闪一个 0×0 选框（双击时的微小抖动不再引起闪框）。

### 工程

- 升级 vendored pele **1.12.0 → 1.13.0**：33 类语料重跑 33/33，尺寸与 1.10.0 保持一致（仅 `info` 的版本串变化）；1.13 的系列色仍走 `--pele-series-1..8`，现有调色板映射无需改动。
- 新增 `scripts/card-interaction-test.mjs`（jsdom + React 18 真实挂载卡片、派发鼠标事件）：8 条用例覆盖单击只激活、双击进/出全屏、工具栏保护、拖拽后防误触时间窗、3px 抖动阈值、`detail=2` 不框选；对应 `npm run test:interaction`。
- 卡片 SSR 测试同步更新断言（未激活提示包含「双击全屏」、字典新增 `viewer.hintFullscreen`），用例数仍为 14/14。

## 0.1.2 — 2026-10-28

查看器交互改为「点击激活」、放大保持矢量清晰，并升级 vendored pele 至 1.12.0。

### 变更

- 查看器默认未激活：鼠标停在图表上时滚轮照常滚动页面，不再缩放图表（消除 scroll hijacking）。
- 点击图表进入交互态：滚轮缩放、右键拖动、左键框选、中键复位、双击复位恢复为原有行为；点击卡片外或按 `Esc` 退出交互，滚轮重新交还页面。
- 激活态视觉反馈：查看器显示内描边，底部提示在「点击图表开始交互」与手势提示之间切换。
- 键盘可访问性：查看器 `tabindex=0` 可聚焦，聚焦即激活（无需鼠标点击），`Esc` 退出。
- 全屏层仍为激活态（由显式点击进入），交互行为不变。

### 修复

- 放大图表后发糊：查看器改为按缩放后的布局尺寸让 SVG **原生矢量重绘**（`width/height` 按 scale 放大），不再用 CSS `transform` 拉伸已被浏览器栅格化的合成层（高分屏/GPU 合成下会越放越糊，并移除了 `will-change: transform`）。
- PNG 导出同步修正：克隆 SVG 时把查看器加上的 `100%` 尺寸还原成自然尺寸，避免导出图按默认视口（300×150）栅格化而变糊。

### 依赖

- 升级 vendored **pele 1.10.0 → 1.12.0**（含 1.10.1 / 1.11.0 / 1.12.0）。主要收益：`classDef`/`style` 等自定义填充色上的标签与边自动选高对比色（新增 `--pele-fg-on-light` / `--pele-fg-on-dark`，明暗主题都可读）、`flowchart`/`agentflow` 子图方向按父级修正、以关键字开头的名字（`set-theory`、`titles` 等）不再误报语法错误、链接中的 `%20`/`%26` 转义保留、treemap / block / sequence 布局改进。
- 兼容性验证：33 类语料重新遍历，**33/33 图表的类型与尺寸与 1.10.0 完全一致**；错误路径（语法 / 未识别 / 上限 / mindmap 关键字坑）保持可用。Host 端的标签对比度兜底注入保留，用于旧版本输出。
- 重新生成 `research/samples/`、遍历报告与摘要（`build-traversal-report.mjs` 的版本号同步为 1.12.0）。

### 文档与工程

- 卡片 SSR 测试更新为 14 条（新增默认未激活、可聚焦、激活提示断言）；中英文 README 同步「点击激活」交互说明。

## 0.1.1 — 2026-10-25

交互查看器与明暗主题可读性修复。

### 新增

- 交互查看器：卡片内图表支持滚轮缩放（以光标为中心）、右键拖动平移、左键框选后铺满窗口、中键/双击复位；查看器右上角提供「适应窗口」与「全屏」按钮。
- 全屏查看：在 DSH 页面内铺满整个视口（Esc / 关闭按钮退出），全屏中同样支持缩放、拖动与框选。
- 查看器高度自适应：小图给足留白、大图封顶 560px，复杂图表不再挤在狭窄区域。

### 修复

- 夜间模式可读性：节点用 `classDef`/`style` 指定固定填充色时，标签文字会继承主题文字色导致低对比；Host 渲染后按填充色相对亮度自动选择深/浅高对比文字色（作者显式 `color` 不覆盖）。对比图见 `deliverables/effect-dark-contrast.png`。
- 边标签背景：`--pele-bg` 改为映射卡片底色（原先 `transparent` 让 pele 的标签背景矩形失效，连线会从标签文字中间穿过）。对比图见 `deliverables/effect-label-background.png`。
- GitHub 上的语言切换曾渲染为字面量：`<div align>` 块内改为空行分隔，恢复 Markdown 解析。

### 文档与工程

- 市场收录准备：新增 `docs/icon-180.png` 市场卡片图标；`plugin/package.json` 补 `repository.directory`；仓库 topics 已配置（不体现在仓库文件内）。
- 效果图：新增 `deliverables/effect-viewer.png`、`effect-fullscreen.png`、`effect-label-background.png`、`effect-dark-contrast.png`；中英文 README 同步交互操作与两处渲染修复的说明。
- 测试：离线自检新增节点文字对比度断言；卡片 SSR 测试 13 → 14 条（覆盖查看器控件与边标签背景）。

## 0.1.0 — 2026-10-25

首个开源版本，当前能力如下。

### 工具与渲染

- Host 工具 `pele_draw`：提交 Mermaid 12.1 源码，Host 端用 vendored pele 1.10.0 同步渲染 SVG；支持 33 种图表类型；结果只返回类型/尺寸/字节摘要。
- SVG 通过 `output.presentationMeta` 持久化到 `tool/result.meta`，不进入模型上下文。

### 卡片与下载

- 客户端 `tool.call.toolview`（key = `pele_draw`）三阶段卡片：准备中 → 渲染中 → 成图；显示标题、尺寸/体积徽章与内联 SVG。
- 卡片右上角下载按钮：**下载 SVG**（主题中立的矢量图）/ **下载 PNG**（跟随当前明暗主题、2x 栅格化、背景取卡片背景）；插件不写工作区文件。
- 配色：系列色使用饱和调色板（蓝/绿/琥珀/红/紫/青/粉/青柠），文字与节点/连线混入蓝调，明暗主题下都干净可读。

### 提示与错误

- 系统提示注入 `## 图表（pele_draw）`，并同步更新工具 description；工具对某 Agent 不可见时提示为空。
- 语法错误返回 Mermaid 行列号与片段；mindmap「节点文本以 `mindmap` 开头」的词法坑额外给出改写建议。

### 安全

- Host/Client 双重 SVG 清洗（脚本、`foreignObject`、内联事件、`javascript:` 链接）；源码/SVG/内联体积上限；Client 要求 SVG 以 `<svg` 开头。

### 测试

- 离线渲染自检（33 类语料 + 错误路径），卡片 SSR 测试 13/13；语料遍历可由 `scripts/build-traversal-report.mjs` 复现。
