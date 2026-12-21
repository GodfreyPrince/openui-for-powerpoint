# OpenUI for PowerPoint

An **OpenUI Lang** streaming renderer for **Microsoft PowerPoint** built as an Office.js task-pane add-in + local **MCP Server** (`http://127.0.0.1:3444/mcp`). It streams **100% native, editable PowerPoint shapes** onto 16:9 widescreen slides in real time — never flat screenshots — designed to eliminate generic AI slide slop completely.

> Built for the **Burn The Chat OpenUI Buildathon (Renderer Track)** — [github.com/GodfreyPrince/openui-for-powerpoint](https://github.com/GodfreyPrince/openui-for-powerpoint)

---

## Why This Exists (Anti-Slop Native Rendering)

Every AI slide tool outputs the same sterile boxes, pedantic copy, and disposable text trapped inside a chat box. **OpenUI for PowerPoint** flips that around:

- **Zero-Dependency OOXML + Office.js Streaming:** Compiles `@openuidev/lang-core` ASTs directly into native widescreen shapes, editable tables, vector SVG icons (`<asvg:svgBlip>`), and Rough.js artwork via single-slide OOXML insertion with slide hash diffing, Slide 1 focus lock, and automatic overlap/overflow QA.
- **24 Rebellious Design Systems & 12 Eras:** Neo-brutalist posters (`Burn The Chat`), crisp `Risograph Zine` soy-ink overprints, hand-drawn `Rough.js` sketchbooks, `Classic Win95`, `CRT Amber Mainframe`, `Bauhaus Constructivist`, `Teenage Engineering Industrial`, `Architect Blueprint`, `Kinfolk Editorial`, `Swiss International`, `Japanese Ma`, `Tufte Monograph`, and more.
- **22,887 Bundled SVG Icons (5 Libraries):** `chunk-filled` (`hugohe3/ppt-master`, CC BY 4.0 — 641 bold geometric icons), `lucide`, `tabler`, `ph` (Phosphor), and `simple-icons`.
- **37 WCAG AA Palettes + Custom Fonts & Palettes:** Users can pick any preset, add their own brand palettes & fonts (saved in `localStorage`), tweak individual elements via curved **Label Elements** arrows on the slide, **Undo / Reset All**, and tune each style section independently inside **Preview All**.
- **Two-Way PowerPoint Sync:** Direct edits you make inside PowerPoint (font family, title/body color, card fill, background) are detected in the **Custom User Preferences** card and honored on generation.
- **Bring Your Own AI Engine:** Auto-detects **7+ local CLIs** (`claude`, `gemini`, `codex`, `opencode` with **1,500+ models**, `cursor-agent`, `goose`, `lmstudio`, plus `copilot`, `aider`, `qwen`, `amp`, `kiro`, `llm`), supports custom **API Keys** (OpenAI Chat Completions, Responses, Anthropic Messages, OpenRouter, DeepSeek, Groq, Nebius), **ACP agents**, custom stdin/stdout CLIs, and a live **17-tool MCP bridge**.

---

## 3-Step Studio Workflow

1. **Setup** — Choose your local bridge port (default `3444`), pick an auto-detected local CLI (model + reasoning level), API key + endpoint, custom CLI, or external MCP agent (with copy-paste skill & wake-up nudge).
2. **Preview** — Browse 24 distinct non-slop design systems across 4 characteristic preview decks (`bold`, `sketch`, `retro`, `editorial`). Toggle **Label Elements** on the slide to see curved callout arrows, tweak colors/eras/typography with fast single-slide in-place updates, **Undo / Reset All**, add custom palettes/fonts, or click **Preview All in PowerPoint** for per-section tuning with native PowerPoint section labels.
3. **Generate** — Type what you want to say. **Generate Slides** runs a focused clarity interview (**4 tailored choices + a 5th custom answer**, with **Back** and editable **Review Your Answers** before building), detects direct PowerPoint edits in **Custom User Preferences**, streams native slides one by one via OpenUI Lang, and finishes with automatic overlap & bounds QA.

---

## OpenUI Lang Example

```text
root = Stack([s1, s2, s3])
s1 = Stack([t1, cols], "vertical", "Manifesto", "dark", "BURN THE CHAT")
t1 = Title("Burn the generic slide deck forever", "Native PowerPoint shapes streamed live from OpenUI Lang.")
cols = Stack([c1, c2], "horizontal")
c1 = Card("Zero Slop", "24 rebellious design systems with real iconography and rhythm.", [], true, "flame")
c2 = Card("100% Native", "Editable OOXML shapes, charts, tables, and Rough.js art.", [], false, "bolt")
s2 = Stack([t2, kpis, note], "vertical", "KPIs", "light", "OPENUI ENGINE")
t2 = Title("Real design power built straight inside PowerPoint", "Zero vendor lock-in · local CLIs, API keys, or MCP")
kpis = Stack([m1, m2, m3, m4], "horizontal")
m1 = Metric("Styles", "24", "12 eras", "up", "palette")
m2 = Metric("SVG Icons", "22.8k", "5 packs", "up", "sparkles")
m3 = Metric("MCP Tools", "17", "local bridge", "up", "plug")
m4 = Metric("Tests", "56/56", "all green", "up", "shield-check")
note = Callout("Edit any shape directly in PowerPoint — OpenUI captures and honors your changes.", "Live Two-Way Control", "success", "target")
s3 = Stack([t3, bars, bnote], "vertical", "Chart", "light", "VELOCITY")
t3 = Title("Teams shipped decks 4x faster with zero layout overflow")
bars = BarChart(["Wk 1", "Wk 2", "Wk 3", "Wk 4"], [120, 240, 390, 510], "Published Decks", "")
bnote = Callout("Automatic overlap and bounds QA runs after streaming completes.", "Zero Overflow", "warning", "chart-bar")
```

---

## Component Mapping (`@openuidev/lang-core`)

| OpenUI Component | PowerPoint Native Output |
| --- | --- |
| `Stack` | Slide container or nested vertical / horizontal / bento layout |
| `Title` | Composition-aware serif, grotesk, display, or monospace headline + subtitle + emphasis marks |
| `Card` | Style-native surface (hard-shadow card, Risograph overprint plate, Rough.js sketch, Win95 chrome, hairline rule) with semantic icon medallion |
| `Callout` | Icon-paired thesis band, pull-quote, or brutalist sticker callout |
| `Metric` | Hero or ledger KPI with semantic icon and trend delta (`▲`/`▼`) |
| `Table` | Native editable PowerPoint table (`shapes.addTable`) obeying active palette & surface rules |
| `BarChart` / `LineChart` | Native editable geometry bars, markers, gridlines, and callouts adapting to `surfaceMode` |
| `Steps` | Icon milestone timeline (sketch rings, brutalist badges, or minimal architectural spine) |
| `List` | Styled icon/numbered editorial list |
| `Image` | Visual slot framed with centered semantic icon medallion |
| `Badge` / `Button` / `Divider` | Native accents, styled action pills with icons, and crisp rules |

---

## Local Setup & Commands

```bash
npm install
npm test             # 56/56 Vitest tests (parser, 24 styles, OOXML, icons, edit capture, MCP bridge)
npm run typecheck    # TypeScript strict check
npm run build        # Indexes 22,887 SVG icons + builds dist/
npm run build:bridge # Bundles dist-server/bridge-server.mjs & mcp-stdio.mjs
npm run bridge       # Starts HTTPS add-in (https://localhost:3443) + MCP (http://127.0.0.1:3444/mcp)
```

### Sideloading into PowerPoint

1. Install local Office dev certificates once: `npx office-addin-dev-certs install`
2. Build and start the local bridge: `npm run build && npm run build:bridge && npm run bridge`
3. Sideload `manifest.xml` into PowerPoint (Windows WEF registry / Mac `wef` folder / PowerPoint on the Web upload).
4. Open **OpenUI Renderer** from the **Home** tab and follow **Setup → Preview → Generate**.

---

## 17 Local MCP Tools (`http://127.0.0.1:3444/mcp`)

`get_openui_spec` · `list_assets` · `set_style` · `apply_design_md` · `read_presentation` · `edit_slide_shapes` · `wait_for_prompt` · `get_pending_prompts` · `reply_to_powerpoint` · `ask_user_question` · `render_deck` · `render_versions` · `approve_version` · `patch_deck` · `clear_deck` · `get_deck_status` · `inspect_slides_visually`

---

## Attribution & Limitations

- **`chunk-filled` icons:** 641 icons from `hugohe3/ppt-master` (CC BY 4.0) — see `public/icons/THIRD_PARTY_NOTICES.md`.
- **Native collapsible PowerPoint Sections:** Applied via Windows COM (`src/bridge/windowsSections.ts`); Mac/Web fall back cleanly to slide tags and the task-pane section hopper.
- **Visual QA:** Cross-platform via Office.js `inspect_slides_visually` (zero Windows COM requirement).
