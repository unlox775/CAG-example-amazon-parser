"use strict";

const path = require("path");

const { ROOT } = require("./paths");
const { compactNumber, truncateMiddle } = require("./utils");

function formatFlags(r) {
  const flags = [];
  if (r.prime) flags.push("P");
  if (r.sponsored) flags.push("S");
  return flags.length ? flags.join("") : "-";
}

function formatRating(r) {
  const stars = typeof r.rating === "number" ? r.rating.toFixed(1) : "";
  const reviews = typeof r.review_count === "number" ? compactNumber(r.review_count) : "";
  if (!stars && !reviews) return "--";
  if (stars && reviews) return `${stars}★ ${reviews}`;
  if (stars) return `${stars}★`;
  return `-- ${reviews}`;
}

function formatPrice(r) {
  const p = r.price ? String(r.price) : "--";
  const u = r.unit_price ? ` ${String(r.unit_price)}` : "";
  return `${p}${u}`;
}

function relativePathFromProjectRoot(absPath) {
  if (!absPath) return "";
  const rel = path.relative(ROOT, String(absPath));
  if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) return rel;
  return absPath;
}

function printSearchResults({ query, page, sessionId, results, runDir, limit }) {
  console.log("");
  console.log(`Amazon search: "${query}"  (page ${page})`);
  console.log(`Session: ${sessionId}`);
  console.log("");

  const shown = results.slice(0, limit);
  for (let i = 0; i < shown.length; i += 1) {
    const r = shown[i];
    const idx = String(i + 1).padStart(2, "0");
    const flags = formatFlags(r);
    const rating = formatRating(r);
    const price = formatPrice(r);
    const title = truncateMiddle(r.title || "", 90);
    const img = r.image_path ? relativePathFromProjectRoot(r.image_path) : "";
    const asin = r.asin ? `asin:${r.asin}` : "";
    const imgPart = img ? ` img:${img}` : "";
    console.log(`${idx} [${flags}] ${rating} | ${price} | ${asin} | ${title}${imgPart}`);
  }

  console.log("");
  console.log("Continue:");
  console.log(`- Next page:   ./bin/amazon_search.js next --session ${sessionId}`);
  console.log(`- Detail:      ./bin/amazon_search.js detail --session ${sessionId} --i <1-${shown.length}>`);
  console.log("");
  console.log(`Artifacts saved under: ${runDir}`);
  console.log("");
}

module.exports = {
  printSearchResults,
};
