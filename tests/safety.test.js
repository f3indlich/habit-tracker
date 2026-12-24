window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey();
const clone = v => JSON.parse(JSON.stringify(v));

const db = { rows: {}, writes: 0 };
let authCb = null, session = null;
const exec = f => {
  const row = db.rows[f.eq.user_id];
  if (f.op === 'select') return { data: row ? clone(row) : null, error: null };
  db.writes++;
  if (f.op === 'insert') {
    if (row) return { error: { code: '23505', message: 'duplicate' } };
    db.rows[f.vals.user_id] = { data: clone(f.vals.data), version: f.vals.version };
    return { error: null };
  }
  if (!row || row.version !== f.eq.version) return { data: [], error: null };
  Object.assign(row, { data: clone(f.vals.data), version: f.vals.version });
  return { data: [{ version: row.version }], error: null };
};
const table = () => {
  const f = { op: null, eq: {}, vals: null };
  const q = {
    select() { f.op ??= 'select'; return q; }, eq(k, v) { f.eq[k] = v; return q; }, maybeSingle() { return q; },
    insert(v) { f.op = 'insert'; f.vals = v; f.eq.user_id = v.user_id; return q; },
    update(v) { f.op = 'update'; f.vals = v; return q; },
    then(res, rej) { return Promise.resolve().then(() => exec(f)).then(res, rej); },
  };
  return q;
};
const fake = {
  from: () => table(),
  channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }),
  auth: {
    onAuthStateChange: cb => { authCb = cb; },
    getSession: async () => ({ data: { session } }),
    getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
    signOut: async () => { session = null; authCb('SIGNED_OUT', null); return { error: null }; },
    stopAutoRefresh() {},
  },
};
const signIn = async id => { session = { user: { id, email: id + '@example.test' }, refresh_token: 'r-' + id }; authCb('SIGNED_IN', session); await wait(600); };
const mine = () => normalize({
  habits: [{ id: 'g', name: 'Чтение', created: ago(30) }], log: { [ago(3)]: { g: 1 } },
  tasks: [{ id: 't', text: 'Позвонить', createdAt: 1, updatedAt: 1 }],
});

