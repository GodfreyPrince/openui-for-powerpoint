import { describe, expect, it } from "vitest";
import {
  assembleSlidesIntoDeck,
  isSurgicalEditIntent,
  namespaceSingleSlideOpenUi,
  parseMasterPlanJson,
  parseRecommendationsJson,
} from "../src/bridge/slideAssembler.ts";
import {
  auditPresentationSnapshot,
  auditSlideBoxes,
} from "../src/bridge/windowsVisualCheck.ts";
import { SLIDE_HEIGHT, SLIDE_WIDTH, layoutDeck } from "../src/layout/slideLayout.ts";
import { parseDeck } from "../src/parser/streamParser.ts";
import { renderSlideSvg } from "../src/taskpane/svgPreview.ts";
import { STYLE_PRESETS, resolveStyleConfig } from "../src/themes/designSystems.ts";
import { parseStyleOverridePrompt } from "../src/themes/styleOverrideParser.ts";
import {
  buildPreviewSlides,
  describeStyleAnatomy,
} from "../src/themes/styleSpec.ts";

describe("Zero-friction 4-step studio, X-Ray spec, overrides & slide-by-slide strategy", () => {
  it("lays out STYLE_PREVIEW_DECK to exactly 4 slides inside 960x540 across all 18 design philosophies", () => {
    expect(STYLE_PRESETS.length).toBe(24);
    for (const preset of STYLE_PRESETS) {
      const style = resolveStyleConfig({ presetId: preset.id });
      const slides = buildPreviewSlides(style);
      expect(slides.length).toBe(4);
      for (const slide of slides) {
        for (const shape of slide.shapes) {
          expect(shape.left).toBeGreaterThanOrEqual(0);
          expect(shape.top).toBeGreaterThanOrEqual(0);
          expect(shape.left + shape.width).toBeLessThanOrEqual(SLIDE_WIDTH + 1);
          expect(shape.top + shape.height).toBeLessThanOrEqual(SLIDE_HEIGHT + 1);
        }
      }
    }
  });

  it("accurately describes style anatomy and reflects custom overrides live", () => {
    const style = resolveStyleConfig({
      presetId: "burn-the-chat",
      customCanvas: "#FAF7F2",
      customAccent: "#059669",
      density: "airy",
      typographyId: "editorial-serif",
    });
    const spec = describeStyleAnatomy(style);
    expect(spec.canvasLight).toBe("#FAF7F2");
    expect(spec.accent).toBe("#059669");
    expect(spec.marginX).toBe(60);
    expect(spec.headingFont).toBe("Georgia");
    expect(spec.compositionLabel).toContain("Neo-Brutalist");
  });

  it("renders interactive Label Elements overlay callouts with curved SVG arrows when showAnatomy is enabled", () => {
    const style = resolveStyleConfig({ presetId: "burn-the-chat" });
    const slides = buildPreviewSlides(style);
    const plainSvg = renderSlideSvg(slides[1]);
    expect(plainSvg).not.toContain('class="anatomy-overlay"');

    const labeledSvg = renderSlideSvg(slides[1], { showAnatomy: true, style });
    expect(labeledSvg).toContain('class="anatomy-overlay"');
    expect(labeledSvg).toContain('marker-end="url(#el-arrow-');
    expect(labeledSvg).toContain('<path d="M ');
    expect(labeledSvg).toContain('data-element="title"');
    expect(labeledSvg).toContain('data-element="subtitle"');
    expect(labeledSvg).toContain('data-element="surface"');
    expect(labeledSvg).toContain('data-element="accent"');
    expect(labeledSvg).toContain('data-element="margin"');
    expect(labeledSvg).toContain("Title Text");
    expect(labeledSvg).toContain("Subtitle &amp; Body");
    expect(labeledSvg).toContain("Surface Card");
    expect(labeledSvg).toContain("Accent Bar");
    expect(labeledSvg).toContain("Footer &amp; Margin");
    expect(labeledSvg).toContain("data-tweak=");
    expect(labeledSvg).toContain(style.typography.headingFont);
    expect(labeledSvg).toContain(style.palette.accent);
    expect(labeledSvg).not.toContain("01 WHITESPACE");
    expect(labeledSvg).not.toContain("02 CANVAS");
  });

  it("parses natural-language style overrides for colors, hex codes, fonts, density, polarity, and surface mode", () => {
    const r1 = parseStyleOverridePrompt(
      "Warm ivory canvas, emerald accent #059669, Impact font, airy whitespace, all dark, hairline open canvas",
    );
    expect(r1.patch.customCanvas).toBe("#FAF7F2");
    expect(r1.patch.customAccent).toBe("#059669");
    expect(r1.patch.typographyId).toBe("brutalist-poster");
    expect(r1.patch.density).toBe("airy");
    expect(r1.patch.coverMode).toBe("all-dark");
    expect(r1.patch.surfaceMode).toBe("editorial-rules");
    expect(r1.appliedSummary.length).toBeGreaterThanOrEqual(5);

    const r2 = parseStyleOverridePrompt("switch to teenage engineering with crisp cobalt bars");
    expect(r2.patch.presetId).toBe("teenage-engineering");
    expect(r2.patch.customAccent).toBe("#1D4ED8");
  });

  it("parses MasterDeckPlan JSON including fenced output and honors fixed slide limits", () => {
    const fenced = [
      "```json",
      JSON.stringify({
        governingThesis: "Shift 60% of workloads locally to double gross margin.",
        scqa: {
          situation: "API inference spend grew 3x YoY.",
          complication: "Regional shipping delays rose during peak season.",
          question: "How do we lift on-time delivery without adding freight cost?",
          answer: "Rebalance inventory across four regional hubs.",
        },
        narrativeArc: "Peak bottleneck -> Regional hubs -> On-time recovery",
        slides: [
          {
            index: 0,
            role: "Cover",
            theme: "dark",
            kicker: "THESIS",
            assertionTitle: "Acme Corp lifts on-time delivery to 96.8%",
            analyticalAngle: "Lead with BLUF",
            evidencePlan: "Key delivery target and time horizon",
            visualArchetype: "cover",
          },
          {
            index: 1,
            role: "Performance",
            theme: "light",
            kicker: "PROOF",
            assertionTitle: "Quarterly revenue grew 14% after rebalancing",
            analyticalAngle: "Quantify shift",
            evidencePlan: "4-metric KPI bento",
            visualArchetype: "hero-bento-kpi",
          },
          {
            index: 2,
            role: "Roadmap",
            theme: "light",
            kicker: "PLAN",
            assertionTitle: "Three sprints migrate all eligible routes",
            analyticalAngle: "Execution plan",
            evidencePlan: "Milestone steps + owners",
            visualArchetype: "vertical-roadmap",
          },
        ],
      }),
      "```",
    ].join("\n");

    const plan = parseMasterPlanJson(fenced, 2);
    expect(plan).not.toBeNull();
    expect(plan!.slides.length).toBe(2);
    expect(plan!.scqa.complication).toContain("Regional shipping delays");
    expect(plan!.slides[1].visualArchetype).toBe("hero-bento-kpi");
  });

  it("safely namespaces colliding single-slide IDs without corrupting quoted strings and assembles valid multi-slide OpenUI", () => {
    const slide1 = [
      "root = Stack([s1])",
      's1 = Stack([t1, c1], "vertical", "Cover", "dark", "INTRO")',
      't1 = Title("Keep t1 and c1 untouched inside quotes", "Subtitle mentioning s1 literally")',
      'c1 = Callout("Verify c1 stays literal inside text.", "Thesis", "warning")',
    ].join("\n");

    const slide2 = [
      "root = Stack([s1])",
      's1 = Stack([t1, kpis], "vertical", "KPIs", "light", "METRICS")',
      't1 = Title("Margin expanded 6pp QoQ")',
      'kpis = Stack([m1, m2], "horizontal")',
      'm1 = Metric("Margin", "78%", "+6pp", "up")',
      'm2 = Metric("Cost", "$0.42", "-42%", "up")',
    ].join("\n");

    const slide3 = [
      "root = Stack([s1])",
      's1 = Stack([t1, tbl], "vertical", "Benchmarks", "light", "DATA")',
      't1 = Title("Three tiers balance cost and accuracy")',
      'tbl = Table(["Tier", "Cost"], [["Local", "$0.14"], ["Frontier", "$2.10"]], "Q4")',
    ].join("\n");

    const ns1 = namespaceSingleSlideOpenUi(slide1, 1)!;
    const ns2 = namespaceSingleSlideOpenUi(slide2, 2)!;
    const ns3 = namespaceSingleSlideOpenUi(slide3, 3)!;
    expect(ns1.rootId).toBe("s1");
    expect(ns2.rootId).toBe("s2");
    expect(ns3.rootId).toBe("s3");

    const assembled = assembleSlidesIntoDeck([ns1, ns2, ns3]);
    expect(assembled).toContain('"Keep t1 and c1 untouched inside quotes"');
    expect(assembled).toContain('"Verify c1 stays literal inside text."');
    expect(assembled).toContain("root = Stack([s1, s2, s3])");

    const parsed = parseDeck(assembled);
    expect(parsed.meta.errors).toEqual([]);
    expect(parsed.root).not.toBeNull();
  });

  it("parses critique recommendations JSON and routes surgical edit intents accurately", () => {
    const recs = parseRecommendationsJson(
      JSON.stringify({
        recommendations: [
          {
            id: "r1",
            category: "logic",
            title: "Tighten slide 2 causal link",
            rationale: "Title claims growth without naming driver.",
            applyPrompt: "Add the primary driver to slide 2 title and callout.",
          },
          {
            id: "r2",
            category: "data",
            title: "Add baseline units to table",
            rationale: "Readers need YoY comparison context.",
            applyPrompt: "Add a YoY column to the pricing table.",
          },
        ],
      }),
    );
    expect(recs.length).toBe(2);
    expect(recs[0].category).toBe("logic");

    expect(isSurgicalEditIntent("Change the number on slide 2 to 45%", 5, "auto")).toBe(true);
    expect(isSurgicalEditIntent("Redesign this slide", 5, "auto")).toBe(true);
    expect(isSurgicalEditIntent("Build a pitch deck for an AI hardware startup", 5, "auto")).toBe(
      false,
    );
    expect(isSurgicalEditIntent("Edit this slide", 0, "auto")).toBe(false);
    expect(isSurgicalEditIntent("Build a fresh deck", 5, "new_deck")).toBe(false);
  });

  it("keeps dense 5-slide executive decks strictly at 5 slides with zero bottom overflow or footer collision across all 18 styles", () => {
    const denseDeck = [
      "root = Stack([s1, s2, s3, s4, s5])",
      's1 = Stack([t1, c1], "vertical", "Cover", "dark", "QUARTERLY REVIEW")',
      't1 = Title("Regional hub rebalancing lifts delivery reliability and retail margins", "Q4 review across four distribution hubs and 84 retail locations")',
      'c1 = Callout("Moving fast-selling seasonal items closer to regional stores lifted on-time fulfillment to 96.8% while keeping freight cost flat year over year.", "Executive Summary", "warning")',
      's2 = Stack([t2, kpis, kn], "vertical", "Metrics", "light", "PERFORMANCE")',
      't2 = Title("Quarterly revenue climbed 14% as repeat wholesale orders accelerated across all regions", "October through December sample cohort")',
      'kpis = Stack([m1, m2, m3, m4], "horizontal")',
      'm1 = Metric("Revenue", "$12.4M", "+14% YoY", "up")',
      'm2 = Metric("Gross Margin", "46%", "+3.0pp YoY", "up")',
      'm3 = Metric("On-Time Rate", "96.8%", "+2.4pp", "up")',
      'm4 = Metric("Repeat Buyers", "64%", "+6pp YoY", "up")',
      'kn = Callout("Gains came from stocking high-velocity staples regionally while consolidating slower specialty SKUs at the central hub.", "Primary Driver", "success")',
      's3 = Stack([t3, tbl, tn], "vertical", "Regions", "light", "HUB BENCHMARKS")',
      't3 = Title("Four regional distribution hubs hit delivery SLAs with distinct product mixes")',
      'tbl = Table(["Hub", "Order Share", "Margin", "Primary Categories"], [["North Hub", "34%", "49%", "Apparel, footwear, winter essentials, accessories"], ["West Hub", "29%", "47%", "Outdoor gear, home goods, seasonal decor, tools"], ["Central Hub", "22%", "44%", "Wholesale replenishment, bulk staples, packaging"], ["East Hub", "15%", "43%", "Express direct orders, boutique displays, returns"], ["Overflow Depot", "<1%", "N/A", "Promotional peaks, clearance, disaster recovery"]], "Sample placeholder data — Acme Corp")',
      'tn = Callout("Cross-hub order splitting keeps delivery promises under two days during holiday demand peaks without air freight.", "Service Guardrail", "info")',
      's4 = Stack([t4, cards, cn], "vertical", "Trade-offs", "light", "RISK MATRIX")',
      't4 = Title("Three operational risks demand clear guardrails ahead of spring expansion")',
      'cards = Stack([ca, cb, cc], "horizontal")',
      'ca = Card("Stockout Risk", "Faster regional turnover requires tighter weekly reorder triggers across top-selling seasonal SKUs.", [], false)',
      'cb = Card("Dock Capacity", "Peak Monday deliveries strain loading bays without staggered carrier appointment windows.", [], true)',
      'cc = Card("Staffing Balance", "Temporary seasonal hires need standardized packing checklists to preserve low damage rates.", [], false)',
      'cn = Callout("Each risk maps to a monthly review owner in Operations before the Q1 Midwest hub launch.", "Mitigation Plan", "warning")',
      's5 = Stack([t5, steps, bullets], "vertical", "Execution", "light", "ROADMAP")',
      't5 = Title("Five-milestone rollout brings the Midwest hub online within twelve weeks")',
      'steps = Steps(["Inventory Audit", "Carrier Pilot", "Dock Scheduling", "Regional Hiring", "Full Launch"])',
      'bullets = List(["Operations owns weekly reorder thresholds and hub-level on-time delivery scorecards.", "Finance tracks realized freight savings against the annual distribution margin plan monthly.", "Store teams review customer backorder reports weekly to tune local safety stock levels.", "Safety completes warehouse equipment and dock procedure sign-offs before opening day."], true)',
    ].join("\n");

    const parsed = parseDeck(denseDeck);
    expect(parsed.meta.errors).toEqual([]);

    for (const preset of STYLE_PRESETS) {
      const style = resolveStyleConfig({ presetId: preset.id });
      const deck = layoutDeck(parsed.root, style);
      expect(deck.slides.length).toBe(5);
      for (const slide of deck.slides) {
        expect(slide.title ?? "").not.toContain("(cont.)");
        for (const shape of slide.shapes) {
          expect(shape.left).toBeGreaterThanOrEqual(0);
          expect(shape.top).toBeGreaterThanOrEqual(0);
          expect(shape.left + shape.width).toBeLessThanOrEqual(SLIDE_WIDTH + 1);
          expect(shape.top + shape.height).toBeLessThanOrEqual(SLIDE_HEIGHT + 1);
          const isChrome =
            /footer|folio-bg|vgrid|frame|corner|accent-bar|accent-block|monolith|grid|band|border|panel|rail-div|plate|side|bauhaus-(ochre|v|margin)|atelier-(mat|inner-mat)|bp-mark|brutal-(ember|bottom-ember|top|mark|dot|star)|acid-br|gum-(pink|bolt)|spunk-left|decor-layer|title-emphasis/.test(
              shape.id,
            );
          if (!isChrome) {
            expect(shape.top + shape.height).toBeLessThanOrEqual(496);
          }
        }
      }
    }
  });

  it("audits PowerPoint COM bounding boxes for text spill, pairwise overlap, footer collision, and ignores chrome", () => {
    const clean = auditSlideBoxes(0, 960, 540, [
      {
        name: "openui:s0-title-1",
        hasText: true,
        isTable: false,
        textSnippet: "Clean headline",
        left: 52,
        top: 40,
        width: 800,
        height: 48,
        boundHeight: 42,
      },
      {
        name: "openui:s0-footer-line",
        hasText: false,
        isTable: false,
        textSnippet: "",
        left: 52,
        top: 506,
        width: 856,
        height: 1,
      },
    ]);
    expect(clean).toEqual([]);

    const problematic = auditSlideBoxes(1, 960, 540, [
      {
        name: "openui:s1-callout-text",
        hasText: true,
        isTable: false,
        textSnippet: "Long wrapped callout text spilling out",
        left: 52,
        top: 180,
        width: 300,
        height: 60,
        boundHeight: 96,
      },
      {
        name: "openui:s1-table-1",
        hasText: false,
        isTable: true,
        textSnippet: "",
        left: 200,
        top: 200,
        width: 400,
        height: 320,
      },
      {
        name: "openui:s1-brutal-ember",
        hasText: false,
        isTable: false,
        textSnippet: "",
        left: 0,
        top: 380,
        width: 960,
        height: 160,
      },
    ]);
    expect(problematic.some((i) => i.includes("Text overflows box"))).toBe(true);
    expect(problematic.some((i) => i.includes("Overlap between"))).toBe(true);
    expect(problematic.some((i) => i.includes("enters footer zone"))).toBe(true);
    expect(problematic.some((i) => i.includes("brutal-ember"))).toBe(false);
  });

  it("audits cross-platform Office.js PresentationSnapshot (Windows/Mac/Web) with real PNG base64", () => {
    const res = auditPresentationSnapshot({
      slideCount: 1,
      slideWidth: 960,
      slideHeight: 540,
      selectedSlideIndices: [0],
      selectedShapeIds: [],
      slides: [
        {
          index: 0,
          id: "s1",
          selected: true,
          imageBase64: "iVBORw0KGgo=",
          shapes: [
            {
              id: "sh1",
              name: "openui:s0-title-1",
              type: "TextBox",
              left: 52,
              top: 38,
              width: 820,
              height: 44,
              text: "Cross-platform QA works on Mac & Web",
              isOpenUI: true,
            },
            {
              id: "sh2",
              name: "openui:s0-card-1",
              type: "TextBox",
              left: 52,
              top: 60,
              width: 400,
              height: 80,
              text: "Overlapping card body",
              isOpenUI: true,
            },
          ],
        },
      ],
    });
    expect(res.ok).toBe(true);
    expect(res.slideCount).toBe(1);
    expect(res.totalIssues).toBeGreaterThanOrEqual(1);
    expect(res.slides[0].pngBase64).toBe("iVBORw0KGgo=");
    expect(res.slides[0].issues.some((i) => i.includes("Overlap between"))).toBe(true);
  });
});
