window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n));
const day = n => addDays(parseKey(todayKey()), -n);
const span = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => day(from - i));
const inView = el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 40; };
const fresh = async data => { state = normalize(data); viewDate = new Date(); cards.forEach(e => e.remove()); cards.clear(); render(); await wait(250); };

await fresh({ habits: [
  { id: 'A', name: 'Вода', target: 8, unit: 'стаканов', icon: 'water', color: '#0ea5e9', created: ago(10) },
  { id: 'B', name: 'Бег', icon: 'run', color: '#f97316', created: ago(10) },
  { id: 'C', name: 'Уборка', icon: 'home', color: '#eab308', created: ago(10), days: [weekday(day(3))] },
  { id: 'D', name: 'Не курить', icon: 'nosmoke', color: '#64748b', created: ago(10), archived: ago(4) },
], log: {
  [ago(6)]: { A: 8, B: 1, D: 1 }, [ago(5)]: { A: 8, B: 1, D: 1 }, [ago(3)]: { A: 40, C: 1 },
  [ago(2)]: { A: 5, B: 1 }, [ago(1)]: { A: 8, B: 1 },
}, skip: { [ago(3)]: { B: 1 } } });

const d2 = dayInfo(day(2));
ok('partial 5 of 8 is not a done mark', d2.vals.find(x => x.h.id === 'A').v === .625 && periodStats([day(2)]).habits.find(x => x.h.id === 'A').done === 0);
ok('partial day is not a full day', !isFull(d2) && periodStats([day(2)]).full === 0 && periodStats([day(2)]).partial === 1);
ok('overfilled day counts as done', dayInfo(day(3)).vals.find(x => x.h.id === 'A').v === 1 && periodStats(span(10, 1)).pct <= 100);
ok('skipped day not in denominator', !dayInfo(day(3)).vals.some(x => x.h.id === 'B'));
ok('off-schedule days not in denominator', periodStats(span(6, 1)).habits.find(x => x.h.id === 'C').n === 1);
ok('archived habit counts only until archive day', dayInfo(day(4)).vals.some(x => x.h.id === 'D') && !dayInfo(day(3)).vals.some(x => x.h.id === 'D'));
const p6 = periodStats(span(6, 1));
ok('period counts done marks of planned marks', p6.total === 15 && p6.done === 11 && p6.pct === 73 && p6.total === p6.habits.reduce((s, x) => s + x.n, 0), [p6.done, p6.total, p6.pct]);
ok('days split into full, partial and missed', p6.full === 4 && p6.partial === 1 && p6.missed === 1 && p6.days === 6, [p6.full, p6.partial, p6.missed]);
ok('habit row counts its own days', p6.habits.find(x => x.h.id === 'A').done === 4 && p6.habits.find(x => x.h.id === 'A').n === 6);

await fresh({ habits: [{ id: 'X', name: 'Чтение', icon: 'book', created: ago(6) }],
  log: { [ago(6)]: { X: 1 }, [ago(5)]: { X: 1 }, [ago(3)]: { X: 1 }, [ago(2)]: { X: 1 }, [ago(1)]: { X: 1 } }, skip: { [ago(4)]: { X: 1 } } });
ok('day without scheduled habits is not full', !isFull(dayInfo(day(4))) && dayInfo(day(4)).vals.length === 0 && dayKind(dayInfo(day(4))) === null);
ok('day without scheduled habits does not break streak', streakInfo().cur === 5);
ok('unfinished today does not break streak', dayInfo(new Date()).pending && streakInfo().cur === 5 && dayKind(dayInfo(new Date())) === null);
state.log[todayKey()] = { X: 1 };
ok('finished today extends streak', streakInfo().cur === 6);
delete state.log[todayKey()]; state.log[ago(1)] = {};
ok('missed day breaks streak', streakInfo().cur === 0);

