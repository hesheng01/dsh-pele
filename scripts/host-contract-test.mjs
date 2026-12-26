/**
 * Host 半身契约测试：不启动 DSH，用假的 @deepseek-ai/dsh-tools 与假 ctx 加载 plugin/index.js。
 *
 * 为什么需要它：DSH 0.3 把「系统提示段」从 `ctx.systemPrompt.section()` +
 * `ctx.tools.get(name, scope)` 改成 `ToolDefinition.guidance`（见
 * docs/upgrade-guide/v0.2.3-alpha.2/tool-registry-roots）。本测试锁住这次迁移，
 * 同时校验工具 schema、渲染投影与 presentationMeta 的客户端契约。
 * DSH 0.4.0-alpha.2 复核：`dsh-tools` 的工具定义 / guidance / presentationMeta
 * 契约与 0.3.0-rc.5 相比没有破坏性变化，`host` 字段照常从 defineTool 透传。
 *
 * 做法：node:module 的 registerHooks 把 `@deepseek-ai/dsh-tools` 重定向到本地桩，
 * 再动态 import plugin/index.js —— 走真实模块求值，不复制源码。
 *
 * 用法：node scripts/host-contract-test.mjs
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ── 1) @deepseek-ai/dsh-tools 桩：defineTool 原样返回定义，并记录注册 ──
const stubDir = await mkdtemp(join(tmpdir(), 'dsh-pele-host-'));
const stubFile = join(stubDir, 'dsh-tools-stub.mjs');
await writeFile(
	stubFile,
	[
		'export function defineTool(definition) { return definition; }',
		'export default { defineTool };',
	].join('\n'),
	'utf8',
);
const stubUrl = pathToFileURL(stubFile).href;

registerHooks({
	resolve(specifier, context, nextResolve) {
		if (specifier === '@deepseek-ai/dsh-tools') return { url: stubUrl, shortCircuit: true };
		return nextResolve(specifier, context);
	},
});

const plugin = await import(pathToFileURL(join(root, 'plugin', 'index.js')).href);

/** 假 Host 上下文：只提供 tools 服务与 effect。 */
function makeCtx() {
	const registered = [];
	const disposers = [];
	let disposed = 0;
	const ctx = {
		get(name) {
			if (name === 'tools') {
				return {
					// 0.2.3-alpha.2 起（含 0.3）的根注册表带 include()；apply() 用它区分新旧链路。
					include() {
						return () => {};
					},
					register(tool) {
						registered.push(tool);
						const dispose = () => {
							disposed += 1;
						};
						disposers.push(dispose);
						return dispose;
					},
				};
			}
			return undefined;
		},
		effect(fn) {
			const dispose = fn();
			return typeof dispose === 'function' ? dispose : () => {};
		},
	};
	return { ctx, registered, disposeAll: () => { for (const dispose of disposers) dispose(); }, disposedCount: () => disposed };
}

/**
 * 旧执行器（0.2.1-rc.2 ~ 0.2.2）的假上下文：没有 include()，用 systemPrompt + tools.get 判可见性。
 * @param visible - tools.get 是否返回工具定义（false 表示当前作用域看不到 pele_draw）。
 */
function makeLegacyCtx(visible = true) {
	const registered = [];
	const sections = [];
	const ctx = {
		get(name) {
			if (name === 'tools') {
				return {
					register(tool) {
						registered.push(tool);
						return () => {};
					},
					get(toolName) {
						return visible && toolName === 'pele_draw' ? registered[0] : undefined;
					},
				};
			}
			if (name === 'systemPrompt') {
				return {
					section(section) {
						sections.push(section);
						return () => {};
					},
				};
			}
			return undefined;
		},
		effect(fn) {
			const dispose = fn();
			return typeof dispose === 'function' ? dispose : () => {};
		},
	};
	return { ctx, registered, sections };
}

let failures = 0;
let total = 0;
const check = async (name, fn) => {
	total += 1;
	try {
		await fn();
		console.log(`PASS  ${name}`);
	} catch (error) {
		failures += 1;
		console.log(`FAIL  ${name}: ${error.message}`);
	}
};

// ── 2) 用例 ──
await check('导出 name / inject 契约（DSH Loader 行 id 与 tools 服务）', () => {
	assert.equal(plugin.name, 'pele');
	assert.deepEqual([...plugin.inject], ['tools']);
	assert.equal(plugin.TOOL_NAME, 'pele_draw');
	assert.equal(typeof plugin.apply, 'function');
});

await check('注册单个 pele_draw 工具，并在清理时移除', async () => {
	const fake = makeCtx();
	const cleanup = plugin.apply(fake.ctx, undefined);
	assert.equal(fake.registered.length, 1, '只注册一个工具');
	assert.equal(fake.registered[0].name, 'pele_draw');
	assert.equal(typeof cleanup, 'function', 'apply 返回清理函数');
	cleanup();
	assert.equal(fake.disposedCount(), 1, '清理时注销工具');
});

await check('系统提示段走 ToolDefinition.guidance（0.3 API，不再用 systemPrompt.section）', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, { prompt: true });
	const tool = fake.registered[0];
	assert.ok(tool.guidance !== undefined, '必须声明 guidance');
	assert.equal(tool.guidance.order, 'TOOL_WEB_FETCH', 'guidance order 必须是已分配的枚举名');
	assert.equal(typeof tool.guidance.text, 'string', 'guidance.text 为静态字符串（保持 KV 缓存稳定）');
	assert.ok(tool.guidance.text.includes('## 图表（pele_draw）'), '提示段标题');
	assert.ok(tool.guidance.text.includes('mindmap'), '提示段含 mindmap 关键字坑');
	assert.ok(tool.guidance.retirement.length > 0, '声明 retirement 文案');
	// 旧模式必须彻底消失：它依赖 0.3 已删除的按作用域读取。
	assert.ok(!('systemPrompt' in fake.ctx), '不应再触达 systemPrompt 服务');
});

