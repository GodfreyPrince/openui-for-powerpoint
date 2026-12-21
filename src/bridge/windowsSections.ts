import { execFile } from "node:child_process";

export interface PowerPointSectionInput {
  name: string;
  startSlide1Based: number;
}

export interface SectionApplyResult {
  applied: boolean;
  count: number;
  reason?: string;
}

function sanitizeSectionName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\r\n\t`"$\\']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 56);
  return cleaned || fallback;
}

export function applyWindowsPowerPointSections(
  sections: PowerPointSectionInput[],
): Promise<SectionApplyResult> {
  if (process.platform !== "win32") {
    return Promise.resolve({ applied: false, count: 0, reason: "non-windows" });
  }

  const normalized = sections
    .map((s, idx) => ({
      name: sanitizeSectionName(s.name, `Version ${idx + 1}`),
      startSlide1Based: Math.max(1, Math.floor(s.startSlide1Based)),
    }))
    .sort((a, b) => a.startSlide1Based - b.startSlide1Based);

  const addLines = normalized
    .map(
      (s) =>
        `  if (${s.startSlide1Based} -le $pres.Slides.Count) { try { [void]$sp.AddBeforeSlide(${s.startSlide1Based}, '${s.name}'); $appliedCount++ } catch {} }`,
    )
    .join("\n");

  const psScript = [
    "$ErrorActionPreference = 'Stop'",
    "$appliedCount = 0",
    "$ppt = [System.Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application')",
    "if ($ppt.Presentations.Count -gt 0) {",
    "  $pres = $ppt.ActivePresentation",
    "  $sp = $pres.SectionProperties",
    "  for ($i = $sp.Count; $i -ge 1; $i--) { try { $sp.Delete($i, $false) } catch {} }",
    addLines,
    "}",
    "Write-Output ('SECTIONS_APPLIED=' + $appliedCount)",
  ].join("\n");

  const encoded = Buffer.from(psScript, "utf16le").toString("base64");

  const winPowerShell =
    process.platform === "win32"
      ? "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"
      : "powershell.exe";

  return new Promise((resolve) => {
    execFile(
      winPowerShell,
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
      { timeout: 10000 },
      (err, stdout) => {
        if (err) {
          resolve({
            applied: false,
            count: 0,
            reason: err.message,
          });
          return;
        }
        const match = String(stdout || "").match(/SECTIONS_APPLIED=(\d+)/);
        const appliedCount = match ? Number(match[1]) : normalized.length;
        resolve({
          applied: appliedCount > 0 || normalized.length === 0,
          count: appliedCount,
        });
      },
    );
  });
}
