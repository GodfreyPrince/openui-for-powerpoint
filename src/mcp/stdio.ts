import readline from "node:readline";

const BRIDGE_URL = process.env.OPENUI_PPT_BRIDGE_URL || "http://127.0.0.1:3444/mcp";

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let parsedId: string | number | null = null;
  try {
    const parsed = JSON.parse(trimmed) as { id?: string | number | null };
    parsedId = parsed.id ?? null;
  } catch {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Invalid JSON" },
      })}\n`,
    );
    return;
  }

  try {
    const res = await fetch(BRIDGE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: trimmed,
    });
    if (res.status === 202) return;
    const text = await res.text();
    if (text.trim()) {
      process.stdout.write(`${text.trim()}\n`);
    }
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: parsedId,
        error: {
          code: -32000,
          message: `Cannot reach OpenUI PowerPoint bridge at ${BRIDGE_URL}: ${(err as Error).message}`,
        },
      })}\n`,
    );
  }
});
