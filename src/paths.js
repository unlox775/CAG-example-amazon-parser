"use strict";

const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TMP_DIR = path.join(ROOT, "tmp");
const RUNS_DIR = path.join(TMP_DIR, "runs");
const SESSIONS_DIR = path.join(TMP_DIR, "sessions");

module.exports = {
  ROOT,
  TMP_DIR,
  RUNS_DIR,
  SESSIONS_DIR,
};
