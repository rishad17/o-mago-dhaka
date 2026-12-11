import { get, list } from "@vercel/blob";
import { timingSafeEqual } from "node:crypto";

function authorized(req) {
  const expected = process.env.ADMIN_KEY || "";
  const given = String(req.headers["x-admin-key"] || "");
  if (!expected || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

async function readRecord(pathname) {
  const r = await get(pathname, { access: "private", useCache: false });
  if (!r || !r.stream) return null;
  try { return await new Response(r.stream).json(); } catch { return null; }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!authorized(req)) return res.status(401).json({ error: "unauthorized" });

  const days = Math.max(1, Math.min(Number(req.query.days) || 30, 365));
  const since = Date.now() - days * 86400e3;

  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: "visits/", cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const recent = blobs
    .filter((b) => new Date(b.uploadedAt).getTime() >= since)
    .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
    .slice(0, 2000);

  const visits = [];
  for (let i = 0; i < recent.length; i += 25) {
    const batch = await Promise.all(recent.slice(i, i + 25).map((b) => readRecord(b.pathname)));
    visits.push(...batch.filter(Boolean));
  }
  visits.sort((a, b) => b.start - a.start);

  res.status(200).json({ days, total: blobs.length, visits });
}
