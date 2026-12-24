// Load the single-file app's engine (everything before "app logic") in Node.
const fs = require("fs"), path = require("path"), vm = require("vm");
function load(file, storage) {
  const html = fs.readFileSync(file || path.join(__dirname, "..", "site", "index.html"), "utf8");
  const script = html.split("<script>")[1].split("</script>")[0];
  const engine = script.split("/* ================= app logic ================= */")[0];
  const store = storage || {};
  const sandbox = {
    window: {}, console,
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
  };
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.inr = n => "₹" + Number(n).toLocaleString("en-IN"); // defined in UI section in browser
  vm.createContext(sandbox);
  vm.runInContext(engine + "\n;window.__api=window.__LOCAL_API__;window.__state=()=>__S;window.__fest=()=>__FEST;", sandbox);
  return { api: sandbox.window.__api, state: sandbox.window.__state, fest: sandbox.window.__fest,
    voice: sandbox.window.__VOICE__, store, html };
}
module.exports = { load };
if (require.main === module) {
  (async () => {
    const { api } = load(process.argv[2]);
    const brief = await api("/api/brief?budget=6000&lang=en");
    console.log(JSON.stringify(brief, null, 1).slice(0, 6000));
    for (const q of ["atta kitna bacha hai", "how much atta is left", "aaj ki bikri kitni hai",
      "cheeni kitni bachi hai", "doodh kitna hai", "bread kitna bacha", "chawal kitna bacha hai",
      "tel kitna bacha hai", "chai kitni bachi hai", "biscuit kitne bache hain",
      "आटा कितना बचा है", "how much flour is left", "stock kitna hai"]) {
      const r = await api("/api/command", { text: q, lang: "hi", budget: 6000 });
      console.log("\nQ:", q, "\n ->", JSON.stringify(r).slice(0, 400));
    }
  })().catch(e => { console.error(e); process.exit(1); });
}
