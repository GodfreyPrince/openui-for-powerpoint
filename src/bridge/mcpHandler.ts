import { mergeStatements } from "@openuidev/lang-core";
import { layoutDeck } from "../layout/slideLayout.ts";
import {
  buildSectionDescriptors,
  buildVersionGallery,
  composeApprovedDeck,
  type SlideSelection,
  type VersionGalleryPlan,
  type VersionSpecInput,
} from "../layout/versionGallery.ts";
import { getSystemPrompt, parseDeck } from "../parser/streamParser.ts";
import type {
  PresentationSnapshot,
  SlideEditOp,
} from "../renderer/powerpointAdapter.ts";
import { DESIGN_MCP_SERVERS } from "./designMcp.ts";
import { parseDesignMd } from "../themes/designMdParser.ts";
import {
  COLOR_PALETTES,
  EXPLORE_10_STYLE_IDS,
  EXPLORE_5_STYLE_IDS,
  STYLE_CATEGORY_LABELS,
  STYLE_ERAS,
  STYLE_PRESETS,
  TYPOGRAPHY_PAIRINGS,
  registerCustomDesignPreset,
  resolveStyleConfig,
  type DeckStyleConfig,
  type DensityMode,
  type EmphasisMark,
  type StyleEraId,
  type SurfaceMode,
  type TypographyId,
} from "../themes/designSystems.ts";
import { ELEMENT_VOCABULARY } from "../themes/styleSpec.ts";
import type {
  EnrichedPresentationContext,
  PromptTargetScope,
} from "./cliRunner.ts";
import {
  inspectSlideBase64Pptx,
  type OoxmlSlideSummary,
} from "./ooxmlInspector.ts";
import {
  auditPresentationSnapshot,
  inspectWindowsPowerPointVisuals,
} from "./windowsVisualCheck.ts";

export type PromptWorkflowMode = "direct" | "grill" | "explore";

export interface StylePatchPayload {
  presetId?: string;
  paletteId?: string;
  typographyId?: TypographyId;
  surfaceMode?: SurfaceMode;
  density?: DensityMode;
  coverMode?: "hero-dark" | "all-dark" | "all-light";
  eraId?: StyleEraId;
  emphasisMark?: EmphasisMark;
  darkInvert?: boolean;
  illustration?: string;
  customCanvas?: string;
  customInk?: string;
  customAccent?: string;
  customTitleColor?: string;
  customCardColor?: string;
  customHeadingFont?: string;
  customBodyFont?: string;
  customMonoFont?: string;
  previewInPowerPoint?: boolean;
}

export interface PromptSubmission {
  id: string;
  prompt: string;
  mode: PromptWorkflowMode;
  targetScope?: PromptTargetScope;
  versionCount?: number;
  styleIds?: string[];
  brief?: Record<string, string>;
  createdAt: number;
  activeStyle: StylePatchPayload;
  slideCount: number;
  currentSource: string;
  presentationContext?: EnrichedPresentationContext;
}

export interface BridgeEvent {
  type:
    | "render"
    | "stream"
    | "stream_live"
    | "cli_progress"
    | "clear"
    | "style"
    | "agent_reply"
    | "agent_connected"
    | "agent_question"
    | "render_versions"
    | "approve_version"
    | "request_snapshot"
    | "apply_edits";
  openui?: string;
  style?: StylePatchPayload;
  designMd?: string;
  plan?: string[];
  thesis?: string;
  thought?: string;
  slideRoles?: string[];
  firstVersionPreRendered?: boolean;
  completedSlides?: number;
  styleIds?: string[];
  chunkDelayMs?: number;
  targetMode?: "replace" | "append" | "selected";
  message?: string;
  promptId?: string;
  elapsedMs?: number;
  statementCount?: number;
  phase?: "thinking" | "generating" | "rendering" | "done" | "cancelled" | "error";
  complete?: boolean;
  questionId?: string;
  question?: string;
  options?: string[];
  allowCustom?: boolean;
  stepLabel?: string;
  versions?: VersionSpecInput[];
  versionId?: string;
  slideSelections?: SlideSelection[];
  requestId?: string;
  includeOoxmlForSelected?: boolean;
  includeImages?: boolean;
  maxSlides?: number;
  slideIndices?: number[];
  slideIndex?: number;
  ops?: SlideEditOp[];
  toolName?: string;
  timestamp: number;
}

