# KiranaMitra

**Live demo:** https://zesty-cascaron-a6a358.netlify.app/

A voice-first shop assistant for a small kirana (grocery) store. The
shopkeeper taps and speaks — in Hindi first, or Telugu, Tamil, Bengali,
Marathi or English — to write credit (udhaar), record payments and sales,
ask stock questions ("atta kitna bacha hai", "chai kitni bachi hai",
"how much sugar is left"), and see today's sales, low stock and the
credit book at a glance.

## Honest demo notes

- **Synthetic data only.** Sharma General Store, its customers, stock and
  sales are made up for the demo. Nothing here is a real shop's data.
- **No reminder is ever sent automatically.** The app only drafts a
  polite reminder; the shopkeeper must approve it, and even then the
  demo does not actually send it.
- **Bill scan is shopkeeper-confirmed text**, not OCR. A photo can be
  attached for reference; the lines typed/confirmed by the shopkeeper
  are what get added, once (duplicate submissions are ignored).
- State (stock, credit, orders, language, budget) is saved on the
  device with `localStorage`, so a reload keeps the shop. "Restart
  demo" resets everything to the synthetic seed, Hindi first.
- Voice quality depends on the voices installed on the device; if no
  natural voice exists for the chosen language, the reply stays as
  prominent text with an honest note instead of a robotic voice.

## What's inside

One self-contained file: [`site/index.html`](site/index.html) — UI,
six-language strings, and the in-browser demo engine (the same rules
behind `/api/brief`, `/api/command`, `/api/action`, `/api/order`,
`/api/bill`, `/api/stock`, `/api/scenario`, `/api/reset`). No server or
build step is needed; open the file or serve the `site/` folder.

Demo scenarios are on the Home screen and under Stock → More:
festival rush (demand ×1.8), +7 days ahead (more credit turns
overdue), and supplier late (flour/oil stock halved).

## Run / test

```sh
# serve locally (any static server works)
python3 -m http.server -d site 8000

# proof tests for the Judge fix round (Node, no dependencies)
node tests/test_kiranamitra.js
```

## Deploy

Netlify, publish directory `site` (see `netlify.toml`). Redeploy to the
same site so the live URL above stays unchanged.
