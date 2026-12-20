# OpenUI for PowerPoint — Optional Remote Catalog Worker

This Cloudflare Worker serves the exact same catalog structure shipped locally inside `public/catalog/` (`manifest.json`, `vocabulary.json`, `design-brands.json`) and edge-caches any of the 134 `DESIGN.md` specs from `VoltAgent/awesome-design-md` at `/design-md/:slug`.

Clients work **100% offline** using the bundled local `/catalog/` by default. To point the add-in at your hosted Worker, paste its URL into **Step 2 → Drawer → Catalog Source URL** (e.g. `https://openui-ppt-catalog.<you>.workers.dev`).

## Deploy (when you're ready)
```bash
cd worker
npx wrangler deploy
```

> Attribution note: Individual `DESIGN.md` files from `VoltAgent/awesome-design-md` and `getdesign.md` keep their original `analyzedBy` / `source` / `license` headers.
