import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  THEME,
  type ShapeSpec,
  type SlidePlan,
} from "../layout/slideLayout.ts";
import {
  roughEmphasisPaths,
  roughLinePaths,
  roughRectPaths,
} from "../renderer/sketchSvg.ts";
import { resolveEra, type DeckStyleConfig, type EraTokens } from "../themes/designSystems.ts";
import { resolveStyleSpacing, type PreviewElementId } from "../themes/styleSpec.ts";

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function chevronPoints(x: number, y: number, w: number, h: number): string {
  const tip = Math.min(18, Math.round(w * 0.14));
  return `${x},${y} ${x + w - tip},${y} ${x + w},${y + h / 2} ${x + w - tip},${y + h} ${x},${y + h} ${x + tip},${y + h / 2}`;
}

function renderShapeSvg(
  shape: ShapeSpec,
  ctx?: { era: EraTokens; style: DeckStyleConfig; barIdx: { n: number } },
): string {
  const font =
    shape.kind !== "line" &&
    shape.kind !== "table" &&
    shape.kind !== "svg" &&
    shape.fontFamily
      ? `${shape.fontFamily}, Segoe UI, sans-serif`
      : "Segoe UI, sans-serif";
  const era = ctx?.era;
  const rough = era && era.sketchRoughness > 0;
  const series = ctx?.style.palette.chartSeries;

  switch (shape.kind) {
    case "ellipse": {
      const cx = shape.left + shape.width / 2;
      const cy = shape.top + shape.height / 2;
      const rx = shape.width / 2;
      const ry = shape.height / 2;
      const fill = shape.fillColor ?? "none";
      const stroke = shape.borderColor ?? "none";
      const strokeW = shape.borderColor ? (shape.borderWeight ?? 1) : 0;
      const ell = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
      if (!shape.text) return ell;
      const ty = cy + (shape.fontSize ?? 11) * 0.35;
      return `${ell}<text x="${cx}" y="${ty}" text-anchor="middle" font-family="${font}" font-size="${shape.fontSize ?? 11}" font-weight="${shape.bold ? 700 : 400}" fill="${shape.textColor ?? THEME.textPrimary}">${esc(shape.text)}</text>`;
    }

    case "chevron": {
      const fill = shape.fillColor ?? THEME.accent;
      const stroke = shape.borderColor ?? "none";
      const strokeW = shape.borderColor ? (shape.borderWeight ?? 1) : 0;
      const poly = `<polygon points="${chevronPoints(shape.left, shape.top, shape.width, shape.height)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`;
      if (!shape.text) return poly;
      const lines = shape.text.split("\n").slice(0, 2);
      const cx = shape.left + shape.width / 2;
      const baseY = shape.top + shape.height / 2 - (lines.length > 1 ? 4 : -4);
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${cx}" dy="${idx === 0 ? 0 : 15}">${esc(line)}</tspan>`,
        )
        .join("");
      return `${poly}<text x="${cx}" y="${baseY}" text-anchor="middle" font-family="${font}" font-size="${shape.fontSize ?? 12}" font-weight="${shape.bold ? 700 : 400}" fill="${shape.textColor ?? THEME.white}">${tspans}</text>`;
    }

    case "svg": {
      const inner = shape.svg
        .replace(/^<\?xml[^>]*\?>\s*/i, "")
        .replace(/^<svg\b([^>]*)>/i, (_m, attrs: string) => {
          const vb = attrs.match(/viewBox="([^"]+)"/i)?.[1];
          return `<svg x="${shape.left}" y="${shape.top}" width="${shape.width}" height="${shape.height}"${vb ? ` viewBox="${vb}"` : ""} preserveAspectRatio="xMidYMid meet">`;
        });
      return inner;
    }

    case "star4":
    case "star5":
    case "star8":
    case "star12":
    case "star16":
    case "seal":
    case "lightning":
    case "diamond":
    case "hexagon":
    case "octagon":
    case "plus":
    case "foldedCorner":
    case "gear": {
      const cx = shape.left + shape.width / 2;
      const cy = shape.top + shape.height / 2;
      const rx = shape.width / 2;
      const ry = shape.height / 2;
      const fill = shape.fillColor ?? "none";
      const stroke = shape.borderColor ?? "none";
      const strokeW = shape.borderColor ? (shape.borderWeight ?? 1) : 0;
      let points = "";
      if (shape.kind === "diamond") {
        points = `${cx},${shape.top} ${shape.left + shape.width},${cy} ${cx},${shape.top + shape.height} ${shape.left},${cy}`;
      } else if (shape.kind === "lightning") {
        const l = shape.left, t = shape.top, w = shape.width, h = shape.height;
        points = `${l + w * 0.56},${t} ${l + w * 0.14},${t + h * 0.56} ${l + w * 0.46},${t + h * 0.56} ${l + w * 0.36},${t + h} ${l + w * 0.86},${t + h * 0.42} ${l + w * 0.54},${t + h * 0.42}`;
      } else {
        const n =
          shape.kind === "star4"
            ? 8
            : shape.kind === "star5"
              ? 10
              : shape.kind === "star8"
                ? 16
                : shape.kind === "star12" || shape.kind === "gear"
                  ? 24
                  : shape.kind === "star16" || shape.kind === "seal"
                    ? 32
                    : shape.kind === "hexagon"
                      ? 6
                      : shape.kind === "octagon"
                        ? 8
                        : 12;
        const innerR =
          shape.kind === "hexagon" || shape.kind === "octagon"
            ? 1
            : shape.kind === "gear"
              ? 0.72
              : shape.kind === "seal"
                ? 0.76
                : 0.44;
        const pts: string[] = [];
        for (let i = 0; i < n; i++) {
          const ang = (i * Math.PI * 2) / n - Math.PI / 2;
          const mult = innerR === 1 ? 1 : i % 2 === 0 ? 1 : innerR;
          pts.push(`${(cx + Math.cos(ang) * rx * mult).toFixed(1)},${(cy + Math.sin(ang) * ry * mult).toFixed(1)}`);
        }
        points = pts.join(" ");
      }
      return `<polygon points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
    }

    case "rect":
    case "roundedRect":
    case "rightArrow": {
      const isBar = /bar[-_]fill|chart[-_]bar|\bbar\d+/i.test(shape.id);
      const isChrome = /bg|stripe|mat|rail|shadow|cover-band|accent-bar|bar-track|rule|dot|led/i.test(shape.id);
      const rx =
        era && !isChrome && !isBar && shape.kind !== "rightArrow"
          ? era.cornerRadiusPt
          : shape.kind === "roundedRect"
            ? 8
            : 0;
      let fill = shape.fillColor ?? "none";
      if (isBar && series && series.length > 0 && ctx) {
        fill = series[ctx.barIdx.n % series.length];
        ctx.barIdx.n += 1;
      }
      const stroke = shape.borderColor ?? "none";
      const strokeW = shape.borderColor
        ? Math.max(shape.borderWeight ?? 1, era && !isChrome ? era.strokeWeightPt : 0)
        : 0;
      const dash = shape.borderDash ? ' stroke-dasharray="5,4"' : "";
      const fillOpacity =
        typeof shape.fillTransparency === "number"
          ? ` fill-opacity="${(1 - Math.max(0, Math.min(1, shape.fillTransparency))).toFixed(2)}"`
          : "";

      let rectEl = "";
      if (rough && shape.width >= 16 && shape.height >= 10 && !isChrome) {
        const useFill = fill !== "none" ? fill : undefined;
        rectEl = roughRectPaths({
          x: shape.left,
          y: shape.top,
          w: shape.width,
          h: shape.height,
          fill: useFill,
          fillStyle: isBar ? era!.fillStyle : "solid",
          stroke: stroke !== "none" ? stroke : isBar ? (ctx?.style.palette.borderStrong ?? "#3C3C3C") : "none",
          strokeWidth: Math.max(1.2, strokeW || 1.4),
          roughness: era!.sketchRoughness,
          seedKey: shape.id,
          hachureGap: isBar ? 5 : 8,
        });
      } else {
        const wantShadow =
          era &&
          era.shadowOffsetPt > 0 &&
          !isChrome &&
          !isBar &&
          shape.borderColor &&
          shape.width >= 60 &&
          shape.height >= 36 &&
          shape.kind !== "rightArrow";
        const shadowEl = wantShadow
          ? `<rect x="${shape.left + era!.shadowOffsetPt}" y="${shape.top + era!.shadowOffsetPt}" width="${shape.width}" height="${shape.height}" rx="${rx}" fill="${era!.id === "dot-matrix" ? (ctx?.style.palette.accent ?? "#5B4FCF") : (ctx?.style.palette.borderStrong ?? "#000000")}" fill-opacity="${era!.id === "dot-matrix" ? "0.32" : "1"}" />`
          : "";
        const bevelEl =
          era?.id === "classic-win" && !isChrome && !isBar && shape.width >= 48 && shape.height >= 28
            ? `<polyline points="${shape.left},${shape.top + shape.height} ${shape.left},${shape.top} ${shape.left + shape.width},${shape.top}" fill="none" stroke="#FFFFFF" stroke-width="2" /><polyline points="${shape.left + shape.width},${shape.top} ${shape.left + shape.width},${shape.top + shape.height} ${shape.left},${shape.top + shape.height}" fill="none" stroke="#404040" stroke-width="2" />`
            : "";
        rectEl = `${shadowEl}<rect x="${shape.left}" y="${shape.top}" width="${shape.width}" height="${shape.height}" rx="${rx}" fill="${fill}"${fillOpacity} stroke="${stroke}" stroke-width="${strokeW}"${dash} />${bevelEl}`;
      }
      if (!shape.text) return rectEl;
      const tx = shape.align === "left" ? shape.left + 8 : shape.left + shape.width / 2;
      const anchor = shape.align === "left" ? "start" : "middle";
      const ty = shape.top + shape.height / 2 + (shape.fontSize ?? 12) * 0.35;
      const textEl = `<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-family="${font}" font-size="${shape.fontSize ?? 12}" font-weight="${shape.bold ? 700 : 400}" fill="${shape.textColor ?? THEME.textPrimary}">${esc(shape.text.split("\n")[0])}</text>`;
      return `${rectEl}${textEl}`;
    }

    case "line": {
      const x1 = shape.x1 ?? shape.left;
      const y1 = shape.y1 ?? shape.top;
      const x2 = shape.x2 ?? shape.left + shape.width;
      const y2 = shape.y2 ?? shape.top;
      if (rough && Math.hypot(x2 - x1, y2 - y1) >= 24) {
        return roughLinePaths(x1, y1, x2, y2, {
          stroke: shape.color,
          strokeWidth: Math.max(1.2, shape.weight),
          roughness: era!.sketchRoughness,
          seedKey: shape.id,
        });
      }
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${shape.color}" stroke-width="${shape.weight}" />`;
    }

    case "textbox": {
      const bgOpacity =
        typeof shape.fillTransparency === "number"
          ? ` fill-opacity="${(1 - Math.max(0, Math.min(1, shape.fillTransparency))).toFixed(2)}"`
          : "";
      const bg = shape.fillColor
        ? `<rect x="${shape.left}" y="${shape.top}" width="${shape.width}" height="${shape.height}" fill="${shape.fillColor}"${bgOpacity} />`
        : "";
      const maxChars = Math.max(12, Math.floor((shape.width - 6) / (shape.fontSize * 0.58)));
      const maxLines = Math.max(1, Math.floor(shape.height / (shape.fontSize * 1.28)));
      const wrapped: string[] = [];
      for (const para of shape.text.split("\n")) {
        const words = para.trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) {
          wrapped.push("");
          continue;
        }
        let line = "";
        for (const word of words) {
          if (!line) {
            line = word;
          } else if (line.length + 1 + word.length <= maxChars) {
            line += ` ${word}`;
          } else {
            wrapped.push(line);
            line = word;
          }
        }
        if (line) wrapped.push(line);
      }
      const lines = wrapped.slice(0, maxLines);
      if (wrapped.length > maxLines && lines.length > 0) {
        const last = lines[lines.length - 1];
        lines[lines.length - 1] = last.length > 2 ? `${last.slice(0, Math.max(1, maxChars - 1))}…` : last;
      }
      const anchor =
        shape.align === "center" ? "middle" : shape.align === "right" ? "end" : "start";
      const x =
        shape.align === "center"
          ? shape.left + shape.width / 2
          : shape.align === "right"
            ? shape.left + shape.width - 2
            : shape.left + 2;
      const lineStep = Math.max(10, Math.round(shape.fontSize * 1.26));
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${x}" dy="${idx === 0 ? 0 : lineStep}">${esc(line)}</tspan>`,
        )
        .join("");
      const textEl = `<text x="${x}" y="${shape.top + shape.fontSize + 2}" text-anchor="${anchor}" font-family="${font}" font-size="${shape.fontSize}" font-weight="${shape.bold ? 700 : 400}" font-style="${shape.italic ? "italic" : "normal"}" fill="${shape.color}">${tspans}</text>`;
      return `${bg}${textEl}`;
    }

    case "table": {
      const ts = shape.tableStyle;
      const minimal = ts?.minimalRules ?? false;
      const cols = Math.max(1, shape.headers.length);
      const allRows = [shape.headers, ...shape.rows];
      const rows = Math.max(1, allRows.length);
      const colW = shape.width / cols;
      const rowH = shape.height / rows;
      const cells: string[] = [];

      for (let r = 0; r < rows; r++) {
        const isHdr = r === 0;
        const fill = isHdr
          ? (ts?.headerBg ?? THEME.textPrimary)
          : r % 2 === 1
            ? (ts?.bodyBg ?? THEME.white)
            : (ts?.stripeBg ?? THEME.surface);
        const fg = isHdr
          ? (ts?.headerFg ?? THEME.white)
          : (ts?.bodyFg ?? THEME.textPrimary);
        const bCol = ts?.borderColor ?? THEME.border;
        const sCol = ts?.strongBorderColor ?? THEME.textPrimary;

        for (let c = 0; c < cols; c++) {
          const cx = shape.left + c * colW;
          const cy = shape.top + r * rowH;
          cells.push(
            `<rect x="${cx}" y="${cy}" width="${colW}" height="${rowH}" fill="${fill}" stroke="${minimal ? "none" : bCol}" stroke-width="${minimal ? 0 : 0.8}" />`,
          );
          const val = allRows[r]?.[c] ?? "";
          const isNum = !isHdr && c > 0 && /^[$+\-0-9.,%mkbx/\s]+$/i.test(val.trim());
          const tx = isNum ? cx + colW - 10 : cx + 10;
          const anchor = isNum ? "end" : "start";
          cells.push(
            `<text x="${tx}" y="${cy + rowH / 2 + 4}" text-anchor="${anchor}" font-family="${ts?.fontFamily ?? "Segoe UI"}, sans-serif" font-size="${isHdr ? 11 : 11}" font-weight="${isHdr || c === 0 ? 700 : 400}" fill="${fg}">${esc(val.slice(0, 28))}</text>`,
          );
        }
        if (minimal) {
          const ry = shape.top + r * rowH;
          if (isHdr) {
            cells.push(`<line x1="${shape.left}" y1="${ry}" x2="${shape.left + shape.width}" y2="${ry}" stroke="${sCol}" stroke-width="1.5" />`);
            cells.push(`<line x1="${shape.left}" y1="${ry + rowH}" x2="${shape.left + shape.width}" y2="${ry + rowH}" stroke="${sCol}" stroke-width="1" />`);
          } else {
            cells.push(`<line x1="${shape.left}" y1="${ry + rowH}" x2="${shape.left + shape.width}" y2="${ry + rowH}" stroke="${bCol}" stroke-width="0.75" />`);
          }
        }
      }
      return cells.join("");
    }
  }
}

