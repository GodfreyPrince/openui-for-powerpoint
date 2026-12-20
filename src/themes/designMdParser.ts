import type {
  CompositionStyle,
  PaletteTokens,
  StyleCategory,
  StylePreset,
  TypographyId,
} from "./designSystems.ts";

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "custom-design"
  );
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return { r, g, b };
}

function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function saturation(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function detectComposition(text: string): CompositionStyle {
  const low = text.toLowerCase();
  if (/brutalis|hard shadow|offset shadow|gumroad|burnthechat/.test(low)) return "brutalist-poster";
  if (/riso|risograph|overprint|soy ink/.test(low)) return "riso-overprint";
  if (/acid|cyber|y2k|neon|wireframe|rave/.test(low)) return "acid-wireframe";
  if (/terminal|crt|phosphor|mainframe/.test(low)) return "crt-terminal";
  if (/industrial|teenage engineering|hardware|braun/.test(low)) return "industrial-te";
  if (/neo-tokyo|streetwear|hazard|signage/.test(low)) return "neo-tokyo";
  if (/swiss|grid|asymmetric|international typographic/.test(low)) return "swiss-rail";
  return "editorial-split";
}

function detectTypography(text: string): TypographyId {
  const low = text.toLowerCase();
  if (/impact|anton|condensed|poster|display bold/.test(low)) return "brutalist-poster";
  if (/jetbrains|consolas|monospace|terminal|code font/.test(low)) return "draft-mono";
  if (/georgia|garamond|palatino|serif|editorial/.test(low)) return "editorial-serif";
  return "swiss-grotesk";
}

function detectCategory(composition: CompositionStyle): StyleCategory {
  if (
    [
      "brutalist-poster",
      "gumroad-pop",
      "riso-overprint",
      "acid-wireframe",
      "crt-terminal",
      "industrial-te",
      "neo-tokyo",
      "swiss-punk",
    ].includes(composition)
  ) {
    return "bold";
  }
  if (["executive-navy", "atelier-warm", "blueprint-draft", "nordic-clean"].includes(composition)) {
    return "corporate";
  }
  return "editorial";
}

function isValidHex(val?: string): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

interface DesignMdFrontmatter {
  name?: string;
  description?: string;
  analyzedBy?: string;
  source?: string;
  license?: string;
  colors: Record<string, string>;
  fontFamilies: string[];
}

function parseYamlFrontmatter(markdown: string): DesignMdFrontmatter | null {
  const m = markdown.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const body = m[1];
  const out: DesignMdFrontmatter = { colors: {}, fontFamilies: [] };
  let section: "root" | "colors" | "typography" = "root";

  for (const rawLine of body.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = rawLine.search(/\S/);
    if (indent === 0) {
      if (trimmed.startsWith("colors:")) {
        section = "colors";
        continue;
      }
      if (trimmed.startsWith("typography:")) {
        section = "typography";
        continue;
      }
      section = "root";
      const kv = trimmed.match(/^([a-zA-Z0-9_-]+):\s*(.+)$/);
      if (kv) {
        const key = kv[1];
        const val = kv[2].trim().replace(/^["']|["']$/g, "");
        if (key === "name") out.name = val;
        else if (key === "description") out.description = val;
        else if (key === "analyzedBy") out.analyzedBy = val;
        else if (key === "source") out.source = val;
        else if (key === "license") out.license = val;
      }
      continue;
    }

    if (section === "colors") {
      const kv = trimmed.match(/^([a-zA-Z0-9_-]+):\s*["']?(#[0-9a-fA-F]{6})["']?/);
      if (kv) out.colors[kv[1].toLowerCase()] = kv[2].toUpperCase();
    } else if (section === "typography") {
      const fm = trimmed.match(/^fontFamily:\s*["']?([^"'\r\n]+)["']?/i);
      if (fm) out.fontFamilies.push(fm[1].trim());
    }
  }
  return out;
}

export function parseDesignMd(
  markdown: string,
  nameHint?: string,
): { preset: StylePreset; palette: PaletteTokens; summary: string } {
  const fm = parseYamlFrontmatter(markdown);
  const headingMatch = markdown.match(/^#\s+(.+)$/m);
  const rawName = (nameHint || fm?.name || headingMatch?.[1] || "Imported DESIGN.md")
    .replace(/\bDESIGN\.md\b/i, "")
    .replace(/\bAnalysis\b$/i, "")
    .replace(/^[—–\-:\s]+|[—–\-:\s]+$/g, "")
    .trim();
  const name = rawName || "Custom DESIGN.md";
  const id = `custom-${slugify(name)}`;

  const hexMatches = markdown.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
  const uniqueHex = Array.from(new Set(hexMatches.map((h) => h.toUpperCase())));
  const byLumAsc = [...uniqueHex].sort((a, b) => luminance(a) - luminance(b));
  const bySatDesc = [...uniqueHex].sort((a, b) => saturation(b) - saturation(a));

  const fc = fm?.colors ?? {};
  const yamlCanvas = fc.canvas || fc.background || fc["bg"] || fc["surface-0"];
  const yamlSurface = fc.surface || fc["surface-1"] || fc["canvas-soft"] || fc.card;
  const yamlSurfaceAlt = fc["surface-2"] || fc["canvas-softer"] || fc["hover-gray"] || yamlSurface;
  const yamlInk = fc.ink || fc.foreground || fc.text;
  const yamlInkSec = fc.text || fc["ink-muted"] || fc["text-secondary"];
  const yamlMuted = fc["text-muted"] || fc["ink-subtle"] || fc.muted || fc.hint;
  const yamlAccent = fc.primary || fc.accent || fc["brand-primary"];
  const yamlAccentBright = fc["primary-hover"] || fc.cyan || fc.secondary || yamlAccent;
  const yamlBorder = fc.hairline || fc.border;
  const yamlBorderStrong = fc["hairline-strong"] || fc["border-strong"];
  const yamlSuccess = fc["semantic-success"] || fc.success;
  const yamlDanger = fc.error || fc["semantic-error"] || fc.danger;

  const darkFirstHint = /\b(dark mode|dark theme|all-dark|void black|obsidian)\b/i.test(
    `${fm?.description ?? ""}\n${markdown}`,
  );
  const darkest = byLumAsc[0] ?? "#140D0A";
  const lightest = byLumAsc[byLumAsc.length - 1] ?? "#FAF7F2";
  const secondLightest = byLumAsc[Math.max(0, byLumAsc.length - 2)] ?? "#EFEAE0";
  const secondDarkest = byLumAsc[Math.min(byLumAsc.length - 1, 1)] ?? "#242220";

  const isDarkTheme = isValidHex(yamlCanvas)
    ? luminance(yamlCanvas) < 0.25
    : darkFirstHint || (uniqueHex.length > 0 && luminance(uniqueHex[0]) < 0.12 && !isValidHex(fc["inverse-canvas"]));

  const canvasLight = isValidHex(yamlCanvas)
    ? yamlCanvas
    : isDarkTheme
      ? darkest
      : lightest;
  const canvasDark = isDarkTheme
    ? canvasLight
    : isValidHex(fc["deep-blue"] || fc["inverse-canvas"]) && luminance(fc["deep-blue"] || "#FFFFFF") < 0.2
      ? fc["deep-blue"]!
      : darkest;
  const surface = isValidHex(yamlSurface)
    ? yamlSurface
    : isDarkTheme
      ? secondDarkest
      : secondLightest;
  const surfaceAlt = isValidHex(yamlSurfaceAlt) ? yamlSurfaceAlt : surface;
  const ink = isValidHex(yamlInk) ? yamlInk : isDarkTheme ? lightest : darkest;
  const inkSecondary = isValidHex(yamlInkSec)
    ? yamlInkSec
    : isDarkTheme
      ? secondLightest
      : secondDarkest;
  const accent = isValidHex(yamlAccent)
    ? yamlAccent
    : bySatDesc.find((h) => saturation(h) >= 0.35) ?? bySatDesc[0] ?? "#FF5500";
  const accentBright = isValidHex(yamlAccentBright)
    ? yamlAccentBright
    : bySatDesc.find((h) => h !== accent && saturation(h) >= 0.3) ?? accent;

  const fontHint = `${fm?.fontFamilies.join(" ") ?? ""} ${fm?.description ?? ""} ${markdown}`;
  const composition = detectComposition(`${fm?.description ?? ""} ${markdown}`);
  const typographyId = detectTypography(fontHint);
  const category = detectCategory(composition);

  const seriesCandidates = [
    accent,
    accentBright,
    isValidHex(fc.cyan) ? fc.cyan : undefined,
    isValidHex(fc["accent-pink"]) ? fc["accent-pink"] : undefined,
    isValidHex(yamlSuccess) ? yamlSuccess : undefined,
    isValidHex(fc["status-blue"]) ? fc["status-blue"] : undefined,
  ].filter((c): c is string => Boolean(c));
  const chartSeries = Array.from(new Set(seriesCandidates)).slice(0, 5);

  const palette: PaletteTokens = {
    id,
    name: `${name} (DESIGN.md)`,
    canvasLight,
    canvasDark,
    surface,
    surfaceAlt,
    surfaceDark: isDarkTheme ? surface : secondDarkest,
    ink,
    inkSecondary,
    muted: isValidHex(yamlMuted) ? yamlMuted : isDarkTheme ? "#A0A0A8" : "#5F5B55",
    inkOnDark: isDarkTheme ? ink : isValidHex(fc["on-primary"]) ? fc["on-primary"] : "#FFFFFF",
    mutedOnDark: isDarkTheme && isValidHex(yamlMuted) ? yamlMuted : "#B7B4AC",
    accent,
    accentBright,
    accentSoft: isValidHex(fc["primary-tint"]) ? fc["primary-tint"] : accent,
    accentTint: isValidHex(fc["primary-tint"])
      ? fc["primary-tint"]
      : isDarkTheme
        ? surfaceAlt
        : secondLightest,
    border: isValidHex(yamlBorder) ? yamlBorder : isDarkTheme ? surfaceAlt : "#D4CEC2",
    borderStrong: isValidHex(yamlBorderStrong)
      ? yamlBorderStrong
      : isDarkTheme
        ? accent
        : ink,
    borderDark: isDarkTheme && isValidHex(yamlBorder) ? yamlBorder : "#36363A",
    chartMuted: isValidHex(yamlMuted) ? yamlMuted : isDarkTheme ? "#585862" : "#B8B2A6",
    success: isValidHex(yamlSuccess) ? yamlSuccess : "#1D9A5B",
    successTint: isDarkTheme ? "#193024" : "#E3F7EC",
    warning: accent,
    warningTint: isDarkTheme ? "#352C14" : "#FEF3C7",
    danger: isValidHex(yamlDanger) ? yamlDanger : "#D92B2B",
    dangerTint: isDarkTheme ? "#3A1C1F" : "#FCEAEA",
    chartSeries: chartSeries.length >= 2 ? chartSeries : undefined,
  };

  const voiceByCategory: Record<StyleCategory, string> = {
    bold: "High-conviction, punchy copy: short dramatic claims, sharp contrasts, concrete proof, zero corporate filler.",
    sketch: "Thoughtful visual storyteller: plain-spoken analogies, crisp mechanisms, whiteboard clarity.",
    editorial: "Editorial feature voice: thoughtful thesis headlines, vivid specifics, measured pacing and breathing room.",
    corporate: "Crisp strategic clarity: assertion-evidence headlines, exact metrics, scannable proof points.",
  };

  const attrib = fm?.analyzedBy ? ` · via ${fm.analyzedBy}` : "";
  const preset: StylePreset = {
    id,
    name,
    tagline: `Imported DESIGN.md (${composition}, ${isDarkTheme ? "dark" : "light"}${attrib})`,
    contentVoice: voiceByCategory[category],
    category,
    paletteId: id,
    typographyId,
    surfaceMode: category === "bold" ? "swiss-grid" : "editorial-rules",
    composition,
    density: "balanced",
    coverMode: isDarkTheme ? "all-dark" : "hero-dark",
  };

  const summary = `${name}: ${isDarkTheme ? "dark" : "light"} · canvas ${palette.canvasLight} · primary ${accent} · ${composition}${fm ? " (YAML)" : ""}`;
  return { preset, palette, summary };
}
