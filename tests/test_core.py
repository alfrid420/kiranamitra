import json, re, shutil, subprocess, sys, unicodedata, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
import core

HINGLISH = re.compile(
    r"\b(udhaar|udhar|sirf|atta|cheeni|chini|tel|doodh|chawal|sabzi|namak|"
    r"masala|khata|bikri|dukaan|saathi|mithai|haldi|namaste|kam)\b", re.I)

class T(unittest.TestCase):
    def setUp(self): self.s = core.fresh_state()
    def test_seed_brief_kpis(self):
        b = core.morning_brief(self.s)
        self.assertEqual(b["kpis"]["open_credit"], 8215)
        self.assertGreater(b["kpis"]["overdue"], 0)
        self.assertEqual(len(b["agents"]), 6)
    def test_parse_hinglish(self):
        r = core.parse_entry("Ramesh ne 450 ka atta liya, 5 din me dega", self.s)
        self.assertEqual(r["entry"]["amount"], 450); self.assertEqual(r["customer"], "Ramesh Gupta")
        self.assertEqual(r["entry"]["item"], "atta")
        self.assertEqual(r["entry"]["due"], "2026-12-31")
    def test_parse_new_customer_english(self):
        r = core.parse_entry("Arjun took 900 groceries, 10 days", self.s)
        self.assertEqual(r["entry"]["amount"], 900)
        self.assertEqual(r["entry"]["item"], "groceries")
        self.assertTrue(any(c["name"] == "Arjun" for c in self.s["customers"]))
    def test_parse_no_amount_raises(self):
        with self.assertRaisesRegex(ValueError, "entry_amount_missing"):
            core.parse_entry("Ramesh ne atta liya", self.s)
    def test_risk_urgent_for_old_low_trust(self):
        e = next(x for x in self.s["entries"] if x["id"] == "e5")
        r = core.risk_for(self.s, e)
        self.assertEqual(r["band"], "urgent"); self.assertGreater(r["overdue_days"], 10)
        self.assertTrue(r["reasons"])
    def test_healthy_has_no_draft(self):
        b = core.morning_brief(self.s)
        for r in b["risks"]:
            if r["band"] == "healthy": self.assertIsNone(r["draft"])
            else: self.assertIn("₹", r["draft"])
    def test_draft_language(self):
        # English is primary: the default brief drafts in English.
        b = core.morning_brief(self.s)
        drafts = {r["customer"]: r["draft"] for r in b["risks"] if r["draft"]}
        self.assertTrue(all("convenient" in d for d in drafts.values()))
        # Drafts follow the language chosen in the UI, for every customer.
        b_hi = core.morning_brief(core.fresh_state(), 6000, False, "hi")
        drafts_hi = {r["customer"]: r["draft"] for r in b_hi["risks"] if r["draft"]}
        self.assertIn("नमस्ते", drafts_hi["Mohan Yadav"])  # Devanagari, not Hinglish
        self.assertTrue(all("नमस्ते" in d for d in drafts_hi.values()))
        self.assertIsNone(HINGLISH.search(" ".join(drafts_hi.values())))
    def test_stock_expiry_and_reorder(self):
        st = {s["sku"]: s for s in core.stock_report(self.s)}
        self.assertEqual(st["biscuit"]["status"], "expiry-risk")
        self.assertGreater(st["biscuit"]["dead_value"], 0)
        self.assertIn(st["oil1"]["status"], ("reorder-now", "reorder-soon"))
    def test_reorder_within_budget(self):
        for budget in (0, 1000, 6000, 15000):
            p = core.reorder_plan(self.s, budget)
            self.assertLessEqual(p["spent"], budget)
            self.assertEqual(p["spent"] + p["left"], budget)
    def test_festival_increases_pressure(self):
        normal = core.morning_brief(self.s, 6000, False)
        fest = core.morning_brief(self.s, 6000, True)
        self.assertLess(min(s["cover_days"] for s in fest["stock"]),
                        min(s["cover_days"] for s in normal["stock"]))
    def test_mark_paid_updates_trust_memory(self):
        before = next(c for c in self.s["customers"] if c["id"] == "c4")["trust"]
        r = core.apply_action(self.s, "mark_paid", "e4")  # due tomorrow -> on time
        self.assertFalse(r["late"]); self.assertEqual(r["trust_delta"], 3)
        after = next(c for c in self.s["customers"] if c["id"] == "c4")["trust"]
        self.assertEqual(after, before + 3)
        with self.assertRaisesRegex(ValueError, "entry_already_paid"):
            core.apply_action(self.s, "mark_paid", "e4")
    def test_scenarios(self):
        note = core.apply_scenario(self.s, "overdue_spike")
        self.assertEqual(note["code"], "scenario_overdue_spike")
        self.assertEqual(core.today(self.s).isoformat(), "2027-01-02")
        s2 = core.fresh_state(); core.apply_scenario(s2, "supplier_delay")
        self.assertEqual(next(i for i in s2["inventory"] if i["sku"] == "oil1")["stock"], 1)
        with self.assertRaisesRegex(ValueError, "scenario_unknown"):
            core.apply_scenario(s2, "nope")
    def test_perishable_reorder_capped_by_shelf_life(self):
        st = {s["sku"]: s for s in core.stock_report(self.s)}
        self.assertLessEqual(st["milk"]["suggest_qty"], 26 * 2)  # 2-day shelf life
    def test_parse_item_clean(self):
        r = core.parse_entry("Sunita ne 300 ki sabzi li, 3 din me degi", self.s)
        self.assertEqual(r["entry"]["item"], "sabzi")
    def test_audit_never_auto_send(self):
        b = core.morning_brief(self.s)
        self.assertTrue(any("needs shopkeeper approval" in a for a in b["audit"]))
        self.assertIn("audit_no_auto", [a["code"] for a in b["audit_codes"]])

