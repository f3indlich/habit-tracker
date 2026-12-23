window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n));
const dAgo = n => parseKey(ago(n));

state = normalize({ habits: [
  { id: 'r', name: 'Бег', target: 5, unit: 'км', icon: 'run', color: '#f97316', created: ago(20) },
  { id: 'w', name: 'Вода', icon: 'water', color: '#0ea5e9', created: ago(20) },
], log: { [ago(4)]: { r: 5 }, [ago(3)]: { r: 5 }, [ago(2)]: { r: 3 }, [ago(1)]: { r: 5 } }, notes: {
  [ago(1)]: { r: 'Пробежал за 20 минут', w: '   ', ghost: 'нет такой' },
  [ago(5)]: { r: 'x'.repeat(700) },
  bad: { r: 'плохой ключ' },
} });
viewDate = new Date(); document.body.dataset.view = '7d';
cards.forEach(e => e.remove()); cards.clear(); render(); await wait(300);
const h = findHabit('r');

ok('notes normalized', noteOf(h, dAgo(1)) === 'Пробежал за 20 минут' && !state.notes[ago(1)].w && !state.notes[ago(1)].ghost && !state.notes.bad && noteOf(h, dAgo(5)).length === 500, state.notes);
ok('streak on a date', streak(h, ago(1)) === 1 && streak(h, ago(2)) === 0 && streak(h, ago(3)) === 2 && streak(h) === 1, [streak(h, ago(1)), streak(h, ago(2)), streak(h, ago(3)), streak(h)]);
ok('notes survive export and import', same(normalize(JSON.parse(JSON.stringify(state))).notes, state.notes));

openHistory('r'); await wait(500);
$('hTabs').querySelector('[data-r=week]').click(); await wait(200);
const cell = k => $('hChart').querySelector(`[data-day="${k}"]`);
const inWeek = n => periodDays().some(d => key(d) === ago(n));
ok('past days are tappable, future are not', !!cell(todayKey()) && !$('hChart').querySelector(`[data-day="${key(addDays(new Date(), 1))}"]`));
if (!inWeek(2)) { $('hPrev').click(); await wait(500); }
ok('day with note is marked', cell(ago(1)) ? cell(ago(1)).classList.contains('note') && !cell(ago(2)).classList.contains('note') : true);

cell(ago(2)).click(); await wait(450);
const facts = () => $('dFacts').textContent.replace(/\s+/g, ' ');
ok('day window opens above history', $('dayOv')._shown && $('histOv')._shown && $('dayOv').contains(document.elementFromPoint(innerWidth / 2, innerHeight - 40)));
ok('day window shows date', $('dDate').textContent.startsWith(fmtLong(ago(2))) && $('dName').textContent === 'Бег', $('dDate').textContent);
ok('partial day facts', facts().includes('5 км в день') && facts().includes('Частично') && facts().includes('3 из 5 км') && /Серия\s*Нет/.test(facts()), facts());
ok('empty note field and no delete', $('dNote').value === '' && $('dNoteDel').hidden);

$('dNote').value = 'Подвернул ногу, не смогу бежать';
$('dNote').dispatchEvent(new Event('input', { bubbles: true })); await wait(250);
ok('typing saves note', noteOf(h, dAgo(2)) === 'Подвернул ногу, не смогу бежать' && !$('dNoteDel').hidden);
ok('history marks new note', cell(ago(2)).classList.contains('note'));
ok('note persisted to storage', JSON.parse(localStorage.getItem(STORE)).notes[ago(2)].r === 'Подвернул ногу, не смогу бежать');
$('dNote').value = 'x'.repeat(450); $('dNote').dispatchEvent(new Event('input', { bubbles: true }));
ok('length counter near limit', $('dNoteCount').textContent === '450 / 500' && $('dNote').maxLength === 500, $('dNoteCount').textContent);
$('dNote').value = 'Подвернул ногу'; $('dNote').dispatchEvent(new Event('input', { bubbles: true }));

