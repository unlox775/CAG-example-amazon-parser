"use strict";

const cheerio = require("cheerio");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const { normalizeAmazonHref, canonicalDpUrlFromAsin } = require("./amazon_urls");

function getParserHash() {
  const parserPath = path.join(__dirname, "parse_search_results.js");
  const code = fs.readFileSync(parserPath, "utf-8");
  return crypto.createHash("sha256").update(code).digest("hex").slice(0, 16);
}

function parseMoney(text) {
  const s = String(text || "").trim();
  if (!s) return null;
  const m = s.match(/\$[\s]*([0-9][0-9,]*)(\.[0-9]{2})?/);
  if (!m) return null;
  const normalized = `$${m[1].replace(/,/g, "")}${m[2] || ""}`;
  return normalized;
}

function parseRating(text) {
  const s = String(text || "").trim();
  const m = s.match(/([0-9]\.?[0-9]?)\s+out of\s+5\s+stars/i);
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function parseReviewCount(text) {
  const s = String(text || "").trim();
  if (!s) return null;
  const m = s.match(/([0-9][0-9,]*)/);
  if (!m) return null;
  const n = Number.parseInt(m[1].replace(/,/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

function detectSponsored($card) {
  const hint = $card.find("span.puis-label-popover, span.a-color-secondary").first().text().trim();
  if (hint && /sponsored/i.test(hint)) return true;
  const topText = $card.find("span").slice(0, 10).text();
  if (topText && /sponsored/i.test(topText)) return true;
  return false;
}

function detectPrime($card) {
  if ($card.find("i.a-icon-prime").length) return true;
  if ($card.find("span.s-prime").length) return true;
  if ($card.find('img[alt="Prime"]').length) return true;
  if ($card.find('span[aria-label="Prime"]').length) return true;
  return false;
}

function extractUnitPrice($card) {
  const text = $card.text();
  const m = text.match(/\(\s*\$[0-9][0-9,]*(\.[0-9]{1,2})?\s*\/\s*[^)]+\)/);
  if (!m) return null;
  return m[0].replace(/\s+/g, " ").trim();
}

/**
 * @param {string} html
 * @returns {{ results: Array<{asin:string,title:string,url:string,image_url?:string,price?:string,unit_price?:string,rating?:number,review_count?:number,prime?:boolean,sponsored?:boolean}>, parserHash: string, rawResultCount: number }}
 */
function parseSearchResults(html) {
  const $ = cheerio.load(html);
  const results = [];

  const $cards = $('div[data-component-type="s-search-result"][data-asin]').filter((_, el) => {
    const asin = $(el).attr("data-asin") || "";
    return asin.trim().length >= 8;
  });

  $cards.each((_, el) => {
    const $card = $(el);
    const asin = String($card.attr("data-asin") || "").trim();
    if (!asin) return;

    const $titleLink = $card.find("h2 a").first();
    let title = $titleLink.find("span").first().text().trim() || $titleLink.text().trim();
    let href = $titleLink.attr("href") || "";
    let url = normalizeAmazonHref(href);

    const imageUrl = $card.find("img.s-image").first().attr("src") || "";
    if (!title) {
      const alt = $card.find("img.s-image").first().attr("alt") || "";
      title = alt.trim();
    }
    if (!url) {
      // Reliable fallback when Amazon uses JS-bound links in the server HTML.
      url = canonicalDpUrlFromAsin(asin);
    }

    const priceText = $card.find("span.a-price span.a-offscreen").first().text().trim();
    const price = parseMoney(priceText) || (priceText || null);

    const unitPrice = extractUnitPrice($card);

    const ratingText = $card.find("span.a-icon-alt").first().text().trim();
    const rating = parseRating(ratingText);

    let reviewCount = null;
    const reviewText =
      $card.find('a[aria-label$="ratings"]').first().text().trim() ||
      $card.find("span.a-size-base.s-underline-text").first().text().trim() ||
      "";
    reviewCount = parseReviewCount(reviewText);

    const prime = detectPrime($card);
    const sponsored = $card.hasClass("AdHolder") || detectSponsored($card);

    results.push({
      asin,
      title,
      url,
      image_url: imageUrl || undefined,
      price: price || undefined,
      unit_price: unitPrice || undefined,
      rating: rating === null ? undefined : rating,
      review_count: reviewCount === null ? undefined : reviewCount,
      prime: prime || undefined,
      sponsored: sponsored || undefined,
    });
  });

  return {
    results,
    parserHash: getParserHash(),
    rawResultCount: $cards.length,
  };
}

module.exports = {
  parseSearchResults,
  getParserHash,
};

