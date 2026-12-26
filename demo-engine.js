/* KiranaMitra standalone demo engine — same rules as core.py, in-browser.
   Injected into demo-standalone.html so the demo artifact matches the local
   app exactly with no server. Synthetic data only; reminders never auto-send
   and decisions are stateful; bill lines are shopkeeper-confirmed (no OCR
   claimed) and idempotent per request id. Errors are stable codes that the
   UI renders in the chosen language. */
const __SEED = __SEED_JSON__;
let __S = JSON.parse(JSON.stringify(__SEED)), __FEST = false;
/* Persist the shop on this device (KM-VOICE-ACTIONS-v3): voice-written
   credit/sales/stock survive a reload. Guarded — no storage (tests,
   sandboxed frames) simply means the seed shop. Reset clears it. */
const __KM_KEY = "kiranamitra-km-voice-actions-v2";
function __persist() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(__KM_KEY, JSON.stringify({ v: 2, fest: __FEST, state: __S }));
  } catch (e) { /* storage full/blocked: shop keeps working in memory */ }
}
function __clearPersist() {
  try { if (typeof localStorage !== "undefined") localStorage.removeItem(__KM_KEY); }
  catch (e) {}
}
try {
  if (typeof localStorage !== "undefined") {
    const saved = JSON.parse(localStorage.getItem(__KM_KEY) || "null");
    if (saved && saved.v === 2 && saved.state &&
        Array.isArray(saved.state.customers) && Array.isArray(saved.state.entries) &&
        Array.isArray(saved.state.inventory) && saved.state.sales) {
      __S = saved.state; __FEST = !!saved.fest;
    }
  }
} catch (e) { /* corrupted save: fall back to seed */ }
const __today = () => { const d = new Date(2026, 11, 26); d.setDate(d.getDate() + (__S.day_offset || 0)); return d; };
const __iso = d => { const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const __days = (a, b) => Math.round((a - b) / 86400000);
const __nextId = p => p + (++__S.seq);
function __log(note, code, params) { __S.log.push({ date: __iso(__today()), code: code || "log_note", params: params || {}, note }); }
/* Drafts are written in the language the shopkeeper chose in the UI (the
   same language as the whole page), never Hinglish. Same wording as the UI
   draft template and core.py, so API and screen always agree. */
const __ITEM_LOC = {
 hi:{flour:"आटा",lentils:"दाल",milk:"दूध",vegetables:"सब्ज़ी",weekly:"हफ़्ते का",oil:"तेल",sugar:"चीनी",groceries:"किराना",monthly:"महीने का",rice:"चावल",spices:"मसाला",salt:"नमक",bread:"ब्रेड",biscuit:"बिस्कुट",pack:"पैकेट",packets:"पैकेट",savoury:"नमकीन",snack:"नमकीन",slow:"धीमा",turmeric:"हल्दी",powder:"पाउडर",atta:"आटा",dal:"दाल",doodh:"दूध",sabzi:"सब्ज़ी",tel:"तेल",chini:"चीनी",cheeni:"चीनी",chawal:"चावल",masala:"मसाला",namak:"नमक",haldi:"हल्दी",namkeen:"नमकीन"},
 te:{flour:"పిండి",lentils:"పప్పు",milk:"పాలు",vegetables:"కూరగాయలు",weekly:"వారం",oil:"నూనె",sugar:"చక్కెర",groceries:"కిరాణా",monthly:"నెల",rice:"బియ్యం",spices:"మసాలా",salt:"ఉప్పు",bread:"బ్రెడ్",biscuit:"బిస్కెట్",pack:"ప్యాకెట్",packets:"ప్యాకెట్",savoury:"నమ్కీన్",snack:"నమ్కీన్",slow:"నెమ్మది",turmeric:"పసుపు",powder:"పొడి",atta:"పిండి",dal:"పప్పు",doodh:"పాలు",sabzi:"కూరగాయలు",tel:"నూనె",chini:"చక్కెర",cheeni:"చక్కెర",chawal:"బియ్యం",masala:"మసాలా",namak:"ఉప్పు",haldi:"పసుపు",namkeen:"నమ్కీన్"},
 ta:{flour:"மாவு",lentils:"பருப்பு",milk:"பால்",vegetables:"காய்கறி",weekly:"வாரம்",oil:"எண்ணெய்",sugar:"சர்க்கரை",groceries:"மளிகை",monthly:"மாதம்",rice:"அரிசி",spices:"மசாலா",salt:"உப்பு",bread:"ரொட்டி",biscuit:"பிஸ்கட்",pack:"பாக்கெட்",packets:"பாக்கெட்",savoury:"நம்கீன்",snack:"நம்கீன்",slow:"மெதுவாக",turmeric:"மஞ்சள்",powder:"பொடி",atta:"மாவு",dal:"பருப்பு",doodh:"பால்",sabzi:"காய்கறி",tel:"எண்ணெய்",chini:"சர்க்கரை",cheeni:"சர்க்கரை",chawal:"அரிசி",masala:"மசாலா",namak:"உப்பு",haldi:"மஞ்சள்",namkeen:"நம்கீன்"},
 bn:{flour:"আটা",lentils:"ডাল",milk:"দুধ",vegetables:"সবজি",weekly:"সপ্তাহের",oil:"তেল",sugar:"চিনি",groceries:"মুদি",monthly:"মাসের",rice:"চাল",spices:"মসলা",salt:"লবণ",bread:"পাউরুটি",biscuit:"বিস্কুট",pack:"প্যাকেট",packets:"প্যাকেট",savoury:"নমকিন",snack:"নমকিন",slow:"ধীর",turmeric:"হলুদ",powder:"গুঁড়ো",atta:"আটা",dal:"ডাল",doodh:"দুধ",sabzi:"সবজি",tel:"তেল",chini:"চিনি",cheeni:"চিনি",chawal:"চাল",masala:"মসলা",namak:"লবণ",haldi:"হলুদ",namkeen:"নমকিন"},
 mr:{flour:"पीठ",lentils:"डाळ",milk:"दूध",vegetables:"भाजी",weekly:"आठवड्याचे",oil:"तेल",sugar:"साखर",groceries:"किराणा",monthly:"महिन्याचे",rice:"तांदूळ",spices:"मसाला",salt:"मीठ",bread:"ब्रेड",biscuit:"बिस्कीट",pack:"पॅकेट",packets:"पॅकेट",savoury:"नमकीन",snack:"नमकीन",slow:"हळू",turmeric:"हळद",powder:"पावडर",atta:"पीठ",dal:"डाळ",doodh:"दूध",sabzi:"भाजी",tel:"तेल",chini:"साखर",cheeni:"साखर",chawal:"तांदूळ",masala:"मसाला",namak:"मीठ",haldi:"हळद",namkeen:"नमकीन"},
 en:{atta:"flour",dal:"lentils",doodh:"milk",sabzi:"vegetables",tel:"oil",chini:"sugar",cheeni:"sugar",chawal:"rice",masala:"spices",namak:"salt",haldi:"turmeric",namkeen:"savoury snack"}};
const __UNIT_LOC = { hi:{kg:"किलो",ml:"मि.ली.",l:"लीटर"}, te:{kg:"కిలో",ml:"మి.లీ.",l:"లీటర్"},
  ta:{kg:"கிலோ",ml:"மி.லி.",l:"லிட்டர்"}, bn:{kg:"কেজি",ml:"মি.লি.",l:"লিটার"},
  mr:{kg:"किलो",ml:"मि.ली.",l:"लिटर"}, en:{kg:"kg",ml:"ml",l:"L"} };
const __DRAFT = {
 hi:["नमस्ते {name} जी, शर्मा जनरल स्टोर से। आपके {item} के ₹{amt} {when}। जब सुविधा हो, कृपया भुगतान कर दीजिए। धन्यवाद!","{n} दिन पहले देने थे","जल्दी देने हैं"],
 te:["నమస్కారం {name} గారు, శర్మ జనరల్ స్టోర్ నుండి. మీ {item} కోసం ₹{amt} {when}. వీలైనప్పుడు దయచేసి చెల్లించండి. ధన్యవాదాలు!","{n} రోజుల క్రితం ఇవ్వాల్సింది","త్వరలో ఇవ్వాలి"],
 ta:["வணக்கம் {name} ஐயா, சர்மா ஜெனரல் ஸ்டோரிலிருந்து. உங்கள் {item} க்கான ₹{amt} {when}. வசதியான போது தயவுசெய்து செலுத்தவும். நன்றி!","{n} நாட்களுக்கு முன் தர வேண்டியது","விரைவில் தர வேண்டும்"],
 bn:["নমস্কার {name} জি, শর্মা জেনারেল স্টোর থেকে। আপনার {item}-এর ₹{amt} {when}। সুবিধা হলে অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ!","{n} দিন আগে দেওয়ার ছিল","শীঘ্রই দিতে হবে"],
 mr:["नमस्कार {name} जी, शर्मा जनरल स्टोअरमधून. तुमच्या {item} चे ₹{amt} {when}. सोय होईल तेव्हा कृपया पैसे द्या. धन्यवाद!","{n} दिवसांपूर्वी द्यायचे होते","लवकर द्यायचे आहेत"],
 en:["Hello {name}, this is Sharma General Store. ₹{amt} for {item} {when}. Please pay whenever convenient. Thank you!","was due {n} day(s) ago","is due soon"]};
function __draft(r, lg) {
  if (!__DRAFT[lg]) lg = "en";
  const [tpl, late, soon] = __DRAFT[lg];
  const when = r.overdue_days ? late.replace("{n}", r.overdue_days) : soon;
  const name = ((NAMES[lg] || {})[r.customer] || r.customer).split(" ")[0];
  const units = __UNIT_LOC[lg], words = __ITEM_LOC[lg] || {};
  const item = String(r.item)
    .replace(/(\d+(?:\.\d+)?)\s*(kg|ml|l)\b/gi, (m, n, u) => n + " " + units[u.toLowerCase()])
    .split(/\s+/).map(w => words[w.toLowerCase()] || w).join(" ").trim();
  return tpl.replace("{name}", name).replace("{item}", item)
            .replace("{amt}", r.amount).replace("{when}", when);
}
function __risk(e, lg) {
  if (!__DRAFT[lg]) lg = "en";
  const c = __S.customers.find(x => x.id === e.customer);
  const overdue = __days(__today(), new Date(e.due + "T00:00:00"));
  let score = 0; const codes = [], reasons = [];
  if (overdue > 0) { score += Math.min(50, overdue * 4); codes.push(["overdue", overdue]); reasons.push(overdue + " day(s) overdue"); }
  else if (overdue >= -2) { score += 12; codes.push(["due_soon", 2]); reasons.push("due within 2 days"); }
  if (e.amount >= 1500) { score += 15; codes.push(["large", 0]); reasons.push("large amount"); }
  else if (e.amount >= 700) { score += 8; codes.push(["medium", 0]); reasons.push("medium amount"); }
  if (c.trust < 55) { score += 25; codes.push(["low_trust", c.trust]); reasons.push("low trust score " + c.trust); }
  else if (c.trust < 70) { score += 12; codes.push(["trust", c.trust]); reasons.push("trust score " + c.trust); }
  const total = __S.entries.filter(x => x.customer === c.id && !x.paid).reduce((a, x) => a + x.amount, 0);
  if (total >= 2000) { score += 10; codes.push(["total_open", total]); reasons.push("total open " + total); }
  if (overdue > 0) score = Math.max(score, 25);  // overdue is never "healthy"
  const band = score >= 55 ? "urgent" : score >= 25 ? "watch" : "healthy";
  const reminder_state = e.reminder || "pending";
  const r = { entry: e.id, customer: c.name, customer_id: c.id, amount: e.amount, item: e.item,
    due: e.due, overdue_days: Math.max(0, overdue), score: Math.min(100, score), band,
    reasons: reasons.length ? reasons : ["on track"],
    reason_codes: codes.length ? codes : [["on_track", 0]], trust: c.trust, lang: lg, draft_lang: lg,
    customer_lang: c.lang || "en",
    reminder_state, draft: null, draft_code: null };
  if (band !== "healthy" && reminder_state === "pending" && !e.paid) {
    r.draft = __draft(r, lg); r.draft_code = "reminder_draft";
  }
  return r;
}
function __creditCustomers(risks) {
  const groups = {}, rank = { healthy: 0, watch: 1, urgent: 2 };
  for (const r of risks) {
    const g = groups[r.customer_id] = groups[r.customer_id] || { customer_id: r.customer_id,
      customer: r.customer, entries: [], total: 0, band: "healthy", score: 0, overdue_days: 0, trust: r.trust };
    g.entries.push(r); g.total += r.amount; g.score = Math.max(g.score, r.score);
    g.overdue_days = Math.max(g.overdue_days, r.overdue_days);
    if (rank[r.band] > rank[g.band]) g.band = r.band;
  }
  return Object.values(groups).sort((a, b) => b.score - a.score);
}
function __stockReport(fest) {
  return __S.inventory.map(it => {
    const sale = it.daily_sale * (fest ? 1.8 : 1), cover = sale ? it.stock / sale : 999;
    let status = "ok", dead = 0;
    if (cover <= 3) status = "reorder-now"; else if (cover <= 7) status = "reorder-soon";
    if (cover > it.expiry_days) { status = "expiry-risk"; dead = Math.round(Math.max(0, it.stock - sale * it.expiry_days) * it.cost); }
    else if (cover > 45) { status = "dead-stock"; dead = Math.round(it.stock * it.cost * 0.6); }
    return { ...it, cover_days: Math.round(cover * 10) / 10, status, dead_value: dead,
      margin_pct: Math.round((it.price - it.cost) / it.price * 100),
      suggest_qty: status.startsWith("reorder") ? Math.max(0, Math.floor(sale * Math.min(10, it.expiry_days) - it.stock)) : 0 };
  });
}
function __cleanBudget(v) {
  if (typeof v === "boolean" || v === null || v === undefined ||
      (typeof v === "string" && !/^-?\d+$/.test(v.trim())) ||
      (typeof v !== "number" && typeof v !== "string") ||
      !Number.isInteger(+v)) throw new Error("budget_invalid");
  return Math.max(0, Math.min(100000, +v));
}
function __reorder(budget, fest) {
  budget = __cleanBudget(budget);
  const cands = __stockReport(fest).filter(s => s.suggest_qty > 0);
  cands.forEach(s => s.priority = Math.round((10 / Math.max(s.cover_days, 0.5)) * (1 + s.margin_pct / 100) * 100) / 100);
  cands.sort((a, b) => b.priority - a.priority);
  const items = []; let spent = 0;
  for (const s of cands) {
    const qty = Math.min(s.suggest_qty, Math.floor((budget - spent) / s.cost));
    if (qty > 0) { items.push({ sku: s.sku, name: s.name, qty, cost: qty * s.cost, cover_days: s.cover_days, priority: s.priority }); spent += qty * s.cost; }
  }
  return { budget, spent, left: budget - spent, items };
}
function __notifications(lg) {
  const out = [];
  const risks = __S.entries.filter(e => !e.paid).map(e => __risk(e, lg)).sort((a, b) => b.score - a.score);
  for (const r of risks) if (r.band === "urgent")
    out.push({ kind: "credit", code: "alert_urgent",
      params: { name: r.customer, amount: r.amount, overdue_days: r.overdue_days, entry: r.entry },
      text: `Urgent credit: ${r.customer} owes ${r.amount}, ${r.overdue_days} day(s) overdue.` });
  const pend = __S.orders.filter(o => o.status === "pending" || o.status === "packing");
  if (pend.length) out.push({ kind: "order", code: "alert_orders", params: { count: pend.length },
    text: pend.length + " order(s) waiting." });
  for (const x of __stockReport(__FEST)) {
    if (x.status.startsWith("reorder"))
      out.push({ kind: "stock", code: "alert_low",
        params: { sku: x.sku, item: x.name, stock: x.stock, cover_days: x.cover_days },
        text: `Low stock: ${x.name}, only ${x.stock} left (${x.cover_days} days cover).` });
    else if (x.status === "expiry-risk" || x.status === "dead-stock")
      out.push({ kind: "stock", code: "alert_dead",
        params: { sku: x.sku, item: x.name, amount: x.dead_value, status: x.status },
        text: `${x.name}: ${x.status}, ${x.dead_value} locked.` });
  }
  return out;
}
function __brief(budget, lg) {
  budget = __cleanBudget(budget);
  if (!__DRAFT[lg]) lg = "en";
  const risks = __S.entries.filter(e => !e.paid).map(e => __risk(e, lg)).sort((a, b) => b.score - a.score);
  const stock = __stockReport(__FEST), plan = __reorder(budget, __FEST);
  const s = { ...__S.sales }; s.change_pct = s.yesterday ? Math.round((s.today - s.yesterday) / s.yesterday * 100) : 0;
  const dead = stock.reduce((a, x) => a + x.dead_value, 0);
  const audit = [], audit_codes = [];
  if (risks.some(r => r.draft)) { audit.push("No reminder is sent automatically — each draft needs shopkeeper approval.");
    audit_codes.push({ code: "audit_no_auto", params: {} }); }
  audit.push(`Reorder plan ${plan.spent} within ${budget} budget.`);
  audit_codes.push({ code: "audit_budget", params: { spent: plan.spent, budget } });
  if (dead) { audit.push(`${dead} locked in dead or expiring stock — discount or bundle before expiry.`);
    audit_codes.push({ code: "audit_dead", params: { amount: dead } }); }
  const low = __stockReport(true).filter(x => x.status.startsWith("reorder"));
  return { date: __iso(__today()), festival_mode: __FEST, shop: __S.shop, owner: __S.owner, sales: s,
    festival_tip: { code: "festival_tip", title: "Festival demand tip",
      text: "Diwali is coming — stock up on sugar, milk and sweets.", festival_mode: __FEST,
      watch_skus: low.slice(0, 4).map(x => x.sku), watch_items: low.slice(0, 4).map(x => x.name),
      note: "Demand model x1.8 in festival mode; tip is advisory, shopkeeper decides." },
    notifications: __notifications(lg), orders: __S.orders,
    log: __S.log.slice(-12), synthetic: true,
    kpis: { open_credit: risks.reduce((a, r) => a + r.amount, 0),
      overdue: risks.filter(r => r.overdue_days > 0).reduce((a, r) => a + r.amount, 0),
      urgent_count: risks.filter(r => r.band === "urgent").length,
      dead_stock_value: dead, reorder_spent: plan.spent },
    risks, credit_customers: __creditCustomers(risks), stock, reorder: plan, audit, audit_codes,
    agents: ["Ledger helper", "Risk helper", "Message helper", "Stock helper", "Cash helper", "Checker helper"] };
}
const __DIG = {}; [0x0966, 0x0C66, 0x0BE6, 0x09E6].forEach(b => { for (let i = 0; i < 10; i++) __DIG[String.fromCharCode(b + i)] = String(i); });
const __norm = s => [...(s || "")].map(ch => __DIG[ch] || ch).join("");
const __NATIVE = { "रमेश": "Ramesh", "सुनीता": "Sunita", "इमरान": "Imran", "प्रिया": "Priya", "मोहन": "Mohan", "कविता": "Kavita",
  "రమేష్": "Ramesh", "సునీత": "Sunita", "ఇమ్రాన్": "Imran", "ప్రియ": "Priya", "మోహన్": "Mohan", "కవిత": "Kavita",
  "ரமேஷ்": "Ramesh", "சுனிதா": "Sunita", "இம்ரான்": "Imran", "பிரியா": "Priya", "மோகன்": "Mohan", "கவிதா": "Kavita",
  "রমেশ": "Ramesh", "সুনীতা": "Sunita", "ইমরান": "Imran", "প্রিয়া": "Priya", "মোহন": "Mohan", "কবিতা": "Kavita",
  "इम्रान": "Imran" };
const __DAYS_RE = /(\d{1,3})\s*(?:రోజుల్లో|రోజులు|రోజు|நாட்களில்|நாளில்|நாட்கள்|நாள்|দিনে|দিন|दिवसांत|दिवस|दिन|days|day|din)/i;
const __STRIP = new Set(["ne","took","bought","taken","liya","li","liye","le","lega","legi","ka","ki","ke","for","will","pay","in","by","a","an","the","some",
  "dega","degi","denge","dunga","dungi","me","mein","credit","udhaar","udhar","rupees","rupee","rs","worth","of","due","tak","ko","ji","tomorrow","yesterday","kal","day","days","din",
  "ने","लिया","ली","लिए","का","की","के","में","देगा","देगी","देंगे","दूंगा","दूंगी","उधार","चे","ची","घेतले","घेतली","घेतला","देईल","देईन","उधारी","कल","उद्या","काल","तक","को","जी","दिन","दिवस",
  "টাকার","টাকা","নিয়েছে","নিল","নিলেন","দেবে","দেব","ধার","কাল","আগামীকাল","গতকাল","দিন",
  "తీసుకున్నాడు","తీసుకుంది","ఇస్తాడు","ఇస్తుంది","ఇస్తాను","అప్పు","గారు","రేపు","నిన్న","రోజు","రోజులు","రోజుల్లో",
  "எடுத்தார்","எடுத்தாள்","தருவார்","தருவேன்","கடன்","நாளை","நாளைக்கு","நேற்று","நாள்","நாட்கள்","நாட்களில்","நாளில்",
  "रुपये","रुपए","रुपया","रुपयांचे","రూపాయలు","ரூபாய்"]);
const __ITEM_WORDS = new Set(["atta","flour","rice","chawal","oil","tel","sugar","chini","cheeni","milk","doodh",
  "bread","groceries","sabzi","vegetables","vegetable","dal","lentils","lentil","masala","spices","spice","namak","salt",
  "biscuit","biscuits","namkeen","haldi","turmeric","soap","tea","chai","coffee","egg","eggs","anda","butter","cheese","paneer","ghee","wheat","onion","potato","tomato","chilli","chili","garlic","ginger","powder","snack","savoury",
  "आटा","पीठ","పిండి","மாவு","আটা","चावल","तांदूळ","బియ్యం","அரிசி","চাল","तेल","నూనె","எண்ணெய்","তেল",
  "चीनी","साखर","చక్కెర","சர்க்கரை","চিনি","दूध","పాలు","பால்","দুধ","ब्रेड","బ్రెడ్","ரொட்டி","পাউরুটি",
  "हल्दी","हळद","పసుపు","மஞ்சள்","হলুদ","बिस्कुट","బిస్కెట్","பிஸ்கட்","বিস্কুট","नमकीन","సబ్బు","சோப்பு","সাবান","साबुन",
  "दाल","डाळ","పప్పు","பருப்பு","ডাল","सब्ज़ी","भाजी","కూరగాయలు","காய்கறி","সবজি","नमक","मीठ","ఉప్పు","உப்பு","লবণ","मसाला","మసాలా","மசாலா","মসলা"]);
const __UNITS = ["packets","packet","packs","pack","pieces","piece","pcs","pc","dozen","boxes","box",
  "bottles","bottle","bags","bag","tins","tin","bundles","bundle","litres","liters","litre","liter",
  "grams","gram","gms","gm","kilos","kilo","kg","ml","g","l",
  "मिलीलीटर","मि.ली.","किलो","ग्राम","लीटर","पैकेट","दर्जन","नग","लिटर","पॅकेट",
  "మి.లీ.","కిలో","గ్రాములు","లీటర్","ప్యాకెట్",
  "மி.லி.","கிலோ","கிராம்","லிட்டர்","பாக்கெட்",
  "মি.লি.","কেজি","গ্রাম","লিটার","প্যাকেট"];
const __UNIT_SET = new Set(__UNITS.map(u => u.toLowerCase()));
const __escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const __UNIT_AFTER_RE = new RegExp("\\s*(?:" + __UNITS.map(__escRe).join("|") + ")(?![\\p{L}\\p{M}])", "iyu");
const __QTY_TOKEN_RE = new RegExp("^\\d+(?:\\.\\d+)?(?:" + __UNITS.map(__escRe).join("|") + ")$", "iu");
const __MARKER_BEFORE_RE = /(?:\bfor|\brs\.?|₹|\brupees?|\bamount|\btotal)\s*$/i;
const __MARKER_AFTER_RE = /\s*(?:\/-|ka|ki|ke|rupees?|rs\.?|का|की|के|चे|ची|चा|रुपये|रुपए|रुपया|টাকার|টাকা|రూపాయలు|ரூபாய்)(?![\p{L}\p{M}])/iyu;
const __TOMORROW_RE = /tomorrow|उद्या|రేపు|நாளைக்கு|நாளை|আগামীকাল|kal|कल|কাল/giu;
const __TOMORROW_DUE_RE = /(?:tomorrow|उद्या|రేపు|நாளைக்கு|நாளை|আগামীকাল)|(?:kal|कल|কাল)\s*(?:ko|को)?\s*(?:dega|degi|denge|dunga|tak|देगा|देगी|देंगे|दूंगा|तक|দেবে|দেব)|(?:dega|degi|denge|देगा|देगी|দেবে)\s+(?:kal|कल|কাল)/iu;
const __TITLES = new Set(["mr","mrs","ms","shri","sri","श्री"]);
const __cleanTok = w => w.replace(/^[ ,.()[\]{}:;!?"'/-]+|[ ,.()[\]{}:;!?"'/-]+$/g, "");
function __parseEntry(text) {
  if (text === null || text === undefined) text = "";
  if (typeof text !== "string") throw new Error("bad_request");
  let t = __norm(text.trim()); if (!t) throw new Error("entry_empty");
  t = t.replace(/(?<=\d),(?=\d)/g, "");  // 1,000 / 1,00,000 -> 1000 / 100000
  if (/-\s*\d/.test(t)) throw new Error("entry_amount_range");
  for (const m of t.matchAll(/\d+\.\d+/g)) {
    __UNIT_AFTER_RE.lastIndex = m.index + m[0].length;
    if (!__UNIT_AFTER_RE.test(t)) throw new Error("entry_amount_range");
  }
  const dm = t.match(__DAYS_RE);
  const days = dm ? +dm[1] : (__TOMORROW_DUE_RE.test(t) ? 1 : 7);
  if (days > 365) throw new Error("entry_days_range");
  const numbers = [...t.matchAll(/\d+(?:\.\d+)?/g)];
  const isQuantity = m => {
    __UNIT_AFTER_RE.lastIndex = m.index + m[0].length;
    if (__UNIT_AFTER_RE.test(t)) return true;
    if (/(?<![\p{L}\p{M}])x\s*$|×\s*$/u.test(t.slice(0, m.index))) return true;
    const nxt = t.slice(m.index + m[0].length).match(/^\s+([^\s,]+)/);
    return !m[0].includes(".") && +m[0] <= 50 && nxt &&
      __ITEM_WORDS.has(__cleanTok(nxt[1]).toLowerCase()) &&
      numbers.some(o => o.index > m.index && !o[0].includes(".") &&
        !(dm && o.index === dm.index));
  };
  const cands = [];
  for (const m of numbers) {
    if (dm && m.index === dm.index) continue;
    if (m[0].includes(".") || isQuantity(m)) continue;
    __MARKER_AFTER_RE.lastIndex = m.index + m[0].length;
    const marked = __MARKER_BEFORE_RE.test(t.slice(0, m.index)) || __MARKER_AFTER_RE.test(t);
    cands.push({ marked, m });
  }
  if (!cands.length) throw new Error("entry_amount_missing");
  const amountM = (cands.find(c => c.marked) || cands[0]).m;
  const amount = +amountM[0];
  if (amount <= 0 || amount > 100000) throw new Error("entry_amount_range");
  let cust = null, custToken = null;
  for (const c of __S.customers) {
    const first = c.name.split(" ")[0];
    if (new RegExp("(?<![\\p{L}\\p{M}])" + first + "(?![\\p{L}\\p{M}])", "iu").test(t)) { cust = c; custToken = first; break; }
  }
  if (!cust) for (const n in __NATIVE) if (t.includes(n)) {
    cust = __S.customers.find(c => c.name.startsWith(__NATIVE[n]));
    if (cust) { custToken = n; break; }
  }
  const spans = [[amountM.index, amountM.index + amountM[0].length]];
  if (dm) spans.push([dm.index, dm.index + dm[0].length]);
  for (const m of t.matchAll(__TOMORROW_RE)) spans.push([m.index, m.index + m[0].length]);
  let work = t;
  for (const [a, b] of spans.sort((x, y) => y[0] - x[0])) work = work.slice(0, a) + " " + work.slice(b);
  work = work.replace(/₹/g, " ");
  const tokens = work.split(/\s+/).map(__cleanTok).filter(Boolean);
  const isBoundary = w => {
    const lw = w.toLowerCase();
    return __STRIP.has(lw) || __STRIP.has(w) || __ITEM_WORDS.has(lw) || __ITEM_WORDS.has(w) ||
      __UNIT_SET.has(lw) || __UNIT_SET.has(w) || /^\d+(?:\.\d+)?$/.test(w) ||
      __QTY_TOKEN_RE.test(w) || w === "+" || w === "x" || w === "×";
  };
  const drop = new Set(); let newName = null;
  if (cust) {
    const i = tokens.findIndex(w => w.toLowerCase() === custToken.toLowerCase() ||
      w === custToken || w === custToken + "ने");
    if (i >= 0) drop.add(i);
  } else {
    let i = 0;
    while (i < tokens.length && __TITLES.has(tokens[i].toLowerCase())) { drop.add(i); i++; }
    const nameIdx = [];
    while (i < tokens.length && nameIdx.length < 3 && !isBoundary(tokens[i])) { nameIdx.push(i); i++; }
    if (!nameIdx.length) throw new Error("entry_customer_missing");
    newName = nameIdx.map(j => {
      const w = tokens[j];
      return w.endsWith("ने") && w.length > 2 ? w.slice(0, -2) : w;
    }).join(" ");
    if (/^[\x00-\x7F]*$/.test(newName))
      newName = newName.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
    nameIdx.forEach(j => drop.add(j));
  }
  const itemTokens = [];
  tokens.forEach((w, i) => {
    if (drop.has(i)) return;
    const lw = w.toLowerCase();
    if (__STRIP.has(lw) || __STRIP.has(w)) return;
    if (/^\d+(?:\.\d+)?$/.test(w)) {
      const nxt = i + 1 < tokens.length ? tokens[i + 1] : "";
      const prv = i ? tokens[i - 1].toLowerCase() : "";
      if (__UNIT_SET.has(nxt.toLowerCase()) || __UNIT_SET.has(nxt) ||
          __ITEM_WORDS.has(nxt.toLowerCase()) || __ITEM_WORDS.has(nxt) ||
          prv === "x" || prv === "×") itemTokens.push(w);
      return;
    }
    if (__UNIT_SET.has(lw) || __UNIT_SET.has(w)) {
      const prv = i ? tokens[i - 1] : "";
      if (/^\d+(?:\.\d+)?$/.test(prv) && !drop.has(i - 1)) itemTokens.push(w);
      return;
    }
    if (w === "x" || w === "×") {
      const nxt = i + 1 < tokens.length ? tokens[i + 1] : "";
      if (/^\d+(?:\.\d+)?$/.test(nxt)) itemTokens.push(w);
      return;
    }
    itemTokens.push(w);
  });
  let item = itemTokens.join(" ").replace(/^[ ,.+]+|[ ,.+]+$/g, "")
    .replace(/(\d) (kg|ml|l|g)\b/gi, "$1$2");
  if (!item) throw new Error("entry_item_missing");
  if (!cust) {
    cust = { id: __nextId("c"), name: newName, phone: "—", trust: 70, paid_on_time: 0, paid_late: 0, lang: "en" };
    __S.customers.push(cust);
  }
  const due = __today(); due.setDate(due.getDate() + days);
  const entry = { id: __nextId("e"), customer: cust.id, item: item.slice(0, 60), amount,
    taken: __iso(__today()), due: __iso(due), paid: false, reminder: "pending" };
  __S.entries.push(entry);
  __log(`Ledger helper wrote ${amount} credit for ${cust.name} (${item.slice(0, 40)}).`,
        "log_entry", { name: cust.name, amount, item: item.slice(0, 40) });
  return { entry, customer: cust.name,
           agent_note: `Ledger helper recorded ${amount} for ${cust.name}, due in ${days} day(s).` };
}
const __REPLY = { /* [hi,te,ta,bn,mr,en] — same wording as core.py */
sales:["आज की बिक्री {today} है, कल से {pct}% ज़्यादा, {n} ऑर्डर। उधार {due} बाकी है।","ఈరోజు అమ్మకాలు {today}, నిన్నటి కంటే {pct}% ఎక్కువ, {n} ఆర్డర్లు. అప్పు {due} బాకీ ఉంది.","இன்றைய விற்பனை {today}, நேற்றை விட {pct}% அதிகம், {n} ஆர்டர்கள். கடன் {due} பாக்கி உள்ளது.","আজকের বিক্রি {today}, গতকালের চেয়ে {pct}% বেশি, {n} অর্ডার। ধার {due} বাকি আছে।","आजची विक्री {today} आहे, कालपेक्षा {pct}% जास्त, {n} ऑर्डर. उधारी {due} बाकी आहे.","Today's sales are {today}, {pct}% more than yesterday, {n} orders. Credit due is {due}."],
low:["अभी मंगाने वाले {now}: {nowItems}। और कम होते {soon} (कुल {total} कम): {soonItems}। {budget} बजट में {spent} का सामान मंगाना ठीक रहेगा।","ఇప్పుడే తెప్పించాల్సినవి {now}: {nowItems}. తక్కువవుతున్నవి మరో {soon} (మొత్తం {total} తక్కువ): {soonItems}. {budget} బడ్జెట్‌లో {spent} సరుకు తెప్పించడం మంచిది.","இப்போதே வாங்க வேண்டியவை {now}: {nowItems}. குறைந்து வருபவை மேலும் {soon} (மொத்தம் {total} குறைவு): {soonItems}. {budget} பட்ஜெட்டில் {spent} சரக்கு வாங்குவது நல்லது.","এখনই আনতে হবে {now}টি: {nowItems}। আরও কমছে {soon}টি (মোট {total}টি কম): {soonItems}। {budget} বাজেটে {spent} মাল আনা ঠিক হবে।","आत्ताच मागवायचे {now}: {nowItems}. आणखी कमी होत असलेले {soon} (एकूण {total} कमी): {soonItems}. {budget} बजेटमध्ये {spent} माल मागवणे योग्य राहील.","{now} to order now: {nowItems}. {soon} more running low ({total} low in all): {soonItems}. Ordering {spent} of stock fits the {budget} budget."],
credit:["कुल {due} उधार बाकी है, {over} समय से ऊपर है। ग्राहक के हिसाब से: {top}।","మొత్తం {due} అప్పు బాకీ ఉంది, {over} గడువు దాటింది. వినియోగదారుల వారీగా: {top}.","மொத்தம் {due} கடன் பாக்கி உள்ளது, {over} காலம் கடந்தது. வாடிக்கையாளர் வாரியாக: {top}.","মোট {due} ধার বাকি আছে, {over} সময় পেরিয়েছে। গ্রাহক অনুযায়ী: {top}।","एकूण {due} उधारी बाकी आहे, {over} मुदत संपलेली आहे. ग्राहकानुसार: {top}.","Total credit due is {due}, {over} overdue. By customer: {top}."],
festival:["दिवाली आ रही है — चीनी, दूध और मिठाई का स्टॉक बढ़ा लीजिए।","దీపావళి వస్తోంది — చక్కెర, పాలు, స్వీట్ల స్టాక్ పెంచండి.","தீபாவளி வருகிறது — சர்க்கரை, பால், இனிப்பு இருப்பை அதிகரிக்கவும்.","দীপাবলি আসছে — চিনি, দুধ ও মিষ্টির মজুত বাড়ান।","दिवाळी येत आहे — साखर, दूध आणि मिठाईचा साठा वाढवा.","Diwali is coming — stock up on sugar, milk and sweets."],
reminder:["{name} के लिए संदेश तैयार है। आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।","{name} కోసం సందేశం సిద్ధంగా ఉంది. మీ అనుమతి లేకుండా ఏదీ పంపబడదు.","{name} க்கான செய்தி தயாராக உள்ளது. உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.","{name}-এর জন্য বার্তা তৈরি। আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।","{name} साठी संदेश तयार आहे. तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.","A message for {name} is ready. Nothing will be sent without your approval."],
reminderNone:["अभी कोई संदेश ज़रूरी नहीं है।","ఇప్పుడు ఏ సందేశం అవసరం లేదు.","இப்போது எந்த செய்தியும் தேவையில்லை.","এখন কোনো বার্তা দরকার নেই।","आत्ता कोणताही संदेश गरजेचा नाही.","No message is needed right now."],
added:["लिखा गया: {name} का {amt} उधार, {due} तक।","రాశాను: {name} అప్పు {amt}, {due} వరకు.","பதிவு செய்தேன்: {name} கடன் {amt}, {due} வரை.","লিখলাম: {name}-এর ধার {amt}, {due} পর্যন্ত।","लिहिले: {name} ची उधारी {amt}, {due} पर्यंत.","Written: {amt} credit for {name}, due by {due}."],
help:["बोलिए: रमेश ने 500 का उधार लिया, रमेश ने 200 दिए, बिक्री में 500 जोड़ो, चीनी का स्टॉक 10 बढ़ाओ, या पूछिए आज की बिक्री, कम स्टॉक, उधार खाता।","చెప్పండి: రమేష్ 500 అప్పు తీసుకున్నాడు, రమేష్ 200 ఇచ్చాడు, అమ్మకాలకు 500 కలపండి, చక్కెర స్టాక్ 10 పెంచండి, లేదా అడగండి ఈరోజు అమ్మకాలు, తక్కువ స్టాక్, అప్పు ఖాతా.","சொல்லுங்கள்: ரமேஷ் 500 கடன் எடுத்தார், ரமேஷ் 200 கொடுத்தார், விற்பனையில் 500 சேர்க்கவும், சர்க்கரை இருப்பை 10 கூட்டவும், அல்லது கேளுங்கள் இன்றைய விற்பனை, குறைந்த இருப்பு, கடன் கணக்கு.","বলুন: রমেশ 500 ধার নিয়েছে, রমেশ 200 দিয়েছে, বিক্রিতে 500 যোগ করুন, চিনির মজুত 10 বাড়ান, বা জিজ্ঞাসা করুন আজকের বিক্রি, কম মজুত, ধারের খাতা।","म्हणा: रमेशने 500 उधारी घेतली, रमेशने 200 दिले, विक्रीत 500 जोडा, साखरेचा साठा 10 वाढवा, किंवा विचारा आजची विक्री, कमी साठा, उधारी खाते.","Say: Ramesh has taken 500 credit, Ramesh paid 200, add 500 to sales, add 10 sugar stock, or ask today's sales, low stock, credit book."]};
/* Replies localize names/items by the REQUESTED language, never by
   whatever language the surrounding page happens to be in. */
const __locName = (n, lg) => ((typeof NAMES !== "undefined" && NAMES[lg]) || {})[n] || n;
const __locSku = (sku, name, lg) =>
  ((typeof SKU_NAME !== "undefined" && SKU_NAME[lg]) || {})[sku] || name;
/* ================= KM-VOICE-ACTIONS-v3 2026-12-24 =================
   Live voice actions: the shopkeeper talks naturally (English, Hinglish
   or Hindi script) and the shop actually changes — credit written,
   payment taken, sale/order/stock updated, questions answered with the
   real new numbers. Missing amount/name is asked as a follow-up and the
   pending slot is remembered. Undo reverses the last voice action.
   Replies are fully in the chosen language (native script, no Latin
   leftovers for seed names/items). Reminders stay drafts for human
   approval and are never auto-sent. */
const KM_VERSION = "KM-VOICE-ACTIONS-v3 2026-12-24";
if (typeof window !== "undefined") window.KM_VERSION = KM_VERSION;
const __R2 = { /* [hi,te,ta,bn,mr,en] */
addedBal:["हो गया। {name} का {amt} उधार लिख दिया। अब {name} का कुल {bal} बाकी है। {due} तक देना है।","అయింది. {name} అప్పు {amt} రాశాను. ఇప్పుడు {name} మొత్తం బాకీ {bal}. {due} వరకు ఇవ్వాలి.","முடிந்தது. {name} கடன் {amt} பதிவு செய்தேன். இப்போது {name} மொத்த பாக்கி {bal}. {due} வரை தர வேண்டும்.","হয়ে গেছে। {name}-এর ধার {amt} লিখলাম। এখন {name}-এর মোট বাকি {bal}। {due} পর্যন্ত দিতে হবে।","झाले. {name} ची उधारी {amt} लिहिली. आता {name} चे एकूण {bal} बाकी आहे. {due} पर्यंत द्यायचे आहे.","Done. Added {amt} credit for {name}. {name} now owes {bal} in total, due by {due}."],
askCreditAmount:["ठीक है — {name} का कितना उधार लिखूँ? रकम बोलिए, जैसे 500।","సరే — {name} అప్పు ఎంత రాయాలి? మొత్తం చెప్పండి, ఉదాహరణకు 500.","சரி — {name} கடன் எவ்வளவு பதிவு செய்ய வேண்டும்? தொகையைச் சொல்லுங்கள், உதாரணமாக 500.","ঠিক আছে — {name}-এর ধার কত লিখব? পরিমাণ বলুন, যেমন 500।","ठीक आहे — {name} ची उधारी किती लिहू? रक्कम सांगा, जसे 500.","Sure — how much credit for {name}? Say the amount, like 500."],
askCreditName:["ठीक है — {amt} उधार किसके नाम लिखूँ?","సరే — {amt} అప్పు ఎవరి పేరు మీద రాయాలి?","சரி — {amt} கடனை யார் பெயரில் பதிவு செய்ய வேண்டும்?","ঠিক আছে — {amt} ধার কার নামে লিখব?","ठीक आहे — {amt} उधारी कोणाच्या नावावर लिहू?","Sure — whose name should I write {amt} credit under?"],
askRepayAmount:["ठीक है — {name} ने कितने रुपये दिए? रकम बोलिए, या कहिए पूरा।","సరే — {name} ఎంత ఇచ్చారు? మొత్తం చెప్పండి, లేదా మొత్తం అని చెప్పండి.","சரி — {name} எவ்வளவு கொடுத்தார்? தொகையைச் சொல்லுங்கள், அல்லது முழுவதும் என்று சொல்லுங்கள்.","ঠিক আছে — {name} কত দিলেন? পরিমাণ বলুন, বা বলুন পুরোটা।","ठीक आहे — {name} ने किती रुपये दिले? रक्कम सांगा, किंवा म्हणा पूर्ण.","Sure — how much did {name} pay? Say the amount, or say full."],
askRepayName:["ठीक है — {amt} किसने दिए? नाम बोलिए।","సరే — {amt} ఎవరు ఇచ్చారు? పేరు చెప్పండి.","சரி — {amt} யார் கொடுத்தார்? பெயரைச் சொல்லுங்கள்.","ঠিক আছে — {amt} কে দিলেন? নাম বলুন।","ठीक आहे — {amt} कोणी दिले? नाव सांगा.","Sure — who paid {amt}? Say the name."],
askSaleAmount:["ठीक है — बिक्री कितनी जोड़ूँ? रकम बोलिए, जैसे 500।","సరే — అమ్మకాలు ఎంత కలపాలి? మొత్తం చెప్పండి, ఉదాహరణకు 500.","சரி — விற்பனை எவ்வளவு சேர்க்க வேண்டும்? தொகையைச் சொல்லுங்கள், உதாரணமாக 500.","ঠিক আছে — বিক্রি কত যোগ করব? পরিমাণ বলুন, যেমন 500।","ठीक आहे — विक्री किती जोडू? रक्कम सांगा, जसे 500.","Sure — how much sale should I add? Say the amount, like 500."],
askOrderName:["ठीक है — ऑर्डर किसके लिए है? नाम बोलिए।","సరే — ఆర్డర్ ఎవరి కోసం? పేరు చెప్పండి.","சரி — ஆர்டர் யாருக்காக? பெயரைச் சொல்லுங்கள்.","ঠিক আছে — অর্ডার কার জন্য? নাম বলুন।","ठीक आहे — ऑर्डर कोणासाठी आहे? नाव सांगा.","Sure — who is the order for? Say the name."],
askOrderItem:["ठीक है — {name} के ऑर्डर में क्या है?","సరే — {name} ఆర్డర్‌లో ఏముంది?","சரி — {name} ஆர்டரில் என்ன உள்ளது?","ঠিক আছে — {name}-এর অর্ডারে কী আছে?","ठीक आहे — {name} च्या ऑर्डरमध्ये काय आहे?","Sure — what is in {name}'s order?"],
askOrderAmount:["ठीक है — {name} के ऑर्डर की रकम कितनी है?","సరే — {name} ఆర్డర్ మొత్తం ఎంత?","சரி — {name} ஆர்டர் தொகை எவ்வளவு?","ঠিক আছে — {name}-এর অর্ডারের পরিমাণ কত?","ठीक आहे — {name} च्या ऑर्डरची रक्कम किती आहे?","Sure — what is the amount for {name}'s order?"],
askStockQty:["ठीक है — {item} कितना बदलूँ? संख्या बोलिए।","సరే — {item} ఎంత మార్చాలి? సంఖ్య చెప్పండి.","சரி — {item} எவ்வளவு மாற்ற வேண்டும்? எண்ணைச் சொல்லுங்கள்.","ঠিক আছে — {item} কত বদলাব? সংখ্যা বলুন।","ठीक आहे — {item} किती बदलू? संख्या सांगा.","Sure — by how much should I change {item}? Say the number."],
askStockItem:["ठीक है — किस सामान का स्टॉक बदलूँ? नाम बोलिए।","సరే — ఏ సరుకు స్టాక్ మార్చాలి? పేరు చెప్పండి.","சரி — எந்தப் பொருளின் இருப்பை மாற்ற வேண்டும்? பெயரைச் சொல்லுங்கள்.","ঠিক আছে — কোন জিনিসের মজুত বদলাব? নাম বলুন।","ठीक आहे — कोणत्या मालाचा साठा बदलू? नाव सांगा.","Sure — which item's stock should I change? Say the name."],
askWhich:["कौन से वाले? {names} — पूरा नाम बोलिए।","ఎవరు? {names} — పూర్తి పేరు చెప్పండి.","யார்? {names} — முழுப் பெயரைச் சொல்லுங்கள்.","কোন জন? {names} — পুরো নাম বলুন।","कोणते? {names} — पूर्ण नाव सांगा.","Which one? {names} — say the full name."],
repaid:["हो गया। {name} से {amt} मिल गए। अब {name} का {bal} बाकी है।","అయింది. {name} నుండి {amt} వచ్చాయి. ఇప్పుడు {name} బాకీ {bal}.","முடிந்தது. {name} இடமிருந்து {amt} வந்தது. இப்போது {name} பாக்கி {bal}.","হয়ে গেছে। {name}-এর কাছ থেকে {amt} পেয়েছি। এখন {name}-এর বাকি {bal}।","झाले. {name} कडून {amt} मिळाले. आता {name} चे {bal} बाकी आहे.","Done. {name} paid {amt}. {name} now owes {bal}."],
repaidClear:["हो गया। {name} से {amt} मिल गए। अब {name} का हिसाब पूरा साफ़ है।","అయింది. {name} నుండి {amt} వచ్చాయి. ఇప్పుడు {name} ఖాతా పూర్తిగా తీరింది.","முடிந்தது. {name} இடமிருந்து {amt} வந்தது. இப்போது {name} கணக்கு முழுவதும் தீர்ந்தது.","হয়ে গেছে। {name}-এর কাছ থেকে {amt} পেয়েছি। এখন {name}-এর হিসাব পুরো পরিষ্কার।","झाले. {name} कडून {amt} मिळाले. आता {name} चा हिशेब पूर्ण साफ आहे.","Done. {name} paid {amt}. {name}'s account is now fully clear."],
repayNone:["{name} का कोई उधार बाकी नहीं है, इसलिए कुछ लेना नहीं है।","{name} కు అప్పు బాకీ లేదు, కాబట్టి తీసుకోవాల్సింది ఏమీ లేదు.","{name} க்கு கடன் பாக்கி இல்லை, எனவே எதுவும் வாங்க வேண்டியதில்லை.","{name}-এর কোনো ধার বাকি নেই, তাই কিছু নেওয়ার নেই।","{name} ची उधारी बाकी नाही, त्यामुळे काही घ्यायचे नाही.","{name} has no credit due, so there is nothing to collect."],
repayOver:["{name} का सिर्फ़ {bal} बाकी है, इसलिए {amt} नहीं लिया। सही रकम बोलिए।","{name} బాకీ కేవలం {bal} మాత్రమే, కాబట్టి {amt} తీసుకోలేదు. సరైన మొత్తం చెప్పండి.","{name} பாக்கி வெறும் {bal} மட்டுமே, எனவே {amt} எடுக்கவில்லை. சரியான தொகையைச் சொல்லுங்கள்.","{name}-এর শুধু {bal} বাকি আছে, তাই {amt} নিইনি। সঠিক পরিমাণ বলুন।","{name} चे फक्त {bal} बाकी आहे, त्यामुळे {amt} घेतले नाही. बरोबर रक्कम सांगा.","{name} only owes {bal}, so I have not taken {amt}. Say the right amount."],
balance:["{name} का कुल {bal} बाकी है। पूरी दुकान का उधार {due} है।","{name} మొత్తం బాకీ {bal}. దుకాణం మొత్తం అప్పు {due}.","{name} மொத்த பாக்கி {bal}. கடையின் மொத்த கடன் {due}.","{name}-এর মোট বাকি {bal}। পুরো দোকানের ধার {due}।","{name} चे एकूण {bal} बाकी आहे. दुकानाची एकूण उधारी {due} आहे.","{name} owes {bal} in total. Total credit due in the shop is {due}."],
balanceNone:["{name} का कोई उधार बाकी नहीं है। हिसाब साफ़ है।","{name} కు అప్పు బాకీ లేదు. ఖాతా తీరింది.","{name} க்கு கடன் பாக்கி இல்லை. கணக்கு தீர்ந்தது.","{name}-এর কোনো ধার বাকি নেই। হিসাব পরিষ্কার।","{name} ची उधारी बाकी नाही. हिशेब साफ आहे.","{name} has no credit due. The account is clear."],
saleAdded:["हो गया। आज की बिक्री में {amt} जुड़ गए। अब आज की कुल बिक्री {total} है, {n} ऑर्डर।","అయింది. ఈరోజు అమ్మకాలకు {amt} కలిశాయి. ఇప్పుడు ఈరోజు మొత్తం అమ్మకాలు {total}, {n} ఆర్డర్లు.","முடிந்தது. இன்றைய விற்பனையில் {amt} சேர்ந்தது. இப்போது இன்றைய மொத்த விற்பனை {total}, {n} ஆர்டர்கள்.","হয়ে গেছে। আজকের বিক্রিতে {amt} যোগ হয়েছে। এখন আজকের মোট বিক্রি {total}, {n} অর্ডার।","झाले. आजच्या विक्रीत {amt} जोडले. आता आजची एकूण विक्री {total} आहे, {n} ऑर्डर.","Done. Added {amt} to today's sales. Today's total is now {total} from {n} orders."],
orderAdded:["हो गया। {name} का नया ऑर्डर लिख दिया: {item}, {amt}। अब {pending} ऑर्डर बाकी हैं।","అయింది. {name} కొత్త ఆర్డర్ రాశాను: {item}, {amt}. ఇప్పుడు {pending} ఆర్డర్లు బాకీ ఉన్నాయి.","முடிந்தது. {name} புதிய ஆர்டர் பதிவு செய்தேன்: {item}, {amt}. இப்போது {pending} ஆர்டர்கள் பாக்கி உள்ளன.","হয়ে গেছে। {name}-এর নতুন অর্ডার লিখলাম: {item}, {amt}। এখন {pending} অর্ডার বাকি আছে।","झाले. {name} ची नवीन ऑर्डर लिहिली: {item}, {amt}. आता {pending} ऑर्डर बाकी आहेत.","Done. New order for {name}: {item}, {amt}. {pending} orders are waiting now."],
ordersQuery:["{pending} ऑर्डर बाकी हैं: {list}।","{pending} ఆర్డర్లు బాకీ ఉన్నాయి: {list}.","{pending} ஆர்டர்கள் பாக்கி உள்ளன: {list}.","{pending} অর্ডার বাকি আছে: {list}।","{pending} ऑर्डर बाकी आहेत: {list}.","{pending} orders are waiting: {list}."],
ordersNone:["कोई ऑर्डर बाकी नहीं है। आज की बिक्री {total} है।","బాకీ ఆర్డర్లు లేవు. ఈరోజు అమ్మకాలు {total}.","பாக்கி ஆர்டர்கள் இல்லை. இன்றைய விற்பனை {total}.","কোনো অর্ডার বাকি নেই। আজকের বিক্রি {total}।","बाकी ऑर्डर नाहीत. आजची विक्री {total} आहे.","No orders are waiting. Today's sales are {total}."],
orderDelivered:["हो गया। {name} का ऑर्डर पहुँच गया। आज की कुल बिक्री अब {total} है।","అయింది. {name} ఆర్డర్ చేరింది. ఈరోజు మొత్తం అమ్మకాలు ఇప్పుడు {total}.","முடிந்தது. {name} ஆர்டர் சேர்ந்தது. இன்றைய மொத்த விற்பனை இப்போது {total}.","হয়ে গেছে। {name}-এর অর্ডার পৌঁছে গেছে। আজকের মোট বিক্রি এখন {total}।","झाले. {name} ची ऑर्डर पोहोचली. आजची एकूण विक्री आता {total} आहे.","Done. {name}'s order is delivered. Today's total sales are now {total}."],
orderPacking:["हो गया। {name} का ऑर्डर बँध रहा है।","అయింది. {name} ఆర్డర్ ప్యాక్ అవుతోంది.","முடிந்தது. {name} ஆர்டர் பேக் ஆகிறது.","হয়ে গেছে। {name}-এর অর্ডার বাঁধা হচ্ছে।","झाले. {name} ची ऑर्डर बांधली जात आहे.","Done. {name}'s order is being packed."],
orderCancelled:["हो गया। {name} का ऑर्डर रद्द कर दिया।","అయింది. {name} ఆర్డర్ రద్దు చేశాను.","முடிந்தது. {name} ஆர்டர் ரத்து செய்தேன்.","হয়ে গেছে। {name}-এর অর্ডার বাতিল করলাম।","झाले. {name} ची ऑर्डर रद्द केली.","Done. {name}'s order is cancelled."],
orderNone:["{name} का कोई बाकी ऑर्डर नहीं मिला।","{name} బాకీ ఆర్డర్ కనబడలేదు.","{name} பாக்கி ஆர்டர் கிடைக்கவில்லை.","{name}-এর কোনো বাকি অর্ডার পাওয়া যায়নি।","{name} ची बाकी ऑर्डर सापडली नाही.","I found no waiting order for {name}."],
stockNow:["हो गया। {item} का स्टॉक अब {n} है।","అయింది. {item} స్టాక్ ఇప్పుడు {n}.","முடிந்தது. {item} இருப்பு இப்போது {n}.","হয়ে গেছে। {item}-এর মজুত এখন {n}।","झाले. {item} चा साठा आता {n} आहे.","Done. {item} stock is now {n}."],
stockIs:["{item} का स्टॉक {n} बचा है।","{item} స్టాక్ {n} మిగిలింది.","{item} இருப்பு {n} மீதம் உள்ளது.","{item}-এর মজুত {n} বাকি আছে।","{item} चा साठा {n} शिल्लक आहे.","{item} stock is {n} left."],
stockOver:["{item} सिर्फ़ {n} बचा है, इसलिए उतना कम नहीं किया। सही संख्या बोलिए।","{item} కేవలం {n} మాత్రమే మిగిలింది, కాబట్టి అంత తగ్గించలేదు. సరైన సంఖ్య చెప్పండి.","{item} வெறும் {n} மட்டுமே மீதம் உள்ளது, எனவே அவ்வளவு குறைக்கவில்லை. சரியான எண்ணைச் சொல்லுங்கள்.","{item} শুধু {n} বাকি আছে, তাই ততটা কমাইনি। সঠিক সংখ্যা বলুন।","{item} फक्त {n} शिल्लक आहे, त्यामुळे तितके कमी केले नाही. बरोबर संख्या सांगा.","Only {n} of {item} is left, so I did not reduce that much. Say the right number."],
reorderMarked:["हो गया। मंगाने के लिए लिख दिया: {items}। अभी कुछ मंगाया नहीं है — पहले आपकी मंज़ूरी चाहिए।","అయింది. తెప్పించడానికి రాశాను: {items}. ఇంకా ఏదీ తెప్పించలేదు — ముందు మీ అనుమతి కావాలి.","முடிந்தது. வாங்குவதற்கு பதிவு செய்தேன்: {items}. இன்னும் எதுவும் வாங்கவில்லை — முதலில் உங்கள் அனுமதி வேண்டும்.","হয়ে গেছে। আনার জন্য লিখলাম: {items}। এখনো কিছু আনাইনি — আগে আপনার অনুমতি চাই।","झाले. मागवण्यासाठी लिहिले: {items}. अजून काही मागवले नाही — आधी तुमची मंजुरी हवी.","Done. Marked for ordering: {items}. Nothing is ordered yet — your approval comes first."],
reorderNone:["अभी कोई सामान कम नहीं है, इसलिए मंगाने की सूची खाली है।","ఇప్పుడు ఏ సరుకు తక్కువగా లేదు, కాబట్టి తెప్పించే జాబితా ఖాళీగా ఉంది.","இப்போது எந்தப் பொருளும் குறைவாக இல்லை, எனவே வாங்கும் பட்டியல் காலியாக உள்ளது.","এখন কোনো জিনিস কম নেই, তাই আনার তালিকা খালি।","आत्ता कोणताही माल कमी नाही, त्यामुळे मागवण्याची यादी रिकामी आहे.","Nothing is low right now, so the ordering list is empty."],
lowNone:["अभी कोई सामान कम नहीं है। स्टॉक ठीक है।","ఇప్పుడు ఏ సరుకు తక్కువగా లేదు. స్టాక్ బాగుంది.","இப்போது எந்தப் பொருளும் குறைவாக இல்லை. இருப்பு நன்றாக உள்ளது.","এখন কোনো জিনিস কম নেই। মজুত ঠিক আছে।","आत्ता कोणताही माल कमी नाही. साठा ठीक आहे.","Nothing is low right now. Stock looks fine."],
creditNone:["कोई उधार बाकी नहीं है। हिसाब साफ़ है।","అప్పు బాకీ ఏదీ లేదు. ఖాతా తీరింది.","கடன் பாக்கி எதுவும் இல்லை. கணக்கு தீர்ந்தது.","কোনো ধার বাকি নেই। হিসাব পরিষ্কার।","उधारी बाकी नाही. हिशेब साफ आहे.","No credit is due. The book is clear."],
reminderNamed:["{name} के लिए {amt} का संदेश तैयार है। यह सिर्फ़ मसौदा है — आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।","{name} కోసం {amt} సందేశం సిద్ధంగా ఉంది. ఇది ముసాయిదా మాత్రమే — మీ అనుమతి లేకుండా ఏదీ పంపబడదు.","{name} க்கு {amt} செய்தி தயாராக உள்ளது. இது வரைவு மட்டுமே — உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.","{name}-এর জন্য {amt}-এর বার্তা তৈরি। এটি শুধু খসড়া — আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।","{name} साठी {amt} चा संदेश तयार आहे. हा फक्त मसुदा आहे — तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.","A message for {name} about {amt} is ready. It is only a draft — nothing will be sent without your approval."],
undoDone:["हो गया। आखिरी बदलाव वापस ले लिया।","అయింది. చివరి మార్పు వెనక్కి తీసుకున్నాను.","முடிந்தது. கடைசி மாற்றத்தைத் திரும்பப் பெற்றேன்.","হয়ে গেছে। শেষ বদল ফিরিয়ে নিলাম।","झाले. शेवटचा बदल मागे घेतला.","Done. The last change is undone."],
undoNone:["वापस लेने के लिए कोई बदलाव नहीं है।","వెనక్కి తీసుకోవడానికి మార్పు ఏదీ లేదు.","திரும்பப் பெற மாற்றம் எதுவும் இல்லை.","ফিরিয়ে নেওয়ার মতো কোনো বদল নেই।","मागे घेण्यासाठी बदल नाही.","There is no change to undo."],
cancelled:["ठीक है, रद्द कर दिया। कुछ नहीं बदला।","సరే, రద్దు చేశాను. ఏమీ మారలేదు.","சரி, ரத்து செய்தேன். எதுவும் மாறவில்லை.","ঠিক আছে, বাতিল করলাম। কিছু বদলায়নি।","ठीक आहे, रद्द केले. काही बदलले नाही.","Okay, cancelled. Nothing was changed."],
stopReply:["ठीक है, मैं रुक रहा हूँ। फिर बात करने के लिए माइक दबाइए।","సరే, ఆగుతున్నాను. మళ్ళీ మాట్లాడటానికి మైక్ నొక్కండి.","சரி, நிறுத்துகிறேன். மீண்டும் பேச மைக்கை அழுத்தவும்.","ঠিক আছে, থামছি। আবার কথা বলতে মাইক চাপুন।","ठीक आहे, थांबत आहे. पुन्हा बोलण्यासाठी माइक दाबा.","Okay, I will stop. Tap the mic to talk again."],
greeting:["नमस्ते! मैं उधार लिख सकता हूँ, भुगतान ले सकता हूँ, बिक्री और स्टॉक जोड़ सकता हूँ, और आज की बिक्री, कम स्टॉक और उधार खाता बता सकता हूँ। बोलिए: रमेश ने 500 का उधार लिया।","నమస్కారం! నేను అప్పు రాయగలను, చెల్లింపు తీసుకోగలను, అమ్మకాలు మరియు స్టాక్ కలపగలను, ఈరోజు అమ్మకాలు, తక్కువ స్టాక్ మరియు అప్పు ఖాతా చెప్పగలను. చెప్పండి: రమేష్ 500 అప్పు తీసుకున్నాడు.","வணக்கம்! நான் கடன் பதிவு செய்யலாம், பணம் வாங்கலாம், விற்பனை மற்றும் இருப்பு சேர்க்கலாம், இன்றைய விற்பனை, குறைந்த இருப்பு மற்றும் கடன் கணக்கு சொல்லலாம். சொல்லுங்கள்: ரமேஷ் 500 கடன் எடுத்தார்.","নমস্কার! আমি ধার লিখতে পারি, পরিশোধ নিতে পারি, বিক্রি ও মজুত যোগ করতে পারি, আর আজকের বিক্রি, কম মজুত ও ধারের খাতা বলতে পারি। বলুন: রমেশ 500 ধার নিয়েছে।","नमस्कार! मी उधारी लिहू शकतो, पैसे घेऊ शकतो, विक्री आणि साठा जोडू शकतो, आणि आजची विक्री, कमी साठा व उधारी खाते सांगू शकतो. म्हणा: रमेशने 500 उधारी घेतली.","Hello! I can write credit, take payments, add sales and stock, and tell you today's sales, low stock and the credit book. Try: Ramesh has taken 500 credit."],
thanks:["आपका स्वागत है! और कुछ करना है तो बोलिए।","స్వాగతం! ఇంకేదైనా చేయాలంటే చెప్పండి.","நன்றி! வேறு ஏதாவது செய்ய வேண்டுமானால் சொல்லுங்கள்.","স্বাগতম! আর কিছু করতে হলে বলুন।","स्वागत आहे! आणखी काही करायचे असल्यास सांगा.","You are welcome! Tell me if there is anything else to do."],
unknown:["मैं दुकान के काम में मदद कर सकता हूँ: उधार लिखना, भुगतान लेना, बिक्री या स्टॉक जोड़ना, या आज की बिक्री, कम स्टॉक और उधार खाता बताना। क्या करूँ?","నేను దుకాణం పనిలో సహాయం చేయగలను: అప్పు రాయడం, చెల్లింపు తీసుకోవడం, అమ్మకాలు లేదా స్టాక్ కలపడం, లేదా ఈరోజు అమ్మకాలు, తక్కువ స్టాక్ మరియు అప్పు ఖాతా చెప్పడం. ఏమి చేయాలి?","நான் கடை வேலையில் உதவலாம்: கடன் பதிவு செய்வது, பணம் வாங்குவது, விற்பனை அல்லது இருப்பு சேர்ப்பது, அல்லது இன்றைய விற்பனை, குறைந்த இருப்பு மற்றும் கடன் கணக்கு சொல்வது. என்ன செய்ய வேண்டும்?","আমি দোকানের কাজে সাহায্য করতে পারি: ধার লেখা, পরিশোধ নেওয়া, বিক্রি বা মজুত যোগ করা, বা আজকের বিক্রি, কম মজুত ও ধারের খাতা বলা। কী করব?","मी दुकानाच्या कामात मदत करू शकतो: उधारी लिहिणे, पैसे घेणे, विक्री किंवा साठा जोडणे, किंवा आजची विक्री, कमी साठा व उधारी खाते सांगणे. काय करू?","I can help with the shop: write credit, take a payment, add a sale or stock, or tell you today's sales, low stock and the credit book. What shall I do?"],
salesDown:["आज की बिक्री {today} है, कल से {pct}% कम, {n} ऑर्डर। उधार {due} बाकी है।","ఈరోజు అమ్మకాలు {today}, నిన్నటి కంటే {pct}% తక్కువ, {n} ఆర్డర్లు. అప్పు {due} బాకీ ఉంది.","இன்றைய விற்பனை {today}, நேற்றை விட {pct}% குறைவு, {n} ஆர்டர்கள். கடன் {due} பாக்கி உள்ளது.","আজকের বিক্রি {today}, গতকালের চেয়ে {pct}% কম, {n} অর্ডার। ধার {due} বাকি আছে।","आजची विक्री {today} आहे, कालपेक्षा {pct}% कमी, {n} ऑर्डर. उधारी {due} बाकी आहे.","Today's sales are {today}, {pct}% less than yesterday, {n} orders. Credit due is {due}."]};
Object.assign(__R2, {"askCreditNameOnly": ["ठीक है — उधार किसके नाम लिखूँ? नाम बोलिए।", "సరే — అప్పు ఎవరి పేరు మీద రాయాలి? పేరు చెప్పండి.", "சரி — கடனை யார் பெயரில் பதிவு செய்ய வேண்டும்? பெயரைச் சொல்லுங்கள்.", "ঠিক আছে — ধার কার নামে লিখব? নাম বলুন।", "ठीक आहे — उधारी कोणाच्या नावावर लिहू? नाव सांगा.", "Sure — whose name should I write the credit under? Say the name."], "askRepayNameOnly": ["ठीक है — भुगतान किसने दिया? नाम बोलिए।", "సరే — చెల్లింపు ఎవరు ఇచ్చారు? పేరు చెప్పండి.", "சரி — பணம் கொடுத்தவர் யார்? பெயரைச் சொல்லுங்கள்.", "ঠিক আছে — পরিশোধ কে দিলেন? নাম বলুন।", "ठीक आहे — पैसे कोणी दिले? नाव सांगा.", "Sure — who made the payment? Say the name."], "askSurname": ["एक बात — {existing} वाले हैं, या नए {newname} हैं? सिर्फ़ उपनाम बोलिए, या कहिए नया। अभी कुछ नहीं लिखा है।", "ఒకటి చెప్పండి — {existing} గారా, లేదా కొత్త {newname} గారా? ఇంటిపేరు మాత్రమే చెప్పండి, లేదా కొత్త అని చెప్పండి. ఇంకా ఏదీ రాయలేదు.", "ஒன்று சொல்லுங்கள் — {existing} அவர்களா, அல்லது புதிய {newname} அவர்களா? குடும்பப் பெயரை மட்டும் சொல்லுங்கள், அல்லது புதிய என்று சொல்லுங்கள். இன்னும் எதுவும் பதிவு செய்யவில்லை.", "একটি কথা — {existing} তিনি, নাকি নতুন {newname}? শুধু পদবি বলুন, বা বলুন নতুন। এখনো কিছু লিখিনি।", "एक सांगा — {existing} आहेत, की नवीन {newname} आहेत? फक्त आडनाव सांगा, किंवा म्हणा नवीन. अजून काही लिहिले नाही.", "Just to check — is this {existing}, or a new {newname}? Say just the surname, or say new. Nothing is written yet."], "badAmount": ["वह रकम ठीक नहीं है, इसलिए कुछ नहीं लिखा। सही रकम बोलिए, जैसे 500।", "ఆ మొత్తం సరైనది కాదు, కాబట్టి ఏదీ రాయలేదు. సరైన మొత్తం చెప్పండి, ఉదాహరణకు 500.", "அந்தத் தொகை சரியல்ல, எனவே எதுவும் பதிவு செய்யவில்லை. சரியான தொகையைச் சொல்லுங்கள், உதாரணமாக 500.", "ওই পরিমাণ ঠিক নয়, তাই কিছু লিখিনি। সঠিক পরিমাণ বলুন, যেমন 500।", "ती रक्कम बरोबर नाही, त्यामुळे काही लिहिले नाही. बरोबर रक्कम सांगा, जसे 500.", "That amount is not right, so I have not written anything. Say the correct amount, like 500."], "reminderTotal": ["{name} का कुल {amt} बाकी है। {draft} वाली प्रविष्टि के लिए संदेश का मसौदा तैयार है। यह सिर्फ़ मसौदा है — आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।", "{name} మొత్తం బాకీ {amt}. {draft} నమోదు కోసం సందేశ ముసాయిదా సిద్ధంగా ఉంది. ఇది ముసాయిదా మాత్రమే — మీ అనుమతి లేకుండా ఏదీ పంపబడదు.", "{name} மொத்த பாக்கி {amt}. {draft} பதிவுக்கான செய்தி வரைவு தயாராக உள்ளது. இது வரைவு மட்டுமே — உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.", "{name}-এর মোট বাকি {amt}। {draft}-এর খাতার জন্য বার্তার খসড়া তৈরি। এটি শুধু খসড়া — আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।", "{name} चे एकूण {amt} बाकी आहे. {draft} च्या नोंदीसाठी संदेशाचा मसुदा तयार आहे. हा फक्त मसुदा आहे — तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.", "{name} owes {amt} in total. A reminder draft is ready for the {draft} entry. It is only a draft — nothing will be sent without your approval."], "reorderMarkedTruth": ["हो गया। मंगाने के लिए लिख दिया: अभी मंगाने वाले {now} ({nowItems}); और कम होते {soon} ({soonItems}) — कुल {total}। अभी कुछ मंगाया नहीं है — पहले आपकी मंज़ूरी चाहिए।", "అయింది. తెప్పించడానికి రాశాను: ఇప్పుడే తెప్పించాల్సినవి {now} ({nowItems}); తక్కువవుతున్నవి మరో {soon} ({soonItems}) — మొత్తం {total}. ఇంకా ఏదీ తెప్పించలేదు — ముందు మీ అనుమతి కావాలి.", "முடிந்தது. வாங்குவதற்கு பதிவு செய்தேன்: இப்போதே வாங்க வேண்டியவை {now} ({nowItems}); குறைந்து வருபவை மேலும் {soon} ({soonItems}) — மொத்தம் {total}. இன்னும் எதுவும் வாங்கவில்லை — முதலில் உங்கள் அனுமதி வேண்டும்.", "হয়ে গেছে। আনার জন্য লিখলাম: এখনই আনতে হবে {now}টি ({nowItems}); আরও কমছে {soon}টি ({soonItems}) — মোট {total}টি। এখনো কিছু আনাইনি — আগে আপনার অনুমতি চাই।", "झाले. मागवण्यासाठी लिहिले: आत्ताच मागवायचे {now} ({nowItems}); आणखी कमी होत असलेले {soon} ({soonItems}) — एकूण {total}. अजून काही मागवले नाही — आधी तुमची मंजुरी हवी.", "Done. Marked for ordering: {now} to order now ({nowItems}); {soon} more running low ({soonItems}) — {total} in all. Nothing is ordered yet — your approval comes first."]});
/* number words: English + Hinglish + Hindi script */
const __NUMW = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,
ek:1,do:2,teen:3,tin:3,char:4,chaar:4,paanch:5,panch:5,paach:5,chhe:6,chhah:6,saat:7,aath:8,nau:9,das:10,
gyarah:11,barah:12,terah:13,chaudah:14,pandrah:15,solah:16,satrah:17,atharah:18,unnis:19,bees:20,bis:20,
tees:30,chaalis:40,chaalees:40,pachaas:50,pachas:50,saath:60,sattar:70,assi:80,nabbe:90,nabbae:90,
dedh:1.5,dhai:2.5,sava:1.25,
"एक":1,"दो":2,"तीन":3,"चार":4,"पाँच":5,"पांच":5,"छह":6,"छः":6,"सात":7,"आठ":8,"नौ":9,"दस":10,
"ग्यारह":11,"बारह":12,"तेरह":13,"चौदह":14,"पंद्रह":15,"सोलह":16,"सत्रह":17,"अठारह":18,"उन्नीस":19,"बीस":20,
"तीस":30,"चालीस":40,"पचास":50,"साठ":60,"सत्तर":70,"अस्सी":80,"नब्बे":90,"डेढ़":1.5,"ढाई":2.5,"सवा":1.25};
const __MULT = {hundred:100,sau:100,"सौ":100,thousand:1000,hazar:1000,hazaar:1000,"हज़ार":1000,"हजार":1000,
lakh:100000,"लाख":100000};
function __wordsToNumbers(t) {
  const toks = t.split(/\s+/).filter(Boolean), out = [];
  let i = 0;
  while (i < toks.length) {
    const clean = s => s.replace(/^[,.!?;:'"()]+|[,.!?;:'"()]+$/g, "").toLowerCase();
    const w0 = clean(toks[i]);
    if (["saade","sadhe","साढ़े","साडे"].includes(w0) && clean(toks[i+1]||"") in __NUMW) {
      const base = __NUMW[clean(toks[i+1])] + 0.5, nxt = clean(toks[i+2]||"");
      if (nxt in __MULT || nxt === "so") {
        out.push(String(Math.round(base * (nxt === "so" ? 100 : __MULT[nxt])))); i += 3;
      } else { out.push(String(Math.round(base))); i += 2; }
      continue;
    }
    /* "do" is Hinglish 2 but also the English verb ("what can you do"):
       only a number next to a multiplier/money word. */
    const doIsNumber = w0 !== "do" || /^(sau|so|hazar|hazaar|lakh|rupees?|rs|udhaar|udhar|credit)$/
      .test(clean(toks[i + 1] || ""));
    const starts = (w0 in __NUMW && doIsNumber) || (w0 in __MULT && w0 !== "so");
    if (!starts) { out.push(toks[i]); i++; continue; }
    let value = 0, current = 0, j = i, used = 0;
    while (j < toks.length) {
      const w = clean(toks[j]);
      if (w in __NUMW) { current += __NUMW[w]; used++; j++; }
      else if (w in __MULT || (w === "so" && used)) {
        const m = w === "so" ? 100 : __MULT[w];
        if (m === 100) current = (current || 1) * 100;
        else { value += (current || 1) * m; current = 0; }
        used++; j++;
      } else break;
    }
    const total = value + current;
    out.push(Number.isInteger(total) ? String(total) : String(Math.round(total)));
    i = j;
  }
  return out.join(" ");
}

function __prepAmountText(t) {
  t = t.replace(/\b(?:ek|एक|one|a|an)\s+(?=(?:udhaar|udhar|credit|उधार|उधारी)\b)/gi, "");
  t = t.replace(/\b(?:aadha|aadhi|आधा|आधी)\s+(?:hazar|hazaar|हज़ार|हजार)\b/gi, "500");
  t = t.replace(/\b(?:aadha|aadhi|आधा|आधी)\s+(?:sau|सौ)\b/gi, "50");
  t = t.replace(/(\d+(?:\.\d+)?)\s*k(?![A-Za-z])/gi,
    (m, n) => String(Math.round(parseFloat(n) * 1000)));
  return t;
}
const __CANCEL_PHRASES = ["nahi rehne do","nahin rehne do","rehne do","mat karo",
 "mat likho","cancel karo","never mind","forget it","nahi","nahin","chhodo",
 "chhod do","cancel","cancel that","cancel it","रहने दो","नहीं रहने दो",
 "मत करो","मत लिखो","छोड़ो","छोड़ दो","रद्द","रद्द करा","नहीं","రద్దు","ரத்து","বাতিল"];
function __isCancel(low) {
  const norm = low.replace(/[,।.!?;:]+/g, " ").replace(/\s+/g, " ").trim();
  if (__CANCEL_PHRASES.includes(norm)) return true;
  if (norm.includes("order") || norm.includes("ऑर्डर")) return false;
  if (norm.split(/\s+/).filter(Boolean).length > 6) return false;
  return __CANCEL_PHRASES.some(p => /^[\x00-\x7F]*$/.test(p)
    ? new RegExp("(?<![A-Za-z])" + p.replace(/ /g, "\\s+") + "(?![A-Za-z])").test(norm)
    : norm.includes(p));
}
const __SURNAME_STOP = new Set(["ko","ne","has","have","had","took","taken","paid",
 "pay","pays","gave","ka","ki","ke","for","order","orders","reminder","balance",
 "owes","owe","kitna","kitni","kitne","hai","hain","udhaar","udhar","credit",
 "diya","diye","liya","liye","li","add","write","likho","karo","please","ji",
 "bhai","sir","madam","saheb","atta","flour","rice","chawal","oil","tel","sugar",
 "chini","cheeni","milk","doodh","bread","groceries","sabzi","dal","masala",
 "namak","biscuit","namkeen","haldi","soap","tea","chai","list","book","khata",
 "baki","baaki","payment","paise","paisa","sale","sales","bikri","stock","the","a","an",
 "name","naam","pe","par","on","of","under","rupees","rupee","rs"]);
const __NATIVE_SURNAMES = {"कुमार":"Kumar","शर्मा":"Sharma","सिंह":"Singh","यादव":"Yadav",
 "गुप्ता":"Gupta","देवी":"Devi","शेख":"Sheikh","नायर":"Nair","वर्मा":"Verma",
 "पटेल":"Patel","मिश्रा":"Mishra","चौहान":"Chauhan"};
function __surnameConflict(t) {
  const toks = t.match(/[A-Za-z]+/g) || [], lowToks = toks.map(x => x.toLowerCase());
  for (const c of __S.customers) {
    const parts = c.name.split(" ");
    if (parts.length < 2) continue;
    const first = parts[0].toLowerCase(), surname = parts[parts.length-1].toLowerCase();
    for (let i = 0; i + 1 < lowToks.length; i++) {
      if (lowToks[i] !== first) continue;
      const nxt = lowToks[i+1];
      if (nxt === surname || __SURNAME_STOP.has(nxt) || nxt.length < 3) continue;
      if (__S.customers.some(x => x.name.toLowerCase() === first + " " + nxt)) return null;
      return { existing: c, newName: parts[0] + " " +
        toks[i+1].charAt(0).toUpperCase() + toks[i+1].slice(1).toLowerCase() };
    }
  }
  for (const n in __NATIVE) if (t.includes(n)) {
    const c = __S.customers.find(x => x.name.startsWith(__NATIVE[n]));
    if (!c || c.name.split(" ").length < 2) continue;
    const after = t.split(n)[1].replace(/^[\s,।.!?]+/, "");
    const tok = (after.split(/\s+/)[0] || "").replace(/[,।.!?]+$/, "");
    const spoken = __NATIVE_SURNAMES[tok];
    if (spoken && spoken.toLowerCase() !== c.name.split(" ").pop().toLowerCase())
      return { existing: c, newName: __NATIVE[n] + " " + spoken };
  }
  return null;
}
function __badAmount(t) {
  const low = t.toLowerCase();
  if (/-\s*\d/.test(t) || /\bminus\b\s*(?:\d|[a-z])/.test(low)) return true;
  return /(?<![\d.,])0+(?:\.0+)?(?![\d.,])|\bzero\b|शून्य/.test(low);
}
function __amountOf(t) {
  if (/-\s*\d|\bminus\b/i.test(t)) return null;
  const dm = t.match(__DAYS_RE);
  const nums = [...t.replace(/(?<=\d),(?=\d)/g, "").matchAll(/\d+(?:\.\d+)?/g)]
    .filter(m => !(dm && m.index === dm.index));
  if (!nums.length) return null;
  const marked = nums.find(m => /₹|rs\.?|rupees?|रुपये|रुपए|रुपया|টাকা|రూపాయలు|ரூபாய்/.test(
      t.slice(Math.max(0, m.index - 3), m.index + m[0].length + 9)));
  const pick = marked || (nums.length > 1
    ? nums.reduce((a, b) => (+b[0] > +a[0] ? b : a)) : nums[0]);
  const v = Math.round(+pick[0]);
  return v > 0 && v <= 100000 ? v : null;
}
function __qtyOf(t) {
  if (/-\s*\d|\bminus\b/i.test(t)) return null;
  const dm = t.match(__DAYS_RE);
  const nums = [...t.matchAll(/\d+(?:\.\d+)?/g)].filter(m => !(dm && m.index === dm.index));
  if (!nums.length) return null;
  const v = Math.round(+nums[0][0]);
  return v > 0 && v <= 10000 ? v : null;
}
function __findCustomer(t) {
  const low = t.toLowerCase();
  for (const c of __S.customers)
    if (low.includes(c.name.toLowerCase())) return { cust: c };
  for (const n in __NATIVE) if (t.includes(n)) {
    const c = __S.customers.find(x => x.name.startsWith(__NATIVE[n]));
    if (c) return { cust: c };
  }
  const firsts = __S.customers.filter(c =>
    new RegExp("(?<![\\p{L}\\p{M}])" + c.name.split(" ")[0] + "(?![\\p{L}\\p{M}])", "iu").test(t));
  if (firsts.length === 1) return { cust: firsts[0] };
  if (firsts.length > 1) return { ambiguous: firsts };
  const lasts = __S.customers.filter(c => {
    const parts = c.name.split(" ");
    return parts.length > 1 && new RegExp("(?<![\\p{L}\\p{M}])" +
      parts[parts.length - 1] + "(?![\\p{L}\\p{M}])", "iu").test(t); });
  if (lasts.length === 1) return { cust: lasts[0] };
  if (lasts.length > 1) return { ambiguous: lasts };
  return {};
}
const __NAME_STOP = new Set(["add","write","record","note","today","low","credit","order","orders","sale","sales",
"stock","reminder","hello","hi","thanks","thank","undo","cancel","mark","reduce","remove","how","what","show",
"tell","give","take","taken","took","paid","payment","full","please","the","for","new","cash","upi","done",
"udhaar","udhar","khata","bikri","reorder","festival","diwali","help","stop","bas","kitna","kitni","kya","hai",
"name","naam","pe","par","on","of","under","rupees","rupee","rs","likho","karo","ke","ka","ki","list","book"]);
function __newName(t) {
  for (const pat of [/\b(?:in\s+(?:the\s+)?name\s+of|under\s+(?:the\s+)?name\s+of)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i,
                     /\b(?:on|for|under)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)(?:'s)?(?:\s+(?:name|naam)\b)?/i,
                     /\b([A-Za-z]+(?:\s+[A-Za-z]+)?)(?:'s)?\s+(?:ke\s+)?(?:name|naam)\b(?:\s+(?:pe|par)\b)?/i]) {
    const mm = t.match(pat);
    if (mm) {
      const words = [];
      for (const w of mm[1].split(/\s+/)) {
        if (__NAME_STOP.has(w.toLowerCase())) break;
        words.push(w);
      }
      if (words.length) return words.join(" ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    }
  }
  let m = t.match(/(?:\bfor|\bnaam|\bname)\s+([A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+){0,2})/i);
  if (m) {
    const words = m[1].split(/\s+/).filter(w => !__NAME_STOP.has(w.toLowerCase()));
    if (words.length) return words.join(" ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  m = t.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:ko|ne|has|took|paid|gave|ka|ki|owes)\b/);
  if (m && !__NAME_STOP.has(m[1].split(" ")[0].toLowerCase())) return m[1];
  m = t.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/);
  if (m && !__NAME_STOP.has(m[1].split(" ")[0].toLowerCase())) return m[1];
  m = t.match(/([\u0900-\u097F]+(?:\s+[\u0900-\u097F]+)?)\s+(?:को|ने)\b/);
  if (m && !/उधार|रुपये|बिक्री|स्टॉक/.test(m[1])) return m[1];
  return null;
}
function __itemOf(t) {
  const toks = t.split(/\s+/).map(__cleanTok).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i], lw = w.toLowerCase();
    if (__ITEM_WORDS.has(lw) || __ITEM_WORDS.has(w)) {
      const nxt = toks[i + 1] || "";
      return __QTY_TOKEN_RE.test(nxt) ? w + " " + nxt : w;
    }
  }
  return "groceries";
}
function __balance(custId) {
  return __S.entries.filter(e => e.customer === custId && !e.paid)
    .reduce((a, e) => a + e.amount, 0);
}
function __snapshot() {
  __S._undo = __S._undo || [];
  const snap = JSON.parse(JSON.stringify(__S));
  delete snap._undo; delete snap._pending;
  __S._undo.push(snap);
  if (__S._undo.length > 10) __S._undo.shift();
}
function __locItemText(item, lg) {
  const words = (__ITEM_LOC[lg] || {});
  return String(item).split(/\s+/).map(w => words[w.toLowerCase()] || w).join(" ");
}
function __productOf(t) {
  const low = t.toLowerCase();
  for (const alias in __BILL_ALIAS) {
    const hit = /[^\x00-\x7F]/.test(alias) ? t.includes(alias)
      : new RegExp("(?<![a-z])" + alias + "(?![a-z])").test(low);
    if (hit) return __S.inventory.find(x => x.sku === __BILL_ALIAS[alias]) || null;
  }
  for (const it of __S.inventory) {
    const first = it.name.toLowerCase().split(/[\s(]/)[0];
    if (new RegExp("(?<![a-z])" + first + "(?![a-z])").test(low)) return it;
  }
  return null;
}
function __command(text, lg, budget) {
  if (text === null || text === undefined) text = "";
  if (typeof text !== "string") throw new Error("bad_request");
  let t = __norm(text.trim());
  if (!t) throw new Error("command_empty");
  if (!Object.prototype.hasOwnProperty.call(LI, lg)) lg = "en";
  budget = __cleanBudget(budget === undefined ? 6000 : budget);
  const rawT = t;
  t = __wordsToNumbers(__prepAmountText(t.replace(/(?<=\d),(?=\d)/g, "")));
  const low = t.toLowerCase(), i = LI[lg];
  const fill = (k, v) => { let s = (__R2[k] || __REPLY[k])[i];
    for (const x in (v || {})) s = s.replaceAll("{" + x + "}", v[x]); return s; };
  const R = (intent, reply, data) => ({ intent, reply, lang: lg, data: data || {} });
  const name = c => __locName(typeof c === "string" ? c : c.name, lg);
  const ask = (pending, reply) => { __S._pending = pending;
    return R("ask_" + pending.intent, reply, { pending: pending.intent, missing: pending.missing }); };
  const briefNow = () => __brief(budget, lg);

  /* ---- actions (shared by direct commands + pending follow-ups) ---- */
  const doCredit = (cust, newName, amount, item, days) => {
    __snapshot(); __S._pending = null;
    if (!cust) {
      cust = { id: __nextId("c"), name: newName, phone: "—", trust: 70,
        paid_on_time: 0, paid_late: 0, lang: "en" };
      __S.customers.push(cust);
    }
    const due = __today(); due.setDate(due.getDate() + (days || 7));
    const entry = { id: __nextId("e"), customer: cust.id, item: (item || "groceries").slice(0, 60),
      amount, taken: __iso(__today()), due: __iso(due), paid: false, reminder: "pending" };
    __S.entries.push(entry);
    __log(`Ledger helper wrote ${amount} credit for ${cust.name} (${entry.item}).`,
      "log_entry", { name: cust.name, amount, item: entry.item });
    const bal = __balance(cust.id);
    return R("add_credit", fill("addedBal", { name: name(cust), amt: inr(amount),
      bal: inr(bal), due: entry.due }),
      { entry, customer: cust.name, balance: bal });
  };
  const doRepay = (cust, amount) => {
    const bal = __balance(cust.id);
    if (!bal) { __S._pending = null;
      return R("repay_none", fill("repayNone", { name: name(cust) }), { customer: cust.name, balance: 0 }); }
    if (amount > bal)
      return ask({ intent: "repay", customer: cust.name, missing: "amount" },
        fill("repayOver", { name: name(cust), bal: inr(bal), amt: inr(amount) }));
    __snapshot(); __S._pending = null;
    let left = amount;
    const open = __S.entries.filter(e => e.customer === cust.id && !e.paid)
      .sort((a, b) => a.due < b.due ? -1 : 1);
    for (const e of open) {
      if (!left) break;
      if (left >= e.amount) {
        left -= e.amount; e.paid = true;
        const late = __today() > new Date(e.due + "T00:00:00");
        cust[late ? "paid_late" : "paid_on_time"]++;
        cust.trust = Math.max(5, Math.min(98, cust.trust + (late ? -4 : 3)));
      } else { e.amount -= left; left = 0; }
    }
    __log(`${amount} received from ${cust.name}.`, "log_paid", { name: cust.name, amount });
    const after = __balance(cust.id);
    return R("repay", fill(after ? "repaid" : "repaidClear",
      { name: name(cust), amt: inr(amount), bal: inr(after) }),
      { customer: cust.name, amount, balance: after });
  };
  const doSale = amount => {
    __snapshot(); __S._pending = null;
    __S.sales.today += amount; __S.sales.orders_today++;
    if (/\bupi\b/.test(low)) __S.sales.upi += amount; else __S.sales.cash += amount;
    __log(`Sale helper added ${amount}; today ${__S.sales.today}.`, "log_sale",
      { amount, total: __S.sales.today });
    return R("add_sale", fill("saleAdded", { amt: inr(amount),
      total: inr(__S.sales.today), n: __S.sales.orders_today }),
      { amount, total: __S.sales.today, orders_today: __S.sales.orders_today });
  };
  const doOrder = (custName, item, amount) => {
    __snapshot(); __S._pending = null;
    const payment = /\bupi\b/.test(low) ? "UPI"
      : /udhaar|udhar|credit|उधार/.test(low) ? "Credit" : "Cash";
    const o = { id: __nextId("o"), customer: custName.slice(0, 40),
      item: item.slice(0, 60), amount, status: "pending", payment,
      time: "now", sales_counted: false };
    __S.orders.unshift(o);
    __log(`Order helper added order: ${o.customer} — ${o.item} ${o.amount} (${o.payment}).`,
      "log_order", { name: o.customer, item: o.item, amount: o.amount });
    const pending = __S.orders.filter(x => x.status === "pending" || x.status === "packing").length;
    return R("add_order", fill("orderAdded", { name: name(custName),
      item: __locItemText(item, lg), amt: inr(amount), pending }),
      { order: o, pending });
  };
  const doStock = (it, delta, setTo) => {
    const target = setTo !== null && setTo !== undefined ? setTo : it.stock + delta;
    if (target < 0)
      return ask({ intent: "stock", sku: it.sku, dir: -1, missing: "qty" },
        fill("stockOver", { item: __locSku(it.sku, it.name, lg), n: it.stock }));
    __snapshot(); __S._pending = null;
    it.stock = Math.min(10000, target);
    __log(`Stock helper set ${it.name} to ${it.stock}.`, "log_stock",
      { sku: it.sku, item: it.name, stock: it.stock });
    return R("stock_update", fill("stockNow",
      { item: __locSku(it.sku, it.name, lg), n: it.stock }),
      { sku: it.sku, stock: it.stock });
  };

  const balanceReply = (cust, custName) => {
    if (!cust) return R("balance", fill("balanceNone", { name: name(custName) }),
      { customer: custName, balance: 0 });
    const bal = __balance(cust.id);
    if (!bal) return R("balance", fill("balanceNone", { name: name(cust) }),
      { customer: cust.name, balance: 0 });
    return R("balance", fill("balance", { name: name(cust), bal: inr(bal),
      due: inr(briefNow().kpis.open_credit) }), { customer: cust.name, balance: bal });
  };
  const reminderReply = (cust, custName) => {
    if (!cust || !__balance(cust.id))
      return R("reminder", fill("reminderNone", {}), { draft_only: true });
    const b = briefNow(), bal = __balance(cust.id);
    const r = b.risks.find(x => x.customer_id === cust.id && x.draft) ||
      b.risks.find(x => x.customer_id === cust.id);
    const draftAmt = r ? r.amount : bal;
    return R("reminder", fill("reminderTotal", { name: name(cust),
      amt: inr(bal), draft: inr(draftAmt) }),
      r ? { risk: r, draft_only: true, balance: bal, draft_amount: draftAmt }
        : { draft_only: true, balance: bal, draft_amount: draftAmt });
  };
  const askSurname = (conflict, intent, amount, item, days) =>
    ask({ intent, missing: "surname", existing: conflict.existing.name,
      new_name: conflict.newName, amount, item, days },
      fill("askSurname", { existing: name(conflict.existing),
        newname: name(conflict.newName) }));
  const surnameAnswer = pend => {
    const existing = __S.customers.find(c => c.name === pend.existing) || null;
    const newName = pend.new_name;
    const exSur = pend.existing.split(" ").pop().toLowerCase();
    const newSur = newName.split(" ").pop().toLowerCase();
    const toks = (t.match(/[A-Za-z]+/g) || []).map(x => x.toLowerCase());
    let cust, custName;
    if (toks.includes(newSur) ||
        /\b(new|naya|nayi|alag|doosra|dusra)\b|नया|नयी|अलग|కొత్త|புதிய|নতুন|नवीन/.test(low)) {
      cust = null; custName = newName;
    } else if (toks.includes(exSur) ||
        /\b(old|purana|purani|same|wahi|existing)\b|पुराना|पुरानी|वही|పాత|பழைய|পুরনো|जुना/.test(low)) {
      cust = existing; custName = pend.existing;
    } else return ask(pend, fill("askSurname",
      { existing: name(pend.existing), newname: name(newName) }));
    const intent = pend.intent, amount = pend.amount;
    if (intent === "credit") {
      if (!amount) return ask({ intent: "credit", customer: custName,
        item: pend.item, days: pend.days, missing: "amount" },
        fill("askCreditAmount", { name: name(custName) }));
      return doCredit(cust, custName, amount, pend.item, pend.days);
    }
    if (intent === "repay") {
      if (!cust) { __S._pending = null;
        return R("repay_none", fill("repayNone", { name: name(custName) }),
          { customer: custName, balance: 0 }); }
      if (!amount) return ask({ intent: "repay", customer: custName,
        missing: "amount" }, fill("askRepayAmount", { name: name(cust) }));
      return doRepay(cust, amount);
    }
    __S._pending = null;
    if (intent === "balance") return balanceReply(cust, custName);
    if (intent === "reminder") return reminderReply(cust, custName);
    return R("unknown", fill("unknown"), {});
  };

  /* ---- stop / cancel / undo / greeting / thanks ---- */
  if (/^(stop|bas|band karo|chup|रुको|बस|बंद करो|रोकिए|थांबा|ఆపండి|நிறுத்து|থামো)[.! ]*$/.test(low)) {
    __S._pending = null;
    return R("stop", fill("stopReply"), { stop: true });
  }
  if (__isCancel(low) || __isCancel(rawT.toLowerCase())) {
    __S._pending = null;
    return R("cancelled", fill("cancelled"), {});
  }
  if (/\bundo\b|wapas lo|galat ho gaya|वापस लो|गलत हो गया|मागे घ्या|వెనక్కి|திரும்பப் பெறு|ফিরিয়ে নাও/.test(low)) {
    const stack = __S._undo || [];
    if (!stack.length) return R("undo_none", fill("undoNone"), {});
    const snap = stack.pop();
    __S = snap; __S._undo = stack; __S._pending = null;
    __log("Last voice action undone.", "log_undo", {});
    return R("undo", fill("undoDone"), { undone: true });
  }
  if (/^(hello|hi|hey|namaste|namaskar|नमस्ते|नमस्कार|నమస్కారం|வணக்கம்|নমস্কার|how are you|kaise ho|कैसे हो)[.!? ]*$/.test(low))
    return R("greeting", fill("greeting"), {});
  if (/thank|dhanyavaad|dhanyavad|shukriya|धन्यवाद|शुक्रिया|धन्यवाद|ధన్యవాదాలు|நன்றி|ধন্যবাদ/.test(low))
    return R("thanks", fill("thanks"), {});
  if (/what can you do|kya kar sakte|help|madad|क्या कर सकते|मदद|काय करू शकता|ఏమి చేయగలవు|என்ன செய்யலாம்|কী করতে পারো/.test(low))
    return R("help", fill("help"), {});

  /* ---- pending follow-up: the answer to our last question ---- */
  const pend = __S._pending;
  if (pend && pend.missing === "surname") return surnameAnswer(pend);
  if (pend && __badAmount(rawT) && ["amount", "qty"].includes(pend.missing))
    return ask(pend, fill("badAmount", {}));
  if (pend) {
    const conflictP = __surnameConflict(t);
    if (conflictP && ["name", "amount"].includes(pend.missing))
      return askSurname(conflictP, pend.intent,
        __amountOf(t) || pend.amount, pend.item, pend.days || 7);
    const words = low.split(/\s+/).filter(Boolean).length;
    const amt = __amountOf(t), found = __findCustomer(t);
    const full = /\b(full|pura|poora|all|पूरा|पूर्ण|మొత్తం|முழுவதும்|পুরোটা)\b/.test(low);
    if (pend.missing === "amount" && (amt || full) && words <= 7) {
      if (pend.intent === "credit") {
        const cust = __S.customers.find(c => c.name === pend.customer);
        return doCredit(cust || null, pend.customer, amt, pend.item, pend.days);
      }
      if (pend.intent === "repay") {
        const cust = __S.customers.find(c => c.name === pend.customer);
        if (cust) return doRepay(cust, full ? __balance(cust.id) : amt);
      }
      if (pend.intent === "sale" && amt) return doSale(amt);
      if (pend.intent === "order" && amt)
        return doOrder(pend.customer, pend.item, amt);
    }
    if (pend.missing === "name" && words <= 5) {
      const cust = found.cust, nm = cust ? cust.name : __newName(t) ||
        (/^[A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+)?$/.test(t.trim())
          ? t.trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : null);
      if (found.ambiguous)
        return ask(pend, fill("askWhich",
          { names: found.ambiguous.map(c => name(c)).join(", ") }));
      if (nm) {
        if (pend.intent === "credit" && !pend.amount)
          return ask({ intent: "credit", customer: nm, item: pend.item,
            days: pend.days, missing: "amount" },
            fill("askCreditAmount", { name: name(nm) }));
        if (pend.intent === "credit") return doCredit(cust || null, nm, pend.amount, pend.item, pend.days);
        if (pend.intent === "repay" && cust && !pend.amount)
          return ask({ intent: "repay", customer: nm, missing: "amount" },
            fill("askRepayAmount", { name: name(cust) }));
        if (pend.intent === "repay" && cust) return doRepay(cust, pend.amount);
        if (pend.intent === "repay" && !cust) {
          __S._pending = null;
          return R("repay_none", fill("repayNone", { name: nm }), { customer: nm, balance: 0 });
        }
        if (pend.intent === "order") {
          if (pend.item && pend.amount) return doOrder(nm, pend.item, pend.amount);
          if (!pend.item) return ask({ intent: "order", customer: nm,
            amount: pend.amount, missing: "item" },
            fill("askOrderItem", { name: name(nm) }));
          return ask({ intent: "order", customer: nm, item: pend.item, missing: "amount" },
            fill("askOrderAmount", { name: name(nm) }));
        }
      }
    }
    if (pend.missing === "item" && pend.intent === "order" && words <= 6) {
      const item = __itemOf(t) !== "groceries" ? __itemOf(t) : t.trim();
      if (pend.amount) return doOrder(pend.customer, item, pend.amount);
      return ask({ intent: "order", customer: pend.customer, item, missing: "amount" },
        fill("askOrderAmount", { name: name(pend.customer) }));
    }
    if (pend.missing === "qty" && pend.intent === "stock") {
      const q = __qtyOf(t);
      const it = __S.inventory.find(x => x.sku === pend.sku);
      if (q && it && words <= 5) return doStock(it, (pend.dir || 1) * q, null);
      if (!it && words <= 5) {
        const prod = __productOf(t);
        if (prod) return doStock(prod, (pend.dir || 1) * (pend.qty || 1), null);
      }
    }
    /* a fresh full command replaces the pending question below */
  }

  const amt = __amountOf(t), found = __findCustomer(t);
  const dm = t.match(__DAYS_RE), days = dm ? +dm[1] : 7;
  const question = /\?|kitna|kitni|kitne|kya hai|how much|how many|batao|dikhao|show|list|कितना|कितनी|क्या है|बताओ|दिखाओ|किती|काय आहे|ఎంత|எவ்வளவு|কত/.test(low);
  const creditWord = /udhaar|udhar|credit|उधार|उधारी|అప్పు|கடன்|ধার/.test(low);
  const futurePay = /will pay|dega|degi|denge|dunga|देगा|देगी|देंगे|दूंगा|इस्तాడు|தருவார்|দেবে|देईल/.test(low);

  const repayWord = /\bpaid\b|\bpayment\b|\bpay\b.*\b(diya|done|mila)\b|repai|repay|gave back|returned|settled|cleared|jama|paise diye|paisa diya|भुगतान|वापस दिए|पैसे दिए|पैसे मिले|जमा|पैसे दिले|చెల్లించ|கொடுத்தார்|পরিশোধ|দিলেন/.test(low);
  const conflict = __surnameConflict(t);
  if (conflict && (creditWord || repayWord || amt || question ||
      /reminder|balance|owes|baaki|baki|बाकी|संदेश/.test(low) ||
      low.split(/\s+/).filter(Boolean).length <= 3)) {
    const intentC = /reminder|yaad dila|message|bhej|संदेश|సందేశం|செய்தி|বার্তা/.test(low)
      ? "reminder" : (repayWord && !futurePay) ? "repay"
      : (question || /balance|owes|baaki|baki|बाकी/.test(low)) ? "balance" : "credit";
    return askSurname(conflict, intentC, amt, __itemOf(t), days);
  }
  if (__badAmount(rawT) && (creditWord || repayWord ||
      (amt === null && /sale|sales|bikri|order|stock|payment|बिक्री|स्टॉक|ऑर्डर/.test(low)) ||
      /^[-0-9. ]+$|^minus\s+\d+$/.test(low.trim()))) {
    if (creditWord || /took|liya|लिया/.test(low)) {
      const custNameB = found.cust ? found.cust.name : __newName(t);
      if (custNameB) return ask({ intent: "credit", customer: custNameB,
        item: __itemOf(t), days, missing: "amount" }, fill("badAmount", {}));
      return ask({ intent: "credit", amount: null, item: __itemOf(t), days,
        missing: "name" }, fill("badAmount", {}));
    }
    if (repayWord) {
      if (found.cust) return ask({ intent: "repay",
        customer: found.cust.name, missing: "amount" }, fill("badAmount", {}));
      return ask({ intent: "repay", amount: null, missing: "name" },
        fill("badAmount", {}));
    }
    if (/sale|sales|bikri|बिक्री/.test(low))
      return ask({ intent: "sale", missing: "amount" }, fill("badAmount", {}));
    const prodB = __productOf(t);
    if (prodB) return ask({ intent: "stock", sku: prodB.sku, dir: 1,
      missing: "qty" }, fill("badAmount", {}));
    if (/order|ऑर्डर/.test(low) && found.cust)
      return ask({ intent: "order", customer: found.cust.name,
        item: __itemOf(t), missing: "amount" }, fill("badAmount", {}));
    return R("bad_amount", fill("badAmount", {}), {});
  }

  /* ---- repayment (not "will pay", not "udhaar diya") ---- */
  if (repayWord && !futurePay && !(creditWord && /diya|dedo|de do|दिया|दे दो/.test(low) && !/\bpaid\b|payment/.test(low))) {
    const full = /\b(full|pura|poora|all|पूरा|पूर्ण|మొత్తం|முழுவதும்|পুরোটা)\b/.test(low);
    if (found.ambiguous)
      return ask({ intent: "repay", amount: amt, missing: "name" },
        fill("askWhich", { names: found.ambiguous.map(c => name(c)).join(", ") }));
    if (!found.cust) {
      if (amt) return ask({ intent: "repay", amount: amt, missing: "name" },
        fill("askRepayName", { amt: inr(amt) }));
      if (!question || low.split(/\s+/).filter(Boolean).length <= 3)
        return ask({ intent: "repay", amount: null, missing: "name" },
          fill("askRepayNameOnly", {}));
      return R("unknown", fill("unknown"), {});
    }
    if (!amt && !full)
      return ask({ intent: "repay", customer: found.cust.name, missing: "amount" },
        fill("askRepayAmount", { name: name(found.cust) }));
    return doRepay(found.cust, full ? __balance(found.cust.id) : amt);
  }

  /* ---- order status by voice ---- */
  const statusWord = /delivered|deliver|pahuncha|पहुँच|पोहोच|packing|pack karo|bandh|बाँध|बांध|cancel/.test(low);
  if (statusWord && (/order|ऑर्डर|ఆర్డర్|ஆர்டர்|অর্ডার/.test(low) || found.cust)) {
    const status = /delivered|deliver|pahuncha|पहुँच|पोहोच/.test(low) ? "delivered"
      : /cancel/.test(low) ? "cancelled" : "packing";
    const o = __S.orders.find(x => (x.status === "pending" || x.status === "packing") &&
      (!found.cust || x.customer === found.cust.name) &&
      (__FORWARD[x.status] || []).includes(status));
    if (!o) return R("order_none",
      fill("orderNone", { name: found.cust ? name(found.cust) : "" }), {});
    __snapshot(); __S._pending = null;
    o.status = status;
    if (status === "delivered" && !o.sales_counted) {
      o.sales_counted = true;
      __S.sales.today += o.amount; __S.sales.orders_today++;
      if (o.payment === "UPI") __S.sales.upi += o.amount;
      else if (o.payment === "Cash") __S.sales.cash += o.amount;
    }
    __log(`Order ${o.id} (${o.customer}) status to ${status}.`, "log_order_status",
      { name: o.customer, status });
    const key = status === "delivered" ? "orderDelivered"
      : status === "packing" ? "orderPacking" : "orderCancelled";
    return R("order_status", fill(key, { name: name(o.customer),
      total: inr(__S.sales.today) }), { order: o });
  }

  /* ---- mark low stock for ordering (draft, approval first) ---- */
  if (/(order|manga|mangwa|mark|reorder|मंगा|मागव|తెప్పించ|வாங்க|আনাও)/.test(low) &&
      /(low|kam|stock|स्टॉक|साठा|कम|कमी|తక్కువ|குறைந்த|কম)/.test(low) &&
      !__productOf(t)) {
    const lowItems = __stockReport(__FEST).filter(s => s.status.startsWith("reorder"));
    if (!lowItems.length) return R("reorder_none", fill("reorderNone"), {});
    __snapshot(); __S._pending = null;
    __S.reorder_marks = lowItems.map(s => s.sku);
    __log(`Marked ${lowItems.length} low item(s) for ordering (approval first).`,
      "log_reorder", { n: lowItems.length });
    const nowI = lowItems.filter(x => x.status === "reorder-now");
    const soonI = lowItems.filter(x => x.status !== "reorder-now");
    const fmtI = xs => xs.map(x => __locSku(x.sku, x.name, lg) + " " + x.stock).join(", ");
    return R("reorder_marked", fill("reorderMarkedTruth",
      { now: nowI.length, nowItems: fmtI(nowI), soon: soonI.length,
        soonItems: fmtI(soonI), total: lowItems.length }),
      { marked: __S.reorder_marks, now: nowI.length, soon: soonI.length,
        total: lowItems.length });
  }

  /* ---- stock add / reduce / set / query ---- */
  const prod = __productOf(t);
  const stockVerbAdd = /\badd\b|jodo|jod do|plus|aaya|aayi|arrived|badhao|badha do|barhao|stock me|स्टॉक में|जोड़ो|जोडा|కలపండి|சேர்|যোগ/.test(low);
  const stockVerbCut = /reduce|remove|minus|kam karo|kam kar|घटाओ|कमी करा|कमी कर|తగ్గించ|குறை|কমাও/.test(low);
  const stockSet = /\bset\b|stock (hai|is|to)|स्टॉक .* है|साठा .* आहे/.test(low);
  if (prod && (stockVerbAdd || stockVerbCut || stockSet) && !creditWord) {
    const q = __qtyOf(t);
    if (!q) return ask({ intent: "stock", sku: prod.sku,
      dir: stockVerbCut ? -1 : 1, missing: "qty" },
      fill("askStockQty", { item: __locSku(prod.sku, prod.name, lg) }));
    if (stockSet && !stockVerbAdd && !stockVerbCut) return doStock(prod, 0, q);
    return doStock(prod, stockVerbCut ? -q : q, null);
  }
  if (!prod && (stockVerbAdd || stockVerbCut) && /stock|स्टॉक|साठा|మజుత|மஜுத|মজুত/.test(low))
    return ask({ intent: "stock", dir: stockVerbCut ? -1 : 1,
      qty: __qtyOf(t), missing: "qty" }, fill("askStockItem"));
  if (prod && question && /stock|kitna|how much|left|bacha|स्टॉक|कितना|बचा|साठा|किती|ఎంత|எவ்வளவு|কত/.test(low) &&
      !creditWord)
    return R("stock_query", fill("stockIs",
      { item: __locSku(prod.sku, prod.name, lg), n: prod.stock }),
      { sku: prod.sku, stock: prod.stock });

  /* ---- add sale ---- */
  const saleWord = /\bsale\b|\bsales\b|bikri|becha|bech diya|sold|बिक्री|विक्री|అమ్మకాలు|விற்பனை|বিক্রি/.test(low);
  const saleAdd = /\badd\b|jodo|jod do|record|note|karo|likho|जोड़ो|जोडा|कलపండి|சேர்|যোগ|sold|becha|bech diya/.test(low);
  const bareSale = saleWord && !question && low.split(/\s+/).filter(Boolean).length <= 3 && !/today|aaj|summary|haal|आज|ఈరోజు|இன்றைய|আজকের|आजची/.test(low);
  if (saleWord && (saleAdd || bareSale) && !creditWord) {
    if (!amt) return ask({ intent: "sale", missing: "amount" }, fill("askSaleAmount"));
    return doSale(amt);
  }
  if (/\bsold\b/.test(low) && amt && !found.cust && !creditWord) return doSale(amt);

  /* ---- add order / orders query ---- */
  const orderWord = /\borders?\b|ऑर्डर|ఆర్డర్|ஆர்டர்|অর্ডার/.test(low);
  if (orderWord && question && !/\badd\b|new|naya|नया|जोड़ो/.test(low)) {
    const waiting = __S.orders.filter(o => o.status === "pending" || o.status === "packing");
    if (!waiting.length)
      return R("orders_query", fill("ordersNone", { total: inr(__S.sales.today) }),
        { pending: 0 });
    return R("orders_query", fill("ordersQuery", { pending: waiting.length,
      list: waiting.map(o => name(o.customer) + " " + inr(o.amount)).join(", ") }),
      { pending: waiting.length, orders: waiting });
  }
  if (orderWord && (/\badd\b|new|naya|नया|जोड़ो|for|ka order|ki order/.test(low) || amt)) {
    const custName = found.cust ? found.cust.name : __newName(t);
    const item = __itemOf(t);
    if (!custName) return ask({ intent: "order",
      item: item !== "groceries" ? item : null, amount: amt, missing: "name" },
      fill("askOrderName"));
    if (item === "groceries" && !/groceries|kirana|किराना/.test(low))
      return ask({ intent: "order", customer: custName, amount: amt, missing: "item" },
        fill("askOrderItem", { name: name(custName) }));
    if (!amt) return ask({ intent: "order", customer: custName, item, missing: "amount" },
      fill("askOrderAmount", { name: name(custName) }));
    return doOrder(custName, item, amt);
  }
  if (orderWord && question) { /* fallthrough to orders query below */ }

  /* ---- credit: add vs balance vs book ---- */
  const creditAdd = creditWord && (/\b(?:add|write|record|note|likho|likh|taken|took|liya|liye|li|diya|dedo|karo)\b|de do|likh do|लिखो|लिख दो|लिया|दिया|दे दो|लिहा|घेतले|दिले|తీసుకున్నాడు|ఇచ్చాను|எடுத்தார்|கொடுத்தேன்|নিয়েছে|দিলাম/.test(low));
  const tookEntry = /took|bought|liya|liye|लिया|ली|घेतले|తీసుకున్నాడు|எடுத்தார்|নিয়েছে/.test(low) && amt;
  if (creditAdd || tookEntry) {
    const custName = found.cust ? found.cust.name : __newName(t);
    if (found.ambiguous)
      return ask({ intent: "credit", amount: amt, item: __itemOf(t), days, missing: "name" },
        fill("askWhich", { names: found.ambiguous.map(c => name(c)).join(", ") }));
    if (!custName && !amt)
      return ask({ intent: "credit", amount: null, item: __itemOf(t), days, missing: "name" },
        fill("askCreditNameOnly", {}));
    if (!custName && amt)
      return ask({ intent: "credit", amount: amt, item: __itemOf(t), days, missing: "name" },
        fill("askCreditName", { amt: inr(amt) }));
    if (custName && !amt)
      return ask({ intent: "credit", customer: custName, item: __itemOf(t), days, missing: "amount" },
        fill("askCreditAmount", { name: name(custName) }));
    if (custName && amt)
      return doCredit(found.cust || null, custName, amt, __itemOf(t), days);
    return ask({ intent: "credit", amount: null, item: __itemOf(t), days,
      missing: "name" }, fill("askCreditNameOnly", {}));
  }
  if (found.cust && (creditWord || /balance|owes|baaki|baki/.test(low)) &&
      (question || /balance|owes|baaki|baki/.test(low)))
    return balanceReply(found.cust, found.cust.name);

  /* ---- queries (existing intents, factual replies) ---- */
  const b = briefNow();
  if ((/udhaar|udhar|khata|baaki|baki|lena|credit|due|उधार|खाता|बाकी|అప్పు|బాకీ|கடன்|பாக்கி|ধার|বাকি|उधारी/.test(low) ||
      /who owes|kis ka|kiska|kis-ka/.test(low)) && !amt) {
    if (!b.risks.length) return R("credit_list", fill("creditNone"), { risks: [] });
    return R("credit_list", fill("credit", { due: "₹" + b.kpis.open_credit,
      over: "₹" + b.kpis.overdue,
      top: (b.credit_customers || []).map(g =>
        __locName(g.customer, lg) + " ₹" + g.total).join(", ") }),
      { risks: b.risks, credit_customers: b.credit_customers });
  }
  if (/kam stock|low stock|stock|khatam|reorder|mangana|स्टॉक|साठा|స్టాక్|இருப்பு|মজুত/.test(low) && !/customer|grahak/.test(low)) {
    const lowItems = b.stock.filter(s => s.status.startsWith("reorder"));
    if (!lowItems.length) return R("low_stock", fill("lowNone"), { low: [], reorder: b.reorder });
    const nowI = lowItems.filter(x => x.status === "reorder-now");
    const soonI = lowItems.filter(x => x.status !== "reorder-now");
    const fmtI = xs => xs.map(x => __locSku(x.sku, x.name, lg) + " " + x.stock).join(", ");
    return R("low_stock", fill("low", { budget: "₹" + budget,
      spent: "₹" + b.reorder.spent, now: nowI.length, nowItems: fmtI(nowI),
      soon: soonI.length, soonItems: fmtI(soonI), total: lowItems.length }),
      { low: lowItems, low_now: nowI, low_soon: soonI, now: nowI.length,
        soon: soonI.length, total: lowItems.length, reorder: b.reorder });
  }
  if (orderWord) {
    const waiting = __S.orders.filter(o => o.status === "pending" || o.status === "packing");
    if (!waiting.length)
      return R("orders_query", fill("ordersNone", { total: inr(__S.sales.today) }), { pending: 0 });
    return R("orders_query", fill("ordersQuery", { pending: waiting.length,
      list: waiting.map(o => name(o.customer) + " " + inr(o.amount)).join(", ") }),
      { pending: waiting.length, orders: waiting });
  }
  if (/bikri|sales|haal|summary|brief|बिक्री|विक्री|అమ్మకాలు|விற்பனை|বিক্রি/.test(low)) {
    const key = b.sales.change_pct < 0 ? "salesDown" : "sales";
    return R("sales", fill(key, { today: inr(b.sales.today),
      pct: Math.abs(b.sales.change_pct), n: b.sales.orders_today, due: inr(b.kpis.open_credit) }),
      { sales: b.sales, kpis: b.kpis });
  }
  if (/festival|diwali|tyohar|tip|दिवाली|దీపావళి|தீபாவளி|দীপাবলি|दिवाळी/.test(low))
    return R("festival_tip", fill("festival", {}), b.festival_tip);
  if (/reminder|yaad dila|message|bhej/.test(low)) {
    if (found.cust) return reminderReply(found.cust, found.cust.name);
    const r = b.risks.find(x => x.draft);
    if (!r) return R("reminder", fill("reminderNone", {}), { draft_only: true });
    const custR = __S.customers.find(c => c.id === r.customer_id) || null;
    return reminderReply(custR, r.customer);
  }
  if (amt && /liya|li|liye|took|bought|ka|ki|for|tomorrow|kal|₹|लिया|ली|कल|తీసుకున్నాడు|రేపు|எடுத்தார்|நாளை|নিয়েছে|কাল|घेतले|उद्या/.test(low)) {
    const custName = found.cust ? found.cust.name : __newName(t);
    if (custName) return doCredit(found.cust || null, custName, amt, __itemOf(t), days);
  }
  return R("unknown", fill("unknown"), {});
}
const __BILL_ALIAS = { "आटा": "flour10", "चावल": "rice25", "तेल": "oil1", "चीनी": "sugar", "दूध": "milk", "ब्रेड": "bread", "बिस्कुट": "biscuit", "नमकीन": "snack",
  "పిండి": "flour10", "బియ్యం": "rice25", "నూనె": "oil1", "చక్కెర": "sugar", "పాలు": "milk", "బ్రెడ్": "bread", "బిస్కెట్": "biscuit", "నమ్కీన్": "snack",
  "மாவு": "flour10", "அரிசி": "rice25", "எண்ணெய்": "oil1", "சர்க்கரை": "sugar", "பால்": "milk", "ரொட்டி": "bread", "பிஸ்கட்": "biscuit", "நம்கீன்": "snack",
  "আটা": "flour10", "চাল": "rice25", "তেল": "oil1", "চিনি": "sugar", "দুধ": "milk", "পাউরুটি": "bread", "বিস্কুট": "biscuit", "নমকিন": "snack",
  "पीठ": "flour10", "तांदूळ": "rice25", "साखर": "sugar", "बिस्कीट": "biscuit",
  flour: "flour10", atta: "flour10", rice: "rice25", chawal: "rice25", oil: "oil1", tel: "oil1",
  sugar: "sugar", chini: "sugar", cheeni: "sugar", milk: "milk", doodh: "milk", bread: "bread",
  biscuit: "biscuit", namkeen: "snack", savoury: "snack" };
function __bill(text, requestId) {
  if (text === null || text === undefined) text = "";
  if (typeof text !== "string") throw new Error("bad_request");
  if (requestId !== null && requestId !== undefined && typeof requestId !== "string")
    throw new Error("bad_request");
  __S.bill_requests = __S.bill_requests || {};
  if (requestId && __S.bill_requests[requestId])
    return { ...JSON.parse(JSON.stringify(__S.bill_requests[requestId])), duplicate: true };
  const items = [], skipped = [];
  for (const raw of __norm(text).split("\n")) {
    const line = raw.trim().replace(/^[-*•]\s*/, ""); if (!line) continue;
    if (/total|bill|date|gst/i.test(line) && !/[x×*]/i.test(line)) { skipped.push(line); continue; }
    if (/-\s*\d|\d\.\d|\.\d/.test(line)) throw new Error("bill_line_invalid");
    let m = line.match(/^(.+?)[\s:,-]+(\d{1,4})\s*(?:x|×|\*)\s*(?:₹|rs\.?)?\s*(\d{1,6})$/i);
    if (m) {
      const qty = +m[2], rate = +m[3], name = m[1].trim().replace(/^[ ,:-]+|[ ,:-]+$/g, "");
      if (!(qty >= 1 && qty <= 1000 && rate >= 1 && rate <= 100000) || !/\p{L}/u.test(name))
        throw new Error("bill_line_invalid");
      items.push({ name: /^[\x00-\x7F]*$/.test(name) ? name.replace(/\b\w/g, c => c.toUpperCase()) : name, qty, rate });
      continue;
    }
    if (/[x×*]/i.test(line)) throw new Error("bill_line_invalid");
    m = line.match(/^(.+?)[\s:,-]+(?:₹|rs\.?)?\s*(\d{1,6})$/i);
    if (m) {
      const rate = +m[2], name = m[1].trim().replace(/^[ ,:-]+|[ ,:-]+$/g, "");
      if (!(rate >= 1 && rate <= 100000) || !/\p{L}/u.test(name)) throw new Error("bill_line_invalid");
      items.push({ name: /^[\x00-\x7F]*$/.test(name) ? name.replace(/\b\w/g, c => c.toUpperCase()) : name, qty: 1, rate });
      continue;
    }
    throw new Error("bill_line_invalid");
  }
  if (!items.length) throw new Error("bill_empty");
  const added = items.map(i => {
    const sku = __BILL_ALIAS[i.name] || __BILL_ALIAS[i.name.split(/\s+/)[0]] ||
                __BILL_ALIAS[i.name.toLowerCase().split(/\s+/)[0]];
    let it = __S.inventory.find(x => x.sku === sku) ||
             __S.inventory.find(x => x.name.toLowerCase().includes(i.name.toLowerCase().split(/\s+/)[0]));
    if (it) {
      if (it.stock + i.qty > 10000) throw new Error("stock_range");
      it.stock += i.qty; return { name: it.name, sku: it.sku, qty: i.qty, stock_now: it.stock };
    }
    let newSku = i.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12);
    if (!newSku || __S.inventory.some(x => x.sku === newSku)) newSku = __nextId("item");
    __S.inventory.push({ sku: newSku, name: i.name, stock: i.qty, daily_sale: 1, cost: i.rate,
      price: Math.round(i.rate * 1.15), expiry_days: 90 });
    return { name: i.name, sku: newSku, qty: i.qty, stock_now: i.qty };
  });
  const total = items.reduce((a, i) => a + i.qty * i.rate, 0);
  __log(`Bill helper added ${added.length} item line(s), total ${total} (shopkeeper-confirmed, no OCR claimed).`,
        "log_bill", { count: added.length, amount: total });
  const result = { items, skipped, added, total, duplicate: false,
    note: "Parsed from shopkeeper-confirmed lines; photo OCR is not claimed." };
  if (requestId) __S.bill_requests[requestId] = JSON.parse(JSON.stringify(result));
  return result;
}
const __FORWARD = { pending: ["packing", "delivered", "cancelled"],
                    packing: ["delivered", "cancelled"], delivered: [], cancelled: [] };

function __manual(d) {
  const kind = d.kind;
  if (!["credit","sale","stock","order"].includes(kind)) throw new Error("bad_request");
  const clean = (v, n) => typeof v === "string" ? v.trim().slice(0, n || 60) : "";
  const name = clean(d.name, 40), item = clean(d.item), customer = clean(d.customer, 40);
  const whole = (v, code, lo, hi) => {
    if (typeof v === "boolean" || v === null || v === undefined) throw new Error(code);
    if (typeof v === "string" && !/^\d+$/.test(v.trim())) throw new Error(code);
    const n = Number(v);
    if (!Number.isInteger(n) || n < (lo || 1) || n > (hi || 100000)) throw new Error(code);
    return n;
  };
  if (kind === "credit") {
    if (!name) throw new Error("entry_customer_missing");
    const amount = whole(d.amount, "entry_amount_range");
    __snapshot();
    let cust = __S.customers.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!cust && name.split(/\s+/).length === 1) {
      const firsts = __S.customers.filter(c =>
        c.name.split(" ")[0].toLowerCase() === name.toLowerCase());
      if (firsts.length) cust = firsts[0];
    }
    if (!cust) {
      cust = { id: __nextId("c"),
        name: /^[\x00-\x7F]*$/.test(name)
          ? name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : name,
        phone: "—", trust: 70, paid_on_time: 0, paid_late: 0, lang: "en" };
      __S.customers.push(cust);
    }
    const due = __today(); due.setDate(due.getDate() + 7);
    const entry = { id: __nextId("e"), customer: cust.id,
      item: item || "groceries", amount, taken: __iso(__today()),
      due: __iso(due), paid: false, reminder: "pending" };
    __S.entries.push(entry);
    __log(`Ledger helper wrote ${amount} credit for ${cust.name} (${entry.item}).`,
      "log_entry", { name: cust.name, amount, item: entry.item });
    return { kind, entry, customer: cust.name, balance: __balance(cust.id) };
  }
  if (kind === "sale") {
    const amount = whole(d.amount, "order_amount_invalid");
    __snapshot();
    __S.sales.today += amount; __S.sales.orders_today++; __S.sales.cash += amount;
    __log(`Sale helper added ${amount}; today ${__S.sales.today}.`, "log_sale",
      { amount, total: __S.sales.today, item, customer });
    return { kind, amount, item, customer, total: __S.sales.today,
      orders_today: __S.sales.orders_today };
  }
  if (kind === "stock") {
    const qty = whole(d.qty, "stock_range", 1, 10000);
    const price = (d.price === null || d.price === undefined || d.price === "")
      ? null : whole(d.price, "stock_range");
    let it = d.sku ? __S.inventory.find(x => x.sku === d.sku) : null;
    if (!it && name) {
      const alias = __BILL_ALIAS[name] || __BILL_ALIAS[name.toLowerCase().split(/\s+/)[0]];
      it = __S.inventory.find(x => x.sku === alias) ||
        __S.inventory.find(x => x.name.toLowerCase() === name.toLowerCase()) || null;
    }
    if (!it) {
      if (!name) throw new Error("stock_unknown");
      if (!price) throw new Error("stock_range");
      __snapshot();
      let sku = name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12);
      if (!sku || __S.inventory.some(x => x.sku === sku)) sku = __nextId("item");
      it = { sku, name: /^[\x00-\x7F]*$/.test(name)
          ? name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : name,
        stock: qty, daily_sale: 1, cost: Math.max(1, Math.round(price * 0.85)),
        price, expiry_days: 90 };
      __S.inventory.push(it);
    } else {
      if (it.stock + qty > 10000) throw new Error("stock_range");
      __snapshot();
      it.stock += qty;
      if (price) it.price = price;
    }
    __log(`Stock helper set ${it.name} to ${it.stock}.`, "log_stock",
      { sku: it.sku, item: it.name, stock: it.stock });
    return { kind, sku: it.sku, name: it.name, stock: it.stock, price: it.price };
  }
  __snapshot();
  const amount = whole(d.amount, "order_amount_invalid");
  const custName = customer || name;
  if (!custName) throw new Error("order_customer_missing");
  if (!item) throw new Error("order_item_missing");
  const o = { id: __nextId("o"), customer: custName.slice(0, 40),
    item: item.slice(0, 60), amount, status: "pending", payment: "Cash",
    time: "now", sales_counted: false };
  __S.orders.unshift(o);
  __log(`Order helper added order: ${o.customer} — ${o.item} ${o.amount} (Cash).`,
    "log_order", { name: o.customer, item: o.item, amount: o.amount });
  return { kind, order: o };
}
window.__LOCAL_API__ = async (path, body) => {
  if (typeof path !== "string") throw new Error("bad_request");
  if (path.startsWith("/api/brief")) {
    const q = {};
    (path.split("?")[1] || "").split("&").forEach(p => {
      const [k, v] = p.split("="); if (k) q[k] = decodeURIComponent(v || "");
    });
    if (q.budget !== undefined && !/^-?\d+$/.test(q.budget.trim()))
      throw new Error("budget_invalid");
    if (q.lang !== undefined && !Object.prototype.hasOwnProperty.call(LI, q.lang))
      throw new Error("lang_invalid");
    return __brief(q.budget === undefined ? 6000 : +q.budget, q.lang || "en");
  }
  if (body !== undefined && body !== null &&
      (typeof body !== "object" || Array.isArray(body)))
    throw new Error("bad_request");
  const d = body || {};
  if (path === "/api/command") return __command(d.text, d.lang || "en", d.budget === undefined ? 6000 : d.budget);
  if (path === "/api/entry") return __parseEntry(d.text);
  if (path === "/api/action") {
    if (d.kind === "mark_paid") {
      const e = __S.entries.find(x => x.id === d.ref);
      if (!e) throw new Error("entry_unknown");
      if (e.paid) throw new Error("entry_already_paid");
      e.paid = true; const c = __S.customers.find(x => x.id === e.customer);
      const late = __today() > new Date(e.due + "T00:00:00");
      c[late ? "paid_late" : "paid_on_time"]++;
      const before = c.trust;
      c.trust = Math.max(5, Math.min(98, c.trust + (late ? -4 : 3)));
      const msg = `${e.amount} received from ${c.name}; trust now ${c.trust} (${late ? "late" : "on time"}).`;
      __S.actions.push({ kind: d.kind, ref: d.ref, date: __iso(__today()), note: msg });
      __log(msg, "log_paid", { name: c.name, amount: e.amount, late });
      return { kind: d.kind, ref: d.ref, message: msg, late, trust: c.trust,
               trust_delta: c.trust - before, amount: e.amount, customer: c.name };
    }
    if (d.kind === "approve_reminder" || d.kind === "reject_reminder") {
      const e = __S.entries.find(x => x.id === d.ref);
      if (!e) throw new Error("reminder_unknown");
      if ((e.reminder || "pending") !== "pending") throw new Error("reminder_decided");
      if (e.paid || __risk(e).band === "healthy") throw new Error("reminder_not_needed");
      e.reminder = d.kind === "approve_reminder" ? "approved" : "rejected";
      const msg = d.kind === "approve_reminder"
        ? `Reminder for entry ${d.ref} approved by shopkeeper — ready to send (demo: not actually sent).`
        : `Reminder for entry ${d.ref} rejected by shopkeeper. Will not ask again for this entry.`;
      __S.actions.push({ kind: d.kind, ref: d.ref, date: __iso(__today()), note: msg });
      __log(msg, d.kind === "approve_reminder" ? "log_approve" : "log_reject", { ref: d.ref });
      return { kind: d.kind, ref: d.ref, message: msg, reminder_state: e.reminder };
    }
    throw new Error("action_unknown");
  }
  if (path === "/api/order") {
    if (d.status) {
      const o = __S.orders.find(x => x.id === d.id); if (!o) throw new Error("order_unknown");
      if (!(__FORWARD[o.status] || []).includes(d.status)) throw new Error("order_transition_invalid");
      const was = o.status; o.status = d.status;
      if (d.status === "delivered" && !o.sales_counted) {
        o.sales_counted = true;
        __S.sales.today += o.amount; __S.sales.orders_today++;
        if (o.payment === "UPI") __S.sales.upi += o.amount;
        else if (o.payment === "Cash") __S.sales.cash += o.amount;
      }
      __log(`Order ${o.id} (${o.customer}) status ${was} to ${d.status}.`,
            "log_order_status", { name: o.customer, status: d.status });
      return o;
    }
    const customer = typeof d.customer === "string" ? d.customer.trim() : "",
          item = typeof d.item === "string" ? d.item.trim() : "";
    if (!customer) throw new Error("order_customer_missing");
    if (!item) throw new Error("order_item_missing");
    if (typeof d.amount === "boolean" || !Number.isInteger(+d.amount) ||
        String(d.amount).trim() === "" || +d.amount <= 0 || +d.amount > 100000)
      throw new Error("order_amount_invalid");
    if (!["Cash", "UPI", "Credit"].includes(d.payment)) throw new Error("order_payment_invalid");
    const o = { id: __nextId("o"), customer: customer.slice(0, 40), item: item.slice(0, 60),
      amount: +d.amount, status: "pending", payment: d.payment, time: "now", sales_counted: false };
    __S.orders.unshift(o);
    __log(`Order helper added order: ${o.customer} — ${o.item} ${o.amount} (${o.payment}).`,
          "log_order", { name: o.customer, item: o.item, amount: o.amount });
    return o;
  }
  if (path === "/api/manual") return __manual(d);
  if (path === "/api/bill") return __bill(d.text, d.request_id);
  if (path === "/api/stock") {
    const it = __S.inventory.find(x => x.sku === d.sku); if (!it) throw new Error("stock_unknown");
    if (typeof d.delta === "boolean" || d.delta === null || d.delta === undefined ||
        (typeof d.delta === "string" && !/^-?\d+$/.test(d.delta.trim())) ||
        (typeof d.delta !== "number" && typeof d.delta !== "string"))
      throw new Error("stock_range");
    const delta = +d.delta;
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000 ||
        it.stock + delta < 0 || it.stock + delta > 10000) throw new Error("stock_range");
    it.stock += delta;
    __log(`Stock helper adjusted ${it.name} by ${delta >= 0 ? "+" : ""}${delta}; now ${it.stock}.`,
          "log_stock", { sku: d.sku, item: it.name, stock: it.stock });
    return it;
  }
  if (path === "/api/scenario") {
    const notes = { festival: "Festival rush: demand x1.8 — stock cover falls, reorder plan changes.",
      overdue_spike: "Time passes +7 days: more credit turns overdue, risk bands rise.",
      supplier_delay: "Supplier delay: oil and flour stock halved — cashflow must prioritise." };
    if (!Object.prototype.hasOwnProperty.call(notes, d.name)) throw new Error("scenario_unknown");
    if (d.name === "festival") __FEST = !__FEST;
    else if (d.name === "overdue_spike") __S.day_offset += 7;
    else __S.inventory.forEach(it => { if (it.sku === "oil1" || it.sku === "flour10") it.stock = Math.floor(it.stock / 2); });
    return { code: "scenario_" + d.name, message: notes[d.name], festival: __FEST };
  }
  if (path === "/api/reset") { __S = JSON.parse(JSON.stringify(__SEED)); __FEST = false;
    return { code: "reset_done", message: "Demo reset to synthetic seed data." }; }
  throw new Error("not_found");
};

/* Save after every state-changing call so a reload keeps the shop. */
const __rawLocalApi = window.__LOCAL_API__;
window.__LOCAL_API__ = async (path, body) => {
  const r = await __rawLocalApi(path, body);
  if (path === "/api/reset") __clearPersist(); else __persist();
  return r;
};