interface AnatomyPin {
  elementId: PreviewElementId;
  tx: number;
  ty: number;
  label: string;
  tweakPrompt: string;
  preferY: number;
  preferSide: "left" | "right";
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

function loopyArrowPath(
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  side: "left" | "right",
): string {
  const dx = tx - ax;
  const dy = ty - ay;
  const arcSign = side === "left" ? -1 : 1;
  const loopLift = Math.max(24, Math.min(54, Math.abs(dy) * 0.45 + 22));
  const c1x = Math.round(ax + dx * 0.25 + arcSign * 26);
  const c1y = Math.round(ay - loopLift);
  const c2x = Math.round(tx - dx * 0.22 - arcSign * 14);
  const c2y = Math.round(ty + (dy >= 0 ? -loopLift * 0.7 : loopLift * 0.7));
  return `M ${ax} ${ay} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;
}

function renderAnatomyOverlay(
  slide: SlidePlan,
  style: DeckStyleConfig,
  selectedElement?: PreviewElementId,
): string {
  const spacing = resolveStyleSpacing(style);
  const pins: AnatomyPin[] = [];

  // Left-margin guide strip
  const ruler = `<g class="anatomy-ruler" pointer-events="none">
    <rect x="0" y="0" width="${spacing.marginX}" height="${SLIDE_HEIGHT}" fill="#E04819" fill-opacity="0.10" />
    <line x1="${spacing.marginX}" y1="0" x2="${spacing.marginX}" y2="${SLIDE_HEIGHT}" stroke="#E04819" stroke-width="1.5" stroke-dasharray="4,4" />
    <line x1="6" y1="220" x2="${spacing.marginX}" y2="220" stroke="#E04819" stroke-width="2" />
  </g>`;

  // 1. Margin & Slide Background
  pins.push({
    elementId: "margin",
    tx: Math.max(10, Math.round(spacing.marginX * 0.5)),
    ty: 220,
    label: `Footer & Margin · ${spacing.marginX}pt ${style.density}`,
    tweakPrompt: "Make margins and whitespace ",
    preferY: 204,
    preferSide: "left",
  });

  // 2. Title Text
  const headingShape =
    slide.shapes.find((s) => s.kind === "textbox" && s.id.includes("title")) ??
    [...slide.shapes]
      .filter((s): s is Extract<ShapeSpec, { kind: "textbox" }> => s.kind === "textbox")
      .sort((a, b) => b.fontSize - a.fontSize)[0];
  if (headingShape) {
    const hSize = headingShape.kind === "textbox" ? Math.round(headingShape.fontSize) : 28;
    pins.push({
      elementId: "title",
      tx: Math.min(SLIDE_WIDTH - 24, Math.round(headingShape.left + headingShape.width * 0.72)),
      ty: Math.max(28, Math.round(headingShape.top + 18)),
      label: `Title Text · ${style.typography.headingFont} ${hSize}pt`,
      tweakPrompt: "Change title text font to ",
      preferY: Math.max(18, Math.round(headingShape.top - 20)),
      preferSide: "right",
    });
  }

  // 3. Subtitle & Body
  const bodyShape =
    slide.shapes.find(
      (s) =>
        s.kind === "textbox" &&
        (s.id.includes("subtitle") || s.id.includes("callout-text") || s.id.includes("kicker")),
    ) ?? headingShape;
  if (bodyShape) {
    pins.push({
      elementId: "subtitle",
      tx: Math.min(SLIDE_WIDTH - 32, Math.round(bodyShape.left + bodyShape.width * 0.32)),
      ty: Math.min(SLIDE_HEIGHT - 60, Math.round(bodyShape.top + Math.min(18, bodyShape.height * 0.5))),
      label: `Subtitle & Body · ${style.typography.bodyFont}`,
      tweakPrompt: "Change subtitle and body text to ",
      preferY: Math.min(SLIDE_HEIGHT - 126, Math.round(bodyShape.top + 48)),
      preferSide: "right",
    });
  }

  // 4. Surface Card
  const surfaceShape = slide.shapes.find(
    (s) =>
      s.id.includes("metric-bg") ||
      s.id.includes("card-bg") ||
      s.id.includes("callout-bg") ||
      s.id.includes("cover-card"),
  );
  if (surfaceShape) {
    pins.push({
      elementId: "surface",
      tx: Math.round(surfaceShape.left + Math.min(surfaceShape.width * 0.48, 120)),
      ty: Math.round(surfaceShape.top + Math.min(surfaceShape.height * 0.5, 68)),
      label: `Surface Card · ${geometrySummary(style)}`,
      tweakPrompt: "Change surface cards and borders to ",
      preferY: Math.min(SLIDE_HEIGHT - 90, Math.round(surfaceShape.top + surfaceShape.height * 0.65)),
      preferSide: "left",
    });
  } else {
    pins.push({
      elementId: "surface",
      tx: Math.round(SLIDE_WIDTH * 0.3),
      ty: 342,
      label: `Surface Card · ${geometrySummary(style)}`,
      tweakPrompt: "Change surface cards and borders to ",
      preferY: 326,
      preferSide: "left",
    });
  }

  // 5. Accent Bar / Title Mark
  const accentShape =
    slide.shapes.find((s) => s.id.includes("accent") || s.id.includes("bar-0") || s.id.includes("kicker")) ??
    slide.shapes[0];
  if (accentShape) {
    const markNote =
      style.emphasisMark && style.emphasisMark !== "none" ? ` · ${style.emphasisMark}` : "";
    pins.push({
      elementId: "accent",
      tx: Math.max(24, Math.min(SLIDE_WIDTH - 24, Math.round(accentShape.left + 20))),
      ty: Math.max(24, Math.min(SLIDE_HEIGHT - 24, Math.round(accentShape.top + 8))),
      label: `Accent Bar · ${style.palette.accent}${markNote}`,
      tweakPrompt: "Change accent bar color to ",
      preferY: 22,
      preferSide: "left",
    });
  }

  // 6. Chart / Table
  const tableShape = slide.shapes.find((s) => s.kind === "table");
  const barShape = slide.shapes.find((s) => s.id.includes("bar-fill-"));
  if (tableShape) {
    const ruleLabel = tableShape.tableStyle?.minimalRules ? "Hairline rules" : "Bordered matrix";
    pins.push({
      elementId: "chart",
      tx: Math.round(tableShape.left + tableShape.width * 0.62),
      ty: Math.round(tableShape.top + 30),
      label: `Data Table · ${ruleLabel}`,
      tweakPrompt: "Change chart and table style to ",
      preferY: SLIDE_HEIGHT - 44,
      preferSide: "right",
    });
  } else if (barShape) {
    pins.push({
      elementId: "chart",
      tx: Math.round(barShape.left + barShape.width / 2),
      ty: Math.round(barShape.top + 14),
      label: `Data Chart · ${style.palette.accent}`,
      tweakPrompt: "Change chart and table colors to ",
      preferY: SLIDE_HEIGHT - 44,
      preferSide: "right",
    });
  } else {
    pins.push({
      elementId: "chart",
      tx: Math.min(SLIDE_WIDTH - 40, SLIDE_WIDTH - spacing.marginX - 24),
      ty: SLIDE_HEIGHT - 36,
      label: `Chart & Table · ${style.palette.accent}`,
      tweakPrompt: "Change chart and table accent to ",
      preferY: SLIDE_HEIGHT - 44,
      preferSide: "right",
    });
  }

  const pillH = 34;
  const topSlots: PreviewElementId[] = ["accent", "title", "subtitle"];
  const botSlots: PreviewElementId[] = ["margin", "surface", "chart"];
  const shortLabels: Record<PreviewElementId, string> = {
    accent: `Accent Bar · ${style.palette.accent}`,
    title: `Title Text · ${style.typography.headingFont}`,
    subtitle: `Subtitle & Body · ${style.typography.bodyFont}`,
    margin: `Footer & Margin · ${spacing.marginX}pt`,
    surface: `Surface Card`,
    chart: tableShape ? `Data Table` : barShape ? `Data Chart` : `Chart & Table`,
  };
  const slotX = [16, Math.round(SLIDE_WIDTH / 2), SLIDE_WIDTH - 16];
  const elements: string[] = [];

  for (const pin of pins) {
    const isSelected = selectedElement === pin.elementId;
    const topIdx = topSlots.indexOf(pin.elementId);
    const isTop = topIdx !== -1;
    const slotIdx = isTop ? topIdx : Math.max(0, botSlots.indexOf(pin.elementId));
    const displayLabel = shortLabels[pin.elementId] ?? pin.label;
    const pillW = Math.min(300, Math.max(150, Math.round(displayLabel.length * 8.4 + 28)));
    const rawX =
      slotIdx === 0
        ? slotX[0]
        : slotIdx === 1
          ? Math.max(16, Math.round(slotX[1] - pillW / 2))
          : slotX[2] - pillW;
    const pillY = isTop ? 10 : SLIDE_HEIGHT - pillH - 10;

    const anchorX = Math.round(rawX + pillW / 2);
    const anchorY = isTop ? pillY + pillH : pillY;
    const strokeCol = isSelected ? "#FFC531" : "#E04819";
    const pillBg = isSelected ? "#E04819" : "#140D0A";
    const pillStroke = isSelected ? "#FFC531" : "#FFF3E1";
    const pillText = isSelected ? "#FFFFFF" : "#FFF3E1";
    const side: "left" | "right" = pin.tx >= anchorX ? "left" : "right";
    const d = loopyArrowPath(anchorX, anchorY, pin.tx, pin.ty, side);

    elements.push(
      `<g class="anatomy-pin${isSelected ? " selected" : ""}" data-element="${pin.elementId}" data-tweak="${esc(pin.tweakPrompt)}" style="cursor:pointer">`,
      `<title>Click to select &amp; tune: ${esc(pin.label)}</title>`,
      `<path d="${d}" fill="none" stroke="${strokeCol}" stroke-width="${isSelected ? 3.4 : 2.6}" stroke-linecap="round" stroke-opacity="0.92" marker-end="url(#el-arrow-${isSelected ? "sel" : "def"})" />`,
      `<circle cx="${pin.tx}" cy="${pin.ty}" r="${isSelected ? 7.5 : 5.5}" fill="${strokeCol}" stroke="#FFFFFF" stroke-width="2.2" />`,
      `<rect x="${rawX + 2.5}" y="${pillY + 2.5}" width="${pillW}" height="${pillH}" rx="17" fill="#140D0A" fill-opacity="0.34" />`,
      `<rect x="${rawX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="17" fill="${pillBg}" stroke="${pillStroke}" stroke-width="${isSelected ? 2.8 : 2}" />`,
      `<text x="${rawX + pillW / 2}" y="${pillY + 22}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="700" fill="${pillText}">${esc(displayLabel)}</text>`,
      `</g>`,
    );
  }

  return `<g class="anatomy-overlay">${ruler}${elements.join("")}</g>`;
}

