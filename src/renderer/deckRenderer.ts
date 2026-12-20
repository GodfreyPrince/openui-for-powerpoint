import { mergeStatements, type ParseResult } from "@openuidev/lang-core";
import {
  layoutDeck,
  type DeckLayout,
  type InteractiveControlSpec,
  type SlidePlan,
} from "../layout/slideLayout.ts";
import { createDeckStreamParser } from "../parser/streamParser.ts";
import { resolveStyleConfig, type DeckStyleConfig } from "../themes/designSystems.ts";
import type {
  PowerPointDriver,
  PresentationSnapshot,
  SlideEditOp,
} from "./powerpointAdapter.ts";

export interface RenderStatus {
  slideCount: number;
  shapeCount: number;
  statementCount: number;
  incomplete: boolean;
  errors: string[];
  speakerNotes: string[];
  interactiveControls: InteractiveControlSpec[];
  source: string;
  layout: DeckLayout;
}

export interface StreamingDeckRendererOptions {
  driver: PowerPointDriver;
  style?: DeckStyleConfig;
  throttleMs?: number;
  onStatus?: (status: RenderStatus) => void;
}

function hashSlide(slide: SlidePlan): string {
  return JSON.stringify({
    backgroundColor: slide.backgroundColor,
    shapes: slide.shapes,
    speakerNotes: slide.speakerNotes,
  });
}

export class StreamingDeckRenderer {
  private readonly driver: PowerPointDriver;
  private readonly throttleMs: number;
  private readonly onStatus?: (status: RenderStatus) => void;
  private parser = createDeckStreamParser();
  private rawSource = "";
  private styleConfig: DeckStyleConfig;
  private slideHashes = new Map<number, string>();
  private lastLayout: DeckLayout = { width: 960, height: 540, slides: [] };
  private pendingResult: ParseResult | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<void> = Promise.resolve();

  private runQueued(task: () => Promise<void>): Promise<void> {
    const next = this.queue.then(task).catch(() => {
      // Never poison subsequent queued renders after a single transient host error
    });
    this.queue = next;
    return next;
  }

  private async renderSlideWithRetry(
    slideIndex: number,
    shapes: SlidePlan["shapes"],
    speakerNotes: string[],
    backgroundColor: string | undefined,
    options?: Parameters<PowerPointDriver["renderSlideShapes"]>[4],
  ): Promise<string | null> {
    try {
      await this.driver.renderSlideShapes(
        slideIndex,
        shapes,
        speakerNotes,
        backgroundColor,
        options,
      );
      return null;
    } catch {
      await new Promise((r) => setTimeout(r, 120));
      try {
        await this.driver.renderSlideShapes(
          slideIndex,
          shapes,
          speakerNotes,
          backgroundColor,
          options,
        );
        return null;
      } catch (retryErr) {
        return `Slide ${slideIndex + 1}: ${(retryErr as Error)?.message || "Render failed"}`;
      }
    }
  }
  private targetOptions: {
    startSlideIndex: number;
    trimAfter: boolean;
    clearAllExisting: boolean;
  } = { startSlideIndex: 0, trimAfter: true, clearAllExisting: false };

  constructor(options: StreamingDeckRendererOptions) {
    this.driver = options.driver;
    this.styleConfig = options.style ?? resolveStyleConfig();
    this.throttleMs = options.throttleMs ?? 200;
    this.onStatus = options.onStatus;
  }

  get currentLayout(): DeckLayout {
    return this.lastLayout;
  }

  get currentSource(): string {
    return this.rawSource;
  }

  get currentStyle(): DeckStyleConfig {
    return this.styleConfig;
  }

  setStyle(nextStyle: DeckStyleConfig): void {
    this.styleConfig = nextStyle;
    if (this.rawSource.trim()) {
      const result = this.parser.getResult(true);
      this.scheduleFlush(result, true);
    }
  }

  pushChunk(chunk: string, complete = false): ParseResult {
    this.rawSource += chunk;
    const result = this.parser.push(chunk, complete);
    this.scheduleFlush(result, complete);
    return result;
  }

  setSource(fullText: string, complete = true): ParseResult {
    this.rawSource = fullText;
    const result = this.parser.set(fullText, complete);
    this.scheduleFlush(result, complete);
    return result;
  }

  patchSource(patch: string): ParseResult {
    const merged = this.rawSource.trim()
      ? mergeStatements(this.rawSource, patch)
      : patch;
    return this.setSource(merged, true);
  }

