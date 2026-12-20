import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildBoldKitBadgeSvg,
  buildStandaloneRoughEmphasisSvg,
  roughEmphasisPaths,
  roughLinePaths,
  roughRectPaths,
} from "../src/renderer/sketchSvg.ts";
import { renderSlideSvg } from "../src/taskpane/svgPreview.ts";
import { parseDesignMd } from "../src/themes/designMdParser.ts";
import {
  COLOR_PALETTES,
  STYLE_ERAS,
  STYLE_PRESETS,
  TYPOGRAPHY_PAIRINGS,
  applyDarkModeFilter,
  contrastRatio,
  resolveEra,
  resolveStyleConfig,
} from "../src/themes/designSystems.ts";
import { parseStyleOverridePrompt } from "../src/themes/styleOverrideParser.ts";
import {
  ELEMENT_VOCABULARY,
  buildPreviewSlides,
  buildStylePromptSentence,
  describeStyleAnatomy,
} from "../src/themes/styleSpec.ts";

describe("Rebellion design stack (Era x Palette, YAML DESIGN.md, Rough.js)", () => {
  it("exposes 24 presets, 12 orthogonal eras, and VS Code palettes with chartSeries", () => {
    expect(STYLE_PRESETS.length).toBeGreaterThanOrEqual(24);
    expect(Object.keys(STYLE_ERAS).length).toBe(12);
    const ids = COLOR_PALETTES.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "neobrutalism-sky",
        "retroui-yellow",
        "boldkit-dot-matrix",
        "sketchbook-paper",
        "classic-win95",
        "dracula",
        "nord",
        "solarized-light",
        "catppuccin-mocha",
        "one-dark-pro",
      ]),
    );
    const draculaWin = resolveStyleConfig({
      presetId: "classic-win95",
      paletteId: "dracula",
      eraId: "classic-win",
    });
    expect(resolveEra(draculaWin).id).toBe("classic-win");
    expect(draculaWin.palette.id).toBe("dracula");
    expect(draculaWin.palette.chartSeries?.length).toBe(5);
  });

  it("keeps darkInvert disabled in resolveStyleConfig so contrast is never broken", () => {
    const darkHex = applyDarkModeFilter("#FDF7F1");
    expect(darkHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(darkHex).not.toBe("#FDF7F1");
    const safe = resolveStyleConfig({ presetId: "sketchbook-paper", darkInvert: true });
    expect(safe.darkInvert).toBe(false);
    expect(safe.palette.canvasLight).not.toBe(darkHex);
  });

  it("ships 37+ WCAG AA contrast palettes, 16 font pairings, and readable style prompt sentences", () => {
    expect(COLOR_PALETTES.length).toBeGreaterThanOrEqual(37);
    expect(Object.keys(TYPOGRAPHY_PAIRINGS).length).toBe(16);
    for (const p of COLOR_PALETTES) {
      expect(contrastRatio(p.ink, p.canvasLight), `${p.id} light ink/canvas`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.inkOnDark, p.canvasDark), `${p.id} dark ink/canvas`).toBeGreaterThanOrEqual(4.5);
    }
    const cfg = resolveStyleConfig({ presetId: "burn-the-chat", paletteId: "kyoto-matcha" });
    const sentence = buildStylePromptSentence(cfg, { customAccent: "#E04819" });
    expect(sentence).toContain("Burn The Chat");
    expect(sentence).toContain(cfg.palette.name);
    expect(sentence).toContain(cfg.typography.headingFont);
    expect(sentence).toContain("#E04819");
  });

  it("parses YAML frontmatter in DESIGN.md accurately (McKinsey light & Linear dark)", () => {
    const mckinsey = [
      "---",
      'name: McKinsey Analysis',
      "analyzedBy: getdesign.md",
      "description: Stark editorial consulting design language",
      "colors:",
      '  primary: "#2251ff"',
      '  deep-blue: "#051c2c"',
      '  ink: "#000000"',
      '  canvas: "#ffffff"',
      '  surface: "#f7f7f7"',
      '  hairline: "#e6e6e6"',
      '  error: "#d51f31"',
      "typography:",
      "  display:",
      "    fontFamily: McKinsey Sans",
      "---",
      "# McKinsey",
    ].join("\n");
    const m = parseDesignMd(mckinsey);
    expect(m.preset.coverMode).toBe("hero-dark");
    expect(m.palette.canvasLight).toBe("#FFFFFF");
    expect(m.palette.accent).toBe("#2251FF");
    expect(m.palette.danger).toBe("#D51F31");
    expect(m.preset.tagline).toContain("getdesign.md");

    const linear = [
      "---",
      "name: Linear-design-analysis",
      "description: A near-black product canvas",
      "colors:",
      '  primary: "#5e6ad2"',
      '  ink: "#f7f8f8"',
      '  canvas: "#010102"',
      '  surface-1: "#0f1011"',
      '  hairline: "#23252a"',
      "---",
    ].join("\n");
    const l = parseDesignMd(linear);
    expect(l.preset.coverMode).toBe("all-dark");
    expect(l.palette.canvasLight).toBe("#010102");
    expect(l.palette.accent).toBe("#5E6AD2");
  });

  it("parses natural-language Era, Palette, and Emphasis commands without darkInvert", () => {
    const res = parseStyleOverridePrompt(
      "sketchy with hachure bars, Kyoto Matcha palette, Franklin Gothic font, highlight headlines",
    );
    expect(res.patch.eraId).toBe("sketchbook");
    expect(res.patch.paletteId).toBe("kyoto-matcha");
    expect(res.patch.typographyId).toBe("classic-franklin");
    expect(res.patch.emphasisMark).toBe("highlight");
    expect(res.patch.darkInvert).toBeUndefined();
    expect(ELEMENT_VOCABULARY.length).toBeGreaterThanOrEqual(12);
  });

  it("generates deterministic Rough.js SVG paths, all 6 emphasis marks, and BoldKit badges", () => {
    const p1 = roughRectPaths({ x: 10, y: 10, w: 120, h: 60, fill: "#5294FF", seedKey: "card-1" });
    const p2 = roughRectPaths({ x: 10, y: 10, w: 120, h: 60, fill: "#5294FF", seedKey: "card-1" });
    expect(p1).toBe(p2);
    expect(p1).toContain("<path ");
    expect(roughLinePaths(0, 0, 100, 0, { seedKey: "ln-1" })).toContain("<path ");

    for (const kind of ["underline", "highlight", "circle", "box", "bracket", "strike-through"] as const) {
      expect(roughEmphasisPaths(kind, 10, 10, 140, 28, "#FF4D1C", kind)).toContain("<path ");
    }
    expect(buildStandaloneRoughEmphasisSvg("circle", 120, 30, "#0B74D5")).toContain("<svg ");
    for (const badge of ["burst", "star", "daisy", "sparkle", "orbit"] as const) {
      expect(buildBoldKitBadgeSvg(badge, 64, "#FFDB33", "#000000")).toContain("<svg ");
    }
  });

  it("renders SVG preview cleanly across every preset with anatomy overlay and loads 134-brand catalog", () => {
    for (const preset of STYLE_PRESETS) {
      const cfg = resolveStyleConfig({ presetId: preset.id });
      const slides = buildPreviewSlides(cfg);
      expect(slides.length).toBe(4);
      const svg = renderSlideSvg(slides[2], { showAnatomy: true, style: cfg });
      expect(svg).toContain("<svg");
      expect(describeStyleAnatomy(cfg).eraName.length).toBeGreaterThan(0);
    }

    const brandsPath = path.resolve(process.cwd(), "public/catalog/design-brands.json");
    const brands = JSON.parse(fs.readFileSync(brandsPath, "utf8")) as Array<{ slug: string }>;
    expect(brands.length).toBe(134);
  });
});