function renderEraPattern(era: EraTokens, style: DeckStyleConfig): { defs: string; layer: string } {
  if (era.pattern === "dot-matrix") {
    const col = style.palette.border || "#5B4FCF";
    return {
      defs: `<pattern id="era-dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.25" fill="${col}" fill-opacity="0.28" /></pattern>`,
      layer: `<rect x="0" y="0" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="url(#era-dots)" pointer-events="none" />`,
    };
  }
  if (era.pattern === "grid") {
    const col = style.palette.border || "#999999";
    return {
      defs: `<pattern id="era-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="${col}" stroke-opacity="0.16" stroke-width="0.7" /></pattern>`,
      layer: `<rect x="0" y="0" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="url(#era-grid)" pointer-events="none" />`,
    };
  }
  if (era.pattern === "scanlines") {
    return {
      defs: `<pattern id="era-scan" width="4" height="4" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="4" y2="0" stroke="#000000" stroke-opacity="0.14" stroke-width="1" /></pattern>`,
      layer: `<rect x="0" y="0" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="url(#era-scan)" pointer-events="none" />`,
    };
  }
  if (era.pattern === "paper-grain") {
    const col = style.palette.muted || "#8C8275";
    return {
      defs: `<pattern id="era-paper" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="7" cy="9" r="0.6" fill="${col}" fill-opacity="0.16" /><circle cx="28" cy="18" r="0.55" fill="${col}" fill-opacity="0.14" /><circle cx="16" cy="33" r="0.65" fill="${col}" fill-opacity="0.12" /></pattern>`,
      layer: `<rect x="0" y="0" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="url(#era-paper)" pointer-events="none" />`,
    };
  }
  return { defs: "", layer: "" };
}

