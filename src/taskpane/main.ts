import "./styles.css";
import type {
  ApiFormat,
  EngineDetectionResult,
  EngineModelsResult,
  GrillTurnMessage,
  LocalEngineId,
  ReasoningEffort,
} from "../bridge/cliRunner.ts";
import type { BridgeEvent, StylePatchPayload } from "../bridge/mcpHandler.ts";
import { buildVersionGallery, composeApprovedDeck, type VersionGalleryPlan } from "../layout/versionGallery.ts";
import { attachAnatomyOverlay } from "../renderer/anatomyOverlay.ts";
import { StreamingDeckRenderer } from "../renderer/deckRenderer.ts";
import { extractDirectPowerPointEdits } from "../renderer/editCapture.ts";
import {
  MockPowerPointDriver,
  OfficePowerPointDriver,
  type PowerPointDriver,
  type PresentationSnapshot,
} from "../renderer/powerpointAdapter.ts";
import { parseDesignMd } from "../themes/designMdParser.ts";
import {
  COLOR_PALETTES,
  STYLE_ERAS,
  STYLE_PRESETS,
  TYPOGRAPHY_PAIRINGS,
  registerCustomDesignPreset,
  registerCustomPalette,
  resolveStyleConfig,
  type DensityMode,
  type EmphasisMark,
  type StyleCategory,
  type StyleEraId,
  type SurfaceMode,
  type TypographyId,
} from "../themes/designSystems.ts";
import {
  PREVIEW_ELEMENTS,
  PREVIEW_SLIDE_LABELS,
  STYLE_PREVIEW_DECK,
  buildPreviewSlides,
  buildStylePromptSentence,
  type PreviewElementId,
} from "../themes/styleSpec.ts";
import { preloadDefaultIcons } from "../library/iconResolver.ts";
import { renderIconSvg, searchIcons, type IconLibraryId } from "./iconCatalog.ts";
import { renderMascotSvg } from "./mascot.ts";
import { renderSlideSvg } from "./svgPreview.ts";

type WindowId = "setup" | "preview" | "generate";

const STORAGE_ENGINE_KEY = "openui_ppt_engine";
const STORAGE_CUSTOM_CMD_KEY = "openui_ppt_custom_cmd";
const STORAGE_MODEL_PREFIX = "openui_ppt_model_";
const STORAGE_EFFORT_KEY = "openui_ppt_effort";
const STORAGE_API_URL_KEY = "openui_ppt_api_base_url";
const STORAGE_API_KEY_KEY = "openui_ppt_api_key";
const STORAGE_API_FORMAT_KEY = "openui_ppt_api_format";
const STORAGE_API_MODEL_KEY = "openui_ppt_api_model";

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

// Masthead & Nav
const mastheadMascot = getEl<HTMLButtonElement>("masthead-mascot");
const streamMascot = getEl<HTMLSpanElement>("stream-mascot");
const statusDot = getEl<HTMLSpanElement>("status-dot");
const connectionText = getEl<HTMLSpanElement>("connection-text");
const statusLine = getEl<HTMLSpanElement>("status-line");

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".top-tab[data-window]"));
const winSetup = getEl<HTMLElement>("win-setup");
const winPreview = getEl<HTMLElement>("win-preview");
const winGenerate = getEl<HTMLElement>("win-generate");

// Setup Window
const mcpPortInput = getEl<HTMLInputElement>("mcp-port-input");
const mcpPortApply = getEl<HTMLButtonElement>("mcp-port-apply");
const mcpPortStatus = getEl<HTMLParagraphElement>("mcp-port-status");
const portBadge = getEl<HTMLSpanElement>("port-badge");
const engineSelect = getEl<HTMLSelectElement>("engine-select");
const refreshEnginesBtn = getEl<HTMLButtonElement>("refresh-engines-btn");
const detectedEnginesNote = getEl<HTMLParagraphElement>("detected-engines-note");

const panelCli = getEl<HTMLDivElement>("panel-cli");
const modelInput = getEl<HTMLInputElement>("model-input");
const modelDropdownBtn = getEl<HTMLButtonElement>("model-dropdown-btn");
const modelRefreshBtn = getEl<HTMLButtonElement>("model-refresh-btn");
const modelDropdown = getEl<HTMLDivElement>("model-dropdown");
const effortSelect = getEl<HTMLSelectElement>("effort-select");

const panelApi = getEl<HTMLDivElement>("panel-api");
const apiProviderPills = getEl<HTMLDivElement>("api-provider-pills");
const apiBaseUrlInput = getEl<HTMLInputElement>("api-base-url");
const apiFormatSelect = getEl<HTMLSelectElement>("api-format-select");
const apiKeyInput = getEl<HTMLInputElement>("api-key-input");
const apiModelInput = getEl<HTMLInputElement>("api-model-input");
const apiFetchModelsBtn = getEl<HTMLButtonElement>("api-fetch-models-btn");
const apiModelsStatus = getEl<HTMLParagraphElement>("api-models-status");

const panelCustom = getEl<HTMLDivElement>("panel-custom");
const customStarterChips = getEl<HTMLDivElement>("custom-starter-chips");
const customCliInput = getEl<HTMLInputElement>("custom-cli-input");
const customTestBtn = getEl<HTMLButtonElement>("custom-test-btn");
const customTestStatus = getEl<HTMLParagraphElement>("custom-test-status");

const panelMcp = getEl<HTMLDivElement>("panel-mcp");
const mcpUrlEl = getEl<HTMLElement>("mcp-url");
const mcpCopyUrl = getEl<HTMLButtonElement>("mcp-copy-url");
const mcpCopyJson = getEl<HTMLButtonElement>("mcp-copy-json");
const mcpStdioSnippet = getEl<HTMLPreElement>("mcp-stdio-snippet");
const mcpSkillPathEl = getEl<HTMLDivElement>("mcp-skill-path");
const mcpCopySkillStart = getEl<HTMLButtonElement>("mcp-copy-skill-start");
const mcpCopyNudge = getEl<HTMLButtonElement>("mcp-copy-nudge");
const mcpCopyStatus = getEl<HTMLParagraphElement>("mcp-copy-status");
const goPreviewBtn = getEl<HTMLButtonElement>("go-preview-btn");

// Preview Window
const styleCatTabs = getEl<HTMLDivElement>("style-cat-tabs");
const styleThumbGrid = getEl<HTMLDivElement>("style-thumb-grid");
const previewAllBtn = getEl<HTMLButtonElement>("preview-all-btn");
const sectionHopper = getEl<HTMLDivElement>("section-hopper");
const hopPrevBtn = getEl<HTMLButtonElement>("hop-prev-btn");
const hopNextBtn = getEl<HTMLButtonElement>("hop-next-btn");
const hopLabel = getEl<HTMLSpanElement>("hop-label");
const hopPills = getEl<HTMLDivElement>("hop-pills");

const previewStyleName = getEl<HTMLSpanElement>("preview-style-name");
const previewPrevBtn = getEl<HTMLButtonElement>("preview-prev-btn");
const previewNextBtn = getEl<HTMLButtonElement>("preview-next-btn");
const previewSlideLabel = getEl<HTMLSpanElement>("preview-slide-label");
const labelElementsToggle = getEl<HTMLInputElement>("label-elements-toggle");
const previewUndoBtn = getEl<HTMLButtonElement>("preview-undo-btn");
const previewResetAllBtn = getEl<HTMLButtonElement>("preview-reset-all-btn");
const stylePreviewSvg = getEl<HTMLDivElement>("style-preview-svg");

const elementPickerRow = getEl<HTMLDivElement>("element-picker-row");
const selectedElementName = getEl<HTMLElement>("selected-element-name");
const selectedElementDesc = getEl<HTMLSpanElement>("selected-element-desc");
const elementPresetPrev = getEl<HTMLButtonElement>("element-preset-prev");
const elementPresetVal = getEl<HTMLSpanElement>("element-preset-val");
const elementPresetNext = getEl<HTMLButtonElement>("element-preset-next");
const elementColorInput = getEl<HTMLInputElement>("element-color-input");
const elementColorReset = getEl<HTMLButtonElement>("element-color-reset");

const palettePrevBtn = getEl<HTMLButtonElement>("palette-prev-btn");
const paletteNextBtn = getEl<HTMLButtonElement>("palette-next-btn");
const paletteSwatches = getEl<HTMLDivElement>("palette-swatches");
const paletteNameEl = getEl<HTMLSpanElement>("palette-name");
const paletteCountLabel = getEl<HTMLSpanElement>("palette-count-label");

const fontPrevBtn = getEl<HTMLButtonElement>("font-prev-btn");
const fontNextBtn = getEl<HTMLButtonElement>("font-next-btn");
const fontNameEl = getEl<HTMLSpanElement>("font-name");
const fontCountLabel = getEl<HTMLSpanElement>("font-count-label");

const customPalName = getEl<HTMLInputElement>("custom-pal-name");
const customPalCanvas = getEl<HTMLInputElement>("custom-pal-canvas");
const customPalSurface = getEl<HTMLInputElement>("custom-pal-surface");
const customPalInk = getEl<HTMLInputElement>("custom-pal-ink");
const customPalAccent = getEl<HTMLInputElement>("custom-pal-accent");
const customPalApplyBtn = getEl<HTMLButtonElement>("custom-pal-apply-btn");

const customFontHeading = getEl<HTMLInputElement>("custom-font-heading");
const customFontBody = getEl<HTMLInputElement>("custom-font-body");
const customFontMono = getEl<HTMLInputElement>("custom-font-mono");
const customFontApplyBtn = getEl<HTMLButtonElement>("custom-font-apply-btn");
const customFontResetBtn = getEl<HTMLButtonElement>("custom-font-reset-btn");

const scanPptEditsBtn = getEl<HTMLButtonElement>("scan-ppt-edits-btn");
const userPrefsChips = getEl<HTMLDivElement>("user-prefs-chips");
const userPrefsNote = getEl<HTMLParagraphElement>("user-prefs-note");
const pptEditsPill = getEl<HTMLDivElement>("ppt-edits-pill");
const pptEditsText = getEl<HTMLSpanElement>("ppt-edits-text");
const pptEditsIgnore = getEl<HTMLButtonElement>("ppt-edits-ignore");

const syncStyleToggle = getEl<HTMLInputElement>("sync-style-toggle");
const syncedStylePreview = getEl<HTMLParagraphElement>("synced-style-preview");
const goGenerateBtn = getEl<HTMLButtonElement>("go-generate-btn");

// Generate Window
const genStyleStrip = getEl<HTMLDivElement>("gen-style-strip");
const genStyleText = getEl<HTMLSpanElement>("gen-style-text");
const genStyleEditBtn = getEl<HTMLButtonElement>("gen-style-edit-btn");
const agentPromptInput = getEl<HTMLTextAreaElement>("agent-prompt");
const slideCountPills = getEl<HTMLDivElement>("slide-count-pills");
const lockedBriefPill = getEl<HTMLDivElement>("locked-brief-pill");
const lockedBriefText = getEl<HTMLSpanElement>("locked-brief-text");
const lockedBriefClear = getEl<HTMLButtonElement>("locked-brief-clear");
const generateBtn = getEl<HTMLButtonElement>("generate-btn");

const clarifyCard = getEl<HTMLDivElement>("clarify-card");
const clarifyStepLabel = getEl<HTMLSpanElement>("clarify-step-label");
const clarifyBackBtn = getEl<HTMLButtonElement>("clarify-back-btn");
const clarifyQuestion = getEl<HTMLParagraphElement>("clarify-question");
const clarifyOptions = getEl<HTMLDivElement>("clarify-options");
const clarifyCustomRow = getEl<HTMLDivElement>("clarify-custom-row");
const clarifyCustomInput = getEl<HTMLInputElement>("clarify-custom-input");
const clarifyCustomSend = getEl<HTMLButtonElement>("clarify-custom-send");
const clarifySkipBtn = getEl<HTMLButtonElement>("clarify-skip-btn");
const clarifyReview = getEl<HTMLDivElement>("clarify-review");
const clarifyReviewList = getEl<HTMLDivElement>("clarify-review-list");
const clarifyConfirmBtn = getEl<HTMLButtonElement>("clarify-confirm-btn");

const progressPanel = getEl<HTMLDivElement>("progress-panel");
const progressLabel = getEl<HTMLSpanElement>("progress-label");
const progressElapsed = getEl<HTMLSpanElement>("progress-elapsed");
const progressCancelBtn = getEl<HTMLButtonElement>("progress-cancel-btn");
const phaseSteps = Array.from(document.querySelectorAll<HTMLSpanElement>("#phase-steps .phase-step"));
const thesisCard = getEl<HTMLDivElement>("thesis-card");
const thesisText = getEl<HTMLParagraphElement>("thesis-text");
const planChecklistEl = getEl<HTMLDivElement>("plan-checklist");
const thoughtStreamEl = getEl<HTMLPreElement>("thought-stream");
const qaStatusLine = getEl<HTMLDivElement>("qa-status-line");
const errorBox = getEl<HTMLDivElement>("error-box");

