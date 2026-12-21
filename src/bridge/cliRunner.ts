import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSingleSlideSystemPrompt, getSystemPrompt } from "../parser/streamParser.ts";
import { findPreset } from "../themes/designSystems.ts";
import type {
  PresentationSnapshot,
  ShapeSnapshot,
  SlideEditOp,
} from "../renderer/powerpointAdapter.ts";
import type { OoxmlSlideSummary } from "./ooxmlInspector.ts";
import { evaluateDeckQuality } from "./qualityGate.ts";
import {
  parseMasterPlanJson,
  parseRecommendationsJson,
  type DeckRecommendation,
  type MasterDeckPlan,
} from "./slideAssembler.ts";

export type BuiltInCliId =
  | "claude"
  | "gemini"
  | "codex"
  | "copilot"
  | "opencode"
  | "cursor-agent"
  | "goose"
  | "aider"
  | "qwen"
  | "amp"
  | "kiro"
  | "llm";

export type ResolvedEngineId =
  | BuiltInCliId
  | "ollama"
  | "lmstudio"
  | "api"
  | "acp"
  | "custom"
  | "mcp";

export type LocalEngineId = "auto" | ResolvedEngineId;

export type ReasoningEffort = "default" | "low" | "medium" | "high" | "max";

export interface GrillTurnMessage {
  role: "assistant" | "user";
  text: string;
}

export type GrillTurnResult =
  | {
      status: "ask";
      question: string;
      options: string[];
      stepLabel: string;
    }
  | {
      status: "ready";
      summary: string;
      brief: Record<string, string>;
    };

export function applyEffortArgs(
  adapter: BuiltInCliAdapter,
  baseArgs: string[],
  modelOverride: string | undefined,
  effort: ReasoningEffort | undefined,
  fallbackDefaultModel?: string,
): string[] {
  const args = [...baseArgs];
  const cleanModel = modelOverride?.trim() || undefined;
  const activeEffort = effort && effort !== "default" ? effort : undefined;

  if (adapter.id === "opencode") {
    const resolvedBase = cleanModel || fallbackDefaultModel?.trim() || undefined;
    if (resolvedBase) {
      const hasVariant = resolvedBase.includes("#");
      const finalModel =
        activeEffort && !hasVariant ? `${resolvedBase}#${activeEffort}` : resolvedBase;
      if (adapter.modelFlag) {
        args.push(adapter.modelFlag, finalModel);
      }
    }
    return args;
  }

  if (cleanModel && adapter.modelFlag) {
    args.push(adapter.modelFlag, cleanModel);
  }

  if (activeEffort) {
    if (adapter.id === "claude") {
      args.push("--effort", activeEffort);
    } else if (adapter.id === "codex") {
      const codexLevel = activeEffort === "max" ? "high" : activeEffort;
      args.push("-c", `model_reasoning_effort="${codexLevel}"`);
    }
  }

  return args;
}

export type PromptTargetScope =
  | "auto"
  | "new_deck"
  | "append"
  | "redesign_selected"
  | "edit_in_place";

export interface BuiltInCliAdapter {
  id: BuiltInCliId;
  name: string;
  command: string;
  args: string[];
  detail: string;
  modelFlag?: string;
  acpCommand?: string;
}

export const CLI_ADAPTERS: BuiltInCliAdapter[] = [
  {
    id: "claude",
    name: "Claude Code CLI",
    command: "claude",
    args: ["-p", "--output-format", "text"],
    detail: "Signed-in Claude Code CLI",
    modelFlag: "--model",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    command: "gemini",
    args: ["-p", "", "-o", "text"],
    detail: "Signed-in Gemini CLI",
    modelFlag: "--model",
    acpCommand: "gemini --acp",
  },
  {
    id: "codex",
    name: "OpenAI Codex CLI",
    command: "codex",
    args: ["exec", "-"],
    detail: "Signed-in Codex CLI",
    modelFlag: "--model",
  },
  {
    id: "copilot",
    name: "GitHub Copilot CLI",
    command: "copilot",
    args: ["-p", ""],
    detail: "GitHub Copilot terminal agent",
    modelFlag: "--model",
  },
  {
    id: "opencode",
    name: "OpenCode CLI",
    command: "opencode",
    args: ["run", "--archived", "--format", "json", "--thinking"],
    detail: "OpenCode multi-model CLI",
    modelFlag: "--model",
    acpCommand: "opencode acp",
  },
  {
    id: "cursor-agent",
    name: "Cursor Agent CLI",
    command: "cursor-agent",
    args: ["-p", "--output-format", "text"],
    detail: "Cursor terminal agent",
    modelFlag: "--model",
    acpCommand: "cursor-agent acp",
  },
  {
    id: "goose",
    name: "Goose CLI",
    command: "goose",
    args: ["run", "-i", "-"],
    detail: "Block Goose CLI agent",
    acpCommand: "goose acp",
  },
  {
    id: "aider",
    name: "Aider CLI",
    command: "aider",
    args: ["--yes", "--no-git", "--message-file", "-"],
    detail: "Aider pair-programming CLI",
    modelFlag: "--model",
  },
  {
    id: "qwen",
    name: "Qwen Code CLI",
    command: "qwen",
    args: ["-p", ""],
    detail: "Qwen Code terminal agent",
    modelFlag: "--model",
  },
  {
    id: "amp",
    name: "Sourcegraph Amp",
    command: "amp",
    args: ["-x"],
    detail: "Amp CLI agent",
  },
  {
    id: "kiro",
    name: "Kiro CLI",
    command: "kiro-cli",
    args: ["chat", "--no-interactive"],
    detail: "Kiro CLI agent",
    modelFlag: "--model",
  },
  {
    id: "llm",
    name: "llm CLI (100+ plugins)",
    command: "llm",
    args: [],
    detail: "Universal llm CLI (any installed plugin)",
    modelFlag: "-m",
  },
];

export interface EngineModelsResult {
  engine: ResolvedEngineId;
  defaultModel?: string;
  models: string[];
  source: string;
}

export function stripAnsi(text: string): string {
  return text
    .replace(/\u001B\][^\u0007]*\u0007/g, "")
    .replace(/\u001B\[[0-9;?]*[ -/]*[@-~]/g, "");
}

function readJsonDefaultModel(filePath: string): string | undefined {
  try {
    if (!fs.existsSync(filePath)) return undefined;
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      model?: unknown;
    };
    return typeof raw.model === "string" && raw.model.trim()
      ? raw.model.trim()
      : undefined;
  } catch {
    return undefined;
  }
}

function readTomlDefaultModel(filePath: string): string | undefined {
  try {
    if (!fs.existsSync(filePath)) return undefined;
    const raw = fs.readFileSync(filePath, "utf8");
    const m = raw.match(/^\s*model\s*=\s*"([^"]+)"/m);
    return m?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function runCommandStdout(command: string, args: string[], timeoutMs = 6000): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      shell: process.platform === "win32",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        try {
          child.kill();
        } catch {
          // ignore
        }
        resolve("");
      }
    }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => chunks.push(d));
    child.on("error", () => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve("");
      }
    });
    child.on("close", () => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(stripAnsi(Buffer.concat(chunks).toString("utf8")));
      }
    });
  });
}

