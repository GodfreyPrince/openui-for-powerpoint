import type { StylePatchPayload } from "../bridge/mcpHandler.ts";
import type { DeckStyleConfig } from "../themes/designSystems.ts";
import type { PresentationSnapshot } from "./powerpointAdapter.ts";

export interface CapturedPowerPointEdits {
  patch: StylePatchPayload;
  summaryItems: string[];
  hasEdits: boolean;
}

function normHex(val?: string): string | undefined {
  if (!val) return undefined;
  const clean = val.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toUpperCase();
  }
  return undefined;
}

function sameColor(a?: string, b?: string): boolean {
  const na = normHex(a);
  const nb = normHex(b);
  return Boolean(na && nb && na === nb);
}

function sameFont(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Detects direct visual edits the user made inside Microsoft PowerPoint
 * (e.g., changing a Title font or color, editing a card fill, changing slide background,
 * or recoloring an accent bar) so the next Generate / Feedback pass honors them!
 */
export function extractDirectPowerPointEdits(
  snapshot: PresentationSnapshot | undefined,
  currentStyle: DeckStyleConfig,
): CapturedPowerPointEdits {
  const patch: StylePatchPayload = {};
  const summaryItems: string[] = [];
  if (!snapshot || !snapshot.slides || snapshot.slides.length === 0) {
    return { patch, summaryItems, hasEdits: false };
  }

  const pal = currentStyle.palette;
  const typ = currentStyle.typography;
  const shapes = snapshot.slides.flatMap((sl) =>
    sl.shapes.filter((sh) => sh.isOpenUI && !/anatomy-|decor-layer|watermark/i.test(sh.name)),
  );

  // 1. Heading font & title color (skip brutalist-dark cover where title color contrasts bg)
  const titleShape =
    shapes.find((s) => /-title(-\d+)?$/i.test(s.name) && (s.fontName || s.fontColor)) ??
    shapes.find((s) => /card-title/i.test(s.name) && (s.fontName || s.fontColor));
  if (titleShape) {
    if (titleShape.fontName && !sameFont(titleShape.fontName, typ.headingFont)) {
      patch.customHeadingFont = titleShape.fontName.trim();
      summaryItems.push(`Heading font → ${patch.customHeadingFont}`);
    }
    const tCol = normHex(titleShape.fontColor);
    const expectedTitleCols = [pal.ink, pal.inkOnDark, currentStyle.customTitleColor];
    if (tCol && !expectedTitleCols.some((c) => sameColor(tCol, c))) {
      patch.customTitleColor = tCol;
      summaryItems.push(`Title color → ${tCol}`);
    }
  }

  // 2. Body font & body ink color
  const bodyShape =
    shapes.find((s) => /-subtitle(-\d+)?$/i.test(s.name) && (s.fontName || s.fontColor)) ??
    shapes.find((s) => /card-body|callout-text/i.test(s.name) && (s.fontName || s.fontColor));
  if (bodyShape) {
    if (bodyShape.fontName && !sameFont(bodyShape.fontName, typ.bodyFont)) {
      patch.customBodyFont = bodyShape.fontName.trim();
      summaryItems.push(`Body font → ${patch.customBodyFont}`);
    }
    const bCol = normHex(bodyShape.fontColor);
    const expectedInkCols = [pal.ink, pal.inkSecondary, pal.muted, pal.inkOnDark, pal.mutedOnDark];
    if (bCol && !expectedInkCols.some((c) => sameColor(bCol, c))) {
      patch.customInk = bCol;
      summaryItems.push(`Body color → ${bCol}`);
    }
  }

  // 3. Card / Metric / Callout surface fill color
  const cardShape = shapes.find(
    (s) => /(card-bg|metric-bg|callout-bg)(-\d+)?$/i.test(s.name) && s.fillColor,
  );
  if (cardShape?.fillColor) {
    const cFill = normHex(cardShape.fillColor);
    const expectedCardCols = [
      pal.surface,
      pal.surfaceAlt,
      pal.surfaceDark,
      pal.canvasLight,
      pal.canvasDark,
      pal.accent,
      pal.accentTint,
      currentStyle.customCardColor,
    ];
    if (cFill && !expectedCardCols.some((c) => sameColor(cFill, c))) {
      patch.customCardColor = cFill;
      summaryItems.push(`Card fill → ${cFill}`);
    }
  }

  // 4. Accent bar / pill fill color
  const accentShape = shapes.find(
    (s) => /(kicker-bar|kicker-pill|accent-bar|metric-bar)(-\d+)?$/i.test(s.name) && s.fillColor,
  );
  if (accentShape?.fillColor) {
    const aFill = normHex(accentShape.fillColor);
    const expectedAccents = [pal.accent, pal.accentBright, pal.ink, pal.danger, pal.success];
    if (aFill && !expectedAccents.some((c) => sameColor(aFill, c))) {
      patch.customAccent = aFill;
      summaryItems.push(`Accent → ${aFill}`);
    }
  }

  // 5. Light slide background color (prefer content slide 2+ if present)
  const contentSlideBg =
    snapshot.slides.find((sl, i) => i > 0 && sl.backgroundColor)?.backgroundColor ??
    snapshot.slides.find((sl) => sl.backgroundColor)?.backgroundColor;
  const bgHex = normHex(contentSlideBg);
  if (bgHex && !sameColor(bgHex, pal.canvasLight) && !sameColor(bgHex, pal.canvasDark)) {
    patch.customCanvas = bgHex;
    summaryItems.push(`Slide background → ${bgHex}`);
  }

  return {
    patch,
    summaryItems,
    hasEdits: summaryItems.length > 0,
  };
}
