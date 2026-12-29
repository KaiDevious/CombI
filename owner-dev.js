const OWNER_ID = "26e5c727-0d4d-4f4a-8fa3-f6914ccfc646";
const flags = JSON.parse(localStorage.getItem("combi-dev-flags") || "{}");
const style = document.createElement("style");
style.textContent = ".combi-owner-tag{display:inline-flex;margin-left:7px;padding:3px 8px;border-radius:999px;background:linear-gradient(120deg,#fff0c2,#f6c85f);color:#543500;font-size:10px;font-weight:900;letter-spacing:.06em;vertical-align:middle}.combi-dev-debug{position:fixed;right:12px;bottom:12px;z-index:9999;background:#151323;color:#b8f7df;border:1px solid #8b6cff;border-radius:10px;padding:10px 12px;font:11px ui-monospace,monospace;box-shadow:0 8px 30px #0003}.combi-dev-outlines #app .card,.combi-dev-outlines #main{outline:1px dashed #9b72ff!important}.dev-row{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid var(--line)}.dev-row small{display:block;color:var(--muted);margin-top:3px}.dev-console-log{font:12px ui-monospace,monospace;background:var(--panel2);padding:12px;border-radius:10px;overflow-wrap:anywhere}";
document.head.append(style);
function badge(node){if(node&&!node.querySelector(".combi-owner-tag")){const tag=document.createElement("span");tag.className="combi-owner-tag";tag.textContent="✦ OWNER";tag.title="CombI platform owner";node.append(tag)}}
function decorate(){document.querySelectorAll("[data-author='"+OWNER_ID+"'] .who b").forEach(badge);if(location.search.includes("owner-preview"))return;const heading=document.querySelector("#main .card h1");if(heading&&heading.parentElement?.getAttribute("style")?.includes("text-align:center")&&document.querySelector("#sideHandle")?.textContent?.includes("kaiokian"))badge(heading)}
const observer=new MutationObserver(decorate);observer.observe(document.documentElement,{childList:true,subtree:true});
function apply(){document.body.classList.toggle("combi-dev-outlines",!!flags.devBorders);document.querySelector(".combi-dev-debug")?.remove();if(flags.debugPanel&&window.combiIsOwner){const p=document.createElement("div");p.className="combi-dev-debug";p.textContent="CombI DEV · "+(document.querySelector(".sectionhead h1")?.textContent||"App")+" · "+OWNER_ID.slice(0,8);document.body.append(p)}}
function openConsole(){if(!window.combiIsOwner)return;const modal=document.querySelector("#modal"),back=document.querySelector("#modalBack");if(!modal||!back)return;const items=[["experimentalUI","Experimental UI","Enable experimental interface switches."],["debugPanel","Debug overlay","Show page and owner diagnostics."],["devBorders","Layout outlines","Outline app panels for layout debugging."]];modal.innerHTML='<div class="dev-console"><h2>✦ CombI Developer Console</h2><p class="subtle">Owner access verified · Private tools</p><div class="dev-console-log">ROLE: OWNER<br>ACCOUNT: '+OWNER_ID+'<br>BUILD: CombI Web</div>'+items.map(([key,title,desc])=>'<label class="dev-row"><span><b>'+title+'</b><small>'+desc+'</small></span><input type="checkbox" data-dev-flag="'+key+'" '+(flags[key]?"checked":"")+'></label>').join("")+'<div class="dev-row"><span><b>Fake diagnostics</b><small>Harmless pretend scan.</small></span><button class="btn" id="devScan">Run</button></div><div class="dev-row"><span><b>Developer wisdom</b><small>Highly classified knowledge.</small></span><button class="btn" id="devJoke">Reveal</button></div><div class="modalfoot"><button class="btn" id="devClose">Close console</button></div></div>';back.classList.add("show");modal.querySelectorAll("[data-dev-flag]").forEach(input=>input.onchange=()=>{flags[input.dataset.devFlag]=input.checked;localStorage.setItem("combi-dev-flags",JSON.stringify(flags));apply()});modal.querySelector("#devScan").onclick=()=>window.alert("Diagnostics complete: vibes stable. Probably.");modal.querySelector("#devJoke").onclick=()=>window.alert(["It works on my machine.","Have you tried turning the internet off and on?","The bug is now a feature.","Ship it? Absolutely not."][Math.floor(Math.random()*4)]);modal.querySelector("#devClose").onclick=()=>back.classList.remove("show");}
window.addEventListener("keydown",event=>{if(window.combiIsOwner&&event.ctrlKey&&event.shiftKey&&event.key==="."){event.preventDefault();openConsole()}});
let logoTapCount=0,logoTapReset=null;
document.addEventListener("click",event=>{
 const logo=event.target.closest(".brand");
 if(!logo||!window.combiIsOwner)return;
 event.preventDefault();
 logoTapCount++;
 clearTimeout(logoTapReset);
 if(logoTapCount>=7){logoTapCount=0;openConsole();return;}
 logoTapReset=setTimeout(()=>{logoTapCount=0},2200);
});

window.combiOpenDevConsole=openConsole;
const wait=setInterval(()=>{if(window.combiIsOwner!==undefined){clearInterval(wait);apply();decorate()}},250);
