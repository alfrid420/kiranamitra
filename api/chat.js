/* Optional online help for GENERAL questions only.
 *
 * KiranaMitra commands (credit, payments, sales, stock, orders) and
 * shop advice always run locally in the browser by fixed rules.
 * This Vercel serverless route is called only when the local brain
 * marks a reply llm_eligible (a general unknown), and only works
 * when the deployer sets a key in the server environment:
 *
 *   GROQ_API_KEY        (preferred)  model: KIRANA_LLM_MODEL
 *                                    default openai/gpt-oss-20b
 *   OPENAI_API_KEY      (fallback)   model: KIRANA_LLM_MODEL
 *                                    default gpt-4o-mini
 *
 * No key is ever in the repo or the frontend. Without a key this
 * returns 501 { error: "llm_not_configured", mode: "local" } and
 * the app keeps its honest local reply. The model can only talk:
 * it receives aggregate shop numbers (no customer names/phones),
 * cannot execute anything, and is told never to claim it did. */

const MAX_TEXT = 500;
const TIMEOUT_MS = 8000;

function provider() {
  if (process.env.GROQ_API_KEY) return {
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    model: process.env.KIRANA_LLM_MODEL || "openai/gpt-oss-20b" };
  if (process.env.OPENAI_API_KEY) return {
    url: "https://api.openai.com/v1/chat/completions",
    key: process.env.OPENAI_API_KEY,
    model: process.env.KIRANA_LLM_MODEL || "gpt-4o-mini" };
  return null;
}

function buildMessages(text, lang, shop) {
  const s = shop && typeof shop === "object" ? shop : {};
  const num = v => (Number.isFinite(+v) ? +v : null);
  const facts = [
    num(s.sales_today) !== null ? `today's sales Rs ${num(s.sales_today)}` : null,
    num(s.open_credit) !== null ? `open credit Rs ${num(s.open_credit)}` : null,
    num(s.low_count) !== null ? `${num(s.low_count)} low-stock items` : null,
  ].filter(Boolean).join(", ");
  return [
    { role: "system", content:
      "You are KiranaMitra, a friendly helper for a small Indian kirana " +
      "shopkeeper. Reply in the user's language (Hindi/Hinglish if they " +
      "used it), short and human, at most 3 sentences. You cannot execute " +
      "shop actions (credit, payments, sales, stock) — never claim you " +
      "did; if asked, tell them to say the command clearly. Use only " +
      "these shop facts, invent no numbers: " + (facts || "none given") + "." },
    { role: "user", content: String(text).slice(0, MAX_TEXT) },
  ];
}

async function handler(req, res) {
  const send = (code, obj) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(obj));
  };
  if (req.method !== "POST") return send(405, { error: "method_not_allowed" });
  const p = provider();
  if (!p) return send(501, { error: "llm_not_configured", mode: "local" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const text = body && typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_TEXT) return send(400, { error: "bad_request" });
  const lang = typeof body.lang === "string" ? body.lang.slice(0, 5) : "hi";

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(p.url, {
      method: "POST",
      headers: { "Content-Type": "application/json",
        "Authorization": "Bearer " + p.key },
      signal: ctl.signal,
      body: JSON.stringify({ model: p.model, temperature: 0.4,
        max_tokens: 220, messages: buildMessages(text, lang, body.shop) }),
    });
    if (!r.ok) return send(502, { error: "llm_upstream", mode: "local" });
    const j = await r.json();
    const reply = j && j.choices && j.choices[0] && j.choices[0].message &&
      typeof j.choices[0].message.content === "string"
      ? j.choices[0].message.content.trim().slice(0, 600) : "";
    if (!reply) return send(502, { error: "llm_empty", mode: "local" });
    return send(200, { reply, mode: "llm", lang });
  } catch (e) {
    return send(502, { error: "llm_unavailable", mode: "local" });
  } finally {
    clearTimeout(timer);
  }
}

module.exports = handler;
module.exports.buildMessages = buildMessages;
module.exports.provider = provider;
