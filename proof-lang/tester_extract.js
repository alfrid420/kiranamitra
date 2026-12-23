#!/usr/bin/env node
/* Tester independent DOM-text extraction: every id, placeholder, aria,
   select option, sheet, bill, alerts, mic banners, per language. */
const fs=require("fs"),path=require("path"),vm=require("vm");
const PROJ=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(PROJ,"demo-standalone.html"),"utf8");
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
function makeEl(id){const el={id,style:{},dataset:{},children:[],textContent:"",innerHTML:"",
 value:id==="budget"?"6000":"",checked:true,disabled:false,open:false,placeholder:"",_attrs:{},_classes:new Set(),
 setAttribute(k,v){this._attrs[k]=v},removeAttribute(k){delete this._attrs[k]},
 _handlers:{},_qs:{},_qsHtml:null,
 querySelector(sel){const m=sel.match(/#([\w-]+)/);if(!m)return null;
  if(!this.innerHTML.includes(`id="${m[1]}"`))return null;
  if(this._qsHtml!==this.innerHTML){this._qs={};this._qsHtml=this.innerHTML}
  return this._qs[m[1]]=this._qs[m[1]]||makeEl(m[1])},
 getAttribute(k){return this._attrs[k]},
 addEventListener(k,f){(this._handlers[k]=this._handlers[k]||[]).push(f)},
 focus(){},scrollTo(){},
 click(){if(this.onclick)return this.onclick({currentTarget:this,target:this})}};
 el.classList={add:c=>el._classes.add(c),remove:c=>el._classes.delete(c),
  toggle:(c,on)=>on?el._classes.add(c):el._classes.delete(c),contains:c=>el._classes.has(c)};
 return el}
const els={};
const documentStub={title:"",documentElement:makeEl("html"),body:makeEl("body"),
 getElementById:id=>els[id]=els[id]||makeEl(id),
 querySelectorAll(sel){
  if(sel===".view")return["view-home","view-udhaar","view-orders","view-stock","view-profile"].map(id=>documentStub.getElementById(id));
  if(sel==="[data-scen]"){const a=documentStub.getElementById("scen7"),b=documentStub.getElementById("scenSup");
   a.dataset.scen="overdue_spike";b.dataset.scen="supplier_delay";return[a,b]}
  const map={"#quick button":["quick","q"],"[data-lang]":["langs","lang"],
   "#bottomNav button":["bottomNav","view"],"[data-go]":["homeCards","go"],".agentrow":["agents",null]};
  if(!map[sel])return[];const[id,attr]=map[sel],host=els[id];if(!host)return[];
  if(host._qsaSel===sel&&host._qsaHtml===host.innerHTML)return host._qsa;
  const out=[];
  if(attr){const re=new RegExp(`data-${attr}="([^"]+)"`,"g");let m;
   while((m=re.exec(host.innerHTML))){const b=makeEl(id+"-btn-"+m[1]);b.dataset[attr]=m[1];out.push(b)}}
  else{const n=(host.innerHTML.match(/class="agentrow"/g)||[]).length;
   for(let i=0;i<n;i++)out.push(makeEl("agent-"+i))}
  host._qsaSel=sel;host._qsaHtml=host.innerHTML;host._qsa=out;return out}};
const spoken=[];class FakeUtterance{constructor(t){this.text=t}}
const ctx={console,document:documentStub,setTimeout,clearTimeout,URL,Math,Date,JSON,
 SpeechSynthesisUtterance:FakeUtterance,
 speechSynthesis:{getVoices:()=>[{name:"Microsoft Neerja Online (Natural)",lang:"en-IN"},{name:"Microsoft Swara Online (Natural)",lang:"hi-IN"}],
  speak:u=>spoken.push(u),cancel(){},addEventListener(){}},
 location:{href:"https://localhost/demo-standalone.html"},open:()=>null,isSecureContext:true};
ctx.window=ctx;ctx.globalThis=ctx;ctx.self=ctx;ctx.top=ctx;
vm.createContext(ctx);
vm.runInContext(script+"\n;globalThis.__UI={setLang,setVoiceUI,alerts,customerSheet,act,show,stockAdj,get brief(){return brief},get lang(){return lang}};",ctx);
const $=id=>documentStub.getElementById(id);
const tick=()=>new Promise(r=>setTimeout(r,40));
const textOf=h=>String(h??"").replace(/<svg[\s\S]*?<\/svg>/g," ").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
const BLOCK={hi:[0x0900,0x097f],mr:[0x0900,0x097f],te:[0x0c00,0x0c7f],ta:[0x0b80,0x0bff],bn:[0x0980,0x09ff]};
function offenders(lg,str){const out=[];
 for(const ch of textOf(str)){if(!/[\p{L}\p{M}]/u.test(ch))continue;
  const cp=ch.codePointAt(0);
  if(lg==="en"){if(cp>0x024f&&cp!==0xfe0f)out.push(ch)} // any non-Latin letter in English
  else{const[lo,hi]=BLOCK[lg];if(!(cp>=lo&&cp<=hi)&&cp!==0x200c&&cp!==0x200d&&cp!==0xfe0f)out.push(ch)}}
 return [...new Set(out)]}
const IDS=["brand","tagline","greet","greetSub","chooseLang","onlinePill","voicePill","tapText","listenLine",
 "homeCards","festTitle","festShort","billScanTitle","billScanSub","bottomNav","quick","voiceReplyLabel","stopVoice",
 "udhaarTitle","udharTotal","udharMeta","addEntry","riskList","ordersTitle","ordersList","addOrderLabel",
 "oCustLabel","oItemLabel","oAmtLabel","oPayLabel","oPay","addOrder","stockTitle","stockList","reorderTitle",
 "budgetLabel","budgetVal","reorder","moreLabel","festText","festToggle","scen7","scenSup","scenNote","billLabel",
 "profileTitle","ownerName","shopName","langLabel","resetBtn","agentsTitle","agentNote","agents","auditTitle",
 "audit","log","footNote","closeModal","storeSign","storeSign2","bellBadge"];
const ATTRS=[["cmd","placeholder"],["entryText","placeholder"],["oCust","placeholder"],["oItem","placeholder"],
 ["bell","aria-label"],["avatarBtn","aria-label"],["mic","aria-label"],["sendCmd","aria-label"],
 ["budget","aria-label"],["closeModal","aria-label"],["listenWrap","aria-label"],["listenWrap","title"]];
(async()=>{
 await tick();const UI=ctx.__UI;const report={};
 const initial={lang:UI.lang,pills:[...$("langs").innerHTML.matchAll(/data-lang="([^"]+)"/g)].map(m=>m[1]),
  pillText:textOf($("langs").innerHTML),langChosen:documentStub.body.classList.contains("lang-chosen"),
  greet:textOf($("greet").innerHTML),brand:textOf($("brand").innerHTML),title:documentStub.title};
 report.initial=initial;console.log("INITIAL",JSON.stringify(initial));
 for(const lg of["en","hi","te","ta","bn","mr"]){
  UI.setLang(lg,true);await tick();
  const parts={};
  for(const id of IDS)parts[id]=textOf($(id).innerHTML||$(id).textContent);
  for(const[id,a]of ATTRS)parts[`${id}[${a}]`]=a==="placeholder"?$(id).placeholder:($(id).getAttribute(a)||"");
  parts["document.title"]=documentStub.title;
  parts["profileLang(options)"]=textOf($("profileLang").innerHTML);
  parts["langs(pills,hidden-after-choice)"]=textOf($("langs").innerHTML);
  // customer sheets c1..c6
  for(const cid of["c1","c2","c3","c4","c5","c6"]){UI.customerSheet(cid);parts["sheet:"+cid]=textOf($("sheetBody").innerHTML)}
  $("billCard").click();parts["sheet:bill"]=textOf($("sheetBody").innerHTML);
  parts["alerts"]=UI.alerts().map(a=>a.join(" ")).join(" | ");
  // mic banners: every title/fix combo used in code
  const banners=[];
  for(const[tk,fk]of[["micDenied","micBlockedFix"],["micDenied","micFrameFix"],["micNoMic","micNoMicFix"],
    ["micBusy",null],["micFail",null],["micInsecure","micInsecureFix"],["micNo","micUnsupportedFix"],
    ["micNetwork","micNetworkFix"],["micLangTitle","micLangFix"],["micNoSpeech",null]]){
   ctx.__voice.showMicError(tk,fk,"NotAllowedError");banners.push(textOf($("micError").innerHTML));ctx.__voice.hideMicError()}
  parts["micBanners"]=banners.join(" | ");
  // typed command reply in-language (sales query via quick chip text equivalent: use example? use sendCommand with localized qSales by clicking chip)
  spoken.length=0;
  const qb=documentStub.querySelectorAll("#quick button")[0];
  if(qb&&qb.onclick){qb.onclick();await tick();await tick()}
  parts["reply(quickSales)"]=textOf($("reply").innerHTML);
  parts["spoken"]=spoken.map(u=>u.text).join(" | ");parts["spokenMeta"]=spoken.map(u=>u.lang+" rate="+u.rate+" voice="+(u.voice?u.voice.name:"none")).join(" | ");
  spoken.splice(0).forEach(u=>u.onend&&u.onend());await tick();
  // toast after pill choice simulation
  parts["toast"]=textOf($("toast").textContent||$("toast").innerHTML);
  const bad={};
  for(const[k,v]of Object.entries(parts)){
   if(k.startsWith("profileLang")||k.startsWith("langs(")||k==="spokenMeta")continue; // own-script picker by design, reported separately
   const o=offenders(lg,v);if(o.length)bad[k]={offenders:o.join(""),text:v.slice(0,300)}}
  report[lg]={langChosen:documentStub.body.classList.contains("lang-chosen"),
   title:documentStub.title,offenders:bad,parts};
  console.log(`\n=== ${lg} langChosen=${report[lg].langChosen} title=${documentStub.title} ===`);
  console.log(" greet:",parts.greet,"| brand:",parts.brand,"| nav:",parts.bottomNav);
  console.log(" home:",parts.homeCards.slice(0,220));
  console.log(" orders:",parts.ordersList.slice(0,160));
  console.log(" stock:",parts.stockList.slice(0,160));
  console.log(" profile:",parts.profileTitle,parts.ownerName,parts.shopName,"| picker:",parts["profileLang(options)"]);
  console.log(" reply:",parts["reply(quickSales)"],"| spoken:",parts.spoken.slice(0,160));
  console.log(" OFFENDERS:",JSON.stringify(bad,null,1).slice(0,3000));
 }
 // English chosen explicitly: bar disappears too?
 UI.setLang("en",true);
 console.log("\nENGLISH-CHOSEN langChosen=",documentStub.body.classList.contains("lang-chosen"),
  "css langwrap none:",/body\.lang-chosen \.langwrap\{display:none\}/.test(html),
  "mic expand css:",/body\.lang-chosen \.mic\{width:138px/.test(html),
  "mic base:",(html.match(/\.mic\{width:82px/)||[])[0]);
 // Profile change flow
 $("profileLang").value="ta";await $("profileLang").onchange({target:$("profileLang")});await tick();
 console.log("PROFILE-CHANGE to ta: lang=",UI.lang,"greet=",textOf($("greet").innerHTML),
  "toast=",textOf($("toast").textContent),"langChosen=",documentStub.body.classList.contains("lang-chosen"));
 $("profileLang").value="en";await $("profileLang").onchange({target:$("profileLang")});await tick();
 console.log("PROFILE-CHANGE to en: lang=",UI.lang,"greet=",textOf($("greet").innerHTML),"toast=",textOf($("toast").textContent));
 fs.writeFileSync(path.join(__dirname,"dom-text-proof.json"),JSON.stringify(report,null,1));
 // human readable per-language home+inner
 let md="# KiranaMitra DOM-text proof (tester, fake-DOM extraction of demo-standalone.html)\n\nInitial: "+JSON.stringify(initial)+"\n";
 for(const lg of["en","hi","te","ta","bn","mr"]){md+=`\n## ${lg}\n`;
  for(const k of["brand","greet","greetSub","tapText","listenLine","homeCards","bottomNav","ordersList","stockList","profileTitle","ownerName","sheet:c5","sheet:bill","alerts","micBanners","reply(quickSales)"])
   md+=`- **${k}**: ${report[lg].parts[k]}\n`;
  md+=`- **offenders**: ${JSON.stringify(report[lg].offenders)}\n`}
 fs.writeFileSync(path.join(__dirname,"dom-text-proof.md"),md);
 console.log("\nwrote proof-lang/dom-text-proof.{json,md}");
})().catch(e=>{console.error(e);process.exit(1)});
