import { isElementNode, type ElementNode } from "@openuidev/lang-core";
import { buildIconSvg, resolveIconPackForStyle } from "../library/iconResolver.ts";
import { buildRoughCardSvg, buildRoughCircleBadgeSvg, buildSlideDecorSvg } from "../renderer/designDecor.ts";
import { buildStandaloneRoughEmphasisSvg } from "../renderer/sketchSvg.ts";
import {
  resolveEra,
  resolveStyleConfig,
  type DeckStyleConfig,
  type PaletteTokens,
} from "../themes/designSystems.ts";

export const SLIDE_WIDTH = 960;
export const SLIDE_HEIGHT = 540;
export const MARGIN_X = 52;
export const MARGIN_TOP = 32;
export const MARGIN_BOTTOM = 44;
export const CONTENT_WIDTH = SLIDE_WIDTH - MARGIN_X * 2; // 856
export const GAP_Y = 14;
export const GAP_X = 16;

const DEFAULT_STYLE = resolveStyleConfig();

export const THEME = {
  background: DEFAULT_STYLE.palette.canvasLight,
  canvasLight: DEFAULT_STYLE.palette.canvasLight,
  canvasDark: DEFAULT_STYLE.palette.canvasDark,
  surface: DEFAULT_STYLE.palette.surface,
  surfaceDark: DEFAULT_STYLE.palette.surfaceDark,
  border: DEFAULT_STYLE.palette.border,
  borderDark: DEFAULT_STYLE.palette.borderDark,
  textPrimary: DEFAULT_STYLE.palette.ink,
  textMuted: DEFAULT_STYLE.palette.muted,
  accent: DEFAULT_STYLE.palette.accent,
  accentTint: DEFAULT_STYLE.palette.accentTint,
  success: DEFAULT_STYLE.palette.success,
  warning: DEFAULT_STYLE.palette.warning,
  danger: DEFAULT_STYLE.palette.danger,
  white: "#FFFFFF",
} as const;

export interface BaseShapeSpec {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TextBoxShapeSpec extends BaseShapeSpec {
  kind: "textbox";
  text: string;
  fontSize: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  color: string;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  fillColor?: string;
  fillTransparency?: number;
}

export interface RectShapeSpec extends BaseShapeSpec {
  kind:
    | "rect"
    | "roundedRect"
    | "chevron"
    | "ellipse"
    | "rightArrow"
    | "star4"
    | "star5"
    | "star8"
    | "star12"
    | "star16"
    | "seal"
    | "lightning"
    | "diamond"
    | "hexagon"
    | "octagon"
    | "plus"
    | "foldedCorner"
    | "gear";
  fillColor?: string;
  fillTransparency?: number;
  borderColor?: string;
  borderWeight?: number;
  borderDash?: boolean;
  cornerRadiusPt?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  bold?: boolean;
  textColor?: string;
  align?: "left" | "center" | "right";
}

export interface SvgShapeSpec extends BaseShapeSpec {
  kind: "svg";
  svg: string;
  layer?: "back" | "front";
}

export interface LineShapeSpec extends BaseShapeSpec {
  kind: "line";
  color: string;
  weight: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

export interface TableStyleSpec {
  minimalRules: boolean;
  headerBg: string;
  headerFg: string;
  bodyBg: string;
  stripeBg: string;
  bodyFg: string;
  borderColor: string;
  strongBorderColor: string;
  fontFamily: string;
}

export interface TableShapeSpec extends BaseShapeSpec {
  kind: "table";
  headers: string[];
  rows: string[][];
  caption?: string;
  tableStyle?: TableStyleSpec;
}

export type ShapeSpec =
  | TextBoxShapeSpec
  | RectShapeSpec
  | LineShapeSpec
  | TableShapeSpec
  | SvgShapeSpec;

function parseHexColor(hex: string): [number, number, number] {
  const clean = (hex || "#000000").replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexColor(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Guarantees crisp readability for accent text/icons (e.g. prevents marigold #FFC531
 * from washing out on warm cream #FFF3E1 while staying bright on dark #140D0A).
 */
function readableAccentOn(
  preferred: string,
  bgHex: string,
  fallbackPrimary: string,
  minContrast = 3.8,
  altAccent?: string,
): string {
  if (contrastRatio(preferred, bgHex) >= minContrast) return preferred;
  if (altAccent && contrastRatio(altAccent, bgHex) >= minContrast) return altAccent;
  return fallbackPrimary;
}

function brutalBoxKind(style: DeckStyleConfig): "rect" | "roundedRect" {
  const era = resolveEra(style);
  return era.cornerRadiusPt >= 4 ? "roundedRect" : "rect";
}

function brutalCornerRadius(style: DeckStyleConfig): number | undefined {
  const era = resolveEra(style);
  return era.cornerRadiusPt >= 4 ? era.cornerRadiusPt : undefined;
}

function titleTextColor(ctx: SlideRenderCtx, fallback: string): string {
  return ctx.style.customTitleColor || fallback;
}

function isBrutalSurface(ctx: SlideRenderCtx): boolean {
  const eraId = resolveEra(ctx.style).id;
  if (eraId === "brutalist-sharp" || eraId === "brutalist-rounded") return true;
  if (
    eraId === "sketchbook" ||
    eraId === "editorial" ||
    eraId === "luxury" ||
    eraId === "classic-win" ||
    eraId === "early-mac" ||
    eraId === "blueprint" ||
    eraId === "swiss" ||
    eraId === "terminal"
  ) {
    return false;
  }
  return ctx.style.composition === "brutalist-poster" || ctx.style.composition === "gumroad-pop";
}

export interface InteractiveControlSpec {
  id: string;
  statementId?: string;
  slideIndex: number;
  kind: "button" | "input" | "form";
  label: string;
  action?: string;
  fields?: string[];
  submitLabel?: string;
}

export interface SlidePlan {
  index: number;
  title?: string;
  backgroundColor: string;
  shapes: ShapeSpec[];
  speakerNotes: string[];
  interactiveControls: InteractiveControlSpec[];
  versionId?: string;
  versionName?: string;
  slotIndex?: number;
}

export interface DeckLayout {
  width: number;
  height: number;
  slides: SlidePlan[];
}

interface SlideRenderCtx {
  dark: boolean;
  kicker?: string;
  isTopHeader: boolean;
  isCoverSlide: boolean;
  style: DeckStyleConfig;
  marginX: number;
  gapY: number;
  gapX: number;
}

function asString(val: unknown, fallback = ""): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return fallback;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => asString(item)).filter((s) => s.length > 0);
}

function asNumberArray(val: unknown): number[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => (typeof item === "number" && Number.isFinite(item) ? item : 0));
}

function asElementArray(val: unknown): ElementNode[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is ElementNode => isElementNode(item));
}

function estimateWrappedLines(text: string, widthPt: number, fontSizePt: number): number {
  if (!text) return 1;
  // Conservative word-boundary estimate for bold/serif/display fonts + word-wrap slack
  const avgCharWidth = fontSizePt * 0.62;
  const charsPerLine = Math.max(8, Math.floor((widthPt - 10) / avgCharWidth));
  const paragraphs = text.split("\n");
  let lines = 0;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines += 1;
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLen = 0;
    let paraLines = 1;
    for (const word of words) {
      const wLen = word.length;
      if (currentLen === 0) {
        if (wLen > charsPerLine) {
          paraLines += Math.ceil(wLen / charsPerLine) - 1;
          currentLen = wLen % charsPerLine || charsPerLine;
        } else {
          currentLen = wLen;
        }
      } else if (currentLen + 1 + wLen <= charsPerLine) {
        currentLen += 1 + wLen;
      } else {
        paraLines += 1;
        if (wLen > charsPerLine) {
          paraLines += Math.ceil(wLen / charsPerLine) - 1;
          currentLen = wLen % charsPerLine || charsPerLine;
        } else {
          currentLen = wLen;
        }
      }
    }
    lines += paraLines;
  }

  return Math.max(1, lines);
}

function estimateTextHeight(
  text: string,
  widthPt: number,
  fontSizePt: number,
  paddingY = 10,
): number {
  const lines = estimateWrappedLines(text, widthPt, fontSizePt);
  return Math.max(fontSizePt + paddingY, Math.ceil(lines * fontSizePt * 1.44 + paddingY));
}

function estimateTableHeight(
  headers: string[],
  rawRows: unknown[],
  widthPt: number,
): number {
  const rows = rawRows.slice(0, 10).map((r) =>
    Array.isArray(r) ? r.map((cell) => asString(cell)) : [asString(r)],
  );
  const colCount = Math.max(1, headers.length || 1);
  const colW = Math.max(52, widthPt / colCount - 16);
  const hdrLines = Math.max(
    1,
    ...headers.map((h) => estimateWrappedLines(h, colW, 11)),
  );
  let total = Math.max(34, hdrLines * 15 + 14);
  for (const row of rows) {
    const maxLines =
      row.length > 0
        ? Math.max(1, ...row.map((cell) => estimateWrappedLines(cell, colW, 11)))
        : 1;
    total += Math.max(30, maxLines * 15 + 12);
  }
  return Math.max(84, total);
}

