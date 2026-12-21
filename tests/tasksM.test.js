window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const moreItem = label => { closeMenu(); $('tMoreBtn').click(); return [...([...document.querySelectorAll('.menu')].at(-1)?.querySelectorAll('button') || [])].find(x => x.querySelector('.lbl')?.textContent === label); };
const menuState = label => { const b = moreItem(label), r = [b?.querySelector('.menu-n')?.textContent, b?.disabled]; closeMenu(); return r; };
const secTab = () => $('tLists').querySelector('[data-sec]');
tv.lateOpen = true;
const frame = () => new Promise(r => setTimeout(r, 16));
const until = async (f, ms = 3000) => { const t0 = performance.now(); while (!f()) { if (performance.now() - t0 > ms) return false; await frame(); } return true; };
const T = todayKey(), shift = n => key(addDays(parseKey(T), n));
const A = (id, extra = {}) => ({ id, text: 'Дело ' + id, done: false, createdAt: 1, updatedAt: 1, ...extra });
const show = s => { state = normalize(s); viewDate = new Date(); render(); };
const visible = el => !!el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
const openPage = async () => { openTasks(); await until(() => $('tasksOv')._shown); };
const closePage = async () => { exitSelect(false); closeOverlay($('tasksOv')); await until(() => $('tasksOv').hidden); };
const rowOf = id => $('tItems').querySelector(`.t-row[data-id="${id}"]`);
const lbls = () => [...$('tdQuick').querySelectorAll('.tf-lbl')].map(x => x.textContent).join();
const toastText = () => $('toastText').textContent;
const undo = async () => { $('toastUndo').click(); await frame(); };

{
  ok('weekend from a weekday is the coming Saturday', nextWeekend('2026-11-09') === '2026-11-14' && nextWeekend('2026-11-13') === '2026-11-14');
  ok('weekend on Saturday and Sunday is the next one', nextWeekend('2026-11-14') === '2026-11-21' && nextWeekend('2026-11-15') === '2026-11-21');
  ok('move labels read', moveLabel(T, T) === 'на сегодня' && moveLabel(shift(1), T) === 'на завтра' && moveLabel('2026-11-14', '2026-11-08') === 'на сб, 14 нояб.' && moveLabel('someday') === 'Когда-нибудь' && moveLabel('') === 'Без даты');
  const n = normTasks([A('a', { someday: true }), A('b', { someday: true, date: T }), A('c', { someday: true, due: T }), A('d', { someday: 'yes' })], T);
  ok('someday is kept only without date and due', n[0].someday === true && !('someday' in n[1]) && !('someday' in n[2]) && !('someday' in n[3]));
  const g = taskGroups(normTasks([A('s', { someday: true }), A('n'), A('t', { date: T })], T), T);
  ok('someday has its own group', g.someday.map(t => t.id).join() === 's' && g.nodate.map(t => t.id).join() === 'n');
  ok('someday is not in the no-date slice nor in today counts', !taskGroups(normTasks([A('s', { someday: true })], T), T).nodate.length && pendingToday(normTasks([A('s', { someday: true })], T), T) === 0);
  const p = parseQuick('когда-нибудь выучить испанский');
  ok('quick input understands someday', p.someday === true && p.text === 'выучить испанский' && !p.date, p);
  ok('someday word is ignored with a date', !parseQuick('завтра когда-нибудь позвонить').someday);
  ok('quick label names someday', quickLabel({ someday: true }) === 'Когда-нибудь');
}

