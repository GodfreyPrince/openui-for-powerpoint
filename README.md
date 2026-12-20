# OpenUI for PowerPoint

An **OpenUI Lang** streaming renderer for **Microsoft PowerPoint** built as an Office.js task-pane add-in + local **MCP Server** (`http://127.0.0.1:3444/mcp`). Prompts typed inside PowerPoint are routed directly to your own connected AI or voice agent — **with zero API keys stored inside PowerPoint** — which streams **100% native, editable PowerPoint shapes** onto 16:9 widescreen slides in real time.

> Built for the **Burn The Chat OpenUI Buildathon (Renderer Track)** — designed to eliminate generic AI slide slop completely.

---

## Product Architecture

```text
Single-Panel Task Pane inside PowerPoint (Zero tabs · Zero API keys · Zero deck templates)
   │
   ├──▶ Automatic Intent Routing (from prompt + live slide/shape/selection context)
   ├──▶ Clarify First ("Grill Me"): 3-step narrowing brief + live MCP `ask_user_question`
   └──▶ Explore Distinct Styles: 5 or 10 design philosophies to Approve or Mix & Match
   │
   ▼ Local Bridge (`127.0.0.1:3444`) — Universal CLI / ACP / MCP Runner
   │   ├── 12 built-in CLIs (`claude`, `gemini`, `codex`, `copilot`, `opencode`, `cursor-agent`,
   │   │   `goose`, `aider`, `qwen`, `amp`, `kiro`, `llm`) + `ollama` & `lmstudio`
   │   ├── Universal **ACP** (`Agent Client Protocol`) stdio adapter (`gemini --acp`, `opencode acp`, etc.)
   │   ├── **Custom CLI** stdin/stdout command escape hatch (any tool: `aichat`, `mods`, `fabric`, scripts)
   │   ├── OOXML Slide ZIP Inspector (`src/bridge/ooxmlInspector.ts`) reads charts/SmartArt/notes
   │   └── Exposes 15 MCP tools for any external coding or voice agent
   │
   ▼ @openuidev/lang-core (`createStreamingParser` + `zod/v4` 17-component library)
   ▼ 16:9 Architectural Flow Layout Engine (`960×540pt`, 10 structural compositions)
   ▼ OfficePowerPointDriver (`PowerPoint.run` native shapes, table cells, in-place edits)
```

### Key Design Principles (Anti-Slop & Spec Conformance)
- **Universal zero-API-key execution inside PowerPoint:** Auto-detects 12 signed-in AI CLIs plus local `Ollama` / `LM Studio`, supports **any ACP (Agent Client Protocol) agent**, **any custom stdin/stdout CLI**, and keeps the 15-tool **MCP server** (`http://127.0.0.1:3444/mcp`) live in parallel.
- **Zero scope tabs — pure auto-routing:** Every prompt includes the live presentation snapshot (slides, shapes, tables, selection, plus OOXML charts/SmartArt/notes on the selected slide) so your agent automatically decides whether to edit existing shapes in place, redesign the selected slide, append slides, or create a new deck.
- **Reads & modifies existing presentations:** Inspects human-created text boxes, shapes, native tables (`table.values`), grouped shapes (`shape.group.shapes`), and OOXML charts/SmartArt/notes (`slide.exportAsBase64()`), supporting **in-place text/table/style edits**, **redesigning a selected slide**, or **appending** without touching prior slides.
- **Zero generic deck templates:** Every deck is bespoke. Users either **Clarify first** (locking audience, visual restraint, and slide depth in 3 quick steps before spending tokens) or **Explore 5 or 10 distinct design philosophies** organized into separate PowerPoint Sections, approving one or mixing individual slides across styles while automatically deleting everything unapproved.
- **10 Architectural Design Philosophies (Distinct Compositions, Not Recolors):**
  - `Kinfolk Editorial` · `Swiss International` (true 2-column asymmetric rail + 2×2 KPI wrap) · `Japanese Ma` (72pt negative space & whisper rules) · `Executive Strategy` · `Tufte Monograph` (archival newsprint, maximum data-ink) · `Nocturne Gallery` (all-dark matte obsidian + champagne brass) · `Bauhaus Constructivist` (primary geometric massing) · `Atelier Alabaster` · `Architect Blueprint` (corner registration marks & monospace folios) · `Nordic Monolith`.
- **100% Native Editable Shapes:** Uses `slide.shapes.addTextBox`, `addGeometricShape`, `addLine`, `addTable`, and `Office.CoercionType.XmlSvg` (22,246 bundled vector icons) — never full-slide raster screenshots.
- **Clean Modern Primitives:** Open-canvas ledger KPIs, horizontal booktabs tables, flat accent column charts, horizontal milestone timelines (no 2007 chevrons), editorial horizontal-rule pull-quotes (no AI left-stripe borders), and automatic default template placeholder removal.

---

## Component Mapping

