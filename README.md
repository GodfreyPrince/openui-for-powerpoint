<div align="center">

<img src="./docs/assets/hero-burn-the-chat.png" alt="OpenUI for PowerPoint — Burn The Chat Hero Banner" width="100%" />

<br /><br />

# BURN THE GENERIC SLIDE DECK FOREVER.

### **An open-source, anti-AI-slop [`OpenUI Lang`](https://github.com/thesysdev/openui) streaming renderer for Microsoft PowerPoint.**

*No sterile corporate boxes. No pedantic filler prose. No flat screenshots. No chat-window prison.*  
**100% native, editable PowerPoint shapes — streamed live via zero-dependency OOXML & Office.js.**

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/LICENSE-MIT%20OPEN%20SOURCE-FFC531?style=for-the-badge&logoColor=140D0A&labelColor=140D0A" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TRACK-RENDERER-FF4D1C?style=for-the-badge&labelColor=140D0A" alt="Renderer Track" />
  <img src="https://img.shields.io/badge/DESIGN%20SYSTEMS-24-FFC531?style=for-the-badge&labelColor=140D0A" alt="24 Design Systems" />
  <img src="https://img.shields.io/badge/SVG%20ICONS-22%2C887-FF4D1C?style=for-the-badge&labelColor=140D0A" alt="22,887 SVG Icons" />
  <img src="https://img.shields.io/badge/MCP%20TOOLS-17-FFC531?style=for-the-badge&labelColor=140D0A" alt="17 MCP Tools" />
  <img src="https://img.shields.io/badge/TESTS-56%2F56%20PASSING-22C55E?style=for-the-badge&labelColor=140D0A" alt="56/56 Tests Passing" />
</p>