class KiranaMitraTests(unittest.TestCase):
    def setUp(self): self.s = core.fresh_state()
    def test_home_demo_numbers_match_reference(self):
        b = core.morning_brief(self.s)
        self.assertEqual(b["sales"]["today"], 4850); self.assertEqual(b["sales"]["change_pct"], 12)
        self.assertEqual(b["sales"]["orders_today"], 68)
        stock = {x["sku"]: x["stock"] for x in b["stock"]}
        self.assertEqual((stock["flour10"], stock["sugar"], stock["oil1"]), (4, 6, 3))
        self.assertIn("Diwali is coming", b["festival_tip"]["text"])
        self.assertEqual(b["festival_tip"]["code"], "festival_tip")
    def test_command_intents(self):
        self.assertEqual(core.handle_command(self.s, "aaj ki bikri batao")["intent"], "sales")
        self.assertEqual(core.handle_command(self.s, "kam stock kya hai?")["intent"], "low_stock")
        self.assertEqual(core.handle_command(self.s, "udhar khata dikhao")["intent"], "credit_list")
        self.assertEqual(core.handle_command(self.s, "reminder draft karo")["intent"], "reminder")
        self.assertEqual(core.handle_command(self.s, "festival tip do")["intent"], "festival_tip")
        self.assertEqual(core.handle_command(self.s, "hello")["intent"], "greeting")
    def test_command_adds_credit_and_logs(self):
        r = core.handle_command(self.s, "Ramesh ne 450 ka atta liya, 5 din me dega")
        self.assertEqual(r["intent"], "add_credit")
        self.assertTrue(any(x["code"] == "log_entry" for x in self.s["log"]))
    def test_command_english_reply(self):
        r = core.handle_command(self.s, "today sales summary", lang="en")
        self.assertIn("Today's sales", r["reply"])
    def test_bill_parse_and_add_stock(self):
        before = next(x["stock"] for x in self.s["inventory"] if x["sku"] == "flour10")
        r = core.add_bill(self.s, "Flour 2 x 450\nSugar 4 x 225\nTotal 1800")
        self.assertEqual(r["total"], 1800)
        self.assertEqual(next(x["stock"] for x in self.s["inventory"] if x["sku"] == "flour10"), before + 2)
        self.assertIn("not claimed", r["note"])
    def test_bill_new_item_and_bad_bill(self):
        r = core.add_bill(self.s, "Turmeric Powder 3 x 60")
        self.assertTrue(any(x["name"] == "Turmeric Powder" for x in self.s["inventory"]))
        with self.assertRaisesRegex(ValueError, "bill_"):
            core.parse_bill("only a total here")
    def test_brief_has_all_views_data(self):
        b = core.morning_brief(self.s)
        for k in ("sales", "orders", "notifications", "festival_tip", "log", "shop",
                  "owner", "credit_customers", "audit_codes"):
            self.assertIn(k, b)
        self.assertEqual(b["shop"], "Sharma General Store")

