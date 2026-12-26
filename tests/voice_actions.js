#!/usr/bin/env node
/* KM-VOICE-ACTIONS-v3 (2026-12-24): JS demo-engine parity + persistence.
   Same scenarios as tests/test_voice_actions.py, run against the exact
   deployed build (demo-standalone.html; regenerate: python3 make_demo.py).
   Also proves: version marker present, localStorage persistence across a
   simulated reload, reset clears it, Hindi replies stay Devanagari.
   Run: node tests/voice_actions.js */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const eAt = script.indexOf("/* KiranaMitra standalone");
const aAt = script.indexOf("/* ================= app logic");
let failures = 0, checks = 0;
const check = (name, cond, extra) => {
  checks++;
  console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};
function loadEngine(storage) {
  const ctx = { console, window: {} };
  if (storage) ctx.localStorage = storage;
  vm.createContext(ctx);
  vm.runInContext(script.slice(0, eAt) + "\n;globalThis.__D={NAMES,SKU_NAME,LI};", ctx);
  vm.runInContext('var lang="en";const inr=n=>"₹"+Number(n).toLocaleString("en-IN");', ctx);
  vm.runInContext(script.slice(eAt, aAt), ctx);
  return ctx;
}
(async () => {
  check("version marker in deployed build",
    html.includes("KM-VOICE-ACTIONS-v3 2026-12-24"));
  const ctx = loadEngine(null);
  const api = ctx.window.__LOCAL_API__;
  check("window.KM_VERSION set", ctx.window.KM_VERSION === "KM-VOICE-ACTIONS-v3 2026-12-24",
    ctx.window.KM_VERSION);
  const cmd = async (text, lang) =>
    api("/api/command", { text, lang: lang || "en", budget: 6000 });
  const brief = async () => api("/api/brief?budget=6000&lang=en");
  const rameshBal = async () => {
    const b = await brief();
    const g = b.credit_customers.find(x => x.customer === "Ramesh Gupta");
    return g ? g.total : 0;
  };

  let r = await cmd("Ramesh has taken udhaar, add that in the list");
  check("monu sentence asks amount, writes nothing",
    r.intent === "ask_credit" && (await rameshBal()) === 1075, r);
  r = await cmd("500");
  check("follow-up 500 writes credit, reply has new balance",
    r.intent === "add_credit" && (await rameshBal()) === 1575 &&
    r.reply.includes("₹1,575"), r);
  r = await cmd("Ramesh ko paanch sau udhaar diya");
  check("Hinglish number words", r.intent === "add_credit" && (await rameshBal()) === 2075, r);
  r = await cmd("रमेश ने एक हज़ार उधार लिया");
  check("Hindi script + number words", r.intent === "add_credit" && (await rameshBal()) === 3075, r);
  r = await cmd("Ramesh paid 200");
  check("part repayment", r.intent === "repay" && (await rameshBal()) === 2875, r);
  r = await cmd("Ramesh paid 99999");
  check("overpay refused + asks again", r.intent === "ask_repay" && (await rameshBal()) === 2875, r);
  r = await cmd("cancel");
  check("cancel pending", r.intent === "cancelled", r);
  r = await cmd("add sale 1200");
  check("sale added with new total", r.intent === "add_sale" && r.reply.includes("₹6,050"), r);
  r = await cmd("add 10 sugar stock");
  check("stock added", r.intent === "stock_update" && r.data.stock === 16, r);
  r = await cmd("sugar kitna hai");
  check("stock query", r.intent === "stock_query" && r.reply.includes("16"), r);
  r = await cmd("new order for Priya, atta, 450");
  check("order added", r.intent === "add_order", r);
  r = await cmd("pending orders kitne hai");
  check("orders query", r.intent === "orders_query" && r.reply.includes("4 orders"), r);
  r = await cmd("order low stock");
  check("low stock marked, approval first",
    r.intent === "reorder_marked" && r.reply.includes("approval"), r);
  r = await cmd("reminder for Mohan");
  check("reminder draft only", r.intent === "reminder" && r.data.draft_only === true, r);
  r = await cmd("hello");
  check("greeting conversational", r.intent === "greeting" && r.reply.length > 30, r);
  r = await cmd("what is the weather");
  check("unknown helpful, not 3-option menu", r.intent === "unknown" && r.reply.length > 30, r);
  r = await cmd("undo");
  check("undo last action (reorder mark)", r.intent === "undo", r);
  r = await cmd("रमेश ने 500 उधार लिया", "hi");
  check("Hindi reply Devanagari only, localized name",
    r.intent === "add_credit" && !/[A-Za-z]/.test(r.reply) &&
    r.reply.includes("रमेश गुप्ता"), r);

  /* ---- judge must-fixes v3 (fresh engine per group) ---- */
  const fresh = () => {
    const c = loadEngine(null), a = c.window.__LOCAL_API__;
    return { api: a,
      cmd: (text, lang) => a("/api/command", { text, lang: lang || "en", budget: 6000 }),
      bal: async (name) => {
        const b = await a("/api/brief?budget=6000&lang=en");
        const g = b.credit_customers.find(x => x.customer === (name || "Ramesh Gupta"));
        return g ? g.total : 0; } };
  };
  for (const phrase of ["add rupees 300 credit on Suresh name",
      "add 300 rupees credit on Suresh's name",
      "add credit of 300 on Suresh",
      "Suresh name pe 300 udhaar likho",
      "Suresh ke naam pe 300 udhaar likho",
      "add rupees 300 credit in name of Suresh"]) {
    const f = fresh();
    const r = await f.cmd(phrase);
    check("on-name first time: " + phrase,
      r.intent === "add_credit" && (await f.bal("Suresh")) === 300, r);
  }
  for (const phrase of ["nahi","nahi rehne do","rehne do","mat karo",
      "mat likho","chhodo","cancel karo","never mind","forget it",
      "रहने दो","मत करो","नहीं रहने दो"]) {
    const f = fresh();
    await f.cmd("Ramesh has taken udhaar, add that in the list");
    const rc = await f.cmd(phrase);
    const r5 = await f.cmd("500");
    check("cancel wins: " + phrase,
      rc.intent === "cancelled" && r5.intent !== "add_credit" &&
      (await f.bal()) === 1075, [rc, r5]);
  }
  for (const lang of ["hi","te","ta","bn","mr","en"]) {
    const f = fresh();
    await f.cmd("Ramesh has taken udhaar", lang);
    const rc = await f.cmd("nahi rehne do", lang);
    check("cancel reply in " + lang,
      rc.intent === "cancelled" && (lang === "en"
        ? rc.reply.includes("Nothing was changed") : !/[A-Za-z]/.test(rc.reply)), rc);
  }
  {
    const f = fresh();
    let r = await f.cmd("add 500 credit for Ramesh Kumar");
    check("surname: asks, writes nothing",
      r.intent === "ask_credit" && r.reply.includes("Ramesh Gupta") &&
      r.reply.includes("Ramesh Kumar") && (await f.bal()) === 1075, r);
    r = await f.cmd("Kumar");
    check("surname: new Kumar separate, Gupta untouched",
      r.intent === "add_credit" && (await f.bal()) === 1075 &&
      (await f.bal("Ramesh Kumar")) === 500, r);
  }
  for (const [text, answer, intent] of [
      ["Ramesh Kumar paid 200", "Gupta", "repay"],
      ["Ramesh Kumar ka kitna udhaar hai", "Gupta", "balance"],
      ["reminder for Ramesh Kumar", "Gupta", "reminder"]]) {
    const f = fresh();
    const r = await f.cmd(text);
    const r2 = await f.cmd(answer);
    check("surname ask then " + intent,
      r.intent.startsWith("ask_") && r2.intent === intent, [r, r2]);
  }
  for (const [text, amt] of [
      ["Ramesh ko 2k udhaar diya", 2000], ["Ramesh ko ₹2k udhaar diya", 2000],
      ["Ramesh ko 1.5k udhaar diya", 1500],
      ["Ramesh ko aadha hazar udhaar diya", 500],
      ["Ramesh ko saade paanch sau udhaar diya", 550],
      ["Ramesh ko dedh hazar udhaar diya", 1500],
      ["Ramesh ko dhai sau udhaar diya", 250]]) {
    const f = fresh();
    const r = await f.cmd(text);
    check("amount " + text, r.intent === "add_credit" &&
      (await f.bal()) === 1075 + amt, r);
  }
  {
    const f = fresh();
    let r = await f.cmd("Ramesh ko ek udhaar diya");
    check("ek udhaar is article, asks amount",
      r.intent === "ask_credit" && (await f.bal()) === 1075, r);
    r = await f.cmd("500");
    check("ek chain writes 500", (await f.bal()) === 1575, r);
  }
  for (const text of ["Ramesh ko -500 udhaar diya", "Ramesh paid minus 200",
      "Ramesh ko 0 udhaar diya", "add sale -500", "add sale 0"]) {
    const f = fresh();
    const r = await f.cmd(text);
    check("bad amount refused: " + text,
      r.intent.startsWith("ask_") && r.reply.includes("not right") &&
      (await f.bal()) === 1075, r);
  }
  for (const start of ["add credit", "udhaar add karo", "credit likho"]) {
    const f = fresh();
    let r = await f.cmd(start);
    const askedName = r.intent === "ask_credit" && r.reply.includes("whose name");
    r = await f.cmd("Ramesh");
    const askedAmt = r.reply.includes("how much");
    r = await f.cmd("500");
    check("bare credit chain: " + start,
      askedName && askedAmt && r.intent === "add_credit" &&
      (await f.bal()) === 1575, r);
  }
  {
    const f = fresh();
    let r = await f.cmd("payment");
    const a1 = r.intent === "ask_repay";
    r = await f.cmd("Ramesh");
    const a2 = r.reply.includes("how much");
    r = await f.cmd("200");
    check("bare payment chain", a1 && a2 && (await f.bal()) === 875, r);
  }
  {
    const f = fresh();
    let r = await f.cmd("sale");
    const a1 = r.intent === "ask_sale";
    r = await f.cmd("1200");
    check("bare sale chain", a1 && r.intent === "add_sale" &&
      r.reply.includes("₹6,050"), r);
    r = await f.cmd("sugar stock badhao");
    const a2 = r.intent === "ask_stock";
    r = await f.cmd("10");
    check("sugar stock badhao asks qty then adds",
      a2 && r.intent === "stock_update" && r.data.stock === 16, r);
  }
  {
    const f = fresh();
    let r = await f.cmd("low stock");
    check("one truth low stock 3 now / 6 low",
      r.reply.includes("3 to order now") && r.reply.includes("Flour 4") &&
      r.reply.includes("6 low in all") && r.data.now === 3 &&
      r.data.total === 6, r);
    for (const text of ["who owes", "credit list dikhao", "kis ka udhaar hai"]) {
      r = await f.cmd(text);
      check("grouped credit: " + text,
        r.intent === "credit_list" &&
        (r.reply.match(/Mohan Yadav/g) || []).length === 1 &&
        r.reply.includes("Mohan Yadav ₹2230"), r);
    }
    r = await f.cmd("reminder for Mohan");
    check("reminder total + draft entry",
      r.reply.includes("₹2,230 in total") && r.reply.includes("₹1,750 entry") &&
      r.data.draft_only === true && r.data.risk.amount === 1750, r);
    await f.cmd("Ramesh has taken udhaar 500");
    r = await f.cmd("galat ho gaya");
    check("galat ho gaya undo", r.intent === "undo" && (await f.bal()) === 1075, r);
  }
  {
    const f = fresh();
    let r = await f.api("/api/manual",
      { kind: "credit", name: "Ramesh Kumar", amount: 500, item: "atta" });
    check("manual credit Kumar separate",
      r.customer === "Ramesh Kumar" && (await f.bal()) === 1075 &&
      (await f.bal("Ramesh Kumar")) === 500, r);
    r = await f.api("/api/manual", { kind: "sale", amount: 1200, item: "sugar" });
    check("manual sale total", r.total === 6050, r);
    r = await f.api("/api/manual", { kind: "stock", sku: "sugar", qty: 10 });
    check("manual stock existing", r.stock === 16, r);
    r = await f.api("/api/manual",
      { kind: "stock", name: "Coffee", qty: 5, price: 180 });
    check("manual stock new product", r.name === "Coffee" && r.stock === 5, r);
    r = await f.api("/api/manual",
      { kind: "order", customer: "Priya", item: "atta", amount: 450 });
    check("manual order", r.order.status === "pending", r);
    let refused = 0;
    for (const bad of [{ kind: "credit", name: "", amount: 5 },
        { kind: "sale", amount: -5 }, { kind: "stock", name: "New", qty: 2 }]) {
      try { await f.api("/api/manual", bad); } catch (e) { refused++; }
    }
    check("manual invalid refused", refused === 3, refused);
  }

  /* persistence: same storage, fresh engine = simulated reload */
  const store = {};
  const storage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  };
  const c1 = loadEngine(storage);
  await c1.window.__LOCAL_API__("/api/command",
    { text: "Ramesh has taken udhaar 500", lang: "en", budget: 6000 });
  const c2 = loadEngine(storage);
  const b2 = await c2.window.__LOCAL_API__("/api/brief?budget=6000&lang=en");
  check("voice-written credit survives reload (localStorage)",
    b2.credit_customers.find(g => g.customer === "Ramesh Gupta").total === 1575, b2.kpis);
  await c2.window.__LOCAL_API__("/api/reset", {});
  const c3 = loadEngine(storage);
  const b3 = await c3.window.__LOCAL_API__("/api/brief?budget=6000&lang=en");
  check("reset clears persistence back to seed",
    b3.credit_customers.find(g => g.customer === "Ramesh Gupta").total === 1075, b3.kpis);

  console.log(failures ? `\n${failures} FAILURE(S) of ${checks}` :
    `\nALL ${checks} VOICE-ACTION CHECKS PASS`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("VOICE ACTIONS ERROR", e); process.exit(1); });
