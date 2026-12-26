"""KiranaMitra core: deterministic multi-agent engine for kirana credit + stock.

No external APIs, no API key. Agents are transparent rule/NLP systems so every
decision is auditable — the shopkeeper (human) approves every outward action.
All bundled data is synthetic and labelled as such.

API payloads are language-neutral: every human-readable field is plain
English and carries a machine ``code`` (plus params) so the UI can render it
in the shopkeeper's chosen language. Errors are raised as stable codes
(e.g. ``entry_item_missing``); see ERROR_MESSAGES for the English text.
"""
import copy, re
from datetime import date, timedelta

TODAY = date(2026, 12, 26)  # demo "today" = hackathon Day 1

ERROR_MESSAGES = {
 "entry_empty": "Type or say a credit entry first.",
 "entry_amount_missing": "No amount found. Add the amount, e.g. 450.",
 "entry_amount_range": "Amount must be a whole number between 1 and 100000.",
 "entry_customer_missing": "Customer name is missing. Start with the customer name.",
 "entry_item_missing": "Item is missing. Add what the customer took.",
 "entry_days_range": "Days must be between 0 and 365.",
 "reminder_unknown": "That credit entry was not found.",
 "reminder_decided": "This reminder was already decided. It will not be asked again.",
 "reminder_not_needed": "No reminder is needed for this entry.",
 "entry_unknown": "That credit entry was not found.",
 "entry_already_paid": "This entry is already paid.",
 "action_unknown": "Unknown action.",
 "order_customer_missing": "Add the customer name for the order.",
 "order_item_missing": "Add the item for the order.",
 "order_amount_invalid": "Order amount must be a whole number between 1 and 100000.",
 "order_payment_invalid": "Payment must be Cash, UPI or Credit.",
 "order_unknown": "That order was not found.",
 "order_transition_invalid": "That order step is not allowed. Orders only move forward.",
 "bill_empty": "No bill lines found. Add one line per item.",
 "bill_line_invalid": "A bill line is not valid. Use whole numbers, e.g. Flour 2 x 450.",
 "stock_unknown": "That stock item was not found.",
 "stock_range": "Stock must stay between 0 and 10000.",
 "command_empty": "Say or type something first.",
 "scenario_unknown": "Unknown scenario.",
 "budget_invalid": "Budget must be a whole number.",
 "lang_invalid": "Unknown language.",
 "bad_request": "Bad request.",
 "not_found": "Not found.",
 "method_not_allowed": "Method not allowed.",
}

SEED = {
 "shop": "Sharma General Store", "owner": "Sharma", "synthetic": True, "day_offset": 0,
 "seq": 100, "bill_requests": {},
 "customers": [
  {"id":"c1","name":"Ramesh Gupta","phone":"98XXXXXX01","trust":82,"paid_on_time":14,"paid_late":2,"lang":"hi"},
  {"id":"c2","name":"Sunita Devi","phone":"98XXXXXX02","trust":91,"paid_on_time":22,"paid_late":0,"lang":"hi"},
  {"id":"c3","name":"Imran Sheikh","phone":"98XXXXXX03","trust":64,"paid_on_time":6,"paid_late":5,"lang":"hi"},
  {"id":"c4","name":"Priya Nair","phone":"98XXXXXX04","trust":88,"paid_on_time":11,"paid_late":1,"lang":"en"},
  {"id":"c5","name":"Mohan Yadav","phone":"98XXXXXX05","trust":47,"paid_on_time":3,"paid_late":7,"lang":"hi"},
  {"id":"c6","name":"Kavita Singh","phone":"98XXXXXX06","trust":76,"paid_on_time":9,"paid_late":2,"lang":"hi"}],
 "entries": [  # credit ledger: amount owed, due date, reminder decision state
  {"id":"e1","customer":"c1","item":"flour 10kg + lentils","amount":850,"taken":"2026-12-18","due":"2026-12-23","paid":False,"reminder":"pending"},
  {"id":"e2","customer":"c2","item":"milk + vegetables weekly","amount":620,"taken":"2026-12-22","due":"2026-12-29","paid":False,"reminder":"pending"},
  {"id":"e3","customer":"c3","item":"oil 5L + sugar","amount":1450,"taken":"2026-12-10","due":"2026-12-17","paid":False,"reminder":"pending"},
  {"id":"e4","customer":"c4","item":"groceries monthly","amount":2300,"taken":"2026-12-20","due":"2026-12-27","paid":False,"reminder":"pending"},
  {"id":"e5","customer":"c5","item":"rice 25kg","amount":1750,"taken":"2026-12-02","due":"2026-12-09","paid":False,"reminder":"pending"},
  {"id":"e6","customer":"c5","item":"spices + oil","amount":480,"taken":"2026-12-15","due":"2026-12-20","paid":False,"reminder":"pending"},
  {"id":"e7","customer":"c6","item":"flour + salt","amount":540,"taken":"2026-12-24","due":"2026-12-31","paid":False,"reminder":"pending"},
  {"id":"e8","customer":"c1","item":"sugar 5kg","amount":225,"taken":"2026-12-25","due":"2026-12-28","paid":False,"reminder":"pending"}],
 "inventory": [
  {"sku":"flour10","name":"Flour","stock":4,"daily_sale":2.2,"cost":380,"price":450,"expiry_days":60},
  {"sku":"rice25","name":"Rice 25kg","stock":3,"daily_sale":0.9,"cost":1400,"price":1750,"expiry_days":90},
  {"sku":"oil1","name":"Oil (1L)","stock":3,"daily_sale":0.8,"cost":95,"price":120,"expiry_days":120},
  {"sku":"sugar","name":"Sugar","stock":6,"daily_sale":1.1,"cost":190,"price":225,"expiry_days":180},
  {"sku":"milk","name":"Milk 500ml","stock":40,"daily_sale":26,"cost":26,"price":30,"expiry_days":2},
  {"sku":"bread","name":"Bread","stock":22,"daily_sale":9,"cost":22,"price":28,"expiry_days":3},
  {"sku":"biscuit","name":"Biscuit pack (slow)","stock":140,"daily_sale":3,"cost":18,"price":20,"expiry_days":25},
  {"sku":"snack","name":"Savoury snack (slow)","stock":95,"daily_sale":2,"cost":42,"price":50,"expiry_days":18}],
 "sales": {"today":4850,"yesterday":4330,"orders_today":68,"cash":2900,"upi":1950},
 "orders": [
  {"id":"o1","customer":"Ramesh Gupta","item":"Flour 10kg","amount":450,"status":"delivered","payment":"UPI","time":"09:12","sales_counted":True},
  {"id":"o2","customer":"Sunita Devi","item":"Milk 500ml x4","amount":120,"status":"delivered","payment":"Cash","time":"09:40","sales_counted":True},
  {"id":"o3","customer":"Priya Nair","item":"Monthly groceries","amount":2300,"status":"packing","payment":"UPI","time":"10:05","sales_counted":False},
  {"id":"o4","customer":"Imran Sheikh","item":"Oil (1L) x2","amount":240,"status":"pending","payment":"Cash","time":"10:31","sales_counted":False},
  {"id":"o5","customer":"Kavita Singh","item":"Sugar 5kg","amount":225,"status":"pending","payment":"UPI","time":"11:02","sales_counted":False}],
 "actions": [], "log": [{"date":"2026-12-26","code":"log_start","params":{},"note":"Sample shop started with synthetic data."}]}

def fresh_state(): return copy.deepcopy(SEED)
def today(state): return TODAY + timedelta(days=state.get("day_offset",0))
def _d(s): return date.fromisoformat(s)
def _next_id(state, prefix):
    state["seq"] = state.get("seq", 100) + 1
    return f"{prefix}{state['seq']}"

def log(state, note, code="log_note", params=None):
    state.setdefault("log", []).append(
        {"date": today(state).isoformat(), "code": code, "params": params or {}, "note": note})
    return note

# ---------- Agent 1: Ledger (messy spoken entry parsing, 6 languages) ----------
_DIGITS = {}
for _base in (0x0966, 0x0C66, 0x0BE6, 0x09E6):  # Devanagari, Telugu, Tamil, Bengali digits
    for _i in range(10): _DIGITS[chr(_base + _i)] = str(_i)
def norm_digits(s): return "".join(_DIGITS.get(ch, ch) for ch in (s or ""))
# Day units, longest first. No \b: combining marks in Telugu/Tamil/Bengali
# break word-boundary matching (that was the "+7 instead of +5" bug).
_DAY_UNITS = ("రోజుల్లో", "రోజులు", "రోజు", "நாட்களில்", "நாளில்", "நாட்கள்", "நாள்",
              "দিনে", "দিন", "दिवसांत", "दिवस", "दिन", "days", "day", "din")
DAYS_RE = re.compile(r"(\d{1,3})\s*(?:" + "|".join(map(re.escape, _DAY_UNITS)) + r")", re.I)
# Native-script first names -> seed customers, so a Hindi/Telugu/Tamil/Bengali/
# Marathi spoken entry still lands on the right account.
NATIVE_NAMES = {"रमेश":"Ramesh","सुनीता":"Sunita","इमरान":"Imran","प्रिया":"Priya","मोहन":"Mohan","कविता":"Kavita",
 "రమేష్":"Ramesh","సునీత":"Sunita","ఇమ్రాన్":"Imran","ప్రియ":"Priya","మోహన్":"Mohan","కవిత":"Kavita",
 "ரமேஷ்":"Ramesh","சுனிதா":"Sunita","இம்ரான்":"Imran","பிரியா":"Priya","மோகன்":"Mohan","கவிதா":"Kavita",
 "রমেশ":"Ramesh","সুনীতা":"Sunita","ইমরান":"Imran","প্রিয়া":"Priya","মোহন":"Mohan","কবিতা":"Kavita",
 "इम्रान":"Imran"}
# Words that are grammar, not item/customer, across all six languages.
_STRIP_WORDS = {
 "ne","took","bought","taken","liya","li","liye","le","lega","legi","ka","ki","ke","for","will","pay","in","by","a","an","the","some",
 "dega","degi","denge","dunga","dungi","me","mein","credit","udhaar","udhar","rupees","rupee","rs","worth","of","due","tak","ko","ji","tomorrow","yesterday","kal","day","days","din",
 "ने","लिया","ली","लिए","का","की","के","में","देगा","देगी","देंगे","दूंगा","दूंगी","उधार","चे","ची","घेतले","घेतली","घेतला","देईल","देईन","उधारी","कल","उद्या","काल","तक","को","जी","दिन","दिवस",
 "টাকার","টাকা","নিয়েছে","নিল","নিলেন","দেবে","দেব","ধার","কাল","আগামীকাল","গতকাল","দিন",
 "తీసుకున్నాడు","తీసుకుంది","ఇస్తాడు","ఇస్తుంది","ఇస్తాను","అప్పు","గారు","రేపు","నిన్న","రోజు","రోజులు","రోజుల్లో",
 "எடுத்தார்","எடுத்தாள்","தருவார்","தருவேன்","கடன்","நாளை","நாளைக்கு","நேற்று","நாள்","நாட்கள்","நாட்களில்","நாளில்",
 "रुपये","रुपए","रुपया","रुपयांचे",
 "రూపాయలు","ரூபாய்"}
_ITEM_WORDS = {"atta","flour","rice","chawal","oil","tel","sugar","chini","cheeni","milk","doodh",
 "bread","groceries","sabzi","vegetables","vegetable","dal","lentils","lentil","masala","spices","spice","namak","salt",
 "biscuit","biscuits","namkeen","haldi","turmeric","soap","tea","chai","coffee","egg","eggs","anda","butter","cheese","paneer","ghee","wheat","onion","potato","tomato","chilli","chili","garlic","ginger","powder","snack","savoury",
 "आटा","पीठ","పిండి","மாவு","আটা","चावल","तांदूळ","బియ్యం","அரிசி","চাল","तेल","నూనె","எண்ணெய்","তেল",
 "चीनी","साखर","చక్కెర","சர்க்கரை","চিনি","दूध","పాలు","பால்","দুধ","ब्रेड","బ్రెడ్","ரொட்டி","পাউরুটি",
 "हल्दी","हळद","పసుపు","மஞ்சள்","হলুদ","बिस्कुट","బిస్కెట్","பிஸ்கட்","বিস্কুট","नमकीन","नमकीन","సబ్బు","சோப்பு","সাবান","साबुन",
 "दाल","डाळ","పప్పు","பருப்பு","ডাল","सब्ज़ी","भाजी","కూరగాయలు","காய்கறி","সবজি","नमक","मीठ","ఉప్పు","உப்பு","লবণ","मसाला","మసాలా","மசாலா","মসলা"}
# Quantity units: a number glued to / followed by one of these is a quantity
# (5kg, 500ml, 1L, 2 packets, 5 किलो), never the amount.
_UNITS = ("packets","packet","packs","pack","pieces","piece","pcs","pc","dozen","boxes","box",
 "bottles","bottle","bags","bag","tins","tin","bundles","bundle","litres","liters","litre","liter",
 "grams","gram","gms","gm","kilos","kilo","kg","ml","g","l",
 "मिलीलीटर","मि.ली.","किलो","ग्राम","लीटर","पैकेट","दर्जन","नग","लिटर","पॅकेट",
 "మి.లీ.","కిలో","గ్రాములు","లీటర్","ప్యాకెట్",
 "மி.லி.","கிலோ","கிராம்","லிட்டர்","பாக்கெட்",
 "মি.লি.","কেজি","গ্রাম","লিটার","প্যাকেট")
_UNIT_SET = {u.lower() for u in _UNITS}
_UNIT_AFTER_RE = re.compile(r"\s*(?:" + "|".join(map(re.escape, _UNITS)) + r")(?![^\W\d_])", re.I)
_QTY_TOKEN_RE = re.compile(r"^\d+(?:\.\d+)?(?:" + "|".join(map(re.escape, _UNITS)) + r")$", re.I)
# Amount markers: "for 450" / "₹450" / "Rs 450" before, "450 ka" / "450 रुपये" /
# "450 টাকার" / "450/-" after — in every language.
_MARKER_BEFORE_RE = re.compile(r"(?:\bfor|\brs\.?|₹|\brupees?|\bamount|\btotal)\s*$", re.I)
_MARKER_AFTER_RE = re.compile(
 r"\s*(?:/-|ka|ki|ke|rupees?|rs\.?|का|की|के|चे|ची|चा|रुपये|रुपए|रुपया|টাকার|টাকা|రూపాయలు|ரூபாய்)(?![^\W\d_])", re.I)
# "Tomorrow" in each language. कल/kal/কাল also mean "yesterday", so those
# only count as due-tomorrow next to a pay word (कल देगा, kal tak, কাল দেবে).
_TOMORROW_CLEAR = ("tomorrow", "उद्या", "రేపు", "நாளைக்கு", "நாளை", "আগামীকাল")
_TOMORROW_AMBIG = ("kal", "कल", "কাল")
_TOMORROW_RE = re.compile("|".join(map(re.escape, _TOMORROW_CLEAR + _TOMORROW_AMBIG)), re.I)
_TOMORROW_DUE_RE = re.compile(
 r"(?:tomorrow|उद्या|రేపు|நாளைக்கு|நாளை|আগামীকাল)"
 r"|(?:kal|कल|কাল)\s*(?:ko|को)?\s*(?:dega|degi|denge|dunga|tak|देगा|देगी|देंगे|दूंगा|तक|দেবে|দেব)"
 r"|(?:dega|degi|denge|देगा|देगी|দেবে)\s+(?:kal|कल|কাল)", re.I)
_TITLES = {"mr","mrs","ms","shri","sri","श्री"}

def _clean_token(w):
    return w.strip(" ,.()[]{}:;!?\"'/-")

