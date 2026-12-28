import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.89.0';

const SUPABASE_URL = 'https://pcbkzlrbdmhwajylccjl.supabase.co';
const SUPABASE_KEY = 'sb_publishable_rSdN47fH9K6lNVstL-ZKCA_P7vuNknG';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.combiSupabase = supabase;
let currentUser = null;
let currentProfile = null;
let remotePosts = [];
let remoteKroups = [];
let remoteMemberships = new Set();

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const notify = message => window.toast ? window.toast(message) : alert(message);
const signedIn = () => !!currentUser;

async function loadProfile(user) {
  currentUser = user || null;
  currentProfile = null;
  if (!user) return;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (data) { currentProfile = data; return; }

  const base = (user.email?.split('@')[0] || 'member')
    .toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').slice(0, 15);
  const username = (base.length >= 3 ? base : 'user') + '_' + user.id.replace(/-/g, '').slice(0, 6);
  const displayName = String(user.user_metadata?.display_name || base || 'CombI member').slice(0, 60);
  const { data: created, error: createError } = await supabase.from('profiles')
    .insert({ id: user.id, username, display_name: displayName, bio: '', profile_visibility: 'public' })
    .select('*').single();
  if (createError) throw createError;
  currentProfile = created;
}

function authSheet(mode='signin') {
  const isSignup = mode === 'signup';
  openSheet(`
    <h3>${isSignup ? 'Create your CombI account' : 'Welcome back'}</h3>
    <p style="font-size:11px;color:var(--muted)">Real account access · Supabase Auth</p>
    <form id="combiAuthForm">
      ${isSignup ? '<label>Display name</label><input id="authName" maxlength="60" required placeholder="How people see you">' : ''}
      <label>Email</label><input id="authEmail" type="email" autocomplete="email" required placeholder="you@example.com">
      <label>Password</label><input id="authPassword" type="password" minlength="12" autocomplete="${isSignup?'new-password':'current-password'}" required placeholder="At least 12 characters">
      <p id="authFeedback" style="font-size:11px;color:var(--muted)">${isSignup?'Use a strong password with at least 12 characters.':'Sign in with your CombI account.'}</p>
      <button class="pill" type="submit">${isSignup?'Create account':'Sign in'}</button>
    </form>
    <p style="font-size:11px;margin-top:15px">${isSignup?'Already registered?':'New to CombI?'} <button class="chip" type="button" id="authSwitch">${isSignup?'Sign in':'Create account'}</button></p>
  `);
  document.getElementById('authSwitch').onclick = () => authSheet(isSignup ? 'signin' : 'signup');
  document.getElementById('combiAuthForm').onsubmit = async event => {
    event.preventDefault();
    const feedback = document.getElementById('authFeedback');
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const name = isSignup ? document.getElementById('authName').value.trim() : '';
    const submit = event.submitter;
    submit.disabled = true; feedback.textContent = 'Connecting securely…';
    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { display_name: name },
            emailRedirectTo: location.origin + location.pathname
          }
        });
        if (error) throw error;
        if (data.session) {
          await loadProfile(data.user);
          closeSheet(); notify('Account created. Welcome to CombI!');
          await refreshSocialData();
        } else {
          feedback.textContent = 'Check your email to confirm your account, then come back and sign in. No profile is created until confirmation.';
          document.getElementById('authPassword').value = '';
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await loadProfile(data.user);
        closeSheet(); notify('You’re signed in.');
        await refreshSocialData();
      }
    } catch (error) {
      feedback.textContent = error.message || 'Something went wrong. Please try again.';
    } finally { submit.disabled = false; }
  };
}

async function refreshSocialData() {
  if (!currentUser) { remotePosts = []; remoteKroups = []; remoteMemberships.clear(); return; }
  const [postResult, kroupResult, memberResult] = await Promise.all([
    supabase.from('posts').select('id,author_id,kroup_id,body,visibility,created_at,profiles(username,display_name,avatar_url)').is('kroup_id', null).eq('visibility','public').order('created_at',{ascending:false}).limit(40),
    supabase.from('kroups').select('id,name,slug,description,visibility,created_by').eq('visibility','public').order('created_at',{ascending:false}).limit(60),
    supabase.from('kroup_members').select('kroup_id').eq('user_id',currentUser.id)
  ]);
  if (postResult.error) throw postResult.error;
  if (kroupResult.error) throw kroupResult.error;
  if (memberResult.error) throw memberResult.error;
  remotePosts = postResult.data || [];
  remoteKroups = kroupResult.data || [];
  remoteMemberships = new Set((memberResult.data || []).map(x => x.kroup_id));
}

