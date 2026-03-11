"use strict";

const fs = require("fs/promises");

const { fetchPage } = require("./page_fetch_client");

async function fetchHtmlWithFallback({ url, outDir, basenamePrefix, proxyMode, timeoutMs, strategies }) {
  const tried = [];
  let lastErr = null;

  for (const strat of strategies) {
    const basename = `${basenamePrefix}_${strat.name}`;
    try {
      const { pageFetch } = await fetchPage({
        url,
        outDir,
        basename,
        mode: strat.mode,
        proxyMode: strat.proxyMode || proxyMode,
        timeoutMs: strat.timeoutMs || timeoutMs,
        waitMs: strat.waitMs || 0,
      });
      const html = await fs.readFile(pageFetch.htmlPath, "utf-8");
      tried.push({ name: strat.name, mode: strat.mode, proxyMode: strat.proxyMode || proxyMode, htmlPath: pageFetch.htmlPath });
      return { ok: true, html, pageFetch, tried };
    } catch (err) {
      lastErr = err;
      tried.push({ name: strat.name, error: String(err.message || err) });
    }
  }

  return { ok: false, error: String((lastErr && lastErr.message) || lastErr || "fetch failed"), tried };
}

module.exports = {
  fetchHtmlWithFallback,
};

