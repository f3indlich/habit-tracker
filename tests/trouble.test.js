window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey();
const clone = v => JSON.parse(JSON.stringify(v));

const db = { rows: {}, writes: 0 };
let authCb = null, session = null;
let down = null;
const exec = f => {
  if (down) throw down;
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
  const realSet = Storage.prototype.setItem;
  const full = keys => { Storage.prototype.setItem = function (k, v) { if (keys.includes(k)) throw new DOMException('full', 'QuotaExceededError'); return realSet.call(this, k, v); }; };
  const free = () => { Storage.prototype.setItem = realSet; };
  const text = () => $('toastText').textContent, shown = () => $('toast').classList.contains('show');
  const mark = (id, box = 'tItems') => !!$(box).querySelector(`.t-row[data-id="${id}"] .t-msync`);

  setState(mine()); save(); render();
  ok('no warning while everything is saved', $('saveBanner').hidden);
  full([STORE]);
  findTask('t').text = 'Правка'; save(); await wait(60);
  ok('a failed save shows a message', shown() && text().startsWith('Не удалось сохранить'), text());
  ok('the warning stays on the screen', !$('saveBanner').hidden && getComputedStyle($('saveBanner')).display !== 'none');
  let file = null;
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) file = this.download; else realClick.call(this); };
  $('saveBanner').click(); await wait(300);
  HTMLAnchorElement.prototype.click = realClick;
  ok('the warning saves a copy to a file', /^habits-.*json$/.test(file || ''), file);
  free();
  save();
  ok('the warning leaves once saving works', $('saveBanner').hidden && JSON.parse(localStorage.getItem(STORE)).tasks[0].text === 'Правка');

  full([LOCK_STORE]);
  openLock(); await wait(400);
  $('lockPin').value = $('lockPin2').value = '2468';
  $('lockForm').requestSubmit(); await wait(900);
  ok('PIN that was not stored is not accepted', !hasPin() && !unlocked && !$('lockErr').hidden && /PIN не сохранён/.test($('lockErr').textContent), $('lockErr')?.textContent);
  free();
  closeOverlay($('lockOv')); await wait(400);

  const says = (name, id, on, re) => { hideToast(); const r = markDoneFromPush(id, on); ok(name, r === false && shown() && re.test(text()), [r, text()]); };
  setState({ ...state, habits: [...state.habits, ...normalize({ habits: [{ id: 'z', name: 'Старая', archived: ago(2), created: ago(9) }, { id: 'p', name: 'Секрет', private: true, created: ago(9) }], log: {} }).habits] });
  says('mark from a notification: deleted habit', 'none', null, /не найдена/);
  says('mark from a notification: archived habit', 'z', null, /в архиве/);
  says('mark from a notification: private habit', 'p', null, /Откройте личное/);
  ok('its name is not shown', !text().includes('Секрет'));
  says('mark from a notification: day before the habit', 'g', ago(60), /ещё не было/);

  const fetchErr = () => new TypeError('Failed to fetch');
  ok('network error in plain words', /^Облако не отвечает/.test(syncErrorText(fetchErr())) && /^Облако не отвечает/.test(syncErrorText(new TypeError('Load failed'))));
  ok('expired login in plain words', /войдите снова/.test(syncErrorText({ message: 'JWT expired', code: 'PGRST301' })));
  ok('unknown error keeps its code', /42P01/.test(syncErrorText({ message: 'relation does not exist', code: '42P01' })) && !/relation/.test(syncErrorText({ message: 'relation does not exist', code: '42P01' })));
  ok('own texts are kept', syncErrorText(new Error('Нет места')) === 'Нет места');

  setState(normalize({ ...clone(mine()), tasks: [{ id: 't', text: 'Позвонить', date: T, createdAt: 1, updatedAt: 1 }, { id: 'u', text: 'Купить', date: T, createdAt: 2, updatedAt: 2 }] })); save(); render();
  openTasks(); await wait(500);
  findTask('t').text = 'Без аккаунта'; touchTasks(); await wait(30);
  ok('no marks without an account', !document.querySelector('.t-msync'));
  session = { user: { id: 'u1', email: 'u1@example.test' }, refresh_token: 'r' };
  await initCloud(fake); await wait(600);
  ok('no marks when everything is synced', cloud.status === 'ok' && !document.querySelector('.t-msync'), cloud.status);

  down = fetchErr();
  findTask('t').text = 'Офлайн-правка'; touchTasks(); await wait(900);
  ok('the changed task is marked', mark('t') && mark('t', 'dayTasks'), cloud.status);
  ok('other tasks are not marked', !mark('u') && !mark('u', 'dayTasks'));
  ok('the mark has a name', $('tItems').querySelector('.t-msync').getAttribute('role') === 'img' && $('tItems').querySelector('.t-msync').getAttribute('aria-label') === 'Ещё не синхронизировано');
  Object.assign(findTask('t'), { note: 'Заметка', text: 'Очень длинное название задачи, которое не помещается в одну строку на телефоне', time: '10:00', reminds: [0] }); touchTasks(); await wait(30);
  const row = $('tItems').querySelector('.t-row[data-id="t"]'), icons = row.querySelector('.t-ind').getBoundingClientRect(), txt = row.querySelector('.t-text').getBoundingClientRect();
  ok('three marks do not cover the text', row.querySelectorAll('.t-ind > span').length === 3 && icons.left >= txt.right, [icons.left, txt.right]);
  addTask('Новая', T); await wait(30);
  const added = tasksOf().find(t => t.text === 'Новая').id;
  ok('a new task is marked at once', mark(added));
  await wait(800);
  ok('and stays marked after another failure', mark(added) && mark('t'));
  ok('settings explain the failure', /^Облако не отвечает/.test($('setError').textContent), $('setError').textContent);

  full([BASE_STORE]);
  down = null;
  await cloudSync(); await wait(300);
  ok('sync works even when its base cannot be stored', cloud.status === 'ok' && db.rows.u1.data.tasks.some(t => t.text === 'Новая'), [cloud.status, cloud.error]);
  ok('marks leave after the sync', !document.querySelector('.t-msync'));
  const v = db.rows.u1.version;
  findTask('u').text = 'Ещё правка'; touchTasks(); await wait(1000);
  ok('the next change is sent too', cloud.status === 'ok' && db.rows.u1.version === v + 1 && db.rows.u1.data.tasks.some(t => t.text === 'Ещё правка'), [cloud.status, db.rows.u1.version, v]);
  free();

  down = fetchErr();
  await cloudSync();
  ok('a failed check is planned again', cloud.status === 'error' && !!cloud.timer);
  down = null;

  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