function formatCompactNumber(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${n.toLocaleString("en-US")}`;
  return String(n);
}

function densityMetrics(style: DeckStyleConfig): {
  marginX: number;
  gapY: number;
  gapX: number;
} {
  if (style.composition === "japanese-ma") return { marginX: 72, gapY: 20, gapX: 24 };
  if (style.composition === "bauhaus-block") return { marginX: 62, gapY: 14, gapX: 18 };
  if (style.density === "compact") return { marginX: 44, gapY: 11, gapX: 14 };
  if (style.density === "airy") return { marginX: 60, gapY: 17, gapX: 20 };
  return { marginX: MARGIN_X, gapY: GAP_Y, gapX: GAP_X };
}

function formatFolioNumber(index0Based: number, style: DeckStyleConfig): string {
  const num = String(index0Based + 1).padStart(2, "0");
  if (style.composition === "blueprint-draft") return `[${num}]`;
  if (style.composition === "editorial-split" || style.composition === "atelier-warm") {
    return `— ${num}`;
  }
  return num;
}

export function formatFooterLabelShapeId(slideIndex: number): string {
  return `s${slideIndex}-footer`;
}

class SlideBuilder {
  readonly slideIndex: number;
  private shapes: ShapeSpec[] = [];
  private speakerNotes: string[] = [];
  private interactiveControls: InteractiveControlSpec[] = [];
  private shapeSeq = 0;
  readonly slideTitle?: string;
  readonly dark: boolean;
  private readonly style: DeckStyleConfig;
  private readonly marginX: number;
  private readonly isCoverSlide: boolean;
  private readonly footerLabel: string;
  private readonly chromeCount: number;

  constructor(
    slideIndex: number,
    dark: boolean,
    style: DeckStyleConfig,
    marginX: number,
    isCoverSlide: boolean,
    footerLabel: string,
    slideTitle?: string,
  ) {
    this.slideIndex = slideIndex;
    this.dark = dark;
    this.style = style;
    this.marginX = marginX;
    this.isCoverSlide = isCoverSlide;
    this.footerLabel = footerLabel;
    this.slideTitle = slideTitle;
    this.addChrome();
    this.chromeCount = this.shapes.length;
  }

  private addChrome(): void {
    const pal = this.style.palette;
    const comp = this.style.composition;
    const contentW = SLIDE_WIDTH - this.marginX * 2;
    const accentLineColor = this.dark ? pal.accentBright : pal.accent;
    const ruleColor = this.dark ? pal.borderDark : pal.border;

    // Style-faithful vector background layer (dot-matrix, BoldKit stickers, Rough.js notebook lines,
    // halftone clusters, CMYK crosshairs, CRT scanlines, blueprint ticks, Hanko seal, etc.)
    const decorSvg = buildSlideDecorSvg({
      slideIndex: this.slideIndex,
      isCover: this.isCoverSlide,
      dark: this.dark,
      style: this.style,
    });
    if (decorSvg) {
      this.shapes.push({
        kind: "svg",
        id: `s${this.slideIndex}-decor-layer`,
        left: 0,
        top: 0,
        width: SLIDE_WIDTH,
        height: SLIDE_HEIGHT,
        svg: decorSvg,
        layer: "back",
      });
    }

    switch (comp) {
      case "swiss-rail": {
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-swiss-anchor`,
            left: this.marginX,
            top: 40,
            width: 72,
            height: 7,
            fillColor: accentLineColor,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-swiss-vgrid`,
            left: 668,
            top: 0,
            width: 1,
            height: SLIDE_HEIGHT,
            x1: 668,
            y1: 0,
            x2: 668,
            y2: SLIDE_HEIGHT,
            color: this.dark ? pal.borderDark : pal.border,
            weight: 0.75,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-swiss-hgrid`,
            left: 668,
            top: 428,
            width: SLIDE_WIDTH - 668,
            height: 1,
            color: accentLineColor,
            weight: 1.5,
          });
        } else {
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-swiss-rail-div`,
            left: 300,
            top: 30,
            width: 1,
            height: SLIDE_HEIGHT - 84,
            x1: 300,
            y1: 30,
            x2: 300,
            y2: SLIDE_HEIGHT - 54,
            color: ruleColor,
            weight: 0.75,
          });
        }
        return;
      }

      case "japanese-ma": {
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-ma-seal`,
            left: this.marginX,
            top: 138,
            width: 2.5,
            height: 112,
            fillColor: accentLineColor,
          });
        } else {
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-ma-top`,
            left: this.marginX,
            top: 22,
            width: 64,
            height: 1,
            color: accentLineColor,
            weight: 1,
          });
        }
        return;
      }

      case "executive-navy": {
        if (this.dark) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-exec-bar`,
            left: 0,
            top: 0,
            width: SLIDE_WIDTH,
            height: 5,
            fillColor: pal.accentBright,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-exec-horizon`,
            left: this.marginX,
            top: 446,
            width: contentW,
            height: 1,
            color: pal.borderDark,
            weight: 0.75,
          });
        } else {
          // FT Broadsheet double-rule masthead
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-exec-top`,
            left: 0,
            top: 0,
            width: SLIDE_WIDTH,
            height: 3.5,
            fillColor: pal.ink,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-exec-subrule`,
            left: this.marginX,
            top: 10,
            width: contentW,
            height: 1,
            color: pal.accent,
            weight: 0.9,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-exec-mark`,
            left: this.marginX,
            top: 0,
            width: 112,
            height: 3.5,
            fillColor: pal.accent,
          });
        }
        return;
      }

      case "tufte-paper": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-tufte-rule`,
          left: this.marginX,
          top: 16,
          width: contentW,
          height: 2.5,
          fillColor: accentLineColor,
        });
        return;
      }

      case "nocturne-gallery": {
        this.shapes.push({
          kind: "line",
          id: `s${this.slideIndex}-nocturne-top`,
          left: 36,
          top: 20,
          width: SLIDE_WIDTH - 72,
          height: 1,
          color: pal.borderDark,
          weight: 0.75,
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-nocturne-tick`,
          left: 36,
          top: 20,
          width: 48,
          height: 2,
          fillColor: pal.accent,
        });
        return;
      }

      case "bauhaus-block": {
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-bauhaus-cobalt`,
            left: 744,
            top: 0,
            width: 216,
            height: 316,
            fillColor: pal.accent,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-bauhaus-ochre`,
            left: 744,
            top: 316,
            width: 116,
            height: 224,
            fillColor: pal.accentBright,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-bauhaus-inkband`,
            left: 860,
            top: 316,
            width: 100,
            height: 224,
            fillColor: pal.surface,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-bauhaus-v`,
            left: 744,
            top: 0,
            width: 1,
            height: SLIDE_HEIGHT,
            x1: 744,
            y1: 0,
            x2: 744,
            y2: SLIDE_HEIGHT,
            color: pal.ink,
            weight: 1.5,
          });
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-bauhaus-h`,
            left: 744,
            top: 316,
            width: 216,
            height: 1,
            color: pal.ink,
            weight: 1.5,
          });
        } else {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-bauhaus-margin`,
            left: 0,
            top: 0,
            width: 10,
            height: SLIDE_HEIGHT,
            fillColor: pal.accent,
          });
        }
        return;
      }

      case "atelier-warm": {
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-atelier-mat`,
            left: 26,
            top: 22,
            width: SLIDE_WIDTH - 52,
            height: SLIDE_HEIGHT - 44,
            fillColor: this.dark ? pal.surfaceDark : pal.surface,
            borderColor: pal.border,
            borderWeight: 0.75,
          });
          // Fine luxury inner double framing mat
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-atelier-inner-mat`,
            left: 34,
            top: 30,
            width: SLIDE_WIDTH - 68,
            height: SLIDE_HEIGHT - 60,
            borderColor: pal.accent,
            borderWeight: 0.75,
          });
        }
        return;
      }

      case "blueprint-draft": {
        const markCol = this.dark ? pal.accentBright : pal.accent;
        const arm = 14;
        const padX = 22;
        const padY = 18;
        const coords: Array<[number, number, number, number]> = [
          [padX, padY, padX + arm, padY],
          [padX, padY, padX, padY + arm],
          [SLIDE_WIDTH - padX - arm, padY, SLIDE_WIDTH - padX, padY],
          [SLIDE_WIDTH - padX, padY, SLIDE_WIDTH - padX, padY + arm],
          [padX, SLIDE_HEIGHT - padY, padX + arm, SLIDE_HEIGHT - padY],
          [padX, SLIDE_HEIGHT - padY - arm, padX, SLIDE_HEIGHT - padY],
          [SLIDE_WIDTH - padX - arm, SLIDE_HEIGHT - padY, SLIDE_WIDTH - padX, SLIDE_HEIGHT - padY],
          [SLIDE_WIDTH - padX, SLIDE_HEIGHT - padY - arm, SLIDE_WIDTH - padX, SLIDE_HEIGHT - padY],
        ];
        coords.forEach(([x1, y1, x2, y2], idx) => {
          this.shapes.push({
            kind: "line",
            id: `s${this.slideIndex}-bp-mark-${idx}`,
            left: Math.min(x1, x2),
            top: Math.min(y1, y2),
            width: Math.max(1, x2 - x1),
            height: Math.max(1, y2 - y1),
            x1,
            y1,
            x2,
            y2,
            color: markCol,
            weight: 1,
          });
        });
        return;
      }

      case "brutalist-poster": {
        const boxKind = brutalBoxKind(this.style);
        const radius = brutalCornerRadius(this.style);
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-brutal-ember`,
            left: 0,
            top: 380,
            width: SLIDE_WIDTH,
            height: SLIDE_HEIGHT - 380,
            fillColor: pal.accentBright || "#E2241B",
          });
          this.shapes.push({
            kind: boxKind,
            cornerRadiusPt: radius,
            id: `s${this.slideIndex}-brutal-card-shadow`,
            left: 42,
            top: 68,
            width: 882,
            height: 404,
            fillColor: pal.borderStrong || pal.ink || "#140D0A",
          });
          this.shapes.push({
            kind: boxKind,
            cornerRadiusPt: radius,
            id: `s${this.slideIndex}-brutal-card`,
            left: 36,
            top: 62,
            width: 882,
            height: 404,
            fillColor: this.style.customCardColor || pal.canvasLight || "#FFF3E1",
            borderColor: pal.borderStrong || pal.ink || "#140D0A",
            borderWeight: 2.5,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-brutal-winbar`,
            left: 36,
            top: 62,
            width: 882,
            height: 28,
            fillColor: pal.borderStrong || pal.ink || "#140D0A",
          });
          const dots: Array<[number, string]> = [
            [860, pal.accentBright || pal.accent],
            [876, pal.accent],
            [892, pal.muted],
          ];
          dots.forEach(([dx, color], idx) => {
            this.shapes.push({
              kind: "ellipse",
              id: `s${this.slideIndex}-brutal-dot-${idx}`,
              left: dx,
              top: 71,
              width: 10,
              height: 10,
              fillColor: color,
            });
          });
        } else {
          const isSlideZero = this.slideIndex === 0;
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-brutal-top`,
            left: 0,
            top: 0,
            width: SLIDE_WIDTH,
            height: isSlideZero ? 14 : 6,
            fillColor: pal.borderStrong || pal.ink || "#140D0A",
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-brutal-mark`,
            left: this.marginX,
            top: 0,
            width: isSlideZero ? 160 : 120,
            height: isSlideZero ? 14 : 6,
            fillColor: pal.accent,
          });
          if (isSlideZero) {
            const dots: Array<[number, string]> = [
              [SLIDE_WIDTH - 56, pal.accentBright || pal.accent],
              [SLIDE_WIDTH - 42, pal.accent],
              [SLIDE_WIDTH - 28, pal.muted],
            ];
            dots.forEach(([dx, color], idx) => {
              this.shapes.push({
                kind: "ellipse",
                id: `s${this.slideIndex}-brutal-dot-${idx}`,
                left: dx,
                top: 3,
                width: 8,
                height: 8,
                fillColor: color,
              });
            });
            this.shapes.push({
              kind: "rect",
              id: `s${this.slideIndex}-brutal-bottom-ember`,
              left: 0,
              top: SLIDE_HEIGHT - 5,
              width: SLIDE_WIDTH,
              height: 5,
              fillColor: pal.accentBright || pal.accent,
            });
          } else {
            this.shapes.push({
              kind: "star8",
              id: `s${this.slideIndex}-brutal-star`,
              left: SLIDE_WIDTH - 34,
              top: 12,
              width: 14,
              height: 14,
              fillColor: pal.accent,
              borderColor: pal.borderStrong || pal.ink || "#140D0A",
              borderWeight: 1,
            });
          }
        }
        return;
      }

      case "industrial-te": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-te-rail`,
          left: 0,
          top: 0,
          width: SLIDE_WIDTH,
          height: 22,
          fillColor: "#111111",
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-te-led-orange`,
          left: 24,
          top: 7,
          width: 18,
          height: 8,
          fillColor: "#FF5500",
        });
        this.shapes.push({
          kind: "ellipse",
          id: `s${this.slideIndex}-te-led-green`,
          left: 50,
          top: 7,
          width: 8,
          height: 8,
          fillColor: "#00C875",
        });
        this.shapes.push({
          kind: "textbox",
          id: `s${this.slideIndex}-te-telemetry`,
          left: SLIDE_WIDTH - 240,
          top: 3,
          width: 216,
          height: 16,
          text: `UNIT-${String(this.slideIndex + 1).padStart(2, "0")} // OPENUI OP`,
          fontSize: 8.5,
          fontFamily: "Consolas",
          bold: true,
          color: "#EAE8E3",
          align: "right",
          valign: "middle",
        });
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "ellipse",
            id: `s${this.slideIndex}-te-dial`,
            left: 736,
            top: 186,
            width: 160,
            height: 160,
            borderColor: "#FF5500",
            borderWeight: 2,
          });
          this.shapes.push({
            kind: "ellipse",
            id: `s${this.slideIndex}-te-dial-inner`,
            left: 766,
            top: 216,
            width: 100,
            height: 100,
            borderColor: "#4A4A46",
            borderWeight: 1,
          });
        }
        return;
      }

      case "riso-overprint": {
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-riso-cobalt`,
            left: 690,
            top: 34,
            width: 210,
            height: 260,
            fillColor: pal.accentBright || pal.accent,
            fillTransparency: 0.28,
          });
          this.shapes.push({
            kind: "ellipse",
            id: `s${this.slideIndex}-riso-pink`,
            left: 640,
            top: 180,
            width: 220,
            height: 220,
            fillColor: pal.accent,
            fillTransparency: 0.34,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-riso-yellow`,
            left: 48,
            top: 392,
            width: 340,
            height: 54,
            fillColor: pal.chartSeries?.[2] || pal.accentSoft || pal.accent,
            fillTransparency: 0.32,
          });
        } else {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-riso-top-pink`,
            left: this.marginX,
            top: 16,
            width: 180,
            height: 5,
            fillColor: pal.accent,
            fillTransparency: 0.25,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-riso-top-cobalt`,
            left: this.marginX + 168,
            top: 18,
            width: contentW - 168,
            height: 3,
            fillColor: pal.accentBright || pal.accent,
            fillTransparency: 0.25,
          });
        }
        return;
      }

      case "acid-wireframe": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-acid-frame`,
          left: 18,
          top: 14,
          width: SLIDE_WIDTH - 36,
          height: SLIDE_HEIGHT - 28,
          borderColor: "#CCFF00",
          borderWeight: 1.5,
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-acid-tl`,
          left: 14,
          top: 10,
          width: 18,
          height: 6,
          fillColor: "#FF0099",
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-acid-br`,
          left: SLIDE_WIDTH - 32,
          top: SLIDE_HEIGHT - 16,
          width: 18,
          height: 6,
          fillColor: "#FF0099",
        });
        return;
      }

      case "gumroad-pop": {
        const boxKind = brutalBoxKind(this.style);
        const radius = brutalCornerRadius(this.style);
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-gum-pink`,
            left: 0,
            top: 368,
            width: SLIDE_WIDTH,
            height: SLIDE_HEIGHT - 368,
            fillColor: "#FF90E8",
          });
          this.shapes.push({
            kind: boxKind,
            cornerRadiusPt: radius,
            id: `s${this.slideIndex}-gum-card-shadow`,
            left: 44,
            top: 70,
            width: 880,
            height: 402,
            fillColor: "#FFC900",
            borderColor: "#000000",
            borderWeight: 2,
          });
          this.shapes.push({
            kind: boxKind,
            cornerRadiusPt: radius,
            id: `s${this.slideIndex}-gum-card`,
            left: 36,
            top: 62,
            width: 880,
            height: 402,
            fillColor: "#FFFFFF",
            borderColor: "#000000",
            borderWeight: 2.5,
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-gum-winbar`,
            left: 36,
            top: 62,
            width: 880,
            height: 28,
            fillColor: "#000000",
          });
          const gDots: Array<[number, string]> = [
            [860, "#FF90E8"],
            [876, "#FFC900"],
            [892, "#23A094"],
          ];
          gDots.forEach(([dx, color], idx) => {
            this.shapes.push({
              kind: "ellipse",
              id: `s${this.slideIndex}-gum-dot-${idx}`,
              left: dx,
              top: 71,
              width: 10,
              height: 10,
              fillColor: color,
            });
          });
        } else {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-gum-top`,
            left: 0,
            top: 0,
            width: SLIDE_WIDTH,
            height: 6,
            fillColor: "#000000",
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-gum-b1`,
            left: this.marginX,
            top: 0,
            width: 90,
            height: 6,
            fillColor: "#FF90E8",
          });
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-gum-b2`,
            left: this.marginX + 90,
            top: 0,
            width: 60,
            height: 6,
            fillColor: "#FFC900",
          });
          this.shapes.push({
            kind: "lightning",
            id: `s${this.slideIndex}-gum-bolt`,
            left: SLIDE_WIDTH - 34,
            top: 12,
            width: 14,
            height: 16,
            fillColor: "#FFC900",
            borderColor: "#000000",
            borderWeight: 1,
          });
        }
        return;
      }

      case "neo-tokyo": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-tokyo-band`,
          left: 0,
          top: 0,
          width: SLIDE_WIDTH,
          height: 14,
          fillColor: "#141414",
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-tokyo-hazard`,
          left: this.marginX,
          top: 0,
          width: 120,
          height: 14,
          fillColor: "#FFE600",
        });
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-tokyo-stamp`,
          left: SLIDE_WIDTH - this.marginX - 18,
          top: 22,
          width: 18,
          height: 18,
          fillColor: "#E60023",
        });
        return;
      }

      case "crt-terminal": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-crt-frame`,
          left: 16,
          top: 12,
          width: SLIDE_WIDTH - 32,
          height: SLIDE_HEIGHT - 24,
          borderColor: "#FFB000",
          borderWeight: 1,
        });
        this.shapes.push({
          kind: "textbox",
          id: `s${this.slideIndex}-crt-sys`,
          left: 30,
          top: 16,
          width: 300,
          height: 14,
          text: `SYS://OPENUI-PPT // SLIDE_${String(this.slideIndex + 1).padStart(2, "0")}`,
          fontSize: 8.5,
          fontFamily: "Consolas",
          bold: true,
          color: "#33FF66",
        });
        return;
      }

      case "swiss-punk": {
        this.shapes.push({
          kind: "rect",
          id: `s${this.slideIndex}-spunk-top`,
          left: 0,
          top: 0,
          width: SLIDE_WIDTH,
          height: this.isCoverSlide ? 8 : 4,
          fillColor: this.isCoverSlide ? "#FF1E00" : "#0A0A0A",
        });
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-spunk-left`,
            left: 0,
            top: 0,
            width: 10,
            height: SLIDE_HEIGHT,
            fillColor: "#00D9FF",
          });
        } else {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-spunk-mark`,
            left: this.marginX,
            top: 0,
            width: 132,
            height: 4,
            fillColor: "#FF1E00",
          });
        }
        return;
      }

      case "nordic-clean": {
        this.shapes.push({
          kind: "line",
          id: `s${this.slideIndex}-nordic-top`,
          left: this.marginX,
          top: 20,
          width: contentW,
          height: 1,
          color: this.dark ? pal.borderDark : pal.border,
          weight: 0.75,
        });
        return;
      }

      case "editorial-split":
      default: {
        this.shapes.push({
          kind: "line",
          id: `s${this.slideIndex}-ed-masthead`,
          left: this.marginX,
          top: 22,
          width: contentW,
          height: 1,
          color: ruleColor,
          weight: 0.75,
        });
        if (this.isCoverSlide) {
          this.shapes.push({
            kind: "rect",
            id: `s${this.slideIndex}-ed-accent`,
            left: this.marginX,
            top: 22,
            width: 56,
            height: 2.5,
            fillColor: accentLineColor,
          });
        }
        return;
      }
    }
  }

  nextId(prefix: string): string {
    this.shapeSeq += 1;
    return `s${this.slideIndex}-${prefix}-${this.shapeSeq}`;
  }

  addShape(shape: ShapeSpec): void {
    this.shapes.push(shape);
  }

  addNote(note: string): void {
    if (note.trim()) this.speakerNotes.push(note.trim());
  }

  addControl(ctrl: InteractiveControlSpec): void {
    this.interactiveControls.push(ctrl);
  }

  build(): SlidePlan {
    const pal = this.style.palette;
    const footerY = SLIDE_HEIGHT - 34;
    const safeBottom = SLIDE_HEIGHT - MARGIN_BOTTOM - 4;
    const contentShapes = this.shapes.slice(this.chromeCount);

    // Universal post-build safe-area auto-fit: guarantees zero bottom overflow or footer collision
    if (contentShapes.length > 0) {
      let minTop = Infinity;
      let maxBottom = -Infinity;
      for (const s of contentShapes) {
        if (s.top < minTop) minTop = s.top;
        const bottom = s.top + s.height;
        if (bottom > maxBottom) maxBottom = bottom;
      }
      if (maxBottom > safeBottom && maxBottom > minTop) {
        const clampedMinTop = Math.max(16, minTop);
        const avail = Math.max(80, safeBottom - clampedMinTop);
        const scale = Math.max(0.55, avail / (maxBottom - clampedMinTop));
        const fontScale = Math.min(1, scale + 0.08);
        for (const s of contentShapes) {
          s.top = Math.round(clampedMinTop + (s.top - clampedMinTop) * scale);
          s.height = Math.max(s.kind === "line" ? 1 : 12, Math.round(s.height * scale));
          if (s.kind === "line") {
            if (typeof s.y1 === "number") {
              s.y1 = Math.round(clampedMinTop + (s.y1 - clampedMinTop) * scale);
            }
            if (typeof s.y2 === "number") {
              s.y2 = Math.round(clampedMinTop + (s.y2 - clampedMinTop) * scale);
            }
          } else if (s.kind !== "table" && s.kind !== "svg" && typeof s.fontSize === "number") {
            s.fontSize = Math.max(9.5, Math.round(s.fontSize * fontScale * 10) / 10);
          }
        }
      }
    }

    const contentW = SLIDE_WIDTH - this.marginX * 2;
    const showFooterRule = this.style.composition !== "bauhaus-block" || !this.isCoverSlide;
    const footerRuleW =
      this.isCoverSlide && this.style.composition === "bauhaus-block" ? 640 : contentW;

    if (showFooterRule) {
      this.shapes.push({
        kind: "line",
        id: `s${this.slideIndex}-footer-line`,
        left: this.marginX,
        top: footerY,
        width: footerRuleW,
        height: 1,
        color: this.dark ? pal.borderDark : pal.border,
        weight: 0.65,
      });
    }

    if (this.style.composition !== "japanese-ma" && !this.isCoverSlide && this.footerLabel) {
      this.shapes.push({
        kind: "textbox",
        id: `s${this.slideIndex}-footer-kicker`,
        left: this.marginX,
        top: footerY + 6,
        width: Math.min(340, footerRuleW - 90),
        height: 18,
        text: this.footerLabel.toUpperCase(),
        fontSize: 8,
        fontFamily:
          this.style.composition === "blueprint-draft"
            ? this.style.typography.monoFont
            : this.style.typography.bodyFont,
        bold: false,
        color: this.dark ? pal.mutedOnDark : pal.muted,
        align: "left",
        valign: "middle",
      });
    }

    // Oversized architectural folio watermark (Pentagram / Swiss editorial anchoring)
    if (
      !this.isCoverSlide &&
      this.style.composition !== "japanese-ma" &&
      this.style.composition !== "swiss-rail"
    ) {
      this.shapes.push({
        kind: "textbox",
        id: `s${this.slideIndex}-folio-bg`,
        left: SLIDE_WIDTH - this.marginX - 116,
        top: 16,
        width: 116,
        height: 76,
        text: String(this.slideIndex + 1).padStart(2, "0"),
        fontSize: 64,
        fontFamily: this.style.typography.headingFont,
        bold: this.style.typography.boldHeadings !== false,
        color: this.dark ? pal.borderDark : pal.surfaceAlt,
        align: "right",
        valign: "top",
      });
    }

    const folioRightEdge =
      this.isCoverSlide && this.style.composition === "bauhaus-block"
        ? this.marginX + 640
        : SLIDE_WIDTH - this.marginX;

    this.shapes.push({
      kind: "textbox",
      id: formatFooterLabelShapeId(this.slideIndex),
      left: folioRightEdge - 80,
      top: footerY + 6,
      width: 80,
      height: 18,
      text: formatFolioNumber(this.slideIndex, this.style),
      fontSize: 9,
      fontFamily:
        this.style.composition === "blueprint-draft"
          ? this.style.typography.monoFont
          : this.style.typography.headingFont,
      bold: Boolean(this.style.typography.boldHeadings),
      color: this.dark ? pal.accentBright : pal.muted,
      align: "right",
      valign: "middle",
    });

    return {
      index: this.slideIndex,
      title: this.slideTitle,
      backgroundColor: this.dark ? pal.canvasDark : pal.canvasLight,
      shapes: this.shapes,
      speakerNotes: this.speakerNotes,
      interactiveControls: this.interactiveControls,
    };
  }
}

function usesSharpGeometry(ctx: SlideRenderCtx): boolean {
  return (
    ctx.style.surfaceMode === "swiss-grid" ||
    ctx.style.composition === "swiss-rail" ||
    ctx.style.composition === "bauhaus-block" ||
    ctx.style.composition === "blueprint-draft" ||
    ctx.style.composition === "tufte-paper" ||
    ctx.style.composition === "japanese-ma" ||
    ctx.style.composition === "editorial-split" ||
    ctx.style.composition === "nocturne-gallery" ||
    ctx.style.composition === "nordic-clean"
  );
}