export interface ClientStatus {
  powerPointConnected: boolean;
  slideCount: number;
  shapeCount: number;
  errors: string[];
  lastAction?: string;
  updatedAt: number;
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

interface PendingQuestion {
  resolve: (answer: string | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface PendingSnapshot {
  resolve: (snapshot: PresentationSnapshot | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

export function enrichPresentationSnapshot(
  snapshot: PresentationSnapshot,
): EnrichedPresentationContext {
  const ooxmlBySlide: Record<number, OoxmlSlideSummary> = {};
  const cleanedSlides = snapshot.slides.map((sl) => {
    if (sl.exportedBase64) {
      ooxmlBySlide[sl.index] = inspectSlideBase64Pptx(sl.exportedBase64);
    }
    const { exportedBase64: _dropped, ...rest } = sl;
    return rest;
  });

  return {
    slideCount: snapshot.slideCount,
    selectedSlideIndices: snapshot.selectedSlideIndices,
    selectedShapeIds: snapshot.selectedShapeIds,
    slides: cleanedSlides,
    ...(Object.keys(ooxmlBySlide).length > 0 ? { ooxmlBySlide } : {}),
  };
}

const MCP_TOOLS = [
  {
    name: "get_openui_spec",
    description:
      "Returns the full OpenUI Lang grammar, 16:9 slide deck conventions, anti-slop rules, and all 17 supported PowerPoint component signatures.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "list_assets",
    description:
      "Lists all 24 curated design philosophies (with distinct macro-compositions), 37 WCAG AA palettes, 16 typography pairings, 22,887 SVG icons, and 5/10 exploration style sets.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "set_style",
    description:
      "Fine-tunes the live PowerPoint design philosophy, color palette, typography pairing, surface geometry, or spacing density in real time.",
    inputSchema: {
      type: "object",
      properties: {
        presetId: {
          type: "string",
          enum: STYLE_PRESETS.map((p) => p.id),
        },
        paletteId: {
          type: "string",
          enum: COLOR_PALETTES.map((p) => p.id),
        },
        typographyId: {
          type: "string",
          enum: Object.keys(TYPOGRAPHY_PAIRINGS),
        },
        surfaceMode: {
          type: "string",
          enum: ["editorial-rules", "soft-tonal", "swiss-grid"],
        },
        density: {
          type: "string",
          enum: ["compact", "balanced", "airy"],
        },
        coverMode: {
          type: "string",
          enum: ["hero-dark", "all-dark", "all-light"],
        },
        eraId: {
          type: "string",
          enum: Object.keys(STYLE_ERAS),
        },
        emphasisMark: {
          type: "string",
          enum: ["none", "underline", "highlight", "circle", "box", "bracket"],
        },
        darkInvert: { type: "boolean" },
        illustration: { type: "string" },
        customCanvas: { type: "string" },
        customInk: { type: "string" },
        customAccent: { type: "string" },
        customTitleColor: { type: "string" },
        customCardColor: { type: "string" },
        customHeadingFont: { type: "string", description: "Any installed heading font family (e.g. 'Space Grotesk', 'Playfair Display')." },
        customBodyFont: { type: "string", description: "Any installed body font family (e.g. 'Inter', 'Calibri')." },
        customMonoFont: { type: "string", description: "Any installed monospace font family (e.g. 'JetBrains Mono', 'Consolas')." },
        previewInPowerPoint: {
          type: "boolean",
          description:
            "Set true to immediately replace the active deck with the 4-slide style preview. Default false so set_style -> render_deck never races.",
        },
      },
    },
  },
  {
    name: "apply_design_md",
    description:
      "Parses any plain-text DESIGN.md file (e.g. from awesome-design-md) into a custom native PowerPoint palette, typography pairing, and layout philosophy and applies it live.",
    inputSchema: {
      type: "object",
      properties: {
        markdown: {
          type: "string",
          description: "Full DESIGN.md markdown content containing hex colors and aesthetic rules.",
        },
        name: {
          type: "string",
          description: "Optional display name override for the imported style.",
        },
      },
      required: ["markdown"],
    },
  },
  {
    name: "read_presentation",
    description:
      "Reads all slides, shapes, text boxes, native table values, grouped shapes, current selection, plus OOXML-extracted charts, SmartArt diagrams, and speaker notes from the open PowerPoint deck.",
    inputSchema: {
      type: "object",
      properties: {
        includeOoxmlForSelected: {
          type: "boolean",
          description:
            "Also export selected slide via OOXML ZIP to read native charts, SmartArt labels, and speaker notes (default true).",
        },
        maxSlides: {
          type: "number",
          description: "Maximum number of slides to read (default 12, max 30).",
        },
        slideIndices: {
          type: "array",
          items: { type: "number" },
          description: "Optional zero-based slide indices to inspect.",
        },
        timeoutSeconds: {
          type: "number",
          description: "How long to wait for PowerPoint response in seconds (default 15).",
        },
      },
    },
  },
  {
    name: "edit_slide_shapes",
    description:
      "Modifies existing human-created or OpenUI shapes and native table cells in place on a PowerPoint slide (`update_text`, `update_table_cell`, `update_style`, `delete_shape`, `set_background`).",
    inputSchema: {
      type: "object",
      properties: {
        slideIndex: {
          type: "number",
          description: "Zero-based slide index to edit.",
        },
        ops: {
          type: "array",
          description: "Ordered edit operations targeting shapeId / shapeName or background.",
          items: {
            type: "object",
            properties: {
              op: {
                type: "string",
                enum: [
                  "update_text",
                  "update_table_cell",
                  "update_style",
                  "delete_shape",
                  "set_background",
                ],
              },
              shapeId: { type: "string" },
              shapeName: { type: "string" },
              text: { type: "string" },
              fontColor: { type: "string" },
              fontSize: { type: "number" },
              bold: { type: "boolean" },
              row: { type: "number" },
              col: { type: "number" },
              fillColor: { type: "string" },
              left: { type: "number" },
              top: { type: "number" },
              width: { type: "number" },
              height: { type: "number" },
              color: { type: "string" },
            },
            required: ["op"],
          },
        },
      },
      required: ["slideIndex", "ops"],
    },
  },
  {
    name: "wait_for_prompt",
    description:
      "Long-polls until the user submits a prompt from inside PowerPoint, returning the prompt, workflow mode, target scope, requested versionCount, Clarify-First brief, and presentation context.",
    inputSchema: {
      type: "object",
      properties: {
        timeoutSeconds: {
          type: "number",
          description: "How long to wait in seconds (default 25, max 55).",
        },
      },
    },
  },
  {
    name: "get_pending_prompts",
    description:
      "Immediately returns and clears any queued prompts sent from inside PowerPoint.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "reply_to_powerpoint",
    description:
      "Sends a concise status message or summary back into the PowerPoint task pane dialogue.",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string" },
        promptId: { type: "string" },
      },
      required: ["message"],
    },
  },
  {
    name: "ask_user_question",
    description:
      "Asks a single narrowing Clarify-First question inside the PowerPoint task pane (with optional quick-pick choices) and waits for the user's answer before generating slides.",
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string" },
        options: { type: "array", items: { type: "string" } },
        allowCustom: { type: "boolean" },
        stepLabel: { type: "string" },
        timeoutSeconds: { type: "number" },
      },
      required: ["question"],
    },
  },
  {
    name: "render_deck",
    description:
      "Validates OpenUI Lang source and streams or renders it live into Microsoft PowerPoint as native editable shapes (`replace`, `append` after existing slides, or redesign `selected` slide).",
    inputSchema: {
      type: "object",
      properties: {
        openui: {
          type: "string",
          description:
            "Complete OpenUI Lang program starting with `root = Stack([s1, s2, ...])` where each child Stack is one 16:9 slide.",
        },
        stream: {
          type: "boolean",
          description: "Stream chunk-by-chunk visually (default true) or render all slides at once.",
        },
        chunkDelayMs: {
          type: "number",
          description: "Delay between streamed chunks in ms when stream=true (default 25).",
        },
        targetMode: {
          type: "string",
          enum: ["replace", "append", "selected"],
          description:
            "'replace' overwrites rendered deck (default), 'append' adds after existing slides, 'selected' redesigns the selected slide in place.",
        },
      },
      required: ["openui"],
    },
  },
  {
    name: "render_versions",
    description:
      "Generates any number (1–18) or explicit list of styled versions (`styleIds`) of a bespoke deck into PowerPoint sections for incremental review, approval, or slide-by-slide mix-and-match.",
    inputSchema: {
      type: "object",
      properties: {
        openui: {
          type: "string",
          description: "Base OpenUI Lang deck to render across distinct design philosophies.",
        },
        versionCount: {
          type: "number",
          minimum: 1,
          maximum: 18,
          description: "Number of design philosophies to generate (1–18, default 5).",
        },
        styleIds: {
          type: "array",
          items: { type: "string" },
          description: "Optional explicit list of style preset IDs.",
        },
        variants: {
          type: "array",
          description:
            "Optional custom per-version variants (`{ styleId, label?, openui }`) when structural copy differs per style.",
          items: {
            type: "object",
            properties: {
              styleId: { type: "string" },
              label: { type: "string" },
              openui: { type: "string" },
            },
            required: ["styleId", "openui"],
          },
        },
      },
    },
  },
  {
    name: "approve_version",
    description:
      "Retains either a whole approved version (`versionId`) or custom per-slide Mix & Match picks (`slideSelections`) from an active multi-version gallery, removing all unapproved slides and sections from PowerPoint.",
    inputSchema: {
      type: "object",
      properties: {
        versionId: { type: "string" },
        slideSelections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              slotIndex: { type: "number" },
              versionId: { type: "string" },
            },
            required: ["slotIndex", "versionId"],
          },
        },
      },
    },
  },
  {
    name: "patch_deck",
    description:
      "Applies an incremental OpenUI Lang statement patch (via mergeStatements) to the currently rendered deck and updates PowerPoint slides in place.",
    inputSchema: {
      type: "object",
      properties: {
        patch: {
          type: "string",
          description:
            "One or more `identifier = Expression` OpenUI Lang statements overriding or adding components.",
        },
      },
      required: ["patch"],
    },
  },
  {
    name: "clear_deck",
    description:
      "Clears previously rendered OpenUI shapes and extra slides from the active PowerPoint presentation.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_deck_status",
    description:
      "Returns connection status for the PowerPoint task pane and external MCP agent, active slide/shape counts, active style, and pending counts.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "inspect_slides_visually",
    description:
      "Export real rendered PNG screenshots from live Microsoft PowerPoint and run a ground-truth COM bounding-box, text-spill, and overlap audit.",
    inputSchema: {
      type: "object",
      properties: {
        slideIndices: {
          type: "array",
          items: { type: "number" },
          description: "Optional 0-based slide indices to inspect (defaults to first 10 slides).",
        },
        includeImages: {
          type: "boolean",
          description: "Return rendered PNG screenshots as image content blocks (default true).",
        },
      },
    },
  },
];

