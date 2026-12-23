#!/usr/bin/env node
/* UI smoke test: runs the real demo-standalone.html script against a tiny
   fake DOM and checks behaviour a dictionary scan cannot: stale text on
   language switch, reset restoring the language bar/budget, bell order and
   badge, grouped credit list, stateful draft hiding, English purity of the
   rendered lists, festival toggle-off note.
   Run: node tests/smoke_ui.js   (after python3 make_demo.py) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function makeEl(id) {
  const el = { id, style: {}, dataset: {}, children: [], textContent: "", innerHTML: "",
    value: id === "budget" ? "6000" : "", checked: true, disabled: false, open: false,
    placeholder: "", _attrs: {}, _classes: new Set(),
    setAttribute(k, v) { this._attrs[k] = v; }, removeAttribute(k) { delete this._attrs[k]; },
    _handlers: {}, _qs: {}, _qsHtml: null,
    querySelector(sel) { const m = sel.match(/#([\w-]+)/); if (!m) return null;
      if (!this.innerHTML.includes(`id="${m[1]}"`)) return null;
      if (this._qsHtml !== this.innerHTML) { this._qs = {}; this._qsHtml = this.innerHTML; }
      return this._qs[m[1]] = this._qs[m[1]] || makeEl(m[1]); },
    getAttribute(k) { return this._attrs[k]; },
    addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
    focus() {}, scrollTo() {},
    click() { if (this.onclick) return this.onclick({ currentTarget: this, target: this }); } };
  el.classList = { add: c => el._classes.add(c), remove: c => el._classes.delete(c),
    toggle: (c, on) => on ? el._classes.add(c) : el._classes.delete(c),
    contains: c => el._classes.has(c) };
  return el;
}
const els = {};
const documentStub = {
  title: "", documentElement: makeEl("html"), body: makeEl("body"),
  _handlers: {},
  addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
  getElementById: id => els[id] = els[id] || makeEl(id),
  querySelectorAll(sel) {
    if (sel === ".view")
      return ["view-home", "view-sale", "view-low", "view-creditbook",
        "view-udhaar", "view-orders", "view-stock", "view-profile"]
        .map(id => documentStub.getElementById(id));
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
        const b = makeEl(id + "-btn-" + m[1]); b.dataset[attr] = m[1]; out.push(b); } }
    else { const n = (host.innerHTML.match(/class="agentrow"/g) || []).length;
      for (let i = 0; i < n; i++) out.push(makeEl("agent-" + i)); }
    host._qsaSel = sel; host._qsaHtml = host.innerHTML; host._qsa = out;
    return out;
  },
};
const spoken = []; let cancelCalls = 0;
class FakeUtterance { constructor(text) { this.text = text; } }
const ctx = { console, document: documentStub, setTimeout, clearTimeout, setInterval, clearInterval, URL, Math, Date, JSON,
  SpeechSynthesisUtterance: FakeUtterance,
  speechSynthesis: {
    getVoices: () => [
      { name: "Microsoft Swara Online (Natural) - Hindi (India)", lang: "hi-IN" },
      { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN" }],
    speak: u => spoken.push(u), cancel: () => { cancelCalls++; }, addEventListener() {} },
  location: { href: "https://localhost/demo-standalone.html" }, open: () => null };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; ctx.top = ctx;
vm.createContext(ctx);
vm.runInContext(script + "\n;globalThis.__UI={setLang,setVoiceUI,alerts,customerSheet,act,show," +
  "stockAdj,get brief(){return brief},get lang(){return lang}};", ctx);
const $ = id => documentStub.getElementById(id);
let failures = 0;
const check = (name, cond, extra) => {
  console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};
const tick = () => new Promise(r => setTimeout(r, 30));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const finishSpeech = () => spoken.splice(0).forEach(u => u.onend && u.onend());
  // utterances now play one at a time with a real pause between them
  const finishAllSpeech = async () => {
    for (let i = 0; i < 12; i++) {
      finishSpeech(); await sleep(360);
      if (ctx.__voice.state() !== "speaking" && !spoken.length) break;
    } };
(async () => {
  await tick();  // initial load()
  const UI = ctx.__UI;
  check("initial brief loaded, open credit 8215", UI.brief && UI.brief.kpis.open_credit === 8215);
  check("bell badge counts every alert (12)", String($("bellBadge").textContent) === "12",
        $("bellBadge").textContent);
  const alerts = UI.alerts();
  check("bell order: urgent credit, orders, stock",
    alerts.length === 12 && alerts[3][1].includes("3") &&
    alerts.slice(4).every(a => a[0] === "📦"), alerts.map(a => a[1]));
  check("credit list grouped: Mohan appears once",
    ($("riskList").innerHTML.match(/Mohan Yadav/g) || []).length === 1, $("riskList").innerHTML);
  // first screen: reference layout/colours, English primary (first pill,
  // default page), five native pills named only in their own script
  check("English primary brand/greeting/tagline",
    UI.lang === "en" &&
    $("brand").innerHTML.includes("Kirana") && $("brand").innerHTML.includes("Mitra") &&
    $("greet").innerHTML.includes("Hello, Sharma") &&
    $("tagline").textContent === "Voice helper \u2022 Your shop, your helper",
    [UI.lang, $("brand").innerHTML, $("greet").innerHTML, $("tagline").textContent]);
  const pillOrder = [...$("langs").innerHTML.matchAll(/data-lang="([^"]+)"/g)].map(m => m[1]);
  check("language pills: English first + 5 native, own-script names only, English selected",
    pillOrder.join(",") === "en,hi,te,ta,bn,mr" &&
    $("langs").innerHTML.includes(">English<") &&
    $("langs").innerHTML.includes("हिंदी") && $("langs").innerHTML.includes("తెలుగు") &&
    $("langs").innerHTML.includes("தமிழ்") && $("langs").innerHTML.includes("বাংলা") &&
    $("langs").innerHTML.includes("मराठी") &&
    !/>Hindi<|>Telugu<|>Tamil<|>Bengali<|>Marathi</.test($("langs").innerHTML) &&
    !documentStub.body.classList.contains("lang-chosen"),
    $("langs").innerHTML);
  check("mic card text (English)",
    $("tapText").textContent === "Tap and speak" &&
    $("onlinePill").textContent === "Helper ready" &&
    $("voicePill").textContent === "Talk by voice",
    [$("tapText").textContent, $("onlinePill").textContent, $("voicePill").textContent]);
  check("home: three small buttons, icon+title+one number, nothing else",
    ($("homeCards").innerHTML.match(/class="homebtn"/g) || []).length === 3 &&
    $("homeCards").innerHTML.includes("Today's sales") &&
    $("homeCards").innerHTML.includes("₹4,850") &&
    $("homeCards").innerHTML.includes("Low stock") &&
    $("homeCards").innerHTML.includes('<span class="hn">3</span>') &&
    $("homeCards").innerHTML.includes("Credit book") &&
    $("homeCards").innerHTML.includes("₹8,215") &&
    !$("homeCards").innerHTML.includes("Ramesh") &&
    !$("homeCards").innerHTML.includes("Flour") &&
    !$("homeCards").innerHTML.includes("%") &&
    !$("homeCards").innerHTML.includes("bar") &&
    !$("homeCards").innerHTML.includes("prodimg"),
    $("homeCards").innerHTML);
  check("detail pages: sale / low (real photos) / credit, clear back",
    $("saleDetail").innerHTML.includes("₹4,850") &&
    $("saleDetail").innerHTML.includes("12% vs yesterday") &&
    $("saleDetail").innerHTML.includes("68 orders") &&
    $("saleDetail").innerHTML.includes("← Back") &&
    ($("lowDetail").innerHTML.match(/data:image\/webp/g) || []).length === 3 &&
    $("lowDetail").innerHTML.includes("Flour") &&
    $("lowDetail").innerHTML.includes("Only 4 left") &&
    $("lowDetail").innerHTML.includes("Order stock") &&
    $("lowDetail").innerHTML.includes("← Back") &&
    $("creditDetail").innerHTML.includes("₹8,215") &&
    $("creditDetail").innerHTML.includes("Ramesh Gupta") &&
    $("creditDetail").innerHTML.includes("days late") &&
    $("creditDetail").innerHTML.includes("Write credit") &&
    $("creditDetail").innerHTML.includes("← Back"),
    [$("saleDetail").innerHTML, $("lowDetail").innerHTML.slice(0, 300),
     $("creditDetail").innerHTML.slice(0, 300)]);
  check("date + one-line status on home",
    $("dateLine").textContent.includes("26 Dec 2026") &&
    $("statusLine").textContent.includes("3 need attention"),
    [$("dateLine").textContent, $("statusLine").textContent]);
  check("festival/bill slim rows + nav (English), 4 nav items",
    $("festTitle").textContent.includes("Festival tip") &&
    $("billScanTitle").textContent === "Bill scan" &&
    !html.includes('id="festShort"') && !html.includes('id="billScanSub"') &&
    ($("bottomNav").innerHTML.match(/data-view=/g) || []).length === 4 &&
    $("bottomNav").innerHTML.includes("Home") && $("bottomNav").innerHTML.includes("Orders") &&
    $("bottomNav").innerHTML.includes("Stock") && $("bottomNav").innerHTML.includes("Profile"),
    $("bottomNav").innerHTML);
  check("stock list: 8 real product photos (WebP, localized alt), no cartoon SVG",
    ($("stockList").innerHTML.match(/data:image\/webp/g) || []).length === 8 &&
    $("stockList").innerHTML.includes('alt="Flour"') &&
    $("stockList").innerHTML.includes('alt="Sugar"') &&
    !html.includes("PROD_SVG") && !html.includes("const ICON="),
    $("stockList").innerHTML.slice(0, 400));
  check("idle line is example phrase, red dot hidden (English primary)",
    $("listenLine").textContent.includes("Today's sales") &&
    $("recDot").hidden === true, [$("listenLine").textContent, $("recDot").hidden]);
  // choosing Hindi converts the WHOLE page to native script, bar disappears
  UI.setLang("hi", true);
  check("Hindi chosen: native script everywhere, language bar hidden class",
    documentStub.body.classList.contains("lang-chosen") &&
    $("greet").innerHTML.includes("नमस्ते, शर्मा जी") &&
    $("homeCards").innerHTML.includes("आज की बिक्री") &&
    $("homeCards").innerHTML.includes("कम स्टॉक") &&
    $("homeCards").innerHTML.includes("उधार खाता") &&
    $("homeCards").innerHTML.includes("₹8,215") &&
    !$("homeCards").innerHTML.includes("आटा") &&
    !$("homeCards").innerHTML.includes("Atta") && !$("homeCards").innerHTML.includes("Kam Stock") &&
    $("bottomNav").innerHTML.includes("घर") && !$("bottomNav").innerHTML.includes("Home"),
    [$("greet").innerHTML, $("homeCards").innerHTML.slice(0, 200)]);
  check("Hindi idle line is example phrase, red dot hidden",
    $("listenLine").textContent.includes("आज की बिक्री") &&
    $("recDot").hidden === true, [$("listenLine").textContent, $("recDot").hidden]);
  // EVERY rendered string, every native language: letters only from that
  // language's Unicode block (digits/₹/punctuation/emoji allowed). The
  // Profile language picker is excluded: it lists each language in its
  // own script by design, and the bar is hidden after a choice.
  const BLOCK = { hi: [0x0900, 0x097f], mr: [0x0900, 0x097f], te: [0x0c00, 0x0c7f],
    ta: [0x0b80, 0x0bff], bn: [0x0980, 0x09ff] };
  const textOf = h => String(h).replace(/<[^>]*>/g, " ");
  const nativeOnly = (lg, str) => [...textOf(str)].every(ch => {
    if (!/[\p{L}\p{M}]/u.test(ch)) return true;
    const cp = ch.codePointAt(0), [lo, hi] = BLOCK[lg];
    return (cp >= lo && cp <= hi) || cp === 0x200c || cp === 0x200d || cp === 0xfe0f;
  });
  for (const lg of ["hi", "te", "ta", "bn", "mr"]) {
    UI.setLang(lg, true);
    const sheets = ["c1", "c2", "c3", "c4", "c5", "c6"].map(cid => {
      UI.customerSheet(cid); return $("sheetBody").innerHTML; }).join(" ");
    $("billCard").click();
    const billSheet = $("sheetBody").innerHTML;
    ctx.__voice.showMicError("micDenied", "micBlockedFix", "NotAllowedError");
    const banner = $("micError").innerHTML; ctx.__voice.hideMicError();
    const alertText = UI.alerts().map(a => a[1]).join(" ");
    const rendered = ["brand", "greet", "greetSub", "tagline", "chooseLang",
      "onlinePill", "voicePill", "tapText", "listenLine", "homeCards",
      "festTitle", "billScanTitle", "bottomNav", "dateLine", "statusLine",
      "saleDetail", "lowDetail", "creditDetail",
      "udhaarTitle", "udharMeta", "riskList", "ordersTitle", "ordersList",
      "stockTitle", "stockList", "reorderTitle", "reorder", "profileTitle",
      "ownerName", "shopName", "agentsTitle", "agentNote", "agents",
      "auditTitle", "audit", "log", "footNote", "quick", "sheetBody",
      "closeModal", "stopVoice", "voiceReplyLabel",
       "backUdhaar", "backOrders", "backStock", "backProfile", "sheetBack"]
      .map(id => $(id).innerHTML || $(id).textContent).join(" ") +
      " " + sheets + " " + billSheet + " " + banner + " " + alertText +
      " " + [$("cmd").placeholder, $("entryText").placeholder,
        $("oCust").placeholder, $("oItem").placeholder,
        $("bell").getAttribute("aria-label"), $("mic").getAttribute("aria-label"),
        $("budget").getAttribute("aria-label"),
        $("listenWrap").getAttribute("aria-label")].join(" ");
    check("whole page native-script only (" + lg + ")",
      nativeOnly(lg, rendered) && documentStub.body.classList.contains("lang-chosen"),
      [...textOf(rendered)].filter(ch => /[\p{L}\p{M}]/u.test(ch) &&
        !nativeOnly(lg, ch)).slice(0, 20).join(""));
  }
  UI.setLang("hi", true);
  // round 6: Neerja/Prabhat en-IN are preferred English voices
  const pick = ctx.__voice.pickVoiceFor;
  check("Neerja/Prabhat en-IN preferred for English",
    pick("en", [{ name: "Microsoft Aria Online (Natural)", lang: "en-US" },
      { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN" }]).name.includes("Neerja") &&
    pick("en", [{ name: "Microsoft Zira", lang: "en-US" },
      { name: "Microsoft Prabhat Online (Natural) - English (India)", lang: "en-IN" }]).name.includes("Prabhat"));
  // round 6: 390px chips fit one row; bell badge not clipped
  check("six pills one row (English wider) + bell badge is a dot",
    html.includes(".langrow{gap:6px;flex-wrap:nowrap}") &&
    html.includes('.chip[data-lang="en"]{flex:1.4 1 0}') &&
    html.includes(".chip .cn{display:block") &&
    /\.badge\{[^}]*width:11px;height:11px;font-size:0/.test(html) &&
    /\.iconbtn\{[^}]*overflow:visible;z-index:2\}/.test(html));
  // stale text on language switch (bug 4)
  $("reply").textContent = "STALE"; $("reply").style.display = "block";
  $("toast").textContent = "STALE"; $("toast").style.display = "block";
  $("modal").classList.add("on"); $("sheetBody").innerHTML = "STALE";
  UI.setLang("en", true);
  check("language switch clears reply/toast/sheet",
    $("reply").textContent === "" && $("reply").style.display === "none" &&
    $("toast").textContent === "" && !$("modal").classList.contains("on") &&
    $("sheetBody").innerHTML === "");
  check("English greeting/owner pure", $("greet").innerHTML.startsWith("Hello, Sharma"),
        $("greet").innerHTML);
  // round 6: red dot + Listening only while actually listening (English)
  check("idle line is example phrase, red dot hidden (English)",
    $("listenLine").textContent.includes("Today's sales") &&
    !$("listenLine").textContent.includes("Listening") &&
    $("recDot").hidden === true, [$("listenLine").textContent, $("recDot").hidden]);
  UI.setVoiceUI("listening");
  check("listening line + red dot shown while listening",
    $("listenLine").textContent.includes("Listening") && $("recDot").hidden === false,
    [$("listenLine").textContent, $("recDot").hidden]);
  UI.setVoiceUI("idle");
  check("back to idle example, red dot hidden again",
    $("listenLine").textContent.includes("Today's sales") && $("recDot").hidden === true,
    [$("listenLine").textContent, $("recDot").hidden]);
  check("English stock list pure (Flour/Sugar/Oil, no Atta/Cheeni/Tel)",
    /Flour/.test($("stockList").innerHTML) && /Sugar/.test($("stockList").innerHTML) &&
    !/\b(Atta|Cheeni|Tel|Doodh|Chawal)\b/.test($("stockList").innerHTML), $("stockList").innerHTML);
  check("English credit list pure",
    !/\b(atta|chini|tel|doodh|chawal|sabzi|namak|masala)\b/i.test($("riskList").innerHTML),
    $("riskList").innerHTML);
  check("aria labels localized (English)",
    $("bell").getAttribute("aria-label") === "Open shop alerts" &&
    $("mic").getAttribute("aria-label") === "Speak" &&
    $("budget").getAttribute("aria-label") === "Choose budget");
  check("language pills one row, no sideways scroll CSS",
    /\.langrow\{[^}]*flex-wrap:nowrap/.test(html) && !/\.langrow\{[^}]*overflow-x/.test(html));
  // stateful draft in the sheet (bug 1, UI side)
  UI.customerSheet("c5");
  check("Mohan sheet shows both entries with drafts",
    ($("sheetBody").innerHTML.match(/Approve/g) || []).length === 2, $("sheetBody").innerHTML);
  await UI.act("approve_reminder", "e5", null); await tick();
  UI.customerSheet("c5");
  check("approved draft hidden, decided note shown, other draft remains",
    $("sheetBody").innerHTML.includes("already approved") &&
    ($("sheetBody").innerHTML.match(/Approve/g) || []).length === 1, $("sheetBody").innerHTML);
  // round 3: draft follows chosen language; payment select survives switch
  UI.setLang("te", true);
  UI.customerSheet("c5");
  check("draft in chosen language (Telugu sheet, no English/Hindi draft)",
    $("sheetBody").innerHTML.includes("నమస్కారం") &&
    !$("sheetBody").innerHTML.includes("Hello") &&
    !$("sheetBody").innerHTML.includes("नमस्ते"), $("sheetBody").innerHTML);
  $("oPay").value = "UPI";
  UI.setLang("en", true);
  check("language switch preserves order payment select",
    $("oPay").value === "UPI", $("oPay").value);
  // round 3: stock minus re-enables after an error (stock hits zero)
  for (let i = 0; i < 4; i++) { await UI.stockAdj("flour10", -1, { disabled: false }); await tick(); }
  const minusBtn = { disabled: false };
  await UI.stockAdj("flour10", -1, minusBtn); await tick();
  check("stock minus re-enabled after error at zero stock",
    minusBtn.disabled === false &&
    UI.brief.stock.find(x => x.sku === "flour10").stock === 0,
    [minusBtn.disabled, UI.brief.stock.find(x => x.sku === "flour10")]);
  // festival toggle off clears/replaces the note (bug 4)
  await $("festToggle").click(); await tick();
  const festNote = $("scenNote").textContent;
  await $("festToggle").click(); await tick();
  check("festival on/off notes differ and off-note is current",
    festNote.includes("Festival rush") && $("scenNote").textContent.includes("off"),
    [festNote, $("scenNote").textContent]);
  UI.setLang("hi", true);
  check("scenario note re-rendered in new language",
    $("scenNote").textContent.includes("बंद"), $("scenNote").textContent);
  // ---- mic permission / error states (monu's real failure) ----
  ctx.isSecureContext = true;
  let gumCalls = 0;
  ctx.navigator = { mediaDevices: { getUserMedia: async () => {
    gumCalls++; const e = new Error("denied"); e.name = "NotAllowedError"; throw e; } } };
  ctx.SpeechRecognition = class { start() { this.started = true; } abort() {} };
  $("mic").click(); await tick(); await tick();
  check("mic denied: getUserMedia asked first, native banner + fix, no Latin code, fallback",
    gumCalls === 1 && $("micError").classList.contains("on") &&
    !$("micError").innerHTML.includes("NotAllowedError") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")) &&
    $("micError").innerHTML.includes("अनुमति") &&
    documentStub.body.classList.contains("show-fallback") &&
    ctx.__voice.state() === "idle",
    [gumCalls, $("micError").innerHTML, ctx.__voice.state()]);
  // permission granted -> recognition starts, interim transcript, then SR not-allowed
  let srInstance = null;
  ctx.navigator = { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } };
  ctx.SpeechRecognition = class {
    constructor() { srInstance = this; }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    abort() { if (this.onerror) this.onerror({ error: "aborted" }); if (this.onend) this.onend(); }
  };
  $("mic").click(); await tick(); await tick();
  check("mic granted: recognition listening, stop control shown, banner cleared",
    srInstance && srInstance.started && srInstance.lang === "hi-IN" &&
    ctx.__voice.state() === "listening" && ctx.__voice.micGranted === true &&
    $("stopVoice").classList.contains("on") && !$("micError").classList.contains("on"),
    [srInstance && srInstance.lang, ctx.__voice.state()]);
  srInstance.onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "आज की बिक्री" } }] });
  check("interim transcript visible + in text box",
    $("reply").innerHTML.includes("आज की बिक्री") && $("cmd").value === "आज की बिक्री",
    [$("reply").innerHTML, $("cmd").value]);
  srInstance.onerror({ error: "not-allowed" }); srInstance.onend();
  check("SR not-allowed: native banner, permission cache cleared, back to idle",
    $("micError").classList.contains("on") &&
    !$("micError").innerHTML.includes("not-allowed") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")) &&
    ctx.__voice.micGranted === false && ctx.__voice.state() === "idle",
    [$("micError").innerHTML, ctx.__voice.state()]);
  // unsupported browser: clear banner, text fallback
  delete ctx.SpeechRecognition; delete ctx.webkitSpeechRecognition;
  $("mic").click(); await tick();
  check("unsupported SR: banner + fallback, no fake listening",
    $("micError").classList.contains("on") &&
    !$("micError").innerHTML.includes("speech-recognition-unsupported") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")) &&
    ctx.__voice.state() === "idle",
    [$("micError").innerHTML, ctx.__voice.state()]);

  // ---- round 2 regression: sendCommand + TTS must exist and work ----
  // (tester blocker: sendCommand was called but defined nowhere, TTS 0 calls)
  check("sendCommand + SpeechSynthesisUtterance + speak() exist in the page",
    typeof ctx.__voice.sendCommand === "function" &&
    html.includes("function sendCommand") &&
    html.includes("new SpeechSynthesisUtterance") &&
    html.includes("speechSynthesis.speak(") &&
    typeof $("sendCmd").onclick === "function",
    [typeof ctx.__voice.sendCommand, typeof $("sendCmd").onclick]);
  check("simple-home CSS: 3-button grid, press animation, short-viewport fit",
    html.includes(".home3{display:grid;grid-template-columns:1fr 1fr 1fr") &&
    html.includes(".homebtn:active") && html.includes("body.view-home .phone") &&
    html.includes("@media(max-height:760px){body.view-home{--fit:.93}}"));
  UI.setLang("hi", true); spoken.length = 0;
  $("cmd").value = "आज की बिक्री"; $("sendCmd").click();
  await tick(); await tick(); await tick();
  check("typing send -> reply rendered + spoken (rate 0.93 pitch 1, hi-IN, natural voice)",
    $("reply").innerHTML.includes("बिक्री") && $("reply").innerHTML.includes("4,850") &&
    $("cmd").value === "" && spoken.length >= 1 &&
    spoken.every(u => u.rate === 0.93 && u.pitch === 1.0 && u.lang === "hi-IN") &&
    spoken[0].voice && spoken[0].voice.name.includes("Swara") &&
    spoken.map(u => u.text).join(" ").includes("रुपये") &&
    ctx.__voice.state() === "speaking",
    [$("reply").innerHTML, spoken.map(u => [u.text, u.rate, u.lang]), ctx.__voice.state()]);
  await finishAllSpeech();
  check("utterance end -> idle, no restart when not in conversation",
    ctx.__voice.state() === "idle" && ctx.__voice.convo() === false);
  $("cmd").value = "कम स्टॉक";
  ($("cmd")._handlers.keydown || []).forEach(f => f({ key: "Enter", preventDefault() {} }));
  await tick(); await tick(); await tick();
  check("Enter key -> reply rendered",
    $("reply").innerHTML.includes("अभी मंगाने वाले 3") && $("reply").innerHTML.includes("कुल 6 कम"), $("reply").innerHTML);
  await finishAllSpeech();
  const quickBtns = documentStub.querySelectorAll("#quick button");
  const udharChip = quickBtns.find(b => b.dataset.q === "qUdhar");
  check("quick chips wired", quickBtns.length === 3 && !!udharChip &&
    typeof udharChip.onclick === "function", quickBtns.map(b => b.dataset.q));
  udharChip.click(); await tick(); await tick(); await tick();
  check("quick chip -> reply rendered",
    $("reply").innerHTML.includes("उधार बाकी"), $("reply").innerHTML);
  await finishAllSpeech();
  $("cmd").value = "Ramesh ne 450 ka atta liya, 5 din me dega"; $("sendCmd").click();
  await tick(); await tick(); await tick();
  check("spoken-style entry via typing -> written + brief refreshed",
    $("reply").innerHTML.includes("लिख दिया") &&
    $("reply").innerHTML.includes("₹1,525") &&
    UI.brief.kpis.open_credit === 8665,
    [$("reply").innerHTML, UI.brief.kpis.open_credit]);
  await finishAllSpeech();
  // final speech transcript -> reply -> TTS -> listen again -> stop
  const srInstances = [];
  ctx.isSecureContext = true; ctx.__voice.micGranted = false;
  ctx.navigator = { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } };
  ctx.SpeechRecognition = class {
    constructor() { srInstances.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    abort() { this.aborted = true;
      if (this.onerror) this.onerror({ error: "aborted" });
      if (this.onend) this.onend(); }
  };
  spoken.length = 0;
  $("mic").click(); await tick(); await tick();
  check("conversation: listening after mic tap", srInstances.length === 1 &&
    srInstances[0].started && ctx.__voice.state() === "listening");
  srInstances[0].onresult({ resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "आज की बिक्री" } }] });
  srInstances[0].onend();
  await tick(); await tick(); await tick();
  check("final transcript -> reply + transcript shown + TTS speaking",
    $("reply").innerHTML.includes("🎤") && $("reply").innerHTML.includes("आज की बिक्री") &&
    $("reply").innerHTML.includes("बिक्री") && spoken.length >= 1 &&
    ctx.__voice.state() === "speaking",
    [$("reply").innerHTML, spoken.length, ctx.__voice.state()]);
  await finishAllSpeech(); await sleep(500); await tick();
  check("utterance end -> listening restarts (next turn)",
    srInstances.length === 2 && srInstances[1].started &&
    ctx.__voice.state() === "listening" && ctx.__voice.convo() === true,
    [srInstances.length, ctx.__voice.state()]);
  const cancelsBefore = cancelCalls;
  $("stopVoice").click(); await tick();
  check("stop control stops TTS + recognition, conversation off",
    cancelCalls > cancelsBefore && srInstances[1].aborted === true &&
    ctx.__voice.state() === "idle" && ctx.__voice.convo() === false,
    [cancelCalls, srInstances[1].aborted, ctx.__voice.state()]);
  // ---- banner routing: insecure / iframe / no-device / network / language ----
  ctx.isSecureContext = false; ctx.top = ctx;
  $("mic").click(); await tick();
  check("insecure top-level: secure-address fix (not iframe text), no Latin",
    $("micError").innerHTML.includes("सुरक्षित पते") &&
    !$("micError").innerHTML.includes("छोटी खिड़की") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")), $("micError").innerHTML);
  ctx.isSecureContext = true; ctx.top = {}; ctx.__voice.micGranted = false;
  ctx.location = { href: "blob:https://artifact.example/1234" };
  ctx.navigator = { mediaDevices: { getUserMedia: async () => {
    const e = new Error("denied"); e.name = "NotAllowedError"; throw e; } } };
  $("mic").click(); await tick(); await tick();
  check("iframe blob:/srcdoc: manual instruction only, no 'button below', no dead button",
    $("micError").innerHTML.includes("सीधे ब्राउज़र में खोलिए") &&
    !$("micError").innerHTML.includes("नीचे के बटन") &&
    !$("micError").innerHTML.includes("micOpenFullBtn"), $("micError").innerHTML);
  ctx.location = { href: "https://example.com/demo-standalone.html" };
  let openedUrl = null, copiedUrl = null;
  ctx.open = url => { openedUrl = url; return {}; };
  ctx.navigator = { clipboard: { writeText: async t => { copiedUrl = t; } },
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } };
  ctx.__voice.showMicError("micDenied", "micFrameFix", "not-allowed");
  const openBtn = $("micError").querySelector("#micOpenFullBtn");
  const copyBtn = $("micError").querySelector("#micCopyLinkBtn");
  check("iframe with real https address: open-full-screen + copy-link buttons",
    !!openBtn && !!copyBtn, $("micError").innerHTML);
  openBtn.click();
  check("open-full-screen opens the page top-level", openedUrl === ctx.location.href, openedUrl);
  copyBtn.click(); await tick();
  check("copy-link copies the page address", copiedUrl === ctx.location.href, copiedUrl);
  ctx.top = ctx; ctx.__voice.micGranted = false;
  const sr2 = [];
  ctx.SpeechRecognition = class {
    constructor() { sr2.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    abort() { if (this.onerror) this.onerror({ error: "aborted" }); if (this.onend) this.onend(); }
  };
  $("mic").click(); await tick(); await tick();
  sr2[0].onerror({ error: "audio-capture" }); sr2[0].onend(); await tick();
  check("no-device banner has connect/switch-on fix",
    $("micError").innerHTML.includes("माइक जोड़िए") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")), $("micError").innerHTML);
  $("mic").click(); await tick(); await tick();
  sr2[1].onerror({ error: "network" }); sr2[1].onend(); await tick();
  check("network banner has internet fix",
    $("micError").innerHTML.includes("इंटरनेट चाहिए") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")), $("micError").innerHTML);
  $("mic").click(); await tick(); await tick();
  sr2[2].onerror({ error: "language-not-supported" }); sr2[2].onend(); await tick();
  check("language-not-supported banner is accurate (device language, not browser)",
    $("micError").innerHTML.includes("इस भाषा में आवाज़ से लिखना नहीं चलता") &&
    $("micError").innerHTML.includes("मेरी दुकान") &&
    !$("micError").innerHTML.includes("ऊपर कोई और भाषा") &&
    !/[A-Za-z]/.test($("micError").innerHTML.replace(/<[^>]*>/g, " ")), $("micError").innerHTML);

  // ---- round 3 regressions (tester round 2) ----
  // (3) micLangFix points to Profile in every language; the bar is gone
  // after a choice, so "pick above" must not survive anywhere.
  check("micLangFix: Profile in all languages, no 'above' left",
    ["मेरी दुकान", "నా దుకాణం", "என் கடை", "আমার দোকান", "माझे दुकान",
     "Profile below"].every(x => html.includes(x)) &&
    !html.includes("ऊपर कोई और भाषा") &&
    !html.includes("Pick another language above") &&
    !html.includes("Upar koi aur bhasha"));
  // (2) local overflow matches the artifact: clip, hidden fallback first
  check("overflow-x clip with hidden fallback (local == artifact)",
    html.includes("html,body{overflow-x:hidden;overflow-x:clip}"));
  // (5) typing discoverable on the exact first screen: keyboard hint on
  // the listening line, tapping the line opens the text box
  documentStub.body.classList.remove("show-fallback");
  check("keyboard hint on listening line + localized tap-to-type label",
    html.includes('class="kbdhint"') &&
    html.includes("body.show-fallback .kbdhint{display:none}") &&
    typeof $("listenWrap").onclick === "function" &&
    ($("listenWrap").getAttribute("aria-label") || "").includes("लिखकर"),
    $("listenWrap").getAttribute("aria-label"));
  $("listenWrap").click();
  check("tapping listening line opens typing",
    documentStub.body.classList.contains("show-fallback"));
  // (4) TTS splitter: abbreviations/decimals intact, real sentences split
  const split = ctx.__voice.splitSentences;
  check("TTS splitter keeps मि.ली./ml./Rs./decimals, splits sentences",
    JSON.stringify(split("दूध 500 मि.ली. सिर्फ़ 2 बचे। चीनी भी कम है।")) ===
      JSON.stringify(["दूध 500 मि.ली. सिर्फ़ 2 बचे।", "चीनी भी कम है।"]) &&
    JSON.stringify(split("Milk 500 ml. Only 2 left.")) ===
      JSON.stringify(["Milk 500 ml.", "Only 2 left."]) &&
    JSON.stringify(split("Rate 1.5 kg. Sugar is low.")) ===
      JSON.stringify(["Rate 1.5 kg.", "Sugar is low."]) &&
    JSON.stringify(split("Rs. 500 due. Pay soon.")) ===
      JSON.stringify(["Rs. 500 due.", "Pay soon."]) &&
    split("आज की बिक्री 4850 रुपये है। कल से ज़्यादा है।").length === 2,
    split("दूध 500 मि.ली. सिर्फ़ 2 बचे। चीनी भी कम है।"));
  ctx.__voice.stopVoice(); spoken.length = 0;
  await ctx.__voice.speakReply("दूध 500 मि.ली. सिर्फ़ 2 बचे। चीनी भी कम है।");
  const firstUtt = spoken.length === 1 ? spoken[0].text : "";
  finishSpeech(); await sleep(400);
  check("spoken reply: sentences one at a time with pause, abbreviation intact",
    firstUtt.includes("500 मि.ली. सिर्फ़") &&
    spoken.length === 1 && spoken[0].text.includes("चीनी भी कम है"),
    [firstUtt, spoken.map(u => u.text)]);
  await finishAllSpeech();
  // (1) stop AFTER the final transcript must send nothing and speak
  // nothing — stop button, mic tap, and language switch alike. The fake
  // recognition fires onend only when told, like a real browser abort.
  const sr3 = [];
  ctx.top = ctx; ctx.isSecureContext = true; ctx.__voice.micGranted = true;
  ctx.SpeechRecognition = class {
    constructor() { sr3.push(this); }
    start() { this.started = true; if (this.onstart) this.onstart(); }
    abort() { this.aborted = true; }  // onend arrives later, manually
  };
  const finalResult = inst => inst.onresult({ resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "आज की बिक्री" } }] });
  const noSendNoSpeak = () => spoken.length === 0 &&
    !$("reply").innerHTML.includes("4,850") &&
    ctx.__voice.state() === "idle" && ctx.__voice.convo() === false;
  spoken.length = 0;
  $("mic").click(); await tick(); await tick();
  finalResult(sr3[0]); $("stopVoice").click(); sr3[0].onend();
  await tick(); await tick();
  check("stop button after final transcript: no command, no TTS, idle",
    sr3[0].aborted === true && noSendNoSpeak(),
    [spoken.map(u => u.text), $("reply").innerHTML, ctx.__voice.state()]);
  $("mic").click(); await tick(); await tick();
  finalResult(sr3[1]); $("mic").click(); sr3[1].onend();
  await tick(); await tick();
  check("mic-tap stop after final transcript: no command, no TTS, idle",
    sr3[1].aborted === true && noSendNoSpeak(),
    [spoken.map(u => u.text), $("reply").innerHTML, ctx.__voice.state()]);
  $("mic").click(); await tick(); await tick();
  finalResult(sr3[2]); UI.setLang("en", true); sr3[2].onend();
  await tick(); await tick();
  check("language switch after final transcript: no command, no TTS, idle",
    sr3[2].aborted === true && noSendNoSpeak(),
    [spoken.map(u => u.text), $("reply").innerHTML, ctx.__voice.state()]);
  UI.setLang("hi", true);

  // ---- tester round: dead buttons (currentTarget null after await),
  // native bill, Escape, profile avatar, TTS honesty ----
  UI.setLang("en", true);
  const nullAfterAwait = async (btn) => {
    const ev = { currentTarget: btn, target: btn };
    const pr = btn.onclick(ev);
    ev.currentTarget = null; /* what a real browser does after dispatch */
    await pr; await tick();
    return btn.disabled === false;
  };
  $("entryText").value = "Ramesh took flour for 100, will pay in 5 days";
  check("addEntry re-enables when currentTarget is null after await",
    await nullAfterAwait($("addEntry")) && $("entryText").value === "");
  $("oCust").value = "Test Customer"; $("oItem").value = "Sugar"; $("oAmt").value = "200";
  check("addOrder re-enables when currentTarget is null after await",
    await nullAfterAwait($("addOrder")) && $("oCust").value === "");
  $("billCard").click();
  $("billText").value = "आटा 2 × 450\nचीनी 4 × 225\nतेल 6 × 120";
  const flourBefore = UI.brief.stock.find(x => x.sku === "flour10").stock;
  check("addBill: Hindi native example adds stock + button re-enables",
    await nullAfterAwait($("addBill")) &&
    UI.brief.stock.find(x => x.sku === "flour10").stock === flourBefore + 2 &&
    $("billResult").innerHTML.includes("Added"),
    [$("billResult").innerHTML, flourBefore]);
  check("festToggle re-enables when currentTarget is null after await",
    await nullAfterAwait($("festToggle")));
  await nullAfterAwait($("festToggle")); /* back off */
  $("modal").classList.add("on");
  (documentStub._handlers.keydown || []).forEach(f => f({ key: "Escape" }));
  check("Escape closes the modal", !$("modal").classList.contains("on"));
  check("profile avatar is a working button",
    typeof $("profileAvatar").onclick === "function" &&
    ($("profileAvatar").click(), $("toast").textContent.includes("Sharma")),
    $("toast").textContent);
  check("keyboard rows: credit + stock rows focusable, delegation actions, no inline handlers",
    $("riskList").innerHTML.includes('tabindex="0"') &&
    $("riskList").innerHTML.includes('data-action="customer"') &&
    $("stockList").innerHTML.includes('tabindex="0"') &&
    $("stockList").innerHTML.includes('data-action="stock-item"') &&
    $("creditDetail").innerHTML.includes('tabindex="0"') &&
    !/\son(click|keydown|error)=/.test(html));
  const pickV = ctx.__voice.pickVoiceFor;
  check("TTS: robotic voices penalised, none suitable -> null (no silent robot)",
    pickV("hi", [{ name: "eSpeak Hindi", lang: "hi-IN" },
      { name: "Microsoft Swara Online (Natural)", lang: "hi-IN" }]).name.includes("Swara") &&
    pickV("hi", [{ name: "Microsoft Hemant Desktop", lang: "hi-IN" }]) === null &&
    pickV("bn", [{ name: "Microsoft Tanishaa Online (Natural)", lang: "bn-IN" }]).name.includes("Tanishaa") &&
    pickV("mr", [{ name: "Microsoft Aarohi Online (Natural)", lang: "mr-IN" }]).name.includes("Aarohi"));
  UI.setLang("hi", true);
  check("spokenText: rupee comma not swallowed, % spoken as percent word",
    ctx.__voice.spokenText("₹4,850, कल से 12% ज़्यादा") ===
      "4850 रुपये, कल से 12 प्रतिशत ज़्यादा",
    ctx.__voice.spokenText("₹4,850, कल से 12% ज़्यादा"));
  check("chunkForSpeech: chunks of at most ~12 words",
    ctx.__voice.chunkForSpeech(
      "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.")
      .every(c => c.split(/\s+/).length <= 12),
    ctx.__voice.chunkForSpeech(
      "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen."));
  // round-2 recheck TTS: decimal amount, native digits, 12-word cap
  check("spokenText: ₹450.50 stays whole, ₹४५० native digits spoken",
    ctx.__voice.spokenText("कुल ₹450.50 है") === "कुल 450.50 रुपये है" &&
    ctx.__voice.spokenText("कुल ₹४५० है") === "कुल 450 रुपये है" &&
    ctx.__voice.spokenText("४५० ₹") === "450 रुपये",
    [ctx.__voice.spokenText("कुल ₹450.50 है"),
     ctx.__voice.spokenText("कुल ₹४५० है")]);
  const chunk13 = ctx.__voice.chunkForSpeech(
    "one two three four five six seven eight nine ten eleven 450 rupees today.");
  check("chunkForSpeech: 13-word boundary never exceeds 12, number kept with unit",
    chunk13.every(c => c.split(/\s+/).length <= 12) &&
    chunk13.some(c => c.includes("450 rupees")) &&
    ctx.__voice.chunkForSpeech(
      "one two three four five six seven eight nine ten eleven twelve thirteen.")
      .every(c => c.split(/\s+/).length <= 12),
    chunk13);
  UI.setLang("te", true); spoken.length = 0;
  $("reply").style.display = "block"; $("reply").innerHTML = "<div>జవాబు</div>";
  const spokeTe = await ctx.__voice.speakReply("ఈరోజు అమ్మకాలు బాగున్నాయి.");
  await tick();
  check("no Telugu voice on device: honest note, text stays, nothing spoken",
    spokeTe === false && spoken.length === 0 &&
    $("reply").innerHTML.includes("voicenote") &&
    $("reply").innerHTML.includes("సహజ గొంతు లేదు") &&
    ctx.__voice.state() === "idle",
    [spokeTe, spoken.length, $("reply").innerHTML]);
  UI.setLang("en", true);
  check("spokenText: English decimal + native digits",
    ctx.__voice.spokenText("Total ₹450.50 only") === "Total 450.50 rupees only" &&
    ctx.__voice.spokenText("Total ₹४५० only") === "Total 450 rupees only",
    ctx.__voice.spokenText("Total ₹450.50 only"));

  // round-2 recheck BLOCKER: low-stock Order buttons nested in a
  // role=button row must stay keyboard-live (Enter/Space on the button
  // must not bubble into the row handler and open the sheet instead),
  // in English and Hindi, all 3 rows; row itself still opens on Enter.
  const lowRowCheck = label => {
    const h = $("lowDetail").innerHTML;
    const rows = (h.match(/data-action="stock-item"/g) || []).length;
    const buttons = (h.match(/data-action="go" data-go="stock"/g) || []).length;
    const backs = (h.match(/data-action="back"/g) || []).length;
    check("low-stock rows + nested Order buttons are delegation actions (" + label + ")",
      rows === 3 && buttons === 3 && backs === 1 &&
      !/\son(click|keydown)=/.test(h),
      [rows, buttons, backs]);
  };
  lowRowCheck("en");
  UI.setLang("hi", true); lowRowCheck("hi");
  UI.setLang("en", true);

  // reset restores language bar, mic size class, budget slider (bug 11)
  $("budget").value = "15000";
  $("stockMoreBox").open = true; $("auditBox").open = true;
  $("addOrderBox").open = true;
  const resetEv = { currentTarget: $("resetBtn"), target: $("resetBtn") };
  const resetPr = $("resetBtn").onclick(resetEv);
  resetEv.currentTarget = null;
  await resetPr; await tick();
  check("resetBtn re-enables when currentTarget is null after await",
    $("resetBtn").disabled === false);
  check("reset restores English-primary first screen + language bar + budget 6000",
    UI.lang === "en" &&
    $("greet").innerHTML.includes("Hello, Sharma") &&
    [...$("langs").innerHTML.matchAll(/data-lang="([^"]+)"/g)][0][1] === "en" &&
    !documentStub.body.classList.contains("lang-chosen") &&
    !documentStub.body.classList.contains("show-fallback") &&
    !$("micError").classList.contains("on") &&
    String($("budget").value) === "6000" && $("scenNote").textContent === "" &&
    UI.brief.kpis.open_credit === 8215,
    [UI.lang, $("budget").value, $("scenNote").textContent]);
  check("reset closes Stock More + audit + add-order details",
    $("stockMoreBox").open === false && $("auditBox").open === false &&
    $("addOrderBox").open === false,
    [$("stockMoreBox").open, $("auditBox").open, $("addOrderBox").open]);
  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL UI SMOKE CHECKS PASS");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("SMOKE ERROR", e); process.exit(1); });
