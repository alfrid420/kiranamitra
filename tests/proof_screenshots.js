#!/usr/bin/env node
/* Headless-Chrome proof + overflow verification for KiranaMitra.
   Serves demo-standalone.html locally, drives it over CDP, writes the
   proof-*.png files and prints layout metrics (390x844 fit, no sideways
   scroll, listening Festival/Bill position, iframe banner buttons).
   Run: CHROME_BIN=/path/to/chrome node tests/proof_screenshots.js
   (not part of the unit suite; needs a Chrome/Chromium binary) */
const http = require("http"), fs = require("fs"), path = require("path");
const { spawn } = require("child_process");
const PROJ = path.join(__dirname, "..");
const demo = fs.readFileSync(path.join(PROJ, "demo-standalone.html"));
const wrapper = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="f" src="/demo-standalone.html"></iframe>
<script>
document.getElementById("f").addEventListener("load", () => {
  const w = document.getElementById("f").contentWindow;
  Object.defineProperty(w.navigator, "mediaDevices", { value: {
    getUserMedia: async () => { const e = new Error("denied");
      e.name = "NotAllowedError"; throw e; } } });
  w.SpeechRecognition = class { start() {} abort() {} };
  setTimeout(() => w.document.getElementById("mic").click(), 350);
});
</script>`;
const srcdocWrapper = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="f" srcdoc=${JSON.stringify(demo.toString()).replace(/</g, "\\u003c")}></iframe>
<script>
document.getElementById("f").addEventListener("load", () => {
  const w = document.getElementById("f").contentWindow;
  Object.defineProperty(w.navigator, "mediaDevices", { value: {
    getUserMedia: async () => { const e = new Error("denied");
      e.name = "NotAllowedError"; throw e; } } });
  w.SpeechRecognition = class { start() {} abort() {} };
  setTimeout(() => w.document.getElementById("mic").click(), 350);
});
<\/script>`;
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/srcdoc")) { res.end(srcdocWrapper); }
  else if (req.url.startsWith("/wrapper")) { res.end(wrapper); }
  else { res.setHeader("content-type", "text/html; charset=utf-8"); res.end(demo); }
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listen(8907, "127.0.0.1", r));
  const chrome = spawn(process.env.CHROME_BIN || "chromium", [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
    "--hide-scrollbars", "--mute-audio", "--remote-debugging-port=9333",
    "--user-data-dir=/tmp/kmproof-profile", "about:blank"],
    { stdio: "ignore" });
  try {
    let targets = null;
    for (let i = 0; i < 50 && !targets; i++) {
      try { targets = await (await fetch("http://127.0.0.1:9333/json/list")).json(); }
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
    const shot = async file => {
      const m = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(PROJ, file),
        Buffer.from(m.result.data, "base64"));
      console.log("wrote", file);
    };
    const viewport = async (w, h) => {
      await send("Emulation.setDeviceMetricsOverride",
        { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    };
    await send("Page.enable"); await send("Runtime.enable");

    // 1) first screen 390x844: fit + no sideways scroll (overflow clip)
    await viewport(390, 844);
    await send("Page.navigate", { url: "http://127.0.0.1:8907/demo-standalone.html" });
    await sleep(1200);
    const m1 = await evaluate(`(() => {
      window.scrollTo(200, 0);
      const bill = document.getElementById("billHome").getBoundingClientRect();
      const nav = document.getElementById("bottomNav").getBoundingClientRect();
      const kbd = document.querySelector(".kbdhint").getBoundingClientRect();
      const line = document.getElementById("listenWrap").getBoundingClientRect();
      const txt = document.getElementById("listenLine").getBoundingClientRect();
      return { inner: [innerWidth, innerHeight], scrollX: window.scrollX,
        docScrollW: document.documentElement.scrollWidth,
        bodyScrollW: document.body.scrollWidth,
        overflowX: [getComputedStyle(document.documentElement).overflowX,
                    getComputedStyle(document.body).overflowX],
        billBottom: Math.round(bill.bottom), navTop: Math.round(nav.top),
        billAboveNav: bill.bottom <= nav.top + 1,
        kbd: [Math.round(kbd.left), Math.round(kbd.top), Math.round(kbd.width)],
        kbdInsideLine: kbd.right <= line.right + 1 && kbd.left > txt.right,
        listenText: document.getElementById("listenLine").textContent,
        pills: [...document.querySelectorAll("#langs .chip")].map(c => ({
          lang: c.dataset.lang, text: c.textContent.trim(),
          w: Math.round(c.getBoundingClientRect().width),
          overflow: c.scrollWidth > c.clientWidth + 1 })),
        langBarShown: getComputedStyle(document.querySelector(".langwrap")).display };
    })()`);
    console.log("390x844 first screen:", JSON.stringify(m1));
    await shot("proof-first-screen-390x844.png");

    // 1b) choose Hindi: bar disappears, mic expands, zero Latin visible
    await evaluate(`document.querySelector('[data-lang="hi"]').click()`);
    await sleep(700);
    const m1b = await evaluate(`(() => {
      const mic = document.getElementById("mic").getBoundingClientRect();
      const bill = document.getElementById("billHome").getBoundingClientRect();
      const nav = document.getElementById("bottomNav").getBoundingClientRect();
      const visible = document.body.innerText;
      return { langBarDisplay: getComputedStyle(document.querySelector(".langwrap")).display,
        micW: Math.round(mic.width), greet: document.getElementById("greet").textContent,
        latinVisible: (visible.match(/[A-Za-z]+/g) || []),
        billBottom: Math.round(bill.bottom), navTop: Math.round(nav.top),
        scrollX: window.scrollX,
        docScrollW: document.documentElement.scrollWidth };
    })()`);
    console.log("390x844 Hindi chosen:", JSON.stringify(m1b));
    await shot("proof-hindi-390x844.png");

    // 1c) simple home + three detail pages + stock real photos (390x844)
    await send("Page.navigate", { url: "http://127.0.0.1:8907/demo-standalone.html" });
    await sleep(1200);
    const mHome = await evaluate(`(() => ({
      buttons: [...document.querySelectorAll(".homebtn")].map(x => {
        const r = x.getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height),
                x.innerText.replace(/\n/g, " | ")]; }),
      date: document.getElementById("dateLine").textContent,
      status: document.getElementById("statusLine").textContent }))()`);
    console.log("390x844 simple home:", JSON.stringify(mHome));
    await shot("proof-home-simple.png");
    for (const [go, file] of [["sale", "proof-detail-sale.png"],
        ["low", "proof-detail-low.png"], ["creditbook", "proof-detail-credit.png"]]) {
      await evaluate(`document.querySelector('[data-go="${go}"]').click()`);
      await sleep(500);
      console.log(go + " detail:", await evaluate(
        `document.querySelector(".view.on").innerText.slice(0,200).replace(/\n/g," | ")`));
      await shot(file);
      await evaluate(`document.querySelector(".backbtn").click()`);
      await sleep(350);
    }
    await evaluate(`document.querySelector('[data-view="stock"]').click()`);
    await sleep(600);
    console.log("stock photos:", JSON.stringify(await evaluate(
      `[...document.querySelectorAll("#stockList img.prodimg")].map(i => [i.alt, i.naturalWidth])`)));
    await shot("proof-stock-real-images.png");
    // dead-button regression in a real browser: every async button must
    // re-enable after its click (currentTarget is null after await)
    const dead = await evaluate(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const out = {};
      document.querySelector('[data-view="profile"]').click(); await sleep(300);
      document.getElementById("resetBtn").click(); await sleep(800);
      out.resetBtn = document.getElementById("resetBtn").disabled;
      document.querySelector('[data-go="creditbook"]').click(); await sleep(300);
      [...document.querySelectorAll("button")]
        .find(b => b.textContent.includes("Write credit")).click(); await sleep(300);
      document.getElementById("entryText").value =
        "Ramesh took flour for 100, will pay in 5 days";
      document.getElementById("addEntry").click(); await sleep(800);
      out.addEntry = document.getElementById("addEntry").disabled;
      document.querySelector('[data-view="orders"]').click(); await sleep(300);
      document.getElementById("addOrderBox").open = true;
      document.getElementById("oCust").value = "Test";
      document.getElementById("oItem").value = "Sugar";
      document.getElementById("oAmt").value = "200";
      document.getElementById("addOrder").click(); await sleep(800);
      out.addOrder = document.getElementById("addOrder").disabled;
      document.querySelector('[data-view="stock"]').click(); await sleep(300);
      document.getElementById("billCard").click(); await sleep(400);
      document.getElementById("addBill").click(); await sleep(900);
      out.addBill = document.getElementById("addBill").disabled;
      out.billResult = document.getElementById("billResult").innerText;
      document.getElementById("closeModal").click(); await sleep(300);
      document.querySelectorAll("details").forEach(d => d.open = true);
      document.getElementById("festToggle").click(); await sleep(800);
      out.festToggle = document.getElementById("festToggle").disabled;
      document.getElementById("festToggle").click(); await sleep(600);
      return out; })()`);
    console.log("dead-button re-enable (all false):", JSON.stringify(dead));

    // 2) first screen 430x1040
    await viewport(430, 1040);
    await send("Page.navigate", { url: "http://127.0.0.1:8907/demo-standalone.html" });
    await sleep(1200);
    const m2 = await evaluate(`(() => { window.scrollTo(200,0);
      const bill=document.getElementById("billHome").getBoundingClientRect();
      const nav=document.getElementById("bottomNav").getBoundingClientRect();
      return { inner:[innerWidth,innerHeight], scrollX:window.scrollX,
        docScrollW:document.documentElement.scrollWidth,
        billBottom:Math.round(bill.bottom), navTop:Math.round(nav.top),
        billAboveNav: bill.bottom <= nav.top + 1 }; })()`);
    console.log("430x1040 first screen:", JSON.stringify(m2));
    await shot("proof-first-screen.png");

    // 3) listening state (simulated recognition): Festival scrolls below
    await evaluate(`(() => {
      Object.defineProperty(navigator, "mediaDevices", { value: {
        getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
      window.SpeechRecognition = class {
        start() { if (this.onstart) this.onstart(); } abort() {} };
      document.getElementById("mic").click();
    })()`);
    await sleep(700);
    const m3 = await evaluate(`(() => {
      const fest = document.getElementById("festCard").getBoundingClientRect();
      const nav = document.getElementById("bottomNav").getBoundingClientRect();
      return { state: window.__voice.state(),
        tap: document.getElementById("tapText").textContent,
        stopShown: document.getElementById("stopVoice").classList.contains("on"),
        festTop: Math.round(fest.top), festBottom: Math.round(fest.bottom),
        navTop: Math.round(nav.top), pageScrollH: document.documentElement.scrollHeight,
        festFullyAboveNav: fest.bottom <= nav.top };
    })()`);
    console.log("430x1040 listening:", JSON.stringify(m3));
    await shot("proof-mic-listening.png");

    // 3b) listening at 390x844: how far Festival/Bill scroll
    await viewport(390, 844); await sleep(500);
    const m3b = await evaluate(`(() => {
      const fest=document.getElementById("festCard").getBoundingClientRect();
      const bill=document.getElementById("billHome").getBoundingClientRect();
      const nav=document.getElementById("bottomNav").getBoundingClientRect();
      return { state:window.__voice.state(), festTop:Math.round(fest.top),
        festBottom:Math.round(fest.bottom), billBottom:Math.round(bill.bottom),
        navTop:Math.round(nav.top), scrollX:window.scrollX,
        docScrollW:document.documentElement.scrollWidth }; })()`);
    console.log("390x844 listening:", JSON.stringify(m3b));

    // 4) iframe-blocked: banner must show open-full-screen AND copy-link
    await send("Page.navigate", { url: "http://127.0.0.1:8907/wrapper.html" });
    await sleep(1800);
    const m4 = await evaluate(`(() => {
      const d = document.getElementById("f").contentWindow.document;
      const b = d.getElementById("micError");
      return { bannerOn: b.classList.contains("on"),
        text: b.textContent.replace(/\\s+/g, " ").trim(),
        openBtn: !!d.getElementById("micOpenFullBtn"),
        copyBtn: !!d.getElementById("micCopyLinkBtn"),
        fallback: d.body.classList.contains("show-fallback") };
    })()`);
    console.log("430x1040 iframe-blocked:", JSON.stringify(m4));
    await shot("proof-mic-iframe-blocked.png");

    // 5) srcdoc iframe (demo artifact): manual instruction only, no
    // "button below" sentence and no dead open button
    await viewport(390, 844);
    await send("Page.navigate", { url: "http://127.0.0.1:8907/srcdoc.html" });
    await sleep(2200);
    const m5 = await evaluate(`(() => {
      const d = document.getElementById("f").contentWindow.document;
      const b = d.getElementById("micError");
      return { bannerOn: b.classList.contains("on"),
        text: b.textContent.replace(/\s+/g, " ").trim(),
        openBtn: !!d.getElementById("micOpenFullBtn"),
        fallback: d.body.classList.contains("show-fallback") }; })()`);
    console.log("390x844 srcdoc mic banner:", JSON.stringify(m5));
    await shot("proof-mic-srcdoc-banner.png");
    ws.close();
  } finally {
    chrome.kill("SIGKILL"); server.close();
  }
})().catch(e => { console.error("PROOF ERROR", e); process.exit(1); });
