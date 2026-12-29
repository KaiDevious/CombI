/* CombI interaction layer: accessible, predictable controls across every module. */
(()=>{
 if(window.combiInteractions)return;
 window.combiInteractions=true;
 const $=(s,r=document)=>r.querySelector(s);
 const labels={topNotifications:"Notifications",topAuth:"Sign in",composeNav:"Create a post",allKroups:"Explore Kroups",authSubmit:"Sign in",authToggle:"Switch sign-in mode","ts-report":"Submit a report","ts-export":"Export account data","ts-delete":"Delete account"};
 function enhance(root=document){
  root.querySelectorAll?.('button').forEach(b=>{
   if(!b.hasAttribute('type'))b.type='button';
   if(!b.hasAttribute('aria-label')){const name=b.title||b.dataset.tooltip||labels[b.id]||(b.innerText||b.textContent||'').trim().replace(/\s+/g,' ');if(name)b.setAttribute('aria-label',name)}
   if(!b.disabled)b.classList.add('combi-control');
  });
  root.querySelectorAll?.('input,textarea,select').forEach(el=>{if(!el.getAttribute('aria-label')&&!el.labels?.length&&el.placeholder)el.setAttribute('aria-label',el.placeholder)});
 }
 enhance();
 new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType===1)enhance(n)}))).observe(document.documentElement,{childList:true,subtree:true});
 let previousFocus=null;
 function focusModal(){
  const back=$('#modalBack'),dialog=$('#modal');if(!back?.classList.contains('show')||!dialog)return;
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  if(!dialog.hasAttribute('aria-label'))dialog.setAttribute('aria-label',dialog.querySelector('h1,h2,h3')?.textContent||'CombI dialog');
  if(!previousFocus)previousFocus=document.activeElement;
  requestAnimationFrame(()=>{const target=dialog.querySelector('input:not([type=hidden]),textarea,select,button,[href],[tabindex]:not([tabindex="-1"])');(target||dialog).focus?.()});
 }
 function restoreFocus(){if(previousFocus?.isConnected)previousFocus.focus?.();previousFocus=null}
 document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b&&!b.disabled){b.classList.add('combi-pressed');setTimeout(()=>b.classList.remove('combi-pressed'),180)}},true);
 document.addEventListener('keydown',e=>{
  const back=$('#modalBack'),dialog=$('#modal');
  if(e.key==='Escape'&&back?.classList.contains('show')){const close=dialog.querySelector('#devClose,#ts-cancel,#ts-cancel-appeal,[data-modal-close]');if(close)close.click();else back.classList.remove('show');return}
  if(e.key==='Tab'&&back?.classList.contains('show')&&dialog){
   const items=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')].filter(x=>x.offsetParent!==null);
   if(!items.length){e.preventDefault();dialog.focus();return}
   if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}
   else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
  }
 });
 const toast=$('#toast');if(toast){toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.setAttribute('aria-atomic','true')}
 const back=$('#modalBack');if(back)new MutationObserver(()=>{if(back.classList.contains('show'))focusModal();else restoreFocus()}).observe(back,{attributes:true,attributeFilter:['class']});
 window.combiEnhanceControls=enhance;
})();
