# KiranaMitra — Five-Pass Exhaustive Touch Test

**Verdict: PASS — 5 full passes × 323 checks = 1,615 checks, 0 failures.**
No product bug found. Nothing was deployed and no hackathon entry was submitted.

- Date: 22 Dec 2026, ~01:27–01:40 IST (overnight run, monu asleep)
- Tester role in the three-agent loop; product code was **not** modified by the tester.
  Only the new test harness `tests/five_pass.js` was written/fixed.
- Artifact under test: `demo-standalone.html`, regenerated first with
  `python3 make_demo.py` (343,780 bytes on disk,
  sha256 `5b7b64efee23d178df45c22b4e534cab57ac4c5ff42b4c3513b2f2f4e6a09ef5`).
- Reproduce: `python3 make_demo.py && node tests/five_pass.js`
  (verbose per-check output: `FIVE_PASS_VERBOSE=1 node tests/five_pass.js`;
  ~31 s per pass, mostly real speech-pause/restart timers).

## Method

Each pass loads the **real** `demo-standalone.html` script into a fresh fake DOM
(patterns reused from `tests/back_nav.js` / `tests/smoke_ui.js` /
`tests/harness_standalone.js`) and clicks/types/keys through the UI the way a
browser dispatches events (target → ancestors → document delegation).
Inline `on*` attributes are never executed, matching the demo-iframe condition
that originally broke the back button — so every control must work through
JS-bound handlers or `data-action` delegation.

Destructive actions are isolated with the real **Reset** button between
instances, so *every* button instance is clicked in every pass, not one of
each kind: all 5 Approve, all 5 Reject, all 8 Mark Paid, all 6 order-status
buttons, plus/minus for all 8 SKUs, all 6 customer rows on both credit pages,
all 6 language pills and all 6 Profile language options, all 6 agent rows.

A coverage assertion at the end of each pass fails the pass unless all
**110 expected touchable-element kinds** were actually touched
(117 kinds were touched, including extra inputs/selects).

Speech recognition, `getUserMedia`, and speech synthesis are simulated
fakes (grant/deny/error/interim/final transcripts, utterance capture), so the
*product's* permission-first flow, conversation loop, stop handling, banner
routing, and voice-picker scoring are exercised end to end — but no real
microphone, speaker, or browser was used (see Limits).

## Results per pass

| Pass | Checks | Failures | Time |
|------|--------|----------|------|
| 1 | 323/323 | 0 | 30.9 s |
| 2 | 323/323 | 0 | 30.9 s |
| 3 | 323/323 | 0 | 30.6 s |
| 4 | 323/323 | 0 | 30.6 s |
| 5 | 323/323 | 0 | 30.6 s |

Identical section counts in every pass:

| Section | Checks/pass | What it covers |
|---------|-------------|----------------|
| static | 9 | no inline handlers, 8 distinct embedded WebP product photos, no cartoon SVG, native details/summary markup, slider/toggle markup, language-bar-hide + mic-expand CSS, offline engine present |
| home | 6 | English-primary first screen, pills order/names, mic card text, 3 small buttons (Sale ₹4,850 / Low 3 / Credit ₹8,215, nothing else), date/status/festival/bill rows, bell badge 12, bottom nav |
| detail-sale | 2 | Today's Sale detail (amount, +12% vs yesterday, 68 orders), back |
| detail-low | 14 | Low Stock detail, 3 rows with real photos, every row → stock sheet, 4 close methods, every nested Order button → Stock → back, Enter/Space on rows, Enter on nested button does not open sheet |
| detail-credit | 17 | Credit Book detail (₹8,215, 6 rows), every customer sheet + rotating close methods, Enter, Write credit → udhaar → back → home |
| bell | 8 | alerts sheet ×4 opens: 12 rows in urgent → orders → stock order; close via sheet-back / Close / backdrop / Escape |
| festival | 6 | festival card → Stock → back; festival toggle on/off; +7-days and supplier-delay scenario buttons |
| bill | 23 | bill scan from home ×4 close methods, Stock bill row click/Enter/Space, photo choose + preview, add stock (flour 6 / sugar 10 / oil 9, ₹2,520), double-tap duplicate protection, edited bill adds again, 5 invalid bills rejected |
| profile | 16 | avatar → Profile/My shop, profile avatar toast, 6 agent rows expand/collapse, 3 summaries, audit never-auto text, back, nav tabs |
| stock | 27 | 8 rows / 8 distinct real photos with alt text; every SKU sheet +1/−1 with qty shown; Enter on row; minus-at-zero rejected + button re-enabled; budget slider 0/3000/6000/15000/6000 within budget; reorder photos |
| orders | 21 | 5 orders, exact status-button set, payment select, 8 invalid adds rejected, add order for Cash/UPI/Credit, every status button (o3/o4/o5 × deliver/pack/cancel) with sales totals, pack→deliver chain counts sales once, back |
| credit | 20 | udhaar page grouped rows (Mohan once), every row sheet + closes, Enter, write credit empty/invalid/English/Hindi-via-Enter, back chain |
| reminder | 38 | Approve **and** Reject for every draft entry (e1, e3, e4, e5, e6): decided state, draft hidden, decided note on reopen, **never auto-sent** (log only, toast says not actually sent); Mark Paid for all 8 entries with exact open-credit totals; healthy customers have no draft/buttons |
| nav | 6 | hardware back closes sheet then page, forward harmless, extra back after in-app back harmless, sandboxed iframe (pushState throws) open/sheet/back ×3 |
| language | 33 | every pill from the visible bar (English first/primary; Hindi total Devanagari; Telugu/Tamil/Bengali/Marathi native script only — whole rendered page incl. customer sheet, bill sheet, mic banner, photo alts, aria labels; zero Latin/Hinglish), bar disappears, localized working back labels, every Profile select option staying on Profile |
| voice-picker | 15 | per-language named natural voice wins (Neerja/Prabhat, Swara/Madhur, Shruti/Mohan, Pallavi/Valluvar, Tanishaa/Bashkar, Aarohi/Manohar), robotic-only → null (never a silent robot), wrong-language → null, consistent voice per language, spoken-text/sentence/chunk rules (≤12-word chunks) |
| voice-typing | 22 | typed sales command in all 6 languages → reply in script + spoken in correct locale/voice at rate 0.93 pitch 1.0; quick chips ×3; Enter to send; empty command toast; voice-reply toggle off/on; tap/Enter/Space on listening line opens typing |
| mic | 15 | English + Hindi conversations: `getUserMedia` permission prompt **before** recognition starts, interim transcript, final transcript → reply + spoken reply → **listens again** → second turn → Stop; no-speech auto-restart; no-natural-voice honest note with robot not used |
| mic-stop | 5 | mic tap while listening, mic tap while speaking, stop-after-final-transcript via Stop button / mic tap / language switch (nothing sent, nothing spoken) |
| mic-denied | 17 | denied top-level, no device, mic busy, insecure address, unsupported browser, iframe-https (open-full-screen + copy-link buttons actually work), iframe-blob (manual instruction, no dead buttons), SR not-allowed/audio-capture/network/language errors — every case: honest banner, typing fallback shown and answering, no fake listening, raw error code not shown |
| reset | 2 | dirty-state reset: English primary, language bar back, budget 6000, seed stock/orders/credit, festival off, details closed, inputs cleared, toggle on, home |
| coverage | 1 | all 110 expected touchable-element kinds touched |