$('dNoteDel').click(); await wait(250);
ok('delete removes note', !noteOf(h, dAgo(2)) && $('dNote').value === '' && $('dNoteDel').hidden && !cell(ago(2)).classList.contains('note'));
$('toastUndo').click(); await wait(250);
ok('undo restores note', noteOf(h, dAgo(2)) === 'Подвернул ногу' && $('dNote').value === 'Подвернул ногу');
$('dNote').value = '   '; $('dNote').dispatchEvent(new Event('input', { bubbles: true }));
ok('blank text deletes note', !noteOf(h, dAgo(2)) && !state.notes[ago(2)]);
$('dNote').value = 'Подвернул ногу'; $('dNote').dispatchEvent(new Event('input', { bubbles: true }));
$('dSheet').querySelector('[data-close]').click(); await wait(400);
ok('closing day keeps history', !$('dayOv')._shown && $('histOv')._shown);

if (inWeek(1) || cell(ago(1))) {
  cell(ago(1)).click(); await wait(400);
  ok('full day facts and streak', facts().includes('Полностью') && facts().includes('5 из 5 км') && facts().includes('1 день') && $('dNote').value === 'Пробежал за 20 минут', facts());
  $('dSheet').querySelector('[data-close]').click(); await wait(400);
}
$('hTabs').querySelector('[data-r=month]').click(); await wait(250);
if (!cell(ago(3))) { $('hPrev').click(); await wait(500); }
cell(ago(3)).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(400);
ok('month day opens by keyboard', $('dayOv')._shown && facts().includes('Полностью') && facts().includes('2 дня'), facts());
$('dSheet').querySelector('[data-close]').click(); await wait(400);
ok('days before creation are not tappable', !$('hChart').querySelector(`[data-day="${ago(21)}"]`) && (!periodDays().some(d => key(d) === ago(21)) || !!$('hChart').querySelector('[data-tip]:not([data-day])')));
closeOverlay($('histOv')); hist = null; await wait(400);

const card = id => document.querySelector(`.habit[data-id="${id}"]`);
card('w').querySelector('.more').click(); await wait(300);
const item = [...menuEl.querySelectorAll('button')].find(b => b.textContent.includes('заметк'));
ok('card menu offers note', item?.textContent.trim() === 'Добавить заметку', menuEl.textContent);
item.click(); await wait(450);
ok('card menu opens today window', $('dayOv')._shown && $('dName').textContent === 'Вода' && $('dDate').textContent.includes('сегодня') && facts().includes('Пока не выполнено'), facts());
$('dNote').value = 'Выпил 2 стакана'; $('dNote').dispatchEvent(new Event('input', { bubbles: true }));
closeOverlay($('dayOv')); await wait(400);
card('w').querySelector('.more').click(); await wait(300);
ok('menu label for existing note', [...menuEl.querySelectorAll('button')].some(b => b.textContent.trim() === 'Заметка'));
closeMenu();

const base = { habits: state.habits, categories: [], log: {}, skip: {}, notes: { [ago(1)]: { r: 'старая' }, [ago(3)]: { r: 'общая' } } };
const loc = { ...base, notes: { [ago(1)]: { r: 'изменена здесь' }, [ago(3)]: { r: 'общая' }, [ago(6)]: { w: 'новая здесь' } } };
const rem = { ...base, notes: { [ago(1)]: { r: 'старая' }, [ago(4)]: { r: 'новая там' } } };
const mg = mergeStates(base, loc, rem);
ok('merge keeps notes from both devices', mg.notes[ago(1)].r === 'изменена здесь' && mg.notes[ago(6)].w === 'новая здесь' && mg.notes[ago(4)].r === 'новая там', mg.notes);
ok('merge respects remote delete', !mg.notes[ago(3)], mg.notes);

state.habits = state.habits.filter(x => x.id !== 'w');
state = normalize(state);
ok('notes of deleted habit dropped', !Object.values(state.notes).some(m => m.w));

openForm(); await wait(400);
ok('name is typed in the preview card', $('formPrev').contains($('name')) && document.activeElement === $('name') && $('name').placeholder === 'Название привычки'
  && ![...$('form').querySelectorAll('.field > .lbl')].some(l => l.textContent.trim() === 'Название'));
