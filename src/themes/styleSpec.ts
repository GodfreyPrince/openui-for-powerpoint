import {
  GAP_X,
  GAP_Y,
  MARGIN_X,
  layoutDeck,
  type SlidePlan,
} from "../layout/slideLayout.ts";
import { parseDeck } from "../parser/streamParser.ts";
import {
  findPreset,
  resolveEra,
  type CompositionStyle,
  type DeckStyleConfig,
} from "./designSystems.ts";

/**
 * Zero-token 4-slide live showcase used in Step 2 so users inspect exact Cover,
 * Hero Bento KPI, Chart + Narrative, and Table aesthetics across all 18 philosophies
 * before spending a single agent token.
 */
export const STYLE_PREVIEW_DECK = [
  "root = Stack([s1, s2, s3, s4])",
  's1 = Stack([t1, c1], "vertical", "Cover", "dark", "SAMPLE PREVIEW")',
  't1 = Title("Acme Corp Quarterly Review", "Live preview of typography, colors, spacing, and slide framing.")',
  'c1 = Callout("Every slide adapts margins, rules, borders, and accent marks together.", "Style Preview", "info")',
  's2 = Stack([t2, kpis, kpiNote], "vertical", "Metrics", "light", "KEY METRICS")',
  't2 = Title("Revenue rose 14% while fulfillment stayed ahead of target", "Acme Corp · Q4 regional snapshot")',
  'kpis = Stack([m1, m2, m3, m4], "horizontal")',
  'm1 = Metric("Revenue", "$12.4M", "+14% YoY", "up")',
  'm2 = Metric("Gross Margin", "46%", "+3pp YoY", "up")',
  'm3 = Metric("On-Time Rate", "96.8%", "+2.4pp", "up")',
  'm4 = Metric("Repeat Buyers", "64%", "+6pp", "up")',
  'kpiNote = Callout("Hero metric anchors the left column; three supporting KPIs balance the right.", "Layout Balance", "success")',
  's3 = Stack([t3, bars, barNote], "vertical", "Chart", "light", "MONTHLY TREND")',
  't3 = Title("Customer orders climbed every month through Q4", "Side-by-side chart and narrative layout")',
  'bars = BarChart(["Sep", "Oct", "Nov", "Dec"], [310, 420, 560, 740], "Monthly Orders", "")',
  'barNote = Callout("Accent color highlights the peak bar; muted tone grounds prior months.", "Chart Hierarchy", "warning")',
  's4 = Stack([t4, tbl], "vertical", "Table", "light", "COMPARISON")',
  't4 = Title("All four regional hubs outperformed annual margin goals")',
  'tbl = Table(["Region", "Share", "Margin", "On-Time"], [["North Hub", "34%", "49%", "98%"], ["West Hub", "29%", "47%", "97%"], ["Central Hub", "22%", "44%", "96%"], ["East Hub", "15%", "43%", "95%"]], "Sample placeholder data — Acme Corp")',
].join("\n");

export interface StyleAnatomySpec {
  presetId: string;
  name: string;
  category: string;
  tagline: string;
  compositionLabel: string;
  compositionNote: string;
  polarityLabel: string;
  canvasLight: string;
  canvasDark: string;
  surface: string;
  ink: string;
  accent: string;
  chartMuted: string;
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  headingWeight: string;
  marginX: number;
  gapY: number;
  gapX: number;
  surfaceLabel: string;
  shadowRule: string;
  chartRule: string;
  tableRule: string;
  contentVoice: string;
  eraId: string;
  eraName: string;
  cornerRadiusPt: number;
  strokeWeightPt: number;
  shadowOffsetPt: number;
  sketchRoughness: number;
  pattern: string;
  emphasisMark: string;
  chartSeries?: string[];
}

