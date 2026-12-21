# Contributing to OpenUI for PowerPoint

Every anti-slop deck deserves better than cookie-cutter AI templates — and **anyone can fork, edit, extend, and improve this project** under the [MIT License](./LICENSE).

Pull requests, new design systems, palettes, icon packs, layout engines, and bug fixes are all warmly welcome!

---

## Quick Local Setup

```bash
git clone https://github.com/GodfreyPrince/openui-for-powerpoint.git
cd openui-for-powerpoint
npm install
npm test             # Run the Vitest suite (56 tests)
npm run typecheck    # Strict TypeScript check
npm run build        # Index 22,887 SVG icons + build dist/
npm run build:bridge # Bundle local HTTPS add-in & MCP server
npm run bridge       # Start add-in (https://localhost:3443) + MCP (http://127.0.0.1:3444/mcp)
```

---

## High-Impact Ways to Contribute

| Want to add... | Where to edit |
| --- | --- |
| **A new Design System / Era / Palette / Font Pairing** | `src/themes/designSystems.ts` + preview family in `src/themes/styleSpec.ts` |
| **Style-specific slide chrome & anti-bland-box components** | `src/layout/slideLayout.ts` & `src/renderer/designDecor.ts` |
| **Native OOXML / SVG / Office.js rendering upgrades** | `src/renderer/pptxSlideBuilder.ts` & `src/renderer/powerpointAdapter.ts` |
| **New OpenUI Lang components or strategist rules** | `src/library/components.ts` & `src/parser/streamParser.ts` |
| **Element anatomy arrows & direct-edit detection** | `src/renderer/anatomyOverlay.ts` & `src/renderer/editCapture.ts` |
| **Bundled SVG icon packs** | `scripts/build-icons.mjs` + attribution in `public/icons/THIRD_PARTY_NOTICES.md` |
| **Local CLI / API / MCP bridge tools** | `src/bridge/cliRunner.ts` & `src/bridge/mcpHandler.ts` |
| **3-Step Studio UI (Setup → Preview → Generate)** | `taskpane.html`, `src/taskpane/main.ts`, `src/taskpane/styles.css` |

---

## Ground Rules for PRs

1. **Zero AI slop:** Every new design system must look unmistakably distinct — real geometry, typography, icons, and rhythm, not just a recolor.
2. **100% native & editable:** Never replace editable shapes, text, charts, or tables with full-slide raster screenshots.
3. **Never commit secrets:** Keep API keys, tokens, and personal paths strictly out of source files.
4. **Stay green:** Run `npm test && npm run typecheck && npm run build && npm run build:bridge` before opening your PR.
5. **Respect licenses:** Document any third-party icon/asset attribution in `public/icons/THIRD_PARTY_NOTICES.md`.

---

## License

MIT — edit it, remix it, ship your own styles, and burn the chat.