ok('trend hidden with fewer than 3 days before', trend({ pct: 80 }, { pct: 50, days: 2 }) === null && trend({ pct: 80 }, { pct: 50, days: 3 }) === 30 && trend({ pct: 80 }, { pct: null, days: 0 }) === null);
const P = s => parseKey(s), firsts = c => [key(c.cur[0]), key(c.cur.at(-1)), key(c.prev[0]), key(c.prev.at(-1))].join();
const wkWed = compareRange('week', rangeDays('week', P('2026-11-11')), P('2026-11-11'), P('2026-11-11'));
ok('mid-week compares the same weekdays', wkWed.live && firsts(wkWed) === '2026-11-09,2026-11-11,2026-11-02,2026-11-04' && wkWed.label === 'пн–ср прошлой недели', [firsts(wkWed), wkWed.label]);
ok('on Monday compares with last Monday', compareRange('week', rangeDays('week', P('2026-11-09')), P('2026-11-09'), P('2026-11-09')).label === 'в прошлый понедельник');
const wkPast = compareRange('week', rangeDays('week', P('2026-10-28')), P('2026-10-28'), P('2026-11-11'));
ok('finished week compares with the whole week before', !wkPast.live && wkPast.prev.length === 7 && wkPast.label === 'неделей раньше');
const moLive = compareRange('month', rangeDays('month', P('2026-10-27')), P('2026-10-27'), P('2026-10-27'));
ok('month in progress compares the same dates', moLive.cur.length === 27 && moLive.prev.length === 27 && moLive.label === '1–27 сентября', moLive.label);
ok('past month compares with the month before', compareRange('month', rangeDays('month', P('2026-10-10')), P('2026-10-10'), P('2026-11-11')).label === 'в сентябре'
  && compareRange('month', rangeDays('month', P('2026-01-10')), P('2026-01-10'), P('2026-11-11')).label === 'в декабре 2025 года');
ok('year compares the same span or the whole year', compareRange('year', rangeDays('year', P('2026-11-11')), P('2026-11-11'), P('2026-11-11')).label === 'за тот же срок 2025 года'
  && compareRange('year', rangeDays('year', P('2025-05-01')), P('2025-05-01'), P('2026-11-11')).label === 'в 2024 году');
ok('comparison in plain words', compareText(62, 40, 'пн–ср прошлой недели') === '▲ Лучше, чем пн–ср прошлой недели: 62% против 40%' && compareText(36, 40, 'в сентябре') === '▼ Хуже, чем в сентябре: 36% против 40%' && compareText(40, 40, 'в сентябре') === 'Так же, как в сентябре: 40%' && compareText(null, 40, 'x') === '' && compareText(40, null, 'x') === '');
ok('marks counted in words', marksText(14, 18) === '14 из 18 отметок' && marksText(1, 1) === '1 из 1 отметки' && marksText(5, 21) === '5 из 21 отметки');
ok('period line says how much is left today', heroSub('week', true, 3, 4) === 'за 3 дня, на сегодня осталось 4' && heroSub('week', true, 1, 0) === 'за 1 день' && heroSub('month', false, 31, 0) === 'за весь месяц' && heroSub('year', true, 300, 0) === 'с 1 января по сегодня');
ok('day kinds in words', kindWords({ full: 1, partial: 2, missed: 5 }).map(x => x[1] + ' ' + x[2]).join() === '1 полный,2 частичных,5 пропусков');

const wd = ps => ps.map(p => ({ pct: p, n: 4 }));
const base = { days: 28, habits: [] };
ok('no weekday phrase under 15 points', !observations({ cur: { ...base, weekdays: wd([80, 70, 75, 72, 74, 76, 66]) }, prev: null }).length);
const wdObs = observations({ cur: { ...base, weekdays: wd([81, 70, 75, 72, 74, 76, 66]) }, prev: null });
ok('weekday phrase at 15 points', wdObs.length === 1 && wdObs[0].text === 'Лучший день недели — понедельник: 81%, слабее всего — воскресенье: 66%', wdObs);
const H = (id, name, pct, n = 20) => ({ h: { id, name }, pct, n, done: Math.round(pct * n / 100) });
const dropCur = { days: 28, weekdays: wd([90, 60, 75, 72, 74, 76, 66]), habits: [H('a', 'Бег', 60), H('b', 'Чтение', 70), H('c', 'Вода', 95)] };
const dropPrev = { days: 28, weekdays: wd([0, 0, 0, 0, 0, 0, 0]), habits: [H('a', 'Бег', 90), H('b', 'Чтение', 80), H('c', 'Вода', 90)] };
const two = observations({ streak: 7, cur: dropCur, prev: dropPrev });
ok('at most two observations: streak first, then the biggest drop', two.length === 2 && two[0].text === 'Уже 7 полных дней подряд' && two[1].text === '«Бег» получается реже: 60% дней, а раньше было 90%', two);
ok('drop needs 15 points', !observations({ cur: { ...dropCur, habits: [H('b', 'Чтение', 70)], weekdays: wd([70, 70, 70, 70, 70, 70, 70]) }, prev: dropPrev }).length);
ok('nothing without enough days', observations({ streak: 0, cur: { ...dropCur, days: 10 }, prev: dropPrev }).length === 0);
ok('streak phrase works on a short period', observations({ streak: 5, cur: { ...base, days: 5, weekdays: wd([0, 0, 0, 0, 0, 0, 0]) }, prev: null })[0]?.text === 'Уже 5 полных дней подряд');

