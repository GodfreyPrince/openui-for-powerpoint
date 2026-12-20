import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PresentationSnapshot } from "../renderer/powerpointAdapter.ts";

export interface VisualShapeBox {
  name: string;
  hasText: boolean;
  isTable: boolean;
  textSnippet: string;
  left: number;
  top: number;
  width: number;
  height: number;
  boundHeight?: number;
}

export interface SlideVisualAudit {
  slideIndex: number; // 0-based
  pngPath: string;
  pngBase64?: string;
  width: number;
  height: number;
  issues: string[];
}

export interface VisualCheckResult {
  ok: boolean;
  source?: string;
  slideCount: number;
  totalIssues: number;
  slides: SlideVisualAudit[];
  summary: string;
  reason?: string;
}

const CHROME_IGNORE_RE =
  /(footer|folio-bg|vgrid|frame|corner|accent-bar|accent-block|monolith|grid|band|border|panel|rail-div|plate|side|bauhaus-|atelier-|bp-mark|brutal-(ember|bottom-ember|top|mark|dot|star|card|winbar)|acid-br|gum-(pink|top|b1|b2|bolt|card|winbar|dot)|spunk-left|decor-layer|title-emphasis|-rough|-sketch|-icon|-bg$|-shadow|card-medallion|card-winbar|card-wintitle|card-winbtn|card-idx|step-shadow|step-node|step-num|step-sketch|list-icon|anatomy-)/i;

export function auditSlideBoxes(
  slideIndex: number,
  slideW: number,
  slideH: number,
  boxes: VisualShapeBox[],
): string[] {
  const issues: string[] = [];
  const label = `Slide ${slideIndex + 1}`;
  const footerLimit = slideH - 34;

  const contentBoxes = boxes.filter((b) => {
    const cleanName = (b.name || "").replace(/^openui:/i, "");
    if (!cleanName) return true;
    return !CHROME_IGNORE_RE.test(cleanName);
  });

  for (const box of contentBoxes) {
    const cleanName = (box.name || "shape").replace(/^openui:/i, "");
    if (box.left < -2) {
      issues.push(`${label}: "${cleanName}" overflows left edge (left=${Math.round(box.left)}pt).`);
    }
    if (box.top < -2) {
      issues.push(`${label}: "${cleanName}" overflows top edge (top=${Math.round(box.top)}pt).`);
    }
    if (box.left + box.width > slideW + 2) {
      issues.push(
        `${label}: "${cleanName}" overflows right edge (${Math.round(box.left + box.width)}pt > ${Math.round(slideW)}pt).`,
      );
    }
    if (box.top + box.height > footerLimit) {
      issues.push(
        `${label}: "${cleanName}" enters footer zone (${Math.round(box.top + box.height)}pt > ${Math.round(footerLimit)}pt).`,
      );
    }
    if (
      box.hasText &&
      typeof box.boundHeight === "number" &&
      Number.isFinite(box.boundHeight) &&
      box.boundHeight > box.height + 3
    ) {
      const snippet = (box.textSnippet || "").replace(/\s+/g, " ").trim().slice(0, 36);
      issues.push(
        `${label}: Text overflows box "${cleanName}" by ${Math.round(box.boundHeight - box.height)}pt${snippet ? ` ("${snippet}")` : ""}.`,
      );
    }
  }

  // Pairwise overlap check on foreground text & table shapes
  const foreground = contentBoxes.filter((b) => b.hasText || b.isTable);
  for (let i = 0; i < foreground.length; i++) {
    const a = foreground[i];
    for (let j = i + 1; j < foreground.length; j++) {
      const b = foreground[j];
      const ox = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
      const oy = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
      if (ox > 4 && oy > 4) {
        const area = ox * oy;
        if (area > 80) {
          const aName = (a.name || "shape").replace(/^openui:/i, "");
          const bName = (b.name || "shape").replace(/^openui:/i, "");
          issues.push(
            `${label}: Overlap between "${aName}" and "${bName}" (${Math.round(area)} sq pt).`,
          );
        }
      }
    }
  }

  return issues;
}

