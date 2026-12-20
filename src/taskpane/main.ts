import "./styles.css";
import type {
  EngineDetectionResult,
  EngineModelsResult,
  GrillTurnMessage,
  LocalEngineId,
  ReasoningEffort,
  ResolvedEngineId,
} from "../bridge/cliRunner.ts";
import type {
  BridgeEvent,
  PromptWorkflowMode,
  StylePatchPayload,
} from "../bridge/mcpHandler.ts";
import type { DeckRecommendation } from "../bridge/slideAssembler.ts";
import { ANAZAO_BOARD_DECK } from "../demo/anazaoDeck.ts";
import type { InteractiveControlSpec } from "../layout/slideLayout.ts";
import {
  buildSectionDescriptors,
  buildVersionGallery,
  composeApprovedDeck,
  type SlideSelection,
  type VersionGalleryPlan,
  type VersionSpecInput,
} from "../layout/versionGallery.ts";
import { StreamingDeckRenderer, type RenderStatus } from "../renderer/deckRenderer.ts";
import {
  MockPowerPointDriver,
  OfficePowerPointDriver,
  type PowerPointDriver,
  type PresentationSnapshot,
} from "../renderer/powerpointAdapter.ts";
import { parseDesignMd } from "../themes/designMdParser.ts";
import {
  buildBoldKitBadgeSvg,
  buildStandaloneRoughEmphasisSvg,
  type BoldKitBadgeKind,
  type RoughEmphasisType,
} from "../renderer/sketchSvg.ts";
import {
  COLOR_PALETTES,
  STYLE_ERAS,
  STYLE_PRESETS,
  registerCustomDesignPreset,
  resolveStyleConfig,
  type StyleCategory,
  type StyleEraId,
} from "../themes/designSystems.ts";
import { parseStyleOverridePrompt } from "../themes/styleOverrideParser.ts";
import {
  ELEMENT_VOCABULARY,
  PREVIEW_SLIDE_LABELS,
  buildPreviewSlides,
  describeStyleAnatomy,
} from "../themes/styleSpec.ts";
import { renderIconSvg, searchIcons, type IconLibraryId } from "./iconCatalog.ts";
import { renderMascotSvg } from "./mascot.ts";
import { renderSlideSvg } from "./svgPreview.ts";

const STORAGE_AUTH_KEY = "openui_ppt_mcp_authorized";
const STORAGE_ENGINE_KEY = "openui_ppt_engine";
const STORAGE_CUSTOM_CMD_KEY = "openui_ppt_custom_cmd";
const STORAGE_MODEL_PREFIX = "openui_ppt_model_";
const STORAGE_EFFORT_KEY = "openui_ppt_effort";
const STORAGE_API_URL_KEY = "openui_ppt_api_base_url";
const STORAGE_API_KEY_KEY = "openui_ppt_api_key";
const STORAGE_CATALOG_URL_KEY = "openui_ppt_catalog_url";

const MCP_STDIO_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      "openui-powerpoint": {
        command: "node",
        args: ["C:/Users/Godfrey Prince/openui-for-powerpoint/mcp-stdio.mjs"],
      },
    },
  },
  null,
  2,
);

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Masthead & Onboarding
const mastheadMascot = getEl<HTMLButtonElement>("masthead-mascot");
const streamMascot = getEl<HTMLSpanElement>("stream-mascot");
const statusDot = getEl<HTMLSpanElement>("status-dot");
const connectionText = getEl<HTMLSpanElement>("connection-text");
const toggleSetupBtn = getEl<HTMLButtonElement>("toggle-setup");

const onboardingView = getEl<HTMLElement>("onboarding-view");
const onboardPermission = getEl<HTMLDivElement>("onboard-permission");
const allowMcpBtn = getEl<HTMLButtonElement>("allow-mcp-btn");
const onboardAgent = getEl<HTMLDivElement>("onboard-agent");
const detectedEnginesNote = getEl<HTMLDivElement>("detected-engines-note");
const mcpUrlEl = getEl<HTMLElement>("mcp-url");
const mcpCopyUrlBtn = getEl<HTMLButtonElement>("mcp-copy-url");
const mcpStdioSnippet = getEl<HTMLPreElement>("mcp-stdio-snippet");
const mcpCopyJsonBtn = getEl<HTMLButtonElement>("mcp-copy-json");
const agentWaitLine = getEl<HTMLDivElement>("agent-wait-line");
const onboardCopySkillBtn = getEl<HTMLButtonElement>("onboard-copy-skill-btn");
const enterWorkspaceBtn = getEl<HTMLButtonElement>("enter-workspace-btn");
const skipOnboardingBtn = getEl<HTMLButtonElement>("skip-onboarding-btn");

// Wizard Chrome
const workspaceView = getEl<HTMLElement>("workspace-view");
const wizardStepper = getEl<HTMLElement>("wizard-stepper");
const wizardPrevBtn = getEl<HTMLButtonElement>("wizard-prev-btn");
const wizardNextBtn = getEl<HTMLButtonElement>("wizard-next-btn");
const wizardStepCounter = getEl<HTMLSpanElement>("wizard-step-counter");
const statusLine = getEl<HTMLDivElement>("status-line");

const stepPanes: Record<1 | 2 | 3 | 4, HTMLElement> = {
  1: getEl<HTMLElement>("step-1"),
  2: getEl<HTMLElement>("step-2"),
  3: getEl<HTMLElement>("step-3"),
  4: getEl<HTMLElement>("step-4"),
};

// Step 1
const engineSelect = getEl<HTMLSelectElement>("engine-select");
const apiConfigRow = getEl<HTMLDivElement>("api-config-row");
const apiProviderPills = getEl<HTMLDivElement>("api-provider-pills");
const apiBaseUrlInput = getEl<HTMLInputElement>("api-base-url");
const apiKeyInput = getEl<HTMLInputElement>("api-key-input");
const modelRow = getEl<HTMLDivElement>("model-row");
const modelInput = getEl<HTMLInputElement>("model-input");
const modelDropdownBtn = getEl<HTMLButtonElement>("model-dropdown-btn");
const modelRefreshBtn = getEl<HTMLButtonElement>("model-refresh-btn");
const modelDropdown = getEl<HTMLDivElement>("model-dropdown");
const effortSelect = getEl<HTMLSelectElement>("effort-select");
const customCliRow = getEl<HTMLDivElement>("custom-cli-row");
const customCliInput = getEl<HTMLInputElement>("custom-cli-input");
const agentPromptInput = getEl<HTMLTextAreaElement>("agent-prompt");
const lockedBriefPill = getEl<HTMLDivElement>("locked-brief-pill");
const lockedBriefText = getEl<HTMLSpanElement>("locked-brief-text");
const clearBriefBtn = getEl<HTMLButtonElement>("clear-brief-btn");
const startGrillBtn = getEl<HTMLButtonElement>("start-grill-btn");
const quickEditBtn = getEl<HTMLButtonElement>("quick-edit-btn");

const questionSheet = getEl<HTMLElement>("question-sheet");
const questionStepEl = getEl<HTMLSpanElement>("question-step");
const questionGenerateNowBtn = getEl<HTMLButtonElement>("question-generate-now");
const questionCancelBtn = getEl<HTMLButtonElement>("question-cancel");
const grillTranscriptEl = getEl<HTMLDivElement>("grill-transcript");
const questionTextEl = getEl<HTMLParagraphElement>("question-text");
const questionOptionsEl = getEl<HTMLDivElement>("question-options");
const questionCustomInput = getEl<HTMLInputElement>("question-custom-input");
const questionCustomSubmit = getEl<HTMLButtonElement>("question-custom-submit");

// Step 2
const modeSingleBtn = getEl<HTMLButtonElement>("mode-single-btn");
const modeMultiBtn = getEl<HTMLButtonElement>("mode-multi-btn");
const slideCountPills = getEl<HTMLDivElement>("slide-count-pills");
const multiVersionBar = getEl<HTMLDivElement>("multi-version-bar");
const exploreCountInput = getEl<HTMLInputElement>("explore-count-input");
const selectedStylesCount = getEl<HTMLSpanElement>("selected-styles-count");
const styleCatTabs = getEl<HTMLDivElement>("style-cat-tabs");
const stylePickerChips = getEl<HTMLDivElement>("style-picker-chips");
const eraSelect = getEl<HTMLSelectElement>("era-select");
const paletteSelect = getEl<HTMLSelectElement>("palette-select");
const invertDarkBtn = getEl<HTMLButtonElement>("invert-dark-btn");
const vocabChips = getEl<HTMLDivElement>("vocab-chips");
const brandSearchInput = getEl<HTMLInputElement>("brand-search");
const brandPillsEl = getEl<HTMLDivElement>("brand-pills");
const brandCountEl = getEl<HTMLSpanElement>("brand-count");
const catalogUrlInput = getEl<HTMLInputElement>("catalog-url-input");
const stampButtonsEl = getEl<HTMLDivElement>("stamp-buttons");
const stampStatusEl = getEl<HTMLSpanElement>("stamp-status");
const previewStyleName = getEl<HTMLSpanElement>("preview-style-name");
const previewPrevBtn = getEl<HTMLButtonElement>("preview-prev-btn");
const previewSlideLabel = getEl<HTMLSpanElement>("preview-slide-label");
const previewNextBtn = getEl<HTMLButtonElement>("preview-next-btn");
const anatomyToggle = getEl<HTMLInputElement>("anatomy-toggle");
const stylePreviewSvg = getEl<HTMLDivElement>("style-preview-svg");
const styleAnatomySpec = getEl<HTMLDivElement>("style-anatomy-spec");
const styleOverrideInput = getEl<HTMLInputElement>("style-override-input");
const styleOverrideApplyBtn = getEl<HTMLButtonElement>("style-override-apply");
const styleOverrideResetBtn = getEl<HTMLButtonElement>("style-override-reset");
const styleOverrideStatus = getEl<HTMLDivElement>("style-override-status");

const designMdInput = getEl<HTMLTextAreaElement>("design-md-input");
const designMdApplyBtn = getEl<HTMLButtonElement>("design-md-apply");
const copySkillBtn = getEl<HTMLButtonElement>("copy-skill-btn");
const designMdStatus = getEl<HTMLDivElement>("design-md-status");
const sampleStreamBtn = getEl<HTMLButtonElement>("sample-stream-btn");
const sample5Btn = getEl<HTMLButtonElement>("sample-5-btn");
const deckClearBtn = getEl<HTMLButtonElement>("deck-clear-btn");
const iconSearchInput = getEl<HTMLInputElement>("icon-search");
const iconLibrarySelect = getEl<HTMLSelectElement>("icon-library");
const iconGrid = getEl<HTMLDivElement>("icon-grid");
const iconStatus = getEl<HTMLSpanElement>("icon-status");
const rawSource = getEl<HTMLTextAreaElement>("raw-source");
const rawRenderBtn = getEl<HTMLButtonElement>("raw-render");
const streamState = getEl<HTMLSpanElement>("stream-state");

// Step 3
const thesisCard = getEl<HTMLDivElement>("thesis-card");
const thesisText = getEl<HTMLParagraphElement>("thesis-text");
const progressBarRow = getEl<HTMLDivElement>("progress-bar-row");
const progressLabel = getEl<HTMLSpanElement>("progress-label");
const progressCancelBtn = getEl<HTMLButtonElement>("progress-cancel-btn");
const planChecklistEl = getEl<HTMLDivElement>("plan-checklist");
const thoughtStreamEl = getEl<HTMLPreElement>("thought-stream");
const errorBox = getEl<HTMLDivElement>("error-box");
const curatorSection = getEl<HTMLElement>("curator-section");
const curatorHeading = getEl<HTMLSpanElement>("curator-heading");
const curatorDiscardBtn = getEl<HTMLButtonElement>("curator-discard-all");
const versionListEl = getEl<HTMLDivElement>("version-list");
const toggleMixBtn = getEl<HTMLButtonElement>("toggle-mix-btn");
const mixPanel = getEl<HTMLDivElement>("mix-panel");
const mixSlotsEl = getEl<HTMLDivElement>("mix-slots");
const applyMixBtn = getEl<HTMLButtonElement>("apply-mix-btn");
const previewSection = getEl<HTMLElement>("preview-section");
const previewCount = getEl<HTMLSpanElement>("preview-count");
const previewStrip = getEl<HTMLDivElement>("preview-strip");
const dialogueDetails = getEl<HTMLDetailsElement>("dialogue-details");
const promptFeed = getEl<HTMLDivElement>("prompt-feed");

// Step 4
const refineAdjustLookBtn = getEl<HTMLButtonElement>("refine-adjust-look-btn");
const refineOverview = getEl<HTMLElement>("refine-overview");
const refineCount = getEl<HTMLSpanElement>("refine-count");
const refinePreviewStrip = getEl<HTMLDivElement>("refine-preview-strip");
const actionsSection = getEl<HTMLElement>("actions-section");
const actionsList = getEl<HTMLDivElement>("actions-list");
const visualQaBtn = getEl<HTMLButtonElement>("visual-qa-btn");
const visualQaResults = getEl<HTMLDivElement>("visual-qa-results");
const getRecommendationsBtn = getEl<HTMLButtonElement>("get-recommendations-btn");
const recommendStatus = getEl<HTMLDivElement>("recommend-status");
const recommendationsList = getEl<HTMLDivElement>("recommendations-list");
const elementChips = getEl<HTMLDivElement>("element-chips");
const refinePrompt = getEl<HTMLTextAreaElement>("refine-prompt");
const refineSendBtn = getEl<HTMLButtonElement>("refine-send-btn");