ok('conclusion compares with the past', verdict('week', true, 4, 70) === 'Неделя идёт чуть лучше прошлой' && verdict('week', true, 12, 70) === 'Неделя идёт лучше прошлой' && verdict('week', true, -5, 60) === 'Неделя идёт чуть слабее прошлой'
  && verdict('month', false, -20, 40) === 'Месяц прошёл слабее предыдущего' && verdict('year', true, 1, 60) === 'Год идёт так же, как прошлый' && verdict('week', false, 0, 60) === 'Неделя прошла так же, как предыдущая', [verdict('week', true, 4, 70), verdict('month', false, -20, 40)]);
ok('conclusion without the past', verdict('week', true, null, 85) === 'Неделя идёт отлично' && verdict('month', true, null, 65) === 'Месяц идёт хорошо' && verdict('week', false, null, 45) === 'Неделя прошла неровно' && verdict('month', false, null, 20) === 'Месяц дался непросто');
ok('everything done says so', verdict('week', true, 30, 100) === 'Пока всё выполнено' && verdict('week', false, null, 100) === 'Всё выполнено');
ok('done text', doneText(16, 24, 4) === 'Выполнено 16 из 24. На сегодня осталось 4' && doneText(3, 3, 0) === 'Выполнено 3 из 3' && doneText(0, 0, 2) === 'На сегодня осталось 2');

const F = (id, done, n, part = 0, x = {}) => ({ h: { id, name: id, created: ago(30), ...x }, done, n, part, pct: Math.round(done / n * 100) });
const fc = (cur, prev = [], run = {}) => focusHabits(cur, prev, h => run[h.id] || 0);
const f1 = fc([F('walk', 4, 4), F('read', 3, 3), F('med', 1, 3), F('run', 1, 2)], [F('med', 6, 7)], { walk: 5 });
ok('focus: best and lagging habit', f1.good.h.id === 'walk' && f1.good.text === '5 дней подряд' && f1.help.h.id === 'med' && f1.help.text === 'Сделано 1 из 3 дней, раньше получалось чаще', f1);
ok('focus: partial days are mentioned', fc([F('water', 1, 5, 3)]).help.text === 'Сделано 1 из 5 дней, ещё 3 — частично', fc([F('water', 1, 5, 3)]));
ok('focus: two days are not enough to call a habit lagging', !fc([F('run', 0, 2)]).help && !fc([F('run', 0, 2)]).good);
ok('focus: archived habits are not advised', !fc([F('old', 0, 7, 0, { archived: ago(1) })]).help && !fc([F('old', 7, 7, 0, { archived: ago(1) })]).good);
ok('focus: short streak shows days', fc([F('read', 3, 3)], [], { read: 2 }).good.text === 'Сделано 3 из 3 дней');

const tl = [{ id: '1', done: true, doneAt: ago(1) }, { id: '2', done: true, doneAt: ago(20) }, { id: '3', done: true, doneAt: ago(1), private: true }, { id: '4', done: false, lastDone: ago(2), date: ago(-5) }, { id: '5', done: false, date: ago(3) }, { id: '6', done: false, date: ago(3), private: true }];
ok('tasks: done in the period and overdue, without private', JSON.stringify(taskTotals(tl, ago(6), todayKey(), true)) === '{"done":2,"late":1}' && taskTotals(tl, ago(6), ago(1), false).late === 0, taskTotals(tl, ago(6), todayKey(), true));
ok('tasks: nothing for periods older than the task history', taskTotals(tl, ago(200), todayKey(), true) === null);

