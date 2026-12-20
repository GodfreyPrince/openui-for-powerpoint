import {
  buildBoldKitBadgeSvg,
  roughEmphasisPaths,
  roughLinePaths,
  roughRectPaths,
  type BoldKitBadgeKind,
} from "./sketchSvg.ts";
import { resolveEra, type DeckStyleConfig } from "../themes/designSystems.ts";

/**
 * PowerPoint-XmlSvg-safe full-slide (960x540) decoration & sticker engine.
 * Every primitive uses explicit `<path>`, `<circle>`, `<rect>`, `<line>`, or `<polygon>`
 * with concrete hex colors (zero `<pattern>`, zero CSS filters, zero `currentColor`)
 * so Microsoft PowerPoint renders the exact same artwork as the taskpane preview.
 */

const SLIDE_W = 960;
const SLIDE_H = 540;

function esc(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function dotGridSvg(
  x0: number,
  y0: number,
  w: number,
  h: number,
  step: number,
  radius: number,
  color: string,
  opacity: number,
): string {
  const parts: string[] = [];
  const cols = Math.floor(w / step);
  const rows = Math.floor(h / step);
  for (let r = 0; r <= rows; r++) {
    const cy = Math.round(y0 + r * step);
    for (let c = 0; c <= cols; c++) {
      const cx = Math.round(x0 + c * step);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${esc(color)}" />`);
    }
  }
  return `<g opacity="${opacity.toFixed(2)}">${parts.join("")}</g>`;
}

function halftoneCornerSvg(
  cx0: number,
  cy0: number,
  cols: number,
  rows: number,
  step: number,
  maxR: number,
  color: string,
  opacity: number,
  flipX = false,
  flipY = false,
): string {
  const dots: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = (r + c) / Math.max(1, cols + rows - 2);
      const rad = Math.max(0.8, maxR * (1 - d * 0.85));
      const x = flipX ? cx0 - c * step : cx0 + c * step;
      const y = flipY ? cy0 - r * step : cy0 + r * step;
      if (rad >= 0.9) {
        dots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${esc(color)}" />`,
        );
      }
    }
  }
  return `<g opacity="${opacity.toFixed(2)}">${dots.join("")}</g>`;
}

function registrationCrosshair(cx: number, cy: number, color: string, opacity = 0.55): string {
  return `<g opacity="${opacity.toFixed(2)}" stroke="${esc(color)}" stroke-width="1" fill="none"><circle cx="${cx}" cy="${cy}" r="5.5"/><line x1="${cx - 9}" y1="${cy}" x2="${cx + 9}" y2="${cy}"/><line x1="${cx}" y1="${cy - 9}" x2="${cx}" y2="${cy + 9}"/></g>`;
}

function hazardStripeSvg(
  x: number,
  y: number,
  w: number,
  h: number,
  fg: string,
  bg: string,
  stripeW = 10,
): string {
  const polys: string[] = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${esc(bg)}"/>`];
  for (let sx = -h; sx < w + h; sx += stripeW * 2) {
    const x1 = Math.max(x, x + sx);
    const x2 = Math.min(x + w, x + sx + stripeW);
    const x3 = Math.min(x + w, x + sx + stripeW + h);
    const x4 = Math.max(x, x + sx + h);
    if (x2 > x && x4 > x) {
      polys.push(
        `<polygon points="${x1},${y + h} ${x2},${y + h} ${x3},${y} ${x4},${y}" fill="${esc(fg)}"/>`,
      );
    }
  }
  return `<g>${polys.join("")}</g>`;
}

function stickerGroup(
  kind: BoldKitBadgeKind,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke: string,
  rotateDeg = 0,
): string {
  const raw = buildBoldKitBadgeSvg(kind, size, fill, stroke);
  const inner = raw.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const cx = x + size / 2;
  const cy = y + size / 2;
  const tf = rotateDeg ? `translate(${x} ${y}) rotate(${rotateDeg} ${size / 2} ${size / 2})` : `translate(${x} ${y})`;
  void cx;
  void cy;
  return `<g transform="${tf}">${inner}</g>`;
}

