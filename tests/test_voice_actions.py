"""KM-VOICE-ACTIONS-v3 (2026-12-24): live voice actions in core.py.

Monu's complaint: voice had only 3 minimal options and saying
"Ramesh has taken udhaar, add that in the list" did nothing. These tests
prove natural talk now really changes the shop, asks follow-ups for
missing slots, replies with actual updated facts, and can undo.
The JS demo engine mirrors this; tests/voice_actions.js proves parity.
Run: python3 -m unittest tests.test_voice_actions
"""
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import core


def bal(state, name="Ramesh Gupta"):
    c = next(x for x in state["customers"] if x["name"] == name)
    return sum(e["amount"] for e in state["entries"]
               if e["customer"] == c["id"] and not e["paid"])


class VoiceActionsTests(unittest.TestCase):
    def setUp(self):
        self.s = core.fresh_state()  # Ramesh owes 850 + 225 = 1075

    def cmd(self, text, lang="en"):
        return core.handle_command(self.s, text, lang=lang)

    def test_version_marker(self):
        self.assertEqual(core.VERSION, "KM-VOICE-ACTIONS-v3 2026-12-24")

    def test_monu_sentence_asks_amount_then_writes(self):
        r = self.cmd("Ramesh has taken udhaar, add that in the list")
        self.assertEqual(r["intent"], "ask_credit")
        self.assertIn("how much", r["reply"])
        self.assertEqual(bal(self.s), 1075)  # nothing written yet
        r = self.cmd("500")
        self.assertEqual(r["intent"], "add_credit")
        self.assertEqual(bal(self.s), 1575)
        self.assertIn("₹1,575", r["reply"])  # actual new balance

    def test_credit_variants(self):
        for text, amt in [
            ("Ramesh has taken udhaar 500", 500),
            ("Ramesh ko 500 udhaar diya", 500),
            ("add 500 credit for Ramesh Gupta", 500),
            ("add ₹1,000 credit for Ramesh", 1000),
            ("Ramesh ko paanch sau udhaar diya", 500),
            ("Ramesh ne ek hazar udhaar liya", 1000),
            ("रमेश ने 500 उधार लिया", 500),
            ("रमेश को पाँच सौ उधार दिया", 500),
            ("रमेश ने एक हज़ार उधार लिया", 1000),
            ("Ramesh took flour for 450, will pay in 5 days", 450),
        ]:
            s = core.fresh_state()
            r = core.handle_command(s, text)
            self.assertEqual(r["intent"], "add_credit", text)
            self.assertEqual(bal(s), 1075 + amt, text)

    def test_credit_on_name_patterns_first_time(self):
        # Monu real-phone 26 Dec: "add rupees 300 credit on Suresh name"
        # asked whose name; name+amount were both already spoken.
        for text in [
            "add rupees 300 credit on Suresh name",
            "add 300 rupees credit on Suresh's name",
            "add credit of 300 on Suresh",
            "Suresh name pe 300 udhaar likho",
            "Suresh ke naam pe 300 udhaar likho",
            "add rupees 300 credit in name of Suresh",
        ]:
            s = core.fresh_state()
            r = core.handle_command(s, text)
            self.assertEqual(r["intent"], "add_credit", text)
            self.assertEqual(bal(s, "Suresh"), 300, text)
            self.assertIn("₹300", r["reply"], text)

    def test_credit_missing_name_followup_and_new_customer(self):
        r = self.cmd("add 700 credit")
        self.assertEqual(r["intent"], "ask_credit")
        r = self.cmd("Arjun Sharma")
        self.assertEqual(r["intent"], "add_credit")
        self.assertTrue(any(c["name"] == "Arjun Sharma" for c in self.s["customers"]))
        self.assertEqual(bal(self.s, "Arjun Sharma"), 700)

    def test_repayment_part_full_and_overpay(self):
        r = self.cmd("Ramesh paid 200")
        self.assertEqual(r["intent"], "repay")
        self.assertEqual(bal(self.s), 875)
        self.assertIn("₹875", r["reply"])
        r = self.cmd("Ramesh paid 9999")  # overpay: refused, asks again
        self.assertEqual(r["intent"], "ask_repay")
        self.assertEqual(bal(self.s), 875)
        r = self.cmd("875")
        self.assertEqual(r["intent"], "repay")
        self.assertEqual(bal(self.s), 0)
        self.assertIn("fully clear", r["reply"])
        r = self.cmd("Ramesh paid 100")  # nothing due now
        self.assertEqual(r["intent"], "repay_none")

    def test_repayment_asks_amount_and_full_word(self):
        r = self.cmd("Ramesh ne paise diye")
        self.assertEqual(r["intent"], "ask_repay")
        r = self.cmd("pura")
        self.assertEqual(r["intent"], "repay")
        self.assertEqual(bal(self.s), 0)

    def test_sale_add_and_query(self):
        r = self.cmd("add sale 1200")
        self.assertEqual(r["intent"], "add_sale")
        self.assertEqual(self.s["sales"]["today"], 6050)
        self.assertIn("₹6,050", r["reply"])
        r = self.cmd("aaj ki bikri batao")
        self.assertEqual(r["intent"], "sales")
        self.assertIn("6050", r["reply"].replace(",", ""))

    def test_stock_add_reduce_query_and_overreduce(self):
        sugar = next(x for x in self.s["inventory"] if x["sku"] == "sugar")
        r = self.cmd("add 10 sugar stock")
        self.assertEqual(r["intent"], "stock_update")
        self.assertEqual(sugar["stock"], 16)
        r = self.cmd("sugar kitna hai")
        self.assertEqual(r["intent"], "stock_query")
        self.assertIn("16", r["reply"])
        r = self.cmd("reduce sugar stock by 100")  # refused, asks again
        self.assertEqual(r["intent"], "ask_stock")
        self.assertEqual(sugar["stock"], 16)
        r = self.cmd("6")
        self.assertEqual(r["intent"], "stock_update")
        self.assertEqual(sugar["stock"], 10)

    def test_order_add_query_deliver(self):
        r = self.cmd("new order for Priya, atta, 450")
        self.assertEqual(r["intent"], "add_order")
        r = self.cmd("pending orders kitne hai")
        self.assertEqual(r["intent"], "orders_query")
        self.assertIn("4 orders", r["reply"])
        before = self.s["sales"]["today"]
        r = self.cmd("Priya order delivered")
        self.assertEqual(r["intent"], "order_status")
        self.assertEqual(self.s["sales"]["today"], before + 450)

    def test_balance_and_credit_book_queries(self):
        r = self.cmd("Ramesh ka kitna udhaar hai")
        self.assertEqual(r["intent"], "balance")
        self.assertIn("₹1,075", r["reply"])
        r = self.cmd("credit book")
        self.assertEqual(r["intent"], "credit_list")

    def test_low_stock_query_and_mark_for_ordering(self):
        r = self.cmd("kam stock kya hai?")
        self.assertEqual(r["intent"], "low_stock")
        r = self.cmd("order low stock")
        self.assertEqual(r["intent"], "reorder_marked")
        self.assertTrue(self.s["reorder_marks"])
        self.assertIn("approval", r["reply"])  # draft only, never auto-order

    def test_reminder_draft_only_named(self):
        r = self.cmd("reminder for Mohan")
        self.assertEqual(r["intent"], "reminder")
        self.assertTrue(r["data"]["draft_only"])
        self.assertIn("without your approval", r["reply"])

    def test_undo_last_action(self):
        self.cmd("Ramesh has taken udhaar 500")
        self.assertEqual(bal(self.s), 1575)
        r = self.cmd("undo")
        self.assertEqual(r["intent"], "undo")
        self.assertEqual(bal(self.s), 1075)
        r = self.cmd("undo")  # nothing left
        self.assertEqual(r["intent"], "undo_none")

    def test_cancel_pending(self):
        self.cmd("Ramesh has taken udhaar, add that in the list")
        r = self.cmd("cancel")
        self.assertEqual(r["intent"], "cancelled")
        r = self.cmd("500")  # no pending: not written as credit
        self.assertNotEqual(r["intent"], "add_credit")
        self.assertEqual(bal(self.s), 1075)

    def test_general_talk_is_conversational_not_menu(self):
        for text, intent in [("hello", "greeting"), ("thanks", "thanks"),
                             ("what can you do", "help"),
                             ("what is the weather", "unknown")]:
            r = self.cmd(text)
            self.assertEqual(r["intent"], intent, text)
            self.assertGreater(len(r["reply"]), 30)

    def test_stop_intent(self):
        r = self.cmd("bas")
        self.assertEqual(r["intent"], "stop")
        self.assertTrue(r["data"]["stop"])

    def test_hindi_replies_native_script(self):
        r = self.cmd("रमेश ने 500 उधार लिया", lang="hi")
        self.assertEqual(r["intent"], "add_credit")
        self.assertNotRegex(r["reply"], r"[A-Za-z]")
        self.assertIn("रमेश गुप्ता", r["reply"])
        r = self.cmd("रमेश का कितना उधार है", lang="hi")
        self.assertEqual(r["intent"], "balance")
        self.assertNotRegex(r["reply"], r"[A-Za-z]")

    def test_all_languages_action_replies_native(self):
        blocks = {"hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F),
                  "te": (0x0C00, 0x0C7F), "ta": (0x0B80, 0x0BFF),
                  "bn": (0x0980, 0x09FF)}
        for lang, (lo, hi) in blocks.items():
            s = core.fresh_state()
            for text in ("Ramesh has taken udhaar 500", "Ramesh paid 100",
                         "add sale 300", "add 2 sugar stock", "hello",
                         "what is the weather", "undo"):
                r = core.handle_command(s, text, lang=lang)
                for ch in r["reply"]:
                    if ch.isalpha():
                        self.assertTrue(lo <= ord(ch) <= hi or ord(ch) in (0x200C, 0x200D),
                                        (lang, text, r["reply"]))

    # ---- judge must-fixes v3 ----
    def test_cancel_always_wins_every_phrase(self):
        phrases = ["nahi", "nahi rehne do", "rehne do", "mat karo",
                   "mat likho", "chhodo", "cancel karo", "never mind",
                   "forget it", "रहने दो", "मत करो", "नहीं रहने दो"]
        for phrase in phrases:
            s = core.fresh_state()
            r = core.handle_command(s, "Ramesh has taken udhaar, add that in the list")
            self.assertEqual(r["intent"], "ask_credit", phrase)
            r = core.handle_command(s, phrase)
            self.assertEqual(r["intent"], "cancelled", phrase)
            self.assertIn("Nothing was changed", r["reply"], phrase)
            r = core.handle_command(s, "500")  # bare amount writes nothing
            self.assertNotEqual(r["intent"], "add_credit", phrase)
            self.assertEqual(bal(s), 1075, phrase)
        # cancel also wins over repay / sale / stock / order pendings
        for start in ["Ramesh paid", "add sale", "sugar stock badhao",
                      "new order for Priya, atta"]:
            s = core.fresh_state()
            core.handle_command(s, start)
            r = core.handle_command(s, "nahi rehne do")
            self.assertEqual(r["intent"], "cancelled", start)
            self.assertIsNone(s.get("_pending"), start)

    def test_cancel_reply_all_six_languages(self):
        blocks = {"hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F),
                  "te": (0x0C00, 0x0C7F), "ta": (0x0B80, 0x0BFF),
                  "bn": (0x0980, 0x09FF)}
        for lang, (lo, hi) in blocks.items():
            s = core.fresh_state()
            core.handle_command(s, "Ramesh has taken udhaar", lang=lang)
            r = core.handle_command(s, "nahi rehne do", lang=lang)
            self.assertEqual(r["intent"], "cancelled", lang)
            for ch in r["reply"]:
                if ch.isalpha():
                    self.assertTrue(lo <= ord(ch) <= hi, (lang, r["reply"]))
        s = core.fresh_state()
        r = core.handle_command(s, "forget it", lang="en")
        self.assertIn("Nothing was changed", r["reply"])

    def test_different_surname_never_merges(self):
        # credit: ask first, no write, new answer creates separate customer
        r = self.cmd("add 500 credit for Ramesh Kumar")
        self.assertEqual(r["intent"], "ask_credit")
        self.assertIn("Ramesh Gupta", r["reply"])
        self.assertIn("Ramesh Kumar", r["reply"])
        self.assertEqual(bal(self.s), 1075)
        r = self.cmd("Kumar")
        self.assertEqual(r["intent"], "add_credit")
        self.assertEqual(bal(self.s), 1075)  # Gupta untouched
        self.assertEqual(bal(self.s, "Ramesh Kumar"), 500)
        # existing answer writes to Gupta
        s = core.fresh_state()
        core.handle_command(s, "Ramesh Kumar ko 500 udhaar diya")
        r = core.handle_command(s, "Gupta")
        self.assertEqual(r["intent"], "add_credit")
        self.assertEqual(bal(s), 1575)
        # repayment / balance / reminder ask too, nothing touched
        for text, answer, intent in [
                ("Ramesh Kumar paid 200", "Gupta", "repay"),
                ("Ramesh Kumar ka kitna udhaar hai", "Gupta", "balance"),
                ("reminder for Ramesh Kumar", "Gupta", "reminder")]:
            s = core.fresh_state()
            r = core.handle_command(s, text)
            self.assertTrue(r["intent"].startswith("ask_"), text)
            self.assertEqual(bal(s), 1075, text)
            r = core.handle_command(s, answer)
            self.assertEqual(r["intent"], intent, text)
        s = core.fresh_state()
        core.handle_command(s, "Ramesh Kumar paid 200")
        r = core.handle_command(s, "new")
        self.assertEqual(r["intent"], "repay_none")
        self.assertEqual(bal(s), 1075)

    def test_amount_table(self):
        for text, amt in [
                ("Ramesh ko 2k udhaar diya", 2000),
                ("Ramesh ko ₹2k udhaar diya", 2000),
                ("Ramesh ko 1.5k udhaar diya", 1500),
                ("Ramesh ko aadha hazar udhaar diya", 500),
                ("Ramesh ko saade paanch sau udhaar diya", 550),
                ("Ramesh ko dedh hazar udhaar diya", 1500),
                ("Ramesh ko dhai sau udhaar diya", 250)]:
            s = core.fresh_state()
            r = core.handle_command(s, text)
            self.assertEqual(r["intent"], "add_credit", text)
            self.assertEqual(bal(s), 1075 + amt, text)

    def test_ek_is_article_and_bad_amounts_refused(self):
        r = self.cmd("Ramesh ko ek udhaar diya")
        self.assertEqual(r["intent"], "ask_credit")  # not ₹1
        self.assertEqual(bal(self.s), 1075)
        r = self.cmd("500")
        self.assertEqual(bal(self.s), 1575)
        for text in ["Ramesh ko -500 udhaar diya", "Ramesh paid minus 200",
                     "Ramesh ko 0 udhaar diya", "add sale -500",
                     "add sale 0", "Ramesh paid zero"]:
            s = core.fresh_state()
            r = core.handle_command(s, text)
            self.assertTrue(r["intent"].startswith("ask_"), text)
            self.assertIn("not right", r["reply"], text)
            self.assertEqual(bal(s), 1075, text)
            self.assertEqual(s["sales"]["today"], 4850, text)
            r = core.handle_command(s, "500")  # corrected amount completes it
            self.assertIn(r["intent"], ("add_credit", "repay", "add_sale"), text)

    def test_bare_intents_ask_chain(self):
        for start in ["add credit", "udhaar add karo", "credit likho"]:
            s = core.fresh_state()
            r = core.handle_command(s, start)
            self.assertEqual(r["intent"], "ask_credit", start)
            self.assertIn("whose name", r["reply"], start)
            r = core.handle_command(s, "Ramesh")
            self.assertIn("how much", r["reply"], start)
            r = core.handle_command(s, "500")
            self.assertEqual(r["intent"], "add_credit", start)
            self.assertEqual(bal(s), 1575, start)
        r = self.cmd("payment")
        self.assertEqual(r["intent"], "ask_repay")
        r = self.cmd("Ramesh")
        self.assertIn("how much", r["reply"])
        r = self.cmd("200")
        self.assertEqual(bal(self.s), 875)
        s = core.fresh_state()
        r = core.handle_command(s, "sale")
        self.assertEqual(r["intent"], "ask_sale")
        r = core.handle_command(s, "1200")
        self.assertEqual(s["sales"]["today"], 6050)
        s = core.fresh_state()
        r = core.handle_command(s, "sugar stock badhao")
        self.assertEqual(r["intent"], "ask_stock")
        r = core.handle_command(s, "10")
        sugar = next(x for x in s["inventory"] if x["sku"] == "sugar")
        self.assertEqual(sugar["stock"], 16)

    def test_one_truth_numbers(self):
        r = self.cmd("low stock")
        self.assertEqual(r["intent"], "low_stock")
        self.assertIn("3 to order now", r["reply"])
        for name in ["Flour 4", "Milk 500ml 40", "Bread 22"]:
            self.assertIn(name, r["reply"])
        self.assertIn("3 more running low (6 low in all)", r["reply"])
        self.assertEqual((r["data"]["now"], r["data"]["soon"],
                          r["data"]["total"]), (3, 3, 6))
        for text in ["who owes", "credit list dikhao", "kis ka udhaar hai"]:
            r = self.cmd(text)
            self.assertEqual(r["intent"], "credit_list", text)
            self.assertEqual(r["reply"].count("Mohan Yadav"), 1, text)
            self.assertIn("Mohan Yadav ₹2230", r["reply"], text)
        r = self.cmd("reminder for Mohan")
        self.assertIn("₹2,230 in total", r["reply"])
        self.assertIn("₹1,750 entry", r["reply"])
        self.assertTrue(r["data"]["draft_only"])
        self.assertEqual(r["data"]["draft"]["amount"]
                         if "draft" in r["data"] else
                         r["data"]["risk"]["amount"], 1750)
        r = self.cmd("order low stock")
        self.assertIn("3 to order now", r["reply"])
        self.assertIn("6 in all", r["reply"])

    def test_galat_ho_gaya_is_undo(self):
        self.cmd("Ramesh has taken udhaar 500")
        r = self.cmd("galat ho gaya")
        self.assertEqual(r["intent"], "undo")
        self.assertEqual(bal(self.s), 1075)

    def test_manual_add_same_state(self):
        r = core.manual_add(self.s, "credit", name="Ramesh Kumar",
                            amount=500, item="atta")
        self.assertEqual(r["customer"], "Ramesh Kumar")
        self.assertEqual(bal(self.s), 1075)  # Gupta untouched
        self.assertEqual(bal(self.s, "Ramesh Kumar"), 500)
        r = core.manual_add(self.s, "credit", name="Ramesh", amount=200)
        self.assertEqual(r["customer"], "Ramesh Gupta")
        self.assertEqual(bal(self.s), 1275)
        r = core.manual_add(self.s, "sale", amount=1200, item="sugar",
                            customer="Priya")
        self.assertEqual(self.s["sales"]["today"], 6050)
        r = core.manual_add(self.s, "stock", sku="sugar", qty=10)
        self.assertEqual(r["stock"], 16)
        r = core.manual_add(self.s, "stock", name="Coffee", qty=5, price=180)
        self.assertEqual((r["name"], r["stock"]), ("Coffee", 5))
        r = core.manual_add(self.s, "order", customer="Priya", item="atta",
                            amount=450)
        self.assertEqual(r["order"]["status"], "pending")
        for bad in [dict(kind="credit", name="", amount=5),
                    dict(kind="credit", name="X", amount=0),
                    dict(kind="sale", amount=-5),
                    dict(kind="stock", name="New", qty=2),
                    dict(kind="stock", sku="sugar", qty=0),
                    dict(kind="order", customer="", item="atta", amount=5)]:
            with self.assertRaises(ValueError, msg=str(bad)):
                core.manual_add(self.s, **bad)


if __name__ == "__main__":
    unittest.main()