export class BridgeController {
  private currentSource = "";
  private currentStylePatch: StylePatchPayload = { presetId: "kinfolk-editorial" };
  private currentStyle: DeckStyleConfig = resolveStyleConfig();
  private subscribers = new Set<(event: BridgeEvent) => void>();
  private pendingPrompts: PromptSubmission[] = [];
  private promptWaiters: Array<(item: PromptSubmission) => void> = [];
  private pendingQuestions = new Map<string, PendingQuestion>();
  private pendingSnapshots = new Map<string, PendingSnapshot>();
  private activeGallery: VersionGalleryPlan | null = null;
  private promptSeq = 0;
  private questionSeq = 0;
  private snapshotSeq = 0;
  private agentConnected = false;
  private clientStatus: ClientStatus = {
    powerPointConnected: false,
    slideCount: 0,
    shapeCount: 0,
    errors: [],
    updatedAt: Date.now(),
  };

  subscribe(listener: (event: BridgeEvent) => void): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  get subscriberCount(): number {
    return this.subscribers.size;
  }

  get source(): string {
    return this.currentSource;
  }

  setSource(openui: string): void {
    this.currentSource = openui;
  }

  get isAgentConnected(): boolean {
    return this.agentConnected;
  }

  broadcastEvent(event: BridgeEvent): void {
    this.broadcast(event);
  }