const previewSection = getEl<HTMLDivElement>("preview-section");
const previewCount = getEl<HTMLSpanElement>("preview-count");
const previewStrip = getEl<HTMLDivElement>("preview-strip");

// Feedback Section
const feedbackSection = getEl<HTMLElement>("feedback-section");
const feedbackPrompt = getEl<HTMLTextAreaElement>("feedback-prompt");
const fbStyleSelect = getEl<HTMLSelectElement>("fb-style-select");
const fbPalettePrev = getEl<HTMLButtonElement>("fb-palette-prev");
const fbPaletteName = getEl<HTMLSpanElement>("fb-palette-name");
const fbPaletteNext = getEl<HTMLButtonElement>("fb-palette-next");
const fbFontPrev = getEl<HTMLButtonElement>("fb-font-prev");
const fbFontName = getEl<HTMLSpanElement>("fb-font-name");
const fbFontNext = getEl<HTMLButtonElement>("fb-font-next");
const fbElementSelect = getEl<HTMLSelectElement>("fb-element-select");
const fbElementColor = getEl<HTMLInputElement>("fb-element-color");
const fbElementApplyBtn = getEl<HTMLButtonElement>("fb-element-apply-btn");
const feedbackSendBtn = getEl<HTMLButtonElement>("feedback-send-btn");

// Advanced Drawer
const brandSearchInput = getEl<HTMLInputElement>("brand-search");
const brandPillsEl = getEl<HTMLDivElement>("brand-pills");
const designMdInput = getEl<HTMLTextAreaElement>("design-md-input");
const designMdApplyBtn = getEl<HTMLButtonElement>("design-md-apply");
const copySkillBtn = getEl<HTMLButtonElement>("copy-skill-btn");
const deckClearBtn = getEl<HTMLButtonElement>("deck-clear-btn");
const designMdStatus = getEl<HTMLParagraphElement>("design-md-status");
const rawSource = getEl<HTMLTextAreaElement>("raw-source");
const rawRenderBtn = getEl<HTMLButtonElement>("raw-render");
const iconSearchInput = getEl<HTMLInputElement>("icon-search");
const iconLibrarySelect = getEl<HTMLSelectElement>("icon-library");
const iconGrid = getEl<HTMLDivElement>("icon-grid");
const iconStatus = getEl<HTMLSpanElement>("icon-status");

// State
let activeMcpPort = 3444;
let skillPathText = "skills/openui-powerpoint/SKILL.md";
let bridgeAvailable = false;
let isOfficeHost = false;
let driver: PowerPointDriver = new MockPowerPointDriver();
let renderer = new StreamingDeckRenderer({
  driver,
  style: resolveStyleConfig({ presetId: "burn-the-chat" }),
});

let selectedEngine: LocalEngineId =
  (localStorage.getItem(STORAGE_ENGINE_KEY) as LocalEngineId | null) || "auto";
let selectedEffort: ReasoningEffort =
  (localStorage.getItem(STORAGE_EFFORT_KEY) as ReasoningEffort | null) || "default";
let selectedApiFormat: ApiFormat =
  (localStorage.getItem(STORAGE_API_FORMAT_KEY) as ApiFormat | null) || "chat_completions";
let cachedEngineModels: string[] = [];

let activeStyleCategory: "all" | StyleCategory = "all";
let previewedStyleId = "burn-the-chat";
let styleOverrides: StylePatchPayload = {};
let previewSlideIdx = 0;
let showElementLabels = true;
let selectedElement: PreviewElementId = "title";
let syncStyleToPrompt = true;
let requestedSlideCount: number | "auto" = "auto";
let hoppedStyles: Array<{
  id: string;
  name: string;
  startSlide: number;
  count: number;
  overrides: StylePatchPayload;
}> = [];
let activeHopIdx = 0;
let previewAllRunning = false;
let previewAllAbort = false;

interface PreviewUndoEntry {
  presetId: string;
  overrides: StylePatchPayload;
  hopIdx: number;
  coalesceKey?: string;
  at: number;
}
const previewUndoStack: PreviewUndoEntry[] = [];
const dirtySlideIndices = new Set<number>();
let previewSyncTimer: ReturnType<typeof setTimeout> | null = null;
let previewSyncInFlight = false;
let previewSyncQueuedMode: "active-slide" | "all-4" | null = null;

interface ClarifyQaItem {
  stepLabel: string;
  question: string;
  options: string[];
  answer?: string;
}
let clarifyHistory: GrillTurnMessage[] = [];
let clarifyQaItems: ClarifyQaItem[] = [];
let clarifyActiveIdx = 0;
let clarifyBasePrompt = "";
let clarifyPendingSummary = "";
let clarifyPendingBrief: Record<string, string> | undefined;
let lockedBrief: Record<string, string> | undefined;
let lockedBriefPrompt = "";
let ignoreDetectedPptEdits = false;
const CUSTOM_PALETTES_KEY = "openui.customPalettes.v1";
const CUSTOM_FONTS_KEY = "openui.customFonts.v1";

function loadSavedCustomBrandAssets(): void {
  try {
    const rawPals = localStorage.getItem(CUSTOM_PALETTES_KEY);
    if (rawPals) {
      const list = JSON.parse(rawPals) as Array<{
        id?: string;
        name: string;
        canvasLight: string;
        surface: string;
        ink: string;
        accent: string;
      }>;
      for (const p of list) {
        if (p && p.name && p.canvasLight && p.ink && p.accent) {
          registerCustomPalette(p);
        }
      }
    }
  } catch {
    // Ignore storage issues
  }
  try {
    const rawFonts = localStorage.getItem(CUSTOM_FONTS_KEY);
    if (rawFonts) {
      const f = JSON.parse(rawFonts) as { heading?: string; body?: string; mono?: string };
      if (f.heading) customFontHeading.value = f.heading;
      if (f.body) customFontBody.value = f.body;
      if (f.mono) customFontMono.value = f.mono;
    }
  } catch {
    // Ignore storage issues
  }
}
let lockedBriefSummary = "";
let lastGeneratedSource = "";
let fbPaletteIdx = 0;
let fbFontIdx = 0;
let fbStyleOverrides: StylePatchPayload = {};

let brandCatalog: Array<{ slug: string; name: string; category: string }> = [];
let mascotResetTimer: ReturnType<typeof setTimeout> | null = null;
let lastAutoQaPromptId = "";
let lastRenderedPromptId = "";
let lastRenderedTargetMode: "replace" | "append" | "selected" = "replace";
let pendingMcpQuestionId: string | null = null;
let lastVersionGallery: VersionGalleryPlan | null = null;

const TYP_IDS = Object.keys(TYPOGRAPHY_PAIRINGS) as TypographyId[];
const ERA_IDS = Object.keys(STYLE_ERAS) as StyleEraId[];
const EMPHASIS_OPTS: EmphasisMark[] = ["none", "underline", "highlight", "circle", "box", "bracket"];
const SURFACE_OPTS: SurfaceMode[] = ["editorial-rules", "soft-tonal", "swiss-grid"];
const DENSITY_OPTS: DensityMode[] = ["compact", "balanced", "airy"];

function setStatus(msg: string): void {
  statusLine.textContent = msg;
}

function setMascotMood(mood: "idle" | "working" | "happy"): void {
  if (mascotResetTimer) {
    clearTimeout(mascotResetTimer);
    mascotResetTimer = null;
  }
  mastheadMascot.dataset.mood = mood;
  streamMascot.dataset.mood = mood === "idle" ? "working" : mood;
  if (mood === "happy") {
    mascotResetTimer = setTimeout(() => {
      mastheadMascot.dataset.mood = "idle";
      mascotResetTimer = null;
    }, 1200);
  }
}

function switchWindow(win: WindowId): void {
  winSetup.hidden = win !== "setup";
  winPreview.hidden = win !== "preview";
  winGenerate.hidden = win !== "generate";
  for (const btn of tabButtons) {
    const active = btn.dataset.window === win;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  if (win === "preview") {
    updateStyleThumbSelection();
    refreshPreviewAll();
  } else if (win === "generate") {
    refreshSyncedStyleStrip();
    void scanPowerPointUserPreferences();
  }
}

function effectiveStylePatch(presetId = previewedStyleId): StylePatchPayload {
  return { presetId, ...styleOverrides };
}

function currentStyleConfig() {
  return resolveStyleConfig(effectiveStylePatch(previewedStyleId));
}

function copyText(text: string, label: string): void {
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).then(() => {
      mcpCopyStatus.textContent = `Copied ${label}.`;
      setStatus(`Copied ${label}.`);
    });
  } else {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    mcpCopyStatus.textContent = `Copied ${label}.`;
    setStatus(`Copied ${label}.`);
  }
}

function updateMcpSnippets(): void {
  const endpoint = `http://127.0.0.1:${activeMcpPort}/mcp`;
  portBadge.textContent = `127.0.0.1:${activeMcpPort}`;
  mcpUrlEl.textContent = endpoint;
  mcpSkillPathEl.textContent = `Skill path: ${skillPathText}`;
  mcpStdioSnippet.textContent = JSON.stringify(
    {
      mcpServers: {
        "openui-powerpoint": {
          url: endpoint,
        },
      },
    },
    null,
    2,
  );
}

function syncEnginePanels(): void {
  const isApi = selectedEngine === "api";
  const isCustom = selectedEngine === "custom" || selectedEngine === "acp";
  const isMcp = selectedEngine === "mcp";
  panelCli.hidden = isApi || isCustom || isMcp;
  panelApi.hidden = !isApi;
  panelCustom.hidden = !isCustom;
  panelMcp.hidden = !isMcp;
}

function renderModelDropdown(filter = ""): void {
  const q = filter.trim().toLowerCase();
  const list = q
    ? cachedEngineModels.filter((m) => m.toLowerCase().includes(q))
    : cachedEngineModels;
  modelDropdown.innerHTML = "";
  const defaultBtn = document.createElement("button");
  defaultBtn.type = "button";
  defaultBtn.className = `model-option-btn${!modelInput.value.trim() ? " selected" : ""}`;
  defaultBtn.textContent = "Default (use CLI setting)";
  defaultBtn.addEventListener("click", () => {
    modelInput.value = "";
    localStorage.removeItem(`${STORAGE_MODEL_PREFIX}${selectedEngine}`);
    modelDropdown.hidden = true;
  });
  modelDropdown.appendChild(defaultBtn);

  for (const m of list.slice(0, 150)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `model-option-btn${modelInput.value.trim() === m ? " selected" : ""}`;
    btn.textContent = m;
    btn.title = m;
    btn.addEventListener("click", () => {
      modelInput.value = m;
      localStorage.setItem(`${STORAGE_MODEL_PREFIX}${selectedEngine}`, m);
      modelDropdown.hidden = true;
    });
    modelDropdown.appendChild(btn);
  }
}

async function fetchEnginesAndModels(refresh = false): Promise<void> {
  if (!bridgeAvailable) return;
  try {
    const resp = await fetch(`/api/engines${refresh ? "?refresh=1" : ""}`);
    if (!resp.ok) return;
    const data = (await resp.json()) as EngineDetectionResult;
    const prevVal = engineSelect.value;
    engineSelect.innerHTML = "";

    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = `Auto-detect (${data.defaultEngine})`;
    engineSelect.appendChild(autoOpt);

    const installed: string[] = [];
    for (const eng of data.engines) {
      if (eng.kind !== "cli" && eng.kind !== "local-http") continue;
      if (eng.available) {
        const opt = document.createElement("option");
        opt.value = eng.id;
        opt.textContent = `${eng.name}`;
        engineSelect.appendChild(opt);
        installed.push(eng.name);
      }
    }

    const extras: Array<[string, string]> = [
      ["api", "API Key (OpenAI, Anthropic, OpenRouter, DeepSeek...)"],
      ["custom", "Custom CLI Command"],
      ["mcp", "External Agent (MCP Server)"],
    ];
    for (const [val, label] of extras) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      engineSelect.appendChild(opt);
    }

    const allowed = Array.from(engineSelect.options).map((o) => o.value);
    engineSelect.value = allowed.includes(selectedEngine)
      ? selectedEngine
      : allowed.includes(prevVal)
        ? prevVal
        : "auto";
    selectedEngine = engineSelect.value as LocalEngineId;
    detectedEnginesNote.textContent =
      installed.length > 0
        ? `Detected on this computer: ${installed.join(", ")}.`
        : "No local AI CLIs detected — pick API Key, Custom CLI, or External Agent (MCP).";
    syncEnginePanels();
    await loadModelsForCurrentEngine(refresh);
  } catch {
    detectedEnginesNote.textContent = "Could not scan local AI tools right now.";
  }
}