function dedupeModels(list: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const val = item?.trim();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

export async function listModelsForEngine(
  engine: ResolvedEngineId,
): Promise<EngineModelsResult> {
  const home = os.homedir();

  if (engine === "opencode") {
    const defaultModel = readJsonDefaultModel(
      path.join(home, ".config", "opencode", "opencode.json"),
    );
    const stdout = await runCommandStdout("opencode", ["models"], 8000);
    const discovered = stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[a-z0-9._-]+\/[a-z0-9._:/-]+$/i.test(l));
    const zenModels = discovered.filter((m) => m.startsWith("opencode/"));
    const otherModels = discovered.filter((m) => !m.startsWith("opencode/"));
    return {
      engine,
      defaultModel,
      models: dedupeModels([...zenModels, defaultModel, ...otherModels]),
      source: discovered.length > 0 ? "opencode models" : "config",
    };
  }

  if (engine === "claude") {
    const defaultModel = readJsonDefaultModel(path.join(home, ".claude", "settings.json"));
    return {
      engine,
      defaultModel,
      models: dedupeModels([defaultModel, "sonnet", "opus", "haiku"]),
      source: defaultModel ? "~/.claude/settings.json" : "aliases",
    };
  }

  if (engine === "codex") {
    const defaultModel = readTomlDefaultModel(path.join(home, ".codex", "config.toml"));
    return {
      engine,
      defaultModel,
      models: dedupeModels([defaultModel, "gpt-5.4", "gpt-5.3-codex", "o4-mini"]),
      source: defaultModel ? "~/.codex/config.toml" : "defaults",
    };
  }

  if (engine === "gemini") {
    const defaultModel = readJsonDefaultModel(path.join(home, ".gemini", "settings.json"));
    return {
      engine,
      defaultModel,
      models: dedupeModels([defaultModel, "gemini-2.5-pro", "gemini-2.5-flash"]),
      source: defaultModel ? "~/.gemini/settings.json" : "defaults",
    };
  }

  if (engine === "llm") {
    const stdout = await runCommandStdout("llm", ["models"], 5000);
    const discovered = stdout
      .split(/\r?\n/)
      .map((l) => l.match(/:\s*([a-zA-Z0-9._:/-]+)\s*$/)?.[1] ?? l.trim())
      .filter((l) => l && !l.includes(" "));
    return {
      engine,
      models: dedupeModels(discovered),
      source: discovered.length > 0 ? "llm models" : "manual",
    };
  }

  if (engine === "ollama") {
    try {
      const resp = await fetch("http://127.0.0.1:11434/api/tags");
      if (resp.ok) {
        const data = (await resp.json()) as { models?: Array<{ name?: string }> };
        const names = (data.models ?? []).map((m) => m.name ?? "").filter(Boolean);
        return {
          engine,
          defaultModel: names[0],
          models: names,
          source: "ollama /api/tags",
        };
      }
    } catch {
      // fall through
    }
    return { engine, models: [], source: "ollama-offline" };
  }

  if (engine === "lmstudio") {
    try {
      const resp = await fetch("http://127.0.0.1:1234/v1/models");
      if (resp.ok) {
        const data = (await resp.json()) as { data?: Array<{ id?: string }> };
        const names = (data.data ?? []).map((m) => m.id ?? "").filter(Boolean);
        return {
          engine,
          defaultModel: names[0],
          models: names,
          source: "lmstudio /v1/models",
        };
      }
    } catch {
      // fall through
    }
    return { engine, models: [], source: "lmstudio-offline" };
  }

  return {
    engine,
    models: [],
    source: "manual",
  };
}

export interface DetectedEngine {
  id: ResolvedEngineId;
  name: string;
  available: boolean;
  command?: string;
  detail?: string;
  kind?: "cli" | "local-http" | "protocol" | "custom";
}

export interface EngineDetectionResult {
  engines: DetectedEngine[];
  defaultEngine: ResolvedEngineId;
}

export type CliParsedResult =
  | {
      kind: "openui";
      openui: string;
      targetMode: "replace" | "append" | "selected";
    }
  | {
      kind: "edits";
      slideIndex?: number;
      ops: SlideEditOp[];
      summary?: string;
    };

export interface EnrichedPresentationContext extends PresentationSnapshot {
  ooxmlBySlide?: Record<number, OoxmlSlideSummary>;
}

function buildEnrichedPath(): string {
  const current = process.env.PATH || process.env.Path || "";
  const sep = process.platform === "win32" ? ";" : ":";
  const parts = current.split(sep).filter(Boolean);
  const seen = new Set(parts.map((p) => (process.platform === "win32" ? p.toLowerCase() : p)));
  const home = os.homedir();
  const extras =
    process.platform === "win32"
      ? [
          process.env.APPDATA ? path.join(process.env.APPDATA, "npm") : "",
          path.join(home, ".opencode", "bin"),
          path.join(home, ".local", "bin"),
          path.join(home, ".bun", "bin"),
          process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs", "nodejs") : "",
        ]
      : [
          path.join(home, ".local", "bin"),
          path.join(home, ".opencode", "bin"),
          path.join(home, ".bun", "bin"),
          "/usr/local/bin",
        ];
  for (const dir of extras) {
    if (!dir) continue;
    const key = process.platform === "win32" ? dir.toLowerCase() : dir;
    if (!seen.has(key)) {
      parts.push(dir);
      seen.add(key);
    }
  }
  return parts.join(sep);
}

if (process.platform === "win32") {
  process.env.PATH = buildEnrichedPath();
}

function findCommandOnPath(cmd: string): Promise<string | null> {
  const enriched = buildEnrichedPath();
  const sep = process.platform === "win32" ? ";" : ":";
  const exts = process.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  for (const dir of enriched.split(sep)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = path.join(dir, `${cmd}${ext}`);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return Promise.resolve(candidate);
        }
      } catch {
        // ignore unreadable dir entries
      }
    }
  }
  const tool = process.platform === "win32" ? "where.exe" : "which";
  return new Promise((resolve) => {
    execFile(tool, [cmd], { env: { ...process.env, PATH: enriched }, timeout: 5000 }, (err, stdout) => {
      if (err) {
        resolve(null);
        return;
      }
      const lines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) {
        resolve(null);
        return;
      }
      const preferred = lines.find((l) => /\.(cmd|exe)$/i.test(l)) ?? lines[0];
      resolve(preferred);
    });
  });
}

async function detectOllamaModel(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const resp = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      models?: Array<{ name?: string }>;
    };
    return data.models?.[0]?.name ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function detectLmStudioModel(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const resp = await fetch("http://127.0.0.1:1234/v1/models", {
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      data?: Array<{ id?: string }>;
    };
    return data.data?.[0]?.id ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function detectLocalEngines(): Promise<EngineDetectionResult> {
  const [cliPaths, ollamaModel, lmStudioModel] = await Promise.all([
    Promise.all(CLI_ADAPTERS.map((a) => findCommandOnPath(a.command))),
    detectOllamaModel(),
    detectLmStudioModel(),
  ]);

  const engines: DetectedEngine[] = CLI_ADAPTERS.map((adapter, idx) => {
    const foundPath = cliPaths[idx];
    return {
      id: adapter.id,
      name: adapter.name,
      available: Boolean(foundPath),
      command: foundPath ?? undefined,
      detail: foundPath ? adapter.detail : "Not found on PATH",
      kind: "cli",
    };
  });

  engines.push(
    {
      id: "ollama",
      name: "Ollama Local",
      available: Boolean(ollamaModel),
      command: ollamaModel ?? undefined,
      detail: ollamaModel ? `Local model: ${ollamaModel}` : "Offline",
      kind: "local-http",
    },
    {
      id: "lmstudio",
      name: "LM Studio Local",
      available: Boolean(lmStudioModel),
      command: lmStudioModel ?? undefined,
      detail: lmStudioModel ? `Local model: ${lmStudioModel}` : "Offline",
      kind: "local-http",
    },
    {
      id: "api",
      name: "Direct API Key (Fast SSE)",
      available: true,
      detail: "Any OpenAI-compatible endpoint (OpenAI, OpenRouter, DeepSeek, Nebius, Groq)",
      kind: "protocol",
    },
    {
      id: "acp",
      name: "Universal ACP Agent",
      available: true,
      detail: "Any Agent Client Protocol stdio command (e.g. gemini --acp, opencode acp)",
      kind: "protocol",
    },
    {
      id: "custom",
      name: "Custom CLI Command",
      available: true,
      detail: "Pipe prompt via stdin to any CLI tool (aichat, mods, fabric, scripts)",
      kind: "custom",
    },
    {
      id: "mcp",
      name: "External MCP Agent",
      available: true,
      detail: "http://127.0.0.1:3444/mcp",
      kind: "protocol",
    },
  );

  const firstLive = engines.find(
    (e) =>
      e.available &&
      e.id !== "api" &&
      e.id !== "acp" &&
      e.id !== "custom" &&
      e.id !== "mcp",
  );

  return {
    engines,
    defaultEngine: firstLive?.id ?? "mcp",
  };
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:openui|openui-lang|json|text)?\s*\n([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed
    .replace(/^```(?:openui|openui-lang|json|text)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function inferTargetModeFromPrompt(
  prompt: string,
  slideCount: number,
): "replace" | "append" | "selected" {
  if (slideCount <= 0) return "replace";
  if (/\b(this|current|selected)\s+slide\b/i.test(prompt)) {
    return "selected";
  }
  if (/\b(add|append|insert)\s+(a|an|\d+|new|another|one|two|three)?\s*slides?\b/i.test(prompt)) {
    return "append";
  }
  return "replace";
}

export function extractCliOutput(
  raw: string,
  fallbackHint?: { prompt: string; slideCount: number },
): CliParsedResult {
  const cleaned = stripMarkdownFences(raw);

  // 1. Structured in-place edit operations JSON
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(jsonSlice) as {
        slideIndex?: number;
        editOps?: SlideEditOp[];
        summary?: string;
      };
      if (Array.isArray(parsed.editOps) && parsed.editOps.length > 0) {
        return {
          kind: "edits",
          slideIndex:
            typeof parsed.slideIndex === "number" ? parsed.slideIndex : undefined,
          ops: parsed.editOps,
          summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
        };
      }
    } catch {
      // Fall through to OpenUI extraction
    }
  }

  // 2. Optional `@target: replace | append | selected` auto-routing directive
  const directiveMatch = cleaned.match(/^@target:\s*(replace|append|selected)\b/im);
  const explicitTarget = directiveMatch
    ? (directiveMatch[1].toLowerCase() as "replace" | "append" | "selected")
    : undefined;

  const targetMode: "replace" | "append" | "selected" =
    explicitTarget ??
    (fallbackHint
      ? inferTargetModeFromPrompt(fallbackHint.prompt, fallbackHint.slideCount)
      : "replace");

  const lines = cleaned
    .split(/\r?\n/)
    .filter((l) => !/^\s*@target:/i.test(l) && !/^\s*@plan:/i.test(l));
  const rootIdx = lines.findIndex((l) => /^\s*root\s*=/.test(l));
  const stmtIdx =
    rootIdx >= 0
      ? rootIdx
      : lines.findIndex((l) => /^\s*[a-zA-Z_][\w-]*\s*=\s*[A-Z]\w*\(/.test(l));

  const bodyLines = stmtIdx >= 0 ? lines.slice(stmtIdx) : lines;
  const openuiLines = bodyLines.filter((l) => {
    const t = l.trim();
    if (!t || t.startsWith("```")) return false;
    return /^[a-zA-Z_][\w-]*\s*=/.test(t);
  });

  const openui = openuiLines.length > 0 ? openuiLines.join("\n") : cleaned;
  return { kind: "openui", openui, targetMode };
}

function condenseShape(sh: ShapeSnapshot): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: sh.id,
    name: sh.name,
    type: sh.type,
    bounds: [sh.left, sh.top, sh.width, sh.height],
  };
  if (sh.text) out.text = sh.text.slice(0, 500);
  if (sh.fontName) out.fontName = sh.fontName;
  if (typeof sh.fontSize === "number") out.fontSize = sh.fontSize;
  if (sh.fontColor) out.fontColor = sh.fontColor;
  if (sh.fillColor) out.fillColor = sh.fillColor;
  if (sh.tableValues) out.tableValues = sh.tableValues.slice(0, 12);
  if (sh.groupChildren && sh.groupChildren.length > 0) {
    out.groupChildren = sh.groupChildren.map(condenseShape);
  }
  return out;
}