function estimateNodeHeight(node: ElementNode, width: number, ctx: SlideRenderCtx): number {
  const p = node.props ?? {};
  switch (node.typeName) {
    case "Title": {
      const text = asString(p.text, "Untitled");
      const subtitle = asString(p.subtitle);
      if (ctx.isCoverSlide && ctx.isTopHeader) {
        const comp = ctx.style.composition;
        const usableW =
          comp === "bauhaus-block"
            ? Math.min(width, 640)
            : comp === "swiss-rail"
              ? Math.min(width, 580)
              : comp === "japanese-ma"
                ? Math.min(width - 28, 760)
                : Math.min(width, SLIDE_WIDTH - ctx.marginX * 2 - 40);
        const kickerH = 24;
        const titleSize =
          comp === "nordic-clean" || comp === "japanese-ma"
            ? 40
            : comp === "brutalist-poster"
              ? 48
              : 46;
        const titleH = estimateTextHeight(text, usableW, titleSize, 8);
        const subH = subtitle ? estimateTextHeight(subtitle, usableW - 16, 16.5, 6) + 10 : 0;
        return kickerH + titleH + subH + 16;
      }
      if (ctx.isTopHeader) {
        const kickerH = 18;
        const titleH = estimateTextHeight(text, width, 28, 4);
        const subH = subtitle ? estimateTextHeight(subtitle, width, 13.5, 4) + 2 : 0;
        return kickerH + titleH + subH + 14;
      }
      const titleH = estimateTextHeight(text, width, 21, 6);
      const subH = subtitle ? estimateTextHeight(subtitle, width, 13.5, 4) + 4 : 0;
      return titleH + subH + 4;
    }
    case "Text": {
      const variant = asString(p.variant, "body");
      const fontSize = variant === "caption" ? 11 : variant === "muted" ? 13 : 15;
      return estimateTextHeight(asString(p.text), width, fontSize, 8);
    }
    case "BoldText":
      return estimateTextHeight(asString(p.text), width, 15.5, 8);
    case "Divider":
      return 10;
    case "Metric":
      return width < 320 ? 112 : ctx.style.surfaceMode === "editorial-rules" ? 118 : 124;
    case "Callout": {
      const title = asString(p.title);
      const text = asString(p.text);
      const titleH = title ? estimateTextHeight(title, width - 28, 10.5, 4) : 0;
      const bodyH = estimateTextHeight(text, width - 28, 13.5, 6);
      return Math.max(60, titleH + bodyH + 22);
    }
    case "Card": {
      const title = asString(p.title);
      const body = asString(p.body);
      const children = asElementArray(p.children);
      const isWin95 = ctx.style.eraId === "classic-win";
      const hasMedallion = width >= 150 && (title.length > 0 || body.length > 0);
      let h = (isWin95 ? 40 : 24) + (hasMedallion ? 44 : 0);
      if (title) h += estimateTextHeight(title, width - 28, 15, 4) + 4;
      if (body) h += estimateTextHeight(body, width - 28, 13.5, 4) + 4;
      for (const child of children) {
        h += estimateNodeHeight(child, width - 28, { ...ctx, isTopHeader: false, isCoverSlide: false }) + 8;
      }
      return Math.max(hasMedallion ? 128 : 82, h);
    }
    case "Table": {
      const headers = asStringArray(p.headers);
      const rows = Array.isArray(p.rows) ? p.rows : [];
      const caption = asString(p.caption);
      const captionH = caption ? 22 : 0;
      const safeHeaders = headers.length > 0 ? headers : ["Column"];
      return estimateTableHeight(safeHeaders, rows, width) + captionH;
    }
    case "BarChart": {
      const labels = asStringArray(p.labels);
      if (labels.length <= 8) {
        return width < 640 ? 236 : ctx.style.composition === "japanese-ma" ? 244 : 264;
      }
      const count = Math.max(1, Math.min(labels.length, 10));
      const titleH = asString(p.title) ? 28 : 0;
      return titleH + count * 30 + 20;
    }
    case "LineChart":
      return 200;
    case "List": {
      const items = asStringArray(p.items);
      if (items.length === 0) return 44;
      let total = 10;
      for (const item of items) {
        total += Math.max(28, estimateTextHeight(item, width - 48, 13.5, 6)) + 8;
      }
      return total;
    }
    case "Steps":
      return 108;
    case "Image":
      return asString(p.caption) ? 166 : 142;
    case "Button":
      return 42;
    case "Input":
      return 58;
    case "Form": {
      const fields = asStringArray(p.fields);
      return Math.max(106, 56 + fields.length * 34 + 34);
    }
    case "Stack": {
      const dir = asString(p.direction, "vertical");
      const children = asElementArray(p.children);
      if (children.length === 0) return 40;
      if (dir === "horizontal") {
        // 2x2 balanced grid inside narrow canvases (e.g. Swiss International right rail)
        if (children.length >= 4 && width < 660) {
          const halfW = (width - ctx.gapX) / 2;
          const row1Max = Math.max(
            estimateNodeHeight(children[0], halfW, { ...ctx, isTopHeader: false, isCoverSlide: false }),
            estimateNodeHeight(children[1], halfW, { ...ctx, isTopHeader: false, isCoverSlide: false }),
          );
          const row2Children = children.slice(2);
          const row2Max = Math.max(
            ...row2Children.map((c) =>
              estimateNodeHeight(c, halfW, { ...ctx, isTopHeader: false, isCoverSlide: false }),
            ),
          );
          return row1Max + ctx.gapY + row2Max;
        }
        const colW = (width - ctx.gapX * (children.length - 1)) / children.length;
        return Math.max(
          ...children.map((c) =>
            estimateNodeHeight(c, colW, { ...ctx, isTopHeader: false, isCoverSlide: false }),
          ),
        );
      }
      return children.reduce(
        (sum, c) =>
          sum +
          estimateNodeHeight(c, width, { ...ctx, isTopHeader: false, isCoverSlide: false }) +
          ctx.gapY,
        0,
      );
    }
    default:
      return 48;
  }
}

function buildTableStyle(
  pal: PaletteTokens,
  style: DeckStyleConfig,
  dark: boolean,
): TableStyleSpec {
  const minimal = style.surfaceMode === "editorial-rules";
  const softTonal = style.surfaceMode === "soft-tonal";
  const comp = style.composition;
  const isBoldTable =
    comp === "brutalist-poster" ||
    comp === "gumroad-pop" ||
    comp === "industrial-te" ||
    comp === "riso-overprint" ||
    comp === "acid-wireframe" ||
    comp === "neo-tokyo" ||
    comp === "crt-terminal" ||
    comp === "swiss-punk" ||
    comp === "blueprint-draft";
  const fontFamily =
    comp === "industrial-te" || comp === "acid-wireframe" || comp === "neo-tokyo" || comp === "crt-terminal"
      ? style.typography.monoFont
      : style.typography.bodyFont;

  if (minimal) {
    return {
      minimalRules: true,
      headerBg: dark ? pal.surfaceDark : pal.canvasLight,
      headerFg: dark ? pal.mutedOnDark : pal.muted,
      bodyBg: dark ? pal.canvasDark : pal.canvasLight,
      stripeBg: dark ? pal.surfaceDark : pal.surface,
      bodyFg: dark ? pal.inkOnDark : pal.ink,
      borderColor: dark ? pal.borderDark : pal.border,
      strongBorderColor: dark ? pal.accentBright : pal.borderStrong,
      fontFamily,
    };
  }

  if (softTonal && !isBoldTable) {
    return {
      minimalRules: true,
      headerBg: dark ? pal.surfaceDark : pal.surfaceAlt,
      headerFg: dark ? pal.inkOnDark : pal.ink,
      bodyBg: dark ? pal.canvasDark : pal.canvasLight,
      stripeBg: dark ? pal.surfaceDark : pal.surface,
      bodyFg: dark ? pal.inkOnDark : pal.ink,
      borderColor: dark ? pal.borderDark : pal.border,
      strongBorderColor: dark ? pal.accentBright : pal.accent,
      fontFamily,
    };
  }

  const headerBg =
    comp === "acid-wireframe" || comp === "crt-terminal"
      ? pal.accent
      : dark
        ? pal.surfaceDark
        : pal.ink;
  const headerFg =
    comp === "acid-wireframe" || comp === "crt-terminal"
      ? readableAccentOn(pal.canvasDark, pal.accent, "#0B0E0C", 4.5, "#FFFFFF")
      : readableAccentOn(pal.accentBright, headerBg, pal.inkOnDark, 3.8, "#FFFFFF");
  const bodyBg = style.customCardColor || (dark ? pal.surfaceDark : pal.canvasLight);
  const stripeBg = dark ? pal.canvasDark : pal.surface;
  return {
    minimalRules: false,
    headerBg,
    headerFg,
    bodyBg,
    stripeBg,
    bodyFg: dark ? pal.inkOnDark : pal.ink,
    borderColor: dark ? pal.borderDark : pal.borderStrong,
    strongBorderColor:
      comp === "riso-overprint" || comp === "acid-wireframe" || comp === "crt-terminal"
        ? pal.accent
        : pal.borderStrong,
    fontFamily,
  };
}

