"use strict";

const path = require("path");

const { RUNS_DIR } = require("./paths");
const { ensureDir, makeRunId, safeSlug, writeJson, readJson } = require("./utils");
const { canonicalDpUrlFromAsin } = require("./amazon_urls");
const { fetchHtmlWithFallback } = require("./fetch_with_fallback");
const { parseDetailPage } = require("./parse_detail_page");
const { validateDetailParsed, printDetailCag } = require("./validate_detail_parse");
const { downloadImageViaPageFetch } = require("./download_image");
const { loadSession } = require("./sessions");
const { detectDefaultProxyMode, hasConfiguredProxy } = require("./page_fetch_client");

async function resolveAsinFromSessionIndex({ sessionId, index }) {
  const session = await loadSession(sessionId);
  const last = session.history && session.history.length ? session.history[session.history.length - 1] : null;
  if (!last || !last.parsedPath) {
    throw new Error("Session has no parsed results yet. Run search first.");
  }
  const parsed = await readJson(last.parsedPath);
  const results = parsed && Array.isArray(parsed.results) ? parsed.results : [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 1 || i > results.length) {
    throw new Error(`Index out of range. Got ${index}; expected 1-${results.length}`);
  }
  const r = results[i - 1];
  if (!r || !r.asin) throw new Error("Selected result is missing ASIN.");
  return { asin: r.asin, url: r.url || canonicalDpUrlFromAsin(r.asin) };
}

async function runDetail({ asin, url, sessionId, index, images = 3, proxyMode, downloadImages = true, json = false, agent = false }) {
  let resolvedAsin = String(asin || "").trim();
  let resolvedUrl = String(url || "").trim();
  const baseProxyMode = proxyMode || detectDefaultProxyMode();

  if (!resolvedAsin && sessionId && index) {
    const resolved = await resolveAsinFromSessionIndex({ sessionId, index });
    resolvedAsin = resolved.asin;
    resolvedUrl = resolved.url;
  }

  if (!resolvedUrl && resolvedAsin) {
    resolvedUrl = canonicalDpUrlFromAsin(resolvedAsin);
  }

  if (!resolvedUrl) {
    throw new Error("detail requires either --asin <asin> or --session <id> --i <n> (or --url).");
  }

  const runId = makeRunId(`detail_${safeSlug(resolvedAsin || "item", 24)}`);
  const runDir = path.join(RUNS_DIR, runId);
  const outDir = path.join(runDir, "detail");
  await ensureDir(outDir);

  const strategies = [];
  const canTryProxy = hasConfiguredProxy();
  strategies.push({ name: "curl", mode: "curl", proxyMode: baseProxyMode });
  if (canTryProxy && baseProxyMode !== "use-proxy") {
    strategies.push({ name: "curl_use_proxy", mode: "curl", proxyMode: "use-proxy" });
  }
  strategies.push({ name: "playwright", mode: "playwright", proxyMode: baseProxyMode, waitMs: 1200, timeoutMs: 45000 });
  if (canTryProxy && baseProxyMode !== "use-proxy") {
    strategies.push({ name: "playwright_use_proxy", mode: "playwright", proxyMode: "use-proxy", waitMs: 1200, timeoutMs: 45000 });
  }

  let parsed = null;
  let cachedHtmlPath = "";
  let pageFetch = null;
  let tried = [];
  let effectiveProxyMode = baseProxyMode;
  let effectiveFetchMode = "curl";

  for (const strat of strategies) {
    const fetched = await fetchHtmlWithFallback({
      url: resolvedUrl,
      outDir,
      basenamePrefix: "detail",
      proxyMode: strat.proxyMode || baseProxyMode,
      timeoutMs: 25000,
      strategies: [strat],
    });
    tried = tried.concat(fetched.tried || []);
    if (!fetched.ok) continue;
    pageFetch = fetched.pageFetch;
    cachedHtmlPath = pageFetch.htmlPath;
    parsed = parseDetailPage(fetched.html, { asin: resolvedAsin, url: resolvedUrl });
    const parsedPath = path.join(outDir, `detail.${strat.name}.parsed.json`);
    await writeJson(parsedPath, parsed);

    const validation = validateDetailParsed({ parsed, cachedHtmlPath });
    if (validation.ok) {
      effectiveProxyMode = strat.proxyMode || baseProxyMode;
      effectiveFetchMode = strat.mode || "curl";
      break;
    }
  }

  const finalValidation = validateDetailParsed({ parsed, cachedHtmlPath });
  if (!finalValidation.ok) {
    printDetailCag({ errors: finalValidation.errors, parsed, cachedHtmlPath, agent });
    if (tried.length) {
      console.error("");
      console.error("Tried fetch strategies:");
      for (const t of tried.slice(0, 6)) {
        if (t.htmlPath) console.error(`- ${t.name}: html=${t.htmlPath}`);
        else console.error(`- ${t.name}: error=${t.error}`);
      }
    }
    process.exit(1);
  }

  const imagesDir = path.join(outDir, "images");
  await ensureDir(imagesDir);
  const imagePaths = [];
  const requested = Math.max(0, Number(images) || 0);
  const urls = parsed.image_urls || [];
  const toFetch = urls.slice(0, Math.max(1, requested || 1));

  if (downloadImages && toFetch.length) {
    for (let i = 0; i < toFetch.length; i += 1) {
      try {
        const img = await downloadImageViaPageFetch({
          url: toFetch[i],
          outDir: imagesDir,
          baseName: `img_${String(i + 1).padStart(2, "0")}_${parsed.asin || "unknown"}`,
          proxyMode: effectiveProxyMode,
        });
        if (img && img.path) imagePaths.push(img.path);
      } catch (_) {}
    }
  }

  const output = {
    ok: true,
    kind: "detail",
    runId,
    runDir,
    htmlPath: cachedHtmlPath,
    parsed,
    imagesSaved: imagePaths,
    fetch: {
      mode: effectiveFetchMode,
      proxyMode: effectiveProxyMode,
      usedProxy: pageFetch ? !!pageFetch.usedProxy : false,
    },
  };

  if (json) {
    console.log(JSON.stringify(output, null, 2));
  }

  return { ...output, imagesRequested: requested || 1 };
}

module.exports = {
  runDetail,
};