function renderEmphasisMark(slide: SlidePlan, style: DeckStyleConfig): string {
  const mark = style.emphasisMark;
  if (!mark || mark === "none") return "";
  const titleShape = slide.shapes.find(
    (s): s is Extract<ShapeSpec, { kind: "textbox" }> =>
      s.kind === "textbox" && s.id.includes("title") && s.fontSize >= 20,
  );
  if (!titleShape) return "";
  const approxW = Math.min(titleShape.width, Math.max(120, Math.round(titleShape.text.split("\n")[0].length * titleShape.fontSize * 0.5)));
  const approxH = Math.min(titleShape.height, Math.round(titleShape.fontSize * 1.25));
  return roughEmphasisPaths(
    mark,
    titleShape.left,
    titleShape.top,
    approxW,
    approxH,
    style.palette.accentBright || style.palette.accent,
    `em-${slide.index}-${titleShape.id}`,
  );
}

export function renderSlideSvg(
  slide: SlidePlan,
  options?: {
    showAnatomy?: boolean;
    style?: DeckStyleConfig;
    selectedElement?: PreviewElementId;
  },
): string {
  const era = options?.style ? resolveEra(options.style) : undefined;
  const ctx =
    options?.style && era
      ? { era, style: options.style, barIdx: { n: 0 } }
      : undefined;
  const hasDecorLayer = slide.shapes.some(
    (s) => s.kind === "svg" && s.id.endsWith("-decor-layer"),
  );
  const hasTitleEmphasis = slide.shapes.some(
    (s) => s.kind === "svg" && s.id.includes("title-emphasis"),
  );
  const pattern =
    options?.style && era && !hasDecorLayer
      ? renderEraPattern(era, options.style)
      : { defs: "", layer: "" };
  const arrowDefs = options?.showAnatomy
    ? `<marker id="el-arrow-def" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#E04819" /></marker><marker id="el-arrow-sel" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#FFC531" /></marker>`
    : "";
  const allDefs = `${pattern.defs}${arrowDefs}`;
  const emphasis =
    options?.style && !hasTitleEmphasis ? renderEmphasisMark(slide, options.style) : "";
  const backLayer = slide.shapes.filter((s) => s.kind === "svg" && s.layer !== "front");
  const nativeLayer = slide.shapes.filter((s) => s.kind !== "svg");
  const frontLayer = slide.shapes.filter((s) => s.kind === "svg" && s.layer === "front");
  const orderedShapes = [...backLayer, ...nativeLayer, ...frontLayer];
  const inner = orderedShapes
    .map((s) => {
      if (
        options?.style?.customTitleColor &&
        s.kind === "textbox" &&
        s.id.includes("title")
      ) {
        return renderShapeSvg({ ...s, color: options.style.customTitleColor }, ctx);
      }
      return renderShapeSvg(s, ctx);
    })
    .join("");
  const overlay =
    options?.showAnatomy && options.style
      ? renderAnatomyOverlay(slide, options.style, options.selectedElement)
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SLIDE_WIDTH} ${SLIDE_HEIGHT}" role="img" aria-label="Slide ${slide.index + 1}">
  ${allDefs ? `<defs>${allDefs}</defs>` : ""}
  <rect x="0" y="0" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="${slide.backgroundColor}" />
  ${pattern.layer}
  ${emphasis}
  ${inner}
  ${overlay}
</svg>`;
}
