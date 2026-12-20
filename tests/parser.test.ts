import { describe, expect, it } from "vitest";
import { ANAZAO_BOARD_DECK } from "../src/demo/anazaoDeck.ts";
import { createDeckStreamParser, getSystemPrompt, parseDeck } from "../src/parser/streamParser.ts";

describe("OpenUI Lang PowerPoint parser", () => {
  it("parses the full Anazao demo deck with zero validation errors", () => {
    const result = parseDeck(ANAZAO_BOARD_DECK);
    expect(result.meta.errors).toEqual([]);
    expect(result.meta.unresolved).toEqual([]);
    expect(result.meta.incomplete).toBe(false);
    expect(result.root).not.toBeNull();
    expect(result.root?.typeName).toBe("Stack");
    const slideChildren = result.root?.props.children as unknown[];
    expect(Array.isArray(slideChildren)).toBe(true);
    expect(slideChildren.length).toBe(5);
  });

  it("handles chunk-by-chunk incremental streaming without throwing", () => {
    const streamParser = createDeckStreamParser();
    const chunkSize = 24;
    let lastResult = streamParser.getResult();

    for (let i = 0; i < ANAZAO_BOARD_DECK.length; i += chunkSize) {
      const chunk = ANAZAO_BOARD_DECK.slice(i, i + chunkSize);
      const isLast = i + chunkSize >= ANAZAO_BOARD_DECK.length;
      lastResult = streamParser.push(chunk, isLast);
      expect(lastResult).toBeDefined();
    }

    expect(lastResult.meta.incomplete).toBe(false);
    expect(lastResult.meta.errors).toEqual([]);
    expect((lastResult.root?.props.children as unknown[]).length).toBe(5);
  });

  it("generates a system prompt referencing Stack and slide rules", () => {
    const prompt = getSystemPrompt();
    expect(prompt).toContain("Stack");
    expect(prompt).toContain("Metric");
    expect(prompt).toContain("960x540pt");
  });
});