await fresh({ habits: [
  { id: 'w', name: 'Вода', target: 8, unit: 'стаканов', icon: 'water', created: ago(40) }, { id: 'm', name: 'Медитация', icon: 'star', created: ago(40) },
  { id: 'g', name: 'Прогулка', icon: 'run', created: ago(40) }, { id: 's', name: 'Не курить', icon: 'nosmoke', abstain: true, created: ago(40) },
], log: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [ago(i), { w: i % 2 ? 8 : 5, g: 1, ...(i > 14 ? { m: 1 } : {}) }])),
  skip: { [ago(8)]: { g: 1 } }, tasks: [{ id: 't1', text: 'Дело', done: true, doneAt: todayKey() }, { id: 't2', text: 'Старое', date: ago(3) }] });
ok('cells: done, partial, missed, future, day off', cellKind(state.habits[0], day(1)).kind === 'y' && cellKind(state.habits[0], day(2)).kind === 'p' && cellKind(state.habits[1], day(2)).kind === 'n'
  && cellKind(state.habits[2], day(-1)).kind === 'fut' && cellKind(state.habits[2], day(8)).kind === 'off' && cellKind(state.habits[0], day(60)).kind === 'off');
ok('cell words', cellKind(state.habits[0], day(2)).text === 'частично, 5 из 8' && cellKind(state.habits[2], day(8)).text === 'пропуск' && cellKind(state.habits[1], new Date()).text === 'ещё не отмечено');
openSummary(); await wait(500);
summaryView.anchor = day(7); summaryView.back = key(rangeDays('week', day(7))[0]); renderSummary(); await wait(100);
ok('last week: focus card with a good and a lagging habit', !$('sFocus').hidden && $('sFocus').querySelector('.s-good') && $('sFocus').querySelector('.s-help')?.textContent.includes('Медитация'), $('sFocus').textContent);
const act = n => $('sFocus').querySelector(`[data-act=${n}]`);
ok('lagging habit has two actions', act('remind')?.textContent === 'Напоминание' && act('rarer')?.textContent === 'Реже');
act('remind').click(); await wait(500);
ok('reminder button opens the form at reminders', $('formOv')._shown && $('name').value === 'Медитация' && document.activeElement === $('remSwitch') && inView($('rem')), document.activeElement?.id);
closeOverlay($('formOv')); await wait(400);
act('rarer').click(); await wait(500);
ok('less often button opens the form at the schedule', $('formOv')._shown && $('schedSeg').contains(document.activeElement) && inView($('schedSeg')));
$('name').value = 'Дыхание'; $('form').requestSubmit(); await wait(600);
ok('summary is refreshed after saving the habit', !$('formOv')._shown && $('sDays').textContent.includes('Дыхание') && !$('sDays').textContent.includes('Медитация'), $('sDays').textContent);
summaryView.anchor = day(14); summaryView.back = null; renderSummary(); await wait(100);
ok('old periods have no action buttons', !$('sFocus').querySelector('[data-act]'));
summaryView.anchor = new Date(); renderSummary(); await wait(100);
ok('tasks line', !$('sTasks').hidden && /Сделано задач: 1/.test($('sTasks').textContent) && /Просрочено: 1/.test($('sTasks').textContent), $('sTasks').textContent);
$('sTasks').click(); await wait(700);
ok('tasks line opens tasks', !$('sumOv')._shown && document.body.dataset.tab === 'tasks', document.body.dataset.tab);
goToday(); await wait(600);
await fresh({ habits: [{ id: 'n', name: 'Новая', icon: 'book', created: ago(2) }], log: {} });
openSummary(); await wait(500);
ok('too little history shows waiting text', $('sSum').textContent === 'Сводка появится через 5 дней' && $('sBody').hidden && $('sSub').hidden, $('sSum').textContent);
const wk0 = rangeDays('week', parseKey('2026-11-02')), mo0 = rangeDays('month', parseKey('2026-11-01'));
ok('just started period text', emptyText('week', wk0, '2026-11-02') === 'Неделя только началась' && emptyText('month', mo0, '2026-11-01') === 'Месяц только начался'
  && emptyText('week', wk0, '2026-11-03') === 'За этот период нет запланированных привычек');