{
  show({ habits: [], log: {}, tasks: [A('a', { date: shift(-1), time: '09:00', reminds: [0] }), A('r', { date: T, rep: { m: 'cal', n: 1, u: 'd' } }), A('d', { date: T, due: shift(2) })] });
  await openPage();
  rowOf('a').querySelector('[data-act=move]').click();
  await until(() => $('tDateOv')._shown);
  ok('move sheet has its title and options', $('tdTitle').textContent === 'Перенести' && lbls() === 'Сегодня,Завтра,Выходные,Следующая неделя,Когда-нибудь,Без даты', lbls());
  ok('options show the date on the right', $('tdQuick').querySelector(`[data-v="${shift(1)}"] em`).textContent === pickDayText(shift(1), T) && !$('tdQuick').querySelector('[data-v=someday] em'));
  ok('next week is never tomorrow', $('tdQuick').querySelectorAll(`[data-v="${shift(1)}"]`).length === 1);
  ok('current date is marked', $('tdQuick').querySelector(`[aria-pressed=true]`) === null && $('tdCal').querySelector('.t-d.pick')?.dataset.k === shift(-1));
  ok('rows are tall enough', [...$('tdQuick').querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44));
  ok('there is a calendar in the sheet', $('tdCal').querySelectorAll('.t-d').length === 42);
  $('tdQuick').querySelector(`[data-v="${shift(1)}"]`).click();
  await until(() => $('tDateOv').hidden);
  ok('task moves and keeps time and reminders', findTask('a').date === shift(1) && findTask('a').time === '09:00' && JSON.stringify(findTask('a').reminds) === '[0]');
  ok('toast tells where', toastText().startsWith('Перенесено на завтра'), toastText());
  await undo();
  ok('undo brings the date back', findTask('a').date === shift(-1));
  rowOf('a').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  $('tdCal').querySelector(`[data-k="${shift(5)}"]`).click(); await until(() => $('tDateOv').hidden);
  ok('calendar day moves at once', findTask('a').date === shift(5));
  rowOf('a').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  $('tdQuick').querySelector('[data-v=someday]').click(); await until(() => $('tDateOv').hidden);
  const a = findTask('a');
  ok('someday drops date, time and reminders', a.someday === true && !a.date && !a.time && !a.reminds, a);
  ok('someday toast', toastText().startsWith('Отложено: когда-нибудь'));
  rowOf('r').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  ok('repeating task cannot lose its date here', lbls() === 'Сегодня,Завтра,Выходные,Следующая неделя');
  closeOverlay($('tDateOv')); await until(() => $('tDateOv').hidden);
  rowOf('d').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  $('tdCal').querySelector(`[data-k="${shift(4)}"]`).click(); await until(() => $('tDateOv').hidden);
  ok('moving past the due warns and keeps the due', findTask('d').date === shift(4) && findTask('d').due === shift(2) && toastText().includes('позже срока'), toastText());
  rowOf('d').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  $('tdQuick').querySelector('[data-v=""]').click(); await until(() => $('tDateOv').hidden);
  ok('no date keeps the due', !findTask('d').date && findTask('d').due === shift(2) && !findTask('d').someday);
  await closePage();
}

{
  show({ habits: [], log: {}, tasks: [A('s', { someday: true }), A('n')] });
  await openPage();
  ok('someday is in the more menu with a count', menuState('Когда-нибудь')[0] === '1' && !rowOf('s') && !!rowOf('n'));
  moreItem('Когда-нибудь').click();
  ok('it shows only someday tasks', !!rowOf('s') && !rowOf('n') && !$('tItems').querySelector('.sec-h'));
  ok('home block does not show someday', !$('dayTasks').querySelector('.t-row[data-id=s]'));
  rowOf('s').querySelector('.t-main').click(); await until(() => $('tFormOv')._shown);
  ok('card shows Someday', $('tfDateVal').textContent === 'Когда-нибудь');
  $('tfDate').click(); await until(() => $('tDateOv')._shown);
  ok('Someday is checked in the sheet', $('tdQuick').querySelector('[data-v=someday]').getAttribute('aria-pressed') === 'true');
  $('tdQuick').querySelector(`[data-v="${T}"]`).click(); await until(() => $('tDateOv').hidden);
  $('tForm').requestSubmit(); await until(() => $('tFormOv').hidden);
  ok('a date clears Someday', findTask('s').date === T && !findTask('s').someday);
  secTab().click();
  rowOf('n').querySelector('.t-main').click(); await until(() => $('tFormOv')._shown);
  $('tfDate').click(); await until(() => $('tDateOv')._shown);
  $('tdQuick').querySelector('[data-v=someday]').click(); await until(() => $('tDateOv').hidden);
  $('tForm').requestSubmit(); await until(() => $('tFormOv').hidden);
  ok('card saves Someday', findTask('n').someday === true && !findTask('n').date);
  openTaskForm(null, T); await until(() => $('tFormOv')._shown);
  $('tfText').value = 'когда-нибудь съездить на Байкал'; $('tfText').dispatchEvent(new Event('input', { bubbles: true }));
  $('tfParseOk').click(); $('tForm').requestSubmit(); await until(() => $('tFormOv').hidden);
  const q = tasksOf().find(t => t.text === 'съездить на Байкал');
  ok('card phrase creates a someday task', !!q && q.someday === true && !q.date, q);
  await closePage();
}