export function summarizePresentationContext(
  ctx?: EnrichedPresentationContext,
): string {
  if (!ctx || !ctx.slides || ctx.slides.length === 0) {
    return "Current presentation has 0 slides or empty canvas.";
  }

  const compactSlides = ctx.slides.map((sl) => {
    const ooxml = ctx.ooxmlBySlide?.[sl.index];
    return {
      slideIndex: sl.index,
      selected: sl.selected,
      ...(sl.backgroundColor ? { backgroundColor: sl.backgroundColor } : {}),
      shapes: sl.shapes.map(condenseShape),
      ...(ooxml &&
      (ooxml.charts.length > 0 ||
        ooxml.diagrams.length > 0 ||
        ooxml.notes.length > 0)
        ? {
            ooxml: {
              charts: ooxml.charts,
              smartArtLabels: ooxml.diagrams,
              speakerNotes: ooxml.notes,
            },
          }
        : {}),
    };
  });

  return JSON.stringify(
    {
      slideCount: ctx.slideCount,
      selectedSlideIndices: ctx.selectedSlideIndices,
      selectedShapeIds: ctx.selectedShapeIds,
      slides: compactSlides,
    },
    null,
    2,
  );
}

export function buildCliPrompt(options: {
  prompt: string;
  targetScope?: PromptTargetScope;
  activeStyleId?: string;
  brief?: Record<string, string>;
  currentSource?: string;
  presentationContext?: EnrichedPresentationContext;
}): string {
  const activeStyle = options.activeStyleId ? findPreset(options.activeStyleId) : undefined;
  const parts: string[] = [getSystemPrompt(activeStyle), ""];

  if (options.brief && Object.keys(options.brief).length > 0) {
    parts.push("User Clarified Brief:");
    parts.push(JSON.stringify(options.brief, null, 2));
    parts.push("");
  }

  if (options.presentationContext) {
    parts.push(
      "Live PowerPoint Presentation Context (readable shapes, edited text, custom fontName/fontColor/fillColor/backgroundColor, tables, charts, SmartArt, notes) — HONOR any direct user edits inside PowerPoint slides:",
    );
    parts.push(summarizePresentationContext(options.presentationContext));
    parts.push("");
  }

  if (options.currentSource?.trim()) {
    parts.push("Previously Generated OpenUI Source:");
    parts.push(options.currentSource.trim());
    parts.push("");
  }

  const explicitScope = options.targetScope;
  if (explicitScope === "edit_in_place") {
    parts.push(
      "TASK MODE: EDIT EXISTING SLIDE IN PLACE.",
      'Output ONLY raw JSON: {"slideIndex": 0, "summary": "...", "editOps": [...]} targeting exact shapeId values.',
    );
  } else if (explicitScope === "redesign_selected") {
    parts.push(
      "TASK MODE: REDESIGN SELECTED SLIDE.",
      "Output `@target: selected` on line 1 followed by a single-slide OpenUI Lang program (`root = Stack([s1])`).",
    );
  } else if (explicitScope === "append") {
    parts.push(
      "TASK MODE: APPEND NEW SLIDES.",
      "Output `@target: append` on line 1 followed by OpenUI Lang for ONLY the new slides.",
    );
  } else {
    parts.push(
      "AUTO-ROUTE INSTRUCTIONS (choose the exact best action automatically from the user request + presentation context):",
      '1. EDIT IN PLACE — if the user wants to tweak existing text, numbers, table cells, colors, positions, or delete a shape on an existing slide, output ONLY raw JSON: {"slideIndex": <0-based>, "summary": "Brief description", "editOps": [...]}. Supported ops: update_text, update_table_cell, update_style, delete_shape, set_background. Use exact shapeId values from Presentation Context.',
      "2. REDESIGN SELECTED SLIDE — if the user asks to redesign, clean up, or restyle the current/selected slide (preserving all its facts/numbers), put `@target: selected` on line 1 followed by a 1-slide OpenUI Lang program (`root = Stack([s1])`).",
      "3. APPEND NEW SLIDES — if the user asks to add/append new slide(s) to the existing deck, put `@target: append` on line 1 followed by OpenUI Lang for ONLY the new slides (`root = Stack([s1, ...])`).",
      "4. CREATE / REPLACE DECK — otherwise, put `@target: replace` on line 1 followed by the complete bespoke OpenUI Lang presentation (`root = Stack([s1, s2, ...])`).",
      "Output NO markdown fences and NO extra prose.",
    );
  }

  parts.push("", `User Request: ${options.prompt}`);
  return parts.join("\n");
}

