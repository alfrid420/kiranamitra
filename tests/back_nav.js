#!/usr/bin/env node
/* Back/close navigation behavioural test.
 *
 * Reproduces monu's 2026-12-22 report ("BACK BUTTON NOT WORKING" in the
 * demo-panel iframe): clicks are dispatched the way a browser dispatches
 * them (target -> ancestors -> document), JS-assigned handlers run, but
 * INLINE on* attributes are NEVER executed — exactly what happens when
 * the host frame blocks inline handlers (CSP script-src-attr) or wraps
 * the script so top-level functions are not globals. The old back button
 * was `<button onclick="show('home')">`, so it was dead there while
 * JS-bound buttons (home cards, bell, tabs) worked.
 *
 * Every back/close path is exercised at least 3 times
 * (open -> back -> open -> back ...), including browser/hardware back
 * (history pushState/popstate) and a sandboxed frame where pushState
 * throws. Also covers the mic permission flow on a top-level HTTPS page
 * and the honest iframe banner.
 *
 * Run: node tests/back_nav.js   (after python3 make_demo.py) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

let failures = 0, checks = 0;
const check = (name, cond, extra) => {
  checks++;
  console.log((cond ? "PASS " : "FAIL ") + name +
    (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};
const tick = () => new Promise(r => setTimeout(r, 30));

/* ---------- tiny DOM: elements, parents, closest, bubbling ---------- */
function matches(el, sel) {
  if (!el || !el.dataset) return false;
  if (sel === "[data-action]") return !!el.dataset.action;
  if (sel === "[data-go]") return !!el.dataset.go;
  if (sel.startsWith(".")) return el._classes.has(sel.slice(1));
  if (sel.startsWith("#")) return el.id === sel.slice(1);
  return el.tagName === sel.toUpperCase();
}
function makeEl(id, tag) {
  const el = { id: id || "", tagName: (tag || "div").toUpperCase(), style: {},
    dataset: {}, children: [], parentNode: null, textContent: "", innerHTML: "",
    value: id === "budget" ? "6000" : "", checked: true, disabled: false,
    open: false, hidden: false, placeholder: "", _attrs: {}, _classes: new Set(),
    _handlers: {}, _qs: {}, _qsHtml: null,
    setAttribute(k, v) { this._attrs[k] = v; },
    removeAttribute(k) { delete this._attrs[k]; },
    getAttribute(k) { return this._attrs[k]; },
    addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
    focus() {}, scrollTo() {},
    click() { if (this.onclick) return this.onclick({ target: this, currentTarget: this }); },
    closest(sel) { let n = this; while (n) { if (matches(n, sel)) return n; n = n.parentNode; } return null; },
    querySelector(sel) { const m = sel.match(/#([\w-]+)/); if (!m) return null;
      if (!this.innerHTML.includes(`id="${m[1]}"`)) return null;
      if (this._qsHtml !== this.innerHTML) { this._qs = {}; this._qsHtml = this.innerHTML; }
      return this._qs[m[1]] = this._qs[m[1]] || makeEl(m[1], "button"); } };
  el.classList = { add: c => el._classes.add(c), remove: c => el._classes.delete(c),
    toggle: (c, on) => on ? el._classes.add(c) : el._classes.delete(c),
    contains: c => el._classes.has(c) };
  return el;
}
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function loadApp(opts) {
  opts = opts || {};
  const els = {};
  const documentStub = {
    title: "", documentElement: makeEl("html"), body: makeEl("body"),
    _handlers: {},
    addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
    getElementById: id => els[id] = els[id] || makeEl(id),
    querySelectorAll(sel) {
      if (sel === ".view")
        return ["home", "sale", "low", "creditbook", "udhaar", "orders", "stock", "profile"]
          .map(v => documentStub.getElementById("view-" + v));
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
  const spoken = [];
  class FakeUtterance { constructor(text) { this.text = text; } }
  const srInstances = [];
  class FakeSR { constructor() { srInstances.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    abort() { this.aborted = true; if (this.onend) this.onend(); } }
  const ctx = { console, document: documentStub, setTimeout, clearTimeout,
    setInterval, clearInterval, URL, Math, Date, JSON,
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: { getVoices: () => [
        { name: "Microsoft Swara Online (Natural) - Hindi (India)", lang: "hi-IN" },
        { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN" }],
      speak: u => spoken.push(u), cancel() {}, addEventListener() {} },
    SpeechRecognition: FakeSR, isSecureContext: true,
    location: { href: "https://localhost/demo-standalone.html" },
    history: hist, navigator: {}, open: () => null, scrollTo() {},
    addEventListener(k, f) { (winHandlers[k] = winHandlers[k] || []).push(f); } };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.top = opts.framed ? {} : ctx;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);

  const $ = id => documentStub.getElementById(id);
  /* Parse rendered innerHTML into clickable elements (fresh each call,
     like a re-render). Inline on* attributes are recorded but, as in the
     blocked iframe, never executed. */
  function rendered(hostId) {
    const host = $(hostId), out = [];
    const re = /<(button|div|span|img)\b([^>]*)>/g; let m, lastRow = null;
    while ((m = re.exec(host.innerHTML))) {
      const attrs = m[2], el = makeEl("", m[1]);
      el.parentNode = host;
      const cls = attrs.match(/class="([^"]*)"/);
      if (cls) cls[1].split(/\s+/).forEach(c => c && el._classes.add(c));
      for (const d of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g))
        el.dataset[camel(d[1])] = d[2];
      const idm = attrs.match(/id="([^"]*)"/); if (idm) el.id = idm[1];
      el._inline = (attrs.match(/\son\w+="[^"]*"/g) || []).join(" ");
      if (el._classes.has("detailrow") || el._classes.has("row")) lastRow = el;
      else if (el.tagName === "BUTTON" && lastRow &&
               ["lowDetail", "creditDetail", "riskList", "stockList", "ordersList"].includes(hostId))
        el.parentNode = lastRow;
      out.push(el);
    }
    return out;
  }
  const find = (hostId, pred) => rendered(hostId).find(pred);
  function dispatch(el, type, key) {
    if (!el) return false;
    const ev = { target: el, currentTarget: null, key,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this._stopped = true; } };
    let n = el;
    while (n && !ev._stopped) {
      ev.currentTarget = n;
      const h = type === "click" ? n.onclick : null;
      if (h) h(ev);
      (n._handlers[type] || []).forEach(f => f(ev));
      n = n.parentNode;
    }
    ev.currentTarget = null;
    if (!ev._stopped)
      (documentStub._handlers[type] || []).forEach(f => f(ev));
    return true;
  }
  const click = el => dispatch(el, "click");
  const key = (el, k) => dispatch(el, "keydown", k);
  const view = () => ["home", "sale", "low", "creditbook", "udhaar", "orders", "stock", "profile"]
    .find(v => documentStub.body._classes.has("view-" + v));
  const sheetOpen = () => $("modal").classList.contains("on");
  const navBtn = v => documentStub.querySelectorAll("#bottomNav button")
    .find(b => b.dataset.view === v);
  const homeBtn = go => { const r = find("homeCards", e => e.dataset.go === go);
    if (r && r.dataset.action) return r; /* delegation (fixed code) */
    return documentStub.querySelectorAll("[data-go]").find(b => b.dataset.go === go) || r; };
  return { ctx, $, rendered, find, click, key, view, sheetOpen, navBtn, homeBtn,
    hist, srInstances, documentStub };
}

(async () => {
  /* No inline handlers anywhere in the shipped file: they are the bug. */
  check("no inline on* handlers in demo file",
    !/\son(click|keydown|error|change|input|submit)=/.test(html),
    (html.match(/\son\w+="[^"]{0,60}/g) || []).slice(0, 5));

  const A = loadApp(); await tick();
  const { $, click, key, view, sheetOpen } = A;
  check("starts on home, no sheet", view() === "home" && !sheetOpen(), view());

  /* 1) Three detail pages: open -> back, 3 times each */
  for (const go of ["sale", "low", "creditbook"]) {
    let ok = true, detail = "";
    for (let i = 0; i < 3; i++) {
      click(A.homeBtn(go));
      if (view() !== go) { ok = false; detail = "open->" + view(); break; }
      const back = A.find(go === "sale" ? "saleDetail" : go === "low" ? "lowDetail" : "creditDetail",
        e => e._classes.has("backbtn"));
      if (!back) { ok = false; detail = "no back button rendered"; break; }
      click(back);
      if (view() !== "home") { ok = false; detail = "back->" + view(); break; }
    }
    check(`detail ${go}: open->back x3`, ok, detail);
  }

  /* 2) Low-stock row -> stock sheet -> sheet back (top), x3; +/- inside
        the sheet must not break the back path */
  click(A.homeBtn("low"));
  for (let i = 0; i < 3; i++) {
    const row = A.find("lowDetail", e => e.dataset.action === "stock-item");
    click(row);
    check(`low row opens stock sheet (${i + 1}/3)`, sheetOpen() && view() === "low",
      [sheetOpen(), view()]);
    if (i === 0) {
      const plus = A.find("sheetBody", e => e.dataset.action === "stock-adj" && e.dataset.delta === "1");
      click(plus); await tick();
      check("stock + inside sheet keeps sheet open", sheetOpen());
    }
    click($("sheetBack"));
    check(`sheet back returns to low detail (${i + 1}/3)`, !sheetOpen() && view() === "low",
      [sheetOpen(), view()]);
  }
  /* nested Order button inside a low row goes to Stock, back to low */
  const orderBtn = A.find("lowDetail", e => e.dataset.action === "go" && e.dataset.go === "stock");
  click(orderBtn);
  check("low Order button -> stock (not sheet)", view() === "stock" && !sheetOpen(), view());
  click($("backStock"));
  check("stock back -> low detail", view() === "low", view());
  click(A.find("lowDetail", e => e._classes.has("backbtn")));
  check("low back -> home", view() === "home", view());

  /* 3) Credit book: customer sheet close (bottom) x3, Write credit ->
        udhaar -> back, udhaar row sheet -> Escape */
  click(A.homeBtn("creditbook"));
  for (let i = 0; i < 3; i++) {
    click(A.find("creditDetail", e => e.dataset.action === "customer"));
    const opened = sheetOpen();
    click($("closeModal"));
    check(`customer sheet close -> credit book (${i + 1}/3)`,
      opened && !sheetOpen() && view() === "creditbook", [opened, sheetOpen(), view()]);
  }
  click(A.find("creditDetail", e => e.dataset.action === "go" && e.dataset.go === "udhaar"));
  check("Write credit -> udhaar", view() === "udhaar", view());
  click(A.find("riskList", e => e.dataset.action === "customer"));
  check("udhaar row opens customer sheet", sheetOpen());
  key($("modal"), "Escape");
  check("Escape closes sheet, stays on udhaar", !sheetOpen() && view() === "udhaar",
    [sheetOpen(), view()]);
  click($("backUdhaar"));
  check("udhaar back -> credit book", view() === "creditbook", view());
  click(A.find("creditDetail", e => e._classes.has("backbtn")));
  check("credit back -> home", view() === "home", view());

  /* 4) Bell alerts sheet: backdrop close x3, then sheet-back close */
  for (let i = 0; i < 3; i++) {
    click($("bell"));
    const opened = sheetOpen();
    click($("modal")); /* backdrop: target is the modal itself */
    check(`alerts sheet backdrop close (${i + 1}/3)`,
      opened && !sheetOpen() && view() === "home", [opened, sheetOpen(), view()]);
  }
  click($("bell")); click($("sheetBack"));
  check("alerts sheet back close", !sheetOpen() && view() === "home");

  /* 5) Festival card -> stock -> back, x3 */
  for (let i = 0; i < 3; i++) {
    click($("festCard"));
    const at = view();
    click($("backStock"));
    check(`festival -> stock -> back home (${i + 1}/3)`, at === "stock" && view() === "home",
      [at, view()]);
  }

  /* 6) Bill scan from home x3; from stock tab returns to stock */
  for (let i = 0; i < 3; i++) {
    click($("billHome"));
    const opened = sheetOpen();
    click($("sheetBack"));
    check(`bill sheet back -> home (${i + 1}/3)`, opened && !sheetOpen() && view() === "home",
      [opened, sheetOpen(), view()]);
  }
  click(A.navBtn("stock"));
  click($("billCard"));
  check("bill sheet from stock tab", sheetOpen() && view() === "stock");
  click($("closeModal"));
  check("bill close returns to stock", !sheetOpen() && view() === "stock");
  click($("backStock"));
  check("stock back -> home", view() === "home", view());

  /* 7) Avatar -> profile -> back x3; language change in profile keeps
        place and back still works (Hindi back label) */
  for (let i = 0; i < 3; i++) {
    click($("avatarBtn"));
    const at = view();
    click($("backProfile"));
    check(`avatar -> profile -> back home (${i + 1}/3)`, at === "profile" && view() === "home",
      [at, view()]);
  }
  click($("avatarBtn"));
  $("profileLang").value = "hi";
  $("profileLang").onchange({ target: $("profileLang") });
  await tick();
  check("profile language change stays on profile, back label Hindi",
    view() === "profile" && $("backProfile").textContent.includes("वापस"),
    [view(), $("backProfile").textContent]);
  click($("backProfile"));
  check("back works after language change", view() === "home", view());
  /* detail back after re-render in Hindi, then restore English */
  click(A.homeBtn("sale"));
  const hiBack = A.find("saleDetail", e => e._classes.has("backbtn"));
  click(hiBack);
  check("Hindi detail back -> home", view() === "home", view());
  const enChip = A.documentStub.querySelectorAll("[data-lang]").find(b => b.dataset.lang === "en");
  click(enChip); await tick();
  check("English restored on home", view() === "home" && $("greet").innerHTML.includes("Hello"));

  /* 8) Tabs: orders (pack action inside), stock row sheet, profile */
  click(A.navBtn("orders"));
  check("tab -> orders", view() === "orders", view());
  const pack = A.find("ordersList", e => e.dataset.action === "order-status" &&
    e.dataset.status === "packing");
  click(pack); await tick(); await tick();
  check("order pack button works via delegation, stays on orders",
    !!pack && view() === "orders" && $("ordersList").innerHTML.includes("Packing"),
    [pack && pack.dataset, view(),
     [...$("ordersList").innerHTML.matchAll(/tag \w+">([^<]+)/g)].map(m => m[1])]);
  click($("backOrders"));
  check("orders back -> home", view() === "home", view());
  click(A.navBtn("stock"));
  click(A.find("stockList", e => e.dataset.action === "stock-item"));
  check("stock tab row opens sheet", sheetOpen() && view() === "stock");
  click($("sheetBack"));
  check("sheet back -> stock tab", !sheetOpen() && view() === "stock");
  click(A.navBtn("profile"));
  click($("backProfile"));
  check("profile tab back -> stock (previous screen)", view() === "stock", view());
  click($("backStock"));
  check("stock back -> home again", view() === "home", view());

  /* 9) Keyboard: Enter on a credit row opens sheet; Enter on nested
        Order button must not open the row sheet */
  click(A.homeBtn("creditbook"));
  key(A.find("creditDetail", e => e.dataset.action === "customer"), "Enter");
  check("Enter on credit row opens customer sheet", sheetOpen());
  key($("modal"), "Escape");
  click(A.find("creditDetail", e => e._classes.has("backbtn")));
  click(A.homeBtn("low"));
  key(A.find("lowDetail", e => e.dataset.action === "go"), "Enter");
  check("Enter on nested Order button does not open sheet",
    !sheetOpen() && view() === "low", [sheetOpen(), view()]);
  click(A.find("lowDetail", e => e._classes.has("backbtn")));

  /* 10) Browser / hardware back (popstate) */
  click(A.homeBtn("creditbook"));
  click(A.find("creditDetail", e => e.dataset.action === "customer"));
  check("deep: credit book + customer sheet", sheetOpen() && view() === "creditbook");
  A.hist.back();
  check("hardware back closes sheet -> credit book", !sheetOpen() && view() === "creditbook",
    [sheetOpen(), view()]);
  A.hist.back();
  check("hardware back -> home", view() === "home" && !sheetOpen(), view());
  click(A.homeBtn("sale"));
  click(A.find("saleDetail", e => e._classes.has("backbtn")));
  check("in-app back after hardware back still works", view() === "home", view());
  A.hist.back(); /* stale entry from the in-app back: must not break */
  check("extra hardware back is harmless", view() === "home", view());

  /* 11) Sandboxed iframe: pushState throws, in-app back still works x3 */
  const B = loadApp({ historyThrows: true, framed: true }); await tick();
  let sandboxOk = true;
  for (let i = 0; i < 3; i++) {
    B.click(B.homeBtn("low"));
    if (B.view() !== "low") sandboxOk = false;
    B.click(B.find("lowDetail", e => e._classes.has("backbtn")));
    if (B.view() !== "home") sandboxOk = false;
  }
  check("sandboxed frame (pushState throws): open->back x3", sandboxOk, B.view());

  /* 12) Mic on top-level HTTPS page: permission prompt first, grant
         starts recognition; denial shows localized error + typing */
  const M = loadApp(); await tick();
  let gum = 0;
  M.ctx.navigator = { mediaDevices: { getUserMedia: async () => {
    gum++; return { getTracks: () => [{ stop() {} }] }; } } };
  M.click(M.$("mic")); await tick(); await tick();
  check("mic tap asks getUserMedia first, then recognition starts",
    gum === 1 && M.srInstances.length === 1 && M.srInstances[0].started === true,
    [gum, M.srInstances.length]);
  M.click(M.$("stopVoice")); await tick();
  M.ctx.__voice.micGranted = false;
  M.ctx.navigator = { mediaDevices: { getUserMedia: async () => {
    const e = new Error("denied"); e.name = "NotAllowedError"; throw e; } } };
  M.click(M.$("mic")); await tick(); await tick();
  check("mic denied (top-level): clear error + typing fallback shown",
    M.$("micError").classList.contains("on") &&
    M.$("micError").innerHTML.length > 10 &&
    M.documentStub.body.classList.contains("show-fallback"),
    M.$("micError").innerHTML.slice(0, 160));
  M.$("cmd").value = "Today's sales";
  M.click(M.$("sendCmd")); await tick(); await tick();
  check("typing fallback answers after mic denial",
    M.$("reply").innerHTML.includes("4,850"), M.$("reply").innerHTML.slice(0, 160));

  /* 13) Mic inside a blocking iframe: honest banner, no fake listening */
  const F = loadApp({ framed: true }); await tick();
  F.ctx.navigator = { mediaDevices: { getUserMedia: async () => {
    const e = new Error("denied"); e.name = "NotAllowedError"; throw e; } } };
  F.click(F.$("mic")); await tick(); await tick();
  check("mic denied in iframe: honest frame banner + typing fallback",
    F.$("micError").classList.contains("on") &&
    F.documentStub.body.classList.contains("show-fallback") &&
    F.srInstances.length === 0,
    F.$("micError").innerHTML.slice(0, 200));

  console.log(failures ? `\n${failures}/${checks} BACK-NAV CHECK(S) FAILED`
                       : `\nALL ${checks} BACK-NAV CHECKS PASS`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("BACK-NAV ERROR", e); process.exit(1); });