async function loadModelsForCurrentEngine(refresh = false): Promise<void> {
  if (!bridgeAvailable || selectedEngine === "api" || selectedEngine === "mcp" || selectedEngine === "custom") {
    return;
  }
  const saved = localStorage.getItem(`${STORAGE_MODEL_PREFIX}${selectedEngine}`) ?? "";
  modelInput.value = saved;
  try {
    const resp = await fetch(
      `/api/models?engine=${encodeURIComponent(selectedEngine)}${refresh ? "&refresh=1" : ""}`,
    );
    if (!resp.ok) return;
    const data = (await resp.json()) as EngineModelsResult;
    cachedEngineModels = Array.isArray(data.models) ? data.models : [];
    modelInput.placeholder = data.defaultModel
      ? `Default: ${data.defaultModel}`
      : "CLI default (click ▾ to choose)";
    renderModelDropdown();
  } catch {
    cachedEngineModels = [];
  }
}

// === WINDOW 2: PREVIEW LOGIC ===
function renderStyleThumbGrid(): void {
  const presets =
    activeStyleCategory === "all"
      ? STYLE_PRESETS
      : STYLE_PRESETS.filter((p) => p.category === activeStyleCategory);
  styleThumbGrid.innerHTML = "";
  for (const preset of presets) {
    const cfg = resolveStyleConfig({ presetId: preset.id });
    const slides = buildPreviewSlides(cfg);
    const slide0 = slides[0];
    if (!slide0) continue;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `style-tile${preset.id === previewedStyleId ? " active" : ""}`;
    btn.dataset.presetId = preset.id;
    btn.title = `${preset.name} — click to preview 4 sample slides in PowerPoint`;

    const svgWrap = document.createElement("span");
    svgWrap.className = "style-tile-svg";
    svgWrap.innerHTML = renderSlideSvg(slide0, { style: cfg, showAnatomy: false });

    const meta = document.createElement("span");
    meta.className = "style-tile-meta";
    const nameEl = document.createElement("span");
    nameEl.className = "style-tile-name";
    nameEl.textContent = preset.name.replace(/\s*\(.*?\)\s*/g, "");
    const dot = document.createElement("span");
    dot.className = "style-tile-dot";
    dot.style.background = cfg.palette.accent;
    meta.appendChild(nameEl);
    meta.appendChild(dot);

    btn.appendChild(svgWrap);
    btn.appendChild(meta);
    btn.addEventListener("click", () => {
      pushUndoSnapshot();
      previewedStyleId = preset.id;
      styleOverrides = {};
      hoppedStyles = [];
      dirtySlideIndices.clear();
      sectionHopper.hidden = true;
      previewSlideIdx = 0;
      refreshPreviewAll();
      schedulePreviewPowerPointSync("all-4");
    });
    styleThumbGrid.appendChild(btn);
  }
}

function updateStyleThumbSelection(): void {
  const tiles = styleThumbGrid.querySelectorAll<HTMLButtonElement>(".style-tile");
  if (tiles.length === 0) {
    renderStyleThumbGrid();
    return;
  }
  for (const tile of tiles) {
    tile.classList.toggle("active", tile.dataset.presetId === previewedStyleId);
  }
}

function hasAnyStyleOverrides(o: StylePatchPayload = styleOverrides): boolean {
  return Object.values(o).some((v) => v !== undefined && v !== "");
}

function persistActiveSectionOverrides(): void {
  if (hoppedStyles.length > 0 && hoppedStyles[activeHopIdx]) {
    hoppedStyles[activeHopIdx].overrides = { ...styleOverrides };
  }
}

function pushUndoSnapshot(coalesceKey?: string): void {
  const now = Date.now();
  const top = previewUndoStack[previewUndoStack.length - 1];
  if (coalesceKey && top && top.coalesceKey === coalesceKey && now - top.at < 800) {
    top.at = now;
    return;
  }
  previewUndoStack.push({
    presetId: previewedStyleId,
    overrides: { ...styleOverrides },
    hopIdx: activeHopIdx,
    coalesceKey,
    at: now,
  });
  if (previewUndoStack.length > 40) previewUndoStack.shift();
}

function updatePreviewUndoButtons(): void {
  previewUndoBtn.disabled = previewUndoStack.length === 0;
  previewResetAllBtn.disabled = !hasAnyStyleOverrides(styleOverrides);
}

function getElementPresetList(el: PreviewElementId): { values: string[]; currentIdx: number; color: string } {
  const cfg = currentStyleConfig();
  const isDark = cfg.coverMode === "all-dark";
  if (el === "title") {
    return {
      values: TYP_IDS.map((id) => TYPOGRAPHY_PAIRINGS[id].headingFont),
      currentIdx: Math.max(0, TYP_IDS.indexOf(cfg.typography.id)),
      color: cfg.customTitleColor || (isDark ? cfg.palette.inkOnDark : cfg.palette.ink),
    };
  }
  if (el === "subtitle") {
    return {
      values: TYP_IDS.map((id) => TYPOGRAPHY_PAIRINGS[id].bodyFont),
      currentIdx: Math.max(0, TYP_IDS.indexOf(cfg.typography.id)),
      color: isDark ? cfg.palette.inkOnDark : cfg.palette.ink,
    };
  }
  if (el === "accent") {
    return {
      values: EMPHASIS_OPTS.map((m) => (m === "none" ? "No Title Mark" : `Mark: ${m}`)),
      currentIdx: Math.max(0, EMPHASIS_OPTS.indexOf(cfg.emphasisMark ?? "none")),
      color: cfg.palette.accent,
    };
  }
  if (el === "surface") {
    return {
      values: ERA_IDS.map((id) => STYLE_ERAS[id].name),
      currentIdx: Math.max(0, ERA_IDS.indexOf(cfg.eraId ?? "editorial")),
      color: cfg.customCardColor || (isDark ? cfg.palette.surfaceDark : cfg.palette.surface),
    };
  }
  if (el === "chart") {
    return {
      values: SURFACE_OPTS.map((m) =>
        m === "editorial-rules" ? "Hairline Rules" : m === "soft-tonal" ? "Soft Tonal" : "Bordered Grid",
      ),
      currentIdx: Math.max(0, SURFACE_OPTS.indexOf(cfg.surfaceMode)),
      color: cfg.palette.accent,
    };
  }
  return {
    values: DENSITY_OPTS.map((d) =>
      d === "compact" ? "Compact Margins" : d === "airy" ? "Airy Margins" : "Balanced Margins",
    ),
    currentIdx: Math.max(0, DENSITY_OPTS.indexOf(cfg.density)),
    color: isDark ? cfg.palette.canvasDark : cfg.palette.canvasLight,
  };
}