function splitCommandString(cmdLine: string): { command: string; args: string[] } {
  const parts = cmdLine.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  const cleaned = parts.map((p) => p.replace(/^["']|["']$/g, ""));
  return {
    command: cleaned[0] ?? "",
    args: cleaned.slice(1),
  };
}

function createAbortError(): Error {
  const err = new Error("Generation cancelled.");
  err.name = "AbortError";
  return err;
}

function killChildTree(child: ReturnType<typeof spawn>): void {
  try {
    if (process.platform === "win32" && child.pid) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      return;
    }
    child.kill();
  } catch {
    // Already exited
  }
}

export interface OpencodeJsonStreamState {
  lineBuffer: string;
  parsedEventCount: number;
  reasoningParts: Map<string, string>;
  textParts: Map<string, string>;
  errorMessages: string[];
  lastToolNote: string;
}

export function createOpencodeJsonStreamState(): OpencodeJsonStreamState {
  return {
    lineBuffer: "",
    parsedEventCount: 0,
    reasoningParts: new Map(),
    textParts: new Map(),
    errorMessages: [],
    lastToolNote: "",
  };
}

export function feedOpencodeJsonStream(
  state: OpencodeJsonStreamState,
  chunkText: string,
  flush = false,
): { textChanged: boolean; thoughtChanged: boolean; text: string; thought: string } {
  state.lineBuffer += chunkText;
  const lines = state.lineBuffer.split(/\r?\n/);
  state.lineBuffer = flush ? "" : (lines.pop() ?? "");

  let textChanged = false;
  let thoughtChanged = false;

  for (const rawLine of lines) {
    const line = stripAnsi(rawLine).trim();
    if (!line || !line.startsWith("{")) continue;
    try {
      const evt = JSON.parse(line) as {
        type?: string;
        message?: string;
        error?: { message?: string; data?: { message?: string } };
        part?: {
          id?: string;
          type?: string;
          text?: string;
          tool?: string;
          state?: { status?: string; title?: string };
        };
      };
      const kind = evt.type || evt.part?.type || "";
      if (!kind) continue;
      state.parsedEventCount += 1;

      if (kind === "reasoning" && typeof evt.part?.text === "string" && evt.part.text) {
        const key = evt.part.id || `r-${state.reasoningParts.size}`;
        state.reasoningParts.set(key, evt.part.text);
        thoughtChanged = true;
      } else if (kind === "text" && typeof evt.part?.text === "string" && evt.part.text) {
        const key = evt.part.id || `t-${state.textParts.size}`;
        state.textParts.set(key, evt.part.text);
        textChanged = true;
      } else if ((kind === "tool_use" || kind === "tool") && evt.part?.tool) {
        const note = `[tool: ${evt.part.tool}${evt.part.state?.title ? ` — ${evt.part.state.title}` : ""}]`;
        state.lastToolNote = note;
        thoughtChanged = true;
      } else if (kind === "error") {
        const msg =
          evt.error?.data?.message ||
          evt.error?.message ||
          evt.message ||
          line.slice(0, 300);
        if (msg) state.errorMessages.push(msg);
      }
    } catch {
      // Ignore partial or non-JSON lines
    }
  }

  const text = Array.from(state.textParts.values()).join("");
  const reasoningJoined = Array.from(state.reasoningParts.values()).join("\n").trim();
  const thought = reasoningJoined
    ? reasoningJoined.slice(-600)
    : state.lastToolNote || text.slice(-600);

  return { textChanged, thoughtChanged, text, thought };
}

function spawnWithStdin(
  command: string,
  args: string[],
  stdinText: string,
  timeoutMs = 0,
  extraEnv?: Record<string, string>,
  options?: {
    jsonLinesMode?: "opencode";
    onStdoutChunk?: (accumulatedCleanText: string) => void;
    onThoughtChunk?: (accumulatedCleanText: string) => void;
    signal?: AbortSignal;
  },
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const child = spawn(command, args, {
      shell: process.platform === "win32",
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    const opencodeState =
      options?.jsonLinesMode === "opencode" ? createOpencodeJsonStreamState() : null;
    let settled = false;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (options?.signal) {
        options.signal.removeEventListener("abort", onAbort);
      }
    };

    const killChild = () => killChildTree(child);

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      killChild();
      reject(createAbortError());
    };

    if (options?.signal) {
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              killChild();
              reject(
                new Error(
                  `Local CLI "${command}" timed out after ${Math.round(timeoutMs / 1000)}s.`,
                ),
              );
            }
          }, timeoutMs)
        : null;

    child.stdout.on("data", (d: Buffer) => {
      stdoutChunks.push(d);
      if (settled) return;
      if (opencodeState) {
        const update = feedOpencodeJsonStream(opencodeState, d.toString("utf8"), false);
        if (update.textChanged && update.text) {
          options?.onStdoutChunk?.(update.text);
        }
        if (update.thoughtChanged && update.thought) {
          options?.onThoughtChunk?.(update.thought);
        } else if (update.textChanged && update.text && opencodeState.reasoningParts.size === 0) {
          options?.onThoughtChunk?.(update.text.slice(-600));
        }
        return;
      }
      if (options?.onStdoutChunk || options?.onThoughtChunk) {
        const clean = stripAnsi(Buffer.concat(stdoutChunks).toString("utf8"));
        options?.onStdoutChunk?.(clean);
        options?.onThoughtChunk?.(clean.slice(-600));
      }
    });
    child.stderr.on("data", (d: Buffer) => {
      stderrChunks.push(d);
      if (!settled && options?.onThoughtChunk) {
        if (opencodeState && opencodeState.reasoningParts.size > 0) return;
        const errClean = stripAnsi(Buffer.concat(stderrChunks).toString("utf8"));
        if (errClean.trim()) {
          options.onThoughtChunk(errClean.slice(-600));
        }
      }
    });

    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(err);
      }
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      cleanup();
      const rawStdout = stripAnsi(Buffer.concat(stdoutChunks).toString("utf8"));
      const stderr = stripAnsi(Buffer.concat(stderrChunks).toString("utf8"));
      if (opencodeState) {
        const flushed = feedOpencodeJsonStream(opencodeState, "", true);
        if (opencodeState.parsedEventCount > 0) {
          if (code !== 0 || (flushed.text.trim() === "" && opencodeState.errorMessages.length > 0)) {
            const msg = (
              opencodeState.errorMessages.join(" | ") ||
              stderr.trim() ||
              flushed.text.trim() ||
              `CLI "${command}" exited with code ${code}.`
            ).slice(0, 600);
            reject(new Error(msg));
            return;
          }
          resolve({ stdout: flushed.text, stderr });
          return;
        }
      }
      if (code !== 0) {
        const msg = (stderr.trim() || rawStdout.trim() || `CLI "${command}" exited with code ${code}.`).slice(0, 600);
        reject(new Error(msg));
        return;
      }
      resolve({ stdout: rawStdout, stderr });
    });

    child.stdin.write(stdinText);
    child.stdin.end();
  });
}

function runAcpAgent(
  commandLine: string,
  fullPrompt: string,
  timeoutMs = 0,
  options?: {
    onStdoutChunk?: (accumulatedCleanText: string) => void;
    onThoughtChunk?: (accumulatedCleanText: string) => void;
    signal?: AbortSignal;
  },
): Promise<string> {
  const { command, args } = splitCommandString(commandLine);
  if (!command) {
    return Promise.reject(
      new Error("Provide an ACP agent command (e.g. `gemini --acp` or `opencode acp`)."),
    );
  }

  return new Promise((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const child = spawn(command, args, {
      shell: process.platform === "win32",
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    let buffer = "";
    let stderr = "";
    const textChunks: string[] = [];

    const onAbort = () => finish(createAbortError());
    if (options?.signal) {
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (options?.signal) {
        options.signal.removeEventListener("abort", onAbort);
      }
      killChildTree(child);
      if (err) {
        reject(err);
      } else {
        resolve(textChunks.join(""));
      }
    };

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            finish(new Error(`ACP agent "${commandLine}" timed out after ${Math.round(timeoutMs / 1000)}s.`));
          }, timeoutMs)
        : null;

    const sendRpc = (payload: Record<string, unknown>) => {
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...payload })}\n`);
    };

    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });

    child.on("error", (err) => finish(err));

    child.on("close", (code) => {
      if (!settled) {
        if (textChunks.length > 0) {
          finish();
        } else {
          finish(new Error(stderr.trim() || `ACP agent exited with code ${code}.`));
        }
      }
    });

    child.stdout.on("data", (d: Buffer) => {
      buffer += d.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed) as {
            id?: number;
            method?: string;
            error?: { message?: string };
            result?: {
              sessionId?: string;
              content?: Array<{ type?: string; text?: string }>;
            };
            params?: {
              update?: {
                sessionUpdate?: string;
                content?: { type?: string; text?: string };
              };
            };
          };

          if (msg.error?.message) {
            finish(new Error(`ACP error: ${msg.error.message}`));
            return;
          }

          if (msg.id === 1) {
            sendRpc({
              id: 2,
              method: "session/new",
              params: { cwd: process.cwd(), mcpServers: [] },
            });
          } else if (msg.id === 2) {
            const sessionId = msg.result?.sessionId;
            if (!sessionId) {
              finish(new Error("ACP agent did not return a sessionId."));
              return;
            }
            sendRpc({
              id: 3,
              method: "session/prompt",
              params: {
                sessionId,
                prompt: [{ type: "text", text: fullPrompt }],
              },
            });
          } else if (msg.method === "session/update") {
            const chunk = msg.params?.update?.content?.text;
            if (typeof chunk === "string") {
              textChunks.push(chunk);
              if (!settled && (options?.onStdoutChunk || options?.onThoughtChunk)) {
                const clean = stripAnsi(textChunks.join(""));
                options?.onStdoutChunk?.(clean);
                options?.onThoughtChunk?.(clean.slice(-600));
              }
            }
          } else if (msg.id === 3) {
            const resultTexts = msg.result?.content
              ?.map((c) => c.text)
              .filter((t): t is string => Boolean(t));
            if (textChunks.length === 0 && resultTexts?.length) {
              textChunks.push(...resultTexts);
            }
            finish();
          }
        } catch {
          // Ignore non-JSON log lines printed by CLI wrappers
        }
      }
    });

    sendRpc({
      id: 1,
      method: "initialize",
      params: { protocolVersion: 1, clientCapabilities: {} },
    });
  });
}

async function runOllamaChat(
  model: string,
  fullPrompt: string,
  signal?: AbortSignal,
): Promise<string> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const resp = await fetch("http://127.0.0.1:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [{ role: "user", content: fullPrompt }],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Ollama HTTP ${resp.status}: ${await resp.text()}`);
    }
    const data = (await resp.json()) as { message?: { content?: string } };
    return data.message?.content ?? "";
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