  async flush(): Promise<DeckLayout> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const latest = this.pendingResult;
    if (latest) {
      this.pendingResult = null;
      this.enqueueRender(latest);
    }
    await this.queue;
    return this.lastLayout;
  }

  async reset(
    clearHost = false,
    target?: { startSlideIndex?: number; trimAfter?: boolean; clearAllExisting?: boolean },
  ): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingResult = null;
    this.parser = createDeckStreamParser();
    this.rawSource = "";
    this.slideHashes.clear();
    this.lastLayout = { width: 960, height: 540, slides: [] };
    this.targetOptions = {
      startSlideIndex: Math.max(0, target?.startSlideIndex ?? 0),
      trimAfter: target?.trimAfter ?? true,
      clearAllExisting: target?.clearAllExisting ?? false,
    };

    if (clearHost) {
      await this.runQueued(() => this.driver.clearOpenUIShapes());
    }

    this.emitStatus(
      {
        root: null,
        meta: {
          incomplete: false,
          unresolved: [],
          orphaned: [],
          statementCount: 0,
          errors: [],
        },
        stateDeclarations: {},
        queryStatements: [],
        mutationStatements: [],
      },
      this.lastLayout,
    );
  }

  private scheduleFlush(result: ParseResult, immediate: boolean): void {
    this.pendingResult = result;
    if (immediate || this.throttleMs <= 0) {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      const next = this.pendingResult;
      this.pendingResult = null;
      if (next) this.enqueueRender(next);
      return;
    }

    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        const next = this.pendingResult;
        this.pendingResult = null;
        if (next) this.enqueueRender(next);
      }, this.throttleMs);
    }
  }

  async renderPreparedLayout(
    layout: DeckLayout,
    source: string,
    options?: {
      autoSelect?: boolean;
      startSlideIndex?: number;
      trimAfter?: boolean;
      clearAllExisting?: boolean;
      onSlideProgress?: (completed: number, total: number, label?: string) => void;
    },
  ): Promise<DeckLayout> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingResult = null;
    this.rawSource = source;
    if (source.trim()) {
      this.parser.set(source, true);
    }

    const startOffset = Math.max(0, options?.startSlideIndex ?? 0);
    const shouldTrim = options?.trimAfter !== false;

    await this.runQueued(async () => {
      this.lastLayout = layout;
      const slideErrors: string[] = [];
      const totalSlides = layout.slides.length;
      if (totalSlides > 0) {
        const totalNeeded = startOffset + totalSlides;
        await this.driver.prepareSlides(totalNeeded);
        for (let i = 0; i < totalSlides; i++) {
          const slide = layout.slides[i];
          const targetIdx = startOffset + slide.index;
          const label = slide.versionName || slide.title;
          options?.onSlideProgress?.(i + 1, totalSlides, label);
          const nextHash = hashSlide(slide);
          if (!options?.clearAllExisting && startOffset === 0 && this.slideHashes.get(targetIdx) === nextHash) {
            continue;
          }
          const tags: Record<string, string> | undefined = slide.versionId
            ? {
                OPENUI_VERSION: slide.versionId,
                OPENUI_STYLE: slide.versionName ?? slide.versionId,
                OPENUI_SLOT: String(slide.slotIndex ?? slide.index),
              }
            : undefined;
          const err = await this.renderSlideWithRetry(
            targetIdx,
            slide.shapes,
            slide.speakerNotes,
            slide.backgroundColor,
            {
              autoSelect: options?.autoSelect ?? false,
              tags,
              clearAllExisting: options?.clearAllExisting,
            },
          );
          if (err) {
            slideErrors.push(err);
          } else if (startOffset === 0) {
            this.slideHashes.set(targetIdx, nextHash);
          }
          if (totalSlides > 5 && i < totalSlides - 1) {
            await new Promise((r) => setTimeout(r, 5));
          }
        }
        if (shouldTrim) {
          await this.driver.trimSlidesTo?.(totalNeeded);
          for (const existingIdx of this.slideHashes.keys()) {
            if (existingIdx >= totalNeeded) {
              this.slideHashes.delete(existingIdx);
            }
          }
        }
        if (options?.autoSelect === false) {
          await this.driver.selectSlide?.(startOffset);
        }
      }

      this.emitStatus(
        {
          root: null,
          meta: {
            incomplete: false,
            unresolved: [],
            orphaned: [],
            statementCount: source.trim() ? source.split("\n").filter((l) => l.includes("=")).length : 0,
            errors: [],
          },
          stateDeclarations: {},
          queryStatements: [],
          mutationStatements: [],
        },
        layout,
        slideErrors,
      );
    });

    return this.lastLayout;
  }

  async renderSlidesSlice(
    slides: SlidePlan[],
    options: {
      startSlideIndex: number;
      totalExpected?: number;
      autoSelect?: boolean;
      onSlideProgress?: (done: number, total: number, label?: string) => void;
      signal?: AbortSignal;
    },
  ): Promise<{ rendered: number; errors: string[] }> {
    const errors: string[] = [];
    let rendered = 0;
    const total = options.totalExpected ?? options.startSlideIndex + slides.length;
    await this.runQueued(async () => {
      if (slides.length === 0 || options.signal?.aborted) return;
      await this.driver.prepareSlides(options.startSlideIndex + slides.length);
      for (let i = 0; i < slides.length; i++) {
        if (options.signal?.aborted) break;
        const slide = slides[i];
        const targetIdx = options.startSlideIndex + i;
        const label = slide.versionName || slide.title;
        options.onSlideProgress?.(targetIdx + 1, total, label);
        const tags: Record<string, string> | undefined = slide.versionId
          ? {
              OPENUI_VERSION: slide.versionId,
              OPENUI_STYLE: slide.versionName ?? slide.versionId,
              OPENUI_SLOT: String(slide.slotIndex ?? i),
            }
          : undefined;
        const err = await this.renderSlideWithRetry(
          targetIdx,
          slide.shapes,
          slide.speakerNotes,
          slide.backgroundColor,
          {
            autoSelect: options.autoSelect ?? false,
            tags,
          },
        );
        if (err) {
          errors.push(err);
        } else {
          rendered += 1;
        }
        if (i < slides.length - 1) {
          await new Promise((r) => setTimeout(r, 5));
        }
      }
    });
    return { rendered, errors };
  }

  async selectSlide(slideIndex: number): Promise<void> {
    await this.queue;
    await this.driver.selectSlide?.(slideIndex);
  }

  async readPresentation(options?: {
    includeOoxmlForSelected?: boolean;
    includeImages?: boolean;
    maxSlides?: number;
    slideIndices?: number[];
  }): Promise<PresentationSnapshot> {
    await this.queue;
    if (!this.driver.readPresentation) {
      return { slideCount: 0, selectedSlideIndices: [], selectedShapeIds: [], slides: [] };
    }
    return await this.driver.readPresentation(options);
  }

  async applySlideEdits(
    slideIndex: number,
    ops: SlideEditOp[],
  ): Promise<{ applied: number; errors: string[] }> {
    await this.queue;
    if (!this.driver.applySlideEdits) {
      return { applied: 0, errors: ["Driver does not support in-place edits."] };
    }
    return await this.driver.applySlideEdits(slideIndex, ops);
  }

  private enqueueRender(result: ParseResult): void {
    void this.runQueued(async () => {
      const layout = layoutDeck(result.root, this.styleConfig);
      this.lastLayout = layout;
      const startOffset = this.targetOptions.startSlideIndex;
      const clearAll = this.targetOptions.clearAllExisting;
      const trimAfter = this.targetOptions.trimAfter;

      if (layout.slides.length > 0) {
        const totalNeeded = startOffset + layout.slides.length;
        await this.driver.prepareSlides(totalNeeded);
        for (const slide of layout.slides) {
          const targetIdx = startOffset + slide.index;
          const nextHash = hashSlide(slide);
          if (!clearAll && startOffset === 0 && this.slideHashes.get(targetIdx) === nextHash) {
            continue;
          }
          const err = await this.renderSlideWithRetry(
            targetIdx,
            slide.shapes,
            slide.speakerNotes,
            slide.backgroundColor,
            { clearAllExisting: clearAll },
          );
          if (!err) {
            this.slideHashes.set(targetIdx, nextHash);
          }
        }
        if (trimAfter && !result.meta.incomplete) {
          await this.driver.trimSlidesTo?.(totalNeeded);
          for (const existingIdx of this.slideHashes.keys()) {
            if (existingIdx >= totalNeeded) {
              this.slideHashes.delete(existingIdx);
            }
          }
        }
      }

      this.emitStatus(result, layout);
    });
  }

  private emitStatus(
    result: ParseResult,
    layout: DeckLayout,
    extraErrors: string[] = [],
  ): void {
    if (!this.onStatus) return;
    const shapeCount = layout.slides.reduce((sum, s) => sum + s.shapes.length, 0);
    const speakerNotes = layout.slides.flatMap((s) =>
      s.speakerNotes.map((n) => `Slide ${s.index + 1}: ${n}`),
    );
    const interactiveControls = layout.slides.flatMap((s) => s.interactiveControls);
    const errors = [...(result.meta.errors ?? []).map((e) => e.message), ...extraErrors];

    this.onStatus({
      slideCount: layout.slides.length,
      shapeCount,
      statementCount: result.meta.statementCount,
      incomplete: result.meta.incomplete,
      errors,
      speakerNotes,
      interactiveControls,
      source: this.rawSource,
      layout,
    });
  }
}
