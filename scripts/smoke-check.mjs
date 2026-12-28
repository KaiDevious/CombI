import { readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const js = readFileSync('app.js', 'utf8');

const requiredIds = [
  'authView', 'email', 'password', 'rememberMe', 'authSubmit',
  'authToggle', 'app', 'nav', 'main', 'modalBack', 'modal', 'toast',
  'themeBtn', 'notifyTop', 'globalSearch', 'sideAvatar', 'sideName',
  'sideHandle', 'sideKroups', 'allKroups', 'composeNav'
];
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
const missing = requiredIds.filter(id => !ids.has(id));
if (missing.length) {
  console.error('Missing required HTML elements:', missing.join(', '));
  process.exitCode = 1;
}

const requiredFunctions = [
  'getProfile', 'home', 'explore', 'videos', 'messages', 'kroups',
  'notifications', 'profilePage', 'settings', 'toggleFollow', 'openChat'
];
const absent = requiredFunctions.filter(name =>
  !js.includes('function ' + name + '(') &&
  !js.includes('async function ' + name + '(')
);
if (absent.length) {
  console.error('Missing app functions:', absent.join(', '));
  process.exitCode = 1;
}

if (!/src="\.\/app\.js(?:\?[^\"]*)?"/.test(html)) {
  console.error('index.html does not load app.js');
  process.exitCode = 1;
}
if (!js.includes('createClient(') || !js.includes('combi-media')) {
  console.error('Supabase client or media integration missing');
  process.exitCode = 1;
}
if (process.exitCode) process.exit();
console.log('CombI smoke checks passed.');
