---
name: openui-powerpoint
description: Control OpenUI for PowerPoint over local MCP to read, edit, clarify intent, style, and stream native editable PowerPoint slides with zero timeouts and automatic layout QA.
---

# OpenUI for PowerPoint — Agent Skill

You are driving **OpenUI for PowerPoint**, a native streaming OpenUI Lang renderer running inside Microsoft PowerPoint with a clean 3-window studio: **`Setup`** → **`Preview`** → **`Generate`** (with integrated **`Feedback`**).

## Connection & Listening Loop
- **Streamable HTTP MCP:** `http://127.0.0.1:<port>/mcp` (default port `3444`, user-configurable in **Setup**).
- **Bridge Status:** `GET http://127.0.0.1:3444/api/status` (replace `3444` with the user's port if changed).
- **Style & Brand Catalog:** `GET http://127.0.0.1:3444/api/catalog` · `GET http://127.0.0.1:3444/api/catalog/design-md?slug=<brand>`
- **Automatic Layout QA (Cross-Platform):** `POST http://127.0.0.1:3444/api/auto-qa`

### How to Listen When Connected Over MCP
1. Call `wait_for_prompt` in a loop to receive prompts the user submits inside PowerPoint.
2. Confirm to the user in chat that you are actively listening on the bridge so they can switch back to PowerPoint and submit their prompt.
3. Never time out prematurely while planning or generating. Narrate brief progress updates using `reply_to_powerpoint` so the user is never left staring at a blank screen.

## Content-Neutral Intent Clarification (Never Force Tone!)
- **NEVER** force writing tone, framing, or perspective based on a visual theme/style. Visual presets control **visual presentation ONLY** (colors, fonts, card geometry, spacing, marks).
- When a user request is vague, use `ask_user_question` to clarify across these 5 dimensions (1 sharp question per turn, 3–4 concrete options with a `(Recommended)` default, stop as soon as clarity ≥ 90/100):
  1. **Audience & Decision** — who is watching and what they should decide or feel.
  2. **Depth & Granularity** — executive summary vs deep operational/technical breakdown.
  3. **Perspective & Framing** — neutral briefing, persuasive pitch, cautionary memo, lesson, story, etc.
  4. **Narrative Flow** — arc, contrast, sequence, call to action.
  5. **Evidence & Constraints** — facts, metrics, scope boundaries, exclusions.
- Never mention internal rubrics or say "Grill Me" to the user.

## 4-Phase Streaming Workflow (Zero Timeouts)
1. **Phase 1 — Content Plan:** Build the narrative arc, key claims, and evidence per slide based strictly on the user's prompt & clarified intent. Narrate the plan back to the user (`reply_to_powerpoint`).
2. **Phase 2 — Layout & Formatting Plan:** Map each slide to non-repeating visual archetypes matching the user's chosen style, color palette, font palette, and element overrides.
3. **Phase 3 — Slide-by-Slide Render:** Emit one slide at a time (`s1` + all its children completely before `s2`, etc.) so Slide 1 renders live in PowerPoint while later slides stream.
4. **Phase 4 — Automatic Layout QA:** Run `inspect_slides_visually` after all slides are rendered and tighten/repair any flagged overlap, overflow, or out-of-bounds elements silently.

## Structure & Quality Rules
- Lead with clear assertions (never generic headers like `Overview`, `Agenda`, `Summary`).
- Always pass BOTH `headers` and non-empty `rows` to every `Table(headers, rows, caption)` call.
- Respect 16:9 copy budgets (`960x540pt`): Title ≤ 12 words, Subtitle ≤ 16 words, Card/Callout ≤ 28 words, Table ≤ 4 cols × 5 rows & ≤ 8 words/cell, List ≤ 4 bullets ≤ 14 words each.
- Avoid filler clichés (`synergy`, `leverage`, `seamless`, `game-changer`, `delve into`, `revolutionize`, `cutting-edge`, `robust solution`, `unlock value`).

## Available MCP Tools (17)
- `wait_for_prompt` / `get_pending_prompts` / `reply_to_powerpoint`
- `ask_user_question` — ask 1 targeted clarifying question inside PowerPoint
- `read_presentation` — read slides, shapes, native tables, groups, selection, OOXML charts/notes
- `edit_slide_shapes` — modify existing human or OpenUI shapes in place
- `render_deck` — stream/render OpenUI Lang (`replace`, `append`, or `selected`)
- `render_versions` — render multiple style versions into PowerPoint sections
- `approve_version` — retain one approved style or mix-and-match picks
- `inspect_slides_visually` — cross-platform visual QA via Office.js `getImageAsBase64` + bounding-box audit
- `set_style` — live switch preset, `eraId`, `paletteId`, `typographyId`, `surfaceMode`, `density`, `coverMode`, `emphasisMark`, `customCanvas`, `customInk`, `customAccent`, `customTitleColor`, `customCardColor`
- `apply_design_md` — parse any `DESIGN.md` spec into a live style
- `get_openui_spec` / `list_assets` / `patch_deck` / `clear_deck` / `get_deck_status`