closeOverlay($('sumOv')); await wait(400);

const evil = '<img src=x onerror="window.__xss=1">Йога';
const names = ['Вода', 'Бег', 'Чтение', 'Сон', 'Медитация', 'Зарядка', evil];
await fresh({ habits: names.map((name, i) => ({ id: 'h' + i, name, icon: 'book', color: '#22c55e', created: ago(70) })),
  log: Object.fromEntries(Array.from({ length: 70 }, (_, i) => [ago(i + 1), Object.fromEntries(names.map((_, j) => ['h' + j, (i + j) % (j + 2) ? 1 : 0]))])) });
if (key(rangeDays('week', new Date())[0]) === todayKey()) { state.log[todayKey()] = Object.fromEntries(names.map((_, j) => ['h' + j, 1])); render(); await wait(250); }
const ring = document.querySelector('.hero-ring');
ok('ring is a button', ring.getAttribute('role') === 'button' && ring.tabIndex === 0 && getComputedStyle(ring).cursor === 'pointer');
ring.click(); await wait(600);
ok('ring opens summary', $('sumOv')._shown && $('sTitle').textContent === 'Сводка');
const pressed = () => [...$('sTabs').children].find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.r;
ok('week by default, next disabled', pressed() === 'week' && $('sNext').disabled && !$('sPrev').disabled);
const sofar = r => rangeDays(r, new Date()).filter(d => key(d) <= todayKey());
const wst = periodStats(sofar('week'));
ok('headline is a conclusion in words', /^(Неделя (идёт|даётся) |Пока всё выполнено$|Неделя только началась$)/.test($('sSum').textContent), $('sSum').textContent);
ok('line under it counts what is done', $('sSub').textContent === doneText(wst.done, wst.total, wst.open), [$('sSub').textContent, wst.done, wst.total, wst.open]);
ok('no tiles, info buttons or goals', !$('sSheet').querySelector('.tile, .tile-i') && !$('sGoals') && !$('sFilter') && !/Лучшая серия|сверх нормы/.test($('sSheet').textContent));
ok('no percent, ring or day kinds on top', !/%|полны|частичн/.test($('sHero').textContent) && !$('sHero').querySelector('svg'), $('sHero').textContent);
const weekSoFar = sofar('week').length, cells = () => [...$('sDays').querySelectorAll('.s-d')], sq = () => [...$('sDays').querySelectorAll('.s-c[data-tip]')];
ok('week shows a table: habits by days', sq().length === 49 && sq().filter(c => c.classList.contains('fut')).length === 7 * (7 - weekSoFar) && $('sDays').querySelectorAll('.s-n').length === 7 && $('sDaysTitle').textContent === 'Привычки по дням', sq().length);
ok('table keeps the order of the main screen', [...$('sDays').querySelectorAll('.s-n')].map(b => b.dataset.id).join() === state.habits.map(h => h.id).join());
ok('html in habit names shown as text in the table', $('sDays').textContent.includes(evil) && !$('sDays').querySelector('img') && !window.__xss);
ok('separate habit list is not repeated on the week', $('sHabWrap').hidden && $('sObsWrap').hidden);
const tipCell = sq()[0];
ok('cell tip names the day, the habit and the result', /^\d+ \S+, Вода: (сделано|не сделано|ещё не отмечено)$/.test(tipCell.dataset.tip), tipCell.dataset.tip);
tipCell.dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(100);
ok('tap on a cell shows tip', $('sDays').querySelector('.tip')?.classList.contains('show') && $('sDays').querySelector('.tip').textContent === tipCell.dataset.tip);
$('sDays').querySelector('.s-n').click(); await wait(500);
ok('habit name opens its history', $('histOv')._shown && hist?.id === 'h0');
closeOverlay($('histOv')); setHist(null); await wait(400);

