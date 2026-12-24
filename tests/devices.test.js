window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey();
const clone = v => JSON.parse(JSON.stringify(v));
const Tk = (id, x = {}) => ({ id, text: id, done: false, createdAt: 1, updatedAt: 1, ...x });
const Hb = (id, x = {}) => ({ id, name: id, created: ago(20), ...x });
const Gl = (id, x = {}) => ({ id, title: id, start: ago(10), due: ago(-20), status: 'active', steps: [], createdAt: 1, updatedAt: 1, ...x });
const world = x => normalize({ habits: [], log: {}, ...clone(x) });

/** Two devices take turns syncing with one cloud copy. Returns the number of writes. */
function exchange(base, a, b, rounds = 10) {
  let cloud = clone(base), writes = 0;
  const dev = [{ s: clone(a), base: clone(base) }, { s: clone(b), base: clone(base) }];
  for (let i = 0; i < rounds; i++) for (const d of dev) {
    d.s = normalize(clone(mergeStates(d.base, d.s, cloud)));
    if (!same(d.s, cloud)) { cloud = clone(d.s); writes++; }
    d.base = clone(cloud);
  }
  return { writes, a: dev[0].s, b: dev[1].s };
}
/** Another device changed the data: the state is replaced by a new object, as after a real sync. */
const remote = fn => { const s = clone(state); fn(s); applyState(s); };