const COMPOSITION_LABELS: Record<CompositionStyle, { label: string; note: string; shadow: string }> = {
  "editorial-split": {
    label: "Editorial Split Canvas",
    note: "Open linen margins with subtle hairline rules and asymmetric cover framing",
    shadow: "Flat — no drop shadows",
  },
  "swiss-rail": {
    label: "Swiss 2-Column Asymmetric Rail",
    note: "Rigid left thesis rail (260pt) paired with right content & data field",
    shadow: "Flat — crisp vertical divider rule",
  },
  "japanese-ma": {
    label: "Japanese Ma Negative Space",
    note: "Expansive 72pt margins, whisper rules, calm vertical rhythm",
    shadow: "Flat — zero heavy chrome",
  },
  "executive-navy": {
    label: "FT Broadsheet Double Rule",
    note: "Double header hairline rules, executive navy cover, sharp financial alignment",
    shadow: "Flat — broadsheet rules only",
  },
  "tufte-paper": {
    label: "Tufte Analytical Monograph",
    note: "High data-ink newsprint canvas, zero decorative boxes, dense tabular clarity",
    shadow: "Flat — zero chart junk",
  },
  "nocturne-gallery": {
    label: "Nocturne Matte Exhibition",
    note: "All-dark obsidian frames with champagne brass accents and calm breathing room",
    shadow: "Flat — hairline brass framing",
  },
  "bauhaus-block": {
    label: "Bauhaus Constructivist Grid",
    note: "Primary structural massing with bold geometric color blocks and 62pt margins",
    shadow: "Flat — hard geometric planes",
  },
  "atelier-warm": {
    label: "Atelier Double-Mat Luxury",
    note: "Double-matted alabaster cover, soft tonal cards, unhurried editorial spacing",
    shadow: "Soft tonal elevation (zero drop shadow)",
  },
  "blueprint-draft": {
    label: "Architectural Vellum Draft",
    note: "Technical registration marks, hairline drafting borders, monospace folios",
    shadow: "Flat — drafting crosshairs",
  },
  "nordic-clean": {
    label: "Nordic Sculptural Monolith",
    note: "Minimal birch mist canvas with crisp fjord-teal architectural anchor bars",
    shadow: "Flat — subtle vertical monolith",
  },
  "brutalist-poster": {
    label: "Neo-Brutalist Poster Grid",
    note: "Heavy poster typography, 2pt ink borders, framed cover cards & marigold accents",
    shadow: "Hard 4pt solid ink offset shadow",
  },
  "industrial-te": {
    label: "Teenage Engineering Industrial",
    note: "Anodized hardware grid, signal-orange LED indicators, monospace telemetry labels",
    shadow: "Crisp 1.5pt dark strokes + hardware dots",
  },
  "riso-overprint": {
    label: "Risograph Soy-Ink Overprint",
    note: "Translucent misregistered pink & cobalt geometric layers on warm zine stock",
    shadow: "Offset translucent color-plate shadow",
  },
  "acid-wireframe": {
    label: "Acid / Y2K Wireframe",
    note: "Void black canvas with neon lime wireframe outlines & high-voltage poster bars",
    shadow: "Sharp high-contrast wireframe",
  },
  "gumroad-pop": {
    label: "Gumroad Pop Brutalism",
    note: "Electric pink, chrome yellow & mint cards anchored by solid black strokes",
    shadow: "Hard 4pt solid black offset shadow",
  },
  "neo-tokyo": {
    label: "Neo-Tokyo Transit Signage",
    note: "Concrete bands, hazard yellow callouts, crimson stamp badges & strict numbering",
    shadow: "Solid graphic block offset",
  },
  "crt-terminal": {
    label: "CRT Phosphor Mainframe",
    note: "All-dark terminal grid with amber phosphor typography and emerald status dots",
    shadow: "Flat phosphor border rules",
  },
  "swiss-punk": {
    label: "Swiss Punk (Weingart)",
    note: "Stark monochrome contrast slammed with screaming vermilion & electric cyan planes",
    shadow: "Hard asymmetric poster bars",
  },
};

