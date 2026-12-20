import type { StylePatchPayload } from "../bridge/mcpHandler.ts";
import {
  STYLE_ERAS,
  STYLE_PRESETS,
  TYPOGRAPHY_PAIRINGS,
  type DeckStyleConfig,
  type DensityMode,
  type EmphasisMark,
  type StyleEraId,
  type SurfaceMode,
  type TypographyId,
} from "./designSystems.ts";

export interface StyleOverrideResult {
  patch: StylePatchPayload;
  appliedSummary: string[];
  residualPrompt: string;
}

const NAMED_COLORS: Array<[RegExp, string, string]> = [
  [/\bwarm\s+paper\b/i, "#FAF6EE", "Warm Paper"],
  [/\bemerald\b/i, "#059669", "Emerald"],
  [/\bforest\b/i, "#166534", "Forest"],
  [/\bcrimson\b/i, "#DC2626", "Crimson"],
  [/\bvermilion\b/i, "#E2241B", "Vermilion"],
  [/\bcobalt\b/i, "#1D4ED8", "Cobalt"],
  [/\bnavy\b/i, "#0B1F3A", "Navy"],
  [/\bteal\b/i, "#0F766E", "Teal"],
  [/\bmint\b/i, "#23A094", "Mint"],
  [/\bcyan\b/i, "#00B8D9", "Cyan"],
  [/\bmarigold\b/i, "#FFC531", "Marigold"],
  [/\bgold\b/i, "#FFC531", "Gold"],
  [/\bamber\b/i, "#D97706", "Amber"],
  [/\borange\b/i, "#FF5500", "Orange"],
  [/\bcoral\b/i, "#E06D4F", "Coral"],
  [/\bmagenta\b/i, "#FF0099", "Magenta"],
  [/\bpink\b/i, "#EC4899", "Pink"],
  [/\bviolet\b/i, "#7C3AED", "Violet"],
  [/\bpurple\b/i, "#6D28D9", "Purple"],
  [/\bindigo\b/i, "#4338CA", "Indigo"],
  [/\blime\b/i, "#84CC16", "Lime"],
  [/\bcream\b/i, "#FFF3E1", "Cream"],
  [/\blinen\b/i, "#F5F2EB", "Linen"],
  [/\bivory\b/i, "#FAF7F2", "Ivory"],
  [/\bobsidian\b/i, "#121316", "Obsidian"],
  [/\bcharcoal\b/i, "#1D2124", "Charcoal"],
  [/\bmidnight\b/i, "#0B1220", "Midnight"],
  [/\bblue\b/i, "#2563EB", "Blue"],
  [/\bred\b/i, "#D92B2B", "Red"],
  [/\bwhite\b/i, "#FFFFFF", "White"],
  [/\bblack\b/i, "#0A0A0A", "Black"],
];

const PRESET_MATCHERS: Array<[RegExp, string]> = [
  [/\bneobrutalism\.dev\b|\bsky\s+brutal|\bekmas\b/i, "neobrutalism-sky"],
  [/\bretro\s*ui\s+lavender\b|\blavender\s+pop\b/i, "retroui-lavender"],
  [/\bretro\s*ui\b|\belectric\s+yellow\b/i, "retroui-yellow"],
  [/\bboldkit\b|\bdot[- ]?matrix\b/i, "boldkit-dot-matrix"],
  [/\bsketchbook\b|\bdoodle\s*css\b|\bpaper\s*css\b|\bhand[- ]?drawn\b|\brough\.?js\b/i, "sketchbook-paper"],
  [/\bwin\s*95\b|\bwindows\s*95\b|\bclassic\s+win/i, "classic-win95"],
  [/\bburn\s*the\s*chat\b|\bneo[- ]?brutal/i, "burn-the-chat"],
  [/\bteenage\s*engineering\b/i, "teenage-engineering"],
  [/\brisograph\b|\briso\b/i, "risograph-zine"],
  [/\bacid\b|\by2k\b/i, "acid-cyber"],
  [/\bgumroad\b/i, "gumroad-pop"],
  [/\bneo[- ]?tokyo\b/i, "neo-tokyo"],
  [/\bcrt\b|\bmainframe\b/i, "crt-terminal"],
  [/\bswiss\s*punk\b|\bweingart\b/i, "swiss-punk"],
  [/\bkinfolk\b/i, "kinfolk-editorial"],
  [/\bswiss\s*international\b|\bswiss\b/i, "swiss-international"],
  [/\bjapanese\s*ma\b|\bwashi\b/i, "japanese-ma"],
  [/\btufte\b|\bmonograph\b/i, "tufte-monograph"],
  [/\bnocturne\b|\bchampagne\b/i, "nocturne-gallery"],
  [/\bbauhaus\b/i, "bauhaus-construct"],
  [/\bmckinsey\b|\bbroadsheet\b|\bpartner\b/i, "mckinsey-partner"],
  [/\batelier\b|\bluxury\b/i, "atelier-paper"],
  [/\bblueprint\b|\barchitect\b/i, "architect-blueprint"],
  [/\bnordic\b|\bb&o\b/i, "nordic-monolith"],
];

