"use strict";

const { URL } = require("url");

const AMAZON_HOST = "www.amazon.com";
const AMAZON_ORIGIN = `https://${AMAZON_HOST}`;

function buildSearchUrl(query, page = 1) {
  const q = String(query || "").trim();
  const p = Number(page) || 1;
  const url = new URL("/s", AMAZON_ORIGIN);
  url.searchParams.set("k", q);
  if (p > 1) url.searchParams.set("page", String(p));
  if (p > 1) url.searchParams.set("ref", `sr_pg_${p}`);
  return url.toString();
}

function normalizeAmazonHref(href) {
  if (!href) return "";
  const raw = String(href).trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return `${AMAZON_ORIGIN}${raw}`;
  return `${AMAZON_ORIGIN}/${raw.replace(/^\/+/, "")}`;
}

function canonicalDpUrlFromAsin(asin) {
  const a = String(asin || "").trim();
  if (!a) return "";
  return `${AMAZON_ORIGIN}/dp/${a}`;
}

module.exports = {
  AMAZON_ORIGIN,
  AMAZON_HOST,
  buildSearchUrl,
  normalizeAmazonHref,
  canonicalDpUrlFromAsin,
};

