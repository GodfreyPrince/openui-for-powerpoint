import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(import.meta.dirname, "../public/icons");
fs.mkdirSync(outDir, { recursive: true });

const sets = [
  { id: "lucide", pkg: "@iconify-json/lucide" },
  { id: "tabler", pkg: "@iconify-json/tabler" },
  { id: "ph", pkg: "@iconify-json/ph" },
  { id: "simple-icons", pkg: "@iconify-json/simple-icons" },
];

let total = 0;
for (const s of sets) {
  const pkgJsonPath = path.resolve(import.meta.dirname, `../node_modules/${s.pkg}/icons.json`);
  if (!fs.existsSync(pkgJsonPath)) {
    console.warn(`Skipping missing icon package: ${s.pkg}`);
    continue;
  }
  const raw = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  const compact = {};
  for (const [k, v] of Object.entries(raw.icons)) {
    compact[k] = v.body;
  }
  const out = JSON.stringify({
    prefix: s.id,
    width: raw.width || 24,
    height: raw.height || 24,
    icons: compact,
  });
  fs.writeFileSync(path.join(outDir, `${s.id}.json`), out);
  total += Object.keys(compact).length;
}
const chunkPath = path.join(outDir, "chunk-filled.json");
let extraInfo = "";
if (fs.existsSync(chunkPath)) {
  const chunkCount = Object.keys(JSON.parse(fs.readFileSync(chunkPath, "utf8")).icons || {}).length;
  total += chunkCount;
  extraInfo = ` (+${chunkCount} chunk-filled preserved)`;
}
console.log(`Built ${total} SVG icons across ${sets.length + (extraInfo ? 1 : 0)} libraries into public/icons/${extraInfo}`);