## Companion suites (same regenerated demo, re-run by tester)

| Suite | Result |
|-------|--------|
| `node tests/back_nav.js` | 62/62 pass |
| `node tests/harness_standalone.js` | all pass (67 PASS lines) |
| `node tests/smoke_ui.js` | 91/91 pass |
| `python3 -m unittest discover -s tests` | 66 tests OK (48 core + 18 voice-actions) |
| `node tests/voice_actions.js` | 22/22 pass (JS engine parity + localStorage persistence) |
| `node tests/proof_voice_actions.js` | headless-Chrome typed Ramesh flow pass (ask amount -> write -> home ₹8,215->₹8,715 -> reload persists -> undo) |

## Product bugs found

**None.** Every button/touchable element behaved as designed in all five passes.

Observations for the builder/judge (not failures):

1. When no natural voice exists for the chosen language, the honest
   "no natural voice" note appears only after `loadVoices()`' late-voice
   wait (up to ~2.5 s). The written reply is visible immediately; only the
   note is delayed. Acceptable, but worth knowing for the demo script.
2. Hardware **forward** after hardware back is intentionally ignored
   (stale-entry guard in the popstate handler); in-app navigation is
   unaffected.
3. Approve-reminder toast correctly states the message was *not actually
   sent* in the demo — the never-auto-send guarantee is visible to judges.

## Harness bugs found and fixed during the run (tester-side only)

The first full run scored 317/323 per pass; all 6 failures were in the new
harness, not the product, and were fixed in `tests/five_pass.js` only:
`classList.toggle()` without a second argument must flip; `scoreVoice(v, lang)`
argument order; the `URL` stub must be a real constructor (`frameTarget()`
uses `new URL(...)`, which had hidden the iframe open/copy buttons);
HTML-escaped apostrophe in the interim transcript; healthy-sheet wording
("no message needed"); initial nav "on" class lives in `innerHTML`.
After those fixes the clean run above was recorded from a fresh
`python3 make_demo.py`.

## Limits of this test (what it does not prove)

- No real browser, microphone, speaker, or device voices: recognition/TTS/
  permission are simulated, so real-world mic permission UX and actual voice
  naturalness on monu's phone/laptop still need his morning check.
- No visual/layout verification (fake DOM has no rendering): first-screen
  match to monu's reference, spacing, and image appearance are not judged here.
- Native browser behaviours are simulated and labelled in the harness:
  `<details>/<summary>` toggling, checkbox/select values, textarea prefill,
  file-picker label. Their markup is asserted statically.
- The standalone in-browser engine is the system under test; the Python
  `app.py` server path is covered by the 48 unit tests, not by clicking.

## Re-run 24 Dec 2026 (KM-VOICE-ACTIONS-v2 build)

Same result on the voice-actions build: **5 passes x 323 = 1,615 checks, 0 failures** (mic/TTS still simulated; real-device mic remains monu's check). New companion suites above all pass.

## Re-run 24 Dec 2026 (KM-VOICE-ACTIONS-v3 + manual + Add build)

**5 passes x 336 = 1,680 checks, 0 failures** (mic/TTS simulated; real-device
mic remains monu's check). Per-pass inventory grew 323 -> 336: + Add flows in
Today's Sale (invalid refused in place, cancel, valid 4850 -> 6050), Credit
Book (Ramesh Kumar separate from Gupta, 8215 -> 8715), Stock (sugar 6 -> 16),
Orders (5 -> 6, Priya on top), Udhaar + Add form open/cancel, plus Add-button
labels in the language-purity inventory. Companion suites same day: Python
75 tests OK, JS voice actions 77 checks, add_buttons 19 checks, back-nav 62,
smoke + harness PASS. Standalone artifact 445,421 bytes, md5
38673b5fb5ca796cf6def3812934018a (deploy copies identical).
