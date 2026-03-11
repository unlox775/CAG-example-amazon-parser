"use strict";

const path = require("path");

const { SESSIONS_DIR } = require("./paths");
const { ensureDir, writeJson, readJson, nowUtcStamp, randomId } = require("./utils");

function makeSessionId() {
  return `amz_${nowUtcStamp()}_${randomId(8)}`;
}

function sessionPath(sessionId) {
  return path.join(SESSIONS_DIR, `${sessionId}.json`);
}

async function saveSession(session) {
  if (!session || !session.sessionId) throw new Error("saveSession requires session.sessionId");
  await ensureDir(SESSIONS_DIR);
  const fp = sessionPath(session.sessionId);
  await writeJson(fp, session);
  return fp;
}

async function loadSession(sessionId) {
  const fp = sessionPath(sessionId);
  return readJson(fp);
}

module.exports = {
  makeSessionId,
  saveSession,
  loadSession,
  sessionPath,
};