const nBefore = state.habits.length;
$('name').value = '   '; $('form').requestSubmit(); await wait(200);
ok('empty name is not saved', state.habits.length === nBefore && $('formOv')._shown);
const pr = $('formPrev').getBoundingClientRect(), nr = $('name').getBoundingClientRect();
ok('name field fits in preview', nr.left >= pr.left && nr.right <= pr.right && nr.height >= 20 && getComputedStyle($('name')).fontSize === '16px', [pr, nr]);
closeOverlay($('formOv')); await wait(400);
openForm('r'); await wait(400);
ok('edit shows name in preview', $('name').value === 'Бег');
$('target').value = 8; $('target').dispatchEvent(new Event('input', { bubbles: true }));
$('submit').click(); await wait(400);
closeConfirm(true); await wait(400);
const r2 = findHabit('r');
ok('goal change remembered', r2.target === 8 && r2.goals?.length === 1 && r2.goals[0].until === ago(1) && r2.goals[0].target === 5 && r2.goals[0].unit === 'км', r2.goals);
ok('goal on a date', goalOn(r2, dAgo(2)).target === 5 && goalOn(r2, new Date()).target === 8);
openForm('r'); await wait(400);
$('target').value = 3; $('target').dispatchEvent(new Event('input', { bubbles: true }));
$('submit').click(); await wait(400);
closeConfirm(true); await wait(400);
ok('second change same day keeps one entry', r2.target === 3 && r2.goals.length === 1 && r2.goals[0].target === 5, r2.goals);
ok('lower goal keeps real counts', state.log[ago(1)].r === 5 && rawCount(r2, dAgo(1)) === 5 && count(r2, dAgo(1)) === 5 && targetOn(r2, dAgo(1)) === 5 && targetOn(r2, new Date()) === 3);
ok('stats use goal of each day', streak(r2, ago(1)) === 1 && streak(r2, ago(3)) === 2 && lifeStats(r2).full === 3 && lifeStats(r2).best === 2, [streak(r2, ago(1)), lifeStats(r2)]);
state.log[todayKey()] = { ...(state.log[todayKey()] || {}), r: 3 };
ok('today counts against new goal', streak(r2) === 2 && lifeStats(r2).full === 4 && dayProgress(new Date()).done === 1, [streak(r2), lifeStats(r2)]);
viewDate = dAgo(2); render(); await wait(300);
const rc = document.querySelector('.habit[data-id="r"]');
ok('card on old day shows that day goal', rc.querySelector('.m-lead').textContent.includes('3 / 5'), rc.querySelector('.m-lead').textContent);
rc.querySelector('.check').click(); await wait(200);
ok('marking old day caps at that day goal', state.log[ago(2)].r === 4);
rc.querySelector('.check').click(); await wait(200);
ok('old day completes at its own goal', state.log[ago(2)].r === 5 && streak(r2, ago(1)) === 4, [state.log[ago(2)].r, streak(r2, ago(1))]);
hideToast();
viewDate = new Date(); render(); await wait(200);
openHistory('r'); await wait(400);
const trio0 = $('hTrio').firstElementChild;
$('hTabs').querySelector('[data-r=month]').click(); await wait(150);
$('hPrev').click(); await wait(150); $('hNext').click(); await wait(150);
$('hTabs').querySelector('[data-r=week]').click(); await wait(150);
ok('top stats not redrawn when paging', $('hTrio').firstElementChild === trio0);
ok('history ring of old day uses its goal', dayState(r2, dAgo(2)) === 'full' && dayState(r2, new Date()) === 'full');
closeOverlay($('histOv')); hist = null; await wait(400);
openDay('r', dAgo(2)); await wait(400);
ok('day window uses goal of that day', facts().includes('5 км в день') && facts().includes('Полностью') && facts().includes('5 из 5 км') && facts().includes('3 дня'), facts());
closeOverlay($('dayOv')); await wait(400);
openDay('r', new Date()); await wait(400);
ok('today uses current goal', facts().includes('3 км в день'), facts());
closeOverlay($('dayOv')); await wait(400);
ok('goal history survives normalize', same(normalize(JSON.parse(JSON.stringify(state))).habits[0].goals, r2.goals));

