#!/usr/bin/env node
/* KiranaMitra FIVE-PASS exhaustive touch test (monu, 2026-12-22 overnight).
 *
 * Runs the REAL demo-standalone.html script (regenerate first:
 * python3 make_demo.py) against a fake DOM, five full passes, fresh app
 * instance per pass. Every button / touchable element is exercised in
 * every pass: back/close of every page+sheet (sheet-back, close button,
 * backdrop, Escape, hardware back), Profile/My shop, Stock, Orders,
 * plus/minus quantity for every SKU, language pills (English primary,
 * Hindi total Devanagari, others native script only), mic/voice paths
 * (getUserMedia-first permission prompt, denied banner, transcript ->
 * spoken reply -> listen again, stop variants, typing fallback,
 * human-like voice-picker scoring), Today's Sale / Low Stock / Credit
 * Book small buttons + simple detail pages, real product images, bill
 * scan, festival tip, bell, reminder approve/reject (never auto-send),
 * budget slider, reset. Destructive actions are isolated with the real
 * Reset button between instances, so EVERY approve/reject/mark-paid/
 * order-status button instance is clicked, not just one of each kind.
 *
 * Clicks dispatch like a browser (target -> ancestors -> document) but
 * INLINE on* attributes are never executed (the demo-iframe condition
 * that killed the old back button). Native browser behaviours the fake
 * DOM cannot run (<details>/<summary> toggling, checkbox/select value,
 * textarea prefill, file-picker label) are simulated explicitly and
 * labelled as such; everything else is the product's own code.
 *
 * Run: node tests/five_pass.js        (verbose: FIVE_PASS_VERBOSE=1)
 * Exit 0 only if all 5 passes have 0 failures. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const VERBOSE = !!process.env.FIVE_PASS_VERBOSE;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => sleep(14);

let passNo = 0, passChecks = 0, passFail = 0, totalChecks = 0, totalFail = 0;
const sectionCounts = {};
function check(section, name, cond, extra) {
  passChecks++; totalChecks++;
  const s = sectionCounts[section] = sectionCounts[section] || { n: 0, f: 0 };
  s.n++;
  if (!cond) {
    passFail++; totalFail++; s.f++;
    console.log(`FAIL [pass ${passNo}] ${section}: ${name} :: ` +
      JSON.stringify(extra, (k, v) => typeof v === "string" && v.length > 220 ? v.slice(0, 220) + "…" : v));
  } else if (VERBOSE) console.log(`PASS [pass ${passNo}] ${section}: ${name}`);
  return !!cond;
}

/* ---------------- fake DOM (back_nav.js pattern, extended) ---------------- */
function matches(el, sel) {
  if (!el || !el.dataset) return false;
  if (sel === "[data-action]") return !!el.dataset.action;
  if (sel === "[data-go]") return !!el.dataset.go;
  if (sel.startsWith(".")) return el._classes.has(sel.slice(1));
  if (sel.startsWith("#")) return el.id === sel.slice(1);
  return el.tagName === sel.toUpperCase();
}
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const VIEWS = ["home", "sale", "low", "creditbook", "udhaar", "orders", "stock", "profile"];
const LANGS = ["en", "hi", "te", "ta", "bn", "mr"];
const BLOCK = { hi: [0x0900, 0x097f], mr: [0x0900, 0x097f], te: [0x0c00, 0x0c7f],
  ta: [0x0b80, 0x0bff], bn: [0x0980, 0x09ff] };
const textOf = h => String(h).replace(/<[^>]*>/g, " ");
const nativeOnly = (lg, str) => [...textOf(str)].every(ch => {
  if (!/[\p{L}\p{M}]/u.test(ch)) return true;
  const cp = ch.codePointAt(0), [lo, hi] = BLOCK[lg];
  return (cp >= lo && cp <= hi) || cp === 0x200c || cp === 0x200d || cp === 0xfe0f;
});
const HINGLISH = /\b(udhaar|udhar|sirf|atta|cheeni|chini|tel|doodh|chawal|sabzi|namak|masala|khata|bikri|dukaan|saathi|mithai|haldi|namaste|kam stock)\b/i;

const NATURAL_VOICES = [
  { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN" },
  { name: "Microsoft Swara Online (Natural) - Hindi (India)", lang: "hi-IN" },
  { name: "Microsoft Shruti Online (Natural) - Telugu (India)", lang: "te-IN" },
  { name: "Microsoft Pallavi Online (Natural) - Tamil (India)", lang: "ta-IN" },
  { name: "Microsoft Tanishaa Online (Natural) - Bengali (India)", lang: "bn-IN" },
  { name: "Microsoft Aarohi Online (Natural) - Marathi (India)", lang: "mr-IN" }];

function loadApp(opts) {
  opts = opts || {};
  const els = {}, touched = new Set(), events = [];
  function makeEl(id, tag) {
    const el = { id: id || "", tagName: (tag || "div").toUpperCase(), style: {},
      dataset: {}, children: [], parentNode: null, textContent: "", innerHTML: "",
      value: id === "budget" ? "6000" : "", checked: true, disabled: false,
      open: false, hidden: false, placeholder: "", title: "", files: [],
      _attrs: {}, _classes: new Set(), _handlers: {}, _qs: {}, _qsHtml: null,
      setAttribute(k, v) { this._attrs[k] = v; },
      removeAttribute(k) { delete this._attrs[k]; },
      getAttribute(k) { return this._attrs[k]; },
      addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
      focus() { this._focused = true; }, scrollTo() {},
      click() { dispatch(this, "click"); },
      closest(sel) { let n = this; while (n) { if (matches(n, sel)) return n; n = n.parentNode; } return null; },
      querySelector(sel) { const m = sel.match(/#([\w-]+)/); if (!m) return null;
        if (!this.innerHTML.includes(`id="${m[1]}"`)) return null;
        if (this._qsHtml !== this.innerHTML) { this._qs = {}; this._qsHtml = this.innerHTML; }
        return this._qs[m[1]] = this._qs[m[1]] || makeEl(m[1], "button"); } };
    el.classList = { add: c => el._classes.add(c), remove: c => el._classes.delete(c),
      toggle: (c, on) => (on === undefined ? !el._classes.has(c) : on) ? el._classes.add(c) : el._classes.delete(c),
      contains: c => el._classes.has(c) };
    return el;
  }
  const documentStub = {
    title: "", documentElement: makeEl("html"), body: makeEl("body"), _handlers: {},
    addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
    getElementById: id => els[id] = els[id] || makeEl(id),
    querySelectorAll(sel) {
      if (sel === ".view") return VIEWS.map(v => documentStub.getElementById("view-" + v));
      if (sel === "[data-scen]") {
        const a = documentStub.getElementById("scen7"), b = documentStub.getElementById("scenSup");
        a.dataset.scen = "overdue_spike"; b.dataset.scen = "supplier_delay"; return [a, b];
      }
      const map = { "#quick button": ["quick", "q"], "[data-lang]": ["langs", "lang"],
        "#bottomNav button": ["bottomNav", "view"], "[data-go]": ["homeCards", "go"],
        ".agentrow": ["agents", null] };
      if (!map[sel]) return [];
      const [id, attr] = map[sel], host = els[id];
      if (!host) return [];
      if (host._qsaSel === sel && host._qsaHtml === host.innerHTML) return host._qsa;
      const out = [];
      if (attr) { const re = new RegExp(`data-${attr}="([^"]+)"`, "g"); let m;
        while ((m = re.exec(host.innerHTML))) {
          const b = makeEl(id + "-btn-" + m[1], "button"); b.dataset[attr] = m[1];
          b.parentNode = host; out.push(b); } }
      else { const n = (host.innerHTML.match(/class="agentrow"/g) || []).length;
        for (let i = 0; i < n; i++) out.push(makeEl("agent-" + i, "button")); }
      host._qsaSel = sel; host._qsaHtml = host.innerHTML; host._qsa = out;
      return out;
    },
  };
  documentStub.body._classes.add("view-home");
  const winHandlers = {};
  const hist = { entries: [null], index: 0,
    pushState(state) { if (opts.historyThrows) { const e = new Error("sandbox"); e.name = "SecurityError"; throw e; }
      this.entries = this.entries.slice(0, this.index + 1); this.entries.push(state); this.index++; },
    replaceState(state) { if (opts.historyThrows) { const e = new Error("sandbox"); e.name = "SecurityError"; throw e; }
      this.entries[this.index] = state; },
    back() { if (this.index > 0) { this.index--;
      (winHandlers.popstate || []).forEach(f => f({ state: this.entries[this.index] })); } },
    forward() { if (this.index < this.entries.length - 1) { this.index++;
      (winHandlers.popstate || []).forEach(f => f({ state: this.entries[this.index] })); } } };
  const spoken = []; let cancelCalls = 0;
  const voices = NATURAL_VOICES.map(v => ({ ...v }));
  class FakeUtterance { constructor(text) { this.text = text; } }
  const srInstances = [];
  class FakeSR { constructor() { srInstances.push(this); events.push("sr-construct"); }
    start() { this.started = true; events.push("sr-start"); if (this.onstart) this.onstart(); }
    abort() { this.aborted = true; } }
  const opened = [], copied = [];
  const ctx = { console, document: documentStub, setTimeout, clearTimeout,
    setInterval, clearInterval, Math, Date, JSON,
    URL: Object.assign(class extends URL {}, { createObjectURL: f => "blob:fake/" + (f && f.name) }),
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: { getVoices: () => voices.slice(),
      speak: u => spoken.push(u), cancel: () => { cancelCalls++; },
      speaking: false, pending: false, addEventListener() {} },
    SpeechRecognition: FakeSR, isSecureContext: true,
    location: { href: "https://localhost/demo-standalone.html" },
    history: hist,
    navigator: { mediaDevices: { getUserMedia: async () => {
        events.push("gum"); return { getTracks: () => [{ stop() {} }] }; } },
      clipboard: { writeText: async t => { copied.push(t); } } },
    open: url => { opened.push(url); return {}; }, scrollTo() {},
    addEventListener(k, f) { (winHandlers[k] = winHandlers[k] || []).push(f); } };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.top = opts.framed ? {} : ctx;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);

  const $ = id => documentStub.getElementById(id);
  function rendered(hostId) {
    const host = $(hostId), out = [];
    const re = /<(button|div|span|img|label|textarea|input|select)\b([^>]*)>/g; let m, lastRow = null;
    while ((m = re.exec(host.innerHTML))) {
      const attrs = m[2], el = makeEl("", m[1]);
      el.parentNode = host; el._attrsRaw = attrs;
      const cls = attrs.match(/class="([^"]*)"/);
      if (cls) cls[1].split(/\s+/).forEach(c => c && el._classes.add(c));
      for (const d of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)) el.dataset[camel(d[1])] = d[2];
      const idm = attrs.match(/id="([^"]*)"/); if (idm) el.id = idm[1];
      const alt = attrs.match(/alt="([^"]*)"/); if (alt) el.alt = alt[1];
      const src = attrs.match(/src="([^"]*)"/); if (src) el.src = src[1];
      const aria = attrs.match(/aria-label="([^"]*)"/); if (aria) el._attrs["aria-label"] = aria[1];
      el._inline = (attrs.match(/\son\w+="[^"]*"/g) || []).join(" ");
      el._text = host.innerHTML.slice(re.lastIndex).split("<")[0].trim();
      if (el._classes.has("detailrow") || el._classes.has("row")) lastRow = el;
      else if (el.tagName === "BUTTON" && lastRow &&
               ["lowDetail", "creditDetail", "riskList", "stockList", "ordersList"].includes(hostId))
        el.parentNode = lastRow;
      out.push(el);
    }
    return out;
  }
  const find = (hostId, pred) => rendered(hostId).find(pred);
  const findAll = (hostId, pred) => rendered(hostId).filter(pred);
  function touchKey(el) {
    if (!el) return;
    const d = el.dataset || {};
    if (d.action === "go") touched.add("go:" + d.go);
    else if (d.action === "back") touched.add("detail-back");
    else if (d.action === "customer") touched.add("customer:" + d.customer);
    else if (d.action === "stock-item") touched.add("stock-item:" + d.sku);
    else if (d.action === "stock-adj") touched.add("stock-adj:" + d.delta);
    else if (d.action === "act") touched.add("act:" + d.kind + ":" + d.ref);
    else if (d.action === "order-status") touched.add("order:" + d.order + ":" + d.status);
    else if (d.action === "add-open") touched.add("add-open:" + d.kind);
    else if (d.action === "add-save") touched.add("add-save:" + d.kind);
    else if (d.action === "add-cancel") touched.add("add-cancel");
    else if (d.lang) touched.add("lang:" + d.lang);
    else if (d.view) touched.add("nav:" + d.view);
    else if (d.q) touched.add("quick:" + d.q);
    else if (d.scen) touched.add("scen:" + d.scen);
    else if (el.id) touched.add("id:" + el.id);
  }
  function dispatch(el, type, key) {
    if (!el) return false;
    if (type === "click") touchKey(el);
    const ev = { target: el, currentTarget: null, key,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this._stopped = true; } };
    let n = el;
    while (n && !ev._stopped) {
      ev.currentTarget = n;
      const h = n["on" + type];
      if (h) h(ev);
      (n._handlers[type] || []).slice().forEach(f => f(ev));
      n = n.parentNode;
    }
    ev.currentTarget = null;
    if (!ev._stopped) (documentStub._handlers[type] || []).slice().forEach(f => f(ev));
    return true;
  }
  const click = el => dispatch(el, "click");
  const key = (el, k) => dispatch(el, "keydown", k);
  const view = () => VIEWS.find(v => documentStub.body._classes.has("view-" + v));
  const sheetOpen = () => $("modal").classList.contains("on");
  const navBtn = v => documentStub.querySelectorAll("#bottomNav button").find(b => b.dataset.view === v);
  const langBtn = l => documentStub.querySelectorAll("[data-lang]").find(b => b.dataset.lang === l);
  const quickBtn = q => documentStub.querySelectorAll("#quick button").find(b => b.dataset.q === q);
  const homeBtn = go => find("homeCards", e => e.dataset.go === go);
  const brief = (budget, lang) =>
    ctx.window.__LOCAL_API__(`/api/brief?budget=${budget == null ? 6000 : budget}&lang=${lang || "en"}`);
  async function finishSpeech() {
    for (let i = 0; i < 16; i++) {
      spoken.splice(0).forEach(u => u.onend && u.onend());
      if (ctx.__voice.state() !== "speaking" && !spoken.length) break;
      await sleep(330);
    }
    spoken.splice(0).forEach(u => u.onend && u.onend());
    await tick();
  }
  return { ctx, $, rendered, find, findAll, click, key, dispatch, view, sheetOpen,
    navBtn, langBtn, quickBtn, homeBtn, brief, hist, srInstances, spoken, voices,
    events, touched, opened, copied, documentStub, finishSpeech,
    get cancelCalls() { return cancelCalls; } };
}

