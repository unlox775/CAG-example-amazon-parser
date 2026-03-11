"use strict";

const path = require("path");

const { ROOT } = require("./paths");
const { compactNumber, truncateMiddle } = require("./utils");

function relativePathFromProjectRoot(absPath) {
  if (!absPath) return "";
  const rel = path.relative(ROOT, String(absPath));
  if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) return rel;
  return absPath;
}

function fmtRating(parsed) {
  const stars = typeof parsed.rating === "number" ? parsed.rating.toFixed(1) : "";
  const reviews = typeof parsed.review_count === "number" ? compactNumber(parsed.review_count) : "";
  if (!stars && !reviews) return "--";
  if (stars && reviews) return `${stars}★ ${reviews}`;
  if (stars) return `${stars}★`;
  return `-- ${reviews}`;
}

function printDetail({ parsed, runDir, imagePaths, imagesRequested }) {
  console.log("");
  console.log(`Amazon detail: asin:${parsed.asin || "(unknown)"}`);
  console.log("");
  console.log(truncateMiddle(parsed.title || "", 140));
  console.log("");
  console.log(`Price: ${parsed.price || "--"}${parsed.unit_price ? ` ${parsed.unit_price}` : ""}${parsed.price_missing_reason ? ` (missing_reason=${parsed.price_missing_reason})` : ""}`);
  if (parsed.availability) console.log(`Availability: ${truncateMiddle(parsed.availability, 160)}`);
  console.log(`Rating: ${fmtRating(parsed)}`);
  if (parsed.url) console.log(`URL: ${parsed.url}`);
  console.log("");

  if (parsed.variants && parsed.variants.length) {
    console.log("Variants (selected):");
    for (const v of parsed.variants.slice(0, 8)) {
      console.log(`- ${truncateMiddle(v.name, 40)}: ${truncateMiddle(v.selected, 60)}`);
    }
    console.log("");
  }

  if (parsed.bullets && parsed.bullets.length) {
    console.log("Key bullets:");
    for (const b of parsed.bullets.slice(0, 8)) {
      console.log(`- ${truncateMiddle(b, 180)}`);
    }
    console.log("");
  }

  console.log(`Images saved (${imagePaths.length}/${imagesRequested} requested):`);
  for (const p of imagePaths) {
    console.log(`- ${relativePathFromProjectRoot(p)}`);
  }
  console.log("");
  console.log("Continue:");
  console.log(`- More images: ./bin/amazon_search.js detail --asin ${parsed.asin} --images ${Math.max(5, imagesRequested + 2)}`);
  console.log("");
  console.log(`Artifacts saved under: ${runDir}`);
  console.log("");
}

module.exports = {
  printDetail,
};