function renderNode(
  node: ElementNode,
  builder: SlideBuilder,
  left: number,
  top: number,
  width: number,
  ctx: SlideRenderCtx,
  forcedHeight?: number,
): number {
  const p = node.props ?? {};
  const pal = ctx.style.palette;
  const headingFont = ctx.style.typography.headingFont;
  const bodyFont = ctx.style.typography.bodyFont;
  const monoFont = ctx.style.typography.monoFont;
  const boldHeadings = ctx.style.typography.boldHeadings !== false;
  const sharp = usesSharpGeometry(ctx);
  const stylePack = resolveIconPackForStyle(ctx.style);
  const comp = ctx.style.composition;

  switch (node.typeName) {
    case "Title": {
      const text = asString(p.text, "Untitled Slide");
      const subtitle = asString(p.subtitle);

      if (ctx.isCoverSlide && ctx.isTopHeader) {
        const usableLeft = comp === "japanese-ma" ? left + 24 : left;
        const usableW =
          comp === "bauhaus-block"
            ? Math.min(width, 640)
            : comp === "swiss-rail"
              ? Math.min(width, 580)
              : comp === "japanese-ma"
                ? Math.min(width - 24, 760)
                : Math.min(width, SLIDE_WIDTH - ctx.marginX * 2 - 40);

        const kickerText = (ctx.kicker || "BRIEFING").toUpperCase();
        const isBrutalCover = isBrutalSurface(ctx);
        const accentCol = isBrutalCover
          ? readableAccentOn(pal.ink, pal.accent, "#140D0A", 4.2, "#FFFFFF")
          : ctx.dark
            ? pal.accentBright
            : pal.accent;

        if (isBrutalCover) {
          const pillW = Math.min(280, Math.max(120, kickerText.length * 8 + 26));
          builder.addShape({
            kind: brutalBoxKind(ctx.style),
            cornerRadiusPt: brutalCornerRadius(ctx.style),
            id: builder.nextId("kicker-pill"),
            left: usableLeft,
            top: top - 2,
            width: pillW,
            height: 22,
            fillColor: pal.accent,
            borderColor: pal.borderStrong,
            borderWeight: 1.75,
          });
        } else if (comp !== "swiss-rail" && comp !== "japanese-ma") {
          builder.addShape({
            kind: "rect",
            id: builder.nextId("kicker-bar"),
            left: usableLeft,
            top: top + 8,
            width: 28,
            height: 2.5,
            fillColor: accentCol,
          });
        }

        builder.addShape({
          kind: "textbox",
          id: builder.nextId("kicker"),
          left:
            isBrutalCover
              ? usableLeft + 10
              : comp === "swiss-rail" || comp === "japanese-ma"
                ? usableLeft
                : usableLeft + 38,
          top: isBrutalCover ? top - 1 : top,
          width:
            isBrutalCover
              ? Math.min(260, usableW - 20)
              : comp === "swiss-rail" || comp === "japanese-ma"
                ? usableW
                : usableW - 38,
          height: 20,
          text: comp === "blueprint-draft" ? `// ${kickerText}` : kickerText,
          fontSize: 9.5,
          fontFamily: comp === "blueprint-draft" || isBrutalCover ? monoFont : bodyFont,
          bold: true,
          color: accentCol,
          valign: "middle",
        });

        let curY = top + 28;
        const titleSize =
          comp === "nordic-clean" || comp === "japanese-ma"
            ? 40
            : isBrutalCover
              ? 48
              : 46;
        const titleH = estimateTextHeight(text, usableW, titleSize, 8);
        const coverMark = ctx.style.emphasisMark;
        if (coverMark && coverMark !== "none") {
          const cMarkW = Math.min(usableW * 0.78, Math.max(140, text.length * (titleSize * 0.52)));
          const cMarkSvg = buildStandaloneRoughEmphasisSvg(
            coverMark,
            cMarkW,
            coverMark === "highlight" ? Math.round(titleSize * 0.78) : 12,
            ctx.dark ? pal.accentBright : pal.accent,
            `${ctx.style.presetId}-cover-${builder.slideIndex}`,
          );
          builder.addShape({
            kind: "svg",
            id: builder.nextId("title-emphasis"),
            left: usableLeft - 10,
            top: coverMark === "highlight" ? curY - 4 : curY + titleH - 18,
            width: cMarkW + 24,
            height: coverMark === "highlight" ? Math.round(titleSize * 1.25) : 32,
            svg: cMarkSvg,
            layer: "back",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("title"),
          left: usableLeft,
          top: curY,
          width: usableW,
          height: titleH,
          text: isBrutalCover ? text.toUpperCase() : text,
          fontSize: titleSize,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: titleTextColor(ctx, isBrutalCover ? pal.ink : ctx.dark ? pal.inkOnDark : pal.ink),
        });
        curY += titleH + 8;

        if (subtitle) {
          const subH = estimateTextHeight(subtitle, usableW - 18, 16.5, 6);
          builder.addShape({
            kind: "line",
            id: builder.nextId("sub-rule"),
            left: usableLeft,
            top: curY,
            width: isBrutalCover ? 72 : 48,
            height: 1,
            color: isBrutalCover ? pal.accentBright || pal.accent : accentCol,
            weight: isBrutalCover ? 2.5 : 1.5,
          });
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("subtitle"),
            left: usableLeft,
            top: curY + 8,
            width: usableW,
            height: subH,
            text: subtitle,
            fontSize: 16.5,
            fontFamily: bodyFont,
            color: isBrutalCover ? pal.muted : ctx.dark ? pal.mutedOnDark : pal.muted,
          });
          curY += subH + 14;
        }
        return curY - top;
      }

      if (ctx.isTopHeader) {
        const kickerText = (ctx.kicker || "SECTION").toUpperCase();
        const bgHex = ctx.dark ? pal.canvasDark : pal.canvasLight;
        const accentBarCol = ctx.dark ? pal.accentBright : pal.accent;
        const kickerTextCol = readableAccentOn(
          accentBarCol,
          bgHex,
          ctx.dark ? pal.inkOnDark : pal.ink,
          4.0,
          ctx.dark ? pal.accentBright : pal.accentBright,
        );

        builder.addShape({
          kind: "rect",
          id: builder.nextId("kicker-bar"),
          left,
          top: top + 6,
          width: 18,
          height: 3,
          fillColor: accentBarCol,
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("kicker"),
          left: left + 26,
          top,
          width: width - 26,
          height: 16,
          text: comp === "blueprint-draft" ? `[${kickerText}]` : kickerText,
          fontSize: 9,
          fontFamily: comp === "blueprint-draft" ? monoFont : bodyFont,
          bold: true,
          color: kickerTextCol,
        });

        let curY = top + 18;
        const titleH = estimateTextHeight(text, width, 28, 4);
        const markType = ctx.style.emphasisMark;
        if (markType && markType !== "none") {
          const markW = Math.min(width * 0.78, Math.max(120, text.length * 16.5));
          const markSvg = buildStandaloneRoughEmphasisSvg(
            markType,
            markW,
            markType === "highlight" ? 28 : 10,
            ctx.dark ? pal.accentBright : pal.accent,
            `${ctx.style.presetId}-t-${builder.slideIndex}`,
          );
          builder.addShape({
            kind: "svg",
            id: builder.nextId("title-emphasis"),
            left: left - 12,
            top: markType === "highlight" ? curY - 4 : curY + titleH - 22,
            width: markW + 32,
            height: markType === "highlight" ? 56 : 34,
            svg: markSvg,
            layer: "back",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("title"),
          left,
          top: curY,
          width,
          height: titleH,
          text,
          fontSize: 28,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: titleTextColor(ctx, ctx.dark ? pal.inkOnDark : pal.ink),
        });
        curY += titleH + 2;

        if (subtitle) {
          const subH = estimateTextHeight(subtitle, width, 13.5, 4);
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("subtitle"),
            left,
            top: curY,
            width,
            height: subH,
            text: subtitle,
            fontSize: 13.5,
            fontFamily: bodyFont,
            color: ctx.dark ? pal.mutedOnDark : pal.muted,
          });
          curY += subH + 4;
        }

        builder.addShape({
          kind: "line",
          id: builder.nextId("header-rule"),
          left,
          top: curY + 2,
          width,
          height: 1,
          color: ctx.dark ? pal.borderDark : pal.borderStrong,
          weight: comp === "japanese-ma" ? 0.5 : 1,
        });
        return curY + 8 - top;
      }

      const titleH = estimateTextHeight(text, width, 21, 6);
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("title"),
        left,
        top,
        width,
        height: titleH,
        text,
        fontSize: 21,
        fontFamily: headingFont,
        bold: boldHeadings,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
      });
      let used = titleH;
      if (subtitle) {
        const subH = estimateTextHeight(subtitle, width, 13.5, 4);
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("subtitle"),
          left,
          top: top + used + 2,
          width,
          height: subH,
          text: subtitle,
          fontSize: 13.5,
          fontFamily: bodyFont,
          color: ctx.dark ? pal.mutedOnDark : pal.muted,
        });
        used += subH + 4;
      }
      return used;
    }

    case "Text": {
      const text = asString(p.text);
      const variant = asString(p.variant, "body");
      const fontSize = variant === "caption" ? 11 : variant === "muted" ? 13 : 15;
      const color = ctx.dark
        ? variant === "body"
          ? pal.inkOnDark
          : pal.mutedOnDark
        : variant === "body"
          ? pal.inkSecondary
          : pal.muted;
      const usableLeft =
        ctx.isCoverSlide && comp === "japanese-ma" ? left + 24 : left;
      const usableWidth =
        ctx.isCoverSlide && comp === "bauhaus-block"
          ? Math.min(width, 640)
          : ctx.isCoverSlide && comp === "japanese-ma"
            ? Math.max(200, width - 24)
            : width;
      const height = estimateTextHeight(text, usableWidth, fontSize, 8);
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("text"),
        left: usableLeft,
        top,
        width: usableWidth,
        height,
        text,
        fontSize,
        fontFamily: bodyFont,
        color,
      });
      return height;
    }

    case "BoldText": {
      const text = asString(p.text);
      const height = estimateTextHeight(text, width, 15.5, 8);
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("bold"),
        left,
        top,
        width,
        height,
        text,
        fontSize: 15.5,
        fontFamily: bodyFont,
        bold: true,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
      });
      return height;
    }

    case "Divider": {
      builder.addShape({
        kind: "line",
        id: builder.nextId("divider"),
        left,
        top: top + 5,
        width,
        height: 1,
        color: ctx.dark ? pal.borderDark : pal.border,
        weight: 0.75,
      });
      return 10;
    }

    case "Metric": {
      const label = asString(p.label, "Metric");
      const value = asString(p.value, "—");
      const delta = asString(p.delta);
      const trend = asString(p.trend, "neutral");

      const trendFg =
        trend === "up"
          ? ctx.dark
            ? pal.accentBright
            : pal.success
          : trend === "down"
            ? pal.danger
            : ctx.dark
              ? pal.mutedOnDark
              : pal.muted;
      const arrow = trend === "up" ? "▲ " : trend === "down" ? "▼ " : "";
      const valFontSize =
        value.length > 11 ? 20 : value.length > 8 ? 25 : value.length > 5 ? 30 : 35;

      const isBrutal = isBrutalSurface(ctx);
      const isRiso = comp === "riso-overprint" && !isBrutal;
      const isGridBoxed =
        ctx.style.eraId === "swiss" ||
        ctx.style.surfaceMode === "swiss-grid" ||
        comp === "swiss-rail" ||
        comp === "bauhaus-block" ||
        comp === "blueprint-draft" ||
        comp === "industrial-te" ||
        comp === "neo-tokyo" ||
        comp === "acid-wireframe" ||
        comp === "crt-terminal" ||
        comp === "swiss-punk";
      const isTonalPad = ctx.style.surfaceMode === "soft-tonal" || comp === "atelier-warm";

      if (isRiso) {
        const height = forcedHeight ?? (width < 320 ? 114 : 124);
        const fgW = Math.max(20, width - 5);
        const fgH = Math.max(20, height - 4);
        const risoFill = ctx.style.customCardColor || pal.canvasLight;
        const risoBorder = pal.borderStrong || pal.ink;
        const risoFg = readableAccentOn(pal.ink, risoFill, "#140D0A", 4.0, "#FFFFFF");
        const risoPlate = trend === "up" ? pal.accent : pal.chartSeries?.[2] || pal.accentBright || pal.accent;
        const risoLabelCol = readableAccentOn(pal.accentBright || pal.accent, risoFill, risoFg, 3.6);
        const risoDeltaCol = trend === "up" ? readableAccentOn(pal.accent, risoFill, risoFg, 3.6) : risoFg;
        builder.addShape({
          kind: "rect",
          id: builder.nextId("metric-overprint"),
          left: left + 5,
          top: top + 4,
          width: fgW,
          height: fgH,
          fillColor: risoPlate,
          fillTransparency: 0.4,
        });
        builder.addShape({
          kind: "rect",
          id: builder.nextId("metric-bg"),
          left,
          top,
          width: fgW,
          height: fgH,
          fillColor: risoFill,
          borderColor: risoBorder,
          borderWeight: 1.5,
        });
        const risoIcon = buildIconSvg(asString(p.icon) || undefined, risoFg, 20, {
          fallbackText: label,
          kind: "metric",
          trend: trend === "up" || trend === "down" ? trend : "neutral",
          stylePack,
        });
        if (risoIcon && fgW >= 120) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("metric-icon"),
            left: left + fgW - 30,
            top: top + 10,
            width: 18,
            height: 18,
            svg: risoIcon,
            layer: "front",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-label"),
          left: left + 12,
          top: top + 11,
          width: fgW - (risoIcon && fgW >= 120 ? 48 : 24),
          height: 18,
          text: label.toUpperCase(),
          fontSize: 9.5,
          fontFamily: monoFont,
          bold: true,
          color: risoLabelCol,
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-value"),
          left: left + 12,
          top: top + 31,
          width: fgW - 24,
          height: 46,
          text: value,
          fontSize: valFontSize,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: titleTextColor(ctx, risoFg),
        });
        if (delta) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("metric-delta"),
            left: left + 12,
            top: top + 82,
            width: fgW - 24,
            height: 20,
            text: `${arrow}${delta}`,
            fontSize: 11.5,
            fontFamily: monoFont,
            bold: true,
            color: risoDeltaCol,
          });
        }
        return height;
      }

      if (isBrutal) {
        const isGum = comp === "gumroad-pop";
        const boxKind = brutalBoxKind(ctx.style);
        const radius = brutalCornerRadius(ctx.style);
        const height = forcedHeight ?? (width < 320 ? 114 : 124);
        const fgW = Math.max(20, width - 4);
        const fgH = Math.max(20, height - 4);
        const cardFill =
          ctx.style.customCardColor ||
          (trend === "up"
            ? pal.accent || "#FFC531"
            : pal.canvasLight || "#FFF3E1");
        const bInk = pal.borderStrong || pal.ink || "#140D0A";
        const bFg = readableAccentOn(pal.ink, cardFill, "#140D0A", 4.0, "#FFFFFF");
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId("metric-shadow"),
          left: left + 4,
          top: top + 4,
          width: fgW,
          height: fgH,
          fillColor: isGum ? "#000000" : bInk,
        });
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId("metric-bg"),
          left,
          top,
          width: fgW,
          height: fgH,
          fillColor: cardFill,
          borderColor: isGum ? "#000000" : bInk,
          borderWeight: 2,
        });
        const iconSvg = buildIconSvg(asString(p.icon) || undefined, bFg, 22, {
          fallbackText: label,
          kind: "metric",
          trend: trend === "up" || trend === "down" ? trend : "neutral",
          strokeScale: 1.15,
          stylePack,
        });
        if (iconSvg && fgW >= 120) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("metric-icon"),
            left: left + fgW - 30,
            top: top + 10,
            width: 18,
            height: 18,
            svg: iconSvg,
            layer: "front",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-label"),
          left: left + 12,
          top: top + 11,
          width: fgW - (iconSvg && fgW >= 120 ? 48 : 24),
          height: 18,
          text: label.toUpperCase(),
          fontSize: 9.5,
          fontFamily: monoFont,
          bold: true,
          color: bFg,
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-value"),
          left: left + 12,
          top: top + 31,
          width: fgW - 24,
          height: 46,
          text: value,
          fontSize: valFontSize,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: titleTextColor(ctx, bFg),
        });
        if (delta) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("metric-delta"),
            left: left + 12,
            top: top + 82,
            width: fgW - 24,
            height: 20,
            text: `${arrow}${delta}`,
            fontSize: 11.5,
            fontFamily: monoFont,
            bold: true,
            color: trend === "down" ? pal.danger || "#A8150F" : bFg,
          });
        }
        return height;
      }

      if (isGridBoxed || isTonalPad) {
        const height = forcedHeight ?? (width < 320 ? 112 : 122);
        const era = resolveEra(ctx.style);
        const metricBg = ctx.dark ? pal.surfaceDark : pal.surface;
        if (era.sketchRoughness > 0) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("metric-rough"),
            left: left - 2,
            top: top - 2,
            width: width + 4,
            height: height + 4,
            svg: buildRoughCardSvg(width + 4, height + 4, {
              stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
              fill: metricBg,
              fillStyle: "solid",
              roughness: era.sketchRoughness,
              strokeWidth: 1.8,
              seedKey: `metric-${label}-${left}`,
            }),
            layer: "back",
          });
        } else {
          builder.addShape({
            kind: "rect",
            id: builder.nextId("metric-bg"),
            left,
            top,
            width,
            height,
            fillColor: metricBg,
            borderColor: isGridBoxed ? (ctx.dark ? pal.borderDark : pal.border) : undefined,
            borderWeight: isGridBoxed ? 0.75 : undefined,
          });
        }
        builder.addShape({
          kind: "rect",
          id: builder.nextId("metric-bar"),
          left,
          top,
          width,
          height: 2.5,
          fillColor:
            trend === "up"
              ? ctx.dark
                ? pal.accentBright
                : pal.accent
              : trend === "down"
                ? pal.danger
                : ctx.dark
                  ? pal.borderDark
                  : pal.ink,
        });
        const mIconCol = readableAccentOn(
          ctx.dark ? pal.accentBright : pal.accent,
          metricBg,
          ctx.dark ? pal.inkOnDark : pal.ink,
          3.2,
        );
        const mIcon = buildIconSvg(asString(p.icon) || undefined, mIconCol, 20, {
          fallbackText: label,
          kind: "metric",
          trend: trend === "up" || trend === "down" ? trend : "neutral",
          stylePack,
        });
        if (mIcon && width >= 120) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("metric-icon"),
            left: left + width - 28,
            top: top + 10,
            width: 16,
            height: 16,
            svg: mIcon,
            layer: "front",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-label"),
          left: left + 12,
          top: top + 11,
          width: width - (mIcon && width >= 120 ? 44 : 24),
          height: 18,
          text: label.toUpperCase(),
          fontSize: 9,
          fontFamily: comp === "blueprint-draft" ? monoFont : bodyFont,
          bold: true,
          color: ctx.dark ? pal.mutedOnDark : pal.muted,
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-value"),
          left: left + 12,
          top: top + 31,
          width: width - 24,
          height: 46,
          text: value,
          fontSize: valFontSize,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
        });
        if (delta) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("metric-delta"),
            left: left + 12,
            top: top + 82,
            width: width - 24,
            height: 20,
            text: `${arrow}${delta}`,
            fontSize: 11.5,
            fontFamily: bodyFont,
            bold: true,
            color: readableAccentOn(trendFg, metricBg, ctx.dark ? pal.inkOnDark : pal.ink, 3.6),
          });
        }
        return height;
      }

      // Open-canvas ledger KPI (Kinfolk, Japanese Ma, Executive, Tufte, Nocturne, Nordic, Sketchbook)
      const height = forcedHeight ?? (width < 320 ? 110 : 118);
      const openBg = ctx.dark ? pal.canvasDark : pal.canvasLight;
      const openEra = resolveEra(ctx.style);
      if (openEra.sketchRoughness > 0) {
        builder.addShape({
          kind: "svg",
          id: builder.nextId("metric-sketch"),
          left: left - 2,
          top: top - 2,
          width: width + 4,
          height: height + 4,
          svg: buildRoughCardSvg(width + 4, height + 4, {
            stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
            fill: ctx.dark ? pal.surfaceDark : pal.surface,
            fillStyle: "solid",
            roughness: openEra.sketchRoughness,
            strokeWidth: 1.7,
            seedKey: `metric-open-${label}-${left}`,
          }),
          layer: "back",
        });
      } else {
        builder.addShape({
          kind: "rect",
          id: builder.nextId("metric-bg"),
          left,
          top,
          width,
          height: 2,
          fillColor:
            trend === "up"
              ? ctx.dark
                ? pal.accentBright
                : pal.accent
              : trend === "down"
                ? pal.danger
                : ctx.dark
                  ? pal.borderDark
                  : pal.ink,
        });
      }
      const openPadX = openEra.sketchRoughness > 0 ? 10 : 0;
      const openIconCol = readableAccentOn(
        ctx.dark ? pal.accentBright : pal.accent,
        openBg,
        ctx.dark ? pal.inkOnDark : pal.ink,
        3.2,
      );
      const openIcon = buildIconSvg(asString(p.icon) || undefined, openIconCol, 20, {
        fallbackText: label,
        kind: "metric",
        trend: trend === "up" || trend === "down" ? trend : "neutral",
        stylePack,
      });
      if (openIcon && width >= 120) {
        builder.addShape({
          kind: "svg",
          id: builder.nextId("metric-icon"),
          left: left + width - (openEra.sketchRoughness > 0 ? 28 : 18),
          top: top + 10,
          width: 16,
          height: 16,
          svg: openIcon,
          layer: "front",
        });
      }
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("metric-label"),
        left: left + openPadX,
        top: top + 10,
        width: width - openPadX - (openIcon && width >= 120 ? 32 : 6),
        height: 18,
        text: label.toUpperCase(),
        fontSize: 9.5,
        fontFamily: bodyFont,
        bold: true,
        color: ctx.dark ? pal.mutedOnDark : pal.muted,
      });
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("metric-value"),
        left: left + openPadX,
        top: top + 30,
        width: width - openPadX * 2 - 6,
        height: 48,
        text: value,
        fontSize: valFontSize,
        fontFamily: headingFont,
        bold: boldHeadings,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
      });
      if (delta) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("metric-delta"),
          left: left + openPadX,
          top: top + 82,
          width: width - openPadX * 2 - 6,
          height: 22,
          text: `${arrow}${delta}`,
          fontSize: 11.5,
          fontFamily: bodyFont,
          bold: true,
          color: readableAccentOn(trendFg, openBg, ctx.dark ? pal.inkOnDark : pal.ink, 3.6),
        });
      }
      return height;
    }

    case "Callout": {
      // Zero left-stripe AI slop: uses editorial horizontal rules + optional matte tonal band
      const title = asString(p.title);
      const text = asString(p.text);
      const tone = asString(p.tone, "info");

      const accentColor =
        tone === "success"
          ? ctx.dark
            ? pal.accentBright
            : pal.success
          : tone === "warning"
            ? pal.warning
            : ctx.dark
              ? pal.accentBright
              : pal.accent;

      const usableLeft =
        ctx.isCoverSlide && comp === "japanese-ma" ? left + 24 : left;
      const usableW =
        ctx.isCoverSlide && comp === "bauhaus-block"
          ? Math.min(width, 640)
          : ctx.isCoverSlide && comp === "japanese-ma"
            ? Math.max(200, width - 24)
            : width;

      const titleH = title ? estimateTextHeight(title, usableW - 24, 10.5, 4) : 0;
      const bodyH = estimateTextHeight(text, usableW - 24, 13.5, 6);
      const height = Math.max(60, titleH + bodyH + 22);

      const isBrutal = isBrutalSurface(ctx);
      const isRiso = comp === "riso-overprint" && !isBrutal;
      const useFilledBand =
        isBrutal ||
        isRiso ||
        ctx.style.eraId === "swiss" ||
        ctx.style.surfaceMode !== "editorial-rules" ||
        comp === "swiss-rail" ||
        comp === "bauhaus-block" ||
        comp === "blueprint-draft" ||
        comp === "industrial-te" ||
        comp === "neo-tokyo" ||
        comp === "acid-wireframe" ||
        comp === "crt-terminal" ||
        comp === "swiss-punk" ||
        comp === "atelier-warm" ||
        comp === "executive-navy";

      if (isRiso) {
        const fgW = Math.max(20, usableW - 5);
        const fgH = Math.max(20, height - 4);
        const risoFill = ctx.style.customCardColor || pal.canvasLight;
        const risoBorder = pal.borderStrong || pal.ink;
        const risoFg = readableAccentOn(pal.ink, risoFill, "#140D0A", 4.0, "#FFFFFF");
        const risoPlate = pal.accentBright || pal.accent;
        builder.addShape({
          kind: "rect",
          id: builder.nextId("callout-overprint"),
          left: usableLeft + 5,
          top: top + 4,
          width: fgW,
          height: fgH,
          fillColor: risoPlate,
          fillTransparency: 0.4,
        });
        builder.addShape({
          kind: "rect",
          id: builder.nextId("callout-bg"),
          left: usableLeft,
          top,
          width: fgW,
          height: fgH,
          fillColor: risoFill,
          borderColor: risoBorder,
          borderWeight: 1.5,
        });
        const risoCalloutIcon = buildIconSvg(asString(p.icon) || undefined, risoFg, 20, {
          fallbackText: `${title} ${text}`,
          kind: "callout",
          tone: tone === "success" || tone === "warning" ? tone : "info",
          stylePack,
        });
        const risoTxtOff = risoCalloutIcon && fgW >= 140 ? 28 : 0;
        if (risoCalloutIcon && fgW >= 140) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("callout-icon"),
            left: usableLeft + 12,
            top: top + 14,
            width: 18,
            height: 18,
            svg: risoCalloutIcon,
            layer: "front",
          });
        }
        let innerTop = top + 10;
        if (title) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("callout-title"),
            left: usableLeft + 14 + risoTxtOff,
            top: innerTop,
            width: fgW - 28 - risoTxtOff,
            height: titleH,
            text: title.toUpperCase(),
            fontSize: 9.5,
            fontFamily: monoFont,
            bold: true,
            color: readableAccentOn(pal.accent, risoFill, risoFg, 3.6),
          });
          innerTop += titleH + 2;
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("callout-text"),
          left: usableLeft + 14 + risoTxtOff,
          top: innerTop,
          width: fgW - 28 - risoTxtOff,
          height: bodyH,
          text,
          fontSize: 13.5,
          fontFamily: bodyFont,
          color: risoFg,
        });
        return height;
      }

      if (isBrutal) {
        const isGum = comp === "gumroad-pop";
        const boxKind = brutalBoxKind(ctx.style);
        const radius = brutalCornerRadius(ctx.style);
        const fgW = Math.max(20, usableW - 4);
        const fgH = Math.max(20, height - 4);
        const cFill = ctx.style.customCardColor || (isGum ? pal.accent || "#FFC900" : pal.surface || "#F6E2C3");
        const cInk = pal.borderStrong || pal.ink || "#140D0A";
        const cFg = readableAccentOn(pal.ink, cFill, "#140D0A", 4.0, "#FFFFFF");
        const cTitleCol = readableAccentOn(pal.accent, cFill, cFg, 3.6, pal.danger || "#A8150F");
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId("callout-shadow"),
          left: usableLeft + 4,
          top: top + 4,
          width: fgW,
          height: fgH,
          fillColor: isGum ? "#000000" : cInk,
        });
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId("callout-bg"),
          left: usableLeft,
          top,
          width: fgW,
          height: fgH,
          fillColor: cFill,
          borderColor: isGum ? "#000000" : cInk,
          borderWeight: 2,
        });
        const cIcon = buildIconSvg(asString(p.icon) || undefined, cTitleCol, 20, {
          fallbackText: `${title} ${text}`,
          kind: "callout",
          tone: tone === "success" || tone === "warning" ? tone : "info",
          strokeScale: 1.15,
          stylePack,
        });
        const txtOff = cIcon && fgW >= 140 ? 28 : 0;
        if (cIcon && fgW >= 140) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("callout-icon"),
            left: usableLeft + 12,
            top: top + 14,
            width: 18,
            height: 18,
            svg: cIcon,
            layer: "front",
          });
        }
        let innerTop = top + 10;
        if (title) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("callout-title"),
            left: usableLeft + 14 + txtOff,
            top: innerTop,
            width: fgW - 28 - txtOff,
            height: titleH,
            text: title.toUpperCase(),
            fontSize: 9.5,
            fontFamily: monoFont,
            bold: true,
            color: cTitleCol,
          });
          innerTop += titleH + 2;
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("callout-text"),
          left: usableLeft + 14 + txtOff,
          top: innerTop,
          width: fgW - 28 - txtOff,
          height: bodyH,
          text,
          fontSize: 13.5,
          fontFamily: bodyFont,
          bold: true,
          color: cFg,
        });
        return height;
      }

      if (useFilledBand) {
        builder.addShape({
          kind: "rect",
          id: builder.nextId("callout-bg"),
          left: usableLeft,
          top,
          width: usableW,
          height,
          fillColor: ctx.dark
            ? pal.surfaceDark
            : tone === "warning"
              ? pal.warningTint
              : pal.surface,
          borderColor:
            comp === "blueprint-draft" || comp === "swiss-rail"
              ? ctx.dark
                ? pal.borderDark
                : pal.border
              : undefined,
          borderWeight: comp === "blueprint-draft" || comp === "swiss-rail" ? 0.75 : undefined,
        });
      }

      builder.addShape({
        kind: "rect",
        id: builder.nextId("callout-top-rule"),
        left: usableLeft,
        top,
        width: useFilledBand ? usableW : Math.min(usableW, 96),
        height: 2,
        fillColor: accentColor,
      });

      const padX = useFilledBand ? 14 : 0;
      const stdCalloutIcon = buildIconSvg(asString(p.icon) || undefined, accentColor, 18, {
        fallbackText: `${title} ${text}`,
        kind: "callout",
        tone: tone === "success" || tone === "warning" ? tone : "info",
        stylePack,
      });
      const stdIconOff = stdCalloutIcon && usableW >= 160 ? 26 : 0;
      if (stdCalloutIcon && usableW >= 160) {
        builder.addShape({
          kind: "svg",
          id: builder.nextId("callout-icon"),
          left: usableLeft + padX,
          top: top + 13,
          width: 17,
          height: 17,
          svg: stdCalloutIcon,
          layer: "front",
        });
      }
      let innerTop = top + 10;
      if (title) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("callout-title"),
          left: usableLeft + padX + stdIconOff,
          top: innerTop,
          width: usableW - padX * 2 - stdIconOff,
          height: titleH,
          text: title.toUpperCase(),
          fontSize: 9.5,
          fontFamily: comp === "blueprint-draft" ? monoFont : bodyFont,
          bold: true,
          color: accentColor,
        });
        innerTop += titleH + 2;
      }

      builder.addShape({
        kind: "textbox",
        id: builder.nextId("callout-text"),
        left: usableLeft + padX + stdIconOff,
        top: innerTop,
        width: usableW - padX * 2 - stdIconOff,
        height: bodyH,
        text,
        fontSize: 13.5,
        fontFamily: bodyFont,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
      });

      if (!useFilledBand) {
        builder.addShape({
          kind: "line",
          id: builder.nextId("callout-bottom-rule"),
          left: usableLeft,
          top: top + height - 1,
          width: usableW,
          height: 1,
          color: ctx.dark ? pal.borderDark : pal.border,
          weight: 0.6,
        });
      }

      return height;
    }

    case "Card": {
      const title = asString(p.title);
      const body = asString(p.body);
      const children = asElementArray(p.children);
      const accent = Boolean(p.accent);
      const height = forcedHeight ?? estimateNodeHeight(node, width, ctx);
      const cardEra = resolveEra(ctx.style);
      const openCanvas =
        cardEra.sketchRoughness <= 0 &&
        (comp === "editorial-split" ||
          comp === "japanese-ma" ||
          comp === "tufte-paper" ||
          comp === "nocturne-gallery" ||
          comp === "nordic-clean");

      const isBrutal = isBrutalSurface(ctx);
      const isRiso = comp === "riso-overprint" && !isBrutal;
      if (isBrutal || isRiso) {
        const isGum = comp === "gumroad-pop";
        const boxKind = isRiso ? "rect" : brutalBoxKind(ctx.style);
        const radius = isRiso ? undefined : brutalCornerRadius(ctx.style);
        const fgW = Math.max(20, width - 5);
        const fgH = Math.max(20, height - 4);
        const cardBorder = isRiso ? pal.borderStrong : isGum ? "#000000" : pal.borderStrong;
        const cardFill =
          ctx.style.customCardColor ||
          (isRiso
            ? pal.canvasLight || "#FAF4E8"
            : accent
              ? pal.accent || "#FFC531"
              : pal.canvasLight || "#FFF3E1");
        const cardFg = readableAccentOn(pal.ink, cardFill, "#140D0A", 4.0, "#FFFFFF");
        const cardBodyFg = readableAccentOn(pal.inkSecondary || pal.ink, cardFill, cardFg, 3.6, "#E5E7EB");
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId(isRiso ? "card-overprint" : "card-shadow"),
          left: left + (isRiso ? 5 : 4),
          top: top + 4,
          width: fgW,
          height: fgH,
          fillColor: isRiso ? pal.accentBright || "#FFE800" : isGum ? "#000000" : cardBorder,
          fillTransparency: isRiso ? 0.38 : undefined,
        });
        builder.addShape({
          kind: boxKind,
          cornerRadiusPt: radius,
          id: builder.nextId("card-bg"),
          left,
          top,
          width: fgW,
          height: fgH,
          fillColor: cardFill,
          borderColor: cardBorder,
          borderWeight: isRiso ? 1.5 : 2,
        });
        const cardIcon = buildIconSvg(asString(p.icon) || undefined, cardFg, 22, {
          fallbackText: `${title} ${body}`,
          kind: "card",
          strokeScale: 1.15,
          stylePack,
        });
        let innerY = top + 14;
        const showMedallion = Boolean(cardIcon) && fgW >= 150;
        if (showMedallion && cardIcon) {
          if (isRiso) {
            builder.addShape({
              kind: "ellipse",
              id: builder.nextId("card-medallion-bg"),
              left: left + 18,
              top: innerY + 3,
              width: 34,
              height: 34,
              fillColor: accent ? pal.accentBright || "#FFE800" : pal.accent || "#FF48B0",
              fillTransparency: 0.42,
            });
            builder.addShape({
              kind: "ellipse",
              id: builder.nextId("card-medallion-ring"),
              left: left + 14,
              top: innerY,
              width: 34,
              height: 34,
              fillColor: cardFill,
              borderColor: cardBorder,
              borderWeight: 1.5,
            });
            builder.addShape({
              kind: "svg",
              id: builder.nextId("card-icon"),
              left: left + 20,
              top: innerY + 6,
              width: 22,
              height: 22,
              svg: cardIcon,
              layer: "front",
            });
          } else {
            const mFill = accent ? pal.canvasLight || "#FFF3E1" : pal.accent || "#FFC531";
            const mIconCol = readableAccentOn(pal.ink, mFill, "#140D0A", 4.0, "#FFFFFF");
            const mIconSvg = buildIconSvg(asString(p.icon) || undefined, mIconCol, 22, {
              fallbackText: `${title} ${body}`,
              kind: "card",
              strokeScale: 1.15,
              stylePack,
            }) || cardIcon;
            builder.addShape({
              kind: boxKind,
              cornerRadiusPt: radius,
              id: builder.nextId("card-medallion-shadow"),
              left: left + 17,
              top: innerY + 3,
              width: 36,
              height: 36,
              fillColor: isGum ? "#000000" : cardBorder,
            });
            builder.addShape({
              kind: boxKind,
              cornerRadiusPt: radius,
              id: builder.nextId("card-medallion-bg"),
              left: left + 14,
              top: innerY,
              width: 36,
              height: 36,
              fillColor: mFill,
              borderColor: isGum ? "#000000" : cardBorder,
              borderWeight: 2,
            });
            builder.addShape({
              kind: "svg",
              id: builder.nextId("card-icon"),
              left: left + 21,
              top: innerY + 7,
              width: 22,
              height: 22,
              svg: mIconSvg,
              layer: "front",
            });
          }
          // Bold card index numeral in top-right corner
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("card-idx"),
            left: left + fgW - 52,
            top: innerY + 4,
            width: 38,
            height: 28,
            text: String(Math.max(1, Math.round((left - 40) / Math.max(120, width)) + 1)).padStart(2, "0"),
            fontSize: 18,
            fontFamily: headingFont,
            bold: boldHeadings,
            color: isRiso ? readableAccentOn(pal.accentBright || pal.accent, cardFill, cardFg, 3.6) : cardFg,
            align: "right",
          });
          innerY += 46;
        }
        if (title) {
          const th = estimateTextHeight(title, fgW - 28, 15, 4);
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("card-title"),
            left: left + 14,
            top: innerY,
            width: fgW - 28,
            height: th,
            text: title,
            fontSize: 15,
            fontFamily: headingFont,
            bold: boldHeadings,
            color: titleTextColor(ctx, cardFg),
          });
          innerY += th + 4;
        }
        if (body) {
          const bh = estimateTextHeight(body, fgW - 28, 13.5, 4);
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("card-body"),
            left: left + 14,
            top: innerY,
            width: fgW - 28,
            height: bh,
            text: body,
            fontSize: 13.5,
            fontFamily: bodyFont,
            color: cardBodyFg,
          });
          innerY += bh + 4;
        }
        for (const child of children) {
          const used = renderNode(child, builder, left + 14, innerY, fgW - 28, {
            ...ctx,
            isTopHeader: false,
            isCoverSlide: false,
          });
          innerY += used + 8;
        }
        return height;
      }

      const cardBg = ctx.dark
        ? pal.surfaceDark
        : accent
          ? pal.accentTint
          : pal.surface;
      if (!openCanvas) {
        if (cardEra.sketchRoughness > 0) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("card-rough"),
            left: left - 2,
            top: top - 2,
            width: width + 4,
            height: height + 4,
            svg: buildRoughCardSvg(width + 4, height + 4, {
              stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
              fill: cardBg,
              fillStyle: "solid",
              roughness: cardEra.sketchRoughness,
              strokeWidth: 1.75,
              seedKey: `card-${title}-${left}-${top}`,
            }),
            layer: "back",
          });
        } else {
          builder.addShape({
            kind: sharp ? "rect" : "roundedRect",
            id: builder.nextId("card-bg"),
            left,
            top,
            width,
            height,
            fillColor: cardBg,
            borderColor:
              comp === "atelier-warm"
                ? undefined
                : ctx.dark
                  ? pal.borderDark
                  : accent
                    ? pal.accent
                    : pal.border,
            borderWeight: comp === "atelier-warm" ? undefined : 0.75,
          });
        }
      }

      const isWin95Card = ctx.style.eraId === "classic-win";
      if (isWin95Card && !openCanvas) {
        // Authentic 90s Win95 window titlebar strip with _ □ × control glyphs
        builder.addShape({
          kind: "rect",
          id: builder.nextId("card-winbar"),
          left: left + 1,
          top: top + 1,
          width: width - 2,
          height: 20,
          fillColor: accent ? "#000080" : "#808080",
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("card-wintitle"),
          left: left + 7,
          top: top + 2,
          width: Math.max(40, width - 58),
          height: 18,
          text: (title || "PANEL.EXE").toUpperCase(),
          fontSize: 8.5,
          fontFamily: monoFont,
          bold: true,
          color: "#FFFFFF",
          valign: "middle",
        });
        ["_","□","×"].forEach((glyph, gIdx) => {
          builder.addShape({
            kind: "rect",
            id: builder.nextId(`card-winbtn-${gIdx}`),
            left: left + width - 48 + gIdx * 15,
            top: top + 4,
            width: 13,
            height: 13,
            fillColor: "#C0C0C0",
            borderColor: "#404040",
            borderWeight: 0.75,
            text: glyph,
            fontSize: 7.5,
            fontFamily: monoFont,
            bold: true,
            textColor: "#000000",
            align: "center",
          });
        });
      } else {
        builder.addShape({
          kind: "rect",
          id: builder.nextId("card-rule"),
          left,
          top,
          width,
          height: accent ? 2.5 : 1.25,
          fillColor: accent ? pal.accent : pal.borderStrong,
        });
      }

      const padX = openCanvas ? 0 : 14;
      const cIconCol = readableAccentOn(
        ctx.dark ? pal.accentBright : pal.accent,
        openCanvas ? (ctx.dark ? pal.canvasDark : pal.canvasLight) : cardBg,
        ctx.dark ? pal.inkOnDark : pal.ink,
        3.2,
      );
      const nonBrutalCardIcon = buildIconSvg(asString(p.icon) || undefined, cIconCol, 22, {
        fallbackText: `${title} ${body}`,
        kind: "card",
        stylePack,
      });
      let innerY = top + (isWin95Card ? 30 : 14);
      const showNonBrutalMedallion = Boolean(nonBrutalCardIcon) && width >= 150;
      if (showNonBrutalMedallion && nonBrutalCardIcon) {
        if (cardEra.sketchRoughness > 0) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId("card-sketch-badge"),
            left: left + padX - 4,
            top: innerY - 4,
            width: 44,
            height: 44,
            svg: buildRoughCircleBadgeSvg(44, {
              stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
              fill: accent ? pal.accentSoft || pal.accentTint : pal.surface,
              seedKey: `badge-${title}-${left}`,
            }),
            layer: "back",
          });
          builder.addShape({
            kind: "svg",
            id: builder.nextId("card-icon"),
            left: left + padX + 7,
            top: innerY + 7,
            width: 22,
            height: 22,
            svg: nonBrutalCardIcon,
            layer: "front",
          });
        } else if (comp === "bauhaus-block") {
          const bShapes: Array<"ellipse" | "rect" | "diamond"> = ["ellipse", "rect", "diamond"];
          const bIdx = Math.max(0, Math.round((left - 40) / Math.max(120, width))) % 3;
          const bFill = bIdx === 0 ? pal.accent : bIdx === 1 ? pal.accentBright : pal.ink;
          const bIcon = buildIconSvg(asString(p.icon) || undefined, "#FFFFFF", 20, {
            fallbackText: `${title} ${body}`,
            kind: "card",
            stylePack,
          });
          builder.addShape({
            kind: bShapes[bIdx],
            id: builder.nextId("card-medallion-bg"),
            left: left + padX,
            top: innerY,
            width: 34,
            height: 34,
            fillColor: bFill,
          });
          if (bIcon) {
            builder.addShape({
              kind: "svg",
              id: builder.nextId("card-icon"),
              left: left + padX + 7,
              top: innerY + 7,
              width: 20,
              height: 20,
              svg: bIcon,
              layer: "front",
            });
          }
        } else if (openCanvas) {
          // Pure open-canvas editorial/minimal icon sitting directly on canvas — zero box!
          builder.addShape({
            kind: "svg",
            id: builder.nextId("card-icon"),
            left: left + padX,
            top: innerY,
            width: 26,
            height: 26,
            svg: nonBrutalCardIcon,
            layer: "front",
          });
        } else {
          // Blueprint / Industrial TE / BoldKit dot-matrix / Win95 crisp framed icon square
          builder.addShape({
            kind: "rect",
            id: builder.nextId("card-medallion-bg"),
            left: left + padX,
            top: innerY,
            width: 34,
            height: 34,
            fillColor: ctx.dark ? pal.canvasDark : pal.canvasLight,
            borderColor: comp === "blueprint-draft" ? pal.accent : ctx.dark ? pal.borderDark : pal.borderStrong,
            borderWeight: comp === "blueprint-draft" ? 1 : 1.5,
            borderDash: comp === "blueprint-draft",
          });
          builder.addShape({
            kind: "svg",
            id: builder.nextId("card-icon"),
            left: left + padX + 7,
            top: innerY + 7,
            width: 20,
            height: 20,
            svg: nonBrutalCardIcon,
            layer: "front",
          });
        }
        innerY += 44;
      }
      if (title) {
        const titleW = width - padX * 2;
        const th = estimateTextHeight(title, titleW, 15, 4);
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("card-title"),
          left: left + padX,
          top: innerY,
          width: titleW,
          height: th,
          text: title,
          fontSize: 15,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: titleTextColor(ctx, ctx.dark ? pal.inkOnDark : pal.ink),
        });
        innerY += th + 4;
      }
      if (body) {
        const bh = estimateTextHeight(body, width - padX * 2, 13.5, 4);
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("card-body"),
          left: left + padX,
          top: innerY,
          width: width - padX * 2,
          height: bh,
          text: body,
          fontSize: 13.5,
          fontFamily: bodyFont,
          color: ctx.dark ? pal.mutedOnDark : pal.inkSecondary,
        });
        innerY += bh + 4;
      }
      for (const child of children) {
        const used = renderNode(child, builder, left + padX, innerY, width - padX * 2, {
          ...ctx,
          isTopHeader: false,
          isCoverSlide: false,
        });
        innerY += used + 8;
      }

      return height;
    }

    case "Table": {
      const headers = asStringArray(p.headers);
      const rawRows = Array.isArray(p.rows) ? p.rows : [];
      const rows = rawRows.slice(0, 10).map((r) =>
        Array.isArray(r) ? r.map((cell) => asString(cell)) : [asString(r)],
      );
      const caption = asString(p.caption);
      const safeHeaders = headers.length > 0 ? headers : ["Column"];
      const naturalTableH = estimateTableHeight(safeHeaders, rows, width);
      const tableHeight =
        typeof forcedHeight === "number"
          ? Math.max(84, Math.min(naturalTableH, forcedHeight - (caption ? 22 : 0)))
          : naturalTableH;

      builder.addShape({
        kind: "table",
        id: builder.nextId("table"),
        left,
        top,
        width,
        height: tableHeight,
        headers: safeHeaders,
        rows,
        caption: caption || undefined,
        tableStyle: buildTableStyle(pal, ctx.style, ctx.dark),
      });

      if (caption) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("table-cap"),
          left,
          top: top + tableHeight + 4,
          width,
          height: 18,
          text: caption,
          fontSize: 10.5,
          fontFamily: bodyFont,
          italic: true,
          color: ctx.dark ? pal.mutedOnDark : pal.muted,
        });
        return tableHeight + 22;
      }
      return tableHeight;
    }

    case "BarChart": {
      const labels = asStringArray(p.labels);
      const values = asNumberArray(p.values);
      const title = asString(p.title);
      const unit = asString(p.unit);
      const count = Math.min(labels.length, 10);

      if (count === 0) {
        builder.addShape({
          kind: "rect",
          id: builder.nextId("barchart-empty"),
          left,
          top,
          width,
          height: 80,
          fillColor: ctx.dark ? pal.surfaceDark : pal.surface,
          text: "Awaiting series values...",
          fontSize: 13,
          fontFamily: bodyFont,
          textColor: ctx.dark ? pal.mutedOnDark : pal.muted,
          align: "center",
        });
        return 80;
      }

      if (count <= 8) {
        const cardH =
          forcedHeight ?? (width < 640 ? 236 : comp === "japanese-ma" ? 244 : 264);
        const isBrutal = isBrutalSurface(ctx) && ctx.style.surfaceMode === "swiss-grid";
        const boxed = ctx.style.surfaceMode !== "editorial-rules";
        const boxW = isBrutal ? Math.max(40, width - 4) : width;
        const boxH = isBrutal ? Math.max(40, cardH - 4) : cardH;
        const bBoxKind = brutalBoxKind(ctx.style);
        const bRadius = brutalCornerRadius(ctx.style);
        const chartCardFill =
          ctx.style.customCardColor ||
          (isBrutal
            ? pal.canvasLight || "#FFF3E1"
            : ctx.dark
              ? pal.surfaceDark
              : pal.surface);
        if (isBrutal) {
          builder.addShape({
            kind: bBoxKind,
            cornerRadiusPt: bRadius,
            id: builder.nextId("barchart-shadow"),
            left: left + 4,
            top: top + 4,
            width: boxW,
            height: boxH,
            fillColor: comp === "gumroad-pop" ? "#000000" : pal.borderStrong || "#140D0A",
          });
        }
        if (boxed) {
          const isSoftMat = !isBrutal && ctx.style.surfaceMode === "soft-tonal";
          builder.addShape({
            kind: isBrutal ? bBoxKind : "rect",
            cornerRadiusPt: isBrutal ? bRadius : undefined,
            id: builder.nextId("barchart-card"),
            left,
            top,
            width: boxW,
            height: boxH,
            fillColor: chartCardFill,
            borderColor: isSoftMat
              ? undefined
              : isBrutal
                ? pal.borderStrong || "#140D0A"
                : ctx.dark
                  ? pal.borderDark
                  : pal.borderStrong,
            borderWeight: isSoftMat ? undefined : isBrutal ? 2 : 1,
          });
        } else {
          builder.addShape({
            kind: "line",
            id: builder.nextId("barchart-top-rule"),
            left,
            top,
            width,
            height: 1,
            color: ctx.dark ? pal.borderDark : pal.borderStrong,
            weight: 1,
          });
        }

        const padX = boxed ? 20 : 4;
        if (title) {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId("barchart-title"),
            left: left + padX,
            top: top + (boxed ? 12 : 2),
            width: width - padX * 2,
            height: 22,
            text: title,
            fontSize: 14,
            fontFamily: headingFont,
            bold: boldHeadings,
            color: ctx.dark ? pal.inkOnDark : pal.ink,
          });
        }

        const plotLeft = left + padX;
        const plotTop = top + (title ? (boxed ? 42 : 34) : 18);
        const plotW = width - padX * 2;
        const plotH = cardH - (title ? 82 : 60);
        const baseLineY = plotTop + plotH;

        for (let g = 1; g <= 3; g++) {
          const gy = Math.round(plotTop + (plotH * (3 - g)) / 3);
          builder.addShape({
            kind: "line",
            id: builder.nextId(`bar-grid-${g}`),
            left: plotLeft,
            top: gy,
            width: plotW,
            height: 1,
            color: ctx.dark ? pal.borderDark : pal.border,
            weight: 0.6,
          });
        }

        builder.addShape({
          kind: "line",
          id: builder.nextId("bar-axis"),
          left: plotLeft,
          top: baseLineY,
          width: plotW,
          height: 1,
          color: ctx.dark ? pal.mutedOnDark : pal.ink,
          weight: 1.25,
        });

        const sliceVals = values.slice(0, count);
        const maxVal = Math.max(1, ...sliceVals.map((v) => Math.abs(v)));
        const slotW = plotW / count;
        const barW = Math.min(58, Math.max(20, Math.round(slotW * 0.5)));

        for (let i = 0; i < count; i++) {
          const val = sliceVals[i] ?? 0;
          const barH = Math.max(8, Math.round((Math.max(0, val) / maxVal) * (plotH - 24)));
          const barX = Math.round(plotLeft + i * slotW + (slotW - barW) / 2);
          const barY = baseLineY - barH;
          const isHighlight = i === count - 1 || val === maxVal;

          const seriesColor =
            pal.chartSeries && pal.chartSeries.length > 0
              ? pal.chartSeries[i % pal.chartSeries.length]
              : undefined;
          const barColor = seriesColor
            ? seriesColor
            : isBrutal
              ? isHighlight
                ? pal.accent
                : pal.accentBright
              : isHighlight
                ? ctx.dark
                  ? pal.accentBright
                  : pal.accent
                : pal.chartMuted;
          if (resolveEra(ctx.style).sketchRoughness > 0 && barH >= 14 && barW >= 16) {
            builder.addShape({
              kind: "svg",
              id: builder.nextId(`bar-sketch-${i}`),
              left: barX - 2,
              top: barY - 2,
              width: barW + 4,
              height: barH + 4,
              svg: buildRoughCardSvg(barW + 4, barH + 4, {
                stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
                fill: barColor,
                fillStyle: isHighlight ? "cross-hatch" : "hachure",
                roughness: 1.0,
                strokeWidth: 1.5,
                seedKey: `bar-${labels[i]}-${i}`,
              }),
              layer: "back",
            });
          } else {
            builder.addShape({
              kind: "rect",
              id: builder.nextId(`bar-fill-${i}`),
              left: barX,
              top: barY,
              width: barW,
              height: barH,
              fillColor: barColor,
              borderColor: isBrutal ? pal.borderStrong : undefined,
              borderWeight: isBrutal ? 1.5 : undefined,
            });
          }

          builder.addShape({
            kind: "textbox",
            id: builder.nextId(`bar-val-${i}`),
            left: Math.round(plotLeft + i * slotW),
            top: barY - 22,
            width: Math.round(slotW),
            height: 20,
            text: `${formatCompactNumber(val)}${unit}`,
            fontSize: width >= 640 ? 12 : 11,
            fontFamily: monoFont,
            bold: true,
            color: isHighlight
              ? readableAccentOn(
                  ctx.dark ? pal.accentBright : pal.accent,
                  boxed ? chartCardFill : ctx.dark ? pal.canvasDark : pal.canvasLight,
                  ctx.dark ? pal.inkOnDark : pal.ink,
                  4.2,
                  ctx.dark ? pal.accentBright : pal.accentBright,
                )
              : ctx.dark
                ? pal.inkOnDark
                : pal.ink,
            align: "center",
            valign: "bottom",
          });

          builder.addShape({
            kind: "textbox",
            id: builder.nextId(`bar-lbl-${i}`),
            left: Math.round(plotLeft + i * slotW),
            top: baseLineY + 6,
            width: Math.round(slotW),
            height: 22,
            text: labels[i],
            fontSize: width >= 640 ? 12 : 11,
            fontFamily: bodyFont,
            bold: isHighlight,
            color: isHighlight
              ? ctx.dark
                ? pal.inkOnDark
                : pal.ink
              : ctx.dark
                ? pal.mutedOnDark
                : pal.muted,
            align: "center",
            valign: "top",
          });
        }

        return cardH;
      }

      let curY = top;
      if (title) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("barchart-title"),
          left,
          top: curY,
          width,
          height: 24,
          text: title,
          fontSize: 14,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
        });
        curY += 28;
      }
      const sliceVals = values.slice(0, count);
      const maxVal = Math.max(1, ...sliceVals.map((v) => Math.abs(v)));
      const labelW = Math.min(180, Math.round(width * 0.24));
      const valueW = 76;
      const trackW = Math.max(80, width - labelW - valueW - 24);
      const rowH = 30;
      for (let i = 0; i < count; i++) {
        const y = curY + i * rowH;
        const val = sliceVals[i] ?? 0;
        const barW = Math.max(6, Math.round((Math.max(0, val) / maxVal) * trackW));
        builder.addShape({
          kind: "textbox",
          id: builder.nextId(`bar-lbl-${i}`),
          left,
          top: y + 2,
          width: labelW,
          height: 22,
          text: labels[i],
          fontSize: 12,
          fontFamily: bodyFont,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
          valign: "middle",
        });
        builder.addShape({
          kind: "rect",
          id: builder.nextId(`bar-track-${i}`),
          left: left + labelW + 8,
          top: y + 6,
          width: trackW,
          height: 14,
          fillColor: ctx.dark ? pal.surfaceDark : pal.surface,
        });
        builder.addShape({
          kind: "rect",
          id: builder.nextId(`bar-fill-${i}`),
          left: left + labelW + 8,
          top: y + 6,
          width: barW,
          height: 14,
          fillColor:
            val === maxVal
              ? ctx.dark
                ? pal.accentBright
                : pal.accent
              : pal.chartMuted,
        });
        builder.addShape({
          kind: "textbox",
          id: builder.nextId(`bar-val-${i}`),
          left: left + labelW + 8 + trackW + 8,
          top: y + 2,
          width: valueW,
          height: 22,
          text: `${formatCompactNumber(val)}${unit}`,
          fontSize: 11.5,
          fontFamily: monoFont,
          bold: true,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
          align: "right",
          valign: "middle",
        });
      }
      return curY - top + count * rowH + 8;
    }

    case "LineChart": {
      const labels = asStringArray(p.labels);
      const values = asNumberArray(p.values);
      const title = asString(p.title);
      const unit = asString(p.unit);
      const cardH = forcedHeight ?? 200;
      const isBrutal = isBrutalSurface(ctx) && ctx.style.surfaceMode === "swiss-grid";
      const boxed = ctx.style.surfaceMode !== "editorial-rules";
      const boxW = isBrutal ? Math.max(40, width - 4) : width;
      const boxH = isBrutal ? Math.max(40, cardH - 4) : cardH;

      const lcBoxKind = brutalBoxKind(ctx.style);
      const lcRadius = brutalCornerRadius(ctx.style);
      if (isBrutal) {
        builder.addShape({
          kind: lcBoxKind,
          cornerRadiusPt: lcRadius,
          id: builder.nextId("linechart-shadow"),
          left: left + 4,
          top: top + 4,
          width: boxW,
          height: boxH,
          fillColor: pal.borderStrong || pal.ink || "#140D0A",
        });
      }
      if (boxed) {
        const isSoftMat = !isBrutal && ctx.style.surfaceMode === "soft-tonal";
        builder.addShape({
          kind: isBrutal ? lcBoxKind : "rect",
          cornerRadiusPt: isBrutal ? lcRadius : undefined,
          id: builder.nextId("linechart-bg"),
          left,
          top,
          width: boxW,
          height: boxH,
          fillColor: ctx.style.customCardColor || (isBrutal ? pal.canvasLight : ctx.dark ? pal.surfaceDark : pal.surface),
          borderColor: isSoftMat
            ? undefined
            : isBrutal
              ? pal.borderStrong || pal.ink
              : ctx.dark
                ? pal.borderDark
                : pal.border,
          borderWeight: isSoftMat ? undefined : isBrutal ? 2 : 0.75,
        });
      } else {
        builder.addShape({
          kind: "line",
          id: builder.nextId("linechart-top-rule"),
          left,
          top,
          width,
          height: 1,
          color: ctx.dark ? pal.borderDark : pal.borderStrong,
          weight: 1,
        });
      }

      const padX = boxed ? 20 : 4;
      if (title) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("linechart-title"),
          left: left + padX,
          top: top + (boxed ? 12 : 2),
          width: width - padX * 2,
          height: 24,
          text: title,
          fontSize: 14,
          fontFamily: headingFont,
          bold: boldHeadings,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
        });
      }

      const plotLeft = left + padX;
      const plotTop = top + (title ? (boxed ? 42 : 34) : 20);
      const plotW = Math.max(120, width - padX * 2);
      const plotH = cardH - (title ? 82 : 62);
      const baseLineY = plotTop + plotH;

      for (let g = 1; g <= 2; g++) {
        const gy = Math.round(plotTop + (plotH * (2 - g)) / 2);
        builder.addShape({
          kind: "line",
          id: builder.nextId(`linechart-grid-${g}`),
          left: plotLeft,
          top: gy,
          width: plotW,
          height: 1,
          color: ctx.dark ? pal.borderDark : pal.border,
          weight: 0.6,
        });
      }

      builder.addShape({
        kind: "line",
        id: builder.nextId("linechart-axis"),
        left: plotLeft,
        top: baseLineY,
        width: plotW,
        height: 1,
        color: ctx.dark ? pal.mutedOnDark : pal.ink,
        weight: 1.25,
      });

      const count = Math.min(labels.length, values.length, 10);
      if (count > 0) {
        const sliceVals = values.slice(0, count);
        const minVal = Math.min(...sliceVals);
        const maxVal = Math.max(...sliceVals);
        const span = maxVal - minVal || 1;
        const usableH = Math.max(36, plotH - 30);

        const pts = sliceVals.map((v, idx) => {
          const x =
            count === 1
              ? plotLeft + plotW / 2
              : plotLeft + 30 + (idx * (plotW - 60)) / (count - 1);
          const norm = (v - minVal) / span;
          const y = plotTop + 18 + usableH * (1 - norm);
          return { x, y, val: v, label: labels[idx] };
        });

        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          builder.addShape({
            kind: "line",
            id: builder.nextId(`line-seg-${i}`),
            left: pt.x,
            top: pt.y,
            width: 1,
            height: Math.max(4, baseLineY - pt.y),
            x1: pt.x,
            y1: pt.y,
            x2: pt.x,
            y2: baseLineY,
            color: pal.chartMuted,
            weight: 1.5,
          });
        }

        const accentCol = ctx.dark ? pal.accentBright : pal.accent;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const isLast = i === pts.length - 1;
          const valW = 60;
          const lblW = 68;
          const clampedValLeft = Math.max(plotLeft, Math.min(plotLeft + plotW - valW, pt.x - valW / 2));
          const clampedLblLeft = Math.max(plotLeft, Math.min(plotLeft + plotW - lblW, pt.x - lblW / 2));

          builder.addShape({
            kind: "ellipse",
            id: builder.nextId(`line-pt-${i}`),
            left: pt.x - 5,
            top: pt.y - 5,
            width: 10,
            height: 10,
            fillColor: isLast ? accentCol : ctx.dark ? pal.canvasDark : pal.canvasLight,
            borderColor: accentCol,
            borderWeight: 2,
          });
          builder.addShape({
            kind: "textbox",
            id: builder.nextId(`line-val-${i}`),
            left: clampedValLeft,
            top: pt.y - 24,
            width: valW,
            height: 18,
            text: `${formatCompactNumber(pt.val)}${unit}`,
            fontSize: 11,
            fontFamily: monoFont,
            bold: true,
            color: isLast ? accentCol : ctx.dark ? pal.inkOnDark : pal.ink,
            align: "center",
          });
          builder.addShape({
            kind: "textbox",
            id: builder.nextId(`line-lbl-${i}`),
            left: clampedLblLeft,
            top: baseLineY + 6,
            width: lblW,
            height: 20,
            text: pt.label,
            fontSize: 11,
            fontFamily: bodyFont,
            color: ctx.dark ? pal.mutedOnDark : pal.muted,
            align: "center",
          });
        }
      }

      return cardH;
    }

    case "List": {
      const items = asStringArray(p.items);
      const ordered = Boolean(p.ordered);
      if (items.length === 0) return 40;

      const totalH = estimateNodeHeight(node, width, ctx);
      let curY = top + 4;
      for (let i = 0; i < items.length; i++) {
        const text = items[i];
        const rowH = Math.max(28, estimateTextHeight(text, width - 48, 13.5, 6));

        if (i > 0) {
          builder.addShape({
            kind: "line",
            id: builder.nextId(`list-rule-${i}`),
            left,
            top: curY - 4,
            width,
            height: 1,
            color: ctx.dark ? pal.borderDark : pal.border,
            weight: 0.6,
          });
        }
        const listIconCol = readableAccentOn(
          ctx.dark ? pal.accentBright : pal.accent,
          ctx.dark ? pal.canvasDark : pal.canvasLight,
          ctx.dark ? pal.inkOnDark : pal.ink,
          3.4,
        );
        const listIconSvg = !ordered
          ? buildIconSvg(undefined, listIconCol, 16, {
              fallbackText: text,
              kind: "list",
              stylePack,
            })
          : null;
        if (listIconSvg) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId(`list-icon-${i}`),
            left: left + 4,
            top: curY + Math.max(0, Math.round((rowH - 16) / 2)),
            width: 16,
            height: 16,
            svg: listIconSvg,
            layer: "front",
          });
        } else {
          builder.addShape({
            kind: "textbox",
            id: builder.nextId(`list-num-${i}`),
            left,
            top: curY,
            width: 34,
            height: rowH,
            text: ordered ? String(i + 1).padStart(2, "0") : "—",
            fontSize: 13,
            fontFamily: comp === "blueprint-draft" ? monoFont : headingFont,
            bold: true,
            color: listIconCol,
            valign: "middle",
          });
        }
        builder.addShape({
          kind: "textbox",
          id: builder.nextId(`list-item-${i}`),
          left: left + 38,
          top: curY,
          width: width - 38,
          height: rowH,
          text,
          fontSize: 13.5,
          fontFamily: bodyFont,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
          valign: "middle",
        });
        curY += rowH + 8;
      }

      return totalH;
    }

    case "Steps": {
      // Architectural horizontal milestone timeline — zero clunky chevrons
      const items = asStringArray(p.items).slice(0, 6);
      const height = 108;
      if (items.length === 0) return height;

      const slotW = width / items.length;
      const trackY = top + 34;
      const accentCol = ctx.dark ? pal.accentBright : pal.accent;
      const firstX = left + slotW / 2;
      const lastX = left + (items.length - 1) * slotW + slotW / 2;

      const stepEra = resolveEra(ctx.style);
      if (items.length > 1) {
        if (stepEra.sketchRoughness > 0) {
          // Draw segment connectors strictly between Rough.js circle edges so lines never cut across icons
          for (let i = 0; i < items.length - 1; i++) {
            const segX1 = left + i * slotW + slotW / 2 + 20;
            const segX2 = left + (i + 1) * slotW + slotW / 2 - 20;
            if (segX2 > segX1 + 2) {
              builder.addShape({
                kind: "line",
                id: builder.nextId(`steps-track-${i}`),
                left: segX1,
                top: trackY,
                width: segX2 - segX1,
                height: 1,
                color: ctx.dark ? pal.borderDark : pal.borderStrong,
                weight: 1.5,
              });
            }
          }
        } else {
          builder.addShape({
            kind: "line",
            id: builder.nextId("steps-track"),
            left: firstX,
            top: trackY,
            width: Math.max(1, lastX - firstX),
            height: 1,
            color: ctx.dark ? pal.borderDark : pal.borderStrong,
            weight: 1.5,
          });
        }
      }

      const squareNode =
        comp === "brutalist-poster" ||
        comp === "gumroad-pop" ||
        comp === "swiss-rail" ||
        comp === "bauhaus-block" ||
        comp === "blueprint-draft" ||
        comp === "tufte-paper" ||
        comp === "executive-navy";
      const isBrutalStep = comp === "brutalist-poster" || comp === "gumroad-pop";

      for (let i = 0; i < items.length; i++) {
        const cx = left + i * slotW + slotW / 2;
        const isLast = i === items.length - 1;
        const nodeSize = 34;
        const nodeFill = isLast
          ? accentCol
          : ctx.dark
            ? pal.surfaceDark
            : pal.surface;
        const nodeInk = isLast
          ? readableAccentOn(ctx.dark ? pal.canvasDark : pal.ink, accentCol, "#140D0A", 4.0, "#FFFFFF")
          : ctx.dark
            ? pal.inkOnDark
            : pal.ink;

        if (stepEra.sketchRoughness > 0) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId(`step-sketch-${i}`),
            left: cx - 22,
            top: trackY - 22,
            width: 44,
            height: 44,
            svg: buildRoughCircleBadgeSvg(44, {
              stroke: ctx.dark ? pal.inkOnDark : pal.borderStrong,
              fill: nodeFill,
              seedKey: `step-${i}-${items[i]}`,
            }),
            layer: "back",
          });
        } else {
          if (isBrutalStep) {
            builder.addShape({
              kind: "rect",
              id: builder.nextId(`step-shadow-${i}`),
              left: cx - nodeSize / 2 + 3,
              top: trackY - nodeSize / 2 + 3,
              width: nodeSize,
              height: nodeSize,
              fillColor: pal.borderStrong || pal.ink || "#140D0A",
            });
          }
          builder.addShape({
            kind: squareNode ? "rect" : "ellipse",
            id: builder.nextId(`step-node-${i}`),
            left: cx - nodeSize / 2,
            top: trackY - nodeSize / 2,
            width: nodeSize,
            height: nodeSize,
            fillColor: nodeFill,
            borderColor: isBrutalStep ? pal.borderStrong || pal.ink : accentCol,
            borderWeight: isBrutalStep ? 2 : 1.5,
          });
        }
        const stIcon = buildIconSvg(undefined, nodeInk, 18, {
          fallbackText: items[i],
          kind: "step",
          stylePack,
        });
        if (stIcon) {
          builder.addShape({
            kind: "svg",
            id: builder.nextId(`step-icon-${i}`),
            left: cx - 9,
            top: trackY - 9,
            width: 18,
            height: 18,
            svg: stIcon,
            layer: "front",
          });
        }

        builder.addShape({
          kind: "textbox",
          id: builder.nextId(`step-num-${i}`),
          left: left + i * slotW + 2,
          top: trackY + 20,
          width: slotW - 4,
          height: 16,
          text: String(i + 1).padStart(2, "0"),
          fontSize: 9,
          fontFamily: monoFont,
          bold: true,
          color: readableAccentOn(accentCol, ctx.dark ? pal.canvasDark : pal.canvasLight, ctx.dark ? pal.inkOnDark : pal.ink, 3.6),
          align: "center",
        });

        builder.addShape({
          kind: "textbox",
          id: builder.nextId(`step-label-${i}`),
          left: left + i * slotW + 4,
          top: trackY + 37,
          width: slotW - 8,
          height: 36,
          text: items[i],
          fontSize: 11.5,
          fontFamily: bodyFont,
          bold: isLast,
          color: ctx.dark ? pal.inkOnDark : pal.ink,
          align: "center",
          valign: "top",
        });
      }
      return height;
    }

    case "Image": {
      const alt = asString(p.alt, "Image placeholder");
      const caption = asString(p.caption);
      const boxH = 140;
      const imgBg = ctx.style.customCardColor || (ctx.dark ? pal.surfaceDark : pal.surface);
      builder.addShape({
        kind: sharp ? "rect" : "roundedRect",
        id: builder.nextId("image"),
        left,
        top,
        width,
        height: boxH,
        fillColor: imgBg,
        borderColor: ctx.dark ? pal.borderDark : pal.borderStrong,
        borderWeight: 1.25,
        borderDash: true,
      });
      const imgIcon = buildIconSvg("palette", readableAccentOn(pal.accent, imgBg, ctx.dark ? pal.inkOnDark : pal.ink, 3.2), 34, {
        fallbackText: alt,
        kind: "card",
        stylePack,
      });
      if (imgIcon) {
        builder.addShape({
          kind: "svg",
          id: builder.nextId("image-icon"),
          left: Math.round(left + width / 2 - 17),
          top: top + 34,
          width: 34,
          height: 34,
          svg: imgIcon,
          layer: "front",
        });
      }
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("image-alt"),
        left: left + 16,
        top: top + 76,
        width: width - 32,
        height: 44,
        text: alt,
        fontSize: 12.5,
        fontFamily: bodyFont,
        color: ctx.dark ? pal.mutedOnDark : pal.muted,
        align: "center",
        valign: "top",
      });
      if (caption) {
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("image-cap"),
          left,
          top: top + boxH + 4,
          width,
          height: 20,
          text: caption,
          fontSize: 10.5,
          fontFamily: bodyFont,
          italic: true,
          color: ctx.dark ? pal.mutedOnDark : pal.muted,
          align: "center",
        });
        return boxH + 24;
      }
      return boxH;
    }

    case "Button": {
      const label = asString(p.label, "Action");
      const action = asString(p.action);
      const btnW = Math.min(280, Math.max(190, label.length * 8 + 56));
      const btnH = 38;
      const btnId = builder.nextId("btn");
      const btnBrutal = isBrutalSurface(ctx);
      const btnBg = btnBrutal ? pal.accent || "#FFC531" : ctx.dark ? pal.inkOnDark : pal.ink;
      const btnFg = btnBrutal
        ? readableAccentOn(pal.ink, btnBg, "#140D0A", 4.0, "#FFFFFF")
        : ctx.dark
          ? pal.canvasDark
          : pal.canvasLight;
      if (btnBrutal) {
        builder.addShape({
          kind: brutalBoxKind(ctx.style),
          cornerRadiusPt: brutalCornerRadius(ctx.style),
          id: `${btnId}-shadow`,
          left: left + 3,
          top: top + 3,
          width: btnW,
          height: btnH,
          fillColor: pal.borderStrong || "#140D0A",
        });
      }
      builder.addShape({
        kind: sharp || btnBrutal ? "rect" : "roundedRect",
        id: btnId,
        left,
        top,
        width: btnW,
        height: btnH,
        fillColor: btnBg,
        borderColor: btnBrutal ? pal.borderStrong || "#140D0A" : undefined,
        borderWeight: btnBrutal ? 2 : undefined,
        text: label,
        fontSize: 12.5,
        fontFamily: bodyFont,
        bold: true,
        textColor: btnFg,
        align: "center",
      });
      const btnIcon = buildIconSvg(asString(p.icon) || undefined, btnFg, 15, {
        fallbackText: label,
        kind: "button",
        stylePack,
      });
      if (btnIcon) {
        builder.addShape({
          kind: "svg",
          id: `${btnId}-icon`,
          left: left + btnW - 24,
          top: top + 11.5,
          width: 15,
          height: 15,
          svg: btnIcon,
          layer: "front",
        });
      }
      builder.addControl({
        id: btnId,
        statementId: node.statementId,
        slideIndex: builder.slideIndex,
        kind: "button",
        label,
        action: action || undefined,
      });
      builder.addNote(
        `[OpenUI Interactive Control — Button "${label}"]${action ? ` Action: ${action}` : " Execute live from the OpenUI Task Pane."}`,
      );
      return 42;
    }

    case "Input": {
      const label = asString(p.label, "Field");
      const placeholder = asString(p.placeholder, "Enter value...");
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("input-lbl"),
        left,
        top,
        width,
        height: 20,
        text: label,
        fontSize: 11.5,
        fontFamily: bodyFont,
        bold: true,
        color: ctx.dark ? pal.mutedOnDark : pal.muted,
      });
      const inputId = builder.nextId("input-box");
      builder.addShape({
        kind: sharp ? "rect" : "roundedRect",
        id: inputId,
        left,
        top: top + 20,
        width: Math.min(420, width),
        height: 34,
        fillColor: ctx.dark ? pal.surfaceDark : "#FFFFFF",
        borderColor: ctx.dark ? pal.borderDark : pal.border,
        borderWeight: 1,
        text: placeholder,
        fontSize: 12.5,
        fontFamily: bodyFont,
        textColor: ctx.dark ? pal.mutedOnDark : pal.muted,
        align: "left",
      });
      builder.addControl({
        id: inputId,
        statementId: node.statementId,
        slideIndex: builder.slideIndex,
        kind: "input",
        label,
        action: placeholder,
      });
      builder.addNote(
        `[OpenUI Interactive Control — Input "${label}"] Placeholder: "${placeholder}". Editable live in the OpenUI Task Pane.`,
      );
      return 56;
    }

    case "Form": {
      const title = asString(p.title, "Form");
      const fields = asStringArray(p.fields);
      const submitLabel = asString(p.submitLabel, "Submit");
      const height = Math.max(106, 56 + fields.length * 34 + 34);
      const formId = builder.nextId("form-bg");

      builder.addShape({
        kind: sharp ? "rect" : "roundedRect",
        id: formId,
        left,
        top,
        width,
        height,
        fillColor: ctx.dark ? pal.surfaceDark : pal.surface,
        borderColor: ctx.dark ? pal.borderDark : pal.border,
        borderWeight: 0.75,
      });
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("form-title"),
        left: left + 14,
        top: top + 10,
        width: width - 28,
        height: 22,
        text: title,
        fontSize: 15,
        fontFamily: headingFont,
        bold: boldHeadings,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
      });

      let fy = top + 36;
      for (let i = 0; i < fields.length; i++) {
        builder.addShape({
          kind: sharp ? "rect" : "roundedRect",
          id: builder.nextId(`form-field-${i}`),
          left: left + 14,
          top: fy,
          width: width - 28,
          height: 26,
          fillColor: ctx.dark ? pal.canvasDark : "#FFFFFF",
          borderColor: ctx.dark ? pal.borderDark : pal.border,
          borderWeight: 0.75,
          text: fields[i],
          fontSize: 12,
          fontFamily: bodyFont,
          textColor: ctx.dark ? pal.mutedOnDark : pal.muted,
          align: "left",
        });
        fy += 34;
      }

      builder.addShape({
        kind: sharp ? "rect" : "roundedRect",
        id: builder.nextId("form-submit"),
        left: left + 14,
        top: fy + 2,
        width: 160,
        height: 30,
        fillColor: ctx.dark ? pal.inkOnDark : pal.ink,
        text: submitLabel,
        fontSize: 12.5,
        fontFamily: bodyFont,
        bold: true,
        textColor: ctx.dark ? pal.canvasDark : pal.canvasLight,
        align: "center",
      });

      builder.addControl({
        id: formId,
        statementId: node.statementId,
        slideIndex: builder.slideIndex,
        kind: "form",
        label: title,
        fields,
        submitLabel,
      });
      builder.addNote(
        `[OpenUI Interactive Control — Form "${title}"] Fields: ${fields.join(", ") || "none"}. Submit: "${submitLabel}". Submittable live from the OpenUI Task Pane.`,
      );
      return height;
    }

    case "Stack": {
      const dir = asString(p.direction, "vertical");
      const children = asElementArray(p.children);
      if (children.length === 0) return 0;

      if (dir === "horizontal") {
        const childCtx = { ...ctx, isTopHeader: false, isCoverSlide: false };
        // Inside narrow right-hand canvas (Swiss 2-col rail), auto-wrap 4+ siblings into clean 2x2 grid
        if (children.length >= 4 && width < 660) {
          const halfW = (width - ctx.gapX) / 2;
          let rowTop = top;
          let totalH = 0;
          for (let r = 0; r < children.length; r += 2) {
            const pair = children.slice(r, r + 2);
            const rowTargetHeight = Math.max(
              ...pair.map((nodeItem) => estimateNodeHeight(nodeItem, halfW, childCtx)),
            );
            let rowMax = 0;
            for (let c = 0; c < pair.length; c++) {
              const targetH =
                pair[c].typeName === "Card" || pair[c].typeName === "Metric"
                  ? rowTargetHeight
                  : undefined;
              const used = renderNode(
                pair[c],
                builder,
                left + c * (halfW + ctx.gapX),
                rowTop,
                halfW,
                childCtx,
                targetH,
              );
              if (used > rowMax) rowMax = used;
            }
            rowTop += rowMax + ctx.gapY;
            totalH += rowMax + (r + 2 < children.length ? ctx.gapY : 0);
          }
          return totalH;
        }

        const colW = (width - ctx.gapX * (children.length - 1)) / children.length;
        const rowTargetHeight = Math.max(
          ...children.map((nodeItem) => estimateNodeHeight(nodeItem, colW, childCtx)),
        );
        let maxUsed = 0;
        for (let i = 0; i < children.length; i++) {
          const targetH =
            children[i].typeName === "Card" || children[i].typeName === "Metric"
              ? rowTargetHeight
              : undefined;
          const used = renderNode(
            children[i],
            builder,
            left + i * (colW + ctx.gapX),
            top,
            colW,
            childCtx,
            targetH,
          );
          if (used > maxUsed) maxUsed = used;
        }
        return maxUsed;
      }

      let curY = top;
      for (const child of children) {
        const used = renderNode(child, builder, left, curY, width, {
          ...ctx,
          isTopHeader: false,
          isCoverSlide: false,
        });
        curY += used + ctx.gapY;
      }
      return Math.max(0, curY - top - ctx.gapY);
    }

    default: {
      const fallbackH = 40;
      builder.addShape({
        kind: "rect",
        id: builder.nextId("unknown"),
        left,
        top,
        width,
        height: fallbackH,
        fillColor: pal.surface,
        borderColor: pal.border,
        borderWeight: 1,
        text: `[${node.typeName}]`,
        fontSize: 12,
        fontFamily: bodyFont,
        textColor: pal.muted,
        align: "center",
      });
      return fallbackH;
    }
  }
}

