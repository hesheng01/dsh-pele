# dsh-pele (plugin bundle)

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

DSH bundle: registers the model tool **`pele_draw`**, which renders Mermaid source to SVG with [pele](https://github.com/obsidianmd/pele) and shows the result as an inline card in Web sessions.

- Host half: `index.js` + `render.js` (tool registration, rendering, `presentationMeta`, error diagnostics; the system-prompt section uses `ToolDefinition.guidance`, introduced in DSH 0.3 and kept in 0.4)
- Browser half: `client.js` (`tool.call.toolview`, key=`pele_draw`; adds the "Copy as PNG" button and the SVG/PNG download menu at the card's top-right; the in-card viewer is click-to-activate — wheel zooms, right-drag pans, left-drag box-selects, double-click toggles fullscreen, middle-click resets; the toolbar also has "Fit to window" and "Fullscreen" buttons)
- Dependencies: none (`@deepseek-ai/dsh-tools` and friends come from the DSH installation as peerDependencies; pele is vendored)
- Display metadata: `locale/zh.json`, `locale/en.json`; icon `icon.svg`

## Compatibility

- Target DSH: **0.4.0-alpha.2** (also verified on **0.3.0-alpha.1** and **0.2.3-alpha.4**); `engines.dsh` declares `>=0.2.1-rc.2`.
- The prompt section picks its path from the registry shape: when `ctx.tools.include` exists it uses `ToolDefinition.guidance` (0.2.3-alpha.2 and later); otherwise it falls back to `systemPrompt.section()` + `tools.get(name, scope, toolSet)` (0.2.1-rc.2 to 0.2.2).
- The tool declares `host: 'independent'` (the execution-host model introduced in DSH 0.3): rendering happens in the Host process and does not depend on the host a Session is bound to. Without it, calls from a Session bound to an execution host would be refused with `HOST_UNSUPPORTED`. The `defineTool` in 0.2.1-rc.2 ~ 0.2.2 does not know this field and ignores it.
- The client half is a plain JS browser bundle (no tsdown build): it registers `window.__ModuleLoader__.load({ id, factory })` and takes React 19 from the shared module table; there is no build-time CSS, so it does not need to be rebuilt together with `client-module-metadata`.

## Install

```bash
# Inside a DSH session:
# plugin_manager action=install_bundle, target=<repo>/plugin
# or the legacy CLI:
dsh plugin --profile web add <repo>/plugin
```

The first install needs a Host restart; after editing `client.js`, the browser side hot-reloads through client-modules' HMR.

## Configuration (profile's cordis.patch.yml, by id `pele`)

```yaml
- id: pele
  config:
    maxSourceBytes: 200000
    maxSvgBytes: 1500000
    maxInlineSvgBytes: 512000
    timeoutMs: 20000
    prompt: true                  # inject diagram usage guidance into the agent's system prompt
```

The injected guidance covers: when to call `pele_draw`, that the first line must be a diagram type keyword, one diagram per call, that mindmap node text must not start with `mindmap`, fixing by the reported error line and column, not pasting SVG into the reply, and not writing files (the card's download button handles export).

## Tool parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `diagram` | string (required) | Mermaid source; the first line is the diagram type keyword |
| `title` | string | Card title and download filename |

The tool result only carries a summary (type, size, bytes); the SVG goes into `tool/result.meta` through `presentationMeta` for the client card and never enters the model context. The plugin writes no workspace files: to get a file, use the download button at the card's top-right for **SVG** (theme-neutral vector) or **PNG** (bitmap following the current light or dark theme, rasterized at 2x); "Copy as PNG" puts the current theme's bitmap straight on the clipboard (roughly a quarter of the on-screen pixel area).

## Theme and safety

- SVG colors use pele's `--pele-*` CSS variables; the card maps DSH theme tokens (`--dsw-alias-*`) onto them, so light and dark themes follow automatically.
- Both Host and Client sanitize the SVG (scripts, `foreignObject`, inline events, `javascript:` links are removed); the Client caps the SVG at 600KB and requires it to start with `<svg`.
- No disk writes: all HTML and file work happens in the browser, and export is triggered by the user's click.

## License

MIT. The vendored `pele` 1.13.0 is MIT as well (copyright kepano); see `vendor/pele.LICENSE`.