window.testSignup = () => authSheet('signup');
window.home = async () => {
  const screen = document.getElementById('screen');
  if (!currentUser) {
    screen.innerHTML = '<div class="section-title">Your feed</div><div class="empty"><b>Sign in to see CombI posts</b>The sample feed is only a preview. Create an account to start using the real feed.<br><br><button class="pill" id="feedSignIn">Sign in / Sign up</button></div>' +
      '<div class="section-title">Preview</div>' + (window.posts || []).map(p => '<article class="post"><b>'+escape(p.user)+'</b><p class="postcopy">'+escape(p.text)+'</p></article>').join('');
    document.getElementById('feedSignIn').onclick = () => authSheet('signin');
    return;
  }
  screen.innerHTML = '<div class="tabs"><button class="active">FOR YOU</button></div><div class="composer">'+
    '<div class="avatar">'+escape((currentProfile?.display_name || 'U').slice(0,1).toUpperCase())+'</div><div class="composer-main"><textarea id="realCompose" rows="2" maxlength="5000" placeholder="What’s happening?"></textarea><div class="composer-actions"><span class="tiny-actions">Posting publicly</span><button class="pill" id="realPostBtn">Post</button></div></div></div><div class="empty">Loading your feed…</div>';
  try {
    const { data, error } = await supabase.from('posts').select('id,author_id,body,created_at,profiles(username,display_name,avatar_url)').is('kroup_id',null).eq('visibility','public').order('created_at',{ascending:false}).limit(40);
    if (error) throw error;
    remotePosts = data || [];
    const composer = screen.querySelector('.composer');
    const cards = remotePosts.map(p => '<article class="post"><div class="posttop"><div class="avatar">'+escape((p.profiles?.display_name || p.profiles?.username || '?').slice(0,1).toUpperCase())+'</div><div class="postmeta"><b>'+escape(p.profiles?.display_name || 'CombI member')+'</b><span class="handle">@'+escape(p.profiles?.username || 'member')+' · '+new Date(p.created_at).toLocaleString()+'</span></div></div><p class="postcopy">'+escape(p.body)+'</p></article>').join('');
    screen.innerHTML = composer.outerHTML + (cards || '<div class="empty"><b>No public posts yet</b>Be the first to post.</div>');
    screen.querySelector('#realPostBtn').onclick = publishRealPost;
  } catch (error) { screen.innerHTML += '<div class="empty">Could not load feed: '+escape(error.message)+'</div>'; }
};
async function publishRealPost() {
  const field = document.getElementById('realCompose');
  const body = field?.value.trim();
  if (!body) return notify('Write something first.');
  const button = document.getElementById('realPostBtn');
  button.disabled = true;
  const { error } = await supabase.from('posts').insert({ author_id: currentUser.id, body, visibility:'public' });
  button.disabled = false;
  if (error) return notify('Post failed: ' + error.message);
  notify('Posted to CombI.');
  await window.home();
}
window.publishPost = publishRealPost;

