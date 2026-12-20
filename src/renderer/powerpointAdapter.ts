import {
  THEME,
  type LineShapeSpec,
  type RectShapeSpec,
  type ShapeSpec,
  type SvgShapeSpec,
  type TableShapeSpec,
  type TextBoxShapeSpec,
} from "../layout/slideLayout.ts";
import { buildSingleSlidePptxBase64 } from "./pptxSlideBuilder.ts";

export interface SlideRenderOptions {
  autoSelect?: boolean;
  tags?: Record<string, string>;
  clearAllExisting?: boolean;
}

export interface ShapeSnapshot {
  id: string;
  name: string;
  type: string;
  left: number;
  top: number;
  width: number;
  height: number;
  text?: string;
  tableValues?: string[][];
  fillColor?: string;
  fontName?: string;
  fontSize?: number;
  fontColor?: string;
  fontBold?: boolean;
  isOpenUI: boolean;
  groupChildren?: ShapeSnapshot[];
}

export interface SlideSnapshot {
  index: number;
  id: string;
  selected: boolean;
  backgroundColor?: string;
  shapes: ShapeSnapshot[];
  exportedBase64?: string;
  imageBase64?: string;
}

export interface PresentationSnapshot {
  slideCount: number;
  slideWidth?: number;
  slideHeight?: number;
  selectedSlideIndices: number[];
  selectedShapeIds: string[];
  slides: SlideSnapshot[];
}

export type SlideEditOp =
  | {
      op: "update_text";
      shapeId?: string;
      shapeName?: string;
      text: string;
      fontColor?: string;
      fontSize?: number;
      bold?: boolean;
    }
  | {
      op: "update_table_cell";
      shapeId?: string;
      shapeName?: string;
      row: number;
      col: number;
      text: string;
    }
  | {
      op: "update_style";
      shapeId?: string;
      shapeName?: string;
      fillColor?: string;
      left?: number;
      top?: number;
      width?: number;
      height?: number;
    }
  | { op: "delete_shape"; shapeId?: string; shapeName?: string }
  | { op: "set_background"; color: string };

export interface PowerPointDriver {
  readonly isHostAvailable: boolean;
  prepareSlides(count: number): Promise<void>;
  renderSlideShapes(
    slideIndex: number,
    shapes: ShapeSpec[],
    speakerNotes: string[],
    backgroundColor?: string,
    options?: SlideRenderOptions,
  ): Promise<void>;
  trimSlidesTo?(count: number): Promise<void>;
  selectSlide?(slideIndex: number): Promise<void>;
  clearOpenUIShapes(): Promise<void>;
  insertSvgIcon?(svgXml: string, sizePt?: number): Promise<void>;
  readPresentation?(options?: {
    includeOoxmlForSelected?: boolean;
    includeImages?: boolean;
    maxSlides?: number;
    slideIndices?: number[];
  }): Promise<PresentationSnapshot>;
  applySlideEdits?(
    slideIndex: number,
    ops: SlideEditOp[],
  ): Promise<{ applied: number; errors: string[] }>;
}

export interface RecordedSlide {
  index: number;
  backgroundColor?: string;
  shapes: ShapeSpec[];
  speakerNotes: string[];
  tags?: Record<string, string>;
  renderCount: number;
}

export class MockPowerPointDriver implements PowerPointDriver {
  readonly isHostAvailable = false;
  slides: RecordedSlide[] = [];
  clearCalls = 0;
  selectedSlideIndex = 0;
  insertedIcons: string[] = [];

  async prepareSlides(count: number): Promise<void> {
    while (this.slides.length < count) {
      this.slides.push({
        index: this.slides.length,
        shapes: [],
        speakerNotes: [],
        renderCount: 0,
      });
    }
  }

  async renderSlideShapes(
    slideIndex: number,
    shapes: ShapeSpec[],
    speakerNotes: string[],
    backgroundColor?: string,
    options?: SlideRenderOptions,
  ): Promise<void> {
    await this.prepareSlides(slideIndex + 1);
    const existing = this.slides[slideIndex];
    existing.backgroundColor = backgroundColor;
    existing.shapes = shapes.map((s) => ({ ...s }));
    existing.speakerNotes = [...speakerNotes];
    existing.tags = options?.tags ? { ...options.tags } : undefined;
    existing.renderCount += 1;
    if (options?.autoSelect === true) {
      this.selectedSlideIndex = slideIndex;
    }
  }

  async trimSlidesTo(count: number): Promise<void> {
    const keepCount = Math.max(0, count);
    if (this.slides.length > keepCount) {
      this.slides = this.slides.slice(0, keepCount);
      if (this.selectedSlideIndex >= this.slides.length) {
        this.selectedSlideIndex = Math.max(0, this.slides.length - 1);
      }
    }
  }

  async selectSlide(slideIndex: number): Promise<void> {
    if (slideIndex >= 0 && slideIndex < this.slides.length) {
      this.selectedSlideIndex = slideIndex;
    }
  }

  async clearOpenUIShapes(): Promise<void> {
    this.clearCalls += 1;
    this.slides = [];
    this.selectedSlideIndex = 0;
  }

  async insertSvgIcon(svgXml: string): Promise<void> {
    this.insertedIcons.push(svgXml);
  }

  async readPresentation(): Promise<PresentationSnapshot> {
    return {
      slideCount: this.slides.length,
      selectedSlideIndices: this.slides.length > 0 ? [this.selectedSlideIndex] : [],
      selectedShapeIds: [],
      slides: this.slides.map((sl, idx) => ({
        index: idx,
        id: `mock-slide-${idx}`,
        selected: idx === this.selectedSlideIndex,
        shapes: sl.shapes.map((sh) => ({
          id: sh.id,
          name: `${OPENUI_PREFIX}${sh.id}`,
          type: sh.kind,
          left: sh.left,
          top: sh.top,
          width: sh.width,
          height: sh.height,
          text:
            sh.kind === "textbox" || (sh.kind !== "line" && sh.kind !== "table" && sh.kind !== "svg")
              ? sh.text
              : undefined,
          tableValues: sh.kind === "table" ? [sh.headers, ...sh.rows] : undefined,
          isOpenUI: true,
        })),
      })),
    };
  }

