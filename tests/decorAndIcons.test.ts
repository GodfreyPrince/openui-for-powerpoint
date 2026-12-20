import { describe, expect, it } from "vitest";
import { DESIGN_MCP_SERVERS } from "../src/bridge/designMcp.ts";
import { layoutDeck } from "../src/layout/slideLayout.ts";
import { buildIconSvg, resolveSemanticIconName } from "../src/library/iconResolver.ts";
import { parseDeck } from "../src/parser/streamParser.ts";
import { buildSlideDecorSvg } from "../src/renderer/designDecor.ts";
import { STYLE_PRESETS, resolveStyleConfig } from "../src/themes/designSystems.ts";

function lum(hex: string): number {
  const clean = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(a: string, b: string): number {
  const l1 = lum(a);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("Icons, style-faithful decor SVGs, sharp brutalist geometry & contrast", () => {
  it("generates PowerPoint-XmlSvg-safe decor SVGs across all 24 style presets", () => {
    for (const preset of STYLE_PRESETS) {
      const style = resolveStyleConfig({ presetId: preset.id });
      const svg = buildSlideDecorSvg({
        slideIndex: 1,
        isCover: false,
        dark: style.coverMode === "all-dark",
        style,
      });
      expect(svg, `Missing decor SVG for ${preset.id}`).toBeTruthy();
      expect(svg!).toContain("<svg");
      expect(svg!).not.toContain("<pattern");
      expect(svg!).not.toContain("currentColor");
      expect(svg!).not.toContain("foreignObject");
    }
  });

  it("maps domain labels to semantic icons and renders concrete-color SVGs", () => {
    expect(resolveSemanticIconName("Quarterly Revenue", "metric", "up")).toBe("trending-up");
    expect(resolveSemanticIconName("Gross Margin", "metric", "up")).toBe("percent");
    expect(resolveSemanticIconName("Retention", "metric", "up")).toBe("users");
    expect(resolveSemanticIconName("Reliability", "card")).toBe("shield-check");
    expect(resolveSemanticIconName("Security", "card")).toBe("lock");
    expect(resolveSemanticIconName("Watch", "callout", undefined, "warning")).toBe("alert-triangle");

    const svg = buildIconSvg(undefined, "#140D0A", 18, {
      fallbackText: "Quarterly Revenue",
      kind: "metric",
      trend: "up",
    });
    expect(svg).toBeTruthy();
    expect(svg!).toContain("#140D0A");
    expect(svg!).not.toContain("currentColor");
  });

  it("uses sharp rect geometry, icons, decor layer & readable light-canvas contrast in Burn The Chat", () => {
    const src = [
      'root = Stack([s1, s2])',
      's1 = Stack([t1, kpis, c1], "vertical", "Overview", "dark", "ACME CORP Q4")',
      't1 = Title("Acme Corp Q4 Review", "Verified live inside PowerPoint")',
      'kpis = Stack([m1, m2], "horizontal")',
      'm1 = Metric("Revenue", "$48.2M", "+18%", "up")',
      'm2 = Metric("Retention", "96.4%", "+1.2pp", "up")',
      'c1 = Callout("All checks passed.", "Live Status", "success")',
      's2 = Stack([t2, ch2], "vertical", "Orders", "light", "MOMENTUM")',
      't2 = Title("Quarterly Order Growth", "H2 expansion")',
      'ch2 = BarChart(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], [420, 560, 740, 980, 1310, 1680], "Orders", "")',
    ].join("\n");

    const parsed = parseDeck(src);
    expect(parsed.meta.errors).toEqual([]);
    const style = resolveStyleConfig({ presetId: "burn-the-chat" });
    const deck = layoutDeck(parsed.root, style);
    expect(deck.slides.length).toBe(2);

    const s0 = deck.slides[0];
    // No puffy roundedRect cards on sharp brutalist style
    const cardShapes0 = s0.shapes.filter((s) => /metric-(bg|shadow)|callout-(bg|shadow)/.test(s.id));
    expect(cardShapes0.length).toBeGreaterThanOrEqual(4);
    for (const sh of cardShapes0) {
      expect(sh.kind).toBe("rect");
    }
    // Live decor layer + KPI & Callout SVG icons emitted
    expect(s0.shapes.some((s) => s.kind === "svg" && s.id.endsWith("-decor-layer"))).toBe(true);
    expect(s0.shapes.filter((s) => s.kind === "svg" && s.id.includes("-icon-")).length).toBeGreaterThanOrEqual(3);

    // Light slide kicker & tallest bar value label must have strong contrast against cream canvas
    const s1 = deck.slides[1];
    const kicker = s1.shapes.find((s) => s.kind === "textbox" && s.id.includes("kicker"));
    expect(kicker && kicker.kind === "textbox").toBe(true);
    if (kicker && kicker.kind === "textbox") {
      expect(contrast(kicker.color, s1.backgroundColor)).toBeGreaterThanOrEqual(4.0);
    }
    const maxBarLabel = s1.shapes.find((s) => s.kind === "textbox" && s.id.includes("bar-val-5"));
    expect(maxBarLabel && maxBarLabel.kind === "textbox").toBe(true);
    if (maxBarLabel && maxBarLabel.kind === "textbox") {
      expect(contrast(maxBarLabel.color, s1.backgroundColor)).toBeGreaterThanOrEqual(4.0);
    }
  });

  it("emits Rough.js card SVGs for sketchbook-paper era", () => {
    const src = [
      'root = Stack([s1, s2])',
      's1 = Stack([t1], "vertical", "Cover", "light", "SKETCH")',
      't1 = Title("Whiteboard Sketch", "Hand-drawn layout")',
      's2 = Stack([t2, c1], "vertical", "Notes", "light", "NOTES")',
      't2 = Title("Sketch Mechanics", "Rough.js borders inside PowerPoint")',
      'c1 = Card("Key Idea", "Rough.js borders inside PowerPoint", [], true)',
    ].join("\n");
    const parsed = parseDeck(src);
    const style = resolveStyleConfig({ presetId: "sketchbook-paper" });
    const deck = layoutDeck(parsed.root, style);
    const s1 = deck.slides[1];
    expect(s1.shapes.some((s) => s.kind === "svg" && s.id.includes("card-rough"))).toBe(true);
    expect(s1.shapes.some((s) => s.kind === "svg" && s.id.includes("title-emphasis"))).toBe(true);
    expect(s1.shapes.some((s) => s.kind === "svg" && s.id.includes("card-icon"))).toBe(true);
  });

  it("keeps risograph-zine on halftone & CMYK registration decor instead of sketchbook spiral rings", () => {
    const risoStyle = resolveStyleConfig({ presetId: "risograph-zine" });
    const risoSvg = buildSlideDecorSvg({
      slideIndex: 1,
      isCover: false,
      dark: false,
      style: risoStyle,
    });
    expect(risoSvg).toBeTruthy();
    expect(risoSvg!).toContain("#FF48B0");
    expect(risoSvg!).toContain("#0078BF");
    expect(risoSvg!).not.toContain('cx="14"');
  });

  it("registers external design MCP servers including neobrutalism and boldkit", () => {
    const ids = DESIGN_MCP_SERVERS.map((s) => s.id);
    expect(ids).toContain("neobrutalism");
    expect(ids).toContain("boldkit");
    expect(ids).toContain("getdesign");
  });
});
