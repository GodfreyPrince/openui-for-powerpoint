export type IconLibraryPrefix = "lucide" | "tabler" | "ph" | "simple-icons";

interface IconBundleData {
  prefix: IconLibraryPrefix;
  width: number;
  height: number;
  icons: Record<string, string>;
}

const bundleCache = new Map<IconLibraryPrefix, IconBundleData>();
let preloadPromise: Promise<void> | null = null;

/**
 * Minimal crisp Lucide-compatible fallback icon bodies used strictly when
 * running synchronously before `lucide.json` has loaded (e.g., Node unit tests).
 * At runtime in PowerPoint / browser, `preloadDefaultIcons()` loads all 2,293
 * real Lucide SVGs (plus Tabler 7,041, Phosphor 9,161, Simple Icons 3,751).
 */
const FALLBACK_LUCIDE: Record<string, string> = {
  "trending-up":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6"/>',
  "trending-down":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m22 17-8.5-8.5-5 5L2 7m14 10h6v-6"/>',
  "bar-chart-3":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3v18h18M18 17V9m-5 8V5M8 17v-3"/>',
  users:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87m-3-12a4 4 0 0 1 0 7.75"/></g>',
  "shield-check":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m9 12 2 2 4-4"/>',
  zap: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  rocket:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0m1 7v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></g>',
  globe:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/></g>',
  lock: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></g>',
  "alert-triangle":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4m0 4h.01"/>',
  calendar:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M8 2v4m8-4v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></g>',
  "check-circle-2":
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></g>',
  lightbulb:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5m0 4h6m-5 4h4"/>',
  sparkles:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  target:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></g>',
  wallet:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  palette:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2"/></g>',
  plug: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 22v-5m-3-9V2m6 6V2m3 6v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  "dollar-sign":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 2v20m5-17H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  percent:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></g>',
  package:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m7.5 4.27 9 5.15M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>',
  clock:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></g>',
  terminal:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m4 17 6-6-6-6m8 14h8"/>',
  layers:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83ZM2 12l9.17 4.18a2 2 0 0 0 1.66 0L22 12M2 17l9.17 4.18a2 2 0 0 0 1.66 0L22 17"/>',
  "arrow-right":
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14m-7-7 7 7-7 7"/>',
  "map-pin":
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></g>',
  flame:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  info:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/></g>',
  compass:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></g>',
  award:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></g>',
  truck:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2m10 0H9m10 0h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></g>',
};

const SEMANTIC_RULES: Array<[RegExp, string]> = [
  [/\b(revenue|sales|mrr|arr|income|topline|earnings|gmv)\b/i, "trending-up"],
  [/\b(margin|percent|yield|rate|efficiency|roi|ebitda|ratio)\b/i, "percent"],
  [/\b(retention|churn|customer|client|user|team|people|hiring|nps|community)\b/i, "users"],
  [/\b(reliability|trust|uptime|sla|safe|safety|verified|compliance|quality|zero dropped)\b/i, "shield-check"],
  [/\b(speed|fast|latency|realtime|real-time|velocity|performance|instant|power|energy)\b/i, "zap"],
  [/\b(growth|launch|expand|expansion|scale|rollout|momentum|acceleration|signal)\b/i, "rocket"],
  [/\b(delivery|shipping|freight|logistics|supply|fleet|on-time|fulfillment|warehouse)\b/i, "truck"],
  [/\b(region|global|world|market|country|geo|international|hub|locations?)\b/i, "globe"],
  [/\b(north|south|east|west|central|midwest|map|store|site|branch)\b/i, "map-pin"],
  [/\b(security|privacy|auth|encrypt|access|secret|key|guard|cyber)\b/i, "lock"],
  [/\b(risk|warn|warning|watch|alert|issue|blocker|caution|decline|drop)\b/i, "alert-triangle"],
  [/\b(plan|roadmap|schedule|quarter|q[1-4]|milestone|timeline|date|calendar|phase)\b/i, "calendar"],
  [/\b(done|ready|pass|passed|live|status|complete|approved|success|check|highlight)\b/i, "check-circle-2"],
  [/\b(chart|data|analytics|metric|kpi|order|volume|trend|breakdown|report|score)\b/i, "bar-chart-3"],
  [/\b(idea|insight|thesis|lesson|learn|why|strategy|vision|summary|executive)\b/i, "lightbulb"],
  [/\b(ai|agent|llm|model|smart|auto|magic|creative|openui|burn)\b/i, "sparkles"],
  [/\b(mcp|tool|tooling|plugin|connect|bridge|api|integration|webhook|extension)\b/i, "plug"],
  [/\b(cost|budget|price|pricing|spend|capital|fund|funding|invest|investment|dollar|\$)\b/i, "wallet"],
  [/\b(target|goal|objective|okr|focus|mission|aim)\b/i, "target"],
  [/\b(design|style|palette|color|brand|visual|theme|layout|craft|art|editorial)\b/i, "palette"],
  [/\b(code|cli|dev|terminal|script|build|system|infra|ops|stack|tech)\b/i, "terminal"],
  [/\b(layer|architecture|platform|module|component|preset|version)\b/i, "layers"],
  [/\b(time|hour|minute|duration|wait|sla|cycle)\b/i, "clock"],
  [/\b(win|winner|award|lead|leading|best|top|champion)\b/i, "award"],
  [/\b(product|inventory|catalog|package|sku|item)\b/i, "package"],
  [/\b(fire|hot|bold|brutal|flame|urgent)\b/i, "flame"],
  [/\b(next|cta|go|start|action|confirm|submit|approve)\b/i, "arrow-right"],
  [/\b(direction|compass|navigate|explore)\b/i, "compass"],
];