// State
type WizardStep = 1 | 2 | 3 | 4;

interface LiveGrillState {
  originalPrompt: string;
  history: GrillTurnMessage[];
}

let driver: PowerPointDriver = new MockPowerPointDriver();
let powerPointConnected = false;
let bridgeAvailable = false;
let agentConnected = false;
let bridgeSource: EventSource | null = null;
let renderer: StreamingDeckRenderer;
let activeStreamTimer: ReturnType<typeof setTimeout> | null = null;
let streamSource = "";
let streamOffset = 0;

let currentStep: WizardStep = 1;
const visitedSteps = new Set<WizardStep>([1]);
let versionMode: "single" | "multi" = "single";
let requestedSlideCount: number | "auto" = "auto";
let activeStyleCategory: "all" | StyleCategory = "all";
let previewedStyleId = "burn-the-chat";
let previewSlideIdx = 0;
let showAnatomy = false;
let styleOverrides: StylePatchPayload = {};
let styleOverrideNotes = "";
let stylePatch: StylePatchPayload = { presetId: "burn-the-chat" };

let selectedExploreCount = 3;
let selectedStyleIds: string[] = [
  "burn-the-chat",
  "teenage-engineering",
  "risograph-zine",
];
let lastUserGoalPrompt = "";
let lockedBrief: Record<string, string> | undefined;
let lockedBriefTranscript = "";
let lockedBriefSummary = "";

let selectedEngine: LocalEngineId =
  (localStorage.getItem(STORAGE_ENGINE_KEY) as LocalEngineId | null) || "auto";
let selectedEffort: ReasoningEffort =
  (localStorage.getItem(STORAGE_EFFORT_KEY) as ReasoningEffort | null) || "high";
let detectedDefaultEngine: ResolvedEngineId = "mcp";
let availableModels: string[] = [];

let lastActionLabel = "";
let activeGallery: VersionGalleryPlan | null = null;
let galleryAbortController: AbortController | null = null;
let activeAgentQuestionId: string | null = null;
let liveGrillState: LiveGrillState | null = null;
let liveStreamPromptId: string | null = null;
let liveStreamResetPromise: Promise<void> | null = null;

function effectiveStylePatch(presetId = previewedStyleId): StylePatchPayload {
  return {
    presetId,
    ...styleOverrides,
  };
}

function updateWizardDock(): void {
  wizardPrevBtn.disabled = currentStep === 1;
  wizardStepCounter.textContent = `${currentStep} / 4`;
  if (currentStep === 1) {
    wizardNextBtn.textContent = "Look & Style →";
  } else if (currentStep === 2) {
    if (versionMode === "multi") {
      const count = selectedStyleIds.length > 0 ? selectedStyleIds.length : selectedExploreCount;
      wizardNextBtn.textContent = `Generate ${count} Styles →`;
    } else {
      wizardNextBtn.textContent = "Generate Deck →";
    }
  } else if (currentStep === 3) {
    wizardNextBtn.textContent = "Refine →";
  } else {
    wizardNextBtn.textContent = "New Deck ↺";
  }

  for (const pill of wizardStepper.querySelectorAll<HTMLButtonElement>(".step-pill")) {
    const s = Number(pill.dataset.step) as WizardStep;
    pill.classList.toggle("active", s === currentStep);
    pill.classList.toggle("visited", visitedSteps.has(s) && s !== currentStep);
  }
}

function goToStep(step: WizardStep, direction?: "left" | "right"): void {
  const dir = direction ?? (step >= currentStep ? "right" : "left");
  currentStep = step;
  visitedSteps.add(step);

  for (const s of [1, 2, 3, 4] as WizardStep[]) {
    const pane = stepPanes[s];
    const active = s === step;
    pane.hidden = !active;
    pane.classList.remove("enter-right", "enter-left");
    if (active) {
      // Force reflow so directional slide triggers crisply on every step change
      void pane.offsetWidth;
      pane.classList.add(dir === "right" ? "enter-right" : "enter-left");
    }
  }

  if (step === 2) {
    refreshStep2Preview();
  }
  updateWizardDock();
}

function syncStyleModeUI(): void {
  modeSingleBtn.classList.toggle("active", versionMode === "single");
  modeMultiBtn.classList.toggle("active", versionMode === "multi");
  multiVersionBar.hidden = versionMode !== "multi";
  const count = selectedStyleIds.length > 0 ? selectedStyleIds.length : selectedExploreCount;
  selectedStylesCount.textContent = `${count} style${count === 1 ? "" : "s"}`;
  renderStylePickerChips();
  updateWizardDock();
}

function renderStylePickerChips(): void {
  stylePickerChips.innerHTML = "";
  const presets =
    activeStyleCategory === "all"
      ? STYLE_PRESETS
      : STYLE_PRESETS.filter((p) => p.category === activeStyleCategory);

  for (const p of presets) {
    const cfg = resolveStyleConfig({ presetId: p.id });
    const btn = document.createElement("button");
    btn.type = "button";
    const isMultiSelected = versionMode === "multi" && selectedStyleIds.includes(p.id);
    const isSingleSelected = versionMode === "single" && previewedStyleId === p.id;
    const isPreview = previewedStyleId === p.id;
    btn.className = [
      "style-chip",
      isMultiSelected || isSingleSelected ? "active" : "",
      isPreview ? "previewing" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const dot = document.createElement("i");
    dot.style.background = cfg.palette.accent;
    btn.appendChild(dot);
    btn.appendChild(
      document.createTextNode(p.name.replace(/\s*\(.*?\)\s*/g, "").slice(0, 22)),
    );
    btn.title = `${p.name} — ${p.tagline}`;
    btn.addEventListener("click", () => {
      previewedStyleId = p.id;
      if (versionMode === "multi") {
        if (selectedStyleIds.includes(p.id)) {
          if (selectedStyleIds.length > 1) {
            selectedStyleIds = selectedStyleIds.filter((id) => id !== p.id);
          }
        } else {
          selectedStyleIds = [...selectedStyleIds, p.id];
        }
        selectedExploreCount = selectedStyleIds.length;
        exploreCountInput.value = String(selectedExploreCount);
      }
      applyStyleUpdate(effectiveStylePatch(p.id), false);
      syncStyleModeUI();
      refreshStep2Preview();
    });
    stylePickerChips.appendChild(btn);
  }
}

function refreshStep2Preview(): void {
  const cfg = resolveStyleConfig(effectiveStylePatch(previewedStyleId));
  const slides = buildPreviewSlides(cfg);
  if (slides.length === 0) return;
  previewSlideIdx = Math.max(0, Math.min(slides.length - 1, previewSlideIdx));
  const slide = slides[previewSlideIdx];
  const anatomy = describeStyleAnatomy(cfg);

  previewStyleName.textContent = anatomy.name.replace(/\s*\(.*?\)\s*/g, "");
  previewSlideLabel.textContent = `${previewSlideIdx + 1}/${slides.length} · ${PREVIEW_SLIDE_LABELS[previewSlideIdx] ?? "Slide"}`;
  stylePreviewSvg.innerHTML = renderSlideSvg(slide, { showAnatomy, style: cfg });

  const swatchRow = `
    <div class="spec-summary-row">
      <div class="spec-swatches" title="Canvas, Surface, Ink, Accent">
        <span class="spec-swatch" style="background:${anatomy.canvasDark}"></span>
        <span class="spec-swatch" style="background:${anatomy.canvasLight}"></span>
        <span class="spec-swatch" style="background:${anatomy.ink}"></span>
        <span class="spec-swatch" style="background:${anatomy.accent}"></span>
        <span class="spec-swatch" style="background:${anatomy.chartMuted}"></span>
      </div>
      <span><strong>${escapeHtml(anatomy.headingFont)}</strong> · ${anatomy.marginX}pt margins</span>
    </div>
  `;

  if (!showAnatomy) {
    styleAnatomySpec.innerHTML = `${swatchRow}<div class="muted-meta">${escapeHtml(anatomy.tagline)} — toggle <strong>X-Ray</strong> to inspect every element default.</div>`;
    return;
  }

  styleAnatomySpec.innerHTML = `
    ${swatchRow}
    <div class="spec-grid">
      <div class="spec-cell">
        <span class="spec-key">Palette</span>
        <span class="spec-val">${escapeHtml(anatomy.canvasLight)} / ${escapeHtml(anatomy.canvasDark)} · Accent ${escapeHtml(anatomy.accent)}</span>
      </div>
      <div class="spec-cell">
        <span class="spec-key">Polarity</span>
        <span class="spec-val">${escapeHtml(anatomy.polarityLabel)}</span>
      </div>
      <div class="spec-cell">
        <span class="spec-key">Typography</span>
        <span class="spec-val">${escapeHtml(anatomy.headingFont)} (${escapeHtml(anatomy.headingWeight)}) + ${escapeHtml(anatomy.bodyFont)}</span>
      </div>
      <div class="spec-cell">
        <span class="spec-key">Whitespace</span>
        <span class="spec-val">${anatomy.marginX}pt margin · ${anatomy.gapY}pt vertical gap</span>
      </div>
      <div class="spec-cell full">
        <span class="spec-key">Organization &amp; Geometry</span>
        <span class="spec-val">${escapeHtml(anatomy.compositionLabel)} — ${escapeHtml(anatomy.surfaceLabel)}. ${escapeHtml(anatomy.shadowRule)}.</span>
      </div>
      <div class="spec-cell full">
        <span class="spec-key">Era · Corners · Shadow · Sketch</span>
        <span class="spec-val">${escapeHtml(anatomy.eraName)} · ${anatomy.cornerRadiusPt}pt radius · ${anatomy.shadowOffsetPt}pt shadow · roughness ${anatomy.sketchRoughness} · mark: ${escapeHtml(anatomy.emphasisMark)}</span>
      </div>
      <div class="spec-cell full">
        <span class="spec-key">Charts &amp; Tables</span>
        <span class="spec-val">${escapeHtml(anatomy.chartRule)}${anatomy.chartSeries ? ` (5-series: ${anatomy.chartSeries.slice(0, 3).join(", ")}…)` : ""}. Table: ${escapeHtml(anatomy.tableRule)}.</span>
      </div>
      <div class="spec-cell full">
        <span class="spec-key">Content Voice</span>
        <span class="spec-val">${escapeHtml(anatomy.contentVoice)}</span>
      </div>
    </div>
  `;
}

function applyNaturalStyleOverride(): void {
  const raw = styleOverrideInput.value.trim();
  if (!raw) {
    styleOverrideStatus.textContent = "Describe a tweak (e.g. 'ivory background, emerald accent, airy whitespace').";
    return;
  }
  const currentCfg = resolveStyleConfig(effectiveStylePatch(previewedStyleId));
  const parsed = parseStyleOverridePrompt(raw, currentCfg);
  if (parsed.appliedSummary.length === 0) {
    styleOverrideNotes = styleOverrideNotes ? `${styleOverrideNotes}; ${raw}` : raw;
    styleOverrideStatus.textContent = "Saved as agent design direction (no direct token override matched).";
    styleOverrideResetBtn.hidden = false;
    return;
  }
  if (parsed.patch.presetId) {
    previewedStyleId = parsed.patch.presetId;
  }
  const { presetId: _ignore, ...overridesOnly } = parsed.patch;
  styleOverrides = { ...styleOverrides, ...overridesOnly };
  styleOverrideNotes = styleOverrideNotes ? `${styleOverrideNotes}; ${raw}` : raw;
  styleOverrideResetBtn.hidden = false;
  styleOverrideStatus.textContent = `Applied: ${parsed.appliedSummary.join(" · ")}`;
  applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
  renderStylePickerChips();
  refreshStep2Preview();
}

let mascotResetTimer: ReturnType<typeof setTimeout> | null = null;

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
    }, 1050);
  }
}

function showProgressBar(label: string): void {
  progressBarRow.hidden = false;
  progressLabel.textContent = label;
  setMascotMood("working");
}

function hideProgressBar(): void {
  progressBarRow.hidden = true;
  progressLabel.textContent = "";
  thoughtStreamEl.hidden = true;
  thoughtStreamEl.textContent = "";
  if (mastheadMascot.dataset.mood === "working") {
    setMascotMood("idle");
  }
}

function updateThoughtStream(thought?: string): void {
  if (!thought || !thought.trim()) return;
  thoughtStreamEl.hidden = false;
  thoughtStreamEl.textContent = thought.trim();
  thoughtStreamEl.scrollTop = thoughtStreamEl.scrollHeight;
}