const ERA_MATCHERS: Array<[RegExp, StyleEraId]> = [
  [/\bsketchy\b|\brough\b|\bhachure\b|\bhand[- ]?drawn\b|\bdoodle\b|\bsketchbook\b/i, "sketchbook"],
  [/\bdot[- ]?matrix\b|\bdot\s+grid\b/i, "dot-matrix"],
  [/\brounded\s+brutal|\b5px\s+corners?\b|\b5pt\s+corners?\b|\bsoft\s+brutal/i, "brutalist-rounded"],
  [/\bsharp\s+brutal|\b0[- ]?(?:radius|px|pt)\b|\bhard\s+shadow|\bheavy\s+border|\bthick\s+border|\bdeep\s+shadow/i, "brutalist-sharp"],
  [/\bwin\s*95\b|\bwindows\s*95\b|\bbevel\b/i, "classic-win"],
  [/\bearly\s+mac\b|\b1[- ]?bit\b|\bclassic\s+mac\b/i, "early-mac"],
  [/\bcrt\b|\bscanline|\bterminal\s+era\b/i, "terminal"],
  [/\briso\b|\boverprint\b/i, "riso"],
  [/\bblueprint\b|\bcrosshair/i, "blueprint"],
  [/\bdouble[- ]?mat\b|\bluxury\s+era\b/i, "luxury"],
  [/\bswiss\s+grid\b/i, "swiss"],
  [/\beditorial\s+rules\b|\bflat\s+editorial\b/i, "editorial"],
];

const ORTHOGONAL_PALETTE_MATCHERS: Array<[RegExp, string]> = [
  [/\bdracula\b/i, "dracula"],
  [/\bnord\s+frost\b|\bnord\s+palette\b|\bnord\b/i, "nord"],
  [/\bsolarized\b/i, "solarized-light"],
  [/\bcatppuccin\b|\bmocha\b/i, "catppuccin-mocha"],
  [/\bone\s*dark\b/i, "one-dark-pro"],
  [/\bsky\s+palette\b|\bicy\s+sky\b/i, "neobrutalism-sky"],
  [/\bsage\s+charcoal\b|\bsage\s+paper\b/i, "sage-charcoal"],
  [/\bburgundy\b/i, "burgundy-editorial"],
  [/\bslate\s+rose\b/i, "slate-rose"],
  [/\bmatcha\b|\bkyoto\b/i, "kyoto-matcha"],
  [/\bespresso\b/i, "espresso-cream"],
  [/\bmarine\s+coral\b/i, "marine-coral"],
  [/\bdesert\s+sand\b/i, "desert-sand"],
  [/\bobsidian\s+mint\b/i, "obsidian-mint"],
];