{
  show({ habits: [], log: {}, tasks: [A('x', { date: T }), A('y', { date: T })] });
  await openPage();
  doneDelay.ms = 250;
  rowOf('x').querySelector('.t-box').click();
  ok('tick waits a moment before finishing', !findTask('x').done && rowOf('x').classList.contains('t-pend') && rowOf('x').querySelector('.t-box').getAttribute('aria-checked') === 'true');
  await until(() => findTask('x').done, 1500);
  ok('then the task is done', findTask('x').done);
  rowOf('y').querySelector('.t-box').click();
  rowOf('y').querySelector('.t-box').click();
  await new Promise(r => setTimeout(r, 400));
  ok('second tap cancels', !findTask('y').done && !rowOf('y').classList.contains('t-pend'));
  doneDelay.ms = 0;
  await closePage();
}

{
  const L = [{ id: 'l1', name: 'Дом', color: COLORS[0], updatedAt: 1 }];
  show({ habits: [], log: {}, taskLists: L, tasks: [A('a', { date: T }), A('b', { date: T }), A('c', { date: shift(2) }), A('r', { date: T, rep: { m: 'cal', n: 1, u: 'd' } }), A('f', { date: T, done: true, doneAt: T })] });
  await openPage();
  ok('select is in the more menu', menuState('Выбрать задачи')[1] === false && visible($('tMoreBtn')) && $('tMoreBtn').getBoundingClientRect().height >= 40);
  const spots = () => [$('tTitle'), $('tLists'), $('tWeekRow'), rowOf('a')].map(el => Math.round(el.getBoundingClientRect().top)).join();
  const before = spots(), titleH = $('tTitle').getBoundingClientRect().height;
  moreItem('Выбрать задачи').click();
  await frame();
  ok('entering selection moves nothing', spots() === before && Math.abs($('tTitle').getBoundingClientRect().height - titleH) < 1, [before, spots()]);
  ok('selection mode starts empty', document.body.classList.contains('t-selecting') && $('tTitle').textContent === 'Выбор' && visible($('tSelBar')) && visible($('tSelAll')) && visible($('tSelDone')));
  await until(() => getComputedStyle(document.querySelector('.tabbar')).opacity === '0');
  ok('tab bar hides and the list chips stay in place but inert', getComputedStyle(document.querySelector('.tabbar')).opacity === '0' && visible($('tLists')) && getComputedStyle($('tLists')).pointerEvents === 'none' && !visible($('tasksOv').querySelector('.page-head [data-close]')));
  ok('actions wait for a choice', [...$('tSelBar').querySelectorAll('button')].filter(b => !b.hidden).every(b => b.disabled));
  ok('rows show selection circles', !!rowOf('a').querySelector('.t-selbox[role=checkbox]') && rowOf('a').querySelector('.t-selbox').getAttribute('aria-label') === 'Выбрать: Дело a');
  rowOf('a').querySelector('.t-main').click();
  rowOf('b').querySelector('.t-box').click();
  ok('tapping rows selects them', $('tTitle').textContent === 'Выбрано: 2' && rowOf('a').classList.contains('on') && rowOf('b').querySelector('.t-selbox').getAttribute('aria-checked') === 'true' && !findTask('b').done);
  ok('selected row is tinted', getComputedStyle(rowOf('a').querySelector('.t-fg')).backgroundColor !== getComputedStyle(rowOf('c').querySelector('.t-fg')).backgroundColor);
  rowOf('a').querySelector('.t-main').click();
  ok('tap again unselects', $('tTitle').textContent === 'Выбрано: 1');
  ok('toolbar buttons are big and labelled', [...$('tSelBar').querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44 && b.textContent.trim()));
  $('tSelAll').click();
  ok('All selects every open task', tv.sel.size === 4 && !tv.sel.has('f') && $('tSelAll').textContent === 'Снять');
  $('tSelAll').click();
  ok('second tap clears', tv.sel.size === 0);
  $('tSelDone').click();
  await frame();
  ok('leaving selection moves nothing', spots() === before, [before, spots()]);
  moreItem('Выбрать задачи').click();
  ['a', 'b', 'r'].forEach(id => rowOf(id).querySelector('.t-main').click());
  $('tSelBar').querySelector('[data-s=done]').click();
  ok('done finishes and moves repeats on', findTask('a').done && findTask('b').done && !findTask('r').done && findTask('r').date === shift(1) && !tv.sel && !document.body.classList.contains('t-selecting'));
  ok('one toast for all', toastText().startsWith('Выполнено: 3 задачи'), toastText());
  await undo();
  ok('undo reverts them all', !findTask('a').done && !findTask('b').done && findTask('r').date === T);
  moreItem('Выбрать задачи').click(); ['a', 'c'].forEach(id => rowOf(id).querySelector('.t-main').click());
  $('tSelBar').querySelector('[data-s=list]').click(); await until(() => $('tPickOv')._shown);
  ok('list picker offers lists', [...$('tpList').querySelectorAll('.tf-lbl')].map(x => x.textContent).join() === 'Без списка,Дом');
  $('tpList').querySelector('[data-v=l1]').click(); await until(() => $('tPickOv').hidden);
  ok('tasks go to the list', findTask('a').list === 'l1' && findTask('c').list === 'l1' && !tv.sel);
  moreItem('Выбрать задачи').click(); ['a', 'c'].forEach(id => rowOf(id).querySelector('.t-main').click());
  $('tSelBar').querySelector('[data-s=move]').click(); await until(() => $('tDateOv')._shown);
  $('tdQuick').querySelector(`[data-v="${shift(1)}"]`).click(); await until(() => $('tDateOv').hidden);
  ok('move works for many', findTask('a').date === shift(1) && findTask('c').date === shift(1) && toastText().includes('2 задачи') && !tv.sel, toastText());
  moreItem('Выбрать задачи').click(); rowOf('a').querySelector('.t-main').click();
  $('tSelBar').querySelector('[data-s=arch]').click();
  ok('archive works', findTask('a').archivedAt === T);
  await undo();
  moreItem('Выбрать задачи').click(); ['a', 'b'].forEach(id => rowOf(id).querySelector('.t-main').click());
  const beforeCopy = state.tasks.length;
  $('tSelBar').querySelector('[data-s=copy]').click();
  ok('selection copies the chosen tasks', state.tasks.length === beforeCopy + 2 && state.tasks.filter(t => t.text === 'Дело a').length === 2 && state.tasks.filter(t => t.text === 'Дело b').length === 2 && !tv.sel);
  ok('copy toast names the count', toastText().startsWith('Скопировано: 2 задачи'), toastText());
  await undo();
  ok('undo removes the copies', state.tasks.length === beforeCopy && !!findTask('a') && !!findTask('b'));
  moreItem('Выбрать задачи').click(); ['a', 'b'].forEach(id => rowOf(id).querySelector('.t-main').click());
  $('tSelBar').querySelector('[data-s=del]').click(); await until(() => $('confirm')._shown);
  ok('delete asks first', $('cTitle').textContent === 'Удалить 2 задачи?');
  $('cYes').click(); await until(() => !findTask('a'));
  ok('delete removes them', !findTask('a') && !findTask('b'));
  await undo();
  ok('undo restores deleted tasks', !!findTask('a') && !!findTask('b'));
  moreItem('Выбрать задачи').click();
  await requestClose($('tasksOv')); await frame();
  ok('back leaves selection, not the page', !tv.sel && $('tasksOv')._shown);
  moreItem('Выбрать задачи').click(); rowOf('a').querySelector('.t-main').click();
  $('tSelDone').click();
  ok('Done leaves selection', !tv.sel && $('tTitle').textContent === 'Задачи' && !visible($('tSelBar')) && !rowOf('a').querySelector('.t-selbox'));
  $('tTabs').querySelector('[data-t=month]').click();
  ok('select is disabled in the month view', menuState('Выбрать задачи')[1] === true);
  $('tTabs').querySelector('[data-t=list]').click();
  await closePage();
}

