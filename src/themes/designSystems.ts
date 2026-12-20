export type SurfaceMode = "editorial-rules" | "soft-tonal" | "swiss-grid";
export type DensityMode = "compact" | "balanced" | "airy";
export type EmphasisMark = "none" | "underline" | "highlight" | "circle" | "box" | "bracket";
export type StyleEraId =
  | "editorial"
  | "swiss"
  | "brutalist-sharp"
  | "brutalist-rounded"
  | "dot-matrix"
  | "sketchbook"
  | "classic-win"
  | "early-mac"
  | "terminal"
  | "riso"
  | "luxury"
  | "blueprint";

export interface EraTokens {
  id: StyleEraId;
  name: string;
  tagline: string;
  cornerRadiusPt: number;
  strokeWeightPt: number;
  shadowOffsetPt: number;
  /** RetroUI 7-tier elevation multipliers (xs..2xl) relative to shadowOffsetPt */
  shadowScale: { xs: number; sm: number; base: number; md: number; lg: number; xl: number };
  sketchRoughness: number;
  fillStyle: "solid" | "hachure" | "cross-hatch" | "zigzag";
  pattern: "none" | "dot-matrix" | "grid" | "scanlines" | "paper-grain";
}

export const STYLE_ERAS: Record<StyleEraId, EraTokens> = {
  editorial: {
    id: "editorial",
    name: "Editorial Rules",
    tagline: "Flat open canvas with whisper hairlines & generous margins",
    cornerRadiusPt: 0,
    strokeWeightPt: 0.75,
    shadowOffsetPt: 0,
    shadowScale: { xs: 0, sm: 0, base: 0, md: 0, lg: 0, xl: 0 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  swiss: {
    id: "swiss",
    name: "Swiss Grid",
    tagline: "Rigid modernist grid, flat planes & sharp 90° edges",
    cornerRadiusPt: 0,
    strokeWeightPt: 1,
    shadowOffsetPt: 0,
    shadowScale: { xs: 0, sm: 0, base: 0, md: 0, lg: 0, xl: 0 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "grid",
  },
  "brutalist-sharp": {
    id: "brutalist-sharp",
    name: "RetroUI Sharp",
    tagline: "0-radius ink borders with 7-tier hard offset shadows",
    cornerRadiusPt: 0,
    strokeWeightPt: 2.25,
    shadowOffsetPt: 4,
    shadowScale: { xs: 1, sm: 2, base: 3, md: 4, lg: 6, xl: 10 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  "brutalist-rounded": {
    id: "brutalist-rounded",
    name: "Neobrutal Rounded",
    tagline: "5pt rounded corners, crisp black strokes & 4pt hard shadow",
    cornerRadiusPt: 5,
    strokeWeightPt: 2,
    shadowOffsetPt: 4,
    shadowScale: { xs: 1, sm: 2, base: 3, md: 4, lg: 5, xl: 8 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  "dot-matrix": {
    id: "dot-matrix",
    name: "Dot-Matrix Studio",
    tagline: "Subtle dotted studio grid & tinted offset card elevation",
    cornerRadiusPt: 2,
    strokeWeightPt: 1.75,
    shadowOffsetPt: 3.5,
    shadowScale: { xs: 1, sm: 2, base: 3, md: 4, lg: 5, xl: 7 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "dot-matrix",
  },
  sketchbook: {
    id: "sketchbook",
    name: "Sketchbook (Rough.js)",
    tagline: "Hand-drawn wobbly ink frames, hachure bars & emphasis marks",
    cornerRadiusPt: 3,
    strokeWeightPt: 1.6,
    shadowOffsetPt: 2,
    shadowScale: { xs: 1, sm: 1.5, base: 2, md: 3, lg: 4, xl: 6 },
    sketchRoughness: 1.35,
    fillStyle: "hachure",
    pattern: "paper-grain",
  },
  "classic-win": {
    id: "classic-win",
    name: "Classic Win95",
    tagline: "Crisp 3D bevel chrome, titlebar navy & pixel-sharp frames",
    cornerRadiusPt: 0,
    strokeWeightPt: 1.5,
    shadowOffsetPt: 2,
    shadowScale: { xs: 1, sm: 1, base: 2, md: 2, lg: 3, xl: 4 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  "early-mac": {
    id: "early-mac",
    name: "Early Mac 1-Bit",
    tagline: "Monochrome title stripes, crisp 1pt ink rules & retro poise",
    cornerRadiusPt: 2,
    strokeWeightPt: 1.5,
    shadowOffsetPt: 2,
    shadowScale: { xs: 1, sm: 1, base: 2, md: 2, lg: 3, xl: 4 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  terminal: {
    id: "terminal",
    name: "Terminal / CRT",
    tagline: "Phosphor scanlines, monospace frames & status LED accents",
    cornerRadiusPt: 0,
    strokeWeightPt: 1.25,
    shadowOffsetPt: 0,
    shadowScale: { xs: 0, sm: 0, base: 0, md: 0, lg: 0, xl: 0 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "scanlines",
  },
  riso: {
    id: "riso",
    name: "Risograph Overprint",
    tagline: "Misregistered soy-ink color plate offsets & zine stock",
    cornerRadiusPt: 0,
    strokeWeightPt: 1.25,
    shadowOffsetPt: 4,
    shadowScale: { xs: 1, sm: 2, base: 3, md: 4, lg: 6, xl: 8 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "paper-grain",
  },
  luxury: {
    id: "luxury",
    name: "Double-Mat Atelier",
    tagline: "Soft tonal planes, double-matted frames & airy poise",
    cornerRadiusPt: 0,
    strokeWeightPt: 0.75,
    shadowOffsetPt: 0,
    shadowScale: { xs: 0, sm: 0, base: 0, md: 0, lg: 0, xl: 0 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "none",
  },
  blueprint: {
    id: "blueprint",
    name: "Blueprint Draft",
    tagline: "Engineering grid, registration crosshairs & mono callouts",
    cornerRadiusPt: 0,
    strokeWeightPt: 1,
    shadowOffsetPt: 0,
    shadowScale: { xs: 0, sm: 0, base: 0, md: 0, lg: 0, xl: 0 },
    sketchRoughness: 0,
    fillStyle: "solid",
    pattern: "grid",
  },
};

export type TypographyId =
  | "editorial-serif"
  | "swiss-grotesk"
  | "japanese-palatino"
  | "consulting-sans"
  | "data-mono"
  | "atelier-garamond"
  | "draft-mono"
  | "nordic-light"
  | "brutalist-poster"
  | "industrial-mono"
  | "acid-display"
  | "terminal-mono"
  | "classic-franklin"
  | "modern-trebuchet"
  | "geometric-century"
  | "editorial-antiqua";

export type CompositionStyle =
  | "editorial-split"
  | "swiss-rail"
  | "japanese-ma"
  | "executive-navy"
  | "tufte-paper"
  | "nocturne-gallery"
  | "bauhaus-block"
  | "atelier-warm"
  | "blueprint-draft"
  | "nordic-clean"
  | "brutalist-poster"
  | "industrial-te"
  | "riso-overprint"
  | "acid-wireframe"
  | "gumroad-pop"
  | "neo-tokyo"
  | "crt-terminal"
  | "swiss-punk";

export interface PaletteTokens {
  id: string;
  name: string;
  canvasLight: string;
  canvasDark: string;
  surface: string;
  surfaceAlt: string;
  surfaceDark: string;
  ink: string;
  inkSecondary: string;
  muted: string;
  inkOnDark: string;
  mutedOnDark: string;
  accent: string;
  accentBright: string;
  accentSoft: string;
  accentTint: string;
  border: string;
  borderStrong: string;
  borderDark: string;
  chartMuted: string;
  success: string;
  successTint: string;
  warning: string;
  warningTint: string;
  danger: string;
  dangerTint: string;
  /** Optional 5-series flat chart palette (from ekmas, RetroUI, BoldKit, PaperCSS). */
  chartSeries?: string[];
}

export interface TypographyTokens {
  id: TypographyId;
  name: string;
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  boldHeadings?: boolean;
}

export type StyleCategory = "bold" | "sketch" | "editorial" | "corporate";

export const STYLE_CATEGORY_LABELS: Record<StyleCategory, string> = {
  bold: "Bold & Counter-Culture",
  sketch: "Sketch & Hand-Drawn",
  editorial: "Editorial & Art",
  corporate: "Executive (Non-Slop)",
};

export interface StylePreset {
  id: string;
  name: string;
  tagline: string;
  contentVoice: string;
  category: StyleCategory;
  paletteId: string;
  typographyId: TypographyId;
  surfaceMode: SurfaceMode;
  composition: CompositionStyle;
  density: DensityMode;
  coverMode: "hero-dark" | "all-dark" | "all-light";
  eraId?: StyleEraId;
  emphasisMark?: EmphasisMark;
  illustration?: string;
}

export interface DeckStyleConfig {
  presetId: string;
  palette: PaletteTokens;
  typography: TypographyTokens;
  surfaceMode: SurfaceMode;
  composition: CompositionStyle;
  density: DensityMode;
  coverMode: "hero-dark" | "all-dark" | "all-light";
  eraId?: StyleEraId;
  emphasisMark?: EmphasisMark;
  darkInvert?: boolean;
  illustration?: string;
  customTitleColor?: string;
  customCardColor?: string;
  customHeadingFont?: string;
  customBodyFont?: string;
  customMonoFont?: string;
}

export const TYPOGRAPHY_PAIRINGS: Record<TypographyId, TypographyTokens> = {
  "editorial-serif": {
    id: "editorial-serif",
    name: "Georgia Serif + Segoe UI",
    headingFont: "Georgia",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "swiss-grotesk": {
    id: "swiss-grotesk",
    name: "Bahnschrift Grotesk + Segoe UI",
    headingFont: "Bahnschrift",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "japanese-palatino": {
    id: "japanese-palatino",
    name: "Palatino Linotype + Semilight",
    headingFont: "Palatino Linotype",
    bodyFont: "Segoe UI Semilight",
    monoFont: "Consolas",
    boldHeadings: false,
  },
  "consulting-sans": {
    id: "consulting-sans",
    name: "Georgia Executive + Segoe UI",
    headingFont: "Georgia",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "data-mono": {
    id: "data-mono",
    name: "Cambria + Georgia + Consolas",
    headingFont: "Cambria",
    bodyFont: "Georgia",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "atelier-garamond": {
    id: "atelier-garamond",
    name: "Garamond + Segoe UI",
    headingFont: "Garamond",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "draft-mono": {
    id: "draft-mono",
    name: "Consolas Architectural + Segoe UI",
    headingFont: "Consolas",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "nordic-light": {
    id: "nordic-light",
    name: "Segoe UI Semilight + UI",
    headingFont: "Segoe UI Semilight",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: false,
  },
  "brutalist-poster": {
    id: "brutalist-poster",
    name: "Impact Poster + Segoe UI + Consolas",
    headingFont: "Impact",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: false,
  },
  "industrial-mono": {
    id: "industrial-mono",
    name: "Bahnschrift + Consolas Telemetry",
    headingFont: "Bahnschrift",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "acid-display": {
    id: "acid-display",
    name: "Impact Condensed + Consolas",
    headingFont: "Impact",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: false,
  },
  "terminal-mono": {
    id: "terminal-mono",
    name: "Consolas Full Mainframe",
    headingFont: "Consolas",
    bodyFont: "Consolas",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "classic-franklin": {
    id: "classic-franklin",
    name: "Franklin Gothic + Georgia",
    headingFont: "Franklin Gothic Medium",
    bodyFont: "Georgia",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "modern-trebuchet": {
    id: "modern-trebuchet",
    name: "Trebuchet MS + Calibri",
    headingFont: "Trebuchet MS",
    bodyFont: "Calibri",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "geometric-century": {
    id: "geometric-century",
    name: "Century Gothic + Segoe UI",
    headingFont: "Century Gothic",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
  "editorial-antiqua": {
    id: "editorial-antiqua",
    name: "Book Antiqua + Segoe UI",
    headingFont: "Book Antiqua",
    bodyFont: "Segoe UI",
    monoFont: "Consolas",
    boldHeadings: true,
  },
};

export const COLOR_PALETTES: PaletteTokens[] = [
  {
    id: "kinfolk-editorial",
    name: "Kinfolk Warm Linen & Terracotta",
    canvasLight: "#F5F2EB",
    canvasDark: "#1D2124",
    surface: "#ECE7DD",
    surfaceAlt: "#E2DBD0",
    surfaceDark: "#262B30",
    ink: "#1D2124",
    inkSecondary: "#3A4045",
    muted: "#5F6466",
    inkOnDark: "#F4F1EA",
    mutedOnDark: "#B7B4AC",
    accent: "#A64424",
    accentBright: "#D97957",
    accentSoft: "#DFB8A4",
    accentTint: "#F5E9E3",
    border: "#D4CEC2",
    borderStrong: "#1D2124",
    borderDark: "#363C42",
    chartMuted: "#BFB8AA",
    success: "#1E6B4B",
    successTint: "#E7F3ED",
    warning: "#A15C07",
    warningTint: "#FBF3E4",
    danger: "#A62626",
    dangerTint: "#FAE9E9",
  },
  {
    id: "swiss-international",
    name: "Swiss Alabaster & Vermilion",
    canvasLight: "#FAFAF8",
    canvasDark: "#121212",
    surface: "#F1F0EC",
    surfaceAlt: "#E6E4DF",
    surfaceDark: "#1D1D1D",
    ink: "#121212",
    inkSecondary: "#2E2E2E",
    muted: "#62625E",
    inkOnDark: "#FAFAF8",
    mutedOnDark: "#AEAEA8",
    accent: "#D92B2B",
    accentBright: "#EF4E4E",
    accentSoft: "#F2B8B8",
    accentTint: "#FCEAEA",
    border: "#DCDAD3",
    borderStrong: "#121212",
    borderDark: "#333330",
    chartMuted: "#C2C0B8",
    success: "#166534",
    successTint: "#E7F5EC",
    warning: "#A16207",
    warningTint: "#FEF5E7",
    danger: "#D92B2B",
    dangerTint: "#FCEAEA",
  },
  {
    id: "japanese-ma",
    name: "Washi Paper & Indigo",
    canvasLight: "#F7F5F0",
    canvasDark: "#1E1D1B",
    surface: "#EFECE4",
    surfaceAlt: "#E5E1D6",
    surfaceDark: "#2A2825",
    ink: "#1E1D1B",
    inkSecondary: "#3E3C38",
    muted: "#6F6C65",
    inkOnDark: "#F7F5F0",
    mutedOnDark: "#B9B4AA",
    accent: "#2D4A63",
    accentBright: "#5C83A3",
    accentSoft: "#BACBD9",
    accentTint: "#EBF0F4",
    border: "#E0DCD3",
    borderStrong: "#1E1D1B",
    borderDark: "#3D3A35",
    chartMuted: "#C6C1B7",
    success: "#2D6A4F",
    successTint: "#E9F3EE",
    warning: "#9A6B2F",
    warningTint: "#F9F1E6",
    danger: "#9B2C2C",
    dangerTint: "#F9EBEB",
  },
  {
    id: "mckinsey-partner",
    name: "Executive Pearl & Cobalt",
    canvasLight: "#FCFCFD",
    canvasDark: "#051C2C",
    surface: "#F2F4F8",
    surfaceAlt: "#E5E9F0",
    surfaceDark: "#0D2B42",
    ink: "#051C2C",
    inkSecondary: "#23394A",
    muted: "#586774",
    inkOnDark: "#F8FAFC",
    mutedOnDark: "#B7C5D1",
    accent: "#1A4CE0",
    accentBright: "#4D78F5",
    accentSoft: "#B3C5FA",
    accentTint: "#EDF2FD",
    border: "#D9DFE6",
    borderStrong: "#051C2C",
    borderDark: "#1E425E",
    chartMuted: "#C1CBD6",
    success: "#0F766E",
    successTint: "#E6F4F1",
    warning: "#B45309",
    warningTint: "#FEF3C7",
    danger: "#BE123C",
    dangerTint: "#FFE4E6",
  },
  {
    id: "tufte-monograph",
    name: "Tufte Newsprint & Crimson",
    canvasLight: "#FAF6EE",
    canvasDark: "#191817",
    surface: "#F1ECE1",
    surfaceAlt: "#E6DFD1",
    surfaceDark: "#242220",
    ink: "#191817",
    inkSecondary: "#373431",
    muted: "#656059",
    inkOnDark: "#FAF6EE",
    mutedOnDark: "#BCB5AA",
    accent: "#B81D24",
    accentBright: "#DC444B",
    accentSoft: "#E7B4B6",
    accentTint: "#FCECEE",
    border: "#DCD4C6",
    borderStrong: "#191817",
    borderDark: "#3B3734",
    chartMuted: "#C4BCB0",
    success: "#1E6B4B",
    successTint: "#E7F3ED",
    warning: "#9F580A",
    warningTint: "#FCF2E3",
    danger: "#B81D24",
    dangerTint: "#FCECEE",
  },
  {
    id: "nocturne-gallery",
    name: "Matte Obsidian & Champagne Brass",
    canvasLight: "#F5F3EE",
    canvasDark: "#121316",
    surface: "#E9E6DE",
    surfaceAlt: "#DDD8CE",
    surfaceDark: "#1B1D22",
    ink: "#121316",
    inkSecondary: "#2F3239",
    muted: "#63666E",
    inkOnDark: "#F3F0E8",
    mutedOnDark: "#9E9B93",
    accent: "#C8A26A",
    accentBright: "#DFBE8A",
    accentSoft: "#E6D2B2",
    accentTint: "#28231B",
    border: "#D8D3C8",
    borderStrong: "#C8A26A",
    borderDark: "#2C2F37",
    chartMuted: "#474B56",
    success: "#3F9F78",
    successTint: "#162A22",
    warning: "#D99B38",
    warningTint: "#2D2314",
    danger: "#D95F5F",
    dangerTint: "#2E1919",
  },
  {
    id: "bauhaus-construct",
    name: "Weimar Plaster, Cobalt & Ochre",
    canvasLight: "#F4F1E8",
    canvasDark: "#18181A",
    surface: "#EAE5D9",
    surfaceAlt: "#DED8C8",
    surfaceDark: "#232326",
    ink: "#18181A",
    inkSecondary: "#36363A",
    muted: "#61605A",
    inkOnDark: "#F4F1E8",
    mutedOnDark: "#B5B2A8",
    accent: "#1D4ED8",
    accentBright: "#C98A1C",
    accentSoft: "#B8C9F5",
    accentTint: "#E9EFFC",
    border: "#D4CEC0",
    borderStrong: "#18181A",
    borderDark: "#38383D",
    chartMuted: "#BCB6A8",
    success: "#166534",
    successTint: "#E6F3EB",
    warning: "#C98A1C",
    warningTint: "#FAF1DC",
    danger: "#C82829",
    dangerTint: "#FBEAEA",
  },
  {
    id: "atelier-paper",
    name: "Atelier Alabaster & Burnt Clay",
    canvasLight: "#FAF7F2",
    canvasDark: "#1B1917",
    surface: "#F0EAE0",
    surfaceAlt: "#E5DDD0",
    surfaceDark: "#262320",
    ink: "#1B1917",
    inkSecondary: "#3B3733",
    muted: "#6D6760",
    inkOnDark: "#FAF7F2",
    mutedOnDark: "#BEB8AF",
    accent: "#C86442",
    accentBright: "#E08463",
    accentSoft: "#EAC2B4",
    accentTint: "#FBEFEA",
    border: "#E0D8CC",
    borderStrong: "#1B1917",
    borderDark: "#3B3632",
    chartMuted: "#CAC2B5",
    success: "#2F6F4E",
    successTint: "#E8F3EC",
    warning: "#B45309",
    warningTint: "#FEF3C7",
    danger: "#B91C1C",
    dangerTint: "#FEE2E2",
  },
  {
    id: "architect-blueprint",
    name: "Architectural Vellum & Prussian Blue",
    canvasLight: "#F3F6F9",
    canvasDark: "#0E2233",
    surface: "#E7EDF3",
    surfaceAlt: "#DAE3EC",
    surfaceDark: "#153047",
    ink: "#0E2233",
    inkSecondary: "#284056",
    muted: "#587085",
    inkOnDark: "#F3F6F9",
    mutedOnDark: "#ADC0D1",
    accent: "#1D5E8F",
    accentBright: "#4A8FC4",
    accentSoft: "#B3CEE3",
    accentTint: "#E6EFF6",
    border: "#CBD6E2",
    borderStrong: "#0E2233",
    borderDark: "#254969",
    chartMuted: "#B4C3D1",
    success: "#146C5B",
    successTint: "#E5F3F0",
    warning: "#A66314",
    warningTint: "#FBF2E4",
    danger: "#B4232C",
    dangerTint: "#FCEAEA",
  },
  {
    id: "nordic-monolith",
    name: "Birch Mist & Fjord Teal",
    canvasLight: "#F4F6F7",
    canvasDark: "#0E2424",
    surface: "#E9EEEE",
    surfaceAlt: "#DCE4E4",
    surfaceDark: "#163535",
    ink: "#0E2424",
    inkSecondary: "#2A4242",
    muted: "#586E6E",
    inkOnDark: "#F4F6F7",
    mutedOnDark: "#AFC2C2",
    accent: "#166B63",
    accentBright: "#2D9A8F",
    accentSoft: "#AAD4D0",
    accentTint: "#E6F3F1",
    border: "#D2DCDB",
    borderStrong: "#0E2424",
    borderDark: "#264D4D",
    chartMuted: "#B3C2C1",
    success: "#166B63",
    successTint: "#E6F3F1",
    warning: "#B45309",
    warningTint: "#FEF3C7",
    danger: "#BE123C",
    dangerTint: "#FFE4E6",
  },
  {
    id: "burn-the-chat",
    name: "Burn The Chat Cream, Ink & Marigold",
    canvasLight: "#FFF3E1",
    canvasDark: "#140D0A",
    surface: "#F6E2C3",
    surfaceAlt: "#ECD2AD",
    surfaceDark: "#2A1A14",
    ink: "#140D0A",
    inkSecondary: "#2A1A14",
    muted: "#5B4A42",
    inkOnDark: "#FFF3E1",
    mutedOnDark: "#F6E2C3",
    accent: "#FFC531",
    accentBright: "#FF4D1C",
    accentSoft: "#FFE08A",
    accentTint: "#FFF0C2",
    border: "#140D0A",
    borderStrong: "#140D0A",
    borderDark: "#3D2A21",
    chartMuted: "#E2241B",
    success: "#1D9A5B",
    successTint: "#E3F7EC",
    warning: "#FF4D1C",
    warningTint: "#FFE6DC",
    danger: "#E2241B",
    dangerTint: "#FFE0D6",
  },
  {
    id: "teenage-engineering",
    name: "Teenage Engineering Anodized & Signal Orange",
    canvasLight: "#EAE8E3",
    canvasDark: "#111111",
    surface: "#DFDDD7",
    surfaceAlt: "#D3D0C8",
    surfaceDark: "#1C1C1C",
    ink: "#111111",
    inkSecondary: "#262626",
    muted: "#5A5854",
    inkOnDark: "#EAE8E3",
    mutedOnDark: "#A6A49E",
    accent: "#FF5500",
    accentBright: "#FF6B1A",
    accentSoft: "#FFB38A",
    accentTint: "#FFEBE0",
    border: "#111111",
    borderStrong: "#111111",
    borderDark: "#363636",
    chartMuted: "#8A8882",
    success: "#00B86B",
    successTint: "#E0F7EC",
    warning: "#FF5500",
    warningTint: "#FFEBE0",
    danger: "#E2241B",
    dangerTint: "#FFE0DE",
  },
  {
    id: "risograph-zine",
    name: "Risograph Soy Pink, Cobalt & Sunflower",
    canvasLight: "#FAF4E8",
    canvasDark: "#1B1626",
    surface: "#F3E9D6",
    surfaceAlt: "#E8DAC0",
    surfaceDark: "#282038",
    ink: "#1D1B4B",
    inkSecondary: "#322F6B",
    muted: "#615D8C",
    inkOnDark: "#FAF4E8",
    mutedOnDark: "#B8B4D4",
    accent: "#FF48B0",
    accentBright: "#0078BF",
    accentSoft: "#FFB8E0",
    accentTint: "#FFE6F4",
    border: "#1D1B4B",
    borderStrong: "#1D1B4B",
    borderDark: "#453B6B",
    chartMuted: "#0078BF",
    success: "#00856F",
    successTint: "#E0F5F0",
    warning: "#E6B800",
    warningTint: "#FFF8D6",
    danger: "#E2241B",
    dangerTint: "#FFE0DE",
  },
  {
    id: "acid-cyber",
    name: "Acid Graphics Void, Lime & Magenta",
    canvasLight: "#070709",
    canvasDark: "#070709",
    surface: "#121218",
    surfaceAlt: "#1B1B24",
    surfaceDark: "#121218",
    ink: "#F4F4F6",
    inkSecondary: "#D8D8E4",
    muted: "#9A9AA8",
    inkOnDark: "#F4F4F6",
    mutedOnDark: "#9A9AA8",
    accent: "#CCFF00",
    accentBright: "#FF0099",
    accentSoft: "#E6FF80",
    accentTint: "#1E260A",
    border: "#CCFF00",
    borderStrong: "#CCFF00",
    borderDark: "#393948",
    chartMuted: "#FF0099",
    success: "#CCFF00",
    successTint: "#1A220A",
    warning: "#FF0099",
    warningTint: "#2A0A1E",
    danger: "#FF2A55",
    dangerTint: "#2E0C16",
  },
  {
    id: "gumroad-pop",
    name: "Gumroad Pop Pink, Chrome & Mint",
    canvasLight: "#F4F0E6",
    canvasDark: "#000000",
    surface: "#FFFFFF",
    surfaceAlt: "#E8E2D4",
    surfaceDark: "#1A1A1A",
    ink: "#000000",
    inkSecondary: "#222222",
    muted: "#525252",
    inkOnDark: "#FFFFFF",
    mutedOnDark: "#CCCCCC",
    accent: "#FF90E8",
    accentBright: "#FFC900",
    accentSoft: "#FFC8F3",
    accentTint: "#FFE8FA",
    border: "#000000",
    borderStrong: "#000000",
    borderDark: "#444444",
    chartMuted: "#23A094",
    success: "#23A094",
    successTint: "#DEF4F1",
    warning: "#FFC900",
    warningTint: "#FFF3BF",
    danger: "#E83A3A",
    dangerTint: "#FFE3E3",
  },
  {
    id: "neo-tokyo",
    name: "Neo-Tokyo Concrete, Hazard Yellow & Seal",
    canvasLight: "#E6E5DF",
    canvasDark: "#141414",
    surface: "#DBD9D1",
    surfaceAlt: "#CECCC2",
    surfaceDark: "#222222",
    ink: "#141414",
    inkSecondary: "#2E2E2B",
    muted: "#5C5C56",
    inkOnDark: "#F4F3EE",
    mutedOnDark: "#B5B4AD",
    accent: "#FFE600",
    accentBright: "#E60023",
    accentSoft: "#FFF280",
    accentTint: "#FFF9C4",
    border: "#141414",
    borderStrong: "#141414",
    borderDark: "#3E3E3E",
    chartMuted: "#4A4A46",
    success: "#008A4B",
    successTint: "#E0F2EA",
    warning: "#FFE600",
    warningTint: "#FFF8C2",
    danger: "#E60023",
    dangerTint: "#FCE1E4",
  },
  {
    id: "crt-terminal",
    name: "CRT Amber & Phosphor Green Mainframe",
    canvasLight: "#0B0E0C",
    canvasDark: "#0B0E0C",
    surface: "#121814",
    surfaceAlt: "#1A241E",
    surfaceDark: "#121814",
    ink: "#FFB000",
    inkSecondary: "#FFD166",
    muted: "#A67C2E",
    inkOnDark: "#FFB000",
    mutedOnDark: "#A67C2E",
    accent: "#FFB000",
    accentBright: "#33FF66",
    accentSoft: "#FFE099",
    accentTint: "#261E0A",
    border: "#3D2E10",
    borderStrong: "#FFB000",
    borderDark: "#2E2410",
    chartMuted: "#33FF66",
    success: "#33FF66",
    successTint: "#0D2414",
    warning: "#FFB000",
    warningTint: "#241B08",
    danger: "#FF4D4D",
    dangerTint: "#2B1010",
  },
  {
    id: "swiss-punk",
    name: "Swiss Punk Stark, Vermilion & Cyan",
    canvasLight: "#FFFFFF",
    canvasDark: "#0A0A0A",
    surface: "#F2F2F2",
    surfaceAlt: "#E4E4E4",
    surfaceDark: "#171717",
    ink: "#0A0A0A",
    inkSecondary: "#262626",
    muted: "#595959",
    inkOnDark: "#FFFFFF",
    mutedOnDark: "#B0B0B0",
    accent: "#FF1E00",
    accentBright: "#00D9FF",
    accentSoft: "#FF9F91",
    accentTint: "#FFE8E5",
    border: "#0A0A0A",
    borderStrong: "#0A0A0A",
    borderDark: "#383838",
    chartMuted: "#00D9FF",
    success: "#00A859",
    successTint: "#E0F5EA",
    warning: "#FF1E00",
    warningTint: "#FFE8E5",
    danger: "#FF1E00",
    dangerTint: "#FFE8E5",
  },
  // === Curated Community & Orthogonal VS Code Palettes ===
  {
    id: "neobrutalism-sky",
    name: "Neobrutalism.dev Sky & Cobalt",
    canvasLight: "#DCEAFE",
    canvasDark: "#0B1628",
    surface: "#FFFFFF",
    surfaceAlt: "#CFE0FC",
    surfaceDark: "#14223B",
    ink: "#000000",
    inkSecondary: "#1A1A1A",
    muted: "#44526A",
    inkOnDark: "#FFFFFF",
    mutedOnDark: "#B5C7E8",
    accent: "#5294FF",
    accentBright: "#FF4D50",
    accentSoft: "#A9C8FF",
    accentTint: "#EEF5FF",
    border: "#000000",
    borderStrong: "#000000",
    borderDark: "#38527D",
    chartMuted: "#7A83FF",
    success: "#05E17A",
    successTint: "#DCFCE7",
    warning: "#FACC00",
    warningTint: "#FEF9C3",
    danger: "#FF4D50",
    dangerTint: "#FEE2E2",
    chartSeries: ["#5294FF", "#FF4D50", "#FACC00", "#05E17A", "#7A83FF"],
  },
  {
    id: "retroui-yellow",
    name: "RetroUI Warm Paper & Electric Yellow",
    canvasLight: "#F5ECE7",
    canvasDark: "#1A1A1A",
    surface: "#FFFFFF",
    surfaceAlt: "#EAE0D9",
    surfaceDark: "#242424",
    ink: "#000000",
    inkSecondary: "#222222",
    muted: "#5A5A5A",
    inkOnDark: "#F5F5F5",
    mutedOnDark: "#A0A0A0",
    accent: "#FFDB33",
    accentBright: "#FF30CD",
    accentSoft: "#FAE583",
    accentTint: "#FFF8CF",
    border: "#000000",
    borderStrong: "#000000",
    borderDark: "#5C5C5C",
    chartMuted: "#C4A1FF",
    success: "#01B88F",
    successTint: "#DDFBF2",
    warning: "#FFDB33",
    warningTint: "#FFF8CF",
    danger: "#E63946",
    dangerTint: "#FDE8EA",
    chartSeries: ["#FFDB33", "#C4A1FF", "#01FFCC", "#E7F192", "#FF30CD"],
  },
  {
    id: "retroui-lavender",
    name: "RetroUI Lavender & Bubblegum",
    canvasLight: "#F9F5F2",
    canvasDark: "#121014",
    surface: "#FFFFFF",
    surfaceAlt: "#EDE5F7",
    surfaceDark: "#1D1921",
    ink: "#121014",
    inkSecondary: "#2E2833",
    muted: "#5B5669",
    inkOnDark: "#F7F4FA",
    mutedOnDark: "#B4ABC0",
    accent: "#C4A1FF",
    accentBright: "#FE91E9",
    accentSoft: "#E2D1FF",
    accentTint: "#F4EEFF",
    border: "#121014",
    borderStrong: "#121014",
    borderDark: "#3E3647",
    chartMuted: "#01FFCC",
    success: "#05C793",
    successTint: "#E0FAF2",
    warning: "#FED13B",
    warningTint: "#FFF6CF",
    danger: "#EA435F",
    dangerTint: "#FDE8EC",
    chartSeries: ["#C4A1FF", "#FE91E9", "#FED13B", "#01FFCC", "#121014"],
  },
  {
    id: "boldkit-dot-matrix",
    name: "BoldKit Dot-Matrix Indigo",
    canvasLight: "#F4F2FF",
    canvasDark: "#15112E",
    surface: "#FFFFFF",
    surfaceAlt: "#E8E4FB",
    surfaceDark: "#221C47",
    ink: "#2D2463",
    inkSecondary: "#453A88",
    muted: "#7066B2",
    inkOnDark: "#F4F2FF",
    mutedOnDark: "#B5AEE6",
    accent: "#5B4FCF",
    accentBright: "#FF6B6B",
    accentSoft: "#C4BEF5",
    accentTint: "#ECE9FE",
    border: "#5B4FCF",
    borderStrong: "#2D2463",
    borderDark: "#4B3FA3",
    chartMuted: "#9B94D4",
    success: "#00B894",
    successTint: "#DFF8F3",
    warning: "#FFD93D",
    warningTint: "#FFF8D1",
    danger: "#FF6B6B",
    dangerTint: "#FFE8E8",
    chartSeries: ["#5B4FCF", "#FF6B6B", "#00D4AA", "#FFD93D", "#9B59B6"],
  },
  {
    id: "sketchbook-paper",
    name: "Sketchbook Cream & Fountain Blue",
    canvasLight: "#FDF7F1",
    canvasDark: "#232220",
    surface: "#FFFFFF",
    surfaceAlt: "#F4ECE2",
    surfaceDark: "#2F2D2A",
    ink: "#3C3C3C",
    inkSecondary: "#41403E",
    muted: "#6F6B66",
    inkOnDark: "#FDF7F1",
    mutedOnDark: "#C7C0B8",
    accent: "#0B74D5",
    accentBright: "#A7342D",
    accentSoft: "#C6E1F8",
    accentTint: "#EDF5FC",
    border: "#41403E",
    borderStrong: "#1C1C1C",
    borderDark: "#5A5651",
    chartMuted: "#86A361",
    success: "#86A361",
    successTint: "#ECF2E5",
    warning: "#DDCD45",
    warningTint: "#FBF8D9",
    danger: "#A7342D",
    dangerTint: "#F8E6E4",
    chartSeries: ["#0B74D5", "#86A361", "#DDCD45", "#A7342D", "#41403E"],
  },
  {
    id: "classic-win95",
    name: "Classic Win95 Silver & Teal",
    canvasLight: "#C0C0C0",
    canvasDark: "#008080",
    surface: "#DFDFDF",
    surfaceAlt: "#B4B4B4",
    surfaceDark: "#000080",
    ink: "#000000",
    inkSecondary: "#222222",
    muted: "#505050",
    inkOnDark: "#FFFFFF",
    mutedOnDark: "#D6E8E8",
    accent: "#000080",
    accentBright: "#008080",
    accentSoft: "#7FA5CE",
    accentTint: "#D8E4F2",
    border: "#404040",
    borderStrong: "#000000",
    borderDark: "#808080",
    chartMuted: "#008080",
    success: "#008000",
    successTint: "#DCF5DC",
    warning: "#808000",
    warningTint: "#F5F5CC",
    danger: "#800000",
    dangerTint: "#F5D6D6",
    chartSeries: ["#000080", "#008080", "#800080", "#808000", "#800000"],
  },
  {
    id: "dracula",
    name: "Dracula (VS Code)",
    canvasLight: "#282A36",
    canvasDark: "#1E1F29",
    surface: "#343746",
    surfaceAlt: "#44475A",
    surfaceDark: "#21222C",
    ink: "#F8F8F2",
    inkSecondary: "#E6E6E0",
    muted: "#A6ACCD",
    inkOnDark: "#F8F8F2",
    mutedOnDark: "#A6ACCD",
    accent: "#BD93F9",
    accentBright: "#FF79C6",
    accentSoft: "#6272A4",
    accentTint: "#3B3E52",
    border: "#6272A4",
    borderStrong: "#BD93F9",
    borderDark: "#44475A",
    chartMuted: "#8BE9FD",
    success: "#50FA7B",
    successTint: "#203B2A",
    warning: "#F1FA8C",
    warningTint: "#3B3D22",
    danger: "#FF5555",
    dangerTint: "#402226",
    chartSeries: ["#BD93F9", "#FF79C6", "#8BE9FD", "#50FA7B", "#FFB86C"],
  },
  {
    id: "nord",
    name: "Nord Frost (VS Code)",
    canvasLight: "#2E3440",
    canvasDark: "#242933",
    surface: "#3B4252",
    surfaceAlt: "#434C5E",
    surfaceDark: "#2E3440",
    ink: "#ECEFF4",
    inkSecondary: "#E5E9F0",
    muted: "#9AA5B8",
    inkOnDark: "#ECEFF4",
    mutedOnDark: "#9AA5B8",
    accent: "#88C0D0",
    accentBright: "#81A1C1",
    accentSoft: "#4C566A",
    accentTint: "#384354",
    border: "#4C566A",
    borderStrong: "#88C0D0",
    borderDark: "#434C5E",
    chartMuted: "#5E81AC",
    success: "#A3BE8C",
    successTint: "#313B33",
    warning: "#EBCB8B",
    warningTint: "#40392E",
    danger: "#BF616A",
    dangerTint: "#412C31",
    chartSeries: ["#88C0D0", "#81A1C1", "#A3BE8C", "#EBCB8B", "#B48EAD"],
  },
  {
    id: "solarized-light",
    name: "Solarized Light (VS Code)",
    canvasLight: "#FDF6E3",
    canvasDark: "#002B36",
    surface: "#EEE8D5",
    surfaceAlt: "#E5DEC8",
    surfaceDark: "#073642",
    ink: "#073642",
    inkSecondary: "#586E75",
    muted: "#657B83",
    inkOnDark: "#FDF6E3",
    mutedOnDark: "#93A1A1",
    accent: "#268BD2",
    accentBright: "#CB4B16",
    accentSoft: "#93A1A1",
    accentTint: "#E6EEF0",
    border: "#D3CBB4",
    borderStrong: "#073642",
    borderDark: "#586E75",
    chartMuted: "#2AA198",
    success: "#859900",
    successTint: "#ECEFD8",
    warning: "#B58900",
    warningTint: "#F5EDD2",
    danger: "#DC322F",
    dangerTint: "#F7E1E0",
    chartSeries: ["#268BD2", "#2AA198", "#859900", "#CB4B16", "#6C71C4"],
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha (VS Code)",
    canvasLight: "#1E1E2E",
    canvasDark: "#11111B",
    surface: "#313244",
    surfaceAlt: "#45475A",
    surfaceDark: "#181825",
    ink: "#CDD6F4",
    inkSecondary: "#BAC2DE",
    muted: "#9399B2",
    inkOnDark: "#CDD6F4",
    mutedOnDark: "#9399B2",
    accent: "#CBA6F7",
    accentBright: "#F5C2E7",
    accentSoft: "#585B70",
    accentTint: "#312B44",
    border: "#45475A",
    borderStrong: "#CBA6F7",
    borderDark: "#313244",
    chartMuted: "#89B4FA",
    success: "#A6E3A1",
    successTint: "#203326",
    warning: "#F9E2AF",
    warningTint: "#3B3424",
    danger: "#F38BA8",
    dangerTint: "#3E222E",
    chartSeries: ["#CBA6F7", "#89B4FA", "#A6E3A1", "#FAB387", "#F5C2E7"],
  },
  {
    id: "one-dark-pro",
    name: "One Dark Pro (VS Code)",
    canvasLight: "#282C34",
    canvasDark: "#21252B",
    surface: "#313640",
    surfaceAlt: "#3B4048",
    surfaceDark: "#21252B",
    ink: "#ABB2BF",
    inkSecondary: "#D7DAE0",
    muted: "#7F848E",
    inkOnDark: "#E6E9EF",
    mutedOnDark: "#7F848E",
    accent: "#61AFEF",
    accentBright: "#E06C75",
    accentSoft: "#4B5263",
    accentTint: "#2C3542",
    border: "#3E4451",
    borderStrong: "#61AFEF",
    borderDark: "#3E4451",
    chartMuted: "#56B6C2",
    success: "#98C379",
    successTint: "#2A3427",
    warning: "#E5C07B",
    warningTint: "#383123",
    danger: "#E06C75",
    dangerTint: "#3B2427",
    chartSeries: ["#61AFEF", "#98C379", "#E5C07B", "#C678DD", "#E06C75"],
  },
  {
    id: "sage-charcoal",
    name: "Sage Paper & Charcoal",
    canvasLight: "#F2F5F1",
    canvasDark: "#1C2420",
    surface: "#FFFFFF",
    surfaceAlt: "#E3EAE2",
    surfaceDark: "#26312C",
    ink: "#1E2622",
    inkSecondary: "#37443E",
    muted: "#596861",
    inkOnDark: "#F2F5F1",
    mutedOnDark: "#B4C2BA",
    accent: "#2E6B52",
    accentBright: "#4B9475",
    accentSoft: "#B8D6C8",
    accentTint: "#E5F0EB",
    border: "#C9D4CA",
    borderStrong: "#1E2622",
    borderDark: "#384840",
    chartMuted: "#8CA397",
    success: "#2E6B52",
    successTint: "#E5F0EB",
    warning: "#B07A19",
    warningTint: "#FBF2DF",
    danger: "#A93226",
    dangerTint: "#F8E6E4",
    chartSeries: ["#2E6B52", "#4B9475", "#B07A19", "#5C768D", "#1E2622"],
  },
  {
    id: "burgundy-editorial",
    name: "Burgundy & Cream Press",
    canvasLight: "#FAF5F2",
    canvasDark: "#281116",
    surface: "#FFFFFF",
    surfaceAlt: "#EFE4DE",
    surfaceDark: "#381A20",
    ink: "#221618",
    inkSecondary: "#453034",
    muted: "#6E565A",
    inkOnDark: "#FAF5F2",
    mutedOnDark: "#CEB5B9",
    accent: "#7D1E2E",
    accentBright: "#C24156",
    accentSoft: "#DFBAC0",
    accentTint: "#F7E9EC",
    border: "#D8C9C3",
    borderStrong: "#221618",
    borderDark: "#4E2A31",
    chartMuted: "#B79EA2",
    success: "#1F6B4E",
    successTint: "#E6F2EC",
    warning: "#A66A14",
    warningTint: "#FBF2E1",
    danger: "#A11F2D",
    dangerTint: "#F9E6E8",
    chartSeries: ["#7D1E2E", "#C24156", "#A66A14", "#475569", "#221618"],
  },
  {
    id: "slate-rose",
    name: "Slate Blue & Dusty Rose",
    canvasLight: "#F5F7FA",
    canvasDark: "#19202B",
    surface: "#FFFFFF",
    surfaceAlt: "#E7ECF3",
    surfaceDark: "#232D3D",
    ink: "#1A222E",
    inkSecondary: "#384659",
    muted: "#5A6B80",
    inkOnDark: "#F5F7FA",
    mutedOnDark: "#B4C0CF",
    accent: "#3B5998",
    accentBright: "#C25975",
    accentSoft: "#C4D1E8",
    accentTint: "#EBF0F8",
    border: "#CCD5E0",
    borderStrong: "#1A222E",
    borderDark: "#344257",
    chartMuted: "#8F9EB3",
    success: "#1E745B",
    successTint: "#E5F4EF",
    warning: "#B37414",
    warningTint: "#FBF2E1",
    danger: "#B33A4F",
    dangerTint: "#F9E8EB",
    chartSeries: ["#3B5998", "#C25975", "#1E745B", "#B37414", "#5A6B80"],
  },
  {
    id: "kyoto-matcha",
    name: "Kyoto Matcha & Ink",
    canvasLight: "#F6F4EC",
    canvasDark: "#1B2218",
    surface: "#FFFFFF",
    surfaceAlt: "#E8E5D7",
    surfaceDark: "#262F22",
    ink: "#1D221A",
    inkSecondary: "#3D4538",
    muted: "#626B5C",
    inkOnDark: "#F6F4EC",
    mutedOnDark: "#BFC6B7",
    accent: "#4A6E35",
    accentBright: "#C47A2C",
    accentSoft: "#C8D9B8",
    accentTint: "#EDF2E7",
    border: "#D4D1C2",
    borderStrong: "#1D221A",
    borderDark: "#3B4735",
    chartMuted: "#9BA38E",
    success: "#4A6E35",
    successTint: "#EDF2E7",
    warning: "#C47A2C",
    warningTint: "#FAF0E2",
    danger: "#A1362B",
    dangerTint: "#F7E6E4",
    chartSeries: ["#4A6E35", "#C47A2C", "#3A5F6B", "#8C6D46", "#1D221A"],
  },
  {
    id: "espresso-cream",
    name: "Espresso & Warm Cream",
    canvasLight: "#FAF4EC",
    canvasDark: "#211610",
    surface: "#FFFFFF",
    surfaceAlt: "#EFE5D8",
    surfaceDark: "#2F2017",
    ink: "#261A14",
    inkSecondary: "#4A362B",
    muted: "#725C4F",
    inkOnDark: "#FAF4EC",
    mutedOnDark: "#CCB9AC",
    accent: "#8C4A27",
    accentBright: "#D4883A",
    accentSoft: "#E0C4AE",
    accentTint: "#F6EBE2",
    border: "#DBCDBD",
    borderStrong: "#261A14",
    borderDark: "#4A3427",
    chartMuted: "#B69F8F",
    success: "#2F6F4E",
    successTint: "#E7F2EC",
    warning: "#C07A18",
    warningTint: "#FBF2E1",
    danger: "#A63226",
    dangerTint: "#F8E6E4",
    chartSeries: ["#8C4A27", "#D4883A", "#2F6F4E", "#5C6B73", "#261A14"],
  },
  {
    id: "marine-coral",
    name: "Marine Navy & Coral",
    canvasLight: "#F4F7F9",
    canvasDark: "#0F2233",
    surface: "#FFFFFF",
    surfaceAlt: "#E3ECF2",
    surfaceDark: "#183047",
    ink: "#10202E",
    inkSecondary: "#2F485E",
    muted: "#586E82",
    inkOnDark: "#F4F7F9",
    mutedOnDark: "#B3C5D4",
    accent: "#D95D39",
    accentBright: "#1B6B93",
    accentSoft: "#F2C4B6",
    accentTint: "#FBECE7",
    border: "#C9D6E0",
    borderStrong: "#10202E",
    borderDark: "#294761",
    chartMuted: "#8AA3B8",
    success: "#1E7F65",
    successTint: "#E5F5F0",
    warning: "#D4881C",
    warningTint: "#FBF2E1",
    danger: "#C0392B",
    dangerTint: "#F9E6E4",
    chartSeries: ["#1B6B93", "#D95D39", "#1E7F65", "#D4881C", "#10202E"],
  },
  {
    id: "desert-sand",
    name: "Desert Sand & Indigo",
    canvasLight: "#F8F2E8",
    canvasDark: "#1F1D2E",
    surface: "#FFFFFF",
    surfaceAlt: "#EDE3D3",
    surfaceDark: "#2B2840",
    ink: "#241F1B",
    inkSecondary: "#473E37",
    muted: "#6E6359",
    inkOnDark: "#F8F2E8",
    mutedOnDark: "#C7C0B8",
    accent: "#3D407D",
    accentBright: "#C96A32",
    accentSoft: "#C4C6E3",
    accentTint: "#ECECF6",
    border: "#D9CEBD",
    borderStrong: "#241F1B",
    borderDark: "#433F5E",
    chartMuted: "#A89B8B",
    success: "#2D7A57",
    successTint: "#E6F4ED",
    warning: "#C96A32",
    warningTint: "#FAECE2",
    danger: "#B0342A",
    dangerTint: "#F8E6E4",
    chartSeries: ["#3D407D", "#C96A32", "#2D7A57", "#8A6D46", "#241F1B"],
  },
  {
    id: "obsidian-mint",
    name: "Obsidian & Electric Mint",
    canvasLight: "#121619",
    canvasDark: "#0B0E10",
    surface: "#1B2226",
    surfaceAlt: "#242D33",
    surfaceDark: "#14191C",
    ink: "#EEF2F3",
    inkSecondary: "#D0D9DC",
    muted: "#8C9CA3",
    inkOnDark: "#EEF2F3",
    mutedOnDark: "#8C9CA3",
    accent: "#2EE6A6",
    accentBright: "#5CE1E6",
    accentSoft: "#1B4D3E",
    accentTint: "#162C26",
    border: "#2E3A40",
    borderStrong: "#2EE6A6",
    borderDark: "#2E3A40",
    chartMuted: "#5B717A",
    success: "#2EE6A6",
    successTint: "#162C26",
    warning: "#F5C451",
    warningTint: "#332B15",
    danger: "#FF6B6B",
    dangerTint: "#381E20",
    chartSeries: ["#2EE6A6", "#5CE1E6", "#F5C451", "#A78BFA", "#FF6B6B"],
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "kinfolk-editorial",
    name: "Kinfolk Editorial",
    tagline: "Warm linen, Georgia serif hierarchy, quiet hairline rules",
    contentVoice: "Magazine feature prose: thoughtful thesis headlines, warm narrative subtitles, measured pacing.",
    category: "editorial",
    paletteId: "kinfolk-editorial",
    typographyId: "editorial-serif",
    surfaceMode: "editorial-rules",
    composition: "editorial-split",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "swiss-international",
    name: "Swiss International",
    tagline: "2-column asymmetric rail with oversized folios & rigid grid",
    contentVoice: "Objective modernist clarity: declarative assertions on the left rail, structured proof on the right.",
    category: "editorial",
    paletteId: "swiss-international",
    typographyId: "swiss-grotesk",
    surfaceMode: "swiss-grid",
    composition: "swiss-rail",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "japanese-ma",
    name: "Japanese Ma",
    tagline: "Expansive negative space, whisper rules, serene restraint",
    contentVoice: "Poetic restraint: one distilled idea per slide, minimal words, generous silence and breathing room.",
    category: "editorial",
    paletteId: "japanese-ma",
    typographyId: "japanese-palatino",
    surfaceMode: "editorial-rules",
    composition: "japanese-ma",
    density: "airy",
    coverMode: "hero-dark",
  },
  {
    id: "mckinsey-partner",
    name: "FT Broadsheet & Partner Strategy",
    tagline: "Double-rule financial broadsheet precision, navy cover & cobalt poise",
    contentVoice: "Financial-broadsheet precision: assertion-evidence headlines, quantified impact, tight executive takeaways.",
    category: "corporate",
    paletteId: "mckinsey-partner",
    typographyId: "consulting-sans",
    surfaceMode: "editorial-rules",
    composition: "executive-navy",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "tufte-monograph",
    name: "Tufte Monograph",
    tagline: "Archival newsprint, maximum data-ink, zero slide decoration",
    contentVoice: "Data-journalism rigor: evidence-first headlines, dense scannable tables, exact units and sources.",
    category: "editorial",
    paletteId: "tufte-monograph",
    typographyId: "data-mono",
    surfaceMode: "editorial-rules",
    composition: "tufte-paper",
    density: "compact",
    coverMode: "all-light",
  },
  {
    id: "nocturne-gallery",
    name: "Nocturne Gallery",
    tagline: "All-dark matte obsidian exhibition frames & champagne brass",
    contentVoice: "Exhibition-catalog poise: dramatic short titles, curated hero numbers, calm authority.",
    category: "editorial",
    paletteId: "nocturne-gallery",
    typographyId: "editorial-serif",
    surfaceMode: "editorial-rules",
    composition: "nocturne-gallery",
    density: "balanced",
    coverMode: "all-dark",
  },
  {
    id: "bauhaus-construct",
    name: "Bauhaus Constructivist",
    tagline: "Primary cobalt & ochre structural massing, pure geometry",
    contentVoice: "Constructivist directness: geometric clarity, functional contrasts, crisp modular points.",
    category: "editorial",
    paletteId: "bauhaus-construct",
    typographyId: "swiss-grotesk",
    surfaceMode: "swiss-grid",
    composition: "bauhaus-block",
    density: "balanced",
    coverMode: "all-light",
  },
  {
    id: "atelier-paper",
    name: "Atelier Luxury Monograph",
    tagline: "Double-matted alabaster cover, Garamond display & burnt-clay restraint",
    contentVoice: "Luxury-house refinement: understated confidence, crafted phrasing, unhurried rhythm.",
    category: "corporate",
    paletteId: "atelier-paper",
    typographyId: "atelier-garamond",
    surfaceMode: "soft-tonal",
    composition: "atelier-warm",
    density: "airy",
    coverMode: "all-light",
  },
  {
    id: "architect-blueprint",
    name: "Architect Blueprint",
    tagline: "Technical vellum registration marks & monospace folios",
    contentVoice: "Engineering-spec discipline: structured architecture breakdowns, clear milestones, exact benchmarks.",
    category: "corporate",
    paletteId: "architect-blueprint",
    typographyId: "draft-mono",
    surfaceMode: "swiss-grid",
    composition: "blueprint-draft",
    density: "compact",
    coverMode: "hero-dark",
  },
  {
    id: "nordic-monolith",
    name: "Nordic Sculptural (B&O)",
    tagline: "Birch mist, brushed fjord teal monolith & serene Semilight craft",
    contentVoice: "Calm Scandinavian clarity: uncluttered headlines, balanced whitespace, quiet precision.",
    category: "corporate",
    paletteId: "nordic-monolith",
    typographyId: "nordic-light",
    surfaceMode: "editorial-rules",
    composition: "nordic-clean",
    density: "airy",
    coverMode: "hero-dark",
  },
  {
    id: "burn-the-chat",
    name: "Burn The Chat (Neo-Brutalist)",
    tagline: "Warm cream paper, 2pt ink strokes, hard offset shadows & marigold gold",
    contentVoice: "Bold manifesto energy: punchy uppercase-ready claims, sharp contrasts, zero corporate jargon, vivid proof.",
    category: "bold",
    paletteId: "burn-the-chat",
    typographyId: "brutalist-poster",
    surfaceMode: "swiss-grid",
    composition: "brutalist-poster",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "teenage-engineering",
    name: "Teenage Engineering Industrial",
    tagline: "Anodized hardware grid, signal orange LEDs & mono telemetry labels",
    contentVoice: "Precision hardware spec-sheet tone: crisp technical labels, exact numbers with units, clean component grids.",
    category: "bold",
    paletteId: "teenage-engineering",
    typographyId: "industrial-mono",
    surfaceMode: "swiss-grid",
    composition: "industrial-te",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "risograph-zine",
    name: "Risograph Zine (Overprint)",
    tagline: "Translucent misregistered pink, cobalt & yellow soy-ink overprints",
    contentVoice: "Indie art-zine voice: lively, direct, high-personality phrasing with punchy callouts and visual rhythm.",
    category: "bold",
    paletteId: "risograph-zine",
    typographyId: "swiss-grotesk",
    surfaceMode: "swiss-grid",
    composition: "riso-overprint",
    density: "balanced",
    coverMode: "all-light",
  },
  {
    id: "acid-cyber",
    name: "Acid Graphics / Y2K Rave",
    tagline: "Void black, toxic acid lime wireframes & hot magenta poster bars",
    contentVoice: "High-voltage launch copy: terse, kinetic headlines, bold metrics, stark contrast.",
    category: "bold",
    paletteId: "acid-cyber",
    typographyId: "acid-display",
    surfaceMode: "swiss-grid",
    composition: "acid-wireframe",
    density: "balanced",
    coverMode: "all-dark",
  },
  {
    id: "gumroad-pop",
    name: "Gumroad Pop Brutalism",
    tagline: "Bubblegum pink, chrome yellow & electric mint with hard black shadows",
    contentVoice: "Creator-launch directness: conversational, high-energy, benefit-first headlines and crisp proof.",
    category: "bold",
    paletteId: "gumroad-pop",
    typographyId: "brutalist-poster",
    surfaceMode: "swiss-grid",
    composition: "gumroad-pop",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "neo-tokyo",
    name: "Neo-Tokyo Signage",
    tagline: "Concrete transit bands, hazard yellow blocks & crimson stamps",
    contentVoice: "Technical transit-signage clarity: numbered sections, terse high-signal phrases, sharp contrasts.",
    category: "bold",
    paletteId: "neo-tokyo",
    typographyId: "industrial-mono",
    surfaceMode: "swiss-grid",
    composition: "neo-tokyo",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "crt-terminal",
    name: "CRT Amber Mainframe",
    tagline: "Phosphor amber terminal frames, full-mono data & emerald LEDs",
    contentVoice: "Systems-telemetry voice: concise monospace metrics, structured tables, zero fluff.",
    category: "bold",
    paletteId: "crt-terminal",
    typographyId: "terminal-mono",
    surfaceMode: "swiss-grid",
    composition: "crt-terminal",
    density: "compact",
    coverMode: "all-dark",
  },
  {
    id: "swiss-punk",
    name: "Swiss Punk (Weingart)",
    tagline: "Stark monochrome slammed with screaming vermilion & electric cyan",
    contentVoice: "Provocative poster statements: short dramatic headlines paired with razor-sharp supporting points.",
    category: "bold",
    paletteId: "swiss-punk",
    typographyId: "acid-display",
    surfaceMode: "swiss-grid",
    composition: "swiss-punk",
    density: "balanced",
    coverMode: "hero-dark",
  },
  {
    id: "neobrutalism-sky",
    name: "Neobrutalism.dev (Sky & Cobalt)",
    tagline: "Icy sky canvas, 5pt rounded black strokes, 4pt hard shadow & punchy 5-series charts",
    contentVoice: "Crisp builder energy: plain-spoken headlines, sharp proof cards, playful yet ultra-legible hierarchy.",
    category: "bold",
    paletteId: "neobrutalism-sky",
    typographyId: "swiss-grotesk",
    surfaceMode: "swiss-grid",
    composition: "brutalist-poster",
    density: "balanced",
    coverMode: "all-light",
    eraId: "brutalist-rounded",
    emphasisMark: "underline",
  },
  {
    id: "retroui-yellow",
    name: "RetroUI Sharp (Yellow & Paper)",
    tagline: "Zero-radius sharp brutalism, 7-tier hard shadows, warm paper & electric yellow",
    contentVoice: "Punchy indie-launch voice: memorable claims, sharp contrasts, zero filler words.",
    category: "bold",
    paletteId: "retroui-yellow",
    typographyId: "brutalist-poster",
    surfaceMode: "swiss-grid",
    composition: "brutalist-poster",
    density: "balanced",
    coverMode: "hero-dark",
    eraId: "brutalist-sharp",
    emphasisMark: "highlight",
  },
  {
    id: "retroui-lavender",
    name: "RetroUI Lavender Pop",
    tagline: "Sharp black borders, warm stone stock, soft lavender & bubblegum accents",
    contentVoice: "Playful editorial voice: witty clarity, bold numeric anchors, fresh visual contrast.",
    category: "bold",
    paletteId: "retroui-lavender",
    typographyId: "swiss-grotesk",
    surfaceMode: "swiss-grid",
    composition: "gumroad-pop",
    density: "balanced",
    coverMode: "all-light",
    eraId: "brutalist-sharp",
    emphasisMark: "box",
  },
  {
    id: "boldkit-dot-matrix",
    name: "BoldKit Dot-Matrix Indigo",
    tagline: "Nothing-inspired dot grid, royal indigo frames & tinted offset shadows",
    contentVoice: "Crisp product-design voice: structured clarity, telemetry callouts, high visual craft.",
    category: "bold",
    paletteId: "boldkit-dot-matrix",
    typographyId: "industrial-mono",
    surfaceMode: "swiss-grid",
    composition: "industrial-te",
    density: "balanced",
    coverMode: "all-light",
    eraId: "dot-matrix",
    emphasisMark: "bracket",
  },
  {
    id: "sketchbook-paper",
    name: "Sketchbook Paper (Rough.js)",
    tagline: "Warm cream paper, wobbly ink frames, hachure bars & hand-drawn emphasis marks",
    contentVoice: "Thoughtful whiteboard storyteller: explain mechanisms clearly like sketching on paper with a founder.",
    category: "sketch",
    paletteId: "sketchbook-paper",
    typographyId: "editorial-serif",
    surfaceMode: "editorial-rules",
    composition: "editorial-split",
    density: "balanced",
    coverMode: "all-light",
    eraId: "sketchbook",
    emphasisMark: "highlight",
    illustration: "sketch-spark",
  },
  {
    id: "classic-win95",
    name: "Classic Win95 Retro OS",
    tagline: "NostalgiaUI silver bevel chrome, titlebar navy & crisp 90s teal contrast",
    contentVoice: "Wry retro-systems voice: crisp labeled panels, playful nostalgia with real analytical rigor.",
    category: "bold",
    paletteId: "classic-win95",
    typographyId: "draft-mono",
    surfaceMode: "swiss-grid",
    composition: "industrial-te",
    density: "compact",
    coverMode: "all-light",
    eraId: "classic-win",
    emphasisMark: "box",
  },
];

export const EXPLORE_MIX_REBEL_IDS = [
  "burn-the-chat",
  "sketchbook-paper",
  "retroui-yellow",
  "boldkit-dot-matrix",
  "neobrutalism-sky",
  "classic-win95",
  "mckinsey-partner",
  "nocturne-gallery",
] as const;

export const EXPLORE_5_STYLE_IDS = [
  "burn-the-chat",
  "teenage-engineering",
  "risograph-zine",
  "acid-cyber",
  "nocturne-gallery",
] as const;

export const EXPLORE_10_STYLE_IDS = [
  "burn-the-chat",
  "teenage-engineering",
  "risograph-zine",
  "acid-cyber",
  "gumroad-pop",
  "neo-tokyo",
  "crt-terminal",
  "swiss-punk",
  "mckinsey-partner",
  "nocturne-gallery",
];

const LEGACY_PRESET_ALIASES: Record<string, string> = {
  editorial: "kinfolk-editorial",
  mckinsey: "mckinsey-partner",
  anthropic: "atelier-paper",
  bcg: "nordic-monolith",
  "data-journalism": "tufte-monograph",
  "dark-executive": "nocturne-gallery",
};

const LEGACY_PALETTE_ALIASES: Record<string, string> = {
  "editorial-terracotta": "kinfolk-editorial",
  "mckinsey-navy": "mckinsey-partner",
  "anthropic-coral": "atelier-paper",
  "bcg-forest": "nordic-monolith",
  "economist-crimson": "tufte-monograph",
  "swiss-mono": "swiss-international",
  "obsidian-gold": "nocturne-gallery",
  "nordic-frost": "architect-blueprint",
};

export function registerCustomDesignPreset(
  preset: StylePreset,
  palette: PaletteTokens,
): void {
  const palIdx = COLOR_PALETTES.findIndex((p) => p.id === palette.id);
  if (palIdx >= 0) {
    COLOR_PALETTES[palIdx] = palette;
  } else {
    COLOR_PALETTES.push(palette);
  }
  const preIdx = STYLE_PRESETS.findIndex((p) => p.id === preset.id);
  if (preIdx >= 0) {
    STYLE_PRESETS[preIdx] = preset;
  } else {
    STYLE_PRESETS.push(preset);
  }
}

export function findPreset(presetId?: string): StylePreset {
  if (!presetId) return STYLE_PRESETS[0];
  const resolvedId = LEGACY_PRESET_ALIASES[presetId] ?? presetId;
  return STYLE_PRESETS.find((p) => p.id === resolvedId) ?? STYLE_PRESETS[0];
}

export function inferEraForComposition(composition: CompositionStyle): StyleEraId {
  switch (composition) {
    case "brutalist-poster":
    case "gumroad-pop":
    case "neo-tokyo":
    case "swiss-punk":
      return "brutalist-sharp";
    case "industrial-te":
      return "dot-matrix";
    case "riso-overprint":
      return "riso";
    case "crt-terminal":
    case "acid-wireframe":
      return "terminal";
    case "blueprint-draft":
      return "blueprint";
    case "atelier-warm":
    case "nocturne-gallery":
      return "luxury";
    case "swiss-rail":
    case "bauhaus-block":
      return "swiss";
    default:
      return "editorial";
  }
}

export function resolveEra(style: Pick<DeckStyleConfig, "eraId" | "composition">): EraTokens {
  const id = style.eraId ?? inferEraForComposition(style.composition);
  return STYLE_ERAS[id] ?? STYLE_ERAS.editorial;
}

/** Excalidraw-inspired dark-mode transform: invert(93%) + hue-rotate(180deg). */
export function applyDarkModeFilter(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r0 = parseInt(clean.slice(0, 2), 16);
  const g0 = parseInt(clean.slice(2, 4), 16);
  const b0 = parseInt(clean.slice(4, 6), 16);
  const p = 0.93;
  const inv = (c: number) => Math.max(0, Math.min(255, c * (1 - p) + (255 - c) * p));
  const ri = inv(r0);
  const gi = inv(g0);
  const bi = inv(b0);
  // 180deg hue-rotation matrix (matches Excalidraw packages/common/src/colors.ts)
  const rr = Math.round(Math.max(0, Math.min(255, -0.574 * ri + 1.43 * gi + 0.144 * bi)));
  const gg = Math.round(Math.max(0, Math.min(255, 0.426 * ri + 0.43 * gi + 0.144 * bi)));
  const bb = Math.round(Math.max(0, Math.min(255, 0.426 * ri + 1.43 * gi - 0.856 * bi)));
  return `#${rr.toString(16).padStart(2, "0")}${gg.toString(16).padStart(2, "0")}${bb.toString(16).padStart(2, "0")}`.toUpperCase();
}

export function applyDarkModeToPalette(base: PaletteTokens): PaletteTokens {
  return {
    ...base,
    canvasLight: applyDarkModeFilter(base.canvasLight),
    surface: applyDarkModeFilter(base.surface),
    surfaceAlt: applyDarkModeFilter(base.surfaceAlt),
    ink: applyDarkModeFilter(base.ink),
    inkSecondary: applyDarkModeFilter(base.inkSecondary),
    muted: applyDarkModeFilter(base.muted),
    border: applyDarkModeFilter(base.border),
    borderStrong: applyDarkModeFilter(base.borderStrong),
    accentTint: applyDarkModeFilter(base.accentTint),
    chartSeries: base.chartSeries?.map((c) => applyDarkModeFilter(c)),
  };
}

function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0.5;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

/** WCAG 2.1 contrast ratio between two #RRGGBB colors (1..21). */
export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function mixHex(a: string, b: string, t: number): string {
  const ca = a.trim().replace(/^#/, "");
  const cb = b.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(ca) || !/^[0-9a-fA-F]{6}$/.test(cb)) return a;
  const r = Math.round(parseInt(ca.slice(0, 2), 16) * (1 - t) + parseInt(cb.slice(0, 2), 16) * t);
  const g = Math.round(parseInt(ca.slice(2, 4), 16) * (1 - t) + parseInt(cb.slice(2, 4), 16) * t);
  const bl = Math.round(parseInt(ca.slice(4, 6), 16) * (1 - t) + parseInt(cb.slice(4, 6), 16) * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`.toUpperCase();
}

function normHex6(hex: string | undefined, fallback: string): string {
  const c = (hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(c)) return `#${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(c)) return `#${c}`.toUpperCase();
  return fallback;
}

/** Registers (or updates) a user-created custom palette so it appears in carousels & renders live. */
export function registerCustomPalette(opts: {
  id?: string;
  name: string;
  canvasLight: string;
  surface: string;
  ink: string;
  accent: string;
  canvasDark?: string;
}): PaletteTokens {
  const canvasLight = normHex6(opts.canvasLight, "#FAF8F4");
  const surface = normHex6(opts.surface, mixHex(canvasLight, "#000000", 0.05));
  const ink = normHex6(opts.ink, "#18181B");
  const accent = normHex6(opts.accent, "#2563EB");
  const canvasDark = normHex6(
    opts.canvasDark,
    relativeLuminance(canvasLight) < 0.2 ? canvasLight : mixHex(ink, "#000000", 0.25),
  );
  const slug =
    opts.id ||
    `custom-${opts.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "palette"}`;
  const palette: PaletteTokens = {
    id: slug,
    name: opts.name.trim() || "Custom Palette",
    canvasLight,
    canvasDark,
    surface,
    surfaceAlt: mixHex(surface, ink, 0.06),
    surfaceDark: mixHex(canvasDark, "#FFFFFF", 0.09),
    ink,
    inkSecondary: mixHex(ink, canvasLight, 0.14),
    muted: mixHex(ink, canvasLight, 0.42),
    inkOnDark: contrastRatio("#FFFDF9", canvasDark) >= 4.5 ? "#FFFDF9" : "#F4F4F5",
    mutedOnDark: mixHex(canvasDark, "#FFFFFF", 0.65),
    accent,
    accentBright: mixHex(accent, "#FFFFFF", 0.16),
    accentSoft: mixHex(accent, canvasLight, 0.72),
    accentTint: mixHex(accent, canvasLight, 0.86),
    border: mixHex(ink, canvasLight, 0.72),
    borderStrong: ink,
    borderDark: mixHex(canvasDark, "#FFFFFF", 0.22),
    chartMuted: mixHex(ink, canvasLight, 0.65),
    success: "#15803D",
    successTint: "#DCFCE7",
    warning: "#B45309",
    warningTint: "#FEF3C7",
    danger: "#B91C1C",
    dangerTint: "#FEE2E2",
    chartSeries: [accent, mixHex(accent, ink, 0.35), mixHex(accent, canvasLight, 0.4), ink],
  };
  const existingIdx = COLOR_PALETTES.findIndex((p) => p.id === palette.id);
  if (existingIdx >= 0) COLOR_PALETTES[existingIdx] = palette;
  else COLOR_PALETTES.push(palette);
  return palette;
}

const INTRINSICALLY_HEAVY_FONTS_RE = /^(impact|anton|archivo black|bebas neue|black han sans|oswald)$/i;

export function isHeavyDisplayFont(fontName?: string): boolean {
  return Boolean(fontName && INTRINSICALLY_HEAVY_FONTS_RE.test(fontName.trim()));
}

export function resolveStyleConfig(
  partial?: Partial<{
    presetId: string;
    paletteId: string;
    typographyId: TypographyId;
    surfaceMode: SurfaceMode;
    composition: CompositionStyle;
    density: DensityMode;
    coverMode: "hero-dark" | "all-dark" | "all-light";
    eraId: StyleEraId;
    emphasisMark: EmphasisMark;
    darkInvert: boolean;
    illustration: string;
    customCanvas: string;
    customInk: string;
    customAccent: string;
    customTitleColor: string;
    customCardColor: string;
    customHeadingFont: string;
    customBodyFont: string;
    customMonoFont: string;
  }>,
): DeckStyleConfig {
  const preset = findPreset(partial?.presetId);
  const rawPaletteId = partial?.paletteId ?? preset.paletteId;
  const resolvedPaletteId = LEGACY_PALETTE_ALIASES[rawPaletteId] ?? rawPaletteId;
  const basePalette =
    COLOR_PALETTES.find((p) => p.id === resolvedPaletteId) ?? COLOR_PALETTES[0];
  const baseTyp =
    TYPOGRAPHY_PAIRINGS[partial?.typographyId ?? preset.typographyId] ??
    TYPOGRAPHY_PAIRINGS["editorial-serif"];
  const hFont = partial?.customHeadingFont?.trim() || baseTyp.headingFont;
  const bFont = partial?.customBodyFont?.trim() || baseTyp.bodyFont;
  const mFont = partial?.customMonoFont?.trim() || baseTyp.monoFont;
  const typography: TypographyTokens = {
    ...baseTyp,
    headingFont: hFont,
    bodyFont: bFont,
    monoFont: mFont,
    boldHeadings: isHeavyDisplayFont(hFont) ? false : baseTyp.boldHeadings,
    name:
      partial?.customHeadingFont || partial?.customBodyFont
        ? `${hFont} + ${bFont}`
        : baseTyp.name,
  };

  const cCanvas = partial?.customCanvas ? normHex6(partial.customCanvas, basePalette.canvasLight) : undefined;
  const cCard = partial?.customCardColor ? normHex6(partial.customCardColor, basePalette.surface) : undefined;
  const cInk = partial?.customInk ? normHex6(partial.customInk, basePalette.ink) : undefined;
  const cAccent = partial?.customAccent ? normHex6(partial.customAccent, basePalette.accent) : undefined;
  const canvasLight = cCanvas || basePalette.canvasLight;
  const ink = cInk || basePalette.ink;
  const accent = cAccent || basePalette.accent;

  const isAllDark = (partial?.coverMode ?? preset.coverMode) === "all-dark";
  const canvasDark = isAllDark && cCanvas ? cCanvas : basePalette.canvasDark;
  const inkOnDark = isAllDark && cInk ? cInk : basePalette.inkOnDark;
  const palette: PaletteTokens = {
    ...basePalette,
    canvasLight,
    canvasDark,
    surface: cCard || (cCanvas ? mixHex(canvasLight, ink, 0.06) : basePalette.surface),
    surfaceAlt: cCard ? mixHex(cCard, ink, 0.06) : basePalette.surfaceAlt,
    surfaceDark:
      isAllDark && cCard
        ? cCard
        : isAllDark && cCanvas
          ? mixHex(canvasDark, inkOnDark, 0.08)
          : basePalette.surfaceDark,
    ink,
    inkSecondary: cInk ? mixHex(ink, canvasLight, 0.14) : basePalette.inkSecondary,
    muted: cInk || cCanvas ? mixHex(ink, canvasLight, 0.42) : basePalette.muted,
    inkOnDark,
    mutedOnDark:
      isAllDark && (cInk || cCanvas)
        ? mixHex(inkOnDark, canvasDark, 0.36)
        : basePalette.mutedOnDark,
    accent,
    accentBright: cAccent || basePalette.accentBright,
    accentSoft: cAccent ? mixHex(accent, canvasLight, 0.72) : basePalette.accentSoft,
    accentTint: cAccent ? mixHex(accent, canvasLight, 0.85) : basePalette.accentTint,
    border: cInk || cCanvas ? mixHex(ink, canvasLight, 0.72) : basePalette.border,
    borderStrong: cInk || basePalette.borderStrong,
    borderDark:
      isAllDark && (cInk || cCanvas)
        ? mixHex(inkOnDark, canvasDark, 0.72)
        : basePalette.borderDark,
  };

  const composition = partial?.composition ?? preset.composition;
  const eraId = partial?.eraId ?? preset.eraId ?? inferEraForComposition(composition);

  return {
    presetId: preset.id,
    palette,
    typography,
    surfaceMode: partial?.surfaceMode ?? preset.surfaceMode,
    composition,
    density: partial?.density ?? preset.density,
    coverMode: partial?.coverMode ?? preset.coverMode,
    eraId,
    emphasisMark: partial?.emphasisMark ?? preset.emphasisMark ?? "none",
    darkInvert: false,
    illustration: partial?.illustration ?? preset.illustration,
    customTitleColor: partial?.customTitleColor ? normHex6(partial.customTitleColor, ink) : undefined,
    customCardColor: cCard,
    customHeadingFont: partial?.customHeadingFont?.trim() || undefined,
    customBodyFont: partial?.customBodyFont?.trim() || undefined,
    customMonoFont: partial?.customMonoFont?.trim() || undefined,
  };
}