/* ---------------- shared helpers ---------------- */
async function resetApp(A, section) {
  A.click(A.navBtn("profile")); await tick();
  A.click(A.$("resetBtn")); await tick(); await tick();
  if (section) check(section, "reset lands home, English, sheet closed",
    A.view() === "home" && !A.sheetOpen() &&
    A.$("greet").innerHTML.includes("Hello, Sharma") &&
    !A.documentStub.body.classList.contains("lang-chosen"),
    [A.view(), A.sheetOpen(), A.$("greet").innerHTML]);
}
const stockOf = async (A, sku) => (await A.brief()).stock.find(x => x.sku === sku).stock;
const SEED_STOCK = { flour10: 4, rice25: 3, oil1: 3, sugar: 6, milk: 40, bread: 22, biscuit: 140, snack: 95 };
const CUSTOMERS = ["c1", "c2", "c3", "c4", "c5", "c6"];
const DRAFT_ENTRIES = { e1: "c1", e3: "c3", e4: "c4", e5: "c5", e6: "c5" };
const ALL_ENTRIES = { e1: ["c1", 850], e2: ["c2", 620], e3: ["c3", 1450], e4: ["c4", 2300],
  e5: ["c5", 1750], e6: ["c5", 480], e7: ["c6", 540], e8: ["c1", 225] };

function purityRendered(A, lg) {
  const ids = ["brand", "greet", "greetSub", "tagline", "chooseLang", "onlinePill",
    "voicePill", "tapText", "listenLine", "homeCards", "festTitle", "billScanTitle",
    "bottomNav", "dateLine", "statusLine", "saleDetail", "lowDetail", "creditDetail",
    "udhaarTitle", "udharMeta", "riskList", "ordersTitle", "ordersList", "stockTitle",
    "stockList", "reorderTitle", "reorder", "profileTitle", "ownerName", "shopName",
    "agentsTitle", "agentNote", "agents", "auditTitle", "audit", "log", "footNote",
    "quick", "closeModal", "stopVoice", "voiceReplyLabel", "backUdhaar", "backOrders",
    "backStock", "backProfile", "sheetBack", "storeSign", "budgetLabel", "moreLabel",
    "festText", "festToggle", "scen7", "scenSup", "billLabel", "langLabel", "resetBtn",
    "addOrderLabel", "oCustLabel", "oItemLabel", "oAmtLabel", "oPayLabel", "oPay",
    "addOrder", "addEntry", "addCreditBtn", "addOrderBtn", "addStockBtn"];
  let all = ids.map(id => A.$(id).innerHTML || A.$(id).textContent).join(" ");
  all += " " + [A.$("cmd").placeholder, A.$("entryText").placeholder, A.$("oCust").placeholder,
    A.$("oItem").placeholder, A.$("bell").getAttribute("aria-label"),
    A.$("avatarBtn").getAttribute("aria-label"), A.$("mic").getAttribute("aria-label"),
    A.$("sendCmd").getAttribute("aria-label"), A.$("budget").getAttribute("aria-label"),
    A.$("listenWrap").getAttribute("aria-label")].join(" ");
  /* product-photo alt text + stock-sheet aria labels must localize too */
  const alts = A.findAll("stockList", e => e.tagName === "IMG").map(e => e.alt || "").join(" ");
  if (lg === "en") {
    return { ok: !/[\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f]/.test(textOf(all)) &&
      !HINGLISH.test(textOf(all)) && !HINGLISH.test(alts),
      bad: (textOf(all).match(HINGLISH) || [])[0] || alts };
  }
  const badChars = [...textOf(all + " " + alts)]
    .filter(ch => /[\p{L}\p{M}]/u.test(ch) && !nativeOnly(lg, ch)).slice(0, 24).join("");
  return { ok: nativeOnly(lg, all) && nativeOnly(lg, alts), bad: badChars };
}

