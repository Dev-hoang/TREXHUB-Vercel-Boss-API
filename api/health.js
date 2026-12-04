module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  return res.status(200).json({
    ok: true,
    service: "TREXHUB Vercel Boss API",
    version: "1.0.0",
    storage: "Upstash Redis",
    time: new Date().toISOString()
  });
};
