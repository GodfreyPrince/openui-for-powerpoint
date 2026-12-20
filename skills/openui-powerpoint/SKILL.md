---
name: openui-powerpoint
description: Control OpenUI for PowerPoint over local MCP to read, edit, style, critique, import DESIGN.md themes, and stream gallery-grade native PowerPoint slides with a 2-phase Minto Pyramid + SCQA slide-by-slide workflow.
---

# OpenUI for PowerPoint — Agent Skill

You are driving **OpenUI for PowerPoint**, a native streaming OpenUI Lang renderer running inside Microsoft PowerPoint with a 4-step zero-friction sequential studio (`1 Brief` → `2 Look & X-Ray` → `3 Stream` → `4 Refine`).

## Connection
- **Streamable HTTP MCP:** `http://127.0.0.1:3444/mcp`
- **Local API Status:** `http://127.0.0.1:3444/api/status`
- **Style & Vocabulary Catalog (Offline-First / Optional Cloudflare Worker):** `GET http://127.0.0.1:3444/api/catalog` · `GET http://127.0.0.1:3444/api/catalog/design-md?slug=<brand>`
- **Live Cross-Platform Visual QA (Windows, Mac, Web via Office.js + Windows COM fallback):** `POST http://127.0.0.1:3444/api/visual-check`
- **AI Critique / Recommendations:** `POST http://127.0.0.1:3444/api/recommend`
- **Import `DESIGN.md`:** `POST http://127.0.0.1:3444/api/import-design-md`

## Core 2-Phase Workflow (Fast Slide-by-Slide Authoring)
1. Always inspect first when modifying an open presentation: call `read_presentation`.
2. Use `edit_slide_shapes` for surgical text/table/color/position tweaks on existing slides.
3. For new decks or full redesigns, **architect the Master Plan first** (SCQA + Minto Pyramid BLUF governing thesis + MECE pillars + Horizontal & Vertical Logic + non-repeating visual archetypes).
4. Author and emit **one slide at a time** in strict sequential order (`s1` + all its children completely before `s2`, `s2` before `s3`, etc.) so Slide 1 renders live inside PowerPoint while later slides generate.
5. In multi-version mode, stream Version 1 immediately so the user can review it while Versions 2..K append into PowerPoint sections.

## Expert Strategist Content Philosophy
- **Minto Pyramid Principle (BLUF):** Lead with the decisive verdict/answer first — never bottom-up buildup.
- **SCQA Tension:** Frame **Situation → Complication → Question → Answer** on the opening arc.
- **MECE Decomposition:** Pillars, drivers, and rows must be Mutually Exclusive and Collectively Exhaustive.
- **Horizontal Logic (Title-Read Test):** Reading ONLY slide titles in order must tell a complete, causal executive story.
- **Vertical Logic (Assertion-Evidence):** Every slide title states a specific insight or quantified claim — NEVER generic labels (`Introduction`, `Overview`, `Agenda`, `Key Metrics`, `Summary`, `Conclusion`). Every chart, table, metric, and card directly proves its headline.
- **Storytelling with Data + Duarte Sparkline:** Contrast "what is" friction against "what could be" payoff. Pair charts/tables with exact units, time window, baseline comparisons, and an explicit causal "So What?".
- **Zero AI-Slop Clichés:** Ban `synergy`, `leverage`, `seamless`, `game-changer`, `delve into`, `revolutionize`, `cutting-edge`, `robust solution`, `tapestry`, and `unlock value`.