{
  const x = '<img src=x onerror=alert(1)>';
  show({ habits: [], log: {}, tasks: [A('x', { text: x, date: T })] });
  await openPage();
  moreItem('Выбрать задачи').click();
  rowOf('x').querySelector('[data-act=move]').click(); await until(() => $('tDateOv')._shown);
  ok('selection labels and sheets escape the text', !document.querySelector('#tItems img, #tDateOv img'));
  closeOverlay($('tDateOv')); await until(() => $('tDateOv').hidden);
  await closePage();
  show({ habits: [], log: {} });
}

{
  const resync = () => { setState(normalize(JSON.parse(JSON.stringify(state)))); renderTasks(); };
  show({ habits: [], log: {}, tasks: [A('a', { date: shift(-1) }), A('b', { date: shift(-2) }), A('c', { date: T })] });
  await openPage();
  archiveTask(findTask('a'));
  resync();
  await undo();
  ok('undo of archive works after a sync replaced the task', !findTask('a').archivedAt);
  moveTasks([findTask('b')], shift(3));
  resync();
  await undo();
  ok('undo of a move works after a sync replaced the task', findTask('b').date === shift(-2));
  doneDelay.ms = 120;
  tapDone(findTask('c'));
  resync();
  await until(() => findTask('c').done, 1500);
  ok('delayed tick completes the task after a sync replaced it', findTask('c').done === true);
  doneDelay.ms = 0;
  await closePage();
}