function renderElementTuner(): void {
  elementPickerRow.innerHTML = "";
  for (const el of PREVIEW_ELEMENTS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mini-pill${el.id === selectedElement ? " active" : ""}`;
    btn.textContent = el.label;
    btn.addEventListener("click", () => {
      selectedElement = el.id;
      renderElementTuner();
      renderBigPreviewSvg();
      void syncSelectedElementHighlightToPowerPoint();
    });
    elementPickerRow.appendChild(btn);
  }
  const meta = PREVIEW_ELEMENTS.find((e) => e.id === selectedElement) ?? PREVIEW_ELEMENTS[0];
  const info = getElementPresetList(selectedElement);
  selectedElementName.textContent = meta.label;
  selectedElementDesc.textContent = meta.description;
  elementPresetVal.textContent = info.values[info.currentIdx] ?? "Default";
  if (/^#[0-9a-fA-F]{6}$/.test(info.color)) {
    elementColorInput.value = info.color;
  }
}

function cycleSelectedElement(delta: number): void {
  pushUndoSnapshot();
  const cfg = currentStyleConfig();
  if (selectedElement === "title" || selectedElement === "subtitle") {
    const idx = Math.max(0, TYP_IDS.indexOf(cfg.typography.id));
    styleOverrides = { ...styleOverrides, typographyId: TYP_IDS[(idx + delta + TYP_IDS.length) % TYP_IDS.length] };
  } else if (selectedElement === "accent") {
    const idx = Math.max(0, EMPHASIS_OPTS.indexOf(cfg.emphasisMark ?? "none"));
    styleOverrides = { ...styleOverrides, emphasisMark: EMPHASIS_OPTS[(idx + delta + EMPHASIS_OPTS.length) % EMPHASIS_OPTS.length] };
  } else if (selectedElement === "surface") {
    const idx = Math.max(0, ERA_IDS.indexOf(cfg.eraId ?? "editorial"));
    styleOverrides = { ...styleOverrides, eraId: ERA_IDS[(idx + delta + ERA_IDS.length) % ERA_IDS.length] };
  } else if (selectedElement === "chart") {
    const idx = Math.max(0, SURFACE_OPTS.indexOf(cfg.surfaceMode));
    styleOverrides = { ...styleOverrides, surfaceMode: SURFACE_OPTS[(idx + delta + SURFACE_OPTS.length) % SURFACE_OPTS.length] };
  } else {
    const idx = Math.max(0, DENSITY_OPTS.indexOf(cfg.density));
    styleOverrides = { ...styleOverrides, density: DENSITY_OPTS[(idx + delta + DENSITY_OPTS.length) % DENSITY_OPTS.length] };
  }
  persistActiveSectionOverrides();
  refreshPreviewAll();
  schedulePreviewPowerPointSync("active-slide");
}

function renderPaletteAndFontCarousels(): void {
  const cfg = currentStyleConfig();
  const pIdx = Math.max(0, COLOR_PALETTES.findIndex((p) => p.id === cfg.palette.id));
  paletteCountLabel.textContent = `${pIdx + 1} / ${COLOR_PALETTES.length}`;
  paletteNameEl.textContent = cfg.palette.name;
  paletteSwatches.innerHTML = "";
  for (const hex of [
    cfg.palette.canvasDark,
    cfg.palette.canvasLight,
    cfg.palette.surface,
    cfg.palette.ink,
    cfg.palette.accent,
  ]) {
    const dot = document.createElement("span");
    dot.className = "swatch-dot";
    dot.style.background = hex;
    paletteSwatches.appendChild(dot);
  }

  const fIdx = Math.max(0, TYP_IDS.indexOf(cfg.typography.id));
  fontCountLabel.textContent = `${fIdx + 1} / ${TYP_IDS.length}`;
  fontNameEl.textContent = `${cfg.typography.headingFont} + ${cfg.typography.bodyFont}`;
}

function renderBigPreviewSvg(): void {
  const cfg = currentStyleConfig();
  const slides = buildPreviewSlides(cfg);
  if (slides.length === 0) return;
  previewSlideIdx = Math.max(0, Math.min(slides.length - 1, previewSlideIdx));
  const slide = slides[previewSlideIdx];
  const preset = STYLE_PRESETS.find((p) => p.id === previewedStyleId) ?? STYLE_PRESETS[0];
  previewStyleName.textContent = preset.name.replace(/\s*\(.*?\)\s*/g, "");
  previewSlideLabel.textContent = `${previewSlideIdx + 1}/${slides.length} · ${PREVIEW_SLIDE_LABELS[previewSlideIdx] ?? "Slide"}`;
  stylePreviewSvg.innerHTML = renderSlideSvg(slide, {
    style: cfg,
    showAnatomy: showElementLabels,
    selectedElement,
  });
}

function refreshSyncedStyleStrip(): void {
  const sentence = buildStylePromptSentence(currentStyleConfig(), {
    customCanvas: styleOverrides.customCanvas,
    customInk: styleOverrides.customInk,
    customAccent: styleOverrides.customAccent,
    customTitleColor: styleOverrides.customTitleColor,
    customCardColor: styleOverrides.customCardColor,
    customHeadingFont: styleOverrides.customHeadingFont,
    customBodyFont: styleOverrides.customBodyFont,
    customMonoFont: styleOverrides.customMonoFont,
  });
  syncedStylePreview.textContent = syncStyleToPrompt
    ? sentence
    : "Style sync is off — your prompt controls visual style directly.";
  genStyleStrip.hidden = !syncStyleToPrompt;
  genStyleText.textContent = sentence;
}

function refreshPreviewAll(): void {
  updateStyleThumbSelection();
  renderBigPreviewSvg();
  renderElementTuner();
  renderPaletteAndFontCarousels();
  refreshSyncedStyleStrip();
  updatePreviewUndoButtons();
}

function activeSectionStartSlide(): number {
  return hoppedStyles.length > 0 && hoppedStyles[activeHopIdx]
    ? hoppedStyles[activeHopIdx].startSlide
    : 0;
}

function markOtherPreviewSlidesDirty(): void {
  const base = activeSectionStartSlide();
  for (let i = 0; i < 4; i++) {
    if (i !== previewSlideIdx) dirtySlideIndices.add(base + i);
  }
}

async function syncActivePreviewSlideOnly(targetIdx?: number): Promise<void> {
  const cfg = currentStyleConfig();
  if (!isOfficeHost) {
    setStatus(`Previewing ${cfg.palette.name} (open inside PowerPoint to render live slides).`);
    return;
  }
  try {
    const rawSlides = buildPreviewSlides(cfg);
    const sIdx = Math.max(0, Math.min(rawSlides.length - 1, previewSlideIdx));
    const slide = showElementLabels
      ? attachAnatomyOverlay(rawSlides[sIdx], cfg, selectedElement)
      : rawSlides[sIdx];
    const resolvedIdx = targetIdx ?? activeSectionStartSlide() + sIdx;
    await driver.renderSlideShapes(
      resolvedIdx,
      slide.shapes,
      slide.speakerNotes,
      slide.backgroundColor,
      { autoSelect: false, clearAllExisting: true },
    );
    dirtySlideIndices.delete(resolvedIdx);
    const secName = hoppedStyles[activeHopIdx]?.name;
    setStatus(
      `Updated Slide ${resolvedIdx + 1}${secName ? ` (${secName})` : ""} in place — zero full-deck flash.`,
    );
  } catch (err) {
    setStatus(`PowerPoint preview error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function schedulePreviewPowerPointSync(mode: "active-slide" | "all-4" = "active-slide"): void {
  if (mode === "active-slide") {
    markOtherPreviewSlidesDirty();
  }
  if (!isOfficeHost) {
    setStatus(`Previewing ${currentStyleConfig().palette.name} (open inside PowerPoint to render live slides).`);
    return;
  }
  const run = async (runMode: "active-slide" | "all-4") => {
    if (previewSyncInFlight) {
      previewSyncQueuedMode =
        previewSyncQueuedMode === "all-4" || runMode === "all-4" ? "all-4" : "active-slide";
      return;
    }
    previewSyncInFlight = true;
    try {
      if (runMode === "all-4") {
        await pushPreviewSlidesToPowerPoint(currentStyleConfig());
      } else {
        await syncActivePreviewSlideOnly();
      }
    } finally {
      previewSyncInFlight = false;
      if (previewSyncQueuedMode) {
        const nextMode = previewSyncQueuedMode;
        previewSyncQueuedMode = null;
        void run(nextMode);
      }
    }
  };
  if (previewSyncTimer) {
    clearTimeout(previewSyncTimer);
    previewSyncTimer = null;
  }
  if (mode === "all-4") {
    void run("all-4");
  } else {
    previewSyncTimer = setTimeout(() => {
      previewSyncTimer = null;
      void run("active-slide");
    }, 160);
  }
}

async function applyPowerPointSectionsSafe(
  sections: Array<{ name: string; startSlide1Based: number }>,
): Promise<void> {
  if (!isOfficeHost || !bridgeAvailable || sections.length === 0) return;
  try {
    await fetch("/api/sections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sections }),
    });
  } catch {
    // Native PowerPoint sections are Windows COM-only; hopper pills work everywhere.
  }
}

async function syncSelectedElementHighlightToPowerPoint(): Promise<void> {
  if (!isOfficeHost || !showElementLabels) return;
  try {
    const cfg = currentStyleConfig();
    const rawSlides = buildPreviewSlides(cfg);
    const sIdx = Math.max(0, Math.min(rawSlides.length - 1, previewSlideIdx));
    const slide = attachAnatomyOverlay(rawSlides[sIdx], cfg, selectedElement);
    const targetSlideIndex =
      hoppedStyles.length > 0 && hoppedStyles[activeHopIdx]
        ? hoppedStyles[activeHopIdx].startSlide + sIdx
        : sIdx;
    await driver.renderSlideShapes(
      targetSlideIndex,
      slide.shapes,
      slide.speakerNotes,
      slide.backgroundColor,
      { autoSelect: false, clearAllExisting: true },
    );
    setStatus(`Highlighted "${selectedElement}" on PowerPoint Slide ${targetSlideIndex + 1}.`);
  } catch (err) {
    setStatus(`Highlight sync error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function pushPreviewSlidesToPowerPoint(cfg = currentStyleConfig()): Promise<void> {
  if (!isOfficeHost) {
    setStatus(`Previewing ${cfg.palette.name} (open inside PowerPoint to render live slides).`);
    return;
  }
  try {
    previewAllAbort = true;
    hoppedStyles = [];
    renderSectionHopper();
    renderer.setStyle(cfg);
    const rawSlides = buildPreviewSlides(cfg);
    const slides = showElementLabels
      ? rawSlides.map((sl) => attachAnatomyOverlay(sl, cfg, selectedElement))
      : rawSlides;
    await renderer.renderPreparedLayout({ width: 960, height: 540, slides }, "", {
      trimAfter: true,
      autoSelect: false,
      clearAllExisting: true,
    });
    dirtySlideIndices.clear();
    const preset = STYLE_PRESETS.find((p) => p.id === cfg.presetId);
    const cleanName = (preset?.name || cfg.presetId).replace(/\s*\(.*?\)\s*/g, "");
    void applyPowerPointSectionsSafe([{ name: cleanName, startSlide1Based: 1 }]);
    setStatus(
      `Updated PowerPoint with 4 sample slides (${cleanName})${showElementLabels ? " with element labels & arrows" : ""}.`,
    );
  } catch (err) {
    setStatus(`PowerPoint preview error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function previewAllStylesInPowerPoint(): Promise<void> {
  if (previewAllRunning) {
    previewAllAbort = true;
    setStatus("Stopping after current style...");
    return;
  }

  const styleIds =
    activeStyleCategory === "all"
      ? STYLE_PRESETS.map((p) => p.id)
      : STYLE_PRESETS.filter((p) => p.category === activeStyleCategory).map((p) => p.id);
  const gallery = buildVersionGallery({ openui: STYLE_PREVIEW_DECK, styleIds });

  previewAllRunning = true;
  previewAllAbort = false;
  hoppedStyles = [];
  activeHopIdx = 0;

  if (!isOfficeHost) {
    hoppedStyles = gallery.versions.map((ver) => ({
      id: ver.styleId,
      name: ver.styleName.replace(/\s*\(.*?\)\s*/g, ""),
      startSlide: ver.startSlideIndex,
      count: ver.slideCount,
      overrides: {},
    }));
    renderSectionHopper();
    previewAllRunning = false;
    setStatus(
      `Prepared ${hoppedStyles.length} style sections (${gallery.combinedSlides.length} slides). Open inside PowerPoint to render them.`,
    );
    return;
  }

  const sectionEntries: Array<{
    id: string;
    name: string;
    startSlide: number;
    count: number;
    overrides: StylePatchPayload;
  }> = [];
  try {
    await renderer.reset(false);
    for (let vi = 0; vi < gallery.versions.length; vi++) {
      if (previewAllAbort) break;
      const ver = gallery.versions[vi];
      const cleanName = ver.styleName.replace(/\s*\(.*?\)\s*/g, "");
      previewAllBtn.textContent = `Stop (${vi + 1}/${gallery.versions.length})`;
      setStatus(
        `Rendering ${cleanName} (${vi + 1}/${gallery.versions.length} · Slides ${ver.startSlideIndex + 1}–${ver.startSlideIndex + ver.slideCount})...`,
      );
      const verStyle = resolveStyleConfig({ presetId: ver.styleId });
      const verSlides = showElementLabels
        ? ver.slides.map((sl) => attachAnatomyOverlay(sl, verStyle, selectedElement))
        : ver.slides;
      await renderer.renderPreparedLayout(
        { width: 960, height: 540, slides: verSlides },
        "",
        {
          startSlideIndex: ver.startSlideIndex,
          trimAfter: false,
          autoSelect: false,
          clearAllExisting: true,
        },
      );
      if (previewAllAbort) break;
      sectionEntries.push({
        id: ver.styleId,
        name: cleanName,
        startSlide: ver.startSlideIndex,
        count: ver.slideCount,
        overrides: {},
      });
      hoppedStyles = [...sectionEntries];
      renderSectionHopper();
    }

    const totalRendered = sectionEntries.reduce((sum, e) => sum + e.count, 0);
    if (!previewAllAbort && totalRendered > 0) {
      await driver.trimSlidesTo?.(totalRendered);
      await applyPowerPointSectionsSafe(
        sectionEntries.map((e) => ({
          name: e.name,
          startSlide1Based: e.startSlide + 1,
        })),
      );
      hoppedStyles = [...sectionEntries];
      previewedStyleId = sectionEntries[0].id;
      activeHopIdx = 0;
      styleOverrides = {};
      dirtySlideIndices.clear();
      renderSectionHopper();
      refreshPreviewAll();
      setStatus(
        `Rendered ${sectionEntries.length} labeled style sections (${totalRendered} slides) — edit any section independently.`,
      );
    }
  } catch (err) {
    setStatus(`Preview All error: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    previewAllRunning = false;
    previewAllAbort = false;
    previewAllBtn.textContent = "Preview All in PowerPoint";
  }
}

function renderSectionHopper(): void {
  if (hoppedStyles.length === 0) {
    sectionHopper.hidden = true;
    return;
  }
  sectionHopper.hidden = false;
  const active = hoppedStyles[activeHopIdx] ?? hoppedStyles[0];
  hopLabel.textContent = `Editing section: ${active.name} (${activeHopIdx + 1}/${hoppedStyles.length})`;
  hopPills.innerHTML = "";
  hoppedStyles.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mini-pill${idx === activeHopIdx ? " active" : ""}`;
    btn.textContent = hasAnyStyleOverrides(item.overrides) ? `${item.name} •` : item.name;
    btn.addEventListener("click", () => void hopToStyleSection(idx));
    hopPills.appendChild(btn);
  });
}

async function hopToStyleSection(idx: number): Promise<void> {
  if (hoppedStyles.length === 0) return;
  persistActiveSectionOverrides();
  activeHopIdx = (idx + hoppedStyles.length) % hoppedStyles.length;
  const target = hoppedStyles[activeHopIdx];
  previewedStyleId = target.id;
  styleOverrides = { ...(target.overrides ?? {}) };
  renderSectionHopper();
  refreshPreviewAll();
  const targetSlide = target.startSlide + previewSlideIdx;
  if (isOfficeHost) {
    await driver.selectSlide?.(targetSlide);
    if (dirtySlideIndices.has(targetSlide)) {
      await syncActivePreviewSlideOnly(targetSlide);
    }
  }
  setStatus(`Editing section "${target.name}" (Slide ${targetSlide + 1}) — changes apply only to this section.`);
}

// === WINDOW 3: GENERATE, CLARIFY, AUTO-QA & FEEDBACK ===
function setPhaseState(activePhase: 1 | 2 | 3 | 4 | "done"): void {
  for (const el of phaseSteps) {
    const n = Number(el.dataset.phase);
    el.classList.remove("active", "done");
    if (activePhase === "done" || n < activePhase) {
      el.classList.add("done");
    } else if (n === activePhase) {
      el.classList.add("active");
    }
  }
}

function renderSlideThumbStrip(source: string): void {
  if (!source.trim()) return;
  try {
    const cfg = currentStyleConfig();
    const slides = renderer.currentLayout.slides;
    if (slides.length === 0) return;
    previewSection.hidden = false;
    previewCount.textContent = `${slides.length} slide${slides.length === 1 ? "" : "s"}`;
    previewStrip.innerHTML = "";
    slides.forEach((s, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slide-thumb-btn";
      btn.title = `Focus Slide ${idx + 1} in PowerPoint`;
      btn.innerHTML = renderSlideSvg(s, { style: cfg, showAnatomy: false });
      btn.addEventListener("click", () => {
        void driver.selectSlide?.(idx);
      });
      previewStrip.appendChild(btn);
    });
    feedbackSection.hidden = false;
  } catch {
    // non-fatal preview strip error
  }
}

async function renderOpenUiSource(
  src: string,
  targetMode: "replace" | "append" | "selected" = "replace",
  complete = true,
  promptId?: string,
  forceReset = false,
): Promise<void> {
  const needsReset =
    forceReset ||
    targetMode !== "replace" ||
    targetMode !== lastRenderedTargetMode ||
    (promptId !== undefined && promptId !== lastRenderedPromptId);

  if (needsReset) {
    let startSlideIndex = 0;
    let trimAfter = targetMode === "replace";
    if (targetMode === "append") {
      const snap = await driver.readPresentation?.({ maxSlides: 1 });
      startSlideIndex = snap?.slideCount ?? 0;
      trimAfter = false;
    } else if (targetMode === "selected") {
      const snap = await driver.readPresentation?.({ maxSlides: 1 });
      startSlideIndex = snap?.selectedSlideIndices[0] ?? 0;
      trimAfter = false;
    }
    await renderer.reset(false, { startSlideIndex, trimAfter, clearAllExisting: false });
  }

  lastRenderedTargetMode = targetMode;
  if (promptId !== undefined) lastRenderedPromptId = promptId;

  renderer.setStyle(currentStyleConfig());
  renderer.setSource(src, complete);
  await renderer.flush();
}

function buildApiBodyFields() {
  return {
    engine: selectedEngine,
    model:
      selectedEngine === "api"
        ? apiModelInput.value.trim() || undefined
        : modelInput.value.trim() || undefined,
    effort: selectedEngine === "api" ? undefined : selectedEffort,
    customCommand: customCliInput.value.trim() || undefined,
    apiBaseUrl: selectedEngine === "api" ? apiBaseUrlInput.value.trim() || undefined : undefined,
    apiKey: selectedEngine === "api" ? apiKeyInput.value.trim() || undefined : undefined,
    apiFormat: selectedEngine === "api" ? selectedApiFormat : undefined,
  };
}

async function readPresentationSafe(): Promise<PresentationSnapshot | undefined> {
  if (!isOfficeHost || !driver.readPresentation) return undefined;
  try {
    return await renderer.readPresentation({ includeImages: false, maxSlides: 12 });
  } catch {
    return undefined;
  }
}

async function runAutomaticQaPass(source: string): Promise<void> {
  if (!bridgeAvailable || !source.trim()) return;
  setPhaseState(4);
  progressLabel.textContent = "Phase 4/4 — Auto layout check...";
  qaStatusLine.hidden = false;
  qaStatusLine.textContent = "Running automatic overlap & bounds check...";
  try {
    const snapshot = await readPresentationSafe();
    const resp = await fetch("/api/auto-qa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        snapshot,
        currentSource: source,
        activeStyleId: previewedStyleId,
        ...buildApiBodyFields(),
      }),
    });
    const data = (await resp.json()) as { ok?: boolean; fixed?: boolean; summary?: string };
    qaStatusLine.textContent = data.summary || "Auto layout check complete.";
    setPhaseState("done");
    progressLabel.textContent = data.fixed ? "Done — layout tightened" : "Done — layout clean";
    setMascotMood("happy");
  } catch {
    qaStatusLine.textContent = "Layout check skipped (bridge busy).";
    setPhaseState("done");
  }
}

async function sendGenerationPrompt(rawUserText: string, stylePatchOverride?: StylePatchPayload): Promise<void> {
  const userText = rawUserText.trim();
  if (!userText) {
    setStatus("Enter a presentation request first.");
    return;
  }
  if (!bridgeAvailable) {
    errorBox.hidden = false;
    errorBox.textContent = "Local bridge is not reachable. Check Setup to make sure it is running.";
    progressPanel.hidden = false;
    return;
  }

  const effectivePatch = stylePatchOverride ?? effectiveStylePatch(previewedStyleId);

  progressPanel.hidden = false;
  errorBox.hidden = true;
  qaStatusLine.hidden = true;
  thesisCard.hidden = true;
  planChecklistEl.hidden = true;
  thoughtStreamEl.hidden = true;
  thoughtStreamEl.textContent = "";
  progressLabel.textContent = "Phase 1/4 — Planning content and story flow...";
  progressElapsed.textContent = "0s";
  setPhaseState(1);
  setMascotMood("working");

  const presentationContext = await readPresentationSafe();
  let finalPatch = effectivePatch;
  if (presentationContext && !ignoreDetectedPptEdits) {
    const captured = extractDirectPowerPointEdits(
      presentationContext,
      resolveStyleConfig(effectivePatch),
    );
    if (captured.hasEdits) {
      finalPatch = { ...effectivePatch, ...captured.patch };
      styleOverrides = { ...styleOverrides, ...captured.patch };
      renderer.setStyle(resolveStyleConfig(finalPatch));
      refreshSyncedStyleStrip();
      pptEditsIgnore.hidden = false;
      pptEditsPill.hidden = false;
      pptEditsText.textContent = `Picked up PowerPoint edits: ${captured.summaryItems.join(", ")}`;
    } else {
      pptEditsPill.hidden = true;
    }
  }
  const finalStyleNotes = syncStyleToPrompt
    ? buildStylePromptSentence(resolveStyleConfig(finalPatch), {
        customCanvas: finalPatch.customCanvas,
        customInk: finalPatch.customInk,
        customAccent: finalPatch.customAccent,
        customTitleColor: finalPatch.customTitleColor,
        customCardColor: finalPatch.customCardColor,
        customHeadingFont: finalPatch.customHeadingFont,
        customBodyFont: finalPatch.customBodyFont,
        customMonoFont: finalPatch.customMonoFont,
      })
    : undefined;
  const finalPrompt = finalStyleNotes ? `${userText}\n\n${finalStyleNotes}` : userText;
  try {
    const resp = await fetch("/api/prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: finalPrompt,
        mode: "direct",
        activeStyleId: finalPatch.presetId ?? previewedStyleId,
        stylePatch: finalPatch,
        styleNotes: finalStyleNotes,
        requestedSlideCount,
        brief: lockedBrief,
        currentSource: lastGeneratedSource || undefined,
        presentationContext,
        ...buildApiBodyFields(),
      }),
    });
    const data = (await resp.json()) as { ok?: boolean; queued?: boolean; executedBy?: string; error?: string };
    if (!resp.ok || data.error) {
      errorBox.hidden = false;
      errorBox.textContent = data.error || `HTTP ${resp.status}`;
      return;
    }
    if (data.queued) {
      progressLabel.textContent = `Sent to your external MCP agent on port ${activeMcpPort}...`;
      setStatus("Prompt queued for your connected MCP agent.");
    } else {
      setStatus(`Generating via ${data.executedBy || selectedEngine}...`);
    }
  } catch (err) {
    errorBox.hidden = false;
    errorBox.textContent = err instanceof Error ? err.message : String(err);
  }
}