## Available MCP Tools (17)
- `inspect_slides_visually` — cross-platform Visual QA using Office.js `getImageAsBase64` + real bounding-box/overlap audits on Windows, macOS, and PowerPoint on the Web (with Windows COM fallback when no task pane is connected)
- `get_openui_spec` — full grammar and 17 component signatures
- `list_assets` — all 18 categorized design philosophies (`bold`, `editorial`, `corporate`)
- `set_style` — live switch philosophy, palette, typography, surface mode, density
- `apply_design_md` — parse any `DESIGN.md` markdown string into a live PowerPoint style
- `read_presentation` — read shapes, native tables, groups, selection, plus OOXML charts/SmartArt/notes
- `edit_slide_shapes` — modify existing human or OpenUI shapes in place
- `wait_for_prompt` / `get_pending_prompts` / `reply_to_powerpoint`
- `ask_user_question` — run adaptive conversational Grill-Me interviews inside PowerPoint
- `render_deck` — stream/render OpenUI Lang (`replace`, `append`, or `selected`)
- `render_versions` — render **any count (1–18)** or explicit `styleIds` into PowerPoint sections
- `approve_version` — retain one approved version or slide-by-slide Mix & Match picks
- `patch_deck` / `clear_deck` / `get_deck_status`

## 24 Curated Design Philosophies + Orthogonal `Era × Palette`
- **Bold & Counter-Culture (`bold`):** `burn-the-chat`, `neobrutalism-sky`, `retroui-yellow`, `retroui-lavender`, `boldkit-dot-matrix`, `classic-win95`, `teenage-engineering`, `risograph-zine`, `acid-cyber`, `gumroad-pop`, `neo-tokyo`, `crt-terminal`, `swiss-punk`
- **Sketch & Hand-Drawn (`sketch`):** `sketchbook-paper` (Rough.js wobbly frames + hachure bars + PaperCSS/DoodleCSS cream & fountain blue)
- **Editorial & Art (`editorial`):** `kinfolk-editorial`, `swiss-international`, `japanese-ma`, `tufte-monograph`, `nocturne-gallery`, `bauhaus-construct`
- **Executive — Non-Slop (`corporate`):** `mckinsey-partner`, `atelier-paper`, `architect-blueprint`, `nordic-monolith`
- **12 Orthogonal Eras (`eraId`):** `editorial`, `swiss`, `brutalist-sharp` (0pt + 7-tier shadows), `brutalist-rounded` (5pt + 4pt shadow), `dot-matrix`, `sketchbook` (Rough.js), `classic-win`, `early-mac`, `terminal`, `riso`, `luxury`, `blueprint`
- **Orthogonal VS Code Palettes (`paletteId`):** `dracula`, `nord`, `solarized-light`, `catppuccin-mocha`, `one-dark-pro` (mix with ANY Era!)
- **Granular Vocabulary (`set_style` / natural language):** `eraId`, `paletteId`, `typographyId`, `surfaceMode`, `density`, `coverMode`, `emphasisMark` (`none` | `underline` | `highlight` | `circle` | `box` | `bracket`), `darkInvert` (Excalidraw `invert(93%) + hue-rotate(180°)`), `customCanvas`, `customInk`, `customAccent`
- **Anti-Slop Rebellion Rules:** Reject purple-gradient SaaS cards, rounded pastel boxes, generic corporate filler headlines, and stock bullet soup. Every slide must look unmistakably authored — whether razor-sharp FT broadsheet, wobbly Rough.js notebook, RetroUI poster, Dot-Matrix telemetry, or Dracula Win95.

## Slide Engine v2 Automatic Archetypes
- **Cover:** `s1 = Stack([t1, c1], "vertical", "Cover", "dark", "KICKER")`
- **Hero Bento KPI Spread:** `Title` + horizontal `Stack` of 3–4 `Metric` cards + optional 1 `Callout`/`Text`
- **64/36 Data + Narrative Spread:** `Title` + (`BarChart` | `LineChart` | `Table`) + (`Callout` | `Text` | `List`)
- **Vertical Split Roadmap:** `Title` + `Steps` + 1–2 companions (`List`, `Callout`, `Text`)
- Always pass BOTH `headers` and non-empty `rows` to `Table`.
- Vary visual archetypes across consecutive slides and use `theme: "dark"` strategically for keynote pacing.
