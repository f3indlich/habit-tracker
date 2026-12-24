window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const ago = n => key(addDays(new Date(), -n)), T = todayKey();

const src = await (await fetch((window.__serverSrc || 'supabase/functions/send-reminders/index.ts') + '?x=' + Date.now())).text();
const quietConsole = { log() {}, warn() {}, error() {} };

/** The real server handler with a fake database, push service and clock. */
function server(users) {
  const log = [], sent = [], w = { log, sent, insertError: null, sendError: null };
  const subs = Object.keys(users).map(id => ({ user_id: id, endpoint: id, p256dh: 'k', auth: 'a', tz: 'UTC', last_seen: '2026-01-01T00:00:00Z' }));
  w.subs = subs;
  let now = null;
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } }
  const from = table => {
    const f = [];
    let op = 'select', body = null;
    const run = () => {
      const all = table === 'push_subscriptions' ? subs : table === 'push_log' ? log : Object.entries(users).map(([user_id, data]) => ({ user_id, data }));
      const hit = all.filter(r => f.every(fn => fn(r)));
      if (op === 'insert' || op === 'upsert') {
        for (const r of [body].flat()) {
          const err = op === 'insert' && w.insertError?.(r);
          if (err) return { data: null, error: err };
          const dup = log.some(l => l.user_id === r.user_id && l.habit_id === r.habit_id && l.day === r.day);
          if (dup && op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
          if (!dup) log.push({ ...r, sent_at: new Date(now).toISOString() });
        }
        return { data: null, error: null };
      }
      if (op === 'delete') for (const r of hit) all.splice(all.indexOf(r), 1);
      return { data: op === 'select' ? hit : null, error: null };
    };
    const q = {
      select: () => q,
      insert: b => { op = 'insert'; body = b; return q; },
      upsert: b => { op = 'upsert'; body = b; return q; },
      update: () => { op = 'update'; return q; },
      delete: () => { op = 'delete'; return q; },
      eq: (c, v) => { f.push(r => r[c] === v); return q; },
      in: (c, v) => { f.push(r => v.includes(r[c])); return q; },
      lt: (c, v) => { f.push(r => r[c] < v); return q; },
      then: (a, b) => Promise.resolve().then(run).then(a, b),
    };
    return q;
  };
  const webpush = {
    setVapidDetails() {},
    sendNotification: async (s, text) => {
      if (w.sendError) throw w.sendError;
      sent.push({ to: s.endpoint, ...JSON.parse(text) });
    },
  };
  let handler = null;
  const Deno = { env: { get: () => 'secret' }, serve: f => { handler = f; } };
  new parent.Function('Deno', 'createClient', 'webpush', 'Date', 'console', src.replace(/^import .*$/mg, ''))(Deno, () => ({ from }), webpush, Clock, quietConsole);
  w.run = async iso => {
    now = iso;
    const before = sent.length;
    try {
      const res = await handler(new Request('https://x.test/', { headers: { 'x-cron-secret': 'secret' } }));
      w.status = res.status;
      w.summary = await res.json();
    } catch (e) { w.status = 'crash: ' + e.message; w.summary = {}; }
    return sent.slice(before);
  };
  return w;
}
const H = (id, x = {}) => ({ id, name: 'Н-' + id, created: '2026-01-01', target: 1, remind: { times: ['09:00'] }, ...x });
const D = (habits, x = {}) => ({ habits, log: {}, ...x });
const DAY = '2026-10-14', NEXT = '2026-10-15', AT = `${DAY}T09:01:00Z`;