function renderPlanChecklist(
  plan?: string[],
  completedSlides = 0,
  thesis?: string,
  slideRoles?: string[],
): void {
  if (thesis && thesis.trim()) {
    thesisCard.hidden = false;
    thesisText.textContent = thesis.trim();
  }
  if (!plan || plan.length === 0) {
    planChecklistEl.hidden = true;
    planChecklistEl.innerHTML = "";
    return;
  }
  planChecklistEl.hidden = false;
  planChecklistEl.innerHTML = "";
  plan.forEach((step, idx) => {
    const row = document.createElement("div");
    const isDone = idx < completedSlides;
    const isActive = idx === completedSlides;
    row.className = isDone
      ? "plan-step done"
      : isActive
        ? "plan-step active"
        : "plan-step";
    const marker = isDone ? "✓" : isActive ? "●" : "○";
    const textSpan = document.createElement("span");
    textSpan.textContent = `${marker} ${String(idx + 1).padStart(2, "0")} ${step}`;
    row.appendChild(textSpan);
    if (slideRoles?.[idx]) {
      const roleSpan = document.createElement("span");
      roleSpan.className = "plan-role-tag";
      roleSpan.textContent = slideRoles[idx].replace(/data-narrative-|hero-bento-/g, "");
      row.appendChild(roleSpan);
    }
    if (isDone) {
      row.title = `Click to focus Slide ${idx + 1} in PowerPoint`;
      row.addEventListener("click", () => void renderer.selectSlide(idx));
    }
    planChecklistEl.appendChild(row);
  });
}

function renderGrillTranscript(history: GrillTurnMessage[]): void {
  if (history.length === 0) {
    grillTranscriptEl.hidden = true;
    grillTranscriptEl.innerHTML = "";
    return;
  }
  grillTranscriptEl.hidden = false;
  grillTranscriptEl.innerHTML = "";
  for (const msg of history) {
    const bubble = document.createElement("div");
    bubble.className = `grill-msg ${msg.role}`;
    bubble.textContent = msg.text;
    grillTranscriptEl.appendChild(bubble);
  }
  grillTranscriptEl.scrollTop = grillTranscriptEl.scrollHeight;
}

function resolvedEngineKey(): ResolvedEngineId {
  return selectedEngine === "auto" ? detectedDefaultEngine : selectedEngine;
}

function syncCustomCliRow(): void {
  const needsCommand = selectedEngine === "custom" || selectedEngine === "acp";
  const isApi = selectedEngine === "api";
  customCliRow.hidden = !needsCommand;
  apiConfigRow.hidden = !isApi;
  modelRow.hidden =
    selectedEngine === "mcp" || selectedEngine === "custom" || selectedEngine === "acp";
  effortSelect.hidden = isApi;
  if (selectedEngine === "acp") {
    customCliInput.placeholder = "ACP command (e.g. gemini --acp, opencode acp, goose acp)";
  } else if (selectedEngine === "custom") {
    customCliInput.placeholder = "CLI command reading stdin (e.g. aichat, mods, fabric)";
  }
}

function renderModelDropdown(filterText = ""): void {
  const q = filterText.trim().toLowerCase();
  const filtered = q
    ? availableModels.filter((m) => m.toLowerCase().includes(q))
    : availableModels;
  const shown = filtered.slice(0, 80);
  modelDropdown.innerHTML = "";
  if (shown.length === 0) {
    const empty = document.createElement("div");
    empty.className = "model-option-btn";
    empty.textContent =
      availableModels.length === 0
        ? "No models listed yet — click ↻ or type model ID"
        : `No matches for "${filterText}"`;
    modelDropdown.appendChild(empty);
    return;
  }
  const currentVal = modelInput.value.trim();
  for (const modelId of shown) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = modelId === currentVal ? "model-option-btn selected" : "model-option-btn";
    btn.textContent = modelId;
    btn.addEventListener("click", () => {
      modelInput.value = modelId;
      localStorage.setItem(`${STORAGE_MODEL_PREFIX}${resolvedEngineKey()}`, modelId);
      modelDropdown.hidden = true;
      statusLine.textContent = `Model selected: ${modelId}`;
    });
    modelDropdown.appendChild(btn);
  }
  if (filtered.length > shown.length) {
    const note = document.createElement("div");
    note.className = "model-option-btn";
    note.textContent = `Showing ${shown.length} of ${filtered.length} — type to filter further`;
    modelDropdown.appendChild(note);
  }
}

async function refreshModelsForSelectedEngine(forceRefresh = false): Promise<void> {
  if (!bridgeAvailable) return;
  const engKey = resolvedEngineKey();
  if (engKey === "mcp" || engKey === "acp" || engKey === "custom") {
    modelRow.hidden = true;
    modelDropdown.hidden = true;
    return;
  }
  modelRow.hidden = false;
  modelInput.value = localStorage.getItem(`${STORAGE_MODEL_PREFIX}${engKey}`) ?? "";
  modelInput.placeholder = `Querying ${engKey} models...`;

  try {
    if (engKey === "api") {
      const baseUrl = apiBaseUrlInput.value.trim();
      const apiKey = apiKeyInput.value.trim();
      if (!baseUrl) {
        availableModels = [];
        modelInput.placeholder = "Enter API Base URL & Key, then click ↻";
        return;
      }
      const resp = await fetch("/api/api-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, apiKey }),
      });
      if (!resp.ok) {
        availableModels = [];
        modelInput.placeholder = "Type model ID or check API Base URL / Key";
        return;
      }
      const data = (await resp.json()) as { models?: string[] };
      availableModels = data.models ?? [];
      modelInput.placeholder =
        availableModels.length > 0
          ? `${availableModels.length} API models — search or click ▾`
          : "Type model ID (e.g. gpt-4o-mini)";
      if (!modelDropdown.hidden) renderModelDropdown(modelInput.value);
      return;
    }

    const qs = forceRefresh ? "&refresh=1" : "";
    const resp = await fetch(`/api/models?engine=${encodeURIComponent(engKey)}${qs}`);
    if (!resp.ok) return;
    const data = (await resp.json()) as EngineModelsResult;
    availableModels = data.models ?? [];
    modelInput.placeholder = data.defaultModel
      ? `Default: ${data.defaultModel} (${availableModels.length} listed — click ▾)`
      : availableModels.length > 0
        ? `${availableModels.length} models — type or click ▾`
        : "Model: CLI default (type override)";
    if (!modelDropdown.hidden) renderModelDropdown(modelInput.value);
  } catch {
    availableModels = [];
    modelInput.placeholder = "Model: CLI default (type override)";
  }
}

function updateMastheadStatus(): void {
  const hostLabel = powerPointConnected ? "PowerPoint" : "Preview";
  if (agentConnected) {
    statusDot.className = "status-dot ready";
    connectionText.textContent = `${hostLabel} · MCP Live`;
  } else if (bridgeAvailable) {
    statusDot.className =
      detectedDefaultEngine !== "mcp" ? "status-dot ready" : "status-dot accent";
    const engineLabel =
      detectedDefaultEngine === "mcp"
        ? "MCP Ready"
        : detectedDefaultEngine === "acp"
          ? "ACP"
          : detectedDefaultEngine === "custom"
            ? "Custom CLI"
            : `${detectedDefaultEngine[0].toUpperCase()}${detectedDefaultEngine.slice(1)}`;
    connectionText.textContent = `${hostLabel} · ${engineLabel}`;
  } else {
    statusDot.className = "status-dot";
    connectionText.textContent = `${hostLabel} · Offline`;
  }
}

async function refreshDetectedEngines(): Promise<void> {
  if (!bridgeAvailable) return;
  try {
    const resp = await fetch("/api/engines");
    if (!resp.ok) return;
    const data = (await resp.json()) as EngineDetectionResult;
    detectedDefaultEngine = data.defaultEngine;

    const defaultObj = data.engines.find((e) => e.id === data.defaultEngine);
    const availableCliNames = data.engines
      .filter((e) => e.available && e.id !== "mcp" && e.id !== "acp" && e.id !== "custom")
      .map((e) => e.name);

    detectedEnginesNote.textContent =
      availableCliNames.length > 0
        ? `Auto-detected (${availableCliNames.length}): ${availableCliNames.join(", ")}. Plus Universal ACP, Custom CLI, and MCP.`
        : "No built-in CLI found on PATH — use Universal ACP, Custom CLI Command, or External MCP Agent.";

    engineSelect.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = `Auto (${defaultObj?.name ?? "MCP"})`;
    engineSelect.appendChild(autoOpt);

    for (const eng of data.engines) {
      if (!eng.available) continue;
      const opt = document.createElement("option");
      opt.value = eng.id;
      opt.textContent = eng.name;
      engineSelect.appendChild(opt);
    }

    const exists = Array.from(engineSelect.options).some((o) => o.value === selectedEngine);
    engineSelect.value = exists ? selectedEngine : "auto";
    selectedEngine = engineSelect.value as LocalEngineId;
    syncCustomCliRow();
    updateMastheadStatus();
    void refreshModelsForSelectedEngine();
  } catch {
    // Non-fatal
  }
}

function showOnboardingView(authorized: boolean): void {
  onboardingView.hidden = false;
  workspaceView.hidden = true;
  toggleSetupBtn.hidden = true;
  onboardPermission.hidden = authorized;
  onboardAgent.hidden = !authorized;
}

function showWorkspaceView(): void {
  onboardingView.hidden = true;
  workspaceView.hidden = false;
  toggleSetupBtn.hidden = false;
  updateWizardDock();
}

function appendDialogue(kind: "user" | "agent" | "event", text: string): void {
  dialogueDetails.hidden = false;
  const item = document.createElement("div");
  item.className =
    kind === "user"
      ? "feed-msg feed-user"
      : kind === "agent"
        ? "feed-msg feed-agent"
        : "feed-msg feed-event";
  item.textContent = text;
  promptFeed.appendChild(item);
  promptFeed.scrollTop = promptFeed.scrollHeight;
}

function applyStyleUpdate(patch: StylePatchPayload, fromPreset = false): void {
  if (fromPreset && patch.presetId) {
    const cfg = resolveStyleConfig({ presetId: patch.presetId });
    previewedStyleId = cfg.presetId;
    styleOverrides = {};
    stylePatch = {
      presetId: cfg.presetId,
      paletteId: cfg.palette.id,
      typographyId: cfg.typography.id,
      surfaceMode: cfg.surfaceMode,
      density: cfg.density,
      coverMode: cfg.coverMode,
    };
  } else {
    stylePatch = { ...stylePatch, ...patch };
  }
  const resolved = resolveStyleConfig(stylePatch);
  renderer.setStyle(resolved);
  void refreshIconGrid();
  if (renderer.currentSource.trim()) {
    const presetName =
      STYLE_PRESETS.find((p) => p.id === resolved.presetId)?.name ?? resolved.presetId;
    statusLine.textContent = `Applied ${presetName}.`;
  }
}

function reportClientStatus(status: RenderStatus): void {
  if (!bridgeAvailable) return;
  void fetch("/api/client-status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      powerPointConnected,
      slideCount: status.slideCount,
      shapeCount: status.shapeCount,
      errors: status.errors,
      lastAction: lastActionLabel || undefined,
    }),
  }).catch(() => {});
}