  async applySlideEdits(
    slideIndex: number,
    ops: SlideEditOp[],
  ): Promise<{ applied: number; errors: string[] }> {
    const slide = this.slides[slideIndex];
    if (!slide) {
      return { applied: 0, errors: [`Slide ${slideIndex} not found.`] };
    }
    let applied = 0;
    const errors: string[] = [];

    const matchIdx = (shapeId?: string, shapeName?: string): number =>
      slide.shapes.findIndex(
        (s) =>
          (shapeId && s.id === shapeId) ||
          (shapeName &&
            (`${OPENUI_PREFIX}${s.id}`.toLowerCase() === shapeName.toLowerCase() ||
              s.id.toLowerCase() === shapeName.toLowerCase())),
      );

    for (const op of ops) {
      if (op.op === "set_background") {
        slide.backgroundColor = op.color;
        applied += 1;
        continue;
      }

      const idx = matchIdx(op.shapeId, op.shapeName);
      if (idx < 0) {
        errors.push(`Shape not found (${op.shapeId || op.shapeName || "unspecified"}).`);
        continue;
      }
      const shape = slide.shapes[idx];

      if (op.op === "delete_shape") {
        slide.shapes.splice(idx, 1);
        applied += 1;
      } else if (op.op === "update_text") {
        if (shape.kind === "textbox") {
          shape.text = op.text;
          if (op.fontColor) shape.color = op.fontColor;
          if (op.fontSize) shape.fontSize = op.fontSize;
          if (op.bold !== undefined) shape.bold = op.bold;
          applied += 1;
        } else if (shape.kind !== "line" && shape.kind !== "table" && shape.kind !== "svg") {
          shape.text = op.text;
          if (op.fontColor) shape.textColor = op.fontColor;
          if (op.fontSize) shape.fontSize = op.fontSize;
          if (op.bold !== undefined) shape.bold = op.bold;
          applied += 1;
        }
      } else if (op.op === "update_table_cell" && shape.kind === "table") {
        if (op.row === 0 && op.col >= 0 && op.col < shape.headers.length) {
          shape.headers[op.col] = op.text;
          applied += 1;
        } else if (op.row > 0 && op.row - 1 < shape.rows.length) {
          const targetRow = shape.rows[op.row - 1];
          if (op.col >= 0 && op.col < targetRow.length) {
            targetRow[op.col] = op.text;
            applied += 1;
          }
        }
      } else if (op.op === "update_style") {
        if (op.left !== undefined) shape.left = op.left;
        if (op.top !== undefined) shape.top = op.top;
        if (op.width !== undefined) shape.width = op.width;
        if (op.height !== undefined) shape.height = op.height;
        if (op.fillColor && shape.kind !== "line" && shape.kind !== "table" && shape.kind !== "svg") {
          shape.fillColor = op.fillColor;
        }
        applied += 1;
      }
    }

    return { applied, errors };
  }
}

const OPENUI_PREFIX = "openui:";

function toHorizontalAlign(
  align?: "left" | "center" | "right",
): PowerPoint.ParagraphHorizontalAlignment | "Left" | "Center" | "Right" {
  if (align === "center") return "Center";
  if (align === "right") return "Right";
  return "Left";
}

function toVerticalAlign(
  valign?: "top" | "middle" | "bottom",
): PowerPoint.TextVerticalAlignment | "Top" | "Middle" | "Bottom" {
  if (valign === "middle") return "Middle";
  if (valign === "bottom") return "Bottom";
  return "Top";
}

function applyTextBoxSpec(slide: PowerPoint.Slide, spec: TextBoxShapeSpec): void {
  const shape = slide.shapes.addTextBox(spec.text || " ", {
    left: spec.left,
    top: spec.top,
    width: Math.max(8, spec.width),
    height: Math.max(12, spec.height),
  });
  shape.name = `${OPENUI_PREFIX}${spec.id}`;

  if (spec.fillColor) {
    shape.fill.setSolidColor(spec.fillColor);
    if (typeof spec.fillTransparency === "number") {
      try {
        shape.fill.transparency = Math.max(0, Math.min(1, spec.fillTransparency));
      } catch {
        // Optional across Office.js hosts
      }
    }
  } else {
    shape.fill.clear();
  }
  shape.lineFormat.visible = false;

  const tf = shape.textFrame;
  tf.wordWrap = true;
  tf.verticalAlignment = toVerticalAlign(spec.valign);
  try {
    tf.autoSizeSetting = "AutoSizeTextToFitShape";
  } catch {
    // Optional across Office.js host versions
  }
  try {
    tf.leftMargin = 2;
    tf.rightMargin = 2;
    tf.topMargin = 1;
    tf.bottomMargin = 1;
  } catch {
    // Margin properties optional across Office.js host versions
  }

  const tr = tf.textRange;
  tr.font.name = spec.fontFamily || "Segoe UI";
  tr.font.size = spec.fontSize;
  tr.font.bold = Boolean(spec.bold);
  tr.font.italic = Boolean(spec.italic);
  tr.font.color = spec.color;
  tr.paragraphFormat.horizontalAlignment = toHorizontalAlign(spec.align);
}

type NativeGeoShapeLiteral =
  | "Chevron"
  | "Ellipse"
  | "RightArrow"
  | "RoundRectangle"
  | "Rectangle"
  | "Star4"
  | "Star5"
  | "Star8"
  | "Star12"
  | "Star16"
  | "IrregularSeal1"
  | "LightningBolt"
  | "Diamond"
  | "Hexagon"
  | "Octagon"
  | "Plus"
  | "FoldedCorner"
  | "Gear6";

function toGeoType(kind: RectShapeSpec["kind"]): NativeGeoShapeLiteral {
  switch (kind) {
    case "chevron":
      return "Chevron";
    case "ellipse":
      return "Ellipse";
    case "rightArrow":
      return "RightArrow";
    case "roundedRect":
      return "RoundRectangle";
    case "star4":
      return "Star4";
    case "star5":
      return "Star5";
    case "star8":
      return "Star8";
    case "star12":
      return "Star12";
    case "star16":
      return "Star16";
    case "seal":
      return "IrregularSeal1";
    case "lightning":
      return "LightningBolt";
    case "diamond":
      return "Diamond";
    case "hexagon":
      return "Hexagon";
    case "octagon":
      return "Octagon";
    case "plus":
      return "Plus";
    case "foldedCorner":
      return "FoldedCorner";
    case "gear":
      return "Gear6";
    default:
      return "Rectangle";
  }
}