{
  show({ habits: [], log: {}, tasks: [A('due', { due: shift(-3) }), A('both', { date: shift(-2), due: shift(-1) }), A('fut', { date: shift(2), due: shift(-1) }), A('ok', { date: shift(-1), due: shift(4) })] });
  await openPage();
  allToToday();
  ok('everything to today clears overdue deadlines too', ['due', 'both', 'fut', 'ok'].every(id => !isOverdue(findTask(id), T)));
  ok('task with only a deadline keeps no date', !('date' in findTask('due')) && findTask('due').due === T);
  ok('future date is not pulled back', findTask('fut').date === shift(2) && findTask('fut').due === T);
  ok('future deadline is kept', findTask('ok').date === T && findTask('ok').due === shift(4));
  await undo();
  ok('undo restores dates and deadlines', findTask('due').due === shift(-3) && !('date' in findTask('due')) && findTask('both').date === shift(-2) && findTask('both').due === shift(-1) && findTask('fut').date === shift(2) && findTask('ok').date === shift(-1));
  await closePage();
}

{
  show({ habits: [], log: {}, tasks: [A('l', { date: T, time: '23:30' })] });
  await openPage();
  openTaskForm(findTask('l'));
  await until(() => $('tFormOv')._shown);
  const ti = $('tfText'), h0 = ti.getBoundingClientRect().height;
  ti.value = 'Очень длинное название задачи, которое должно быть видно целиком и переноситься на новые строки в форме';
  ti.dispatchEvent(new Event('input'));
  await frame();
  ok('long title wraps instead of hiding', ti.tagName === 'TEXTAREA' && ti.getBoundingClientRect().height > h0 + 20 && ti.scrollHeight <= ti.clientHeight + 2, [h0, ti.getBoundingClientRect().height]);
  ti.value = 'Первая\nвторая';
  ti.dispatchEvent(new Event('input'));
  ok('title stays one paragraph', ti.value === 'Первая вторая');
  const save = [...$('tFormOv').querySelectorAll('.t-form-actions button')].find(b => b.textContent.trim() === 'Сохранить');
  ok('save button has room around its label', parseFloat(getComputedStyle(save).paddingLeft) >= 16 && save.scrollWidth <= save.clientWidth);
  ti.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await until(() => $('tFormOv').hidden);
  ok('enter in the title saves the task', $('tFormOv').hidden && findTask('l').text === 'Первая вторая');
  openTaskForm(findTask('l'));
  await until(() => $('tFormOv')._shown);
  $('tfRemAdd').click();
  await until(() => $('tRemOv')._shown);
  const chips = [...$('trmQuick').querySelectorAll('.t-chip')];
  ok('reminder presets fit one row', chips.length === 4 && new Set(chips.map(c => Math.round(c.getBoundingClientRect().top))).size === 1 && chips.every(c => c.scrollWidth <= c.clientWidth));
  closeOverlay($('tRemOv')); await until(() => $('tRemOv').hidden);
  closeOverlay($('tFormOv')); await until(() => $('tFormOv').hidden);
  await closePage();
}