async function applyPowerPointSections(
  sections: Array<{ name: string; startSlide1Based: number }>,
): Promise<boolean> {
  if (!bridgeAvailable) return false;
  try {
    const resp = await fetch("/api/sections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sections }),
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { applied?: boolean };
    return Boolean(data.applied);
  } catch {
    return false;
  }
}

async function capturePresentationContext(): Promise<PresentationSnapshot | undefined> {
  try {
    const snap = await renderer.readPresentation({ includeOoxmlForSelected: true });
    return snap.slideCount > 0 ? snap : undefined;
  } catch {
    return undefined;
  }
}

async function pipePromptToBridge(
  prompt: string,
  mode: PromptWorkflowMode,
  options?: {
    versionCount?: number;
    styleIds?: string[];
    brief?: Record<string, string>;
    requestedSlideCount?: number | "auto";
    styleNotes?: string;
    stylePatch?: StylePatchPayload;
    targetScope?: "auto" | "new_deck" | "append" | "redesign_selected" | "edit_in_place";
  },
): Promise<void> {
  if (!bridgeAvailable) {
    statusLine.textContent = "Local bridge is offline — start bridge-server.mjs or use Quick Replay.";
    return;
  }

  lastUserGoalPrompt = prompt;
  goToStep(3);
  thesisCard.hidden = true;
  errorBox.hidden = true;
  planChecklistEl.hidden = true;
  planChecklistEl.innerHTML = "";
  statusLine.textContent = "Reading presentation context...";
  showProgressBar("Architecting strategy (SCQA + Minto Pyramid)...");

  try {
    const presentationContext = await capturePresentationContext();
    const activePatch = options?.stylePatch ?? effectiveStylePatch(previewedStyleId);
    const activeStyleId =
      mode === "explore" && options?.styleIds?.[0]
        ? options.styleIds[0]
        : (activePatch.presetId ?? previewedStyleId);

    const resp = await fetch("/api/prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        mode,
        targetScope: options?.targetScope ?? "auto",
        engine: selectedEngine,
        activeStyleId,
        stylePatch: activePatch,
        styleNotes: options?.styleNotes || styleOverrideNotes || undefined,
        requestedSlideCount: options?.requestedSlideCount ?? requestedSlideCount,
        model: modelRow.hidden ? undefined : modelInput.value.trim() || undefined,
        effort: modelRow.hidden || selectedEngine === "api" ? undefined : selectedEffort,
        customCommand: customCliInput.value.trim() || undefined,
        apiBaseUrl: selectedEngine === "api" ? apiBaseUrlInput.value.trim() || undefined : undefined,
        apiKey: selectedEngine === "api" ? apiKeyInput.value.trim() || undefined : undefined,
        versionCount: options?.versionCount,
        styleIds: options?.styleIds,
        brief: options?.brief ?? lockedBrief,
        slideCount: renderer.currentLayout.slides.length,
        currentSource: renderer.currentSource,
        presentationContext,
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as { executedBy?: string; queued?: boolean };

    appendDialogue("user", `You: ${prompt}`);
    if (data.queued) {
      hideProgressBar();
      statusLine.textContent = "Sent to external MCP agent — awaiting execution...";
    } else {
      showProgressBar(
        mode === "explore"
          ? `Planning deck & streaming Version 1 (${options?.versionCount ?? 3} styles)...`
          : `Planning strategy via ${data.executedBy}...`,
      );
      statusLine.textContent = `Running slide-by-slide via ${data.executedBy}...`;
    }
  } catch (err) {
    hideProgressBar();
    errorBox.hidden = false;
    errorBox.textContent = `Could not execute prompt: ${(err as Error).message}`;
    statusLine.textContent = "Prompt failed.";
  }
}

function renderQuestionSheet(
  stepLabel: string,
  question: string,
  options: string[],
  allowCustom: boolean,
): void {
  questionSheet.hidden = false;
  questionStepEl.textContent = stepLabel;
  questionTextEl.textContent = question;
  questionOptionsEl.innerHTML = "";
  questionCustomInput.value = "";
  questionCustomInput.parentElement!.hidden = !allowCustom;

  for (const opt of options) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-choice";
    btn.textContent = opt;
    btn.addEventListener("click", () => void handleQuestionAnswer(opt));
    questionOptionsEl.appendChild(btn);
  }
}

function hideQuestionSheet(): void {
  questionSheet.hidden = true;
  grillTranscriptEl.hidden = true;
  grillTranscriptEl.innerHTML = "";
  liveGrillState = null;
  activeAgentQuestionId = null;
}

function lockBriefAndAdvance(
  summary: string,
  brief: Record<string, string>,
  transcript: string,
): void {
  lockedBrief = brief;
  lockedBriefSummary = summary;
  lockedBriefTranscript = transcript;
  lockedBriefPill.hidden = false;
  lockedBriefText.textContent = `Brief locked: ${summary}`;
  hideQuestionSheet();
  statusLine.textContent = "Brief locked — pick style & X-Ray spec before generating.";
  goToStep(2, "right");
}

async function runNextGrillTurn(state: LiveGrillState): Promise<void> {
  if (!bridgeAvailable) {
    statusLine.textContent = "Local bridge is offline — start bridge-server.mjs for live Grill-Me.";
    return;
  }

  const engName = resolvedEngineKey();
  startGrillBtn.disabled = true;
  statusLine.textContent = `Asking ${engName} for next clarifying question...`;

  try {
    const presentationContext = await capturePresentationContext();
    const resp = await fetch("/api/grill-turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: state.originalPrompt,
        history: state.history,
        engine: selectedEngine,
        activeStyleId: previewedStyleId,
        model: modelRow.hidden ? undefined : modelInput.value.trim() || undefined,
        effort: modelRow.hidden || selectedEngine === "api" ? undefined : selectedEffort,
        customCommand: customCliInput.value.trim() || undefined,
        apiBaseUrl: selectedEngine === "api" ? apiBaseUrlInput.value.trim() || undefined : undefined,
        apiKey: selectedEngine === "api" ? apiKeyInput.value.trim() || undefined : undefined,
        presentationContext,
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      cancelled?: boolean;
      mode?: string;
      executedBy?: string;
      error?: string;
      status?: "ask" | "ready";
      question?: string;
      options?: string[];
      stepLabel?: string;
      summary?: string;
      brief?: Record<string, string>;
    };

    if (data.cancelled) {
      statusLine.textContent = "Clarification cancelled.";
      return;
    }
    if (!resp.ok || data.error) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    if (data.mode === "mcp") {
      hideQuestionSheet();
      await pipePromptToBridge(state.originalPrompt, "grill");
      return;
    }

    if (data.status === "ready") {
      const summary = data.summary || "Intent sharpened.";
      const transcriptText = state.history
        .map((m) => `${m.role === "assistant" ? "Q" : "A"}: ${m.text}`)
        .join("\n");
      lockBriefAndAdvance(summary, data.brief ?? {}, transcriptText);
      return;
    }

    const question = data.question || "What decision should this deck drive?";
    const options = Array.isArray(data.options) ? data.options : [];
    const stepLabel = data.stepLabel || `Clarify · ${data.executedBy || engName}`;
    renderGrillTranscript(state.history);
    renderQuestionSheet(stepLabel, question, options, true);
    state.history.push({ role: "assistant", text: question });
    statusLine.textContent = "Reply to narrow intent, or click Lock & Continue →";
  } catch (err) {
    statusLine.textContent = `Grill-Me error: ${(err as Error).message}`;
  } finally {
    startGrillBtn.disabled = false;
  }
}

async function handleQuestionAnswer(answer: string): Promise<void> {
  const cleaned = answer.trim();
  if (!cleaned) return;

  if (activeAgentQuestionId) {
    const qid = activeAgentQuestionId;
    activeAgentQuestionId = null;
    questionSheet.hidden = true;
    appendDialogue("user", `Answer: ${cleaned}`);
    await fetch("/api/question-answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: qid, answer: cleaned }),
    }).catch(() => {});
    statusLine.textContent = "Answer sent to MCP agent.";
    return;
  }

  if (!liveGrillState) return;
  liveGrillState.history.push({ role: "user", text: cleaned });
  renderGrillTranscript(liveGrillState.history);
  questionSheet.hidden = true;
  await runNextGrillTurn(liveGrillState);
}

function appendVersionRow(version: VersionGalleryPlan["versions"][number]): void {
  const row = document.createElement("div");
  row.className = "version-row";

  const start1 = version.startSlideIndex + 1;
  const end1 = version.startSlideIndex + version.slideCount;
  const rangeStr = version.slideCount === 1 ? `Slide ${start1}` : `Slides ${start1}–${end1}`;

  row.innerHTML = `
    <div class="version-info">
      <div class="swatch-pair">
        <span class="swatch-chip" style="background:${version.canvasColor}"></span>
        <span class="swatch-chip" style="background:${version.accentColor}"></span>
      </div>
      <div class="version-meta">
        <div class="version-name">${String(version.index + 1).padStart(2, "0")} · ${escapeHtml(version.styleName)}</div>
        <div class="version-range">${rangeStr}</div>
      </div>
    </div>
    <div class="version-btns">
      <button type="button" class="btn-outline btn-xs" data-focus="${version.startSlideIndex}">Focus</button>
      <button type="button" class="btn-solid btn-xs" data-approve="${version.versionId}">Approve</button>
    </div>
  `;

  row
    .querySelector<HTMLButtonElement>("[data-focus]")
    ?.addEventListener("click", () => void renderer.selectSlide(version.startSlideIndex));
  row
    .querySelector<HTMLButtonElement>("[data-approve]")
    ?.addEventListener("click", () => void approveSingleVersion(version.versionId));

  versionListEl.appendChild(row);
}

function populateMixSlots(gallery: VersionGalleryPlan): void {
  mixSlotsEl.innerHTML = "";
  for (const slot of gallery.slots) {
    const slotRow = document.createElement("div");
    slotRow.className = "mix-slot-row";

    const lbl = document.createElement("span");
    lbl.className = "mix-slot-label";
    lbl.textContent = `${slot.slotIndex + 1}. ${slot.title}`;

    const select = document.createElement("select");
    select.dataset.slotIndex = String(slot.slotIndex);
    for (const v of gallery.versions) {
      if (v.slides[slot.slotIndex]) {
        const opt = document.createElement("option");
        opt.value = v.versionId;
        opt.textContent = `${String(v.index + 1).padStart(2, "0")} · ${v.styleName}`;
        select.appendChild(opt);
      }
    }

    slotRow.appendChild(lbl);
    slotRow.appendChild(select);
    mixSlotsEl.appendChild(slotRow);
  }
}

async function renderVersionGalleryInPowerPoint(
  variants: VersionSpecInput[],
  versionCount?: number,
  explicitStyleIds?: string[],
  firstVersionPreRendered = false,
): Promise<void> {
  stopStreamTimer();
  galleryAbortController?.abort();
  const controller = new AbortController();
  galleryAbortController = controller;

  goToStep(3);

  const gallery =
    variants.length === 1
      ? buildVersionGallery({
          openui: variants[0].openui,
          versionCount: versionCount ?? (explicitStyleIds?.length || 5),
          styleIds: explicitStyleIds,
        })
      : buildVersionGallery({ variants });

  const totalSlides = gallery.combinedSlides.length;
  activeGallery = gallery;
  curatorSection.hidden = false;
  mixPanel.hidden = true;
  curatorHeading.textContent = `Building ${gallery.versions.length} Styles...`;
  versionListEl.innerHTML = "";
  populateMixSlots(gallery);

  streamState.textContent = `Rendering ${gallery.versions.length} styles...`;
  statusLine.textContent = firstVersionPreRendered
    ? `Version 1 live — appending styles 2–${gallery.versions.length}...`
    : `Appending ${gallery.versions.length} style sections incrementally...`;
  showProgressBar(
    firstVersionPreRendered
      ? `Style 2/${gallery.versions.length} · appending...`
      : `Style 1/${gallery.versions.length} · 0/${totalSlides} slides`,
  );

  try {
    if (!firstVersionPreRendered) {
      await renderer.reset(false);
    }
    const renderedSections: Array<{ name: string; startSlide1Based: number }> = [];
    for (let sIdx = 0; sIdx < gallery.versions.length; sIdx++) {
      if (controller.signal.aborted) break;
      const version = gallery.versions[sIdx];
      if (!(firstVersionPreRendered && sIdx === 0)) {
        await renderer.renderSlidesSlice(version.slides, {
          startSlideIndex: version.startSlideIndex,
          totalExpected: totalSlides,
          autoSelect: sIdx === 0,
          signal: controller.signal,
          onSlideProgress: (done, total, label) => {
            showProgressBar(
              `Style ${sIdx + 1}/${gallery.versions.length} · Slide ${done}/${total} · ${label || version.styleName}`,
            );
          },
        });
      }
      if (controller.signal.aborted) break;
      appendVersionRow(version);
      renderedSections.push({
        name: `${String(sIdx + 1).padStart(2, "0")} ${version.styleName}`,
        startSlide1Based: version.startSlideIndex + 1,
      });
      curatorHeading.textContent = `${renderedSections.length}/${gallery.versions.length} Styles Ready`;
    }

    if (!controller.signal.aborted) {
      const nativeApplied = await applyPowerPointSections(buildSectionDescriptors(gallery));
      curatorHeading.textContent = `${gallery.versions.length} Distinct Styles`;
      streamState.textContent = "Ready for Review";
      statusLine.textContent = nativeApplied
        ? `${gallery.versions.length} styles in PowerPoint Sections — approve one or mix slides.`
        : `${gallery.versions.length} styles rendered (${totalSlides} slides) — approve or mix.`;
    } else {
      curatorHeading.textContent = `${renderedSections.length} Styles Retained (Stopped)`;
      statusLine.textContent = `Stopped after ${renderedSections.length} section(s).`;
    }
  } finally {
    if (galleryAbortController === controller) galleryAbortController = null;
    hideProgressBar();
  }
}

async function approveSingleVersion(versionId: string): Promise<void> {
  if (!activeGallery) return;
  const target = activeGallery.versions.find((v) => v.versionId === versionId);
  const approvedLayout = composeApprovedDeck(activeGallery, { versionId });
  const totalRemoved = activeGallery.versions.length - 1;

  curatorSection.hidden = true;
  activeGallery = null;
  statusLine.textContent = `Keeping "${target?.styleName ?? versionId}" — removing unapproved versions...`;

  await renderer.renderPreparedLayout(
    approvedLayout,
    target?.openui ?? renderer.currentSource,
    { autoSelect: false },
  );
  await applyPowerPointSections([]);

  if (target) {
    previewedStyleId = target.styleId;
    styleOverrides = {};
    stylePatch = { presetId: target.styleId };
    rawSource.value = target.openui;
  }

  lastActionLabel = `approve:${versionId}`;
  statusLine.textContent = `Approved ${target?.styleName ?? "selected version"} — removed ${totalRemoved} others.`;
  goToStep(4, "right");
}

async function applyMixedSelection(slideSelections: SlideSelection[]): Promise<void> {
  if (!activeGallery || slideSelections.length === 0) return;
  const approvedLayout = composeApprovedDeck(activeGallery, { slideSelections });

  curatorSection.hidden = true;
  activeGallery = null;
  statusLine.textContent = `Assembling custom ${approvedLayout.slides.length}-slide mix...`;

  await renderer.renderPreparedLayout(approvedLayout, renderer.currentSource, {
    autoSelect: false,
  });
  await applyPowerPointSections([]);

  lastActionLabel = "approve:mix-and-match";
  statusLine.textContent = `Retained ${approvedLayout.slides.length} mixed slides across styles.`;
  goToStep(4, "right");
}

