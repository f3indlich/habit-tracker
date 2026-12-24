window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey();
const until = async (f, ms = 1500) => { for (let i = 0; i < ms / 25; i++) { if (f()) return true; await wait(25); } return !!f(); };
const press = (el, k, x = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...x }));

const CONTROL = 'button, a[href], input, select, textarea, [role=button], [role=checkbox], [role=switch], [role=radio]';
const HOLDER = 'button, a[href], [role=button], [role=checkbox], [role=switch], [role=radio]';
const labelOf = e => (e.getAttribute('aria-label') || e.title || e.textContent || e.placeholder || e.labels?.[0]?.textContent || document.getElementById(e.getAttribute('aria-labelledby'))?.textContent || '').trim();
/** Problems among the controls that are visible now. */
const problems = () => {
  const out = new Set();
  for (const e of document.querySelectorAll(CONTROL)) {
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    const id = e.id || e.className, p = e.parentElement.closest(HOLDER), name = labelOf(e);
    if (p) out.add(`nested: ${p.id || p.className} > ${id}`);
    if (!name) out.add('no name: ' + id);
    if (/#[0-9a-f]{3,8}\b/i.test(name)) out.add('code in name: ' + (e.parentElement.id || id));
  }
  return [...out];
};
const clean = name => { const p = problems(); ok(`${name}: controls are separate and named`, !p.length, p); };
const shut = async () => { for (let i = 0; i < 4 && shownOverlays().length; i++) { closeOverlay(shownOverlays().pop()); await wait(350); } };

try {
  const Tk = (id, x = {}) => ({ id, text: id, done: false, createdAt: 5, updatedAt: 1, date: T, ...x });
  setState(normalize({
    habits: [{ id: 'a', name: 'Вода', target: 8, created: ago(20) }, { id: 'b', name: 'Бег', created: ago(40) }, { id: 'old', name: 'Йога', created: ago(60) }, { id: 'z', name: 'Архив', created: ago(30), archived: ago(2) }],
    log: { [ago(1)]: { a: 3 }, [ago(50)]: { old: 1 } },
    goals: [{ id: 'g', title: 'Цель', start: ago(9), due: ago(-9), steps: [{ id: 's', text: 'Шаг' }], createdAt: 1, updatedAt: 1, status: 'active' }],
    taskLists: [{ id: 'l1', name: 'Дом', color: '#2563eb' }, { id: 'l2', name: 'Работа', color: '#22c55e' }],
    tasks: [Tk('t1'), Tk('t2'), Tk('t3'), Tk('tm', { time: '23:59' })],
  }));
  save(); render(); await wait(300);
  const card = id => document.querySelector(`.habit[data-id="${id}"]`), nameOf = id => card(id).querySelector('.name');

  // Separate, named controls.
  setArchiveOpen(true); await wait(300);
  clean('main screen');
  ok('habit name is a button', nameOf('a').getAttribute('role') === 'button' && nameOf('a').tabIndex === 0 && !card('a').querySelector('.info').hasAttribute('role'));
  press(nameOf('a'), 'Enter');
  ok('Enter on the name opens the history', await until(() => $('histOv')._shown) && hist?.id === 'a');
  clean('history'); await shut();
  card('b').querySelector('.meta').click();
  ok('a tap beside the name still opens it', await until(() => $('histOv')._shown) && hist?.id === 'b'); await shut();
  card('a').querySelectorAll('.dot')[5].click();
  ok('a day dot opens its day', await until(() => $('dayOv')._shown)); await shut();
  press(document.querySelector('.arch-item .name'), ' ');
  ok('an archived habit opens from the keyboard', await until(() => $('histOv')._shown) && hist?.id === 'z'); await shut();
  const warn = card('old').querySelector('.m-warn');
  ok('the "long ago" badge is a button', warn.classList.contains('stale') && warn.getAttribute('role') === 'button' && warn.tabIndex === 0, warn.outerHTML);
  press(warn, 'Enter');
  ok('its hint opens from the keyboard', !!menuEl && !$('histOv')._shown); closeMenu();
  ok('an ordinary badge is not a button', !card('b').querySelector('.m-warn:not(.stale)')?.hasAttribute('role'));

  // Colour names.
  openForm('a'); await wait(500);
  clean('habit form');
  ok('habit colours have names', labelOf($('colors').children[0]) === 'Цвет: синий' && new Set([...$('colors').children].map(labelOf)).size === COLORS.length, [...$('colors').children].map(labelOf));
  await shut();
  openGoalForm(findGoal('g')); await wait(500);
  clean('goal form');
  ok('goal colours have names', labelOf($('gfColors').children[3]) === 'Цвет: зелёный', labelOf($('gfColors').children[3]));
  await shut();

  // Order from the keyboard.
  const said = () => $('live')?.textContent || '';
  openTasks(); await wait(500);
  clean('tasks');
  const main = id => $('tItems').querySelector(`.t-row[data-id="${id}"] .t-main`), order = () => [...$('tItems').querySelectorAll('.t-row')].map(r => r.dataset.id).filter(x => x !== 'tm').join();
  const alt = { altKey: true }, first = order();
  ok('tasks tell about the shortcut', main('t1').getAttribute('aria-keyshortcuts') === 'Alt+ArrowUp Alt+ArrowDown' && !main('tm').hasAttribute('aria-keyshortcuts'));
  main('t1').focus(); press(main('t1'), 'ArrowDown');
  ok('a plain arrow changes nothing', order() === first, order());
  press(main('t1'), 'ArrowDown', alt);
  ok('Alt+Down moves a task even among equal ones', order() === 't2,t1,t3', order());
  ok('the moved task keeps the focus', document.activeElement === main('t1'));
  ok('the new place is announced', /место 2 из 3/i.test(said()), said());
  press(main('t1'), 'ArrowDown', alt);
  ok('and moves to the end', order() === 't2,t3,t1', order());
  press(main('t1'), 'ArrowDown', alt);
  ok('the end stops it', order() === 't2,t3,t1', order());
  press(main('t1'), 'ArrowUp', alt);
  ok('Alt+Up moves back', order() === 't2,t1,t3', order());
  const saved = JSON.parse(localStorage.getItem(STORE)).tasks;
  ok('the order is saved', saved.filter(t => t.id !== 'tm').sort((a, b) => a.ord - b.ord).map(t => t.id).join() === 't2,t1,t3', saved);
  press(main('tm'), 'ArrowUp', alt);
  ok('a timed task stays in place', findTask('tm').ord === undefined);
  await shut();
  openListsSheet(); await wait(400);
  press($('tlItems').querySelector('.tl-row[data-id=l1] .tl-drag'), 'ArrowDown');
  ok('list order is announced', state.taskLists[0].id === 'l2' && /место 2 из 2/i.test(said()), said());
  await shut();
  setReorder(true);
  const list = card('a').parentElement, n = liveCards(list).length, at0 = liveCards(list).indexOf(card('a'));
  press(card('a').querySelector('.drag-handle'), at0 ? 'ArrowUp' : 'ArrowDown');
  ok('habit order is announced', new RegExp(`место ${at0 ? at0 : 2} из ${n}`, 'i').test(said()), said());
  ok('habit handles are told apart', labelOf(card('a').querySelector('.drag-handle')).includes('Вода') && labelOf(card('b').querySelector('.drag-handle')).includes('Бег'));
  setReorder(false);
  ok('messages are read aloud', $('toastText').getAttribute('role') === 'status');
  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