try {
  const realClick = HTMLAnchorElement.prototype.click;
  let downloads = [];
  HTMLAnchorElement.prototype.click = function () { if (this.download) downloads.push(this.download); else realClick.call(this); };

  setState(mine()); save(); render();
  session = { user: { id: 'u1', email: 'u1@example.test' }, refresh_token: 'r' };
  await initCloud(fake); await wait(500);
  ok('data is in the cloud', db.rows.u1?.data.habits.length === 1 && db.rows.u1.data.tasks.length === 1);

  const damaged = [
    ['cut off text', JSON.stringify(state).slice(0, -7)],
    ['wrong shape', '{"habits":5}'],
    ['array', '[]'],
    ['missing', null],
  ];
  for (const [name, raw] of damaged) {
    const v = db.rows.u1.version;
    if (raw === null) localStorage.removeItem(STORE); else localStorage.setItem(STORE, raw);
    localStorage.removeItem(BROKEN_STORE);
    setState(load());
    ok(`${name}: nothing is shown from a damaged copy`, state.habits.length === 0);
    if (raw !== null) ok(`${name}: damaged copy is kept`, localStorage.getItem(BROKEN_STORE) === raw, localStorage.getItem(BROKEN_STORE));
    await cloudSync(); await wait(900);
    ok(`${name}: cloud copy survives`, db.rows.u1.data.habits.length === 1 && db.rows.u1.data.tasks.length === 1 && db.rows.u1.version - v <= 1, db.rows.u1);
    ok(`${name}: device is restored from the cloud`, state.habits[0]?.name === 'Чтение' && state.tasks[0]?.text === 'Позвонить' && state.log[ago(3)]?.g === 1, state);
  }
  localStorage.setItem(BROKEN_STORE, '{"habits":[');
  $('setBtn').click(); await wait(400);
  ok('settings offer the damaged copy', !$('brokenBtn').hidden);
  $('brokenBtn').click(); await wait(100);
  ok('damaged copy can be downloaded', downloads.some(n => /damaged/.test(n)), downloads);
  $('toastUndo').click();
  ok('damaged copy can be removed', localStorage.getItem(BROKEN_STORE) === null && $('brokenBtn').hidden);
  closeOverlay($('setOv')); await wait(300);

  ok('no question on own account', !$('confirm')._shown);
  const v1 = clone(db.rows.u1);
  await signIn('u2');
  ok('another account asks first', $('confirm')._shown && state.habits.length === 1 && !db.rows.u2, $('cTitle').textContent);
  setCount(findHabit('g'), new Date(), 1); await cloudSync(); await cloudCheck(); await wait(900);
  ok('nothing leaks to the new account while asking', !db.rows.u2, db.rows.u2);
  closeConfirm(false); await wait(400);
  ok('cancel signs out and keeps the data', !cloud.session && state.habits.length === 1 && state.tasks.length === 1 && localStorage.getItem(OWNER_STORE) === 'u1');
  ok('old account is untouched', same(db.rows.u1, v1));
  await signIn('u1');
  ok('own account returns without a question', !$('confirm')._shown && db.rows.u1.data.log[T]?.g === 1 && cloud.status === 'ok', cloud.status);
  const keep = clone(state);
  state.tasks = [{ id: 'mine', text: 'Моя', done: false, createdAt: 1, updatedAt: 1 }]; save(); await cloudSync(); await wait(900);
  db.rows.u1.version++; delete db.rows.u1.data.tasks;
  await cloudCheck(); await wait(900);
  ok('an old version of the app cannot erase tasks', state.tasks[0]?.id === 'mine' && db.rows.u1.data.tasks?.length === 1, state.tasks);
  applyState(keep); save(); await cloudSync(); await wait(900);

  downloads = [];
  await signIn('u2');
  closeConfirm(true); await wait(700);
  ok('copy is downloaded before the switch', downloads.length === 1, downloads);
  ok('new account starts clean', !state.habits.length && !state.tasks.length && localStorage.getItem(OWNER_STORE) === 'u2' && !db.rows.u2?.data.habits.length);
  await signIn('u1');
  ok('empty device switches silently', !$('confirm')._shown && state.habits.length === 1);
  downloads = [];
  await signIn('u2');
  $('cChoices').querySelector('input[value=drop]').checked = true;
  closeConfirm(true); await wait(700);
  ok('switch without a copy', !downloads.length && !state.habits.length);
  await fake.auth.signOut(); await wait(200);

  const before = mine();
  setState(clone(before)); save(); render();
  const dt = new DataTransfer();
  dt.items.add(new File([JSON.stringify({ habits: [{ id: 'o', name: 'Другая' }], log: {} })], 'h.json', { type: 'application/json' }));
  $('importFile').files = dt.files;
  $('importFile').dispatchEvent(new Event('change')); await wait(300);
  closeConfirm(true); await wait(300);
  ok('import replaces data', state.habits.length === 1 && state.habits[0].id === 'o');
  $('setBtn').click(); await wait(400);
  ok('settings offer to undo the import', !$('importUndoBtn').hidden);
  $('importUndoBtn').click(); await wait(200);
  ok('undoing the import asks first', $('confirm')._shown && state.habits[0].id === 'o');
  closeConfirm(true); await wait(300);
  ok('data before the import is back', state.habits[0]?.id === 'g' && state.log[ago(3)]?.g === 1 && state.tasks[0]?.id === 't');
  ok('the saved copy is used once', $('importUndoBtn').hidden && localStorage.getItem(IMPORT_STORE) === null);
  closeOverlay($('setOv')); await wait(300);

  setState(normalize({ habits: [{ id: 'w', name: 'Вода', target: 8, unit: 'стаканов', created: ago(4) }], log: { [ago(3)]: { w: 8 }, [ago(2)]: { w: 5 }, [ago(1)]: { w: 11 } }, logAt: { [ago(3)]: { w: [600] } } }));
  save(); render();
  const was = clone({ h: findHabit('w'), log: state.log, logAt: state.logAt });
  const toAbstain = async () => {
    openForm('w'); await wait(150);
    form.goal = 'once'; form.sched = 'daily'; form.abstain = true;
    $('form').requestSubmit(); await wait(250);
  };
  await toAbstain();
  ok('abstain warns about history', $('confirm')._shown && /истори/i.test($('cTitle').textContent + $('cText').textContent), $('cTitle').textContent);
  ok('nothing changed before the answer', same(state.log, was.log) && !findHabit('w').abstain);
  closeConfirm(false); await wait(200);
  ok('refusal keeps everything', same(state.log, was.log) && !findHabit('w').abstain && $('formOv')._shown);
  $('form').requestSubmit(); await wait(250);
  applyState(clone(state));
  closeConfirm(true); await wait(300);
  ok('agreement converts history', findHabit('w').abstain === true && state.log[ago(2)]?.w === 1 && !state.log[ago(3)]?.w, state.log);
  ok('conversion offers undo', $('toast').classList.contains('show') && !$('toastUndo').hidden);
  $('toastUndo').click(); await wait(100);
  ok('undo restores exact amounts and goal', same(state.log, was.log) && same(state.logAt, was.logAt) && same(findHabit('w').target, 8) && !findHabit('w').abstain, [state.log, findHabit('w')]);

  HTMLAnchorElement.prototype.click = realClick;
  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
