# KiranaMitra live deploy — exact steps (2026-12-22)

Why: mic permission only works on a top-level HTTPS page in Chrome/Edge.
The demo panel iframe blocks it. Back-button fix is in this build
(data-action delegation + nav stack; tests/back_nav.js 62/62).

## Bundle
- `deploy/kiranamitra-live/index.html` — self-contained static page (445,421 bytes, md5 38673b5fb5ca796cf6def3812934018a, byte-identical to demo-standalone.html + deploy/kiranamitra.html)
- `deploy/kiranamitra-live.zip` — same folder zipped for drag-drop deploy (156,989 bytes)

## Route A — Vercel (recommended)
1. Connect Vercel (connector not connected as of 2026-12-22):
   https://agent.meta.ai/connectors/connect/vercel
   Sign in with monu's Google account (monumonukumar150@gmail.com) via secure flow. No password in chat.
2. Or in live browser: vercel.com → Add New Project → upload `kiranamitra-live` folder/zip → Deploy (framework: Other/static, no build command).
3. Verify returned https://…vercel.app link loads, back buttons work, mic tap shows Allow prompt.

## Route B — GitHub Pages
1. Create public repo `kiranamitra` under github.com/alfrid420 (does not exist yet, 404 checked 2026-12-22).
2. Push this project (SSH key already on account) with `index.html` at root or docs/.
3. Settings → Pages → deploy from branch. Verify https://alfrid420.github.io/kiranamitra/ loads + mic prompt.

## After live link
- Monu test: open link in Chrome → tap mic → Allow → speak "Aaj ki bikri kitni hai" → transcript + spoken reply + listens again. Test ← Back on Today's Sale / Low Stock / Credit Book.
- Put live link in README + submission docs. Do NOT submit entry yet (quiz 26 Dec, submit 26 Dec).

## Redeploy KM-VOICE-ACTIONS-v3 (24 Dec 2026) — DONE live ~2:12 AM IST, Ramesh flow verified

Do NOT redeploy or push to GitHub until tester + judge PASS and the
coordinator orders it (monu, 24 Dec). GitHub route checked 24 Dec: gh CLI
installed (2.102.0) but NOT logged in; ~/.ssh/id_ed25519 exists but SSH to
github.com was connection-reset from this VM; no Netlify CLI/token.
So push/deploy need monu sign-in/unlock or the live browser.

Build ready and verified locally: `deploy/kiranamitra-live/index.html`
(byte-identical to `demo-standalone.html`, version marker
`KM-VOICE-ACTIONS-v3 2026-12-24` in meta + `window.KM_VERSION`).
Live site still serves the previous build (checked 24 Dec: no marker).
No Netlify CLI/token on this machine; account sign-in is Google via the
live browser, so redeploy needs the browser agent / monu:

1. Open https://app.netlify.com/projects/zesty-cascaron-a6a358/deploys
   (sign in with monu's Google account if asked).
2. Drag the `deploy/kiranamitra-live` folder (or `kiranamitra-live.zip`)
   onto the Deploys drop zone for THIS existing site (not Netlify Drop
   new site). Wait for Published.
3. Verify https://zesty-cascaron-a6a358.netlify.app/ source contains
   `KM-VOICE-ACTIONS-v3`, then type/say "Ramesh has taken udhaar, add
   that in the list" -> asks amount -> "500" -> Credit book ₹8,715;
   tap + Add in Credit Book / Today's Sale / Stock / Orders and add one
   entry manually; say "nahi rehne do" mid-question -> cancelled,
   nothing written.
4. Monu real-device mic test in Chrome (tap mic -> Allow -> speak).