try {
  {
    const base = world({ habits: [Hb('h1')], tasks: [Tk('t1')], goals: [Gl('g1')], categories: [{ id: 'c1', name: 'c1' }], taskLists: [{ id: 'l1', name: 'l1' }] });
    const add = n => { const s = clone(base); s.habits.push(Hb('h' + n)); s.tasks.push(Tk('t' + n)); s.goals.push(Gl('g' + n)); s.categories.push({ id: 'c' + n, name: 'c' + n }); s.taskLists.push({ id: 'l' + n, name: 'l' + n }); return normalize(s); };
    const x = exchange(base, add('A'), add('B'));
    ok('devices settle on one order', x.writes <= 2 && same(x.a, x.b), { writes: x.writes, a: x.a.tasks.map(t => t.id), b: x.b.tasks.map(t => t.id) });
    ok('nothing added is lost', ['habits', 'tasks', 'goals', 'categories', 'taskLists'].every(k => x.a[k].length === 3));
  }
  {
    const base = world({ tasks: ['a', 'b', 'c'].map(id => Tk(id)) }), mine = clone(base);
    mine.tasks.reverse();
    const x = exchange(base, mine, clone(base));
    ok('local reordering reaches the other device', x.b.tasks.map(t => t.id).join() === 'c,b,a', x.b.tasks.map(t => t.id));
  }

  {
    const D = ago(2), base = world({ habits: [Hb('h'), Hb('x')], log: { [D]: { h: 1, x: 1 } }, notes: { [D]: { h: 'заметка' } }, tasks: [Tk('t')], goals: [Gl('g')] });
    const del = clone(base), edit = clone(base);
    del.habits = del.habits.filter(h => h.id !== 'h'); del.log = { [D]: { x: 1 } }; del.notes = {}; del.tasks = []; del.goals = [];
    edit.habits[0].name = 'Новое имя'; Object.assign(edit.tasks[0], { text: 'Новый текст', updatedAt: 5 }); Object.assign(edit.goals[0], { title: 'Новая цель', updatedAt: 5 });
    for (const [name, l, r] of [['deleting device merges', del, edit], ['editing device merges', edit, del]]) {
      const m = normalize(clone(mergeStates(base, l, r)));
      ok(`edit beats deletion: ${name}`, m.habits.find(h => h.id === 'h')?.name === 'Новое имя' && m.tasks[0]?.text === 'Новый текст' && m.goals[0]?.title === 'Новая цель', m);
      ok(`kept habit keeps its history: ${name}`, m.log[D]?.h === 1 && m.notes[D]?.h === 'заметка', [m.log, m.notes]);
    }
    const gone = normalize(clone(mergeStates(base, base, del)));
    ok('plain deletion still works', !gone.habits.some(h => h.id === 'h') && !gone.tasks.length && !gone.goals.length && !gone.log[D].h);
  }

  {
    const s = { habits: [Hb('h', { future: 1 })], log: {}, futureTop: { a: 1 }, tasks: [Tk('t', { future: 1, subs: [{ id: 's', text: 's', done: false, future: 1 }] })], goals: [Gl('g', { future: 1, steps: [{ id: 's', text: 's', order: 0, future: 1 }] })], taskLists: [{ id: 'l', name: 'l', future: 1 }], categories: [{ id: 'c', name: 'c', future: 1 }], taskFilters: [{ id: 'f', name: 'f', rules: ['today'], future: 1 }] };
    const n = normalize(clone(s)), lost = v => [v.futureTop?.a, v.habits[0].future, v.tasks[0].future, v.tasks[0].subs[0].future, v.goals[0].future, v.goals[0].steps[0].future, v.taskLists[0].future, v.categories[0].future, v.taskFilters[0].future].map((x, i) => x === 1 ? null : i).filter(x => x != null);
    ok('fields of a newer version survive loading', !lost(n).length, lost(n));
    const m = normalize(clone(mergeStates(n, n, n)));
    ok('fields of a newer version survive merging', !lost(m).length, lost(m));
    const bad = normalize({ habits: [], log: {}, tasks: [Tk('t', { due: 'xx', time: '10:00', private: 'yes' })] }).tasks[0];
    ok('invalid known fields are still dropped', !('due' in bad) && !('time' in bad) && !('private' in bad), bad);
  }

  const start = () => { setState(world({ habits: [Hb('h', { target: 8, unit: 'ст' })], log: { [ago(1)]: { h: 8 } }, tasks: [Tk('t', { date: T, note: 'старая', subs: [{ id: 's1', text: 'раз', done: false }, { id: 's2', text: 'два', done: false }] })], goals: [Gl('g', { note: 'старая' })] })); save(); render(); };

  start();
  openTaskForm(findTask('t')); await wait(100);
  remote(s => { Object.assign(s.tasks[0], { note: 'с телефона', time: '14:30', updatedAt: 9 }); s.tasks[0].subs[1].done = true; });
  $('tfText').value = 'Мой текст';
  $('tForm').requestSubmit(); await wait(450);
  let t = findTask('t');
  ok('task form changes only edited fields', t.text === 'Мой текст' && t.note === 'с телефона' && t.time === '14:30' && t.subs[1].done === true, t);

  start();
  openTaskForm(findTask('t')); await wait(100);
  $('tfSubs').querySelector('.t-sbox').click(); await wait(50);
  remote(s => { s.tasks[0].subs[1].text = 'два с телефона'; s.tasks[0].subs.push({ id: 's3', text: 'три', done: false }); s.tasks[0].updatedAt = 9; });
  $('tForm').requestSubmit(); await wait(450);
  t = findTask('t');
  ok('subtasks from both devices are joined', t.subs.length === 3 && t.subs[0].done && t.subs[1].text === 'два с телефона', t.subs);

  start();
  openTaskForm(findTask('t')); await wait(100);
  $('tfText').value = 'Не потеряй меня';
  remote(s => { s.tasks = []; });
  $('tForm').requestSubmit(); await wait(450);
  ok('edited task deleted elsewhere is saved again', findTask('t')?.text === 'Не потеряй меня' && findTask('t').subs.length === 2, state.tasks);
  ok('and the user is told', /удалена/.test($('toastText').textContent), $('toastText').textContent);

  start();
  openTaskForm(findTask('t')); await wait(100);
  remote(s => { s.tasks = []; });
  $('tForm').requestSubmit(); await wait(450);
  ok('untouched task deleted elsewhere stays deleted', !findTask('t'));

  start();
  openForm('h'); await wait(100);
  remote(s => { Object.assign(s.habits[0], { target: 5, why: 'с телефона', color: '#22c55e' }); });
  $('name').value = 'Моё имя';
  $('form').requestSubmit(); await wait(450);
  let h = findHabit('h');
  ok('habit form changes only edited fields', !confirmResolve && h.name === 'Моё имя' && h.target === 5 && h.why === 'с телефона' && h.color === '#22c55e' && h.unit === 'ст', h);
  closeConfirm(false); closeOverlay($('formOv')); await wait(400);

  start();
  openGoalForm(findGoal('g')); await wait(100);
  remote(s => { Object.assign(s.goals[0], { note: 'с телефона', updatedAt: 9, volume: { total: 10, done: 4, unit: 'км' } }); });
  $('gfName').value = 'Моя цель';
  $('gForm').requestSubmit(); await wait(450);
  let g = findGoal('g');
  ok('goal form changes only edited fields', g.title === 'Моя цель' && g.note === 'с телефона' && g.volume?.done === 4, g);
  closeOverlay($('goalsOv')); await wait(400);

  start();
  openGoalForm(findGoal('g')); await wait(100);
  $('gfName').value = 'Не потеряй меня';
  remote(s => { s.goals = []; });
  $('gForm').requestSubmit(); await wait(450);
  ok('edited goal deleted elsewhere is saved again', findGoal('g')?.title === 'Не потеряй меня', state.goals);
  closeOverlay($('gFormOv')); closeOverlay($('goalsOv')); await wait(400);

  const stale = async (name, run, check) => { start(); const old = { t: findTask('t'), g: findGoal('g') }; remote(() => {}); await run(old); await wait(50); ok(`works after a sync: ${name}`, check(), state); };
  await stale('delete task', o => deleteTask(o.t), () => !findTask('t'));
  await stale('archive task', o => archiveTask(o.t), () => !!findTask('t').archivedAt);
  await stale('complete task', o => toggleTask(o.t), () => findTask('t').done);
  await stale('move task', o => moveTasks([o.t], ago(-3)), () => findTask('t').date === ago(-3));
  await stale('subtask', o => toggleSub(o.t, 's1'), () => findTask('t').subs[0].done);
  await stale('finish goal', o => finishGoal(o.g), () => findGoal('g').status === 'done');
  await stale('close goal', o => closeGoal(o.g), () => findGoal('g').status === 'closed');
  start();
  Object.assign(findTask('t'), { rep: { m: 'cal', n: 1, u: 'd' } });
  const asked = deleteTask(findTask('t')); await wait(50);
  remote(() => {}); closeConfirm(true); await asked;
  ok('works after a sync: delete while the question is open', !findTask('t'));

  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
