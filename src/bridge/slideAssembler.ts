import type { PromptTargetScope } from "./cliRunner.ts";

export type VisualArchetype =
  | "cover"
  | "hero-bento-kpi"
  | "data-narrative-bar"
  | "data-narrative-line"
  | "data-narrative-table"
  | "contrast-cards"
  | "vertical-roadmap"
  | "manifesto-callout";

export interface PlannedSlideSpec {
  index: number;
  role: string;
  theme: "dark" | "light";
  kicker: string;
  assertionTitle: string;
  analyticalAngle: string;
  evidencePlan: string;
  visualArchetype: VisualArchetype;
}

export interface MasterDeckPlan {
  governingThesis: string;
  scqa: {
    situation: string;
    complication: string;
    question: string;
    answer: string;
  };
  narrativeArc: string;
  slides: PlannedSlideSpec[];
}

export interface NamespacedSlide {
  rootId: string;
  statements: string[];
}

export type RecommendationCategory = "logic" | "depth" | "visual" | "data" | "pacing";

export interface DeckRecommendation {
  id: string;
  category: RecommendationCategory;
  title: string;
  rationale: string;
  applyPrompt: string;
}

const VALID_ARCHETYPES: Set<VisualArchetype> = new Set([
  "cover",
  "hero-bento-kpi",
  "data-narrative-bar",
  "data-narrative-line",
  "data-narrative-table",
  "contrast-cards",
  "vertical-roadmap",
  "manifesto-callout",
]);

const VALID_CATEGORIES: Set<RecommendationCategory> = new Set([
  "logic",
  "depth",
  "visual",
  "data",
  "pacing",
]);

function stripFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/```(?:json|openui|openui-lang|text)?\s*\n([\s\S]*?)```/i);
  if (match && match[1]) return match[1].trim();
  return trimmed
    .replace(/^```(?:json|openui|openui-lang|text)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function normalizeArchetype(value: unknown, index: number): VisualArchetype {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (VALID_ARCHETYPES.has(raw as VisualArchetype)) {
    return raw as VisualArchetype;
  }
  if (index === 0) return "cover";
  if (raw.includes("kpi") || raw.includes("metric") || raw.includes("bento")) return "hero-bento-kpi";
  if (raw.includes("bar")) return "data-narrative-bar";
  if (raw.includes("line") || raw.includes("trend")) return "data-narrative-line";
  if (raw.includes("table") || raw.includes("matrix")) return "data-narrative-table";
  if (raw.includes("road") || raw.includes("step") || raw.includes("plan")) return "vertical-roadmap";
  if (raw.includes("card") || raw.includes("compare") || raw.includes("contrast")) return "contrast-cards";
  return index % 2 === 1 ? "contrast-cards" : "manifesto-callout";
}

export function parseMasterPlanJson(
  raw: string,
  fallbackSlideCount?: number,
): MasterDeckPlan | null {
  const cleaned = stripFences(raw);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace < 0 || lastBrace <= firstBrace) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }

  const rawSlides = parsed.slides;
  if (!Array.isArray(rawSlides) || rawSlides.length === 0) return null;

  const limited =
    typeof fallbackSlideCount === "number" && Number.isFinite(fallbackSlideCount) && fallbackSlideCount > 0
      ? rawSlides.slice(0, Math.round(fallbackSlideCount))
      : rawSlides.slice(0, 12);

  const slides: PlannedSlideSpec[] = limited
    .map((item, idx) => {
      const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const assertionTitle =
        typeof obj.assertionTitle === "string" && obj.assertionTitle.trim()
          ? obj.assertionTitle.trim()
          : typeof obj.title === "string" && obj.title.trim()
            ? obj.title.trim()
            : `Slide ${idx + 1}`;
      const themeRaw = typeof obj.theme === "string" ? obj.theme.trim().toLowerCase() : "";
      const theme: "dark" | "light" =
        themeRaw === "dark" || (themeRaw !== "light" && idx === 0) ? "dark" : "light";
      const role =
        typeof obj.role === "string" && obj.role.trim()
          ? obj.role.trim()
          : idx === 0
            ? "Cover"
            : `Pillar ${idx}`;
      const kicker =
        typeof obj.kicker === "string" && obj.kicker.trim()
          ? obj.kicker.trim().toUpperCase().slice(0, 28)
          : role.toUpperCase().slice(0, 28);

      return {
        index: idx,
        role,
        theme,
        kicker,
        assertionTitle,
        analyticalAngle:
          typeof obj.analyticalAngle === "string" ? obj.analyticalAngle.trim() : "",
        evidencePlan:
          typeof obj.evidencePlan === "string" ? obj.evidencePlan.trim() : "",
        visualArchetype: normalizeArchetype(obj.visualArchetype, idx),
      };
    })
    .filter((s) => s.assertionTitle.length > 0);

  if (slides.length === 0) return null;

  const scqaObj =
    parsed.scqa && typeof parsed.scqa === "object"
      ? (parsed.scqa as Record<string, unknown>)
      : {};
  const governingThesis =
    typeof parsed.governingThesis === "string" && parsed.governingThesis.trim()
      ? parsed.governingThesis.trim()
      : slides[0].assertionTitle;

  return {
    governingThesis,
    scqa: {
      situation: typeof scqaObj.situation === "string" ? scqaObj.situation.trim() : "",
      complication: typeof scqaObj.complication === "string" ? scqaObj.complication.trim() : "",
      question: typeof scqaObj.question === "string" ? scqaObj.question.trim() : "",
      answer:
        typeof scqaObj.answer === "string" && scqaObj.answer.trim()
          ? scqaObj.answer.trim()
          : governingThesis,
    },
    narrativeArc: typeof parsed.narrativeArc === "string" ? parsed.narrativeArc.trim() : "",
    slides,
  };
}

function replaceIdentifiersOutsideStrings(
  expr: string,
  renameMap: Map<string, string>,
): string {
  let out = "";
  let i = 0;
  const n = expr.length;

  while (i < n) {
    const ch = expr[i];
    if (ch === '"') {
      // Copy double-quoted string literal verbatim, respecting backslash escapes
      let j = i + 1;
      while (j < n) {
        if (expr[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (expr[j] === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      out += expr.slice(i, j);
      i = j;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w-]/.test(expr[j])) {
        j += 1;
      }
      const token = expr.slice(i, j);
      const prevChar = i > 0 ? expr[i - 1] : "";
      const nextChar = j < n ? expr[j] : "";
      const isPropertyKey = prevChar === "." || (nextChar === ":" && expr[j + 1] !== ":");
      const mapped = !isPropertyKey ? renameMap.get(token) : undefined;
      out += mapped ?? token;
      i = j;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function collectReferencedIds(expr: string, candidates: Set<string>): Set<string> {
  const found = new Set<string>();
  let i = 0;
  const n = expr.length;

  while (i < n) {
    if (expr[i] === '"') {
      i += 1;
      while (i < n) {
        if (expr[i] === "\\" && i + 1 < n) {
          i += 2;
          continue;
        }
        if (expr[i] === '"') {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (/[a-zA-Z_]/.test(expr[i])) {
      let j = i + 1;
      while (j < n && /[\w-]/.test(expr[j])) {
        j += 1;
      }
      const token = expr.slice(i, j);
      if (candidates.has(token)) found.add(token);
      i = j;
      continue;
    }

    i += 1;
  }

  return found;
}

export function namespaceSingleSlideOpenUi(
  rawSlide: string,
  slideNum: number,
): NamespacedSlide | null {
  const cleaned = stripFences(rawSlide);
  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^@target:/i.test(l) && !/^@plan:/i.test(l));

  const stmtPairs: Array<{ id: string; rhs: string }> = [];
  for (const line of rawLines) {
    const match = line.match(/^([a-zA-Z_][\w-]*)\s*=\s*(.+)$/);
    if (!match) continue;
    const id = match[1];
    const rhs = match[2].trim();
    if (id === "root") continue;
    if (!/^[A-Z]\w*\(/.test(rhs)) continue;
    stmtPairs.push({ id, rhs });
  }

  if (stmtPairs.length === 0) return null;

  const lhsIds = new Set(stmtPairs.map((s) => s.id));
  const referenced = new Set<string>();
  for (const s of stmtPairs) {
    for (const ref of collectReferencedIds(s.rhs, lhsIds)) {
      referenced.add(ref);
    }
  }

  const rootCandidate =
    stmtPairs.find((s) => /^Stack\(/.test(s.rhs) && !referenced.has(s.id)) ??
    stmtPairs.find((s) => /^s\d+$/i.test(s.id) && /^Stack\(/.test(s.rhs)) ??
    stmtPairs.find((s) => /^Stack\(/.test(s.rhs)) ??
    stmtPairs[0];

  const rootId = `s${slideNum}`;
  const renameMap = new Map<string, string>();
  for (const s of stmtPairs) {
    renameMap.set(s.id, s.id === rootCandidate.id ? rootId : `${rootId}_${s.id}`);
  }

  // Ensure the root Stack statement comes first after renaming for crisp progressive streaming
  const ordered = [
    rootCandidate,
    ...stmtPairs.filter((s) => s.id !== rootCandidate.id),
  ];

  const statements = ordered.map((s) => {
    const nextId = renameMap.get(s.id) ?? s.id;
    const nextRhs = replaceIdentifiersOutsideStrings(s.rhs, renameMap);
    return `${nextId} = ${nextRhs}`;
  });

  return { rootId, statements };
}

export function assembleSlidesIntoDeck(slides: NamespacedSlide[]): string {
  if (slides.length === 0) return "";
  const rootLine = `root = Stack([${slides.map((s) => s.rootId).join(", ")}])`;
  const body = slides.flatMap((s) => s.statements);
  return [rootLine, ...body].join("\n");
}

export function parseRecommendationsJson(raw: string): DeckRecommendation[] {
  const cleaned = stripFences(raw);
  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  let items: unknown[] | null = null;
  if (firstBrace >= 0 && lastBrace > firstBrace && (firstBracket < 0 || firstBrace < firstBracket)) {
    try {
      const obj = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as {
        recommendations?: unknown;
      };
      if (Array.isArray(obj.recommendations)) {
        items = obj.recommendations;
      }
    } catch {
      // fall through to array slice
    }
  }

  if (!items && firstBracket >= 0 && lastBracket > firstBracket) {
    try {
      const arr = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)) as unknown;
      if (Array.isArray(arr)) items = arr;
    } catch {
      return [];
    }
  }

  if (!items) return [];

  const out: DeckRecommendation[] = [];
  for (let i = 0; i < items.length && out.length < 5; i++) {
    const entry = items[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const title = typeof obj.title === "string" ? obj.title.trim() : "";
    const applyPrompt = typeof obj.applyPrompt === "string" ? obj.applyPrompt.trim() : "";
    if (!title || !applyPrompt) continue;
    const rawCat = typeof obj.category === "string" ? obj.category.trim().toLowerCase() : "depth";
    const category: RecommendationCategory = VALID_CATEGORIES.has(rawCat as RecommendationCategory)
      ? (rawCat as RecommendationCategory)
      : "depth";
    out.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `rec-${i + 1}`,
      category,
      title,
      rationale: typeof obj.rationale === "string" ? obj.rationale.trim() : "",
      applyPrompt,
    });
  }

  return out;
}

export function isSurgicalEditIntent(
  prompt: string,
  existingSlideCount: number,
  targetScope?: PromptTargetScope,
): boolean {
  if (targetScope === "edit_in_place" || targetScope === "redesign_selected") {
    return true;
  }
  if (targetScope === "new_deck" || existingSlideCount <= 0) {
    return false;
  }
  if (/\b(this|current|selected)\s+slide\b/i.test(prompt)) return true;
  if (/\bslide\s+\d+\b/i.test(prompt)) return true;
  if (
    /\b(edit|change|update|fix|replace|delete|remove|rename)\b.*\b(text|title|number|cell|table|metric|color|typo|headline|bullet|shape)\b/i.test(
      prompt,
    )
  ) {
    return true;
  }
  if (/^\s*(redesign|restyle|fix|edit|update|change)\s+(this|the\s+current|slide)\b/i.test(prompt)) {
    return true;
  }
  return false;
}