class LanguageTests(unittest.TestCase):
    """Whole-page language rule: native script in, native script out."""
    def setUp(self): self.s = core.fresh_state()
    def test_native_script_entry_hindi_digits(self):
        r = core.parse_entry("रमेश ने ४५० का आटा लिया, ५ दिन में देगा", self.s)
        self.assertEqual(r["customer"], "Ramesh Gupta"); self.assertEqual(r["entry"]["amount"], 450)
        self.assertEqual(r["entry"]["item"], "आटा")
        self.assertEqual(r["entry"]["due"], "2026-12-31")
    def test_localized_replies_have_no_latin(self):
        cmds = {"hi": "आज की बिक्री", "te": "ఈరోజు అమ్మకాలు", "ta": "கடன் கணக்கு",
                "bn": "কম মজুত", "mr": "आजची विक्री"}
        for lang, txt in cmds.items():
            r = core.handle_command(core.fresh_state(), txt, lang=lang)
            self.assertNotRegex(r["reply"], r"[A-Za-z]", (lang, r["reply"]))
        for lang in ("hi", "te", "ta", "bn", "mr"):
            for txt in ("aaj ki bikri batao", "kam stock kya hai?", "udhar khata dikhao",
                        "reminder draft karo", "festival tip do", "hello",
                        "Ramesh ne 450 ka atta liya, 5 din me dega"):
                r = core.handle_command(core.fresh_state(), txt, lang=lang)
                self.assertNotRegex(r["reply"], r"[A-Za-z]", (lang, txt, r["reply"]))
    def test_native_bill_tops_up_right_stock(self):
        # Prefilled native example must add stock in all 5 native
        # languages + English (JS engine regressed on ASCII-only \w;
        # harness_standalone.js covers the same cases in-browser).
        examples = [
            "आटा 2 × 450\nचीनी 4 × 225\nतेल 6 × 120",
            "పిండి 2 × 450\nచక్కెర 4 × 225\nనూనె 6 × 120",
            "மாவு 2 × 450\nசர்க்கரை 4 × 225\nஎண்ணெய் 6 × 120",
            "আটা 2 × 450\nচিনি 4 × 225\nতেল 6 × 120",
            "पीठ 2 × 450\nसाखर 4 × 225\nतेल 6 × 120",
            "Flour 2 × 450\nSugar 4 × 225\nOil 6 × 120",
        ]
        for text in examples:
            state = core.fresh_state()
            r = core.add_bill(state, text)
            stock = {x["sku"]: x["stock"] for x in state["inventory"]}
            self.assertEqual((r["total"], stock["flour10"], stock["sugar"], stock["oil1"]),
                             (2520, 6, 10, 9), text)
    def test_reason_codes_for_localized_ui(self):
        b = core.morning_brief(self.s)
        for r in b["risks"]:
            self.assertTrue(r["reason_codes"])
            self.assertTrue(all(isinstance(c[0], str) for c in r["reason_codes"]))

