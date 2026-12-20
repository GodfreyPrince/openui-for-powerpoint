import { spawn } from "node:child_process";

export interface DesignMcpServerInfo {
  id: "neobrutalism" | "boldkit" | "getdesign";
  name: string;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  provides: string;
  repoUrl: string;
  claudeAddCommand: string;
  builtinEquivalents: string[];
}

export const DESIGN_MCP_SERVERS: DesignMcpServerInfo[] = [
  {
    id: "neobrutalism",
    name: "Neobrutalism.dev MCP",
    transport: "stdio",
    command: "npx",
    args: ["-y", "neobrutalism-mcp-server"],
    provides: "React/Tailwind brutalist primitives + 40 star/badge decoration components (s1–s40)",
    repoUrl: "https://github.com/dennisimoo/neobrutalism-mcp-server",
    claudeAddCommand: "claude mcp add neobrutalism -- npx -y neobrutalism-mcp-server",
    builtinEquivalents: [
      "Sharp 0px & rounded brutalist cards with hard offset ink shadows",
      "Star4/Star8/Star12/Star16/Seal native PowerPoint badges",
      "Neobrutalism.dev (Sky & Cobalt) preset + 22,246 SVG icons",
    ],
  },
  {
    id: "boldkit",
    name: "BoldKit MCP (@boldkit/mcp)",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@boldkit/mcp"],
    provides: "71+ neubrutalist React/Vue components, 14 charts & 65+ custom SVG shapes (@boldkit/shapes)",
    repoUrl: "https://github.com/ANIBIT14/boldkit",
    claudeAddCommand: "claude mcp add boldkit -- npx -y @boldkit/mcp",
    builtinEquivalents: [
      "BoldKit Dot-Matrix Indigo preset + dot-grid background layer",
      "3px-outlined SVG stickers: burst, star, daisy, sparkle, orbit",
      "Rough.js sketchy cards & rough-notation emphasis marks",
    ],
  },
  {
    id: "getdesign",
    name: "getdesign.md MCP",
    transport: "http",
    url: "https://getdesign.md/api/mcp",
    provides: "Brand DESIGN.md token specifications for real-world products & publications",
    repoUrl: "https://github.com/VoltAgent/awesome-design-md",
    claudeAddCommand: "claude mcp add --transport http getdesign https://getdesign.md/api/mcp",
    builtinEquivalents: [
      "134 indexed brands searchable in the Brand DESIGN.md drawer",
      "Automatic YAML DESIGN.md parser & WCAG AA contrast checking",
    ],
  },
];

/**
 * Optionally queries one of the external stdio design MCP servers (`neobrutalism` or `boldkit`)
 * via JSON-RPC over stdio (initialize -> tools/list or tools/call), with clean timeout & fallback.
 * Returns raw tool output without executing any returned code.
 */
export async function queryDesignMcpServer(opts: {
  serverId: "neobrutalism" | "boldkit";
  toolName?: string;
  args?: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{ ok: boolean; server: string; data?: unknown; error?: string }> {
  const info = DESIGN_MCP_SERVERS.find((s) => s.id === opts.serverId);
  if (!info || info.transport !== "stdio" || !info.command) {
    return { ok: false, server: opts.serverId, error: `Unknown stdio design MCP: ${opts.serverId}` };
  }

  const timeoutMs = Math.min(25000, Math.max(3000, opts.timeoutMs ?? 12000));
  const useShell = process.platform === "win32";

  return await new Promise((resolve) => {
    let settled = false;
    let buf = "";
    let stderrBuf = "";
    const child = spawn(info.command!, info.args ?? [], {
      shell: useShell,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    const finish = (result: { ok: boolean; server: string; data?: unknown; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {
        // Ignore
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        server: info.id,
        error: `${info.name} timed out after ${Math.round(timeoutMs / 1000)}s (npx download or offline environment). Built-in converted assets remain active.`,
      });
    }, timeoutMs);

    const send = (msg: Record<string, unknown>) => {
      try {
        child.stdin.write(`${JSON.stringify(msg)}\n`);
      } catch {
        // Handled by error/close
      }
    };

    child.on("error", (err) => {
      finish({ ok: false, server: info.id, error: err.message });
    });

    child.stderr.on("data", (chunk) => {
      stderrBuf += String(chunk);
    });

    child.stdout.on("data", (chunk) => {
      buf += String(chunk);
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("{")) continue;
        try {
          const msg = JSON.parse(line) as { id?: number; result?: unknown; error?: { message?: string } };
          if (msg.id === 1) {
            send({ jsonrpc: "2.0", method: "notifications/initialized" });
            if (opts.toolName) {
              send({
                jsonrpc: "2.0",
                id: 2,
                method: "tools/call",
                params: { name: opts.toolName, arguments: opts.args ?? {} },
              });
            } else {
              send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
            }
          } else if (msg.id === 2) {
            if (msg.error) {
              finish({ ok: false, server: info.id, error: msg.error.message || "MCP tool error" });
            } else {
              finish({ ok: true, server: info.id, data: msg.result });
            }
            return;
          }
        } catch {
          // Ignore non-JSON log lines printed by npx
        }
      }
    });

    child.on("close", (code) => {
      if (!settled) {
        finish({
          ok: false,
          server: info.id,
          error: stderrBuf.trim().slice(0, 240) || `${info.name} exited with code ${code ?? -1}.`,
        });
      }
    });

    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "openui-for-powerpoint", version: "0.1.0" },
      },
    });
  });
}
