import rough from "roughjs/bundled/rough.esm.js";

/**
 * Pure string-safe Rough.js SVG generator (zero DOM dependency when running in Node/PowerPoint).
 * Uses `rough.generator()` so hand-drawn rects, dividers, hachure fills, rough-notation-style
 * emphasis marks, and BoldKit-inspired 3px-outlined badges work identically in Step 2 preview
 * AND inside PowerPoint via `Office.CoercionType.XmlSvg`.
 */

type Drawable = ReturnType<ReturnType<typeof rough.generator>["rectangle"]>;

const gen = rough.generator();

function hashSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 2147483647) || 1;
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function drawableToPaths(drawable: Drawable): string {
  const paths = gen.toPaths(drawable);
  return paths
    .map((p) => {
      const fill = p.fill && p.fill !== "none" ? escapeAttr(p.fill) : "none";
      const stroke = p.stroke && p.stroke !== "none" ? escapeAttr(p.stroke) : "none";
      const strokeW = typeof p.strokeWidth === "number" ? p.strokeWidth.toFixed(2) : "1.5";
      return `<path d="${escapeAttr(p.d)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join("");
}

export interface RoughBoxOptions {
  x: number;
  y: number;
  w: number;
  h: number;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  fillStyle?: "solid" | "hachure" | "cross-hatch" | "zigzag";
  roughness?: number;
  seedKey?: string;
  fillWeight?: number;
  hachureGap?: number;
}

export function roughRectPaths(opts: RoughBoxOptions): string {
  const drawable = gen.rectangle(opts.x, opts.y, opts.w, opts.h, {
    stroke: opts.stroke ?? "#3C3C3C",
    strokeWidth: opts.strokeWidth ?? 1.6,
    fill: opts.fill,
    fillStyle: opts.fillStyle ?? "hachure",
    roughness: opts.roughness ?? 1.25,
    bowing: 1.1,
    fillWeight: opts.fillWeight ?? 1.1,
    hachureGap: opts.hachureGap ?? 6,
    seed: hashSeed(opts.seedKey ?? `${opts.x}:${opts.y}:${opts.w}:${opts.h}`),
  });
  return drawableToPaths(drawable);
}

export function roughLinePaths(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts?: { stroke?: string; strokeWidth?: number; roughness?: number; seedKey?: string },
): string {
  const drawable = gen.line(x1, y1, x2, y2, {
    stroke: opts?.stroke ?? "#3C3C3C",
    strokeWidth: opts?.strokeWidth ?? 1.5,
    roughness: opts?.roughness ?? 1.2,
    bowing: 0.9,
    seed: hashSeed(opts?.seedKey ?? `${x1}:${y1}:${x2}:${y2}`),
  });
  return drawableToPaths(drawable);
}

export function roughEllipsePaths(
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts?: {
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
    fillStyle?: "solid" | "hachure" | "cross-hatch" | "zigzag";
    roughness?: number;
    seedKey?: string;
  },
): string {
  const drawable = gen.ellipse(cx, cy, w, h, {
    stroke: opts?.stroke ?? "#3C3C3C",
    strokeWidth: opts?.strokeWidth ?? 1.6,
    fill: opts?.fill,
    fillStyle: opts?.fillStyle ?? "solid",
    roughness: opts?.roughness ?? 1.2,
    seed: hashSeed(opts?.seedKey ?? `${cx}:${cy}:${w}:${h}`),
  });
  return drawableToPaths(drawable);
}

export type RoughEmphasisType = "underline" | "highlight" | "circle" | "box" | "bracket" | "strike-through";

/**
 * Emulates `rough-notation` marks as pure static SVG paths so emphasis underlines,
 * marker highlights, hand-drawn circles, boxes, brackets, and strike-throughs render
 * seamlessly both in Step 2 preview and inside PowerPoint slides behind native text.
 */
export function roughEmphasisPaths(
  type: RoughEmphasisType,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seedKey = "mark",
): string {
  const seed = hashSeed(`${type}:${seedKey}:${x}:${y}:${w}`);
  switch (type) {
    case "underline":
      return (
        roughLinePaths(x, y + h + 2, x + w, y + h + 1, {
          stroke: color,
          strokeWidth: 2.6,
          roughness: 1.4,
          seedKey: `${seed}-1`,
        }) +
        roughLinePaths(x + 2, y + h + 5, x + w - 4, y + h + 4, {
          stroke: color,
          strokeWidth: 1.6,
          roughness: 1.6,
          seedKey: `${seed}-2`,
        })
      );
    case "highlight":
      return `<g opacity="0.42">${roughRectPaths({
        x: x - 3,
        y: y + h * 0.14,
        w: w + 6,
        h: h * 0.78,
        stroke: "none",
        fill: color,
        fillStyle: "solid",
        roughness: 1.5,
        seedKey: `${seed}-hl`,
      })}</g>`;
    case "circle":
      return roughEllipsePaths(x + w / 2, y + h / 2, w + 18, h + 12, {
        stroke: color,
        strokeWidth: 2.2,
        roughness: 1.7,
        seedKey: `${seed}-c`,
      });
    case "box":
      return roughRectPaths({
        x: x - 6,
        y: y - 4,
        w: w + 12,
        h: h + 8,
        stroke: color,
        strokeWidth: 2,
        roughness: 1.35,
        seedKey: `${seed}-b`,
      });
    case "bracket": {
      const bW = 9;
      return (
        roughLinePaths(x - 6, y - 2, x - 6 - bW, y - 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-lt` }) +
        roughLinePaths(x - 6 - bW, y - 2, x - 6 - bW, y + h + 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-ll` }) +
        roughLinePaths(x - 6 - bW, y + h + 2, x - 6, y + h + 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-lb` }) +
        roughLinePaths(x + w + 6, y - 2, x + w + 6 + bW, y - 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-rt` }) +
        roughLinePaths(x + w + 6 + bW, y - 2, x + w + 6 + bW, y + h + 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-rr` }) +
        roughLinePaths(x + w + 6 + bW, y + h + 2, x + w + 6, y + h + 2, { stroke: color, strokeWidth: 2.4, seedKey: `${seed}-rb` })
      );
    }
    case "strike-through":
      return roughLinePaths(x - 2, y + h * 0.54, x + w + 2, y + h * 0.48, {
        stroke: color,
        strokeWidth: 2.8,
        roughness: 1.4,
        seedKey: `${seed}-st`,
      });
  }
}

