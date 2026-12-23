#!/usr/bin/env node
/* KM-VOICE-ACTIONS-v3 browser proof: drives the exact deployed build
   (demo-standalone.html) in headless Chrome over CDP. Typed commands use
   the same engine as voice, so this proves the Ramesh flow end to end:
   ask amount -> follow-up -> credit written -> home Credit Book number
   visibly changes -> survives reload (localStorage). Real microphone
   still needs monu's device; recognition/TTS are not faked here.
   Run: CHROME_BIN=/opt/meta-chromium/chrome node tests/proof_voice_actions.js
   Writes proof-voice-actions.png. Exit 1 on any failed assertion. */
const http = require("http"), fs = require("fs"), path = require("path");
const { spawn } = require("child_process");
const PROJ = path.join(__dirname, "..");
const demo = fs.readFileSync(path.join(PROJ, "demo-standalone.html"));
const server = http.createServer((req, res) => {
  res.setHeader("content-type", "text/html; charset=utf-8"); res.end(demo);
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (name, cond, extra) => {
  console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " :: " + JSON.stringify(extra)));
  if (!cond) failures++;
};

(async () => {
  await new Promise(r => server.listen(8908, "127.0.0.1", r));
  const chrome = spawn(process.env.CHROME_BIN || "chromium", [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
    "--hide-scrollbars", "--mute-audio", "--remote-debugging-port=9334",
    "--user-data-dir=/tmp/kmvoice-profile-" + Date.now(), "about:blank"],
    { stdio: "ignore" });
  try {
    let targets = null;
    for (let i = 0; i < 50 && !targets; i++) {
      try { targets = await (await fetch("http://127.0.0.1:9334/json/list")).json(); }
      catch (e) { await sleep(200); }
    }
    const page = targets.find(t => t.type === "page");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener("open", r, { once: true }));
    let id = 0; const pending = new Map();
    ws.addEventListener("message", ev => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    });
    const send = (method, params = {}) => new Promise(r => {
      const i = ++id; pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const evaluate = async expr => {
      const m = await send("Runtime.evaluate",
        { expression: expr, returnByValue: true, awaitPromise: true });
      if (m.result.exceptionDetails)
        throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 500));
      return m.result.result.value;
    };
    await send("Page.enable"); await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride",
      { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Page.navigate", { url: "http://127.0.0.1:8908/" });
    await sleep(1400);

    const before = await evaluate(`(() => ({
      version: document.querySelector('meta[name="kiranamitra-version"]').content,
      km: window.KM_VERSION,
      home: document.getElementById("homeCards").innerText.replace(/\\n/g, " | "),
    }))()`);
    console.log("before:", JSON.stringify(before));
    check("version marker live in page",
      before.version === "KM-VOICE-ACTIONS-v3 2026-12-24" &&
      before.km === "KM-VOICE-ACTIONS-v3 2026-12-24", before);
    check("home credit book starts ₹8,215", before.home.includes("₹8,215"), before.home);

    const type = async text => {
      await evaluate(`(() => {
        document.getElementById("speakToggle").checked = false;
        const c = document.getElementById("cmd"); c.value = ${JSON.stringify(text)};
        document.getElementById("sendCmd").click();
      })()`);
      await sleep(900);
      return evaluate(`document.getElementById("reply").innerText`);
    };
    let reply = await type("Ramesh has taken udhaar, add that in the list");
    console.log("ask:", reply);
    check("asks how much (pending slot)", /how much/i.test(reply), reply);
    reply = await type("500");
    console.log("done:", reply);
    check("credit written with actual new balance ₹1,575",
      reply.includes("₹1,575"), reply);
    const after = await evaluate(
      `document.getElementById("homeCards").innerText.replace(/\\n/g, " | ")`);
    console.log("after:", after);
    check("home Credit Book visibly updated to ₹8,715", after.includes("₹8,715"), after);

    const shot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(PROJ, "proof-voice-actions.png"),
      Buffer.from(shot.result.data, "base64"));
    console.log("wrote proof-voice-actions.png");

    await send("Page.reload"); await sleep(1400);
    const reloaded = await evaluate(
      `document.getElementById("homeCards").innerText.replace(/\\n/g, " | ")`);
    console.log("after reload:", reloaded);
    check("credit survives reload (localStorage)", reloaded.includes("₹8,715"), reloaded);

    reply = await type("undo");
    const undone = await evaluate(
      `document.getElementById("homeCards").innerText.replace(/\\n/g, " | ")`);
    check("undo restores ₹8,215", undone.includes("₹8,215"), undone);
    ws.close();
  } finally {
    chrome.kill(); server.close();
  }
  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL BROWSER VOICE-ACTION PROOF CHECKS PASS");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("PROOF ERROR", e); process.exit(1); });
