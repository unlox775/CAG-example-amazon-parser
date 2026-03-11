#!/usr/bin/env node
"use strict";

const { runSearch, runNext } = require("../src/search_command");
const { printSearchResults } = require("../src/print_search_results");
const { runDetail } = require("../src/detail_command");
const { printDetail } = require("../src/print_detail");

function printUsage() {
  console.log("Usage:");
  console.log("  ./bin/amazon_search.js search \"<query>\" [--limit 10] [--page 1] [--json] [--no-images]");
  console.log("  ./bin/amazon_search.js next --session <session_id> [--limit 10] [--json] [--no-images]");
  console.log("  ./bin/amazon_search.js detail --asin <asin> [--json] [--images 3]");
  console.log("  ./bin/amazon_search.js detail --session <session_id> --i <n> [--json] [--images 3]");
  console.log("");
  console.log("Flags:");
  console.log("  --agent             Agent mode: on parse failure, emit full CAG gate payload for");
  console.log("                      an AI agent to act on (fix parser, rerun). Without this flag,");
  console.log("                      failures print a human-friendly summary instead.");
  console.log("  Proxy (optional):   --direct | --proxy-fallback | --use-proxy | --browser-fallback");
}

function parseArgs(argv) {
  const out = {
    command: null,
    query: "",
    session: null,
    i: null,
    asin: null,
    page: 1,
    limit: 10,
    images: 3,
    json: false,
    downloadImages: true,
    proxyMode: null,
    agent: false,
    help: false,
  };

  const args = [...argv];
  out.command = args.shift() || null;

  if (out.command === "--help" || out.command === "-h") {
    out.help = true;
    out.command = null;
    return out;
  }

  const takeValue = (idx) => (idx + 1 < args.length ? args[idx + 1] : null);

  const positionals = [];
  for (let idx = 0; idx < args.length; idx += 1) {
    const a = args[idx];
    if (a === "--help" || a === "-h") { out.help = true; continue; }
    if (a === "--json") { out.json = true; continue; }
    if (a === "--no-images") { out.downloadImages = false; continue; }
    if (a === "--agent") { out.agent = true; continue; }
    if (a === "--direct") { out.proxyMode = "direct"; continue; }
    if (a === "--proxy-fallback") { out.proxyMode = "proxy-fallback"; continue; }
    if (a === "--use-proxy") { out.proxyMode = "use-proxy"; continue; }
    if (a === "--browser-fallback") { out.proxyMode = "browser-fallback"; continue; }

    if (a === "--session") { out.session = takeValue(idx); idx += 1; continue; }
    if (a.startsWith("--session=")) { out.session = a.slice("--session=".length); continue; }

    if (a === "--asin") { out.asin = takeValue(idx); idx += 1; continue; }
    if (a.startsWith("--asin=")) { out.asin = a.slice("--asin=".length); continue; }

    if (a === "--i") { out.i = takeValue(idx); idx += 1; continue; }
    if (a.startsWith("--i=")) { out.i = a.slice("--i=".length); continue; }

    if (a === "--page") { out.page = Number(takeValue(idx)); idx += 1; continue; }
    if (a.startsWith("--page=")) { out.page = Number(a.slice("--page=".length)); continue; }

    if (a === "--limit") { out.limit = Number(takeValue(idx)); idx += 1; continue; }
    if (a.startsWith("--limit=")) { out.limit = Number(a.slice("--limit=".length)); continue; }

    if (a === "--images") { out.images = Number(takeValue(idx)); idx += 1; continue; }
    if (a.startsWith("--images=")) { out.images = Number(a.slice("--images=".length)); continue; }

    if (a.startsWith("-")) continue;
    positionals.push(a);
  }

  if (out.command === "search") {
    out.query = positionals.join(" ").trim();
  }

  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.command || args.help) {
    printUsage();
    process.exit(args.help ? 0 : 1);
  }

  if (args.command === "search") {
    if (!args.query) {
      console.error("Error: search requires a query string.");
      printUsage();
      process.exit(1);
    }
    const res = await runSearch({
      query: args.query,
      page: args.page,
      limit: args.limit,
      proxyMode: args.proxyMode,
      downloadImages: args.downloadImages,
      json: args.json,
      agent: args.agent,
    });
    if (!args.json) {
      printSearchResults({
        query: res.query,
        page: res.page,
        sessionId: res.sessionId,
        results: res.results,
        runDir: res.runDir,
        limit: args.limit,
      });
    }
    return;
  }

  if (args.command === "next") {
    if (!args.session) {
      console.error("Error: next requires --session <session_id>.");
      process.exit(1);
    }
    const res = await runNext({
      sessionId: args.session,
      limit: args.limit,
      proxyMode: args.proxyMode,
      downloadImages: args.downloadImages,
      json: args.json,
      agent: args.agent,
    });
    if (!args.json) {
      printSearchResults({
        query: res.query,
        page: res.page,
        sessionId: res.sessionId,
        results: res.results,
        runDir: res.runDir,
        limit: args.limit,
      });
    }
    return;
  }

  if (args.command === "detail") {
    const images = Number.isFinite(args.images) && args.images > 0 ? args.images : 3;
    const idx = args.i ? Number(args.i) : null;
    const res = await runDetail({
      asin: args.asin,
      sessionId: args.session,
      index: idx,
      images,
      proxyMode: args.proxyMode,
      downloadImages: args.downloadImages,
      json: args.json,
      agent: args.agent,
    });
    if (!args.json) {
      printDetail({
        parsed: res.parsed,
        runDir: res.runDir,
        imagePaths: res.imagesSaved,
        imagesRequested: res.imagesRequested,
      });
    }
    return;
  }

  console.error(`Unknown command: ${args.command}`);
  printUsage();
  process.exit(1);
}

main().catch((err) => {
  console.error(`Error: ${err.message || String(err)}`);
  console.error("");
  console.error("If this is a parsing failure, inspect the cached HTML printed by the gate.");
  process.exit(1);
});