/* ---------------- one full pass ---------------- */
async function runPass() {
  const A = loadApp(); await tick();
  const { $, click, key, view, sheetOpen } = A;
  const body = A.documentStub.body;

  /* ===== static file / inventory ===== */
  check("static", "no inline on* handlers anywhere (iframe-safe)",
    !/\son(click|keydown|error|change|input|submit)=/.test(html),
    (html.match(/\son\w+="[^"]{0,60}/g) || []).slice(0, 4));
  const webps = [...html.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)].map(m => m[1]);
  check("static", "8 embedded real product photos (distinct WebP, substantial)",
    webps.length === 8 && new Set(webps).size === 8 && webps.every(w => w.length > 4000),
    webps.map(w => w.length));
  check("static", "no cartoon product SVG left", !html.includes("PROD_SVG") && !html.includes("const ICON="));
  for (const [box, sum] of [["addOrderBox", "addOrderLabel"], ["stockMoreBox", "moreLabel"], ["auditBox", "auditTitle"]])
    check("static", `native details/summary: ${box}`,
      new RegExp(`<details id="${box}"><summary id="${sum}">`).test(html));
  check("static", "speak toggle checked in markup, budget slider 0-15000 step 500 value 6000",
    html.includes('id="speakToggle" checked') &&
    html.includes('id="budget" min="0" max="15000" step="500" value="6000"'));
  check("static", "language bar hides + mic expands after choice (CSS)",
    html.includes("body.lang-chosen .langwrap{display:none}") &&
    /body\.lang-chosen \.mic\{width:1(38|40)px/.test(html));
  check("static", "standalone local engine present (offline demo)",
    html.includes("__LOCAL_API__") && html.includes("KiranaMitra standalone"));

  /* ===== first screen: English primary ===== */
  check("home", "starts home, no sheet, English greeting/brand/tagline",
    view() === "home" && !sheetOpen() && $("greet").innerHTML.includes("Hello, Sharma") &&
    $("brand").innerHTML.includes("Kirana") && $("tagline").textContent.includes("Voice helper"),
    [view(), $("greet").innerHTML]);
  const pillOrder = [...$("langs").innerHTML.matchAll(/data-lang="([^"]+)"/g)].map(m => m[1]);
  check("home", "language pills English first + 5 native own-script, bar visible, English selected",
    pillOrder.join(",") === "en,hi,te,ta,bn,mr" && $("langs").innerHTML.includes(">English<") &&
    ["हिंदी", "తెలుగు", "தமிழ்", "বাংলা", "मराठी"].every(x => $("langs").innerHTML.includes(x)) &&
    !/>Hindi<|>Telugu<|>Tamil<|>Bengali<|>Marathi</.test($("langs").innerHTML) &&
    !body.classList.contains("lang-chosen") &&
    $("langs").innerHTML.includes('class="chip on" data-lang="en"'), $("langs").innerHTML);
  check("home", "mic card English text + idle example + red dot hidden",
    $("tapText").textContent === "Tap and speak" && $("onlinePill").textContent === "Helper ready" &&
    $("voicePill").textContent === "Talk by voice" &&
    $("listenLine").textContent.includes("Today's sales") && $("recDot").hidden === true,
    [$("tapText").textContent, $("listenLine").textContent]);
  const homeBtns = A.findAll("homeCards", e => e.dataset.action === "go");
  check("home", "three SMALL buttons only: Sale/Low/Credit, icon+title+one number",
    homeBtns.length === 3 && homeBtns.map(b => b.dataset.go).join(",") === "sale,low,creditbook" &&
    $("homeCards").innerHTML.includes("Today's sales") && $("homeCards").innerHTML.includes("₹4,850") &&
    $("homeCards").innerHTML.includes("Low stock") && $("homeCards").innerHTML.includes('<span class="hn">3</span>') &&
    $("homeCards").innerHTML.includes("Credit book") && $("homeCards").innerHTML.includes("₹8,215") &&
    !/Ramesh|Flour|%|prodimg|bar/.test($("homeCards").innerHTML), $("homeCards").innerHTML);
  check("home", "date + one-line status + festival/bill slim rows + bell badge 12",
    $("dateLine").textContent.includes("26 Dec 2026") &&
    $("statusLine").textContent.includes("3 need attention") &&
    $("festTitle").textContent.includes("Festival tip") && $("billScanTitle").textContent === "Bill scan" &&
    String($("bellBadge").textContent) === "12",
    [$("dateLine").textContent, $("statusLine").textContent, $("bellBadge").textContent]);
  const navViews = A.documentStub.querySelectorAll("#bottomNav button").map(b => b.dataset.view);
  check("home", "bottom nav Home/Orders/Stock/Profile, Home active",
    navViews.join(",") === "home,orders,stock,profile" &&
    $("bottomNav").innerHTML.includes("Home") && $("bottomNav").innerHTML.includes("Profile") &&
    $("bottomNav").innerHTML.includes('<button data-view="home" class="on">'), navViews);

  /* ===== three detail pages: open, content, back ===== */
  click(A.homeBtn("sale")); await tick();
  check("detail-sale", "Today's Sale detail: amount, vs yesterday, orders, back",
    view() === "sale" && $("saleDetail").innerHTML.includes("₹4,850") &&
    $("saleDetail").innerHTML.includes("12% vs yesterday") &&
    $("saleDetail").innerHTML.includes("68 orders") &&
    $("saleDetail").innerHTML.includes("← Back"), [view(), $("saleDetail").innerHTML.slice(0, 200)]);
  click(A.find("saleDetail", e => e.dataset.action === "back"));
  check("detail-sale", "back -> home", view() === "home", view());

  click(A.homeBtn("low")); await tick();
  const lowRows = A.findAll("lowDetail", e => e.dataset.action === "stock-item");
  const lowImgs = A.findAll("lowDetail", e => e.tagName === "IMG");
  check("detail-low", "Low Stock detail: 3 rows, real photo each, qty, Order button, back",
    view() === "low" && lowRows.length === 3 && lowImgs.length === 3 &&
    lowImgs.every(i => (i.src || "").startsWith("data:image/webp") && i.alt) &&
    $("lowDetail").innerHTML.includes("Flour") && $("lowDetail").innerHTML.includes("Only 4 left") &&
    A.findAll("lowDetail", e => e.dataset.action === "go" && e.dataset.go === "stock").length === 3 &&
    $("lowDetail").innerHTML.includes("← Back"),
    [view(), lowRows.map(r => r.dataset.sku), lowImgs.map(i => i.alt)]);
  /* every low row opens its stock sheet; rotating close methods */
  const closers = [
    () => click($("sheetBack")), () => click($("closeModal")),
    () => click($("modal")), () => key($("modal"), "Escape")];
  for (let i = 0; i < lowRows.length; i++) {
    const sku = A.findAll("lowDetail", e => e.dataset.action === "stock-item")[i].dataset.sku;
    click(A.findAll("lowDetail", e => e.dataset.action === "stock-item")[i]); await tick();
    check("detail-low", `low row ${sku} opens stock sheet with big photo`,
      sheetOpen() && view() === "low" && $("sheetBody").innerHTML.includes("prodimg big") &&
      $("sheetBody").innerHTML.includes("data:image/webp"), [sheetOpen(), view(), sku]);
    closers[i % closers.length](); await tick();
    check("detail-low", `sheet close method ${i} -> back on low detail`,
      !sheetOpen() && view() === "low", [sheetOpen(), view()]);
  }
  /* nested Order buttons: click goes Stock (not sheet), back returns low */
  for (let i = 0; i < 3; i++) {
    click(A.findAll("lowDetail", e => e.dataset.action === "go")[i]); await tick();
    const at = view(), sh = sheetOpen();
    click($("backStock")); await tick();
    check("detail-low", `nested Order button ${i + 1} -> Stock, back -> low`,
      at === "stock" && !sh && view() === "low", [at, sh, view()]);
  }
  /* keyboard: Enter on row opens; Enter on nested button must not open sheet */
  key(A.find("lowDetail", e => e.dataset.action === "stock-item"), "Enter"); await tick();
  check("detail-low", "Enter on low row opens sheet", sheetOpen());
  key($("modal"), "Escape"); await tick();
  key(A.find("lowDetail", e => e.dataset.action === "go"), "Enter"); await tick();
  check("detail-low", "Enter keydown on nested Order button does not open row sheet",
    !sheetOpen() && view() === "low", [sheetOpen(), view()]);
  key(A.find("lowDetail", e => e.dataset.action === "stock-item"), " "); await tick();
  check("detail-low", "Space on low row opens sheet", sheetOpen());
  click($("closeModal")); await tick();
  click(A.find("lowDetail", e => e.dataset.action === "back"));
  check("detail-low", "back -> home", view() === "home", view());

  click(A.homeBtn("creditbook")); await tick();
  const creditRows = A.findAll("creditDetail", e => e.dataset.action === "customer");
  check("detail-credit", "Credit Book detail: total, 6 customer rows, Write credit, back",
    view() === "creditbook" && $("creditDetail").innerHTML.includes("₹8,215") &&
    creditRows.length === 6 && $("creditDetail").innerHTML.includes("Ramesh Gupta") &&
    $("creditDetail").innerHTML.includes("days late") &&
    !!A.find("creditDetail", e => e.dataset.action === "go" && e.dataset.go === "udhaar") &&
    $("creditDetail").innerHTML.includes("← Back"),
    [view(), creditRows.map(r => r.dataset.customer)]);
  for (let i = 0; i < creditRows.length; i++) {
    const cid = A.findAll("creditDetail", e => e.dataset.action === "customer")[i].dataset.customer;
    click(A.findAll("creditDetail", e => e.dataset.action === "customer")[i]); await tick();
    check("detail-credit", `customer row ${cid} opens sheet (draft/never-auto or no-reminder)`,
      sheetOpen() && view() === "creditbook" &&
      ($("sheetBody").innerHTML.includes("never") || $("sheetBody").innerHTML.includes("no message needed") ||
       $("sheetBody").innerHTML.includes("already")),
      [sheetOpen(), cid, $("sheetBody").innerHTML.slice(0, 160)]);
    closers[i % closers.length](); await tick();
    check("detail-credit", `customer sheet close ${i} -> credit book`,
      !sheetOpen() && view() === "creditbook", [sheetOpen(), view()]);
  }
  key(A.find("creditDetail", e => e.dataset.action === "customer"), "Enter"); await tick();
  check("detail-credit", "Enter on credit row opens sheet", sheetOpen());
  key($("modal"), "Escape"); await tick();
  click(A.find("creditDetail", e => e.dataset.action === "go" && e.dataset.go === "udhaar")); await tick();
  check("detail-credit", "Write credit -> udhaar page", view() === "udhaar", view());
  click($("backUdhaar")); await tick();
  check("detail-credit", "udhaar back -> credit book", view() === "creditbook", view());
  click(A.find("creditDetail", e => e.dataset.action === "back"));
  check("detail-credit", "back -> home", view() === "home", view());

  /* ===== bell / alerts sheet: every close path ===== */
  for (let i = 0; i < 4; i++) {
    click($("bell")); await tick();
    const rows = ($("sheetBody").innerHTML.match(/class="row"/g) || []).length;
    const order = [...$("sheetBody").innerHTML.matchAll(/<span>(📖|🧺|📦)<\/span>/g)].map(m => m[1]).join("");
    check("bell", `alerts sheet open ${i + 1}: 12 rows, urgent->orders->stock order`,
      sheetOpen() && rows === 12 && order === "📖📖📖🧺📦📦📦📦📦📦📦📦", [rows, order]);
    closers[i](); await tick();
    check("bell", `alerts close method ${i} -> home`, !sheetOpen() && view() === "home",
      [sheetOpen(), view()]);
  }

  /* ===== festival card + bill scan card (home) ===== */
  click($("festCard")); await tick();
  check("festival", "festival tip card -> Stock (reorder/budget there)",
    view() === "stock" && $("festText").textContent.length > 10, [view(), $("festText").textContent]);
  click($("backStock")); await tick();
  check("festival", "stock back -> home", view() === "home", view());
  for (let i = 0; i < 4; i++) {
    click($("billHome")); await tick();
    check("bill", `bill scan sheet open ${i + 1} from home`,
      sheetOpen() && $("sheetBody").innerHTML.includes('id="billFile"') &&
      $("sheetBody").innerHTML.includes('accept="image/*"') &&
      $("sheetBody").innerHTML.includes('id="addBill"'), sheetOpen());
    closers[i](); await tick();
    check("bill", `bill sheet close method ${i} -> home`, !sheetOpen() && view() === "home",
      [sheetOpen(), view()]);
  }

  /* ===== Profile / My shop ===== */
  click($("avatarBtn")); await tick();
  check("profile", "avatar -> Profile, owner/shop, language select 6 options",
    view() === "profile" && $("ownerName").textContent.includes("Sharma") &&
    $("shopName").textContent.length > 2 &&
    ($("profileLang").innerHTML.match(/<option/g) || []).length === 6 &&
    $("profileTitle").textContent === "Profile",
    [view(), $("ownerName").textContent, $("shopName").textContent]);
  click($("profileAvatar")); await tick();
  check("profile", "profile avatar button -> toast with owner/shop",
    $("toast").textContent.includes("Sharma"), $("toast").textContent);
  const agentRows = () => A.documentStub.querySelectorAll(".agentrow");
  check("profile", "6 helper/agent rows rendered", agentRows().length === 6, agentRows().length);
  for (let i = 0; i < 6; i++) {
    const row = agentRows()[i];
    click(row); const opened = row.classList.contains("open");
    click(row); const closed = !row.classList.contains("open");
    A.touched.add("agent:" + i);
    check("profile", `agent row ${i + 1} expands and collapses`, opened && closed, [opened, closed]);
  }
  /* native <details> simulation: browser toggles .open on summary click */
  for (const box of ["auditBox", "addOrderBox", "stockMoreBox"]) {
    $(box).open = true; const on = $(box).open === true;
    $(box).open = false;
    A.touched.add("summary:" + box);
    check("profile", `summary toggles ${box} (native details, simulated)`, on && $(box).open === false);
  }
  check("profile", "audit says no auto-send; log present",
    $("audit").innerHTML.length > 10 && $("log").innerHTML.length > 10 &&
    /never|approval|auto/i.test($("audit").innerHTML), $("audit").innerHTML.slice(0, 200));
  click($("backProfile")); await tick();
  check("profile", "profile back -> home", view() === "home", view());
  click(A.navBtn("profile")); await tick();
  check("profile", "nav Profile tab works", view() === "profile", view());
  click(A.navBtn("home")); await tick();
  check("profile", "nav Home tab works", view() === "home", view());

  /* ===== Stock: every row, plus/minus every SKU ===== */
  click(A.navBtn("stock")); await tick();
  const stockRows = A.findAll("stockList", e => e.dataset.action === "stock-item");
  const stockImgs = A.findAll("stockList", e => e.tagName === "IMG");
  check("stock", "Stock page: 8 rows, 8 distinct real photos with alt names",
    view() === "stock" && stockRows.length === 8 && stockImgs.length === 8 &&
    new Set(stockImgs.map(i => i.src)).size === 8 &&
    stockImgs.every(i => (i.src || "").startsWith("data:image/webp") && i.alt) &&
    $("stockList").innerHTML.includes("Flour") && $("stockList").innerHTML.includes("Sugar"),
    [view(), stockRows.map(r => r.dataset.sku), stockImgs.map(i => i.alt)]);
  for (const sku of Object.keys(SEED_STOCK)) {
    click(A.find("stockList", e => e.dataset.action === "stock-item" && e.dataset.sku === sku));
    await tick();
    const opened = sheetOpen() && $("sheetBody").innerHTML.includes(`>${SEED_STOCK[sku]}<`) &&
      $("sheetBody").innerHTML.includes("data:image/webp");
    click(A.find("sheetBody", e => e.dataset.action === "stock-adj" && e.dataset.delta === "1"));
    await tick(); await tick();
    const afterPlus = await stockOf(A, sku);
    const sheetQtyPlus = $("sheetBody").innerHTML.includes(`>${SEED_STOCK[sku] + 1}<`);
    click(A.find("sheetBody", e => e.dataset.action === "stock-adj" && e.dataset.delta === "-1"));
    await tick(); await tick();
    const afterMinus = await stockOf(A, sku);
    check("stock", `${sku}: row opens sheet, +1 then -1, sheet stays open, qty shown`,
      opened && afterPlus === SEED_STOCK[sku] + 1 && sheetQtyPlus &&
      afterMinus === SEED_STOCK[sku] && sheetOpen() && view() === "stock",
      [opened, afterPlus, sheetQtyPlus, afterMinus, sheetOpen()]);
    click($("sheetBack")); await tick();
    check("stock", `${sku}: sheet back -> Stock`, !sheetOpen() && view() === "stock",
      [sheetOpen(), view()]);
  }
  /* keyboard on stock row */
  key(A.find("stockList", e => e.dataset.action === "stock-item"), "Enter"); await tick();
  check("stock", "Enter on stock row opens sheet", sheetOpen());
  key($("modal"), "Escape"); await tick();
  /* minus below zero: error, stock stays 0, button re-enabled */
  click(A.find("stockList", e => e.dataset.sku === "flour10")); await tick();
  for (let i = 0; i < 4; i++) {
    click(A.find("sheetBody", e => e.dataset.delta === "-1")); await tick(); await tick();
  }
  const minusBtn = A.find("sheetBody", e => e.dataset.delta === "-1");
  click(minusBtn); await tick(); await tick();
  check("stock", "minus at zero: rejected, stock 0, toast, button re-enabled, sheet open",
    (await stockOf(A, "flour10")) === 0 && minusBtn.disabled === false &&
    $("toast").textContent.length > 3 && sheetOpen(),
    [await stockOf(A, "flour10"), minusBtn.disabled, $("toast").textContent]);
  click($("closeModal")); await tick();
  await resetApp(A);
  click(A.navBtn("stock")); await tick();
  check("stock", "after reset flour back to 4", (await stockOf(A, "flour10")) === 4);

  /* budget slider: every stop that matters */
  for (const val of [0, 3000, 6000, 15000, 6000]) {
    $("budget").value = String(val);
    A.dispatch($("budget"), "input"); A.touched.add("id:budget"); await tick(); await tick();
    const b = await A.brief(val);
    check("stock", `budget slider ${val}: label + reorder within budget`,
      $("budgetVal").textContent.includes(val.toLocaleString("en-IN")) &&
      b.reorder.spent <= val && $("reorder").innerHTML.length > 5,
      [$("budgetVal").textContent, b.reorder.spent, val]);
  }
  check("stock", "reorder list shows product photos",
    ($("reorder").innerHTML.match(/data:image\/webp/g) || []).length >= 1,
    $("reorder").innerHTML.slice(0, 160));

  /* festival toggle + scenario buttons (in Stock > More) */
  $("stockMoreBox").open = true;
  click($("festToggle")); await tick(); await tick();
  let b = await A.brief();
  check("festival", "festival toggle ON: mode on, note shown, button flips",
    b.festival_mode === true && $("scenNote").textContent.length > 5 &&
    $("festToggle").disabled === false, [b.festival_mode, $("scenNote").textContent]);
  click($("festToggle")); await tick(); await tick();
  b = await A.brief();
  check("festival", "festival toggle OFF: mode off, off-note",
    !b.festival_mode && $("scenNote").textContent.length > 5,
    [b.festival_mode, $("scenNote").textContent]);
  click($("scen7")); await tick(); await tick();
  const note7 = $("scenNote").textContent; b = await A.brief();
  check("festival", "+7 days scenario button: note + date moved",
    note7.length > 5 && b.date !== "2026-12-26" && $("scen7").disabled === false,
    [note7, b.date]);
  await resetApp(A);
  click(A.navBtn("stock")); await tick();
  $("stockMoreBox").open = true;
  click($("scenSup")); await tick(); await tick();
  check("festival", "supplier-delay scenario button: note shown",
    $("scenNote").textContent.length > 5 && $("scenSup").disabled === false,
    $("scenNote").textContent);
  await resetApp(A);

  /* bill row inside Stock: click + Enter + Space */
  click(A.navBtn("stock")); await tick();
  click($("billCard")); await tick();
  check("bill", "Stock bill row click opens bill sheet", sheetOpen() && view() === "stock");
  click($("closeModal")); await tick();
  key($("billCard"), "Enter"); await tick();
  check("bill", "Enter on Stock bill row opens sheet", sheetOpen());
  key($("modal"), "Escape"); await tick();
  key($("billCard"), " "); await tick();
  check("bill", "Space on Stock bill row opens sheet", sheetOpen());
  click($("sheetBack")); await tick();
  check("bill", "bill sheet back -> Stock", !sheetOpen() && view() === "stock");
  click($("backStock")); await tick();
  check("stock", "stock back -> home", view() === "home", view());

  /* ===== Orders: list, add (all payments + invalid), every status button ===== */
  click(A.navBtn("orders")); await tick();
  const orderBtns = () => A.findAll("ordersList", e => e.dataset.action === "order-status");
  check("orders", "Orders page: 5 orders, status buttons only on open orders",
    view() === "orders" && ($("ordersList").innerHTML.match(/class="row"/g) || []).length === 5 &&
    orderBtns().map(x => x.dataset.order + ":" + x.dataset.status).sort().join(",") ===
      "o3:cancelled,o3:delivered,o4:cancelled,o4:packing,o5:cancelled,o5:packing",
    [view(), orderBtns().map(x => x.dataset.order + ":" + x.dataset.status)]);
  check("orders", "payment select Cash/UPI/Credit",
    ["Cash", "UPI", "Credit"].every(p => $("oPay").innerHTML.includes(`value="${p}"`)),
    $("oPay").innerHTML);
  /* invalid adds first (no state change) */
  const invalidAdds = [
    ["", "Sugar", "200", "empty customer"], ["Test", "", "200", "empty item"],
    ["Test", "Sugar", "", "empty amount"], ["Test", "Sugar", "0", "zero amount"],
    ["Test", "Sugar", "-5", "negative amount"], ["Test", "Sugar", "12.5", "decimal amount"],
    ["Test", "Sugar", "100001", "amount too large"], ["Test", "Sugar", "abc", "non-numeric amount"]];
  for (const [cust, item, amt, label] of invalidAdds) {
    $("addOrderBox").open = true;
    $("oCust").value = cust; $("oItem").value = item; $("oAmt").value = amt; $("oPay").value = "Cash";
    A.touched.add("input:oCust"); A.touched.add("input:oItem");
    A.touched.add("input:oAmt"); A.touched.add("select:oPay");
    click($("addOrder")); await tick();
    const bb = await A.brief();
    check("orders", `add order rejected: ${label} (toast, still 5 orders)`,
      $("toast").textContent.length > 3 && bb.orders.length === 5,
      [$("toast").textContent, bb.orders.length]);
  }
  for (const pay of ["Cash", "UPI", "Credit"]) {
    $("addOrderBox").open = true;
    $("oCust").value = "Test Customer"; $("oItem").value = "Sugar 5kg";
    $("oAmt").value = "225"; $("oPay").value = pay;
    click($("addOrder")); await tick(); await tick();
    const bb = await A.brief();
    const added = bb.orders.find(o => o.customer === "Test Customer" && o.payment === pay);
    check("orders", `add order (${pay}): in list, inputs cleared, box closed, button live`,
      !!added && $("oCust").value === "" && $("oItem").value === "" && $("oAmt").value === "" &&
      $("addOrderBox").open === false && $("addOrder").disabled === false &&
      $("ordersList").innerHTML.includes("Test Customer"),
      [added, $("oCust").value, $("addOrderBox").open]);
    await resetApp(A);
    click(A.navBtn("orders")); await tick();
  }
  /* every status-button instance, isolated by reset */
  const statusCases = [
    ["o3", "delivered", 7150], ["o3", "cancelled", 4850],
    ["o4", "packing", 4850], ["o4", "cancelled", 4850],
    ["o5", "packing", 4850], ["o5", "cancelled", 4850]];
  for (const [oid, status, sales] of statusCases) {
    click(A.find("ordersList", e => e.dataset.order === oid && e.dataset.status === status));
    await tick(); await tick();
    const bb = await A.brief();
    const o = bb.orders.find(x => x.id === oid);
    check("orders", `${oid} -> ${status}: status set, sales ${sales}, stays on Orders`,
      o.status === status && bb.sales.today === sales && view() === "orders",
      [o, bb.sales.today, view()]);
    await resetApp(A);
    click(A.navBtn("orders")); await tick();
  }
  /* chain pending -> packing -> delivered counts sales once, then terminal */
  click(A.find("ordersList", e => e.dataset.order === "o4" && e.dataset.status === "packing"));
  await tick(); await tick();
  click(A.find("ordersList", e => e.dataset.order === "o4" && e.dataset.status === "delivered"));
  await tick(); await tick();
  let bb = await A.brief();
  check("orders", "o4 pack->deliver chain: sales +240 once, no more buttons for o4",
    bb.sales.today === 5090 && !orderBtns().some(x => x.dataset.order === "o4"),
    [bb.sales.today, orderBtns().map(x => x.dataset.order)]);
  click($("backOrders")); await tick();
  check("orders", "orders back -> home", view() === "home", view());
  await resetApp(A);

  /* ===== Credit book / udhaar rows + write credit ===== */
  click(A.homeBtn("creditbook")); await tick();
  click(A.find("creditDetail", e => e.dataset.action === "go" && e.dataset.go === "udhaar")); await tick();
  const riskRows = A.findAll("riskList", e => e.dataset.action === "customer");
  check("credit", "udhaar page: total/meta, 6 grouped customer rows (Mohan once)",
    view() === "udhaar" && $("udharTotal").textContent.includes("8,215") &&
    riskRows.length === 6 &&
    ($("riskList").innerHTML.match(/Mohan Yadav/g) || []).length === 1,
    [view(), $("udharTotal").textContent, riskRows.map(r => r.dataset.customer)]);
  for (let i = 0; i < riskRows.length; i++) {
    const cid = A.findAll("riskList", e => e.dataset.action === "customer")[i].dataset.customer;
    click(A.findAll("riskList", e => e.dataset.action === "customer")[i]); await tick();
    check("credit", `udhaar row ${cid} opens customer sheet`, sheetOpen() && view() === "udhaar",
      [sheetOpen(), cid]);
    closers[i % closers.length](); await tick();
    check("credit", `udhaar sheet close ${i} -> udhaar`, !sheetOpen() && view() === "udhaar",
      [sheetOpen(), view()]);
  }
  key(A.find("riskList", e => e.dataset.action === "customer"), "Enter"); await tick();
  check("credit", "Enter on udhaar row opens sheet", sheetOpen());
  key($("modal"), "Escape"); await tick();
  /* write credit: empty, invalid, English, Hindi, Enter key */
  $("entryText").value = ""; click($("addEntry")); await tick();
  check("credit", "write credit empty: toast, total unchanged",
    $("toast").textContent.length > 3 && $("udharTotal").textContent.includes("8,215"),
    $("toast").textContent);
  $("entryText").value = "Ramesh took flour"; click($("addEntry")); await tick(); await tick();
  check("credit", "write credit no amount: error toast, total unchanged, button live",
    $("toast").textContent.length > 3 && $("udharTotal").textContent.includes("8,215") &&
    $("addEntry").disabled === false, [$("toast").textContent, $("udharTotal").textContent]);
  $("entryText").value = "Ramesh took flour for 100, will pay in 5 days";
  A.touched.add("input:entryText");
  click($("addEntry")); await tick(); await tick();
  check("credit", "write credit English: total 8,315, input cleared",
    $("udharTotal").textContent.includes("8,315") && $("entryText").value === "",
    $("udharTotal").textContent);
  $("entryText").value = "रमेश ने 450 का आटा लिया, 5 दिन में देगा";
  key($("entryText"), "Enter"); await tick(); await tick();
  check("credit", "write credit Hindi via Enter key: total 8,765",
    $("udharTotal").textContent.includes("8,765"), $("udharTotal").textContent);
  click($("backUdhaar")); await tick();
  check("credit", "udhaar back -> credit book (not home)", view() === "creditbook", view());
  click(A.find("creditDetail", e => e.dataset.action === "back")); await tick();
  check("credit", "credit back -> home", view() === "home", view());
  await resetApp(A);

  /* ===== reminders: approve/reject EVERY draft, mark-paid EVERY entry ===== */
  async function openCustomerSheet(cid) {
    if (view() !== "creditbook") { click(A.homeBtn("creditbook")); await tick(); }
    click(A.find("creditDetail", e => e.dataset.action === "customer" && e.dataset.customer === cid));
    await tick();
  }
  for (const [ref, cid] of Object.entries(DRAFT_ENTRIES)) {
    await openCustomerSheet(cid);
    const btn = A.find("sheetBody", e => e.dataset.kind === "approve_reminder" && e.dataset.ref === ref);
    check("reminder", `${ref}: draft + Approve/Reject + never-auto text shown`,
      !!btn && !!A.find("sheetBody", e => e.dataset.kind === "reject_reminder" && e.dataset.ref === ref) &&
      /never/i.test($("sheetBody").innerHTML) && $("sheetBody").innerHTML.includes("draft"),
      [ref, $("sheetBody").innerHTML.slice(0, 160)]);
    click(btn); await tick(); await tick();
    bb = await A.brief();
    const risk = bb.risks.find(r => r.entry === ref);
    const logCodes = bb.log.map(l => l.code);
    check("reminder", `${ref} APPROVE: decided, draft hidden, sheet closed, NOT sent (log only)`,
      risk.reminder_state === "approved" && risk.draft === null && !sheetOpen() &&
      logCodes.includes("log_approve") &&
      !logCodes.some(c => /send|sent|whatsapp|sms/i.test(c)) &&
      /not actually sent|approved/i.test($("toast").textContent),
      [risk.reminder_state, logCodes, $("toast").textContent]);
    await openCustomerSheet(cid);
    check("reminder", `${ref}: reopened sheet shows decided note, no Approve button again`,
      !A.find("sheetBody", e => e.dataset.kind === "approve_reminder" && e.dataset.ref === ref) &&
      $("sheetBody").innerHTML.includes("already approved"), $("sheetBody").innerHTML.slice(0, 200));
    click($("closeModal")); await tick();
    await resetApp(A);
  }
  for (const [ref, cid] of Object.entries(DRAFT_ENTRIES)) {
    await openCustomerSheet(cid);
    click(A.find("sheetBody", e => e.dataset.kind === "reject_reminder" && e.dataset.ref === ref));
    await tick(); await tick();
    bb = await A.brief();
    const risk = bb.risks.find(r => r.entry === ref);
    check("reminder", `${ref} REJECT: decided, draft hidden, NOT sent`,
      risk.reminder_state === "rejected" && risk.draft === null && !sheetOpen() &&
      bb.log.map(l => l.code).includes("log_reject") &&
      !bb.log.some(l => /send|sent/i.test(l.code)),
      [risk.reminder_state, bb.log.map(l => l.code)]);
    await resetApp(A);
  }
  for (const [ref, [cid, amt]] of Object.entries(ALL_ENTRIES)) {
    await openCustomerSheet(cid);
    const btn = A.find("sheetBody", e => e.dataset.kind === "mark_paid" && e.dataset.ref === ref);
    check("reminder", `${ref}: Mark Paid button present`, !!btn, ref);
    click(btn); await tick(); await tick();
    bb = await A.brief();
    check("reminder", `${ref} MARK PAID: open credit ${8215 - amt}, entry gone, sheet closed`,
      bb.kpis.open_credit === 8215 - amt && !bb.risks.some(r => r.entry === ref) && !sheetOpen(),
      [bb.kpis.open_credit, ref]);
    await resetApp(A);
  }
  /* healthy entries: no draft, no approve/reject (nothing to send) */
  for (const cid of ["c2", "c6"]) {
    await openCustomerSheet(cid);
    check("reminder", `${cid} healthy: no reminder draft/buttons, Mark Paid only`,
      !A.find("sheetBody", e => e.dataset.kind === "approve_reminder") &&
      $("sheetBody").innerHTML.includes("no message needed"), $("sheetBody").innerHTML.slice(0, 200));
    click($("sheetBack")); await tick();
  }
  click(A.find("creditDetail", e => e.dataset.action === "back")); await tick();

  /* ===== bill scan: photo, text, add, duplicate, edit, invalid ===== */
  click($("billHome")); await tick();
  const billExample = ($("sheetBody").innerHTML.match(/<textarea id="billText"[^>]*>([^<]*)<\/textarea>/) || [])[1] || "";
  check("bill", "bill sheet: photo label+input, prefilled example, Add button",
    $("sheetBody").innerHTML.includes('for="billFile"') && billExample.includes("Flour 2") &&
    !!$("addBill").onclick && !!$("billFile").onchange, billExample);
  /* simulate browser: textarea value = its text content */
  $("billText").value = billExample;
  $("billFile").files = [{ name: "bill-photo.jpg" }];
  A.dispatch($("billFile"), "change"); A.touched.add("id:billFile"); await tick();
  check("bill", "photo chosen: file name + preview shown",
    $("billFileName").textContent === "bill-photo.jpg" &&
    $("billPreview").src === "blob:fake/bill-photo.jpg" &&
    $("billPreview").style.display === "block",
    [$("billFileName").textContent, $("billPreview").src]);
  click($("addBill")); await tick(); await tick();
  bb = await A.brief();
  check("bill", "Add stock from bill: flour 6, sugar 10, oil 9, result + total shown",
    bb.stock.find(x => x.sku === "flour10").stock === 6 &&
    bb.stock.find(x => x.sku === "sugar").stock === 10 &&
    bb.stock.find(x => x.sku === "oil1").stock === 9 &&
    $("billResult").innerHTML.includes("2,520") && $("addBill").disabled === false,
    [bb.stock.map(x => x.sku + ":" + x.stock), $("billResult").innerHTML.slice(0, 160)]);
  click($("addBill")); await tick(); await tick();
  bb = await A.brief();
  check("bill", "same bill again (double-tap): duplicate, stock unchanged",
    bb.stock.find(x => x.sku === "flour10").stock === 6 &&
    /already|duplicate/i.test($("toast").textContent + $("billResult").innerHTML),
    [$("toast").textContent, $("billResult").innerHTML.slice(0, 160)]);
  $("billText").value = "Rice 1 × 1750";
  A.dispatch($("billText"), "input"); A.touched.add("id:billText"); await tick();
  click($("addBill")); await tick(); await tick();
  check("bill", "edited bill text: new bill adds rice 3->4",
    (await stockOf(A, "rice25")) === 4, await stockOf(A, "rice25"));
  for (const bad of ["", "Flour -2 x 450", "Flour 0 x 450", "Flour 2.5 x 450", "just words"]) {
    $("billText").value = bad;
    A.dispatch($("billText"), "input"); await tick();
    click($("addBill")); await tick(); await tick();
    check("bill", `invalid bill rejected: ${JSON.stringify(bad)} (toast, flour still 6, button live)`,
      $("toast").textContent.length > 3 && (await stockOf(A, "flour10")) === 6 &&
      $("addBill").disabled === false, [$("toast").textContent, bad]);
  }
  click($("sheetBack")); await tick();
  check("bill", "bill sheet back -> home", !sheetOpen() && view() === "home");
  await resetApp(A);

  /* ===== hardware back / forward + sandboxed frame ===== */
  click(A.homeBtn("creditbook")); await tick();
  click(A.find("creditDetail", e => e.dataset.action === "customer")); await tick();
  check("nav", "deep state: credit book + customer sheet", sheetOpen() && view() === "creditbook");
  A.hist.back(); await tick();
  check("nav", "hardware back closes sheet -> credit book", !sheetOpen() && view() === "creditbook",
    [sheetOpen(), view()]);
  A.hist.back(); await tick();
  check("nav", "hardware back -> home", view() === "home" && !sheetOpen(), view());
  A.hist.forward(); await tick();
  check("nav", "hardware forward is harmless (stale entry ignored)", view() === "home", view());
  click(A.homeBtn("sale")); await tick();
  click(A.find("saleDetail", e => e.dataset.action === "back")); await tick();
  A.hist.back(); await tick();
  check("nav", "in-app back then extra hardware back: still home, no break",
    view() === "home" && !sheetOpen(), view());
  const B = loadApp({ historyThrows: true, framed: true }); await tick();
  let sandboxOk = true;
  for (let i = 0; i < 3; i++) {
    B.click(B.homeBtn("low")); await tick();
    if (B.view() !== "low") sandboxOk = false;
    B.click(B.find("lowDetail", e => e.dataset.action === "stock-item")); await tick();
    if (!B.sheetOpen()) sandboxOk = false;
    B.click(B.$("sheetBack")); await tick();
    if (B.sheetOpen() || B.view() !== "low") sandboxOk = false;
    B.click(B.find("lowDetail", e => e.dataset.action === "back")); await tick();
    if (B.view() !== "home") sandboxOk = false;
  }
  check("nav", "sandboxed iframe (pushState throws): open/sheet/back x3 still works",
    sandboxOk, B.view());

  /* ===== language pills: every pill from the visible bar ===== */
  const LANG_GREET = { en: "Hello, Sharma", hi: "नमस्ते, शर्मा जी", te: "నమస్కారం",
    ta: "வணக்கம்", bn: "নমস্কার", mr: "नमस्कार" };
  for (const lg of LANGS) {
    await resetApp(A);
    check("language", `bar visible before choosing (${lg} next)`,
      !body.classList.contains("lang-chosen") && !!A.langBtn(lg));
    click(A.langBtn(lg)); await tick(); await tick();
    const greet = $("greet").innerHTML;
    check("language", `pill ${lg}: greeting in ${lg}, bar disappears, toast, home kept`,
      greet.includes(LANG_GREET[lg]) && body.classList.contains("lang-chosen") &&
      view() === "home" && $("toast").textContent.length > 2,
      [greet, body.classList.contains("lang-chosen"), view()]);
    if (lg === "hi")
      check("language", "Hindi total Devanagari: home buttons + nav, zero English/Hinglish",
        $("homeCards").innerHTML.includes("आज की बिक्री") &&
        $("homeCards").innerHTML.includes("कम स्टॉक") &&
        $("homeCards").innerHTML.includes("उधार खाता") &&
        $("bottomNav").innerHTML.includes("घर") && !$("bottomNav").innerHTML.includes("Home") &&
        !/Atta|Kam Stock|Today/.test($("homeCards").innerHTML),
        $("homeCards").innerHTML.slice(0, 200));
    /* whole-page purity incl. customer sheet, bill sheet, mic banner */
    click(A.homeBtn("creditbook")); await tick();
    click(A.find("creditDetail", e => e.dataset.action === "customer" && e.dataset.customer === "c5"));
    await tick();
    const custSheet = $("sheetBody").innerHTML;
    const custAria = A.findAll("sheetBody", e => e._attrs["aria-label"]).map(e => e._attrs["aria-label"]).join(" ");
    click($("closeModal")); await tick();
    click(A.find("creditDetail", e => e.dataset.action === "back")); await tick();
    click($("billHome")); await tick();
    const billSheet = $("sheetBody").innerHTML;
    click($("sheetBack")); await tick();
    A.ctx.__voice.showMicError("micDenied", "micBlockedFix", "NotAllowedError");
    const banner = $("micError").innerHTML;
    A.ctx.__voice.hideMicError();
    const pur = purityRendered(A, lg);
    const sheetPur = lg === "en"
      ? !/[\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f]/.test(textOf(custSheet + billSheet + banner))
      : nativeOnly(lg, custSheet) && nativeOnly(lg, billSheet) &&
        nativeOnly(lg, banner) && nativeOnly(lg, custAria);
    check("language", `${lg}: WHOLE page native-script only (incl sheets/banner/alts/aria)`,
      pur.ok && sheetPur, [pur.bad, textOf(custSheet + billSheet + banner).slice(0, 120)]);
    check("language", `${lg}: detail back labels localized + working`,
      await (async () => {
        click(A.homeBtn("sale")); await tick();
        const backBtn = A.find("saleDetail", e => e.dataset.action === "back");
        const labelOk = lg === "en" ? $("saleDetail").innerHTML.includes("Back")
          : nativeOnly(lg, backBtn._text + " " + ($("saleDetail").innerHTML.match(/← ([^<]+)</) || [])[1]);
        click(backBtn); await tick();
        return labelOk && view() === "home";
      })(), lg);
  }
  /* profile language select: every option, stays on Profile */
  await resetApp(A);
  click($("avatarBtn")); await tick();
  for (const lg of LANGS) {
    $("profileLang").value = lg;
    A.dispatch($("profileLang"), "change"); A.touched.add("select:profileLang:" + lg);
    await tick(); await tick();
    check("language", `Profile select ${lg}: stays on Profile, greeting ${lg}, back label localized`,
      view() === "profile" && $("greet").innerHTML.includes(LANG_GREET[lg]) &&
      (lg === "en" ? $("backProfile").textContent.includes("Back")
                   : nativeOnly(lg, $("backProfile").textContent)),
      [view(), $("greet").innerHTML, $("backProfile").textContent]);
  }
  click($("backProfile")); await tick();
  check("language", "back from Profile after language changes -> home", view() === "home", view());
  await resetApp(A, "language");

  /* ===== voice picker scoring (human-like, never silent robot) ===== */
  const pick = A.ctx.__voice.pickVoiceFor, score = A.ctx.__voice.scoreVoice;
  const NAMED = { en: ["Neerja", "Prabhat", "en-IN"], hi: ["Swara", "Madhur", "hi-IN"],
    te: ["Shruti", "Mohan", "te-IN"], ta: ["Pallavi", "Valluvar", "ta-IN"],
    bn: ["Tanishaa", "Bashkar", "bn-IN"], mr: ["Aarohi", "Manohar", "mr-IN"] };
  let vtag = 0;
  for (const lg of LANGS) {
    const [first, second, loc] = NAMED[lg]; vtag++;
    const vFirst = { name: `Microsoft ${first} Online (Natural) v${vtag}`, lang: loc };
    const vSecond = { name: `Microsoft ${second} Online (Natural) v${vtag}`, lang: loc };
    const vGeneric = { name: `Microsoft Generic Online (Natural) v${vtag}`, lang: loc };
    const vPlain = { name: `Plain Voice v${vtag}`, lang: loc };
    check("voice-picker", `${lg}: named natural ${first} beats ${second}/generic/plain`,
      pick(lg, [vPlain, vGeneric, vSecond, vFirst]).name === vFirst.name &&
      score(vFirst, lg) > score(vSecond, lg) && score(vSecond, lg) > score(vGeneric, lg),
      [score(vFirst, lg), score(vSecond, lg), score(vGeneric, lg), score(vPlain, lg)]);
    check("voice-picker", `${lg}: robotic-only -> null (no silent robot), wrong-lang -> null`,
      pick(lg, [{ name: `eSpeak Voice v${vtag}`, lang: loc },
                { name: `Microsoft Hemant Desktop v${vtag}`, lang: loc }]) === null &&
      pick(lg, [{ name: `Microsoft ${first} Online (Natural) w${vtag}`, lang: "fr-FR" }]) === null &&
      score({ name: "x", lang: "fr-FR" }, lg) === -1);
  }
  check("voice-picker", "en: Neerja en-IN beats Aria en-US; Zira alone -> null",
    pick("en", [{ name: "Microsoft Aria Online (Natural) z1", lang: "en-US" },
      { name: "Microsoft Neerja Online (Natural) z1", lang: "en-IN" }]).name.includes("Neerja") &&
    pick("en", [{ name: "Microsoft Zira z1", lang: "en-US" }]) === null);
  const keep1 = pick("hi", [{ name: "Microsoft Swara Online (Natural) keep", lang: "hi-IN" }]);
  const keep2 = pick("hi", [{ name: "Microsoft Madhur Online (Natural) keep", lang: "hi-IN" },
    { name: "Microsoft Swara Online (Natural) keep", lang: "hi-IN" }]);
  check("voice-picker", "one consistent voice per language (kept across calls)",
    keep1.name === keep2.name, [keep1.name, keep2.name]);
  check("voice-picker", "spokenText/split/chunk: rupees, %, decimals, <=12-word chunks",
    A.ctx.__voice.spokenText("₹4,850, 12% more") === "4850 rupees, 12 percent more" &&
    A.ctx.__voice.chunkForSpeech("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.")
      .every(c => c.split(/\s+/).length <= 12) &&
    A.ctx.__voice.splitSentences("Milk 500 ml. Only 2 left.").length === 2);

  /* ===== typing fallback in every language (reply + spoken voice) ===== */
  const SALES_CMD = { en: "Today's sales", hi: "आज की बिक्री", te: "ఈరోజు అమ్మకాలు",
    ta: "இன்றைய விற்பனை", bn: "আজকের বিক্রি", mr: "आजची विक्री" };
  const LOCALE = { en: "en-IN", hi: "hi-IN", te: "te-IN", ta: "ta-IN", bn: "bn-IN", mr: "mr-IN" };
  click($("avatarBtn")); await tick();
  for (const lg of LANGS) {
    $("profileLang").value = lg;
    A.dispatch($("profileLang"), "change"); await tick();
    click($("backProfile")); await tick();
    body.classList.add("show-fallback");
    A.spoken.length = 0;
    $("cmd").value = SALES_CMD[lg];
    A.touched.add("input:cmd");
    click($("sendCmd")); await tick(); await tick(); await tick();
    const replyHtml = $("reply").innerHTML;
    const utter = A.spoken.slice();
    check("voice-typing", `${lg}: typed sales -> reply 4,850 in script + spoken ${LOCALE[lg]} rate .93 pitch 1`,
      replyHtml.includes("4,850") &&
      (lg === "en" ? !HINGLISH.test(textOf(replyHtml)) : nativeOnly(lg, replyHtml)) &&
      utter.length >= 1 && utter.every(u => u.lang === LOCALE[lg] && u.rate === 0.93 && u.pitch === 1.0) &&
      utter[0].voice && utter[0].voice.name.includes(NAMED[lg][0]) &&
      utter.every(u => u.text.split(/\s+/).length <= 12),
      [replyHtml.slice(0, 140), utter.map(u => [u.text, u.lang, u.voice && u.voice.name])]);
    await A.finishSpeech();
    check("voice-typing", `${lg}: speech ends -> idle (typing does not restart listening)`,
      A.ctx.__voice.state() === "idle" && A.ctx.__voice.convo() === false,
      A.ctx.__voice.state());
    click($("avatarBtn")); await tick();
  }
  click($("backProfile")); await tick();
  await resetApp(A);

  /* quick chips, Enter key, empty command, speak toggle, listen line */
  body.classList.add("show-fallback");
  for (const q of ["qSales", "qLow", "qUdhar"]) {
    A.spoken.length = 0;
    click(A.quickBtn(q)); await tick(); await tick(); await tick();
    check("voice-typing", `quick chip ${q} -> reply rendered`,
      $("reply").style.display === "block" && $("reply").innerHTML.length > 10,
      $("reply").innerHTML.slice(0, 140));
    await A.finishSpeech();
  }
  $("cmd").value = "low stock";
  key($("cmd"), "Enter"); await tick(); await tick(); await tick();
  check("voice-typing", "Enter in text box sends command",
    $("reply").innerHTML.toLowerCase().includes("stock"), $("reply").innerHTML.slice(0, 140));
  await A.finishSpeech();
  $("cmd").value = "   "; click($("sendCmd")); await tick();
  check("voice-typing", "empty command -> toast, no crash", $("toast").textContent.length > 3,
    $("toast").textContent);
  /* speak toggle off = text only; on = spoken (native checkbox simulated) */
  $("speakToggle").checked = false; A.touched.add("id:speakToggle");
  A.spoken.length = 0;
  $("cmd").value = "Today's sales"; click($("sendCmd"));
  await tick(); await tick(); await tick();
  check("voice-typing", "voice-reply toggle OFF: reply text, nothing spoken",
    $("reply").innerHTML.includes("4,850") && A.spoken.length === 0, A.spoken.length);
  $("speakToggle").checked = true;
  $("cmd").value = "Today's sales"; click($("sendCmd"));
  await tick(); await tick(); await tick();
  check("voice-typing", "voice-reply toggle ON: spoken again", A.spoken.length >= 1, A.spoken.length);
  await A.finishSpeech();
  body.classList.remove("show-fallback");
  click($("listenWrap")); await tick();
  check("voice-typing", "tap listening line -> typing box opens",
    body.classList.contains("show-fallback"));
  body.classList.remove("show-fallback");
  key($("listenWrap"), "Enter"); await tick();
  check("voice-typing", "Enter on listening line -> typing opens",
    body.classList.contains("show-fallback"));
  body.classList.remove("show-fallback");
  key($("listenWrap"), " "); await tick();
  check("voice-typing", "Space on listening line -> typing opens",
    body.classList.contains("show-fallback"));
  await resetApp(A);

  /* ===== mic conversation: permission first, transcript->reply->listen again ===== */
  async function conversation(lg, transcript, replyNeedle, voiceName) {
    if (lg !== "en") {
      click($("avatarBtn")); await tick();
      $("profileLang").value = lg;
      A.dispatch($("profileLang"), "change"); await tick();
      click($("backProfile")); await tick();
    }
    A.events.length = 0; A.srInstances.length = 0; A.spoken.length = 0;
    A.ctx.__voice.micGranted = false;
    A.ctx.navigator = { mediaDevices: { getUserMedia: async () => {
        A.events.push("gum"); return { getTracks: () => [{ stop() {} }] }; } },
      clipboard: { writeText: async t => { A.copied.push(t); } } };
    click($("mic")); await tick(); await tick();
    const sr1 = A.srInstances[0];
    check("mic", `${lg}: mic tap asks getUserMedia FIRST, then recognition (${LOCALE[lg]})`,
      A.events[0] === "gum" && A.events.includes("sr-start") &&
      A.events.indexOf("gum") < A.events.indexOf("sr-start") &&
      !!sr1 && sr1.started && sr1.lang === LOCALE[lg] &&
      A.ctx.__voice.state() === "listening" && $("stopVoice").classList.contains("on") &&
      $("recDot").hidden === false && !$("micError").classList.contains("on"),
      [A.events, sr1 && sr1.lang, A.ctx.__voice.state()]);
    sr1.onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript } }] });
    check("mic", `${lg}: interim transcript shown + in text box`,
      $("reply").innerHTML.replace(/&#39;/g, "'").includes(transcript) && $("cmd").value === transcript,
      [$("reply").innerHTML.slice(0, 120), $("cmd").value]);
    sr1.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });
    sr1.onend(); await tick(); await tick(); await tick();
    check("mic", `${lg}: final transcript -> reply + spoken (${voiceName})`,
      $("reply").innerHTML.includes("🎤") && $("reply").innerHTML.includes(replyNeedle) &&
      A.spoken.length >= 1 && A.spoken[0].voice.name.includes(voiceName) &&
      A.spoken.every(u => u.lang === LOCALE[lg] && u.rate === 0.93 && u.pitch === 1.0) &&
      A.ctx.__voice.state() === "speaking",
      [$("reply").innerHTML.slice(0, 160), A.spoken.map(u => u.text), A.ctx.__voice.state()]);
    await A.finishSpeech(); await sleep(380); await tick();
    check("mic", `${lg}: after spoken reply it LISTENS AGAIN (turn 2)`,
      A.srInstances.length === 2 && A.srInstances[1].started &&
      A.ctx.__voice.state() === "listening" && A.ctx.__voice.convo() === true,
      [A.srInstances.length, A.ctx.__voice.state()]);
    const sr2 = A.srInstances[1];
    sr2.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });
    sr2.onend(); await tick(); await tick(); await tick();
    check("mic", `${lg}: second turn answered too`,
      $("reply").innerHTML.includes(replyNeedle) && A.ctx.__voice.state() === "speaking",
      $("reply").innerHTML.slice(0, 140));
    await A.finishSpeech(); await sleep(380); await tick();
    const cancelsBefore = A.cancelCalls;
    click($("stopVoice")); await tick();
    check("mic", `${lg}: Stop button stops listening+TTS, conversation off, idle`,
      A.ctx.__voice.state() === "idle" && A.ctx.__voice.convo() === false &&
      A.srInstances[2] && A.srInstances[2].aborted === true &&
      $("recDot").hidden === true && !$("stopVoice").classList.contains("on"),
      [A.ctx.__voice.state(), A.cancelCalls - cancelsBefore]);
    await resetApp(A);
  }
  await conversation("en", "Today's sales", "4,850", "Neerja");
  await conversation("hi", "आज की बिक्री", "4,850", "Swara");

  /* stop variants: mic tap while listening / speaking; stop after final */
  async function startMic() {
    A.srInstances.length = 0; A.spoken.length = 0;
    A.ctx.__voice.micGranted = true;
    click($("mic")); await tick(); await tick();
    return A.srInstances[A.srInstances.length - 1];
  }
  let sr = await startMic();
  click($("mic")); await tick();
  check("mic-stop", "mic tap while listening stops (idle, aborted)",
    A.ctx.__voice.state() === "idle" && sr.aborted === true && A.ctx.__voice.convo() === false,
    A.ctx.__voice.state());
  sr = await startMic();
  sr.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Today's sales" } }] });
  sr.onend(); await tick(); await tick(); await tick();
  const speakingNow = A.ctx.__voice.state() === "speaking";
  click($("mic")); await tick();
  check("mic-stop", "mic tap while speaking stops TTS (idle, convo off)",
    speakingNow && A.ctx.__voice.state() === "idle" && A.ctx.__voice.convo() === false,
    [speakingNow, A.ctx.__voice.state()]);
  for (const how of ["stopBtn", "micTap", "langSwitch"]) {
    sr = await startMic();
    sr.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Today's sales" } }] });
    if (how === "stopBtn") click($("stopVoice"));
    else if (how === "micTap") click($("mic"));
    else { click($("avatarBtn")); await tick();
      $("profileLang").value = "hi"; A.dispatch($("profileLang"), "change"); await tick();
      click($("backProfile")); await tick(); }
    sr.onend(); await tick(); await tick();
    check("mic-stop", `stop after final transcript (${how}): nothing sent, nothing spoken`,
      A.spoken.length === 0 && !$("reply").innerHTML.includes("4,850") &&
      A.ctx.__voice.state() === "idle" && A.ctx.__voice.convo() === false,
      [A.spoken.map(u => u.text), $("reply").innerHTML.slice(0, 100), A.ctx.__voice.state()]);
    await resetApp(A);
  }

  /* ===== mic denied / error banners + typing fallback ===== */
  const gumError = name => ({ mediaDevices: { getUserMedia: async () => {
      const e = new Error(name); e.name = name; throw e; } },
    clipboard: { writeText: async t => { A.copied.push(t); } } });
  async function micDeniedCase(label, setup, expectInBanner, forbidInBanner) {
    await resetApp(A);
    setup();
    A.ctx.__voice.micGranted = false;
    A.srInstances.length = 0;
    click($("mic")); await tick(); await tick();
    const banner = $("micError").innerHTML;
    check("mic-denied", `${label}: honest banner + typing fallback, no fake listening`,
      $("micError").classList.contains("on") && banner.length > 15 &&
      expectInBanner.every(x => banner.includes(x)) &&
      (forbidInBanner || []).every(x => !banner.includes(x)) &&
      body.classList.contains("show-fallback") &&
      A.ctx.__voice.state() === "idle" && A.srInstances.length === 0,
      banner.slice(0, 200));
    $("cmd").value = "Today's sales"; click($("sendCmd"));
    await tick(); await tick(); await tick();
    check("mic-denied", `${label}: typing fallback answers after denial`,
      $("reply").innerHTML.includes("4,850"), $("reply").innerHTML.slice(0, 120));
    await A.finishSpeech();
    A.ctx.top = A.ctx; A.ctx.isSecureContext = true;
    A.ctx.location = { href: "https://localhost/demo-standalone.html" };
    A.ctx.SpeechRecognition = A.ctx.SpeechRecognition || class { start() {} abort() {} };
  }
  await micDeniedCase("denied top-level HTTPS", () => {
    A.ctx.navigator = gumError("NotAllowedError");
  }, ["permission", "address bar"], ["NotAllowedError"]);
  await micDeniedCase("no microphone device", () => {
    A.ctx.navigator = gumError("NotFoundError");
  }, [], ["NotFoundError"]);
  await micDeniedCase("microphone busy", () => {
    A.ctx.navigator = gumError("NotReadableError");
  }, [], ["NotReadableError"]);
  await micDeniedCase("insecure address", () => {
    A.ctx.isSecureContext = false;
    A.ctx.navigator = gumError("NotAllowedError");
  }, ["secure"], []);
  /* unsupported recognition */
  await resetApp(A);
  const savedSR = A.ctx.SpeechRecognition;
  delete A.ctx.SpeechRecognition; delete A.ctx.webkitSpeechRecognition;
  click($("mic")); await tick(); await tick();
  check("mic-denied", "unsupported browser: banner + fallback, no fake listening",
    $("micError").classList.contains("on") && body.classList.contains("show-fallback") &&
    A.ctx.__voice.state() === "idle" &&
    !$("micError").innerHTML.includes("speech-recognition-unsupported"),
    $("micError").innerHTML.slice(0, 200));
  A.ctx.SpeechRecognition = savedSR;
  /* iframe with real https address: open-full-screen + copy-link buttons */
  await resetApp(A);
  A.ctx.top = {};
  A.ctx.location = { href: "https://example.com/demo-standalone.html" };
  A.ctx.navigator = gumError("NotAllowedError");
  A.ctx.__voice.micGranted = false;
  click($("mic")); await tick(); await tick();
  const openBtn = $("micError").querySelector("#micOpenFullBtn");
  const copyBtn = $("micError").querySelector("#micCopyLinkBtn");
  check("mic-denied", "iframe (https): banner explains frame + offers open/copy buttons",
    $("micError").classList.contains("on") && !!openBtn && !!copyBtn &&
    /window|frame/i.test($("micError").innerHTML), $("micError").innerHTML.slice(0, 220));
  if (openBtn) { A.touched.add("id:micOpenFullBtn"); openBtn.click(); await tick(); }
  check("mic-denied", "open-full-screen button opens page top-level",
    A.opened.includes("https://example.com/demo-standalone.html"), A.opened);
  if (copyBtn) { A.touched.add("id:micCopyLinkBtn"); copyBtn.click(); await tick(); await tick(); }
  check("mic-denied", "copy-link button copies page address + toast",
    A.copied.includes("https://example.com/demo-standalone.html") &&
    $("toast").textContent.length > 3, [A.copied, $("toast").textContent]);
  A.ctx.top = A.ctx;
  A.ctx.location = { href: "https://localhost/demo-standalone.html" };
  /* iframe blob:/srcdoc: manual instruction, NO dead buttons */
  await resetApp(A);
  A.ctx.top = {};
  A.ctx.location = { href: "blob:https://artifact.example/1234" };
  A.ctx.navigator = gumError("NotAllowedError");
  A.ctx.__voice.micGranted = false;
  click($("mic")); await tick(); await tick();
  check("mic-denied", "iframe (blob): manual instruction only, no dead open button",
    $("micError").classList.contains("on") &&
    !$("micError").innerHTML.includes("micOpenFullBtn") &&
    !$("micError").innerHTML.includes("button below"),
    $("micError").innerHTML.slice(0, 220));
  A.ctx.top = A.ctx;
  A.ctx.location = { href: "https://localhost/demo-standalone.html" };
  await resetApp(A);

  /* recognition errors after grant */
  for (const [code, label] of [["not-allowed", "SR not-allowed"],
      ["audio-capture", "SR no device"], ["network", "SR network"],
      ["language-not-supported", "SR language unsupported"]]) {
    A.ctx.__voice.micGranted = true;
    A.srInstances.length = 0;
    click($("mic")); await tick(); await tick();
    const inst = A.srInstances[0];
    inst.onerror({ error: code }); inst.onend(); await tick();
    check("mic-denied", `${label}: banner + fallback + idle, raw code not shown`,
      $("micError").classList.contains("on") && !$("micError").innerHTML.includes(code) &&
      body.classList.contains("show-fallback") && A.ctx.__voice.state() === "idle",
      $("micError").innerHTML.slice(0, 200));
    await resetApp(A);
  }
  /* no-speech: auto-restart listening, then stop cleanly */
  A.ctx.__voice.micGranted = true;
  A.srInstances.length = 0;
  click($("mic")); await tick(); await tick();
  A.srInstances[0].onerror({ error: "no-speech" });
  A.srInstances[0].onend();
  await sleep(380); await tick();
  check("mic", "no-speech: listening restarts automatically",
    A.srInstances.length === 2 && A.srInstances[1].started &&
    A.ctx.__voice.state() === "listening", [A.srInstances.length, A.ctx.__voice.state()]);
  click($("stopVoice")); await tick();
  check("mic", "stop after no-speech restart: idle", A.ctx.__voice.state() === "idle");

  /* no natural voice on device for a language: honest note, text stays */
  click($("avatarBtn")); await tick();
  $("profileLang").value = "te";
  A.dispatch($("profileLang"), "change"); await tick();
  click($("backProfile")); await tick();
  const savedVoices = A.voices.splice(0, A.voices.length,
    { name: "eSpeak Telugu", lang: "te-IN" });
  body.classList.add("show-fallback");
  A.spoken.length = 0;
  $("cmd").value = SALES_CMD.te; click($("sendCmd"));
  for (let i = 0; i < 16 && !$("reply").innerHTML.includes("voicenote"); i++) await sleep(250);
  check("mic", "no natural Telugu voice: honest note, reply text stays, robot NOT used",
    A.spoken.length === 0 && $("reply").innerHTML.includes("voicenote") &&
    $("reply").innerHTML.includes("4,850") && A.ctx.__voice.state() === "idle",
    [A.spoken.length, $("reply").innerHTML.slice(0, 200)]);
  A.voices.splice(0, A.voices.length, ...savedVoices);
  await resetApp(A);

  /* ===== manual + Add in every section ===== */
  click(A.homeBtn("sale")); await tick();
  check("add", "+ Add sale button on sale detail",
    !!A.find("saleDetail", e => e.dataset.action === "add-open" && e.dataset.kind === "sale"));
  click(A.find("saleDetail", e => e.dataset.action === "add-open")); await tick();
  check("add", "sale form opens", sheetOpen() &&
    $("sheetBody").innerHTML.includes('id="addAmount"'), $("sheetBody").innerHTML.slice(0, 160));
  $("addAmount").value = "0";
  click(A.find("sheetBody", e => e.dataset.action === "add-save")); await tick();
  check("add", "sale invalid refused in place, total unchanged",
    sheetOpen() && (await A.brief()).sales.today === 4850, $("addErr").textContent);
  click(A.find("sheetBody", e => e.dataset.action === "add-cancel")); await tick();
  check("add", "sale cancel closes, nothing changed",
    !sheetOpen() && (await A.brief()).sales.today === 4850);
  click(A.find("saleDetail", e => e.dataset.action === "add-open")); await tick();
  $("addItem").value = "sugar"; $("addAmount").value = "1200"; $("addCustomer").value = "Priya";
  click(A.find("sheetBody", e => e.dataset.action === "add-save")); await tick(); await tick();
  check("add", "sale valid: 4850 -> 6050, detail + home update",
    !sheetOpen() && (await A.brief()).sales.today === 6050 &&
    $("saleDetail").innerHTML.includes("₹6,050") &&
    $("homeCards").innerHTML.includes("₹6,050"), (await A.brief()).sales);
  click(A.find("saleDetail", e => e.dataset.action === "back")); await tick();

  click(A.homeBtn("creditbook")); await tick();
  check("add", "+ Add credit button on credit book",
    !!A.find("creditDetail", e => e.dataset.action === "add-open" && e.dataset.kind === "credit"));
  click(A.find("creditDetail", e => e.dataset.action === "add-open")); await tick();
  $("addName").value = "Ramesh Kumar"; $("addAmount").value = "500"; $("addItem").value = "atta";
  click(A.find("sheetBody", e => e.dataset.action === "add-save")); await tick(); await tick();
  bb = await A.brief();
  check("add", "credit valid: 8215 -> 8715, Kumar separate from Gupta",
    bb.kpis.open_credit === 8715 &&
    bb.credit_customers.some(g => g.customer === "Ramesh Kumar" && g.total === 500) &&
    bb.credit_customers.find(g => g.customer === "Ramesh Gupta").total === 1075, bb.kpis);
  click(A.find("creditDetail", e => e.dataset.action === "back")); await tick();

  click(A.navBtn("stock")); await tick();
  check("add", "+ Add stock button on stock section",
    $("addStockBtn").textContent.includes("+ Add"), $("addStockBtn").textContent);
  $("addStockBtn").dataset = { action: "add-open", kind: "stock" };
  click($("addStockBtn")); await tick();
  $("addProduct").value = "sugar"; $("addQty").value = "10"; $("addPrice").value = "";
  click(A.find("sheetBody", e => e.dataset.action === "add-save")); await tick(); await tick();
  check("add", "stock valid: sugar 6 -> 16", (await stockOf(A, "sugar")) === 16);
  click($("backStock")); await tick();

  click(A.navBtn("orders")); await tick();
  check("add", "+ Add order button on orders section",
    $("addOrderBtn").textContent.includes("+ Add"), $("addOrderBtn").textContent);
  $("addOrderBtn").dataset = { action: "add-open", kind: "order" };
  click($("addOrderBtn")); await tick();
  $("addCustomer").value = "Priya"; $("addItem").value = "atta"; $("addAmount").value = "450";
  click(A.find("sheetBody", e => e.dataset.action === "add-save")); await tick(); await tick();
  bb = await A.brief();
  check("add", "order valid: 5 -> 6 orders, Priya on top",
    bb.orders.length === 6 && bb.orders[0].customer === "Priya", bb.orders.length);
  click($("backOrders")); await tick();

  /* udhaar section + Add button (inventory) */
  click(A.homeBtn("creditbook")); await tick();
  click(A.find("creditDetail", e => e.dataset.action === "go" && e.dataset.go === "udhaar"));
  await tick();
  check("add", "+ Add credit button on udhaar section",
    $("addCreditBtn").textContent.includes("+ Add"), $("addCreditBtn").textContent);
  $("addCreditBtn").dataset = { action: "add-open", kind: "credit" };
  click($("addCreditBtn")); await tick();
  check("add", "udhaar Add form opens", sheetOpen());
  click(A.find("sheetBody", e => e.dataset.action === "add-cancel")); await tick();
  click($("backUdhaar")); await tick();
  click(A.find("creditDetail", e => e.dataset.action === "back")); await tick();
  await resetApp(A);

  /* ===== reset from a dirty state ===== */
  click($("avatarBtn")); await tick();
  $("profileLang").value = "hi";
  A.dispatch($("profileLang"), "change"); await tick();
  click($("backProfile")); await tick();
  click(A.navBtn("stock")); await tick();
  $("budget").value = "15000"; A.dispatch($("budget"), "input"); await tick(); await tick();
  $("stockMoreBox").open = true; $("auditBox").open = true; $("addOrderBox").open = true;
  click($("festToggle")); await tick(); await tick();
  body.classList.add("show-fallback");
  $("cmd").value = "dirty"; $("entryText").value = "dirty";
  $("oCust").value = "dirty"; $("speakToggle").checked = false;
  click(A.navBtn("profile")); await tick();
  click($("resetBtn")); await tick(); await tick();
  bb = await A.brief();
  check("reset", "dirty reset: English primary, bar back, budget 6000, seed data, home",
    view() === "home" && !sheetOpen() && $("greet").innerHTML.includes("Hello, Sharma") &&
    !body.classList.contains("lang-chosen") && !body.classList.contains("show-fallback") &&
    String($("budget").value) === "6000" && bb.kpis.open_credit === 8215 &&
    bb.sales.today === 4850 && !bb.festival_mode &&
    Object.entries(SEED_STOCK).every(([sku, n]) =>
      bb.stock.find(x => x.sku === sku).stock === n) &&
    bb.orders.length === 5 && $("scenNote").textContent === "",
    [view(), $("budget").value, bb.kpis, bb.sales]);
  check("reset", "dirty reset: details closed, inputs cleared, toggle on, button live",
    $("stockMoreBox").open === false && $("auditBox").open === false &&
    $("addOrderBox").open === false && $("cmd").value === "" &&
    $("entryText").value === "" && $("oCust").value === "" &&
    $("speakToggle").checked === true && $("resetBtn").disabled === false &&
    $("toast").textContent.length > 3, $("toast").textContent);

  /* ===== coverage: every touchable element was touched this pass ===== */
  const EXPECTED_TOUCHED = [
    "id:bell", "id:avatarBtn", "id:mic", "id:stopVoice", "id:sendCmd", "id:listenWrap",
    "id:speakToggle", "id:festCard", "id:billHome", "id:billCard", "id:backUdhaar",
    "id:backOrders", "id:backStock", "id:backProfile", "id:sheetBack", "id:closeModal",
    "id:modal", "id:profileAvatar", "id:resetBtn", "id:addEntry", "id:addOrder",
    "id:addBill", "id:billFile", "id:billText", "id:budget", "id:festToggle",
    "id:micOpenFullBtn", "id:micCopyLinkBtn",
    "go:sale", "go:low", "go:creditbook", "go:stock", "go:udhaar", "detail-back",
    "stock-adj:1", "stock-adj:-1",
    ...LANGS.map(l => "lang:" + l),
    ...["home", "orders", "stock", "profile"].map(v => "nav:" + v),
    ...["qSales", "qLow", "qUdhar"].map(q => "quick:" + q),
    ...CUSTOMERS.map(c => "customer:" + c),
    ...Object.keys(SEED_STOCK).map(s => "stock-item:" + s),
    ...Object.keys(DRAFT_ENTRIES).map(r => "act:approve_reminder:" + r),
    ...Object.keys(DRAFT_ENTRIES).map(r => "act:reject_reminder:" + r),
    ...Object.keys(ALL_ENTRIES).map(r => "act:mark_paid:" + r),
    "order:o3:delivered", "order:o3:cancelled", "order:o4:packing",
    ...["credit", "sale", "stock", "order"].map(k => "add-open:" + k),
    ...["credit", "sale", "stock", "order"].map(k => "add-save:" + k),
    "add-cancel",
    "order:o4:cancelled", "order:o5:packing", "order:o5:cancelled",
    "scen:overdue_spike", "scen:supplier_delay",
    ...[0, 1, 2, 3, 4, 5].map(i => "agent:" + i),
    "summary:auditBox", "summary:addOrderBox", "summary:stockMoreBox",
    "input:cmd", "input:entryText", "input:oCust", "input:oItem", "input:oAmt",
    "select:oPay", ...LANGS.map(l => "select:profileLang:" + l)];
  const missing = EXPECTED_TOUCHED.filter(k => !A.touched.has(k));
  check("coverage", `every touchable element touched (${EXPECTED_TOUCHED.length} kinds)`,
    missing.length === 0, missing);
  return { touched: A.touched.size, expected: EXPECTED_TOUCHED.length };
}

/* ---------------- main: five full passes ---------------- */
(async () => {
  const perPass = [];
  for (passNo = 1; passNo <= 5; passNo++) {
    passChecks = 0; passFail = 0;
    for (const k of Object.keys(sectionCounts)) delete sectionCounts[k];
    const t0 = Date.now();
    const info = await runPass();
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    perPass.push({ pass: passNo, checks: passChecks, failures: passFail, secs });
    console.log(`PASS ${passNo}/5: ${passChecks - passFail}/${passChecks} checks passed, ` +
      `${passFail} failure(s), ${secs}s, touched ${info.touched} element kinds ` +
      `(expected ${info.expected})`);
    console.log("  sections: " + Object.entries(sectionCounts)
      .map(([k, v]) => `${k}=${v.n - v.f}/${v.n}`).join(" "));
  }
  console.log(totalFail
    ? `\nFIVE-PASS RESULT: ${totalFail} FAILURE(S) in ${totalChecks} checks`
    : `\nFIVE-PASS RESULT: ALL ${totalChecks} CHECKS PASS (5 passes x ${perPass[0].checks})`);
  process.exit(totalFail ? 1 : 0);
})().catch(e => { console.error("FIVE-PASS ERROR", e); process.exit(1); });