  broadcastVersionsFromSource(
    openui: string,
    options?: {
      versionCount?: number;
      styleIds?: string[];
      firstVersionPreRendered?: boolean;
    } | number,
    toolName = "cli_runner",
  ): VersionGalleryPlan {
    const opts =
      typeof options === "number"
        ? { versionCount: options }
        : (options ?? { versionCount: 5 });
    const gallery = buildVersionGallery({
      openui,
      versionCount: opts.versionCount,
      styleIds: opts.styleIds,
    });
    this.activeGallery = gallery;
    this.broadcast({
      type: "render_versions",
      styleIds: opts.styleIds,
      firstVersionPreRendered: opts.firstVersionPreRendered,
      versions: gallery.versions.map((v) => ({
        styleId: v.styleId,
        label: v.styleName,
        openui: v.openui,
      })),
      toolName,
      timestamp: Date.now(),
    });
    return gallery;
  }

  updateClientStatus(partial: Partial<ClientStatus>): void {
    this.clientStatus = {
      ...this.clientStatus,
      ...partial,
      updatedAt: Date.now(),
    };
  }

  enqueuePrompt(
    prompt: string,
    context?: {
      slideCount?: number;
      currentSource?: string;
      mode?: PromptWorkflowMode;
      targetScope?: PromptTargetScope;
      versionCount?: number;
      styleIds?: string[];
      brief?: Record<string, string>;
      presentationContext?: EnrichedPresentationContext;
    },
  ): PromptSubmission {
    this.promptSeq += 1;
    const item: PromptSubmission = {
      id: `ppt-prompt-${Date.now()}-${this.promptSeq}`,
      prompt: prompt.trim(),
      mode: context?.mode ?? "direct",
      targetScope: context?.targetScope,
      versionCount: context?.versionCount,
      styleIds: context?.styleIds,
      brief: context?.brief,
      createdAt: Date.now(),
      activeStyle: { ...this.currentStylePatch },
      slideCount: context?.slideCount ?? this.clientStatus.slideCount,
      currentSource: context?.currentSource ?? this.currentSource,
      presentationContext: context?.presentationContext,
    };

    const waiter = this.promptWaiters.shift();
    if (waiter) {
      waiter(item);
      return item;
    }

    this.pendingPrompts.push(item);
    return item;
  }

  dequeuePrompts(): PromptSubmission[] {
    if (this.pendingPrompts.length === 0) return [];
    const copy = [...this.pendingPrompts];
    this.pendingPrompts = [];
    return copy;
  }