/**
 * Compact hand-drawn spot doodle (inspired by Open Doodles & Excalidraw)
 * positioned safely in open margin space so it never collides with slide text.
 */
function sketchDoodleGroup(x: number, y: number, color: string, accent: string, seedKey: string): string {
  const spark =
    roughLinePaths(x + 14, y, x + 14, y + 10, { stroke: accent, strokeWidth: 2, seedKey: `${seedKey}-sp1` }) +
    roughLinePaths(x + 4, y + 6, x + 10, y + 12, { stroke: accent, strokeWidth: 1.8, seedKey: `${seedKey}-sp2` }) +
    roughLinePaths(x + 24, y + 6, x + 18, y + 12, { stroke: accent, strokeWidth: 1.8, seedKey: `${seedKey}-sp3` });
  const loop = roughEmphasisPaths("circle", x + 2, y + 16, 24, 18, color, `${seedKey}-lp`);
  const arrow =
    roughLinePaths(x + 28, y + 26, x + 46, y + 18, { stroke: color, strokeWidth: 1.7, seedKey: `${seedKey}-ar1` }) +
    roughLinePaths(x + 40, y + 16, x + 46, y + 18, { stroke: color, strokeWidth: 1.7, seedKey: `${seedKey}-ar2` }) +
    roughLinePaths(x + 43, y + 24, x + 46, y + 18, { stroke: color, strokeWidth: 1.7, seedKey: `${seedKey}-ar3` });
  return `<g opacity="0.82">${spark}${loop}${arrow}</g>`;
}

function hankoSealSvg(x: number, y: number, color: string): string {
  return `<g opacity="0.85"><rect x="${x}" y="${y}" width="26" height="26" rx="2" fill="none" stroke="${esc(color)}" stroke-width="2"/><line x1="${x + 6}" y1="${y + 9}" x2="${x + 20}" y2="${y + 9}" stroke="${esc(color)}" stroke-width="1.6"/><line x1="${x + 13}" y1="${y + 5}" x2="${x + 13}" y2="${y + 21}" stroke="${esc(color)}" stroke-width="1.6"/><line x1="${x + 6}" y1="${y + 17}" x2="${x + 20}" y2="${y + 17}" stroke="${esc(color)}" stroke-width="1.6"/></g>`;
}

export interface SlideDecorOptions {
  slideIndex: number;
  isCover: boolean;
  dark: boolean;
  style: DeckStyleConfig;
}

/**
 * Generates a single full-bleed transparent 960x540 background decor SVG tailored
 * authentically to the active preset & era (Rough.js sketchbook paper, BoldKit
 * stickers, halftone dots, dot-matrix grids, CRT scanlines, blueprint ticks, etc.).
 */