async function runLmStudioChat(
  model: string,
  fullPrompt: string,
  signal?: AbortSignal,
): Promise<string> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const resp = await fetch("http://127.0.0.1:1234/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [{ role: "user", content: fullPrompt }],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`LM Studio HTTP ${resp.status}: ${await resp.text()}`);
    }
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? "";
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

export type ApiFormat = "chat_completions" | "responses" | "anthropic";

export function buildApiRequestSpec(
  format: ApiFormat,
  baseUrl: string,
  apiKey: string,
  model: string,
  fullPrompt: string,
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const clean = baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|responses|messages)$/i, "");
  const key = apiKey.trim();

  if (format === "responses") {
    return {
      url: `${clean}/responses`,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream, application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: {
        model: model.trim(),
        stream: true,
        input: fullPrompt,
      },
    };
  }

  if (format === "anthropic") {
    return {
      url: clean.endsWith("/v1") ? `${clean}/messages` : `${clean}/v1/messages`,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream, application/json",
        "anthropic-version": "2023-06-01",
        ...(key ? { "x-api-key": key } : {}),
      },
      body: {
        model: model.trim(),
        max_tokens: 4096,
        stream: true,
        messages: [{ role: "user", content: fullPrompt }],
      },
    };
  }

  return {
    url: `${clean}/chat/completions`,
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: {
      model: model.trim(),
      stream: true,
      messages: [{ role: "user", content: fullPrompt }],
    },
  };
}

export async function listRemoteApiModels(
  baseUrl: string,
  apiKey: string,
  apiFormat: ApiFormat = "chat_completions",
): Promise<string[]> {
  const cleanBase = baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|responses|messages)$/i, "");
  if (!cleanBase) throw new Error("Enter an API Base URL first.");
  const modelsUrl =
    apiFormat === "anthropic"
      ? cleanBase.endsWith("/v1")
        ? `${cleanBase}/models`
        : `${cleanBase}/v1/models`
      : `${cleanBase}/models`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(modelsUrl, {
      headers:
        apiFormat === "anthropic"
          ? {
              ...(apiKey.trim() ? { "x-api-key": apiKey.trim() } : {}),
              "anthropic-version": "2023-06-01",
              Accept: "application/json",
            }
          : {
              ...(apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}),
              Accept: "application/json",
            },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
    }
    const data = (await resp.json()) as { data?: Array<{ id?: string }> };
    return (data.data ?? [])
      .map((m) => (typeof m.id === "string" ? m.id.trim() : ""))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  } finally {
    clearTimeout(timer);
  }
}

export async function testCustomCliCommand(commandLine: string): Promise<{ ok: boolean; output: string }> {
  const { command, args } = splitCommandString(commandLine.trim());
  if (!command) {
    return { ok: false, output: "Enter a CLI command first." };
  }
  try {
    const { stdout } = await spawnWithStdin(
      command,
      args,
      "Reply with ONLY the word READY.",
      15_000,
    );
    const cleaned = stdout.trim().slice(0, 180);
    return { ok: true, output: cleaned || "Command exited 0." };
  } catch (err) {
    return { ok: false, output: err instanceof Error ? err.message : String(err) };
  }
}