const EMPHASIS_MATCHERS: Array<[RegExp, EmphasisMark]> = [
  [/\bno\s+(?:mark|highlight|underline|circle|emphasis)/i, "none"],
  [/\bhighlight(?:ed)?\s*(?:headline|title|mark|word)?\b|\bmarker\b/i, "highlight"],
  [/\bunderline\b|\bsketchy\s+underline\b/i, "underline"],
  [/\bcircle(?:d)?\s*(?:kpi|headline|mark|title)?\b/i, "circle"],
  [/\bbox(?:ed)?\s*(?:headline|title|mark)\b/i, "box"],
  [/\bbracket(?:s|ed)?\b/i, "bracket"],
];

const TYPO_MATCHERS: Array<[RegExp, TypographyId]> = [
  [/\bfranklin\b/i, "classic-franklin"],
  [/\btrebuchet\b|\bcalibri\b/i, "modern-trebuchet"],
  [/\bcentury\s+gothic\b|\bgeometric\b/i, "geometric-century"],
  [/\bbook\s+antiqua\b|\bantiqua\b/i, "editorial-antiqua"],
  [/\bgaramond\b|\bluxury\s+serif\b/i, "atelier-garamond"],
  [/\bpalatino\b|\bpoetic\s+serif\b/i, "japanese-palatino"],
  [/\bgeorgia\b|\beditorial\s+font\b|\bserif\b/i, "editorial-serif"],
  [/\bimpact\b|\bposter\b|\bbrutalist\s+font\b|\bheavy\s+display\b|\bcondensed\b/i, "brutalist-poster"],
  [/\bterminal\b|\bcode\s+font\b|\bconsolas\b|\bmonospace\b|\bmono\b/i, "terminal-mono"],
  [/\bindustrial\b|\btelemetry\b/i, "industrial-mono"],
  [/\bgrotesk\b|\bbahnschrift\b|\bhelvetica\b|\bclean\s+sans\b|\bsans\b/i, "swiss-grotesk"],
  [/\bsemilight\b|\bthin\b|\blight\s+font\b|\bnordic\s+font\b/i, "nordic-light"],
];

const CANVAS_KW = /\b(background|bg|canvas|paper|backdrop|slide\s+color)\b/i;
const INK_KW = /\b(text|ink|foreground|font\s+color|headline\s+color)\b/i;
const ACCENT_KW = /\b(accent|chart|bar|bars|highlight|primary|cta|badge|button)\b/i;

function assignColorByClause(
  clause: string,
  hex: string,
  label: string,
  patch: StylePatchPayload,
  summary: string[],
): void {
  const upperHex = hex.toUpperCase();
  if (CANVAS_KW.test(clause)) {
    patch.customCanvas = upperHex;
    summary.push(`Canvas ${label} (${upperHex})`);
  } else if (INK_KW.test(clause)) {
    patch.customInk = upperHex;
    summary.push(`Ink ${label} (${upperHex})`);
  } else if (ACCENT_KW.test(clause) || !patch.customAccent) {
    patch.customAccent = upperHex;
    summary.push(`Accent ${label} (${upperHex})`);
  }
}