function extractSlideTitle(slideNode: ElementNode): string | undefined {
  const propTitle = asString(slideNode.props?.title);
  if (propTitle) return propTitle;
  const children = asElementArray(slideNode.props?.children);
  const firstTitle = children.find((c) => c.typeName === "Title");
  if (firstTitle) {
    return asString(firstTitle.props?.text) || undefined;
  }
  return undefined;
}

function hasDataVizChild(node: ElementNode): boolean {
  if (["Metric", "Table", "BarChart", "LineChart", "Steps"].includes(node.typeName)) {
    return true;
  }
  const children = asElementArray(node.props?.children);
  return children.some(hasDataVizChild);
}

function shouldUseDarkTheme(
  slideNode: ElementNode,
  logicalSlideIdx: number,
  style: DeckStyleConfig,
): boolean {
  if (style.coverMode === "all-dark") return true;
  if (style.coverMode === "all-light") return false;
  const explicit = asString(slideNode.props?.theme);
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return logicalSlideIdx === 0 && !hasDataVizChild(slideNode);
}

function renderSwissRailHeader(
  builder: SlideBuilder,
  slideIdx: number,
  kicker: string,
  titleNode: ElementNode | undefined,
  fallbackTitle: string | undefined,
  dark: boolean,
  style: DeckStyleConfig,
): void {
  const pal = style.palette;
  const accentCol = dark ? pal.accentBright : pal.accent;
  const headingFont = style.typography.headingFont;
  const bodyFont = style.typography.bodyFont;
  const boldHeadings = style.typography.boldHeadings !== false;

  const railLeft = 48;
  const railW = 232;

  builder.addShape({
    kind: "textbox",
    id: builder.nextId("swiss-num"),
    left: railLeft,
    top: 34,
    width: railW,
    height: 48,
    text: String(slideIdx + 1).padStart(2, "0"),
    fontSize: 40,
    fontFamily: headingFont,
    bold: boldHeadings,
    color: dark ? pal.mutedOnDark : pal.chartMuted,
  });

  builder.addShape({
    kind: "rect",
    id: builder.nextId("swiss-bar"),
    left: railLeft,
    top: 90,
    width: 30,
    height: 3,
    fillColor: accentCol,
  });

  builder.addShape({
    kind: "textbox",
    id: builder.nextId("kicker"),
    left: railLeft,
    top: 102,
    width: railW,
    height: 18,
    text: kicker.toUpperCase(),
    fontSize: 9,
    fontFamily: bodyFont,
    bold: true,
    color: accentCol,
  });

  const titleText = asString(titleNode?.props?.text, fallbackTitle || "");
  const subtitleText = asString(titleNode?.props?.subtitle);
  let curY = 128;

  if (titleText) {
    const th = estimateTextHeight(titleText, railW, 21, 6);
    builder.addShape({
      kind: "textbox",
      id: builder.nextId("title"),
      left: railLeft,
      top: curY,
      width: railW,
      height: th,
      text: titleText,
      fontSize: 21,
      fontFamily: headingFont,
      bold: boldHeadings,
      color: dark ? pal.inkOnDark : pal.ink,
    });
    curY += th + 8;
  }

  if (subtitleText) {
    const sh = estimateTextHeight(subtitleText, railW, 12.5, 4);
    builder.addShape({
      kind: "textbox",
      id: builder.nextId("subtitle"),
      left: railLeft,
      top: curY,
      width: railW,
      height: sh,
      text: subtitleText,
      fontSize: 12.5,
      fontFamily: bodyFont,
      color: dark ? pal.mutedOnDark : pal.muted,
    });
  }
}

