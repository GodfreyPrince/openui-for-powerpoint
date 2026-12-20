import { layoutDeck } from "../layout/slideLayout.ts";
import { parseDeck } from "../parser/streamParser.ts";
import type { DeckStyleConfig } from "../themes/designSystems.ts";

export interface QualityGateReport {
  passed: boolean;
  score: number;
  slideCount: number;
  issues: string[];
}

const GENERIC_TITLE_RE =
  /^(introduction|intro|overview|agenda|summary|conclusion|key metrics|next steps|thank you|thanks|table of contents)$/i;

const CLICHE_RE =
  /\b(synergy|synergies|game-changer|game changer|delve into|tapestry|revolutionize|seamless experience|cutting-edge solution|unlock value|robust solution)\b/i;

export function evaluateDeckQuality(
  openui: string,
  options?: {
    targetMode?: "replace" | "append" | "selected";
    prompt?: string;
    style?: DeckStyleConfig;
    singleSlide?: boolean;
  },
): QualityGateReport {
  const parsed = parseDeck(openui);
  const layout = layoutDeck(parsed.root, options?.style);
  const issues: string[] = [];
  let score = 100;

  for (const err of parsed.meta.errors ?? []) {
    issues.push(`Parse error: ${err.message}`);
    score -= 25;
  }

  const slideCount = layout.slides.length;
  const prompt = options?.prompt ?? "";
  const targetMode = options?.targetMode ?? "replace";

  if (slideCount === 0) {
    issues.push("Deck produced 0 slides — output must start with `root = Stack([s1, s2, ...])`.");
    score -= 50;
  } else if (
    !options?.singleSlide &&
    targetMode === "replace" &&
    slideCount < 2 &&
    !/\b(1|one|single)\s+slide\b/i.test(prompt)
  ) {
    issues.push(
      `Deck only has ${slideCount} slide — develop at least 2 distinct slides that serve the topic.`,
    );
    score -= 20;
  }

  for (const slide of layout.slides) {
    if (slide.title && slide.title.includes("(cont.)")) {
      issues.push(
        `Slide ${slide.index + 1} ("${slide.title}") overflowed onto a continuation slide — tighten copy or split cleanly.`,
      );
      score -= 12;
    }

    const hasEvidenceShape = slide.shapes.some(
      (shape) =>
        shape.kind === "table" ||
        shape.id.includes("metric-value") ||
        shape.id.includes("bar-fill") ||
        shape.id.includes("line-seg") ||
        shape.id.includes("card-bg") ||
        shape.id.includes("callout-text") ||
        shape.id.includes("step-node") ||
        shape.id.includes("list-item"),
    );
    if (options?.singleSlide && !hasEvidenceShape) {
      issues.push(
        "Slide lacks supporting evidence — add concrete proof (metrics, table, chart, cards, or insight) that validates the title.",
      );
      score -= 20;
    }

    for (const shape of slide.shapes) {
      if (shape.kind === "table" && shape.rows.length === 0) {
        issues.push(
          `Slide ${slide.index + 1} has an empty Table — always pass both \`headers\` and non-empty \`rows\`.`,
        );
        score -= 25;
      }

      if (shape.kind === "textbox" && shape.id.includes("metric-value") && shape.text.length > 18) {
        issues.push(
          `Slide ${slide.index + 1} has an overlong Metric value ("${shape.text.slice(0, 26)}...") — keep hero values crisp and scannable.`,
        );
        score -= 12;
      }

      if (shape.kind === "textbox" && shape.id.includes("-title-")) {
        const cleanTitle = shape.text.trim();
        if (GENERIC_TITLE_RE.test(cleanTitle)) {
          issues.push(
            `Slide ${slide.index + 1} uses a generic label title ("${cleanTitle}") — rewrite as a specific claim or insight.`,
          );
          score -= 15;
        }
      }

      if (shape.kind === "textbox") {
        const match = shape.text.match(CLICHE_RE);
        if (match) {
          issues.push(
            `Slide ${slide.index + 1} contains AI cliché ("${match[0]}") — replace with concrete, specific language.`,
          );
          score -= 10;
        }
      }
    }
  }

  return {
    passed: issues.length === 0,
    score: Math.max(0, Math.min(100, score)),
    slideCount,
    issues,
  };
}
