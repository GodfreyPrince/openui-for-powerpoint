import { describe, expect, it } from "vitest";
import { DESIGN_MCP_SERVERS } from "../src/bridge/designMcp.ts";
import { layoutDeck } from "../src/layout/slideLayout.ts";
import { buildIconSvg, resolveSemanticIconName } from "../src/library/iconResolver.ts";
import { parseDeck } from "../src/parser/streamParser.ts";
import { buildAnatomyShapeSpecs } from "../src/renderer/anatomyOverlay.ts";
import { buildSlideDecorSvg } from "../src/renderer/designDecor.ts";
import { extractDirectPowerPointEdits } from "../src/renderer/editCapture.ts";
import { buildSingleSlidePptxBase64 } from "../src/renderer/pptxSlideBuilder.ts";
import {
  STYLE_PRESETS,
  registerCustomPalette,
  resolveStyleConfig,
} from "../src/themes/designSystems.ts";
import { buildPreviewSlides } from "../src/themes/styleSpec.ts";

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
    expect(risoStyle.eraId).toBe("riso");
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

    // Risograph cards, steps, and charts must NOT emit Rough.js sketchbook doodles
    const src = [
      'root = Stack([s1, s2])',
      's1 = Stack([t1, c1, st1], "vertical", "Pillars", "light", "ZINE")',
      't1 = Title("Sharp Offset Print", "Clean CMYK plates")',
      'c1 = Card("Layering", "Translucent ink registration.", [], true)',
      'st1 = Steps(["Ink", "Align", "Print"])',
      's2 = Stack([t2, ch2], "vertical", "Data", "light", "NUMBERS")',
      't2 = Title("Clean Chart Bars", "Crisp edges")',
      'ch2 = BarChart(["Q1", "Q2", "Q3"], [10, 20, 30], "Runs", "")',
    ].join("\n");
    const deck = layoutDeck(parseDeck(src).root, risoStyle);
    for (const sl of deck.slides) {
      expect(sl.shapes.some((s) => /(-rough|-sketch|sketch-badge)/i.test(s.id))).toBe(false);
    }
  });

  it("emits risograph KPI/callout icons, hero KPI icon, and enforces back/front layer metadata across all 24 presets", () => {
    const src = [
      'root = Stack([s1, s2, s3])',
      's1 = Stack([t1, kpis, c1], "vertical", "Overview", "dark", "ACME Q4")',
      't1 = Title("Acme Corp Q4 Review", "Quarterly briefing")',
      'kpis = Stack([m1, m2, m3], "horizontal")',
      'm1 = Metric("Revenue", "$48.2M", "+18%", "up")',
      'm2 = Metric("Gross Margin", "46.8%", "+2.1pp", "up")',
      'm3 = Metric("Retention", "96.4%", "+1.2pp", "up")',
      'c1 = Callout("All checks passed.", "Live Status", "success")',
      's2 = Stack([t2, ch2, lc2], "vertical", "Charts", "light", "DATA")',
      't2 = Title("Order & Trend", "Growth velocity")',
      'ch2 = BarChart(["Q1", "Q2", "Q3", "Q4"], [12, 18, 25, 31], "Orders", "")',
      'lc2 = LineChart(["Q1", "Q2", "Q3", "Q4"], [42, 44, 46, 47], "Margin", "%")',
      's3 = Stack([t3, row3], "vertical", "Pillars", "light", "STRATEGY")',
      't3 = Title("Strategic Pillars", "Execution focus")',
      'row3 = Stack([p1, p2], "horizontal")',
      'p1 = Card("Reliability", "Zero dropped slides.", [], true)',
      'p2 = Card("Speed", "Batched reads.", [], false)',
    ].join("\n");
    const parsed = parseDeck(src);
    expect(parsed.meta.errors).toEqual([]);

    for (const preset of STYLE_PRESETS) {
      const style = resolveStyleConfig({ presetId: preset.id });
      const deck = layoutDeck(parsed.root, style);
      expect(deck.slides.length).toBe(3);

      for (const slide of deck.slides) {
        const decor = slide.shapes.find((s) => s.kind === "svg" && s.id.endsWith("-decor-layer"));
        expect(decor && decor.kind === "svg" ? decor.layer : undefined, `${preset.id} s${slide.index} decor layer`).toBe("back");
        for (const s of slide.shapes) {
          expect(s.left).toBeGreaterThanOrEqual(-16);
          expect(s.top).toBeGreaterThanOrEqual(-16);
          expect(s.left + s.width).toBeLessThanOrEqual(990);
          expect(s.top + s.height).toBeLessThanOrEqual(550);
          if (s.kind === "svg") {
            expect(s.svg).not.toContain("currentColor");
            expect(s.svg).not.toContain("<pattern");
            expect(s.svg).not.toContain("foreignObject");
            if (/decor-layer|title-emphasis|-rough|-sketch/.test(s.id)) {
              expect(s.layer, `${preset.id} ${s.id} must be back`).toBe("back");
            }
            if (/-icon/.test(s.id)) {
              expect(s.layer, `${preset.id} ${s.id} must be front`).toBe("front");
            }
          }
        }
      }

      // Sharp brutalist styles must not emit roundedRect on cards/KPIs/charts
      if (["burn-the-chat", "retroui-yellow", "retroui-lavender", "boldkit-dot-matrix", "classic-win95"].includes(preset.id)) {
        for (const slide of deck.slides) {
          const puffy = slide.shapes.filter(
            (s) => s.kind === "roundedRect" && /metric|card|callout|barchart|linechart/.test(s.id),
          );
          expect(puffy, `${preset.id} had unexpected roundedRect: ${puffy.map((x) => x.id).join(",")}`).toEqual([]);
        }
      }
    }

    // Risograph must emit KPI icons (including Hero KPI) — Callout merges inside Hero card when KPI row has Callout
    const risoDeck = layoutDeck(parsed.root, resolveStyleConfig({ presetId: "risograph-zine" }));
    const risoIcons = risoDeck.slides[0].shapes.filter((s) => s.kind === "svg" && s.id.includes("-icon"));
    expect(risoIcons.length).toBeGreaterThanOrEqual(3);
    // And Slide 3 Cards must emit chunk/duotone icon medallions + Risograph offset circles
    const risoCardIcons = risoDeck.slides[2].shapes.filter((s) => s.kind === "svg" && s.id.includes("card-icon"));
    expect(risoCardIcons.length).toBe(2);
    expect(risoDeck.slides[2].shapes.some((s) => s.id.includes("card-medallion-bg"))).toBe(true);
    // Check Risograph callout title contrast on #FAF4E8
    const risoCalloutTitle = risoDeck.slides[0].shapes.find(
      (s) => s.kind === "textbox" && s.id.includes("callout-title"),
    );
    if (risoCalloutTitle && risoCalloutTitle.kind === "textbox") {
      expect(contrast(risoCalloutTitle.color, "#FAF4E8")).toBeGreaterThanOrEqual(3.6);
    }
  });

  it("registers external design MCP servers including neobrutalism and boldkit", () => {
    const ids = DESIGN_MCP_SERVERS.map((s) => s.id);
    expect(ids).toContain("neobrutalism");
    expect(ids).toContain("boldkit");
    expect(ids).toContain("getdesign");
  });

  it("builds a valid single-slide OOXML .pptx with decor-layer strictly at z=0, embedded SVGs, tables, and notes", () => {
    const src = [
      'root = Stack([s1])',
      's1 = Stack([t1, tbl], "vertical", "Benchmarks", "light", "REGIONAL")',
      't1 = Title("Regional hub benchmarks", "Q4 sample metrics")',
      'tbl = Table(["Region", "Margin"], [["North", "49%"], ["West", "47%"]], "Sample")',
    ].join("\n");
    const parsed = parseDeck(src);
    const style = resolveStyleConfig({ presetId: "burn-the-chat" });
    const deck = layoutDeck(parsed.root, style);
    const s0 = deck.slides[0];

    const b64 = buildSingleSlidePptxBase64(s0.shapes, s0.backgroundColor, ["Speaker note 1"]);
    const buf = Buffer.from(b64, "base64");
    expect(buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);

    const files = new Map<string, string>();
    let off = 0;
    while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
      const compSize = buf.readUInt32LE(off + 18);
      const nameLen = buf.readUInt16LE(off + 26);
      const extraLen = buf.readUInt16LE(off + 28);
      const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
      const dataStart = off + 30 + nameLen + extraLen;
      files.set(name, buf.subarray(dataStart, dataStart + compSize).toString("utf8"));
      off = dataStart + compSize;
    }

    const slideXml = files.get("ppt/slides/slide1.xml") ?? "";
    expect(slideXml).toContain("decor-layer");
    expect(slideXml).toContain("<a:tbl>");
    expect(slideXml).toContain("<asvg:svgBlip");
    expect(files.has("ppt/media/empty.png")).toBe(true);
    expect([...files.keys()].some((k) => k.startsWith("ppt/media/svg_") && k.endsWith(".svg"))).toBe(true);
    expect(files.get("ppt/notesSlides/notesSlide1.xml")).toContain("Speaker note 1");

    const decorPos = slideXml.indexOf("decor-layer");
    const titlePos = slideXml.indexOf("-title");
    const tablePos = slideXml.indexOf("<a:tbl>");
    expect(decorPos).toBeGreaterThan(0);
    expect(titlePos).toBeGreaterThan(decorPos);
    expect(tablePos).toBeGreaterThan(decorPos);
  });

  it("emits tight-bbox loopy-arrow anatomy pins and no-fill highlight rect for the big PowerPoint slide", () => {
    const src = [
      'root = Stack([s1])',
      's1 = Stack([t1, c1], "vertical", "Notes", "light", "NOTES")',
      't1 = Title("Quarterly highlights", "Subtitle text")',
      'c1 = Card("Reliability", "Zero dropped slides.", [], true)',
    ].join("\n");
    const parsed = parseDeck(src);
    const style = resolveStyleConfig({ presetId: "burn-the-chat" });
    const deck = layoutDeck(parsed.root, style);
    const shapes = buildAnatomyShapeSpecs(deck.slides[0], style, "title");

    expect(shapes.some((s) => s.id.endsWith("-anatomy-ruler"))).toBe(true);
    const hi = shapes.find((s) => s.id.endsWith("-anatomy-highlight-title"));
    expect(hi && hi.kind === "rect").toBe(true);
    if (hi && hi.kind === "rect") {
      expect(hi.fillColor).toBeUndefined();
      expect(hi.borderDash).toBe(true);
    }
    const pins = shapes.filter((s) => s.kind === "svg" && s.id.includes("-anatomy-pin-"));
    // Card-only slide skips "chart" pin (no floating dot over empty chrome!)
    expect(pins.length).toBe(5);
    expect(pins.some((p) => p.id.endsWith("-pin-chart"))).toBe(false);
    for (const pin of pins) {
      expect(pin.kind === "svg" && pin.layer).toBe("front");
      expect(pin.left).toBeGreaterThanOrEqual(0);
      expect(pin.top).toBeGreaterThanOrEqual(0);
      expect(pin.left + pin.width).toBeLessThanOrEqual(960);
      expect(pin.top + pin.height).toBeLessThanOrEqual(540);
      if (pin.kind === "svg") {
        expect(pin.svg).not.toContain("<marker");
        expect(pin.svg).not.toContain("currentColor");
        expect(pin.svg).toContain("<polygon points=");
      }
    }

    // Slide with a real chart emits the Data Chart pin too
    const chartDeck = layoutDeck(
      parseDeck(
        [
          'root = Stack([s1])',
          's1 = Stack([t1, ch1], "vertical", "Chart", "light", "DATA")',
          't1 = Title("Revenue Momentum", "H2 expansion")',
          'ch1 = BarChart(["Q1", "Q2", "Q3"], [12, 18, 25], "Sales", "")',
        ].join("\n"),
      ).root,
      style,
    );
    const chartShapes = buildAnatomyShapeSpecs(chartDeck.slides[0], style, "chart");
    expect(chartShapes.some((s) => s.id.endsWith("-anatomy-pin-chart"))).toBe(true);
    expect(chartShapes.some((s) => s.id.endsWith("-anatomy-highlight-chart"))).toBe(true);
  });

  it("honors custom colors, custom fonts, emphasisMark, eraId, and surfaceMode across bold and editorial styles", () => {
    const customPal = registerCustomPalette({
      name: "Ocean Test",
      canvasLight: "#F0F8FF",
      surface: "#DCEEFF",
      ink: "#0B1F3A",
      accent: "#0077CC",
    });
    const src = [
      'root = Stack([s1, s2, s3])',
      's1 = Stack([t1, kpis, c1], "vertical", "KPIs", "light", "TEST")',
      't1 = Title("Ocean Test Deck", "Custom style overrides")',
      'kpis = Stack([m1, m2], "horizontal")',
      'm1 = Metric("Revenue", "$9M", "+10%", "up")',
      'm2 = Metric("Margin", "45%", "+2%", "up")',
      'c1 = Callout("Note body", "Head", "info")',
      's2 = Stack([t2, ch2], "vertical", "Chart", "light", "DATA")',
      't2 = Title("Sales Trend", "Quarterly")',
      'ch2 = BarChart(["Q1", "Q2", "Q3"], [10, 20, 30], "Sales", "")',
      's3 = Stack([t3, p1, tbl], "vertical", "Card", "light", "PILLAR")',
      't3 = Title("Card & Table", "Testing overrides")',
      'p1 = Card("Focus", "Custom card fill", [], false)',
      'tbl = Table(["Col", "Val"], [["A", "1"], ["B", "2"]], "Cap")',
    ].join("\n");
    const root = parseDeck(src).root;

    // 1. Even burn-the-chat (which used to hardcode #FFC531/#140D0A/#FFF3E1) must honor custom overrides!
    const btcCustom = resolveStyleConfig({
      presetId: "burn-the-chat",
      paletteId: customPal.id,
      customTitleColor: "#CC1144",
      customCardColor: "#E8F8E8",
      customHeadingFont: "Montserrat",
      customBodyFont: "Inter",
      emphasisMark: "underline",
    });
    const btcDeck = layoutDeck(root, btcCustom);
    const tShape = btcDeck.slides[0].shapes.find((s) => s.kind === "textbox" && s.id.includes("-title"));
    expect(tShape && tShape.kind === "textbox" ? tShape.color : undefined).toBe("#CC1144");
    expect(tShape && tShape.kind === "textbox" ? tShape.fontFamily : undefined).toBe("Montserrat");
    const cardShape = btcDeck.slides[2].shapes.find((s) => s.id.includes("card-bg"));
    expect(cardShape && cardShape.kind !== "line" && cardShape.kind !== "table" && cardShape.kind !== "svg" ? cardShape.fillColor : undefined).toBe("#E8F8E8");
    expect(btcDeck.slides[0].shapes.some((s) => s.id.includes("title-emphasis"))).toBe(true);

    // 2. Switching eraId="sketchbook" on burn-the-chat must switch cards to Rough.js!
    const btcSketch = resolveStyleConfig({ presetId: "burn-the-chat", eraId: "sketchbook" });
    expect(layoutDeck(root, btcSketch).slides[2].shapes.some((s) => s.id.includes("card-rough"))).toBe(true);

    // 3. emphasisMark must render on kinfolk-editorial and risograph-zine too (not just sketchbook/brutalist!)
    for (const pid of ["kinfolk-editorial", "risograph-zine", "classic-win95"]) {
      const d = layoutDeck(root, resolveStyleConfig({ presetId: pid, emphasisMark: "circle" }));
      expect(d.slides[0].shapes.some((s) => s.id.includes("title-emphasis")), pid).toBe(true);
    }

    // 4. surfaceMode must visibly change BarChart frame & Table rules
    const edDeck = layoutDeck(root, resolveStyleConfig({ presetId: "kinfolk-editorial", surfaceMode: "editorial-rules" }));
    const grDeck = layoutDeck(root, resolveStyleConfig({ presetId: "kinfolk-editorial", surfaceMode: "swiss-grid" }));
    expect(edDeck.slides[1].shapes.some((s) => s.id.includes("barchart-card"))).toBe(false);
    expect(grDeck.slides[1].shapes.some((s) => s.id.includes("barchart-card"))).toBe(true);
    const edTbl = edDeck.slides[2].shapes.find((s) => s.kind === "table");
    const grTbl = grDeck.slides[2].shapes.find((s) => s.kind === "table");
    expect(edTbl && edTbl.kind === "table" ? edTbl.tableStyle?.minimalRules : undefined).toBe(true);
    expect(grTbl && grTbl.kind === "table" ? grTbl.tableStyle?.minimalRules : undefined).toBe(false);

    // 5. Bold / dark / riso / retro themes must ALSO switch BarChart frame when surfaceMode="editorial-rules"
    for (const pid of ["burn-the-chat", "risograph-zine", "classic-win95", "crt-terminal"]) {
      const ed = layoutDeck(root, resolveStyleConfig({ presetId: pid, surfaceMode: "editorial-rules" }));
      expect(ed.slides[1].shapes.some((s) => s.id.includes("barchart-card")), pid).toBe(false);
      expect(ed.slides[1].shapes.some((s) => s.id.includes("barchart-top-rule")), pid).toBe(true);
    }

    // 6. All-dark themes (crt-terminal) must honor customCanvas & customInk on dark slides
    const crtCustom = resolveStyleConfig({
      presetId: "crt-terminal",
      customCanvas: "#112233",
      customInk: "#EEFFEE",
      customCardColor: "#223344",
    });
    expect(crtCustom.palette.canvasDark).toBe("#112233");
    expect(crtCustom.palette.inkOnDark).toBe("#EEFFEE");
    expect(crtCustom.palette.surfaceDark).toBe("#223344");
  });

  it("produces distinct characteristic preview decks across style families", () => {
    const boldSlides = buildPreviewSlides(resolveStyleConfig({ presetId: "burn-the-chat" }));
    const sketchSlides = buildPreviewSlides(resolveStyleConfig({ presetId: "sketchbook-paper" }));
    const retroSlides = buildPreviewSlides(resolveStyleConfig({ presetId: "crt-terminal" }));
    const edSlides = buildPreviewSlides(resolveStyleConfig({ presetId: "kinfolk-editorial" }));

    expect(boldSlides).toHaveLength(4);
    expect(sketchSlides).toHaveLength(4);
    expect(retroSlides).toHaveLength(4);
    expect(edSlides).toHaveLength(4);

    const coverTitle = (s: typeof boldSlides[0]) =>
      s.shapes.find((sh) => sh.kind === "textbox" && sh.id.includes("-title"))?.kind === "textbox"
        ? (s.shapes.find((sh) => sh.kind === "textbox" && sh.id.includes("-title")) as { text: string }).text
        : "";
    const titles = new Set([
      coverTitle(boldSlides[0]),
      coverTitle(sketchSlides[0]),
      coverTitle(retroSlides[0]),
      coverTitle(edSlides[0]),
    ]);
    expect(titles.size).toBe(4);
    // Each family includes semantic icons in its preview cover
    expect(boldSlides[0].shapes.some((sh) => sh.id.includes("icon"))).toBe(true);
    expect(sketchSlides[0].shapes.some((sh) => sh.id.includes("step"))).toBe(true);
    expect(retroSlides[0].shapes.some((sh) => sh.id.includes("icon"))).toBe(true);
    expect(edSlides[0].shapes.some((sh) => sh.id.includes("icon"))).toBe(true);
  });

  it("captures direct user PowerPoint edits (font, title color, card fill, accent, background)", () => {
    const base = resolveStyleConfig({ presetId: "burn-the-chat" });
    const captured = extractDirectPowerPointEdits(
      {
        slideCount: 2,
        selectedSlideIndices: [0],
        selectedShapeIds: [],
        slides: [
          {
            index: 0,
            id: "s0",
            selected: true,
            backgroundColor: "#140D0A",
            shapes: [
              {
                id: "1",
                name: "openui:s0-title-3",
                type: "TextBox",
                left: 52,
                top: 80,
                width: 700,
                height: 50,
                text: "Edited Deck",
                fontName: "Playfair Display",
                fontColor: "#0055FF",
                isOpenUI: true,
              },
              {
                id: "2",
                name: "openui:s0-kicker-bar-1",
                type: "GeometricShape",
                left: 52,
                top: 40,
                width: 40,
                height: 4,
                fillColor: "#22AA55",
                isOpenUI: true,
              },
            ],
          },
          {
            index: 1,
            id: "s1",
            selected: false,
            backgroundColor: "#F2F7FB",
            shapes: [
              {
                id: "3",
                name: "openui:s1-card-bg-2",
                type: "GeometricShape",
                left: 52,
                top: 160,
                width: 260,
                height: 160,
                fillColor: "#E0EEFF",
                isOpenUI: true,
              },
            ],
          },
        ],
      },
      base,
    );
    expect(captured.hasEdits).toBe(true);
    expect(captured.patch.customHeadingFont).toBe("Playfair Display");
    expect(captured.patch.customTitleColor).toBe("#0055FF");
    expect(captured.patch.customAccent).toBe("#22AA55");
    expect(captured.patch.customCardColor).toBe("#E0EEFF");
    expect(captured.patch.customCanvas).toBe("#F2F7FB");
  });
});