function applyRectSpec(slide: PowerPoint.Slide, spec: RectShapeSpec): void {
  const geoType = toGeoType(spec.kind);

  const shape = slide.shapes.addGeometricShape(geoType, {
    left: spec.left,
    top: spec.top,
    width: Math.max(4, spec.width),
    height: Math.max(4, spec.height),
  });
  shape.name = `${OPENUI_PREFIX}${spec.id}`;

  if (spec.kind === "roundedRect" && typeof spec.cornerRadiusPt === "number") {
    try {
      const minSide = Math.max(1, Math.min(spec.width, spec.height));
      const ratio = Math.max(0.01, Math.min(0.25, spec.cornerRadiusPt / minSide));
      const maybeAdj = (
        shape as unknown as { adjustments?: { setItemAt?: (i: number, v: number) => void } }
      ).adjustments;
      if (maybeAdj && typeof maybeAdj.setItemAt === "function") {
        maybeAdj.setItemAt(0, ratio);
      }
    } catch {
      // Adjustments require PowerPointApi 1.10+
    }
  }

  if (spec.fillColor) {
    shape.fill.setSolidColor(spec.fillColor);
    if (typeof spec.fillTransparency === "number") {
      try {
        shape.fill.transparency = Math.max(0, Math.min(1, spec.fillTransparency));
      } catch {
        // Optional across Office.js hosts
      }
    }
  } else {
    shape.fill.clear();
  }

  if (spec.borderColor) {
    shape.lineFormat.visible = true;
    shape.lineFormat.color = spec.borderColor;
    shape.lineFormat.weight = spec.borderWeight ?? 1;
    if (spec.borderDash) {
      shape.lineFormat.dashStyle = "Dash";
    }
  } else {
    shape.lineFormat.visible = false;
  }

  if (spec.text !== undefined) {
    const tf = shape.textFrame;
    tf.wordWrap = true;
    tf.verticalAlignment = "Middle";
    try {
      tf.autoSizeSetting = "AutoSizeTextToFitShape";
    } catch {
      // Optional across Office.js host versions
    }
    const tr = tf.textRange;
    tr.text = spec.text;
    tr.font.name = spec.fontFamily || "Segoe UI";
    tr.font.size = spec.fontSize ?? 13;
    tr.font.bold = Boolean(spec.bold);
    tr.font.color = spec.textColor ?? THEME.textPrimary;
    tr.paragraphFormat.horizontalAlignment = toHorizontalAlign(spec.align ?? "center");
  }
}

function applyLineSpec(slide: PowerPoint.Slide, spec: LineShapeSpec): void {
  const left = spec.x1 !== undefined && spec.x2 !== undefined ? Math.min(spec.x1, spec.x2) : spec.left;
  const top = spec.y1 !== undefined && spec.y2 !== undefined ? Math.min(spec.y1, spec.y2) : spec.top;
  const width =
    spec.x1 !== undefined && spec.x2 !== undefined
      ? Math.max(0.5, Math.abs(spec.x2 - spec.x1))
      : Math.max(0.5, spec.width);
  const height =
    spec.y1 !== undefined && spec.y2 !== undefined
      ? Math.max(0.5, Math.abs(spec.y2 - spec.y1))
      : Math.max(0.5, spec.height);

  const shape = slide.shapes.addLine("Straight", {
    left,
    top,
    width,
    height,
  });
  shape.name = `${OPENUI_PREFIX}${spec.id}`;
  shape.lineFormat.visible = true;
  shape.lineFormat.color = spec.color;
  shape.lineFormat.weight = spec.weight;
}

function renderTableFallbackGrid(slide: PowerPoint.Slide, spec: TableShapeSpec): void {
  const ts = spec.tableStyle;
  const colCount = Math.max(1, spec.headers.length);
  const allRows = [spec.headers, ...spec.rows];
  const rowCount = allRows.length;
  const colW = spec.width / colCount;
  const rowH = Math.max(24, spec.height / rowCount);

  for (let r = 0; r < rowCount; r++) {
    const isHeader = r === 0;
    const fill = isHeader
      ? (ts?.headerBg ?? THEME.textPrimary)
      : r % 2 === 1
        ? (ts?.bodyBg ?? THEME.white)
        : (ts?.stripeBg ?? THEME.canvasLight);
    const textColor = isHeader
      ? (ts?.headerFg ?? THEME.white)
      : (ts?.bodyFg ?? THEME.textPrimary);

    for (let c = 0; c < colCount; c++) {
      const cellText = allRows[r]?.[c] ?? "";
      const cell = slide.shapes.addGeometricShape("Rectangle", {
        left: spec.left + c * colW,
        top: spec.top + r * rowH,
        width: colW,
        height: rowH,
      });
      cell.name = `${OPENUI_PREFIX}${spec.id}-r${r}c${c}`;
      cell.fill.setSolidColor(fill);
      cell.lineFormat.visible = !(ts?.minimalRules ?? false);
      cell.lineFormat.color = ts?.borderColor ?? THEME.border;
      cell.lineFormat.weight = 0.75;
      cell.textFrame.wordWrap = true;
      cell.textFrame.verticalAlignment = "Middle";
      cell.textFrame.textRange.text = cellText;
      cell.textFrame.textRange.font.name = ts?.fontFamily ?? "Segoe UI";
      cell.textFrame.textRange.font.size = isHeader ? 11.5 : 11.5;
      cell.textFrame.textRange.font.bold = isHeader || c === 0;
      cell.textFrame.textRange.font.color = textColor;
      cell.textFrame.textRange.paragraphFormat.horizontalAlignment = "Left";
    }
  }
}

function applyTableSpec(slide: PowerPoint.Slide, spec: TableShapeSpec): void {
  const ts = spec.tableStyle;
  const minimal = ts?.minimalRules ?? false;
  const colCount = Math.max(1, spec.headers.length);
  const allRows = [spec.headers, ...spec.rows].map((row) => {
    const padded = [...row];
    while (padded.length < colCount) padded.push("");
    return padded.slice(0, colCount);
  });
  const rowCount = allRows.length;
  const rowH = spec.height / Math.max(1, rowCount);
  const maxCellLen = allRows.reduce(
    (max, row) => Math.max(max, ...row.map((cell) => cell.length)),
    0,
  );
  const adaptiveFontSize =
    rowH < 28 || maxCellLen > 40 ? 9.5 : rowH < 36 || rowCount >= 5 ? 10.5 : 11;
  const adaptiveMargin =
    rowH < 28 || maxCellLen > 40
      ? { left: 6, right: 6, top: 3, bottom: 3 }
      : rowH < 36 || rowCount >= 5
        ? { left: 8, right: 8, top: 4, bottom: 4 }
        : { left: 9, right: 9, top: 5, bottom: 5 };

  try {
    const invisibleSide = { color: ts?.bodyBg ?? "#FFFFFF", transparency: 1, weight: 0 };
    const gridBorder = { color: ts?.borderColor ?? THEME.border, weight: 0.75 };
    const strongBorder = { color: ts?.strongBorderColor ?? THEME.textPrimary, weight: 1.5 };

    const specificCellProperties: PowerPoint.TableCellProperties[][] = allRows.map(
      (_row, rIdx) => {
        const isHeader = rIdx === 0;
        const bg = isHeader
          ? (ts?.headerBg ?? THEME.textPrimary)
          : rIdx % 2 === 1
            ? (ts?.bodyBg ?? THEME.white)
            : (ts?.stripeBg ?? THEME.canvasLight);
        const fg = isHeader
          ? (ts?.headerFg ?? THEME.white)
          : (ts?.bodyFg ?? THEME.textPrimary);

        const borders: PowerPoint.TableCellBorders = minimal
          ? {
              top: isHeader ? strongBorder : gridBorder,
              bottom: isHeader ? strongBorder : gridBorder,
              left: invisibleSide,
              right: invisibleSide,
            }
          : {
              top: gridBorder,
              bottom: gridBorder,
              left: gridBorder,
              right: gridBorder,
            };

        return Array.from({ length: colCount }, (_unused, cIdx) => {
          const val = (allRows[rIdx]?.[cIdx] ?? "").trim();
          const isNumeric = !isHeader && cIdx > 0 && /^[$+\-0-9.,%mkbx/\s]+$/i.test(val);
          return {
            fill: { color: bg },
            borders,
            font: {
              name: ts?.fontFamily ?? "Segoe UI",
              size: isHeader ? Math.min(adaptiveFontSize, 10.5) : adaptiveFontSize,
              bold: isHeader || cIdx === 0,
              color: fg,
            },
            horizontalAlignment: isNumeric ? "Right" : "Left",
            verticalAlignment: "Middle",
            margins: adaptiveMargin,
          };
        });
      },
    );

    const tableShape = slide.shapes.addTable(rowCount, colCount, {
      left: spec.left,
      top: spec.top,
      width: spec.width,
      height: spec.height,
      values: allRows,
      specificCellProperties,
    });
    tableShape.name = `${OPENUI_PREFIX}${spec.id}`;
  } catch {
    renderTableFallbackGrid(slide, spec);
  }
}