export function auditPresentationSnapshot(
  snapshot: PresentationSnapshot,
  sourceLabel = "Office.js (Windows/Mac/Web)",
): VisualCheckResult {
  const slideW = snapshot.slideWidth && snapshot.slideWidth > 0 ? snapshot.slideWidth : 960;
  const slideH = snapshot.slideHeight && snapshot.slideHeight > 0 ? snapshot.slideHeight : 540;
  let totalIssues = 0;

  const slides: SlideVisualAudit[] = (snapshot.slides ?? []).map((sl) => {
    const boxes: VisualShapeBox[] = (sl.shapes ?? []).map((sh) => ({
      name: sh.name || sh.id,
      hasText: Boolean(sh.text && sh.text.trim()),
      isTable: sh.type === "Table" || Array.isArray(sh.tableValues),
      textSnippet: (sh.text ?? "").slice(0, 48),
      left: sh.left,
      top: sh.top,
      width: sh.width,
      height: sh.height,
    }));
    const issues = auditSlideBoxes(sl.index, slideW, slideH, boxes);
    totalIssues += issues.length;
    return {
      slideIndex: sl.index,
      pngPath: "",
      pngBase64: sl.imageBase64,
      width: slideW,
      height: slideH,
      issues,
    };
  });

  const withImages = slides.filter((s) => Boolean(s.pngBase64)).length;
  const summary =
    slides.length === 0
      ? "No slides found in the active presentation."
      : totalIssues === 0
        ? `Inspected ${slides.length} slide(s) via ${sourceLabel}${withImages > 0 ? ` (${withImages} live PNG${withImages === 1 ? "" : "s"})` : ""}: 0 overflow or overlap issues.`
        : `Inspected ${slides.length} slide(s) via ${sourceLabel}: found ${totalIssues} issue(s).`;

  return {
    ok: true,
    source: sourceLabel,
    slideCount: snapshot.slideCount ?? slides.length,
    totalIssues,
    slides,
    summary,
  };
}