def parse_entry(text, state):
    """'Ramesh ne 450 ka atta liya, 5 din me dega' -> structured ledger entry.
    Placeholder examples in all six languages parse exactly, e.g.
    'రమేష్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు' -> Ramesh, item పిండి, due +5.
    Comma amounts (1,000), quantities (sugar 5kg for 225, milk 500ml, 2 packets)
    and tomorrow/kal (+1 day) are handled; a new customer named in any of the
    placeholder patterns is created automatically."""
    if text is None: text = ""
    if not isinstance(text, str): raise ValueError("bad_request")
    t = norm_digits(text.strip())
    if not t: raise ValueError("entry_empty")
    t = re.sub(r"(?<=\d),(?=\d)", "", t)  # 1,000 / 1,00,000 -> 1000 / 100000
    # Negative or decimal amounts are rejected; a decimal quantity (1.5 litre) is fine.
    if re.search(r"-\s*\d", t): raise ValueError("entry_amount_range")
    for m in re.finditer(r"\d+\.\d+", t):
        if not _UNIT_AFTER_RE.match(t, m.end()): raise ValueError("entry_amount_range")
    dm = DAYS_RE.search(t)
    days = int(dm.group(1)) if dm else (1 if _TOMORROW_DUE_RE.search(t) else 7)
    if days > 365: raise ValueError("entry_days_range")
    # Amount: prefer a number with a money marker (for/₹/ka/रुपये/টাকার...),
    # ignore the days number and quantity+unit numbers (5kg, 500ml, 2 packets).
    numbers = list(re.finditer(r"\d+(?:\.\d+)?", t))
    def is_quantity(m):
        if _UNIT_AFTER_RE.match(t, m.end()): return True
        if re.search(r"(?<![A-Za-z])x\s*$|×\s*$", t[:m.start()], re.I): return True
        # "2 biscuit ... 40": small count before an item, real amount later.
        nxt = re.match(r"\s+([^\s,]+)", t[m.end():])
        if ("." not in m.group() and int(m.group()) <= 50 and nxt
                and _clean_token(nxt.group(1)).lower() in _ITEM_WORDS
                and any(o.start() > m.start() and "." not in o.group()
                        and not (dm and o.span() == dm.span(1)) for o in numbers)):
            return True
        return False
    cands = []
    for m in numbers:
        if dm and m.span() == dm.span(1): continue
        if "." in m.group() or is_quantity(m): continue
        marked = bool(_MARKER_BEFORE_RE.search(t[:m.start()])
                      or _MARKER_AFTER_RE.match(t, m.end()))
        cands.append((marked, m))
    if not cands: raise ValueError("entry_amount_missing")
    amount_m = next((m for marked, m in cands if marked), cands[0][1])
    amount = int(amount_m.group())
    if amount <= 0 or amount > 100000: raise ValueError("entry_amount_range")
    # Customer: known Latin first name (whole word) or native-script name.
    cust, cust_token = None, None
    for c in state["customers"]:
        first = c["name"].split()[0]
        if re.search(r"(?i)(?<![A-Za-z])" + re.escape(first) + r"(?![A-Za-z])", t):
            cust, cust_token = c, first; break
    if cust is None:
        for native, latin in NATIVE_NAMES.items():
            if native in t:
                cust = next((c for c in state["customers"] if c["name"].startswith(latin)), None)
                if cust: cust_token = native; break
    # Work text: amount, days clause and tomorrow words removed by span, so
    # glued forms (for225, ₹450, 450ka) leave only grammar words behind.
    spans = [amount_m.span()]
    if dm: spans.append(dm.span())
    spans += [m.span() for m in _TOMORROW_RE.finditer(t)]
    work = t
    for a, b in sorted(spans, reverse=True):
        work = work[:a] + " " + work[b:]
    work = work.replace("₹", " ")
    tokens = [_clean_token(w) for w in re.split(r"\s+", work)]
    tokens = [w for w in tokens if w]
    def is_boundary(w):
        lw = w.lower()
        return (lw in _STRIP_WORDS or w in _STRIP_WORDS or lw in _ITEM_WORDS
                or w in _ITEM_WORDS or lw in _UNIT_SET or w in _UNIT_SET
                or bool(re.fullmatch(r"\d+(?:\.\d+)?", w)) or bool(_QTY_TOKEN_RE.match(w))
                or w in ("+", "x", "×"))
    drop = set()
    new_name = None
    if cust is not None:
        for i, w in enumerate(tokens):
            if w.lower() == cust_token.lower() or w == cust_token or w == cust_token + "ने":
                drop.add(i); break
    else:
        # New customer: the leading name tokens, up to the first verb / item /
        # quantity / grammar word — the same in every language pattern
        # ("Arjun took flour for 450", "अर्जुन ने...", "అర్జున్ 450 పిండి...",
        # "अर्जुनने 450 चे पीठ..."). Item words after the name stay the item.
        i = 0
        while i < len(tokens) and tokens[i].lower() in _TITLES:
            drop.add(i); i += 1
        name_idx = []
        while i < len(tokens) and len(name_idx) < 3 and not is_boundary(tokens[i]):
            name_idx.append(i); i += 1
        if not name_idx: raise ValueError("entry_customer_missing")
        parts = []
        for j in name_idx:
            w = tokens[j]
            if w.endswith("ने") and len(w) > 2: w = w[:-2]  # Marathi suffix
            parts.append(w)
        new_name = " ".join(parts)
        new_name = new_name.title() if new_name.isascii() else new_name
        drop.update(name_idx)
    item_tokens = []
    for i, w in enumerate(tokens):
        if i in drop: continue
        lw = w.lower()
        if lw in _STRIP_WORDS or w in _STRIP_WORDS: continue
        if re.fullmatch(r"\d+(?:\.\d+)?", w):
            # Keep a quantity number only with its unit ("5 kg", "2 packets",
            # "x 4"); stray numbers are not item text.
            nxt = tokens[i + 1].lower() if i + 1 < len(tokens) else ""
            prv = tokens[i - 1].lower() if i else ""
            nxt_raw = tokens[i + 1] if i + 1 < len(tokens) else ""
            if nxt in _UNIT_SET or nxt_raw in _UNIT_SET or nxt in _ITEM_WORDS or nxt_raw in _ITEM_WORDS:
                item_tokens.append(w)
            elif prv in ("x", "×"):
                item_tokens.append(w)
            continue
        if lw in _UNIT_SET or w in _UNIT_SET:
            prv = tokens[i - 1] if i else ""
            if re.fullmatch(r"\d+(?:\.\d+)?", prv or "") and (i - 1) not in drop:
                item_tokens.append(w)
            continue
        if w in ("x", "×"):
            nxt = tokens[i + 1] if i + 1 < len(tokens) else ""
            if re.fullmatch(r"\d+(?:\.\d+)?", nxt or ""):
                item_tokens.append(w)
            continue
        item_tokens.append(w)
    item = " ".join(item_tokens).strip(" ,.+")
    item = re.sub(r"(\d) (kg|ml|l|g)\b", r"\1\2", item, flags=re.I)
    if not item: raise ValueError("entry_item_missing")
    if cust is None:
        cust = {"id": _next_id(state, "c"), "name": new_name, "phone": "—",
                "trust": 70, "paid_on_time": 0, "paid_late": 0, "lang": "en"}
        state["customers"].append(cust)
    entry = {"id": _next_id(state, "e"), "customer": cust["id"],
             "item": item[:60], "amount": amount, "taken": today(state).isoformat(),
             "due": (today(state) + timedelta(days=days)).isoformat(), "paid": False,
             "reminder": "pending"}
    state["entries"].append(entry)
    log(state, f"Ledger helper wrote {amount} credit for {cust['name']} ({item[:40]}).",
        "log_entry", {"name": cust["name"], "amount": amount, "item": item[:40]})
    return {"entry": entry, "customer": cust["name"],
            "agent_note": f"Ledger helper recorded {amount} for {cust['name']}, due in {days} day(s)."}


# ---------- Agent 2: Risk (who needs a nudge, how urgent, why) ----------
def risk_for(state, entry, lang="en"):
    c = next(x for x in state["customers"] if x["id"] == entry["customer"])
    overdue = (today(state) - _d(entry["due"])).days
    score = 0; reasons = []; codes = []
    if overdue > 0: score += min(50, overdue * 4); reasons.append(f"{overdue} day(s) overdue"); codes.append(["overdue", overdue])
    elif overdue >= -2: score += 12; reasons.append("due within 2 days"); codes.append(["due_soon", 2])
    if entry["amount"] >= 1500: score += 15; reasons.append("large amount"); codes.append(["large", 0])
    elif entry["amount"] >= 700: score += 8; reasons.append("medium amount"); codes.append(["medium", 0])
    if c["trust"] < 55: score += 25; reasons.append(f"low trust score {c['trust']}"); codes.append(["low_trust", c["trust"]])
    elif c["trust"] < 70: score += 12; reasons.append(f"trust score {c['trust']}"); codes.append(["trust", c["trust"]])
    total_open = sum(e["amount"] for e in state["entries"] if e["customer"] == c["id"] and not e["paid"])
    if total_open >= 2000: score += 10; reasons.append(f"total open {total_open}"); codes.append(["total_open", total_open])
    # An overdue entry is never "healthy", however trusted the customer is.
    if overdue > 0: score = max(score, 25)
    band = "urgent" if score >= 55 else "watch" if score >= 25 else "healthy"
    reminder_state = entry.get("reminder", "pending")
    draft = None
    if band != "healthy" and reminder_state == "pending" and not entry["paid"]:
        draft = draft_reminder({"customer": c["name"], "item": entry["item"],
                                "amount": entry["amount"], "overdue_days": max(0, overdue)},
                               lang=lang)
    return {"entry": entry["id"], "customer": c["name"], "customer_id": c["id"],
            "amount": entry["amount"], "item": entry["item"], "due": entry["due"],
            "overdue_days": max(0, overdue), "score": min(100, score), "band": band,
            "reasons": reasons or ["on track"], "reason_codes": codes or [["on_track", 0]],
            "trust": c["trust"], "lang": lang, "draft_lang": lang,
            "customer_lang": c.get("lang", "en"),
            "reminder_state": reminder_state, "draft": draft,
            "draft_code": "reminder_draft" if draft else None}

def credit_customers(risks):
    """Group per-entry risks into one row per customer for the credit list."""
    groups = {}
    for r in risks:
        g = groups.setdefault(r["customer_id"], {
            "customer_id": r["customer_id"], "customer": r["customer"], "entries": [],
            "total": 0, "band": "healthy", "score": 0, "overdue_days": 0, "trust": r["trust"]})
        g["entries"].append(r); g["total"] += r["amount"]
        g["score"] = max(g["score"], r["score"])
        g["overdue_days"] = max(g["overdue_days"], r["overdue_days"])
        rank = {"healthy": 0, "watch": 1, "urgent": 2}
        if rank[r["band"]] > rank[g["band"]]: g["band"] = r["band"]
    return sorted(groups.values(), key=lambda g: -g["score"])

# ---------- Agent 3: Outreach (drafts only — human approves, never auto-sends) ----------
# Drafts are written in the language the shopkeeper chose in the UI (the same
# language as the whole page), never Hinglish. The brief/command language is
# passed through so API drafts and the on-screen draft always agree.
_ITEM_LOC = {
 "hi":{"flour":"आटा","lentils":"दाल","milk":"दूध","vegetables":"सब्ज़ी","weekly":"हफ़्ते का","oil":"तेल","sugar":"चीनी","groceries":"किराना","monthly":"महीने का","rice":"चावल","spices":"मसाला","salt":"नमक","bread":"ब्रेड","biscuit":"बिस्कुट","pack":"पैकेट","packets":"पैकेट","savoury":"नमकीन","snack":"नमकीन","slow":"धीमा","turmeric":"हल्दी","powder":"पाउडर","atta":"आटा","dal":"दाल","doodh":"दूध","sabzi":"सब्ज़ी","tel":"तेल","chini":"चीनी","cheeni":"चीनी","chawal":"चावल","masala":"मसाला","namak":"नमक","haldi":"हल्दी","namkeen":"नमकीन"},
 "te":{"flour":"పిండి","lentils":"పప్పు","milk":"పాలు","vegetables":"కూరగాయలు","weekly":"వారం","oil":"నూనె","sugar":"చక్కెర","groceries":"కిరాణా","monthly":"నెల","rice":"బియ్యం","spices":"మసాలా","salt":"ఉప్పు","bread":"బ్రెడ్","biscuit":"బిస్కెట్","pack":"ప్యాకెట్","packets":"ప్యాకెట్","savoury":"నమ్కీన్","snack":"నమ్కీన్","slow":"నెమ్మది","turmeric":"పసుపు","powder":"పొడి","atta":"పిండి","dal":"పప్పు","doodh":"పాలు","sabzi":"కూరగాయలు","tel":"నూనె","chini":"చక్కెర","cheeni":"చక్కెర","chawal":"బియ్యం","masala":"మసాలా","namak":"ఉప్పు","haldi":"పసుపు","namkeen":"నమ్కీన్"},
 "ta":{"flour":"மாவு","lentils":"பருப்பு","milk":"பால்","vegetables":"காய்கறி","weekly":"வாரம்","oil":"எண்ணெய்","sugar":"சர்க்கரை","groceries":"மளிகை","monthly":"மாதம்","rice":"அரிசி","spices":"மசாலா","salt":"உப்பு","bread":"ரொட்டி","biscuit":"பிஸ்கட்","pack":"பாக்கெட்","packets":"பாக்கெட்","savoury":"நம்கீன்","snack":"நம்கீன்","slow":"மெதுவாக","turmeric":"மஞ்சள்","powder":"பொடி","atta":"மாவு","dal":"பருப்பு","doodh":"பால்","sabzi":"காய்கறி","tel":"எண்ணெய்","chini":"சர்க்கரை","cheeni":"சர்க்கரை","chawal":"அரிசி","masala":"மசாலா","namak":"உப்பு","haldi":"மஞ்சள்","namkeen":"நம்கீன்"},
 "bn":{"flour":"আটা","lentils":"ডাল","milk":"দুধ","vegetables":"সবজি","weekly":"সপ্তাহের","oil":"তেল","sugar":"চিনি","groceries":"মুদি","monthly":"মাসের","rice":"চাল","spices":"মসলা","salt":"লবণ","bread":"পাউরুটি","biscuit":"বিস্কুট","pack":"প্যাকেট","packets":"প্যাকেট","savoury":"নমকিন","snack":"নমকিন","slow":"ধীর","turmeric":"হলুদ","powder":"গুঁড়ো","atta":"আটা","dal":"ডাল","doodh":"দুধ","sabzi":"সবজি","tel":"তেল","chini":"চিনি","cheeni":"চিনি","chawal":"চাল","masala":"মসলা","namak":"লবণ","haldi":"হলুদ","namkeen":"নমকিন"},
 "mr":{"flour":"पीठ","lentils":"डाळ","milk":"दूध","vegetables":"भाजी","weekly":"आठवड्याचे","oil":"तेल","sugar":"साखर","groceries":"किराणा","monthly":"महिन्याचे","rice":"तांदूळ","spices":"मसाला","salt":"मीठ","bread":"ब्रेड","biscuit":"बिस्कीट","pack":"पॅकेट","packets":"पॅकेट","savoury":"नमकीन","snack":"नमकीन","slow":"हळू","turmeric":"हळद","powder":"पावडर","atta":"पीठ","dal":"डाळ","doodh":"दूध","sabzi":"भाजी","tel":"तेल","chini":"साखर","cheeni":"साखर","chawal":"तांदूळ","masala":"मसाला","namak":"मीठ","haldi":"हळद","namkeen":"नमकीन"},
 "en":{"atta":"flour","dal":"lentils","doodh":"milk","sabzi":"vegetables","tel":"oil","chini":"sugar","cheeni":"sugar","chawal":"rice","masala":"spices","namak":"salt","haldi":"turmeric","namkeen":"savoury snack"}}
_UNIT_LOC = {"hi":{"kg":"किलो","ml":"मि.ली.","l":"लीटर"},"te":{"kg":"కిలో","ml":"మి.లీ.","l":"లీటర్"},
 "ta":{"kg":"கிலோ","ml":"மி.லி.","l":"லிட்டர்"},"bn":{"kg":"কেজি","ml":"মি.লি.","l":"লিটার"},
 "mr":{"kg":"किलो","ml":"मि.ली.","l":"लिटर"},"en":{"kg":"kg","ml":"ml","l":"L"}}
def _loc_item_text(item, lang):
    units = _UNIT_LOC.get(lang, _UNIT_LOC["en"])
    s = re.sub(r"(\d+(?:\.\d+)?)\s*(kg|ml|l)\b",
               lambda m: m.group(1) + " " + units[m.group(2).lower()], str(item), flags=re.I)
    words = _ITEM_LOC.get(lang, {})
    return " ".join(words.get(w.lower(), w) for w in re.split(r"\s+", s)).strip()
# Same wording as the UI draft template, so API and screen never disagree.
_DRAFT = {
 "hi":("नमस्ते {name} जी, शर्मा जनरल स्टोर से। आपके {item} के ₹{amt} {when}। जब सुविधा हो, कृपया भुगतान कर दीजिए। धन्यवाद!",
       "{n} दिन पहले देने थे", "जल्दी देने हैं"),
 "te":("నమస్కారం {name} గారు, శర్మ జనరల్ స్టోర్ నుండి. మీ {item} కోసం ₹{amt} {when}. వీలైనప్పుడు దయచేసి చెల్లించండి. ధన్యవాదాలు!",
       "{n} రోజుల క్రితం ఇవ్వాల్సింది", "త్వరలో ఇవ్వాలి"),
 "ta":("வணக்கம் {name} ஐயா, சர்மா ஜெனரல் ஸ்டோரிலிருந்து. உங்கள் {item} க்கான ₹{amt} {when}. வசதியான போது தயவுசெய்து செலுத்தவும். நன்றி!",
       "{n} நாட்களுக்கு முன் தர வேண்டியது", "விரைவில் தர வேண்டும்"),
 "bn":("নমস্কার {name} জি, শর্মা জেনারেল স্টোর থেকে। আপনার {item}-এর ₹{amt} {when}। সুবিধা হলে অনুগ্রহ করে পরিশোধ করুন। ধন্যবাদ!",
       "{n} দিন আগে দেওয়ার ছিল", "শীঘ্রই দিতে হবে"),
 "mr":("नमस्कार {name} जी, शर्मा जनरल स्टोअरमधून. तुमच्या {item} चे ₹{amt} {when}. सोय होईल तेव्हा कृपया पैसे द्या. धन्यवाद!",
       "{n} दिवसांपूर्वी द्यायचे होते", "लवकर द्यायचे आहेत"),
 "en":("Hello {name}, this is Sharma General Store. ₹{amt} for {item} {when}. Please pay whenever convenient. Thank you!",
       "was due {n} day(s) ago", "is due soon")}
def draft_reminder(risk, lang=None):
    """Reminder draft in the shopkeeper's chosen UI language."""
    lang = lang or risk.get("draft_lang") or risk.get("lang") or "en"
    if lang not in _DRAFT: lang = "en"
    tpl, late, soon = _DRAFT[lang]
    when = late.format(n=risk["overdue_days"]) if risk["overdue_days"] else soon
    name = loc_name(risk["customer"], lang).split()[0]
    return tpl.format(name=name, item=_loc_item_text(risk["item"], lang),
                      amt=risk["amount"], when=when)


# ---------- Agent 4: Stock (stockout vs dead-stock/expiry) ----------
def stock_report(state, festival=False):
    out = []
    for it in state["inventory"]:
        sale = it["daily_sale"] * (1.8 if festival else 1.0)
        cover = it["stock"] / sale if sale else 999
        dead_value = 0; status = "ok"
        if cover <= 3: status = "reorder-now"
        elif cover <= 7: status = "reorder-soon"
        if cover > it["expiry_days"]:  # will expire before selling out
            status = "expiry-risk"
            unsold = max(0, it["stock"] - sale * it["expiry_days"])
            dead_value = round(unsold * it["cost"])
        elif cover > 45: status = "dead-stock"; dead_value = round(it["stock"] * it["cost"] * 0.6)
        margin = round((it["price"] - it["cost"]) / it["price"] * 100)
        out.append({**it, "cover_days": round(cover, 1), "status": status,
                    "dead_value": dead_value, "margin_pct": margin,
                    "suggest_qty": max(0, int(sale * min(10, it["expiry_days"]) - it["stock"])) if status.startswith("reorder") else 0})  # never reorder perishables beyond shelf life
    return out

def clean_budget(value):
    """Whole-number budget, clamped 0-100000; anything else is a clean error
    code (budget_invalid), never a raw Python message."""
    if isinstance(value, bool): raise ValueError("budget_invalid")
    if isinstance(value, float):
        if not value.is_integer(): raise ValueError("budget_invalid")
        value = int(value)
    elif isinstance(value, str):
        if not re.fullmatch(r"-?\d+", value.strip()): raise ValueError("budget_invalid")
        value = int(value.strip())
    elif not isinstance(value, int):
        raise ValueError("budget_invalid")
    return max(0, min(100000, value))

