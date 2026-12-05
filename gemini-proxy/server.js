// Always-on Gemini forwarder. Deploy this on Render in Oregon (US).
// Singapore cannot call Gemini's free tier; this service can, and the main API calls it.
const http = require("http");

const KEY = process.env.GEMINI_API_KEY || "";
const SECRET = process.env.PROXY_SECRET || "";
const PORT = Number(process.env.PORT) || 10000;

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.method === "GET") {
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end("{}");
    return;
  }
  if (SECRET && req.headers["x-proxy-secret"] !== SECRET) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: "unauthorized" }));
    return;
  }
  const url = new URL(req.url, "http://localhost");
  const model = (url.searchParams.get("model") || "").trim();
  if (!/^[a-z0-9._-]+$/i.test(model)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: "bad_model" }));
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: Buffer.concat(chunks),
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.end(text);
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: "upstream_error", message: String(e.message || e) }));
  }
});

if (!KEY) {
  console.error("missing GEMINI_API_KEY");
  process.exit(1);
}
server.listen(PORT, () => console.log("gemini proxy on", PORT));
