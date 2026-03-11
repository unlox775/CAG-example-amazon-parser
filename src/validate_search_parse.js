"use strict";

function fraction(n, d) {
  if (!d) return 0;
  return n / d;
}

function percent(n, d) {
  return `${Math.round(fraction(n, d) * 100)}%`;
}

function hasHttpUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

function validateSearchParsed({ parsed, cachedHtmlPath }) {
  const errors = [];
  const results = parsed && Array.isArray(parsed.results) ? parsed.results : [];

  const count = results.length;
  if (count < 5) {
    errors.push(`Too few results parsed: ${count} (expected >= 5).`);
  }

  const withCore = results.filter((r) => r && r.asin && r.title && hasHttpUrl(r.url)).length;
  if (fraction(withCore, count) < 0.6) {
    errors.push(`Too few results with (asin,title,url): ${withCore}/${count} (${percent(withCore, count)}; expected >= 60%).`);
  }

  const withPrice = results.filter((r) => r && r.price).length;
  if (fraction(withPrice, count) < 0.3) {
    errors.push(`Too few results with price: ${withPrice}/${count} (${percent(withPrice, count)}; expected >= 30%).`);
  }

  const withRating = results.filter((r) => r && typeof r.rating === "number").length;
  const withReviews = results.filter((r) => r && typeof r.review_count === "number").length;
  if (withRating > 0 && withReviews === 0) {
    errors.push("Ratings were found but review counts were all missing/zero; review-count selector likely broke.");
  }

  if (errors.length === 0) {
    return { ok: true, errors: [] };
  }

  return { ok: false, errors, cachedHtmlPath: cachedHtmlPath || "" };
}

function printSearchCag({ errors, parsed, cachedHtmlPath }) {
  const sample = parsed && parsed.results && parsed.results.length ? parsed.results[0] : null;
  const parserHash = parsed && parsed.parserHash ? parsed.parserHash : "";

  console.error("❌ VALIDATION ERROR: CAG #1 - Amazon Search Parsing Quality Gate");
  console.error("");
  console.error("Purpose:");
  console.error("- Validate that Amazon search-results HTML is being parsed into correct structured results.");
  console.error("");
  console.error("Passing Criteria:");
  console.error("- Parsed results >= 5");
  console.error("- >=60% of results have asin + title + http(s) url");
  console.error("- >=30% of results have a price");
  console.error("");
  console.error("Failing Criteria:");
  for (const e of errors.slice(0, 5)) {
    console.error(`- ${e}`);
  }
  console.error("");
  console.error("Information Provided:");
  if (parserHash) console.error(`- Parser hash: ${parserHash}`);
  if (cachedHtmlPath) console.error(`- Cached HTML: ${cachedHtmlPath}`);
  if (sample) console.error(`- Sample parsed result: ${JSON.stringify(sample, null, 2)}`);
  console.error("");
  console.error("🔧 AI AGENT HELPER --> [ACTION REQUIRED]:");
  console.error("1) Open the cached HTML file and locate the result-card DOM structure.");
  console.error("2) Update `src/parse_search_results.js` to match it.");
  console.error("3) Re-run the same command.");
  console.error("");
  console.error("When Done:");
  console.error("- Re-run: ./bin/amazon_search.js search \"<query>\"");
}

module.exports = {
  validateSearchParsed,
  printSearchCag,
};