$('sTabs').querySelector('[data-r=month]').click(); await wait(300);
const mst = periodStats(sofar('month'));
// 1-е: продукт открывает прошлый месяц (preferPastPeriod) — принимаем и текущий «только начался», и итоги прошлого.
ok('month tab recalculates', pressed() === 'month' && (/^Выполнено \d+ из \d+/.test($('sSub').textContent) || $('sSum').textContent === 'Месяц только начался'), [$('sSum').textContent, $('sSub').textContent, mst.done, mst.total]);
ok('month shows a calendar of rings', !!$('sDays').querySelector('.s-cal') && cells().length >= 28 && $('sDays').querySelectorAll('.s-cal > small').length === 7, cells().length);
// 1-е число: в текущем месяце ещё нет строк привычек — открываем прошлый месяц для проверок списка.
if (!$('sHabits').querySelector('.hab-row')) { summaryView.anchor = shiftAnchor('month', summaryView.anchor, -1); renderSummary(); await wait(100); }
ok('habit list shows 5 rows and the rest on demand', $('sHabits').querySelectorAll('.hab-row').length === 5 && !$('sMore').hidden && $('sMore').textContent === 'Ещё 2 привычки', $('sMore').textContent);
$('sMore').click(); await wait(150);
ok('show all expands', $('sHabits').querySelectorAll('.hab-row').length === 7 && $('sMore').textContent === 'Свернуть');
ok('html in habit names shown as text', $('sHabits').textContent.includes(evil) && !$('sHabits').querySelector('img') && !$('sDays').querySelector('img') && !window.__xss);
const rowPct = r => +r.getAttribute('aria-label').match(/(\d+)%$/)[1], hrows = [...$('sHabits').querySelectorAll('.hab-row')];
ok('best habits come first', hrows.every((r, i) => !i || rowPct(hrows[i - 1]) >= rowPct(r)), hrows.map(rowPct));
ok('orange only with enough days', hrows.every(r => r.classList.contains('low') === (rowPct(r) < 60 && +r.querySelector('.hr-val').textContent.match(/из (\d+)/)[1] >= 5)));
ok('row says how many days', hrows.every(r => /^\d+ из \d+ (дня|дней)$/.test(r.querySelector('.hr-val').textContent)) && !!hrows[0].querySelector('.hicon'));
ok('observations: two at most', $('sObsWrap').hidden ? !$('sObs').children.length : $('sObs').children.length <= 2);
$('sPrev').click(); await wait(450);
ok('past month is whole', !cells().some(c => c.classList.contains('fut')) && !/осталось/.test($('sSub').textContent) && /^(Месяц (прошёл|дался) |Всё выполнено$)/.test($('sSum').textContent), [$('sSum').textContent, $('sSub').textContent]);
$('sNext').click(); await wait(450);
const dayEl = $('sDays').firstElementChild;
renderSummary(); await wait(100);
ok('blocks not redrawn when values same', $('sDays').firstElementChild === dayEl);
$('sTabs').querySelector('[data-r=year]').click(); await wait(300);
const rows = [...$('sDays').querySelectorAll('.mrow')], m = new Date().getMonth();
ok('year shows rows for past months, newest first', rows.length >= 1 && rows.length <= m + 1 && $('sDaysTitle').textContent === 'По месяцам' && +rows[0].dataset.m === m && rows[0].classList.contains('now') && rows.every(r => /\d+%|нет плана/.test(r.querySelector('.mv').textContent)), rows.map(r => r.textContent));
ok('month row says marks in words', !rows[0].querySelector('.mv small') || /^\d+ из \d+$/.test(rows[0].querySelector('.mv small').textContent));
rows[0].click(); await wait(300);
ok('month bar opens that month', pressed() === 'month' && $('sLabel').textContent.startsWith(['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'][m]), $('sLabel').textContent);
if (!$('sHabits').querySelector('.hab-row')) { summaryView.anchor = shiftAnchor('month', summaryView.anchor, -1); renderSummary(); await wait(100); }
$('sHabits').querySelector('.hab-row').click(); await wait(500);
ok('habit row opens history above summary', $('histOv')._shown && $('sumOv')._shown);
closeOverlay($('histOv')); hist = null; await wait(400);
$('sHow').click(); await wait(150);
ok('how-it-works lists the rules', ['Выполнено', 'Вывод', 'Получается', 'Таблица', 'Задачи'].every(t => document.querySelector('.menu.pop')?.textContent.includes(t)));
closeMenu();
ok('no horizontal scroll in sheet', $('sSheet').scrollWidth <= $('sSheet').clientWidth + 1, [innerWidth, $('sSheet').scrollWidth, $('sSheet').clientWidth]);
closeOverlay($('sumOv')); await wait(400);