{
  const homeRow = id => $('dayTasks').querySelector(`.t-row[data-id="${id}"]`);
  show({ habits: [], log: {}, tasks: [A('a', { date: T }), A('b', { date: T }), A('f', { date: T, done: true, doneAt: T }), A('p', { date: shift(-1), done: true, doneAt: shift(-1) }), A('n', { date: shift(1) }), A('m', { date: shift(1), done: true, doneAt: T })] });
  ok('home block hides tasks finished today', !homeRow('f') && !!homeRow('a') && !!homeRow('b'));
  ok('home block counts what is left', $('dayTasks').querySelector('.t-day-head .cnt').textContent === '2');
  doneDelay.ms = 120;
  homeRow('a').querySelector('.t-box').click();
  ok('ticked task waits before leaving', homeRow('a').classList.contains('t-pend'));
  await until(() => !homeRow('a'), 2000);
  ok('ticked task leaves the home block', !homeRow('a') && findTask('a').done === true);
  ok('toast offers to undo the tick', toastText() === 'Задача выполнена' && visible($('toastUndo')));
  await undo();
  ok('undo brings the task back', findTask('a').done === false && !!homeRow('a'));
  homeRow('b').querySelector('.t-box').click();
  homeRow('b').querySelector('.t-box').click();
  await new Promise(r => setTimeout(r, 300));
  ok('second tap keeps the task', findTask('b').done === false && !!homeRow('b'));
  doneDelay.ms = 0;
  homeRow('a').querySelector('.t-box').click();
  homeRow('b').querySelector('.t-box').click();
  await frame();
  ok('all done shows one quiet line', visible($('dayTasks')) && $('dayTasks').querySelector('.t-alldone')?.textContent === 'Все задачи на сегодня выполнены' && !$('dayTasks').querySelector('.t-row'));
  viewDate = new Date(parseKey(shift(-1))); render(); await frame();
  ok('past day keeps finished tasks as history', !!homeRow('p') && homeRow('p').classList.contains('done'));
  viewDate = new Date(parseKey(shift(1))); render(); await frame();
  ok('future day hides finished tasks', !!homeRow('n') && !homeRow('m'));
  viewDate = new Date(parseKey(shift(2))); render(); await frame();
  ok('day without tasks has no block', $('dayTasks').hidden);
  viewDate = new Date(); render();
  show({ habits: [], log: {}, tasks: [A('s', { date: T })] });
  await openPage();
  hideToast();
  $('toastText').textContent = '';
  rowOf('s').querySelector('.t-box').click();
  await frame();
  ok('ticking on the tasks screen shows no extra toast', toastText() !== 'Задача выполнена' && findTask('s').done);
  await closePage();
}
{
  await setPin('1357');
  show({ habits: [], log: {}, tasks: [A('late', { date: shift(-1) }), A('secret', { date: shift(-2), private: true }), A('ok', { date: T })] });
  unlock();
  await openPage();
  const item = moreItem('Перенести просроченное на сегодня');
  ok('overdue menu item counts only public tasks', !!item && item.querySelector('.menu-n')?.textContent === '1');
  item.click();
  await frame();
  ok('menu moves public overdue to today', findTask('late').date === T, findTask('late'));
  ok('menu leaves a private overdue task', findTask('secret').date === shift(-2), findTask('secret')?.date);
  lockNow();
  localStorage.removeItem(LOCK_STORE);
  await closePage();
}
ok('no page errors', __errs.length === 0, __errs);
return R.join('\n');
