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
          complication: "Gross margin compressed below 55%.",
          question: "How do we restore 75%+ margin without slowing UX?",
          answer: "Route routine steps to local quantized models.",
        },
        narrativeArc: "Cost crisis -> Tiered architecture -> Margin recovery",
        slides: [
          {
            index: 0,
            role: "Cover",
            theme: "dark",
            kicker: "THESIS",
            assertionTitle: "Local routing restores 78% gross margin",
            analyticalAngle: "Lead with BLUF",
            evidencePlan: "Key margin target and time horizon",
            visualArchetype: "cover",
          },
          {
            index: 1,
            role: "Economics",
            theme: "light",
            kicker: "PROOF",
            assertionTitle: "Unit cost dropped 42% after tiering",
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
    expect(plan!.scqa.complication).toContain("55%");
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
      's1 = Stack([t1, c1], "vertical", "Cover", "dark", "STRATEGIC REVIEW")',
      't1 = Title("Local tiered routing doubles gross margin while cutting P95 latency across every production squad", "Comprehensive Q4 2026 operational audit across 18 million live inference requests and four regional clusters")',
      'c1 = Callout("Moving 61% of predictable classification, extraction, and formatting traffic off frontier APIs saved $4.2M annualized with zero measurable drop in human evaluation accuracy across six benchmarks.", "Governing Thesis", "warning")',
      's2 = Stack([t2, kpis, kn], "vertical", "Unit Economics", "light", "MARGIN PROOF")',
      't2 = Title("Blended inference cost collapsed 42% as local models absorbed routine volume", "October through December 2026 cohort")',
      'kpis = Stack([m1, m2, m3, m4], "horizontal")',
      'm1 = Metric("Gross Margin", "78%", "+6.4pp QoQ", "up")',
      'm2 = Metric("Unit Cost / 1K", "$0.42", "-42% vs Q3", "up")',
      'm3 = Metric("P95 Latency", "390 ms", "-110 ms", "up")',
      'm4 = Metric("Local Share", "61%", "+18pp QoQ", "up")',
      'kn = Callout("Savings come directly from routing predictable prompts locally while keeping frontier capacity reserved for multi-step synthesis.", "Primary Driver", "success")',
      's3 = Stack([t3, tbl, tn], "vertical", "Routing Tiers", "light", "ARCHITECTURE")',
      't3 = Title("Three routing tiers match inference cost strictly to task complexity and SLA")',
      'tbl = Table(["Tier", "Traffic Share", "Cost / 1K Calls", "Primary Use Cases"], [["Fast Local 8B", "41%", "$0.09", "JSON parsing, tagging, classification, schema checks"], ["Mid Quantized 32B", "20%", "$0.24", "Structured extraction, single-slide drafts, summaries"], ["Balanced Cloud", "28%", "$0.62", "Multi-document comparison, policy drafting, edits"], ["Frontier Reasoning", "11%", "$2.10", "Novel strategy synthesis, deep critique, edge cases"], ["Human Escalation", "<1%", "N/A", "Legal sign-off, external board commitments, pricing"]], "Source: Q4 production telemetry warehouse")',
      'tn = Callout("Confidence-gated fallback automatically promotes uncertain local outputs within 120ms so users never see quality regressions.", "Quality Guardrail", "info")',
      's4 = Stack([t4, cards, cn], "vertical", "Trade-offs", "light", "RISK MATRIX")',
      't4 = Title("Three operational risks demand explicit guardrails before full rollout")',
      'cards = Stack([ca, cb, cc], "horizontal")',
      'ca = Card("Drift Risk", "Silent model regressions on niche prompts require nightly shadow evaluation against frozen golden datasets.", [], false)',
      'cb = Card("GPU Headroom", "Peak Monday traffic spikes saturate local nodes without burst autoscaling to cloud fallback tiers.", [], true)',
      'cc = Card("Ops Overhead", "Maintaining three quantized checkpoints adds CI time unless automated via one unified eval harness.", [], false)',
      'cn = Callout("Every risk maps to an automated gate owned by Platform Infra before GA cutover in February.", "Mitigation Gate", "warning")',
      's5 = Stack([t5, steps, bullets], "vertical", "Execution", "light", "ROADMAP")',
      't5 = Title("Five-milestone migration completes regional cutover within twelve weeks")',
      'steps = Steps(["Shadow Eval Gate", "Canary 10% US-East", "Auto-Fallback SLA", "EMEA & APAC Rollout", "Decommission Legacy"])',
      'bullets = List(["Platform Infra owns nightly golden-set regression alerts and latency SLO dashboards.", "Finance tracks realized per-1K savings against the $4.2M annualized margin target monthly.", "Product reviews escalated fallback prompts weekly to expand local router coverage safely.", "Security completes zero-retention audit for all regional quantized inference nodes."], true)',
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
            /footer|folio-bg|vgrid|frame|corner|accent-bar|accent-block|monolith|grid|band|border|panel|rail-div|plate|side|bauhaus-(ochre|v|margin)|atelier-(mat|inner-mat)|bp-mark|brutal-ember|acid-br|gum-pink|spunk-left/.test(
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