viewDate = new Date(); render(); await wait(200);
const strip = $('days'), sb = strip.getBoundingClientRect(), y = sb.top + sb.height / 2;
const swipe = async (from, to) => {
  const o = { bubbles: true, pointerId: 7, isPrimary: true, button: 0, clientY: y };
  strip.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: from }));
  for (let i = 1; i <= 5; i++) strip.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: from + (to - from) * i / 5 }));
  strip.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: to }));
  await wait(400);
};
const before = key(viewDate);
await swipe(sb.left + 40, sb.left + 240);
ok('swipe right lands on last day of previous week', key(viewDate) === key(addDays(parseKey(before), -1 - weekday(parseKey(before)))) && weekday(viewDate) === 6, key(viewDate));
await swipe(sb.left + 240, sb.left + 40);
ok('swipe left back into this week lands on today', key(viewDate) === before, key(viewDate));
await swipe(sb.left + 240, sb.left + 40);
const nextMon = key(addDays(parseKey(before), 7 - weekday(parseKey(before))));
ok('swipe left from the current week opens next Monday', key(viewDate) === nextMon && !strip.style.transform, key(viewDate));
await swipe(sb.left + 40, sb.left + 240);
ok('swipe right from next week lands on today', key(viewDate) === before, key(viewDate));
await swipe(sb.left + 100, sb.left + 130);
ok('short swipe does nothing', key(viewDate) === before);
{
  const tr = $('daysTrack'), peeks = () => [...tr.querySelectorAll('.days.peek')];
  const o = { bubbles: true, pointerId: 7, isPrimary: true, button: 0, clientY: y };
  strip.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: sb.left + 40 }));
  strip.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: sb.left + 60 }));
  strip.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: sb.left + 130 }));
  const pv = peeks()[0], wkPrev = addDays(parseKey(before), -7 - weekday(parseKey(before)));
  ok('drag shows both neighbour weeks beside the strip', peeks().length === 2 && pv.querySelector('.dn').textContent == wkPrev.getDate() && pv.getBoundingClientRect().right <= strip.getBoundingClientRect().left + 1, peeks().length);
  ok('strip follows the finger', tr.style.transform === 'translateX(90px)', tr.style.transform);
  ok('peek is not interactive', pv.inert && !pv.id && pv.querySelector('.sel') === pv.lastElementChild);
  strip.dispatchEvent(new PointerEvent('pointercancel', { ...o, clientX: sb.left + 130 }));
  await wait(400);
  ok('cancelled drag returns', key(viewDate) === before && !peeks().length && !tr.style.transform);
  $('prev').click();
  ok('arrow slides before switching', key(viewDate) === before && peeks().length === 1);
  await wait(450);
  ok('arrow lands on last day of previous week', key(viewDate) === key(addDays(parseKey(before), -1 - weekday(parseKey(before)))) && !peeks().length && !tr.style.transform, key(viewDate));
  $('prev').click(); await wait(450);
  const sun2 = addDays(parseKey(before), -8 - weekday(parseKey(before)));
  ok('each step back goes to the previous Sunday', key(viewDate) === key(sun2) && weekday(viewDate) === 6, key(viewDate));
  $('next').click(); await wait(450);
  ok('step forward from an older week lands on its next Monday', key(viewDate) === key(addDays(sun2, 1)) && weekday(viewDate) === 0, key(viewDate));
  $('todayBtn').click(); await wait(450);
  $('next').click(); $('prev').click();
  ok('second click finishes the first slide', key(viewDate) === nextMon && peeks().length === 1, key(viewDate));
  await wait(450);
  ok('back from next week lands on today', key(viewDate) === before, key(viewDate));
  $('todayBtn').click(); await wait(450);
  ok('today button slides back', key(viewDate) === before && !peeks().length);
}
state = normalize({ categories: [{ id: 'a', name: 'Спорт' }, { id: 'b', name: 'Дом' }], habits: [
  { id: 'h1', name: 'Первая', cat: 'a', created: ago(5) }, { id: 'h2', name: 'Вторая', cat: 'a', created: ago(5) },
  { id: 'h3', name: 'Третья', cat: 'a', created: ago(5) }, { id: 'h4', name: 'Дома', cat: 'b', created: ago(5) },
], log: {} });
setGroupMode('custom'); viewDate = new Date();
cards.forEach(e => e.remove()); cards.clear(); render(); await wait(300);
const hc = id => document.querySelector(`.habit[data-id="${id}"]`);
const order = () => state.habits.map(x => x.id).join();
const press = async (el, dy, hold = LONG_PRESS + 80, at = '.info') => {
  const t = el.querySelector(at) || el, r = t.getBoundingClientRect(), x = r.left + 20, y0 = r.top + r.height / 2;
  const o = { bubbles: true, pointerId: 9, isPrimary: true, button: 0, clientX: x };
  t.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientY: y0 }));
  await wait(hold);
  const lifted = el.classList.contains('dragging');
  for (let i = 1; i <= 8; i++) { el.dispatchEvent(new PointerEvent('pointermove', { ...o, clientY: y0 + dy * i / 8 })); await wait(16); }
  el.dispatchEvent(new PointerEvent('pointerup', { ...o, clientY: y0 + dy }));
  el.click();
  await wait(300);
  return lifted;
};
const step1 = hc('h2').offsetTop - hc('h1').offsetTop;
ok('long press lifts card', await press(hc('h1'), step1));
ok('long press drag reorders within category', order() === 'h2,h1,h3,h4' && liveCards(hc('h1').parentElement).map(c => c.dataset.id).join() === 'h2,h1,h3', order());
ok('release after drag does not open history', !$('histOv')._shown);
ok('order saved', JSON.parse(localStorage.getItem(STORE)).habits.map(x => x.id).join() === 'h2,h1,h3,h4');
await press(hc('h3'), step1 * 3);
ok('drag cannot leave its category', order() === 'h2,h1,h3,h4' && hc('h3').parentElement !== hc('h4').parentElement, order());
await press(hc('h2'), step1 * 1.6, 120);
ok('short press does not drag', order() === 'h2,h1,h3,h4' && !hc('h2').classList.contains('dragging'));
closeOverlay($('histOv')); hist = null; await wait(400);
await press(hc('h2'), step1 * 1.6, LONG_PRESS + 80, '.check');
ok('long press on check does not drag', order() === 'h2,h1,h3,h4');
ok('single card in section cannot be lifted', !(await press(hc('h4'), 0)));
closeOverlay($('histOv')); hist = null; await wait(400);
setGroupMode('time'); render();

