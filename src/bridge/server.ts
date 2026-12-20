import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import type { PresentationSnapshot } from "../renderer/powerpointAdapter.ts";
import {
  detectLocalEngines,
  listModelsForEngine,
  listRemoteApiModels,
  runDeckCritique,
  runGrillTurn,
  runLocalCli,
  runMasterPlan,
  runSingleSlideTurn,
  testCustomCliCommand,
  type ApiFormat,
  type EngineDetectionResult,
  type EngineModelsResult,
  type GrillTurnMessage,
  type LocalEngineId,
  type PromptTargetScope,
  type ReasoningEffort,
  type ResolvedEngineId,
} from "./cliRunner.ts";
import {
  BridgeController,
  enrichPresentationSnapshot,
  type ClientStatus,
  type PromptWorkflowMode,
  type StylePatchPayload,
} from "./mcpHandler.ts";
import { inspectSlideBase64Pptx } from "./ooxmlInspector.ts";
import { evaluateDeckQuality } from "./qualityGate.ts";
import {
  assembleSlidesIntoDeck,
  isSurgicalEditIntent,
  namespaceSingleSlideOpenUi,
  type NamespacedSlide,
} from "./slideAssembler.ts";
import {
  applyWindowsPowerPointSections,
  type PowerPointSectionInput,
} from "./windowsSections.ts";
import { DESIGN_MCP_SERVERS, queryDesignMcpServer } from "./designMcp.ts";
import { parseDesignMd } from "../themes/designMdParser.ts";
import {
  COLOR_PALETTES,
  STYLE_ERAS,
  STYLE_PRESETS,
  registerCustomDesignPreset,
  resolveStyleConfig,
} from "../themes/designSystems.ts";
import { ELEMENT_VOCABULARY } from "../themes/styleSpec.ts";

const CONFIG_DIR = path.join(os.homedir(), ".openui-for-powerpoint");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

function loadSavedMcpPort(): number {
  if (process.env.OPENUI_PPT_MCP_PORT) {
    const envPort = Number(process.env.OPENUI_PPT_MCP_PORT);
    if (Number.isInteger(envPort) && envPort >= 1024 && envPort <= 65535) return envPort;
  }
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as { mcpPort?: number };
      if (typeof cfg.mcpPort === "number" && Number.isInteger(cfg.mcpPort) && cfg.mcpPort >= 1024 && cfg.mcpPort <= 65535) {
        return cfg.mcpPort;
      }
    }
  } catch {
    // ignore corrupt config
  }
  return 3444;
}

function saveMcpPort(port: number): void {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify({ mcpPort: port }, null, 2), "utf8");
  } catch {
    // ignore write failures
  }
}

const HTTPS_PORT = Number(process.env.OPENUI_PPT_HTTPS_PORT || 3443);
let activeMcpPort = loadSavedMcpPort();
let mcpServerRef: http.Server | null = null;

function resolveSkillFilePath(): string {
  const here = import.meta.dirname;
  const p1 = path.resolve(here, "skills", "openui-powerpoint", "SKILL.md");
  if (fs.existsSync(p1)) return p1;
  const p2 = path.resolve(here, "../skills/openui-powerpoint/SKILL.md");
  if (fs.existsSync(p2)) return p2;
  return p1;
}

function parseApiFormat(raw: unknown): ApiFormat {
  if (raw === "responses" || raw === "anthropic") return raw;
  return "chat_completions";
}

function rebindMcpServer(newPort: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const nextServer = http.createServer((req, res) => {
      void handleRequest(req, res, false);
    });
    const onErr = (err: Error) => {
      reject(err);
    };
    nextServer.once("error", onErr);
    nextServer.listen(newPort, "127.0.0.1", () => {
      nextServer.removeListener("error", onErr);
      const old = mcpServerRef;
      mcpServerRef = nextServer;
      activeMcpPort = newPort;
      saveMcpPort(newPort);
      if (old) {
        try {
          old.close();
        } catch {
          // ignore
        }
      }
      console.log(`MCP HTTP server rebound to http://127.0.0.1:${newPort}/mcp`);
      resolve();
    });
  });
}

function resolveDistDir(): string {
  const here = import.meta.dirname;
  const sibling = path.join(here, "dist");
  if (fs.existsSync(sibling)) return sibling;
  const parent = path.resolve(here, "../dist");
  if (fs.existsSync(parent)) return parent;
  return sibling;
}

const DIST_DIR = resolveDistDir();
const CERT_DIR = path.join(os.homedir(), ".office-addin-dev-certs");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id",
};

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    ...CORS_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function handleMcpHttp(
  bridge: BridgeController,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  if (req.method === "GET") {
    sendJson(res, 200, {
      name: "openui-for-powerpoint",
      transport: "streamable-http",
      endpoint: `http://127.0.0.1:${activeMcpPort}/mcp`,
      status: bridge.getStatusSnapshot(),
    });
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, CORS_HEADERS);
    res.end();
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
    return;
  }

  if (Array.isArray(body)) {
    const results = (
      await Promise.all(body.map((item) => bridge.handleMcpRequest(item)))
    ).filter((r) => r !== null);
    if (results.length === 0) {
      res.writeHead(202, CORS_HEADERS);
      res.end();
      return;
    }
    sendJson(res, 200, results);
    return;
  }

  const response = await bridge.handleMcpRequest(body);
  if (response === null) {
    res.writeHead(202, CORS_HEADERS);
    res.end();
    return;
  }
  sendJson(res, 200, response);
}

const bridge = new BridgeController();
let cachedEngines: EngineDetectionResult | null = null;
const modelCache = new Map<ResolvedEngineId, { at: number; data: EngineModelsResult }>();
let activeCliRun: {
  id: string;
  controller: AbortController;
  engine: string;
  startedAt: number;
} | null = null;

function loadSkillMarkdown(): string {
  const candidates = [
    path.join(import.meta.dirname, "skills", "openui-powerpoint", "SKILL.md"),
    path.resolve(import.meta.dirname, "..", "skills", "openui-powerpoint", "SKILL.md"),
    path.resolve(process.cwd(), "skills", "openui-powerpoint", "SKILL.md"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
    } catch {
      // Try next candidate
    }
  }
  return [
    "---",
    "name: openui-powerpoint",
    "description: Control OpenUI for PowerPoint over local MCP (http://127.0.0.1:3444/mcp) to read, edit, import DESIGN.md themes, and stream native slides with @plan checkpoints.",
    "---",
    "",
    "# OpenUI for PowerPoint",
    "MCP Endpoint: http://127.0.0.1:3444/mcp",
    "Call `get_openui_spec` and `list_assets` for full grammar and all 18 categorized styles.",
  ].join("\n");
}