export function resolveStyleSpacing(style: DeckStyleConfig): {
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

export function describeStyleAnatomy(style: DeckStyleConfig): StyleAnatomySpec {
  const preset = findPreset(style.presetId);
  const era = resolveEra(style);
  const comp = COMPOSITION_LABELS[style.composition] ?? COMPOSITION_LABELS["editorial-split"];
  const spacing = resolveStyleSpacing(style);

  const surfaceLabel =
    style.surfaceMode === "swiss-grid"
      ? "Structured Grid (1–2pt borders)"
      : style.surfaceMode === "soft-tonal"
        ? "Soft Tonal Planes (borderless tint)"
        : "Open Canvas (hairline rules)";

  const polarityLabel =
    style.coverMode === "all-dark"
      ? "All Dark Canvas"
      : style.coverMode === "all-light"
        ? "All Light Canvas"
        : "Dark Cover + Light Body";

  const chartRule = `Peak bar ${style.palette.accent}, baseline ${style.palette.chartMuted}, subtle hairline grid`;
  const tableRule =
    style.composition === "brutalist-poster" || style.composition === "gumroad-pop"
      ? `Solid ${style.palette.ink} header, bordered rows, right-aligned numerals`
      : style.coverMode === "all-dark"
        ? `Dark hairline rules on ${style.palette.canvasDark}, right-aligned numerals`
        : "Publication hairline horizontal rules, zero vertical clutter, right-aligned numerals";

  return {
    presetId: preset.id,
    name: preset.name,
    category: preset.category,
    tagline: preset.tagline,
    compositionLabel: comp.label,
    compositionNote: comp.note,
    polarityLabel,
    canvasLight: style.palette.canvasLight,
    canvasDark: style.palette.canvasDark,
    surface: style.palette.surface,
    ink: style.palette.ink,
    accent: style.palette.accent,
    chartMuted: style.palette.chartMuted,
    headingFont: style.typography.headingFont,
    bodyFont: style.typography.bodyFont,
    monoFont: style.typography.monoFont,
    headingWeight: style.typography.boldHeadings === false ? "Light / Regular" : "Bold Display",
    marginX: spacing.marginX,
    gapY: spacing.gapY,
    gapX: spacing.gapX,
    surfaceLabel,
    shadowRule: era.shadowOffsetPt > 0 ? `${era.shadowOffsetPt}pt hard offset (${era.name})` : comp.shadow,
    chartRule,
    tableRule,
    contentVoice: preset.contentVoice,
    eraId: era.id,
    eraName: era.name,
    cornerRadiusPt: era.cornerRadiusPt,
    strokeWeightPt: era.strokeWeightPt,
    shadowOffsetPt: era.shadowOffsetPt,
    sketchRoughness: era.sketchRoughness,
    pattern: era.pattern,
    emphasisMark: style.emphasisMark ?? "none",
    chartSeries: style.palette.chartSeries,
  };
}

export interface ElementVocabularyItem {
  term: string;
  group: "Shape" | "Texture" | "Color" | "Type" | "Marks" | "Voice";
  label: string;
  description: string;
  samplePrompt: string;
}

export const ELEMENT_VOCABULARY: ElementVocabularyItem[] = [
  { term: "era", group: "Shape", label: "Era", description: "Orthogonal shape/physics system (RetroUI Sharp, Sketchbook, Dot-Matrix, Win95, Editorial).", samplePrompt: "Switch era to sketchbook" },
  { term: "corner-radius", group: "Shape", label: "Corners", description: "0pt razor-sharp (RetroUI) vs 5pt rounded (Neobrutalism.dev).", samplePrompt: "5pt corners rounded brutal" },
  { term: "shadow-elevation", group: "Shape", label: "Hard Shadow", description: "RetroUI 7-tier zero-blur offset shadow or completely flat.", samplePrompt: "Deep shadow with thick borders" },
  { term: "stroke-weight", group: "Shape", label: "Borders", description: "Hairline 0.75pt editorial rules vs 2.25pt ink borders.", samplePrompt: "Thick borders, sharp brutal" },
  { term: "sketch-roughness", group: "Texture", label: "Rough.js Sketch", description: "Hand-drawn wobbly ink lines & hachure chart fills.", samplePrompt: "Make it sketchy with hachure bars" },
  { term: "pattern-overlay", group: "Texture", label: "Canvas Pattern", description: "Subtle dot-matrix, drafting grid, scanlines, or warm paper grain.", samplePrompt: "Use dot-matrix grid background" },
  { term: "whitespace", group: "Texture", label: "Whitespace", description: "Compact data density vs balanced vs airy 72pt Ma margins.", samplePrompt: "Make whitespace airy" },
  { term: "palette", group: "Color", label: "Palette", description: "Complementary high-contrast color palette (37 curated themes).", samplePrompt: "Use Solarized Light palette" },
  { term: "chart-series", group: "Color", label: "Chart Palette", description: "5-series flat high-contrast bar palette vs peak+muted.", samplePrompt: "Switch accent to #5294FF cobalt" },
  { term: "type-pairing", group: "Type", label: "Typography", description: "16 PowerPoint-safe font pairings (Georgia, Franklin Gothic, Garamond, Century Gothic, Consolas...).", samplePrompt: "Change typography to Consolas mono" },
  { term: "emphasis-mark", group: "Marks", label: "Rough Mark", description: "Hand-drawn underline, highlighter wash, circle, box, or bracket on hero titles.", samplePrompt: "Add sketchy highlight mark on headlines" },
  { term: "illustration-slot", group: "Marks", label: "Spot Doodle", description: "Optional CC0-style vector spot illustration auto-recolored to your palette.", samplePrompt: "Add a clean hand-drawn sketch mark on the cover" },
];

export type PreviewElementId = "title" | "subtitle" | "accent" | "surface" | "chart" | "margin";

export interface PreviewElementMeta {
  id: PreviewElementId;
  label: string;
  description: string;
  /** Prompt token hint users can reference */
  promptName: string;
}

export const PREVIEW_ELEMENTS: PreviewElementMeta[] = [
  {
    id: "title",
    label: "Title Text",
    description: "Heading font pairing, display weight, and accent mark",
    promptName: "title text",
  },
  {
    id: "subtitle",
    label: "Subtitle & Body",
    description: "Body font, ink color, and reading contrast",
    promptName: "subtitle and body text",
  },
  {
    id: "accent",
    label: "Accent Bar / Mark",
    description: "Accent color and hand-drawn emphasis style (underline, highlight, circle, box, bracket)",
    promptName: "accent bar and title mark",
  },
  {
    id: "surface",
    label: "Surface Card",
    description: "Card border geometry, era (sharp, rounded, sketchbook, dot-matrix), and fill color",
    promptName: "surface cards and borders",
  },
  {
    id: "chart",
    label: "Chart & Table",
    description: "Bar/table color palette, gridline weight, and data density",
    promptName: "chart and table",
  },
  {
    id: "margin",
    label: "Footer & Margin",
    description: "Outer margin whitespace (compact, balanced, airy) and canvas polarity",
    promptName: "margins and slide background",
  },
];

/**
 * Generates a crisp, human-readable style specification sentence that mirrors
 * the user's current Preview selections into the Generate / Feedback prompt box.
 */
export function buildStylePromptSentence(
  style: DeckStyleConfig,
  overrides?: {
    customCanvas?: string;
    customInk?: string;
    customAccent?: string;
    customTitleColor?: string;
    customCardColor?: string;
    customHeadingFont?: string;
    customBodyFont?: string;
    customMonoFont?: string;
  },
): string {
  const preset = findPreset(style.presetId);
  const era = resolveEra(style);
  const spacing = resolveStyleSpacing(style);
  const polarity =
    style.coverMode === "all-dark"
      ? "all dark slides"
      : style.coverMode === "all-light"
        ? "all light slides"
        : "dark cover with light content slides";
  const surfaceText =
    style.surfaceMode === "swiss-grid"
      ? "structured bordered cards"
      : style.surfaceMode === "soft-tonal"
        ? "soft tonal borderless cards"
        : "open canvas with hairline rules";
  const markText =
    style.emphasisMark && style.emphasisMark !== "none"
      ? `, title mark: ${style.emphasisMark}`
      : "";
  const customParts: string[] = [];
  if (overrides?.customCanvas) customParts.push(`background ${overrides.customCanvas}`);
  if (overrides?.customInk) customParts.push(`text ink ${overrides.customInk}`);
  if (overrides?.customTitleColor) customParts.push(`title color ${overrides.customTitleColor}`);
  if (overrides?.customCardColor) customParts.push(`card fill ${overrides.customCardColor}`);
  if (overrides?.customAccent) customParts.push(`accent ${overrides.customAccent}`);
  if (overrides?.customHeadingFont) customParts.push(`heading font "${overrides.customHeadingFont}"`);
  if (overrides?.customBodyFont) customParts.push(`body font "${overrides.customBodyFont}"`);
  if (overrides?.customMonoFont) customParts.push(`mono font "${overrides.customMonoFont}"`);
  const customSuffix = customParts.length > 0 ? `, custom overrides: ${customParts.join(", ")}` : "";

  return `Visual style: "${preset.name}" (${era.name} era, ${polarity}) — palette "${style.palette.name}" (canvas ${style.palette.canvasLight}, surface ${style.palette.surface}, ink ${style.palette.ink}, accent ${style.palette.accent}), fonts ${style.typography.headingFont} headings + ${style.typography.bodyFont} body (${style.typography.monoFont} mono), ${surfaceText}, ${style.density} whitespace (${spacing.marginX}pt margins)${markText}${customSuffix}.`;
}

let cachedPreviewRoot: ReturnType<typeof parseDeck>["root"] | null = null;

export function buildPreviewSlides(style: DeckStyleConfig): SlidePlan[] {
  if (!cachedPreviewRoot) {
    cachedPreviewRoot = parseDeck(STYLE_PREVIEW_DECK).root;
  }
  return layoutDeck(cachedPreviewRoot, style).slides;
}

export const PREVIEW_SLIDE_LABELS = ["Cover", "KPIs", "Chart", "Table"] as const;