def reorder_plan(state, budget, festival=False):
    """Greedy knapsack: urgency (low cover) x margin, within cash budget."""
    budget = clean_budget(budget)
    cands = [s for s in stock_report(state, festival) if s["suggest_qty"] > 0]
    for s in cands: s["priority"] = round((10 / max(s["cover_days"], 0.5)) * (1 + s["margin_pct"] / 100), 2)
    cands.sort(key=lambda s: -s["priority"])
    plan, spent = [], 0
    for s in cands:
        qty = min(s["suggest_qty"], (budget - spent) // s["cost"]) if s["cost"] else 0
        if qty > 0:
            plan.append({"sku": s["sku"], "name": s["name"], "qty": int(qty), "cost": int(qty * s["cost"]),
                         "cover_days": s["cover_days"], "priority": s["priority"]})
            spent += qty * s["cost"]
    return {"budget": budget, "spent": int(spent), "left": int(budget - spent), "items": plan}

# ---------- Agent 5: Cashflow + Auditor ----------
def morning_brief(state, budget=6000, festival=False, lang="en"):
    if lang not in ("en", "hi", "te", "ta", "bn", "mr"): lang = "en"
    budget = clean_budget(budget)
    risks = sorted((risk_for(state, e, lang) for e in state["entries"] if not e["paid"]),
                   key=lambda r: -r["score"])
    stock = stock_report(state, festival)
    plan = reorder_plan(state, budget, festival)
    open_total = sum(r["amount"] for r in risks)
    overdue_total = sum(r["amount"] for r in risks if r["overdue_days"] > 0)
    dead = sum(s["dead_value"] for s in stock)
    audit, audit_codes = [], []
    if any(r["draft"] for r in risks):
        audit.append("No reminder is sent automatically — each draft needs shopkeeper approval.")
        audit_codes.append({"code": "audit_no_auto", "params": {}})
    if plan["spent"] > budget:
        audit.append("WARNING: reorder exceeds budget")
        audit_codes.append({"code": "audit_over_budget", "params": {"spent": plan["spent"], "budget": budget}})
    else:
        audit.append(f"Reorder plan {plan['spent']} within {budget} budget.")
        audit_codes.append({"code": "audit_budget", "params": {"spent": plan["spent"], "budget": budget}})
    if dead:
        audit.append(f"{dead} locked in dead or expiring stock — discount or bundle before expiry.")
        audit_codes.append({"code": "audit_dead", "params": {"amount": dead}})
    return {"date": today(state).isoformat(), "festival_mode": festival,
            "shop": state.get("shop"), "owner": state.get("owner"),
            "sales": sales_summary(state), "festival_tip": festival_tip(state, festival),
            "notifications": notifications(state, festival, lang), "orders": state.get("orders", []),
            "log": state.get("log", [])[-12:], "synthetic": True,
            "kpis": {"open_credit": open_total, "overdue": overdue_total,
                     "urgent_count": sum(1 for r in risks if r["band"] == "urgent"),
                     "dead_stock_value": dead, "reorder_spent": plan["spent"]},
            "risks": risks, "credit_customers": credit_customers(risks),
            "stock": stock, "reorder": plan, "audit": audit, "audit_codes": audit_codes,
            "agents": ["Ledger helper", "Risk helper", "Message helper",
                       "Stock helper", "Cash helper", "Checker helper"]}

def apply_action(state, kind, ref):
    """Human-in-the-loop decisions. kind: approve_reminder|reject_reminder|mark_paid.

    Reminder decisions are stateful and final for that entry: an unknown ref,
    a paid/healthy entry, or a repeat decision is rejected and leaves no
    trace in the audit log."""
    if not isinstance(kind, str): raise ValueError("action_unknown")
    if kind == "mark_paid":
        e = next((x for x in state["entries"] if x["id"] == ref), None)
        if not e: raise ValueError("entry_unknown")
        if e["paid"]: raise ValueError("entry_already_paid")
        e["paid"] = True
        c = next(x for x in state["customers"] if x["id"] == e["customer"])
        late = today(state) > _d(e["due"])
        c["paid_late" if late else "paid_on_time"] += 1
        before = c["trust"]
        c["trust"] = max(5, min(98, c["trust"] + (-4 if late else 3)))  # memory: trust learns
        delta = c["trust"] - before
        msg = f"{e['amount']} received from {c['name']}; trust now {c['trust']} ({'late' if late else 'on time'})."
        result = {"kind": kind, "ref": ref, "message": msg, "late": late,
                  "trust": c["trust"], "trust_delta": delta, "amount": e["amount"],
                  "customer": c["name"]}
        state["actions"].append({"kind": kind, "ref": ref, "date": today(state).isoformat(), "note": msg})
        log(state, msg, "log_paid", {"name": c["name"], "amount": e["amount"], "late": late})
        return result
    if kind in ("approve_reminder", "reject_reminder"):
        e = next((x for x in state["entries"] if x["id"] == ref), None)
        if not e: raise ValueError("reminder_unknown")
        if e.get("reminder", "pending") != "pending": raise ValueError("reminder_decided")
        if e["paid"] or risk_for(state, e)["band"] == "healthy":
            raise ValueError("reminder_not_needed")
        e["reminder"] = "approved" if kind == "approve_reminder" else "rejected"
        msg = (f"Reminder for entry {ref} approved by shopkeeper — ready to send "
               "(demo: not actually sent)." if kind == "approve_reminder"
               else f"Reminder for entry {ref} rejected by shopkeeper. Will not ask again for this entry.")
        state["actions"].append({"kind": kind, "ref": ref, "date": today(state).isoformat(), "note": msg})
        log(state, msg, "log_approve" if kind == "approve_reminder" else "log_reject",
            {"ref": ref})
        return {"kind": kind, "ref": ref, "message": msg, "reminder_state": e["reminder"]}
    raise ValueError("action_unknown")

SCENARIOS = {
 "festival": "Festival rush: demand x1.8 — stock cover falls, reorder plan changes.",
 "overdue_spike": "Time passes +7 days: more credit turns overdue, risk bands rise.",
 "supplier_delay": "Supplier delay: oil and flour stock halved — cashflow must prioritise."}
def apply_scenario(state, name):
    if not isinstance(name, str): raise ValueError("scenario_unknown")
    if name == "overdue_spike": state["day_offset"] += 7
    elif name == "supplier_delay":
        for it in state["inventory"]:
            if it["sku"] in ("oil1", "flour10"): it["stock"] = max(0, it["stock"] // 2)
    elif name == "festival": pass  # handled as brief flag by caller
    else: raise ValueError("scenario_unknown")
    return {"code": f"scenario_{name}", "message": SCENARIOS[name]}

# ---------- Sales, orders, bill, stock adjust, voice commands ----------
def sales_summary(state):
    s = dict(state.get("sales", {"today": 0, "yesterday": 0, "orders_today": 0, "cash": 0, "upi": 0}))
    s["change_pct"] = round((s["today"] - s["yesterday"]) / s["yesterday"] * 100) if s["yesterday"] else 0
    return s

def festival_tip(state, festival=False):
    low = [x for x in stock_report(state, True) if x["status"].startswith("reorder")]
    return {"code": "festival_tip", "title": "Festival demand tip",
            "text": "Diwali is coming — stock up on sugar, milk and sweets.",
            "festival_mode": festival,
            "watch_skus": [x["sku"] for x in low[:4]],
            "watch_items": [x["name"] for x in low[:4]],
            "note": "Demand model x1.8 in festival mode; tip is advisory, shopkeeper decides."}

def notifications(state, festival=False, lang="en"):
    """Bell alerts, most urgent first: overdue credit, waiting orders, stock.
    Every alert carries a code + params for localized rendering."""
    out = []
    risks = sorted((risk_for(state, e, lang) for e in state["entries"] if not e["paid"]),
                   key=lambda r: -r["score"])
    for r in risks:
        if r["band"] == "urgent":
            out.append({"kind": "credit", "code": "alert_urgent",
                        "params": {"name": r["customer"], "amount": r["amount"],
                                   "overdue_days": r["overdue_days"], "entry": r["entry"]},
                        "text": f"Urgent credit: {r['customer']} owes {r['amount']}, {r['overdue_days']} day(s) overdue."})
    pend = [o for o in state.get("orders", []) if o["status"] in ("pending", "packing")]
    if pend:
        out.append({"kind": "order", "code": "alert_orders", "params": {"count": len(pend)},
                    "text": f"{len(pend)} order(s) waiting."})
    for x in stock_report(state, festival):
        if x["status"].startswith("reorder"):
            out.append({"kind": "stock", "code": "alert_low",
                        "params": {"sku": x["sku"], "item": x["name"], "stock": x["stock"],
                                   "cover_days": x["cover_days"]},
                        "text": f"Low stock: {x['name']}, only {x['stock']} left ({x['cover_days']} days cover)."})
        elif x["status"] in ("expiry-risk", "dead-stock"):
            out.append({"kind": "stock", "code": "alert_dead",
                        "params": {"sku": x["sku"], "item": x["name"], "amount": x["dead_value"],
                                   "status": x["status"]},
                        "text": f"{x['name']}: {x['status']}, {x['dead_value']} locked."})
    return out

PAYMENTS = ("Cash", "UPI", "Credit")
def _whole_amount(value, code):
    if isinstance(value, bool): raise ValueError(code)
    if isinstance(value, float) and not value.is_integer(): raise ValueError(code)
    try: amount = int(str(value).strip()) if isinstance(value, str) else int(value)
    except (TypeError, ValueError): raise ValueError(code)
    if isinstance(value, str) and not re.fullmatch(r"\d+", value.strip()):
        raise ValueError(code)
    return amount

def add_order(state, customer, item, amount, payment="Cash"):
    customer = customer.strip() if isinstance(customer, str) else ""
    item = item.strip() if isinstance(item, str) else ""
    if not customer: raise ValueError("order_customer_missing")
    if not item: raise ValueError("order_item_missing")
    amount = _whole_amount(amount, "order_amount_invalid")
    if amount <= 0 or amount > 100000: raise ValueError("order_amount_invalid")
    if not isinstance(payment, str) or payment not in PAYMENTS:
        raise ValueError("order_payment_invalid")
    o = {"id": _next_id(state, "o"), "customer": customer[:40],
         "item": item[:60], "amount": amount, "status": "pending",
         "payment": payment, "time": "now", "sales_counted": False}
    state.setdefault("orders", []).insert(0, o)
    log(state, f"Order helper added order: {o['customer']} — {o['item']} {amount} ({payment}).",
        "log_order", {"name": o["customer"], "item": o["item"], "amount": amount})
    return o

_ORDER_FORWARD = {"pending": ("packing", "delivered", "cancelled"),
                  "packing": ("delivered", "cancelled"),
                  "delivered": (), "cancelled": ()}
def set_order_status(state, oid, status):
    if not isinstance(oid, str): raise ValueError("order_unknown")
    if not isinstance(status, str): raise ValueError("order_transition_invalid")
    o = next((x for x in state.get("orders", []) if x["id"] == oid), None)
    if not o: raise ValueError("order_unknown")
    if status not in _ORDER_FORWARD.get(o["status"], ()):
        raise ValueError("order_transition_invalid")
    was = o["status"]; o["status"] = status
    if status == "delivered" and not o.get("sales_counted"):
        o["sales_counted"] = True  # sales are counted exactly once
        s = state["sales"]; s["today"] += o["amount"]; s["orders_today"] += 1
        if o["payment"] == "UPI": s["upi"] += o["amount"]
        elif o["payment"] == "Cash": s["cash"] += o["amount"]
    log(state, f"Order {oid} ({o['customer']}) status {was} to {status}.",
        "log_order_status", {"name": o["customer"], "status": status})
    return o

def adjust_stock(state, sku, delta):
    if not isinstance(sku, str): raise ValueError("stock_unknown")
    it = next((x for x in state["inventory"] if x["sku"] == sku), None)
    if not it: raise ValueError("stock_unknown")
    delta = _whole_amount(delta, "stock_range") if not (
        isinstance(delta, str) and re.fullmatch(r"-\d+", delta.strip())) else int(delta)
    new = it["stock"] + delta
    if delta == 0 or abs(delta) > 1000 or new < 0 or new > 10000:
        raise ValueError("stock_range")
    it["stock"] = new
    log(state, f"Stock helper adjusted {it['name']} by {delta:+d}; now {it['stock']}.",
        "log_stock", {"sku": sku, "item": it["name"], "stock": it["stock"]})
    return it


def manual_add(state, kind, name="", amount=None, item="", qty=None,
               price=None, sku="", customer=""):
    """Manual + Add forms (same state as voice): credit / sale / stock /
    order. Exact typed credit name: full-name match reuses that customer,
    a lone first name matching one customer reuses them, anything else
    (e.g. Ramesh Kumar beside Ramesh Gupta) is a new separate customer —
    never merged by first name alone."""
    if kind not in ("credit", "sale", "stock", "order"):
        raise ValueError("bad_request")
    def clean(v, limit=60):
        return v.strip()[:limit] if isinstance(v, str) else ""
    name, item, customer = clean(name, 40), clean(item), clean(customer, 40)
    def whole(v, code, lo=1, hi=100000):
        if isinstance(v, bool) or v is None: raise ValueError(code)
        if isinstance(v, float) and not v.is_integer(): raise ValueError(code)
        if isinstance(v, str) and not re.fullmatch(r"\d+", v.strip()):
            raise ValueError(code)
        try: n = int(v)
        except (TypeError, ValueError): raise ValueError(code)
        if not lo <= n <= hi: raise ValueError(code)
        return n
    if kind == "credit":
        if not name: raise ValueError("entry_customer_missing")
        amount = whole(amount, "entry_amount_range")
        _snapshot(state)
        cust = next((c for c in state["customers"]
                     if c["name"].lower() == name.lower()), None)
        if cust is None and len(name.split()) == 1:
            firsts = [c for c in state["customers"]
                      if c["name"].split()[0].lower() == name.lower()]
            if firsts: cust = firsts[0]  # lone first name = the original customer
        if cust is None:
            cust = {"id": _next_id(state, "c"),
                    "name": name.title() if name.isascii() else name,
                    "phone": "—", "trust": 70, "paid_on_time": 0,
                    "paid_late": 0, "lang": "en"}
            state["customers"].append(cust)
        entry = {"id": _next_id(state, "e"), "customer": cust["id"],
                 "item": item or "groceries", "amount": amount,
                 "taken": today(state).isoformat(),
                 "due": (today(state) + timedelta(days=7)).isoformat(),
                 "paid": False, "reminder": "pending"}
        state["entries"].append(entry)
        log(state, f"Ledger helper wrote {amount} credit for {cust['name']} ({entry['item']}).",
            "log_entry", {"name": cust["name"], "amount": amount, "item": entry["item"]})
        return {"kind": kind, "entry": entry, "customer": cust["name"],
                "balance": _balance(state, cust["id"])}
    if kind == "sale":
        amount = whole(amount, "order_amount_invalid")
        _snapshot(state)
        state["sales"]["today"] += amount
        state["sales"]["orders_today"] += 1
        state["sales"]["cash"] += amount
        log(state, f"Sale helper added {amount}; today {state['sales']['today']}.",
            "log_sale", {"amount": amount, "total": state["sales"]["today"],
                         "item": item, "customer": customer})
        return {"kind": kind, "amount": amount, "item": item,
                "customer": customer, "total": state["sales"]["today"],
                "orders_today": state["sales"]["orders_today"]}
    if kind == "stock":
        qty = whole(qty, "stock_range", 1, 10000)
        price_n = whole(price, "stock_range") if price not in (None, "") else None
        it = next((x for x in state["inventory"] if x["sku"] == sku), None) if sku else None
        if it is None and name:
            alias = BILL_ALIASES.get(name) or BILL_ALIASES.get(name.lower().split()[0])
            it = next((x for x in state["inventory"] if x["sku"] == alias), None) or \
                 next((x for x in state["inventory"]
                       if x["name"].lower() == name.lower()), None)
        if it is None:
            if not name: raise ValueError("stock_unknown")
            if not price_n: raise ValueError("stock_range")
            _snapshot(state)
            new_sku = re.sub(r"[^a-z0-9]+", "", name.lower())[:12] or _next_id(state, "item")
            if any(x["sku"] == new_sku for x in state["inventory"]):
                new_sku = _next_id(state, "item")
            it = {"sku": new_sku,
                  "name": name.title() if name.isascii() else name,
                  "stock": qty, "daily_sale": 1.0,
                  "cost": max(1, round(price_n * 0.85)), "price": price_n,
                  "expiry_days": 90}
            state["inventory"].append(it)
        else:
            if it["stock"] + qty > 10000: raise ValueError("stock_range")
            _snapshot(state)
            it["stock"] += qty
            if price_n: it["price"] = price_n
        log(state, f"Stock helper set {it['name']} to {it['stock']}.",
            "log_stock", {"sku": it["sku"], "item": it["name"], "stock": it["stock"]})
        return {"kind": kind, "sku": it["sku"], "name": it["name"],
                "stock": it["stock"], "price": it["price"]}
    # order
    _snapshot(state)
    o = add_order(state, customer or name, item, whole(amount, "order_amount_invalid"))
    return {"kind": kind, "order": o}

BILL_RE = re.compile(r"^(.+?)[\s:,-]+(\d{1,4})\s*(?:x|×|\*)\s*(?:₹|rs\.?)?\s*(\d{1,6})$", re.I)
BILL_RE2 = re.compile(r"^(.+?)[\s:,-]+(?:₹|rs\.?)?\s*(\d{1,6})$", re.I)
def parse_bill(text):
    """Parse shopkeeper-confirmed bill lines. Honest: this is NOT OCR — the
    photo is previewed in the UI and lines are typed/pasted/confirmed by hand.
    Strict: whole numbers only, qty 1-1000, rate 1-100000; any other
    non-total line rejects the whole bill instead of being silently dropped."""
    if text is None: text = ""
    if not isinstance(text, str): raise ValueError("bad_request")
    items, skipped = [], []
    for raw in norm_digits(text).splitlines():
        line = raw.strip(" -*•")
        if not line: continue
        if re.search(r"total|bill|date|gst", line, re.I) and not re.search(r"[x×*]", line, re.I):
            skipped.append(line); continue
        if re.search(r"-\s*\d|\d\.\d|\.\d", line): raise ValueError("bill_line_invalid")
        m = BILL_RE.match(line)
        if m:
            qty, rate = int(m.group(2)), int(m.group(3))
            name = m.group(1).strip(" ,:-")
            if not (1 <= qty <= 1000 and 1 <= rate <= 100000) or not any(ch.isalpha() for ch in name):
                raise ValueError("bill_line_invalid")
            items.append({"name": name.title() if name.isascii() else name, "qty": qty, "rate": rate})
            continue
        if re.search(r"[x×*]", line): raise ValueError("bill_line_invalid")
        m = BILL_RE2.match(line)
        if m:
            rate = int(m.group(2)); name = m.group(1).strip(" ,:-")
            if not (1 <= rate <= 100000) or not any(ch.isalpha() for ch in name):
                raise ValueError("bill_line_invalid")
            items.append({"name": name.title() if name.isascii() else name, "qty": 1, "rate": rate})
            continue
        raise ValueError("bill_line_invalid")
    if not items: raise ValueError("bill_empty")
    return {"items": items, "skipped": skipped,
            "total": sum(i["qty"] * i["rate"] for i in items),
            "note": "Parsed from shopkeeper-confirmed lines; photo OCR is not claimed."}

def add_bill(state, text, request_id=None):
    """Idempotent: repeating the same request_id (double-click/retry) returns
    the first result without adding stock twice."""
    if request_id is not None and not isinstance(request_id, str):
        raise ValueError("bad_request")
    seen = state.setdefault("bill_requests", {})
    if request_id and request_id in seen:
        return {**copy.deepcopy(seen[request_id]), "duplicate": True}
    parsed = parse_bill(text); added = []
    for i in parsed["items"]:
        key = i["name"].lower().split()[0]
        sku_alias = (BILL_ALIASES.get(i["name"].strip()) or BILL_ALIASES.get(i["name"].strip().split()[0])
                     or BILL_ALIASES.get(key))
        it = next((x for x in state["inventory"] if x["sku"] == sku_alias), None) or \
             next((x for x in state["inventory"] if key in x["name"].lower()), None)
        if it:
            if it["stock"] + i["qty"] > 10000: raise ValueError("stock_range")
            it["stock"] += i["qty"]
            added.append({"name": it["name"], "sku": it["sku"], "qty": i["qty"], "stock_now": it["stock"]})
        else:
            sku = re.sub(r"[^a-z0-9]+", "", i["name"].lower())[:12] or _next_id(state, "item")
            if any(x["sku"] == sku for x in state["inventory"]): sku = _next_id(state, "item")
            state["inventory"].append({"sku": sku, "name": i["name"], "stock": i["qty"],
                "daily_sale": 1.0, "cost": i["rate"], "price": round(i["rate"] * 1.15), "expiry_days": 90})
            added.append({"name": i["name"], "sku": sku, "qty": i["qty"], "stock_now": i["qty"]})
    log(state, f"Bill helper added {len(added)} item line(s), total {parsed['total']} (shopkeeper-confirmed, no OCR claimed).",
        "log_bill", {"count": len(added), "amount": parsed["total"]})
    result = {**parsed, "added": added, "duplicate": False}
    if request_id: seen[request_id] = copy.deepcopy(result)
    return result

LANGS = {"en":"en-IN","hi":"hi-IN","te":"te-IN","ta":"ta-IN","bn":"bn-IN","mr":"mr-IN"}  # English primary
# Bill item names in any of the six languages (plus spoken Hinglish) -> sku,
# so a bill typed in the shopkeeper's own language tops up the right row.
BILL_ALIASES = {"आटा":"flour10","चावल":"rice25","तेल":"oil1","चीनी":"sugar","दूध":"milk","ब्रेड":"bread","बिस्कुट":"biscuit","नमकीन":"snack",
 "పిండి":"flour10","బియ్యం":"rice25","నూనె":"oil1","చక్కెర":"sugar","పాలు":"milk","బ్రెడ్":"bread","బిస్కెట్":"biscuit","నమ్కీన్":"snack",
 "மாவு":"flour10","அரிசி":"rice25","எண்ணெய்":"oil1","சர்க்கரை":"sugar","பால்":"milk","ரொட்டி":"bread","பிஸ்கட்":"biscuit","நம்கீன்":"snack",
 "আটা":"flour10","চাল":"rice25","তেল":"oil1","চিনি":"sugar","দুধ":"milk","পাউরুটি":"bread","বিস্কুট":"biscuit","নমকিন":"snack",
 "पीठ":"flour10","तांदूळ":"rice25","साखर":"sugar","बिस्कीट":"biscuit",
 "flour":"flour10","atta":"flour10","rice":"rice25","chawal":"rice25","oil":"oil1","tel":"oil1",
 "sugar":"sugar","chini":"sugar","cheeni":"sugar","milk":"milk","doodh":"milk","bread":"bread",
 "biscuit":"biscuit","namkeen":"snack","savoury":"snack"}
NAME_LOC = {  # proper nouns in each script, so no Latin leaks into a native UI
 "hi":{"Ramesh Gupta":"रमेश गुप्ता","Sunita Devi":"सुनीता देवी","Imran Sheikh":"इमरान शेख","Priya Nair":"प्रिया नायर","Mohan Yadav":"मोहन यादव","Kavita Singh":"कविता सिंह"},
 "te":{"Ramesh Gupta":"రమేష్ గుప్తా","Sunita Devi":"సునీత దేవి","Imran Sheikh":"ఇమ్రాన్ షేక్","Priya Nair":"ప్రియ నాయర్","Mohan Yadav":"మోహన్ యాదవ్","Kavita Singh":"కవిత సింగ్"},
 "ta":{"Ramesh Gupta":"ரமேஷ் குப்தா","Sunita Devi":"சுனிதா தேவி","Imran Sheikh":"இம்ரான் ஷேக்","Priya Nair":"பிரியா நாயர்","Mohan Yadav":"மோகன் யாதவ்","Kavita Singh":"கவிதா சிங்"},
 "bn":{"Ramesh Gupta":"রমেশ গুপ্ত","Sunita Devi":"সুনীতা দেবী","Imran Sheikh":"ইমরান শেখ","Priya Nair":"প্রিয়া নায়ার","Mohan Yadav":"মোহন যাদব","Kavita Singh":"কবিতা সিং"},
 "mr":{"Ramesh Gupta":"रमेश गुप्ता","Sunita Devi":"सुनीता देवी","Imran Sheikh":"इम्रान शेख","Priya Nair":"प्रिया नायर","Mohan Yadav":"मोहन यादव","Kavita Singh":"कविता सिंह"}}
def loc_name(name, lang): return NAME_LOC.get(lang, {}).get(name, name)
ITEM_LOC = {
 "hi":{"Flour":"आटा","Rice 25kg":"चावल 25 किलो","Oil (1L)":"तेल (1 लीटर)","Sugar":"चीनी","Milk 500ml":"दूध 500 मि.ली.","Bread":"ब्रेड","Biscuit pack (slow)":"बिस्कुट पैकेट (धीमा)","Savoury snack (slow)":"नमकीन (धीमा)"},
 "te":{"Flour":"పిండి","Rice 25kg":"బియ్యం 25 కిలో","Oil (1L)":"నూనె (1 లీటర్)","Sugar":"చక్కెర","Milk 500ml":"పాలు 500 మి.లీ.","Bread":"బ్రెడ్","Biscuit pack (slow)":"బిస్కెట్ ప్యాకెట్ (నెమ్మది)","Savoury snack (slow)":"నమ్కీన్ (నెమ్మది)"},
 "ta":{"Flour":"மாவு","Rice 25kg":"அரிசி 25 கிலோ","Oil (1L)":"எண்ணெய் (1 லிட்டர்)","Sugar":"சர்க்கரை","Milk 500ml":"பால் 500 மி.லி.","Bread":"ரொட்டி","Biscuit pack (slow)":"பிஸ்கட் பாக்கெட் (மெதுவாக)","Savoury snack (slow)":"நம்கீன் (மெதுவாக)"},
 "bn":{"Flour":"আটা","Rice 25kg":"চাল 25 কেজি","Oil (1L)":"তেল (1 লিটার)","Sugar":"চিনি","Milk 500ml":"দুধ 500 মি.লি.","Bread":"পাউরুটি","Biscuit pack (slow)":"বিস্কুট প্যাকেট (ধীর)","Savoury snack (slow)":"নমকিন (ধীর)"},
 "mr":{"Flour":"पीठ","Rice 25kg":"तांदूळ 25 किलो","Oil (1L)":"तेल (1 लिटर)","Sugar":"साखर","Milk 500ml":"दूध 500 मि.ली.","Bread":"ब्रेड","Biscuit pack (slow)":"बिस्कीट पॅकेट (हळू)","Savoury snack (slow)":"नमकीन (हळू)"}}
def loc_item(name, lang): return ITEM_LOC.get(lang, {}).get(name, name)

def loc_reply(intent, lang, brief, data, budget):
    """Spoken-style reply fully in the selected language (native script for
    native languages, plain English for English — no Hinglish anywhere)."""
    k, s = brief["kpis"], brief["sales"]
    # One truth: credit grouped by customer (Mohan once, his total), and
    # low stock split exactly as home shows it — order-now vs running low.
    top = ", ".join(f"{loc_name(g['customer'], lang)} ₹{g['total']}"
                    for g in brief.get("credit_customers", []))
    low = [x for x in brief["stock"] if x["status"].startswith("reorder")]
    now_items = [x for x in low if x["status"] == "reorder-now"]
    soon_items = [x for x in low if x["status"] != "reorder-now"]
    now_s = ", ".join(f"{loc_item(x['name'], lang)} {x['stock']}" for x in now_items)
    soon_s = ", ".join(f"{loc_item(x['name'], lang)} {x['stock']}" for x in soon_items)
    now_n, soon_n, low_n = len(now_items), len(soon_items), len(low)
    plan = brief["reorder"]
    T = {
 "hi":{"credit_list":f"कुल ₹{k['open_credit']} उधार बाकी है, ₹{k['overdue']} समय से ऊपर है। ग्राहक के हिसाब से: {top}।",
  "low_stock":f"अभी मंगाने वाले {now_n}: {now_s}। और कम होते {soon_n} (कुल {low_n} कम): {soon_s}। ₹{budget} बजट में ₹{plan['spent']} का सामान मंगाना ठीक रहेगा।",
  "sales":f"आज की बिक्री ₹{s['today']} है, कल से {s['change_pct']}% ज़्यादा, {s['orders_today']} ऑर्डर। उधार ₹{k['open_credit']} बाकी है।",
  "festival_tip":"दिवाली आ रही है — चीनी, दूध और मिठाई का स्टॉक बढ़ा लीजिए।",
  "reminder":"{name} के लिए संदेश तैयार है। आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।",
  "reminder_none":"अभी कोई संदेश ज़रूरी नहीं है।",
  "add_credit":"लिखा गया: {name} का ₹{amt} उधार, {due} तक।",
  "help":"Say: Ramesh has taken 500 credit, Ramesh paid 200, add 500 to sales, add 10 sugar stock, or ask today's sales, low stock, credit book."},
 "te":{"credit_list":f"మొత్తం ₹{k['open_credit']} అప్పు బాకీ ఉంది, ₹{k['overdue']} గడువు దాటింది. వినియోగదారుల వారీగా: {top}.",
  "low_stock":f"ఇప్పుడే తెప్పించాల్సినవి {now_n}: {now_s}. తక్కువవుతున్నవి మరో {soon_n} (మొత్తం {low_n} తక్కువ): {soon_s}. ₹{budget} బడ్జెట్‌లో ₹{plan['spent']} సరుకు తెప్పించడం మంచిది.",
  "sales":f"ఈరోజు అమ్మకాలు ₹{s['today']}, నిన్నటి కంటే {s['change_pct']}% ఎక్కువ, {s['orders_today']} ఆర్డర్లు. అప్పు ₹{k['open_credit']} బాకీ ఉంది.",
  "festival_tip":"దీపావళి వస్తోంది — చక్కెర, పాలు, స్వీట్ల స్టాక్ పెంచండి.",
  "reminder":"{name} కోసం సందేశం సిద్ధంగా ఉంది. మీ అనుమతి లేకుండా ఏదీ పంపబడదు.",
  "reminder_none":"ఇప్పుడు ఏ సందేశం అవసరం లేదు.",
  "add_credit":"రాశాను: {name} అప్పు ₹{amt}, {due} వరకు.",
  "help":"చెప్పండి: ‘ఈరోజు అమ్మకాలు’, ‘తక్కువ స్టాక్’, ‘అప్పు ఖాతా’, లేదా ‘రమేష్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు’."},
 "ta":{"credit_list":f"மொத்தம் ₹{k['open_credit']} கடன் பாக்கி உள்ளது, ₹{k['overdue']} காலம் கடந்தது. வாடிக்கையாளர் வாரியாக: {top}.",
  "low_stock":f"இப்போதே வாங்க வேண்டியவை {now_n}: {now_s}. குறைந்து வருபவை மேலும் {soon_n} (மொத்தம் {low_n} குறைவு): {soon_s}. ₹{budget} பட்ஜெட்டில் ₹{plan['spent']} சரக்கு வாங்குவது நல்லது.",
  "sales":f"இன்றைய விற்பனை ₹{s['today']}, நேற்றை விட {s['change_pct']}% அதிகம், {s['orders_today']} ஆர்டர்கள். கடன் ₹{k['open_credit']} பாக்கி உள்ளது.",
  "festival_tip":"தீபாவளி வருகிறது — சர்க்கரை, பால், இனிப்பு இருப்பை அதிகரிக்கவும்.",
  "reminder":"{name} க்கான செய்தி தயாராக உள்ளது. உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.",
  "reminder_none":"இப்போது எந்த செய்தியும் தேவையில்லை.",
  "add_credit":"பதிவு செய்தேன்: {name} கடன் ₹{amt}, {due} வரை.",
  "help":"சொல்லுங்கள்: ‘இன்றைய விற்பனை’, ‘குறைந்த இருப்பு’, ‘கடன் கணக்கு’, அல்லது ‘ரமேஷ் 450 மாவு எடுத்தார், 5 நாளில் தருவார்’."},
 "bn":{"credit_list":f"মোট ₹{k['open_credit']} ধার বাকি আছে, ₹{k['overdue']} সময় পেরিয়েছে। গ্রাহক অনুযায়ী: {top}।",
  "low_stock":f"এখনই আনতে হবে {now_n}টি: {now_s}। আরও কমছে {soon_n}টি (মোট {low_n}টি কম): {soon_s}। ₹{budget} বাজেটে ₹{plan['spent']} মাল আনা ঠিক হবে।",
  "sales":f"আজকের বিক্রি ₹{s['today']}, গতকালের চেয়ে {s['change_pct']}% বেশি, {s['orders_today']} অর্ডার। ধার ₹{k['open_credit']} বাকি আছে।",
  "festival_tip":"দীপাবলি আসছে — চিনি, দুধ ও মিষ্টির মজুত বাড়ান।",
  "reminder":"{name}-এর জন্য বার্তা তৈরি। আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।",
  "reminder_none":"এখন কোনো বার্তা দরকার নেই।",
  "add_credit":"লিখলাম: {name}-এর ধার ₹{amt}, {due} পর্যন্ত।",
  "help":"বলুন: ‘আজকের বিক্রি’, ‘কম মজুত’, ‘ধারের খাতা’, বা ‘রমেশ 450 টাকার আটা নিয়েছে, 5 দিনে দেবে’।"},
 "mr":{"credit_list":f"एकूण ₹{k['open_credit']} उधारी बाकी आहे, ₹{k['overdue']} मुदत संपलेली आहे. ग्राहकानुसार: {top}.",
  "low_stock":f"आत्ताच मागवायचे {now_n}: {now_s}. आणखी कमी होत असलेले {soon_n} (एकूण {low_n} कमी): {soon_s}. ₹{budget} बजेटमध्ये ₹{plan['spent']} माल मागवणे योग्य राहील.",
  "sales":f"आजची विक्री ₹{s['today']} आहे, कालपेक्षा {s['change_pct']}% जास्त, {s['orders_today']} ऑर्डर. उधारी ₹{k['open_credit']} बाकी आहे.",
  "festival_tip":"दिवाळी येत आहे — साखर, दूध आणि मिठाईचा साठा वाढवा.",
  "reminder":"{name} साठी संदेश तयार आहे. तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.",
  "reminder_none":"आत्ता कोणताही संदेश गरजेचा नाही.",
  "add_credit":"लिहिले: {name} ची उधारी ₹{amt}, {due} पर्यंत.",
  "help":"म्हणा: ‘आजची विक्री’, ‘कमी साठा’, ‘उधारी खाते’, किंवा ‘रमेशने 450 चे पीठ घेतले, 5 दिवसांत देईल’."},
 "en":{"credit_list":f"Total credit due is ₹{k['open_credit']}, ₹{k['overdue']} overdue. By customer: {top}.",
  "low_stock":f"{now_n} to order now: {now_s}. {soon_n} more running low ({low_n} low in all): {soon_s}. Ordering ₹{plan['spent']} of stock fits the ₹{budget} budget.",
  "sales":f"Today's sales are ₹{s['today']}, {s['change_pct']}% more than yesterday, {s['orders_today']} orders. Credit due is ₹{k['open_credit']}.",
  "festival_tip":"Diwali is coming — stock up on sugar, milk and sweets.",
  "reminder":"A message for {name} is ready. Nothing will be sent without your approval.",
  "reminder_none":"No message is needed right now.",
  "add_credit":"Written: ₹{amt} credit for {name}, due by {due}.",
  "help":"Say: 'today's sales', 'low stock', 'credit book', or 'Ramesh took flour for 450, will pay in 5 days'."}}
    tpl = T.get(lang, T["en"]).get(intent)
    if tpl is None: return None
    if intent == "reminder":
        r = data.get("risk")
        if not r: return T.get(lang, T["en"])["reminder_none"]
        return tpl.format(name=loc_name(r["customer"], lang))
    if intent == "add_credit":
        return tpl.format(name=loc_name(data["customer"], lang), amt=data["entry"]["amount"], due=data["entry"]["due"])
    return tpl

# ================= KM-VOICE-ACTIONS-v3 2026-12-24 =================
# Live voice actions, mirrored in demo-engine.js: natural talk (English,
# Hinglish, Hindi script) really changes the shop — credit written,
# payment taken, sale/order/stock updated, questions answered with the
# real new numbers. Missing amount/name is asked as a follow-up and the
# pending slot is remembered in state. Undo reverses the last voice
# action. Replies are fully in the chosen language. Reminder drafts
# still need human approval and are never auto-sent.
VERSION = "KM-VOICE-ACTIONS-v3 2026-12-24"
_LI = {"hi": 0, "te": 1, "ta": 2, "bn": 3, "mr": 4, "en": 5}
_R2_EXTRA = {'askCreditNameOnly': ['ठीक है — उधार किसके नाम लिखूँ? नाम बोलिए।', 'సరే — అప్పు ఎవరి పేరు మీద రాయాలి? పేరు చెప్పండి.', 'சரி — கடனை யார் பெயரில் பதிவு செய்ய வேண்டும்? பெயரைச் சொல்லுங்கள்.', 'ঠিক আছে — ধার কার নামে লিখব? নাম বলুন।', 'ठीक आहे — उधारी कोणाच्या नावावर लिहू? नाव सांगा.', 'Sure — whose name should I write the credit under? Say the name.'], 'askRepayNameOnly': ['ठीक है — भुगतान किसने दिया? नाम बोलिए।', 'సరే — చెల్లింపు ఎవరు ఇచ్చారు? పేరు చెప్పండి.', 'சரி — பணம் கொடுத்தவர் யார்? பெயரைச் சொல்லுங்கள்.', 'ঠিক আছে — পরিশোধ কে দিলেন? নাম বলুন।', 'ठीक आहे — पैसे कोणी दिले? नाव सांगा.', 'Sure — who made the payment? Say the name.'], 'askSurname': ['एक बात — {existing} वाले हैं, या नए {newname} हैं? सिर्फ़ उपनाम बोलिए, या कहिए नया। अभी कुछ नहीं लिखा है।', 'ఒకటి చెప్పండి — {existing} గారా, లేదా కొత్త {newname} గారా? ఇంటిపేరు మాత్రమే చెప్పండి, లేదా కొత్త అని చెప్పండి. ఇంకా ఏదీ రాయలేదు.', 'ஒன்று சொல்லுங்கள் — {existing} அவர்களா, அல்லது புதிய {newname} அவர்களா? குடும்பப் பெயரை மட்டும் சொல்லுங்கள், அல்லது புதிய என்று சொல்லுங்கள். இன்னும் எதுவும் பதிவு செய்யவில்லை.', 'একটি কথা — {existing} তিনি, নাকি নতুন {newname}? শুধু পদবি বলুন, বা বলুন নতুন। এখনো কিছু লিখিনি।', 'एक सांगा — {existing} आहेत, की नवीन {newname} आहेत? फक्त आडनाव सांगा, किंवा म्हणा नवीन. अजून काही लिहिले नाही.', 'Just to check — is this {existing}, or a new {newname}? Say just the surname, or say new. Nothing is written yet.'], 'badAmount': ['वह रकम ठीक नहीं है, इसलिए कुछ नहीं लिखा। सही रकम बोलिए, जैसे 500।', 'ఆ మొత్తం సరైనది కాదు, కాబట్టి ఏదీ రాయలేదు. సరైన మొత్తం చెప్పండి, ఉదాహరణకు 500.', 'அந்தத் தொகை சரியல்ல, எனவே எதுவும் பதிவு செய்யவில்லை. சரியான தொகையைச் சொல்லுங்கள், உதாரணமாக 500.', 'ওই পরিমাণ ঠিক নয়, তাই কিছু লিখিনি। সঠিক পরিমাণ বলুন, যেমন 500।', 'ती रक्कम बरोबर नाही, त्यामुळे काही लिहिले नाही. बरोबर रक्कम सांगा, जसे 500.', 'That amount is not right, so I have not written anything. Say the correct amount, like 500.'], 'reminderTotal': ['{name} का कुल {amt} बाकी है। {draft} वाली प्रविष्टि के लिए संदेश का मसौदा तैयार है। यह सिर्फ़ मसौदा है — आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।', '{name} మొత్తం బాకీ {amt}. {draft} నమోదు కోసం సందేశ ముసాయిదా సిద్ధంగా ఉంది. ఇది ముసాయిదా మాత్రమే — మీ అనుమతి లేకుండా ఏదీ పంపబడదు.', '{name} மொத்த பாக்கி {amt}. {draft} பதிவுக்கான செய்தி வரைவு தயாராக உள்ளது. இது வரைவு மட்டுமே — உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.', '{name}-এর মোট বাকি {amt}। {draft}-এর খাতার জন্য বার্তার খসড়া তৈরি। এটি শুধু খসড়া — আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।', '{name} चे एकूण {amt} बाकी आहे. {draft} च्या नोंदीसाठी संदेशाचा मसुदा तयार आहे. हा फक्त मसुदा आहे — तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.', '{name} owes {amt} in total. A reminder draft is ready for the {draft} entry. It is only a draft — nothing will be sent without your approval.'], 'reorderMarkedTruth': ['हो गया। मंगाने के लिए लिख दिया: अभी मंगाने वाले {now} ({nowItems}); और कम होते {soon} ({soonItems}) — कुल {total}। अभी कुछ मंगाया नहीं है — पहले आपकी मंज़ूरी चाहिए।', 'అయింది. తెప్పించడానికి రాశాను: ఇప్పుడే తెప్పించాల్సినవి {now} ({nowItems}); తక్కువవుతున్నవి మరో {soon} ({soonItems}) — మొత్తం {total}. ఇంకా ఏదీ తెప్పించలేదు — ముందు మీ అనుమతి కావాలి.', 'முடிந்தது. வாங்குவதற்கு பதிவு செய்தேன்: இப்போதே வாங்க வேண்டியவை {now} ({nowItems}); குறைந்து வருபவை மேலும் {soon} ({soonItems}) — மொத்தம் {total}. இன்னும் எதுவும் வாங்கவில்லை — முதலில் உங்கள் அனுமதி வேண்டும்.', 'হয়ে গেছে। আনার জন্য লিখলাম: এখনই আনতে হবে {now}টি ({nowItems}); আরও কমছে {soon}টি ({soonItems}) — মোট {total}টি। এখনো কিছু আনাইনি — আগে আপনার অনুমতি চাই।', 'झाले. मागवण्यासाठी लिहिले: आत्ताच मागवायचे {now} ({nowItems}); आणखी कमी होत असलेले {soon} ({soonItems}) — एकूण {total}. अजून काही मागवले नाही — आधी तुमची मंजुरी हवी.', 'Done. Marked for ordering: {now} to order now ({nowItems}); {soon} more running low ({soonItems}) — {total} in all. Nothing is ordered yet — your approval comes first.']}
_R2 = {'addedBal': ['हो गया। {name} का {amt} उधार लिख दिया। अब {name} का कुल {bal} बाकी है। {due} तक देना है।', 'అయింది. {name} అప్పు {amt} రాశాను. ఇప్పుడు {name} మొత్తం బాకీ {bal}. {due} వరకు ఇవ్వాలి.', 'முடிந்தது. {name} கடன் {amt} பதிவு செய்தேன். இப்போது {name} மொத்த பாக்கி {bal}. {due} வரை தர வேண்டும்.', 'হয়ে গেছে। {name}-এর ধার {amt} লিখলাম। এখন {name}-এর মোট বাকি {bal}। {due} পর্যন্ত দিতে হবে।', 'झाले. {name} ची उधारी {amt} लिहिली. आता {name} चे एकूण {bal} बाकी आहे. {due} पर्यंत द्यायचे आहे.', 'Done. Added {amt} credit for {name}. {name} now owes {bal} in total, due by {due}.'], 'askCreditAmount': ['ठीक है — {name} का कितना उधार लिखूँ? रकम बोलिए, जैसे 500।', 'సరే — {name} అప్పు ఎంత రాయాలి? మొత్తం చెప్పండి, ఉదాహరణకు 500.', 'சரி — {name} கடன் எவ்வளவு பதிவு செய்ய வேண்டும்? தொகையைச் சொல்லுங்கள், உதாரணமாக 500.', 'ঠিক আছে — {name}-এর ধার কত লিখব? পরিমাণ বলুন, যেমন 500।', 'ठीक आहे — {name} ची उधारी किती लिहू? रक्कम सांगा, जसे 500.', 'Sure — how much credit for {name}? Say the amount, like 500.'], 'askCreditName': ['ठीक है — {amt} उधार किसके नाम लिखूँ?', 'సరే — {amt} అప్పు ఎవరి పేరు మీద రాయాలి?', 'சரி — {amt} கடனை யார் பெயரில் பதிவு செய்ய வேண்டும்?', 'ঠিক আছে — {amt} ধার কার নামে লিখব?', 'ठीक आहे — {amt} उधारी कोणाच्या नावावर लिहू?', 'Sure — whose name should I write {amt} credit under?'], 'askRepayAmount': ['ठीक है — {name} ने कितने रुपये दिए? रकम बोलिए, या कहिए पूरा।', 'సరే — {name} ఎంత ఇచ్చారు? మొత్తం చెప్పండి, లేదా మొత్తం అని చెప్పండి.', 'சரி — {name} எவ்வளவு கொடுத்தார்? தொகையைச் சொல்லுங்கள், அல்லது முழுவதும் என்று சொல்லுங்கள்.', 'ঠিক আছে — {name} কত দিলেন? পরিমাণ বলুন, বা বলুন পুরোটা।', 'ठीक आहे — {name} ने किती रुपये दिले? रक्कम सांगा, किंवा म्हणा पूर्ण.', 'Sure — how much did {name} pay? Say the amount, or say full.'], 'askRepayName': ['ठीक है — {amt} किसने दिए? नाम बोलिए।', 'సరే — {amt} ఎవరు ఇచ్చారు? పేరు చెప్పండి.', 'சரி — {amt} யார் கொடுத்தார்? பெயரைச் சொல்லுங்கள்.', 'ঠিক আছে — {amt} কে দিলেন? নাম বলুন।', 'ठीक आहे — {amt} कोणी दिले? नाव सांगा.', 'Sure — who paid {amt}? Say the name.'], 'askSaleAmount': ['ठीक है — बिक्री कितनी जोड़ूँ? रकम बोलिए, जैसे 500।', 'సరే — అమ్మకాలు ఎంత కలపాలి? మొత్తం చెప్పండి, ఉదాహరణకు 500.', 'சரி — விற்பனை எவ்வளவு சேர்க்க வேண்டும்? தொகையைச் சொல்லுங்கள், உதாரணமாக 500.', 'ঠিক আছে — বিক্রি কত যোগ করব? পরিমাণ বলুন, যেমন 500।', 'ठीक आहे — विक्री किती जोडू? रक्कम सांगा, जसे 500.', 'Sure — how much sale should I add? Say the amount, like 500.'], 'askOrderName': ['ठीक है — ऑर्डर किसके लिए है? नाम बोलिए।', 'సరే — ఆర్డర్ ఎవరి కోసం? పేరు చెప్పండి.', 'சரி — ஆர்டர் யாருக்காக? பெயரைச் சொல்லுங்கள்.', 'ঠিক আছে — অর্ডার কার জন্য? নাম বলুন।', 'ठीक आहे — ऑर्डर कोणासाठी आहे? नाव सांगा.', 'Sure — who is the order for? Say the name.'], 'askOrderItem': ['ठीक है — {name} के ऑर्डर में क्या है?', 'సరే — {name} ఆర్డర్\u200cలో ఏముంది?', 'சரி — {name} ஆர்டரில் என்ன உள்ளது?', 'ঠিক আছে — {name}-এর অর্ডারে কী আছে?', 'ठीक आहे — {name} च्या ऑर्डरमध्ये काय आहे?', "Sure — what is in {name}'s order?"], 'askOrderAmount': ['ठीक है — {name} के ऑर्डर की रकम कितनी है?', 'సరే — {name} ఆర్డర్ మొత్తం ఎంత?', 'சரி — {name} ஆர்டர் தொகை எவ்வளவு?', 'ঠিক আছে — {name}-এর অর্ডারের পরিমাণ কত?', 'ठीक आहे — {name} च्या ऑर्डरची रक्कम किती आहे?', "Sure — what is the amount for {name}'s order?"], 'askStockQty': ['ठीक है — {item} कितना बदलूँ? संख्या बोलिए।', 'సరే — {item} ఎంత మార్చాలి? సంఖ్య చెప్పండి.', 'சரி — {item} எவ்வளவு மாற்ற வேண்டும்? எண்ணைச் சொல்லுங்கள்.', 'ঠিক আছে — {item} কত বদলাব? সংখ্যা বলুন।', 'ठीक आहे — {item} किती बदलू? संख्या सांगा.', 'Sure — by how much should I change {item}? Say the number.'], 'askStockItem': ['ठीक है — किस सामान का स्टॉक बदलूँ? नाम बोलिए।', 'సరే — ఏ సరుకు స్టాక్ మార్చాలి? పేరు చెప్పండి.', 'சரி — எந்தப் பொருளின் இருப்பை மாற்ற வேண்டும்? பெயரைச் சொல்லுங்கள்.', 'ঠিক আছে — কোন জিনিসের মজুত বদলাব? নাম বলুন।', 'ठीक आहे — कोणत्या मालाचा साठा बदलू? नाव सांगा.', "Sure — which item's stock should I change? Say the name."], 'askWhich': ['कौन से वाले? {names} — पूरा नाम बोलिए।', 'ఎవరు? {names} — పూర్తి పేరు చెప్పండి.', 'யார்? {names} — முழுப் பெயரைச் சொல்லுங்கள்.', 'কোন জন? {names} — পুরো নাম বলুন।', 'कोणते? {names} — पूर्ण नाव सांगा.', 'Which one? {names} — say the full name.'], 'repaid': ['हो गया। {name} से {amt} मिल गए। अब {name} का {bal} बाकी है।', 'అయింది. {name} నుండి {amt} వచ్చాయి. ఇప్పుడు {name} బాకీ {bal}.', 'முடிந்தது. {name} இடமிருந்து {amt} வந்தது. இப்போது {name} பாக்கி {bal}.', 'হয়ে গেছে। {name}-এর কাছ থেকে {amt} পেয়েছি। এখন {name}-এর বাকি {bal}।', 'झाले. {name} कडून {amt} मिळाले. आता {name} चे {bal} बाकी आहे.', 'Done. {name} paid {amt}. {name} now owes {bal}.'], 'repaidClear': ['हो गया। {name} से {amt} मिल गए। अब {name} का हिसाब पूरा साफ़ है।', 'అయింది. {name} నుండి {amt} వచ్చాయి. ఇప్పుడు {name} ఖాతా పూర్తిగా తీరింది.', 'முடிந்தது. {name} இடமிருந்து {amt} வந்தது. இப்போது {name} கணக்கு முழுவதும் தீர்ந்தது.', 'হয়ে গেছে। {name}-এর কাছ থেকে {amt} পেয়েছি। এখন {name}-এর হিসাব পুরো পরিষ্কার।', 'झाले. {name} कडून {amt} मिळाले. आता {name} चा हिशेब पूर्ण साफ आहे.', "Done. {name} paid {amt}. {name}'s account is now fully clear."], 'repayNone': ['{name} का कोई उधार बाकी नहीं है, इसलिए कुछ लेना नहीं है।', '{name} కు అప్పు బాకీ లేదు, కాబట్టి తీసుకోవాల్సింది ఏమీ లేదు.', '{name} க்கு கடன் பாக்கி இல்லை, எனவே எதுவும் வாங்க வேண்டியதில்லை.', '{name}-এর কোনো ধার বাকি নেই, তাই কিছু নেওয়ার নেই।', '{name} ची उधारी बाकी नाही, त्यामुळे काही घ्यायचे नाही.', '{name} has no credit due, so there is nothing to collect.'], 'repayOver': ['{name} का सिर्फ़ {bal} बाकी है, इसलिए {amt} नहीं लिया। सही रकम बोलिए।', '{name} బాకీ కేవలం {bal} మాత్రమే, కాబట్టి {amt} తీసుకోలేదు. సరైన మొత్తం చెప్పండి.', '{name} பாக்கி வெறும் {bal} மட்டுமே, எனவே {amt} எடுக்கவில்லை. சரியான தொகையைச் சொல்லுங்கள்.', '{name}-এর শুধু {bal} বাকি আছে, তাই {amt} নিইনি। সঠিক পরিমাণ বলুন।', '{name} चे फक्त {bal} बाकी आहे, त्यामुळे {amt} घेतले नाही. बरोबर रक्कम सांगा.', '{name} only owes {bal}, so I have not taken {amt}. Say the right amount.'], 'balance': ['{name} का कुल {bal} बाकी है। पूरी दुकान का उधार {due} है।', '{name} మొత్తం బాకీ {bal}. దుకాణం మొత్తం అప్పు {due}.', '{name} மொத்த பாக்கி {bal}. கடையின் மொத்த கடன் {due}.', '{name}-এর মোট বাকি {bal}। পুরো দোকানের ধার {due}।', '{name} चे एकूण {bal} बाकी आहे. दुकानाची एकूण उधारी {due} आहे.', '{name} owes {bal} in total. Total credit due in the shop is {due}.'], 'balanceNone': ['{name} का कोई उधार बाकी नहीं है। हिसाब साफ़ है।', '{name} కు అప్పు బాకీ లేదు. ఖాతా తీరింది.', '{name} க்கு கடன் பாக்கி இல்லை. கணக்கு தீர்ந்தது.', '{name}-এর কোনো ধার বাকি নেই। হিসাব পরিষ্কার।', '{name} ची उधारी बाकी नाही. हिशेब साफ आहे.', '{name} has no credit due. The account is clear.'], 'saleAdded': ['हो गया। आज की बिक्री में {amt} जुड़ गए। अब आज की कुल बिक्री {total} है, {n} ऑर्डर।', 'అయింది. ఈరోజు అమ్మకాలకు {amt} కలిశాయి. ఇప్పుడు ఈరోజు మొత్తం అమ్మకాలు {total}, {n} ఆర్డర్లు.', 'முடிந்தது. இன்றைய விற்பனையில் {amt} சேர்ந்தது. இப்போது இன்றைய மொத்த விற்பனை {total}, {n} ஆர்டர்கள்.', 'হয়ে গেছে। আজকের বিক্রিতে {amt} যোগ হয়েছে। এখন আজকের মোট বিক্রি {total}, {n} অর্ডার।', 'झाले. आजच्या विक्रीत {amt} जोडले. आता आजची एकूण विक्री {total} आहे, {n} ऑर्डर.', "Done. Added {amt} to today's sales. Today's total is now {total} from {n} orders."], 'orderAdded': ['हो गया। {name} का नया ऑर्डर लिख दिया: {item}, {amt}। अब {pending} ऑर्डर बाकी हैं।', 'అయింది. {name} కొత్త ఆర్డర్ రాశాను: {item}, {amt}. ఇప్పుడు {pending} ఆర్డర్లు బాకీ ఉన్నాయి.', 'முடிந்தது. {name} புதிய ஆர்டர் பதிவு செய்தேன்: {item}, {amt}. இப்போது {pending} ஆர்டர்கள் பாக்கி உள்ளன.', 'হয়ে গেছে। {name}-এর নতুন অর্ডার লিখলাম: {item}, {amt}। এখন {pending} অর্ডার বাকি আছে।', 'झाले. {name} ची नवीन ऑर्डर लिहिली: {item}, {amt}. आता {pending} ऑर्डर बाकी आहेत.', 'Done. New order for {name}: {item}, {amt}. {pending} orders are waiting now.'], 'ordersQuery': ['{pending} ऑर्डर बाकी हैं: {list}।', '{pending} ఆర్డర్లు బాకీ ఉన్నాయి: {list}.', '{pending} ஆர்டர்கள் பாக்கி உள்ளன: {list}.', '{pending} অর্ডার বাকি আছে: {list}।', '{pending} ऑर्डर बाकी आहेत: {list}.', '{pending} orders are waiting: {list}.'], 'ordersNone': ['कोई ऑर्डर बाकी नहीं है। आज की बिक्री {total} है।', 'బాకీ ఆర్డర్లు లేవు. ఈరోజు అమ్మకాలు {total}.', 'பாக்கி ஆர்டர்கள் இல்லை. இன்றைய விற்பனை {total}.', 'কোনো অর্ডার বাকি নেই। আজকের বিক্রি {total}।', 'बाकी ऑर्डर नाहीत. आजची विक्री {total} आहे.', "No orders are waiting. Today's sales are {total}."], 'orderDelivered': ['हो गया। {name} का ऑर्डर पहुँच गया। आज की कुल बिक्री अब {total} है।', 'అయింది. {name} ఆర్డర్ చేరింది. ఈరోజు మొత్తం అమ్మకాలు ఇప్పుడు {total}.', 'முடிந்தது. {name} ஆர்டர் சேர்ந்தது. இன்றைய மொத்த விற்பனை இப்போது {total}.', 'হয়ে গেছে। {name}-এর অর্ডার পৌঁছে গেছে। আজকের মোট বিক্রি এখন {total}।', 'झाले. {name} ची ऑर्डर पोहोचली. आजची एकूण विक्री आता {total} आहे.', "Done. {name}'s order is delivered. Today's total sales are now {total}."], 'orderPacking': ['हो गया। {name} का ऑर्डर बँध रहा है।', 'అయింది. {name} ఆర్డర్ ప్యాక్ అవుతోంది.', 'முடிந்தது. {name} ஆர்டர் பேக் ஆகிறது.', 'হয়ে গেছে। {name}-এর অর্ডার বাঁধা হচ্ছে।', 'झाले. {name} ची ऑर्डर बांधली जात आहे.', "Done. {name}'s order is being packed."], 'orderCancelled': ['हो गया। {name} का ऑर्डर रद्द कर दिया।', 'అయింది. {name} ఆర్డర్ రద్దు చేశాను.', 'முடிந்தது. {name} ஆர்டர் ரத்து செய்தேன்.', 'হয়ে গেছে। {name}-এর অর্ডার বাতিল করলাম।', 'झाले. {name} ची ऑर्डर रद्द केली.', "Done. {name}'s order is cancelled."], 'orderNone': ['{name} का कोई बाकी ऑर्डर नहीं मिला।', '{name} బాకీ ఆర్డర్ కనబడలేదు.', '{name} பாக்கி ஆர்டர் கிடைக்கவில்லை.', '{name}-এর কোনো বাকি অর্ডার পাওয়া যায়নি।', '{name} ची बाकी ऑर्डर सापडली नाही.', 'I found no waiting order for {name}.'], 'stockNow': ['हो गया। {item} का स्टॉक अब {n} है।', 'అయింది. {item} స్టాక్ ఇప్పుడు {n}.', 'முடிந்தது. {item} இருப்பு இப்போது {n}.', 'হয়ে গেছে। {item}-এর মজুত এখন {n}।', 'झाले. {item} चा साठा आता {n} आहे.', 'Done. {item} stock is now {n}.'], 'stockIs': ['{item} का स्टॉक {n} बचा है।', '{item} స్టాక్ {n} మిగిలింది.', '{item} இருப்பு {n} மீதம் உள்ளது.', '{item}-এর মজুত {n} বাকি আছে।', '{item} चा साठा {n} शिल्लक आहे.', '{item} stock is {n} left.'], 'stockOver': ['{item} सिर्फ़ {n} बचा है, इसलिए उतना कम नहीं किया। सही संख्या बोलिए।', '{item} కేవలం {n} మాత్రమే మిగిలింది, కాబట్టి అంత తగ్గించలేదు. సరైన సంఖ్య చెప్పండి.', '{item} வெறும் {n} மட்டுமே மீதம் உள்ளது, எனவே அவ்வளவு குறைக்கவில்லை. சரியான எண்ணைச் சொல்லுங்கள்.', '{item} শুধু {n} বাকি আছে, তাই ততটা কমাইনি। সঠিক সংখ্যা বলুন।', '{item} फक्त {n} शिल्लक आहे, त्यामुळे तितके कमी केले नाही. बरोबर संख्या सांगा.', 'Only {n} of {item} is left, so I did not reduce that much. Say the right number.'], 'reorderMarked': ['हो गया। मंगाने के लिए लिख दिया: {items}। अभी कुछ मंगाया नहीं है — पहले आपकी मंज़ूरी चाहिए।', 'అయింది. తెప్పించడానికి రాశాను: {items}. ఇంకా ఏదీ తెప్పించలేదు — ముందు మీ అనుమతి కావాలి.', 'முடிந்தது. வாங்குவதற்கு பதிவு செய்தேன்: {items}. இன்னும் எதுவும் வாங்கவில்லை — முதலில் உங்கள் அனுமதி வேண்டும்.', 'হয়ে গেছে। আনার জন্য লিখলাম: {items}। এখনো কিছু আনাইনি — আগে আপনার অনুমতি চাই।', 'झाले. मागवण्यासाठी लिहिले: {items}. अजून काही मागवले नाही — आधी तुमची मंजुरी हवी.', 'Done. Marked for ordering: {items}. Nothing is ordered yet — your approval comes first.'], 'reorderNone': ['अभी कोई सामान कम नहीं है, इसलिए मंगाने की सूची खाली है।', 'ఇప్పుడు ఏ సరుకు తక్కువగా లేదు, కాబట్టి తెప్పించే జాబితా ఖాళీగా ఉంది.', 'இப்போது எந்தப் பொருளும் குறைவாக இல்லை, எனவே வாங்கும் பட்டியல் காலியாக உள்ளது.', 'এখন কোনো জিনিস কম নেই, তাই আনার তালিকা খালি।', 'आत्ता कोणताही माल कमी नाही, त्यामुळे मागवण्याची यादी रिकामी आहे.', 'Nothing is low right now, so the ordering list is empty.'], 'lowNone': ['अभी कोई सामान कम नहीं है। स्टॉक ठीक है।', 'ఇప్పుడు ఏ సరుకు తక్కువగా లేదు. స్టాక్ బాగుంది.', 'இப்போது எந்தப் பொருளும் குறைவாக இல்லை. இருப்பு நன்றாக உள்ளது.', 'এখন কোনো জিনিস কম নেই। মজুত ঠিক আছে।', 'आत्ता कोणताही माल कमी नाही. साठा ठीक आहे.', 'Nothing is low right now. Stock looks fine.'], 'creditNone': ['कोई उधार बाकी नहीं है। हिसाब साफ़ है।', 'అప్పు బాకీ ఏదీ లేదు. ఖాతా తీరింది.', 'கடன் பாக்கி எதுவும் இல்லை. கணக்கு தீர்ந்தது.', 'কোনো ধার বাকি নেই। হিসাব পরিষ্কার।', 'उधारी बाकी नाही. हिशेब साफ आहे.', 'No credit is due. The book is clear.'], 'reminderNamed': ['{name} के लिए {amt} का संदेश तैयार है। यह सिर्फ़ मसौदा है — आपकी मंज़ूरी के बिना कुछ नहीं भेजा जाएगा।', '{name} కోసం {amt} సందేశం సిద్ధంగా ఉంది. ఇది ముసాయిదా మాత్రమే — మీ అనుమతి లేకుండా ఏదీ పంపబడదు.', '{name} க்கு {amt} செய்தி தயாராக உள்ளது. இது வரைவு மட்டுமே — உங்கள் அனுமதி இல்லாமல் எதுவும் அனுப்பப்படாது.', '{name}-এর জন্য {amt}-এর বার্তা তৈরি। এটি শুধু খসড়া — আপনার অনুমতি ছাড়া কিছুই পাঠানো হবে না।', '{name} साठी {amt} चा संदेश तयार आहे. हा फक्त मसुदा आहे — तुमच्या मंजुरीशिवाय काहीही पाठवले जाणार नाही.', 'A message for {name} about {amt} is ready. It is only a draft — nothing will be sent without your approval.'], 'undoDone': ['हो गया। आखिरी बदलाव वापस ले लिया।', 'అయింది. చివరి మార్పు వెనక్కి తీసుకున్నాను.', 'முடிந்தது. கடைசி மாற்றத்தைத் திரும்பப் பெற்றேன்.', 'হয়ে গেছে। শেষ বদল ফিরিয়ে নিলাম।', 'झाले. शेवटचा बदल मागे घेतला.', 'Done. The last change is undone.'], 'undoNone': ['वापस लेने के लिए कोई बदलाव नहीं है।', 'వెనక్కి తీసుకోవడానికి మార్పు ఏదీ లేదు.', 'திரும்பப் பெற மாற்றம் எதுவும் இல்லை.', 'ফিরিয়ে নেওয়ার মতো কোনো বদল নেই।', 'मागे घेण्यासाठी बदल नाही.', 'There is no change to undo.'], 'cancelled': ['ठीक है, रद्द कर दिया। कुछ नहीं बदला।', 'సరే, రద్దు చేశాను. ఏమీ మారలేదు.', 'சரி, ரத்து செய்தேன். எதுவும் மாறவில்லை.', 'ঠিক আছে, বাতিল করলাম। কিছু বদলায়নি।', 'ठीक आहे, रद्द केले. काही बदलले नाही.', 'Okay, cancelled. Nothing was changed.'], 'stopReply': ['ठीक है, मैं रुक रहा हूँ। फिर बात करने के लिए माइक दबाइए।', 'సరే, ఆగుతున్నాను. మళ్ళీ మాట్లాడటానికి మైక్ నొక్కండి.', 'சரி, நிறுத்துகிறேன். மீண்டும் பேச மைக்கை அழுத்தவும்.', 'ঠিক আছে, থামছি। আবার কথা বলতে মাইক চাপুন।', 'ठीक आहे, थांबत आहे. पुन्हा बोलण्यासाठी माइक दाबा.', 'Okay, I will stop. Tap the mic to talk again.'], 'greeting': ['नमस्ते! मैं उधार लिख सकता हूँ, भुगतान ले सकता हूँ, बिक्री और स्टॉक जोड़ सकता हूँ, और आज की बिक्री, कम स्टॉक और उधार खाता बता सकता हूँ। बोलिए: रमेश ने 500 का उधार लिया।', 'నమస్కారం! నేను అప్పు రాయగలను, చెల్లింపు తీసుకోగలను, అమ్మకాలు మరియు స్టాక్ కలపగలను, ఈరోజు అమ్మకాలు, తక్కువ స్టాక్ మరియు అప్పు ఖాతా చెప్పగలను. చెప్పండి: రమేష్ 500 అప్పు తీసుకున్నాడు.', 'வணக்கம்! நான் கடன் பதிவு செய்யலாம், பணம் வாங்கலாம், விற்பனை மற்றும் இருப்பு சேர்க்கலாம், இன்றைய விற்பனை, குறைந்த இருப்பு மற்றும் கடன் கணக்கு சொல்லலாம். சொல்லுங்கள்: ரமேஷ் 500 கடன் எடுத்தார்.', 'নমস্কার! আমি ধার লিখতে পারি, পরিশোধ নিতে পারি, বিক্রি ও মজুত যোগ করতে পারি, আর আজকের বিক্রি, কম মজুত ও ধারের খাতা বলতে পারি। বলুন: রমেশ 500 ধার নিয়েছে।', 'नमस्कार! मी उधारी लिहू शकतो, पैसे घेऊ शकतो, विक्री आणि साठा जोडू शकतो, आणि आजची विक्री, कमी साठा व उधारी खाते सांगू शकतो. म्हणा: रमेशने 500 उधारी घेतली.', "Hello! I can write credit, take payments, add sales and stock, and tell you today's sales, low stock and the credit book. Try: Ramesh has taken 500 credit."], 'thanks': ['आपका स्वागत है! और कुछ करना है तो बोलिए।', 'స్వాగతం! ఇంకేదైనా చేయాలంటే చెప్పండి.', 'நன்றி! வேறு ஏதாவது செய்ய வேண்டுமானால் சொல்லுங்கள்.', 'স্বাগতম! আর কিছু করতে হলে বলুন।', 'स्वागत आहे! आणखी काही करायचे असल्यास सांगा.', 'You are welcome! Tell me if there is anything else to do.'], 'unknown': ['मैं दुकान के काम में मदद कर सकता हूँ: उधार लिखना, भुगतान लेना, बिक्री या स्टॉक जोड़ना, या आज की बिक्री, कम स्टॉक और उधार खाता बताना। क्या करूँ?', 'నేను దుకాణం పనిలో సహాయం చేయగలను: అప్పు రాయడం, చెల్లింపు తీసుకోవడం, అమ్మకాలు లేదా స్టాక్ కలపడం, లేదా ఈరోజు అమ్మకాలు, తక్కువ స్టాక్ మరియు అప్పు ఖాతా చెప్పడం. ఏమి చేయాలి?', 'நான் கடை வேலையில் உதவலாம்: கடன் பதிவு செய்வது, பணம் வாங்குவது, விற்பனை அல்லது இருப்பு சேர்ப்பது, அல்லது இன்றைய விற்பனை, குறைந்த இருப்பு மற்றும் கடன் கணக்கு சொல்வது. என்ன செய்ய வேண்டும்?', 'আমি দোকানের কাজে সাহায্য করতে পারি: ধার লেখা, পরিশোধ নেওয়া, বিক্রি বা মজুত যোগ করা, বা আজকের বিক্রি, কম মজুত ও ধারের খাতা বলা। কী করব?', 'मी दुकानाच्या कामात मदत करू शकतो: उधारी लिहिणे, पैसे घेणे, विक्री किंवा साठा जोडणे, किंवा आजची विक्री, कमी साठा व उधारी खाते सांगणे. काय करू?', "I can help with the shop: write credit, take a payment, add a sale or stock, or tell you today's sales, low stock and the credit book. What shall I do?"], 'salesDown': ['आज की बिक्री {today} है, कल से {pct}% कम, {n} ऑर्डर। उधार {due} बाकी है।', 'ఈరోజు అమ్మకాలు {today}, నిన్నటి కంటే {pct}% తక్కువ, {n} ఆర్డర్లు. అప్పు {due} బాకీ ఉంది.', 'இன்றைய விற்பனை {today}, நேற்றை விட {pct}% குறைவு, {n} ஆர்டர்கள். கடன் {due} பாக்கி உள்ளது.', 'আজকের বিক্রি {today}, গতকালের চেয়ে {pct}% কম, {n} অর্ডার। ধার {due} বাকি আছে।', 'आजची विक्री {today} आहे, कालपेक्षा {pct}% कमी, {n} ऑर्डर. उधारी {due} बाकी आहे.', "Today's sales are {today}, {pct}% less than yesterday, {n} orders. Credit due is {due}."]}
_R2.update(_R2_EXTRA)
_NUMW = {"zero":0,"one":1,"two":2,"three":3,"four":4,"five":5,"six":6,"seven":7,"eight":8,"nine":9,"ten":10,
 "eleven":11,"twelve":12,"thirteen":13,"fourteen":14,"fifteen":15,"sixteen":16,"seventeen":17,"eighteen":18,"nineteen":19,
 "twenty":20,"thirty":30,"forty":40,"fifty":50,"sixty":60,"seventy":70,"eighty":80,"ninety":90,
 "ek":1,"do":2,"teen":3,"tin":3,"char":4,"chaar":4,"paanch":5,"panch":5,"paach":5,"chhe":6,"chhah":6,"saat":7,"aath":8,"nau":9,"das":10,
 "gyarah":11,"barah":12,"terah":13,"chaudah":14,"pandrah":15,"solah":16,"satrah":17,"atharah":18,"unnis":19,"bees":20,"bis":20,
 "tees":30,"chaalis":40,"chaalees":40,"pachaas":50,"pachas":50,"saath":60,"sattar":70,"assi":80,"nabbe":90,"nabbae":90,
 "dedh":1.5,"dhai":2.5,"sava":1.25,
 "एक":1,"दो":2,"तीन":3,"चार":4,"पाँच":5,"पांच":5,"छह":6,"छः":6,"सात":7,"आठ":8,"नौ":9,"दस":10,
 "ग्यारह":11,"बारह":12,"तेरह":13,"चौदह":14,"पंद्रह":15,"सोलह":16,"सत्रह":17,"अठारह":18,"उन्नीस":19,"बीस":20,
 "तीस":30,"चालीस":40,"पचास":50,"साठ":60,"सत्तर":70,"अस्सी":80,"नब्बे":90,"डेढ़":1.5,"ढाई":2.5,"सवा":1.25}
_MULT = {"hundred":100,"sau":100,"सौ":100,"thousand":1000,"hazar":1000,"hazaar":1000,"हज़ार":1000,"हजार":1000,
 "lakh":100000,"लाख":100000}
_NAME_STOP = {"add","write","record","note","today","low","credit","order","orders","sale","sales",
 "stock","reminder","hello","hi","thanks","thank","undo","cancel","mark","reduce","remove","how","what","show",
 "tell","give","take","taken","took","paid","payment","full","please","the","for","new","cash","upi","done",
 "udhaar","udhar","khata","bikri","reorder","festival","diwali","help","stop","bas","kitna","kitni","kya","hai",
 "name","naam","pe","par","on","of","under","rupees","rupee","rs","likho","karo","ke","ka","ki","list","book"}

def _words_to_numbers(t):
    toks = t.split()
    out, i = [], 0
    clean = lambda s: s.strip(",.!?;:'\"()").lower()
    while i < len(toks):
        w0 = clean(toks[i])
        # saade paanch sau = 550, saade paanch hazar = 5500
        if w0 in ("saade", "sadhe", "साढ़े", "साडे") and i + 1 < len(toks) \
                and clean(toks[i + 1]) in _NUMW:
            base = _NUMW[clean(toks[i + 1])] + 0.5
            nxt = clean(toks[i + 2]) if i + 2 < len(toks) else ""
            if nxt in _MULT or nxt == "so":
                m = 100 if nxt == "so" else _MULT[nxt]
                out.append(str(round(base * m))); i += 3
            else:
                out.append(str(round(base))); i += 2
            continue
        # "do" is Hinglish 2 but also the English verb ("what can you do")
        do_is_number = w0 != "do" or bool(re.fullmatch(
            r"sau|so|hazar|hazaar|lakh|rupees?|rs|udhaar|udhar|credit",
            clean(toks[i + 1]) if i + 1 < len(toks) else ""))
        if (w0 not in _NUMW or not do_is_number) and w0 not in _MULT:
            out.append(toks[i]); i += 1; continue
        value = current = 0; j = i; used = 0
        while j < len(toks):
            w = clean(toks[j])
            if w in _NUMW:
                current += _NUMW[w]; used += 1; j += 1
            elif w in _MULT or (w == "so" and used):
                m = 100 if w == "so" else _MULT[w]
                if m == 100: current = (current or 1) * 100
                else: value += (current or 1) * m; current = 0
                used += 1; j += 1
            else: break
        out.append(str(round(value + current))); i = j
    return " ".join(out)


def _prep_amount_text(t):
    """2k/₹2k/1.5k, aadha hazar=500; ek before udhaar/credit is the
    article 'a', not ₹1, so it is dropped and the amount is asked."""
    t = re.sub(r"(?i)\b(?:ek|एक|one|a|an)\s+(?=(?:udhaar|udhar|credit|उधार|उधारी)\b)", "", t)
    t = re.sub(r"(?i)\b(?:aadha|aadhi|आधा|आधी)\s+(?:hazar|hazaar|हज़ार|हजार)\b", "500", t)
    t = re.sub(r"(?i)\b(?:aadha|aadhi|आधा|आधी)\s+(?:sau|सौ)\b", "50", t)
    t = re.sub(r"(\d+(?:\.\d+)?)\s*k(?![A-Za-z])",
               lambda m: str(round(float(m.group(1)) * 1000)), t, flags=re.I)
    return t

_CANCEL_PHRASES = ("nahi rehne do", "nahin rehne do", "rehne do", "mat karo",
 "mat likho", "cancel karo", "never mind", "forget it", "nahi", "nahin",
 "chhodo", "chhod do", "cancel", "cancel that", "cancel it",
 "रहने दो", "नहीं रहने दो", "मत करो", "मत लिखो", "छोड़ो", "छोड़ दो",
 "रद्द", "रद्द करा", "नहीं", "రద్దు", "ரத்து", "বাতিল")
def _is_cancel(low):
    """Cancel always wins. A cancel phrase as the whole utterance, or in a
    short utterance that is not an order instruction, cancels the pending
    slot before anything else can consume it."""
    norm = re.sub(r"[,।.!?;:]+", " ", low)
    norm = re.sub(r"\s+", " ", norm).strip()
    if norm in _CANCEL_PHRASES: return True
    if "order" in norm or "ऑर्डर" in norm: return False
    if len(norm.split()) > 6: return False
    return any(re.search(r"(?<![A-Za-z])" + re.escape(p) + r"(?![A-Za-z])", norm)
               if p.isascii() else p in norm for p in _CANCEL_PHRASES)

_SURNAME_STOP = {"ko","ne","has","have","had","took","taken","paid","pay","pays",
 "gave","ka","ki","ke","for","order","orders","reminder","balance","owes","owe",
 "kitna","kitni","kitne","hai","hain","udhaar","udhar","credit","diya","diye",
 "liya","liye","li","add","write","likho","karo","please","ji","bhai","sir",
 "madam","saheb","atta","flour","rice","chawal","oil","tel","sugar","chini",
 "cheeni","milk","doodh","bread","groceries","sabzi","dal","masala","namak",
 "biscuit","namkeen","haldi","soap","tea","chai","list","book","khata","baki",
 "baaki","payment","paise","paisa","sale","sales","bikri","stock","the","a","an"}
_NATIVE_SURNAMES = {"कुमार":"Kumar","शर्मा":"Sharma","सिंह":"Singh","यादव":"Yadav",
 "गुप्ता":"Gupta","देवी":"Devi","शेख":"Sheikh","नायर":"Nair","वर्मा":"Verma",
 "पटेल":"Patel","मिश्रा":"Mishra","चौहान":"Chauhan"}
def _surname_conflict(state, t):
    """'Ramesh Kumar' when the book has Ramesh Gupta: never merge a
    different surname into the existing customer. Returns the existing
    customer + the spoken full name, or None."""
    toks = re.findall(r"[A-Za-z]+", t)
    low_toks = [x.lower() for x in toks]
    for c in state["customers"]:
        parts = c["name"].split()
        if len(parts) < 2: continue
        first, surname = parts[0].lower(), parts[-1].lower()
        for i, tok in enumerate(low_toks[:-1]):
            if tok != first: continue
            nxt = low_toks[i + 1]
            if nxt == surname or nxt in _SURNAME_STOP or len(nxt) < 3: continue
            if any(x["name"].lower() == f"{first} {nxt}" for x in state["customers"]):
                return None
            return {"existing": c, "new_name": f"{parts[0]} {toks[i + 1].title()}"}
    for native, latin in NATIVE_NAMES.items():
        if native not in t: continue
        c = next((x for x in state["customers"] if x["name"].startswith(latin)), None)
        if not c or len(c["name"].split()) < 2: continue
        after = t.split(native, 1)[1].strip(" ,।.!?")
        tok = after.split()[0].strip(" ,।.!?") if after.split() else ""
        spoken = _NATIVE_SURNAMES.get(tok)
        if spoken and spoken.lower() != c["name"].split()[-1].lower():
            return {"existing": c, "new_name": f"{latin} {spoken}"}
    return None

def _bad_amount(t):
    """Negative / minus / zero amount: refuse and ask, never flip sign."""
    low = t.lower()
    if re.search(r"-\s*\d", t) or re.search(r"\bminus\b\s*(?:\d|[a-z])", low):
        return True
    return bool(re.search(r"(?<![\d.,])0+(?:\.0+)?(?![\d.,])|\bzero\b|शून्य", low))

def _amount_of(t):
    if re.search(r"-\s*\d|\bminus\b", t.lower()): return None
    dm = DAYS_RE.search(t)
    nums = [m for m in re.finditer(r"\d+(?:\.\d+)?", re.sub(r"(?<=\d),(?=\d)", "", t))
            if not (dm and m.span() == dm.span(1))]
    if not nums: return None
    marked = next((m for m in nums if re.search(
        r"₹|rs\.?|rupees?|रुपये|रुपए|रुपया|টাকা|రూపాయలు|ரூபாய்",
        t[max(0, m.start() - 3):m.end() + 9])), None)
    pick = marked or (max(nums, key=lambda m: float(m.group())) if len(nums) > 1 else nums[0])
    v = round(float(pick.group()))
    return v if 0 < v <= 100000 else None

def _qty_of(t):
    if re.search(r"-\s*\d|\bminus\b", t.lower()): return None
    dm = DAYS_RE.search(t)
    nums = [m for m in re.finditer(r"\d+(?:\.\d+)?", t)
            if not (dm and m.span() == dm.span(1))]
    if not nums: return None
    v = round(float(nums[0].group()))
    return v if 0 < v <= 10000 else None

def _find_customer(state, t):
    low = t.lower()
    for c in state["customers"]:
        if c["name"].lower() in low: return c, None
    for native, latin in NATIVE_NAMES.items():
        if native in t:
            c = next((x for x in state["customers"] if x["name"].startswith(latin)), None)
            if c: return c, None
    firsts = [c for c in state["customers"] if re.search(
        r"(?<![^\W\d_])" + re.escape(c["name"].split()[0]) + r"(?![^\W\d_])", t, re.I)]
    if len(firsts) == 1: return firsts[0], None
    if len(firsts) > 1: return None, firsts
    lasts = [c for c in state["customers"] if len(c["name"].split()) > 1 and re.search(
        r"(?<![^\W\d_])" + re.escape(c["name"].split()[-1]) + r"(?![^\W\d_])", t, re.I)]
    if len(lasts) == 1: return lasts[0], None
    if len(lasts) > 1: return None, lasts
    return None, None

def _new_name(t):
    # "on Suresh name", "in the name of Suresh", "Suresh ke naam pe":
    # the name sits beside name/naam/on/for, not only after for/naam.
    for pat in (r"\b(?:in\s+(?:the\s+)?name\s+of|under\s+(?:the\s+)?name\s+of)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)",
                r"\b(?:on|for|under)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)(?:'s)?(?:\s+(?:name|naam)\b)?",
                r"\b([A-Za-z]+(?:\s+[A-Za-z]+)?)(?:'s)?\s+(?:ke\s+)?(?:name|naam)\b(?:\s+(?:pe|par)\b)?"):
        m = re.search(pat, t, re.I)
        if m:
            words = []
            for w in m.group(1).split():
                if w.lower() in _NAME_STOP: break
                words.append(w)
            if words: return " ".join(words).title()
    m = re.search(r"(?:\bfor|\bnaam|\bname)\s+([A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+){0,2})", t, re.I)
    if m:
        words = [w for w in m.group(1).split() if w.lower() not in _NAME_STOP]
        if words: return " ".join(words).title()
    m = re.search(r"([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:ko|ne|has|took|paid|gave|ka|ki|owes)\b", t)
    if m and m.group(1).split()[0].lower() not in _NAME_STOP: return m.group(1)
    m = re.match(r"([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b", t)
    if m and m.group(1).split()[0].lower() not in _NAME_STOP: return m.group(1)
    m = re.search(r"([\u0900-\u097F]+(?:\s+[\u0900-\u097F]+)?)\s+(?:को|ने)\b", t)
    if m and not re.search(r"उधार|रुपये|बिक्री|स्टॉक", m.group(1)): return m.group(1)
    return None

def _item_of(t):
    toks = [_clean_token(w) for w in t.split() if _clean_token(w)]
    for i, w in enumerate(toks):
        if w.lower() in _ITEM_WORDS or w in _ITEM_WORDS:
            nxt = toks[i + 1] if i + 1 < len(toks) else ""
            return w + " " + nxt if _QTY_TOKEN_RE.match(nxt or " ") else w
    return "groceries"

def _balance(state, cust_id):
    return sum(e["amount"] for e in state["entries"]
               if e["customer"] == cust_id and not e["paid"])

def _snapshot(state):
    snap = {k: copy.deepcopy(v) for k, v in state.items() if k not in ("_undo", "_pending")}
    state.setdefault("_undo", []).append(snap)
    del state["_undo"][:-10]

def _product_of(state, t):
    low = t.lower()
    for alias, sku in BILL_ALIASES.items():
        hit = alias in t if not alias.isascii() else bool(
            re.search(r"(?<![a-z])" + re.escape(alias) + r"(?![a-z])", low))
        if hit:
            return next((x for x in state["inventory"] if x["sku"] == sku), None)
    for it in state["inventory"]:
        first = re.split(r"[\s(]", it["name"].lower())[0]
        if re.search(r"(?<![a-z])" + re.escape(first) + r"(?![a-z])", low): return it
    return None

def handle_command(state, text, lang="en", budget=6000, festival=False):
    """Voice/text command router: real actions + factual replies.
    The reply is fully in the selected language; no Hinglish payload."""
    if text is None: text = ""
    if not isinstance(text, str): raise ValueError("bad_request")
    t = norm_digits(text.strip())
    if not t: raise ValueError("command_empty")
    if not isinstance(lang, str) or lang not in LANGS: lang = "en"
    budget = clean_budget(budget)
    raw_t = t
    t = _words_to_numbers(_prep_amount_text(re.sub(r"(?<=\d),(?=\d)", "", t)))
    low = t.lower()
    def inr(n): return "₹" + f"{n:,}"
    def fill(key, **v):
        s = _R2[key][_LI[lang]]
        for x, y in v.items(): s = s.replace("{" + x + "}", str(y))
        return s
    def R(intent, reply, data=None):
        return {"intent": intent, "reply": reply, "lang": lang, "data": data or {}}
    def nm(c): return loc_name(c["name"] if isinstance(c, dict) else c, lang)
    def ask(pending, reply):
        state["_pending"] = pending
        return R("ask_" + pending["intent"], reply,
                 {"pending": pending["intent"], "missing": pending["missing"]})
    def brief_now(): return morning_brief(state, budget, festival, lang)
    def loc_sku(it): return loc_item(it["name"], lang)
    def loc_item_text(item):
        words = _ITEM_LOC.get(lang, {})
        return " ".join(words.get(w.lower(), w) for w in str(item).split())

    def do_credit(cust, new_name, amount, item, days):
        _snapshot(state); state["_pending"] = None
        if cust is None:
            cust = {"id": _next_id(state, "c"), "name": new_name, "phone": "—",
                    "trust": 70, "paid_on_time": 0, "paid_late": 0, "lang": "en"}
            state["customers"].append(cust)
        entry = {"id": _next_id(state, "e"), "customer": cust["id"],
                 "item": (item or "groceries")[:60], "amount": amount,
                 "taken": today(state).isoformat(),
                 "due": (today(state) + timedelta(days=days or 7)).isoformat(),
                 "paid": False, "reminder": "pending"}
        state["entries"].append(entry)
        log(state, f"Ledger helper wrote {amount} credit for {cust['name']} ({entry['item']}).",
            "log_entry", {"name": cust["name"], "amount": amount, "item": entry["item"]})
        bal = _balance(state, cust["id"])
        return R("add_credit", fill("addedBal", name=nm(cust), amt=inr(amount),
                 bal=inr(bal), due=entry["due"]),
                 {"entry": entry, "customer": cust["name"], "balance": bal})
    def do_repay(cust, amount):
        bal = _balance(state, cust["id"])
        if not bal:
            state["_pending"] = None
            return R("repay_none", fill("repayNone", name=nm(cust)),
                     {"customer": cust["name"], "balance": 0})
        if amount > bal:
            return ask({"intent": "repay", "customer": cust["name"], "missing": "amount"},
                       fill("repayOver", name=nm(cust), bal=inr(bal), amt=inr(amount)))
        _snapshot(state); state["_pending"] = None
        left = amount
        for e in sorted((e for e in state["entries"]
                         if e["customer"] == cust["id"] and not e["paid"]),
                        key=lambda e: e["due"]):
            if not left: break
            if left >= e["amount"]:
                left -= e["amount"]; e["paid"] = True
                late = today(state) > _d(e["due"])
                cust["paid_late" if late else "paid_on_time"] += 1
                cust["trust"] = max(5, min(98, cust["trust"] + (-4 if late else 3)))
            else:
                e["amount"] -= left; left = 0
        log(state, f"{amount} received from {cust['name']}.", "log_paid",
            {"name": cust["name"], "amount": amount})
        after = _balance(state, cust["id"])
        return R("repay", fill("repaid" if after else "repaidClear",
                 name=nm(cust), amt=inr(amount), bal=inr(after)),
                 {"customer": cust["name"], "amount": amount, "balance": after})
    def do_sale(amount):
        _snapshot(state); state["_pending"] = None
        s = state["sales"]; s["today"] += amount; s["orders_today"] += 1
        if re.search(r"\bupi\b", low): s["upi"] += amount
        else: s["cash"] += amount
        log(state, f"Sale helper added {amount}; today {s['today']}.", "log_sale",
            {"amount": amount, "total": s["today"]})
        return R("add_sale", fill("saleAdded", amt=inr(amount),
                 total=inr(s["today"]), n=s["orders_today"]),
                 {"amount": amount, "total": s["today"], "orders_today": s["orders_today"]})
    def do_order(cust_name, item, amount):
        _snapshot(state); state["_pending"] = None
        payment = "UPI" if re.search(r"\bupi\b", low) else (
            "Credit" if re.search(r"udhaar|udhar|credit|उधार", low) else "Cash")
        o = {"id": _next_id(state, "o"), "customer": cust_name[:40],
             "item": item[:60], "amount": amount, "status": "pending",
             "payment": payment, "time": "now", "sales_counted": False}
        state.setdefault("orders", []).insert(0, o)
        log(state, f"Order helper added order: {o['customer']} — {o['item']} {amount} ({payment}).",
            "log_order", {"name": o["customer"], "item": o["item"], "amount": amount})
        pending = sum(1 for x in state["orders"] if x["status"] in ("pending", "packing"))
        return R("add_order", fill("orderAdded", name=nm(cust_name),
                 item=loc_item_text(item), amt=inr(amount), pending=pending),
                 {"order": o, "pending": pending})
    def do_stock(it, delta, set_to=None):
        target = set_to if set_to is not None else it["stock"] + delta
        if target < 0:
            return ask({"intent": "stock", "sku": it["sku"], "dir": -1, "missing": "qty"},
                       fill("stockOver", item=loc_sku(it), n=it["stock"]))
        _snapshot(state); state["_pending"] = None
        it["stock"] = min(10000, target)
        log(state, f"Stock helper set {it['name']} to {it['stock']}.", "log_stock",
            {"sku": it["sku"], "item": it["name"], "stock": it["stock"]})
        return R("stock_update", fill("stockNow", item=loc_sku(it), n=it["stock"]),
                 {"sku": it["sku"], "stock": it["stock"]})

    def balance_reply(cust, cust_name):
        if cust is None:
            return R("balance", fill("balanceNone", name=nm(cust_name)),
                     {"customer": cust_name, "balance": 0})
        bal = _balance(state, cust["id"])
        if not bal:
            return R("balance", fill("balanceNone", name=nm(cust)),
                     {"customer": cust["name"], "balance": 0})
        return R("balance", fill("balance", name=nm(cust), bal=inr(bal),
                 due=inr(brief_now()["kpis"]["open_credit"])),
                 {"customer": cust["name"], "balance": bal})
    def reminder_reply(cust, cust_name):
        if cust is None or not _balance(state, cust["id"]):
            return R("reminder", loc_reply("reminder", lang, brief_now(), {}, budget),
                     {"draft_only": True})
        b = brief_now(); bal = _balance(state, cust["id"])
        r = next((x for x in b["risks"]
                  if x["customer_id"] == cust["id"] and x["draft"]), None) or \
            next((x for x in b["risks"] if x["customer_id"] == cust["id"]), None)
        draft_amt = r["amount"] if r else bal
        return R("reminder", fill("reminderTotal", name=nm(cust), amt=inr(bal),
                 draft=inr(draft_amt)),
                 {"risk": r, "draft_only": True, "balance": bal,
                  "draft_amount": draft_amt} if r else
                 {"draft_only": True, "balance": bal, "draft_amount": draft_amt})
    def ask_surname(conflict, intent, amount, item=None, days=7):
        return ask({"intent": intent, "missing": "surname",
                    "existing": conflict["existing"]["name"],
                    "new_name": conflict["new_name"], "amount": amount,
                    "item": item, "days": days},
                   fill("askSurname", existing=nm(conflict["existing"]),
                        newname=nm(conflict["new_name"])))
    def surname_answer(pend):
        """Answer to askSurname: existing surname / new surname / 'new'."""
        existing = next((c for c in state["customers"]
                         if c["name"] == pend["existing"]), None)
        new_name = pend["new_name"]
        ex_sur = pend["existing"].split()[-1].lower()
        new_sur = new_name.split()[-1].lower()
        toks = [x.lower() for x in re.findall(r"[A-Za-z]+", t)]
        if new_sur in toks or re.search(
                r"\b(new|naya|nayi|alag|doosra|dusra)\b|नया|नयी|अलग|కొత్త|புதிய|নতুন|नवीन", low):
            cust, cust_name = None, new_name
        elif ex_sur in toks or re.search(
                r"\b(old|purana|purani|same|wahi|existing)\b|पुराना|पुरानी|वही|పాత|பழைய|পুরনো|जुना", low):
            cust, cust_name = existing, pend["existing"]
        else:
            return ask(pend, fill("askSurname", existing=nm(pend["existing"]),
                                  newname=nm(new_name)))
        intent, amount = pend["intent"], pend.get("amount")
        if intent == "credit":
            if not amount:
                return ask({"intent": "credit", "customer": cust_name,
                            "item": pend.get("item"), "days": pend.get("days"),
                            "missing": "amount"},
                           fill("askCreditAmount", name=nm(cust_name)))
            return do_credit(cust, cust_name, amount, pend.get("item"),
                             pend.get("days"))
        if intent == "repay":
            if cust is None:
                state["_pending"] = None
                return R("repay_none", fill("repayNone", name=nm(cust_name)),
                         {"customer": cust_name, "balance": 0})
            if not amount:
                return ask({"intent": "repay", "customer": cust_name,
                            "missing": "amount"},
                           fill("askRepayAmount", name=nm(cust)))
            return do_repay(cust, amount)
        state["_pending"] = None
        if intent == "balance": return balance_reply(cust, cust_name)
        if intent == "reminder": return reminder_reply(cust, cust_name)
        return R("unknown", fill("unknown"))

    if re.fullmatch(r"(stop|bas|band karo|chup|रुको|बस|बंद करो|रोकिए|थांबा|ఆపండి|நிறுத்து|থামো)[.! ]*", low):
        state["_pending"] = None
        return R("stop", fill("stopReply"), {"stop": True})
    if _is_cancel(low) or _is_cancel(raw_t.lower()):
        state["_pending"] = None
        return R("cancelled", fill("cancelled"))
    if re.search(r"\bundo\b|wapas lo|galat ho gaya|वापस लो|गलत हो गया|मागे घ्या|వెనక్కి|திரும்பப் பெறு|ফিরিয়ে নাও", low):
        stack = state.get("_undo") or []
        if not stack: return R("undo_none", fill("undoNone"))
        snap = stack.pop()
        keep = {k: state[k] for k in list(state) if k in ("_undo",)}
        state.clear(); state.update(snap); state["_undo"] = stack; state["_pending"] = None
        log(state, "Last voice action undone.", "log_undo", {})
        return R("undo", fill("undoDone"), {"undone": True})
    if re.fullmatch(r"(hello|hi|hey|namaste|namaskar|नमस्ते|नमस्कार|నమస్కారం|வணக்கம்|নমস্কার|how are you|kaise ho|कैसे हो)[.!? ]*", low):
        return R("greeting", fill("greeting"))
    if re.search(r"thank|dhanyavaad|dhanyavad|shukriya|धन्यवाद|शुक्रिया|ధన్యవాదాలు|நன்றி|ধন্যবাদ", low):
        return R("thanks", fill("thanks"))
    if re.search(r"what can you do|kya kar sakte|help|madad|क्या कर सकते|मदद|काय करू शकता|ఏమి చేయగలవు|என்ன செய்யலாம்|কী করতে পারো", low):
        return R("help", loc_reply("help", lang, brief_now(), {}, budget))

    pend = state.get("_pending")
    if pend and pend.get("missing") == "surname":
        return surname_answer(pend)
    if pend and _bad_amount(raw_t) and pend.get("missing") in ("amount", "qty"):
        return ask(pend, fill("badAmount"))
    if pend:
        conflict_p = _surname_conflict(state, t)
        if conflict_p and pend.get("missing") in ("name", "amount"):
            return ask_surname(conflict_p, pend["intent"],
                               _amount_of(t) or pend.get("amount"),
                               pend.get("item"), pend.get("days") or 7)
        words = len(low.split())
        amt_p, (found_p, amb_p) = _amount_of(t), _find_customer(state, t)
        full = bool(re.search(r"\b(full|pura|poora|all|पूरा|पूर्ण|మొత్తం|முழுவதும்|পুরোটা)\b", low))
        if pend.get("missing") == "amount" and (amt_p or full) and words <= 7:
            if pend["intent"] == "credit":
                cust = next((c for c in state["customers"] if c["name"] == pend["customer"]), None)
                return do_credit(cust, pend["customer"], amt_p, pend.get("item"), pend.get("days"))
            if pend["intent"] == "repay":
                cust = next((c for c in state["customers"] if c["name"] == pend["customer"]), None)
                if cust: return do_repay(cust, _balance(state, cust["id"]) if full else amt_p)
            if pend["intent"] == "sale" and amt_p: return do_sale(amt_p)
            if pend["intent"] == "order" and amt_p:
                return do_order(pend["customer"], pend["item"], amt_p)
        if pend.get("missing") == "name" and words <= 5:
            if amb_p:
                return ask(pend, fill("askWhich", names=", ".join(nm(c) for c in amb_p)))
            cust = found_p
            nm_p = cust["name"] if cust else _new_name(t) or (
                t.strip().title() if re.fullmatch(r"[A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+)?", t.strip()) else None)
            if nm_p:
                if pend["intent"] == "credit":
                    if not pend.get("amount"):
                        return ask({"intent": "credit", "customer": nm_p,
                                    "item": pend.get("item"),
                                    "days": pend.get("days"), "missing": "amount"},
                                   fill("askCreditAmount", name=nm(nm_p)))
                    return do_credit(cust, nm_p, pend["amount"], pend.get("item"), pend.get("days"))
                if pend["intent"] == "repay":
                    if cust and not pend.get("amount"):
                        return ask({"intent": "repay", "customer": nm_p,
                                    "missing": "amount"},
                                   fill("askRepayAmount", name=nm(cust)))
                    if cust: return do_repay(cust, pend["amount"])
                    state["_pending"] = None
                    return R("repay_none", fill("repayNone", name=nm_p),
                             {"customer": nm_p, "balance": 0})
                if pend["intent"] == "order":
                    if pend.get("item") and pend.get("amount"):
                        return do_order(nm_p, pend["item"], pend["amount"])
                    if not pend.get("item"):
                        return ask({"intent": "order", "customer": nm_p,
                                    "amount": pend.get("amount"), "missing": "item"},
                                   fill("askOrderItem", name=nm(nm_p)))
                    return ask({"intent": "order", "customer": nm_p,
                                "item": pend["item"], "missing": "amount"},
                               fill("askOrderAmount", name=nm(nm_p)))
        if pend.get("missing") == "item" and pend["intent"] == "order" and words <= 6:
            item = _item_of(t) if _item_of(t) != "groceries" else t.strip()
            if pend.get("amount"): return do_order(pend["customer"], item, pend["amount"])
            return ask({"intent": "order", "customer": pend["customer"],
                        "item": item, "missing": "amount"},
                       fill("askOrderAmount", name=nm(pend["customer"])))
        if pend.get("missing") == "qty" and pend["intent"] == "stock":
            q = _qty_of(t)
            it = next((x for x in state["inventory"] if x["sku"] == pend.get("sku")), None)
            if q and it and words <= 5: return do_stock(it, pend.get("dir", 1) * q)
            if not it and words <= 5:
                prod_p = _product_of(state, t)
                if prod_p: return do_stock(prod_p, pend.get("dir", 1) * (pend.get("qty") or 1))

    amt = _amount_of(t)
    found, ambiguous = _find_customer(state, t)
    dm = DAYS_RE.search(t); days = int(dm.group(1)) if dm else 7
    question = bool(re.search(r"\?|kitna|kitni|kitne|kya hai|how much|how many|batao|dikhao|show|list|कितना|कितनी|क्या है|बताओ|दिखाओ|किती|काय आहे|ఎంత|எவ்வளவு|কত", low))
    credit_word = bool(re.search(r"udhaar|udhar|credit|उधार|उधारी|అప్పు|கடன்|ধার", low))
    future_pay = bool(re.search(r"will pay|dega|degi|denge|dunga|देगा|देगी|देंगे|दूंगा|इस्तాడు|தருவார்|দেবে|देईल", low))

    repay_word = bool(re.search(r"\bpaid\b|\bpayment\b|\bpay\b.*\b(diya|done|mila)\b|repai|repay|gave back|returned|settled|cleared|jama|paise diye|paisa diya|भुगतान|वापस दिए|पैसे दिए|पैसे मिले|जमा|पैसे दिले|చెల్లించ|கொடுத்தார்|পরিশোধ|দিলেন", low))
    # Different surname: ask, never merge (credit/repay/balance/reminder).
    conflict = _surname_conflict(state, t)
    if conflict and (credit_word or repay_word or amt or question
                     or re.search(r"reminder|balance|owes|baaki|baki|बाकी|संदेश", low)
                     or len(low.split()) <= 3):
        if re.search(r"reminder|yaad dila|message|bhej|संदेश|సందేశం|செய்தி|বার্তা", low):
            intent_c = "reminder"
        elif repay_word and not future_pay:
            intent_c = "repay"
        elif question or re.search(r"balance|owes|baaki|baki|बाकी", low):
            intent_c = "balance"
        else:
            intent_c = "credit"
        return ask_surname(conflict, intent_c, amt, _item_of(t), days)
    # Negative/minus/zero amount: refuse, ask the correct amount, keep or
    # set the pending slot so the corrected amount completes the action.
    if _bad_amount(raw_t) and (credit_word or repay_word or amt is None
            and re.search(r"sale|sales|bikri|order|stock|payment|बिक्री|स्टॉक|ऑर्डर", low)
            or re.fullmatch(r"[-0-9. ]+|minus\s+\d+", low.strip())):
        if credit_word or re.search(r"took|liya|लिया", low):
            cust_name_b = found["name"] if found else _new_name(t)
            if cust_name_b:
                return ask({"intent": "credit", "customer": cust_name_b,
                            "item": _item_of(t), "days": days, "missing": "amount"},
                           fill("badAmount"))
            return ask({"intent": "credit", "amount": None, "item": _item_of(t),
                        "days": days, "missing": "name"}, fill("badAmount"))
        if repay_word:
            if found:
                return ask({"intent": "repay", "customer": found["name"],
                            "missing": "amount"}, fill("badAmount"))
            return ask({"intent": "repay", "amount": None, "missing": "name"},
                       fill("badAmount"))
        if re.search(r"sale|sales|bikri|बिक्री", low):
            return ask({"intent": "sale", "missing": "amount"}, fill("badAmount"))
        prod_b = _product_of(state, t)
        if prod_b:
            return ask({"intent": "stock", "sku": prod_b["sku"], "dir": 1,
                        "missing": "qty"}, fill("badAmount"))
        if re.search(r"order|ऑर्डर", low) and found:
            return ask({"intent": "order", "customer": found["name"],
                        "item": _item_of(t), "missing": "amount"},
                       fill("badAmount"))
        return R("bad_amount", fill("badAmount"))

    if repay_word and not future_pay and not (
            credit_word and re.search(r"diya|dedo|de do|दिया|दे दो", low)
            and not re.search(r"\bpaid\b|payment", low)):
        full = bool(re.search(r"\b(full|pura|poora|all|पूरा|पूर्ण|మొత్తం|முழுவதும்|পুরোটা)\b", low))
        if ambiguous:
            return ask({"intent": "repay", "amount": amt, "missing": "name"},
                       fill("askWhich", names=", ".join(nm(c) for c in ambiguous)))
        if not found:
            if amt:
                return ask({"intent": "repay", "amount": amt, "missing": "name"},
                           fill("askRepayName", amt=inr(amt)))
            if not question or len(low.split()) <= 3:
                return ask({"intent": "repay", "amount": None, "missing": "name"},
                           fill("askRepayNameOnly"))
            return R("unknown", fill("unknown"))
        if not amt and not full:
            return ask({"intent": "repay", "customer": found["name"], "missing": "amount"},
                       fill("askRepayAmount", name=nm(found)))
        return do_repay(found, _balance(state, found["id"]) if full else amt)

    status_word = bool(re.search(r"delivered|deliver|pahuncha|पहुँच|पोहोच|packing|pack karo|bandh|बाँध|बांध|cancel", low))
    if status_word and (re.search(r"order|ऑर्डर|ఆర్డర్|ஆர்டர்|অর্ডার", low) or found):
        status = "delivered" if re.search(r"delivered|deliver|pahuncha|पहुँच|पोहोच", low) else (
            "cancelled" if "cancel" in low else "packing")
        o = next((x for x in state.get("orders", [])
                  if x["status"] in ("pending", "packing")
                  and (not found or x["customer"] == found["name"])
                  and status in _ORDER_FORWARD.get(x["status"], ())), None)
        if not o:
            return R("order_none", fill("orderNone", name=nm(found) if found else ""))
        _snapshot(state); state["_pending"] = None
        o["status"] = status
        if status == "delivered" and not o.get("sales_counted"):
            o["sales_counted"] = True
            s = state["sales"]; s["today"] += o["amount"]; s["orders_today"] += 1
            if o["payment"] == "UPI": s["upi"] += o["amount"]
            elif o["payment"] == "Cash": s["cash"] += o["amount"]
        log(state, f"Order {o['id']} ({o['customer']}) status to {status}.",
            "log_order_status", {"name": o["customer"], "status": status})
        key = {"delivered": "orderDelivered", "packing": "orderPacking",
               "cancelled": "orderCancelled"}[status]
        return R("order_status", fill(key, name=nm(o["customer"]),
                 total=inr(state["sales"]["today"])), {"order": o})

    if re.search(r"(order|manga|mangwa|mark|reorder|मंगा|मागव|తెప్పించ|வாங்க|আনাও)", low) \
            and re.search(r"(low|kam|stock|स्टॉक|साठा|कम|कमी|తక్కువ|குறைந்த|কম)", low) \
            and not _product_of(state, t):
        low_items = [s for s in stock_report(state, festival)
                     if s["status"].startswith("reorder")]
        if not low_items: return R("reorder_none", fill("reorderNone"))
        _snapshot(state); state["_pending"] = None
        state["reorder_marks"] = [s["sku"] for s in low_items]
        log(state, f"Marked {len(low_items)} low item(s) for ordering (approval first).",
            "log_reorder", {"n": len(low_items)})
        now_i = [x for x in low_items if x["status"] == "reorder-now"]
        soon_i = [x for x in low_items if x["status"] != "reorder-now"]
        fmt_i = lambda xs: ", ".join(loc_item(x["name"], lang) + " " + str(x["stock"]) for x in xs)
        return R("reorder_marked", fill("reorderMarkedTruth", now=len(now_i),
                 nowItems=fmt_i(now_i), soon=len(soon_i), soonItems=fmt_i(soon_i),
                 total=len(low_items)),
                 {"marked": state["reorder_marks"], "now": len(now_i),
                  "soon": len(soon_i), "total": len(low_items)})

    prod = _product_of(state, t)
    verb_add = bool(re.search(r"\badd\b|jodo|jod do|plus|aaya|aayi|arrived|badhao|badha do|barhao|stock me|स्टॉक में|जोड़ो|जोडा|बढ़ाओ|కలపండి|சேர்|যোগ", low))
    verb_cut = bool(re.search(r"reduce|remove|minus|kam karo|kam kar|घटाओ|कमी करा|कमी कर|తగ్గించ|குறை|কমাও", low))
    stock_set = bool(re.search(r"\bset\b|stock (hai|is|to)|स्टॉक .* है|साठा .* आहे", low))
    if prod and (verb_add or verb_cut or stock_set) and not credit_word:
        q = _qty_of(t)
        if not q:
            return ask({"intent": "stock", "sku": prod["sku"],
                        "dir": -1 if verb_cut else 1, "missing": "qty"},
                       fill("askStockQty", item=loc_sku(prod)))
        if stock_set and not verb_add and not verb_cut: return do_stock(prod, 0, q)
        return do_stock(prod, -q if verb_cut else q)
    if not prod and (verb_add or verb_cut) and re.search(r"stock|स्टॉक|साठा|మజుత|மஜுத|মজুত", low):
        return ask({"intent": "stock", "dir": -1 if verb_cut else 1,
                    "qty": _qty_of(t), "missing": "qty"}, fill("askStockItem"))
    if prod and question and re.search(r"stock|kitna|how much|left|bacha|स्टॉक|कितना|बचा|साठा|किती|ఎంత|எவ்வளவு|কত", low) \
            and not credit_word:
        return R("stock_query", fill("stockIs", item=loc_sku(prod), n=prod["stock"]),
                 {"sku": prod["sku"], "stock": prod["stock"]})

    sale_word = bool(re.search(r"\bsale\b|\bsales\b|bikri|becha|bech diya|sold|बिक्री|विक्री|అమ్మకాలు|விற்பனை|বিক্রি", low))
    sale_add = bool(re.search(r"\badd\b|jodo|jod do|record|note|karo|likho|जोड़ो|जोडा|కలపండి|சேர்|যোগ|sold|becha|bech diya", low))
    bare_sale = sale_word and not question and len(low.split()) <= 3 and \
        not re.search(r"today|aaj|summary|haal|आज|ఈరోజు|இன்றைய|আজকের|आजची", low)
    if sale_word and (sale_add or bare_sale) and not credit_word:
        if not amt: return ask({"intent": "sale", "missing": "amount"}, fill("askSaleAmount"))
        return do_sale(amt)
    if re.search(r"\bsold\b", low) and amt and not found and not credit_word:
        return do_sale(amt)

    order_word = bool(re.search(r"\borders?\b|ऑर्डर|ఆర్డర్|ஆர்டர்|অর্ডার", low))
    if order_word and question and not re.search(r"\badd\b|new|naya|नया|जोड़ो", low):
        waiting = [o for o in state.get("orders", [])
                   if o["status"] in ("pending", "packing")]
        if not waiting:
            return R("orders_query", fill("ordersNone", total=inr(state["sales"]["today"])),
                     {"pending": 0})
        return R("orders_query", fill("ordersQuery", pending=len(waiting), list=", ".join(
            nm(o["customer"]) + " " + inr(o["amount"]) for o in waiting)),
            {"pending": len(waiting), "orders": waiting})
    if order_word and (re.search(r"\badd\b|new|naya|नया|जोड़ो|for|ka order|ki order", low) or amt):
        cust_name = found["name"] if found else _new_name(t)
        item = _item_of(t)
        if not cust_name:
            return ask({"intent": "order", "item": item if item != "groceries" else None,
                        "amount": amt, "missing": "name"}, fill("askOrderName"))
        if item == "groceries" and not re.search(r"groceries|kirana|किराना", low):
            return ask({"intent": "order", "customer": cust_name,
                        "amount": amt, "missing": "item"},
                       fill("askOrderItem", name=nm(cust_name)))
        if not amt:
            return ask({"intent": "order", "customer": cust_name,
                        "item": item, "missing": "amount"},
                       fill("askOrderAmount", name=nm(cust_name)))
        return do_order(cust_name, item, amt)

    credit_add = credit_word and bool(re.search(
        r"\b(?:add|write|record|note|likho|likh|taken|took|liya|liye|li|diya|dedo|karo)\b|de do|likh do|लिखो|लिख दो|लिया|दिया|दे दो|लिहा|घेतले|दिले|తీసుకున్నాడు|ఇచ్చాను|எடுத்தார்|கொடுத்தேன்|নিয়েছে|দিলাম", low))
    took_entry = bool(re.search(r"took|bought|liya|liye|लिया|ली|घेतले|తీసుకున్నాడు|எடுத்தார்|নিয়েছে", low)) and amt
    if credit_add or took_entry:
        cust_name = found["name"] if found else _new_name(t)
        if ambiguous:
            return ask({"intent": "credit", "amount": amt, "item": _item_of(t),
                        "days": days, "missing": "name"},
                       fill("askWhich", names=", ".join(nm(c) for c in ambiguous)))
        if not cust_name and not amt:
            return ask({"intent": "credit", "amount": None, "item": _item_of(t),
                        "days": days, "missing": "name"},
                       fill("askCreditNameOnly"))
        if not cust_name and amt:
            return ask({"intent": "credit", "amount": amt, "item": _item_of(t),
                        "days": days, "missing": "name"},
                       fill("askCreditName", amt=inr(amt)))
        if cust_name and not amt:
            return ask({"intent": "credit", "customer": cust_name,
                        "item": _item_of(t), "days": days, "missing": "amount"},
                       fill("askCreditAmount", name=nm(cust_name)))
        if cust_name and amt:
            return do_credit(found, cust_name, amt, _item_of(t), days)
        return ask({"intent": "credit", "amount": None, "item": _item_of(t),
                    "days": days, "missing": "name"}, fill("askCreditNameOnly"))
    if found and (credit_word or re.search(r"balance|owes|baaki|baki|बाकी|బాకీ|பாக்கி|বাকি", low)) \
            and (question or re.search(r"balance|baaki|baki|बाकी|బాకీ|பாக்கி|বাকি", low)):
        return balance_reply(found, found["name"])

    b = brief_now()
    if (re.search(r"udhaar|udhar|khata|baaki|baki|lena|credit|due|उधार|खाता|बाकी|అప్పు|బాకీ|கடன்|பாக்கி|ধার|বাকি|उधारी", low)
            or re.search(r"who owes|kis ka|kiska|kis-ka", low)) and not amt:
        if not b["risks"]:
            return R("credit_list", fill("creditNone"), {"risks": []})
        return R("credit_list", loc_reply("credit_list", lang, b, {}, budget),
                 {"risks": b["risks"], "credit_customers": b["credit_customers"]})
    if re.search(r"kam stock|low stock|stock|khatam|reorder|mangana|स्टॉक|साठा|స్టాక్|இருப்பு|মজুত", low) \
            and not re.search(r"customer|grahak", low):
        low_items = [s for s in b["stock"] if s["status"].startswith("reorder")]
        if not low_items:
            return R("low_stock", fill("lowNone"), {"low": [], "reorder": b["reorder"]})
        now_i = [x for x in low_items if x["status"] == "reorder-now"]
        soon_i = [x for x in low_items if x["status"] != "reorder-now"]
        return R("low_stock", loc_reply("low_stock", lang, b, {}, budget),
                 {"low": low_items, "low_now": now_i, "low_soon": soon_i,
                  "now": len(now_i), "soon": len(soon_i),
                  "total": len(low_items), "reorder": b["reorder"]})
    if order_word:
        waiting = [o for o in state.get("orders", [])
                   if o["status"] in ("pending", "packing")]
        if not waiting:
            return R("orders_query", fill("ordersNone", total=inr(state["sales"]["today"])),
                     {"pending": 0})
        return R("orders_query", fill("ordersQuery", pending=len(waiting), list=", ".join(
            nm(o["customer"]) + " " + inr(o["amount"]) for o in waiting)),
            {"pending": len(waiting), "orders": waiting})
    if re.search(r"bikri|sales|haal|summary|brief|बिक्री|विक्री|అమ్మకాలు|விற்பனை|বিক্রি", low):
        if b["sales"]["change_pct"] < 0:
            return R("sales", fill("salesDown", today=inr(b["sales"]["today"]),
                     pct=abs(b["sales"]["change_pct"]), n=b["sales"]["orders_today"],
                     due=inr(b["kpis"]["open_credit"])),
                     {"sales": b["sales"], "kpis": b["kpis"]})
        return R("sales", loc_reply("sales", lang, b, {}, budget),
                 {"sales": b["sales"], "kpis": b["kpis"]})
    if re.search(r"festival|diwali|tyohar|tip|दिवाली|దీపావళి|தீபாவளி|দীপাবলি|दिवाळी", low):
        return R("festival_tip", loc_reply("festival_tip", lang, b, {}, budget),
                 b["festival_tip"])
    if re.search(r"reminder|yaad dila|message|bhej|संदेश|సందేశం|செய்தி|বার্তা", low):
        if found:
            return reminder_reply(found, found["name"])
        r = next((x for x in b["risks"] if x["draft"]), None)
        if not r:
            return R("reminder", loc_reply("reminder", lang, b, {}, budget),
                     {"draft_only": True})
        cust_r = next((c for c in state["customers"]
                       if c["id"] == r["customer_id"]), None)
        return reminder_reply(cust_r, r["customer"])
    if amt and re.search(r"liya|li|liye|took|bought|ka|ki|for|tomorrow|kal|₹|लिया|ली|कल|తీసుకున్నాడు|రేపు|எடுத்தார்|நாளை|নিয়েছে|কাল|घेतले|उद्या", low):
        cust_name = found["name"] if found else _new_name(t)
        if cust_name:
            return do_credit(found, cust_name, amt, _item_of(t), days)
    return R("unknown", fill("unknown"))