await check('旧执行器（无 include）：退回 systemPrompt.section + tools.get 判可见性', async () => {
	const fake = makeLegacyCtx(true);
	plugin.apply(fake.ctx, { prompt: true });
	const tool = fake.registered[0];
	assert.equal(tool.guidance, undefined, '旧执行器不声明 guidance');
	assert.equal(fake.sections.length, 1, '应注册一个提示段');
	const section = fake.sections[0];
	assert.equal(section.name, 'tool:pele-diagrams');
	assert.equal(section.order, 2150, '旧链路沿用数值顺序 2150');
	assert.equal(typeof section.text, 'function', '可见性由 text 回调按作用域判断');
	assert.ok(section.text({ scope: {}, toolSet: {} }).includes('## 图表（pele_draw）'), '工具可见时应给出提示');
});

await check('旧执行器：作用域看不到工具时提示段为空', async () => {
	const fake = makeLegacyCtx(false);
	plugin.apply(fake.ctx, { prompt: true });
	assert.equal(fake.sections[0].text({ scope: {}, toolSet: {} }), '', '工具不可见时提示应为空串');
});

await check('config.prompt: false 时不声明 guidance，工具仍注册', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, { prompt: false });
	assert.equal(fake.registered.length, 1);
	assert.equal(fake.registered[0].guidance, undefined, 'prompt=false 时无 guidance');
});

await check('执行主机：纯渲染工具声明 host: independent，不绑定会话所在主机', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, undefined);
	assert.equal(fake.registered[0].host, 'independent', '不声明时绑定执行主机的会话会被 HOST_UNSUPPORTED 拒绝');
});

await check('参数与输出 schema：diagram 必填，输出含 svg canonical 字段', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, undefined);
	const tool = fake.registered[0];
	assert.equal(tool.parameters.diagram.required, true);
	assert.equal(tool.parameters.diagram.type, 'string');
	assert.equal(tool.parameters.title.required, undefined, 'title 可选');
	assert.equal(tool.output.schema.properties.svg.required, true, 'svg 是 canonical 输出的一部分');
	assert.equal(tool.output.schema.additionalProperties, false);
	assert.equal(typeof tool.output.render, 'function');
	assert.equal(typeof tool.output.presentationMeta, 'function');
});

await check('render 只产出摘要文本（SVG 不进模型上下文）', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, undefined);
	const tool = fake.registered[0];
	const value = {
		type: 'flowchart',
		mermaidType: 'flowchart-v2',
		width: 320,
		height: 180,
		bytes: 2048,
		svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>',
	};
	const blocks = tool.output.render({}, value);
	assert.equal(blocks.length, 1);
	assert.equal(blocks[0].type, 'text');
	assert.ok(blocks[0].text.includes('flowchart-v2'));
	assert.ok(!blocks[0].text.includes('<svg'), '摘要里不得出现 SVG');
});

await check('presentationMeta 携带客户端卡片需要的字段，超限时降级为 svgOmitted', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, { maxInlineSvgBytes: 64 });
	const tool = fake.registered[0];
	const small = tool.output.presentationMeta({ title: ' 流程图 ' }, {
		type: 'flowchart', mermaidType: 'flowchart-v2', width: 10, height: 10, bytes: 10, svg: '<svg/>',
	});
	assert.equal(small.version, 1);
	assert.equal(small.title, '流程图', 'title 去空白后写入');
	assert.equal(small.svg, '<svg/>');
	assert.equal(small.svgOmitted, undefined);

	const big = tool.output.presentationMeta({}, {
		type: 'flowchart', mermaidType: 'flowchart-v2', width: 10, height: 10, bytes: 10, svg: '<svg>' + 'x'.repeat(120) + '</svg>',
	});
	assert.equal(big.svg, undefined, '超限不内联');
	assert.equal(big.svgOmitted, true);
	assert.ok(big.svgOmittedReason.includes('上限'));
});

await check('execute：空源码报错；正常源码返回可得摘要', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, undefined);
	const tool = fake.registered[0];
	const signal = new AbortController().signal;
	await assert.rejects(() => tool.execute({ diagram: '   ' }, { signal }), /diagram 不能为空/);

	const value = await tool.execute({ diagram: 'flowchart LR\n  A --> B' }, { signal });
	assert.equal(value.type, 'flowchart');
	assert.ok(value.width > 0 && value.height > 0);
	assert.ok(value.svg.startsWith('<svg'), 'canonical 值带 SVG');
});

await check('presentCall 给出通用卡片标题', async () => {
	const fake = makeCtx();
	plugin.apply(fake.ctx, undefined);
	const tool = fake.registered[0];
	assert.deepEqual(tool.presentCall({ title: '鉴权流程' }), { card: 'generic', title: '绘制图表：鉴权流程', kind: 'other' });
	assert.deepEqual(tool.presentCall({}), { card: 'generic', title: '绘制图表', kind: 'other' });
});

await check('配置校验：非法 prompt / 非正数上限在注册时抛出', async () => {
	const fake = makeCtx();
	assert.throws(() => plugin.apply(fake.ctx, { prompt: 'yes' }), /config\.prompt/);
	assert.throws(() => plugin.apply(fake.ctx, { timeoutMs: 0 }), /config\.timeoutMs/);
});

await rm(stubDir, { recursive: true, force: true });
console.log(failures === 0 ? `\nHOST CONTRACT TEST PASS (${total}/${total})` : `\nHOST CONTRACT TEST FAILED (${failures}/${total})`);
process.exit(failures === 0 ? 0 : 1);