async function scanPowerPointUserPreferences(): Promise<void> {
  userPrefsChips.innerHTML = "";
  const snap = await readPresentationSafe();
  if (!snap) {
    pptEditsPill.hidden = true;
    pptEditsIgnore.hidden = true;
    userPrefsNote.textContent =
      "Edit any font, color, card fill, or background directly inside PowerPoint — OpenUI detects and honors it here.";
    return;
  }
  const captured = extractDirectPowerPointEdits(
    snap,
    resolveStyleConfig(effectiveStylePatch(previewedStyleId)),
  );
  if (!captured.hasEdits) {
    pptEditsPill.hidden = true;
    pptEditsIgnore.hidden = true;
    userPrefsNote.textContent =
      "No direct PowerPoint overrides detected yet. Customize any slide shape directly and click Scan Slides.";
    return;
  }
  pptEditsIgnore.hidden = false;
  pptEditsPill.hidden = true;
  if (ignoreDetectedPptEdits) {
    userPrefsNote.textContent = `Ignoring ${captured.summaryItems.length} detected PowerPoint edit(s) for this run.`;
    return;
  }
  for (const item of captured.summaryItems) {
    const chip = document.createElement("span");
    chip.className = "pref-chip";
    const hexMatch = item.match(/#[0-9a-fA-F]{6}/);
    if (hexMatch) {
      const dot = document.createElement("span");
      dot.className = "pref-chip-dot";
      dot.style.background = hexMatch[0];
      chip.appendChild(dot);
    }
    const label = document.createElement("span");
    label.textContent = item;
    chip.appendChild(label);
    userPrefsChips.appendChild(chip);
  }
  userPrefsNote.textContent =
    "Detected directly from your PowerPoint slides — these custom preferences will be honored on Generate.";
}

function renderClarifyQuestionView(idx: number): void {
  const item = clarifyQaItems[idx];
  if (!item) return;
  clarifyActiveIdx = idx;
  clarifyCard.hidden = false;
  clarifyReview.hidden = true;
  clarifyQuestion.hidden = false;
  clarifyOptions.hidden = false;
  clarifyBackBtn.hidden = idx === 0;
  clarifyStepLabel.textContent = `${item.stepLabel} (${idx + 1})`;
  clarifyQuestion.textContent = item.question;
  clarifyOptions.innerHTML = "";
  clarifyCustomRow.hidden = true;
  clarifyCustomInput.value = "";

  const opts = item.options.slice(0, 4);
  const submitAnswer = (answer: string) => {
    const trimmed = answer.trim();
    if (!trimmed) return;
    item.answer = trimmed;
    // Truncate any stale future answers if the user navigated back and changed this one
    clarifyQaItems = clarifyQaItems.slice(0, idx + 1);
    clarifyHistory = [];
    for (const qa of clarifyQaItems) {
      clarifyHistory.push({ role: "assistant", text: qa.question });
      if (qa.answer) clarifyHistory.push({ role: "user", text: qa.answer });
    }
    clarifyPendingBrief = undefined;
    clarifyPendingSummary = "";
    void runClarifyTurn();
  };

  opts.forEach((optText, oIdx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `clarify-option-btn${item.answer === optText ? " selected" : ""}`;
    btn.textContent = `${oIdx + 1}. ${optText}`;
    btn.addEventListener("click", () => submitAnswer(optText));
    clarifyOptions.appendChild(btn);
  });

  // Always offer an explicit 5th custom-text option
  const isCustomPrior = Boolean(item.answer && !opts.includes(item.answer));
  const customBtn = document.createElement("button");
  customBtn.type = "button";
  customBtn.className = `clarify-option-btn clarify-custom-option${isCustomPrior ? " selected" : ""}`;
  customBtn.textContent = `${opts.length + 1}. Custom answer…`;
  customBtn.addEventListener("click", () => {
    clarifyCustomRow.hidden = false;
    clarifyCustomInput.value = isCustomPrior ? item.answer || "" : "";
    clarifyCustomInput.focus();
  });
  clarifyOptions.appendChild(customBtn);

  if (isCustomPrior) {
    clarifyCustomRow.hidden = false;
    clarifyCustomInput.value = item.answer || "";
  }
}

function renderClarifyReviewView(): void {
  clarifyCard.hidden = false;
  clarifyQuestion.hidden = true;
  clarifyOptions.hidden = true;
  clarifyCustomRow.hidden = true;
  clarifyReview.hidden = false;
  clarifyBackBtn.hidden = clarifyQaItems.length === 0;
  clarifyStepLabel.textContent = "Review Your Answers";
  clarifyReviewList.innerHTML = "";

  clarifyQaItems.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "clarify-review-row";
    const copy = document.createElement("div");
    copy.className = "clarify-review-copy";
    const q = document.createElement("span");
    q.className = "clarify-review-q";
    q.textContent = item.question;
    const a = document.createElement("span");
    a.className = "clarify-review-a";
    a.textContent = item.answer || "—";
    copy.appendChild(q);
    copy.appendChild(a);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "link-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => renderClarifyQuestionView(idx));

    row.appendChild(copy);
    row.appendChild(editBtn);
    clarifyReviewList.appendChild(row);
  });
}

async function runClarifyTurn(): Promise<void> {
  const prompt = clarifyBasePrompt || agentPromptInput.value.trim();
  if (!prompt) {
    setStatus("Write what your deck should cover first.");
    return;
  }
  clarifyBasePrompt = prompt;
  if (!bridgeAvailable) {
    setStatus("Connect the local bridge in Setup first.");
    return;
  }
  clarifyCard.hidden = false;
  clarifyReview.hidden = true;
  clarifyQuestion.hidden = false;
  clarifyOptions.hidden = false;
  clarifyCustomRow.hidden = true;
  clarifyBackBtn.hidden = clarifyQaItems.length === 0;
  clarifyStepLabel.textContent = "Thinking...";
  clarifyQuestion.textContent = "Preparing a clarifying question...";
  clarifyOptions.innerHTML = "";
  try {
    const presentationContext = await readPresentationSafe();
    const resp = await fetch("/api/grill-turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        history: clarifyHistory,
        activeStyleId: previewedStyleId,
        presentationContext,
        ...buildApiBodyFields(),
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      status?: "ask" | "ready";
      stepLabel?: string;
      question?: string;
      options?: string[];
      summary?: string;
      brief?: Record<string, string>;
      mode?: string;
      error?: string;
    };
    if (data.mode === "mcp") {
      clarifyCard.hidden = true;
      await sendGenerationPrompt(prompt);
      return;
    }
    if (data.error) {
      clarifyQuestion.textContent = data.error;
      return;
    }
    if (data.status === "ready") {
      clarifyPendingBrief = data.brief ?? {};
      clarifyPendingSummary = data.summary || "Intent captured.";
      if (clarifyQaItems.length === 0) {
        lockedBrief = clarifyPendingBrief;
        lockedBriefSummary = clarifyPendingSummary;
        lockedBriefPrompt = prompt;
        lockedBriefPill.hidden = false;
        lockedBriefText.textContent = lockedBriefSummary;
        clarifyCard.hidden = true;
        await sendGenerationPrompt(prompt);
        return;
      }
      renderClarifyReviewView();
      return;
    }
    const newItem: ClarifyQaItem = {
      stepLabel: data.stepLabel || "Clarify",
      question: data.question || "Who is the main audience for this deck?",
      options: Array.isArray(data.options) ? data.options.slice(0, 4) : [],
    };
    clarifyQaItems.push(newItem);
    renderClarifyQuestionView(clarifyQaItems.length - 1);
  } catch (err) {
    clarifyQuestion.textContent = err instanceof Error ? err.message : String(err);
  }
}

// === FEEDBACK TUNER SYNC ===
function initFeedbackTuners(): void {
  fbStyleSelect.innerHTML = "";
  for (const p of STYLE_PRESETS) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    fbStyleSelect.appendChild(opt);
  }
  fbStyleSelect.value = previewedStyleId;
  fbPaletteIdx = Math.max(0, COLOR_PALETTES.findIndex((p) => p.id === currentStyleConfig().palette.id));
  fbFontIdx = Math.max(0, TYP_IDS.indexOf(currentStyleConfig().typography.id));
  fbPaletteName.textContent = COLOR_PALETTES[fbPaletteIdx]?.name ?? "Palette";
  fbFontName.textContent = TYPOGRAPHY_PAIRINGS[TYP_IDS[fbFontIdx]]?.name ?? "Font";
}