ok('strip allows vertical scroll only', getComputedStyle(strip).touchAction === 'pan-y');

{
  const keep = { enabled: cloud.enabled, session: cloud.session, sub: push.sub };
  const perm = Object.getOwnPropertyDescriptor(Notification, 'permission');
  let p = 'default';
  Object.defineProperty(Notification, 'permission', { get: () => p, configurable: true });
  const vis = id => !$(id).hidden;
  const seen = {};
  for (const [s, pp] of [['off'], ['login'], ['ready'], ['on', 'granted'], ['denied', 'denied']]) {
    p = pp || 'default';
    cloud.enabled = s !== 'off'; cloud.session = s === 'login' ? null : { user: { id: 'x' } }; push.sub = s === 'on' ? {} : null;
    renderPush();
    seen[s] = [pushState(), vis('pushGroup'), $('pushTitle').textContent !== '', vis('pushOn'), vis('pushTest'), vis('pushOff'), vis('notifyBox')].join();
  }
  ok('reminder block per state', seen.off.startsWith('off,false') && seen.login === 'login,true,true,true,false,false,true' && seen.ready === 'ready,true,true,true,false,false,true'
    && seen.on === 'on,true,true,false,true,true,true' && seen.denied === 'denied,true,true,false,false,false,false', seen);
  ok('denied status names the block', $('pushText').textContent.includes('заблокированы'));
  p = 'granted'; cloud.enabled = true; cloud.session = { user: { id: 'x' } }; push.sub = {}; push.lastOk = '2026-12-14T12:30:00+10:00';
  renderPush();
  ok('on status shows timezone and last send', $('pushText').textContent.includes('Часовой пояс') && $('pushText').textContent.includes('Последняя отправка'), $('pushText').textContent);
  push.lastOk = null;
  // tileNotify always opens the notify page (even when reminders are on)
  cloud.enabled = true; cloud.session = { user: { id: 'x' } }; push.sub = {}; p = 'granted';
  renderPush();
  renderSettings(); openSetPage(''); openOverlay($('setOv')); await wait(200);
  const wasOn = pushState() === 'on';
  $('tileNotify').click(); await wait(200);
  ok('tileNotify opens notify page when on', wasOn && $('setTitle').textContent === 'Уведомления' && !$('setOv').querySelector('[data-sp=notify]').classList.contains('sp-off') && vis('pushTest'), [$('setTitle').textContent, pushState()]);
  ok('tileNotify does not turn reminders off', pushState() === 'on' && !!push.sub, pushState());
  closeOverlay($('setOv'));
  Object.assign(cloud, { enabled: keep.enabled, session: keep.session }); push.sub = keep.sub;
  if (perm) Object.defineProperty(Notification, 'permission', perm); else delete Notification.permission;
  renderPush();
}
localStorage.removeItem(NOTIFY_STORE);
renderNotify();
const radios = () => [...$('notifyList').querySelectorAll('[role=radio]')];
ok('notify privacy offers two modes, names shown by default', radios().length === 2 && radios()[0].getAttribute('aria-checked') === 'true' && radios()[0].textContent.includes('Показывать название') && radios()[1].textContent.includes('Скрывать содержимое'));
radios()[1].click(); await wait(300);
const cached = await (await (await caches.open('prefs')).match(new URL('__prefs/notify-test', document.baseURI).href))?.text();
ok('hide mode saved for device and service worker', localStorage.getItem(NOTIFY_STORE) === 'hide' && radios()[1].getAttribute('aria-checked') === 'true' && cached === 'hide', cached);
ok('test run does not touch real setting key', NOTIFY_STORE.includes('-test'));
radios()[0].click(); await wait(200);
ok('switch back to showing names', notifyMode() === 'show');
localStorage.removeItem(NOTIFY_STORE);

