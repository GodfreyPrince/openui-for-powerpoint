import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type ShapeSpec,
  type SlidePlan,
} from "../layout/slideLayout.ts";
import type { DeckStyleConfig } from "../themes/designSystems.ts";
import { resolveStyleSpacing, type PreviewElementId } from "../themes/styleSpec.ts";

export interface AnatomyPinSpec {
  elementId: PreviewElementId;
  tx: number;
  ty: number;
  label: string;
  shortLabel: string;
  tweakPrompt: string;
  targetRect?: { left: number; top: number; width: number; height: number };
  pill: {
    x: number;
    y: number;
    w: number;
    h: number;
    anchorX: number;
    anchorY: number;
    isTop: boolean;
  };
  curve: {
    c1x: number;
    c1y: number;
    c2x: number;
    c2y: number;
  };
  arrowPath: string;
  arrowHeadPoints: string;
}

function esc(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function geometrySummary(style: DeckStyleConfig): string {
  switch (style.composition) {
    case "brutalist-poster":
    case "gumroad-pop":
      return "2pt ink + hard shadow";
    case "riso-overprint":
      return "Translucent overprint";
    case "acid-wireframe":
      return "Neon wireframe";
    case "industrial-te":
      return "1.5pt anodized grid";
    case "crt-terminal":
      return "Phosphor mainframe";
    case "executive-navy":
      return "Double broadsheet rule";
    case "atelier-warm":
      return "Double mat · soft tint";
    case "blueprint-draft":
      return "Drafting crosshairs";
    default:
      return style.surfaceMode === "swiss-grid"
        ? "Structured hairline grid"
        : style.surfaceMode === "soft-tonal"
          ? "Soft tonal mat"
          : "Open hairline ledger";
  }
}

function buildLoopyCurve(
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  side: "left" | "right",
): { c1x: number; c1y: number; c2x: number; c2y: number; d: string; head: string } {
  const dx = tx - ax;
  const dy = ty - ay;
  const arcSign = side === "left" ? -1 : 1;
  const loopLift = Math.max(22, Math.min(48, Math.abs(dy) * 0.42 + 18));
  const c1x = clamp(Math.round(ax + dx * 0.25 + arcSign * 26), 6, SLIDE_WIDTH - 6);
  const c1y = clamp(Math.round(ay + (dy >= 0 ? loopLift * 0.7 : -loopLift * 0.7)), 6, SLIDE_HEIGHT - 6);
  const c2x = clamp(Math.round(tx - dx * 0.22 - arcSign * 14), 6, SLIDE_WIDTH - 6);
  const c2y = clamp(Math.round(ty + (dy >= 0 ? -loopLift * 0.55 : loopLift * 0.55)), 6, SLIDE_HEIGHT - 6);
  const d = `M ${ax} ${ay} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;

  // Explicit triangle arrowhead aligned to cubic tangent at t=1 (tx - c2x, ty - c2y)
  const vx = tx - c2x;
  const vy = ty - c2y;
  const len = Math.max(1, Math.hypot(vx, vy));
  const ux = vx / len;
  const uy = vy / len;
  const px = -uy;
  const py = ux;
  const tipX = tx;
  const tipY = ty;
  const baseX = tipX - ux * 11;
  const baseY = tipY - uy * 11;
  const wing = 5.5;
  const p1 = `${tipX.toFixed(1)},${tipY.toFixed(1)}`;
  const p2 = `${(baseX + px * wing).toFixed(1)},${(baseY + py * wing).toFixed(1)}`;
  const p3 = `${(baseX - px * wing).toFixed(1)},${(baseY - py * wing).toFixed(1)}`;

  return { c1x, c1y, c2x, c2y, d, head: `${p1} ${p2} ${p3}` };
}

export function computeAnatomyPins(
  slide: SlidePlan,
  style: DeckStyleConfig,
): AnatomyPinSpec[] {
  const spacing = resolveStyleSpacing(style);
  const rawPins: Array<{
    elementId: PreviewElementId;
    tx: number;
    ty: number;
    label: string;
    tweakPrompt: string;
    targetRect?: { left: number; top: number; width: number; height: number };
  }> = [];

  // 1. Margin & Slide Background
  rawPins.push({
    elementId: "margin",
    tx: Math.max(10, Math.round(spacing.marginX * 0.5)),
    ty: 220,
    label: `Footer & Margin · ${spacing.marginX}pt ${style.density}`,
    tweakPrompt: "Make margins and whitespace ",
    targetRect: { left: 0, top: 0, width: Math.max(14, spacing.marginX), height: SLIDE_HEIGHT },
  });

  // 2. Title Text (point to right edge of title frame so letters stay clean)
  const headingShape =
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("title")) ??
    [...slide.shapes]
      .filter((s): s is Extract<ShapeSpec, { kind: "textbox" }> => s.kind === "textbox")
      .sort((a, b) => b.fontSize - a.fontSize)[0];
  if (headingShape) {
    const hSize = headingShape.kind === "textbox" ? Math.round(headingShape.fontSize) : 28;
    const estW =
      headingShape.kind === "textbox"
        ? Math.min(headingShape.width - 10, Math.max(120, Math.round(headingShape.text.split("\n")[0].length * hSize * 0.56)))
        : headingShape.width * 0.72;
    rawPins.push({
      elementId: "title",
      tx: clamp(Math.round(headingShape.left + Math.min(headingShape.width - 10, estW + 10)), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(headingShape.top + 10), 48, SLIDE_HEIGHT - 64),
      label: `Title Text · ${style.typography.headingFont} ${hSize}pt`,
      tweakPrompt: "Change title text font to ",
      targetRect: {
        left: Math.max(0, headingShape.left - 4),
        top: Math.max(0, headingShape.top - 2),
        width: Math.min(SLIDE_WIDTH, headingShape.width + 8),
        height: Math.min(SLIDE_HEIGHT, headingShape.height + 4),
      },
    });
  }

  // 3. Subtitle & Body (prefer true subtitle/body over kicker badge; target right end of line)
  const bodyShape =
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("subtitle")) ??
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("callout-text")) ??
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("card-body")) ??
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("kicker")) ??
    headingShape;
  if (bodyShape) {
    const bSize = bodyShape.kind === "textbox" ? bodyShape.fontSize : 14;
    const estBodyEnd =
      bodyShape.kind === "textbox"
        ? Math.min(bodyShape.width - 14, Math.max(96, Math.round(bodyShape.text.split("\n")[0].length * bSize * 0.50)))
        : bodyShape.width * 0.65;
    rawPins.push({
      elementId: "subtitle",
      tx: clamp(Math.round(bodyShape.left + estBodyEnd + 10), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(bodyShape.top + Math.min(11, bodyShape.height * 0.45)), 56, SLIDE_HEIGHT - 64),
      label: `Subtitle & Body · ${style.typography.bodyFont}`,
      tweakPrompt: "Change subtitle and body text to ",
      targetRect: {
        left: Math.max(0, bodyShape.left - 4),
        top: Math.max(0, bodyShape.top - 2),
        width: Math.min(SLIDE_WIDTH, bodyShape.width + 8),
        height: Math.min(SLIDE_HEIGHT, bodyShape.height + 4),
      },
    });
  }

  // 4. Surface Card (only pin when a real card/metric/callout surface exists; point to top-right frame corner)
  const surfaceShape = slide.shapes.find(
    (s) =>
      s.id.includes("metric-bg") ||
      s.id.includes("card-bg") ||
      s.id.includes("card-rough") ||
      s.id.includes("callout-bg") ||
      s.id.includes("cover-card"),
  );
  if (surfaceShape) {
    rawPins.push({
      elementId: "surface",
      tx: clamp(Math.round(surfaceShape.left + surfaceShape.width - 14), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(surfaceShape.top + Math.min(12, surfaceShape.height * 0.2)), 64, SLIDE_HEIGHT - 60),
      label: `Surface Card · ${geometrySummary(style)}`,
      tweakPrompt: "Change surface cards and borders to ",
      targetRect: {
        left: Math.max(0, surfaceShape.left - 3),
        top: Math.max(0, surfaceShape.top - 3),
        width: Math.min(SLIDE_WIDTH, surfaceShape.width + 6),
        height: Math.min(SLIDE_HEIGHT, surfaceShape.height + 6),
      },
    });
  }

  // 5. Accent Bar / Title Mark (target left edge/bar, clear of kicker label text)
  const accentShape =
    slide.shapes.find(
      (s) =>
        s.id.includes("accent-bar") ||
        s.id.includes("accent-block") ||
        s.id.includes("kicker-bar") ||
        s.id.includes("title-emphasis") ||
        s.id.includes("kicker"),
    ) ?? slide.shapes.find((s) => s.kind !== "svg") ?? slide.shapes[0];
  if (accentShape) {
    const markNote =
      style.emphasisMark && style.emphasisMark !== "none" ? ` · ${style.emphasisMark}` : "";
    rawPins.push({
      elementId: "accent",
      tx: clamp(Math.round(accentShape.left + Math.min(8, accentShape.width * 0.35)), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(accentShape.top + Math.min(4, accentShape.height * 0.3)), 46, SLIDE_HEIGHT - 60),
      label: `Accent Bar · ${style.palette.accent}${markNote}`,
      tweakPrompt: "Change accent bar color to ",
      targetRect: {
        left: Math.max(0, accentShape.left - 4),
        top: Math.max(0, accentShape.top - 4),
        width: Math.min(SLIDE_WIDTH, Math.max(24, accentShape.width + 8)),
        height: Math.min(SLIDE_HEIGHT, Math.max(12, accentShape.height + 8)),
      },
    });
  }

  // 6. Chart / Table (only pin when a real chart or table exists on this slide — no floating dot on Slide 1 cover!)
  const tableShape = slide.shapes.find((s) => s.kind === "table");
  const barShapes = slide.shapes.filter(
    (s) => s.id.includes("bar-fill-") || s.id.includes("bar-sketch-"),
  );
  const barShape = barShapes[barShapes.length - 1];
  const lineDotShapes = slide.shapes.filter((s) => s.id.includes("line-dot-"));
  const lineDot = lineDotShapes[lineDotShapes.length - 1];
  if (tableShape) {
    const ruleLabel = tableShape.tableStyle?.minimalRules ? "Hairline rules" : "Bordered matrix";
    rawPins.push({
      elementId: "chart",
      tx: clamp(Math.round(tableShape.left + tableShape.width - 20), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(tableShape.top + 14), 64, SLIDE_HEIGHT - 60),
      label: `Data Table · ${ruleLabel}`,
      tweakPrompt: "Change chart and table style to ",
      targetRect: {
        left: Math.max(0, tableShape.left - 3),
        top: Math.max(0, tableShape.top - 3),
        width: Math.min(SLIDE_WIDTH, tableShape.width + 6),
        height: Math.min(SLIDE_HEIGHT, tableShape.height + 6),
      },
    });
  } else if (barShape) {
    const chartCard = slide.shapes.find((s) => s.id.includes("barchart-card")) ?? barShape;
    rawPins.push({
      elementId: "chart",
      tx: clamp(Math.round(barShape.left + barShape.width / 2), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(barShape.top + 8), 64, SLIDE_HEIGHT - 60),
      label: `Data Chart · ${style.palette.accent}`,
      tweakPrompt: "Change chart and table colors to ",
      targetRect: {
        left: Math.max(0, chartCard.left - 3),
        top: Math.max(0, chartCard.top - 3),
        width: Math.min(SLIDE_WIDTH, chartCard.width + 6),
        height: Math.min(SLIDE_HEIGHT, chartCard.height + 6),
      },
    });
  } else if (lineDot) {
    const chartCard = slide.shapes.find((s) => s.id.includes("linechart-card")) ?? lineDot;
    rawPins.push({
      elementId: "chart",
      tx: clamp(Math.round(lineDot.left + lineDot.width / 2), 24, SLIDE_WIDTH - 24),
      ty: clamp(Math.round(lineDot.top + lineDot.height / 2), 64, SLIDE_HEIGHT - 60),
      label: `Line Chart · ${style.palette.accent}`,
      tweakPrompt: "Change chart and table colors to ",
      targetRect: {
        left: Math.max(0, chartCard.left - 3),
        top: Math.max(0, chartCard.top - 3),
        width: Math.min(SLIDE_WIDTH, chartCard.width + 6),
        height: Math.min(SLIDE_HEIGHT, chartCard.height + 6),
      },
    });
  }

  const pillH = 30;
  const topSlots: PreviewElementId[] = ["accent", "title", "subtitle"];
  const botSlots: PreviewElementId[] = ["margin", "surface", "chart"];
  const shortLabels: Record<PreviewElementId, string> = {
    accent: `Accent Bar · ${style.palette.accent}`,
    title: `Title Text · ${style.typography.headingFont}`,
    subtitle: `Subtitle & Body · ${style.typography.bodyFont}`,
    margin: `Footer & Margin · ${spacing.marginX}pt`,
    surface: `Surface · ${geometrySummary(style)}`,
    chart: tableShape ? `Data Table` : barShape ? `Data Chart` : lineDot ? `Line Chart` : `Chart & Table`,
  };
  const slotX = [14, Math.round(SLIDE_WIDTH / 2), SLIDE_WIDTH - 14];

  return rawPins.map((pin) => {
    const topIdx = topSlots.indexOf(pin.elementId);
    const isTop = topIdx !== -1;
    const slotIdx = isTop ? topIdx : Math.max(0, botSlots.indexOf(pin.elementId));
    const shortLabel = shortLabels[pin.elementId] ?? pin.label;
    const pillW = Math.min(286, Math.max(142, Math.round(shortLabel.length * 7.8 + 26)));
    const x =
      slotIdx === 0
        ? slotX[0]
        : slotIdx === 1
          ? Math.max(14, Math.round(slotX[1] - pillW / 2))
          : slotX[2] - pillW;
    const y = isTop ? 8 : SLIDE_HEIGHT - pillH - 8;
    const anchorX = Math.round(x + pillW / 2);
    const anchorY = isTop ? y + pillH : y;
    const side: "left" | "right" = pin.tx >= anchorX ? "left" : "right";
    const c = buildLoopyCurve(anchorX, anchorY, pin.tx, pin.ty, side);
    return {
      elementId: pin.elementId,
      tx: pin.tx,
      ty: pin.ty,
      label: pin.label,
      shortLabel,
      tweakPrompt: pin.tweakPrompt,
      targetRect: pin.targetRect,
      pill: { x, y, w: pillW, h: pillH, anchorX, anchorY, isTop },
      curve: { c1x: c.c1x, c1y: c.c1y, c2x: c.c2x, c2y: c.c2y },
      arrowPath: c.d,
      arrowHeadPoints: c.head,
    };
  });
}

/**
 * Generates compact, non-blocking PowerPoint annotation shapes so the BIG slide itself
 * displays every configurable element's loopy arrow, label pill, margin guide, and
 * glowing dashed highlight box around the currently selected element.
 *
 * Each pin SVG is cropped tightly to its own bounding box (not 960x540) so clicking
 * editable PowerPoint text/shapes underneath continues to work cleanly.
 */
export function buildAnatomyShapeSpecs(
  slide: SlidePlan,
  style: DeckStyleConfig,
  selectedElement?: PreviewElementId,
): ShapeSpec[] {
  const spacing = resolveStyleSpacing(style);
  const pins = computeAnatomyPins(slide, style);
  const prefix = `s${slide.index}-anatomy`;
  const shapes: ShapeSpec[] = [];

  // 1. Subtle translucent left-edge margin strip (narrow, never covers slide body)
  const stripW = Math.max(10, Math.min(90, spacing.marginX));
  shapes.push({
    kind: "rect",
    id: `${prefix}-ruler`,
    left: 0,
    top: 0,
    width: stripW,
    height: SLIDE_HEIGHT,
    fillColor: "#E04819",
    fillTransparency: 0.9,
  });
  shapes.push({
    kind: "line",
    id: `${prefix}-ruler-line`,
    left: stripW,
    top: 0,
    width: 0.5,
    height: SLIDE_HEIGHT,
    x1: stripW,
    y1: 0,
    x2: stripW,
    y2: SLIDE_HEIGHT,
    color: "#E04819",
    weight: 1.5,
  });

  // 2. Highlight halo rectangle around the currently selected element (noFill -> clicks pass into text!)
  const activePin = selectedElement
    ? pins.find((p) => p.elementId === selectedElement)
    : undefined;
  if (activePin?.targetRect && activePin.elementId !== "margin") {
    const r = activePin.targetRect;
    shapes.push({
      kind: "rect",
      id: `${prefix}-highlight-${activePin.elementId}`,
      left: r.left,
      top: r.top,
      width: Math.max(12, r.width),
      height: Math.max(12, r.height),
      fillColor: undefined,
      borderColor: "#FFC531",
      borderWeight: 3,
      borderDash: true,
    });
  }

  // 3. Per-pin compact SVGs: loopy curve + explicit arrowhead polygon + target dot + pill label
  for (const pin of pins) {
    const isSelected = selectedElement === pin.elementId;
    const strokeCol = isSelected ? "#FFC531" : "#E04819";
    const pillBg = isSelected ? "#E04819" : "#140D0A";
    const pillStroke = isSelected ? "#FFC531" : "#FFF3E1";
    const pillText = isSelected ? "#FFFFFF" : "#FFF3E1";

    const pad = 12;
    const minX = Math.max(
      0,
      Math.floor(
        Math.min(
          pin.pill.x,
          pin.pill.anchorX,
          pin.curve.c1x,
          pin.curve.c2x,
          pin.tx,
        ) - pad,
      ),
    );
    const minY = Math.max(
      0,
      Math.floor(
        Math.min(
          pin.pill.y,
          pin.pill.anchorY,
          pin.curve.c1y,
          pin.curve.c2y,
          pin.ty,
        ) - pad,
      ),
    );
    const maxX = Math.min(
      SLIDE_WIDTH,
      Math.ceil(
        Math.max(
          pin.pill.x + pin.pill.w + 4,
          pin.pill.anchorX,
          pin.curve.c1x,
          pin.curve.c2x,
          pin.tx,
        ) + pad,
      ),
    );
    const maxY = Math.min(
      SLIDE_HEIGHT,
      Math.ceil(
        Math.max(
          pin.pill.y + pin.pill.h + 4,
          pin.pill.anchorY,
          pin.curve.c1y,
          pin.curve.c2y,
          pin.ty,
        ) + pad,
      ),
    );
    const vbW = Math.max(24, maxX - minX);
    const vbH = Math.max(24, maxY - minY);

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${vbW}" height="${vbH}" viewBox="${minX} ${minY} ${vbW} ${vbH}">`,
      `<path d="${pin.arrowPath}" fill="none" stroke="${isSelected ? "#140D0A" : "#FFFFFF"}" stroke-width="${isSelected ? 5.2 : 4.2}" stroke-linecap="round" stroke-opacity="0.55" />`,
      `<path d="${pin.arrowPath}" fill="none" stroke="${strokeCol}" stroke-width="${isSelected ? 3.2 : 2.5}" stroke-linecap="round" stroke-opacity="0.98" />`,
      `<polygon points="${pin.arrowHeadPoints}" fill="${strokeCol}" />`,
      `<circle cx="${pin.tx}" cy="${pin.ty}" r="${isSelected ? 7.5 : 5.5}" fill="${strokeCol}" stroke="#FFFFFF" stroke-width="2.2" />`,
      `<rect x="${pin.pill.x + 2.5}" y="${pin.pill.y + 2.5}" width="${pin.pill.w}" height="${pin.pill.h}" rx="15" fill="#140D0A" fill-opacity="0.34" />`,
      `<rect x="${pin.pill.x}" y="${pin.pill.y}" width="${pin.pill.w}" height="${pin.pill.h}" rx="15" fill="${pillBg}" stroke="${pillStroke}" stroke-width="${isSelected ? 2.6 : 1.8}" />`,
      `<text x="${pin.pill.x + pin.pill.w / 2}" y="${pin.pill.y + 20}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="${pillText}">${esc(pin.shortLabel)}</text>`,
      `</svg>`,
    ].join("");

    shapes.push({
      kind: "svg",
      id: `${prefix}-pin-${pin.elementId}`,
      left: minX,
      top: minY,
      width: vbW,
      height: vbH,
      svg,
      layer: "front",
    });
  }

  return shapes;
}

export function attachAnatomyOverlay(
  slide: SlidePlan,
  style: DeckStyleConfig,
  selectedElement?: PreviewElementId,
): SlidePlan {
  return {
    ...slide,
    shapes: [...slide.shapes, ...buildAnatomyShapeSpecs(slide, style, selectedElement)],
  };
}
