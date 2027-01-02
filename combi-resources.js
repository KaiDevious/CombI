/* CombI resource manager: unload distant media, restore before it enters view. */
(()=>{
 if(window.combiResourceManager)return;
 window.combiResourceManager=true;
 const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const videos=new IntersectionObserver(entries=>entries.forEach(entry=>{
  const v=entry.target;
  if(entry.isIntersecting){restore(v);return}
  if(!v.paused||v.dataset.keepLoaded==='true')return;
  unload(v);
 }),{rootMargin:'520px 0px',threshold:0.01});
 const reveal=reduce?null:new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  entry.target.classList.add('combi-enter');
  reveal.unobserve(entry.target);
 }),{rootMargin:'0px 0px -40px 0px',threshold:0.02});
 function unload(v){
  if(v.dataset.combiUnloaded==='true')return;
  const src=v.getAttribute('src');
  if(src&&!/^(blob:|data:)/i.test(src)){v.dataset.combiSrc=src;v.removeAttribute('src')}
  v.querySelectorAll('source[src]').forEach(s=>{const val=s.getAttribute('src');if(!/^(blob:|data:)/i.test(val)){s.dataset.combiSrc=val;s.removeAttribute('src')}});
  if(v.dataset.combiSrc||v.querySelector('source[data-combi-src]')){
   v.dataset.combiTime=String(v.currentTime||0);v.dataset.combiUnloaded='true';v.load();
  }
 }
 function restore(v){
  if(v.dataset.combiUnloaded!=='true')return;
  if(v.dataset.combiSrc){v.setAttribute('src',v.dataset.combiSrc);delete v.dataset.combiSrc}
  v.querySelectorAll('source[data-combi-src]').forEach(s=>{s.setAttribute('src',s.dataset.combiSrc);delete s.dataset.combiSrc});
  const t=Number(v.dataset.combiTime||0);delete v.dataset.combiTime;delete v.dataset.combiUnloaded;
  v.load();
  if(t>0)v.addEventListener('loadedmetadata',()=>{try{v.currentTime=t}catch{}},{once:true});
 }
 function scan(root){
  if(root.nodeType!==1)return;
  if(root.matches('video'))videos.observe(root);
  root.querySelectorAll?.('video').forEach(v=>videos.observe(v));
  root.querySelectorAll?.('img').forEach(img=>{if(!img.closest('.avatar')){img.loading='lazy';img.decoding='async'}});
  if(reveal&&root.matches('#main .card, #main .video-tile'))reveal.observe(root);
  root.querySelectorAll?.('#main .card, #main .video-tile').forEach(el=>reveal?.observe(el));
 }
 scan(document.documentElement);
 new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(scan))).observe(document.documentElement,{childList:true,subtree:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)document.querySelectorAll('video').forEach(v=>{if(!v.paused)v.pause()})});
 window.addEventListener('pagehide',()=>document.querySelectorAll('video').forEach(v=>{if(v.paused)unload(v)}));
})();

/* Visual overhaul stylesheet, added last so it overrides earlier styles. */
(()=>{
 const link=document.createElement('link');
 link.rel='stylesheet';
 link.href='./combi-overhaul.css';
 document.head.appendChild(link);
})();
import('./combi-social.js');