  waitForPrompt(timeoutMs = 25_000): Promise<PromptSubmission | null> {
    if (this.pendingPrompts.length > 0) {
      return Promise.resolve(this.pendingPrompts.shift() ?? null);
    }

    const clampedMs = Math.max(1_000, Math.min(55_000, timeoutMs));
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const waiter = (item: PromptSubmission) => {
        if (timer) clearTimeout(timer);
        resolve(item);
      };
      this.promptWaiters.push(waiter);

      timer = setTimeout(() => {
        const idx = this.promptWaiters.indexOf(waiter);
        if (idx >= 0) this.promptWaiters.splice(idx, 1);
        resolve(null);
      }, clampedMs);
    });
  }

  submitQuestionAnswer(questionId: string, answer: string): boolean {
    const pending = this.pendingQuestions.get(questionId);
    if (!pending) return false;
    clearTimeout(pending.timer);
    this.pendingQuestions.delete(questionId);
    pending.resolve(answer.trim());
    return true;
  }

  submitSnapshot(requestId: string, snapshot: PresentationSnapshot): boolean {
    const pending = this.pendingSnapshots.get(requestId);
    if (!pending) return false;
    clearTimeout(pending.timer);
    this.pendingSnapshots.delete(requestId);
    pending.resolve(snapshot);
    return true;
  }

  private waitForQuestionAnswer(
    questionId: string,
    timeoutMs: number,
  ): Promise<string | null> {
    const clampedMs = Math.max(1_000, Math.min(55_000, timeoutMs));
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingQuestions.delete(questionId);
        resolve(null);
      }, clampedMs);
      this.pendingQuestions.set(questionId, { resolve, timer });
    });
  }

  private waitForSnapshot(
    requestId: string,
    timeoutMs: number,
  ): Promise<PresentationSnapshot | null> {
    const clampedMs = Math.max(1_000, Math.min(45_000, timeoutMs));
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingSnapshots.delete(requestId);
        resolve(null);
      }, clampedMs);
      this.pendingSnapshots.set(requestId, { resolve, timer });
    });
  }

  public async inspectVisuals(options?: {
    slideIndices?: number[];
    includeImages?: boolean;
    maxSlides?: number;
    snapshot?: PresentationSnapshot;
  }) {
    if (options?.snapshot) {
      return auditPresentationSnapshot(options.snapshot, "Office.js (cross-platform)");
    }

    const includeImages = options?.includeImages !== false;
    const maxSlides = Math.max(1, Math.min(20, Math.round(options?.maxSlides ?? 10)));

    // 1. Primary path: Cross-platform Office.js (Windows, macOS & PowerPoint on the Web)
    if (this.subscribers.size > 0) {
      this.snapshotSeq += 1;
      const requestId = `vqa-${Date.now()}-${this.snapshotSeq}`;
      const waitPromise = this.waitForSnapshot(requestId, 18_000);
      this.broadcast({
        type: "request_snapshot",
        requestId,
        includeOoxmlForSelected: false,
        includeImages,
        maxSlides,
        slideIndices: options?.slideIndices,
        toolName: "inspect_slides_visually",
        timestamp: Date.now(),
      });
      const snapshot = await waitPromise;
      if (snapshot && snapshot.slides && snapshot.slides.length > 0) {
        return auditPresentationSnapshot(snapshot, "Office.js (Windows/Mac/Web)");
      }
    }

    // 2. Fallback: Windows Desktop COM (used only when no task pane is connected)
    return inspectWindowsPowerPointVisuals({
      slideIndices: options?.slideIndices,
      includeBase64: includeImages,
      maxSlides,
    });
  }

  getStatusSnapshot() {
    return {
      agentConnected: this.agentConnected,
      connectedTaskPanes: this.subscribers.size,
      ...this.clientStatus,
      activeStyle: this.currentStylePatch,
      pendingPromptCount: this.pendingPrompts.length,
      pendingQuestionCount: this.pendingQuestions.size,
      activeVersionCount: this.activeGallery?.versions.length ?? 0,
      currentSourceLength: this.currentSource.length,
    };
  }

  private broadcast(event: BridgeEvent): void {
    for (const listener of this.subscribers) {
      listener(event);
    }
  }

  async handleMcpRequest(raw: unknown): Promise<JsonRpcResponse | null> {
    if (!raw || typeof raw !== "object") {
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid JSON-RPC request" },
      };
    }

    if (!this.agentConnected) {
      this.agentConnected = true;
      this.broadcast({ type: "agent_connected", timestamp: Date.now() });
    }

    const req = raw as JsonRpcRequest;
    const id = req.id ?? null;
    const method = req.method ?? "";

    if (
      method.startsWith("notifications/") ||
      (req.id === undefined && method === "initialized")
    ) {
      return null;
    }

    switch (method) {
      case "initialize":
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: { tools: {} },
            serverInfo: { name: "openui-for-powerpoint", version: "0.6.0" },
          },
        };

      case "ping":
        return { jsonrpc: "2.0", id, result: {} };

      case "tools/list":
        return {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        };

      case "tools/call": {
        const params = req.params ?? {};
        const toolName = typeof params.name === "string" ? params.name : "";
        const args =
          params.arguments && typeof params.arguments === "object"
            ? (params.arguments as Record<string, unknown>)
            : {};
        return {
          jsonrpc: "2.0",
          id,
          result: await this.executeTool(toolName, args),
        };
      }

      default:
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        };
    }
  }

  private async executeTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{
    content: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mimeType: string }
    >;
    isError?: boolean;
  }> {
    switch (name) {
      case "get_openui_spec":
        return {
          content: [{ type: "text", text: getSystemPrompt() }],
        };

      case "list_assets":
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  categories: STYLE_CATEGORY_LABELS,
                  eras: Object.values(STYLE_ERAS),
                  vocabulary: ELEMENT_VOCABULARY,
                  stylePresets: STYLE_PRESETS.map((s) => ({
                    id: s.id,
                    name: s.name,
                    category: s.category,
                    eraId: s.eraId,
                    composition: s.composition,
                    tagline: s.tagline,
                  })),
                  palettes: COLOR_PALETTES.map((p) => ({
                    id: p.id,
                    name: p.name,
                    accent: p.accent,
                    canvasLight: p.canvasLight,
                    canvasDark: p.canvasDark,
                  })),
                  typographyPairings: Object.values(TYPOGRAPHY_PAIRINGS),
                  surfaceModes: ["editorial-rules", "soft-tonal", "swiss-grid"],
                  densities: ["compact", "balanced", "airy"],
                  explorePresets: {
                    five: [...EXPLORE_5_STYLE_IDS],
                    ten: EXPLORE_10_STYLE_IDS,
                  },
                  iconLibraries: {
                    total: 22887,
                    prefixes: ["chunk-filled", "lucide", "tabler", "ph", "simple-icons"],
                    stylePacks: {
                      bold: "chunk-filled (641 heavy solid silhouettes via hugohe3/ppt-master, CC BY 4.0)",
                      editorialAndSketch: "phosphor-duotone (1,526 layered two-tone icons)",
                      retroAndHardware: "tabler-filled (1,407 rounded solid icons)",
                      technicalAndMinimal: "lucide (2,293 crisp outline icons)",
                      brands: "simple-icons (3,751 brand marks)",
                    },
                    usage:
                      "Pass optional icon arg on Metric, Card, Callout, Button (e.g. 'rocket', 'chunk-filled:bolt', 'ph:shield-check-duotone', 'simple-icons:stripe'). Omitted icons auto-match semantically using the active style's icon family.",
                  },
                  builtinDecor: {
                    stickers: ["burst", "star", "daisy", "sparkle", "orbit"],
                    roughEmphasis: ["underline", "highlight", "circle", "box", "bracket", "strike-through"],
                    nativeShapes: ["star4", "star5", "star8", "star12", "star16", "seal", "lightning", "diamond", "hexagon", "octagon", "plus", "foldedCorner", "gear"],
                  },
                  externalDesignMcps: DESIGN_MCP_SERVERS,
                },
                null,
                2,
              ),
            },
          ],
        };

      case "set_style": {
        const patch: StylePatchPayload = {};
        if (typeof args.presetId === "string") patch.presetId = args.presetId;
        if (typeof args.paletteId === "string") patch.paletteId = args.paletteId;
        if (typeof args.typographyId === "string") {
          patch.typographyId = args.typographyId as TypographyId;
        }
        if (typeof args.surfaceMode === "string") {
          patch.surfaceMode = args.surfaceMode as SurfaceMode;
        }
        if (typeof args.density === "string") {
          patch.density = args.density as DensityMode;
        }
        if (typeof args.coverMode === "string") {
          patch.coverMode = args.coverMode as "hero-dark" | "all-dark" | "all-light";
        }
        if (typeof args.eraId === "string") patch.eraId = args.eraId as StyleEraId;
        if (typeof args.emphasisMark === "string") {
          patch.emphasisMark = args.emphasisMark as EmphasisMark;
        }
        if (typeof args.darkInvert === "boolean") patch.darkInvert = args.darkInvert;
        if (typeof args.illustration === "string") patch.illustration = args.illustration;
        if (typeof args.customCanvas === "string") patch.customCanvas = args.customCanvas;
        if (typeof args.customInk === "string") patch.customInk = args.customInk;
        if (typeof args.customAccent === "string") patch.customAccent = args.customAccent;
        if (typeof args.customTitleColor === "string") patch.customTitleColor = args.customTitleColor;
        if (typeof args.customCardColor === "string") patch.customCardColor = args.customCardColor;
        if (typeof args.customHeadingFont === "string") patch.customHeadingFont = args.customHeadingFont;
        if (typeof args.customBodyFont === "string") patch.customBodyFont = args.customBodyFont;
        if (typeof args.customMonoFont === "string") patch.customMonoFont = args.customMonoFont;
        if (typeof args.previewInPowerPoint === "boolean") {
          patch.previewInPowerPoint = args.previewInPowerPoint;
        }

        const { previewInPowerPoint, ...styleFields } = patch;
        this.currentStylePatch = styleFields.presetId
          ? styleFields
          : { ...this.currentStylePatch, ...styleFields };
        this.currentStyle = resolveStyleConfig(this.currentStylePatch);

        this.broadcast({
          type: "style",
          style: previewInPowerPoint
            ? { ...this.currentStylePatch, previewInPowerPoint: true }
            : this.currentStylePatch,
          toolName: "set_style",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  activeStyle: this.currentStylePatch,
                  palette: this.currentStyle.palette.name,
                  composition: this.currentStyle.composition,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "apply_design_md": {
        const markdown = typeof args.markdown === "string" ? args.markdown.trim() : "";
        if (!markdown) {
          return {
            isError: true,
            content: [{ type: "text", text: "Missing non-empty 'markdown' string." }],
          };
        }
        const nameHint = typeof args.name === "string" ? args.name : undefined;
        const imported = parseDesignMd(markdown, nameHint);
        registerCustomDesignPreset(imported.preset, imported.palette);
        this.currentStylePatch = { presetId: imported.preset.id };
        this.currentStyle = resolveStyleConfig(this.currentStylePatch);

        this.broadcast({
          type: "style",
          style: this.currentStylePatch,
          designMd: markdown,
          toolName: "apply_design_md",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  preset: imported.preset,
                  summary: imported.summary,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "read_presentation": {
        if (this.subscribers.size === 0) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "No PowerPoint task pane is currently connected to inspect.",
              },
            ],
          };
        }
        this.snapshotSeq += 1;
        const requestId = `ppt-snap-${Date.now()}-${this.snapshotSeq}`;
        const includeOoxmlForSelected = args.includeOoxmlForSelected !== false;
        const timeoutSeconds =
          typeof args.timeoutSeconds === "number" ? args.timeoutSeconds : 15;

        const snapPromise = this.waitForSnapshot(requestId, timeoutSeconds * 1000);
        const maxSlides =
          typeof args.maxSlides === "number" ? Math.max(1, Math.min(30, Math.round(args.maxSlides))) : undefined;
        const slideIndices = Array.isArray(args.slideIndices)
          ? args.slideIndices.map((n) => Number(n)).filter((n) => Number.isFinite(n))
          : undefined;
        this.broadcast({
          type: "request_snapshot",
          requestId,
          includeOoxmlForSelected,
          maxSlides,
          slideIndices,
          toolName: "read_presentation",
          timestamp: Date.now(),
        });

        const snapshot = await snapPromise;
        if (!snapshot) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "Timed out waiting for PowerPoint task pane presentation snapshot.",
              },
            ],
          };
        }

        const enriched = enrichPresentationSnapshot(snapshot);
        return {
          content: [{ type: "text", text: JSON.stringify(enriched, null, 2) }],
        };
      }

      case "edit_slide_shapes": {
        const slideIndex = typeof args.slideIndex === "number" ? args.slideIndex : 0;
        const ops = Array.isArray(args.ops) ? (args.ops as SlideEditOp[]) : [];
        if (ops.length === 0) {
          return {
            isError: true,
            content: [{ type: "text", text: "Provide non-empty 'ops' array." }],
          };
        }

        this.broadcast({
          type: "apply_edits",
          slideIndex,
          ops,
          toolName: "edit_slide_shapes",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  slideIndex,
                  opCount: ops.length,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "wait_for_prompt": {
        const timeoutSeconds =
          typeof args.timeoutSeconds === "number" ? args.timeoutSeconds : 25;
        const item = await this.waitForPrompt(timeoutSeconds * 1000);
        if (!item) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({ received: false, timedOut: true }, null, 2),
              },
            ],
          };
        }
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ received: true, ...item }, null, 2),
            },
          ],
        };
      }

      case "get_pending_prompts": {
        const prompts = this.dequeuePrompts();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ prompts }, null, 2),
            },
          ],
        };
      }

      case "reply_to_powerpoint": {
        const message = typeof args.message === "string" ? args.message.trim() : "";
        if (!message) {
          return {
            isError: true,
            content: [{ type: "text", text: "Missing non-empty 'message' string." }],
          };
        }
        const promptId = typeof args.promptId === "string" ? args.promptId : undefined;
        this.broadcast({
          type: "agent_reply",
          message,
          promptId,
          toolName: "reply_to_powerpoint",
          timestamp: Date.now(),
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { ok: true, deliveredTo: this.subscribers.size },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "ask_user_question": {
        const question = typeof args.question === "string" ? args.question.trim() : "";
        if (!question) {
          return {
            isError: true,
            content: [{ type: "text", text: "Missing non-empty 'question' string." }],
          };
        }
        this.questionSeq += 1;
        const questionId = `ppt-q-${Date.now()}-${this.questionSeq}`;
        const options = Array.isArray(args.options)
          ? args.options.map((o) => String(o)).filter(Boolean)
          : undefined;
        const allowCustom = args.allowCustom !== false;
        const stepLabel = typeof args.stepLabel === "string" ? args.stepLabel : undefined;
        const timeoutSeconds =
          typeof args.timeoutSeconds === "number" ? args.timeoutSeconds : 45;

        const waitPromise = this.waitForQuestionAnswer(questionId, timeoutSeconds * 1000);
        this.broadcast({
          type: "agent_question",
          questionId,
          question,
          options,
          allowCustom,
          stepLabel,
          toolName: "ask_user_question",
          timestamp: Date.now(),
        });

        const answer = await waitPromise;
        if (answer === null) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({ answered: false, timedOut: true, questionId }, null, 2),
              },
            ],
          };
        }
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ answered: true, questionId, answer }, null, 2),
            },
          ],
        };
      }

      case "render_deck": {
        const openui = typeof args.openui === "string" ? args.openui : "";
        if (!openui.trim()) {
          return {
            isError: true,
            content: [{ type: "text", text: "Missing non-empty 'openui' string." }],
          };
        }

        this.activeGallery = null;
        const parsed = parseDeck(openui);
        const layout = layoutDeck(parsed.root, this.currentStyle);
        const errors = (parsed.meta.errors ?? []).map((e) => e.message);
        const shapeCount = layout.slides.reduce((sum, s) => sum + s.shapes.length, 0);

        this.currentSource = openui;
        const stream = args.stream !== false;
        const chunkDelayMs =
          typeof args.chunkDelayMs === "number" && args.chunkDelayMs >= 5
            ? args.chunkDelayMs
            : 25;
        const targetMode =
          args.targetMode === "append" || args.targetMode === "selected"
            ? args.targetMode
            : "replace";

        this.broadcast({
          type: stream ? "stream" : "render",
          openui,
          chunkDelayMs,
          targetMode,
          toolName: "render_deck",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  mode: stream ? "stream" : "render",
                  targetMode,
                  slideCount: layout.slides.length,
                  shapeCount,
                  unresolved: parsed.meta.unresolved,
                  errors,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "render_versions": {
        const openui = typeof args.openui === "string" ? args.openui : undefined;
        const variantsRaw = Array.isArray(args.variants) ? args.variants : undefined;
        const variants: VersionSpecInput[] | undefined = variantsRaw
          ?.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"))
          .map((v) => ({
            styleId: String(v.styleId ?? "kinfolk-editorial"),
            label: typeof v.label === "string" ? v.label : undefined,
            openui: String(v.openui ?? ""),
          }))
          .filter((v) => v.openui.trim().length > 0);

        if ((!openui || !openui.trim()) && (!variants || variants.length === 0)) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "Provide either non-empty 'openui' or non-empty 'variants' array.",
              },
            ],
          };
        }

        const versionCount =
          typeof args.versionCount === "number" && Number.isFinite(args.versionCount)
            ? Math.max(1, Math.min(STYLE_PRESETS.length, Math.round(args.versionCount)))
            : 5;
        const styleIds = Array.isArray(args.styleIds)
          ? args.styleIds.map((s) => String(s)).filter(Boolean)
          : undefined;

        const gallery = buildVersionGallery({
          openui,
          versionCount,
          styleIds,
          variants,
        });
        this.activeGallery = gallery;

        const sseVariants: VersionSpecInput[] = gallery.versions.map((v) => ({
          styleId: v.styleId,
          label: v.styleName,
          openui: v.openui,
        }));

        this.broadcast({
          type: "render_versions",
          versions: sseVariants,
          toolName: "render_versions",
          timestamp: Date.now(),
        });

        const sections = buildSectionDescriptors(gallery);
        const totalShapes = gallery.combinedSlides.reduce((s, sl) => s + sl.shapes.length, 0);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  versionCount: gallery.versions.length,
                  totalSlides: gallery.combinedSlides.length,
                  totalShapes,
                  sections,
                  versions: gallery.versions.map((v) => ({
                    versionId: v.versionId,
                    styleId: v.styleId,
                    styleName: v.styleName,
                    startSlide1Based: v.startSlideIndex + 1,
                    slideCount: v.slideCount,
                  })),
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "approve_version": {
        if (!this.activeGallery) {
          return {
            isError: true,
            content: [{ type: "text", text: "No multi-version gallery is currently active." }],
          };
        }

        const versionId = typeof args.versionId === "string" ? args.versionId : undefined;
        const slideSelectionsRaw = Array.isArray(args.slideSelections)
          ? args.slideSelections
          : undefined;
        const slideSelections: SlideSelection[] | undefined = slideSelectionsRaw
          ?.filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
          .map((s) => ({
            slotIndex: Number(s.slotIndex ?? 0),
            versionId: String(s.versionId ?? ""),
          }))
          .filter((s) => s.versionId.length > 0);

        const approvedLayout = composeApprovedDeck(this.activeGallery, {
          versionId,
          slideSelections,
        });

        if (!slideSelections || slideSelections.length === 0) {
          const chosen =
            this.activeGallery.versions.find((v) => v.versionId === versionId) ??
            this.activeGallery.versions[0];
          if (chosen) {
            this.currentSource = chosen.openui;
            this.currentStylePatch = { presetId: chosen.styleId };
            this.currentStyle = resolveStyleConfig(this.currentStylePatch);
          }
        }

        this.activeGallery = null;
        this.broadcast({
          type: "approve_version",
          versionId,
          slideSelections,
          toolName: "approve_version",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  keptSlides: approvedLayout.slides.length,
                  mode: slideSelections?.length ? "mix-and-match" : "single-version",
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "patch_deck": {
        const patch = typeof args.patch === "string" ? args.patch : "";
        if (!patch.trim()) {
          return {
            isError: true,
            content: [{ type: "text", text: "Missing non-empty 'patch' string." }],
          };
        }

        const merged = this.currentSource.trim()
          ? mergeStatements(this.currentSource, patch)
          : patch;
        const parsed = parseDeck(merged);
        const layout = layoutDeck(parsed.root, this.currentStyle);
        const errors = (parsed.meta.errors ?? []).map((e) => e.message);
        const shapeCount = layout.slides.reduce((sum, s) => sum + s.shapes.length, 0);

        this.currentSource = merged;
        this.broadcast({
          type: "render",
          openui: merged,
          toolName: "patch_deck",
          timestamp: Date.now(),
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  slideCount: layout.slides.length,
                  shapeCount,
                  errors,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      case "clear_deck":
        this.currentSource = "";
        this.activeGallery = null;
        this.broadcast({
          type: "clear",
          toolName: "clear_deck",
          timestamp: Date.now(),
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  cleared: true,
                  connectedTaskPanes: this.subscribers.size,
                },
                null,
                2,
              ),
            },
          ],
        };

      case "get_deck_status":
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(this.getStatusSnapshot(), null, 2),
            },
          ],
        };

      case "inspect_slides_visually": {
        const slideIndices = Array.isArray(args.slideIndices)
          ? args.slideIndices.map((n) => Number(n)).filter((n) => Number.isFinite(n))
          : undefined;
        const includeImages = args.includeImages !== false;
        const qa = await this.inspectVisuals({
          slideIndices,
          includeImages,
        });
        const content: Array<
          | { type: "text"; text: string }
          | { type: "image"; data: string; mimeType: string }
        > = [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: qa.ok,
                source: qa.source,
                slideCount: qa.slideCount,
                totalIssues: qa.totalIssues,
                summary: qa.summary,
                reason: qa.reason,
                slides: qa.slides.map((s) => ({
                  slideIndex: s.slideIndex,
                  pngPath: s.pngPath,
                  width: s.width,
                  height: s.height,
                  issues: s.issues,
                })),
              },
              null,
              2,
            ),
          },
        ];
        if (includeImages) {
          for (const sl of qa.slides.slice(0, 5)) {
            if (sl.pngBase64) {
              content.push({
                type: "image",
                data: sl.pngBase64,
                mimeType: "image/png",
              });
            }
          }
        }
        return { content };
      }

      default:
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
    }
  }
}