function renderHeroMetricTile(
  node: ElementNode,
  builder: SlideBuilder,
  left: number,
  top: number,
  width: number,
  height: number,
  ctx: SlideRenderCtx,
  thesisNode?: ElementNode,
): void {
  const p = node.props ?? {};
  const label = asString(p.label, "Metric");
  const value = asString(p.value, "—");
  const delta = asString(p.delta);
  const trend = asString(p.trend, "neutral");
  const pal = ctx.style.palette;
  const comp = ctx.style.composition;
  const isBrutal = isBrutalSurface(ctx);
  const isGum = comp === "gumroad-pop";
  const fgW = isBrutal ? Math.max(40, width - 5) : width;
  const fgH = isBrutal ? Math.max(40, height - 5) : height;
  const arrow = trend === "up" ? "▲ " : trend === "down" ? "▼ " : "";
  const heroBg =
    ctx.style.customCardColor ||
    (isBrutal ? pal.accent || "#FFC531" : ctx.dark ? pal.surfaceDark : pal.canvasDark);
  const heroBorder = pal.borderStrong || "#140D0A";

  if (isBrutal) {
    const hBoxKind = brutalBoxKind(ctx.style);
    const hRadius = brutalCornerRadius(ctx.style);
    builder.addShape({
      kind: hBoxKind,
      cornerRadiusPt: hRadius,
      id: builder.nextId("metric-shadow"),
      left: left + 5,
      top: top + 5,
      width: fgW,
      height: fgH,
      fillColor: isGum ? "#000000" : heroBorder,
    });
    builder.addShape({
      kind: hBoxKind,
      cornerRadiusPt: hRadius,
      id: builder.nextId("metric-bg"),
      left,
      top,
      width: fgW,
      height: fgH,
      fillColor: heroBg,
      borderColor: isGum ? "#000000" : heroBorder,
      borderWeight: 2.5,
    });
  } else {
    builder.addShape({
      kind: usesSharpGeometry(ctx) ? "rect" : "roundedRect",
      id: builder.nextId("metric-bg"),
      left,
      top,
      width: fgW,
      height: fgH,
      fillColor: heroBg,
      borderColor: ctx.dark ? pal.borderDark : undefined,
      borderWeight: ctx.dark ? 1 : undefined,
    });
    builder.addShape({
      kind: "rect",
      id: builder.nextId("hero-top-accent"),
      left,
      top,
      width: fgW,
      height: 4,
      fillColor: pal.accentBright,
    });
  }

  const heroFg = isBrutal
    ? readableAccentOn(pal.ink, heroBg, "#140D0A", 4.0, "#FFFFFF")
    : readableAccentOn(pal.inkOnDark, heroBg, "#FFFFFF", 4.0, "#140D0A");
  const heroMuted = isBrutal
    ? readableAccentOn(pal.inkSecondary || pal.muted, heroBg, heroFg, 3.4, "#E5E7EB")
    : pal.mutedOnDark;
  const heroAccent = isBrutal
    ? readableAccentOn(pal.danger || "#A8150F", heroBg, heroFg, 3.6, "#FFFFFF")
    : readableAccentOn(pal.accentBright, heroBg, heroFg, 3.6, "#FFFFFF");
  const padX = 22;
  const innerW = fgW - padX * 2;
  const heroValSize = value.length > 9 ? 36 : value.length > 6 ? 46 : 56;

  const heroIcon = buildIconSvg(asString(p.icon) || undefined, heroFg, 26, {
    fallbackText: label,
    kind: "metric",
    trend: trend === "up" || trend === "down" ? trend : "neutral",
    strokeScale: 1.15,
    stylePack: resolveIconPackForStyle(ctx.style),
  });
  if (heroIcon && fgW >= 180) {
    builder.addShape({
      kind: "svg",
      id: builder.nextId("metric-icon"),
      left: left + fgW - 42,
      top: top + 20,
      width: 22,
      height: 22,
      svg: heroIcon,
      layer: "front",
    });
  }

  builder.addShape({
    kind: "textbox",
    id: builder.nextId("metric-label"),
    left: left + padX,
    top: top + 24,
    width: innerW - (heroIcon && fgW >= 180 ? 30 : 0),
    height: 20,
    text: label.toUpperCase(),
    fontSize: 10,
    fontFamily: ctx.style.typography.monoFont,
    bold: true,
    color: heroAccent,
  });

  builder.addShape({
    kind: "textbox",
    id: builder.nextId("metric-value"),
    left: left + padX,
    top: top + 52,
    width: innerW,
    height: 76,
    text: value,
    fontSize: heroValSize,
    fontFamily: ctx.style.typography.headingFont,
    bold: ctx.style.typography.boldHeadings !== false,
    color: titleTextColor(ctx, heroFg),
  });

  if (delta) {
    builder.addShape({
      kind: "textbox",
      id: builder.nextId("metric-delta"),
      left: left + padX,
      top: top + 132,
      width: innerW,
      height: 24,
      text: `${arrow}${delta}`,
      fontSize: 13.5,
      fontFamily: ctx.style.typography.monoFont,
      bold: true,
      color: isBrutal ? (trend === "down" ? pal.danger || "#A8150F" : heroFg) : heroAccent,
    });
  }

  if (thesisNode) {
    const thesisText = asString(thesisNode.props?.text);
    const thesisTitle = asString(thesisNode.props?.title);
    const ruleY = Math.max(top + 174, top + fgH - 122);
    builder.addShape({
      kind: "line",
      id: builder.nextId("hero-rule"),
      left: left + padX,
      top: ruleY,
      width: innerW,
      height: 1,
      color: isBrutal ? heroBorder : pal.borderDark,
      weight: isBrutal ? 1.5 : 0.75,
    });
    let textY = ruleY + 12;
    if (thesisTitle) {
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("hero-thesis-lbl"),
        left: left + padX,
        top: textY,
        width: innerW,
        height: 16,
        text: thesisTitle.toUpperCase(),
        fontSize: 9,
        fontFamily: ctx.style.typography.monoFont,
        bold: true,
        color: heroAccent,
      });
      textY += 18;
    }
    if (thesisText) {
      const th = Math.max(36, top + fgH - textY - 14);
      builder.addShape({
        kind: "textbox",
        id: builder.nextId("hero-thesis"),
        left: left + padX,
        top: textY,
        width: innerW,
        height: th,
        text: thesisText,
        fontSize: 12.5,
        fontFamily: ctx.style.typography.bodyFont,
        bold: isBrutal,
        color: isBrutal ? heroFg : heroMuted,
      });
    }
  }
}