window.kroupsPage = async () => {
  const screen = document.getElementById('screen');
  if (!currentUser) {
    screen.innerHTML = '<div class="section-title">Kroups</div><div class="empty"><b>Join the conversation</b>Sign in to browse and join public Kroups.<br><br><button class="pill" id="kroupAuth">Sign in / Sign up</button></div>';
    document.getElementById('kroupAuth').onclick = () => authSheet('signin');
    return;
  }
  screen.innerHTML = '<div class="section-title">Kroups</div><div class="subtext">Public communities from CombI members.</div><div id="realKroups" class="empty">Loading Kroups…</div>';
  try {
    const [groups,members] = await Promise.all([
      supabase.from('kroups').select('id,name,slug,description,visibility').eq('visibility','public').order('created_at',{ascending:false}),
      supabase.from('kroup_members').select('kroup_id').eq('user_id',currentUser.id)
    ]);
    if(groups.error) throw groups.error; if(members.error) throw members.error;
    remoteKroups = groups.data || []; remoteMemberships = new Set((members.data||[]).map(x=>x.kroup_id));
    document.getElementById('realKroups').className = '';
    document.getElementById('realKroups').innerHTML = remoteKroups.map(k=>'<div class="kroup-row"><div class="privacy-icon">◈</div><div class="details"><b>'+escape(k.name)+'</b><p>'+escape(k.description || 'A CombI community')+'</p></div><button class="pill" data-kroup="'+k.id+'">'+(remoteMemberships.has(k.id)?'Joined':'Join')+'</button></div>').join('') || '<div class="empty">No public Kroups yet.</div>';
    document.querySelectorAll('[data-kroup]').forEach(b=>b.onclick=()=>toggleRealKroup(b.dataset.kroup,b));
  } catch(error) { document.getElementById('realKroups').textContent='Could not load Kroups: '+error.message; }
};
async function toggleRealKroup(id,button) {
  button.disabled = true;
  let result;
  if(remoteMemberships.has(id)) result = await supabase.from('kroup_members').delete().eq('kroup_id',id).eq('user_id',currentUser.id);
  else result = await supabase.from('kroup_members').insert({kroup_id:id,user_id:currentUser.id});
  button.disabled = false;
  if(result.error) return notify('Kroup update failed: '+result.error.message);
  if(remoteMemberships.has(id)) remoteMemberships.delete(id); else remoteMemberships.add(id);
  button.textContent = remoteMemberships.has(id)?'Joined':'Join';
  notify(remoteMemberships.has(id)?'Joined Kroup.':'Left Kroup.');
}
window.toggleKroup = (index,button) => notify('Kroups are now managed by your CombI account.');

window.profile = () => {
  const screen = document.getElementById('screen');
  if (!currentUser) {
    screen.innerHTML = '<div class="section-title">Profile</div><div class="empty"><b>Your profile starts here</b>Sign in or create an account to set up your CombI profile.<br><br><button class="pill" id="profileAuth">Sign in / Sign up</button></div>';
    document.getElementById('profileAuth').onclick = () => authSheet('signup');
    return;
  }
  const name = currentProfile?.display_name || currentUser.email;
  screen.innerHTML = '<div class="profile-hero"><div class="avatar">'+escape(name.slice(0,1).toUpperCase())+'</div><h2>'+escape(name)+'</h2><p>@'+escape(currentProfile?.username || '')+'</p></div><div class="setting"><b>Email</b><span>'+escape(currentUser.email)+'</span></div><div class="setting"><b>Bio</b><span>'+escape(currentProfile?.bio || 'No bio yet')+'</span></div><div class="setting"><b>Appearance</b><button class="chip" onclick="toggleTheme()">Change theme</button></div><div class="setting"><b>Account</b><button class="chip" id="signOutBtn">Sign out</button></div>';
  document.getElementById('signOutBtn').onclick = async () => {
    const {error}=await supabase.auth.signOut();
    if(error) return notify(error.message);
    currentUser=null;currentProfile=null;remotePosts=[];notify('Signed out.');window.render();
  };
};

supabase.auth.onAuthStateChange((_event, session) => {
  const user = session?.user || null;
  queueMicrotask(async () => {
    try {
      await loadProfile(user);
      if (user) await refreshSocialData();
      if (window.render) window.render();
    } catch(error) { console.error('CombI account setup:',error); notify('Account loaded, but profile setup needs attention: '+error.message); }
  });
});
const {data:{session}} = await supabase.auth.getSession();
if(session?.user) {
  try { await loadProfile(session.user); await refreshSocialData(); }
  catch(error) { console.error(error); notify('Could not load your CombI profile: '+error.message); }
}
if(window.render) window.render();
if (location.hash === '#signup') authSheet('signup');
else if (location.hash === '#login') authSheet('signin');
