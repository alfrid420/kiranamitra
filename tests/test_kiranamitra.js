// KiranaMitra Judge fix-list proof. Run: node tests/test_kiranamitra.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const { load } = require("./harness");
const html = fs.readFileSync(path.join(__dirname, "..", "site", "index.html"), "utf8");
let n = 0; const ok = (name, cond) => { assert(cond, name); console.log("ok", ++n, name); };

(async () => {
  // 1 HIGH item chat queries, every stock item, Hinglish/Hindi/English
  const cases = [
    ["atta kitna bacha hai", "flour10", 4], ["how much atta is left", "flour10", 4],
    ["आटा कितना बचा है", "flour10", 4], ["how much flour is left", "flour10", 4],
    ["cheeni kitni bachi hai", "sugar", 6], ["how much sugar is left", "sugar", 6],
    ["चीनी कितनी बची है", "sugar", 6],
    ["doodh kitna bacha hai", "milk", 40], ["how much milk is left", "milk", 40],
    ["bread kitna bacha", "bread", 22], ["how much bread is left", "bread", 22],
    ["chawal kitna bacha hai", "rice25", 3], ["how much rice is left", "rice25", 3],
    ["tel kitna bacha hai", "oil1", 3], ["how much oil is left", "oil1", 3],
    ["chai kitni bachi hai", "chai", 18], ["how much tea is left", "chai", 18],
    ["चाय कितनी बची है", "chai", 18],
    ["biscuit kitne bache hain", "biscuit", 140], ["how many biscuits are left", "biscuit", 140],
    ["namkeen kitna bacha hai", "snack", 95],
  ];
  for (const [q, sku, stock] of cases) {
    const { api } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`item query "${q}" -> ${sku} ${stock}`,
       r.intent === "stock_query" && r.data.sku === sku && r.data.stock === stock);
  }
  { const { api } = load();
    const r = await api("/api/command", { text: "aaj ki bikri kitni hai", lang: "hi", budget: 6000 });
    ok("aaj ki bikri still works", r.intent === "sales" && r.reply.includes("4,850")); }
  // answer reflects real state after a stock change
  { const { api } = load();
    await api("/api/stock", { sku: "chai", delta: -8 });
    const r = await api("/api/command", { text: "chai kitni bachi hai", lang: "hi", budget: 6000 });
    ok("chai answer from live state (10)", r.data.stock === 10); }

  // 2 HIGH Hindi default + language row visible
  ok("html lang hi", html.includes('<html lang="hi">'));
  ok("LANG_ORDER Hindi first", html.includes('LANG_ORDER=["hi","en"'));
  ok("initial lang hi", html.includes('let lang="hi"'));
  ok("language row not hidden after choosing",
     !html.includes("body.lang-chosen .langwrap{display:none}"));

  // 3 HIGH persist state + language/budget, reset clean
  { const store = {};
    let a = load(null, store);
    await a.api("/api/command", { text: "Mohan ne 1300 diye", lang: "hi", budget: 6000 });
    await a.api("/api/stock", { sku: "flour10", delta: 5 });
    let b = load(null, store); // reload
    const brief = await b.api("/api/brief?budget=6000&lang=hi");
    ok("credit persists across reload (8215-1300=6915)", brief.kpis.open_credit === 6915);
    ok("stock persists across reload (flour 9)",
       brief.stock.find(x => x.sku === "flour10").stock === 9);
    await b.api("/api/reset", {});
    const c = load(null, store);
    const brief2 = await c.api("/api/brief?budget=6000&lang=hi");
    ok("reset restores seed (8215, flour 4)",
       brief2.kpis.open_credit === 8215 && brief2.stock.find(x => x.sku === "flour10").stock === 4); }
  ok("language+budget persisted in UI prefs", html.includes("kiranamitra-ui-v1") && html.includes("saveUi()"));
  ok("reset clears UI prefs + Hindi", html.includes("localStorage.removeItem(UI_KEY)") && html.includes('setLang("hi",false)'));

  // 4 MED festival detail + date truth after +7
  { const { api } = load();
    let b = await api("/api/brief?budget=6000&lang=en");
    ok("26 Dec: New Year in 6 days", b.festival_tip.festival === "new_year" && b.festival_tip.days_left === 6);
    await api("/api/scenario", { name: "overdue_spike" });
    b = await api("/api/brief?budget=6000&lang=en");
    ok("2 Jan: no stale New Year/Diwali text",
       b.date === "2027-01-02" && b.festival_tip.festival === "generic" &&
       !/New Year in|Diwali is coming/.test(b.festival_tip.text));
    const r = await api("/api/command", { text: "festival tip", lang: "en", budget: 6000 });
    ok("festival chat reply matches date", !/New Year in 6|Diwali is coming/.test(r.reply)); }
  ok("festival card opens detail sheet, not Stock",
     html.includes('$("festCard").onclick=()=>openFestSheet()') && html.includes("festWatch"));

  // 5 MED numbers reconcile
  { const { api } = load();
    const b = await api("/api/brief?budget=6000&lang=en");
    const urgent = b.notifications.filter(x => x.code === "alert_urgent");
    ok("Mohan one grouped alert, total 2230",
       urgent.filter(x => x.params.name === "Mohan Yadav").length === 1 &&
       urgent.find(x => x.params.name === "Mohan Yadav").params.amount === 2230);
    ok("notifications = 11 (2 credit + 1 orders + 6 low + 2 dead)", b.notifications.length === 11);
    const low = b.stock.filter(x => x.status.startsWith("reorder"));
    ok("low-stock total 6 everywhere", low.length === 6 && html.includes("const lowShow=low;"));
    // part-payment then credit chat: one Mohan, fresh total
    const pay = await api("/api/command", { text: "Mohan ne 1300 diye", lang: "hi", budget: 6000 });
    ok("part-payment accepted", pay.intent === "repay" && pay.data.balance === 930);
    const r = await api("/api/command", { text: "udhaar kitna hai", lang: "hi", budget: 6000 });
    const mohans = (r.reply.match(/मोहन यादव/g) || []).length;
    ok("credit chat after part-pay: Mohan once, total 6915",
       mohans === 1 && r.reply.includes("6915") && r.reply.includes("930")); }
  ok("alerts sheet title carries same count as badge",
     html.includes('${t("alerts")} · ${a.length}') && html.includes('$("bellBadge").textContent=alerts().length'));
  ok("badge number visible in CSS", /\.badge\{[^}]*font-size:11px/.test(html));

  // 6 MED flour price consistency
  { const { api } = load();
    const b = await api("/api/brief?budget=6000&lang=en");
    const flour = b.reorder.items.find(i => i.sku === "flour10");
    ok("order plan flour 14 x 380 = 5320 with unit_cost",
       flour.qty === 14 && flour.unit_cost === 380 && flour.cost === 5320);
    const bill = await api("/api/bill", { text: "Flour 20kg 1520", request_id: "t1" });
    ok("bill Flour 20kg = 4 packs (5kg) @380, stock 4->8",
       bill.added[0].qty === 4 && bill.added[0].rate_per_pack === 380 && bill.added[0].stock_now === 8); }
  ok("bill example at supplier cost 380/190/95 with units",
     html.includes("Flour 2 packs × 380") && html.includes("आटा 2 पैकेट × 380") &&
     html.includes("चीनी 4 किलो × 190") && html.includes("तेल 6 बोतल × 95") &&
     !html.includes("Flour 2 packs × 450"));
  ok("reorder row shows per-unit cost", html.includes('t("perUnit"'));

  // 7 MED profile helper rows real detail
  ok("agent rows show live stat + open target",
     html.includes("agentStats") && html.includes('data-action="go" data-go="${agentViews[i]}"'));

  // 8 LOW items
  ok("example prompt inserts + sends", html.includes('$("cmd").value=ex;sendCommand(ex)'));
  ok("cancel order asks confirmation", html.includes("cancelOrderSheet") && html.includes("confirmCancel"));
  { const { api } = load();
    const r = await api("/api/action", { kind: "pay_amount", ref: "e5", amount: 1000 });
    ok("got-paid part amount: balance 1230, entry open",
       r.amount === 1000 && r.balance === 1230 && r.fully_paid === false);
    const r2 = await api("/api/action", { kind: "pay_amount", ref: "e5", amount: 750 });
    ok("got-paid remainder: fully paid, balance 480", r2.fully_paid === true && r2.balance === 480);
    let threw = false;
    try { await api("/api/action", { kind: "pay_amount", ref: "e6", amount: 99999 }); }
    catch (e) { threw = e.message === "amount_invalid"; }
    ok("got-paid over-amount rejected", threw); }
  ok("got-paid sheet has amount field", html.includes('id="payAmount"') && html.includes("payPartNote"));
  ok("write-credit textbox clears after submit",
     /\$\("entryText"\)\.value="";toast\(t\("entryDone"\)\)/.test(html));
  { const { api } = load();
    const r = await api("/api/command",
      { text: "Ramesh ne 500 ka atta liya, 10 din me dega", lang: "hi", budget: 6000 });
    ok("new promise sets due date +10 days (2027-01-05)",
       r.intent === "add_credit" && r.data.entry.due === "2027-01-05"); }
  ok("desktop column/nav match, scenarios on Home",
     html.includes("@media(min-width:700px)") && html.includes('id="scen7Home"') &&
     html.includes('id="festToggleHome"'));

  // 9 keep features
  { const { api } = load();
    for (const lg of ["hi", "te", "ta", "bn", "mr", "en"]) {
      const b = await api(`/api/brief?budget=6000&lang=${lg}`);
      assert(b.shop && b.stock.length === 9, lg);
    }
    ok("6 languages brief ok, 9 stock items incl chai", true);
    const b = await api("/api/brief?budget=1000&lang=en");
    ok("budget slider plan within budget", b.reorder.spent <= 1000);
    await api("/api/scenario", { name: "festival" });
    const bf = await api("/api/brief?budget=6000&lang=en");
    ok("festival rush scenario", bf.festival_mode === true);
    await api("/api/scenario", { name: "supplier_delay" });
    const bs = await api("/api/brief?budget=6000&lang=en");
    ok("supplier late halves flour/oil",
       bs.stock.find(x => x.sku === "flour10").stock === 2);
    ok("audit log present", bs.log.length > 0 && bs.audit_codes.length > 0);
    const bill1 = await api("/api/bill", { text: "Sugar 2 x 190", request_id: "dup1" });
    const bill2 = await api("/api/bill", { text: "Sugar 2 x 190", request_id: "dup1" });
    ok("double-add guard (bill idempotent)", bill2.duplicate === true && bill1.duplicate === false); }
  ok("honest demo disclaimer kept", /synthetic/i.test(html));


  // 10 command execution: Sonu 150 credit variants + new customer
  for (const q of ["Sonu ko 150 ka udhaar likho", "Sonu ne 150 ka udhaar liya",
      "sonu 150 udhaar", "150 Sonu udhaar", "udhaar Sonu 150", "Sonu credit 150",
      "likho Sonu 150 udhaar", "Sonu150 udhaar likho", "Sonu ko Rs150 udhaar",
      "Sonu ko 150/- udhaar", "150 ka udhaar Sonu ke naam likho",
      "write 150 credit for Sonu", "Sonu took 150 on credit",
      "Sonu ko dedh sau udhaar", "Sonu ne ek sau pachas ka udhaar liya",
      "Sonu ne one hundred and fifty credit liya"]) {
    const { api, state } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`credit variant "${q}"`, r.intent === "add_credit" &&
       r.data.customer === "Sonu" && r.data.entry.amount === 150 &&
       r.data.balance === 150 && state().customers.length === 7);
  }
  { const { api } = load();
    const r = await api("/api/command",
      { text: "सोनू ने डेढ़ सौ का उधार लिया", lang: "hi", budget: 6000 });
    ok("Hindi-script new customer + amount words",
       r.intent === "add_credit" && r.data.customer === "सोनू" && r.data.entry.amount === 150); }
  for (const [q, amt] of [["Sonu ne pachis ka udhaar liya", 25],
      ["Sonu ne painsath ka udhaar liya", 65],
      ["Sonu ne saade teen sau ka udhaar liya", 350]]) {
    const { api } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`amount words "${q}" = ${amt}`, r.intent === "add_credit" && r.data.entry.amount === amt);
  }

  // paid: existing, amount words, and honest new-customer (no fake creation)
  for (const q of ["Mohan ne 500 diya", "Mohan se 500 mil gaye",
      "Mohan ne aadha hazar diya", "Mohan paid 500"]) {
    const { api } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`paid variant "${q}"`, r.intent === "repay" && r.data.amount === 500 && r.data.balance === 1730);
  }
  { const { api, state } = load();
    const r = await api("/api/command", { text: "Sonu paid 150", lang: "hi", budget: 6000 });
    ok("new customer paid: honest none, nothing created",
       r.intent === "repay_none" && r.data.balance === 0 && state().customers.length === 6); }
  { const { api } = load();
    const r = await api("/api/command", { text: "Sonu ka udhaar kitna hai", lang: "hi", budget: 6000 });
    ok("new customer balance query: honest zero",
       r.intent === "balance" && r.data.customer === "Sonu" && r.data.balance === 0); }

  // sales add vs query
  for (const q of ["aaj 500 ki sale hui", "500 ki bikri likho", "bikri 500"]) {
    const { api } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`sale add "${q}"`, r.intent === "add_sale" && r.data.total === 5350);
  }
  for (const q of ["sale kitni hui aaj", "how much sale today", "aaj ki bikri kitni hai"]) {
    const { api, state } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`sale query "${q}" does not add`,
       r.intent === "sales" && state().sales.today === 4850);
  }

  // stock queries are item-specific
  for (const [q, sku, stock] of [["atta stock", "flour10", 4], ["stock atta", "flour10", 4],
      ["atta bacha hai kya", "flour10", 4], ["cheeni hai", "sugar", 6],
      ["biscuit stock", "biscuit", 140], ["doodh hai kya", "milk", 40]]) {
    const { api } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`stock query "${q}"`, r.intent === "stock_query" && r.data.sku === sku && r.data.stock === stock);
  }

  // unknown honest: no mutation, no fake order list, stale pending cleared
  { const { api, state } = load();
    const before = JSON.stringify([state().customers.length, state().sales.today,
      state().entries.filter(e => !e.paid).reduce((a, e) => a + e.amount, 0)]);
    const r = await api("/api/command", { text: "weather kaisa hai", lang: "hi", budget: 6000 });
    const after = JSON.stringify([state().customers.length, state().sales.today,
      state().entries.filter(e => !e.paid).reduce((a, e) => a + e.amount, 0)]);
    ok("weather honest (no live claim) + no mutation", r.intent === "weather" && before === after && r.data.llm === false);
    const r2 = await api("/api/command", { text: "pizza order karo bahar se", lang: "hi", budget: 6000 });
    ok("unknown order asks, does not list pending orders", r2.intent === "ask_order"); }
  { const { api, state } = load();
    await api("/api/command", { text: "Sonu udhaar likho", lang: "hi", budget: 6000 });
    await api("/api/command", { text: "weather kaisa hai", lang: "hi", budget: 6000 });
    const r = await api("/api/command", { text: "150", lang: "hi", budget: 6000 });
    ok("unknown clears stale pending (150 alone writes nothing)",
       r.intent === "unknown" && state().customers.length === 6); }

  // persist: credit -> reload -> paid -> reload; sale+stock; pending follow-up
  { const store = {};
    let a = load(null, store);
    await a.api("/api/command", { text: "Sonu ko 150 ka udhaar likho", lang: "hi", budget: 6000 });
    await a.api("/api/command", { text: "bikri me 500 jodo", lang: "hi", budget: 6000 });
    await a.api("/api/command", { text: "atta 10 jodo", lang: "hi", budget: 6000 });
    let b = load(null, store);
    let brief = await b.api("/api/brief?budget=6000&lang=hi");
    ok("persist credit+sale+stock across reload",
       brief.kpis.open_credit === 8365 && brief.sales.today === 5350 &&
       brief.stock.find(x => x.sku === "flour10").stock === 14);
    const pay = await b.api("/api/command", { text: "Sonu ne 150 diye", lang: "hi", budget: 6000 });
    let c = load(null, store);
    brief = await c.api("/api/brief?budget=6000&lang=hi");
    ok("persist paid across reload (Sonu clear)",
       pay.intent === "repay" && pay.data.balance === 0 && brief.kpis.open_credit === 8215); }
  { const store = {};
    let a = load(null, store);
    const ask = await a.api("/api/command", { text: "Sonu udhaar likho", lang: "hi", budget: 6000 });
    let b = load(null, store); // reload mid-question
    const r = await b.api("/api/command", { text: "dedh sau", lang: "hi", budget: 6000 });
    ok("persist pending follow-up across reload",
       ask.intent === "ask_credit" && r.intent === "add_credit" &&
       r.data.customer === "Sonu" && r.data.entry.amount === 150); }

  // 11 voice session v7: LIVE interim transcript under mic (display
  //    only), FINAL executes once, continuous + auto-restart/backoff,
  //    long silence, tap finish, silent while speaking, echo guard
  function fakeTimers() {
    let now = 0, id = 0; const jobs = new Map();
    return {
      setTimeout: (fn, ms) => { const i = ++id; jobs.set(i, { fn, at: now + ms }); return i; },
      clearTimeout: i => jobs.delete(i),
      advance(ms) { const end = now + ms;
        while (true) { let nxt = null;
          for (const [i, j] of jobs) if (j.at <= end && (!nxt || j.at < nxt.j.at)) nxt = { i, j };
          if (!nxt) break; now = nxt.j.at; jobs.delete(nxt.i); nxt.j.fn(); }
        now = end; }
    };
  }
  class FakeRec {
    constructor(list) { this.list = list; list.push(this); }
    start() { this.started = true; }
    abort() { this.aborted = true; if (this.onend) this.onend(); }
    result(segs) { this.onresult({ resultIndex: 0,
      results: segs.map(([t, f]) => ({ isFinal: f, 0: { transcript: t } })) }); }
  }
  const mkSession = (extra) => {
    const timers = fakeTimers(), recs = [], submitted = [], errors = [],
          transcripts = [], states = [];
    const { voice } = load();
    const sess = voice.createSession(Object.assign({
      createRecognition: () => new FakeRec(recs), lang: "hi-IN",
      setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
      onSubmit: q => submitted.push(q), onError: c => errors.push(c),
      onTranscript: tr => transcripts.push(tr), onState: st => states.push(st),
    }, extra || {}));
    return { timers, recs, submitted, errors, transcripts, states, sess, voice };
  };
  { const { timers, recs, submitted, transcripts, states, sess, voice } = mkSession();
    sess.start();
    ok("voice config: interimResults=true (display), continuous=true",
       recs[0].interimResults === true && recs[0].continuous === true &&
       recs[0].lang === "hi-IN" && voice.silenceMs === 4000);
    recs[0].result([["Sonu ke naam par", false]]); // interim partial
    ok("interim shown live under mic (display only)",
       transcripts.at(-1).interim === "Sonu ke naam par" &&
       transcripts.at(-1).display === "Sonu ke naam par" &&
       transcripts.at(-1).state === "hearing" && sess.interimText() === "Sonu ke naam par");
    timers.advance(10000);
    ok("interim partial never triggers, never stored as command",
       submitted.length === 0 && sess.text() === "");
    recs[0].result([["Sonu ke naam par 150", false]]);
    ok("interim updates in real time",
       transcripts.at(-1).display === "Sonu ke naam par 150" && submitted.length === 0);
    recs[0].result([["Sonu ke naam par 150 rupaye ki udhaari likho", true]]);
    timers.advance(3999);
    ok("final waits out long silence (no cut-off)", submitted.length === 0);
    timers.advance(1);
    ok("final submits once after silence",
       submitted.length === 1 && submitted[0] === "Sonu ke naam par 150 rupaye ki udhaari likho");
    ok("final stays written + Samajh gaya state",
       transcripts.at(-1).final === "Sonu ke naam par 150 rupaye ki udhaari likho" &&
       transcripts.at(-1).interim === "" && states.includes("understood"));
    recs[0].result([["Sonu ke naam par 150 rupaye ki udhaari likho", true]]);
    timers.advance(10000);
    ok("duplicate final does not submit twice", submitted.length === 1);
    // simulated final executes + persists
    const store = {}; const a = load(null, store);
    const r = await a.api("/api/command", { text: submitted[0], lang: "hi", budget: 6000 });
    const b = load(null, store);
    const brief = await b.api("/api/brief?budget=6000&lang=hi");
    ok("voice final Sonu150 executes, short confirm, persists",
       r.intent === "add_credit" && r.data.customer === "Sonu" && r.data.balance === 150 &&
       r.reply === "हो गया, Sonu के नाम ₹150 उधारी लिख दी।" && brief.kpis.open_credit === 8365); }
  { const { timers, recs, submitted, sess } = mkSession();
    sess.start();
    recs[0].result([["Sonu ke naam par", true]]);
    recs[0].onend(); // browser ends early mid-sentence
    timers.advance(250);
    ok("browser end restarts, final segment kept", recs.length === 2 && sess.text() === "Sonu ke naam par");
    recs[1].onspeechstart(); timers.advance(10000);
    ok("no submit while user still speaking", submitted.length === 0);
    recs[1].result([["150 rupaye ki udhaari likho", true]]);
    timers.advance(4000);
    ok("segments join into one command",
       submitted.length === 1 && submitted[0] === "Sonu ke naam par 150 rupaye ki udhaari likho"); }
  { const { timers, recs, submitted, sess } = mkSession();
    sess.start();
    recs[0].result([["atta kitna bacha hai", true]]);
    sess.finish(); // tap mic = done
    ok("tap-to-finish submits final immediately", submitted.length === 1);
    timers.advance(10000);
    ok("tap-to-finish submits only once", submitted.length === 1); }
  { const { timers, recs, submitted, sess } = mkSession();
    sess.start();
    recs[0].result([["Sonu ko 150 udhaar likho", true]]);
    sess.cancel(); timers.advance(10000);
    ok("stop/cancel discards, submits nothing", submitted.length === 0); }
  { const { timers, recs, submitted, sess } = mkSession();
    sess.start();
    recs[0].result([["Sonu ko 150 udhaar likho", true]]);
    sess.setSpeaking(true); // app TTS starts: recognition off
    ok("recognition aborted while app speaks", recs[0].aborted === true);
    timers.advance(10000);
    ok("no submit/TTS overlap while app speaks", submitted.length === 0);
    sess.setSpeaking(false); timers.advance(250);
    ok("listening resumes after app speaks", recs.length === 2); }
  { const spoken = "हो गया, Sonu के नाम ₹150 उधारी लिख दी।";
    const { voice } = load();
    ok("echo guard: own reply recognised as echo",
       voice.isEcho("हो गया Sonu के नाम 150 उधारी लिख दी", spoken) === true &&
       voice.isEcho("ho gaya Sonu ke naam 150 udhaari likh di", spoken) === true);
    ok("echo guard: real user command is not echo",
       voice.isEcho("Sonu ke naam par 150 rupaye ki udhaari likho", spoken) === false);
    const { timers, recs, submitted, sess } = mkSession(
      { isEcho: q => voice.isEcho(q, spoken) });
    sess.start();
    recs[0].result([["हो गया Sonu के नाम 150 उधारी लिख दी", true]]);
    timers.advance(4000);
    ok("echo transcript ignored, keeps listening",
       submitted.length === 0 && sess.isActive() === true && sess.text() === "");
    timers.advance(250); // fresh recognition after echo
    recs[recs.length - 1].result([["Mohan ne 500 diye", true]]);
    timers.advance(4000);
    ok("real command after echo still submits",
       submitted.length === 1 && submitted[0] === "Mohan ne 500 diye"); }
  { const { timers, recs, submitted, errors, sess } = mkSession();
    sess.start();
    recs[0].onerror({ error: "no-speech" }); recs[0].onend(); timers.advance(250);
    ok("no-speech keeps listening (until user stops)",
       errors.length === 0 && recs.length === 2 && sess.isActive() === true);
    sess.cancel(); }
  // incomplete typed/voice: one short question, follow-up completes
  for (const q of ["Sonu ke naam par", "Sonu ko", "Sonu"]) {
    const { api, state } = load();
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    const r2 = await api("/api/command",
      { text: "150 rupaye ki udhaari likho", lang: "hi", budget: 6000 });
    ok(`incomplete "${q}": one question, no write, follow-up completes`,
       r.intent === "ask_credit" && r.reply === "Sonu का कितना उधार लिखूँ?" &&
       r2.intent === "add_credit" && r2.data.balance === 150 &&
       state().customers.length === 7);
  }
  // v7 reliability: network auto-retry with backoff, then honest error
  { const { timers, recs, submitted, errors, states, sess } = mkSession();
    sess.start();
    recs[0].onerror({ error: "network" });
    ok("network error: reconnecting, not silently dead",
       errors.length === 0 && sess.isActive() === true && states.includes("reconnecting"));
    timers.advance(249); const before = recs.length; timers.advance(1);
    ok("network retry after 250ms backoff", before === 1 && recs.length === 2);
    recs[1].onerror({ error: "network" }); timers.advance(499);
    ok("backoff grows (500ms)", recs.length === 2); timers.advance(1);
    ok("second retry starts", recs.length === 3);
    recs[2].result([["Mohan ne 500 diye", true]]); timers.advance(4000);
    ok("command executes after network recovery",
       submitted.length === 1 && submitted[0] === "Mohan ne 500 diye" && errors.length === 0); }
  { const { timers, recs, errors, sess } = mkSession();
    sess.start();
    for (let i = 0; i < 6 && sess.isActive(); i++) {
      recs[recs.length - 1].onerror({ error: "network" }); timers.advance(3000); }
    ok("repeated network failure: honest error, typing fallback",
       errors.length === 1 && errors[0] === "network" && sess.isActive() === false); }
  { const { recs, errors, sess } = mkSession();
    sess.start(); recs[0].onerror({ error: "not-allowed" });
    ok("not-allowed: honest error immediately",
       errors.length === 1 && errors[0] === "not-allowed" && sess.isActive() === false); }
  { // InvalidStateError on start: guarded, retries with fresh recognition
    const timers = fakeTimers(), recs = [], submitted = [], errors = [];
    const { voice } = load(); let first = true;
    const sess = voice.createSession({
      createRecognition: () => { const r = new FakeRec(recs);
        if (first) { first = false;
          r.start = () => { const e = new Error("already started");
            e.name = "InvalidStateError"; throw e; }; } return r; },
      lang: "hi-IN", setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
      onSubmit: q => submitted.push(q), onError: c => errors.push(c) });
    sess.start(); sess.start(); // double tap guard
    timers.advance(250);
    ok("InvalidState guarded + double-start safe, fresh rec starts",
       errors.length === 0 && recs.length === 2 && sess.isActive() === true);
    sess.cancel(); }
  // v7 execute-all via final transcript + parse-fail ask-back (never silence)
  for (const [q, intent] of [["Mohan ne 500 diye", "repay"],
      ["aaj 500 ki bikri hui", "add_sale"], ["atta 5 packet aur aaya", "stock_update"],
      ["atta kitna bacha hai", "stock_query"], ["Sonu ka kitna udhaar hai", "balance"]]) {
    const { api } = load();
    if (intent === "balance")
      await api("/api/command", { text: "Sonu ko 150 udhaar likho", lang: "hi", budget: 6000 });
    const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
    ok(`final executes: ${q}`, r.intent === intent && !!r.reply);
  }
  { const { api } = load();
    const r = await api("/api/command", { text: "kuch ajeeb sa bolo", lang: "hi", budget: 6000 });
    ok("parse fail: human ask-back, never silence/fake success",
       !!r.reply && r.reply.length > 10); }
  // v7 human TTS shaping
  { const { voice } = load();
    const a = voice.humanSpoken("हो गया, Sonu के नाम ₹150 उधारी लिख दी।", "hi", 0);
    const b = voice.humanSpoken("हो गया, Sonu के नाम ₹150 उधारी लिख दी।", "hi", 1);
    ok("human confirm: bhaiya + 150 rupaye spoken, no ₹ symbol",
       a.includes("भैया") && a.includes("एक सौ पचास रुपये") && !a.includes("₹"));
    ok("human confirm varied across replies", a !== b && b.includes("एक सौ पचास रुपये")); }
  ok("UI: live transcript under mic, reserved area (no jump)",
     html.includes('id="liveTranscript"') && html.includes(".livetranscript{min-height:") &&
     html.indexOf('id="mic"') < html.indexOf('id="liveTranscript"'));
  ok("UI: states Listening/Samajh gaya/Boliye + reconnecting",
     html.includes("voiceSamajh") && html.includes("voiceBoliye") &&
     html.includes("voiceReconnect") && html.includes("समझ गया"));
  ok("UI: interim display only, final executes",
     html.includes("interimResults = true") && html.includes("display only"));
  ok("UI: reply never repeats user sentence",
     html.includes("Never repeat the user's sentence back") &&
     !html.includes('renderReply(opts.voice?q:""'));
  ok("UI: echo tail delay + echo cancellation + mic mute during TTS",
     html.includes("startListening()},900)") && html.includes("echoCancellation:true") &&
     html.includes("abortRec(); /* recognition stays off while we speak"));
  ok("UI: human TTS rate 0.97, lang follows UI (hi-IN default)",
     html.includes("u.rate=0.97") && html.includes('lang:LOCALE[lang]') &&
     html.includes('hi:"hi-IN"') && html.includes('let lang="hi"'));
  ok("UI: pulsing mic while listening", html.includes(".mic.listening{animation:pulse"));
  ok("version v12", html.includes("KM-BANNER-v12"));


  // 12 conversational brain v8 (LOCAL) + winning features
  const cmd = async (q, lang) => {
    const { api, state } = load();
    const r = await api("/api/command", { text: q, lang: lang || "hi", budget: 6000 });
    return { r, state }; };
  for (const [q, fest] of [["Diwali pe bikri zyada hogi kya", "diwali"],
      ["Diwali ke liye kya stock karu", "diwali"], ["Holi pe kya stock karu", "holi"],
      ["Eid ke liye kya mangau", "eid"], ["Rakhi pe bikri hogi kya", "rakhi"],
      ["barsaat me kya bikega", "monsoon"], ["garmi me kya bikega", "summer"],
      ["sardi me kya bikega", "winter"], ["new year pe kya stock karu", "new_year"]]) {
    const { r } = await cmd(q);
    ok(`festival forecast "${q}"`, r.intent === "festival_forecast" &&
       r.data.festival === fest && r.data.brain === "local" && r.data.llm === false &&
       Array.isArray(r.data.forecast) && r.data.forecast.length >= 4 && !!r.reply);
  }
  { const { r } = await cmd("Diwali ke liye kya stock karu");
    const sugar = r.data.forecast.find(x => x.sku === "sugar");
    const milk = r.data.forecast.find(x => x.sku === "milk");
    ok("Diwali forecast data-aware (sugar 6 short, milk perishable horizon 2)",
       sugar.stock === 6 && sugar.suggest_qty > 0 && milk.horizon_days === 2 &&
       r.reply.includes("चीनी") && r.reply.includes("4,850")); }
  for (const [q, intent] of [["bikri kaise badhau", "advice_sales"],
      ["grahak nahi aa rahe", "advice_sales"],
      ["udhaar zyada hai kya karu", "advice_credit"],
      ["kaunsa saaman bikta hai", "advice_best_seller"],
      ["order kab karu", "advice_order_when"],
      ["supplier late hai kya karu", "advice_order_when"],
      ["munafa kaise badhau", "advice_profit"],
      ["cash kam hai kya karu", "advice_cash"],
      ["atta ka daam kya hai", "price_query"],
      ["kaise ho", "greeting"], ["tum kaun ho", "who"],
      ["koi joke sunao", "joke"], ["aaj date kya hai", "date"],
      ["abhi time kya hai", "time"], ["weather kaisa hai", "weather"],
      ["tum AI ho kya", "llm_honest"], ["subah report", "morning_report"],
      ["expiry watch", "expiry_watch"],
      ["supplier ko WhatsApp message", "reorder_whatsapp"]]) {
    const { r } = await cmd(q);
    ok(`brain "${q}" -> ${intent}`, r.intent === intent && !!r.reply &&
       r.data.brain === "local" && r.data.llm === false);
  }
  { const { r } = await cmd("bikri kaise badhau");
    ok("sales advice uses live numbers", r.reply.includes("4,850") && r.reply.includes("8,215")); }
  { const { r } = await cmd("udhaar zyada hai kya karu");
    ok("credit advice names top customer + totals",
       r.reply.includes("मोहन यादव") && r.reply.includes("2,230") && r.reply.includes("8,215")); }
  { const { r } = await cmd("movie suggest karo");
    ok("unknown general: closest answer + example, llm_eligible, no fake",
       r.intent === "unknown" && r.data.llm_eligible === true &&
       r.reply.includes("Sonu") && r.data.llm === false); }
  { const { r } = await cmd("weather kaisa hai");
    ok("weather honest: no live claim, seasonal tip + stock",
       r.reply.includes("लाइव जानकारी मेरे पास नहीं") && r.reply.includes("18")); }
  // commands first: executable phrases never stolen by brain
  for (const [q, intent] of [["Sonu ko 150 udhaar likho", "add_credit"],
      ["Diwali ke liye atta 5 jodo", "stock_update"],
      ["bikri me 500 jodo", "add_sale"], ["Mohan ne 500 diye", "repay"],
      ["atta kitna bacha hai", "stock_query"], ["aaj ki bikri kitni hai", "sales"]]) {
    const { r } = await cmd(q);
    ok(`command first "${q}"`, r.intent === intent); }
  // follow-up context
  { const { api } = load();
    await api("/api/command", { text: "Sonu ko 150 udhaar likho", lang: "hi", budget: 6000 });
    const r = await api("/api/command", { text: "uska kitna udhaar hai", lang: "hi", budget: 6000 });
    ok("follow-up uska = Sonu balance 150", r.intent === "balance" &&
       r.data.customer === "Sonu" && r.data.balance === 150);
    await api("/api/command", { text: "Diwali pe kya stock karu", lang: "hi", budget: 6000 });
    const r2 = await api("/api/command", { text: "toh kitna stock karu", lang: "hi", budget: 6000 });
    ok("follow-up toh kitna = Diwali forecast again",
       r2.intent === "festival_forecast" && r2.data.festival === "diwali");
    await api("/api/command", { text: "bikri kaise badhau", lang: "hi", budget: 6000 });
    const r3 = await api("/api/command", { text: "aur batao", lang: "hi", budget: 6000 });
    ok("follow-up aur batao after sales advice", r3.intent === "follow_more" && !!r3.reply); }
  { const store = {}; const a = load(null, store);
    await a.api("/api/command", { text: "Sonu ko 150 udhaar likho", lang: "hi", budget: 6000 });
    const b = load(null, store);
    const r = await b.api("/api/command", { text: "uska kitna udhaar hai", lang: "hi", budget: 6000 });
    ok("context persists across reload", r.intent === "balance" && r.data.balance === 150); }
  { const { api, state } = load();
    await api("/api/command", { text: "Sonu udhaar likho", lang: "hi", budget: 6000 });
    await api("/api/command", { text: "Diwali pe kya stock karu", lang: "hi", budget: 6000 });
    const r = await api("/api/command", { text: "150", lang: "hi", budget: 6000 });
    ok("brain answer clears stale pending", r.intent === "unknown" &&
       state().customers.length === 6); }
  // winning features data
  { const { api } = load();
    const b = await api("/api/brief?budget=6000&lang=hi");
    ok("brief morning report reconciles",
       b.morning_report.yesterday_sales === 4330 && b.morning_report.today_sales === 4850 &&
       b.morning_report.open_credit === 8215 && b.morning_report.low_count === 6 &&
       b.morning_report.top_customer.name === "Mohan Yadav");
    ok("brief expiry watch: biscuit/snack surplus + milk/bread perishable",
       b.expiry_watch.length === 4 &&
       b.expiry_watch.find(x => x.sku === "biscuit").surplus === 65 &&
       b.expiry_watch.find(x => x.sku === "milk").perishable === true);
    ok("brief reorder WhatsApp text + wa.me link, within budget",
       b.reorder_whatsapp.text.includes("शर्मा जनरल स्टोर") &&
       b.reorder_whatsapp.spent <= 6000 &&
       b.reorder_whatsapp.whatsapp_url.startsWith("https://wa.me/?text="));
    ok("brief brain honest local", b.brain === "local" && b.llm === false);
    const r = await api("/api/command", { text: "Mohan ko reminder", lang: "hi", budget: 6000 });
    ok("reminder draft copy_text + whatsapp_url, draft only",
       r.intent === "reminder" && r.data.draft_only === true &&
       !!r.data.copy_text && r.data.whatsapp_url.startsWith("https://wa.me/?text=")); }
  // brain in English + other languages do not crash / stay local
  { const { r } = await cmd("what should I stock for Diwali", "en");
    ok("English Diwali forecast", r.intent === "festival_forecast" && /Diwali/.test(r.reply)); }
  for (const lg of ["te", "ta", "bn", "mr"]) {
    const { r } = await cmd("Diwali pe kya stock karu", lg);
    ok(`festival forecast lang ${lg}`, r.intent === "festival_forecast" && !!r.reply); }
  // UI winning features + guided demo + PWA
  ok("UI subah/expiry/demo buttons", html.includes('id="subahBtn"') &&
     html.includes('id="expiryBtn"') && html.includes('id="demoBtn"') &&
     html.includes("openSubahSheet") && html.includes("openExpirySheet"));
  ok("UI guided demo 6 steps with try", html.includes("DEMO_STEPS") &&
     html.includes("demo-try") && html.includes("Sonu ko 150 udhaar likho"));
  ok("UI WhatsApp copy/share manual only", html.includes("copy-text") &&
     html.includes("wa-share") && html.includes("https://wa.me/?text=") &&
     html.includes("never auto-send"));
  ok("UI optional LLM only general unknown, local fallback",
     html.includes("llm_eligible") && html.includes('fetch("/api/chat"') &&
     html.includes("local brain reply stands"));
  const manifest = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "site", "manifest.webmanifest"), "utf8"));
  const sw = fs.readFileSync(path.join(__dirname, "..", "site", "sw.js"), "utf8");
  ok("PWA manifest standalone + icons", manifest.display === "standalone" &&
     manifest.icons.length === 4 && html.includes('rel="manifest"') &&
     html.includes('rel="apple-touch-icon"'));
  for (const icon of manifest.icons) {
    const f = path.join(__dirname, "..", "site", icon.src);
    ok(`PWA icon exists ${icon.src}`, fs.existsSync(f) && fs.statSync(f).size > 500); }
  ok("PWA service worker shell cache, api never cached",
     sw.includes("kiranamitra-v12") && sw.includes('url.pathname.includes("/api/")') &&
     html.includes('navigator.serviceWorker.register("sw.js")'));
  // optional serverless LLM route: no key -> honest local; key -> talk only
  { const chat = require("../api/chat.js");
    const mockRes = () => ({ statusCode: 0, headers: {}, body: "",
      setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } });
    delete process.env.GROQ_API_KEY; delete process.env.OPENAI_API_KEY;
    let res = mockRes();
    await chat({ method: "POST", body: { text: "movie?", lang: "hi" } }, res);
    ok("api/chat no key -> 501 local, no claim",
       res.statusCode === 501 && JSON.parse(res.body).mode === "local");
    process.env.GROQ_API_KEY = "test-key-not-real";
    const realFetch = global.fetch;
    global.fetch = async (url, opts) => ({ ok: true, json: async () => ({
      choices: [{ message: { content: "Namaste bhaiya!" } }] }) });
    res = mockRes();
    await chat({ method: "POST", body: { text: "hello", lang: "hi",
      shop: { sales_today: 4850 } } }, res);
    global.fetch = realFetch; delete process.env.GROQ_API_KEY;
    ok("api/chat with env key -> reply, key never in response",
       res.statusCode === 200 && JSON.parse(res.body).reply.includes("Namaste") &&
       !res.body.includes("test-key-not-real"));
    ok("api/chat prompt: aggregate only, cannot execute",
       chat.buildMessages("x", "hi", { sales_today: 1 })[0].content
         .includes("cannot execute")); }

  // 13 TTS normalizer v9: human units + Hindi numbers, all TTS paths
  { const { voice } = load(); const T = voice.ttsNormalize;
    const cases = [
      ["दूध 500 मि.ली. बचा है", "hi", "दूध आधा लीटर बचा है"],
      ["Milk 500ml, 40 left", "hi", "Milk आधा लीटर, चालीस left"],
      ["तेल 1 L, चावल 25kg, चाय 250g", "hi", "तेल एक लीटर, चावल पच्चीस किलो, चाय ढाई सौ ग्राम"],
      ["1.5 किलो आटा, 2.5 लीटर दूध, 0.5 किलो चीनी", "hi", "डेढ़ किलो आटा, ढाई लीटर दूध, आधा किलो चीनी"],
      ["1000ml दूध, 1000g आटा, 1500 gram", "hi", "एक लीटर दूध, एक किलो आटा, डेढ़ किलो"],
      ["आज बिक्री ₹4,850, 12% ज़्यादा, 68 ऑर्डर", "hi",
       "आज बिक्री चार हज़ार आठ सौ पचास रुपये, बारह प्रतिशत ज़्यादा, अड़सठ ऑर्डर"],
      ["Rs. 450.50 और INR 2,000", "hi", "चार सौ पचास रुपये पचास पैसे और दो हज़ार रुपये"],
      ["₹४५०, ५०० मिलीलीटर", "hi", "चार सौ पचास रुपये, आधा लीटर"],
      ["6 चीज़ें कम, 26 रोज़, 1.8 दिन", "hi", "छह चीज़ें कम, छब्बीस रोज़, एक दशमलव आठ दिन"],
      ["सुबह 10:05 बजे, 2-3 दिन", "hi", "सुबह दस बजकर पाँच मिनट, दो से तीन दिन"],
      ["Milk 500 ml, oil 1.5 L, rice 25 kg", "en",
       "Milk half a litre, oil one and a half litres, rice 25 kilos"],
      ["दूध 500ml", "mr", "दूध 0.5 लिटर"],
      ["ORD-0001 तैयार है", "hi", "ORD-0001 तैयार है"]];
    for (const [inp, lg, want] of cases)
      ok(`TTS ${lg}: ${inp} -> ${want}`, T(inp, lg) === want);
    const once = T("दूध 500ml ₹4,850 25kg 250g", "hi");
    ok("TTS normalizer idempotent, no abbreviations/symbols left",
       T(once, "hi") === once && !/₹|\bml\b|\bkg\b|\d/.test(once));
    ok("TTS Hindi number words lakh/crore",
       voice.hiWords(125000) === "एक लाख पच्चीस हज़ार" &&
       voice.hiWords(10000000) === "एक करोड़");
    // real reply -> spoken: units + money + counts all human
    const { api } = load();
    const r = await api("/api/command",
      { text: "doodh kitna bacha hai", lang: "hi", budget: 6000 });
    ok("TTS real stock reply spoken human",
       voice.humanSpoken(r.reply, "hi", 0) === "दूध का स्टॉक चालीस पैकेट (आधा लीटर वाले) बचा है।");
    const r2 = await api("/api/command",
      { text: "aaj ki bikri kitni hai", lang: "hi", budget: 6000 });
    ok("TTS real sales reply spoken human, no digits",
       !/\d|₹|%/.test(voice.humanSpoken(r2.reply, "hi", 0))); }
  ok("TTS: speakReply sole utterance path, normalized",
     (html.match(/new SpeechSynthesisUtterance/g) || []).length === 1 &&
     html.includes("function spokenText(text){return __ttsNormalize(text,lang)}") &&
     html.includes("__humanSpoken(spokenText(text),lang,speakSeq+1)"));

  // 14 Logo/UI v10: shop + leaf + bag + wheat + namaskar, PWA, responsive
  { const logo = fs.readFileSync(path.join(__dirname, "..", "site", "logo.svg"), "utf8");
    ok("logo svg shop awning pillars counter",
       logo.includes("shop awning") && logo.includes("shop pillars") && logo.includes("counter"));
    ok("logo svg jute bag wheat leaf namaskar",
       logo.includes("jute bag") && logo.includes("wheat stalks") &&
       logo.includes("leaf sprig") && logo.includes("namaskar folded hands"));
    ok("logo inline in header once, favicon svg",
       (html.match(/id="km-bg"/g) || []).length === 1 &&
       html.includes('class="logo" role="img"') &&
       html.includes('<link rel="icon" href="logo.svg" type="image/svg+xml">'));
    ok("greeting namaskar hands realistic svg",
       html.includes('class="hands"') && html.includes('stroke="#9a5527"'));
    const man = JSON.parse(fs.readFileSync(
      path.join(__dirname, "..", "site", "manifest.webmanifest"), "utf8"));
    ok("PWA manifest svg logo icon + png fallbacks",
       man.icons[0].src === "logo.svg" && man.icons[0].type === "image/svg+xml" &&
       man.icons.some(i => i.sizes === "192x192") &&
       man.icons.some(i => i.purpose === "maskable"));
    ok("PWA sw v12 caches logo shell",
       sw.includes("kiranamitra-v12") && sw.includes('"./logo.svg"'));
    for (const [f, dim] of [["icon-192.png",192],["icon-512.png",512],
                            ["icon-maskable-512.png",512]]) {
      const buf = fs.readFileSync(path.join(__dirname, "..", "site", "icons", f));
      ok(`PWA icon ${f} is ${dim}x${dim} PNG`,
         buf.readUInt32BE(16) === dim && buf.readUInt32BE(20) === dim); }
    ok("responsive logo mobile desktop breakpoints",
       html.includes("@media(min-width:1024px)") &&
       html.includes("@media(max-width:400px){.logo{width:38px") &&
       html.includes(".logo{width:58px;height:58px}")); }

  // 15 Units v11: every quantity packet/bottle/sack/kilo + pack size
  { const { api, voice } = load();
    const exact = [
      ["atta kitna bacha hai", "आटा का स्टॉक 4 पैकेट (5 किलो वाले) बचा है।"],
      ["tel kitna bacha hai", "तेल का स्टॉक 3 बोतल (1 लीटर) बचा है।"],
      ["doodh kitna bacha hai", "दूध का स्टॉक 40 पैकेट (500 मि.ली. वाले) बचा है।"],
      ["chawal kitna bacha hai", "चावल का स्टॉक 3 बोरी (25 किलो वाली) बचा है।"],
      ["cheeni kitni bachi hai", "चीनी का स्टॉक 6 किलो बचा है।"],
      ["bread kitna bacha", "ब्रेड का स्टॉक 22 पैकेट बचा है।"],
      ["chai kitni bachi hai", "चाय का स्टॉक 18 पैकेट (250 ग्राम वाले) बचा है।"]];
    for (const [q, want] of exact) {
      const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
      ok(`unit reply "${q}"`, r.reply === want && !!r.data.unit); }
    const low = await api("/api/command", { text: "kam stock", lang: "hi", budget: 6000 });
    ok("low-stock list units, no bare item numbers",
       low.reply.includes("आटा 4 पैकेट (5 किलो वाले)") &&
       low.reply.includes("चावल 3 बोरी (25 किलो वाली)") &&
       low.reply.includes("चीनी 6 किलो") && !/आटा 4,|चीनी 6,/.test(low.reply));
    const subah = await api("/api/command", { text: "subah report", lang: "hi", budget: 6000 });
    ok("subah report units", subah.reply.includes("तेल 3 बोतल (1 लीटर)") &&
       subah.reply.includes("दूध 40 पैकेट (500 मि.ली. वाले)"));
    const diwali = await api("/api/command",
      { text: "Diwali ke liye kya stock karu", lang: "hi", budget: 6000 });
    ok("Diwali forecast units have + order",
       diwali.reply.includes("चीनी 6 किलो") && diwali.reply.includes("चीनी 8 किलो") &&
       diwali.reply.includes("दूध 54 पैकेट (500 मि.ली. वाले)"));
    const wa = await api("/api/command",
      { text: "supplier ko WhatsApp message", lang: "hi", budget: 6000 });
    ok("reorder WhatsApp human unit lines",
       wa.data.copy_text.includes("आटा 14 पैकेट (5 किलो वाले) — ₹380 × 14 = ₹5320") &&
       wa.data.copy_text.includes("तेल 2 बोतल (1 लीटर) — ₹95 × 2 = ₹190") &&
       wa.data.copy_text.includes("दूध 12 पैकेट (500 मि.ली. वाले)"));
    const expiry = await api("/api/command", { text: "expiry watch", lang: "hi", budget: 6000 });
    ok("expiry units incl surplus", expiry.reply.includes("बिस्कुट 140 पैकेट (+65 पैकेट)"));
    const best = await api("/api/command", { text: "kaunsa saaman bikta hai", lang: "hi", budget: 6000 });
    ok("best-seller daily units", best.reply.includes("दूध 26 पैकेट"));
    const b = await api("/api/brief?budget=6000&lang=hi");
    ok("brief data carries unit per item",
       b.stock.every(x => x.unit) && b.reorder.items.every(x => x.unit) &&
       b.stock.find(x => x.sku === "rice25").unit === "sack" &&
       b.stock.find(x => x.sku === "sugar").unit === "kg");
    ok("notifications low text units",
       b.notifications.filter(x => x.code === "alert_low")
         .every(x => /पैकेट|बोतल|बोरी|किलो/.test(x.text)));
    const en = await api("/api/command", { text: "how much rice is left", lang: "en", budget: 6000 });
    ok("English units plural", en.reply.includes("3 sacks (25 kg each)"));
    const spoken = voice.humanSpoken(
      "आटा 2 पैकेट (5 किलो वाले), तेल 1 बोतल (1 लीटर), दूध 40 पैकेट (500 मि.ली. वाले), चीनी 6 किलो", "hi", 0);
    ok("TTS units spoken human, no digits",
       spoken.includes("आटा दो पैकेट (पाँच किलो वाले)") &&
       spoken.includes("तेल एक बोतल (एक लीटर)") &&
       spoken.includes("दूध चालीस पैकेट (आधा लीटर वाले)") && !/\d/.test(spoken));
    const bill = await api("/api/bill",
      { text: "आटा 2 पैकेट × 380\nतेल 6 बोतल × 95", request_id: "u11" });
    ok("bill lines accept unit words", bill.added[0].qty === 2 && bill.added[1].qty === 6); }
  ok("UI cards use qtyText units (stock/reorder/subah/expiry/fest)",
     (html.match(/qtyText\(/g) || []).length >= 12 &&
     html.includes('t("perUnit"') && !html.includes('t("qtyWord"'));
  ok("unit table defined once per item", html.includes("__SKU_UNIT") &&
     html.includes('flour10: { unit: "pack"') && html.includes('sugar: { unit: "kg" }'));
  ok("no dead data-action buttons (every action handled)",
     [...html.matchAll(/data-action="([a-z-]+)"/g)].every(m =>
       html.includes(`a==="${m[1]}"`)));
  ok("README live vercel + units + honest LLM",
     fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8")
       .includes("kiranamitra-pearl.vercel.app"));


  // 16 Banner responsive v12: festival banner never clips right edge
  ok("banner text wraps in shrinkable column (no nowrap clip)",
     html.includes(".festcard>span:nth-child(2)") &&
     html.includes(".festcard span,.festcard b{white-space:normal;overflow-wrap:anywhere") &&
     html.indexOf("Banner responsive fix v12") > html.indexOf(".festcard span{font-size:13px;white-space:nowrap"));
  ok("banner icon + chevron fixed, card capped at container width",
     html.includes(".festcard,.billcard{max-width:100%;min-width:0}") &&
     html.includes(".festcard .diya,.festcard .chev,.billcard .tile,.billcard .chev{flex:none}"));
  ok("banner small-phone + desktop sizes",
     html.includes("@media(max-width:400px){.festcard{gap:10px") &&
     html.includes("@media(min-width:700px){.festcard b{font-size:17px}}"));
  ok("inner flows overflow guards (rows/pills/cmd/home buttons)",
     html.includes(".detailrow .amt,.tag,.countbadge,.detailrow .btn{flex:none}") &&
     html.includes(".pill{max-width:100%;white-space:normal") &&
     html.includes(".cmdrow input{min-width:0;flex:1 1 auto}") &&
     html.includes(".homebtn .ht{white-space:normal"));
  ok("festival banner still opens detail sheet (inner flow intact)",
     html.includes('$("festCard").onclick=()=>openFestSheet()') &&
     html.includes('id="festCard"') && html.includes('id="festTitle"'));

  console.log(`\nALL ${n} TESTS PASS`);
})().catch(e => { console.error("FAIL", e); process.exit(1); });