function renderBentoKpiSpread(
  builder: SlideBuilder,
  metrics: ElementNode[],
  thesisNode: ElementNode | undefined,
  bodyLeft: number,
  bodyTop: number,
  bodyW: number,
  availH: number,
  ctx: SlideRenderCtx,
): void {
  const heroH = Math.min(324, Math.max(160, availH));
  const heroW = Math.round(bodyW * 0.41);
  const rightLeft = bodyLeft + heroW + ctx.gapX;
  const rightW = bodyW - heroW - ctx.gapX;

  renderHeroMetricTile(
    metrics[0],
    builder,
    bodyLeft,
    bodyTop,
    heroW,
    heroH,
    ctx,
    thesisNode,
  );

  const rest = metrics.slice(1);
  const tileCtx = { ...ctx, isTopHeader: false, isCoverSlide: false };
  if (rest.length === 3) {
    const topH = Math.round((heroH - ctx.gapY) * 0.52);
    const botH = heroH - topH - ctx.gapY;
    const halfW = (rightW - ctx.gapX) / 2;
    renderNode(rest[0], builder, rightLeft, bodyTop, halfW, tileCtx, topH);
    renderNode(rest[1], builder, rightLeft + halfW + ctx.gapX, bodyTop, halfW, tileCtx, topH);
    renderNode(rest[2], builder, rightLeft, bodyTop + topH + ctx.gapY, rightW, tileCtx, botH);
  } else {
    const slotH = (heroH - ctx.gapY * (rest.length - 1)) / Math.max(1, rest.length);
    rest.forEach((m, idx) => {
      renderNode(m, builder, rightLeft, bodyTop + idx * (slotH + ctx.gapY), rightW, tileCtx, slotH);
    });
  }
}

