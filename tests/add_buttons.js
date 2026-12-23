#!/usr/bin/env node
/* + Add in every section: Credit Book, Stock, Today's Sale, Orders.
   Runs the real demo-standalone.html script on a fake DOM (same harness
   style as smoke_ui.js): buttons present in each section, forms open,
   invalid input is refused in place, cancel changes nothing, valid
   adds update totals/home immediately, English + Hindi, persistence
   across a simulated reload. Run: node tests/add_buttons.js */
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "demo-standalone.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function makeEl(id) {
  const el = { id, style: {}, dataset: {}, children: [], textContent: "", innerHTML: "",
    value: id === "budget" ? "6000" : "", checked: true, disabled: false, open: false,
    placeholder: "", _attrs: {}, _classes: new Set(),
    setAttribute(k, v) { this._attrs[k] = v; }, removeAttribute(k) { delete this._attrs[k]; },
    _handlers: {},
    getAttribute(k) { return this._attrs[k]; },
    addEventListener(k, f) { (this._handlers[k] = this._handlers[k] || []).push(f); },
    focus() {}, scrollTo() {},
    click() { if (this.onclick) return this.onclick({ currentTarget: this, target: this }); } };
  el.classList = { add: c => el._classes.add(c), remove: c => el._classes.delete(c),
    toggle: (c, on) => on ? el._classes.add(c) : el._classes.delete(c),
    contains: c => el._classes.has(c) };
  return el;
}
function loadApp(storage) {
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
        const a = documentStub.getElementById("scen7"),
          b = documentStub.getElementById("scenSup");
        a.dataset.scen = "overdue_spike"; b.dataset.scen = "supplier_delay";
        return [a, b];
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
  const ctx = { console, document: documentStub, setTimeout, clearTimeout,
    setInterval, clearInterval, URL, Math, Date, JSON,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { getVoices: () => [], speak() {}, cancel() {},
      addEventListener() {} },
    location: { href: "https://localhost/demo-standalone.html" }, open: () => null };
  if (storage) ctx.localStorage = storage;
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; ctx.top = ctx;
  vm.createContext(ctx);
  vm.runInContext(script +
    "\n;globalThis.__UI={setLang,show,openAddSheet,saveAdd,closeSheet,goBack," +
    "get brief(){return brief},get lang(){return lang}};", ctx);
  return { ctx, UI: ctx.__UI, $: id => documentStub.getElementById(id),
    sheetOpen: () => documentStub.getElementById("modal").classList.contains("on") };
}
let failures = 0, checks = 0;
const check = (name, cond, extra) => {
  checks++;
  console.log((cond ? "PASS " : "FAIL ") + name +
    (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};
const tick = () => new Promise(r => setTimeout(r, 30));

(async () => {
  const store = {};
  const storage = { getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; } };
  const A = loadApp(storage); await tick();
  const { $, UI } = A;
  check("version marker v3", html.includes("KM-VOICE-ACTIONS-v3 2026-12-24"));
  check("+ Add buttons: sale/low/credit detail + udhaar/orders/stock sections",
    $("saleDetail").innerHTML.includes('data-kind="sale"') &&
    $("lowDetail").innerHTML.includes('data-kind="stock"') &&
    $("creditDetail").innerHTML.includes('data-kind="credit"') &&
    $("addCreditBtn").textContent.includes("+ Add") &&
    $("addOrderBtn").textContent.includes("+ Add") &&
    $("addStockBtn").textContent.includes("+ Add"),
    [$("addCreditBtn").textContent, $("addOrderBtn").textContent,
     $("addStockBtn").textContent]);
  check("home unchanged: 3 buttons, no Add on home",
    ($("homeCards").innerHTML.match(/class="homebtn"/g) || []).length === 3 &&
    !$("homeCards").innerHTML.includes("add-open"));

  /* credit: invalid -> cancel -> valid (Kumar separate from Gupta) */
  UI.show("creditbook"); UI.openAddSheet("credit");
  check("credit form opens with name/amount/item",
    A.sheetOpen() && $("sheetBody").innerHTML.includes('id="addName"') &&
    $("sheetBody").innerHTML.includes('id="addAmount"') &&
    $("sheetBody").innerHTML.includes("Add credit"), $("sheetBody").innerHTML.slice(0, 200));
  $("addName").value = ""; $("addAmount").value = "500";
  await UI.saveAdd("credit", null);
  check("credit invalid (no name) refused in place",
    A.sheetOpen() && $("addErr").textContent.includes("name") &&
    UI.brief.kpis.open_credit === 8215, $("addErr").textContent);
  UI.closeSheet();
  check("credit cancel changes nothing",
    !A.sheetOpen() && UI.brief.kpis.open_credit === 8215);
  UI.openAddSheet("credit");
  $("addName").value = "Ramesh Kumar"; $("addAmount").value = "500";
  $("addItem").value = "atta";
  await UI.saveAdd("credit", null); await tick();
  check("credit valid: total + home update, Kumar separate",
    !A.sheetOpen() && UI.brief.kpis.open_credit === 8715 &&
    $("homeCards").innerHTML.includes("₹8,715") &&
    UI.brief.credit_customers.some(g => g.customer === "Ramesh Kumar" && g.total === 500) &&
    UI.brief.credit_customers.find(g => g.customer === "Ramesh Gupta").total === 1075,
    UI.brief.kpis);

  /* sale */
  UI.show("sale"); UI.openAddSheet("sale");
  $("addAmount").value = "0";
  await UI.saveAdd("sale", null);
  check("sale invalid amount refused",
    A.sheetOpen() && UI.brief.sales.today === 4850, $("addErr").textContent);
  $("addItem").value = "sugar"; $("addAmount").value = "1200";
  $("addCustomer").value = "Priya";
  await UI.saveAdd("sale", null); await tick();
  check("sale valid: today + home update",
    UI.brief.sales.today === 6050 && $("saleDetail").innerHTML.includes("₹6,050") &&
    $("homeCards").innerHTML.includes("₹6,050"), UI.brief.sales);

  /* stock: existing qty, then new product, invalid new without price */
  UI.show("stock"); UI.openAddSheet("stock");
  $("addProduct").value = "sugar"; $("addQty").value = "10"; $("addPrice").value = "";
  await UI.saveAdd("stock", null); await tick();
  check("stock valid: sugar 6 -> 16",
    UI.brief.stock.find(x => x.sku === "sugar").stock === 16 &&
    $("stockList").innerHTML.includes("16"), UI.brief.stock);
  UI.openAddSheet("stock");
  $("addProduct").value = "__new__"; $("addName").value = "Coffee";
  $("addQty").value = "5"; $("addPrice").value = "";
  await UI.saveAdd("stock", null);
  check("stock new product without price refused",
    A.sheetOpen() && !UI.brief.stock.some(x => x.name === "Coffee"),
    $("addErr").textContent);
  $("addPrice").value = "180";
  await UI.saveAdd("stock", null); await tick();
  check("stock new product added",
    UI.brief.stock.some(x => x.name === "Coffee" && x.stock === 5), UI.brief.stock);

  /* order */
  UI.show("orders"); UI.openAddSheet("order");
  $("addCustomer").value = "Priya"; $("addItem").value = ""; $("addAmount").value = "450";
  await UI.saveAdd("order", null);
  check("order invalid (no item) refused",
    A.sheetOpen() && UI.brief.orders.length === 5, $("addErr").textContent);
  UI.closeSheet();
  UI.openAddSheet("order");
  $("addCustomer").value = "Priya"; $("addItem").value = "atta";
  $("addAmount").value = "450";
  await UI.saveAdd("order", null); await tick();
  check("order valid added on top",
    UI.brief.orders.length === 6 && UI.brief.orders[0].customer === "Priya" &&
    $("ordersList").innerHTML.includes("Priya"), UI.brief.orders.length);

  /* back from an Add sheet returns to the section */
  UI.openAddSheet("credit");
  UI.goBack();
  check("back closes Add sheet, still on orders",
    !A.sheetOpen(), A.sheetOpen());

  /* Hindi: buttons + form fully Devanagari, add works */
  UI.setLang("hi", true); await tick();
  check("Hindi + Add buttons Devanagari",
    $("addCreditBtn").textContent.includes("जोड़ें") &&
    $("addStockBtn").textContent.includes("जोड़ें") &&
    !/[A-Za-z]/.test($("addCreditBtn").textContent + $("addOrderBtn").textContent),
    [$("addCreditBtn").textContent, $("addOrderBtn").textContent]);
  UI.show("creditbook"); UI.openAddSheet("credit");
  check("Hindi credit form Devanagari",
    $("sheetBody").innerHTML.includes("उधार जोड़ें") &&
    $("sheetBody").innerHTML.includes("व्यक्ति का नाम"),
    $("sheetBody").innerHTML.slice(0, 200));
  $("addName").value = "Arjun Sharma"; $("addAmount").value = "300";
  $("addItem").value = "";
  await UI.saveAdd("credit", null); await tick();
  check("Hindi manual credit writes (8715 -> 9015)",
    UI.brief.kpis.open_credit === 9015, UI.brief.kpis);

  /* persistence across reload */
  const B = loadApp(storage); await tick();
  check("manual adds survive reload (localStorage)",
    B.UI.brief.kpis.open_credit === 9015 && B.UI.brief.sales.today === 6050 &&
    B.UI.brief.stock.find(x => x.sku === "sugar").stock === 16 &&
    B.UI.brief.orders.length === 6,
    [B.UI.brief.kpis, B.UI.brief.sales]);

  console.log(failures ? `\n${failures} FAILURE(S) of ${checks}` :
    `\nALL ${checks} ADD-BUTTON CHECKS PASS`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("ADD BUTTONS ERROR", e); process.exit(1); });