function extractStreamingOpenUiPreview(raw: string): {
  openui: string;
  statementCount: number;
  targetMode?: "replace" | "append" | "selected";
  plan?: string[];
  completedSlides: number;
} | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:openui|openui-lang|json|text)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .trim();
  if (!cleaned || cleaned.startsWith("{")) return null;

  let plan: string[] | undefined;
  const planMatch = cleaned.match(/^@plan:\s*(\[[\s\S]*?\])\s*$/im);
  if (planMatch?.[1]) {
    try {
      const parsedPlan = JSON.parse(planMatch[1]);
      if (Array.isArray(parsedPlan)) {
        plan = parsedPlan.map((x) => String(x).trim()).filter(Boolean).slice(0, 14);
      }
    } catch {
      // Ignore partial @plan JSON while still streaming
    }
  }

  const directiveMatch = cleaned.match(/^@target:\s*(replace|append|selected)\b/im);
  const targetMode = directiveMatch
    ? (directiveMatch[1].toLowerCase() as "replace" | "append" | "selected")
    : undefined;

  const lines = cleaned
    .split(/\r?\n/)
    .filter((l) => !/^\s*@target:/i.test(l) && !/^\s*@plan:/i.test(l));
  const rootIdx = lines.findIndex((l) => /^\s*root\s*=/.test(l));
  const stmtIdx =
    rootIdx >= 0
      ? rootIdx
      : lines.findIndex((l) => /^\s*[a-zA-Z_][\w-]*\s*=\s*[A-Z]\w*\(/.test(l));
  if (stmtIdx < 0) return null;

  const openuiLines = lines.slice(stmtIdx).filter((l) => {
    const t = l.trim();
    if (!t || t.startsWith("```")) return false;
    return /^[a-zA-Z_][\w-]*\s*=/.test(t);
  });
  if (openuiLines.length === 0) return null;

  const completedSlides = openuiLines.filter((l) =>
    /^\s*s\d+\s*=\s*Stack\(/i.test(l),
  ).length;

  return {
    openui: openuiLines.join("\n"),
    statementCount: openuiLines.length,
    targetMode,
    plan,
    completedSlides,
  };
}

async function getEngines(refresh = false): Promise<EngineDetectionResult> {
  if (!cachedEngines || refresh) {
    cachedEngines = await detectLocalEngines();
  }
  return cachedEngines;
}

async function getCachedModels(
  engine: ResolvedEngineId,
  refresh = false,
): Promise<EngineModelsResult> {
  const existing = modelCache.get(engine);
  if (!refresh && existing && Date.now() - existing.at < 30_000) {
    return existing.data;
  }
  const data = await listModelsForEngine(engine);
  modelCache.set(engine, { at: Date.now(), data });
  return data;
}

void getEngines();

async function resolveTargetEngine(requested?: LocalEngineId): Promise<ResolvedEngineId> {
  const detection = await getEngines();
  if (!requested || requested === "auto") {
    return detection.defaultEngine;
  }
  if (requested === "api" || requested === "mcp" || requested === "acp" || requested === "custom") {
    return requested;
  }
  const match = detection.engines.find((e) => e.id === requested && e.available);
  return match ? match.id : detection.defaultEngine;
}

async function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  serveStatic: boolean,
): Promise<void> {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const urlObj = new URL(req.url || "/", "http://localhost");
  const urlPath = urlObj.pathname;

  if (urlPath === "/mcp") {
    await handleMcpHttp(bridge, req, res);
    return;
  }

  if (urlPath === "/api/status" && req.method === "GET") {
    const engines = await getEngines();
    sendJson(res, 200, {
      ...bridge.getStatusSnapshot(),
      defaultEngine: engines.defaultEngine,
      mcpPort: activeMcpPort,
      httpsPort: HTTPS_PORT,
      endpoint: `http://127.0.0.1:${activeMcpPort}/mcp`,
      skillPath: resolveSkillFilePath(),
    });
    return;
  }

  if (urlPath === "/api/config/port" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as { port?: number };
      const port = Number(body.port);
      if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === HTTPS_PORT) {
        sendJson(res, 400, {
          ok: false,
          error: `Choose a valid port between 1024 and 65535 (not ${HTTPS_PORT}).`,
        });
        return;
      }
      if (port === activeMcpPort) {
        sendJson(res, 200, {
          ok: true,
          mcpPort: activeMcpPort,
          endpoint: `http://127.0.0.1:${activeMcpPort}/mcp`,
          unchanged: true,
        });
        return;
      }
      try {
        await rebindMcpServer(port);
        sendJson(res, 200, {
          ok: true,
          mcpPort: activeMcpPort,
          endpoint: `http://127.0.0.1:${activeMcpPort}/mcp`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const friendly = /EADDRINUSE/i.test(msg)
          ? `Port ${port} is already in use by another app. Try ${port + 1} or leave it on ${activeMcpPort}.`
          : msg;
        sendJson(res, 409, { ok: false, error: friendly });
      }
    } catch {
      sendJson(res, 400, { ok: false, error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/test-cli" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as { command?: string };
      const cmd = typeof body.command === "string" ? body.command.trim() : "";
      const result = await testCustomCliCommand(cmd);
      sendJson(res, result.ok ? 200 : 400, result);
    } catch (err) {
      sendJson(res, 500, { ok: false, output: (err as Error).message });
    }
    return;
  }

  if (urlPath === "/api/engines" && req.method === "GET") {
    const refresh = urlObj.searchParams.get("refresh") === "1";
    const result = await getEngines(refresh);
    sendJson(res, 200, result);
    return;
  }

  if (urlPath === "/api/models" && req.method === "GET") {
    const requested = (urlObj.searchParams.get("engine") || "auto") as LocalEngineId;
    const refresh = urlObj.searchParams.get("refresh") === "1";
    const resolved = await resolveTargetEngine(requested);
    const result = await getCachedModels(resolved, refresh);
    sendJson(res, 200, result);
    return;
  }

  if (urlPath === "/api/skill" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      path: "skills/openui-powerpoint/SKILL.md",
      content: loadSkillMarkdown(),
    });
    return;
  }

  if (urlPath === "/api/catalog" && req.method === "GET") {
    const brandsPath = path.join(DIST_DIR, "catalog", "design-brands.json");
    let brands: Array<{ slug: string; name: string; category: string }> = [];
    try {
      if (fs.existsSync(brandsPath)) {
        brands = JSON.parse(fs.readFileSync(brandsPath, "utf8")) as typeof brands;
      }
    } catch {
      brands = [];
    }
    sendJson(res, 200, {
      ok: true,
      eras: Object.values(STYLE_ERAS),
      palettes: COLOR_PALETTES.map((p) => ({
        id: p.id,
        name: p.name,
        canvasLight: p.canvasLight,
        canvasDark: p.canvasDark,
        accent: p.accent,
        chartSeries: p.chartSeries,
      })),
      presets: STYLE_PRESETS.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        eraId: s.eraId,
        tagline: s.tagline,
      })),
      vocabulary: ELEMENT_VOCABULARY,
      brands,
    });
    return;
  }

  if (urlPath === "/api/catalog/design-md" && req.method === "GET") {
    const slug = (urlObj.searchParams.get("slug") || "").trim();
    const customBase = (urlObj.searchParams.get("baseUrl") || "").trim().replace(/\/+$/, "");
    if (!slug || !/^[a-z0-9._-]+$/i.test(slug)) {
      sendJson(res, 400, { ok: false, error: "Invalid brand slug." });
      return;
    }
    const targetUrl = customBase
      ? `${customBase}/design-md/${encodeURIComponent(slug)}`
      : `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md/${encodeURIComponent(slug)}/DESIGN.md`;
    try {
      const resp = await fetch(targetUrl, {
        headers: { "User-Agent": "openui-for-powerpoint/0.1" },
      });
      if (!resp.ok) {
        sendJson(res, resp.status, { ok: false, error: `Upstream HTTP ${resp.status} for ${slug}` });
        return;
      }
      const markdown = await resp.text();
      const imported = parseDesignMd(markdown, slug);
      registerCustomDesignPreset(imported.preset, imported.palette);
      bridge.broadcastEvent({
        type: "style",
        style: { presetId: imported.preset.id },
        designMd: markdown,
        toolName: "catalog_design_md",
        timestamp: Date.now(),
      });
      sendJson(res, 200, {
        ok: true,
        slug,
        sourceUrl: targetUrl,
        summary: imported.summary,
        preset: imported.preset,
        palette: imported.palette,
        markdown,
      });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (urlPath === "/api/design-mcps" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      servers: DESIGN_MCP_SERVERS,
      builtinIconCount: 22887,
      iconLibraries: ["chunk-filled", "lucide", "tabler", "ph", "simple-icons"],
      stickers: ["burst", "star", "daisy", "sparkle", "orbit"],
      nativeShapes: [
        "star4",
        "star5",
        "star8",
        "star12",
        "star16",
        "seal",
        "lightning",
        "diamond",
        "hexagon",
        "octagon",
        "plus",
        "foldedCorner",
        "gear",
      ],
    });
    return;
  }

  if (urlPath === "/api/design-mcps/query" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        serverId?: string;
        toolName?: string;
        args?: Record<string, unknown>;
        timeoutMs?: number;
      };
      if (body.serverId !== "neobrutalism" && body.serverId !== "boldkit") {
        sendJson(res, 400, {
          ok: false,
          error: "Specify serverId as 'neobrutalism' or 'boldkit'.",
        });
        return;
      }
      const result = await queryDesignMcpServer({
        serverId: body.serverId,
        toolName: typeof body.toolName === "string" ? body.toolName : undefined,
        args: body.args && typeof body.args === "object" ? body.args : undefined,
        timeoutMs: typeof body.timeoutMs === "number" ? body.timeoutMs : undefined,
      });
      sendJson(res, result.ok ? 200 : 502, result);
    } catch (err) {
      sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (urlPath === "/api/import-design-md" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as { markdown?: string; name?: string };
      const markdown = typeof body.markdown === "string" ? body.markdown.trim() : "";
      if (!markdown) {
        sendJson(res, 400, { error: "Missing non-empty 'markdown' string." });
        return;
      }
      const imported = parseDesignMd(markdown, body.name);
      registerCustomDesignPreset(imported.preset, imported.palette);
      bridge.broadcastEvent({
        type: "style",
        style: { presetId: imported.preset.id },
        designMd: markdown,
        toolName: "import_design_md",
        timestamp: Date.now(),
      });
      sendJson(res, 200, {
        ok: true,
        preset: imported.preset,
        palette: imported.palette,
        summary: imported.summary,
      });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/client-status" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as Partial<ClientStatus>;
      bridge.updateClientStatus(body);
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/inspect-slide-xml" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as { base64?: string };
      const summary = inspectSlideBase64Pptx(body.base64 ?? "");
      sendJson(res, 200, summary);
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/snapshot" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        requestId?: string;
        snapshot?: PresentationSnapshot;
      };
      if (!body.requestId || !body.snapshot) {
        sendJson(res, 400, { error: "Missing 'requestId' or 'snapshot'." });
        return;
      }
      const matched = bridge.submitSnapshot(body.requestId, body.snapshot);
      sendJson(res, 200, { ok: true, matched });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/cancel" && req.method === "POST") {
    if (activeCliRun) {
      const run = activeCliRun;
      activeCliRun = null;
      run.controller.abort();
      bridge.broadcastEvent({
        type: "cli_progress",
        promptId: run.id,
        elapsedMs: Date.now() - run.startedAt,
        phase: "cancelled",
        complete: true,
        toolName: run.engine,
        timestamp: Date.now(),
      });
      sendJson(res, 200, { ok: true, cancelled: true, id: run.id });
    } else {
      sendJson(res, 200, { ok: true, cancelled: false });
    }
    return;
  }

  if (urlPath === "/api/api-models" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        baseUrl?: string;
        apiKey?: string;
        apiFormat?: ApiFormat;
      };
      const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
      const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
      const apiFormat = parseApiFormat(body.apiFormat);
      if (!baseUrl) {
        sendJson(res, 400, { error: "Missing 'baseUrl'." });
        return;
      }
      const models = await listRemoteApiModels(baseUrl, apiKey, apiFormat);
      sendJson(res, 200, { ok: true, models });
    } catch (err) {
      sendJson(res, 500, { error: (err as Error).message || "Failed to list API models." });
    }
    return;
  }

  if (urlPath === "/api/auto-qa" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        snapshot?: PresentationSnapshot;
        currentSource?: string;
        engine?: LocalEngineId;
        activeStyleId?: string;
        model?: string;
        effort?: ReasoningEffort;
        customCommand?: string;
        apiBaseUrl?: string;
        apiKey?: string;
        apiFormat?: ApiFormat;
      };
      const check = await bridge.inspectVisuals({
        maxSlides: 12,
        includeImages: false,
        snapshot: body.snapshot,
      });
      if (!check.ok || check.totalIssues === 0) {
        sendJson(res, 200, {
          ok: true,
          fixed: false,
          issueCount: 0,
          summary: check.summary || "Layout check passed — zero overlap or overflow.",
        });
        return;
      }

      const issueLines: string[] = [];
      for (const s of check.slides) {
        for (const issue of s.issues) {
          issueLines.push(`Slide ${s.slideIndex + 1}: ${issue}`);
        }
      }
      const source = (body.currentSource || bridge.source || "").trim();
      const resolvedEngine = await resolveTargetEngine(body.engine);
      if (!source || resolvedEngine === "mcp") {
        sendJson(res, 200, {
          ok: true,
          fixed: false,
          issueCount: check.totalIssues,
          issues: issueLines,
          summary: `Detected ${check.totalIssues} layout issue(s).`,
        });
        return;
      }

      bridge.broadcastEvent({
        type: "cli_progress",
        phase: "generating",
        complete: false,
        message: `Phase 4/4 — Auto layout check found ${check.totalIssues} issue(s); tightening slides...`,
        toolName: resolvedEngine,
        timestamp: Date.now(),
      });

      const ollamaEngine = cachedEngines?.engines.find((e) => e.id === "ollama");
      const lmStudioEngine = cachedEngines?.engines.find((e) => e.id === "lmstudio");
      const repair = await runLocalCli({
        engine: resolvedEngine,
        prompt: "Tighten copy and simplify layouts ONLY on the flagged slides to eliminate all overlap, overflow, and out-of-bounds issues while preserving every key fact and visual style.",
        targetScope: "new_deck",
        activeStyleId: body.activeStyleId,
        model: body.model,
        effort: body.effort,
        customCommand: body.customCommand,
        apiBaseUrl: body.apiBaseUrl,
        apiKey: body.apiKey,
        apiFormat: parseApiFormat(body.apiFormat),
        ollamaModel: ollamaEngine?.command,
        lmStudioModel: lmStudioEngine?.command,
        currentSource: source,
        refinementFeedback: {
          issues: issueLines.slice(0, 12),
          previousOpenUi: source,
        },
      });
      if (repair.kind === "openui" && repair.openui.trim()) {
        bridge.setSource(repair.openui);
        bridge.broadcastEvent({
          type: "stream_live",
          openui: repair.openui,
          targetMode: "replace",
          complete: true,
          toolName: "auto_qa_repair",
          timestamp: Date.now(),
        });
        bridge.broadcastEvent({
          type: "cli_progress",
          phase: "done",
          complete: true,
          message: `Phase 4/4 — Auto layout check resolved ${check.totalIssues} issue(s).`,
          toolName: resolvedEngine,
          timestamp: Date.now(),
        });
        sendJson(res, 200, {
          ok: true,
          fixed: true,
          issueCount: check.totalIssues,
          issues: issueLines,
          summary: `Auto-fixed ${check.totalIssues} layout issue(s).`,
        });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        fixed: false,
        issueCount: check.totalIssues,
        issues: issueLines,
        summary: `Checked ${check.slideCount} slide(s).`,
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
    return;
  }

  if (urlPath === "/api/visual-check" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        slideIndices?: number[];
        maxSlides?: number;
        snapshot?: PresentationSnapshot;
      };
      const slideIndices = Array.isArray(body.slideIndices)
        ? body.slideIndices.map((n) => Number(n)).filter((n) => Number.isFinite(n))
        : undefined;
      const result = await bridge.inspectVisuals({
        slideIndices,
        maxSlides: typeof body.maxSlides === "number" ? body.maxSlides : 10,
        includeImages: true,
        snapshot: body.snapshot,
      });
      sendJson(res, 200, {
        ok: result.ok,
        slideCount: result.slideCount,
        totalIssues: result.totalIssues,
        summary: result.summary,
        reason: result.reason,
        slides: result.slides.map((s) => ({
          slideIndex: s.slideIndex,
          pngPath: s.pngPath,
          width: s.width,
          height: s.height,
          issues: s.issues,
          pngDataUrl: s.pngBase64 ? `data:image/png;base64,${s.pngBase64}` : undefined,
        })),
      });
    } catch (err) {
      sendJson(res, 500, { error: (err as Error).message || "Visual QA failed." });
    }
    return;
  }

  if (urlPath === "/api/grill-turn" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        prompt?: string;
        history?: GrillTurnMessage[];
        engine?: LocalEngineId;
        activeStyleId?: string;
        model?: string;
        effort?: ReasoningEffort;
        customCommand?: string;
        apiBaseUrl?: string;
        apiKey?: string;
        apiFormat?: ApiFormat;
        presentationContext?: PresentationSnapshot;
      };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        sendJson(res, 400, { error: "Missing non-empty 'prompt' string." });
        return;
      }

      const resolvedEngine = await resolveTargetEngine(body.engine);
      if (resolvedEngine === "mcp") {
        sendJson(res, 200, { ok: true, mode: "mcp" });
        return;
      }

      if (activeCliRun) {
        activeCliRun.controller.abort();
        activeCliRun = null;
      }
      const runId = `grill-${Date.now()}`;
      const controller = new AbortController();
      const startedAt = Date.now();
      activeCliRun = { id: runId, controller, engine: resolvedEngine, startedAt };

      const ollamaEngine = cachedEngines?.engines.find((e) => e.id === "ollama");
      const lmStudioEngine = cachedEngines?.engines.find((e) => e.id === "lmstudio");
      const enrichedCtx = body.presentationContext
        ? enrichPresentationSnapshot(body.presentationContext)
        : undefined;

      try {
        const result = await runGrillTurn({
          engine: resolvedEngine,
          prompt,
          history: Array.isArray(body.history) ? body.history : [],
          activeStyleId:
            typeof body.activeStyleId === "string" ? body.activeStyleId : undefined,
          model: typeof body.model === "string" ? body.model : undefined,
          effort: body.effort,
          customCommand:
            typeof body.customCommand === "string" ? body.customCommand : undefined,
          apiBaseUrl: typeof body.apiBaseUrl === "string" ? body.apiBaseUrl : undefined,
          apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
          apiFormat: parseApiFormat(body.apiFormat),
          presentationContext: enrichedCtx,
          ollamaModel: ollamaEngine?.command,
          lmStudioModel: lmStudioEngine?.command,
          signal: controller.signal,
        });
        sendJson(res, 200, { ok: true, executedBy: resolvedEngine, ...result });
      } catch (err) {
        if ((err as Error).name === "AbortError" || controller.signal.aborted) {
          sendJson(res, 200, { ok: false, cancelled: true });
        } else {
          sendJson(res, 500, { error: (err as Error).message });
        }
      } finally {
        if (activeCliRun?.id === runId) activeCliRun = null;
      }
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/recommend" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        prompt?: string;
        currentSource?: string;
        activeStyleId?: string;
        engine?: LocalEngineId;
        model?: string;
        effort?: ReasoningEffort;
        customCommand?: string;
        apiBaseUrl?: string;
        apiKey?: string;
        presentationContext?: PresentationSnapshot;
      };
      const source =
        typeof body.currentSource === "string" && body.currentSource.trim()
          ? body.currentSource.trim()
          : bridge.source.trim();
      if (!source) {
        sendJson(res, 400, { error: "No rendered deck source available to critique." });
        return;
      }

      const resolvedEngine = await resolveTargetEngine(body.engine);
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";

      if (resolvedEngine === "mcp") {
        const report = evaluateDeckQuality(source, { targetMode: "replace", prompt });
        const recommendations =
          report.issues.length > 0
            ? report.issues.slice(0, 4).map((issue, idx) => ({
                id: `static-${idx + 1}`,
                category: issue.toLowerCase().includes("title")
                  ? "logic"
                  : issue.toLowerCase().includes("table")
                    ? "data"
                    : "visual",
                title: `Fix ${issue.split("—")[0]?.trim() || `Slide ${idx + 1}`}`,
                rationale: issue,
                applyPrompt: `Resolve this exact issue while keeping facts intact: ${issue}`,
              }))
            : [
                {
                  id: "static-depth",
                  category: "depth",
                  title: "Add comparative benchmarks and trade-offs",
                  rationale: "No structural errors found. Adding baseline comparisons sharpens executive decision value.",
                  applyPrompt:
                    "Deepen the deck with concrete baseline comparisons, quantified costs, and explicit risk/mitigation trade-offs.",
                },
              ];
        sendJson(res, 200, {
          ok: true,
          executedBy: "static-analyzer",
          recommendations,
        });
        return;
      }

      const ollamaEngine = cachedEngines?.engines.find((e) => e.id === "ollama");
      const lmStudioEngine = cachedEngines?.engines.find((e) => e.id === "lmstudio");
      const enrichedCtx = body.presentationContext
        ? enrichPresentationSnapshot(body.presentationContext)
        : undefined;
      const controller = new AbortController();
      const recommendations = await runDeckCritique({
        engine: resolvedEngine,
        prompt,
        currentSource: source,
        activeStyleId:
          typeof body.activeStyleId === "string" ? body.activeStyleId : undefined,
        presentationContext: enrichedCtx,
        model: typeof body.model === "string" ? body.model : undefined,
        effort: body.effort,
        customCommand:
          typeof body.customCommand === "string" ? body.customCommand : undefined,
        apiBaseUrl: typeof body.apiBaseUrl === "string" ? body.apiBaseUrl : undefined,
        apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
        apiFormat: parseApiFormat((body as { apiFormat?: ApiFormat }).apiFormat),
        ollamaModel: ollamaEngine?.command,
        lmStudioModel: lmStudioEngine?.command,
        signal: controller.signal,
      });
      sendJson(res, 200, {
        ok: true,
        executedBy: resolvedEngine,
        recommendations,
      });
    } catch (err) {
      sendJson(res, 500, { error: (err as Error).message || "Critique failed." });
    }
    return;
  }

  if (urlPath === "/api/prompt" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        prompt?: string;
        slideCount?: number;
        requestedSlideCount?: number | "auto";
        styleNotes?: string;
        stylePatch?: StylePatchPayload;
        currentSource?: string;
        mode?: PromptWorkflowMode;
        versionCount?: number;
        styleIds?: string[];
        brief?: Record<string, string>;
        engine?: LocalEngineId;
        activeStyleId?: string;
        model?: string;
        effort?: ReasoningEffort;
        customCommand?: string;
        apiBaseUrl?: string;
        apiKey?: string;
        targetScope?: PromptTargetScope;
        presentationContext?: PresentationSnapshot;
      };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        sendJson(res, 400, { error: "Missing non-empty 'prompt' string." });
        return;
      }

      const mode: PromptWorkflowMode =
        body.mode === "grill" || body.mode === "explore" ? body.mode : "direct";
      const versionCount =
        typeof body.versionCount === "number" && Number.isFinite(body.versionCount)
          ? Math.max(1, Math.min(18, Math.round(body.versionCount)))
          : undefined;
      const styleIds = Array.isArray(body.styleIds)
        ? body.styleIds.map((s) => String(s)).filter(Boolean)
        : undefined;
      const brief =
        body.brief && typeof body.brief === "object" ? body.brief : undefined;
      const targetScope: PromptTargetScope =
        body.targetScope === "append" ||
        body.targetScope === "redesign_selected" ||
        body.targetScope === "edit_in_place" ||
        body.targetScope === "new_deck"
          ? body.targetScope
          : "auto";
      const customCommand =
        typeof body.customCommand === "string" ? body.customCommand.trim() : undefined;
      const apiBaseUrl =
        typeof body.apiBaseUrl === "string" && body.apiBaseUrl.trim()
          ? body.apiBaseUrl.trim()
          : undefined;
      const apiKey =
        typeof body.apiKey === "string" && body.apiKey.trim()
          ? body.apiKey.trim()
          : undefined;
      const apiFormat = parseApiFormat((body as { apiFormat?: ApiFormat }).apiFormat);
      const model =
        typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined;
      const activeStyleId =
        typeof body.activeStyleId === "string" && body.activeStyleId.trim()
          ? body.activeStyleId.trim()
          : undefined;
      const requestedSlideCount: number | "auto" | undefined =
        body.requestedSlideCount === "auto"
          ? "auto"
          : typeof body.requestedSlideCount === "number" &&
              Number.isFinite(body.requestedSlideCount)
            ? Math.max(1, Math.min(12, Math.round(body.requestedSlideCount)))
            : undefined;
      const styleNotes =
        typeof body.styleNotes === "string" && body.styleNotes.trim()
          ? body.styleNotes.trim()
          : undefined;
      const incomingPatch =
        body.stylePatch && typeof body.stylePatch === "object"
          ? body.stylePatch
          : undefined;
      const effectiveFirstStyleId =
        mode === "explore"
          ? (styleIds?.[0] ?? "burn-the-chat")
          : (activeStyleId ?? incomingPatch?.presetId);
      const activeStyleConfig =
        effectiveFirstStyleId || incomingPatch
          ? resolveStyleConfig({
              ...(incomingPatch ?? {}),
              presetId: effectiveFirstStyleId ?? incomingPatch?.presetId,
            })
          : undefined;
      const effort: ReasoningEffort =
        body.effort === "low" ||
        body.effort === "medium" ||
        body.effort === "high" ||
        body.effort === "max"
          ? body.effort
          : "default";

      const enrichedCtx = body.presentationContext
        ? enrichPresentationSnapshot(body.presentationContext)
        : undefined;

      const resolvedEngine = await resolveTargetEngine(body.engine);
      if (resolvedEngine === "mcp") {
        const submission = bridge.enqueuePrompt(prompt, {
          slideCount: typeof body.slideCount === "number" ? body.slideCount : undefined,
          currentSource:
            typeof body.currentSource === "string" ? body.currentSource : undefined,
          mode,
          targetScope,
          versionCount,
          styleIds,
          brief,
          presentationContext: enrichedCtx,
        });
        sendJson(res, 200, {
          ok: true,
          id: submission.id,
          executedBy: "mcp",
          queued: true,
        });
        return;
      }

      const runId = `cli-${Date.now()}`;
      const selectedSlideIdx =
        enrichedCtx?.selectedSlideIndices?.[0] ?? 0;
      const ollamaEngine = cachedEngines?.engines.find((e) => e.id === "ollama");
      const lmStudioEngine = cachedEngines?.engines.find((e) => e.id === "lmstudio");

      if (activeCliRun) {
        activeCliRun.controller.abort();
        activeCliRun = null;
      }

      const controller = new AbortController();
      const startedAt = Date.now();
      activeCliRun = { id: runId, controller, engine: resolvedEngine, startedAt };

      sendJson(res, 200, {
        ok: true,
        id: runId,
        executedBy: resolvedEngine,
        queued: false,
      });

      const engineLabel = model
        ? `${resolvedEngine} (${model}${effort !== "default" ? `#${effort}` : ""})`
        : effort !== "default"
          ? `${resolvedEngine} (${effort})`
          : resolvedEngine;
      let lastLiveEmitAt = 0;
      let lastThoughtEmitAt = 0;
      let lastLiveOpenUi = "";
      let statementCount = 0;
      let activePlan: string[] | undefined;
      let activeThesis: string | undefined;
      let activeSlideRoles: string[] | undefined;
      let latestThought: string | undefined;
      let completedSlides = 0;

      const emitProgress = (
        phase: "thinking" | "generating" | "rendering" | "done" | "cancelled" | "error",
        complete = false,
        message?: string,
      ) => {
        bridge.broadcastEvent({
          type: "cli_progress",
          promptId: runId,
          elapsedMs: Date.now() - startedAt,
          statementCount,
          plan: activePlan,
          thesis: activeThesis,
          thought: latestThought,
          slideRoles: activeSlideRoles,
          completedSlides,
          phase,
          complete,
          message,
          toolName: resolvedEngine,
          timestamp: Date.now(),
        });
      };

      const onThoughtChunk = (rawThought: string) => {
        if (controller.signal.aborted) return;
        const clean = rawThought.trim().slice(-520);
        if (!clean) return;
        latestThought = clean;
        const now = Date.now();
        if (now - lastThoughtEmitAt < 180) return;
        lastThoughtEmitAt = now;
        emitProgress(statementCount > 0 || completedSlides > 0 ? "generating" : "thinking");
      };

      const makeStreamHandler = () => (accumulatedClean: string) => {
        if (mode === "explore" || controller.signal.aborted) return;
        const now = Date.now();
        if (now - lastLiveEmitAt < 160) return;
        const preview = extractStreamingOpenUiPreview(accumulatedClean);
        if (!preview || (preview.openui === lastLiveOpenUi && !preview.plan)) return;
        lastLiveEmitAt = now;
        lastLiveOpenUi = preview.openui;
        statementCount = preview.statementCount;
        if (preview.plan) activePlan = preview.plan;
        completedSlides = preview.completedSlides;
        bridge.broadcastEvent({
          type: "stream_live",
          promptId: runId,
          openui: preview.openui,
          targetMode: preview.targetMode ?? "replace",
          statementCount: preview.statementCount,
          plan: activePlan,
          thesis: activeThesis,
          slideRoles: activeSlideRoles,
          completedSlides,
          elapsedMs: now - startedAt,
          complete: false,
          toolName: resolvedEngine,
          timestamp: now,
        });
      };

      const isExploreMulti =
        mode === "explore" && ((styleIds?.length ?? versionCount ?? 5) > 1);
      const useTwoPhase =
        !isSurgicalEditIntent(prompt, enrichedCtx?.slideCount ?? 0, targetScope) &&
        targetScope !== "append";

      emitProgress(
        "thinking",
        false,
        useTwoPhase
          ? "Phase 1/4 — Planning content, narrative flow, and key points..."
          : "Planning your update...",
      );
      const heartbeat = setInterval(() => {
        if (controller.signal.aborted || activeCliRun?.id !== runId) {
          clearInterval(heartbeat);
          return;
        }
        emitProgress(statementCount > 0 || completedSlides > 0 ? "generating" : "thinking");
      }, 1000);

      void (async () => {
        try {
          if (useTwoPhase) {
            const masterPlan = await runMasterPlan({
              engine: resolvedEngine,
              prompt,
              activeStyleId: effectiveFirstStyleId,
              requestedSlideCount,
              styleNotes,
              brief,
              presentationContext: enrichedCtx,
              model,
              effort,
              customCommand,
              apiBaseUrl,
              apiKey,
              apiFormat,
              ollamaModel: ollamaEngine?.command,
              lmStudioModel: lmStudioEngine?.command,
              onThoughtChunk,
              signal: controller.signal,
            });

            if (controller.signal.aborted) return;

            if (masterPlan && masterPlan.slides.length > 0) {
              activePlan = masterPlan.slides.map((s) => s.assertionTitle);
              activeThesis = masterPlan.governingThesis;
              activeSlideRoles = masterPlan.slides.map((s) => s.visualArchetype);
              completedSlides = 0;
              emitProgress(
                "generating",
                false,
                `Phase 2/4 — Layout plan locked (${masterPlan.slides.length} slides). Starting Phase 3/4: Slide 1...`,
              );

              const assembledSlides: NamespacedSlide[] = [];
              const previousTitles: string[] = [];

              for (let i = 0; i < masterPlan.slides.length; i++) {
                if (controller.signal.aborted) return;
                const spec = masterPlan.slides[i];
                emitProgress(
                  "generating",
                  false,
                  `Slide ${i + 1}/${masterPlan.slides.length}: ${spec.assertionTitle.slice(0, 48)}`,
                );

                const rawSlide = await runSingleSlideTurn({
                  engine: resolvedEngine,
                  prompt,
                  plan: masterPlan,
                  slideIndex: i,
                  previousTitles,
                  activeStyleId: effectiveFirstStyleId,
                  styleNotes,
                  brief,
                  model,
                  effort,
                  customCommand,
                  apiBaseUrl,
                  apiKey,
                  apiFormat,
                  ollamaModel: ollamaEngine?.command,
                  lmStudioModel: lmStudioEngine?.command,
                  onThoughtChunk,
                  signal: controller.signal,
                  onStdoutChunk: (acc) => {
                    if (controller.signal.aborted) return;
                    const now = Date.now();
                    if (now - lastLiveEmitAt < 220) return;
                    const partialNs = namespaceSingleSlideOpenUi(acc, i + 1);
                    if (!partialNs) return;
                    const liveDeck = assembleSlidesIntoDeck([...assembledSlides, partialNs]);
                    if (liveDeck === lastLiveOpenUi) return;
                    lastLiveEmitAt = now;
                    lastLiveOpenUi = liveDeck;
                    statementCount = liveDeck
                      .split(/\r?\n/)
                      .filter((l) => /^[a-zA-Z_][\w-]*\s*=/.test(l.trim())).length;
                    bridge.broadcastEvent({
                      type: "stream_live",
                      promptId: runId,
                      openui: liveDeck,
                      targetMode: "replace",
                      statementCount,
                      plan: activePlan,
                      thesis: activeThesis,
                      slideRoles: activeSlideRoles,
                      completedSlides,
                      elapsedMs: now - startedAt,
                      complete: false,
                      toolName: resolvedEngine,
                      timestamp: now,
                    });
                  },
                });

                if (controller.signal.aborted) return;

                let ns = namespaceSingleSlideOpenUi(rawSlide, i + 1);
                if (ns) {
                  let sq = evaluateDeckQuality(assembleSlidesIntoDeck([ns]), {
                    singleSlide: true,
                    prompt,
                    style: activeStyleConfig,
                  });
                  if (!sq.passed && !controller.signal.aborted) {
                    emitProgress(
                      "generating",
                      false,
                      `Refining Slide ${i + 1}/${masterPlan.slides.length}: ${sq.issues[0]?.slice(0, 44) ?? "tightening craft"}`,
                    );
                    try {
                      const repairedRaw = await runSingleSlideTurn({
                        engine: resolvedEngine,
                        prompt,
                        plan: masterPlan,
                        slideIndex: i,
                        previousTitles,
                        activeStyleId: effectiveFirstStyleId,
                        styleNotes,
                        brief,
                        refinementIssues: sq.issues,
                        previousSlideOpenUi: assembleSlidesIntoDeck([ns]),
                        model,
                        effort,
                        customCommand,
                        apiBaseUrl,
                        apiKey,
                        apiFormat,
                        ollamaModel: ollamaEngine?.command,
                        lmStudioModel: lmStudioEngine?.command,
                        onThoughtChunk,
                        signal: controller.signal,
                      });
                      const repairedNs = namespaceSingleSlideOpenUi(repairedRaw, i + 1);
                      if (repairedNs) {
                        const rq = evaluateDeckQuality(assembleSlidesIntoDeck([repairedNs]), {
                          singleSlide: true,
                          prompt,
                          style: activeStyleConfig,
                        });
                        if (rq.score >= sq.score) {
                          ns = repairedNs;
                          sq = rq;
                        }
                      }
                    } catch {
                      // Retain original slide draft if repair turn fails
                    }
                  }

                  assembledSlides.push(ns);
                  previousTitles.push(spec.assertionTitle);
                  completedSlides = i + 1;
                  const deckSoFar = assembleSlidesIntoDeck(assembledSlides);
                  statementCount = deckSoFar
                    .split(/\r?\n/)
                    .filter((l) => /^[a-zA-Z_][\w-]*\s*=/.test(l.trim())).length;
                  lastLiveOpenUi = deckSoFar;
                  bridge.broadcastEvent({
                    type: "stream_live",
                    promptId: runId,
                    openui: deckSoFar,
                    targetMode: "replace",
                    statementCount,
                    plan: activePlan,
                    thesis: activeThesis,
                    slideRoles: activeSlideRoles,
                    completedSlides,
                    elapsedMs: Date.now() - startedAt,
                    complete: false,
                    toolName: resolvedEngine,
                    timestamp: Date.now(),
                  });
                }
              }

              if (assembledSlides.length > 0 && !controller.signal.aborted) {
                const bestOpenUi = assembleSlidesIntoDeck(assembledSlides);
                const quality = evaluateDeckQuality(bestOpenUi, {
                  targetMode: "replace",
                  prompt,
                  style: activeStyleConfig,
                });
                clearInterval(heartbeat);
                if (activeCliRun?.id === runId) activeCliRun = null;

                if (isExploreMulti) {
                  emitProgress(
                    "rendering",
                    false,
                    "Version 1 live — appending remaining styles...",
                  );
                  const gallery = bridge.broadcastVersionsFromSource(
                    bestOpenUi,
                    {
                      versionCount: versionCount ?? 5,
                      styleIds,
                      firstVersionPreRendered: true,
                    },
                    resolvedEngine,
                  );
                  bridge.broadcastEvent({
                    type: "agent_reply",
                    message: `Version 1 streamed live slide-by-slide; building ${gallery.versions.length} styles total (quality ${quality.score}/100). Thesis: ${masterPlan.governingThesis}`,
                    toolName: resolvedEngine,
                    timestamp: Date.now(),
                  });
                  return;
                }

                bridge.setSource(bestOpenUi);
                const finalStatements = bestOpenUi
                  .split(/\r?\n/)
                  .filter((l) => /^[a-zA-Z_][\w-]*\s*=/.test(l.trim())).length;
                statementCount = finalStatements;
                bridge.broadcastEvent({
                  type: "stream_live",
                  promptId: runId,
                  openui: bestOpenUi,
                  targetMode: "replace",
                  statementCount: finalStatements,
                  plan: activePlan,
                  thesis: activeThesis,
                  slideRoles: activeSlideRoles,
                  completedSlides,
                  elapsedMs: Date.now() - startedAt,
                  complete: true,
                  toolName: resolvedEngine,
                  timestamp: Date.now(),
                });
                emitProgress("done", true);
                bridge.broadcastEvent({
                  type: "agent_reply",
                  message: `Streamed ${assembledSlides.length} slides via ${engineLabel} (quality ${quality.score}/100). Thesis: ${masterPlan.governingThesis}`,
                  toolName: resolvedEngine,
                  timestamp: Date.now(),
                });
                return;
              }
            }
          }

          let result = await runLocalCli({
            engine: resolvedEngine,
            prompt,
            targetScope,
            activeStyleId,
            model,
            effort,
            customCommand,
            apiBaseUrl,
            apiKey,
            apiFormat,
            brief,
            currentSource: body.currentSource ?? bridge.source,
            presentationContext: enrichedCtx,
            ollamaModel: ollamaEngine?.command,
            lmStudioModel: lmStudioEngine?.command,
            signal: controller.signal,
            onStdoutChunk: makeStreamHandler(),
            onThoughtChunk,
          });

          if (controller.signal.aborted) return;

          if (result.kind === "edits") {
            clearInterval(heartbeat);
            if (activeCliRun?.id === runId) activeCliRun = null;
            emitProgress("done", true);
            const targetSlide = result.slideIndex ?? selectedSlideIdx;
            bridge.broadcastEvent({
              type: "apply_edits",
              slideIndex: targetSlide,
              ops: result.ops,
              toolName: resolvedEngine,
              timestamp: Date.now(),
            });
            bridge.broadcastEvent({
              type: "agent_reply",
              message:
                result.summary ||
                `Applied ${result.ops.length} edit(s) on Slide ${targetSlide + 1} via ${engineLabel}.`,
              toolName: resolvedEngine,
              timestamp: Date.now(),
            });
            return;
          }

          // Autonomous quality-gate & up to 2 self-refinement passes
          let bestOpenUi = result.openui;
          let targetMode = result.targetMode;
          let quality = evaluateDeckQuality(bestOpenUi, {
            targetMode,
            prompt,
            style: activeStyleConfig,
          });
          let pass = 1;
          while (!quality.passed && pass < 3 && !controller.signal.aborted) {
            const firstIssue = quality.issues[0];
            emitProgress("generating", false, `Refining deck (pass ${pass + 1}/3): ${firstIssue}`);
            try {
              const refined = await runLocalCli({
                engine: resolvedEngine,
                prompt,
                targetScope,
                activeStyleId,
                model,
                effort,
                customCommand,
                apiBaseUrl,
                apiKey,
                apiFormat,
                brief,
                currentSource: body.currentSource ?? bridge.source,
                presentationContext: enrichedCtx,
                ollamaModel: ollamaEngine?.command,
                lmStudioModel: lmStudioEngine?.command,
                signal: controller.signal,
                refinementFeedback: {
                  issues: quality.issues,
                  previousOpenUi: bestOpenUi,
                },
                onStdoutChunk: makeStreamHandler(),
                onThoughtChunk,
              });
              if (controller.signal.aborted) return;
              if (refined.kind === "openui") {
                const refinedQuality = evaluateDeckQuality(refined.openui, {
                  targetMode: refined.targetMode,
                  prompt,
                  style: activeStyleConfig,
                });
                if (refinedQuality.score >= quality.score) {
                  bestOpenUi = refined.openui;
                  targetMode = refined.targetMode;
                  quality = refinedQuality;
                }
              }
            } catch {
              break;
            }
            pass += 1;
          }

          clearInterval(heartbeat);
          if (activeCliRun?.id === runId) activeCliRun = null;
          if (controller.signal.aborted) return;

          if (mode === "explore") {
            emitProgress("done", true);
            const gallery = bridge.broadcastVersionsFromSource(
              bestOpenUi,
              { versionCount: versionCount ?? 5, styleIds },
              resolvedEngine,
            );
            bridge.broadcastEvent({
              type: "agent_reply",
              message: `Generated ${gallery.versions.length} style versions via ${engineLabel} (quality ${quality.score}/100, ${pass} pass${pass > 1 ? "es" : ""}). Approve one or mix slides.`,
              toolName: resolvedEngine,
              timestamp: Date.now(),
            });
            return;
          }

          bridge.setSource(bestOpenUi);
          const finalStatements = bestOpenUi
            .split(/\r?\n/)
            .filter((l) => /^[a-zA-Z_][\w-]*\s*=/.test(l.trim())).length;
          statementCount = finalStatements;
          bridge.broadcastEvent({
            type: "stream_live",
            promptId: runId,
            openui: bestOpenUi,
            targetMode,
            statementCount: finalStatements,
            elapsedMs: Date.now() - startedAt,
            complete: true,
            toolName: resolvedEngine,
            timestamp: Date.now(),
          });
          emitProgress("done", true);
          const scoreNote = `quality ${quality.score}/100${pass > 1 ? `, ${pass} passes` : ""}`;
          bridge.broadcastEvent({
            type: "agent_reply",
            message:
              targetMode === "append"
                ? `Appended new slide(s) via ${engineLabel} (${scoreNote}).`
                : targetMode === "selected"
                  ? `Redesigned selected slide via ${engineLabel} (${scoreNote}).`
                  : `Rendered via ${engineLabel} (${scoreNote}).`,
            toolName: resolvedEngine,
            timestamp: Date.now(),
          });
        } catch (err) {
          clearInterval(heartbeat);
          if (activeCliRun?.id === runId) activeCliRun = null;
          if ((err as Error).name === "AbortError" || controller.signal.aborted) {
            return;
          }
          emitProgress("error", true);
          const errorPrefix = resolvedEngine === "api" ? "API error" : "CLI error";
          bridge.broadcastEvent({
            type: "agent_reply",
            message: `${errorPrefix} (${engineLabel}): ${(err as Error).message}`,
            toolName: resolvedEngine,
            timestamp: Date.now(),
          });
        }
      })();
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/question-answer" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        questionId?: string;
        answer?: string;
      };
      const questionId = typeof body.questionId === "string" ? body.questionId.trim() : "";
      const answer = typeof body.answer === "string" ? body.answer.trim() : "";
      if (!questionId || !answer) {
        sendJson(res, 400, { error: "Missing 'questionId' or 'answer'." });
        return;
      }
      const matched = bridge.submitQuestionAnswer(questionId, answer);
      sendJson(res, 200, { ok: true, matched });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if (urlPath === "/api/sections" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as {
        sections?: PowerPointSectionInput[];
      };
      const sections = Array.isArray(body.sections) ? body.sections : [];
      const result = await applyWindowsPowerPointSections(sections);
      sendJson(res, 200, { ok: true, ...result });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON" });
    }
    return;
  }

  if ((urlPath === "/api/events" || urlPath === "/events") && req.method === "GET") {
    res.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(
      `event: ready\ndata: ${JSON.stringify({
        connected: true,
        agentConnected: bridge.isAgentConnected,
      })}\n\n`,
    );

    const unsub = bridge.subscribe((ev) => {
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    });
    const ping = setInterval(() => {
      res.write(": ping\n\n");
    }, 20_000);

    req.on("close", () => {
      clearInterval(ping);
      unsub();
    });
    return;
  }

  if (!serveStatic) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const rel = urlPath === "/" ? "/taskpane.html" : urlPath;
  const safePath = path.normalize(rel).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(DIST_DIR, safePath);

  if (
    !filePath.startsWith(DIST_DIR) ||
    !fs.existsSync(filePath) ||
    fs.statSync(filePath).isDirectory()
  ) {
    res.writeHead(404, CORS_HEADERS);
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    ...CORS_HEADERS,
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(filePath).pipe(res);
}

