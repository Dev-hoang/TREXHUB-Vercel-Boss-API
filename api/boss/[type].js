const { Redis } = require("@upstash/redis");

const redis = Redis.fromEnv();
const TTL_SECONDS = Math.max(3600, Number(process.env.DATA_TTL_SECONDS || 2592000));
const MAX_HISTORY = Math.min(500, Math.max(10, Number(process.env.MAX_HISTORY || 100)));

function sendError(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

function authorized(req) {
  const expected = process.env.API_KEY;
  // For initial testing only: if API_KEY is not configured, requests are accepted.
  // Set API_KEY in Vercel before using this API publicly.
  if (!expected) return true;
  const supplied = req.headers["x-api-key"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  return typeof supplied === "string" && supplied === expected;
}

function normalizeType(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

async function notifyDiscord(type, record) {
  let hooks = {};
  try {
    hooks = JSON.parse(process.env.DISCORD_WEBHOOKS_JSON || "{}");
  } catch {
    console.error("DISCORD_WEBHOOKS_JSON must be valid JSON");
    return;
  }

  const webhook = hooks[type] || hooks[type.toLowerCase()] || hooks.default;
  if (!webhook) return;

  const data = record.data && record.data[0] ? record.data[0] : {};
  const embed = {
    title: `TREXHUB • ${type}`,
    color: 5793266,
    fields: [
      { name: "Name / Event", value: String(data.Name || type).slice(0, 1024), inline: true },
      { name: "Players", value: String(data.Players ?? "Unknown"), inline: true },
      { name: "Sea", value: String(data.Sea || "Unknown"), inline: true },
      { name: "PlaceId", value: String(data.PlaceId || "Unknown"), inline: true },
      { name: "JobId", value: String(data["Original JobId"] || data.JobId || "Not supplied").slice(0, 1024) }
    ],
    timestamp: new Date().toISOString()
  };

  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "TREXHUB API", embeds: [embed] })
    });
    if (!response.ok) console.error("Discord webhook returned", response.status);
  } catch (error) {
    console.error("Discord webhook failed:", error.message);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", process.env.CORS_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-API-Key, Authorization");

  if (req.method === "OPTIONS") return res.status(204).end();

  const type = normalizeType(req.query.type);
  if (!type) return sendError(res, 400, "Invalid event type");

  if (!authorized(req)) return sendError(res, 401, "Invalid or missing API key");

  const latestKey = `trexhub:boss:${type}:latest`;
  const historyKey = `trexhub:boss:${type}:history`;

  try {
    if (req.method === "POST") {
      const body = req.body;
      if (!body || typeof body !== "object" || !Array.isArray(body.data) || body.data.length < 1) {
        return sendError(res, 400, "Body must contain data: [ ... ]");
      }
      if (JSON.stringify(body).length > 64 * 1024) {
        return sendError(res, 413, "Payload too large (64 KB maximum)");
      }

      const record = {
        ...body,
        eventType: type,
        receivedAt: new Date().toISOString()
      };

      await redis.set(latestKey, record, { ex: TTL_SECONDS });
      await redis.lpush(historyKey, record);
      await redis.ltrim(historyKey, 0, MAX_HISTORY - 1);
      await redis.expire(historyKey, TTL_SECONDS);

      // Discord is optional. A webhook is sent only when configured in Vercel env vars.
      await notifyDiscord(type, record);

      return res.status(200).json({
        ok: true,
        message: "Event stored",
        eventType: type,
        receivedAt: record.receivedAt
      });
    }

    if (req.method === "GET") {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
      const latest = await redis.get(latestKey);
      const history = await redis.lrange(historyKey, 0, limit - 1);
      return res.status(200).json({
        ok: true,
        eventType: type,
        latest: latest || null,
        count: history.length,
        data: history
      });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return sendError(res, 405, "Method not allowed");
  } catch (error) {
    console.error("TREXHUB API error:", error);
    return sendError(res, 500, "Internal server error");
  }
};