async function runOpenAiCompatibleStream(options: {
  baseUrl: string;
  apiKey: string;
  model: string;
  apiFormat?: ApiFormat;
  fullPrompt: string;
  timeoutMs?: number;
  onStdoutChunk?: (accumulatedCleanText: string) => void;
  onThoughtChunk?: (accumulatedCleanText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const format: ApiFormat = options.apiFormat ?? "chat_completions";
  if (!options.baseUrl.trim() || !options.model.trim()) {
    throw new Error("Configure Endpoint URL, API Key, and Model in Setup.");
  }
  const spec = buildApiRequestSpec(
    format,
    options.baseUrl,
    options.apiKey,
    options.model,
    options.fullPrompt,
  );

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  const timeoutMs = options.timeoutMs ?? 0;
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const maxRetries = 3;
    let resp: Response | undefined;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      resp = await fetch(spec.url, {
        method: "POST",
        headers: spec.headers,
        body: JSON.stringify(spec.body),
        signal: controller.signal,
      });
      if (resp.ok) break;
      const retryable = resp.status === 429 || resp.status === 503;
      if (!retryable || attempt >= maxRetries || controller.signal.aborted) {
        const errText = (await resp.text()).slice(0, 320);
        throw new Error(`API HTTP ${resp.status}: ${errText}`);
      }
      const retryAfterSec = Number(resp.headers.get("retry-after"));
      const fallbackMs = [3000, 6000, 10000][attempt] ?? 10000;
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(20000, Math.round(retryAfterSec * 1000))
          : fallbackMs;
      options.onThoughtChunk?.(
        `Provider returned HTTP ${resp.status} (rate limited) — retrying in ${Math.round(waitMs / 1000)}s (${attempt + 1}/${maxRetries})...`,
      );
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, waitMs);
        const onAbortWait = () => {
          clearTimeout(t);
          reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
        };
        if (controller.signal.aborted) {
          onAbortWait();
          return;
        }
        controller.signal.addEventListener("abort", onAbortWait, { once: true });
      });
    }
    if (!resp || !resp.ok) {
      throw new Error(`API HTTP ${resp?.status ?? 0}: Request failed.`);
    }

    const contentType = resp.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream") || !resp.body) {
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
        output_text?: string;
        output?: Array<{ content?: Array<{ text?: string }> }>;
        content?: Array<{ type?: string; text?: string; thinking?: string }>;
      };
      let content = "";
      let reasoning = "";
      if (format === "anthropic") {
        reasoning = (data.content ?? [])
          .filter((b) => b.type === "thinking" && b.thinking)
          .map((b) => b.thinking ?? "")
          .join("\n");
        content = (data.content ?? [])
          .filter((b) => b.type === "text" && b.text)
          .map((b) => b.text ?? "")
          .join("");
      } else if (format === "responses") {
        content =
          data.output_text ??
          (data.output ?? [])
            .flatMap((o) => o.content ?? [])
            .map((c) => c.text ?? "")
            .join("");
      } else {
        reasoning = data.choices?.[0]?.message?.reasoning_content ?? "";
        content = data.choices?.[0]?.message?.content ?? "";
      }
      if (reasoning) options.onThoughtChunk?.(reasoning);
      if (content) options.onStdoutChunk?.(content);
      return content;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let contentBuf = "";
    let thoughtBuf = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const chunk = JSON.parse(payload) as {
            type?: string;
            delta?: {
              type?: string;
              text?: string;
              thinking?: string;
              content?: string;
              reasoning_content?: string;
              reasoning?: string;
            } | string;
            choices?: Array<{
              delta?: {
                content?: string;
                reasoning_content?: string;
                reasoning?: string;
              };
            }>;
          };

          if (format === "anthropic") {
            if (chunk.type === "content_block_delta" && typeof chunk.delta === "object" && chunk.delta) {
              if (chunk.delta.type === "thinking_delta" && chunk.delta.thinking) {
                thoughtBuf += chunk.delta.thinking;
                options.onThoughtChunk?.(thoughtBuf.slice(-700));
              } else if (chunk.delta.type === "text_delta" && chunk.delta.text) {
                contentBuf += chunk.delta.text;
                options.onStdoutChunk?.(contentBuf);
                if (!thoughtBuf) options.onThoughtChunk?.(contentBuf.slice(-600));
              }
            }
            continue;
          }

          if (format === "responses") {
            if (
              (chunk.type === "response.reasoning_summary_text.delta" ||
                chunk.type === "response.reasoning_text.delta") &&
              typeof chunk.delta === "string"
            ) {
              thoughtBuf += chunk.delta;
              options.onThoughtChunk?.(thoughtBuf.slice(-700));
            } else if (chunk.type === "response.output_text.delta" && typeof chunk.delta === "string") {
              contentBuf += chunk.delta;
              options.onStdoutChunk?.(contentBuf);
              if (!thoughtBuf) options.onThoughtChunk?.(contentBuf.slice(-600));
            }
            continue;
          }

          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;
          const rPart = delta.reasoning_content || delta.reasoning;
          if (typeof rPart === "string" && rPart) {
            thoughtBuf += rPart;
            options.onThoughtChunk?.(thoughtBuf.slice(-700));
          }
          if (typeof delta.content === "string" && delta.content) {
            contentBuf += delta.content;
            options.onStdoutChunk?.(contentBuf);
            if (!thoughtBuf) {
              options.onThoughtChunk?.(contentBuf.slice(-600));
            }
          }
        } catch {
          // Ignore malformed SSE fragments
        }
      }
    }

    return contentBuf;
  } finally {
    if (timer) clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

async function invokeRawCliEngine(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  fullPrompt: string;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  ollamaModel?: string;
  lmStudioModel?: string;
  timeoutMs?: number;
  onStdoutChunk?: (accumulatedCleanText: string) => void;
  onThoughtChunk?: (accumulatedCleanText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const modelOverride = options.model?.trim() || undefined;
  const timeoutMs = options.timeoutMs ?? 0;
  const adapter = CLI_ADAPTERS.find((a) => a.id === options.engine);
  const streamOpts = {
    onStdoutChunk: options.onStdoutChunk,
    onThoughtChunk: options.onThoughtChunk,
    signal: options.signal,
  };

  if (options.engine === "api") {
    return runOpenAiCompatibleStream({
      baseUrl: options.apiBaseUrl || "https://api.openai.com/v1",
      apiKey: options.apiKey || "",
      model: modelOverride || "gpt-4o-mini",
      apiFormat: options.apiFormat ?? "chat_completions",
      fullPrompt: options.fullPrompt,
      timeoutMs,
      onStdoutChunk: options.onStdoutChunk,
      onThoughtChunk: options.onThoughtChunk,
      signal: options.signal,
    });
  }

  if (adapter) {
    const opencodeDefault =
      adapter.id === "opencode" && !modelOverride
        ? readJsonDefaultModel(path.join(os.homedir(), ".config", "opencode", "opencode.json"))
        : undefined;
    const args = applyEffortArgs(
      adapter,
      adapter.args,
      modelOverride,
      options.effort,
      opencodeDefault,
    );
    const extraEnv =
      adapter.id === "goose" && modelOverride
        ? { GOOSE_MODEL: modelOverride }
        : undefined;
    const { stdout } = await spawnWithStdin(
      adapter.command,
      args,
      options.fullPrompt,
      timeoutMs,
      extraEnv,
      adapter.id === "opencode"
        ? { ...streamOpts, jsonLinesMode: "opencode" }
        : streamOpts,
    );
    return stdout;
  }
  if (options.engine === "ollama") {
    const model = modelOverride || options.ollamaModel || (await detectOllamaModel()) || "llama3.2";
    return runOllamaChat(model, options.fullPrompt, options.signal);
  }
  if (options.engine === "lmstudio") {
    const model = modelOverride || options.lmStudioModel || (await detectLmStudioModel()) || "local-model";
    return runLmStudioChat(model, options.fullPrompt, options.signal);
  }
  if (options.engine === "acp") {
    const acpCmd = options.customCommand?.trim() || "gemini --acp";
    return runAcpAgent(acpCmd, options.fullPrompt, timeoutMs, streamOpts);
  }
  const customCmd = options.customCommand?.trim() || "";
  const { command, args } = splitCommandString(customCmd);
  if (!command) {
    throw new Error(
      "Enter a custom CLI command (for example: `aichat`, `mods`, or `python my_agent.py`).",
    );
  }
  const { stdout } = await spawnWithStdin(
    command,
    args,
    options.fullPrompt,
    timeoutMs,
    undefined,
    streamOpts,
  );
  return stdout;
}

export async function runLocalCli(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  prompt: string;
  targetScope?: PromptTargetScope;
  activeStyleId?: string;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  brief?: Record<string, string>;
  currentSource?: string;
  presentationContext?: EnrichedPresentationContext;
  ollamaModel?: string;
  lmStudioModel?: string;
  refinementFeedback?: { issues: string[]; previousOpenUi: string };
  onStdoutChunk?: (accumulatedCleanText: string) => void;
  onThoughtChunk?: (accumulatedCleanText: string) => void;
  signal?: AbortSignal;
}): Promise<CliParsedResult> {
  const basePrompt = buildCliPrompt({
    prompt: options.prompt,
    targetScope: options.targetScope,
    activeStyleId: options.activeStyleId,
    brief: options.brief,
    currentSource: options.currentSource,
    presentationContext: options.presentationContext,
  });
  const fullPrompt = options.refinementFeedback
    ? [
        basePrompt,
        "",
        "QUALITY-GATE REFINEMENT PASS — FIX EVERY ISSUE BELOW WITHOUT LOSING FACTS:",
        ...options.refinementFeedback.issues.map((issue, idx) => `${idx + 1}. ${issue}`),
        "",
        "Previous OpenUI Lang draft to repair and improve:",
        options.refinementFeedback.previousOpenUi,
        "",
        "Output ONLY the corrected complete openui-lang program starting with `root = Stack([...])` (no markdown fences, no prose).",
      ].join("\n")
    : basePrompt;

  const rawOutput = await invokeRawCliEngine({
    engine: options.engine,
    fullPrompt,
    model: options.model,
    effort: options.effort,
    customCommand: options.customCommand,
    apiBaseUrl: options.apiBaseUrl,
    apiKey: options.apiKey,
    apiFormat: options.apiFormat,
    ollamaModel: options.ollamaModel,
    lmStudioModel: options.lmStudioModel,
    timeoutMs: 0,
    onStdoutChunk: options.onStdoutChunk,
    onThoughtChunk: options.onThoughtChunk,
    signal: options.signal,
  });

  return extractCliOutput(rawOutput, {
    prompt: options.prompt,
    slideCount: options.presentationContext?.slideCount ?? 0,
  });
}

export async function runMasterPlan(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  prompt: string;
  activeStyleId?: string;
  requestedSlideCount?: number | "auto";
  styleNotes?: string;
  brief?: Record<string, string>;
  presentationContext?: EnrichedPresentationContext;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  ollamaModel?: string;
  lmStudioModel?: string;
  onThoughtChunk?: (accumulatedCleanText: string) => void;
  signal?: AbortSignal;
}): Promise<MasterDeckPlan | null> {
  const activeStyle = options.activeStyleId ? findPreset(options.activeStyleId) : undefined;
  const fixedCount =
    typeof options.requestedSlideCount === "number" &&
    Number.isFinite(options.requestedSlideCount)
      ? Math.max(1, Math.min(12, Math.round(options.requestedSlideCount)))
      : undefined;

  const parts: string[] = [
    "You are architecting a complete presentation blueprint BEFORE a single slide is rendered.",
    "Apply these structure & reasoning principles strictly:",
    "1. Minto Pyramid Principle (BLUF): lead with the single decisive governing thesis.",
    "2. SCQA framing: articulate Situation, Complication, Question, and Answer.",
    "3. MECE pillars: zero overlapping claims, zero blind spots.",
    "4. Horizontal Logic: reading `assertionTitle` across slides in order must form a complete, causal narrative matching the user's goal.",
    "5. Vertical Logic: each slide's `evidencePlan` must explicitly prove its `assertionTitle` with concrete data/units/mechanisms/trade-offs — never vague filler or generic titles like 'Overview', 'Agenda', 'Summary'.",
    "6. Pacing & visual variety: vary `visualArchetype` so NO two consecutive slides repeat the same layout.",
    fixedCount
      ? `EXACT SLIDE COUNT: Architect EXACTLY ${fixedCount} slides.`
      : "SLIDE COUNT: Choose the sharpest optimal count (4 to 6 slides) for genuine depth without fluff.",
    activeStyle
      ? `Visual Layout Settings ONLY (do NOT override content tone or framing): "${activeStyle.name}" (${activeStyle.density} density, ${activeStyle.coverMode} cover).`
      : "",
    options.styleNotes?.trim() ? `User Visual Preferences: ${options.styleNotes.trim()}` : "",
    options.brief && Object.keys(options.brief).length > 0
      ? `Clarified User Intent:\n${JSON.stringify(options.brief, null, 2)}`
      : "",
    options.presentationContext?.slideCount
      ? `Existing Deck Context:\n${summarizePresentationContext(options.presentationContext)}`
      : "",
    "",
    `User Request: ${options.prompt}`,
    "",
    "Allowed visualArchetype values: cover | hero-bento-kpi | data-narrative-bar | data-narrative-line | data-narrative-table | contrast-cards | vertical-roadmap | manifesto-callout",
    "Respond directly from this prompt — do NOT call any tools, read files, browse, or run commands.",
    "Respond with STRICT JSON ONLY (zero markdown fences, zero prose):",
    JSON.stringify({
      governingThesis: "One sharp decisive verdict sentence.",
      scqa: {
        situation: "Uncontroversial baseline fact",
        complication: "Disruption or tension forcing action",
        question: "Core strategic question",
        answer: "Decisive recommendation matching governingThesis",
      },
      narrativeArc: "Brief 1-line summary of the sparkline arc",
      slides: [
        {
          index: 0,
          role: "Cover",
          theme: "dark",
          kicker: "THESIS",
          assertionTitle: "Complete declarative insight sentence",
          analyticalAngle: "Why this beat matters in the storyline",
          evidencePlan: "Exact proof, mechanism, or quantified dataset this slide will show",
          visualArchetype: "cover",
        },
      ],
    }),
  ].filter(Boolean);

  const raw = await invokeRawCliEngine({
    engine: options.engine,
    fullPrompt: parts.join("\n"),
    model: options.model,
    effort: options.effort,
    customCommand: options.customCommand,
    apiBaseUrl: options.apiBaseUrl,
    apiKey: options.apiKey,
    apiFormat: options.apiFormat,
    ollamaModel: options.ollamaModel,
    lmStudioModel: options.lmStudioModel,
    timeoutMs: 0,
    onThoughtChunk: options.onThoughtChunk,
    signal: options.signal,
  });

  return parseMasterPlanJson(raw, fixedCount);
}