function appendFeedbackLine(line: string): void {
  const cur = feedbackPrompt.value.trim();
  feedbackPrompt.value = cur ? `${cur}\n${line}` : line;
}

// === BRAND CATALOG & ICONS ===
async function loadBrandCatalog(): Promise<void> {
  try {
    const resp = await fetch("/catalog/design-brands.json");
    if (!resp.ok) return;
    brandCatalog = (await resp.json()) as typeof brandCatalog;
    renderBrandPills();
  } catch {
    // offline
  }
}

function renderBrandPills(): void {
  const q = brandSearchInput.value.trim().toLowerCase();
  const list = q
    ? brandCatalog.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.slug.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q),
      )
    : brandCatalog.slice(0, 28);
  brandPillsEl.innerHTML = "";
  for (const b of list.slice(0, 36)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "brand-pill";
    btn.textContent = b.name;
    btn.addEventListener("click", async () => {
      designMdStatus.textContent = `Loading ${b.name}...`;
      try {
        const resp = await fetch(`/api/catalog/design-md?slug=${encodeURIComponent(b.slug)}`);
        const data = (await resp.json()) as { markdown?: string; summary?: string; error?: string };
        if (!resp.ok || !data.markdown) throw new Error(data.error || `HTTP ${resp.status}`);
        const imported = parseDesignMd(data.markdown, b.name);
        registerCustomDesignPreset(imported.preset, imported.palette);
        previewedStyleId = imported.preset.id;
        styleOverrides = {};
        initFeedbackTuners();
        renderStyleThumbGrid();
        refreshPreviewAll();
        designMdStatus.textContent = `Loaded ${imported.summary}`;
      } catch (err) {
        designMdStatus.textContent = err instanceof Error ? err.message : String(err);
      }
    });
    brandPillsEl.appendChild(btn);
  }
}

async function refreshIcons(): Promise<void> {
  const lib = iconLibrarySelect.value as IconLibraryId;
  const q = iconSearchInput.value.trim();
  try {
    const hits = await searchIcons(q, (lib || "all") as IconLibraryId | "all", 30);
    iconGrid.innerHTML = "";
    for (const hit of hits) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "icon-tile";
      btn.title = `${lib}:${hit.name}`;
      const svg = renderIconSvg(hit, "#181615", 20);
      btn.innerHTML = svg;
      btn.addEventListener("click", () => {
        if (driver.insertSvgIcon) {
          void driver.insertSvgIcon(svg, 48).then(() => {
            iconStatus.textContent = `Inserted ${hit.name}`;
          });
        }
      });
      iconGrid.appendChild(btn);
    }
  } catch {
    iconStatus.textContent = "Icons unavailable";
  }
}

async function reportClientStatus(lastAction?: string): Promise<void> {
  if (!bridgeAvailable) return;
  try {
    const slides = renderer.currentLayout.slides;
    const shapeCount = slides.reduce((sum, s) => sum + s.shapes.length, 0);
    await fetch("/api/client-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        powerPointConnected: isOfficeHost,
        slideCount: slides.length,
        shapeCount,
        errors: [],
        lastAction,
      }),
    });
  } catch {
    // non-fatal status heartbeat
  }
}

