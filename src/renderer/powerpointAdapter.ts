import {
  THEME,
  type LineShapeSpec,
  type RectShapeSpec,
  type ShapeSpec,
  type TableShapeSpec,
  type TextBoxShapeSpec,
} from "../layout/slideLayout.ts";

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
  isOpenUI: boolean;
  groupChildren?: ShapeSnapshot[];
}

export interface SlideSnapshot {
  index: number;
  id: string;
  selected: boolean;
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
            sh.kind === "textbox" || (sh.kind !== "line" && sh.kind !== "table")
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
        } else if (shape.kind !== "line" && shape.kind !== "table") {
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
        if (op.fillColor && shape.kind !== "line" && shape.kind !== "table") {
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

function applyRectSpec(slide: PowerPoint.Slide, spec: RectShapeSpec): void {
  const geoType =
    spec.kind === "chevron"
      ? "Chevron"
      : spec.kind === "ellipse"
        ? "Ellipse"
        : spec.kind === "rightArrow"
          ? "RightArrow"
          : spec.kind === "roundedRect"
            ? "RoundRectangle"
            : "Rectangle";

  const shape = slide.shapes.addGeometricShape(geoType, {
    left: spec.left,
    top: spec.top,
    width: Math.max(4, spec.width),
    height: Math.max(4, spec.height),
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

  async renderSlideShapes(
    slideIndex: number,
    shapes: ShapeSpec[],
    speakerNotes: string[],
    backgroundColor?: string,
    options?: SlideRenderOptions,
  ): Promise<void> {
    if (!this.isHostAvailable) return;

    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      slides.load("items/id");
      await context.sync();

      let keepSelectedIds: string[] = [];
      if (options?.autoSelect !== true && slides.items.length <= slideIndex && slides.items.length > 0) {
        try {
          const sel = context.presentation.getSelectedSlides();
          sel.load("items/id");
          await context.sync();
          keepSelectedIds = sel.items.map((s) => s.id);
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

      if (keepSelectedIds.length > 0) {
        try {
          context.presentation.setSelectedSlides(keepSelectedIds);
          await context.sync();
        } catch {
          // Optional on older hosts
        }
      }

      const slide = slides.items[slideIndex];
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

      for (const spec of shapes) {
        switch (spec.kind) {
          case "textbox":
            applyTextBoxSpec(slide, spec);
            break;
          case "rect":
          case "roundedRect":
          case "chevron":
          case "ellipse":
          case "rightArrow":
            applyRectSpec(slide, spec);
            break;
          case "line":
            applyLineSpec(slide, spec);
            break;
          case "table":
            applyTableSpec(slide, spec);
            break;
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

      if (options?.autoSelect === true) {
        try {
          context.presentation.setSelectedSlides([slide.id]);
        } catch {
          // Auto-selecting the active slide is optional on older hosts
        }
      }

      await context.sync();
    });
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
            }
          } catch {
            // ignore partial read failure
          }
        }

        for (const gc of groupChecks) {
          shapeSnaps[gc.idx] = await this.snapshotShape(context, gc.sh);
        }

        const slideSnap: SlideSnapshot = {
          index: i,
          id: slide.id,
          selected: isSelected,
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