[![M8ven Score](https://m8ven.ai/badge/mcp/godfreyprince-openui-for-powerpoint-7xt8cd?v=e954e97187f0abef70f119e75c17f188)](https://m8ven.ai/mcp/godfreyprince-openui-for-powerpoint-7xt8cd?s=readme)

<p>
  <a href="#-real-native-powerpoint-output"><strong>Real Output Gallery</strong></a> ·
  <a href="#-the-anti-ai-slop-manifesto"><strong>Anti-Slop Manifesto</strong></a> ·
  <a href="#-3-step-studio-workflow"><strong>3-Step Studio</strong></a> ·
  <a href="#-architecture-renderer-track"><strong>Architecture</strong></a> ·
  <a href="#-60-second-quick-start"><strong>Quick Start</strong></a> ·
  <a href="./CONTRIBUTING.md"><strong>Edit &amp; Contribute</strong></a>
</p>

</div>

---

## 🔥 The Anti-AI-Slop Manifesto

Every "AI slide generator" makes the exact same forgettable slop: generic blue rounded rectangles, copy-pasted ChatGPT headings like *"Key Takeaways"*, flat PNG images you can't edit, and your own data locked behind somebody else's monthly API bill.

**OpenUI for PowerPoint was built to kill that entire category.**

| Generic AI Slide Slop | OpenUI for PowerPoint |
| :--- | :--- |
| One sterile corporate box template in 5 boring recolors | **24 rebellious design systems across 12 visual eras** — neo-brutalism, Risograph zines, hand-drawn Rough.js sketchbooks, Classic Win95, CRT mainframes, Bauhaus, Swiss International, Japanese Ma, Tufte |
| Flat screenshots or locked web canvases you can't fix | **100% native editable PowerPoint shapes** via zero-dependency OOXML (`<asvg:svgBlip>`, real tables, vector icons, editable text) |
| Pedantic filler prose (*"leverage synergy to unlock value"*) | **Zero-ambiguity clarity interview** (4 tailored choices + **5th custom answer**, Back & editable Review) + Pyramid/Assertion-Evidence headline discipline |
| Blind prompting — pray it looks okay after 3 minutes | **Live 4-slide Preview** with curved **Label Elements** arrows on the slide, instant single-slide sync, **Undo / Reset All**, custom fonts & palettes, and per-section tuning |
| Ignores everything you touch in PowerPoint | **Two-way sync** — change any font, title color, card fill, or slide background in PowerPoint and **Custom User Preferences** captures & honors it |
| Locked to one vendor's paid API key | **Bring your own AI:** 7+ auto-detected local CLIs (`claude`, `gemini`, `codex`, `opencode` w/ **1,500+ models**, `cursor-agent`, `goose`, `lmstudio`), any OpenAI/Anthropic-compatible API key, ACP agents, or a live **17-tool MCP bridge** |
| Overlapping, overflowing broken slides | **Automatic cross-platform Visual QA** (`inspect_slides_visually` via Office.js) runs after streaming finishes — zero manual buttons |

---

## 🎨 Real Native PowerPoint Output

Every image below was rendered **directly inside Microsoft PowerPoint** from `@openuidev/lang-core` — zero mockups, zero Photoshop, zero flat-slide images.

| **Burn The Chat (Neo-Brutalist)** | **Risograph Zine (Soy-Ink Overprint)** |
| :---: | :---: |
| <img src="./docs/assets/slide-burn-the-chat.png" alt="Burn The Chat native PowerPoint slide" width="100%" /> | <img src="./docs/assets/slide-risograph.png" alt="Risograph Zine native PowerPoint slide" width="100%" /> |
| *Chunk-filled icons, hard offset shadows, warm cream & marigold* | *Crisp CMYK crosshairs, halftone dots & vivid overprint bars* |
| **Sketchbook Paper (Rough.js)** | **CRT Amber Mainframe (Terminal Era)** |
| <img src="./docs/assets/slide-sketchbook.png" alt="Sketchbook Paper Rough.js native PowerPoint slide" width="100%" /> | <img src="./docs/assets/slide-crt.png" alt="CRT Amber Mainframe native PowerPoint slide" width="100%" /> |
| *Hand-inked Rough.js frames, binder rings & highlighter wash* | *Phosphor telemetry glow, scanlines & monospace precision* |

---

## ⚡ 3-Step Studio Workflow

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/studio-preview.png" alt="OpenUI Preview step with live style switching and Rough.js slide" width="100%" />
      <p align="center"><strong>Step 2 · Preview (Fast Single-Slide Sync)</strong><br />Click any of 24 styles, toggle curved <strong>Label Elements</strong> arrows directly on the slide, tweak colors/fonts/eras with zero full-deck flicker, <strong>Undo / Reset All</strong>, add your own brand palettes &amp; fonts, or edit sections independently inside <strong>Preview All</strong>.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/studio-generate.png" alt="OpenUI Generate step with 4+1 Clarity Interview and Custom User Preferences" width="100%" />
      <p align="center"><strong>Step 3 · Generate (Clarity First + Two-Way Sync)</strong><br />Hit <strong>Generate Slides</strong> — answer crisp, topic-specific questions (<strong>4 choices + 5th custom answer</strong>, <strong>← Back</strong>, editable review), while <strong>Custom User Preferences</strong> captures your direct PowerPoint edits and streams native slides one by one.</p>
    </td>
  </tr>
</table>

1. **Setup** — Pick your local bridge port (default `3444`) and choose any auto-detected CLI (with model & reasoning selectors), API key + endpoint, custom stdin/stdout CLI, or external MCP agent (with copy-paste skill & wake-up nudge).
2. **Preview** — Explore 4 distinct icon-rich preview deck families (`bold`, `sketch`, `retro`, `editorial`) across **24 design systems**, **37 WCAG AA palettes**, **16 font pairings**, plus your own saved custom palettes & fonts.
3. **Generate** — Lock the thesis with zero ambiguity, stream each slide live onto PowerPoint's 16:9 canvas with Slide 1 focus lock, tweak via **Feedback**, and let automatic overlap/overflow QA polish the deck.

---

## 🏗️ Architecture (Renderer Track)

```mermaid
flowchart LR
    A["Your AI Engine\n(7+ Local CLIs · API Key · MCP)"] -->|Streams OpenUI Lang| B["@openuidev/lang-core\ncreateStreamingParser"]
    B --> C["16:9 Layout Engine\n24 Systems · 12 Eras · Rough.js"]
    C --> D["22,887 Bundled SVG Icons\nCHUNK Filled · Lucide · Tabler · PH · Brands"]
    D --> E["Zero-Dependency OOXML Builder\nSingle-Slide Insert + Focus Lock"]
    E --> F["Microsoft PowerPoint\n100% Native Editable Shapes"]
    F -.->|Custom User Preferences\n+ Cross-Platform Visual QA| A
```

- **Zero-dependency single-slide OOXML builder** (`src/renderer/pptxSlideBuilder.ts`): Generates schema-valid PPTX slide XML + `<asvg:svgBlip>` vector icons + `decor-layer` at `z=0` so every shape stays clickable and editable.
- **Instant diffed streaming** (`src/renderer/deckRenderer.ts`): Hash-diffs every slide so only changed slides redraw, keeping Slide 1 focus locked during multi-style or multi-version builds.
- **Two-way edit capture** (`src/renderer/editCapture.ts`): Reads `fontName`, `fontColor`, `fillColor`, and `backgroundColor` directly from PowerPoint shapes so human tweaks override AI defaults cleanly.
- **Cross-platform Visual QA** (`src/bridge/mcpHandler.ts`): Works on Windows, Mac, and Web via Office.js `inspect_slides_visually` (no mandatory Windows COM dependency).

---

## 🧩 Full Component Coverage (`@openuidev/lang-core`)

| OpenUI Component | Native PowerPoint Output |
| :--- | :--- |
| `Stack` | 16:9 slide container, vertical/horizontal flow, or asymmetric bento grid |
| `Title` | Display, serif, grotesk, or monospace headline + subtitle + emphasis marks (`underline`, `highlight`, `circle`, `box`, `bracket`) |
| `Card` | Style-native surface (hard shadow, Risograph overprint plate, Rough.js sketch, Win95 chrome, hairline rule) with semantic icon medallion |
| `Callout` | Icon-paired thesis band, sticker callout, or editorial pull-quote |
| `Metric` | Hero or ledger KPI card with semantic icon & trend delta (`▲`/`▼`) |
| `Table` | Native editable PowerPoint table (`shapes.addTable`) obeying active palette & `surfaceMode` |
| `BarChart` / `LineChart` | Editable native geometry bars, markers, gridlines, and callouts adapting to `editorial-rules` / `soft-tonal` / `swiss-grid` |
| `Steps` | Icon milestone timeline (Rough.js circles, brutalist badges, or architectural spine) |
| `List` | Styled icon/numbered editorial list |
| `Image` | Visual frame with centered semantic icon medallion |
| `Badge` / `Button` / `Divider` | Native accents, styled icon action pills, and crisp divider rules |

---

## 📝 Working OpenUI Lang Example

Copy this straight into **Brand DESIGN.md & Advanced Tools → OpenUI Lang Source** (or send it to `render_deck` over MCP):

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

## 🚀 60-Second Quick Start

```bash
git clone https://github.com/GodfreyPrince/openui-for-powerpoint.git
cd openui-for-powerpoint
npm install
npx office-addin-dev-certs install   # Trust local HTTPS cert (one time)
npm test                             # 56/56 Vitest tests green
npm run build && npm run build:bridge
npm run bridge                       # https://localhost:3443 + http://127.0.0.1:3444/mcp
```

Then sideload `manifest.xml` into Microsoft PowerPoint (Windows WEF, Mac `wef`, or PowerPoint on the Web) and open **OpenUI Renderer** from the **Home** tab.

---

## 🔌 17 Local MCP Tools (`http://127.0.0.1:3444/mcp`)

`get_openui_spec` · `list_assets` · `set_style` · `apply_design_md` · `read_presentation` · `edit_slide_shapes` · `wait_for_prompt` · `get_pending_prompts` · `reply_to_powerpoint` · `ask_user_question` · `render_deck` · `render_versions` · `approve_version` · `patch_deck` · `clear_deck` · `get_deck_status` · `inspect_slides_visually`

---

## 🛠️ Open Source — Fork It, Edit It, Remix It

This project is **100% open source under the [MIT License](./LICENSE)**. Anybody can fork it, edit styles, add new design systems, swap icon libraries, wire new CLI engines, or improve the OOXML renderer.

- Read **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the exact file map and PR checklist.
- Third-party icon attribution (`hugohe3/ppt-master` `chunk-filled`, CC BY 4.0) lives in [`public/icons/THIRD_PARTY_NOTICES.md`](./public/icons/THIRD_PARTY_NOTICES.md).
- Native collapsible PowerPoint Section headers apply via Windows COM (`src/bridge/windowsSections.ts`); Mac/Web fall back seamlessly to slide tags and the in-pane section hopper.

<div align="center">

<br />

**Stop settling for AI slide slop.**  
**Fork it. Break the template. Burn the chat.**

</div>