class Round2RegressionTests(unittest.TestCase):
    """One regression test per tester bug from round 1."""
    def setUp(self): self.s = core.fresh_state()

    # Bug 1: approve/reject stateful, validated, idempotent-safe, clean audit
    def test_bug1_reminder_decisions_are_stateful(self):
        log_len, act_len = len(self.s["log"]), len(self.s["actions"])
        with self.assertRaisesRegex(ValueError, "reminder_unknown"):
            core.apply_action(self.s, "approve_reminder", "no-such-entry")
        self.assertEqual((len(self.s["log"]), len(self.s["actions"])), (log_len, act_len))
        r = core.apply_action(self.s, "approve_reminder", "e5")
        self.assertEqual(r["reminder_state"], "approved")
        risk = next(x for x in core.morning_brief(self.s)["risks"] if x["entry"] == "e5")
        self.assertIsNone(risk["draft"]); self.assertEqual(risk["reminder_state"], "approved")
        with self.assertRaisesRegex(ValueError, "reminder_decided"):
            core.apply_action(self.s, "approve_reminder", "e5")
        with self.assertRaisesRegex(ValueError, "reminder_decided"):
            core.apply_action(self.s, "reject_reminder", "e5")
        core.apply_action(self.s, "reject_reminder", "e3")
        risk = next(x for x in core.morning_brief(self.s)["risks"] if x["entry"] == "e3")
        self.assertIsNone(risk["draft"]); self.assertEqual(risk["reminder_state"], "rejected")
        with self.assertRaisesRegex(ValueError, "reminder_not_needed"):
            core.apply_action(self.s, "approve_reminder", "e2")  # healthy, no draft

    # Bug 2: placeholder examples in all six languages, exact due/item/customer
    def test_bug2_placeholder_examples_all_languages(self):
        examples = [
            ("रमेश ने 450 का आटा लिया, 5 दिन में देगा", "आटा"),
            ("రమేష్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు", "పిండి"),
            ("ரமேஷ் 450 மாவு எடுத்தார், 5 நாளில் தருவார்", "மாவு"),
            ("রমেশ 450 টাকার আটা নিয়েছে, 5 দিনে দেবে", "আটা"),
            ("रमेशने 450 चे पीठ घेतले, 5 दिवसांत देईल", "पीठ"),
            ("Ramesh took flour for 450, will pay in 5 days", "flour"),
            ("Ramesh took groceries for 450, will pay in 5 days", "groceries"),
        ]
        for text, item in examples:
            s = core.fresh_state()
            r = core.parse_entry(text, s)
            self.assertEqual(r["customer"], "Ramesh Gupta", text)
            self.assertEqual(r["entry"]["item"], item, text)
            self.assertEqual(r["entry"]["amount"], 450, text)
            self.assertEqual(r["entry"]["due"], "2026-12-31", text)  # +5, never +7

    # Bug 3: English mode is pure English (replies, help, items, stock names)
    def test_bug3_english_pure_everywhere(self):
        for cmd in ("today's sales", "low stock", "credit book", "hello",
                    "festival tip", "reminder", "Ramesh took flour for 450, will pay in 5 days"):
            r = core.handle_command(core.fresh_state(), cmd, lang="en")
            self.assertIsNone(HINGLISH.search(r["reply"]), (cmd, r["reply"]))
        b = core.morning_brief(self.s)
        names = [x["name"] for x in b["stock"]] + [r["item"] for r in b["risks"]] + \
                [o["item"] for o in b["orders"]]
        self.assertIsNone(HINGLISH.search(" ".join(names)), names)
        self.assertEqual([x["name"] for x in b["stock"][:5]],
                         ["Flour", "Rice 25kg", "Oil (1L)", "Sugar", "Milk 500ml"])

    # Bug 5: bell prioritizes urgent credit, waiting orders, then stock
    def test_bug5_notifications_priority_and_count(self):
        notes = core.notifications(self.s)
        codes = [n["code"] for n in notes]
        self.assertEqual(codes[:3], ["alert_urgent"] * 3)
        self.assertEqual(codes[3], "alert_orders")
        self.assertTrue(all(c in ("alert_low", "alert_dead") for c in codes[4:]))
        self.assertEqual(len(notes), 12)  # nothing sliced away

    # Bug 6: orders forward-only, sales counted exactly once
    def test_bug6_order_transitions_forward_only(self):
        core.set_order_status(self.s, "o4", "packing")
        core.set_order_status(self.s, "o4", "delivered")
        self.assertEqual(self.s["sales"]["today"], 5090)
        for bad in ("pending", "packing", "delivered", "cancelled"):
            with self.assertRaisesRegex(ValueError, "order_transition_invalid"):
                core.set_order_status(self.s, "o4", bad)
        self.assertEqual(self.s["sales"]["today"], 5090)
        core.set_order_status(self.s, "o5", "cancelled")
        with self.assertRaisesRegex(ValueError, "order_transition_invalid"):
            core.set_order_status(self.s, "o5", "delivered")
        self.assertEqual(self.s["sales"]["today"], 5090)

    # Bug 7: paid result is direction-aware
    def test_bug7_paid_direction(self):
        late = core.apply_action(core.fresh_state(), "mark_paid", "e3")   # overdue
        self.assertTrue(late["late"]); self.assertEqual(late["trust_delta"], -4)
        on_time = core.apply_action(core.fresh_state(), "mark_paid", "e4")
        self.assertFalse(on_time["late"]); self.assertEqual(on_time["trust_delta"], 3)

    # Bug 8: credit grouped per customer; overdue never healthy
    def test_bug8_grouped_credit_and_overdue_band(self):
        b = core.morning_brief(self.s)
        mohans = [g for g in b["credit_customers"] if g["customer"] == "Mohan Yadav"]
        self.assertEqual(len(mohans), 1)
        self.assertEqual(mohans[0]["total"], 2230)
        self.assertEqual(len(mohans[0]["entries"]), 2)
        ramesh_e1 = next(r for r in b["risks"] if r["entry"] == "e1")
        self.assertEqual(ramesh_e1["overdue_days"], 3)
        self.assertEqual(ramesh_e1["band"], "watch")  # was "healthy"
        for r in b["risks"]:
            if r["overdue_days"] > 0:
                self.assertNotEqual(r["band"], "healthy", r)

    # Bug 10: strict validation with specific error codes; idempotent bill
    def test_bug10_input_validation(self):
        for bad in ("Flour -2 x 450", "Flour 2 x -450", "Flour 0 x 450",
                    "Flour 2.5 x 450", "Flour 2 x 450.50", "Flour 2 x 0"):
            with self.assertRaisesRegex(ValueError, "bill_line_invalid", msg=bad):
                core.parse_bill(bad)
        with self.assertRaisesRegex(ValueError, "entry_customer_missing"):
            core.parse_entry("450 atta", core.fresh_state())
        with self.assertRaisesRegex(ValueError, "entry_item_missing"):
            core.parse_entry("Ramesh 450", core.fresh_state())
        with self.assertRaisesRegex(ValueError, "order_payment_invalid"):
            core.add_order(self.s, "Test", "Flour", 100, "Bitcoin")
        with self.assertRaisesRegex(ValueError, "order_amount_invalid"):
            core.add_order(self.s, "Test", "Flour", 100.5, "Cash")
        with self.assertRaisesRegex(ValueError, "stock_range"):
            core.adjust_stock(self.s, "flour10", 100000)
        with self.assertRaisesRegex(ValueError, "stock_range"):
            core.adjust_stock(self.s, "flour10", -100)
        # double-click / retry: same request id adds stock once
        r1 = core.add_bill(self.s, "Flour 2 x 450", request_id="req-1")
        r2 = core.add_bill(self.s, "Flour 2 x 450", request_id="req-1")
        self.assertFalse(r1["duplicate"]); self.assertTrue(r2["duplicate"])
        self.assertEqual(next(x["stock"] for x in self.s["inventory"]
                              if x["sku"] == "flour10"), 6)

    # Bug 12: API payloads carry codes, no Hinglish text
    def test_bug12_payloads_language_neutral(self):
        core.apply_action(self.s, "approve_reminder", "e5")
        core.add_order(self.s, "Test Customer", "Flour", 450, "Credit")
        b = core.morning_brief(self.s)
        payload = json.dumps([b["notifications"], b["festival_tip"], b["audit"],
                              b["audit_codes"], b["log"],
                              [r["draft"] for r in b["risks"]],
                              [r["reasons"] for r in b["risks"]]], ensure_ascii=False)
        self.assertIsNone(HINGLISH.search(payload), payload)
        self.assertTrue(all("code" in n and "params" in n for n in b["notifications"]))
        self.assertTrue(all("code" in entry for entry in b["log"]))
        r = core.handle_command(self.s, "today sales", lang="en")
        self.assertNotIn("reply_hi", r); self.assertNotIn("reply_en", r)

    # Bugs 3/4/11 (UI): standalone harness — zero Latin native, pure English,
    # demo-engine parity. UI stale-text/reset/chip behaviour is covered by
    # code inspection + the smoke check in the round-2 report.
    @unittest.skipUnless(shutil.which("node"), "node not available")
    def test_standalone_harness(self):
        root = Path(__file__).parent.parent
        subprocess.run([sys.executable, "make_demo.py"], cwd=root,
                       check=True, capture_output=True)
        for script, marker in (("tests/harness_standalone.js", "ALL HARNESS CHECKS PASS"),
                               ("tests/smoke_ui.js", "ALL UI SMOKE CHECKS PASS")):
            out = subprocess.run(["node", script], cwd=root,
                                 capture_output=True, text=True)
            self.assertEqual(out.returncode, 0, script + "\n" + out.stdout + out.stderr)
            self.assertIn(marker, out.stdout)