export async function runSingleSlideTurn(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  prompt: string;
  plan: MasterDeckPlan;
  slideIndex: number;
  previousTitles: string[];
  activeStyleId?: string;
  styleNotes?: string;
  brief?: Record<string, string>;
  refinementIssues?: string[];
  previousSlideOpenUi?: string;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  ollamaModel?: string;
  lmStudioModel?: string;
  onStdoutChunk?: (accumulatedCleanText: string) => void;
  onThoughtChunk?: (accumulatedCleanText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const activeStyle = options.activeStyleId ? findPreset(options.activeStyleId) : undefined;
  const spec = options.plan.slides[options.slideIndex];
  const total = options.plan.slides.length;

  const archetypeGuide: Record<string, string> = {
    cover: 'Title(headline, subtitle) + 1 sharp Callout thesis (set Stack theme="dark" unless style mandates all-light).',
    "hero-bento-kpi": 'Title + horizontal Stack of 3–4 Metric cards (crisp values with units/deltas) + 1 causal Callout.',
    "data-narrative-bar": 'Title + BarChart(labels, values, unit, "") + 1 sharp causal Callout/Text.',
    "data-narrative-line": 'Title + LineChart(labels, values, seriesLabel, unit) + 1 sharp causal Callout/Text.',
    "data-narrative-table": 'Title + Table(headers, nonEmptyRows, sourceCaption) + optional compact Callout.',
    "contrast-cards": 'Title + horizontal Stack of 2–3 Cards contrasting options, mechanisms, or "what is vs what could be".',
    "vertical-roadmap": 'Title + Steps(3–5 crisp milestones) + 1 focused List or Callout of concrete owners/actions.',
    "manifesto-callout": 'Title + bold Callout thesis + compact supporting Card or List (zero filler).',
  };

  const parts: string[] = [
    getSingleSlideSystemPrompt(activeStyle),
    "",
    `DECK GOVERNING THESIS (BLUF): ${options.plan.governingThesis}`,
    options.plan.scqa.complication
      ? `SCQA Tension: ${options.plan.scqa.situation} -> ${options.plan.scqa.complication}`
      : "",
    options.previousTitles.length > 0
      ? `Previous Slide Titles (Horizontal Logic continuity):\n${options.previousTitles
          .map((t, i) => `  ${i + 1}. ${t}`)
          .join("\n")}`
      : "This is Slide 1 (Opening Cover).",
    "",
    `AUTHOR SLIDE ${options.slideIndex + 1} OF ${total}:`,
    `- Role: ${spec.role}`,
    `- Theme: "${spec.theme}"`,
    `- Kicker: "${spec.kicker}"`,
    `- Assertion Title: "${spec.assertionTitle}"`,
    spec.analyticalAngle ? `- Analytical Angle: ${spec.analyticalAngle}` : "",
    spec.evidencePlan ? `- Required Proof / Evidence: ${spec.evidencePlan}` : "",
    `- Preferred Visual Archetype: ${spec.visualArchetype} — ${archetypeGuide[spec.visualArchetype] ?? archetypeGuide["contrast-cards"]}`,
    options.styleNotes?.trim() ? `- User Visual Preferences: ${options.styleNotes.trim()}` : "",
    options.brief && Object.keys(options.brief).length > 0
      ? `User Brief:\n${JSON.stringify(options.brief, null, 2)}`
      : "",
    "",
    `Original Request: ${options.prompt}`,
  ].filter(Boolean);

  if (options.refinementIssues && options.refinementIssues.length > 0 && options.previousSlideOpenUi) {
    parts.push(
      "",
      "REPAIR PASS — FIX EVERY ISSUE BELOW ON THIS SINGLE SLIDE:",
      ...options.refinementIssues.map((issue, idx) => `${idx + 1}. ${issue}`),
      "",
      "Previous slide draft:",
      options.previousSlideOpenUi,
    );
  }

  parts.push(
    "",
    "Do NOT call any tools, read files, browse, or run commands. Output ONLY raw openui-lang starting with `root = Stack([s1])` (no markdown fences, no prose). Keep copy crisp and punchy to fit cleanly on one 960x540pt slide (Title ≤ 12 words, Callout/Card ≤ 28 words, Table ≤ 4 cols × 5 rows & ≤ 8 words/cell, List ≤ 4 bullets ≤ 14 words each).",
  );

  return invokeRawCliEngine({
    engine: options.engine,
    fullPrompt: parts.join("\n"),
    model: options.model,
    effort: options.effort,
    customCommand: options.customCommand,
    apiBaseUrl: options.apiBaseUrl,
    apiKey: options.apiKey,
    apiFormat: options.apiFormat,
    ollamaModel: options.ollamaModel,
    lmStudioModel: options.lmStudioModel,
    timeoutMs: 0,
    onStdoutChunk: options.onStdoutChunk,
    onThoughtChunk: options.onThoughtChunk,
    signal: options.signal,
  });
}

export async function runDeckCritique(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  prompt: string;
  currentSource: string;
  activeStyleId?: string;
  presentationContext?: EnrichedPresentationContext;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  ollamaModel?: string;
  lmStudioModel?: string;
  signal?: AbortSignal;
}): Promise<DeckRecommendation[]> {
  const activeStyle = options.activeStyleId ? findPreset(options.activeStyleId) : undefined;
  const staticReport = evaluateDeckQuality(options.currentSource, {
    targetMode: "replace",
    prompt: options.prompt,
  });

  const critiquePrompt = [
    "You are a ruthless, constructive McKinsey Senior Partner and Editorial Art Director critiquing a generated PowerPoint deck.",
    "Evaluate strictly across 5 dimensions: logic (Pyramid BLUF / Horizontal & Vertical Logic), depth (specific mechanisms, trade-offs, named evidence), data (units, comparisons, 'So What?' causality), visual (archetype variety, dark/light pacing, density), and pacing (slide sequence & narrative arc).",
    "Return 3 to 5 high-impact, SPECIFIC, actionable recommendations tied directly to slides in the deck below. Avoid generic advice.",
    activeStyle ? `Active Style: ${activeStyle.name} (${activeStyle.tagline})` : "",
    options.prompt ? `Original User Goal: ${options.prompt}` : "",
    staticReport.issues.length > 0
      ? `Automated Static Checks Flagged:\n${staticReport.issues.map((i) => `- ${i}`).join("\n")}`
      : "",
    "",
    "OpenUI Deck Source:",
    options.currentSource.slice(0, 12000),
    "",
    "Do NOT call any tools, read files, browse, or run commands. Respond with STRICT JSON ONLY (zero markdown fences, zero prose):",
    JSON.stringify({
      recommendations: [
        {
          id: "rec-1",
          category: "logic",
          title: "Short 5–8 word improvement headline",
          rationale: "Why this materially elevates strategic rigor or visual craft.",
          applyPrompt: "Exact instruction to apply this upgrade to the deck.",
        },
      ],
    }),
  ]
    .filter(Boolean)
    .join("\n");

  const raw = await invokeRawCliEngine({
    engine: options.engine,
    fullPrompt: critiquePrompt,
    model: options.model,
    effort: options.effort,
    customCommand: options.customCommand,
    apiBaseUrl: options.apiBaseUrl,
    apiKey: options.apiKey,
    apiFormat: options.apiFormat,
    ollamaModel: options.ollamaModel,
    lmStudioModel: options.lmStudioModel,
    timeoutMs: 0,
    signal: options.signal,
  });

  const parsed = parseRecommendationsJson(raw);
  if (parsed.length > 0) return parsed;

  if (staticReport.issues.length > 0) {
    return staticReport.issues.slice(0, 4).map((issue, idx) => ({
      id: `static-${idx + 1}`,
      category: issue.toLowerCase().includes("title")
        ? "logic"
        : issue.toLowerCase().includes("table")
          ? "data"
          : "visual",
      title: `Fix issue on ${issue.split("—")[0]?.trim() || `Slide ${idx + 1}`}`,
      rationale: issue,
      applyPrompt: `Improve the deck to resolve this exact issue while keeping all existing facts: ${issue}`,
    }));
  }

  return [
    {
      id: "fallback-1",
      category: "depth",
      title: "Sharpen quantitative proof and trade-offs",
      rationale: "Explicit baseline comparisons, costs, and failure risks make recommendations board-ready.",
      applyPrompt:
        "Deepen the deck with sharper quantitative benchmarks, explicit causal drivers, and a clear risk/mitigation trade-off while keeping the existing structure.",
    },
    {
      id: "fallback-2",
      category: "pacing",
      title: "Tighten horizontal storyline across titles",
      rationale: "Reading only slide titles sequentially should communicate the complete thesis without looking at body shapes.",
      applyPrompt:
        "Rewrite every slide title as a sharp declarative assertion following Minto Pyramid horizontal logic so titles read like an executive summary.",
    },
  ];
}