async function executeControlAction(
  ctrl: InteractiveControlSpec,
  submittedValues?: Record<string, string>,
): Promise<void> {
  if (!ctrl.statementId) {
    statusLine.textContent = `Triggered "${ctrl.label}".`;
    return;
  }

  const escapedLabel = ctrl.label.replace(/"/g, '\\"');
  let patch = "";
  if (ctrl.kind === "button") {
    const detail = ctrl.action ? `${escapedLabel} — ${ctrl.action.replace(/"/g, '\\"')}` : escapedLabel;
    patch = `${ctrl.statementId} = Callout("${detail} (Approved from OpenUI)", "Confirmed", "success")`;
  } else if (ctrl.kind === "form") {
    const summary = submittedValues
      ? Object.entries(submittedValues)
          .map(([k, v]) => `${k}: ${v || "—"}`)
          .join(" • ")
      : ctrl.fields?.join(", ") || "Submitted";
    patch = `${ctrl.statementId} = Callout("${summary.replace(/"/g, '\\"')}", "${escapedLabel}", "success")`;
  } else {
    const val = submittedValues?.value || ctrl.action || "Updated";
    patch = `${ctrl.statementId} = Callout("${escapedLabel}: ${val.replace(/"/g, '\\"')}", "Saved", "info")`;
  }

  lastActionLabel = `${ctrl.kind}:${ctrl.label}`;
  renderer.patchSource(patch);
  await renderer.flush();
  rawSource.value = renderer.currentSource;
  statusLine.textContent = `Slide ${ctrl.slideIndex + 1} updated live.`;
}

function renderInteractiveActions(controls: InteractiveControlSpec[]): void {
  actionsList.innerHTML = "";
  if (controls.length === 0) {
    actionsSection.hidden = true;
    return;
  }
  actionsSection.hidden = false;
  for (const ctrl of controls) {
    const card = document.createElement("div");
    card.className = "action-card";

    const meta = document.createElement("div");
    meta.className = "action-meta";
    meta.textContent = `Slide ${ctrl.slideIndex + 1} · ${ctrl.kind.toUpperCase()}`;
    card.appendChild(meta);

    if (ctrl.kind === "button") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-outline";
      btn.textContent = ctrl.label;
      btn.addEventListener("click", () => void executeControlAction(ctrl));
      card.appendChild(btn);
    } else if (ctrl.kind === "input") {
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = ctrl.action || ctrl.label;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-outline";
      btn.textContent = `Apply ${ctrl.label}`;
      btn.addEventListener("click", () => void executeControlAction(ctrl, { value: input.value.trim() }));
      card.appendChild(input);
      card.appendChild(btn);
    } else {
      const title = document.createElement("strong");
      title.textContent = ctrl.label;
      card.appendChild(title);
      const inputs: Array<{ field: string; el: HTMLInputElement }> = [];
      for (const field of ctrl.fields ?? []) {
        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = field;
        card.appendChild(input);
        inputs.push({ field, el: input });
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-outline";
      btn.textContent = ctrl.submitLabel || "Submit";
      btn.addEventListener("click", () => {
        const values: Record<string, string> = {};
        for (const item of inputs) values[item.field] = item.el.value.trim();
        void executeControlAction(ctrl, values);
      });
      card.appendChild(btn);
    }
    actionsList.appendChild(card);
  }
}

function renderThumbGrid(container: HTMLElement, status: RenderStatus): void {
  container.innerHTML = status.layout.slides
    .map(
      (slide) =>
        `<div class="slide-thumb" data-slide-idx="${slide.index}" title="Click to focus Slide ${slide.index + 1}">${renderSlideSvg(slide)}</div>`,
    )
    .join("");
  for (const thumb of container.querySelectorAll<HTMLElement>("[data-slide-idx]")) {
    thumb.addEventListener("click", () => {
      const idx = Number(thumb.dataset.slideIdx ?? 0);
      void renderer.selectSlide(idx);
    });
  }
}

function updateUI(status: RenderStatus): void {
  if (status.errors.length > 0 && !status.incomplete) {
    errorBox.hidden = false;
    errorBox.textContent = status.errors.slice(0, 3).join("\n");
  } else {
    errorBox.hidden = true;
    errorBox.textContent = "";
  }

  renderInteractiveActions(status.interactiveControls);
  quickEditBtn.hidden = status.layout.slides.length === 0;

  if (status.layout.slides.length === 0) {
    previewSection.hidden = true;
    previewStrip.innerHTML = "";
    previewCount.textContent = "";
    refineOverview.hidden = true;
    refinePreviewStrip.innerHTML = "";
    refineCount.textContent = "";
  } else {
    previewSection.hidden = false;
    previewCount.textContent = `${status.layout.slides.length} slides`;
    renderThumbGrid(previewStrip, status);

    refineOverview.hidden = false;
    refineCount.textContent = `${status.layout.slides.length} slides`;
    renderThumbGrid(refinePreviewStrip, status);
  }

  reportClientStatus(status);
}

async function runVisualQa(): Promise<void> {
  if (!bridgeAvailable) {
    recommendStatus.textContent = "Start the local bridge server to run Visual QA.";
    return;
  }
  visualQaBtn.disabled = true;
  visualQaResults.hidden = false;
  visualQaResults.innerHTML = "";
  recommendStatus.textContent = powerPointConnected
    ? "Capturing live slides via Office.js (Windows/Mac/Web) & auditing bounds..."
    : "Auditing preview layout bounds...";

  try {
    let snapshot: PresentationSnapshot | undefined;
    if (powerPointConnected) {
      try {
        snapshot = await renderer.readPresentation({
          includeOoxmlForSelected: false,
          includeImages: true,
          maxSlides: 10,
        });
      } catch {
        snapshot = undefined;
      }
    }

    const resp = await fetch("/api/visual-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        maxSlides: 10,
        ...(snapshot && snapshot.slideCount > 0 ? { snapshot } : {}),
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      totalIssues?: number;
      summary?: string;
      slides?: Array<{
        slideIndex: number;
        pngDataUrl?: string;
        issues?: string[];
      }>;
    };
    recommendStatus.textContent = data.summary || (data.ok ? "Visual QA complete." : "Visual QA unavailable.");
    const slides = data.slides ?? [];
    const allIssues: string[] = [];

    for (const sl of slides) {
      const issues = sl.issues ?? [];
      allIssues.push(...issues);
      const card = document.createElement("div");
      card.className = "vqa-card";
      const badgeClass = issues.length === 0 ? "vqa-badge ok" : "vqa-badge warn";
      const badgeText = issues.length === 0 ? "✓ Clean" : `⚠ ${issues.length} issue${issues.length === 1 ? "" : "s"}`;
      const fallbackSlide = renderer.currentLayout.slides[sl.slideIndex];
      const visualHtml = sl.pngDataUrl
        ? `<img class="vqa-img" src="${sl.pngDataUrl}" alt="Live PowerPoint Slide ${sl.slideIndex + 1}" />`
        : fallbackSlide
          ? `<div class="vqa-img">${renderSlideSvg(fallbackSlide)}</div>`
          : "";
      card.innerHTML = `
        <div class="vqa-head">
          <span>Slide ${sl.slideIndex + 1}</span>
          <span class="${badgeClass}">${badgeText}</span>
        </div>
        ${visualHtml}
        ${issues.length > 0 ? `<ul class="vqa-issues">${issues.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : ""}
      `;
      visualQaResults.appendChild(card);
    }

    if (allIssues.length > 0) {
      const fixBtn = document.createElement("button");
      fixBtn.type = "button";
      fixBtn.className = "btn-solid btn-xs";
      fixBtn.textContent = `Auto-Fix ${allIssues.length} Visual Issue${allIssues.length === 1 ? "" : "s"}`;
      fixBtn.addEventListener("click", () => {
        const fixPrompt = [
          "Fix every visual overflow, text spill, and overlap flagged by live PowerPoint Visual QA without losing key facts:",
          ...allIssues.slice(0, 12).map((i, idx) => `${idx + 1}. ${i}`),
          "Tighten copy slightly and re-render cleanly inside 960x540pt.",
        ].join("\n");
        void pipePromptToBridge(fixPrompt, "direct", { targetScope: "auto" });
      });
      visualQaResults.prepend(fixBtn);
    }
  } catch (err) {
    recommendStatus.textContent = `Visual QA error: ${(err as Error).message}`;
  } finally {
    visualQaBtn.disabled = false;
  }
}

async function fetchRecommendations(): Promise<void> {
  const source = renderer.currentSource.trim() || rawSource.value.trim();
  if (!source) {
    recommendStatus.textContent = "Generate or stream a deck first to get partner critique.";
    return;
  }
  if (!bridgeAvailable) {
    recommendStatus.textContent = "Start the local bridge server to request AI critique.";
    return;
  }

  getRecommendationsBtn.disabled = true;
  recommendStatus.textContent = "Reviewing logic, depth, data rigor, and visual balance...";
  recommendationsList.innerHTML = "";

  try {
    const presentationContext = await capturePresentationContext();
    const resp = await fetch("/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: lastUserGoalPrompt || agentPromptInput.value.trim(),
        currentSource: source,
        activeStyleId: previewedStyleId,
        engine: selectedEngine,
        model: modelRow.hidden ? undefined : modelInput.value.trim() || undefined,
        effort: modelRow.hidden || selectedEngine === "api" ? undefined : selectedEffort,
        customCommand: customCliInput.value.trim() || undefined,
        apiBaseUrl: selectedEngine === "api" ? apiBaseUrlInput.value.trim() || undefined : undefined,
        apiKey: selectedEngine === "api" ? apiKeyInput.value.trim() || undefined : undefined,
        presentationContext,
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      executedBy?: string;
      error?: string;
      recommendations?: DeckRecommendation[];
    };
    if (!resp.ok || data.error) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    const recs = data.recommendations ?? [];
    recommendStatus.textContent = `${recs.length} recommendation${recs.length === 1 ? "" : "s"} from ${data.executedBy ?? "agent"} — click Apply Fix to upgrade.`;
    for (const rec of recs) {
      const card = document.createElement("div");
      card.className = "recommend-card";
      card.innerHTML = `
        <div class="recommend-top">
          <span class="rec-badge">${escapeHtml(rec.category)}</span>
          <button type="button" class="btn-outline btn-xs" data-apply-rec>Apply Fix</button>
        </div>
        <div class="rec-title">${escapeHtml(rec.title)}</div>
        <div class="rec-rationale">${escapeHtml(rec.rationale)}</div>
      `;
      card.querySelector("[data-apply-rec]")?.addEventListener("click", () => {
        void pipePromptToBridge(rec.applyPrompt, "direct", { targetScope: "auto" });
      });
      recommendationsList.appendChild(card);
    }
  } catch (err) {
    recommendStatus.textContent = `Critique failed: ${(err as Error).message}`;
  } finally {
    getRecommendationsBtn.disabled = false;
  }
}

function submitRefineFeedback(): void {
  const feedback = refinePrompt.value.trim();
  if (!feedback) {
    statusLine.textContent = "Describe a change or click an element chip above.";
    return;
  }

  // Zero-token instant visual tweak when the request is purely stylistic
  const isContentOrSlideRequest =
    /\b(slide|headline|title|content|data|number|table|chart\s+data|add|remove|delete|rewrite|deepen|evidence|argument|metric\s+value|redesign|story)\b/i.test(
      feedback,
    );
  const parsedStyle = parseStyleOverridePrompt(feedback, resolveStyleConfig(stylePatch));
  if (!isContentOrSlideRequest && parsedStyle.appliedSummary.length > 0) {
    if (parsedStyle.patch.presetId) {
      previewedStyleId = parsedStyle.patch.presetId;
    }
    const { presetId: _ignore, ...overridesOnly } = parsedStyle.patch;
    styleOverrides = { ...styleOverrides, ...overridesOnly };
    applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
    statusLine.textContent = `Instant 0-token tweak: ${parsedStyle.appliedSummary.join(" · ")}`;
    refinePrompt.value = "";
    return;
  }

  refinePrompt.value = "";
  void pipePromptToBridge(feedback, "direct", { targetScope: "auto" });
}

function stopStreamTimer(): void {
  if (activeStreamTimer) {
    clearTimeout(activeStreamTimer);
    activeStreamTimer = null;
  }
}

function stepStream(): void {
  const chunkSize = 36;
  const nextEnd = Math.min(streamSource.length, streamOffset + chunkSize);
  const chunk = streamSource.slice(streamOffset, nextEnd);
  streamOffset = nextEnd;

  const isDone = streamOffset >= streamSource.length;
  renderer.pushChunk(chunk, isDone);

  if (isDone) {
    void renderer.flush().then(() => {
      rawSource.value = streamSource;
      streamState.textContent = "Complete";
      statusLine.textContent = "Rendered sample slides — review or critique below.";
      goToStep(4, "right");
    });
    return;
  }

  activeStreamTimer = setTimeout(stepStream, 24);
}

async function resolveTargetRenderOptions(
  targetMode?: "replace" | "append" | "selected",
): Promise<{
  clearHost: boolean;
  startSlideIndex: number;
  trimAfter: boolean;
  clearAllExisting: boolean;
}> {
  if (targetMode === "append") {
    const snap = await renderer.readPresentation({ includeOoxmlForSelected: false });
    return { clearHost: false, startSlideIndex: snap.slideCount, trimAfter: false, clearAllExisting: false };
  }
  if (targetMode === "selected") {
    const snap = await renderer.readPresentation({ includeOoxmlForSelected: false });
    const targetIdx = snap.selectedSlideIndices[0] ?? 0;
    return { clearHost: false, startSlideIndex: targetIdx, trimAfter: false, clearAllExisting: true };
  }
  return { clearHost: true, startSlideIndex: 0, trimAfter: true, clearAllExisting: false };
}

async function streamOpenUI(
  source: string,
  label = "Streaming native PowerPoint shapes...",
  targetMode: "replace" | "append" | "selected" = "replace",
): Promise<void> {
  stopStreamTimer();
  goToStep(3);
  curatorSection.hidden = true;
  activeGallery = null;
  streamSource = source;
  streamOffset = 0;

  const target = await resolveTargetRenderOptions(targetMode);
  await renderer.reset(target.clearHost, {
    startSlideIndex: target.startSlideIndex,
    trimAfter: target.trimAfter,
    clearAllExisting: target.clearAllExisting,
  });
  if (target.clearHost) {
    await applyPowerPointSections([]);
  }
  streamState.textContent = "Streaming...";
  statusLine.textContent = label;
  stepStream();
}

async function resetDeck(): Promise<void> {
  stopStreamTimer();
  curatorSection.hidden = true;
  activeGallery = null;
  thesisCard.hidden = true;
  streamOffset = 0;
  streamState.textContent = "Idle";
  await renderer.reset(true);
  await applyPowerPointSections([]);
  statusLine.textContent = "Cleared PowerPoint slides.";
}

function connectMcpBridge(): void {
  if (bridgeSource) return;
  const host = window.location.hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    updateMastheadStatus();
    return;
  }

  const es = new EventSource("/api/events");
  bridgeSource = es;

  es.addEventListener("ready", (evt) => {
    bridgeAvailable = true;
    try {
      const payload = JSON.parse((evt as MessageEvent).data) as { agentConnected?: boolean };
      if (payload.agentConnected) {
        agentConnected = true;
        agentWaitLine.textContent = "External MCP agent connected — ready.";
      } else {
        agentWaitLine.textContent = "Local bridge is live on http://127.0.0.1:3444/mcp.";
      }
    } catch {
      // Ignore parse error
    }
    void refreshDetectedEngines();
    updateMastheadStatus();
    reportClientStatus({
      slideCount: renderer.currentLayout.slides.length,
      shapeCount: renderer.currentLayout.slides.reduce((s, sl) => s + sl.shapes.length, 0),
      statementCount: 0,
      incomplete: false,
      errors: [],
      speakerNotes: [],
      interactiveControls: [],
      source: renderer.currentSource,
      layout: renderer.currentLayout,
    });
  });

  es.onerror = () => {
    bridgeAvailable = false;
    updateMastheadStatus();
  };

  es.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data) as BridgeEvent;
      lastActionLabel = msg.toolName ?? msg.type;

      if (msg.type === "agent_connected") {
        agentConnected = true;
        updateMastheadStatus();
        agentWaitLine.textContent = "Agent handshake received — opening studio.";
        if (!onboardingView.hidden && localStorage.getItem(STORAGE_AUTH_KEY) === "true") {
          showWorkspaceView();
        }
        return;
      }

      if (msg.type === "request_snapshot" && msg.requestId) {
        const reqId = msg.requestId;
        void renderer
          .readPresentation({
            includeOoxmlForSelected: msg.includeOoxmlForSelected !== false,
            includeImages: Boolean(msg.includeImages),
            maxSlides: msg.maxSlides,
            slideIndices: msg.slideIndices,
          })
          .then((snapshot) =>
            fetch("/api/snapshot", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ requestId: reqId, snapshot }),
            }),
          );
        return;
      }

      if (msg.type === "apply_edits" && msg.ops) {
        hideProgressBar();
        const slideIndex = msg.slideIndex ?? 0;
        void renderer.applySlideEdits(slideIndex, msg.ops).then((res) => {
          if (res.errors.length > 0) {
            errorBox.hidden = false;
            errorBox.textContent = res.errors.join("\n");
          }
          statusLine.textContent = `Modified ${res.applied} element(s) in place on Slide ${slideIndex + 1}.`;
          goToStep(4, "right");
        });
        return;
      }

      if (msg.type === "cli_progress") {
        if (
          msg.complete ||
          msg.phase === "done" ||
          msg.phase === "cancelled" ||
          msg.phase === "error"
        ) {
          hideProgressBar();
          if (msg.phase === "cancelled") {
            liveStreamPromptId = null;
            liveStreamResetPromise = null;
            streamState.textContent = "Cancelled";
            statusLine.textContent = "Generation cancelled.";
          }
        } else {
          const secs = Math.max(0, Math.floor((msg.elapsedMs ?? 0) / 1000));
          const engine = msg.toolName || "CLI";
          const detail = msg.message
            ? `${msg.message} · ${secs}s`
            : msg.statementCount && msg.statementCount > 0
              ? `Streaming via ${engine} · ${msg.statementCount} statements · ${secs}s`
              : `Thinking (${engine}) · ${secs}s`;
          showProgressBar(detail);
          if (msg.thought) updateThoughtStream(msg.thought);
          if (msg.plan || msg.thesis) {
            renderPlanChecklist(msg.plan, msg.completedSlides ?? 0, msg.thesis, msg.slideRoles);
          }
        }
        return;
      }

      if (msg.type === "stream_live" && msg.openui) {
        stopStreamTimer();
        curatorSection.hidden = true;
        activeGallery = null;
        if (currentStep !== 3) goToStep(3);
        const promptId = msg.promptId ?? "live";
        const isDone = Boolean(msg.complete);
        const secs = Math.max(0, Math.floor((msg.elapsedMs ?? 0) / 1000));
        const stmts = msg.statementCount ?? 0;

        if (liveStreamPromptId !== promptId) {
          liveStreamPromptId = promptId;
          streamState.textContent = "Streaming...";
          const targetMode = msg.targetMode ?? "replace";
          liveStreamResetPromise = resolveTargetRenderOptions(targetMode).then(async (target) => {
            await renderer.reset(target.clearHost, {
              startSlideIndex: target.startSlideIndex,
              trimAfter: target.trimAfter,
              clearAllExisting: target.clearAllExisting,
            });
            if (target.clearHost) {
              await applyPowerPointSections([]);
            }
          });
        }

        const pendingReset = liveStreamResetPromise ?? Promise.resolve();
        const sourceText = msg.openui;
        void pendingReset.then(() => {
          renderer.setSource(sourceText, isDone);
          if (msg.plan || msg.thesis) {
            renderPlanChecklist(msg.plan, msg.completedSlides ?? 0, msg.thesis, msg.slideRoles);
          }
          if (isDone) {
            return renderer.flush().then(() => {
              rawSource.value = sourceText;
              streamState.textContent = "Complete";
              hideProgressBar();
              liveStreamPromptId = null;
              liveStreamResetPromise = null;
              statusLine.textContent = "Deck complete — review, critique, or tweak elements.";
              setMascotMood("happy");
              goToStep(4, "right");
            });
          }
          const slideLabel =
            msg.plan && msg.plan.length > 0
              ? `Slide ${Math.min(msg.plan.length, (msg.completedSlides ?? 0) + 1)}/${msg.plan.length}`
              : `${stmts} statements`;
          showProgressBar(`Streaming via ${msg.toolName || "CLI"} · ${slideLabel} · ${secs}s`);
          return undefined;
        });
        return;
      }

      if (msg.type === "agent_reply" && msg.message) {
        if (msg.message.startsWith("CLI error")) {
          hideProgressBar();
          liveStreamPromptId = null;
          liveStreamResetPromise = null;
        }
        appendDialogue("agent", `Agent: ${msg.message}`);
        statusLine.textContent = msg.message;
        return;
      }

      if (msg.type === "agent_question" && msg.questionId && msg.question) {
        activeAgentQuestionId = msg.questionId;
        liveGrillState = null;
        goToStep(1);
        renderQuestionSheet(
          msg.stepLabel || "Agent Question",
          msg.question,
          msg.options ?? [],
          msg.allowCustom !== false,
        );
        statusLine.textContent = "Your agent asked a clarifying question.";
        return;
      }

      if (msg.type === "clear") {
        hideProgressBar();
        liveStreamPromptId = null;
        liveStreamResetPromise = null;
        appendDialogue("event", "Cleared slides.");
        void resetDeck();
        return;
      }

      if (msg.type === "style" && msg.style) {
        if (msg.designMd) {
          const imported = parseDesignMd(msg.designMd);
          registerCustomDesignPreset(imported.preset, imported.palette);
          designMdStatus.textContent = `Imported: ${imported.summary}`;
          renderStylePickerChips();
        }
        applyStyleUpdate(msg.style, Boolean(msg.style.presetId));
        refreshStep2Preview();
        appendDialogue("event", `Style updated to ${resolveStyleConfig(stylePatch).presetId}.`);
        return;
      }

      if (msg.type === "render_versions" && msg.versions && msg.versions.length > 0) {
        hideProgressBar();
        liveStreamPromptId = null;
        liveStreamResetPromise = null;
        appendDialogue("event", `Building ${msg.versions.length} style versions.`);
        void renderVersionGalleryInPowerPoint(
          msg.versions,
          undefined,
          msg.styleIds,
          Boolean(msg.firstVersionPreRendered),
        );
        return;
      }

      if (msg.type === "approve_version") {
        if (msg.slideSelections && msg.slideSelections.length > 0) {
          void applyMixedSelection(msg.slideSelections);
        } else if (msg.versionId) {
          void approveSingleVersion(msg.versionId);
        }
        return;
      }

      if (msg.type === "stream" && msg.openui) {
        const modeLabel =
          msg.targetMode === "append"
            ? "Appending new slides..."
            : msg.targetMode === "selected"
              ? "Redesigning selected slide..."
              : "Streaming bespoke slides...";
        void streamOpenUI(msg.openui, modeLabel, msg.targetMode ?? "replace");
        return;
      }

      if (msg.type === "render" && msg.openui) {
        stopStreamTimer();
        curatorSection.hidden = true;
        activeGallery = null;
        rawSource.value = msg.openui;
        streamState.textContent = "Syncing...";
        void resolveTargetRenderOptions(msg.targetMode ?? "replace").then((target) =>
          renderer
            .reset(false, {
              startSlideIndex: target.startSlideIndex,
              trimAfter: target.trimAfter,
              clearAllExisting: target.clearAllExisting,
            })
            .then(() => {
              renderer.setSource(msg.openui!, true);
              return renderer.flush();
            })
            .then(() => {
              streamState.textContent = "Complete";
              statusLine.textContent = "Updated slides.";
              goToStep(4, "right");
            }),
        );
      }
    } catch {
      // Ignore malformed SSE packets
    }
  };
}

function triggerGenerationFromStep2(): void {
  const basePrompt = agentPromptInput.value.trim();
  if (!basePrompt) {
    statusLine.textContent = "Enter what you want the deck to prove first.";
    goToStep(1, "left");
    agentPromptInput.focus();
    return;
  }

  const fullPrompt = lockedBriefSummary
    ? [
        basePrompt,
        "",
        `Clarified Plan: ${lockedBriefSummary}`,
        lockedBriefTranscript ? `\nConversation:\n${lockedBriefTranscript}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : basePrompt;

  if (versionMode === "multi") {
    const styleIds =
      selectedStyleIds.length > 0 ? [...selectedStyleIds] : undefined;
    const count = styleIds ? styleIds.length : selectedExploreCount;
    const firstStyle = styleIds?.[0] ?? "burn-the-chat";
    applyStyleUpdate(effectiveStylePatch(firstStyle), false);
    void pipePromptToBridge(fullPrompt, "explore", {
      versionCount: count,
      styleIds,
      requestedSlideCount,
      styleNotes: styleOverrideNotes || undefined,
      stylePatch: effectiveStylePatch(firstStyle),
      brief: lockedBrief,
    });
    return;
  }

  applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
  void pipePromptToBridge(fullPrompt, "direct", {
    requestedSlideCount,
    styleNotes: styleOverrideNotes || undefined,
    stylePatch: effectiveStylePatch(previewedStyleId),
    brief: lockedBrief,
  });
}

async function copyCliSkillToClipboard(button: HTMLButtonElement): Promise<void> {
  const original = button.textContent || "Copy SKILL.md";
  try {
    const resp = await fetch("/api/skill");
    const data = (await resp.json()) as { content?: string };
    if (data.content) {
      await navigator.clipboard?.writeText(data.content);
      button.textContent = "Copied SKILL.md!";
    } else {
      button.textContent = "Skill unavailable";
    }
  } catch {
    button.textContent = "Start bridge first";
  }
  setTimeout(() => {
    button.textContent = original;
  }, 1600);
}

async function refreshIconGrid(): Promise<void> {
  const lib = iconLibrarySelect.value as IconLibraryId;
  const query = iconSearchInput.value;
  iconStatus.textContent = "Filtering...";

  try {
    const matches = await searchIcons(query, lib, 36);
    const accent = resolveStyleConfig(effectiveStylePatch(previewedStyleId)).palette.accent;
    iconGrid.innerHTML = "";

    for (const icon of matches) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "icon-tile";
      tile.title = `${icon.library}:${icon.name} — Click to insert SVG`;
      tile.innerHTML = renderIconSvg(icon, accent, 18);
      tile.addEventListener("click", async () => {
        const vectorSvg = renderIconSvg(icon, accent, 48);
        if (driver.insertSvgIcon && powerPointConnected) {
          try {
            await driver.insertSvgIcon(vectorSvg, 48);
            iconStatus.textContent = `Inserted ${icon.name}`;
          } catch (err) {
            iconStatus.textContent = (err as Error).message;
          }
        } else {
          await navigator.clipboard?.writeText(vectorSvg).catch(() => {});
          iconStatus.textContent = `Copied ${icon.name} SVG`;
        }
      });
      iconGrid.appendChild(tile);
    }

    iconStatus.textContent = matches.length > 0 ? `${matches.length} icons` : "No matches";
  } catch (err) {
    iconStatus.textContent = (err as Error).message;
  }
}

async function init(): Promise<void> {
  mastheadMascot.innerHTML = renderMascotSvg(24);
  streamMascot.innerHTML = renderMascotSvg(22);
  mastheadMascot.addEventListener("click", () => {
    setMascotMood("happy");
    const quips = [
      "Ready to burn the chat & stream native slides!",
      "Zero API keys, 100% editable shapes.",
      "Toggle X-Ray in Step 2 to inspect every token!",
      "Slide-by-slide Pyramid logic locked and loaded.",
    ];
    statusLine.textContent = quips[Math.floor(Math.random() * quips.length)];
  });
  mcpStdioSnippet.textContent = MCP_STDIO_SNIPPET;
  rawSource.value = ANAZAO_BOARD_DECK;
  syncStyleModeUI();
  refreshStep2Preview();

  const officeDriver = new OfficePowerPointDriver();
  if (typeof Office !== "undefined" && typeof Office.onReady === "function") {
    try {
      const info = await Office.onReady();
      if (info.host === Office.HostType.PowerPoint && officeDriver.isHostAvailable) {
        driver = officeDriver;
        powerPointConnected = true;
      }
    } catch {
      // Browser preview fallback
    }
  }

  renderer = new StreamingDeckRenderer({
    driver,
    style: resolveStyleConfig(effectiveStylePatch(previewedStyleId)),
    throttleMs: 80,
    onStatus: updateUI,
  });

  const authorized = localStorage.getItem(STORAGE_AUTH_KEY) === "true";
  if (authorized) {
    showWorkspaceView();
    connectMcpBridge();
  } else {
    showOnboardingView(false);
  }
  updateMastheadStatus();
  void refreshIconGrid();

  // Onboarding
  allowMcpBtn.addEventListener("click", () => {
    localStorage.setItem(STORAGE_AUTH_KEY, "true");
    showOnboardingView(true);
    connectMcpBridge();
  });
  enterWorkspaceBtn.addEventListener("click", () => showWorkspaceView());
  skipOnboardingBtn.addEventListener("click", () => showWorkspaceView());
  toggleSetupBtn.addEventListener("click", () => {
    showOnboardingView(localStorage.getItem(STORAGE_AUTH_KEY) === "true");
  });
  onboardCopySkillBtn.addEventListener("click", () =>
    void copyCliSkillToClipboard(onboardCopySkillBtn),
  );
  copySkillBtn.addEventListener("click", () => void copyCliSkillToClipboard(copySkillBtn));
  mcpCopyUrlBtn.addEventListener("click", () => {
    void navigator.clipboard?.writeText(mcpUrlEl.textContent || "http://127.0.0.1:3444/mcp");
    mcpCopyUrlBtn.textContent = "Copied";
    setTimeout(() => {
      mcpCopyUrlBtn.textContent = "Copy URL";
    }, 1500);
  });
  mcpCopyJsonBtn.addEventListener("click", () => {
    void navigator.clipboard?.writeText(MCP_STDIO_SNIPPET);
    mcpCopyJsonBtn.textContent = "Copied stdio JSON";
    setTimeout(() => {
      mcpCopyJsonBtn.textContent = "Copy stdio JSON config";
    }, 1500);
  });

  // Stepper & Sequential Arrow Navigation
  for (const pill of wizardStepper.querySelectorAll<HTMLButtonElement>(".step-pill")) {
    pill.addEventListener("click", () => {
      const target = Number(pill.dataset.step) as WizardStep;
      goToStep(target);
    });
  }
  wizardPrevBtn.addEventListener("click", () => {
    if (currentStep > 1) goToStep((currentStep - 1) as WizardStep, "left");
  });
  wizardNextBtn.addEventListener("click", () => {
    if (currentStep === 1) {
      if (!agentPromptInput.value.trim()) {
        statusLine.textContent = "Describe your deck first (or skip straight to Preview).";
      }
      goToStep(2, "right");
    } else if (currentStep === 2) {
      triggerGenerationFromStep2();
    } else if (currentStep === 3) {
      goToStep(4, "right");
    } else {
      lockedBrief = undefined;
      lockedBriefSummary = "";
      lockedBriefTranscript = "";
      lockedBriefPill.hidden = true;
      goToStep(1, "left");
      agentPromptInput.focus();
    }
  });

  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    const isTyping =
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (document.activeElement as HTMLElement | null)?.isContentEditable;
    if (isTyping || onboardingView.hidden === false) return;
    if (e.key === "ArrowLeft" && currentStep > 1) {
      e.preventDefault();
      goToStep((currentStep - 1) as WizardStep, "left");
    } else if (e.key === "ArrowRight" && currentStep < 4) {
      e.preventDefault();
      goToStep((currentStep + 1) as WizardStep, "right");
    }
  });

  // Step 1: Engine, API Key & Searchable Model Picker
  apiBaseUrlInput.value = localStorage.getItem(STORAGE_API_URL_KEY) || "https://api.openai.com/v1";
  apiKeyInput.value = localStorage.getItem(STORAGE_API_KEY_KEY) || "";
  apiBaseUrlInput.addEventListener("change", () => {
    localStorage.setItem(STORAGE_API_URL_KEY, apiBaseUrlInput.value.trim());
    void refreshModelsForSelectedEngine(true);
  });
  apiKeyInput.addEventListener("change", () => {
    localStorage.setItem(STORAGE_API_KEY_KEY, apiKeyInput.value.trim());
    if (selectedEngine === "api" && apiKeyInput.value.trim()) {
      void refreshModelsForSelectedEngine(true);
    }
  });
  for (const pill of apiProviderPills.querySelectorAll<HTMLButtonElement>(".api-pill")) {
    pill.addEventListener("click", () => {
      for (const p of apiProviderPills.querySelectorAll(".api-pill")) p.classList.remove("active");
      pill.classList.add("active");
      const url = pill.dataset.apiUrl || "https://api.openai.com/v1";
      apiBaseUrlInput.value = url;
      localStorage.setItem(STORAGE_API_URL_KEY, url);
      void refreshModelsForSelectedEngine(true);
    });
  }

  customCliInput.value = localStorage.getItem(STORAGE_CUSTOM_CMD_KEY) ?? "";
  syncCustomCliRow();
  engineSelect.addEventListener("change", () => {
    selectedEngine = engineSelect.value as LocalEngineId;
    localStorage.setItem(STORAGE_ENGINE_KEY, selectedEngine);
    modelDropdown.hidden = true;
    syncCustomCliRow();
    void refreshModelsForSelectedEngine();
  });
  modelInput.addEventListener("input", () => {
    localStorage.setItem(`${STORAGE_MODEL_PREFIX}${resolvedEngineKey()}`, modelInput.value.trim());
    modelDropdown.hidden = false;
    renderModelDropdown(modelInput.value);
  });
  modelInput.addEventListener("focus", () => {
    if (availableModels.length > 0) {
      modelDropdown.hidden = false;
      renderModelDropdown(modelInput.value);
    }
  });
  modelDropdownBtn.addEventListener("click", () => {
    modelDropdown.hidden = !modelDropdown.hidden;
    if (!modelDropdown.hidden) {
      if (availableModels.length === 0) {
        void refreshModelsForSelectedEngine(true);
      } else {
        renderModelDropdown("");
      }
    }
  });
  modelRefreshBtn.addEventListener("click", () => {
    modelDropdown.hidden = false;
    void refreshModelsForSelectedEngine(true);
  });
  document.addEventListener("click", (evt) => {
    if (!modelRow.contains(evt.target as Node)) {
      modelDropdown.hidden = true;
    }
  });
  effortSelect.value = selectedEffort;
  effortSelect.addEventListener("change", () => {
    selectedEffort = effortSelect.value as ReasoningEffort;
    localStorage.setItem(STORAGE_EFFORT_KEY, selectedEffort);
  });
  customCliInput.addEventListener("change", () => {
    localStorage.setItem(STORAGE_CUSTOM_CMD_KEY, customCliInput.value.trim());
  });
  agentPromptInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      goToStep(2, "right");
    }
  });
  clearBriefBtn.addEventListener("click", () => {
    lockedBrief = undefined;
    lockedBriefSummary = "";
    lockedBriefTranscript = "";
    lockedBriefPill.hidden = true;
  });
  startGrillBtn.addEventListener("click", () => {
    const prompt = agentPromptInput.value.trim();
    if (!prompt) {
      statusLine.textContent = "Write a brief prompt first so I can grill you on specifics.";
      agentPromptInput.focus();
      return;
    }
    if (resolvedEngineKey() === "mcp") {
      void pipePromptToBridge(prompt, "grill");
      return;
    }
    liveGrillState = { originalPrompt: prompt, history: [] };
    activeAgentQuestionId = null;
    void runNextGrillTurn(liveGrillState);
  });
  quickEditBtn.addEventListener("click", () => {
    const prompt = agentPromptInput.value.trim();
    if (!prompt) {
      statusLine.textContent = "Describe the edit to make on the current slide.";
      agentPromptInput.focus();
      return;
    }
    void pipePromptToBridge(prompt, "direct", { targetScope: "auto" });
  });
  questionCustomSubmit.addEventListener("click", () =>
    void handleQuestionAnswer(questionCustomInput.value),
  );
  questionCustomInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleQuestionAnswer(questionCustomInput.value);
    }
  });
  questionGenerateNowBtn.addEventListener("click", () => {
    const pending = liveGrillState;
    if (!pending) {
      hideQuestionSheet();
      return;
    }
    const transcript = pending.history
      .map((m) => `${m.role === "assistant" ? "Q" : "A"}: ${m.text}`)
      .join("\n");
    lockBriefAndAdvance("Ready for style inspection", {}, transcript);
  });
  questionCancelBtn.addEventListener("click", () => {
    hideQuestionSheet();
    void fetch("/api/cancel", { method: "POST" }).catch(() => {});
    statusLine.textContent = "Cancelled clarification.";
  });

  // Step 2: Version Mode, Slide Count, Preview, X-Ray, Override
  modeSingleBtn.addEventListener("click", () => {
    versionMode = "single";
    syncStyleModeUI();
  });
  modeMultiBtn.addEventListener("click", () => {
    versionMode = "multi";
    if (selectedStyleIds.length === 0) {
      selectedStyleIds = [previewedStyleId, "teenage-engineering", "risograph-zine"];
      selectedExploreCount = selectedStyleIds.length;
      exploreCountInput.value = String(selectedExploreCount);
    }
    syncStyleModeUI();
  });
  for (const btn of slideCountPills.querySelectorAll<HTMLButtonElement>(".count-pill")) {
    btn.addEventListener("click", () => {
      for (const b of slideCountPills.querySelectorAll(".count-pill")) {
        b.classList.remove("active");
      }
      btn.classList.add("active");
      const rawVal = btn.dataset.slideCount ?? "auto";
      requestedSlideCount = rawVal === "auto" ? "auto" : Number(rawVal);
    });
  }
  exploreCountInput.addEventListener("change", () => {
    const val = Math.max(2, Math.min(STYLE_PRESETS.length, Number(exploreCountInput.value) || 3));
    selectedExploreCount = val;
    exploreCountInput.value = String(val);
    selectedStyleIds = [];
    syncStyleModeUI();
  });
  for (const seg of multiVersionBar.querySelectorAll<HTMLButtonElement>("[data-quick-pick]")) {
    seg.addEventListener("click", () => {
      const pick = seg.dataset.quickPick;
      if (pick === "3-bold") {
        selectedStyleIds = ["burn-the-chat", "teenage-engineering", "risograph-zine"];
      } else if (pick === "5-mixed") {
        selectedStyleIds = [
          "burn-the-chat",
          "teenage-engineering",
          "risograph-zine",
          "acid-cyber",
          "nocturne-gallery",
        ];
      } else if (pick === "8-bold") {
        selectedStyleIds = STYLE_PRESETS.filter((p) => p.category === "bold").map((p) => p.id);
      } else {
        selectedStyleIds = [];
      }
      if (selectedStyleIds.length > 0) {
        selectedExploreCount = selectedStyleIds.length;
        exploreCountInput.value = String(selectedExploreCount);
        previewedStyleId = selectedStyleIds[0];
      }
      syncStyleModeUI();
      refreshStep2Preview();
    });
  }
  for (const tab of styleCatTabs.querySelectorAll<HTMLButtonElement>(".cat-tab")) {
    tab.addEventListener("click", () => {
      for (const t of styleCatTabs.querySelectorAll(".cat-tab")) {
        t.classList.remove("active");
      }
      tab.classList.add("active");
      activeStyleCategory = (tab.dataset.cat ?? "all") as "all" | StyleCategory;
      renderStylePickerChips();
    });
  }
  previewPrevBtn.addEventListener("click", () => {
    previewSlideIdx = (previewSlideIdx + 3) % 4;
    refreshStep2Preview();
  });
  previewNextBtn.addEventListener("click", () => {
    previewSlideIdx = (previewSlideIdx + 1) % 4;
    refreshStep2Preview();
  });
  anatomyToggle.addEventListener("change", () => {
    showAnatomy = anatomyToggle.checked;
    refreshStep2Preview();
  });
  stylePreviewSvg.addEventListener("click", (evt) => {
    const pin = (evt.target as HTMLElement | null)?.closest<SVGElement>(".anatomy-pin[data-tweak]");
    if (!pin) return;
    const starter = pin.getAttribute("data-tweak") || "";
    if (!starter) return;
    styleOverrideInput.value = starter;
    styleOverrideInput.focus();
    styleOverrideStatus.textContent = "Finish typing your tweak and press Enter or Apply.";
  });
  styleOverrideApplyBtn.addEventListener("click", applyNaturalStyleOverride);
  styleOverrideInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyNaturalStyleOverride();
    }
  });
  styleOverrideResetBtn.addEventListener("click", () => {
    styleOverrides = {};
    styleOverrideNotes = "";
    styleOverrideInput.value = "";
    styleOverrideStatus.textContent = "Reset to preset defaults.";
    styleOverrideResetBtn.hidden = true;
    applyStyleUpdate({ presetId: previewedStyleId }, true);
    refreshStep2Preview();
  });

  // Inspector Drawer Tools
  designMdApplyBtn.addEventListener("click", () => {
    const md = designMdInput.value.trim();
    if (!md) {
      designMdStatus.textContent = "Paste DESIGN.md markdown first.";
      return;
    }
    const imported = parseDesignMd(md);
    registerCustomDesignPreset(imported.preset, imported.palette);
    previewedStyleId = imported.preset.id;
    applyStyleUpdate({ presetId: imported.preset.id }, true);
    renderStylePickerChips();
    refreshStep2Preview();
    designMdStatus.textContent = `Applied: ${imported.summary}`;
    if (bridgeAvailable) {
      void fetch("/api/import-design-md", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdown: md }),
      }).catch(() => {});
    }
  });
  sampleStreamBtn.addEventListener("click", () => {
    applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
    void streamOpenUI(ANAZAO_BOARD_DECK, "Streaming sample OpenUI deck into PowerPoint...");
  });
  sample5Btn.addEventListener("click", () =>
    void renderVersionGalleryInPowerPoint(
      [{ styleId: "burn-the-chat", openui: ANAZAO_BOARD_DECK }],
      selectedStyleIds.length > 0 ? selectedStyleIds.length : 5,
      selectedStyleIds.length > 0 ? selectedStyleIds : undefined,
    ),
  );
  deckClearBtn.addEventListener("click", () => void resetDeck());
  iconSearchInput.addEventListener("input", () => void refreshIconGrid());
  iconLibrarySelect.addEventListener("change", () => void refreshIconGrid());
  rawRenderBtn.addEventListener("click", () => {
    const src = rawSource.value.trim();
    if (!src) return;
    stopStreamTimer();
    goToStep(3);
    curatorSection.hidden = true;
    activeGallery = null;
    void renderer.reset(false).then(() => {
      renderer.setSource(src, true);
      return renderer.flush();
    });
    streamState.textContent = "Complete";
    statusLine.textContent = "Rendered custom OpenUI source.";
  });

  // Step 3: Cancel & Curator
  progressCancelBtn.addEventListener("click", () => {
    galleryAbortController?.abort();
    hideProgressBar();
    liveStreamPromptId = null;
    liveStreamResetPromise = null;
    streamState.textContent = "Cancelled";
    statusLine.textContent = "Cancelling generation...";
    void fetch("/api/cancel", { method: "POST" })
      .then(() => {
        statusLine.textContent = "Generation cancelled.";
      })
      .catch(() => {});
  });
  toggleMixBtn.addEventListener("click", () => {
    mixPanel.hidden = !mixPanel.hidden;
  });
  applyMixBtn.addEventListener("click", () => {
    const picks: SlideSelection[] = [];
    for (const sel of mixSlotsEl.querySelectorAll<HTMLSelectElement>("select[data-slot-index]")) {
      picks.push({
        slotIndex: Number(sel.dataset.slotIndex ?? 0),
        versionId: sel.value,
      });
    }
    void applyMixedSelection(picks);
  });
  curatorDiscardBtn.addEventListener("click", () => void resetDeck());

  // Step 4: Visual QA, Critique, Chips & Feedback
  refineAdjustLookBtn.addEventListener("click", () => goToStep(2, "left"));
  visualQaBtn.addEventListener("click", () => void runVisualQa());
  getRecommendationsBtn.addEventListener("click", () => void fetchRecommendations());
  for (const chip of elementChips.querySelectorAll<HTMLButtonElement>(".el-chip")) {
    chip.addEventListener("click", () => {
      const insertText = chip.dataset.insert ?? "";
      refinePrompt.value = refinePrompt.value.trim()
        ? `${refinePrompt.value.trim()}\n${insertText}`
        : insertText;
      refinePrompt.focus();
    });
  }
  refineSendBtn.addEventListener("click", submitRefineFeedback);
  refinePrompt.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submitRefineFeedback();
    }
  });

  // Orthogonal Era × Palette mixer + Dark Invert
  for (const era of Object.values(STYLE_ERAS)) {
    const opt = document.createElement("option");
    opt.value = era.id;
    opt.textContent = `Era: ${era.name}`;
    eraSelect.appendChild(opt);
  }
  const syncPaletteSelect = () => {
    paletteSelect.innerHTML = "";
    for (const pal of COLOR_PALETTES) {
      const opt = document.createElement("option");
      opt.value = pal.id;
      opt.textContent = pal.name;
      paletteSelect.appendChild(opt);
    }
  };
  syncPaletteSelect();
  const syncEraPaletteControls = () => {
    const cfg = resolveStyleConfig(effectiveStylePatch(previewedStyleId));
    eraSelect.value = cfg.eraId ?? "editorial";
    paletteSelect.value = cfg.palette.id;
    invertDarkBtn.classList.toggle("active", Boolean(styleOverrides.darkInvert));
  };
  syncEraPaletteControls();

  eraSelect.addEventListener("change", () => {
    styleOverrides = { ...styleOverrides, eraId: eraSelect.value as StyleEraId };
    styleOverrideResetBtn.hidden = false;
    styleOverrideStatus.textContent = `Era: ${STYLE_ERAS[eraSelect.value as StyleEraId]?.name ?? eraSelect.value}`;
    applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
    refreshStep2Preview();
  });
  paletteSelect.addEventListener("change", () => {
    styleOverrides = {
      ...styleOverrides,
      paletteId: paletteSelect.value,
      customCanvas: undefined,
      customInk: undefined,
      customAccent: undefined,
    };
    styleOverrideResetBtn.hidden = false;
    styleOverrideStatus.textContent = `Palette: ${paletteSelect.value}`;
    applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
    refreshStep2Preview();
  });
  invertDarkBtn.addEventListener("click", () => {
    const next = !styleOverrides.darkInvert;
    styleOverrides = { ...styleOverrides, darkInvert: next };
    invertDarkBtn.classList.toggle("active", next);
    styleOverrideResetBtn.hidden = false;
    styleOverrideStatus.textContent = next
      ? "Excalidraw dark-invert active (invert 93% + hue-rotate 180°)."
      : "Dark-invert disabled.";
    applyStyleUpdate(effectiveStylePatch(previewedStyleId), false);
    refreshStep2Preview();
  });

  // Guided Element Vocabulary chips (discover names -> click to insert into AI prompt!)
  vocabChips.innerHTML = "";
  for (const item of ELEMENT_VOCABULARY) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "vocab-chip";
    chip.textContent = item.label;
    chip.title = `${item.term} (${item.group}): ${item.description}`;
    chip.addEventListener("click", () => {
      styleOverrideInput.value = item.samplePrompt;
      styleOverrideInput.focus();
      styleOverrideStatus.textContent = `${item.term}: ${item.description}`;
    });
    vocabChips.appendChild(chip);
  }

  // Optional remote Cloudflare Worker catalog URL
  catalogUrlInput.value = localStorage.getItem(STORAGE_CATALOG_URL_KEY) ?? "";
  catalogUrlInput.addEventListener("change", () => {
    const val = catalogUrlInput.value.trim().replace(/\/+$/, "");
    localStorage.setItem(STORAGE_CATALOG_URL_KEY, val);
    void loadBrandCatalog();
  });

  // 134 Brand DESIGN.md Explorer (local /catalog default, remote Worker optional)
  let brandCatalog: Array<{ slug: string; name: string; category: string }> = [];
  const renderBrandPills = () => {
    const q = brandSearchInput.value.trim().toLowerCase();
    const list = q
      ? brandCatalog.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.slug.toLowerCase().includes(q) ||
            b.category.toLowerCase().includes(q),
        )
      : brandCatalog.slice(0, 30);
    brandPillsEl.innerHTML = "";
    for (const b of list.slice(0, 40)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "brand-pill";
      btn.textContent = b.name;
      btn.title = `${b.slug} (${b.category}) — Load DESIGN.md at 0 tokens`;
      btn.addEventListener("click", async () => {
        designMdStatus.textContent = `Fetching ${b.name} DESIGN.md...`;
        try {
          const remoteBase = catalogUrlInput.value.trim().replace(/\/+$/, "");
          const url = bridgeAvailable
            ? `/api/catalog/design-md?slug=${encodeURIComponent(b.slug)}${remoteBase ? `&baseUrl=${encodeURIComponent(remoteBase)}` : ""}`
            : `${remoteBase || "https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main"}/design-md/${encodeURIComponent(b.slug)}/DESIGN.md`;
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const md = bridgeAvailable
            ? ((await resp.json()) as { markdown?: string }).markdown || ""
            : await resp.text();
          if (!md) throw new Error("Empty DESIGN.md response");
          const imported = parseDesignMd(md, b.name);
          registerCustomDesignPreset(imported.preset, imported.palette);
          syncPaletteSelect();
          previewedStyleId = imported.preset.id;
          styleOverrides = {};
          applyStyleUpdate({ presetId: imported.preset.id }, true);
          renderStylePickerChips();
          syncEraPaletteControls();
          refreshStep2Preview();
          designMdStatus.textContent = `Loaded ${imported.summary}`;
        } catch (err) {
          designMdStatus.textContent = `Could not load ${b.name}: ${err instanceof Error ? err.message : String(err)}`;
        }
      });
      brandPillsEl.appendChild(btn);
    }
    brandCountEl.textContent = `${brandCatalog.length} brands`;
  };
  const loadBrandCatalog = async () => {
    const remoteBase = catalogUrlInput.value.trim().replace(/\/+$/, "");
    const target = remoteBase
      ? `${remoteBase}/design-brands.json`
      : "/catalog/design-brands.json";
    try {
      const resp = await fetch(target);
      if (resp.ok) {
        brandCatalog = (await resp.json()) as typeof brandCatalog;
        renderBrandPills();
        return;
      }
    } catch {
      // fall through
    }
    if (remoteBase) {
      try {
        const resp = await fetch("/catalog/design-brands.json");
        if (resp.ok) {
          brandCatalog = (await resp.json()) as typeof brandCatalog;
          renderBrandPills();
        }
      } catch {
        brandCountEl.textContent = "Offline";
      }
    }
  };
  brandSearchInput.addEventListener("input", renderBrandPills);
  void loadBrandCatalog();

  // Optional Rough.js emphasis mark & BoldKit 3px-outlined SVG sticker stamps
  stampButtonsEl.addEventListener("click", (evt) => {
    const btn = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-stamp]");
    if (!btn) return;
    const [kind, name] = (btn.dataset.stamp || "").split(":");
    const cfg = resolveStyleConfig(effectiveStylePatch(previewedStyleId));
    const svg =
      kind === "emphasis"
        ? buildStandaloneRoughEmphasisSvg(
            name as RoughEmphasisType,
            180,
            34,
            cfg.palette.accentBright || cfg.palette.accent,
            `${name}-${Date.now()}`,
          )
        : buildBoldKitBadgeSvg(
            name as BoldKitBadgeKind,
            72,
            cfg.palette.accent,
            cfg.palette.borderStrong || "#000000",
          );
    if (!driver.insertSvgIcon) {
      stampStatusEl.textContent = "SVG insert unavailable here.";
      return;
    }
    void driver
      .insertSvgIcon(svg, kind === "emphasis" ? 180 : 56)
      .then(() => {
        stampStatusEl.textContent = `Stamped ${name} SVG onto active slide.`;
      })
      .catch((err) => {
        stampStatusEl.textContent = err instanceof Error ? err.message : String(err);
      });
  });
}

void init();