class Round3RegressionTests(unittest.TestCase):
    """One regression test per tester bug from round 2."""
    def setUp(self): self.s = core.fresh_state()

    # MED1: comma amounts and quantity+unit numbers are not the amount
    def test_med1_amount_comma_and_units(self):
        cases = [
            ("Ramesh took flour for 1,000", 1000, "flour"),
            ("Ramesh ne 1,000 ka atta liya", 1000, "atta"),
            ("Ramesh took sugar 5kg for 225", 225, "sugar 5kg"),
            ("Ramesh sugar 5kg for225", 225, "sugar 5kg"),
            ("Ramesh took rice 25kg for 1,750", 1750, "rice 25kg"),
            ("Ramesh took oil 1L for 120", 120, "oil 1L"),
            ("Ramesh took milk 500ml for 30", 30, "milk 500ml"),
            ("Ramesh took 2 packets biscuit for 40", 40, "2 packets biscuit"),
            ("Ramesh took sugar 5 kg for 225", 225, "sugar 5kg"),
            ("रमेश ने 5 किलो चीनी 225 रुपये में ली", 225, None),
            ("Ramesh took flour 10kg, 450", 450, "flour 10kg"),
        ]
        for text, amount, item in cases:
            r = core.parse_entry(text, core.fresh_state())
            self.assertEqual(r["entry"]["amount"], amount, text)
            if item: self.assertEqual(r["entry"]["item"], item, text)
        with self.assertRaisesRegex(ValueError, "entry_amount_missing"):
            core.parse_entry("Ramesh took sugar 5kg", core.fresh_state())

    # MED2: new customer auto-created in every placeholder pattern/language
    def test_med2_new_customer_all_patterns(self):
        cases = [
            ("Arjun took flour for 450, will pay in 5 days", "Arjun", "flour"),
            ("Arjun took flour for450", "Arjun", "flour"),
            ("Arjun Sharma took flour for 450", "Arjun Sharma", "flour"),
            ("Arjun ne 450 ka atta liya, 5 din me dega", "Arjun", "atta"),
            ("अर्जुन ने 450 का आटा लिया, 5 दिन में देगा", "अर्जुन", "आटा"),
            ("అర్జున్ 450 పిండి తీసుకున్నాడు, 5 రోజుల్లో ఇస్తాడు", "అర్జున్", "పిండి"),
            ("அர்ஜுன் 450 மாவு எடுத்தார், 5 நாளில் தருவார்", "அர்ஜுன்", "மாவு"),
            ("অর্জুন 450 টাকার আটা নিয়েছে, 5 দিনে দেবে", "অর্জুন", "আটা"),
            ("अर्जुनने 450 चे पीठ घेतले, 5 दिवसांत देईल", "अर्जुन", "पीठ"),
            ("Arjun took sugar 5kg for 225", "Arjun", "sugar 5kg"),
        ]
        for text, name, item in cases:
            s = core.fresh_state()
            r = core.parse_entry(text, s)
            self.assertEqual(r["customer"], name, text)
            self.assertEqual(r["entry"]["item"], item, text)
            self.assertTrue(any(c["name"] == name for c in s["customers"]), text)

    # LOW: tomorrow/kal due +1, item clean, all languages
    def test_low_tomorrow_due_plus_one(self):
        cases = [
            "Ramesh took flour for 450, will pay tomorrow",
            "Ramesh ne 450 ka atta liya, kal dega",
            "रमेश ने 450 का आटा लिया, कल देगा",
            "రమేష్ 450 పిండి తీసుకున్నాడు, రేపు ఇస్తాడు",
            "ரமேஷ் 450 மாவு எடுத்தார், நாளை தருவார்",
            "রমেশ 450 টাকার আটা নিয়েছে, কাল দেবে",
            "रमेशने 450 चे पीठ घेतले, उद्या देईल",
        ]
        for text in cases:
            r = core.parse_entry(text, core.fresh_state())
            self.assertEqual(r["entry"]["due"], "2026-12-27", text)  # +1
            self.assertNotRegex(r["entry"]["item"],
                                r"tomorrow|kal|कल|రేపు|நாளை|কাল|उद्या", text)

    # LOW: draft is in the UI-chosen language, consistently (core side)
    def test_low_draft_chosen_language(self):
        for lang, marker in (("hi", "नमस्ते"), ("te", "నమస్కారం"), ("ta", "வணக்கம்"),
                             ("bn", "নমস্কার"), ("mr", "नमस्कार"), ("en", "Hello")):
            b = core.morning_brief(core.fresh_state(), 6000, False, lang)
            drafts = [r["draft"] for r in b["risks"] if r["draft"]]
            self.assertTrue(drafts, lang)
            self.assertTrue(all(marker in d for d in drafts), (lang, drafts))
            self.assertTrue(all(r["draft_lang"] == lang for r in b["risks"]), lang)
            if lang != "en":
                self.assertIsNone(re.search(r"[A-Za-z]", " ".join(drafts)), (lang, drafts))

    # LOW: budget/type validation returns clean codes, never raw Python
    def test_low_clean_error_codes_core(self):
        for bad in ("abc", "", 1.5, None, [], {}, True):
            with self.assertRaisesRegex(ValueError, "budget_invalid", msg=repr(bad)):
                core.morning_brief(core.fresh_state(), bad)
            with self.assertRaisesRegex(ValueError, "budget_invalid", msg=repr(bad)):
                core.handle_command(core.fresh_state(), "today sales", "en", bad)
        self.assertEqual(core.clean_budget("6000"), 6000)
        self.assertEqual(core.clean_budget(999999), 100000)
        with self.assertRaisesRegex(ValueError, "bad_request"):
            core.parse_entry(123, core.fresh_state())
        with self.assertRaisesRegex(ValueError, "bad_request"):
            core.handle_command(core.fresh_state(), ["x"])
        with self.assertRaisesRegex(ValueError, "order_customer_missing"):
            core.add_order(core.fresh_state(), 123, "Flour", 100, "Cash")

    # LOW: API non-object JSON / bad JSON / budget=abc -> clean codes
    def test_low_api_clean_errors(self):
        import http.client, threading
        from http.server import ThreadingHTTPServer
        import app as appmod
        srv = ThreadingHTTPServer(("127.0.0.1", 0), appmod.H)
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True); th.start()
        def call(method, path, raw=None):
            c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            c.request(method, path, body=raw,
                      headers={"Content-Type": "application/json"})
            r = c.getresponse(); data = r.read().decode(); c.close()
            return r.status, json.loads(data)
        try:
            call("POST", "/api/reset", "{}")
            for raw in ('[1,2]', '"hi"', '123', 'null', 'true', '{bad json', ''):
                if raw == '':
                    continue  # empty body is a valid empty object
                status, d = call("POST", "/api/entry", raw)
                self.assertEqual(status, 400, raw)
                self.assertEqual(d["code"], "bad_request", raw)
                self.assertNotRegex(d["error"], r"Expecting|invalid literal|Traceback")
            status, d = call("GET", "/api/brief?budget=abc")
            self.assertEqual((status, d["code"]), (400, "budget_invalid"))
            status, d = call("POST", "/api/command",
                             json.dumps({"text": "today sales", "lang": "en", "budget": "abc"}))
            self.assertEqual((status, d["code"]), (400, "budget_invalid"))
            self.assertNotIn("invalid literal", d["error"])
            status, d = call("GET", "/api/brief?budget=6000&lang=te")
            self.assertEqual(status, 200)
            self.assertIn("నమస్కారం", d["risks"][0]["draft"])
            status, d = call("PUT", "/api/entry", "{}")
            self.assertEqual((status, d["code"]), (405, "method_not_allowed"))
            status, d = call("POST", "/api/entry",
                             json.dumps({"text": "Arjun took flour for 450, will pay tomorrow"}))
            self.assertEqual(status, 200)
            self.assertEqual(d["customer"], "Arjun")
            self.assertEqual(d["entry"]["due"], "2026-12-27")
        finally:
            call("POST", "/api/reset", "{}")
            srv.shutdown(); srv.server_close()