export function inspectWindowsPowerPointVisuals(options?: {
  slideIndices?: number[];
  includeBase64?: boolean;
  maxSlides?: number;
}): Promise<VisualCheckResult> {
  if (process.platform !== "win32") {
    return Promise.resolve({
      ok: false,
      slideCount: 0,
      totalIssues: 0,
      slides: [],
      summary: "Visual COM capture requires Windows PowerPoint.",
      reason: "non-windows",
    });
  }

  const maxSlides = Math.max(1, Math.min(20, Math.round(options?.maxSlides ?? 10)));
  const includeBase64 = options?.includeBase64 !== false;
  const outDir = path.join(os.tmpdir(), "openui-ppt-qa");
  try {
    fs.mkdirSync(outDir, { recursive: true });
  } catch {
    // PowerShell will also ensure it exists
  }

  const requestedList =
    Array.isArray(options?.slideIndices) && options.slideIndices.length > 0
      ? options.slideIndices
          .map((n) => Math.max(0, Math.floor(Number(n))))
          .filter((n) => Number.isFinite(n))
          .slice(0, maxSlides)
      : [];

  const psOutDir = outDir.replace(/'/g, "''");
  const idxArrayLiteral = requestedList.length > 0 ? requestedList.join(",") : "";

  const psScript = [
    "$ErrorActionPreference = 'Stop'",
    `$outDir = '${psOutDir}'`,
    "New-Item -ItemType Directory -Force -Path $outDir | Out-Null",
    "$ppt = [System.Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application')",
    "if ($ppt.Presentations.Count -eq 0) {",
    "  @{ ok = $false; reason = 'no-presentation'; slides = @() } | ConvertTo-Json -Depth 6 -Compress",
    "  exit 0",
    "}",
    "$pres = $ppt.ActivePresentation",
    "$slideW = [double]$pres.PageSetup.SlideWidth",
    "$slideH = [double]$pres.PageSetup.SlideHeight",
    "$totalSlides = [int]$pres.Slides.Count",
    `$maxSlides = ${maxSlides}`,
    idxArrayLiteral
      ? `$targetIndices = @(${idxArrayLiteral})`
      : "$targetIndices = 0..([Math]::Min($totalSlides, $maxSlides) - 1)",
    "$results = @()",
    "foreach ($idx0 in $targetIndices) {",
    "  $idx1 = $idx0 + 1",
    "  if ($idx1 -lt 1 -or $idx1 -gt $totalSlides) { continue }",
    "  $sl = $pres.Slides.Item($idx1)",
    "  $pngPath = Join-Path $outDir ('slide-' + $idx1 + '.png')",
    "  $sl.Export($pngPath, 'PNG', 1280, 720)",
    "  $boxes = @()",
    "  foreach ($sh in $sl.Shapes) {",
    "    $hasTable = $false",
    "    $hasText = $false",
    "    $snippet = ''",
    "    $boundH = $null",
    "    try { $hasTable = [bool]($sh.HasTable -eq -1) } catch {}",
    "    try {",
    "      if ($sh.HasTextFrame -eq -1 -and $sh.TextFrame.HasText -eq -1) {",
    "        $hasText = $true",
    "        $rawT = [string]$sh.TextFrame.TextRange.Text",
    "        if ($rawT.Length -gt 48) { $snippet = $rawT.Substring(0, 48) } else { $snippet = $rawT }",
    "        try { $boundH = [double]$sh.TextFrame2.TextRange.BoundHeight } catch {}",
    "      }",
    "    } catch {}",
    "    $boxes += @{",
    "      name = [string]$sh.Name",
    "      hasText = $hasText",
    "      isTable = $hasTable",
    "      textSnippet = $snippet",
    "      left = [Math]::Round([double]$sh.Left, 1)",
    "      top = [Math]::Round([double]$sh.Top, 1)",
    "      width = [Math]::Round([double]$sh.Width, 1)",
    "      height = [Math]::Round([double]$sh.Height, 1)",
    "      boundHeight = $boundH",
    "    }",
    "  }",
    "  $results += @{",
    "    slideIndex = $idx0",
    "    pngPath = $pngPath",
    "    width = $slideW",
    "    height = $slideH",
    "    boxes = $boxes",
    "  }",
    "}",
    "@{ ok = $true; slideCount = $totalSlides; width = $slideW; height = $slideH; slides = $results } | ConvertTo-Json -Depth 8 -Compress",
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
      { timeout: 25_000, maxBuffer: 12 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({
            ok: false,
            slideCount: 0,
            totalIssues: 0,
            slides: [],
            summary: `PowerPoint Visual QA failed: ${(stderr || err.message).trim().slice(0, 260)}`,
            reason: err.message,
          });
          return;
        }
        try {
          const parsed = JSON.parse(stdout.trim()) as {
            ok?: boolean;
            reason?: string;
            slideCount?: number;
            width?: number;
            height?: number;
            slides?: Array<{
              slideIndex: number;
              pngPath: string;
              width: number;
              height: number;
              boxes?: VisualShapeBox[];
            }>;
          };
          if (!parsed.ok) {
            resolve({
              ok: false,
              slideCount: 0,
              totalIssues: 0,
              slides: [],
              summary:
                parsed.reason === "no-presentation"
                  ? "No active presentation open in PowerPoint."
                  : "PowerPoint Visual QA returned an error.",
              reason: parsed.reason,
            });
            return;
          }

          const rawSlides = Array.isArray(parsed.slides) ? parsed.slides : [];
          let totalIssues = 0;
          const slides: SlideVisualAudit[] = rawSlides.map((sl) => {
            const boxes = Array.isArray(sl.boxes) ? sl.boxes : [];
            const issues = auditSlideBoxes(
              sl.slideIndex,
              sl.width || parsed.width || 960,
              sl.height || parsed.height || 540,
              boxes,
            );
            totalIssues += issues.length;
            let pngBase64: string | undefined;
            if (includeBase64 && sl.pngPath && fs.existsSync(sl.pngPath)) {
              try {
                pngBase64 = fs.readFileSync(sl.pngPath).toString("base64");
              } catch {
                // ignore unreadable file
              }
            }
            return {
              slideIndex: sl.slideIndex,
              pngPath: sl.pngPath,
              pngBase64,
              width: sl.width || parsed.width || 960,
              height: sl.height || parsed.height || 540,
              issues,
            };
          });

          const summary =
            totalIssues === 0
              ? `Inspected ${slides.length} live PowerPoint slide(s): 0 overflow or overlap issues.`
              : `Inspected ${slides.length} live PowerPoint slide(s): found ${totalIssues} issue(s).`;

          resolve({
            ok: true,
            source: "Windows PowerPoint COM",
            slideCount: parsed.slideCount ?? slides.length,
            totalIssues,
            slides,
            summary,
          });
        } catch (parseErr) {
          resolve({
            ok: false,
            slideCount: 0,
            totalIssues: 0,
            slides: [],
            summary: `Could not parse PowerPoint QA output: ${(parseErr as Error).message}`,
            reason: "parse-error",
          });
        }
      },
    );
  });
}
