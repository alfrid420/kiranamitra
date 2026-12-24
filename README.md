# KiranaMitra

**Live demo:** https://kiranamitra-pearl.vercel.app/

**Repo:** https://github.com/alfrid420/kiranamitra

A voice-first shop assistant for a small kirana (grocery) store. The
shopkeeper taps and speaks — in Hindi first, or Telugu, Tamil, Bengali,
Marathi or English — to write credit (udhaar), record payments and
sales, ask stock questions ("atta kitna bacha hai", "chai kitni bachi
hai", "how much sugar is left"), and see today's sales, low stock and
the credit book at a glance.

Beyond commands, KiranaMitra talks like a shop companion and answers
from the shop's own numbers: "Diwali pe bikri zyada hogi kya",
"Diwali ke liye kya stock karu", "garmi me kya bikega", "bikri kaise
badhau", "udhaar zyada hai kya karu", "kaunsa saaman bikta hai",
"order kab karu", "munafa kaise badhau", "kaise ho", "tum kaun ho".
Follow-ups work too: after writing Sonu's credit, "uska kitna udhaar
hai" answers Sonu's balance.

## Winning features

- **🌅 Subah report (morning report)** — Home button or say "subah
  report": yesterday/today sales, waiting orders, open + overdue
  credit, top customer to collect from, low stock, expiry watch and
  the reorder plan, in one sheet and one spoken summary.
- **Festival forecast** — Diwali, Holi, Eid, Rakhi, New Year,
  monsoon, summer, winter: demand multipliers applied to real stock
  and daily sales, with per-item "have X, order Y more" (perishables
  capped by shelf life so milk is never over-ordered).
- **Clear units everywhere** — every quantity carries its unit and
  pack size, in chat, cards, reorder, subah report, festival
  forecast and speech: "आटा 4 पैकेट (5 किलो वाले)", "तेल 3 बोतल
  (1 लीटर)", "दूध 40 पैकेट (500 मि.ली. वाले)" (spoken "आधा लीटर
  वाले"), "चावल 3 बोरी (25 किलो वाली)", "चीनी 6 किलो", "ब्रेड 22
  पैकेट". Per-item unit/pack data is defined once in the app.
- **Smart reorder → WhatsApp copy** — budget-aware supplier list with
  unit quantities, per-unit cost and total, ready to copy or share on
  WhatsApp. Sending is always the shopkeeper's manual tap; nothing
  is ever sent automatically.
- **Udhaar reminder draft** — polite reminder per customer with
  Copy / WhatsApp share buttons. Draft only, approve first, never
  auto-sent (demo phone numbers are masked).
- **⏳ Expiry watch** — slow stock that will not sell before expiry
  (biscuit +65, namkeen +59 in the seed) with locked money, plus
  perishables to sell first (milk, bread).
- **▶ Guided demo** — 6 tap-through steps on Home; each "Try it"
  runs the real command on the demo shop.
- **Logo** — [`site/logo.svg`](site/logo.svg): kirana shop awning and
  counter, jute bag with wheat ears and a leaf sprig, folded namaskar
  hands; same mark in the header, favicon and PWA icons (192/512/
  maskable PNGs rendered from the SVG), sized for mobile and desktop.
- **PWA** — installable (manifest + icons + service worker); after
  the first visit the app shell opens offline. Shop data stays in
  `localStorage` on the device.

## Honest demo notes

- **Synthetic data only.** Sharma General Store, its customers, stock
  and sales are made up for the demo. Nothing here is a real shop's
  data.
- **The conversational brain is local.** Commands and shop advice
  run in the browser by fixed rules on the shop's numbers — offline,
  no internet, no fake success. Unknown general questions get an
  honest closest answer with examples, never silence or a canned
  repeat. Weather is honestly "no live data" plus a seasonal tip.
- **Optional online help:** [`api/chat.js`](api/chat.js) is a Vercel
  serverless route for *general unknowns only*. It does nothing
  unless the deployer sets `GROQ_API_KEY` (or `OPENAI_API_KEY`) in
  the server environment — never in the repo or frontend. Without a
  key it returns `501 llm_not_configured` and the app keeps the
  local reply. The model receives only aggregate numbers (no
  customer names/phones), cannot execute anything, and is told
  never to claim it did. **Do not claim "LLM" for a deployment
  without the env key set and verified live.**
- **No reminder is ever sent automatically.** The app only drafts a
  polite reminder; the shopkeeper must approve it, and even then the
  demo does not actually send it.
- **Bill scan is shopkeeper-confirmed text**, not OCR. A photo can be
  attached for reference; the lines typed/confirmed by the
  shopkeeper are what get added, once (duplicate submissions are
  ignored).
- State (stock, credit, orders, language, budget, conversation
  context) is saved on the device with `localStorage`, so a reload
  keeps the shop. "Restart demo" resets everything to the synthetic
  seed, Hindi first.
- Voice quality depends on the voices installed on the device; if no
  natural voice exists for the chosen language, the reply stays as
  prominent text with an honest note instead of a robotic voice.
- Voice shows a **live transcript under the mic** while you speak
  (interim words are display only and never execute; the final words
  stay written with a short confirmation below). Only the final
  transcript runs a command, once. Recognition is continuous,
  auto-restarts with backoff on end/no-speech/network hiccups
  (honest error + typing fallback if it truly cannot listen), with a
  long silence window or tap the mic when done. The app stays silent
  while you speak, never repeats your sentence back, and confirms
  briefly in a natural hi-IN voice, e.g. "हो गया भैया, Sonu के नाम
  एक सौ पचास रुपये उधारी लिख दी।" Every spoken reply passes a TTS
  normalizer: units and money are spoken the human way (500 ml →
  आधा लीटर, 250 g → ढाई सौ ग्राम, 25 kg → पच्चीस किलो, ₹4,850 →
  चार हज़ार आठ सौ पचास रुपये), never as abbreviations or symbols.

## What's inside

Main app: [`site/index.html`](site/index.html) — UI, six-language
strings, the in-browser demo engine (the same rules behind
`/api/brief`, `/api/command`, `/api/action`, `/api/order`,
`/api/bill`, `/api/stock`, `/api/scenario`, `/api/reset`) and the
local conversational brain. Plus PWA assets
([`site/logo.svg`](site/logo.svg),
[`site/manifest.webmanifest`](site/manifest.webmanifest),
[`site/sw.js`](site/sw.js), `site/icons/`) and the optional
[`api/chat.js`](api/chat.js). No build step; open the file or serve
the `site/` folder (service worker needs http/https).

Demo scenarios are on the Home screen and under Stock → More:
festival rush (demand ×1.8), +7 days ahead (more credit turns
overdue), and supplier late (flour/oil stock halved).

## 3-minute demo script

Say or type each line; show the result. (Hindi first; English in
brackets.)

1. **"subah report"** (morning report) — one sheet: sales ₹4,850,
   3 waiting orders, udhaar ₹8,215, Mohan ₹2,230 overdue, 6 low
   items, expiry watch. *"Din ki shuruaat ek report se."*
2. **"Sonu ke naam par 150 rupaye ki udhaari likho"** — new customer
   Sonu created, ₹150 written, totals update, spoken confirmation.
   Then **"uska kitna udhaar hai"** — follow-up context answers
   Sonu ₹150.
3. **"Diwali ke liye kya stock karu"** — data-aware forecast with
   units: चीनी 6 किलो is short, order 8 किलो more; दूध 40 पैकेट
   (500 मि.ली. वाले) capped by shelf life. *"Tyohar ki
   taiyaari dukaan ke asli hisaab se."*
4. **"bikri kaise badhau"** — advice from live numbers (today vs
   yesterday, low stock, chai-biscuit bundle, expiry discount).
5. **"supplier ko WhatsApp message"** — budget-smart list (₹5,932
   inside ₹6,000) with Copy / WhatsApp buttons. *"Bhejna dukaan-daar
   ke haath mein, apne-aap kabhi nahi."*
6. **"Mohan ko reminder"** — polite draft with Copy / WhatsApp;
   approve-first, never auto-sent.
7. **"expiry watch"** — बिस्कुट 140 पैकेट (+65 पैकेट), नमकीन 95
   पैकेट (+59 पैकेट) locked money;
   milk/bread sell first.
8. Close: tap **▶ Guided demo** (6 steps), show installable PWA,
   and state the honest notes: synthetic data, local brain offline,
   no auto-send, no OCR claim.

## Run / test

```sh
# serve locally (any static server works)
python3 -m http.server -d site 8000

# proof tests (Node, no dependencies)
node tests/test_kiranamitra.js
```

## Deploy

Vercel (live link above): deploy the repo root so `api/chat.js` is
included if the optional online help is wanted (set the env key
there); the static app itself is `site/`. Netlify also works with
publish directory `site` (see `netlify.toml`), but the old Netlify
URL may serve an older build — always verify the deployed version
marker (`KM-UNITS-v11`) on the live page before claiming a fix is
live.