class LanguageScriptTests(unittest.TestCase):
    """English primary; native languages in native script only.

    Every letter/mark of every core dictionary string, draft and spoken
    reply must sit in that language's Unicode block (digits, rupee sign,
    punctuation and emoji allowed) — zero Latin, zero Hinglish.
    """
    BLOCKS = {"hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F),
              "te": (0x0C00, 0x0C7F), "ta": (0x0B80, 0x0BFF),
              "bn": (0x0980, 0x09FF)}

    def native_only(self, lang, text):
        lo, hi = self.BLOCKS[lang]
        for ch in re.sub(r"\{[^}]*\}", "", str(text)):
            if ch.isalpha() or unicodedata.combining(ch):
                cp = ord(ch)
                if not (lo <= cp <= hi or cp in (0x200C, 0x200D, 0xFE0F)):
                    return False
        return True

    def test_english_is_primary_default(self):
        self.assertEqual(list(core.LANGS)[0], "en")
        b = core.morning_brief(core.fresh_state())
        self.assertTrue(all("convenient" in r["draft"]
                            for r in b["risks"] if r["draft"]))
        r = core.handle_command(core.fresh_state(), "today sales")
        self.assertEqual(r["lang"], "en"); self.assertIn("Today's sales", r["reply"])
        r = core.handle_command(core.fresh_state(), "today sales", lang="xx")
        self.assertEqual(r["lang"], "en")

    def test_core_dictionaries_native_script_only(self):
        for lang in self.BLOCKS:
            for tpl in core._DRAFT[lang]:
                self.assertTrue(self.native_only(lang, tpl), (lang, tpl))
            for mapping in (core._ITEM_LOC[lang], core._UNIT_LOC[lang],
                            core.NAME_LOC[lang], core.ITEM_LOC[lang]):
                for v in mapping.values():
                    self.assertTrue(self.native_only(lang, v), (lang, v))

    def test_drafts_and_replies_native_script_only(self):
        cmds = {"hi": ["बिक्री", "स्टॉक", "उधार", "दिवाली", "संदेश", "नमस्ते"],
                "te": ["అమ్మకాలు", "స్టాక్", "అప్పు", "దీపావళి", "సందేశం", "నమస్కారం"],
                "ta": ["விற்பனை", "இருப்பு", "கடன்", "தீபாவளி", "செய்தி", "வணக்கம்"],
                "bn": ["বিক্রি", "মজুত", "ধার", "দীপাবলি", "বার্তা", "নমস্কার"],
                "mr": ["विक्री", "साठा", "उधारी", "दिवाळी", "संदेश", "नमस्कार"]}
        for lang, words in cmds.items():
            b = core.morning_brief(core.fresh_state(), 6000, False, lang)
            for r in b["risks"]:
                if r["draft"]:
                    self.assertTrue(self.native_only(lang, r["draft"]),
                                    (lang, r["draft"]))
            for cmd in words:
                reply = core.handle_command(
                    core.fresh_state(), cmd, lang=lang)["reply"]
                self.assertTrue(self.native_only(lang, reply), (lang, reply))

    def test_english_replies_no_hinglish_no_native_script(self):
        for cmd in ("today's sales", "low stock", "credit book", "hello",
                    "festival tip", "reminder"):
            reply = core.handle_command(
                core.fresh_state(), cmd, lang="en")["reply"]
            self.assertIsNone(HINGLISH.search(reply), reply)
            self.assertIsNone(re.search(
                r"[\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f]",
                reply), reply)


