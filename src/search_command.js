"use strict";

const path = require("path");

const { RUNS_DIR } = require("./paths");
const { ensureDir, makeRunId, safeSlug, writeJson } = require("./utils");
const { buildSearchUrl } = require("./amazon_urls");
const { parseSearchResults } = require("./parse_search_results");
const { validateSearchParsed, printSearchCag } = require("./validate_search_parse");
const { downloadImageViaPageFetch } = require("./download_image");
const { makeSessionId, saveSession, loadSession } = require("./sessions");
const { fetchHtmlWithFallback } = require("./fetch_with_fallback");
const { detectDefaultProxyMode, hasConfiguredProxy } = require("./page_fetch_client");

async function runSearch({ query, page = 1, limit = 10, sessionId = null, proxyMode, downloadImages = true, json = false, agent = false }) {
  const q = String(query || "").trim();
  if (!q) throw new Error("search requires a query string");

  const baseProxyMode = proxyMode || detectDefaultProxyMode();

  const session = sessionId ? await loadSession(sessionId) : {
    sessionId: makeSessionId(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    query: q,
    page: Number(page) || 1,
    history: [],
  };

  // If user passes an existing session, prefer the stored query unless an explicit query is provided.
  if (sessionId) {
    if (q && q !== session.query) {
      session.query = q;
      session.page = Number(page) || 1;
    }
  }

  const searchUrl = buildSearchUrl(session.query, session.page);
  const runId = makeRunId(`search_${safeSlug(session.query, 24)}_p${session.page}`);
  const runDir = path.join(RUNS_DIR, runId);
  const outDir = path.join(runDir, "search");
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
  let parsedPath = "";
  let pageFetch = null;
  let cachedHtmlPath = "";
  let tried = [];
  let effectiveProxyMode = baseProxyMode;
  let effectiveFetchMode = "curl";

  for (const strat of strategies) {
    const fetched = await fetchHtmlWithFallback({
      url: searchUrl,
      outDir,
      basenamePrefix: "search",
      proxyMode: strat.proxyMode || baseProxyMode,
      timeoutMs: 25000,
      strategies: [strat],
    });
    tried = tried.concat(fetched.tried || []);
    if (!fetched.ok) continue;
    pageFetch = fetched.pageFetch;
    cachedHtmlPath = pageFetch.htmlPath;
    parsed = parseSearchResults(fetched.html);
    parsedPath = path.join(outDir, `search.${strat.name}.parsed.json`);
    await writeJson(parsedPath, parsed);

    const validation = validateSearchParsed({ parsed, cachedHtmlPath });
    if (validation.ok) {
      effectiveProxyMode = strat.proxyMode || baseProxyMode;
      effectiveFetchMode = strat.mode || "curl";
      break;
    }
  }

  const finalValidation = validateSearchParsed({ parsed, cachedHtmlPath });
  if (!finalValidation.ok) {
    printSearchCag({ errors: finalValidation.errors, parsed, cachedHtmlPath, agent });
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

  const results = parsed.results.slice(0, Math.max(1, Number(limit) || 10));
  for (let i = 0; i < results.length; i += 1) {
    const r = results[i];
    if (!downloadImages) continue;
    if (!r.image_url) continue;
    try {
      const img = await downloadImageViaPageFetch({
        url: r.image_url,
        outDir: imagesDir,
        baseName: `thumb_${String(i + 1).padStart(2, "0")}_${r.asin}`,
        proxyMode: effectiveProxyMode,
      });
      if (img && img.path) {
        r.image_path = img.path;
      }
    } catch (_) {
      // Image fetch failures shouldn't block the whole search; leave path empty.
    }
  }

  const sessionUpdate = {
    at: new Date().toISOString(),
    page: session.page,
    runId,
    url: searchUrl,
    htmlPath: cachedHtmlPath,
    parsedPath,
    resultCount: parsed.results.length,
  };
  session.updatedAt = new Date().toISOString();
  session.history.push(sessionUpdate);
  await saveSession(session);

  const output = {
    ok: true,
    kind: "search",
    sessionId: session.sessionId,
    query: session.query,
    page: session.page,
    url: searchUrl,
    runId,
    runDir,
    htmlPath: pageFetch.htmlPath,
    parsedPath,
    results,
    parserHash: parsed.parserHash,
    fetch: {
      mode: effectiveFetchMode,
      proxyMode: effectiveProxyMode,
      usedProxy: pageFetch ? !!pageFetch.usedProxy : false,
    },
  };

  if (json) {
    console.log(JSON.stringify(output, null, 2));
  }

  return output;
}

async function runNext({ sessionId, limit = 10, proxyMode, downloadImages = true, json = false, agent = false }) {
  const session = await loadSession(sessionId);
  session.page = (Number(session.page) || 1) + 1;
  await saveSession(session);
  return runSearch({
    query: session.query,
    page: session.page,
    limit,
    sessionId: session.sessionId,
    proxyMode,
    downloadImages,
    json,
    agent,
  });
}

module.exports = {
  runSearch,
  runNext,
};