function parseGrillTurnJson(raw: string, userTurnsSoFar: number): GrillTurnResult {
  const cleaned = stripMarkdownFences(raw);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as {
        status?: string;
        question?: string;
        options?: unknown;
        stepLabel?: string;
        summary?: string;
        brief?: Record<string, unknown>;
      };
      if (parsed.status === "ready") {
        const brief: Record<string, string> = {};
        if (parsed.brief && typeof parsed.brief === "object") {
          for (const [k, v] of Object.entries(parsed.brief)) {
            if (typeof v === "string" && v.trim()) brief[k] = v.trim();
          }
        }
        return {
          status: "ready",
          summary:
            typeof parsed.summary === "string" && parsed.summary.trim()
              ? parsed.summary.trim()
              : "Brief locked — generating slides now.",
          brief,
        };
      }
      if (typeof parsed.question === "string" && parsed.question.trim()) {
        const options = Array.isArray(parsed.options)
          ? parsed.options
              .map((o) => (typeof o === "string" ? o.trim() : ""))
              .filter(Boolean)
              .slice(0, 4)
          : [];
        return {
          status: "ask",
          question: parsed.question.trim(),
          options,
          stepLabel:
            typeof parsed.stepLabel === "string" && parsed.stepLabel.trim()
              ? parsed.stepLabel.trim()
              : `Clarify · Turn ${userTurnsSoFar + 1}`,
        };
      }
    } catch {
      // Fall through to prose extraction
    }
  }

  const fallbackText = cleaned.trim().split(/\r?\n/).filter(Boolean)[0] ?? "";
  if (userTurnsSoFar >= 3) {
    return {
      status: "ready",
      summary: fallbackText || "Brief locked — generating slides now.",
      brief: {},
    };
  }
  return {
    status: "ask",
    question:
      fallbackText ||
      "What is the single key decision or takeaway this deck should drive?",
    options: [],
    stepLabel: `Clarify · Turn ${userTurnsSoFar + 1}`,
  };
}

export async function runGrillTurn(options: {
  engine: Exclude<ResolvedEngineId, "mcp">;
  prompt: string;
  history: GrillTurnMessage[];
  activeStyleId?: string;
  model?: string;
  effort?: ReasoningEffort;
  customCommand?: string;
  apiBaseUrl?: string;
  apiKey?: string;
  apiFormat?: ApiFormat;
  presentationContext?: EnrichedPresentationContext;
  ollamaModel?: string;
  lmStudioModel?: string;
  signal?: AbortSignal;
}): Promise<GrillTurnResult> {
  const userTurns = options.history.filter((m) => m.role === "user").length;
  const transcript =
    options.history.length > 0
      ? options.history
          .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.text}`)
          .join("\n")
      : "(No clarifying turns yet.)";

  const contextBlock = options.presentationContext
    ? `\nLive Deck Context:\n${summarizePresentationContext(options.presentationContext)}\n`
    : "";

  const grillPrompt = [
    "You are an expert presentation strategist clarifying the user's exact intent BEFORE generating slides.",
    "Aim to unlock extraordinary, timeless, deeply thoughtful presentations with zero ambiguity.",
    "Evaluate the request on a 0–100 clarity rubric across 5 dimensions (never force content tone based on visual style):",
    "1. Audience & Decision (who watches, what they must decide or feel)",
    "2. Depth & Granularity (high-level overview vs deep operational/technical breakdown)",
    "3. Perspective & Framing (neutral briefing, persuasive pitch, cautionary memo, lesson, story)",
    "4. Narrative Flow (sequence, contrast, climax, call to action)",
    "5. Evidence & Constraints (key facts, metrics, scope limits, things to avoid)",
    "",
    "Rules:",
    "- Ask ONE sharp, topic-specific question targeting the single biggest gap.",
    "- ALWAYS offer EXACTLY 4 concrete, distinct options tailored directly to the user's topic (mark your sensible default with '(Recommended)'). The UI automatically adds a 5th 'Custom answer…' option.",
    "- Never mention internal frameworks, rubrics, or 'Grill Me'. Keep language warm, plain, and concise.",
    "- Once clarity is ≥ 90/100 (or after 3–4 user answers), return status='ready' immediately with a concise structured brief.",
    `User answers collected so far: ${userTurns}`,
    "",
    `Original Request: ${options.prompt}`,
    contextBlock,
    "Conversation so far:",
    transcript,
    "",
    "Do NOT call any tools, read files, browse, or run commands. Respond with STRICT JSON ONLY (no markdown fences, no prose):",
    'Either: {"status":"ask","stepLabel":"Short focus area","question":"One crisp question?","options":["(Recommended) Option A","Option B","Option C","Option D"]}',
    'Or:     {"status":"ready","summary":"1-line summary of the captured direction","brief":{"audience":"...","goal":"...","depth":"...","framing":"...","narrative":"...","scope":"..."}}',
  ].join("\n");

  const modelOverride = options.model?.trim() || undefined;
  let rawOutput = "";
  const adapter = CLI_ADAPTERS.find((a) => a.id === options.engine);

  if (adapter) {
    const opencodeDefault =
      adapter.id === "opencode" && !modelOverride
        ? readJsonDefaultModel(path.join(os.homedir(), ".config", "opencode", "opencode.json"))
        : undefined;
    const args = applyEffortArgs(
      adapter,
      adapter.args,
      modelOverride,
      options.effort,
      opencodeDefault,
    );
    const extraEnv =
      adapter.id === "goose" && modelOverride
        ? { GOOSE_MODEL: modelOverride }
        : undefined;
    const { stdout } = await spawnWithStdin(
      adapter.command,
      args,
      grillPrompt,
      0,
      extraEnv,
      adapter.id === "opencode"
        ? { jsonLinesMode: "opencode", signal: options.signal }
        : { signal: options.signal },
    );
    rawOutput = stdout;
  } else if (options.engine === "ollama") {
    const model = modelOverride || options.ollamaModel || (await detectOllamaModel()) || "llama3.2";
    rawOutput = await runOllamaChat(model, grillPrompt, options.signal);
  } else if (options.engine === "lmstudio") {
    const model = modelOverride || options.lmStudioModel || (await detectLmStudioModel()) || "local-model";
    rawOutput = await runLmStudioChat(model, grillPrompt, options.signal);
  } else if (options.engine === "api") {
    rawOutput = await runOpenAiCompatibleStream({
      baseUrl: options.apiBaseUrl || "https://api.openai.com/v1",
      apiKey: options.apiKey || "",
      model: modelOverride || "gpt-4o-mini",
      apiFormat: options.apiFormat ?? "chat_completions",
      fullPrompt: grillPrompt,
      timeoutMs: 0,
      signal: options.signal,
    });
  } else if (options.engine === "acp") {
    const acpCmd = options.customCommand?.trim() || "gemini --acp";
    rawOutput = await runAcpAgent(acpCmd, grillPrompt, 0, { signal: options.signal });
  } else if (options.engine === "custom") {
    const customCmd = options.customCommand?.trim() || "";
    const { command, args } = splitCommandString(customCmd);
    if (!command) {
      throw new Error("Enter a custom CLI command.");
    }
    const { stdout } = await spawnWithStdin(command, args, grillPrompt, 0, undefined, {
      signal: options.signal,
    });
    rawOutput = stdout;
  }

  return parseGrillTurnJson(rawOutput, userTurns);
}
