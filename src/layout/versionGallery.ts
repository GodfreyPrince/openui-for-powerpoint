import { parseDeck } from "../parser/streamParser.ts";
import {
  EXPLORE_10_STYLE_IDS,
  EXPLORE_5_STYLE_IDS,
  STYLE_PRESETS,
  findPreset,
  resolveStyleConfig,
} from "../themes/designSystems.ts";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  layoutDeck,
  type DeckLayout,
  type ShapeSpec,
  type SlidePlan,
} from "./slideLayout.ts";

export interface VersionSpecInput {
  styleId: string;
  label?: string;
  openui: string;
}

export interface VersionSectionPlan {
  versionId: string;
  index: number;
  styleId: string;
  styleName: string;
  tagline: string;
  accentColor: string;
  canvasColor: string;
  openui: string;
  startSlideIndex: number;
  slideCount: number;
  slides: SlidePlan[];
}

export interface VersionGalleryPlan {
  versions: VersionSectionPlan[];
  combinedSlides: SlidePlan[];
  slots: Array<{ slotIndex: number; title: string }>;
}

export interface SlideSelection {
  slotIndex: number;
  versionId: string;
}

function cloneSlideWithIndex(
  slide: SlidePlan,
  newIndex: number,
  oldIndex: number,
  extraMeta?: { versionId?: string; versionName?: string; slotIndex?: number },
): SlidePlan {
  const numStr = String(newIndex + 1).padStart(2, "0");
  const shapes: ShapeSpec[] = slide.shapes.map((shape) => {
    const cloned = { ...shape };
    if (cloned.id === `s${oldIndex}-footer` && cloned.kind === "textbox") {
      if (cloned.text.startsWith("[")) {
        cloned.text = `[${numStr}]`;
      } else if (cloned.text.startsWith("— ")) {
        cloned.text = `— ${numStr}`;
      } else {
        cloned.text = numStr;
      }
    }
    return cloned;
  });

  return {
    ...slide,
    index: newIndex,
    shapes,
    speakerNotes: [...slide.speakerNotes],
    interactiveControls: slide.interactiveControls.map((ctrl) => ({
      ...ctrl,
      slideIndex: newIndex,
    })),
    ...(extraMeta ?? {}),
  };
}

export function buildVersionGallery(options: {
  openui?: string;
  versionCount?: number;
  styleIds?: string[];
  variants?: VersionSpecInput[];
}): VersionGalleryPlan {
  const maxAvail = STYLE_PRESETS.length;
  const requestedCount =
    typeof options.versionCount === "number" && Number.isFinite(options.versionCount)
      ? Math.max(1, Math.min(maxAvail, Math.round(options.versionCount)))
      : 5;

  const pickedIds: string[] =
    options.styleIds && options.styleIds.length > 0
      ? options.styleIds.slice(0, maxAvail)
      : requestedCount === 5
        ? [...EXPLORE_5_STYLE_IDS]
        : requestedCount === 10
          ? [...EXPLORE_10_STYLE_IDS]
          : Array.from(
              new Set([
                ...EXPLORE_10_STYLE_IDS,
                ...STYLE_PRESETS.map((p) => p.id),
              ]),
            ).slice(0, requestedCount);

  const variantSpecs: VersionSpecInput[] =
    options.variants && options.variants.length > 0
      ? options.variants
      : pickedIds.map((styleId) => ({
          styleId,
          openui: options.openui ?? "",
        }));

  const versions: VersionSectionPlan[] = [];
  const combinedSlides: SlidePlan[] = [];
  let maxSlots = 0;

  for (let idx = 0; idx < variantSpecs.length; idx++) {
    const spec = variantSpecs[idx];
    const preset = findPreset(spec.styleId);
    const styleConfig = resolveStyleConfig({ presetId: preset.id });
    const parsed = parseDeck(spec.openui);
    const laidOut = layoutDeck(parsed.root, styleConfig);

    const versionId = `v${idx + 1}-${preset.id}`;
    const startSlideIndex = combinedSlides.length;

    const versionSlides: SlidePlan[] = laidOut.slides.map((slide, slotIdx) => {
      const globalIdx = startSlideIndex + slotIdx;
      return cloneSlideWithIndex(slide, globalIdx, slide.index, {
        versionId,
        versionName: spec.label || preset.name,
        slotIndex: slotIdx,
      });
    });

    combinedSlides.push(...versionSlides);
    if (versionSlides.length > maxSlots) {
      maxSlots = versionSlides.length;
    }

    versions.push({
      versionId,
      index: idx,
      styleId: preset.id,
      styleName: spec.label || preset.name,
      tagline: preset.tagline,
      accentColor: styleConfig.palette.accent,
      canvasColor:
        styleConfig.coverMode === "all-dark"
          ? styleConfig.palette.canvasDark
          : styleConfig.palette.canvasLight,
      openui: spec.openui,
      startSlideIndex,
      slideCount: versionSlides.length,
      slides: versionSlides,
    });
  }

  const baseSlides = versions[0]?.slides ?? [];
  const slots = Array.from({ length: maxSlots }, (_unused, slotIndex) => ({
    slotIndex,
    title: baseSlides[slotIndex]?.title || `Slide ${slotIndex + 1}`,
  }));

  return { versions, combinedSlides, slots };
}

export function buildSectionDescriptors(
  gallery: VersionGalleryPlan,
): Array<{ name: string; startSlide1Based: number }> {
  return gallery.versions
    .filter((v) => v.slideCount > 0)
    .map((v, idx) => ({
      name: `${String(idx + 1).padStart(2, "0")} ${v.styleName}`,
      startSlide1Based: v.startSlideIndex + 1,
    }));
}

export function composeApprovedDeck(
  gallery: VersionGalleryPlan,
  selection: { versionId?: string; slideSelections?: SlideSelection[] },
): DeckLayout {
  if (selection.slideSelections && selection.slideSelections.length > 0) {
    const picked: SlidePlan[] = [];
    const sorted = [...selection.slideSelections].sort((a, b) => a.slotIndex - b.slotIndex);
    for (const pick of sorted) {
      const version = gallery.versions.find((v) => v.versionId === pick.versionId);
      const sourceSlide = version?.slides[pick.slotIndex];
      if (!sourceSlide) continue;
      picked.push(
        cloneSlideWithIndex(sourceSlide, picked.length, sourceSlide.index, {
          versionId: version?.versionId,
          versionName: version?.styleName,
          slotIndex: pick.slotIndex,
        }),
      );
    }
    if (picked.length > 0) {
      return { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, slides: picked };
    }
  }

  const targetVersion =
    gallery.versions.find((v) => v.versionId === selection.versionId) ??
    gallery.versions[0];
  if (!targetVersion) {
    return { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, slides: [] };
  }

  const approvedSlides = targetVersion.slides.map((slide, idx) =>
    cloneSlideWithIndex(slide, idx, slide.index, {
      versionId: targetVersion.versionId,
      versionName: targetVersion.styleName,
      slotIndex: idx,
    }),
  );

  return {
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    slides: approvedSlides,
  };
}