async function submitMcpQuestionAnswer(answer: string): Promise<void> {
  const qid = pendingMcpQuestionId;
  pendingMcpQuestionId = null;
  clarifyCard.hidden = true;
  if (!qid) return;
  try {
    await fetch("/api/question-answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: qid, answer }),
    });
    setStatus("Sent answer back to your agent.");
  } catch (err) {
    setStatus(`Could not send answer: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// === SSE BRIDGE CONNECTION ===
function handleBridgeEvent(msg: BridgeEvent): void {
  if (msg.type === "agent_connected") {
    statusDot.classList.add("connected");
    connectionText.textContent = "Agent Ready";
    return;
  }

  if (msg.type === "cli_progress") {
    progressPanel.hidden = false;
    const secs = Math.max(0, Math.floor((msg.elapsedMs ?? 0) / 1000));
    progressElapsed.textContent = `${secs}s`;
    if (msg.message) progressLabel.textContent = msg.message;
    if (msg.message?.includes("Phase 1/4")) setPhaseState(1);
    else if (msg.message?.includes("Phase 2/4")) setPhaseState(2);
    else if (msg.message?.includes("Phase 3/4") || msg.phase === "generating") setPhaseState(3);
    else if (msg.message?.includes("Phase 4/4")) setPhaseState(4);
    else if (msg.phase === "done") setPhaseState("done");

    if (msg.thesis) {
      thesisCard.hidden = false;
      thesisText.textContent = msg.thesis;
    }
    if (Array.isArray(msg.plan) && msg.plan.length > 0) {
      planChecklistEl.hidden = false;
      planChecklistEl.innerHTML = "";
      const doneCount = msg.completedSlides ?? 0;
      msg.plan.forEach((title, idx) => {
        const div = document.createElement("div");
        div.className = `plan-item${idx < doneCount ? " done" : idx === doneCount ? " active" : ""}`;
        div.textContent = `${idx + 1}. ${title}`;
        planChecklistEl.appendChild(div);
      });
    }
    if (msg.thought && msg.thought.trim()) {
      thoughtStreamEl.hidden = false;
      thoughtStreamEl.textContent = msg.thought.trim();
      thoughtStreamEl.scrollTop = thoughtStreamEl.scrollHeight;
    }
    if (msg.phase === "error") {
      errorBox.hidden = false;
      errorBox.textContent = msg.message || "Generation error.";
      setMascotMood("idle");
    } else if (msg.phase === "cancelled") {
      progressLabel.textContent = "Stopped.";
      setMascotMood("idle");
    } else if (msg.complete && msg.phase === "done") {
      setMascotMood("happy");
    }
    return;
  }

  if ((msg.type === "stream_live" || msg.type === "render" || msg.type === "stream") && msg.openui) {
    previewAllAbort = true;
    lastGeneratedSource = msg.openui;
    rawSource.value = msg.openui;
    const targetMode = msg.targetMode ?? "replace";
    void renderOpenUiSource(msg.openui, targetMode, msg.complete ?? true, msg.promptId).then(() => {
      renderSlideThumbStrip(msg.openui!);
      void reportClientStatus(msg.type);
      if (msg.complete && msg.toolName !== "auto_qa_repair" && msg.promptId !== lastAutoQaPromptId) {
        lastAutoQaPromptId = msg.promptId ?? `qa-${Date.now()}`;
        void runAutomaticQaPass(msg.openui!);
      }
    });
    return;
  }

  if (msg.type === "clear") {
    void driver.clearOpenUIShapes().then(() => {
      previewSection.hidden = true;
      feedbackSection.hidden = true;
      lastGeneratedSource = "";
      hoppedStyles = [];
      renderSectionHopper();
      void reportClientStatus("clear");
      setStatus("Cleared slides.");
    });
    return;
  }

  if (msg.type === "request_snapshot" && msg.requestId) {
    const reqId = msg.requestId;
    void (async () => {
      const snapshot = await renderer.readPresentation({
        includeOoxmlForSelected: msg.includeOoxmlForSelected,
        includeImages: msg.includeImages,
        maxSlides: msg.maxSlides ?? 12,
        slideIndices: msg.slideIndices,
      });
      await fetch("/api/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: reqId, snapshot }),
      });
    })().catch(() => {});
    return;
  }

  if (msg.type === "apply_edits" && Array.isArray(msg.ops)) {
    const idx = msg.slideIndex ?? 0;
    void renderer.applySlideEdits(idx, msg.ops).then((r) => {
      setStatus(`Applied ${r.applied} edit(s) on Slide ${idx + 1}.`);
      void reportClientStatus("apply_edits");
    });
    return;
  }

  if (msg.type === "agent_question" && msg.questionId && msg.question) {
    pendingMcpQuestionId = msg.questionId;
    clarifyCard.hidden = false;
    clarifyReview.hidden = true;
    clarifyQuestion.hidden = false;
    clarifyOptions.hidden = false;
    clarifyBackBtn.hidden = true;
    clarifyCustomRow.hidden = true;
    clarifyStepLabel.textContent = msg.stepLabel || "Question from Agent";
    clarifyQuestion.textContent = msg.question;
    clarifyOptions.innerHTML = "";
    const opts = (msg.options ?? []).slice(0, 4);
    opts.forEach((optText, oIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "clarify-option-btn";
      btn.textContent = `${oIdx + 1}. ${optText}`;
      btn.addEventListener("click", () => void submitMcpQuestionAnswer(optText));
      clarifyOptions.appendChild(btn);
    });
    const customBtn = document.createElement("button");
    customBtn.type = "button";
    customBtn.className = "clarify-option-btn clarify-custom-option";
    customBtn.textContent = `${opts.length + 1}. Custom answer…`;
    customBtn.addEventListener("click", () => {
      clarifyCustomRow.hidden = false;
      clarifyCustomInput.focus();
    });
    clarifyOptions.appendChild(customBtn);
    switchWindow("generate");
    return;
  }

  if (msg.type === "render_versions") {
    previewAllAbort = true;
    const gallery = buildVersionGallery({
      openui: msg.openui,
      styleIds: msg.styleIds,
      variants: msg.versions,
    });
    lastVersionGallery = gallery;
    hoppedStyles = gallery.versions.map((ver) => ({
      id: ver.styleId,
      name: ver.styleName.replace(/\s*\(.*?\)\s*/g, ""),
      startSlide: ver.startSlideIndex,
      count: ver.slideCount,
      overrides: {},
    }));
    activeHopIdx = 0;
    renderSectionHopper();
    void renderer
      .renderPreparedLayout(
        { width: 960, height: 540, slides: gallery.combinedSlides },
        msg.openui || "",
        { trimAfter: true, autoSelect: false, clearAllExisting: true },
      )
      .then(async () => {
        try {
          await fetch("/api/sections", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sections: hoppedStyles.map((e) => ({
                name: e.name,
                startSlide1Based: e.startSlide + 1,
              })),
            }),
          });
        } catch {
          // non-Windows fallback
        }
        void reportClientStatus("render_versions");
        setStatus(`Rendered ${hoppedStyles.length} style sections (${gallery.combinedSlides.length} slides).`);
      });
    return;
  }

  if (msg.type === "approve_version") {
    if (msg.openui) {
      lastGeneratedSource = msg.openui;
      rawSource.value = msg.openui;
      hoppedStyles = [];
      renderSectionHopper();
      void renderOpenUiSource(msg.openui, "replace", true, msg.promptId, true).then(() => {
        renderSlideThumbStrip(msg.openui!);
        void reportClientStatus("approve_version");
      });
    } else if (lastVersionGallery) {
      const approved = composeApprovedDeck(lastVersionGallery, {
        versionId: msg.versionId,
        slideSelections: msg.slideSelections,
      });
      hoppedStyles = [];
      renderSectionHopper();
      void renderer
        .renderPreparedLayout(approved, lastGeneratedSource, {
          trimAfter: true,
          autoSelect: false,
          clearAllExisting: true,
        })
        .then(() => {
          void reportClientStatus("approve_version");
        });
    }
    return;
  }

  if (msg.type === "style" && msg.style) {
    if (msg.style.presetId) {
      previewedStyleId = msg.style.presetId;
      styleOverrides = { ...msg.style };
    } else {
      styleOverrides = { ...styleOverrides, ...msg.style };
    }
    const nextCfg = currentStyleConfig();
    renderer.setStyle(nextCfg);
    refreshPreviewAll();
    if (msg.style.previewInPowerPoint === true) {
      void pushPreviewSlidesToPowerPoint(nextCfg);
    }
    return;
  }

  if (msg.type === "agent_reply" && msg.message) {
    setStatus(msg.message);
  }
}

function hydrateBridgeInfo(): void {
  void fetch("/api/status")
    .then((r) => (r.ok ? r.json() : null))
    .then((s: { mcpPort?: number; skillPath?: string; agentConnected?: boolean } | null) => {
      if (!s) return;
      bridgeAvailable = true;
      statusDot.classList.add("connected");
      connectionText.textContent = s.agentConnected ? "Agent Ready" : "Connected";
      if (typeof s.mcpPort === "number") {
        activeMcpPort = s.mcpPort;
        mcpPortInput.value = String(activeMcpPort);
      }
      if (s.skillPath) skillPathText = s.skillPath;
      updateMcpSnippets();
      void reportClientStatus("connect");
      void fetchEnginesAndModels(false);
    })
    .catch(() => {});
}

function connectBridgeSse(): void {
  hydrateBridgeInfo();
  const es = new EventSource("/api/events");
  es.onopen = () => {
    bridgeAvailable = true;
    statusDot.classList.add("connected");
    connectionText.textContent = "Connected";
    hydrateBridgeInfo();
  };
  es.onmessage = (evt) => {
    try {
      handleBridgeEvent(JSON.parse(evt.data) as BridgeEvent);
    } catch {
      // ignore malformed event
    }
  };
  es.onerror = () => {
    bridgeAvailable = false;
    statusDot.classList.remove("connected");
    connectionText.textContent = "Offline";
  };
}

function bindEvents(): void {
  mastheadMascot.innerHTML = renderMascotSvg(24);
  streamMascot.innerHTML = renderMascotSvg(20);
  mastheadMascot.addEventListener("click", () => setMascotMood("happy"));

  for (const btn of tabButtons) {
    btn.addEventListener("click", () => {
      switchWindow((btn.dataset.window as WindowId) || "setup");
    });
  }
  goPreviewBtn.addEventListener("click", () => switchWindow("preview"));
  goGenerateBtn.addEventListener("click", () => switchWindow("generate"));
  genStyleEditBtn.addEventListener("click", () => switchWindow("preview"));

  // Setup: Port
  mcpPortApply.addEventListener("click", async () => {
    const port = Number(mcpPortInput.value);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      mcpPortStatus.textContent = "Enter a valid port between 1024 and 65535.";
      return;
    }
    try {
      const resp = await fetch("/api/config/port", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ port }),
      });
      const data = (await resp.json()) as { ok?: boolean; mcpPort?: number; error?: string };
      if (!resp.ok || !data.ok) {
        mcpPortStatus.textContent = data.error || "Could not change port.";
        return;
      }
      activeMcpPort = data.mcpPort ?? port;
      updateMcpSnippets();
      mcpPortStatus.textContent = `Listening privately on 127.0.0.1:${activeMcpPort}.`;
      mcpPortStatus.classList.add("status-ok");
    } catch (err) {
      mcpPortStatus.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  // Setup: Engine, Model & Reasoning
  refreshEnginesBtn.addEventListener("click", () => void fetchEnginesAndModels(true));
  engineSelect.addEventListener("change", () => {
    selectedEngine = engineSelect.value as LocalEngineId;
    localStorage.setItem(STORAGE_ENGINE_KEY, selectedEngine);
    syncEnginePanels();
    void loadModelsForCurrentEngine(false);
  });
  modelInput.addEventListener("input", () => {
    localStorage.setItem(`${STORAGE_MODEL_PREFIX}${selectedEngine}`, modelInput.value.trim());
    modelDropdown.hidden = false;
    renderModelDropdown(modelInput.value);
  });
  modelDropdownBtn.addEventListener("click", () => {
    modelDropdown.hidden = !modelDropdown.hidden;
    if (!modelDropdown.hidden) renderModelDropdown(modelInput.value);
  });
  modelRefreshBtn.addEventListener("click", () => void loadModelsForCurrentEngine(true));
  effortSelect.value = selectedEffort;
  effortSelect.addEventListener("change", () => {
    selectedEffort = effortSelect.value as ReasoningEffort;
    localStorage.setItem(STORAGE_EFFORT_KEY, selectedEffort);
  });
  document.addEventListener("click", (evt) => {
    if (!panelCli.contains(evt.target as Node)) {
      modelDropdown.hidden = true;
    }
  });

  // Setup: API Key
  apiBaseUrlInput.value = localStorage.getItem(STORAGE_API_URL_KEY) ?? "https://api.openai.com/v1";
  apiKeyInput.value = localStorage.getItem(STORAGE_API_KEY_KEY) ?? "";
  apiFormatSelect.value = selectedApiFormat;
  apiModelInput.value = localStorage.getItem(STORAGE_API_MODEL_KEY) ?? "";
  apiBaseUrlInput.addEventListener("change", () => localStorage.setItem(STORAGE_API_URL_KEY, apiBaseUrlInput.value.trim()));
  apiKeyInput.addEventListener("change", () => localStorage.setItem(STORAGE_API_KEY_KEY, apiKeyInput.value.trim()));
  apiFormatSelect.addEventListener("change", () => {
    selectedApiFormat = apiFormatSelect.value as ApiFormat;
    localStorage.setItem(STORAGE_API_FORMAT_KEY, selectedApiFormat);
  });
  apiModelInput.addEventListener("change", () => localStorage.setItem(STORAGE_API_MODEL_KEY, apiModelInput.value.trim()));
  apiProviderPills.addEventListener("click", (evt) => {
    const pill = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>(".mini-pill[data-url]");
    if (!pill) return;
    for (const p of apiProviderPills.querySelectorAll(".mini-pill")) p.classList.remove("active");
    pill.classList.add("active");
    apiBaseUrlInput.value = pill.dataset.url || "";
    const fmt = (pill.dataset.fmt as ApiFormat) || "chat_completions";
    apiFormatSelect.value = fmt;
    selectedApiFormat = fmt;
    localStorage.setItem(STORAGE_API_URL_KEY, apiBaseUrlInput.value);
    localStorage.setItem(STORAGE_API_FORMAT_KEY, fmt);
  });
  apiFetchModelsBtn.addEventListener("click", async () => {
    apiModelsStatus.textContent = "Fetching models...";
    try {
      const resp = await fetch("/api/api-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: apiBaseUrlInput.value.trim(),
          apiKey: apiKeyInput.value.trim(),
          apiFormat: selectedApiFormat,
        }),
      });
      const data = (await resp.json()) as { models?: string[]; error?: string };
      if (!resp.ok || !data.models) throw new Error(data.error || `HTTP ${resp.status}`);
      if (data.models.length > 0 && !apiModelInput.value.trim()) {
        apiModelInput.value = data.models[0];
        localStorage.setItem(STORAGE_API_MODEL_KEY, data.models[0]);
      }
      apiModelsStatus.textContent = `Found ${data.models.length} models (first: ${data.models[0] ?? "none"}).`;
    } catch (err) {
      apiModelsStatus.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  // Setup: Custom CLI
  customCliInput.value = localStorage.getItem(STORAGE_CUSTOM_CMD_KEY) ?? "";
  customCliInput.addEventListener("change", () => localStorage.setItem(STORAGE_CUSTOM_CMD_KEY, customCliInput.value.trim()));
  customStarterChips.addEventListener("click", (evt) => {
    const btn = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-cmd]");
    if (!btn) return;
    customCliInput.value = btn.dataset.cmd || "";
    localStorage.setItem(STORAGE_CUSTOM_CMD_KEY, customCliInput.value);
  });
  customTestBtn.addEventListener("click", async () => {
    customTestStatus.textContent = "Testing command...";
    try {
      const resp = await fetch("/api/test-cli", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: customCliInput.value.trim() }),
      });
      const data = (await resp.json()) as { ok?: boolean; output?: string };
      customTestStatus.textContent = data.ok ? `Ready: ${data.output}` : `Error: ${data.output}`;
    } catch (err) {
      customTestStatus.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  // Setup: MCP copy buttons
  mcpCopyUrl.addEventListener("click", () => copyText(`http://127.0.0.1:${activeMcpPort}/mcp`, "MCP URL"));
  mcpCopyJson.addEventListener("click", () => copyText(mcpStdioSnippet.textContent || "", "MCP JSON config"));
  mcpCopySkillStart.addEventListener("click", () => {
    const msg = `Connect to my OpenUI for PowerPoint MCP bridge at http://127.0.0.1:${activeMcpPort}/mcp. Read the skill file at ${skillPathText} (or GET http://127.0.0.1:${activeMcpPort}/api/skill). Then call wait_for_prompt in a loop and tell me clearly once you are actively listening so I can go back to PowerPoint and submit my prompt.`;
    copyText(msg, "Skill & Start-Listening instruction");
  });
  mcpCopyNudge.addEventListener("click", () => {
    const msg = `Are you still listening to my OpenUI for PowerPoint bridge at http://127.0.0.1:${activeMcpPort}/mcp? Call get_pending_prompts now and keep looping on wait_for_prompt until I'm done.`;
    copyText(msg, "Wake-Up Nudge");
  });

  // Preview: Category tabs, Preview All, Hopper, Flipper, Label Elements, Element Click
  styleCatTabs.addEventListener("click", (evt) => {
    const tab = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>(".mini-pill[data-cat]");
    if (!tab) return;
    for (const t of styleCatTabs.querySelectorAll(".mini-pill")) t.classList.remove("active");
    tab.classList.add("active");
    activeStyleCategory = (tab.dataset.cat ?? "all") as "all" | StyleCategory;
    renderStyleThumbGrid();
  });
  previewAllBtn.addEventListener("click", () => void previewAllStylesInPowerPoint());
  hopPrevBtn.addEventListener("click", () => void hopToStyleSection(activeHopIdx - 1));
  hopNextBtn.addEventListener("click", () => void hopToStyleSection(activeHopIdx + 1));

  previewPrevBtn.addEventListener("click", () => {
    previewSlideIdx = (previewSlideIdx + 3) % 4;
    renderBigPreviewSvg();
    if (isOfficeHost) {
      const targetIdx = activeSectionStartSlide() + previewSlideIdx;
      void driver.selectSlide?.(targetIdx);
      if (dirtySlideIndices.has(targetIdx) || showElementLabels) {
        void syncActivePreviewSlideOnly(targetIdx);
      }
    }
  });
  previewNextBtn.addEventListener("click", () => {
    previewSlideIdx = (previewSlideIdx + 1) % 4;
    renderBigPreviewSvg();
    if (isOfficeHost) {
      const targetIdx = activeSectionStartSlide() + previewSlideIdx;
      void driver.selectSlide?.(targetIdx);
      if (dirtySlideIndices.has(targetIdx) || showElementLabels) {
        void syncActivePreviewSlideOnly(targetIdx);
      }
    }
  });
  labelElementsToggle.addEventListener("change", () => {
    showElementLabels = labelElementsToggle.checked;
    renderBigPreviewSvg();
    schedulePreviewPowerPointSync("active-slide");
  });
  previewUndoBtn.addEventListener("click", () => {
    const snap = previewUndoStack.pop();
    if (!snap) return;
    previewedStyleId = snap.presetId;
    styleOverrides = { ...snap.overrides };
    if (hoppedStyles.length > 0 && snap.hopIdx >= 0 && snap.hopIdx < hoppedStyles.length) {
      activeHopIdx = snap.hopIdx;
      hoppedStyles[activeHopIdx].overrides = { ...styleOverrides };
      renderSectionHopper();
    }
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
    setStatus("Undid last style change.");
  });
  previewResetAllBtn.addEventListener("click", () => {
    if (!hasAnyStyleOverrides(styleOverrides)) return;
    pushUndoSnapshot();
    styleOverrides = {};
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
    setStatus("Reset all overrides for this style.");
  });
  stylePreviewSvg.addEventListener("click", (evt) => {
    const pin = (evt.target as HTMLElement | null)?.closest<SVGElement>(".anatomy-pin[data-element]");
    if (!pin) return;
    const elId = pin.dataset.element as PreviewElementId | undefined;
    if (!elId) return;
    selectedElement = elId;
    renderElementTuner();
    renderBigPreviewSvg();
    void syncSelectedElementHighlightToPowerPoint();
  });
  elementPresetPrev.addEventListener("click", () => cycleSelectedElement(-1));
  elementPresetNext.addEventListener("click", () => cycleSelectedElement(1));
  elementColorInput.addEventListener("input", () => {
    pushUndoSnapshot(`color:${selectedElement}`);
    const hex = elementColorInput.value.toUpperCase();
    if (selectedElement === "title") styleOverrides = { ...styleOverrides, customTitleColor: hex };
    else if (selectedElement === "subtitle") styleOverrides = { ...styleOverrides, customInk: hex };
    else if (selectedElement === "accent" || selectedElement === "chart") styleOverrides = { ...styleOverrides, customAccent: hex };
    else if (selectedElement === "surface") styleOverrides = { ...styleOverrides, customCardColor: hex };
    else styleOverrides = { ...styleOverrides, customCanvas: hex };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });
  elementColorReset.addEventListener("click", () => {
    pushUndoSnapshot();
    if (selectedElement === "title") styleOverrides = { ...styleOverrides, customTitleColor: undefined };
    else if (selectedElement === "subtitle") styleOverrides = { ...styleOverrides, customInk: undefined };
    else if (selectedElement === "accent" || selectedElement === "chart") styleOverrides = { ...styleOverrides, customAccent: undefined };
    else if (selectedElement === "surface") styleOverrides = { ...styleOverrides, customCardColor: undefined };
    else styleOverrides = { ...styleOverrides, customCanvas: undefined };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });

  // Preview: Palette & Font Carousels
  palettePrevBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    const idx = Math.max(0, COLOR_PALETTES.findIndex((p) => p.id === currentStyleConfig().palette.id));
    const next = COLOR_PALETTES[(idx - 1 + COLOR_PALETTES.length) % COLOR_PALETTES.length];
    styleOverrides = { ...styleOverrides, paletteId: next.id, customCanvas: undefined, customInk: undefined, customAccent: undefined };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });
  paletteNextBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    const idx = Math.max(0, COLOR_PALETTES.findIndex((p) => p.id === currentStyleConfig().palette.id));
    const next = COLOR_PALETTES[(idx + 1) % COLOR_PALETTES.length];
    styleOverrides = { ...styleOverrides, paletteId: next.id, customCanvas: undefined, customInk: undefined, customAccent: undefined };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });
  fontPrevBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    const idx = Math.max(0, TYP_IDS.indexOf(currentStyleConfig().typography.id));
    styleOverrides = {
      ...styleOverrides,
      typographyId: TYP_IDS[(idx - 1 + TYP_IDS.length) % TYP_IDS.length],
      customHeadingFont: undefined,
      customBodyFont: undefined,
      customMonoFont: undefined,
    };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });
  fontNextBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    const idx = Math.max(0, TYP_IDS.indexOf(currentStyleConfig().typography.id));
    styleOverrides = {
      ...styleOverrides,
      typographyId: TYP_IDS[(idx + 1) % TYP_IDS.length],
      customHeadingFont: undefined,
      customBodyFont: undefined,
      customMonoFont: undefined,
    };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
  });
  customPalApplyBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    const name = customPalName.value.trim() || "Custom Palette";
    const pal = registerCustomPalette({
      name,
      canvasLight: customPalCanvas.value,
      surface: customPalSurface.value,
      ink: customPalInk.value,
      accent: customPalAccent.value,
    });
    try {
      const existing = JSON.parse(localStorage.getItem(CUSTOM_PALETTES_KEY) || "[]") as unknown[];
      const filtered = (Array.isArray(existing) ? existing : []).filter(
        (x) => (x as { id?: string })?.id !== pal.id,
      );
      filtered.push({
        id: pal.id,
        name: pal.name,
        canvasLight: pal.canvasLight,
        surface: pal.surface,
        ink: pal.ink,
        accent: pal.accent,
      });
      localStorage.setItem(CUSTOM_PALETTES_KEY, JSON.stringify(filtered));
    } catch {
      // ignore storage errors
    }
    styleOverrides = {
      ...styleOverrides,
      paletteId: pal.id,
      customCanvas: undefined,
      customInk: undefined,
      customAccent: undefined,
      customCardColor: undefined,
      customTitleColor: undefined,
    };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
    setStatus(`Saved & applied custom palette "${pal.name}".`);
  });
  customFontApplyBtn.addEventListener("click", () => {
    const h = customFontHeading.value.trim();
    const b = customFontBody.value.trim();
    const m = customFontMono.value.trim();
    if (!h && !b && !m) {
      setStatus("Enter at least one font name (heading, body, or mono).");
      return;
    }
    pushUndoSnapshot();
    try {
      localStorage.setItem(CUSTOM_FONTS_KEY, JSON.stringify({ heading: h, body: b, mono: m }));
    } catch {
      // ignore storage errors
    }
    styleOverrides = {
      ...styleOverrides,
      customHeadingFont: h || undefined,
      customBodyFont: b || undefined,
      customMonoFont: m || undefined,
    };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
    setStatus(`Applied custom fonts (${h || "preset"} + ${b || "preset"}).`);
  });
  customFontResetBtn.addEventListener("click", () => {
    pushUndoSnapshot();
    customFontHeading.value = "";
    customFontBody.value = "";
    customFontMono.value = "";
    try {
      localStorage.removeItem(CUSTOM_FONTS_KEY);
    } catch {
      // ignore
    }
    styleOverrides = {
      ...styleOverrides,
      customHeadingFont: undefined,
      customBodyFont: undefined,
      customMonoFont: undefined,
    };
    persistActiveSectionOverrides();
    if (hoppedStyles.length > 0) renderSectionHopper();
    refreshPreviewAll();
    schedulePreviewPowerPointSync("active-slide");
    setStatus("Reset to preset font pairing.");
  });
  scanPptEditsBtn.addEventListener("click", () => {
    ignoreDetectedPptEdits = false;
    void scanPowerPointUserPreferences();
  });
  pptEditsIgnore.addEventListener("click", () => {
    ignoreDetectedPptEdits = true;
    pptEditsPill.hidden = true;
    userPrefsChips.innerHTML = "";
    userPrefsNote.textContent = "Ignoring detected PowerPoint edits for this run.";
    setStatus("Ignored detected PowerPoint edits for this run.");
  });
  syncStyleToggle.addEventListener("change", () => {
    syncStyleToPrompt = syncStyleToggle.checked;
    refreshSyncedStyleStrip();
  });

  // Generate
  slideCountPills.addEventListener("click", (evt) => {
    const pill = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>(".mini-pill[data-slide-count]");
    if (!pill) return;
    for (const p of slideCountPills.querySelectorAll(".mini-pill")) p.classList.remove("active");
    pill.classList.add("active");
    const raw = pill.dataset.slideCount;
    requestedSlideCount = raw === "auto" ? "auto" : Number(raw);
  });
  clarifyBackBtn.addEventListener("click", () => {
    if (!clarifyReview.hidden && clarifyQaItems.length > 0) {
      renderClarifyQuestionView(clarifyQaItems.length - 1);
      return;
    }
    if (clarifyActiveIdx > 0) {
      renderClarifyQuestionView(clarifyActiveIdx - 1);
    }
  });
  clarifyCustomSend.addEventListener("click", () => {
    const txt = clarifyCustomInput.value.trim();
    if (!txt) return;
    clarifyCustomInput.value = "";
    if (pendingMcpQuestionId) {
      void submitMcpQuestionAnswer(txt);
      return;
    }
    const item = clarifyQaItems[clarifyActiveIdx];
    if (item) {
      item.answer = txt;
      clarifyQaItems = clarifyQaItems.slice(0, clarifyActiveIdx + 1);
      clarifyHistory = [];
      for (const qa of clarifyQaItems) {
        clarifyHistory.push({ role: "assistant", text: qa.question });
        if (qa.answer) clarifyHistory.push({ role: "user", text: qa.answer });
      }
      clarifyPendingBrief = undefined;
      clarifyPendingSummary = "";
    } else {
      clarifyHistory.push({ role: "user", text: txt });
    }
    void runClarifyTurn();
  });
  clarifyConfirmBtn.addEventListener("click", () => {
    lockedBrief = clarifyPendingBrief ?? {};
    lockedBriefSummary = clarifyPendingSummary || "Intent confirmed.";
    lockedBriefPrompt = clarifyBasePrompt || agentPromptInput.value.trim();
    lockedBriefPill.hidden = false;
    lockedBriefText.textContent = lockedBriefSummary;
    clarifyCard.hidden = true;
    void sendGenerationPrompt(lockedBriefPrompt);
  });
  clarifySkipBtn.addEventListener("click", () => {
    clarifyCard.hidden = true;
    void sendGenerationPrompt(agentPromptInput.value);
  });
  lockedBriefClear.addEventListener("click", () => {
    lockedBrief = undefined;
    lockedBriefPrompt = "";
    lockedBriefSummary = "";
    lockedBriefPill.hidden = true;
  });
  generateBtn.addEventListener("click", () => {
    const prompt = agentPromptInput.value.trim();
    if (!prompt) {
      setStatus("Describe what your presentation should cover first.");
      return;
    }
    if (selectedEngine === "mcp" || (lockedBrief && lockedBriefPrompt === prompt)) {
      void sendGenerationPrompt(prompt);
      return;
    }
    clarifyHistory = [];
    clarifyQaItems = [];
    clarifyActiveIdx = 0;
    clarifyPendingBrief = undefined;
    clarifyPendingSummary = "";
    clarifyBasePrompt = prompt;
    void runClarifyTurn();
  });
  progressCancelBtn.addEventListener("click", () => {
    void fetch("/api/cancel", { method: "POST" });
    setStatus("Stopping generation...");
  });

  // Feedback Tuner & Submit
  fbStyleSelect.addEventListener("change", () => {
    const preset = STYLE_PRESETS.find((p) => p.id === fbStyleSelect.value);
    if (!preset) return;
    fbStyleOverrides = { ...fbStyleOverrides, presetId: preset.id };
    appendFeedbackLine(`Switch visual style to "${preset.name}".`);
  });
  const shiftFbPalette = (delta: number) => {
    fbPaletteIdx = (fbPaletteIdx + delta + COLOR_PALETTES.length) % COLOR_PALETTES.length;
    const p = COLOR_PALETTES[fbPaletteIdx];
    fbPaletteName.textContent = p.name;
    fbStyleOverrides = { ...fbStyleOverrides, paletteId: p.id };
    appendFeedbackLine(`Change color palette to "${p.name}" (canvas ${p.canvasLight}, ink ${p.ink}, accent ${p.accent}).`);
  };
  fbPalettePrev.addEventListener("click", () => shiftFbPalette(-1));
  fbPaletteNext.addEventListener("click", () => shiftFbPalette(1));
  const shiftFbFont = (delta: number) => {
    fbFontIdx = (fbFontIdx + delta + TYP_IDS.length) % TYP_IDS.length;
    const f = TYPOGRAPHY_PAIRINGS[TYP_IDS[fbFontIdx]];
    fbFontName.textContent = `${f.headingFont} + ${f.bodyFont}`;
    fbStyleOverrides = { ...fbStyleOverrides, typographyId: f.id };
    appendFeedbackLine(`Change font palette to ${f.headingFont} headings + ${f.bodyFont} body.`);
  };
  fbFontPrev.addEventListener("click", () => shiftFbFont(-1));
  fbFontNext.addEventListener("click", () => shiftFbFont(1));
  fbElementApplyBtn.addEventListener("click", () => {
    const el = fbElementSelect.value;
    const hex = fbElementColor.value.toUpperCase();
    const labelMap: Record<string, string> = {
      accent: "accent bar & marks",
      title: "title text",
      surface: "surface cards",
      margin: "slide background",
      subtitle: "body text ink",
    };
    if (el === "accent") fbStyleOverrides = { ...fbStyleOverrides, customAccent: hex };
    else if (el === "title") fbStyleOverrides = { ...fbStyleOverrides, customTitleColor: hex };
    else if (el === "surface") fbStyleOverrides = { ...fbStyleOverrides, customCardColor: hex };
    else if (el === "margin") fbStyleOverrides = { ...fbStyleOverrides, customCanvas: hex };
    else fbStyleOverrides = { ...fbStyleOverrides, customInk: hex };
    appendFeedbackLine(`Set ${labelMap[el] || el} color to ${hex}.`);
  });
  feedbackSendBtn.addEventListener("click", () => {
    const fb = feedbackPrompt.value.trim();
    if (!fb) {
      setStatus("Describe what you'd like changed in Feedback first.");
      return;
    }
    const mergedPatch: StylePatchPayload = {
      ...effectiveStylePatch(previewedStyleId),
      ...fbStyleOverrides,
    };
    void sendGenerationPrompt(fb, mergedPatch);
  });

  // Advanced Drawer
  brandSearchInput.addEventListener("input", renderBrandPills);
  designMdApplyBtn.addEventListener("click", () => {
    const md = designMdInput.value.trim();
    if (!md) return;
    const imported = parseDesignMd(md);
    registerCustomDesignPreset(imported.preset, imported.palette);
    previewedStyleId = imported.preset.id;
    styleOverrides = {};
    initFeedbackTuners();
    renderStyleThumbGrid();
    refreshPreviewAll();
    designMdStatus.textContent = `Applied: ${imported.summary}`;
  });
  copySkillBtn.addEventListener("click", () => {
    void fetch("/api/skill")
      .then((r) => r.json())
      .then((d: { content?: string }) => copyText(d.content || "", "SKILL.md"));
  });
  deckClearBtn.addEventListener("click", () => {
    void driver.clearOpenUIShapes().then(() => {
      previewSection.hidden = true;
      feedbackSection.hidden = true;
      lastGeneratedSource = "";
      setStatus("Cleared slides.");
    });
  });
  rawRenderBtn.addEventListener("click", () => {
    const src = rawSource.value.trim();
    if (!src) return;
    lastGeneratedSource = src;
    void renderOpenUiSource(src, "replace", true, undefined, true).then(() => renderSlideThumbStrip(src));
  });
  iconSearchInput.addEventListener("input", () => void refreshIcons());
  iconLibrarySelect.addEventListener("change", () => void refreshIcons());
}

async function init(): Promise<void> {
  loadSavedCustomBrandAssets();
  bindEvents();
  updateMcpSnippets();
  syncEnginePanels();
  initFeedbackTuners();
  renderStyleThumbGrid();
  refreshPreviewAll();
  void preloadDefaultIcons().then(() => {
    renderStyleThumbGrid();
    refreshPreviewAll();
  });
  void loadBrandCatalog();
  void refreshIcons();

  if (typeof Office !== "undefined" && typeof Office.onReady === "function") {
    try {
      const info = await Office.onReady();
      if (info?.host === Office.HostType.PowerPoint) {
        isOfficeHost = true;
        driver = new OfficePowerPointDriver();
        renderer = new StreamingDeckRenderer({ driver, style: currentStyleConfig() });
      }
    } catch {
      // stay on mock driver
    }
  }

  connectBridgeSse();
  switchWindow("setup");
}

void init();