// 1. Local plain-HTTP MCP endpoint (configurable port, default 3444)
mcpServerRef = http.createServer((req, res) => {
  void handleRequest(req, res, false);
});
mcpServerRef.listen(activeMcpPort, "127.0.0.1", () => {
  console.log(`MCP HTTP server listening on http://127.0.0.1:${activeMcpPort}/mcp`);
});

// 2. HTTPS Add-in static + SSE + MCP server on 127.0.0.1:3443
const keyPath = path.join(CERT_DIR, "localhost.key");
const crtPath = path.join(CERT_DIR, "localhost.crt");
if (fs.existsSync(keyPath) && fs.existsSync(crtPath)) {
  const httpsServer = https.createServer(
    { key: fs.readFileSync(keyPath), cert: fs.readFileSync(crtPath) },
    (req, res) => {
      void handleRequest(req, res, true);
    },
  );
  httpsServer.listen(HTTPS_PORT, "127.0.0.1", () => {
    console.log(
      `Office add-in HTTPS server listening on https://localhost:${HTTPS_PORT}/taskpane.html`,
    );
  });
} else {
  console.warn(
    `Office dev certs not found in ${CERT_DIR}; HTTPS add-in server skipped (MCP HTTP still running on :${activeMcpPort}).`,
  );
}
