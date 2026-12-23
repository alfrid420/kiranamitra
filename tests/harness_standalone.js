#!/usr/bin/env node
/* Standalone harness: language purity + demo-engine parity checks.
   Run: node tests/harness_standalone.js   (after python3 make_demo.py)
   1. English is primary: first language, default everywhere.
   2. Native languages (hi/te/ta/bn/mr): every letter of every dictionary
      string, draft and reply is in that language's Unicode block
      (Devanagari/Telugu/Tamil/Bengali) — digits, rupee sign, punctuation
      and emoji allowed; zero Latin, zero Hinglish, no other script.
   3. English: Latin only, no Hinglish words.
   3. Demo engine: placeholder entries in all 6 languages, stateful
      approve/reject, forward-only orders, strict+idempotent bill,
      prioritized notifications, pure-English replies. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const engineAt = script.indexOf("/* KiranaMitra standalone");
const appAt = script.indexOf("/* ================= app logic");
if (engineAt < 0 || appAt < 0) { console.error("FAIL markers missing"); process.exit(1); }
const dictCode = script.slice(0, engineAt);
const engineCode = script.slice(engineAt, appAt);

let failures = 0;
const check = (name, cond, extra) => {
  console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};
const ctx = { console, window: {} };
vm.createContext(ctx);
vm.runInContext(dictCode + "\n;globalThis.__D={T,AGENTS,NAMES,SKU_NAME,WORDS,LI,LANG_ORDER,LANG_NAME,MONTHS};", ctx);
const strip = s => String(s).replace(/\{[^}]*\}/g, "").replace(/<[^>]*>/g, "");
const { T, AGENTS, NAMES, SKU_NAME, WORDS, LANG_ORDER, LANG_NAME, MONTHS } = ctx.__D;
const BLOCK = { hi: [0x0900, 0x097f], mr: [0x0900, 0x097f], te: [0x0c00, 0x0c7f],
  ta: [0x0b80, 0x0bff], bn: [0x0980, 0x09ff] };
const LANGS6 = ["hi", "te", "ta", "bn", "mr"];
/* every letter/mark must sit in the language block (ZWJ/ZWNJ allowed) */
const nativeOnly = (lang, s) => [...strip(s)].every(ch => {
  if (!/[\p{L}\p{M}]/u.test(ch)) return true;
  const cp = ch.codePointAt(0), [lo, hi] = BLOCK[lang];
  return (cp >= lo && cp <= hi) || cp === 0x200c || cp === 0x200d || cp === 0xfe0f;
});
check("English primary: first in LANG_ORDER, named English, others native-named",
  LANG_ORDER.join(",") === "en,hi,te,ta,bn,mr" && LANG_NAME.en === "English" &&
  LANGS6.every(l => nativeOnly(l, LANG_NAME[l])), [LANG_ORDER, LANG_NAME]);
check("no Hinglish/reference dictionary left in the page",
  !html.includes("const REF") && !html.includes("refMode") &&
  !html.includes("Namaste, Sharma ji") && !html.includes("Apni bhasha") &&
  !html.includes("Tap karke boliye") && !html.includes("Kam Stock") &&
  !html.includes("LANG_ROMAN"));
const LATIN = /[A-Za-z]/;
const HINGLISH = /\b(udhaar|udhar|sirf|atta|cheeni|chini|tel|doodh|chawal|sabzi|namak|masala|khata|bikri|dukaan|saathi|mithai|haldi|namaste|kam stock|ji)\b/i;

for (const [key, arr] of Object.entries(T)) {
  if (!Array.isArray(arr) || arr.length !== 6) { check("T." + key + " has 6 languages", false, arr); continue; }
  for (let i = 0; i < 5; i++)
    if (!nativeOnly(LANGS6[i], arr[i]))
      check(`T.${key}[${LANGS6[i]}] native-script only`, false, arr[i]);
  if (HINGLISH.test(strip(arr[5])) ||
      /[\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f]/.test(strip(arr[5])))
    check(`T.${key}[en] pure English`, false, arr[5]);
}
check("dictionary native-script blocks + English pure (all keys)", failures === 0);
for (const [lang, rows] of Object.entries(AGENTS))
  for (const [name, desc] of rows) {
    if (lang !== "en" && !(nativeOnly(lang, name) && nativeOnly(lang, desc)))
      check(`AGENTS.${lang} native-script only`, false, name + " " + desc);
    if (lang === "en" && HINGLISH.test(name + " " + desc))
      check("AGENTS.en pure English", false, name);
  }
for (const [lang, map] of Object.entries(NAMES))
  for (const v of Object.values(map))
    if (lang !== "en" && !nativeOnly(lang, v)) check(`NAMES.${lang} native-script only`, false, v);