export function buildStandaloneRoughEmphasisSvg(
  type: RoughEmphasisType,
  widthPt: number,
  heightPt: number,
  color: string,
  seedKey?: string,
): string {
  const pad = 16;
  const vbW = Math.max(40, Math.round(widthPt + pad * 2));
  const vbH = Math.max(24, Math.round(heightPt + pad * 2));
  const inner = roughEmphasisPaths(type, pad, pad, widthPt, heightPt, color, seedKey);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${vbW}" height="${vbH}">${inner}</svg>`;
}

export type BoldKitBadgeKind = "burst" | "star" | "daisy" | "sparkle" | "orbit";

/**
 * BoldKit / neobrutalism.dev-inspired flat-fill 3px-outlined SVG geometric sticker marks.
 */
export function buildBoldKitBadgeSvg(
  kind: BoldKitBadgeKind,
  size: number,
  fill: string,
  stroke = "#000000",
): string {
  const c = size / 2;
  const r = size * 0.42;
  let body = "";
  if (kind === "star") {
    const pts: string[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.38;
      pts.push(`${(c + Math.cos(ang) * rad).toFixed(1)},${(c + Math.sin(ang) * rad).toFixed(1)}`);
    }
    body = `<polygon points="${pts.join(" ")}" fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="3" stroke-linejoin="round" />`;
  } else if (kind === "burst") {
    const pts: string[] = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      const rad = i % 2 === 0 ? r * 1.05 : r * 0.68;
      pts.push(`${(c + Math.cos(ang) * rad).toFixed(1)},${(c + Math.sin(ang) * rad).toFixed(1)}`);
    }
    body = `<polygon points="${pts.join(" ")}" fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="2.5" stroke-linejoin="round" />`;
  } else if (kind === "daisy") {
    const petals: string[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const px = c + Math.cos(ang) * r * 0.56;
      const py = c + Math.sin(ang) * r * 0.56;
      petals.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r * 0.4).toFixed(1)}" fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="2.5" />`);
    }
    body = `${petals.join("")}<circle cx="${c}" cy="${c}" r="${(r * 0.32).toFixed(1)}" fill="#FFD93D" stroke="${escapeAttr(stroke)}" stroke-width="2.5" />`;
  } else if (kind === "orbit") {
    body = `<ellipse cx="${c}" cy="${c}" rx="${r}" ry="${(r * 0.42).toFixed(1)}" transform="rotate(-24 ${c} ${c})" fill="none" stroke="${escapeAttr(stroke)}" stroke-width="3" /><circle cx="${c}" cy="${c}" r="${(r * 0.46).toFixed(1)}" fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="3" />`;
  } else {
    body = `<path d="M ${c} ${c - r} Q ${c} ${c} ${c + r} ${c} Q ${c} ${c} ${c} ${c + r} Q ${c} ${c} ${c - r} ${c} Q ${c} ${c} ${c} ${c - r} Z" fill="${escapeAttr(fill)}" stroke="${escapeAttr(stroke)}" stroke-width="2.8" stroke-linejoin="round" />`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${body}</svg>`;
}
