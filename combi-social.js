/* CombI social extras: bold theme, people row, hashtags, reaction picker, double-tap like, mobile post button. */
(()=>{
 if(window.combiSocial)return;
 window.combiSocial=true;
 if(!localStorage.getItem('combi-theme'))document.documentElement.dataset.theme='dark';
 const style=document.createElement('style');
 style.textContent=`
:root[data-theme=dark]{--bg:#07070a;--panel:#131318;--panel2:#1e1e26;--accent:#a06bff;--accent2:#ff4d8d}
.brand{background:linear-gradient(90deg,#8b5cf6,#ff4d8d,#ffb347);-webkit-background-clip:text;background-clip:text;color:transparent}
.top{border-bottom:3px solid transparent;border-image:linear-gradient(90deg,#8b5cf6,#ff4d8d,#ffb347) 1}
.btn.primary,:root[data-theme=dark] .btn.primary,.cs-fab{background:linear-gradient(110deg,#7c3aed,#db2777);color:#fff;border:0}
#main .card:has(>.post){background:transparent;border:0;box-shadow:none;overflow:visible}
#main .post{background:var(--panel);border:1px solid var(--line);border-radius:26px;margin-bottom:16px}
.cs-row{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 16px}
.cs-person{flex:none;width:72px;border:0;background:none;padding:0;color:var(--text);font-size:11px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-ring{width:66px;height:66px;margin:0 auto 5px;border-radius:50%;padding:3px;background:linear-gradient(45deg,#ffb347,#ff4d8d,#8b5cf6);display:grid}
.cs-ring span,.cs-ring img{width:60px;height:60px;border-radius:50%;border:3px solid var(--bg);background:var(--panel2);object-fit:cover;display:grid;place-items:center;font-size:21px;font-weight:800}
.cs-tag{border:0;background:none;padding:0;color:var(--accent);font-weight:800}
.postactions{flex-wrap:wrap}
.post:not(.cs-open) [data-react]{display:none}
.cs-fab{display:none;position:fixed;right:16px;bottom:88px;width:58px;height:58px;border-radius:20px;font-size:30px;z-index:19;box-shadow:0 10px 30px #db277766}
@media(max-width:700px){#app[style*=grid]~.cs-fab{display:block}}
`;
 document.head.appendChild(style);

 const fab=document.createElement('button');
 fab.className='cs-fab';fab.textContent='+';fab.setAttribute('aria-label','Create post');
 fab.onclick=()=>document.getElementById('composeNav')?.click();
 document.getElementById('app')?.after(fab);

 async function peopleRow(card){
  const ctx=window.combiCallContext;
  if(!ctx?.user)return;
  card.dataset.csRow='1';
  const {data}=await ctx.db.from('profiles').select('username,display_name,avatar_url').neq('id',ctx.user.id).limit(15);
  if(!data?.length||!card.isConnected)return;
  const row=document.createElement('div');
  row.className='cs-row';
  row.innerHTML=data.map(p=>'<button class="cs-person" data-cs-user="'+ctx.escape(p.username)+'"><div class="cs-ring">'+(p.avatar_url?'<img src="'+ctx.escape(p.avatar_url)+'" alt="">':'<span>'+ctx.escape((p.display_name||'C').slice(0,1).toUpperCase())+'</span>')+'</div>'+ctx.escape(p.display_name||p.username)+'</button>').join('');
  card.before(row);
 }

 function decorate(){
  const card=document.querySelector('#main .card:has(> .tabs)');
  if(card&&!card.dataset.csRow&&card.querySelector('.composer'))peopleRow(card);
  document.querySelectorAll('#main .post:not([data-cs])').forEach(post=>{
   post.dataset.cs='1';
   post.querySelectorAll('.postbody').forEach(b=>{b.innerHTML=b.innerHTML.replace(/(^|\s)#([A-Za-z]\w*)/g,'$1<button class="cs-tag">#$2</button>')});
   const react=document.createElement('button');
   react.textContent='😀 React';
   react.onclick=()=>post.classList.toggle('cs-open');
   post.querySelector('.postactions')?.prepend(react);
  });
 }

 let activeTag='';
 document.addEventListener('click',e=>{
  const person=e.target.closest('[data-cs-user]');
  if(person){window.navigate?.('Explore',person.dataset.csUser);return}
  const tag=e.target.closest('.cs-tag');
  if(!tag)return;
  activeTag=activeTag===tag.textContent?'':tag.textContent;
  document.querySelectorAll('#main .post').forEach(p=>{p.hidden=!!activeTag&&![...p.querySelectorAll('.cs-tag')].some(t=>t.textContent===activeTag)});
 });
 document.addEventListener('dblclick',e=>{
  if(e.target.closest('button,a,video,input,textarea'))return;
  const like=e.target.closest('.post')?.querySelector('[data-like]');
  if(like&&!like.classList.contains('liked'))like.click();
 });

 new MutationObserver(decorate).observe(document.getElementById('main'),{childList:true,subtree:true});
 decorate();
})();
