"use strict";

function validateDetailParsed({ parsed, cachedHtmlPath }) {
  const errors = [];

  const title = parsed && typeof parsed.title === "string" ? parsed.title.trim() : "";
  if (!title || title.length < 8) {
    errors.push(`Missing or too-short title: "${title}"`);
  }

  const images = parsed && Array.isArray(parsed.image_urls) ? parsed.image_urls : [];
  if (images.length < 1) {
    errors.push("No image URLs extracted (expected >= 1).");
  }

  const price = parsed && typeof parsed.price === "string" ? parsed.price.trim() : "";
  const missingReason = parsed && typeof parsed.price_missing_reason === "string" ? parsed.price_missing_reason.trim() : "";
  if (!price && !missingReason) {
    errors.push("Price missing and no price-missing reason detected (variant selection or availability parsing may be broken).");
  }

  if (errors.length === 0) {
    return { ok: true, errors: [] };
  }
  return { ok: false, errors, cachedHtmlPath: cachedHtmlPath || "" };
}

function printDetailCag({ errors, parsed, cachedHtmlPath, agent = false }) {
  const parserHash = parsed && parsed.parserHash ? parsed.parserHash : "";

  console.error("❌ VALIDATION ERROR: CAG #2 - Amazon Detail Parsing Quality Gate");
  console.error("");
  console.error("Failing Criteria:");
  for (const e of errors.slice(0, 5)) {
    console.error(`- ${e}`);
  }
  console.error("");

  if (agent) {
    console.error("Purpose:");
    console.error("- Validate that Amazon product detail HTML is being parsed into high-signal fields + images.");
    console.error("");
    console.error("Passing Criteria:");
    console.error("- Non-trivial title");
    console.error("- >= 1 image URL extracted");
    console.error("- Price present OR price-missing reason detected");
    console.error("");
    console.error("Information Provided:");
    if (parserHash) console.error(`- Parser hash: ${parserHash}`);
    if (cachedHtmlPath) console.error(`- Cached HTML: ${cachedHtmlPath}`);
    if (parsed && parsed.title) console.error(`- Parsed title: ${parsed.title}`);
    if (parsed && (parsed.price || parsed.price_missing_reason)) {
      console.error(`- Parsed price: ${parsed.price || "(none)"}  missing_reason: ${parsed.price_missing_reason || "(none)"}`);
    }
    console.error("");
    console.error("🔧 AI AGENT: [ACTION REQUIRED]");
    console.error("1) Open the cached HTML file and locate title/price/image structures.");
    console.error("2) Update `src/parse_detail_page.js` to match the new markup.");
    console.error("3) Re-run: ./bin/amazon_search.js detail --asin <asin> --agent");
  } else {
    console.error("Parser output did not meet quality thresholds. Amazon may have changed their markup.");
    if (cachedHtmlPath) console.error(`Cached HTML: ${cachedHtmlPath}`);
    if (parsed && parsed.title) console.error(`Parsed title: ${parsed.title}`);
    console.error("");
    console.error("To auto-fix, rerun with --agent (or via `make agent-detail`) so an AI agent");
    console.error("can inspect the cached HTML, update the parser, and retry:");
    console.error("");
    console.error("  make agent-detail ASIN=<asin>");
    console.error("  # or: ./bin/amazon_search.js detail --asin <asin> --agent");
  }
}

module.exports = {
  validateDetailParsed,
  printDetailCag,
};
