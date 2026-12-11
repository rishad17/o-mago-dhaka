import { put } from "@vercel/blob";

const ID = /^[0-9a-f-]{36}$/i;

function clip(v, n) {
  return typeof v === "string" ? v.slice(0, n) : "";
}

function header(req, name) {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v || "";
}

function decode(v) {
  try { return decodeURIComponent(v); } catch { return v; }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).end(); }
  }
  if (!body || !ID.test(body.sid || "") || !ID.test(body.vid || "")) {
    return res.status(400).end();
  }

  const now = Date.now();
  const start = Number(body.start);
  const startOk = Number.isFinite(start) && start > now - 2 * 86400e3 && start <= now + 60e3;
  const seconds = Math.max(0, Math.min(Number(body.seconds) || 0, 86400));

  const record = {
    sid: body.sid,
    vid: body.vid,
    start: startOk ? start : now,
    last: now,
    seconds,
    ip: header(req, "x-real-ip") || header(req, "x-forwarded-for").split(",")[0].trim(),
    country: header(req, "x-vercel-ip-country"),
    city: decode(header(req, "x-vercel-ip-city")),
    ua: clip(header(req, "user-agent"), 400),
    model: clip(body.model, 80),
    platform: clip(body.platform, 30),
    osVersion: clip(body.osVersion, 30),
    screen: clip(body.screen, 20),
    lang: clip(body.lang, 20),
    ref: clip(body.ref, 300),
  };

  const day = new Date(record.start).toISOString().slice(0, 10);
  await put(`visits/${day}/${body.sid}.json`, JSON.stringify(record), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });

  res.status(204).end();
}
