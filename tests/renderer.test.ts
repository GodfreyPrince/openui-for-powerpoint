import { describe, expect, it } from "vitest";
import { SAMPLE_DECK } from "../src/demo/sampleDeck.ts";
import { buildVersionGallery, composeApprovedDeck } from "../src/layout/versionGallery.ts";
import { StreamingDeckRenderer } from "../src/renderer/deckRenderer.ts";
import { MockPowerPointDriver } from "../src/renderer/powerpointAdapter.ts";
import { resolveStyleConfig } from "../src/themes/designSystems.ts";
import { STYLE_PREVIEW_DECK, buildPreviewSlides } from "../src/themes/styleSpec.ts";

describe("StreamingDeckRenderer with MockPowerPointDriver", () => {
  it("streams chunks sequentially and only redraws slides whose content changed", async () => {
    const driver = new MockPowerPointDriver();
    let latestSlides = 0;
    const renderer = new StreamingDeckRenderer({
      driver,
      throttleMs: 0,
      onStatus: (status) => {
        latestSlides = status.slideCount;
      },
    });

    const slide1Src = [
      "root = Stack([s1])",
      "s1 = Stack([t1])",
      't1 = Title("Slide One", "Initial")',
    ].join("\n");

    renderer.setSource(slide1Src, true);
    await renderer.flush();
    expect(driver.slides.length).toBe(1);
    expect(driver.slides[0].renderCount).toBe(1);

    const twoSlidesSrc = [
      "root = Stack([s1, s2])",
      "s1 = Stack([t1])",
      't1 = Title("Slide One", "Initial")',
      "s2 = Stack([t2])",
      't2 = Title("Slide Two", "Added later")',
    ].join("\n");

    renderer.setSource(twoSlidesSrc, true);
    await renderer.flush();
    expect(driver.slides.length).toBe(2);
    expect(driver.slides[0].renderCount).toBe(1);
    expect(driver.slides[1].renderCount).toBe(1);
    expect(latestSlides).toBe(2);
  });

  it("renders the entire sample demo deck via streaming chunks", async () => {
    const driver = new MockPowerPointDriver();
    const renderer = new StreamingDeckRenderer({ driver, throttleMs: 0 });

    const chunkSize = 90;
    for (let i = 0; i < SAMPLE_DECK.length; i += chunkSize) {
      const chunk = SAMPLE_DECK.slice(i, i + chunkSize);
      const isLast = i + chunkSize >= SAMPLE_DECK.length;
      renderer.pushChunk(chunk, isLast);
    }

    const finalLayout = await renderer.flush();
    expect(finalLayout.slides.length).toBe(5);
    expect(driver.slides.length).toBe(5);
    expect(driver.slides[2].shapes.some((s) => s.kind === "table")).toBe(true);

    await renderer.reset(true);
    expect(driver.clearCalls).toBe(1);
    expect(driver.slides.length).toBe(0);
  });

  it("renders a 5-version gallery and prunes unapproved slides cleanly when a version is approved", async () => {
    const driver = new MockPowerPointDriver();
    const renderer = new StreamingDeckRenderer({ driver, throttleMs: 0 });
    const gallery = buildVersionGallery({ openui: SAMPLE_DECK, versionCount: 5 });

    await renderer.renderPreparedLayout(
      { width: 960, height: 540, slides: gallery.combinedSlides },
      SAMPLE_DECK,
      { autoSelect: false },
    );
    expect(driver.slides.length).toBe(25);
    expect(driver.slides[5].tags?.OPENUI_VERSION).toBe(gallery.versions[1].versionId);

    const approved = composeApprovedDeck(gallery, {
      versionId: gallery.versions[1].versionId,
    });
    await renderer.renderPreparedLayout(approved, SAMPLE_DECK, { autoSelect: false });
    expect(driver.slides.length).toBe(5);
    expect(driver.selectedSlideIndex).toBe(0);
  });

  it("reads presentation shapes/tables and applies in-place edits, append, and redesign-selected", async () => {
    const driver = new MockPowerPointDriver();
    const renderer = new StreamingDeckRenderer({ driver, throttleMs: 0 });

    renderer.setSource(SAMPLE_DECK, true);
    await renderer.flush();
    expect(driver.slides.length).toBe(5);

    const snap = await renderer.readPresentation();
    expect(snap.slideCount).toBe(5);
    const titleShape = snap.slides[1].shapes.find((s) => s.id.includes("title"));
    const tableShape = snap.slides[2].shapes.find((s) => s.type === "table");
    expect(titleShape?.text).toContain("Quarterly Performance");
    expect(tableShape?.tableValues?.[0]?.[0]).toBe("Region");

    const editRes = await renderer.applySlideEdits(2, [
      { op: "update_table_cell", shapeId: tableShape!.id, row: 1, col: 2, text: "96.5%" },
      { op: "set_background", color: "#EFECE4" },
    ]);
    expect(editRes.applied).toBe(2);
    const afterSnap = await renderer.readPresentation();
    const updatedTable = afterSnap.slides[2].shapes.find((s) => s.id === tableShape!.id);
    expect(updatedTable?.tableValues?.[1]?.[2]).toBe("96.5%");
    expect(driver.slides[2].backgroundColor).toBe("#EFECE4");

    // Append mode preserves first 5 slides
    await renderer.reset(false, { startSlideIndex: 5, trimAfter: false });
    renderer.setSource('root = Stack([s6])\ns6 = Stack([t6])\nt6 = Title("Appendix")', true);
    await renderer.flush();
    expect(driver.slides.length).toBe(6);

    // Redesign-selected overwrites only slide 1 while preserving all other 5 slides
    await renderer.reset(false, {
      startSlideIndex: 1,
      trimAfter: false,
      clearAllExisting: true,
    });
    renderer.setSource('root = Stack([sr])\nsr = Stack([tr])\ntr = Title("Redesigned Slide Two")', true);
    await renderer.flush();
    expect(driver.slides.length).toBe(6);
    expect(driver.slides[1].shapes.some((s) => s.kind === "textbox" && s.text.includes("Redesigned Slide Two"))).toBe(true);
  });

  it("renders multi-style preview sections across distinct sequential slides without overwriting slides 0-3", async () => {
    const driver = new MockPowerPointDriver();
    const renderer = new StreamingDeckRenderer({ driver, throttleMs: 0 });
    const styleIds = ["burn-the-chat", "neobrutalism-sky", "kinfolk-editorial", "nocturne-gallery"];
    const gallery = buildVersionGallery({ openui: STYLE_PREVIEW_DECK, styleIds });

    await renderer.reset(false);
    for (const ver of gallery.versions) {
      await renderer.renderPreparedLayout(
        { width: 960, height: 540, slides: ver.slides },
        "",
        {
          startSlideIndex: ver.startSlideIndex,
          trimAfter: false,
          autoSelect: false,
          clearAllExisting: true,
        },
      );
    }

    expect(driver.slides.length).toBe(16);
    for (let i = 0; i < 16; i++) {
      expect(driver.slides[i].shapes.length).toBeGreaterThan(0);
    }
    const versionTags = [0, 4, 8, 12].map((i) => driver.slides[i].tags?.OPENUI_VERSION);
    expect(new Set(versionTags).size).toBe(4);

    // Also guard direct un-reindexed concatenation: startOffset + i must place slides 4..7 sequentially
    const driver2 = new MockPowerPointDriver();
    const renderer2 = new StreamingDeckRenderer({ driver: driver2, throttleMs: 0 });
    const sA = buildPreviewSlides(resolveStyleConfig({ presetId: "burn-the-chat" }));
    const sB = buildPreviewSlides(resolveStyleConfig({ presetId: "nocturne-gallery" }));
    await renderer2.renderPreparedLayout({ width: 960, height: 540, slides: [...sA, ...sB] }, "", {
      trimAfter: true,
      autoSelect: false,
      clearAllExisting: true,
    });
    expect(driver2.slides.length).toBe(8);
    expect(driver2.slides[0].backgroundColor).not.toBe(driver2.slides[4].backgroundColor);

    // Incoming slides must NOT steal focus away from the slide the user is viewing
    driver2.selectedSlideIndex = 2;
    await renderer2.renderPreparedLayout({ width: 960, height: 540, slides: sA }, "", {
      startSlideIndex: 8,
      trimAfter: false,
    });
    expect(driver2.slides.length).toBe(12);
    expect(driver2.selectedSlideIndex).toBe(2);
  });
});
