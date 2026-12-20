export type IconLibraryId = "chunk-filled" | "lucide" | "tabler" | "ph" | "simple-icons";

interface IconBundle {
  prefix: IconLibraryId;
  width: number;
  height: number;
  icons: Record<string, string>;
}

export interface IconMatch {
  library: IconLibraryId;
  name: string;
  width: number;
  height: number;
  body: string;
}

const cache = new Map<IconLibraryId, IconBundle>();

export const ICON_LIBRARIES: Array<{ id: IconLibraryId; label: string; countLabel: string }> = [
  { id: "chunk-filled", label: "CHUNK Filled", countLabel: "641" },
  { id: "lucide", label: "Lucide", countLabel: "2,293" },
  { id: "tabler", label: "Tabler", countLabel: "7,041" },
  { id: "ph", label: "Phosphor", countLabel: "9,161" },
  { id: "simple-icons", label: "Brands", countLabel: "3,751" },
];

export async function loadIconLibrary(id: IconLibraryId): Promise<IconBundle> {
  const cached = cache.get(id);
  if (cached) return cached;

  const res = await fetch(`./icons/${id}.json`);
  if (!res.ok) {
    throw new Error(`Unable to load icon catalog ${id}.json`);
  }
  const data = (await res.json()) as IconBundle;
  cache.set(id, data);
  return data;
}

export async function searchIcons(
  query: string,
  library: IconLibraryId | "all",
  limit = 48,
): Promise<IconMatch[]> {
  const q = query.trim().toLowerCase();
  const libs: IconLibraryId[] =
    library === "all" ? ["chunk-filled", "lucide", "tabler", "simple-icons"] : [library];

  const results: IconMatch[] = [];
  for (const libId of libs) {
    const bundle = await loadIconLibrary(libId);
    for (const [name, body] of Object.entries(bundle.icons)) {
      if (!q || name.toLowerCase().includes(q)) {
        results.push({
          library: libId,
          name,
          width: bundle.width || 24,
          height: bundle.height || 24,
          body,
        });
        if (results.length >= limit) return results;
      }
    }
  }
  return results;
}

export function renderIconSvg(icon: IconMatch, colorHex: string, sizePx = 48): string {
  const coloredBody = icon.body.replace(/currentColor/g, colorHex);
  const needsFill =
    icon.library === "simple-icons" ||
    icon.library === "chunk-filled" ||
    (!coloredBody.includes("stroke=") && !coloredBody.includes("fill="));
  const rootFill = needsFill ? colorHex : "none";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${icon.width} ${icon.height}" fill="${rootFill}">${coloredBody}</svg>`;
}
