"use strict";

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

function nowUtcStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}_${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

function randomId(len = 6) {
  return crypto.randomBytes(Math.ceil(len / 2)).toString("hex").slice(0, len);
}

function makeRunId(prefix) {
  const safePrefix = String(prefix || "run").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `${safePrefix}_${nowUtcStamp()}_${randomId(8)}`;
}

function safeSlug(input, maxLen = 80) {
  let s = String(input || "").toLowerCase();
  s = s.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!s) s = "item";
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

async function writeJson(filePath, obj) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(obj, null, 2) + "\n", "utf-8");
}

async function readJson(filePath) {
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw);
}

function compactNumber(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "";
  if (n < 1000) return String(n);
  if (n < 1000000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`.replace(/\.0k$/, "k");
  return `${(n / 1000000).toFixed(n < 10000000 ? 1 : 0)}m`.replace(/\.0m$/, "m");
}

function truncateMiddle(text, maxLen) {
  const s = String(text || "");
  const n = Number(maxLen) || 120;
  if (s.length <= n) return s;
  const head = Math.max(10, Math.floor((n - 1) * 0.7));
  const tail = Math.max(10, n - 1 - head);
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

module.exports = {
  ensureDir,
  nowUtcStamp,
  randomId,
  makeRunId,
  safeSlug,
  writeJson,
  readJson,
  compactNumber,
  truncateMiddle,
};