export function parseStyleOverridePrompt(
  input: string,
  _current?: DeckStyleConfig,
): StyleOverrideResult {
  const trimmed = input.trim();
  const patch: StylePatchPayload = {};
  const appliedSummary: string[] = [];

  if (!trimmed) {
    return { patch, appliedSummary, residualPrompt: "" };
  }

  // 1. Explicit philosophy switch
  for (const [re, presetId] of PRESET_MATCHERS) {
    if (re.test(trimmed)) {
      const preset = STYLE_PRESETS.find((p) => p.id === presetId);
      if (preset) {
        patch.presetId = preset.id;
        appliedSummary.push(`Style: ${preset.name}`);
      }
      break;
    }
  }

  // 2. Clause-aware color extraction (explicit hex codes first, then named colors)
  const clauses = trimmed.split(/(?:,|;|\band\b|\bwith\b|\bbut\b)+/i).map((c) => c.trim());
  for (const clause of clauses) {
    if (!clause) continue;
    const hexMatches = clause.match(/#[0-9a-f]{6}\b/gi);
    if (hexMatches && hexMatches.length > 0) {
      for (const hex of hexMatches) {
        assignColorByClause(clause, hex, hex.toUpperCase(), patch, appliedSummary);
      }
      continue;
    }
    for (const [re, hex, name] of NAMED_COLORS) {
      if (re.test(clause)) {
        // Avoid treating "swiss international" or "japanese" or "white space" as colors
        if (name === "White" && /\bwhite\s*space\b/i.test(clause)) continue;
        if (name === "Black" && /\ball[- ]?dark\b/i.test(clause)) continue;
        assignColorByClause(clause, hex, name, patch, appliedSummary);
        break;
      }
    }
  }

  // 3. Typography pairing
  for (const [re, typographyId] of TYPO_MATCHERS) {
    if (re.test(trimmed)) {
      patch.typographyId = typographyId;
      appliedSummary.push(`Type: ${TYPOGRAPHY_PAIRINGS[typographyId].headingFont}`);
      break;
    }
  }

  // 4. Whitespace / density
  let density: DensityMode | undefined;
  if (/\b(airy|spacious|more\s+whitespace|generous|breathing\s+room|looser|loose|minimal\s+space|open\s+spacing)\b/i.test(trimmed)) {
    density = "airy";
  } else if (/\b(compact|dense|tighter|tight|packed|data[- ]?rich)\b/i.test(trimmed)) {
    density = "compact";
  } else if (/\b(balanced|medium\s+spacing|standard\s+spacing)\b/i.test(trimmed)) {
    density = "balanced";
  }
  if (density) {
    patch.density = density;
    appliedSummary.push(`Density: ${density}`);
  }

  // 5. Cover / polarity mode
  if (/\b(all[- ]?dark|dark\s+mode|dark\s+slides|fully\s+dark|obsidian\s+mode)\b/i.test(trimmed)) {
    patch.coverMode = "all-dark";
    appliedSummary.push("Polarity: all dark");
  } else if (/\b(all[- ]?light|light\s+mode|bright\s+cover|light\s+slides|paper\s+mode|light\s+cover)\b/i.test(trimmed)) {
    patch.coverMode = "all-light";
    appliedSummary.push("Polarity: all light");
  } else if (/\b(dark\s+cover|hero[- ]?dark)\b/i.test(trimmed)) {
    patch.coverMode = "hero-dark";
    appliedSummary.push("Polarity: dark cover");
  }

  // 6. Surface geometry
  let surfaceMode: SurfaceMode | undefined;
  if (/\b(hairline|open[- ]?canvas|editorial\s+rules|no\s+boxes|borderless|remove\s+borders)\b/i.test(trimmed)) {
    surfaceMode = "editorial-rules";
  } else if (/\b(soft|tonal|subtle\s+tint|warm\s+cards|matted)\b/i.test(trimmed)) {
    surfaceMode = "soft-tonal";
  } else if (/\b(grid|boxed|card\s+border|structured\s+cards|wireframe|borders)\b/i.test(trimmed)) {
    surfaceMode = "swiss-grid";
  }
  if (surfaceMode) {
    patch.surfaceMode = surfaceMode;
    appliedSummary.push(`Surface: ${surfaceMode}`);
  }

  // 7. Orthogonal Era (NostalgiaUI shape/physics axis)
  for (const [re, eraId] of ERA_MATCHERS) {
    if (re.test(trimmed)) {
      patch.eraId = eraId;
      appliedSummary.push(`Era: ${STYLE_ERAS[eraId].name}`);
      break;
    }
  }

  // 8. Orthogonal Palette (VS Code & curated palettes decoupled from Era)
  for (const [re, paletteId] of ORTHOGONAL_PALETTE_MATCHERS) {
    if (re.test(trimmed)) {
      patch.paletteId = paletteId;
      appliedSummary.push(`Palette: ${paletteId}`);
      break;
    }
  }

  // 9. Rough-notation emphasis mark
  for (const [re, mark] of EMPHASIS_MATCHERS) {
    if (re.test(trimmed)) {
      patch.emphasisMark = mark;
      appliedSummary.push(`Emphasis: ${mark}`);
      break;
    }
  }

  return {
    patch,
    appliedSummary: Array.from(new Set(appliedSummary)),
    residualPrompt: trimmed,
  };
}