const swSrc = await (await fetch('sw.js?x=' + Date.now())).text();
const notifyView = new parent.Function(swSrc.match(/function notifyView[\s\S]*?\n\}/)[0] + '\nreturn notifyView;')();
const one = { title: 'Бег', body: 'Пора выполнить привычку — осталось 3 из 5 км', ids: ['r'] };
const many = { title: 'Ждут привычки: 2', body: 'Бег, Вода', ids: ['r', 'w'] };
const s1 = notifyView(one, 'show'), h1 = notifyView(one, 'hide'), h2 = notifyView(many, 'hide');
ok('shown notification keeps name and done button', s1.title === 'Бег' && s1.body.includes('3 из 5 км') && s1.done);
ok('hidden notification has no names or numbers', h1.title === 'Трекер привычек' && h1.body === 'Пора отметить привычку' && !h1.done && h1.ids[0] === 'r', h1);
ok('hidden group notification only counts', h2.body === 'Пора отметить привычки: 2' && !/Бег|Вода/.test(h2.title + h2.body) && !h2.done, h2);
ok('missing mode falls back to showing', notifyView(one, undefined).title === 'Бег');
ok('service worker keeps setting across versions', /k !== PREFS/.test(swSrc) && swSrc.includes("__prefs/notify'"));

{
  if (shownOverlays().length) { shownOverlays().forEach(closeOverlay); await wait(400); }
  state = normalize({ habits: [
    { id: 'mq', name: 'ПДД', icon: 'car', target: 100, step: 10, unit: 'вопросов', created: ago(10) },
    { id: 'mb', name: 'Чтение', icon: 'book', created: ago(10) },
  ], log: { [ago(2)]: { mq: 140 } } });
  render(); await wait(200);
  const mk = () => $('dMark').innerText.replace(/[ \t\n]+/g, ' ').trim(), btn = m => $('dMark').querySelector(`[data-m=${m}]`);
  openDay('mq', dAgo(2)); await wait(350);
  const counter = () => $('dMark').querySelector('.d-val').innerText.replace(/\s+/g, ' ').trim();
  ok('day sheet shows counter', counter() === '140 из 100 вопросов' && btn('plus') && btn('minus') && btn('reset') && !btn('full'), mk());
  const bw = [...$('dMark').querySelectorAll('.plan-bar i')].map(i => parseFloat(i.style.width).toFixed(1)).join('|');
  ok('day sheet bar splits norm and over', bw === '71.4|28.6', bw);
  btn('minus').click(); await wait(60);
  ok('minus uses habit step on past day', state.log[ago(2)]?.mq === 130 && /^130 из 100/.test(counter()), state.log[ago(2)]);
  const tt = document.querySelector('.toast')?.innerText.replace(/[ \t\n]+/g, ' ') || '';
  ok('past day change shows exact count with undo', /ПДД \(.+\): 130 из 100/.test(tt) && /Отменить/.test(tt) && !/Нажмите ещё раз/.test(tt), tt);
  [...document.querySelectorAll('.toast button')].find(b => /Отменить/.test(b.textContent))?.click(); await wait(80);
  ok('undo restores count and sheet', state.log[ago(2)]?.mq === 140 && /^140 из 100/.test(counter()), [state.log[ago(2)], mk()]);
  btn('inc').click();
  ok('past correction adds one without a fabricated timestamp', state.log[ago(2)].mq === 141 && !state.logAt[ago(2)]?.mq);
  btn('reset').click(); await wait(60);
  ok('reset clears day and offers full and skip', !state.log[ago(2)]?.mq && /^0 из 100/.test(counter()) && btn('full') && btn('skip'), mk());
  btn('full').click(); await wait(60);
  ok('full sets target', state.log[ago(2)]?.mq === 100 && /Полностью/.test($('dFacts').textContent));
  closeOverlay($('dayOv')); await wait(400);

  openHistory('mq'); await wait(450);
  $('hChart').querySelector(`[data-day="${todayKey()}"]`).click(); await wait(400);
  btn('plus').click(); btn('plus').click(); await wait(800);
  const l1 = document.querySelector('#hSheet .plan-l1')?.textContent.replace(/[ \t\n]+/g, ' ') || '';
  const pw = planStats(findHabit('mq'), state, period().start, period().end, todayKey());
  ok('change in day sheet updates habit sheet', l1.includes(`Сделано ${fmtNum(pw.fact)} из ${fmtNum(pw.plan)}`) && pw.fact >= 20 && $('hChart').querySelector('.hb-lb.now')?.closest('.hb-c').querySelector('em')?.textContent === '20', [l1, pw.fact, pw.plan]);
  ok('change in day sheet updates main card', [...document.querySelectorAll('.habit .meta')].some(m => /20 \/ 100/.test(m.textContent)));
  closeOverlay($('dayOv')); await wait(350); closeOverlay($('histOv')); setHist(null); await wait(400);

  openDay('mb', new Date()); await wait(350);
  const sw = $('dMark').querySelector('.switch');
  ok('yes/no habit gets a switch and skip', sw?.getAttribute('aria-checked') === 'false' && !!btn('skip'));
  sw.click(); await wait(60);
  ok('switch marks the day', state.log[todayKey()]?.mb === 1 && $('dMark').querySelector('.switch').getAttribute('aria-checked') === 'true' && !btn('skip'));
  $('dMark').querySelector('.switch').click(); await wait(60);
  btn('skip').click(); await wait(60);
  ok('skip disables switch', state.skip[todayKey()]?.mb === 1 && $('dMark').querySelector('.switch').disabled && /Отменить пропуск/.test(mk()));
  btn('skip').click(); await wait(60);
  ok('skip can be undone', !state.skip[todayKey()]?.mb && !$('dMark').querySelector('.switch').disabled);
  closeOverlay($('dayOv')); await wait(400);
  openDay('mb', addDays(new Date(), 2));
  ok('future days still not openable', !$('dayOv')._shown);
}