class TesterRecheckRound2Tests(unittest.TestCase):
    """Round-2 recheck: native bill names must top up, never duplicate."""
    def test_every_sku_alias_all_six_languages(self):
        # Audit: first word of every localized item name (5 native
        # languages) and of every English inventory name must resolve
        # through BILL_ALIASES to that item's own sku.
        sku_of = {x["name"]: x["sku"] for x in core.fresh_state()["inventory"]}
        self.assertEqual(len(sku_of), 8)
        for lang, mapping in core.ITEM_LOC.items():
            self.assertEqual(set(mapping), set(sku_of), lang)
            for name, loc in mapping.items():
                self.assertEqual(core.BILL_ALIASES.get(loc.split()[0]),
                                 sku_of[name], (lang, name, loc))
        for name, sku in sku_of.items():
            self.assertEqual(core.BILL_ALIASES.get(name.split()[0].lower()),
                             sku, name)

    def test_recheck_alias_gaps_top_up_not_duplicate(self):
        # Telugu/Tamil/Bengali snack + Marathi biscuit were missing:
        # each created a duplicate stock row instead of topping up.
        for text, sku in (("నమ్కీన్ 3 × 20", "snack"),
                          ("நம்கீன் 3 × 20", "snack"),
                          ("নমকিন 3 × 20", "snack"),
                          ("बिस्कीट 3 × 20", "biscuit")):
            state = core.fresh_state()
            before = next(x["stock"] for x in state["inventory"]
                          if x["sku"] == sku)
            r = core.add_bill(state, text)
            self.assertEqual(r["added"][0]["sku"], sku, text)
            self.assertEqual(len(state["inventory"]), 8, text)
            self.assertEqual(next(x["stock"] for x in state["inventory"]
                                  if x["sku"] == sku), before + 3, text)


if __name__ == "__main__":
    unittest.main()