const BACK_LAYER_NAME_RE =
  /^openui:.*(title-emphasis|-rough|-sketch|sketch-badge|step-sketch)/i;
const CHROME_BACK_NAME_RE =
  /^openui:.*(brutal-ember|brutal-bottom-ember|gum-pink|riso-cobalt|riso-pink|riso-yellow|bauhaus-cobalt|bauhaus-ochre|bauhaus-inkband)/i;
const DECOR_LAYER_NAME_RE = /^openui:.*decor-layer$/i;
const FRONT_ICON_NAME_RE = /^openui:.*(?:-icon(?:-\d+)?|-anatomy-pin-[a-z0-9-]+)$/i;

async function enforceSlideZOrder(slideId: string): Promise<void> {
  try {
    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();
      const target = slides.items.find((s) => s.id === slideId);
      if (!target) return;
      target.shapes.load("items/id,items/name");
      await context.sync();

      const items = target.shapes.items;
      const backSvgs = items.filter((sh) => sh.name && BACK_LAYER_NAME_RE.test(sh.name));
      const chromeBacks = items.filter((sh) => sh.name && CHROME_BACK_NAME_RE.test(sh.name));
      const decorLayers = items.filter((sh) => sh.name && DECOR_LAYER_NAME_RE.test(sh.name));
      const frontIcons = items.filter((sh) => sh.name && FRONT_ICON_NAME_RE.test(sh.name));

      // Send back layers strictly in descending visual priority so decor-layer ends at z-index 0
      for (const sh of backSvgs) {
        try {
          sh.setZOrder("SendToBack");
        } catch {
          // Optional on older hosts (< PowerPointApi 1.8)
        }
      }
      for (const sh of chromeBacks) {
        try {
          sh.setZOrder("SendToBack");
        } catch {
          // Optional
        }
      }
      for (const sh of decorLayers) {
        try {
          sh.setZOrder("SendToBack");
        } catch {
          // Optional
        }
      }
      for (const sh of frontIcons) {
        try {
          sh.setZOrder("BringToFront");
        } catch {
          // Optional
        }
      }
      await context.sync();
    });
  } catch {
    // Graceful skip if PowerPointApi 1.8 setZOrder is unavailable
  }
}

async function insertSvgSpecsAtSlide(
  slideId: string,
  specs: SvgShapeSpec[],
  layer: "back" | "front" = "back",
): Promise<void> {
  if (
    specs.length === 0 ||
    typeof Office === "undefined" ||
    !Office.context?.document?.setSelectedDataAsync
  ) {
    return;
  }

  let knownIds = new Set<string>();
  await PowerPoint.run(async (context) => {
    const slides = context.presentation.slides;
    slides.load("items/id");
    await context.sync();
    const target = slides.items.find((s) => s.id === slideId);
    if (!target) return;
    target.shapes.load("items/id");
    context.presentation.setSelectedSlides([slideId]);
    await context.sync();
    knownIds = new Set(target.shapes.items.map((sh) => sh.id));
  });

  for (const spec of specs) {
    try {
      await new Promise<void>((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
          spec.svg,
          {
            coercionType: Office.CoercionType.XmlSvg,
            imageLeft: Math.max(0, spec.left),
            imageTop: Math.max(0, spec.top),
            imageWidth: Math.max(4, spec.width),
            imageHeight: Math.max(4, spec.height),
          },
          (result) => {
            if (result.status === Office.AsyncResultStatus.Succeeded) resolve();
            else reject(new Error(result.error?.message || "XmlSvg insert failed"));
          },
        );
      });
    } catch {
      // Older Office hosts may reject XmlSvg — skip gracefully without blocking slide render
    }
  }

  await PowerPoint.run(async (context) => {
    const slides = context.presentation.slides;
    slides.load("items/id");
    await context.sync();
    const target = slides.items.find((s) => s.id === slideId);
    if (!target) return;
    target.shapes.load("items/id,items/name");
    await context.sync();
    const added = target.shapes.items.filter((sh) => !knownIds.has(sh.id));
    added.forEach((sh, idx) => {
      const spec = specs[idx];
      sh.name = `${OPENUI_PREFIX}${spec ? spec.id : `svg-${idx}`}`;
      if (layer === "back") {
        try {
          sh.setZOrder("SendToBack");
        } catch {
          // Optional on older hosts
        }
      }
    });
    await context.sync();
  });
}

interface BlankLayoutHandle {
  slideMasterId: string;
  layoutId: string;
  layout: PowerPoint.SlideLayout;
}

async function findBlankLayout(
  context: PowerPoint.RequestContext,
): Promise<BlankLayoutHandle | null> {
  try {
    const masters = context.presentation.slideMasters;
    masters.load("items/id");
    await context.sync();
    if (masters.items.length === 0) return null;

    const master = masters.items[0];
    master.layouts.load("items/id,items/name");
    await context.sync();

    const blank =
      master.layouts.items.find((l) => l.name?.trim().toLowerCase() === "blank") ??
      master.layouts.items.find((l) => l.name?.toLowerCase().includes("blank"));

    if (!blank) return null;
    return { slideMasterId: master.id, layoutId: blank.id, layout: blank };
  } catch {
    return null;
  }
}

