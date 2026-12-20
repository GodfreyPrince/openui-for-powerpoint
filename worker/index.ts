/**
 * Ready-to-deploy Cloudflare Worker hosting the OpenUI for PowerPoint
 * Style, Vocabulary, and 134-Brand DESIGN.md Catalog with edge caching + CORS.
 *
 * Clients default to local `/catalog/` (100% offline-capable) and can optionally
 * point at this Worker URL to pull fresh catalog updates without reinstalling.
 */

const GITHUB_RAW_BASE =
  "https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};

interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    // Proxy & edge-cache individual DESIGN.md specs from VoltAgent/awesome-design-md
    const designMatch = path.match(/^\/design-md\/([a-z0-9._-]+)$/i);
    if (designMatch && request.method === "GET") {
      const slug = designMatch[1];
      const upstream = `${GITHUB_RAW_BASE}/${encodeURIComponent(slug)}/DESIGN.md`;
      const resp = await fetch(upstream, {
        cf: { cacheTtl: 86400, cacheEverything: true },
      } as RequestInit);
      if (!resp.ok) {
        return new Response(
          JSON.stringify({ ok: false, error: `DESIGN.md not found for "${slug}"` }),
          { status: 404, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
        );
      }
      const markdown = await resp.text();
      return new Response(markdown, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "public, max-age=3600, s-maxage=86400",
        },
      });
    }

    // Serve static catalog JSON files from `public/catalog/` (via Workers Static Assets)
    if (env.ASSETS) {
      const assetPath = path === "/" ? "/manifest.json" : path;
      const assetUrl = new URL(assetPath, url.origin);
      const assetResp = await env.ASSETS.fetch(new Request(assetUrl.toString()));
      if (assetResp.ok) {
        const headers = new Headers(assetResp.headers);
        for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
        headers.set("Cache-Control", "public, max-age=1800, s-maxage=86400");
        return new Response(assetResp.body, { status: assetResp.status, headers });
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        service: "openui-ppt-catalog",
        routes: ["/manifest.json", "/vocabulary.json", "/design-brands.json", "/design-md/:slug"],
      }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
    );
  },
};