const skipPrev = Object.fromEntries(rangeDays('month', shiftAnchor('month', new Date(), -1)).map(d => [key(d), { e: 1 }]));
await fresh({ habits: [{ id: 'e', name: 'Одна', icon: 'book', color: '#22c55e', created: ago(70) }],
  log: Object.fromEntries(Array.from({ length: 70 }, (_, i) => [ago(i + 1), { e: i % 3 ? 1 : 0 }])), skip: skipPrev });
openSummary(); await wait(400);
$('sTabs').querySelector('[data-r=month]').click(); await wait(250);
const goMonth = async dir => { summaryView.anchor = shiftAnchor('month', summaryView.anchor, dir); renderSummary(); await wait(100); };
// На 1-е в текущем месяце ещё нет закрытых дней (строк нет), прошлый в этом кейсе весь в skip.
if (!$('sHabits').querySelector('.hab-row')) {
  await goMonth(-1);
  ok('empty month says so', $('sSum').textContent === 'За этот период нет запланированных привычек' && $('sBody').hidden);
  await goMonth(-1);
  ok('one habit month works', $('sHabits').querySelectorAll('.hab-row').length === 1 && $('sMore').hidden && !$('sBody').hidden, [$('sSum').textContent, $('sHabits').textContent.slice(0, 80)]);
} else {
  ok('one habit month works', $('sHabits').querySelectorAll('.hab-row').length === 1 && $('sMore').hidden && !$('sBody').hidden);
  await goMonth(-1);
  ok('empty month says so', $('sSum').textContent === 'За этот период нет запланированных привычек' && $('sBody').hidden);
}
closeOverlay($('sumOv')); await wait(400);
ring.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(400);
ok('ring opens by keyboard', $('sumOv')._shown);
closeOverlay($('sumOv')); await wait(400);

{
  const habits = Array.from({ length: 12 }, (_, i) => ({ id: 'h'+i, name: 'Привычка '+i, created: ago(50), target: 1 }));
  await fresh({ habits, log: { [ago(1)]: { h0: 1 } } });
  const report = summaryReport({ range: 'week', anchor: day(8), all: false });
  ok('report includes all 12 habits', report.rows.length === 12, report.rows.length);
  const ctx = document.createElement('canvas').getContext('2d');
  const firstPage = reportPages(report.rows, ctx)[0];
  const file = await reportFile(report, firstPage, 0, 1, todayKey());
  const img = await createImageBitmap(file);
  ok('PNG decodes with computed height', file.type === 'image/png' && img.width === 1440 && img.height === firstPage.height * 2);
  img.close();
  const rows = Array.from({ length: 90 }, () => ({ h: { name: 'Тест'.repeat(24) } }));
  const pages = reportPages(rows, ctx);
  ok('long report preserves every row', pages.length > 1 && pages.flatMap(p => p.items).length === 90 && pages.every(p => p.height <= 1920));
  ok('long report names wrap', pages[0].items[0].lines.join('') === rows[0].h.name && pages[0].items[0].lines.length > 1);
  const k = todayKey();
  await fresh({ habits: [ { ...habits[0], target: 200, step: 25 }, habits[1] ], log: { [k]: { h0: 25 } }, skip: { [k]: { h1: 1 } } });
  state.tasks = [{ id:'a', text:'Срок', due:k }, { id:'b', text:'Вчера', date:ago(1) }, { id:'c', text:'Личное', private:true, date:k }, { id:'d', text:'Готово', done:true, doneAt:k }];
  renderGlance();
  ok('glance counts partial and excludes skip', $('glancePct').textContent === '13%' && !$('glanceHabits').textContent.includes('Привычка 1'), $('glancePct').textContent);
  ok('glance shows overdue and due only', $('glanceTasks').textContent === 'ВчераСрок', $('glanceTasks').textContent);
  state.log[k].h0 = 200;
  renderGlance();
  ok('glance done', $('glancePct').textContent === '100%' && $('glanceHabits').textContent === 'Всё выполнено');
  state.habits = [];
  renderGlance();
  ok('glance no habits', $('glanceHabits').textContent === 'Создайте первую привычку');
}
ok('no page errors', __errs.length === 0, __errs);
return R.join('\n');