export function buildSlideDecorSvg(opts: SlideDecorOptions): string | null {
  const { style, slideIndex, isCover, dark } = opts;
  const pal = style.palette;
  const era = resolveEra(style);
  const comp = style.composition;
  const parts: string[] = [];
  const seedBase = `${style.presetId}-s${slideIndex}`;

  // 1. Sketchbook / Rough.js / PaperCSS / DoodleCSS era
  if (era.id === "sketchbook") {
    // Subtle notebook horizontal ruled lines + red left margin line
    for (let y = 78; y < SLIDE_H - 42; y += 28) {
      parts.push(
        `<line x1="28" y1="${y}" x2="${SLIDE_W - 28}" y2="${y}" stroke="${dark ? "#2E2A26" : "#DFD8CA"}" stroke-width="0.6" opacity="0.55"/>`,
      );
    }
    parts.push(
      `<line x1="36" y1="22" x2="36" y2="${SLIDE_H - 22}" stroke="${pal.accentBright}" stroke-width="0.9" opacity="0.32"/>`,
    );
    // Spiral notebook rings on far left edge
    for (let y = 48; y < SLIDE_H - 40; y += 44) {
      parts.push(
        `<circle cx="14" cy="${y}" r="4.5" fill="none" stroke="${dark ? "#665E55" : "#8A7F72"}" stroke-width="1.3" opacity="0.55"/>`,
      );
      parts.push(
        `<line x1="6" y1="${y}" x2="14" y2="${y}" stroke="${dark ? "#665E55" : "#8A7F72"}" stroke-width="1.6" opacity="0.55"/>`,
      );
    }
    // Hand-drawn rough underline/accent doodle in top-right safe area (clear of watermark)
    parts.push(sketchDoodleGroup(SLIDE_W - 198, 24, dark ? pal.inkOnDark : pal.ink, pal.accent, seedBase));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 2. BoldKit dot-matrix & Nothing-inspired hardware grid
  if (era.id === "dot-matrix") {
    parts.push(dotGridSvg(20, 28, SLIDE_W - 40, SLIDE_H - 56, 28, 1.3, dark ? pal.borderDark : pal.border, dark ? 0.35 : 0.24));
    parts.push(stickerGroup("orbit", SLIDE_W - 92, 34, 42, pal.accent, dark ? pal.inkOnDark : pal.ink, 0));
    if (isCover) {
      parts.push(stickerGroup("sparkle", SLIDE_W - 134, 72, 26, pal.accentBright, dark ? pal.inkOnDark : pal.ink, 12));
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 3. Burn The Chat / Neobrutalism.dev / RetroUI / Gumroad Pop
  if (comp === "brutalist-poster" || comp === "gumroad-pop") {
    const dotCol = dark ? "#4A362C" : pal.border;
    parts.push(dotGridSvg(24, 30, SLIDE_W - 48, SLIDE_H - 60, 32, 1.15, dotCol, dark ? 0.42 : 0.14));
    const badgeFill = comp === "gumroad-pop" ? "#FF90E8" : pal.accent;
    const badgeStroke = dark ? pal.accent : "#140D0A";
    const secondaryFill = comp === "gumroad-pop" ? "#FFC900" : pal.accentBright;

    if (isCover) {
      parts.push(stickerGroup("burst", SLIDE_W - 118, 96, 56, badgeFill, "#140D0A", -10));
      parts.push(stickerGroup("star", SLIDE_W - 148, 148, 30, secondaryFill, "#140D0A", 14));
      parts.push(stickerGroup("sparkle", 64, SLIDE_H - 122, 28, pal.accentSoft || badgeFill, "#140D0A", -6));
    } else {
      const kinds: BoldKitBadgeKind[] = ["burst", "star", "daisy", "sparkle"];
      const kind = kinds[slideIndex % kinds.length];
      parts.push(stickerGroup(kind, SLIDE_W - 178, 26, 30, badgeFill, badgeStroke, -8));
      parts.push(
        halftoneCornerSvg(
          SLIDE_W - 22,
          SLIDE_H - 22,
          5,
          4,
          10,
          2.6,
          dark ? pal.accentBright : pal.ink,
          dark ? 0.25 : 0.12,
          true,
          true,
        ),
      );
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 4. Risograph Zine (halftone soy-ink + CMYK crop crosshairs + color swatch registration strip)
  if (comp === "riso-overprint") {
    parts.push(halftoneCornerSvg(SLIDE_W - 28, 34, 8, 5, 11, 3.6, "#FF48B0", 0.34, true, false));
    parts.push(halftoneCornerSvg(28, SLIDE_H - 28, 7, 4, 11, 3.2, "#0078BF", 0.3, false, true));
    // Soy-ink CMYK registration swatch bar tucked in bottom-center margin
    const swatches = ["#FF48B0", "#0078BF", "#FFE800", "#1D1B4B"];
    swatches.forEach((col, i) => {
      parts.push(`<rect x="${SLIDE_W / 2 - 44 + i * 22}" y="${SLIDE_H - 22}" width="18" height="6" fill="${col}" opacity="0.72"/>`);
    });
    parts.push(registrationCrosshair(24, 24, "#1D1B4B", 0.55));
    parts.push(registrationCrosshair(SLIDE_W - 24, 24, "#0078BF", 0.55));
    parts.push(registrationCrosshair(24, SLIDE_H - 24, "#FF48B0", 0.55));
    parts.push(registrationCrosshair(SLIDE_W - 24, SLIDE_H - 24, "#1D1B4B", 0.55));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 5. CRT Terminal / Acid Wireframe / Neo-Tokyo / Swiss Punk
  if (comp === "crt-terminal") {
    for (let y = 12; y < SLIDE_H; y += 8) {
      parts.push(`<line x1="0" y1="${y}" x2="${SLIDE_W}" y2="${y}" stroke="${pal.accent}" stroke-width="0.45" opacity="0.08"/>`);
    }
    parts.push(`<rect x="14" y="14" width="${SLIDE_W - 28}" height="${SLIDE_H - 28}" fill="none" stroke="${pal.accent}" stroke-width="1" stroke-dasharray="6,4" opacity="0.35"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "acid-wireframe") {
    parts.push(dotGridSvg(26, 26, SLIDE_W - 52, SLIDE_H - 52, 44, 1.0, "#CCFF00", 0.2));
    parts.push(stickerGroup("star", SLIDE_W - 122, 34, 38, "#CCFF00", "#FF0099", 18));
    parts.push(registrationCrosshair(28, 28, "#FF0099", 0.7));
    parts.push(registrationCrosshair(SLIDE_W - 28, SLIDE_H - 28, "#CCFF00", 0.7));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "neo-tokyo") {
    parts.push(hazardStripeSvg(SLIDE_W - 196, 14, 196, 9, "#FFD400", "#141414", 10));
    parts.push(stickerGroup("burst", SLIDE_W - 124, 36, 32, "#E60023", "#141414", 0));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "swiss-punk") {
    parts.push(halftoneCornerSvg(SLIDE_W - 30, 34, 6, 4, 10, 3.2, pal.accentBright, 0.3, true, false));
    parts.push(stickerGroup("star", SLIDE_W - 118, 34, 34, pal.accent, "#111111", -15));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 6. Teenage Engineering Industrial / Classic Win95
  if (era.id === "classic-win") {
    // Beveled retro OS outer frame + subtle desktop dot texture
    parts.push(`<rect x="6" y="6" width="${SLIDE_W - 12}" height="${SLIDE_H - 12}" fill="none" stroke="#FFFFFF" stroke-width="2"/>`);
    parts.push(`<rect x="8" y="8" width="${SLIDE_W - 16}" height="${SLIDE_H - 16}" fill="none" stroke="#808080" stroke-width="1.5"/>`);
    parts.push(dotGridSvg(20, 30, SLIDE_W - 40, SLIDE_H - 60, 40, 0.9, "#808080", 0.25));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "industrial-te") {
    // Speaker-grille dot perforation cluster + precision ruler ticks
    parts.push(dotGridSvg(SLIDE_W - 128, SLIDE_H - 72, 92, 32, 8, 1.3, dark ? "#5A5A56" : "#A09D94", 0.55));
    for (let tx = 52; tx < SLIDE_W - 52; tx += 48) {
      parts.push(`<line x1="${tx}" y1="22" x2="${tx}" y2="27" stroke="${dark ? "#6A6A66" : "#B0ACA2"}" stroke-width="0.9"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 7. Blueprint Draft
  if (comp === "blueprint-draft") {
    for (let x = 24; x < SLIDE_W; x += 40) {
      parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${SLIDE_H}" stroke="${pal.border}" stroke-width="0.45" opacity="0.28"/>`);
    }
    for (let y = 24; y < SLIDE_H; y += 40) {
      parts.push(`<line x1="0" y1="${y}" x2="${SLIDE_W}" y2="${y}" stroke="${pal.border}" stroke-width="0.45" opacity="0.28"/>`);
    }
    parts.push(registrationCrosshair(SLIDE_W - 44, 44, pal.accent, 0.7));
    parts.push(registrationCrosshair(44, SLIDE_H - 44, pal.accent, 0.55));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 8. Japanese Ma (vermilion Hanko seal stamp)
  if (comp === "japanese-ma") {
    parts.push(hankoSealSvg(SLIDE_W - 84, isCover ? 140 : 28, pal.accent));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  // 9. Tufte / Editorial / Executive / Nordic / Bauhaus / Nocturne refined corner marks
  if (comp === "tufte-paper" || comp === "executive-navy" || comp === "editorial-split" || comp === "atelier-warm") {
    const ruleCol = dark ? pal.borderDark : pal.border;
    parts.push(`<line x1="${SLIDE_W - 60}" y1="22" x2="${SLIDE_W - 52}" y2="22" stroke="${pal.accent}" stroke-width="1.5" opacity="0.7"/>`);
    parts.push(`<line x1="${SLIDE_W - 52}" y1="22" x2="${SLIDE_W - 52}" y2="30" stroke="${ruleCol}" stroke-width="0.9" opacity="0.6"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "bauhaus-block") {
    parts.push(`<circle cx="${SLIDE_W - 156}" cy="46" r="14" fill="none" stroke="${pal.accent}" stroke-width="2.5" opacity="0.8"/>`);
    parts.push(`<circle cx="${SLIDE_W - 156}" cy="46" r="5" fill="${pal.accentBright}" opacity="0.9"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  if (comp === "nocturne-gallery" || comp === "nordic-clean" || comp === "swiss-rail") {
    parts.push(registrationCrosshair(SLIDE_W - 44, 42, pal.accent, 0.45));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_W}" height="${SLIDE_H}" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}">${parts.join("")}</svg>`;
  }

  return null;
}

/**
 * Generates a Rough.js hand-drawn card border + optional hachure fill SVG
 * sized tightly to a single Metric / Card / Callout / Chart frame.
 */
export function buildRoughCardSvg(
  width: number,
  height: number,
  opts: {
    stroke: string;
    fill?: string;
    fillStyle?: "solid" | "hachure" | "cross-hatch" | "zigzag";
    roughness?: number;
    strokeWidth?: number;
    seedKey: string;
  },
): string {
  const pad = 4;
  const w = Math.max(12, Math.round(width));
  const h = Math.max(12, Math.round(height));
  const paths = roughRectPaths({
    x: pad,
    y: pad,
    w: w - pad * 2,
    h: h - pad * 2,
    stroke: opts.stroke,
    strokeWidth: opts.strokeWidth ?? 1.8,
    fill: opts.fill,
    fillStyle: opts.fillStyle ?? "solid",
    roughness: opts.roughness ?? 1.3,
    seedKey: opts.seedKey,
    hachureGap: 7,
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${paths}</svg>`;
}

/**
 * Generates a hand-drawn Rough.js circular badge or diagonal hachure bar SVG
 * so Sketchbook slides look genuinely sketched on paper rather than flat boxes.
 */
export function buildRoughCircleBadgeSvg(
  size: number,
  opts: { stroke: string; fill?: string; roughness?: number; seedKey: string },
): string {
  const s = Math.max(20, Math.round(size));
  const paths = roughEmphasisPaths(
    "circle",
    Math.round(s * 0.22),
    Math.round(s * 0.22),
    Math.round(s * 0.56),
    Math.round(s * 0.56),
    opts.stroke,
    opts.seedKey,
  );
  const bg = opts.fill
    ? `<circle cx="${s / 2}" cy="${s / 2}" r="${Math.round(s * 0.39)}" fill="${esc(opts.fill)}" opacity="0.88"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${bg}${paths}</svg>`;
}
