"use strict";

const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs/promises");

const { ensureDir, writeJson } = require("./utils");

const VALID_PROXY_MODES = new Set(["direct", "proxy-fallback", "use-proxy", "browser-fallback"]);
const DEFAULT_USER_AGENT = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  "AppleWebKit/537.36 (KHTML, like Gecko)",
  "Chrome/124.0.0.0 Safari/537.36",
].join(" ");

function envValue(name) {
  return typeof process.env[name] === "string" ? process.env[name].trim() : "";
}

function configuredProxyUrl() {
  return (
    envValue("AMAZON_SEARCH_PROXY_URL")
    || envValue("HTTPS_PROXY")
    || envValue("https_proxy")
    || envValue("HTTP_PROXY")
    || envValue("http_proxy")
    || ""
  );
}

function hasConfiguredProxy() {
  return !!configuredProxyUrl();
}

function detectDefaultProxyMode() {
  const explicit = envValue("AMAZON_SEARCH_PROXY_MODE").toLowerCase();
  if (VALID_PROXY_MODES.has(explicit)) return explicit;
  return configuredProxyUrl() ? "proxy-fallback" : "direct";
}

function normalizeProxyMode(mode) {
  const m = String(mode || "").trim().toLowerCase();
  if (VALID_PROXY_MODES.has(m)) return m;
  return detectDefaultProxyMode();
}

function buildProxyAttempts(proxyMode, proxyUrl) {
  if (proxyMode === "direct") {
    return [{ name: "direct", useProxy: false, proxyUrl: "" }];
  }

  if (proxyMode === "use-proxy") {
    if (!proxyUrl) {
      throw new Error("proxyMode=use-proxy but no proxy URL is set. Set AMAZON_SEARCH_PROXY_URL or HTTPS_PROXY.");
    }
    return [{ name: "proxy", useProxy: true, proxyUrl }];
  }

  if (proxyMode === "proxy-fallback" || proxyMode === "browser-fallback") {
    if (!proxyUrl) return [{ name: "direct", useProxy: false, proxyUrl: "" }];
    return [
      { name: "direct", useProxy: false, proxyUrl: "" },
      { name: "proxy", useProxy: true, proxyUrl },
    ];
  }

  return [{ name: "direct", useProxy: false, proxyUrl: "" }];
}

function runCurlOnce({ url, outPath, timeoutMs, userAgent, proxyUrl }) {
  const timeoutSec = Math.max(5, Math.ceil((Number(timeoutMs) || 20000) / 1000));
  const ua = String(userAgent || envValue("AMAZON_SEARCH_USER_AGENT") || DEFAULT_USER_AGENT);
  const args = [
    "-L",
    "--compressed",
    "--silent",
    "--show-error",
    "--max-time",
    String(timeoutSec),
    "-A",
    ua,
    "-H",
    "accept-language: en-US,en;q=0.9",
  ];

  if (proxyUrl) {
    args.push("--proxy", proxyUrl);
  }

  args.push("-o", outPath, "-w", "%{http_code}", url);

  return new Promise((resolve) => {
    const proc = spawn("curl", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const settle = (payload) => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };

    proc.stdout.on("data", (c) => { stdout += c.toString(); });
    proc.stderr.on("data", (c) => { stderr += c.toString(); });
    proc.on("error", (err) => {
      settle({
        exitCode: null,
        stdout,
        stderr,
        statusCode: null,
        spawnError: String(err && err.message ? err.message : err),
      });
    });
    proc.on("close", (exitCode) => {
      const match = String(stdout || "").match(/(\d{3})\s*$/);
      const statusCode = match ? Number(match[1]) : null;
      settle({
        exitCode,
        stdout,
        stderr,
        statusCode,
        spawnError: "",
      });
    });
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPage(options) {
  const {
    url,
    outDir,
    basename,
    mode = "curl",
    timeoutMs = 20000,
    proxyMode = detectDefaultProxyMode(),
    waitMs = 0,
    userAgent = null,
  } = options || {};

  if (!url) throw new Error("page_fetch_client requires url");
  if (!outDir) throw new Error("page_fetch_client requires outDir");
  if (!basename) throw new Error("page_fetch_client requires basename");

  await ensureDir(outDir);
  const htmlPath = path.join(outDir, `${basename}.html`);
  const metaPath = path.join(outDir, `${basename}.page_fetch.json`);
  const requestedMode = String(mode || "curl");
  const resolvedProxyMode = normalizeProxyMode(proxyMode);
  const proxyUrl = configuredProxyUrl();
  const attempts = [];
  let success = null;

  for (const attempt of buildProxyAttempts(resolvedProxyMode, proxyUrl)) {
    if (waitMs && Number(waitMs) > 0) {
      await delay(Number(waitMs));
    }
    const result = await runCurlOnce({
      url,
      outPath: htmlPath,
      timeoutMs,
      userAgent,
      proxyUrl: attempt.proxyUrl,
    });

    let bytes = 0;
    try {
      const st = await fs.stat(htmlPath);
      bytes = st.size;
    } catch (_) {
      bytes = 0;
    }

    const attemptResult = {
      strategy: attempt.name,
      requestedMode,
      fetchEngine: "curl",
      usedProxy: attempt.useProxy,
      proxyConfigured: !!attempt.proxyUrl,
      exitCode: result.exitCode,
      statusCode: result.statusCode,
      bytes,
      stdout: String(result.stdout || "").slice(0, 4000),
      stderr: String(result.stderr || "").slice(0, 4000),
      spawnError: result.spawnError || "",
      ok: result.exitCode === 0 && bytes > 0,
    };
    attempts.push(attemptResult);

    if (attemptResult.ok) {
      success = attemptResult;
      break;
    }
  }

  await writeJson(metaPath, {
    status: success ? "ok" : "error",
    url,
    outDir,
    basename,
    requestedMode,
    fetchEngine: "curl",
    proxyMode: resolvedProxyMode,
    attempts,
    note: requestedMode === "playwright"
      ? "playwright mode requested; standalone build currently fetches via curl."
      : "",
  });

  if (!success) {
    const last = attempts.length ? attempts[attempts.length - 1] : null;
    if (last && last.spawnError) {
      throw new Error(`curl failed to start (${last.spawnError}) (saved ${metaPath})`);
    }
    throw new Error(`fetch failed after ${attempts.length} attempt(s) (saved ${metaPath})`);
  }

  // Sanity: ensure htmlPath exists.
  try {
    await fs.stat(htmlPath);
  } catch (_) {
    throw new Error(`fetch reported success but htmlPath missing: ${htmlPath}`);
  }

  return {
    pageFetch: {
      status: "ok",
      url,
      htmlPath,
      bytes: success.bytes,
      usedProxy: success.usedProxy,
      proxyMode: resolvedProxyMode,
      requestedMode,
      fetchEngine: "curl",
      statusCode: success.statusCode,
    },
    metaPath,
  };
}

module.exports = {
  fetchPage,
  detectDefaultProxyMode,
  hasConfiguredProxy,
};