export function registerIconBundle(bundle: IconBundleData): void {
  bundleCache.set(bundle.prefix, bundle);
}

export function isIconBundleLoaded(prefix: IconLibraryPrefix): boolean {
  return bundleCache.has(prefix);
}

export async function ensureIconLibrary(prefix: IconLibraryPrefix): Promise<boolean> {
  if (bundleCache.has(prefix)) return true;
  if (typeof fetch !== "function") return false;
  try {
    const res = await fetch(`./icons/${prefix}.json`);
    if (!res.ok) return false;
    const data = (await res.json()) as IconBundleData;
    if (data && data.icons) {
      bundleCache.set(prefix, data);
      return true;
    }
  } catch {
    // Graceful fallback to built-in minimal Lucide paths
  }
  return false;
}

export function preloadDefaultIcons(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = ensureIconLibrary("lucide").then(() => undefined);
  return preloadPromise;
}

export function resolveSemanticIconName(
  text: string,
  kind: "metric" | "card" | "callout" | "button" | "step" = "card",
  trend?: "up" | "down" | "neutral",
  tone?: "info" | "success" | "warning",
): string {
  const hay = (text || "").trim();
  for (const [re, iconName] of SEMANTIC_RULES) {
    if (re.test(hay)) return iconName;
  }
  if (kind === "metric") {
    return trend === "down" ? "trending-down" : trend === "up" ? "trending-up" : "bar-chart-3";
  }
  if (kind === "callout") {
    return tone === "success" ? "check-circle-2" : tone === "warning" ? "alert-triangle" : "info";
  }
  if (kind === "button") return "arrow-right";
  if (kind === "step") return "check-circle-2";
  return "sparkles";
}

function parseIconRef(ref: string): { prefix: IconLibraryPrefix; name: string } {
  const trimmed = ref.trim().toLowerCase();
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 0) {
    const pfx = trimmed.slice(0, colonIdx);
    const name = trimmed.slice(colonIdx + 1).trim();
    if (pfx === "lucide" || pfx === "tabler" || pfx === "ph" || pfx === "simple-icons") {
      return { prefix: pfx, name };
    }
  }
  return { prefix: "lucide", name: trimmed.replace(/\s+/g, "-") };
}

/**
 * Resolves an explicit icon ref (e.g. `"rocket"`, `"tabler:flame"`, `"simple-icons:stripe"`)
 * or falls back to semantic matching, returning a crisp, PowerPoint-`XmlSvg`-safe inline SVG
 * with zero `currentColor` references.
 */
export function buildIconSvg(
  explicitRef: string | undefined,
  colorHex: string,
  sizePx = 24,
  opts?: {
    fallbackText?: string;
    kind?: "metric" | "card" | "callout" | "button" | "step";
    trend?: "up" | "down" | "neutral";
    tone?: "info" | "success" | "warning";
    strokeScale?: number;
  },
): string | null {
  const refStr = explicitRef?.trim()
    ? explicitRef.trim()
    : opts?.fallbackText !== undefined
      ? resolveSemanticIconName(opts.fallbackText, opts.kind, opts.trend, opts.tone)
      : "";
  if (!refStr) return null;

  const { prefix, name } = parseIconRef(refStr);
  let width = 24;
  let height = 24;
  let body: string | undefined;
  let isBrand = prefix === "simple-icons";

  const bundle = bundleCache.get(prefix);
  if (bundle && bundle.icons[name]) {
    width = bundle.width || 24;
    height = bundle.height || 24;
    body = bundle.icons[name];
  } else if (prefix !== "lucide") {
    // Fallback to semantic Lucide icon if requested secondary library isn't loaded yet
    const lucide = bundleCache.get("lucide");
    const fallbackName = opts?.fallbackText
      ? resolveSemanticIconName(opts.fallbackText, opts.kind, opts.trend, opts.tone)
      : name;
    if (lucide?.icons[fallbackName]) {
      width = lucide.width || 24;
      height = lucide.height || 24;
      body = lucide.icons[fallbackName];
      isBrand = false;
    } else if (FALLBACK_LUCIDE[fallbackName]) {
      body = FALLBACK_LUCIDE[fallbackName];
      isBrand = false;
    }
  }

  if (!body && FALLBACK_LUCIDE[name]) {
    body = FALLBACK_LUCIDE[name];
    isBrand = false;
  }

  if (!body && opts?.fallbackText) {
    const sem = resolveSemanticIconName(opts.fallbackText, opts.kind, opts.trend, opts.tone);
    const lucide = bundleCache.get("lucide");
    if (lucide?.icons[sem]) {
      width = lucide.width || 24;
      height = lucide.height || 24;
      body = lucide.icons[sem];
    } else if (FALLBACK_LUCIDE[sem]) {
      body = FALLBACK_LUCIDE[sem];
    }
    isBrand = false;
  }

  if (!body) return null;

  let colored = body.replace(/currentColor/g, colorHex);
  if (opts?.strokeScale && opts.strokeScale !== 1 && !isBrand) {
    colored = colored.replace(/stroke-width="([0-9.]+)"/g, (_m, w) => {
      const scaled = Math.max(1.2, Math.min(3.5, Number(w) * opts.strokeScale!));
      return `stroke-width="${scaled.toFixed(2)}"`;
    });
  }
  const needsFill = isBrand || (!colored.includes("stroke=") && !colored.includes("fill="));
  const rootFill = needsFill ? colorHex : "none";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${width} ${height}" fill="${rootFill}">${colored}</svg>`;
}
