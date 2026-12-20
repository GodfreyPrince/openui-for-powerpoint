import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  CLI_ADAPTERS,
  applyEffortArgs,
  buildApiRequestSpec,
  createOpencodeJsonStreamState,
  extractCliOutput,
  feedOpencodeJsonStream,
  stripAnsi,
} from "../src/bridge/cliRunner.ts";
import { inspectSlideBase64Pptx } from "../src/bridge/ooxmlInspector.ts";
import { evaluateDeckQuality } from "../src/bridge/qualityGate.ts";
import { getSystemPrompt } from "../src/parser/streamParser.ts";
import { parseDesignMd } from "../src/themes/designMdParser.ts";
import { findPreset } from "../src/themes/designSystems.ts";

function buildStoredZip(files: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const rawBuf = Buffer.from(file.content, "utf8");
    const compressed = zlib.deflateRawSync(rawBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localParts.push(local, compressed);
    cdParts.push(cd);
    offset += local.length + compressed.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

describe("OOXML inspector & CLI output parser", () => {
  it("extracts chart data, SmartArt labels, and speaker notes from deflated PPTX base64", () => {
    const chartXml = `
      <c:chartSpace>
        <c:chart>
          <c:title><c:tx><c:rich><a:p><a:r><a:t>Quarterly ARR &amp; Pipeline</a:t></a:r></a:p></c:rich></c:tx></c:title>
          <c:plotArea>
            <c:barChart>
              <c:ser>
                <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>ARR ($M)</c:v></c:pt></c:strCache></c:strRef></c:tx>
                <c:cat><c:strRef><c:strCache><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="1"><c:v>Q2</c:v></c:pt><c:pt idx="2"><c:v>Q3</c:v></c:pt></c:strCache></c:strRef></c:cat>
                <c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>2.4</c:v></c:pt><c:pt idx="1"><c:v>3.5</c:v></c:pt><c:pt idx="2"><c:v>4.8</c:v></c:pt></c:numCache></c:numRef></c:val>
              </c:ser>
            </c:barChart>
          </c:plotArea>
        </c:chart>
      </c:chartSpace>`;

    const diagramXml = `
      <dgm:dataModel>
        <dgm:ptLst>
          <dgm:pt><dgm:t><a:p><a:r><a:t>Ingest</a:t></a:r></a:p></dgm:t></dgm:pt>
          <dgm:pt><dgm:t><a:p><a:r><a:t>Validate</a:t></a:r></a:p></dgm:t></dgm:pt>
          <dgm:pt><dgm:t><a:p><a:r><a:t>Render</a:t></a:r></a:p></dgm:t></dgm:pt>
        </dgm:ptLst>
      </dgm:dataModel>`;

    const notesXml = `
      <p:notes>
        <p:cSld><p:spTree><p:sp><p:txBody>
          <a:p><a:r><a:t>Emphasize 42% cost drop in EU cluster.</a:t></a:r></a:p>
          <a:p><a:fld type="slidenum"><a:t>2</a:t></a:fld></a:p>
        </p:txBody></p:sp></p:txBody></p:spTree></p:cSld>
      </p:notes>`;

    const zipBuf = buildStoredZip([
      { name: "ppt/charts/chart1.xml", content: chartXml },
      { name: "ppt/diagrams/data1.xml", content: diagramXml },
      { name: "ppt/notesSlides/notesSlide1.xml", content: notesXml },
    ]);

    const summary = inspectSlideBase64Pptx(zipBuf.toString("base64"));
    expect(summary.charts.length).toBe(1);
    expect(summary.charts[0].title).toBe("Quarterly ARR & Pipeline");
    expect(summary.charts[0].categories).toEqual(["Q1", "Q2", "Q3"]);
    expect(summary.charts[0].series[0].name).toBe("ARR ($M)");
    expect(summary.charts[0].series[0].values).toEqual(["2.4", "3.5", "4.8"]);
    expect(summary.diagrams).toEqual(["Ingest", "Validate", "Render"]);
    expect(summary.notes).toEqual(["Emphasize 42% cost drop in EU cluster."]);
  });

  it("extracts OpenUI Lang from fenced and prose-wrapped CLI responses and parses JSON editOps", () => {
    const fencedOpenUI = [
      "Here is your deck:",
      "```openui",
      "root = Stack([s1])",
      's1 = Stack([t1])',
      't1 = Title("Board Review", "Q4")',
      "```",
    ].join("\n");
    const r1 = extractCliOutput(fencedOpenUI);
    expect(r1.kind).toBe("openui");
    if (r1.kind === "openui") {
      expect(r1.openui).toContain("root = Stack([s1])");
      expect(r1.openui).not.toContain("Here is your deck");
    }

    const fencedEdits = [
      "```json",
      JSON.stringify({
        slideIndex: 1,
        summary: "Updated headline and KPI cell",
        editOps: [
          { op: "update_text", shapeId: "sh-1", text: "New Title" },
          { op: "update_table_cell", shapeId: "tbl-1", row: 1, col: 1, text: "$5.1M" },
        ],
      }),
      "```",
    ].join("\n");
    const r2 = extractCliOutput(fencedEdits);
    expect(r2.kind).toBe("edits");
    if (r2.kind === "edits") {
      expect(r2.slideIndex).toBe(1);
      expect(r2.ops.length).toBe(2);
      expect(r2.ops[0].op).toBe("update_text");
    }
  });

  it("exposes 12+ built-in CLI adapters and auto-routes @target directives and prompt heuristics", () => {
    expect(CLI_ADAPTERS.length).toBeGreaterThanOrEqual(12);
    expect(CLI_ADAPTERS.map((a) => a.id)).toEqual(
      expect.arrayContaining(["claude", "gemini", "codex", "copilot", "opencode", "aider", "goose", "llm"]),
    );

    const explicitAppend = extractCliOutput(
      "@target: append\nroot = Stack([s1])\ns1 = Stack([t1])\nt1 = Title(\"Appendix\")",
    );
    expect(explicitAppend.kind).toBe("openui");
    if (explicitAppend.kind === "openui") {
      expect(explicitAppend.targetMode).toBe("append");
      expect(explicitAppend.openui).not.toContain("@target:");
    }

    const explicitSelected = extractCliOutput(
      "@target: selected\nroot = Stack([s1])\ns1 = Stack([t1])\nt1 = Title(\"Refined Slide\")",
    );
    expect(explicitSelected.kind).toBe("openui");
    if (explicitSelected.kind === "openui") {
      expect(explicitSelected.targetMode).toBe("selected");
    }

    const inferredAppend = extractCliOutput(
      "root = Stack([s1])\ns1 = Stack([t1])\nt1 = Title(\"Pricing\")",
      { prompt: "add a slide about pricing", slideCount: 4 },
    );
    if (inferredAppend.kind === "openui") {
      expect(inferredAppend.targetMode).toBe("append");
    }

    const inferredSelected = extractCliOutput(
      "root = Stack([s1])\ns1 = Stack([t1])\nt1 = Title(\"Clean Slide\")",
      { prompt: "redesign this slide", slideCount: 4 },
    );
    if (inferredSelected.kind === "openui") {
      expect(inferredSelected.targetMode).toBe("selected");
    }

    const ansiError =
      "\u001b[0m > build · gpt-6-astra \u001b[91m\u001b[1mError: \u001b[0mVerify with a payment method";
    expect(stripAnsi(ansiError)).toBe(
      " > build · gpt-6-astra Error: Verify with a payment method",
    );
  });

  it("maps reasoning effort flags faithfully for opencode, claude, and codex", () => {
    const opencode = CLI_ADAPTERS.find((a) => a.id === "opencode")!;
    expect(
      applyEffortArgs(opencode, opencode.args, "opencode/big-pickle", "max"),
    ).toEqual([
      "run",
      "--archived",
      "--format",
      "json",
      "--thinking",
      "--model",
      "opencode/big-pickle#max",
    ]);
    expect(
      applyEffortArgs(opencode, opencode.args, undefined, "high", "opencode/iceman-free"),
    ).toEqual([
      "run",
      "--archived",
      "--format",
      "json",
      "--thinking",
      "--model",
      "opencode/iceman-free#high",
    ]);

    const claude = CLI_ADAPTERS.find((a) => a.id === "claude")!;
    expect(applyEffortArgs(claude, claude.args, "opus", "max")).toEqual([
      "-p",
      "--output-format",
      "text",
      "--model",
      "opus",
      "--effort",
      "max",
    ]);

    const codex = CLI_ADAPTERS.find((a) => a.id === "codex")!;
    expect(applyEffortArgs(codex, codex.args, undefined, "max")).toEqual([
      "exec",
      "-",
      "-c",
      'model_reasoning_effort="high"',
    ]);
  });

  it("parses opencode JSONL events into separate live reasoning and clean text streams", () => {
    const state = createOpencodeJsonStreamState();
    const r1 = feedOpencodeJsonStream(
      state,
      '{"type":"reasoning","part":{"id":"p1","type":"reasoning","text":"Planning Minto Pyramid thesis"}}\n{"type":"te',
    );
    expect(r1.thoughtChanged).toBe(true);
    expect(r1.thought).toContain("Planning Minto Pyramid thesis");
    expect(r1.text).toBe("");

    const r2 = feedOpencodeJsonStream(
      state,
      'xt","part":{"id":"p2","type":"text","text":"root = Stack([s1])"}}',
      true,
    );
    expect(r2.textChanged).toBe(true);
    expect(r2.text).toBe("root = Stack([s1])");
    expect(r2.thought).toContain("Planning Minto Pyramid thesis");
    expect(state.parsedEventCount).toBe(2);
  });

  it("scores decks in qualityGate for craft (generic titles, clichés, empty tables) without forcing a 4-slide corporate template", () => {
    const weak = [
      "root = Stack([s1])",
      "s1 = Stack([t1, tbl, c1])",
      't1 = Title("Overview")',
      'tbl = Table(["Col A", "Col B"])',
      'c1 = Callout("This is a game-changer with massive synergy.", "Note", "info")',
    ].join("\n");
    const weakReport = evaluateDeckQuality(weak, {
      targetMode: "replace",
      prompt: "Explain why our CLI beats chat",
    });
    expect(weakReport.passed).toBe(false);
    expect(weakReport.score).toBeLessThan(60);
    expect(weakReport.issues.some((i) => i.includes("generic label title"))).toBe(true);
    expect(weakReport.issues.some((i) => i.includes("empty Table"))).toBe(true);
    expect(weakReport.issues.some((i) => i.includes("AI cliché"))).toBe(true);

    // A crisp 2-slide manifesto deck with no KPIs or tables should pass 100/100!
    const manifesto = [
      "root = Stack([s1, s2])",
      's1 = Stack([t1, c1], "vertical", "Manifesto", "dark", "BURNING THE CHAT")',
      't1 = Title("Chat was a compromise for slow models", "Real tools render structure.")',
      'c1 = Callout("Give users the editable slide, not a paragraph describing it.", "Thesis", "warning")',
      's2 = Stack([t2, leftC], "vertical", "Shift", "light", "METHOD")',
      't2 = Title("Native surfaces beat disposable text logs")',
      'leftC = Card("OpenUI", "Streams directly to editable PowerPoint shapes.", [], true)',
    ].join("\n");
    const manifestoReport = evaluateDeckQuality(manifesto, {
      targetMode: "replace",
      prompt: "Write a punchy manifesto against AI chat bubbles",
    });
    expect(manifestoReport.passed).toBe(true);
    expect(manifestoReport.score).toBe(100);

    const lockedPrompt = getSystemPrompt(findPreset("burn-the-chat"));
    expect(lockedPrompt).toContain("Burn The Chat (Neo-Brutalist)");
    expect(lockedPrompt).not.toContain("Bold manifesto energy");
  });

  it("builds API request specs for chat_completions, responses, and anthropic formats", () => {
    const chat = buildApiRequestSpec("chat_completions", "https://api.openai.com/v1", "sk-test", "gpt-4o", "hello");
    expect(chat.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(chat.headers.Authorization).toBe("Bearer sk-test");
    expect(Array.isArray(chat.body.messages)).toBe(true);

    const resp = buildApiRequestSpec("responses", "https://api.openai.com/v1", "sk-test", "gpt-5", "hello");
    expect(resp.url).toBe("https://api.openai.com/v1/responses");
    expect(resp.headers.Authorization).toBe("Bearer sk-test");
    expect(resp.body.input).toBe("hello");

    const anth = buildApiRequestSpec("anthropic", "https://api.anthropic.com/v1", "sk-ant-test", "claude-sonnet-4-5", "hello");
    expect(anth.url).toBe("https://api.anthropic.com/v1/messages");
    expect(anth.headers["x-api-key"]).toBe("sk-ant-test");
    expect(anth.headers["anthropic-version"]).toBeTruthy();
    expect(Array.isArray(anth.body.messages)).toBe(true);
  });

  it("strips @plan directives from CLI output and parses DESIGN.md into a theme preset", () => {
    const withPlan = [
      '@plan: ["Cover", "KPIs", "Plan"]',
      "@target: replace",
      "root = Stack([s1])",
      "s1 = Stack([t1])",
      't1 = Title("Hello")',
    ].join("\n");
    const parsed = extractCliOutput(withPlan);
    expect(parsed.kind).toBe("openui");
    if (parsed.kind === "openui") {
      expect(parsed.openui).not.toContain("@plan:");
      expect(parsed.openui).toContain("root = Stack([s1])");
    }

    const md = [
      "# Linear Dark Mode",
      "Precision dark mode interface with sharp grids and subtle neon accents.",
      "- Canvas: #08090A",
      "- Surface: #16171B",
      "- Ink: #F4F5F8",
      "- Accent: #5E6AD2",
      "Typography: Inter and JetBrains Mono for telemetry.",
    ].join("\n");
    const imported = parseDesignMd(md);
    expect(imported.preset.coverMode).toBe("all-dark");
    expect(imported.palette.accent).toBe("#5E6AD2");
    expect(imported.palette.canvasLight).toBe("#08090A");
    expect(imported.preset.name).toBe("Linear Dark Mode");
  });
});
