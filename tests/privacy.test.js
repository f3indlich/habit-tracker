window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey(), SECRET = 'ZZZ_SECRET';
const Tk = (id, x = {}) => ({ id, text: id, done: false, createdAt: 1, updatedAt: 1, ...x });
const Gl = (id, x = {}) => ({ id, title: id, start: ago(10), due: ago(-20), status: 'active', steps: [], createdAt: 1, updatedAt: 1, ...x });
const start = () => {
  lockNow();
  localStorage.removeItem(LOCK_STORE);
  setState(normalize({
    habits: [{ id: 'a', name: 'Вода', created: ago(9) }, { id: 'p', name: SECRET, created: ago(9), private: true }],
    log: { [ago(1)]: { a: 1, p: 1 } }, notes: { [ago(1)]: { p: SECRET } },
    goals: [Gl('g', { habitIds: ['a', 'p'] }), Gl('pg', { title: SECRET, private: true })],
    tasks: [Tk('t'), Tk('pt', { text: SECRET, private: true })],
  }));
  save(); render();
};
const saved = () => JSON.parse(localStorage.getItem(STORE));
const enterPin = async pin => { $('lockPin').value = pin; $('lockForm').requestSubmit(); await wait(700); };

try {
  let blob = null, clicks = 0;
  const realURL = URL.createObjectURL, realClick = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  HTMLAnchorElement.prototype.click = function () { if (this.download) clicks++; else realClick.call(this); };
  const file = async () => blob ? await blob.text() : '';

  start(); await setPin('2468');
  openLock(); await wait(200); $('lockForgot').click(); await wait(100);
  blob = null; $('lockExport').click(); await wait(200);
  ok('copy from the forgotten PIN screen has no private data', !!blob && !(await file()).includes(SECRET) && (await file()).includes('Вода'), await file());
  $('lockWord').value = 'СТЕРЕТЬ'; $('lockForm').requestSubmit(); await wait(400);
  ok('wipe removes private tasks too', !JSON.stringify(state).includes(SECRET) && state.tasks.length === 1 && !JSON.stringify(saved()).includes(SECRET), state.tasks);

  for (const [what, check] of [
    ['keep', () => state.tasks.length === 2 && !state.tasks.some(isPrivate) && !state.goals.some(isPrivate)],
    ['drop', () => state.tasks.length === 1 && state.tasks[0].id === 't'],
  ]) {
    start(); await setPin('2468'); unlock(); await wait(100);
    openLockSettings(); await wait(200); $('lockOff').click(); await wait(100);
    $('lockForm').lockOffWhat.value = what; $('lockForm').requestSubmit(); await wait(400);
    ok(`turning private off covers tasks: ${what}`, check(), state.tasks);
  }

  start(); await setPin('2468');
  const ask = async v => { blob = null; const p = exportData(); await wait(150); if (confirmResolve) { $('cChoices').querySelector(`input[value=${v}]`).checked = true; closeConfirm(true); } await wait(400); return p; };
  ok('locked export offers a copy without private data', await ask('open') === true && !!blob && !(await file()).includes(SECRET), await file());
  const left = JSON.parse(await file());
  ok('that copy keeps everything else', left.habits.length === 1 && left.goals.length === 1 && left.goals[0].habitIds.join() === 'a' && left.tasks.length === 1 && left.log[ago(1)].a === 1, left);
  ok('making it does not change the data', state.habits.length === 2 && state.goals.length === 2 && state.goals[0].habitIds.length === 2 && state.tasks.length === 2);

  let res = ask('all'); await wait(700);
  ok('full locked export asks for the PIN first', $('lockOv')._shown && lockMode === 'enter' && !blob);
  await enterPin('1111');
  ok('wrong PIN gives no file', !blob);
  await enterPin('2468');
  ok('right PIN gives the full copy', await res === true && (await file()).includes(SECRET));
  lockNow(); await wait(400);

  res = ask('all'); await wait(700);
  $('lockOv').querySelector('[data-close]')?.click(); if ($('lockOv')._shown) requestClose($('lockOv')); await wait(700);
  ok('closing the PIN sheet cancels the export', await Promise.race([res, wait(1500).then(() => 'hang')]) === false && !blob);

  blob = null; res = exportData(); await wait(150); closeConfirm(false);
  ok('declining gives no file', await res === false && !blob);
  unlock(); await wait(100); blob = null;
  ok('unlocked export asks nothing', await exportData() === true && !confirmResolve && (await file()).includes(SECRET));
  lockNow(); await wait(300);

  localStorage.setItem(BROKEN_STORE, '{"x":"' + SECRET);
  blob = null; $('brokenBtn').onclick(); await wait(300);
  ok('damaged copy needs the PIN as well', !blob && $('lockOv')._shown && lockMode === 'enter');
  await enterPin('2468');
  ok('and is given after it', (await file()).includes(SECRET));
  localStorage.removeItem(BROKEN_STORE);
  URL.createObjectURL = realURL; HTMLAnchorElement.prototype.click = realClick;

  for (const [name, leave] of [
    ['page is closed', () => dispatchEvent(new Event('pagehide'))],
    ['app is hidden', () => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }],
  ]) {
    start(); doneDelay.ms = 400;
    tapDone(findTask('t'), null);
    ok(`mark waits for undo at first: ${name}`, !findTask('t').done);
    leave();
    ok(`mark is saved when the ${name}`, saved().tasks.find(t => t.id === 't').done === true);
    await wait(600);
    ok(`mark is not flipped back later: ${name}`, findTask('t').done === true);
  }

  start();
  const rep = { m: 'cal', n: 1, u: 'd' };
  Object.assign(findTask('t'), { date: T, rep }); toggleTask(findTask('t'));
  const next = findTask('t').date;
  doneTaskFromPush('t');
  ok('old notification does not close the next repeat', next > T && findTask('t').date === next && findTask('t').doneCount === 1, findTask('t'));
  Object.assign(findTask('t'), { date: T, lastDone: ago(1) });
  doneTaskFromPush('t');
  ok('notification still closes the current repeat', findTask('t').date > T && findTask('t').doneCount === 2, findTask('t'));

  const mode = async () => (await (await caches.open('prefs')).match(new URL('__prefs/notify-test', document.baseURI).href))?.text();
  await storeNotifyMode('show');
  applyState({ ...JSON.parse(JSON.stringify(state)), prefs: { ...state.prefs, [syncPrefId(NOTIFY_STORE)]: 'hide' } }); await wait(200);
  ok('hiding details chosen on another device reaches notifications', notifyMode() === 'hide' && await mode() === 'hide', [notifyMode(), await mode()]);

  let authCb = null, session = { user: { id: 'u' } };
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }), insert: async () => ({ error: null }) };
  await initCloud({ from: () => q, channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }), auth: { onAuthStateChange: cb => { authCb = cb; }, getSession: async () => ({ data: { session } }), getUser: async () => ({ data: {}, error: null }), signOut: async () => ({ error: null }) } });
  await wait(600);
  let off = 0;
  push.sub = { endpoint: 'x', unsubscribe: async () => { off++; return true; } };
  authCb('SIGNED_OUT', null); await wait(300);
  ok('losing the account turns off its notifications', off === 1 && !push.sub, off);

  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
