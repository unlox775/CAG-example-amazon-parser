"use strict";

const cheerio = require("cheerio");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function getParserHash() {
  const parserPath = path.join(__dirname, "parse_detail_page.js");
  const code = fs.readFileSync(parserPath, "utf-8");
  return crypto.createHash("sha256").update(code).digest("hex").slice(0, 16);
}

function cleanText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function parseMoney(text) {
  const s = cleanText(text);
  const m = s.match(/\$[\s]*([0-9][0-9,]*)(\.[0-9]{2})?/);
  if (!m) return null;
  return `$${m[1].replace(/,/g, "")}${m[2] || ""}`;
}

function parseRating(text) {
  const s = cleanText(text);
  const m = s.match(/([0-9]\.?[0-9]?)\s+out of\s+5\s+stars/i);
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function parseReviewCount(text) {
  const s = cleanText(text);
  const m = s.match(/([0-9][0-9,]*)/);
  if (!m) return null;
  const n = Number.parseInt(m[1].replace(/,/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

function tryParseJson(text) {
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

function extractImageUrls($) {
  const urls = new Set();

  const landing = $("#landingImage");
  if (landing.length) {
    const oldHiRes = landing.attr("data-old-hires");
    if (oldHiRes && /^https?:\/\//i.test(oldHiRes)) urls.add(oldHiRes);

    const dynamic = landing.attr("data-a-dynamic-image");
    const dynObj = dynamic ? tryParseJson(dynamic) : null;
    if (dynObj && typeof dynObj === "object") {
      for (const key of Object.keys(dynObj)) {
        if (/^https?:\/\//i.test(key)) urls.add(key);
      }
    }
  }

  // Some pages use img#imgBlkFront, or other hi-res hints.
  const anyOldHiRes = $("img[data-old-hires]").toArray();
  for (const el of anyOldHiRes) {
    const u = $(el).attr("data-old-hires");
    if (u && /^https?:\/\//i.test(u)) urls.add(u);
  }

  // Fallback: thumbnails inside image block.
  $("#altImages img").each((_, el) => {
    const u = $(el).attr("src") || "";
    if (u && /^https?:\/\//i.test(u)) {
      // Often thumbnail; still useful if we can't find hi-res.
      urls.add(u);
    }
  });

  // Script-based image JSON (best-effort): look for "hiRes":"https://..."
  const scripts = $("script").toArray().slice(0, 200);
  for (const el of scripts) {
    const t = $(el).html() || "";
    if (!t.includes("hiRes") && !t.includes("large") && !t.includes("colorImages")) continue;
    const matches = t.match(/https?:\/\/[^"'\\]+?\.(?:jpg|jpeg|png|webp)(?:\?[^"'\\]*)?/gi);
    if (matches) {
      for (const u of matches.slice(0, 40)) urls.add(u);
    }
  }

  return Array.from(urls);
}

function extractBullets($) {
  const bullets = [];
  $("#feature-bullets li span.a-list-item").each((_, el) => {
    const t = cleanText($(el).text());
    if (!t) return;
    if (t.length < 2) return;
    bullets.push(t);
  });
  return bullets;
}

function extractAvailability($) {
  let t = cleanText($("#availability").text()) || cleanText($("#availability_feature_div").text());
  // Amazon sometimes injects JSON-like blobs into availability containers; keep the human text.
  const brace = t.indexOf("{");
  if (brace > 0) {
    t = t.slice(0, brace).trim();
  }
  return t || "";
}

function extractPriceInfo($) {
  // Common: span.a-price span.a-offscreen in various containers.
  const candidates = [
    "#corePriceDisplay_desktop_feature_div span.a-price span.a-offscreen",
    "#corePrice_feature_div span.a-price span.a-offscreen",
    "span.a-price span.a-offscreen",
    "#priceblock_ourprice",
    "#priceblock_dealprice",
  ];
  let priceText = "";
  for (const sel of candidates) {
    const t = cleanText($(sel).first().text());
    if (t) { priceText = t; break; }
  }
  const price = parseMoney(priceText);

  // Unit price: often near "($0.10 / Count)" on some items; keep raw parenthetical if found.
  const bodyText = cleanText($("body").text());
  const m = bodyText.match(/\(\s*\$[0-9][0-9,]*(\.[0-9]{1,2})?\s*\/\s*[^)]+\)/);
  const unitPrice = m ? cleanText(m[0]) : "";

  let missingReason = "";
  const seePriceInCart = bodyText.match(/see price in cart/i);
  const unavailable = bodyText.match(/currently unavailable/i);
  const selectOptions = bodyText.match(/select.*(size|style|color)/i);
  if (!price) {
    if (seePriceInCart) missingReason = "see_price_in_cart";
    else if (unavailable) missingReason = "currently_unavailable";
    else if (selectOptions) missingReason = "select_variant_required";
  }

  return {
    price: price || "",
    unit_price: unitPrice || "",
    price_missing_reason: missingReason,
  };
}

function extractAsinFromPage($) {
  // Try detail bullets table.
  const candidates = [];
  $("#productDetails_detailBullets_sections1 tr").each((_, el) => {
    const label = cleanText($(el).find("th").text());
    const val = cleanText($(el).find("td").text());
    if (/asin/i.test(label) && val) candidates.push(val);
  });
  $("#detailBullets_feature_div li").each((_, el) => {
    const t = cleanText($(el).text());
    if (/ASIN/i.test(t)) {
      const m = t.match(/ASIN\s*[:\s]\s*([A-Z0-9]{10})/i);
      if (m) candidates.push(m[1].toUpperCase());
    }
  });
  for (const c of candidates) {
    const m = String(c).match(/[A-Z0-9]{10}/);
    if (m) return m[0].toUpperCase();
  }
  return "";
}

function extractVariants($) {
  const variants = [];
  const twister = $("#twister, #twister_feature_div, form#twister");
  if (!twister.length) return variants;

  twister.find(".twisterSlotDiv, .a-row").each((_, el) => {
    const label = cleanText($(el).find("label").first().text()) || cleanText($(el).find(".a-form-label").first().text());
    if (!label) return;
    const selected = cleanText($(el).find(".selection").first().text()) || cleanText($(el).find(".a-button-text").first().text());
    if (!selected) return;
    variants.push({ name: label.replace(/:$/, ""), selected });
  });

  return variants.slice(0, 10);
}

function extractDescription($) {
  const bullets = extractBullets($);
  if (bullets.length) return bullets.join("\n");
  const prodDesc = cleanText($("#productDescription").text());
  if (prodDesc) return prodDesc;
  return "";
}

function parseDetailPage(html, meta = {}) {
  const $ = cheerio.load(html);

  const title = cleanText($("#productTitle").text()) || cleanText($("title").text());
  const rating = parseRating(cleanText($("#acrPopover").attr("title"))) || parseRating(cleanText($(".a-icon-alt").first().text()));
  const reviewCount = parseReviewCount(cleanText($("#acrCustomerReviewText").text())) || parseReviewCount(cleanText($("#reviewsMedley .a-link-normal").first().text()));

  const availability = extractAvailability($);
  const priceInfo = extractPriceInfo($);
  const imageUrls = extractImageUrls($);
  const bullets = extractBullets($);
  const variants = extractVariants($);
  const description = extractDescription($);

  const asin = (meta.asin || "").trim() || extractAsinFromPage($);

  return {
    asin,
    url: meta.url || "",
    title,
    price: priceInfo.price || "",
    unit_price: priceInfo.unit_price || "",
    price_missing_reason: priceInfo.price_missing_reason || "",
    availability,
    rating: rating === null ? undefined : rating,
    review_count: reviewCount === null ? undefined : reviewCount,
    bullets,
    variants,
    description,
    image_urls: imageUrls,
    parserHash: getParserHash(),
  };
}

module.exports = {
  parseDetailPage,
  getParserHash,
};