{
  openHistory('mq'); await wait(450);
  const cell = $('hChart').querySelector('[data-day]');
  cell.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch' }));
  ok('touch move does not pop day tip', !$('hChart').querySelector('.tip.show') && !cell.classList.contains('on'));
  cell.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
  ok('swipe zone allows only vertical browser pan', getComputedStyle($('hPer')).touchAction === 'pan-y');
  closeOverlay($('histOv')); setHist(null); await wait(400);
}

{
  const now = Date.now(), week = 7 * 864e5;
  ok('first launch has no export nag', exportNagDue(now, 0, 0, true) === false);
  ok('export nag stays quiet for a week', exportNagDue(now, now - 6 * 864e5, 0, true) === false);
  ok('export nag appears after a week', exportNagDue(now, now - 8 * 864e5, 0, true) === true);
  ok('export nag does not repeat inside a week', exportNagDue(now, now - 8 * 864e5, now - 864e5, true) === false);
  ok('export nag needs habits', exportNagDue(now, now - week - 1, 0, false) === false);
  localStorage.removeItem(EXPORT_AT);
  markExport(now);
  ok('a saved copy writes the export stamp', localStorage.getItem(EXPORT_AT) === String(now));
  localStorage.removeItem(EXPORT_AT);
}
{
  const k = todayKey();
  state = normalize({ habits: [{ id: 'q5', name: 'Повторения', target: 100, step: 5, created: ago(5) }],
    log: { [k]: { q5: 65 } }, logAt: { [k]: { q5: ['08:00'] } } });
  viewDate = new Date(); render(); await wait(200);
  const card = cards.get('q5'), val = () => state.log[k]?.q5 || 0;
  const press = m => $('dMark').querySelector('[data-m=' + m + ']').click();
  card.querySelector('.m-count').click(); await wait(350);
  ok('card counter opens the day instead of history', $('dayOv')._shown && !$('histOv')._shown);
  press('inc'); press('inc'); press('inc');
  ok('65 plus three singles records 68 without extra sets', val() === 68 && state.logAt[k].q5.length === 1 && card.querySelector('.m-count').textContent.includes('68 / 100'));
  press('dec'); press('plus');
  ok('single subtraction and usual portion still work', val() === 72 && state.logAt[k].q5.length === 2);
  press('edit');
  const form = $('dMark').querySelector('form'), input = form.querySelector('input');
  for (const v of ['', '-1', '3.5', '1e2', '2001']) {
    input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); form.requestSubmit();
    ok('reject invalid total ' + v, !input.validity.valid && val() === 72);
  }
  press('cancel');
  ok('cancel keeps original', val() === 72);
  const enter = v => { press('edit'); const f = $('dMark').querySelector('form'); f.querySelector('input').value = v; f.requestSubmit(); };
  enter('68');
  ok('exact total survives normalization', val() === 68 && normalize(JSON.parse(JSON.stringify(state))).log[k].q5 === 68);
  enter('107');
  ok('manual excess does not create imaginary sets', val() === 107 && state.logAt[k].q5.length === 1);
  enter('0');
  ok('zero clears progress', !val() && !state.logAt[k]?.q5 && $('dMark').querySelector('[data-m=dec]').disabled);
  enter('68'); closeOverlay($('dayOv')); await wait(400);
  card.querySelector('.check').click();
  ok('card still adds five after correction', val() === 73 && findHabit('q5').step === 5);
  card.querySelector('.step-minus').click();
  ok('removing a portion preserves the exact remainder', val() === 68);
}
ok('no page errors', __errs.length === 0, __errs);
return R.join('\n');
