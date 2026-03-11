"use strict";

const path = require("path");
const fs = require("fs/promises");

const { fetchPage } = require("./page_fetch_client");
const { ensureDir, safeSlug } = require("./utils");

function guessExtFromUrl(url) {
  const s = String(url || "");
  const m = s.match(/\.(jpe?g|png|webp|gif)(?:[\?#].*)?$/i);
  if (!m) return ".jpg";
  return `.${m[1].toLowerCase()}`.replace(".jpeg", ".jpg");
}

async function downloadImageViaPageFetch({ url, outDir, baseName, proxyMode }) {
  if (!url) return null;
  await ensureDir(outDir);

  const tmpBase = `${safeSlug(baseName || "img", 40)}_${Date.now()}`;
  const { pageFetch } = await fetchPage({
    url,
    outDir,
    basename: tmpBase,
    mode: "curl",
    proxyMode,
    timeoutMs: 20000,
  });

  const srcPath = pageFetch.htmlPath; // fetch client writes <basename>.html
  const ext = guessExtFromUrl(url);
  const finalPath = path.join(outDir, `${safeSlug(baseName || "img", 60)}${ext}`);
  await fs.rename(srcPath, finalPath);

  return {
    url,
    path: finalPath,
    bytes: pageFetch.bytes,
    usedProxy: pageFetch.usedProxy,
  };
}

module.exports = {
  downloadImageViaPageFetch,
};