function renderDataNarrativeSpread(
  builder: SlideBuilder,
  visualNode: ElementNode,
  narrativeNode: ElementNode,
  bodyLeft: number,
  bodyTop: number,
  bodyW: number,
  availH: number,
  ctx: SlideRenderCtx,
): void {
  const isBrutal = ctx.style.composition === "brutalist-poster";
  const pal = ctx.style.palette;
  const leftW = Math.round(bodyW * 0.63);
  const dividerX = bodyLeft + leftW + Math.round(ctx.gapX / 2) + 2;
  const rightLeft = bodyLeft + leftW + ctx.gapX + 6;
  const rightW = bodyW - leftW - ctx.gapX - 6;
  const stageH = Math.min(312, Math.max(160, availH));
  const childCtx = { ...ctx, isTopHeader: false, isCoverSlide: false };

  const visualForcedH =
    visualNode.typeName === "BarChart" || visualNode.typeName === "LineChart"
      ? stageH
      : visualNode.typeName === "Table" && estimateNodeHeight(visualNode, leftW, childCtx) > stageH
        ? stageH
        : undefined;

  renderNode(visualNode, builder, bodyLeft, bodyTop, leftW, childCtx, visualForcedH);

  if (!isBrutal) {
    builder.addShape({
      kind: "line",
      id: builder.nextId("spread-divider"),
      left: dividerX,
      top: bodyTop,
      width: 1,
      height: stageH,
      x1: dividerX,
      y1: bodyTop,
      x2: dividerX,
      y2: bodyTop + stageH,
      color: ctx.dark ? pal.borderDark : pal.border,
      weight: 0.75,
    });
  }

  let rightY = bodyTop;
  if (narrativeNode.typeName === "Text") {
    builder.addShape({
      kind: "textbox",
      id: builder.nextId("spread-kicker"),
      left: rightLeft,
      top: rightY,
      width: rightW,
      height: 18,
      text: "SYNTHESIS",
      fontSize: 9,
      fontFamily: ctx.style.typography.monoFont,
      bold: true,
      color: ctx.dark ? pal.accentBright : pal.accent,
    });
    rightY += 22;
  }
  renderNode(narrativeNode, builder, rightLeft, rightY, rightW, childCtx);
}

function renderSplitRoadmap(
  builder: SlideBuilder,
  stepsNode: ElementNode,
  companions: ElementNode[],
  bodyLeft: number,
  bodyTop: number,
  bodyW: number,
  availH: number,
  ctx: SlideRenderCtx,
): void {
  const pal = ctx.style.palette;
  const comp = ctx.style.composition;
  const isBrutal = isBrutalSurface(ctx);
  const leftW = Math.round(bodyW * 0.45);
  const rightLeft = bodyLeft + leftW + ctx.gapX + 8;
  const rightW = bodyW - leftW - ctx.gapX - 8;
  const items = asStringArray(stepsNode.props?.items).slice(0, 6);
  const accentCol = ctx.dark ? pal.accentBright : isBrutal ? pal.accentBright || pal.accent : pal.accent;

  if (items.length > 0) {
    const spineH = Math.min(312, Math.max(160, availH));
    const rowStep = items.length > 1 ? Math.min(76, Math.floor((spineH - 36) / (items.length - 1))) : 0;
    const spineX = bodyLeft + 46;
    const firstCy = bodyTop + 20;
    const lastCy = firstCy + rowStep * Math.max(0, items.length - 1);

    if (items.length > 1) {
      builder.addShape({
        kind: "line",
        id: builder.nextId("steps-spine"),
        left: spineX,
        top: firstCy,
        width: 1,
        height: Math.max(4, lastCy - firstCy),
        x1: spineX,
        y1: firstCy,
        x2: spineX,
        y2: lastCy,
        color: isBrutal ? pal.borderStrong || pal.ink : ctx.dark ? pal.borderDark : pal.borderStrong,
        weight: isBrutal ? 2 : 1.25,
      });
    }

    const squareNode =
      isBrutal ||
      comp === "swiss-rail" ||
      comp === "bauhaus-block" ||
      comp === "blueprint-draft" ||
      comp === "tufte-paper" ||
      comp === "executive-navy";

    items.forEach((stepText, idx) => {
      const cy = firstCy + idx * rowStep;
      const isLast = idx === items.length - 1;
      builder.addShape({
        kind: "textbox",
        id: builder.nextId(`step-num-${idx}`),
        left: bodyLeft,
        top: cy - 12,
        width: 34,
        height: 24,
        text: String(idx + 1).padStart(2, "0"),
        fontSize: 13,
        fontFamily: ctx.style.typography.monoFont,
        bold: true,
        color: isLast ? accentCol : ctx.dark ? pal.mutedOnDark : pal.muted,
        align: "right",
        valign: "middle",
      });
      builder.addShape({
        kind: squareNode ? "rect" : "ellipse",
        id: builder.nextId(`step-node-${idx}`),
        left: spineX - 6,
        top: cy - 6,
        width: 12,
        height: 12,
        fillColor: isLast ? (isBrutal ? pal.accent : accentCol) : ctx.dark ? pal.canvasDark : pal.canvasLight,
        borderColor: isBrutal ? pal.borderStrong || pal.ink : accentCol,
        borderWeight: isBrutal ? 2 : 1.75,
      });
      builder.addShape({
        kind: "textbox",
        id: builder.nextId(`step-label-${idx}`),
        left: spineX + 18,
        top: cy - 16,
        width: Math.max(80, leftW - 64),
        height: 36,
        text: stepText,
        fontSize: 14,
        fontFamily: ctx.style.typography.headingFont,
        bold: isBrutal || isLast || ctx.style.typography.boldHeadings !== false,
        color: ctx.dark ? pal.inkOnDark : pal.ink,
        valign: "middle",
      });
    });
  }

  let ry = bodyTop;
  const childCtx = { ...ctx, isTopHeader: false, isCoverSlide: false };
  for (const node of companions) {
    const used = renderNode(node, builder, rightLeft, ry, rightW, childCtx);
    ry += used + ctx.gapY;
  }
}

export function layoutDeck(
  root: ElementNode | null,
  style: DeckStyleConfig = DEFAULT_STYLE,
): DeckLayout {
  if (!root) {
    return { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, slides: [] };
  }

  const topChildren =
    root.typeName === "Stack" ? asElementArray(root.props?.children) : [root];
  const hasSlideStacks = topChildren.some((c) => c.typeName === "Stack");
  const slideNodes: ElementNode[] = hasSlideStacks ? topChildren : [root];

  const { marginX, gapY, gapX } = densityMetrics(style);
  const contentW = SLIDE_WIDTH - marginX * 2;
  const builders: SlideBuilder[] = [];
  const maxContentBottom = SLIDE_HEIGHT - MARGIN_BOTTOM;

  for (let sIdx = 0; sIdx < slideNodes.length; sIdx++) {
    const slideNode = slideNodes[sIdx];
    const slideTitle = extractSlideTitle(slideNode);
    const isCoverSlide = sIdx === 0 && !hasDataVizChild(slideNode);
    const dark = shouldUseDarkTheme(slideNode, sIdx, style);
    const explicitKicker = asString(slideNode.props?.kicker);
    const kicker =
      explicitKicker ||
      (isCoverSlide
        ? "BRIEFING"
        : `SECTION ${String(sIdx + 1).padStart(2, "0")}`);
    const footerLabel = explicitKicker || slideTitle || "";

    const items =
      slideNode.typeName === "Stack"
        ? asElementArray(slideNode.props?.children)
        : [slideNode];

    const isSwissTwoCol = style.composition === "swiss-rail" && !isCoverSlide;
    const bodyLeft = isSwissTwoCol ? 320 : marginX;
    const bodyW = isSwissTwoCol ? 592 : contentW;
    const minStartY = isCoverSlide ? 136 : 34;

    let builder = new SlideBuilder(
      builders.length,
      dark,
      style,
      marginX,
      isCoverSlide,
      footerLabel,
      slideTitle,
    );
    let y = minStartY;

    let startIndex = 0;
    if (isSwissTwoCol) {
      const firstTitle = items[0]?.typeName === "Title" ? items[0] : undefined;
      renderSwissRailHeader(
        builder,
        sIdx,
        kicker,
        firstTitle,
        slideTitle,
        dark,
        style,
      );
      if (firstTitle) startIndex = 1;
    } else {
      const explicitTitle = asString(slideNode.props?.title);
      const hasTitleChild = items.some((c) => c.typeName === "Title");
      if (explicitTitle && !hasTitleChild) {
        const th = estimateTextHeight(explicitTitle, bodyW, dark ? 38 : 26, 8);
        builder.addShape({
          kind: "textbox",
          id: builder.nextId("stack-title"),
          left: bodyLeft,
          top: y,
          width: bodyW,
          height: th,
          text: explicitTitle,
          fontSize: dark ? 38 : 26,
          fontFamily: style.typography.headingFont,
          bold: style.typography.boldHeadings !== false,
          color: dark ? style.palette.inkOnDark : style.palette.ink,
        });
        y += th + gapY;
      }
    }

    // Slide Engine v2 Compositional Archetypes for non-cover, non-Swiss-rail slides
    if (!isCoverSlide && !isSwissTwoCol) {
      const bodyItems = items.slice(startIndex);
      const firstIsTitle = bodyItems[0]?.typeName === "Title";
      const contentNodes = firstIsTitle ? bodyItems.slice(1) : bodyItems;

      // Helper to render top title before delegating to archetype
      const renderHeaderIfPresent = (): number => {
        if (!firstIsTitle) return y;
        const headerCtx: SlideRenderCtx = {
          dark: builder.dark,
          kicker,
          isTopHeader: true,
          isCoverSlide: false,
          style,
          marginX,
          gapY,
          gapX,
        };
        const used = renderNode(bodyItems[0], builder, bodyLeft, y, bodyW, headerCtx);
        return y + used + gapY + 4;
      };

      // Archetype A: Asymmetric Hero Bento KPI Spread
      const firstContent = contentNodes[0];
      const firstContentChildren =
        firstContent?.typeName === "Stack" &&
        asString(firstContent.props?.direction, "vertical") === "horizontal"
          ? asElementArray(firstContent.props?.children)
          : [];
      const isBentoKpi =
        firstIsTitle &&
        firstContentChildren.length >= 3 &&
        firstContentChildren.length <= 4 &&
        firstContentChildren.every((c) => c.typeName === "Metric") &&
        contentNodes.length <= 2 &&
        (contentNodes.length === 1 ||
          contentNodes[1].typeName === "Callout" ||
          contentNodes[1].typeName === "Text");

      if (isBentoKpi) {
        const bodyTop = renderHeaderIfPresent();
        renderBentoKpiSpread(
          builder,
          firstContentChildren,
          contentNodes[1],
          bodyLeft,
          bodyTop,
          bodyW,
          maxContentBottom - bodyTop,
          {
            dark: builder.dark,
            kicker,
            isTopHeader: false,
            isCoverSlide: false,
            style,
            marginX,
            gapY,
            gapX,
          },
        );
        builders.push(builder);
        continue;
      }

      // Archetype B: 64/36 Magazine Data + Narrative Spread
      const isVisual = (n: ElementNode) =>
        n.typeName === "BarChart" || n.typeName === "LineChart" || n.typeName === "Table";
      const isNarrative = (n: ElementNode) =>
        n.typeName === "Callout" || n.typeName === "Text" || n.typeName === "List";
      const isDataSpread =
        firstIsTitle &&
        contentNodes.length === 2 &&
        ((isVisual(contentNodes[0]) && isNarrative(contentNodes[1])) ||
          (isNarrative(contentNodes[0]) && isVisual(contentNodes[1])));

      if (isDataSpread) {
        const visualNode = isVisual(contentNodes[0]) ? contentNodes[0] : contentNodes[1];
        const narrativeNode = isVisual(contentNodes[0]) ? contentNodes[1] : contentNodes[0];
        const bodyTop = renderHeaderIfPresent();
        renderDataNarrativeSpread(
          builder,
          visualNode,
          narrativeNode,
          bodyLeft,
          bodyTop,
          bodyW,
          maxContentBottom - bodyTop,
          {
            dark: builder.dark,
            kicker,
            isTopHeader: false,
            isCoverSlide: false,
            style,
            marginX,
            gapY,
            gapX,
          },
        );
        builders.push(builder);
        continue;
      }

      // Archetype C: Architectural Split Roadmap
      const isSplitRoad =
        firstIsTitle &&
        contentNodes.length >= 2 &&
        contentNodes.length <= 3 &&
        contentNodes[0].typeName === "Steps" &&
        contentNodes
          .slice(1)
          .every((n) =>
            ["List", "Callout", "Text", "Button"].includes(n.typeName),
          );

      if (isSplitRoad) {
        const bodyTop = renderHeaderIfPresent();
        renderSplitRoadmap(
          builder,
          contentNodes[0],
          contentNodes.slice(1),
          bodyLeft,
          bodyTop,
          bodyW,
          maxContentBottom - bodyTop,
          {
            dark: builder.dark,
            kicker,
            isTopHeader: false,
            isCoverSlide: false,
            style,
            marginX,
            gapY,
            gapX,
          },
        );
        builders.push(builder);
        continue;
      }
    }

    for (let i = startIndex; i < items.length; i++) {
      const item = items[i];
      const isTopHeader = i === 0 && item.typeName === "Title";
      const ctx: SlideRenderCtx = {
        dark: builder.dark,
        kicker,
        isTopHeader,
        isCoverSlide,
        style,
        marginX,
        gapY,
        gapX,
      };

      const needed = estimateNodeHeight(item, bodyW, ctx);
      if (items.length >= 6 && y > minStartY && y + needed > maxContentBottom) {
        builders.push(builder);
        const contTitle = slideTitle ? `${slideTitle} (cont.)` : undefined;
        const contDark = style.coverMode === "all-dark";
        builder = new SlideBuilder(
          builders.length,
          contDark,
          style,
          marginX,
          false,
          footerLabel,
          contTitle,
        );
        if (isSwissTwoCol) {
          renderSwissRailHeader(
            builder,
            sIdx,
            `${kicker} · CONT.`,
            undefined,
            contTitle,
            contDark,
            style,
          );
          y = 34;
        } else {
          y = 34;
          if (contTitle) {
            builder.addShape({
              kind: "textbox",
              id: builder.nextId("cont-title"),
              left: marginX,
              top: y,
              width: contentW,
              height: 28,
              text: contTitle,
              fontSize: 18,
              fontFamily: style.typography.headingFont,
              bold: style.typography.boldHeadings !== false,
              color: contDark ? style.palette.mutedOnDark : style.palette.muted,
            });
            y += 36;
          }
        }
      }

      const used = renderNode(item, builder, bodyLeft, y, bodyW, {
        ...ctx,
        dark: builder.dark,
        isCoverSlide: isCoverSlide && builder.slideIndex === 0,
      });
      y += used + gapY;
    }

    builders.push(builder);
  }

  return {
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    slides: builders.map((b) => b.build()),
  };
}