export class OfficePowerPointDriver implements PowerPointDriver {
  private blankLayoutCache: { slideMasterId: string; layoutId: string } | null | undefined =
    undefined;

  get isHostAvailable(): boolean {
    return (
      typeof globalThis !== "undefined" &&
      typeof (globalThis as { PowerPoint?: unknown }).PowerPoint !== "undefined" &&
      typeof PowerPoint.run === "function"
    );
  }

  async prepareSlides(count: number): Promise<void> {
    if (!this.isHostAvailable || count <= 0) return;

    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items");
      await context.sync();

      if (slides.items.length >= count) return;

      let keepSelectedIds: string[] = [];
      if (slides.items.length > 0) {
        try {
          const sel = context.presentation.getSelectedSlides();
          sel.load("items/id");
          await context.sync();
          keepSelectedIds = sel.items.map((s) => s.id);
        } catch {
          // Optional on older hosts
        }
      }

      if (this.blankLayoutCache === undefined) {
        const found = await findBlankLayout(context);
        this.blankLayoutCache = found
          ? { slideMasterId: found.slideMasterId, layoutId: found.layoutId }
          : null;
      }

      for (let i = slides.items.length; i < count; i++) {
        if (this.blankLayoutCache) {
          slides.add(this.blankLayoutCache);
        } else {
          slides.add();
        }
      }
      await context.sync();

      if (keepSelectedIds.length > 0) {
        try {
          context.presentation.setSelectedSlides(keepSelectedIds);
          await context.sync();
        } catch {
          // Optional on older hosts
        }
      }
    });
  }

  private async insertSingleSlideOoxml(
    slideIndex: number,
    b64: string,
    options?: SlideRenderOptions,
  ): Promise<boolean> {
    let didInsert = false;
    await PowerPoint.run(async (context) => {
      const pres = context.presentation as PowerPoint.Presentation & {
        insertSlidesFromBase64?: (
          base64File: string,
          opts?: {
            formatting?: "KeepSourceFormatting" | "UseDestinationTheme";
            targetSlideId?: string;
          },
        ) => void;
      };
      if (typeof pres.insertSlidesFromBase64 !== "function") {
        return;
      }

      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();

      if (slides.items.length < slideIndex) {
        if (this.blankLayoutCache === undefined) {
          const found = await findBlankLayout(context);
          this.blankLayoutCache = found
            ? { slideMasterId: found.slideMasterId, layoutId: found.layoutId }
            : null;
        }
        while (slides.items.length < slideIndex) {
          if (this.blankLayoutCache) {
            slides.add(this.blankLayoutCache);
          } else {
            slides.add();
          }
          await context.sync();
          slides.load("items/id");
          await context.sync();
        }
      }

      const beforeIds = new Set(slides.items.map((s) => s.id));
      const oldSlide = slideIndex < slides.items.length ? slides.items[slideIndex] : undefined;
      let keepSelectedIds: string[] = [];
      let oldSlideWasSelected = false;
      if (slides.items.length > 0 && options?.autoSelect !== true) {
        try {
          const sel = context.presentation.getSelectedSlides();
          sel.load("items/id");
          await context.sync();
          keepSelectedIds = sel.items.map((s) => s.id);
          oldSlideWasSelected = Boolean(oldSlide && keepSelectedIds.includes(oldSlide.id));
        } catch {
          // Optional on older hosts
        }
      }

      const insertOpts: {
        formatting: "KeepSourceFormatting";
        targetSlideId?: string;
      } = { formatting: "KeepSourceFormatting" };
      if (slideIndex > 0 && slides.items[slideIndex - 1]) {
        insertOpts.targetSlideId = slides.items[slideIndex - 1].id;
      }

      pres.insertSlidesFromBase64(b64, insertOpts);
      // Immediately counter PowerPoint desktop's auto-jump onto newly inserted slides
      // BEFORE sync() so the user stays calmly on Slide 1 during Preview All / multi-version renders.
      if (options?.autoSelect !== true && keepSelectedIds.length > 0 && !oldSlideWasSelected) {
        try {
          context.presentation.setSelectedSlides(keepSelectedIds);
        } catch {
          // Optional
        }
      }
      await context.sync();

      slides.load("items/id");
      await context.sync();
      const newSlide = slides.items.find((s) => !beforeIds.has(s.id));
      if (!newSlide) {
        return;
      }

      if (options?.tags) {
        try {
          for (const [k, v] of Object.entries(options.tags)) {
            newSlide.tags.add(k, v);
          }
        } catch {
          // Tags API optional
        }
      }

      if (oldSlide) {
        oldSlide.delete();
      }

      if (options?.autoSelect === true || oldSlideWasSelected) {
        try {
          context.presentation.setSelectedSlides([newSlide.id]);
        } catch {
          // Optional
        }
      } else if (keepSelectedIds.length > 0) {
        try {
          context.presentation.setSelectedSlides(keepSelectedIds);
        } catch {
          // Optional
        }
      }

      await context.sync();
      didInsert = true;
    });
    return didInsert;
  }

  async renderSlideShapes(
    slideIndex: number,
    shapes: ShapeSpec[],
    speakerNotes: string[],
    backgroundColor?: string,
    options?: SlideRenderOptions,
  ): Promise<void> {
    if (!this.isHostAvailable) return;

    // Fast-path: valid single-slide OOXML (.pptx) via insertSlidesFromBase64
    // Guarantees exact <p:spTree> z-order (decor-layer at z=0) & zero focus jumping!
    if (options?.clearAllExisting !== false) {
      try {
        const b64 = buildSingleSlidePptxBase64(
          shapes,
          backgroundColor ?? THEME.canvasLight,
          speakerNotes,
        );
        const inserted = await this.insertSingleSlideOoxml(slideIndex, b64, options);
        if (inserted) return;
      } catch {
        // Older host lacking insertSlidesFromBase64 or rejecting OOXML — fall back below
      }
    }

    const backSvgs = shapes.filter(
      (s): s is SvgShapeSpec => s.kind === "svg" && s.layer !== "front",
    );
    const frontSvgs = shapes.filter(
      (s): s is SvgShapeSpec => s.kind === "svg" && s.layer === "front",
    );
    const nativeShapes = shapes.filter((s) => s.kind !== "svg");
    const hasSvg = backSvgs.length > 0 || frontSvgs.length > 0;
    const canInsertSvg =
      hasSvg &&
      typeof Office !== "undefined" &&
      Boolean(Office.context?.document?.setSelectedDataAsync);

    let targetSlideId = "";
    let origSelectedIds: string[] = [];

    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();

      if (
        slides.items.length > 0 &&
        (canInsertSvg || (options?.autoSelect !== true && slides.items.length <= slideIndex))
      ) {
        try {
          const sel = context.presentation.getSelectedSlides();
          sel.load("items/id");
          await context.sync();
          origSelectedIds = sel.items.map((s) => s.id);
        } catch {
          // Optional on older hosts
        }
      }

      while (slides.items.length <= slideIndex) {
        if (this.blankLayoutCache) {
          slides.add(this.blankLayoutCache);
        } else {
          slides.add();
        }
        await context.sync();
        slides.load("items/id");
        await context.sync();
      }

      const slide = slides.items[slideIndex];
      targetSlideId = slide.id;
      slide.shapes.load("items/name,items/type");
      await context.sync();

      let hadPlaceholder = false;
      for (const existing of slide.shapes.items) {
        const isPlaceholder = existing.type === "Placeholder";
        if (isPlaceholder) hadPlaceholder = true;
        if (
          options?.clearAllExisting ||
          isPlaceholder ||
          (existing.name && existing.name.startsWith(OPENUI_PREFIX))
        ) {
          existing.delete();
        }
      }

      if (hadPlaceholder) {
        if (this.blankLayoutCache === undefined) {
          const blank = await findBlankLayout(context);
          this.blankLayoutCache = blank
            ? { slideMasterId: blank.slideMasterId, layoutId: blank.layoutId }
            : null;
        }
        if (this.blankLayoutCache) {
          try {
            const master = context.presentation.slideMasters.getItem(
              this.blankLayoutCache.slideMasterId,
            );
            const layout = master.layouts.getItem(this.blankLayoutCache.layoutId);
            slide.applyLayout(layout);
            await context.sync();
            slide.shapes.load("items/name,items/type");
            await context.sync();
            for (const s of slide.shapes.items) {
              if (s.type === "Placeholder") {
                s.delete();
              }
            }
          } catch {
            // applyLayout may not be supported on older hosts
          }
        }
      }

      try {
        slide.background.fill.setSolidFill({
          color: backgroundColor ?? THEME.canvasLight,
        });
      } catch {
        // Older PowerPointApi hosts may not support SlideBackground (1.10)
      }

      if (!(canInsertSvg && backSvgs.length > 0)) {
        for (const spec of nativeShapes) {
          switch (spec.kind) {
            case "textbox":
              applyTextBoxSpec(slide, spec);
              break;
            case "line":
              applyLineSpec(slide, spec);
              break;
            case "table":
              applyTableSpec(slide, spec);
              break;
            default:
              applyRectSpec(slide, spec);
              break;
          }
        }
      }

      if (options?.tags) {
        try {
          for (const [k, v] of Object.entries(options.tags)) {
            slide.tags.add(k, v);
          }
        } catch {
          // Tags API optional
        }
      }

      if (speakerNotes.length > 0) {
        try {
          const maybeNotes = slide as unknown as {
            notesPage?: { shapes?: { items?: Array<{ textFrame?: { textRange?: { text: string } } }> } };
          };
          const noteShape = maybeNotes.notesPage?.shapes?.items?.[0];
          if (noteShape?.textFrame?.textRange) {
            noteShape.textFrame.textRange.text = speakerNotes.join("\n");
          }
        } catch {
          // Notes writing is optional across Office.js host versions
        }
      }

      if (!canInsertSvg && origSelectedIds.length > 0 && options?.autoSelect !== true) {
        try {
          context.presentation.setSelectedSlides(origSelectedIds);
        } catch {
          // Optional
        }
      }
      if (!canInsertSvg && options?.autoSelect === true) {
        try {
          context.presentation.setSelectedSlides([slide.id]);
        } catch {
          // Optional
        }
      }

      await context.sync();
    });

    if (canInsertSvg && targetSlideId) {
      if (backSvgs.length > 0) {
        await insertSvgSpecsAtSlide(targetSlideId, backSvgs, "back");
        await PowerPoint.run(async (context) => {
          const slides = context.presentation.slides;
          slides.load("items/id");
          await context.sync();
          const slide = slides.items.find((s) => s.id === targetSlideId);
          if (!slide) return;
          for (const spec of nativeShapes) {
            switch (spec.kind) {
              case "textbox":
                applyTextBoxSpec(slide, spec);
                break;
              case "line":
                applyLineSpec(slide, spec);
                break;
              case "table":
                applyTableSpec(slide, spec);
                break;
              default:
                applyRectSpec(slide, spec);
                break;
            }
          }
          await context.sync();
        });
      }
      if (frontSvgs.length > 0) {
        await insertSvgSpecsAtSlide(targetSlideId, frontSvgs, "front");
      }
      await enforceSlideZOrder(targetSlideId);
      const restoreIds =
        options?.autoSelect === true
          ? [targetSlideId]
          : origSelectedIds.length > 0
            ? origSelectedIds
            : [];
      if (restoreIds.length > 0) {
        try {
          await PowerPoint.run(async (context) => {
            context.presentation.setSelectedSlides(restoreIds);
            await context.sync();
          });
        } catch {
          // Optional
        }
      }
    }
  }

  async trimSlidesTo(count: number): Promise<void> {
    if (!this.isHostAvailable) return;
    const keepCount = Math.max(1, count);
    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();
      for (let i = slides.items.length - 1; i >= keepCount; i--) {
        slides.items[i].delete();
      }
      await context.sync();
    });
  }

  async selectSlide(slideIndex: number): Promise<void> {
    if (!this.isHostAvailable || slideIndex < 0) return;
    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();
      const target = slides.items[slideIndex];
      if (target) {
        try {
          context.presentation.setSelectedSlides([target.id]);
          await context.sync();
        } catch {
          // Optional on older hosts
        }
      }
    });
  }

  async clearOpenUIShapes(): Promise<void> {
    if (!this.isHostAvailable) return;

    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();

      for (let i = slides.items.length - 1; i >= 1; i--) {
        slides.items[i].delete();
      }
      await context.sync();

      if (slides.items.length > 0) {
        const firstSlide = slides.items[0];
        firstSlide.shapes.load("items/name,items/type");
        await context.sync();

        for (const shape of firstSlide.shapes.items) {
          if (
            shape.type === "Placeholder" ||
            (shape.name && shape.name.startsWith(OPENUI_PREFIX))
          ) {
            shape.delete();
          }
        }
        try {
          firstSlide.background.fill.setSolidFill({ color: THEME.white });
        } catch {
          // Ignore on older hosts
        }
        await context.sync();
      }
    });
  }

  async insertSvgIcon(svgXml: string, sizePt = 48): Promise<void> {
    if (typeof Office === "undefined" || !Office.context?.document?.setSelectedDataAsync) {
      throw new Error("Office document image insertion is only available inside PowerPoint.");
    }

    await new Promise<void>((resolve, reject) => {
      Office.context.document.setSelectedDataAsync(
        svgXml,
        {
          coercionType: Office.CoercionType.XmlSvg,
          imageLeft: 72,
          imageTop: 92,
          imageWidth: sizePt,
          imageHeight: sizePt,
        },
        (result) => {
          if (result.status === Office.AsyncResultStatus.Succeeded) {
            resolve();
          } else {
            reject(new Error(result.error?.message || "Failed to insert SVG icon."));
          }
        },
      );
    });
  }

  private async snapshotShape(
    context: PowerPoint.RequestContext,
    shape: PowerPoint.Shape,
    depth = 0,
  ): Promise<ShapeSnapshot> {
    const typeStr = String(shape.type ?? "Unknown");
    const snap: ShapeSnapshot = {
      id: shape.id,
      name: shape.name ?? "",
      type: typeStr,
      left: Math.round(shape.left),
      top: Math.round(shape.top),
      width: Math.round(shape.width),
      height: Math.round(shape.height),
      isOpenUI: Boolean(shape.name && shape.name.startsWith(OPENUI_PREFIX)),
    };

    if (typeStr === "Table") {
      try {
        const tbl = shape.getTable();
        tbl.load("values");
        await context.sync();
        snap.tableValues = tbl.values;
      } catch {
        // Table API optional on pre-1.8 hosts
      }
      return snap;
    }

    if (typeStr === "Group" && depth < 2) {
      try {
        const grpShapes = shape.group.shapes;
        grpShapes.load("items/id,items/name,items/type,items/left,items/top,items/width,items/height");
        await context.sync();
        const children: ShapeSnapshot[] = [];
        for (const child of grpShapes.items) {
          children.push(await this.snapshotShape(context, child, depth + 1));
        }
        snap.groupChildren = children;
      } catch {
        // Group inspection optional
      }
      return snap;
    }

    if (typeStr !== "Line" && typeStr !== "Image" && typeStr !== "Unsupported") {
      try {
        const tf = shape.textFrame;
        tf.load("hasText");
        await context.sync();
        if (tf.hasText) {
          tf.textRange.load("text");
          await context.sync();
          snap.text = tf.textRange.text;
        }
      } catch {
        // Shape does not expose TextFrame
      }
    }

    return snap;
  }

  async readPresentation(options?: {
    includeOoxmlForSelected?: boolean;
    includeImages?: boolean;
    maxSlides?: number;
    slideIndices?: number[];
  }): Promise<PresentationSnapshot> {
    if (!this.isHostAvailable) {
      return { slideCount: 0, selectedSlideIndices: [], selectedShapeIds: [], slides: [] };
    }

    return await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");

      let slideWidth = 960;
      let slideHeight = 540;
      try {
        const ps = (context.presentation as unknown as { pageSetup?: { load: (p: string) => void; slideWidth?: number; slideHeight?: number } }).pageSetup;
        if (ps && typeof ps.load === "function") {
          ps.load("slideWidth,slideHeight");
          await context.sync();
          if (typeof ps.slideWidth === "number" && ps.slideWidth > 0) slideWidth = Math.round(ps.slideWidth);
          if (typeof ps.slideHeight === "number" && ps.slideHeight > 0) slideHeight = Math.round(ps.slideHeight);
        }
      } catch {
        // pageSetup requires PowerPointApi 1.10+
      }

      let selectedSlideIds = new Set<string>();
      let selectedShapeIds: string[] = [];

      try {
        const selSlides = context.presentation.getSelectedSlides();
        selSlides.load("items/id");
        const selShapes = context.presentation.getSelectedShapes();
        selShapes.load("items/id");
        await context.sync();
        selectedSlideIds = new Set(selSlides.items.map((s) => s.id));
        selectedShapeIds = selShapes.items.map((s) => s.id);
      } catch {
        await context.sync();
      }

      const selectedSlideIndices: number[] = [];
      const slideSnaps: SlideSnapshot[] = [];
      const maxSlides = Math.max(1, Math.min(30, Math.round(options?.maxSlides ?? slides.items.length)));
      const filterSet =
        Array.isArray(options?.slideIndices) && options.slideIndices.length > 0
          ? new Set(options.slideIndices.map((n) => Math.max(0, Math.floor(n))))
          : null;

      for (let i = 0; i < slides.items.length; i++) {
        if (slideSnaps.length >= maxSlides) break;
        if (filterSet && !filterSet.has(i)) continue;
        const slide = slides.items[i];
        const isSelected = selectedSlideIds.has(slide.id);
        if (isSelected) selectedSlideIndices.push(i);

        slide.shapes.load(
          "items/id,items/name,items/type,items/left,items/top,items/width,items/height",
        );
        await context.sync();

        // Batched shape inspection: 2-3 syncs per slide instead of 2 syncs per shape!
        const items = slide.shapes.items;
        const shapeSnaps: ShapeSnapshot[] = new Array(items.length);
        const textChecks: Array<{ idx: number; tf: PowerPoint.TextFrame }> = [];
        const tableChecks: Array<{ idx: number; tbl: PowerPoint.Table }> = [];
        const groupChecks: Array<{ idx: number; sh: PowerPoint.Shape }> = [];

        for (let sIdx = 0; sIdx < items.length; sIdx++) {
          const sh = items[sIdx];
          const typeStr = String(sh.type ?? "Unknown");
          shapeSnaps[sIdx] = {
            id: sh.id,
            name: sh.name ?? "",
            type: typeStr,
            left: Math.round(sh.left),
            top: Math.round(sh.top),
            width: Math.round(sh.width),
            height: Math.round(sh.height),
            isOpenUI: Boolean(sh.name && sh.name.startsWith(OPENUI_PREFIX)),
          };
          if (typeStr === "Table") {
            try {
              const tbl = sh.getTable();
              tbl.load("values");
              tableChecks.push({ idx: sIdx, tbl });
            } catch {
              // Table API optional on pre-1.8 hosts
            }
          } else if (typeStr === "Group") {
            groupChecks.push({ idx: sIdx, sh });
          } else if (typeStr !== "Line" && typeStr !== "Image" && typeStr !== "Unsupported") {
            try {
              const tf = sh.textFrame;
              tf.load("hasText");
              textChecks.push({ idx: sIdx, tf });
            } catch {
              // Shape does not expose TextFrame
            }
          }
        }

        if (textChecks.length > 0 || tableChecks.length > 0) {
          try {
            await context.sync();
          } catch {
            // Fall back to serial per-shape reads if a single shape threw on load
            for (let sIdx = 0; sIdx < items.length; sIdx++) {
              shapeSnaps[sIdx] = await this.snapshotShape(context, items[sIdx]);
            }
            textChecks.length = 0;
            tableChecks.length = 0;
          }
        }

        for (const tc of tableChecks) {
          try {
            shapeSnaps[tc.idx].tableValues = tc.tbl.values;
          } catch {
            // ignore
          }
        }

        const textRangesToLoad: Array<{ idx: number; tr: PowerPoint.TextRange }> = [];
        for (const tc of textChecks) {
          try {
            if (tc.tf.hasText) {
              const tr = tc.tf.textRange;
              tr.load("text");
              try {
                tr.font.load("name,size,color,bold");
              } catch {
                // Font sub-properties optional on older hosts
              }
              textRangesToLoad.push({ idx: tc.idx, tr });
            }
          } catch {
            // ignore
          }
        }
        if (textRangesToLoad.length > 0) {
          try {
            await context.sync();
            for (const item of textRangesToLoad) {
              shapeSnaps[item.idx].text = item.tr.text;
              try {
                const f = item.tr.font;
                if (f?.name) shapeSnaps[item.idx].fontName = f.name;
                if (typeof f?.size === "number") shapeSnaps[item.idx].fontSize = Math.round(f.size * 10) / 10;
                if (f?.color) shapeSnaps[item.idx].fontColor = f.color;
                if (typeof f?.bold === "boolean") shapeSnaps[item.idx].fontBold = f.bold;
              } catch {
                // Optional
              }
            }
          } catch {
            // ignore partial read failure
          }
        }

        // Batch-read solid fill colors on card/metric/callout/accent shapes (catches direct user PowerPoint edits!)
        const fillChecks: Array<{ idx: number; fill: PowerPoint.ShapeFill }> = [];
        for (let sIdx = 0; sIdx < items.length; sIdx++) {
          const nm = shapeSnaps[sIdx].name;
          if (/(card-bg|metric-bg|callout-bg|kicker-bar|kicker-pill|accent-bar|metric-bar)(-\d+)?$/i.test(nm)) {
            try {
              const f = items[sIdx].fill;
              f.load("foregroundColor");
              fillChecks.push({ idx: sIdx, fill: f });
            } catch {
              // Optional
            }
          }
        }
        if (fillChecks.length > 0) {
          try {
            await context.sync();
            for (const fc of fillChecks) {
              if (fc.fill.foregroundColor) {
                shapeSnaps[fc.idx].fillColor = fc.fill.foregroundColor;
              }
            }
          } catch {
            // Optional across hosts
          }
        }

        for (const gc of groupChecks) {
          shapeSnaps[gc.idx] = await this.snapshotShape(context, gc.sh);
        }

        let slideBgColor: string | undefined;
        try {
          const bgFill = (
            slide as unknown as {
              background?: { fill?: { load?: (p: string) => void; foregroundColor?: string } };
            }
          ).background?.fill;
          if (bgFill && typeof bgFill.load === "function") {
            bgFill.load("foregroundColor");
            await context.sync();
            if (bgFill.foregroundColor) slideBgColor = bgFill.foregroundColor;
          }
        } catch {
          // Optional (PowerPointApi 1.10+)
        }

        const slideSnap: SlideSnapshot = {
          index: i,
          id: slide.id,
          selected: isSelected,
          backgroundColor: slideBgColor,
          shapes: shapeSnaps,
        };

        const wantsOoxml =
          options?.includeOoxmlForSelected &&
          (isSelected || (selectedSlideIds.size === 0 && i === 0));
        if (wantsOoxml) {
          try {
            const exported = slide.exportAsBase64();
            await context.sync();
            slideSnap.exportedBase64 = exported.value;
          } catch {
            // exportAsBase64 requires PowerPointApi 1.8+
          }
        }

        if (options?.includeImages) {
          try {
            const img = slide.getImageAsBase64({ width: 960 });
            await context.sync();
            if (img.value) {
              slideSnap.imageBase64 = img.value;
            }
          } catch {
            // getImageAsBase64 requires PowerPointApi 1.8+ (Windows, Mac, Web)
          }
        }

        slideSnaps.push(slideSnap);
      }

      return {
        slideCount: slides.items.length,
        slideWidth,
        slideHeight,
        selectedSlideIndices,
        selectedShapeIds,
        slides: slideSnaps,
      };
    });
  }

  async applySlideEdits(
    slideIndex: number,
    ops: SlideEditOp[],
  ): Promise<{ applied: number; errors: string[] }> {
    if (!this.isHostAvailable) {
      return { applied: 0, errors: ["PowerPoint host unavailable."] };
    }

    return await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();

      const slide = slides.items[slideIndex];
      if (!slide) {
        return { applied: 0, errors: [`Slide ${slideIndex + 1} does not exist.`] };
      }

      slide.shapes.load("items/id,items/name,items/type");
      await context.sync();

      let applied = 0;
      const errors: string[] = [];

      const findShape = (shapeId?: string, shapeName?: string): PowerPoint.Shape | undefined =>
        slide.shapes.items.find(
          (s) =>
            (shapeId && s.id === shapeId) ||
            (shapeName && s.name?.toLowerCase() === shapeName.toLowerCase()),
        );

      for (const op of ops) {
        try {
          if (op.op === "set_background") {
            slide.background.fill.setSolidFill({ color: op.color });
            applied += 1;
            continue;
          }

          const target = findShape(op.shapeId, op.shapeName);
          if (!target) {
            errors.push(`Shape not found (${op.shapeId || op.shapeName || "unspecified"}).`);
            continue;
          }

          if (op.op === "delete_shape") {
            target.delete();
            applied += 1;
          } else if (op.op === "update_text") {
            const tr = target.textFrame.textRange;
            tr.text = op.text;
            if (op.fontColor) tr.font.color = op.fontColor;
            if (op.fontSize) tr.font.size = op.fontSize;
            if (op.bold !== undefined) tr.font.bold = op.bold;
            applied += 1;
          } else if (op.op === "update_table_cell") {
            const tbl = target.getTable();
            const cell = tbl.getCellOrNullObject(op.row, op.col);
            cell.load("isNullObject");
            await context.sync();
            if (cell.isNullObject) {
              errors.push(`Cell (${op.row}, ${op.col}) is null or merged.`);
            } else {
              cell.text = op.text;
              applied += 1;
            }
          } else if (op.op === "update_style") {
            if (op.fillColor) target.fill.setSolidColor(op.fillColor);
            if (op.left !== undefined) target.left = op.left;
            if (op.top !== undefined) target.top = op.top;
            if (op.width !== undefined) target.width = op.width;
            if (op.height !== undefined) target.height = op.height;
            applied += 1;
          }
        } catch (err) {
          errors.push((err as Error).message);
        }
      }

      await context.sync();
      return { applied, errors };
    });
  }
}
