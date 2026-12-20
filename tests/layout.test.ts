import { describe, expect, it } from "vitest";
import { ANAZAO_BOARD_DECK } from "../src/demo/anazaoDeck.ts";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  layoutDeck,
} from "../src/layout/slideLayout.ts";
import {
  buildSectionDescriptors,
  buildVersionGallery,
  composeApprovedDeck,
} from "../src/layout/versionGallery.ts";
import { parseDeck } from "../src/parser/streamParser.ts";
import { STYLE_PRESETS, resolveStyleConfig } from "../src/themes/designSystems.ts";

describe("16:9 slide architectural layout engine", () => {
  it("lays out all 5 Anazao slides within 960x540 bounds without watermarks, chevrons, or left-stripe slop", () => {
    const parsed = parseDeck(ANAZAO_BOARD_DECK);
    const deck = layoutDeck(parsed.root);

    expect(deck.width).toBe(SLIDE_WIDTH);
    expect(deck.height).toBe(SLIDE_HEIGHT);
    expect(deck.slides.length).toBe(5);
    expect(deck.slides[0].backgroundColor).toBe("#1D2124");
    expect(deck.slides[1].backgroundColor).toBe("#F5F2EB");

    for (const slide of deck.slides) {
      expect(slide.shapes.length).toBeGreaterThan(0);
      for (const shape of slide.shapes) {
        expect(shape.left).toBeGreaterThanOrEqual(0);
        expect(shape.top).toBeGreaterThanOrEqual(0);
        expect(shape.left + shape.width).toBeLessThanOrEqual(SLIDE_WIDTH + 1);
        expect(shape.top + shape.height).toBeLessThanOrEqual(SLIDE_HEIGHT + 1);
        expect(shape.id).not.toContain("callout-bar");
        expect(shape.kind).not.toBe("chevron");
        if (shape.kind === "textbox") {
          expect(shape.text).not.toContain("OPENUI FOR POWERPOINT");
        }
      }
    }
  });

  it("arranges Slide 2 KPIs into an Asymmetric Hero Bento spread, Slide 4 into a 64/36 data-narrative split, and Slide 5 into a vertical roadmap spine", () => {
    const parsed = parseDeck(ANAZAO_BOARD_DECK);
    const deck = layoutDeck(parsed.root);
    const kpiSlide = deck.slides[1];

    const metricBgs = kpiSlide.shapes.filter((s) => s.id.includes("metric-bg"));
    expect(metricBgs.length).toBe(4);
    expect(metricBgs[0].left).toBe(52);
    expect(metricBgs[0].height).toBeGreaterThan(metricBgs[1].height);
    for (let i = 1; i < metricBgs.length; i++) {
      expect(metricBgs[i].left).toBeGreaterThan(metricBgs[0].left + metricBgs[0].width);
    }

    // Archetype B: BarChart on left, Callout narrative on right
    const adoptionSlide = deck.slides[3];
    const barFill = adoptionSlide.shapes.find((s) => s.id.includes("bar-fill-"));
    const calloutText = adoptionSlide.shapes.find((s) => s.id.includes("callout-text"));
    expect(barFill).toBeDefined();
    expect(calloutText).toBeDefined();
    expect(calloutText!.left).toBeGreaterThan(barFill!.left + barFill!.width);

    // Archetype C: Vertical milestone spine on left, action List on right
    const roadSlide = deck.slides[4];
    expect(roadSlide.shapes.some((s) => s.id.includes("steps-spine"))).toBe(true);
    const listItem = roadSlide.shapes.find((s) => s.id.includes("list-item-"));
    const stepNode = roadSlide.shapes.find((s) => s.id.includes("step-node-0"));
    expect(listItem).toBeDefined();
    expect(stepNode).toBeDefined();
    expect(listItem!.left).toBeGreaterThan(stepNode!.left + stepNode!.width);
  });

  it("emits native table, bar chart rects, timeline milestone nodes, and live interactive control for Button", () => {
    const parsed = parseDeck(ANAZAO_BOARD_DECK);
    const deck = layoutDeck(parsed.root);

    expect(deck.slides[2].shapes.some((s) => s.kind === "table")).toBe(true);
    expect(deck.slides[3].shapes.filter((s) => s.id.includes("bar-fill")).length).toBe(6);
    expect(deck.slides[4].shapes.filter((s) => s.id.includes("step-node-")).length).toBe(4);
    expect(deck.slides[4].interactiveControls.length).toBe(1);
    expect(deck.slides[4].interactiveControls[0].label).toBe("Approve Q1 Compute Budget");
    expect(deck.slides[4].speakerNotes.some((n) => n.includes("Approve Q1 Compute Budget"))).toBe(
      true,
    );
  });

  it("lays out all 18 distinct design philosophies cleanly within 16:9 bounds and varies geometry", () => {
    const parsed = parseDeck(ANAZAO_BOARD_DECK);
    expect(STYLE_PRESETS.length).toBe(24);

    for (const preset of STYLE_PRESETS) {
      const style = resolveStyleConfig({ presetId: preset.id });
      const deck = layoutDeck(parsed.root, style);
      expect(deck.slides.length).toBe(5);
      for (const slide of deck.slides) {
        for (const shape of slide.shapes) {
          expect(shape.left).toBeGreaterThanOrEqual(0);
          expect(shape.top).toBeGreaterThanOrEqual(0);
          expect(shape.left + shape.width).toBeLessThanOrEqual(SLIDE_WIDTH + 1);
          expect(shape.top + shape.height).toBeLessThanOrEqual(SLIDE_HEIGHT + 1);
        }
      }
    }

    const swiss = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "swiss-international" }),
    );
    expect(swiss.slides[1].shapes.some((s) => s.id.includes("swiss-rail-div"))).toBe(true);
    expect(swiss.slides[1].shapes.some((s) => s.kind === "table" && s.left === 320)).toBe(false);
    expect(swiss.slides[2].shapes.some((s) => s.kind === "table" && s.left === 320)).toBe(true);

    const ma = layoutDeck(parsed.root, resolveStyleConfig({ presetId: "japanese-ma" }));
    expect(ma.slides[2].shapes.find((s) => s.kind === "table")?.left).toBe(72);

    const nocturne = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "nocturne-gallery" }),
    );
    expect(nocturne.slides[1].backgroundColor).toBe("#121316");

    const tufte = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "tufte-monograph" }),
    );
    expect(tufte.slides[0].backgroundColor).toBe("#FAF6EE");

    const brutal = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "burn-the-chat" }),
    );
    expect(brutal.slides[1].backgroundColor).toBe("#FFF3E1");
    expect(brutal.slides[0].shapes.some((s) => s.id.includes("brutal-card-shadow"))).toBe(true);
    expect(brutal.slides[1].shapes.some((s) => s.id.includes("metric-shadow"))).toBe(true);
    expect(brutal.slides[2].shapes.find((s) => s.kind === "table")?.tableStyle?.headerBg).toBe(
      "#140D0A",
    );

    const riso = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "risograph-zine" }),
    );
    expect(
      riso.slides[0].shapes.some(
        (s) => s.kind === "rect" && typeof s.fillTransparency === "number" && s.fillTransparency > 0,
      ),
    ).toBe(true);

    const acid = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "acid-cyber" }),
    );
    expect(acid.slides[1].backgroundColor).toBe("#070709");

    const gum = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "gumroad-pop" }),
    );
    expect(gum.slides[0].shapes.some((s) => s.id.includes("gum-card-shadow"))).toBe(true);

    const crt = layoutDeck(
      parsed.root,
      resolveStyleConfig({ presetId: "crt-terminal" }),
    );
    expect(crt.slides[1].backgroundColor).toBe("#0B0E0C");
  });

  it("builds 5-version and 10-version PowerPoint galleries and supports single approval + Mix & Match", () => {
    const gallery5 = buildVersionGallery({ openui: ANAZAO_BOARD_DECK, versionCount: 5 });
    expect(gallery5.versions.length).toBe(5);
    expect(gallery5.combinedSlides.length).toBe(25);
    const sections = buildSectionDescriptors(gallery5);
    expect(sections.map((s) => s.startSlide1Based)).toEqual([1, 6, 11, 16, 21]);

    const approvedSingle = composeApprovedDeck(gallery5, {
      versionId: gallery5.versions[1].versionId,
    });
    expect(approvedSingle.slides.length).toBe(5);
    expect(approvedSingle.slides[0].versionId).toBe(gallery5.versions[1].versionId);

    const mixed = composeApprovedDeck(gallery5, {
      slideSelections: [
        { slotIndex: 0, versionId: gallery5.versions[0].versionId },
        { slotIndex: 1, versionId: gallery5.versions[1].versionId },
        { slotIndex: 2, versionId: gallery5.versions[4].versionId },
      ],
    });
    expect(mixed.slides.length).toBe(3);
    expect(mixed.slides[0].index).toBe(0);
    expect(mixed.slides[1].versionId).toBe(gallery5.versions[1].versionId);
    expect(mixed.slides[2].backgroundColor).toBe("#121316");

    const gallery10 = buildVersionGallery({ openui: ANAZAO_BOARD_DECK, versionCount: 10 });
    expect(gallery10.versions.length).toBe(10);
    expect(gallery10.combinedSlides.length).toBe(50);

    const gallery3 = buildVersionGallery({
      openui: ANAZAO_BOARD_DECK,
      styleIds: ["burn-the-chat", "teenage-engineering", "risograph-zine"],
    });
    expect(gallery3.versions.length).toBe(3);
    expect(gallery3.combinedSlides.length).toBe(15);
    expect(STYLE_PRESETS.every((p) => ["bold", "sketch", "editorial", "corporate"].includes(p.category))).toBe(
      true,
    );
  });

  it("rolls over to a continuation slide on vertical overflow", () => {
    const longDeck = [
      "root = Stack([s1])",
      "s1 = Stack([t1, b1, b2, b3, b4, b5, b6])",
      't1 = Title("Dense Slide")',
      'b1 = Callout("Block one with detailed context.", "One", "info")',
      'b2 = Callout("Block two with detailed context.", "Two", "info")',
      'b3 = Callout("Block three with detailed context.", "Three", "info")',
      'b4 = Callout("Block four with detailed context.", "Four", "info")',
      'b5 = Callout("Block five with detailed context.", "Five", "info")',
      'b6 = Callout("Block six with detailed context.", "Six", "info")',
    ].join("\n");

    const parsed = parseDeck(longDeck);
    const deck = layoutDeck(parsed.root);
    expect(deck.slides.length).toBeGreaterThan(1);
    expect(deck.slides[1].title).toContain("(cont.)");
  });

  it("renders LineChart and Form fallback cleanly", () => {
    const src = [
      "root = Stack([s1])",
      "s1 = Stack([t1, lc, frm])",
      't1 = Title("Trend & Intake")',
      'lc = LineChart(["Q1", "Q2", "Q3", "Q4"], [10, 22, 35, 58], "Velocity", "x")',
      'frm = Form("Follow-up", ["Owner", "Target Date"], "Log Action")',
    ].join("\n");

    const parsed = parseDeck(src);
    expect(parsed.meta.errors).toEqual([]);
    const deck = layoutDeck(parsed.root);
    expect(deck.slides.length).toBe(1);
    expect(deck.slides[0].shapes.some((s) => s.id.includes("line-seg"))).toBe(true);
    expect(deck.slides[0].interactiveControls[0].kind).toBe("form");
    expect(deck.slides[0].speakerNotes[0]).toContain("Follow-up");
  });
});