| OpenUI Component | PowerPoint Native Output | Notes |
| --- | --- | --- |
| `Stack` | Slide container or nested vertical / horizontal / 2×2 grid | Top-level children become slides |
| `Title` | Composition-aware serif, grotesk, or monospace headline + subtitle | 2-col rail in Swiss International |
| `Text` / `BoldText` | Native text boxes (`15pt` body / `13pt` muted / `11pt` caption) | Auto-wrapped height estimation |
| `Card` | Editorial top-rule surface or sharp geometric block | Zero boxy slop |
| `Callout` | Horizontal-rule editorial pull-quote or matte tonal band | Zero vertical left-stripe cliché |
| `Metric` | Open-canvas ledger KPI with trend delta (`▲`/`▼`) | Hairline top rule + large numeral |
| `Table` | Native PowerPoint table (`shapes.addTable`) | Invisible vertical borders, right-aligned numbers |
| `BarChart` | Native column or horizontal bar rectangles + gridlines | Peak/latest bar highlighted |
| `LineChart` | Native baseline axis + drop stems + circle markers + callouts | Clamped axis labels |
| `List` | Editorial rule-separated list (`01` / `—`) | Crisp multi-row rhythm |
| `Steps` | Architectural horizontal milestone timeline (`ellipse` / `rect` nodes) | Replaces chevrons |
| `Divider` | Hairline `Straight` rule | Subtle separation |
| `Image` | Dashed architectural visual slot + caption | Native frame |
| `Button` / `Input` / `Form` | Clean native control shapes + speaker notes + live Task Pane action patch | Patches slide via `mergeStatements` |

---

## Local Setup & Commands

```bash
npm install
npm test         # Vitest suite (parser, 10-style layout, version gallery, renderer, 13-tool MCP bridge)
npm run typecheck
npm run build    # Builds 22,246 icons + emits production add-in into dist/
npm run build:bridge
npm run bridge   # Starts HTTPS add-in (https://localhost:3443) + local MCP (http://127.0.0.1:3444/mcp)
```

---

## External Agent MCP Tools (`http://127.0.0.1:3444/mcp` or `npm run mcp`)

1. `get_openui_spec` — Returns the OpenUI Lang syntax rules and all 17 component signatures.
2. `list_assets` — Lists all 10 design philosophies, palettes, typography pairings, and `explorePresets`.
3. `set_style` — Switches the active philosophy, density, or custom accent live.
4. `read_presentation` — Reads all slides, shapes, tables, groups, selection, plus OOXML-extracted charts, SmartArt labels, and speaker notes.
5. `edit_slide_shapes` — Updates existing human-made or OpenUI text, table cells, fills, bounds, or slide background in place.
6. `wait_for_prompt` — Long-polls for prompts sent from PowerPoint (including `mode`, `targetScope`, `versionCount`, `brief`, and `presentationContext`).
7. `get_pending_prompts` — Returns and clears queued PowerPoint prompts.
8. `reply_to_powerpoint` — Sends concise status notes back to the PowerPoint task pane.
9. `ask_user_question` — Pushes a contextual Grill-Me question into PowerPoint and awaits the user's answer.
10. `render_deck` — Streams or renders a bespoke OpenUI Lang deck (`replace`, `append`, or `selected`).
11. `render_versions` — Generates 5 or 10 styled versions for comparison.
12. `approve_version` — Retains one approved version or Mix & Match slide picks and deletes unapproved slides.
13. `patch_deck` — Applies incremental OpenUI Lang updates via `mergeStatements`.
14. `clear_deck` — Clears rendered shapes/slides back to a single blank canvas.
15. `get_deck_status` — Reports agent handshake, PowerPoint host connection, slide/shape counts, and active gallery count.

---

## Sideloading into PowerPoint

1. Generate & trust local Office dev certs once (`npx office-addin-dev-certs install`).
2. Build and start the bridge: `npm run build && npm run build:bridge && npm run bridge`.
3. Sideload `manifest.xml` (Windows WEF registry / Mac `wef` folder / PowerPoint on the Web upload).
4. Open **OpenUI Renderer** from PowerPoint's **Home** tab, grant local MCP permission, connect your agent, and start prompting cleanly inside PowerPoint.

---

## Honest Limitations

- **PowerPoint Sections via Office.js vs Windows COM:** Office.js `PowerPointApi` does not natively expose `presentation.sections`, so collapsible PowerPoint Section headers are applied via local Windows COM automation (`SectionProperties.AddBeforeSlide` in `src/bridge/windowsSections.ts`), while Mac/Web/Browser environments fall back gracefully to slide tags and interactive section navigation in the task pane.
- **Interactive Slide Controls (`Button`, `Input`, `Form`):** PowerPoint slides are static canvases; controls render as native shapes with speaker notes and become clickable live controls inside the task pane using `mergeStatements`.
- **Charts & Older Table Hosts:** `BarChart` and `LineChart` render as grouped native geometry so every element stays editable; hosts older than `PowerPointApi 1.8` fall back from `addTable` to a styled rectangle grid.
