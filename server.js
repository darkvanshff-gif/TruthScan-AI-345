const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config();

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const PUBLIC_DIR = path.join(__dirname, "public");

let genAIClientPromise;
async function getGeminiClient() {
  if (!API_KEY) throw new Error("Server is missing GEMINI_API_KEY. Add it in Render Environment Variables.");
  if (!genAIClientPromise) {
    genAIClientPromise = import("@google/genai").then(({ GoogleGenAI }) => new GoogleGenAI({ apiKey: API_KEY }));
  }
  return genAIClientPromise;
}

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}
function extractJson(text) {
  const cleaned = String(text || "").trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first < 0 || last <= first) throw new Error("Gemini returned an unreadable response. Please try again.");
  return JSON.parse(cleaned.slice(first, last + 1));
}
function normalizeVerdict(value) {
  const allowed = ["True", "False", "Misleading", "Unverified"];
  const found = allowed.find(v => v.toLowerCase() === String(value || "").trim().toLowerCase());
  return found || "Unverified";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "TruthScan AI", ai: "Gemini", model: MODEL });
  }

  if (req.method === "POST" && url.pathname === "/api/verify") {
    try {
      const body = await readBody(req);
      const claim = String(body.claim || "").trim();
      const platform = String(body.platform || "Unknown platform").slice(0, 80);
      const socialUrl = String(body.url || "").slice(0, 1000);
      if (claim.length < 8) return send(res, 400, { error: "Enter a claim with at least 8 characters." });

      const ai = await getGeminiClient();
      const prompt = `You are the analysis assistant inside TruthScan AI. Assess the user-provided social-media claim cautiously.

Important limitations:
- You do NOT have web browsing or live source retrieval in this request.
- Do NOT claim that you searched Google, news websites, social platforms, or fact-check databases.
- Do NOT invent citations, publishers, URLs, dates, statistics, or evidence.
- A social-media URL is context only; you cannot open or inspect it.
- If the claim depends on recent events, missing context, local information, or facts you cannot confidently establish, use "Unverified".
- Distinguish a false claim from a misleading or incomplete one.
- Give a cautious assessment, not certainty. Confidence is your confidence in the text analysis, not proof of truth.

Platform: ${platform}
User-provided post URL (not opened or checked): ${socialUrl || "Not provided"}
Claim text:
${claim}

Return ONLY valid JSON with exactly these fields:
{
  "verdict": "True" | "False" | "Misleading" | "Unverified",
  "confidence": 0,
  "summary": "One or two concise sentences",
  "ai_explanation": "Explain the reasoning in simple language and mention what cannot be verified",
  "key_points": ["point 1", "point 2"],
  "what_to_check": ["specific evidence or reliable sources the user should check"]
}
Use "Unverified" when uncertain. Do not output markdown fences.`;

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          temperature: 0.2,
          responseMimeType: "application/json"
        }
      });
      const result = extractJson(response.text);
      const verdict = normalizeVerdict(result.verdict);
      const confidence = Math.max(0, Math.min(100, Number(result.confidence) || 0));
      const keyPoints = Array.isArray(result.key_points) ? result.key_points.map(String).slice(0, 6) : [];
      const checks = Array.isArray(result.what_to_check) ? result.what_to_check.map(String).slice(0, 6) : [];

      return send(res, 200, {
        verdict,
        confidence,
        summary: String(result.summary || "Gemini completed a cautious analysis."),
        ai_explanation: String(result.ai_explanation || ""),
        matches: [],
        notices: [
          "Gemini-only mode: this result is an AI assessment, not an independently verified fact-check.",
          "This app does not open the submitted social-media URL or scan private posts. Check reliable, current sources before sharing."
        ],
        key_points: keyPoints,
        what_to_check: checks
      });
    } catch (err) {
      const message = err?.message || "Verification failed.";
      const status = /API_KEY|missing/i.test(message) ? 500 : 502;
      return send(res, status, { error: message });
    }
  }

  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, requested);
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, "index.html")) {
    return send(res, 403, { error: "Forbidden" });
  }
  fs.readFile(file, (err, content) => {
    if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    const ext = path.extname(file);
    const type = ext === ".html" ? "text/html; charset=utf-8" : ext === ".css" ? "text/css" : ext === ".js" ? "text/javascript" : "application/octet-stream";
    send(res, 200, content, type);
  });
});

server.listen(PORT, () => console.log(`TruthScan AI running on port ${PORT} with Gemini model ${MODEL}`));