try {
  // Failures.
  {
    const bad = { type: 'everyNWeeks', every: 2, days: [2] };
    const s = server({ u1: D([H('x', { created: undefined, schedule: bad, goals: [{ until: '2027-01-01', sched: { type: 'weekdays' } }] })]), u2: D([H('a')]) });
    const got = await s.run(AT);
    ok('one broken schedule does not stop other users', s.status === 200 && got.some(m => m.to === 'u2' && m.title === 'Н-a'), [s.status, got]);

    const m = server({ u: D([H('x', { created: undefined, schedule: { type: 'everyNWeeks', every: 2, days: [2] }, goals: [{ until: '2027-01-01', sched: { type: 'weekdays' } }] }), H('a')], { tasks: [null, { id: 't', text: 'Дело', date: DAY, time: '09:00', reminds: [0] }] }) });
    const mine = (await m.run(AT)).map(x => x.title);
    ok('one broken record does not stop the others of the same user', mine.some(x => x.includes('Н-a') || x.startsWith('Ждут')) && mine.includes('Дело'), [m.status, mine]);

    const g = server({ u1: D([], { log: null, tasks: 7, goals: 'x' }), u2: 'junk', u3: null, u4: D([H('a')]) });
    ok('junk data does not stop other users', (await g.run(AT)).length === 1 && g.status === 200, g.status);
  }
  {
    const s = server({ u: D([H('a')], { tasks: [{ id: 't', text: 'Дело', date: DAY, time: '09:00', reminds: [0] }] }) });
    let fails = 1;
    s.insertError = r => r.habit_id === 'a#540' && fails-- > 0 ? { code: '', message: 'network' } : null;
    ok('a short database failure does not lose the reminder', (await s.run(AT)).length === 2, s.sent);
    ok('nothing is sent twice after it', (await s.run(`${DAY}T09:06:00Z`)).length === 0);

    const p = server({ u: D([H('a')]) });
    p.insertError = () => ({ code: '57P01', message: 'down' });
    const none = await p.run(AT);
    ok('a long database failure is reported, not hidden', none.length === 0 && p.summary.errors > 0, p.summary);
    p.insertError = null;
    ok('the next run sends the reminder', (await p.run(`${DAY}T09:06:00Z`)).length === 1);

    const f = server({ u: D([H('a')]) });
    f.sendError = Object.assign(new Error('busy'), { statusCode: 500 });
    await f.run(AT);
    f.sendError = null;
    ok('a failed delivery is tried again', f.log.length === 0 && (await f.run(`${DAY}T09:06:00Z`)).length === 1);
  }

  // Slips.
  {
    const smart = { on: true, at: '09:00', repeat: 0, quiet: ['23:00', '08:00'] };
    const quit = H('q', { abstain: true }), slip = { [DAY]: { q: 1 } };
    ok('no reminder after a slip', (await server({ u: D([quit], { log: slip }) }).run(AT)).length === 0);
    ok('no evening reminder after a slip', (await server({ u: D([quit], { log: slip, smart }) }).run(AT)).length === 0);
    const both = await server({ u: D([quit, H('a')], { log: slip, smart }) }).run(AT);
    ok('ordinary habits are still counted', both.length === 1 && both[0].ids.join() === 'a', both);
  }

  // The evening repeat after midnight.
  {
    const smart = { on: true, at: '23:30', repeat: 60, quiet: ['03:00', '08:00'] };
    const make = x => server({ u: D([H('a', { remind: null })], { smart: { ...smart, ...x } }) });
    const s = make();
    ok('evening reminder is sent', (await s.run(`${DAY}T23:31:00Z`)).length === 1, s.sent);
    ok('repeat waits for its time', (await s.run(`${NEXT}T00:15:00Z`)).length === 0);
    const rep = await s.run(`${NEXT}T00:32:00Z`);
    ok('repeat arrives after midnight and is about yesterday', rep.length === 1 && rep[0].title.includes('вчера') && !rep[0].ids.length, rep);
    ok('repeat is stored under the original day', s.log.some(l => l.habit_id === 'smart:repeat' && l.day === DAY), s.log);
    ok('repeat comes once', (await s.run(`${NEXT}T00:37:00Z`)).length === 0);
    ok('the next evening works as usual', (await s.run(`${NEXT}T23:31:00Z`)).length === 1);

    const done = server({ u: D([H('a', { remind: null })], { smart }) });
    await done.run(`${DAY}T23:31:00Z`);
    done.subs[0].last_seen = `${DAY}T23:40:00Z`;
    ok('no repeat if the app was opened', (await done.run(`${NEXT}T00:32:00Z`)).length === 0);

    const data = D([H('a', { remind: null })], { smart }), marked = server({ u: data });
    await marked.run(`${DAY}T23:31:00Z`);
    data.log[DAY] = { a: 1 };
    ok('no repeat if everything is marked', (await marked.run(`${NEXT}T00:32:00Z`)).length === 0);

    const q = make({ at: '22:30', quiet: ['23:00', '08:00'] });
    ok('evening before quiet hours', (await q.run(`${DAY}T22:31:00Z`)).length === 1);
    ok('quiet hours hold the repeat', (await q.run(`${NEXT}T00:05:00Z`)).length === 0);
    ok('yesterday is not repeated in the morning', (await q.run(`${NEXT}T08:01:00Z`)).length === 0);
  }

  // The day of the reminder travels to the phone and back.
  {
    const s = server({ u: D([H('a')]) });
    ok('habit reminder carries its day', (await s.run(AT))[0].on === DAY, s.sent);
    const t = server({ u: D([], { tasks: [{ id: 't', text: 'Дело', date: NEXT, time: '09:00', reminds: [1440] }] }) });
    ok('task reminder carries the date of the occurrence', (await t.run(AT))[0].on === NEXT, t.sent);
    const u = server({ u: D([], { tasks: [{ id: 't', text: 'Дело', date: DAY, due: NEXT, dueRemind: 1 }] }) });
    ok('deadline reminder carries it too', (await u.run(AT))[0].on === DAY, u.sent);

    const sw = await (await fetch('sw.js?x=' + Date.now())).text(), on = {}, shown = [], posted = [], opened = [];
    let wins = [{ url: 'https://x.test/app/', postMessage: m => posted.push(m), focus: () => {} }];
    const self = {
      location: new URL('https://x.test/app/sw.js'), addEventListener: (n, f) => { on[n] = f; },
      registration: { scope: 'https://x.test/app/', showNotification: async (title, o) => { shown.push(o); } },
      clients: { matchAll: async () => wins, openWindow: async url => { opened.push(url); } },
    };
    new parent.Function('self', 'caches', sw)(self, { open: async () => ({ match: async () => null }) });
    const fire = async (name, e) => { let p; on[name]({ ...e, waitUntil: x => { p = x; } }); await p; };
    await fire('push', { data: { json: () => ({ title: 'a', ids: ['a'], on: DAY }) } });
    const notification = { close() {}, data: shown[0].data };
    await fire('notificationclick', { action: 'done', notification });
    ok('open app receives the day', posted[0]?.id === 'a' && posted[0].on === DAY, posted);
    wins = [];
    await fire('notificationclick', { action: 'done', notification });
    const q = new URL(opened[0]).searchParams;
    ok('closed app receives the day in the link', q.get('done') === 'a' && q.get('on') === DAY, opened);
  }

  // The "Done" button in the app.
  {
    const start = (log = {}) => {
      setState(normalize({
        habits: [{ id: 'a', name: 'Вода', created: ago(9) }, { id: 'q', name: 'Без сахара', created: ago(9), abstain: true }], log,
        tasks: [{ id: 't', text: 'Полить', done: false, createdAt: 1, updatedAt: 1, date: T, rep: { m: 'cal', n: 1, u: 'd' }, lastDone: ago(1), doneCount: 1 }],
      }));
      save(); render();
    };
    start({ [T]: { q: 1 }, [ago(1)]: { q: 1 } });
    markDoneFromPush('q'); markDoneFromPush('q', ago(1));
    ok('done button never erases a slip', state.log[T]?.q === 1 && state.log[ago(1)]?.q === 1, state.log);

    start();
    markDoneFromPush('a', ago(1));
    ok('done button marks the day of the reminder', state.log[ago(1)]?.a === 1 && !state.log[T]?.a, state.log);
    markDoneFromPush('a', T);
    ok('done button marks today', state.log[T]?.a === 1, state.log);
    start();
    markDoneFromPush('a', 'junk');
    ok('a damaged day falls back to today', state.log[T]?.a === 1, state.log);
    start();
    ok('a day before the habit existed is refused', markDoneFromPush('a', ago(30)) === false && !Object.keys(state.log).length, state.log);

    start();
    markDoneFromPush('task:t', ago(1));
    ok('reminder of a closed repeat leaves the next one', findTask('t').date === T && findTask('t').doneCount === 1, findTask('t'));
    markDoneFromPush('task:t', T);
    ok('reminder of the current repeat closes it', findTask('t').date > T && findTask('t').doneCount === 2, findTask('t'));

    start();
    const fr = document.createElement('iframe');
    fr.src = `./?test&done=a&on=${ago(1)}`;
    document.body.append(fr);
    let log = {};
    for (let i = 0; i < 40 && !log[ago(1)]?.a && !log[T]?.a; i++) { await wait(100); log = JSON.parse(localStorage.getItem(STORE)).log; }
    fr.remove();
    ok('the link marks the day of the reminder', log[ago(1)]?.a === 1 && !log[T]?.a, log);
  }

  ok('no errors', !__errs.length, __errs);
} catch (e) {
  ok('suite crashed', false, String(e && e.stack || e));
}
return R.join('\n');