for (const [lang, map] of Object.entries(SKU_NAME))
  for (const v of Object.values(map)) {
    if (lang !== "en" && !nativeOnly(lang, v)) check(`SKU_NAME.${lang} native-script only`, false, v);
    if (lang === "en" && HINGLISH.test(v)) check("SKU_NAME.en pure English", false, v);
  }
for (const [lang, map] of Object.entries(WORDS))
  for (const v of Object.values(map)) {
    if (lang !== "en" && !nativeOnly(lang, v)) check(`WORDS.${lang} native-script only`, false, v);
    if (lang === "en" && HINGLISH.test(v)) check("WORDS.en pure English", false, v);
  }
for (const lg of LANGS6)
  for (const v of MONTHS[lg])
    if (!nativeOnly(lg, v)) check(`MONTHS.${lg} native-script only`, false, v);
check("agents/names/sku/words/months language purity", failures === 0);

/* ---- demo engine parity ---- */
vm.runInContext(`
  var lang = "hi";
  const inr = n => "₹" + Number(n).toLocaleString("en-IN");
  const locName = n => (NAMES[lang] || {})[n] || n;
  const locSku = (sku, name) => (SKU_NAME[lang] || {})[sku] || name;
`, ctx);
vm.runInContext(engineCode, ctx);
const api = ctx.window.__LOCAL_API__;
(async () => {
  const examples = [
    ["रमेश ने 450 का आटा लिया, 5 दिन में देगा", "आटा"],
    ["రమేష్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు", "పిండి"],
    ["ரமேஷ் 450 மாவு எடுத்தார், 5 நாளில் தருவார்", "மாவு"],
    ["রমেশ 450 টাকার আটা নিয়েছে, 5 দিনে দেবে", "আটা"],
    ["रमेशने 450 चे पीठ घेतले, 5 दिवसांत देईल", "पीठ"],
    ["Ramesh took flour for 450, will pay in 5 days", "flour"],
  ];
  for (const [text, item] of examples) {
    await api("/api/reset", {});
    const r = await api("/api/entry", { text });
    check("placeholder entry: " + item,
      r.customer === "Ramesh Gupta" && r.entry.item === item &&
      r.entry.amount === 450 && r.entry.due === "2026-12-31", r);
  }
  await api("/api/reset", {});
  let brief = await api("/api/brief?budget=6000");
  check("brief open_credit 8215, grouped Mohan once",
    brief.kpis.open_credit === 8215 &&
    brief.credit_customers.filter(g => g.customer === "Mohan Yadav").length === 1 &&
    brief.credit_customers.find(g => g.customer === "Mohan Yadav").total === 2230, brief.kpis);
  check("overdue Ramesh entry is watch, not healthy",
    brief.risks.find(r => r.entry === "e1").band === "watch");
  check("notifications: urgent credit, orders, then stock",
    brief.notifications[0].code === "alert_urgent" &&
    brief.notifications.findIndex(n => n.code === "alert_orders") === 3 &&
    brief.notifications[4].code === "alert_low", brief.notifications.map(n => n.code));
  check("no Hinglish in notifications/festival/audit/drafts",
    !HINGLISH.test(JSON.stringify([brief.notifications, brief.festival_tip, brief.audit,
      brief.risks.map(r => r.draft)])));
  // stateful approve/reject
  const logBefore = brief.log.length;
  let threw = "";
  try { await api("/api/action", { kind: "approve_reminder", ref: "nope" }); } catch (e) { threw = e.message; }
  check("unknown reminder ref rejected", threw === "reminder_unknown", threw);
  brief = await api("/api/brief?budget=6000");
  check("rejected unknown ref left no audit trace", brief.log.length === logBefore);
  const ok = await api("/api/action", { kind: "approve_reminder", ref: "e5" });
  check("approve returns state", ok.reminder_state === "approved", ok);
  brief = await api("/api/brief?budget=6000");
  check("draft hidden after approve",
    brief.risks.find(r => r.entry === "e5").draft === null &&
    brief.risks.find(r => r.entry === "e5").reminder_state === "approved");
  threw = "";
  try { await api("/api/action", { kind: "reject_reminder", ref: "e5" }); } catch (e) { threw = e.message; }
  check("repeat decision rejected", threw === "reminder_decided", threw);
  // paid direction
  const paid = await api("/api/action", { kind: "mark_paid", ref: "e3" });
  check("late payment trust delta negative", paid.late === true && paid.trust_delta === -4, paid);
  // orders forward-only, sales once
  await api("/api/reset", {});
  await api("/api/order", { id: "o4", status: "packing" });
  await api("/api/order", { id: "o4", status: "delivered" });
  brief = await api("/api/brief?budget=6000");
  check("delivered order counted once", brief.sales.today === 5090, brief.sales);
  for (const st of ["pending", "delivered", "cancelled"]) {
    threw = "";
    try { await api("/api/order", { id: "o4", status: st }); } catch (e) { threw = e.message; }
    if (threw !== "order_transition_invalid") check("delivered->" + st + " rejected", false, threw);
  }
  check("delivered is terminal", true);
  threw = "";
  try { await api("/api/order", { customer: "X", item: "Y", amount: 100, payment: "Bitcoin" }); }
  catch (e) { threw = e.message; }
  check("invalid payment rejected, not Cash", threw === "order_payment_invalid", threw);
  // bill strict + idempotent
  for (const bad of ["Flour -2 x 450", "Flour 0 x 450", "Flour 2.5 x 450", "Flour 2 x 0", "Flour 2 x 450.50"]) {
    threw = "";
    try { await api("/api/bill", { text: bad, request_id: "bad-" + bad }); } catch (e) { threw = e.message; }
    if (threw !== "bill_line_invalid") check("bill rejected: " + bad, false, threw);
  }
  check("negative/zero/decimal bill lines rejected", true);
  const b1 = await api("/api/bill", { text: "Flour 2 x 450", request_id: "req-1" });
  const b2 = await api("/api/bill", { text: "Flour 2 x 450", request_id: "req-1" });
  brief = await api("/api/brief?budget=6000");
  check("bill double-submit idempotent",
    b2.duplicate === true && brief.stock.find(x => x.sku === "flour10").stock === 6,
    [b1, b2, brief.stock.find(x => x.sku === "flour10")]);
  threw = "";
  try { await api("/api/stock", { sku: "flour10", delta: 100000 }); } catch (e) { threw = e.message; }
  check("stock +100000 rejected", threw === "stock_range", threw);
  // round 3: comma/unit amounts, new customer, tomorrow, draft language,
  // clean budget/body errors (demo-engine parity with core.py)
  const r3 = [
    ["Ramesh took flour for 1,000", "Ramesh Gupta", "flour", 1000, "2027-01-02"],
    ["Ramesh took sugar 5kg for 225", "Ramesh Gupta", "sugar 5kg", 225, "2027-01-02"],
    ["Ramesh sugar 5kg for225", "Ramesh Gupta", "sugar 5kg", 225, "2027-01-02"],
    ["Ramesh took rice 25kg for 1,750", "Ramesh Gupta", "rice 25kg", 1750, "2027-01-02"],
    ["Ramesh took oil 1L for 120", "Ramesh Gupta", "oil 1L", 120, "2027-01-02"],
    ["Ramesh took milk 500ml for 30", "Ramesh Gupta", "milk 500ml", 30, "2027-01-02"],
    ["Ramesh took 2 packets biscuit for 40", "Ramesh Gupta", "2 packets biscuit", 40, "2027-01-02"],
    ["Arjun took flour for 450, will pay in 5 days", "Arjun", "flour", 450, "2026-12-31"],
    ["అర్జున్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు", "అర్జున్", "పిండి", 450, "2026-12-31"],
    ["अर्जुनने 450 चे पीठ घेतले, 5 दिवसांत देईल", "अर्जुन", "पीठ", 450, "2026-12-31"],
    ["Ramesh took flour for 450, will pay tomorrow", "Ramesh Gupta", "flour", 450, "2026-12-27"],
    ["रमेश ने 450 का आटा लिया, कल देगा", "Ramesh Gupta", "आटा", 450, "2026-12-27"],
    ["రమేష్ 450 పిండి తీసుకున్నాడు, రేపు ఇస్తాడు", "Ramesh Gupta", "పిండి", 450, "2026-12-27"],
  ];
  for (const [text, cust, item, amount, due] of r3) {
    await api("/api/reset", {});
    const r = await api("/api/entry", { text });
    check("round3 entry: " + text,
      r.customer === cust && r.entry.item === item &&
      r.entry.amount === amount && r.entry.due === due, r);
  }
  // native bill examples (prefilled in the UI) must add stock in all
  // 5 native languages + English — JS \w is ASCII-only, this regressed
  const billExamples = {
    hi: "आटा 2 × 450\nचीनी 4 × 225\nतेल 6 × 120",
    te: "పిండి 2 × 450\nచక్కెర 4 × 225\nనూనె 6 × 120",
    ta: "மாவு 2 × 450\nசர்க்கரை 4 × 225\nஎண்ணெய் 6 × 120",
    bn: "আটা 2 × 450\nচিনি 4 × 225\nতেল 6 × 120",
    mr: "पीठ 2 × 450\nसाखर 4 × 225\nतेल 6 × 120",
    en: "Flour 2 × 450\nSugar 4 × 225\nOil 6 × 120" };
  for (const [lg, text] of Object.entries(billExamples)) {
    await api("/api/reset", {});
    const r = await api("/api/bill", { text, request_id: "native-" + lg });
    brief = await api("/api/brief?budget=6000");
    check("native bill example adds stock (" + lg + ")",
      r.added.length === 3 && r.total === 2520 &&
      brief.stock.find(x => x.sku === "flour10").stock === 6 &&
      brief.stock.find(x => x.sku === "sugar").stock === 10 &&
      brief.stock.find(x => x.sku === "oil1").stock === 9,
      [r, brief.stock.map(x => [x.sku, x.stock])]);
  }
  // round-2 recheck: Telugu/Tamil/Bengali snack + Marathi biscuit bill
  // names were missing aliases and duplicated stock rows (engine parity)
  for (const [text, sku] of [["నమ్కీన్ 3 × 20", "snack"],
                             ["நம்கீன் 3 × 20", "snack"],
                             ["নমকিন 3 × 20", "snack"],
                             ["बिस्कीट 3 × 20", "biscuit"]]) {
    await api("/api/reset", {});
    const before = (await api("/api/brief?budget=6000"))
      .stock.find(x => x.sku === sku).stock;
    const r = await api("/api/bill", { text, request_id: "alias-" + sku + text });
    brief = await api("/api/brief?budget=6000");
    check("bill alias tops up, no duplicate row: " + text,
      r.added[0].sku === sku && brief.stock.length === 8 &&
      brief.stock.find(x => x.sku === sku).stock === before + 3,
      [r.added, brief.stock.map(x => x.sku)]);
  }
  await api("/api/reset", {});
  for (const lg of LANGS6) {
    brief = await api("/api/brief?budget=6000&lang=" + lg);
    check("drafts native-script only (" + lg + ")",
      brief.risks.filter(r => r.draft).length > 0 &&
      brief.risks.filter(r => r.draft).every(r => nativeOnly(lg, r.draft)),
      brief.risks.map(r => r.draft));
  }
  brief = await api("/api/brief?budget=6000&lang=en");
  check("draft in chosen language (English for all)",
    brief.risks.filter(r => r.draft).every(r => r.draft.includes("convenient")),
    brief.risks.map(r => r.draft));
  brief = await api("/api/brief?budget=6000");
  check("default brief is English (primary language)",
    brief.risks.filter(r => r.draft).every(r => r.draft.includes("convenient")),
    brief.risks.map(r => r.draft));
  // every spoken reply, every native language: native script only
  const nativeCmds = { hi: ["बिक्री", "स्टॉक", "उधार", "दिवाली", "संदेश", "नमस्ते"],
    te: ["అమ్మకాలు", "స్టాక్", "అప్పు", "దీపావళి", "సందేశం", "నమస్కారం"],
    ta: ["விற்பனை", "இருப்பு", "கடன்", "தீபாவளி", "செய்தி", "வணக்கம்"],
    bn: ["বিক্রি", "মজুত", "ধার", "দীপাবলি", "বার্তা", "নমস্কার"],
    mr: ["विक्री", "साठा", "उधारी", "दिवाळी", "संदेश", "नमस्कार"] };
  for (const lg of LANGS6) {
    const replies = [];
    for (const cmd of nativeCmds[lg])
      replies.push((await api("/api/command", { text: cmd, lang: lg, budget: 6000 })).reply);
    check("command replies native-script only (" + lg + ")",
      replies.every(r => nativeOnly(lg, r)), replies);
  }
  for (const [name, fn, code] of [
    ["brief budget=abc", () => api("/api/brief?budget=abc"), "budget_invalid"],
    ["command budget abc", () => api("/api/command", { text: "today sales", lang: "en", budget: "abc" }), "budget_invalid"],
    ["non-object body", () => api("/api/entry", [1, 2]), "bad_request"],
    ["string body", () => api("/api/entry", "hi"), "bad_request"],
    ["entry text number", () => api("/api/entry", { text: 123 }), "bad_request"],
  ]) {
    threw = "";
    try { await fn(); } catch (e) { threw = e.message; }
    check("clean error code: " + name, threw === code, threw);
  }
  // English replies pure
  for (const cmd of ["today's sales", "low stock", "credit book", "hello", "festival tip", "reminder"]) {
    const r = await api("/api/command", { text: cmd, lang: "en", budget: 6000 });
    if (HINGLISH.test(r.reply)) check("English reply pure: " + cmd, false, r.reply);
  }
  check("English command replies pure", true);
  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL HARNESS CHECKS PASS");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("HARNESS ERROR", e); process.exit(1); });
