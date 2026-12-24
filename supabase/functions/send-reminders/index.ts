import { createClient } from 'npm:@supabase/supabase-js@2.117.0';
import webpush from 'npm:web-push@3.6.7';

const WINDOW_MIN = 7;
/** How late yesterday's evening repeat may still arrive, in minutes. */
const REPEAT_LATE_MIN = 60;
const SEND_TIMEOUT_MS = 10000;
const DB_TRIES = 3;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** One broken record must not silence the others. */
function eachRecord(list, fn) {
  for (const x of Array.isArray(list) ? list : []) {
    try { fn(x); } catch (e) { console.error('record skipped', e?.message); }
  }
}

function localNow(tz, now) {
  let fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
    });
  } catch {
    return localNow('UTC', now);
  }
  const p = Object.fromEntries(fmt.formatToParts(now).map(x => [x.type, x.value]));
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    minutes: (+p.hour % 24) * 60 + +p.minute,
    weekday: WEEKDAYS.indexOf(p.weekday),
  };
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin = t => (HHMM.test(t || '') ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);

function slotsFor(h, local) {
  const r = typeof h.remind === 'string' ? { times: [h.remind] } : h.remind;
  if (!r || typeof r !== 'object') return [];
  if (r.from && local.day < r.from) return [];
  if (r.to && local.day > r.to) return [];
  if (Array.isArray(r.days) && r.days.length && !r.days.includes(local.weekday)) return [];
  const target = Math.max(1, h.target || 1);
  const per = Math.max(1, Math.min(target, parseInt(h.step) || 1));
  const n = Math.ceil(target / per);
  const a = toMin(r.spread?.from), b = toMin(r.spread?.to);
  if (n > 1 && a != null && b != null && b > a) {
    return Array.from({ length: n }, (_, i) => ({
      at: Math.round(a + (b - a) * i / (n - 1)), need: Math.min(target, (i + 1) * per), kind: 'spread',
    }));
  }
  const step = [15, 30, 60].includes(r.repeat) ? r.repeat : 0;
  const repeats = step ? Math.max(1, Math.min(3, parseInt(r.repeatN) || 1)) : 0;
  const out = [];
  for (const t of Array.isArray(r.times) ? r.times : []) {
    const m = toMin(t);
    if (m == null) continue;
    out.push({ at: m, need: target, kind: 'time' });
    for (let k = 1; k <= repeats; k++) if (m + k * step < 1440) out.push({ at: m + k * step, need: target, kind: 'repeat' });
  }
  return out;
}

const DAY_MS = 864e5;
const keyDate = k => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)));
const dateKey = d => d.toISOString().slice(0, 10);
const shiftKey = (k, n) => dateKey(new Date(keyDate(k).getTime() + n * DAY_MS));
const weekdayOf = k => (keyDate(k).getUTCDay() + 6) % 7;
const mondayOf = k => shiftKey(k, -weekdayOf(k));

function goodSchedule(s, h) {
  if (!s || typeof s !== 'object') return null;
  const days = Array.isArray(s.days) && s.days.length > 0;
  switch (s.type) {
    case 'daily': return s;
    case 'weekdays': return days ? s : null;
    case 'perWeek': return s.times >= 1 ? s : null;
    case 'monthly': return Number.isInteger(s.dom) ? s : null;
    case 'everyNWeeks': {
      const anchor = [s.anchor, h.created].find(k => DATE_RE.test(k || ''));
      return days && s.every >= 1 && anchor ? { ...s, anchor } : null;
    }
  }
  return null;
}

function scheduleOf(h) {
  const days = Array.isArray(h.days) && h.days.length && h.days.length < 7 ? h.days : null;
  const s = goodSchedule(h.schedule, h);
  if (s && (s.type === 'weekdays' ? String(s.days) === String(days) : !days)) return s;
  return days ? { type: 'weekdays', days } : { type: 'daily' };
}
function scheduleOn(h, k) {
  const gs = Array.isArray(h.goals) ? h.goals : [];
  let i = gs.findIndex(g => k <= g.until);
  if (i >= 0) for (; i < gs.length; i++) {
    const s = goodSchedule(gs[i].sched, h);
    if (s) return s;
  }
  return scheduleOf(h);
}
const goalOn = (h, k) => (Array.isArray(h.goals) ? h.goals : []).find(g => k <= g.until) || h;
const targetOn = (h, k) => Math.max(1, goalOn(h, k).target || 1);
const inLife = (h, k) => !(h.created && k < h.created) && !(h.archived && k > h.archived);

function schedDue(sc, k) {
  const wd = weekdayOf(k);
  switch (sc.type) {
    case 'weekdays': return sc.days.includes(wd);
    case 'everyNWeeks': {
      const w = Math.round((keyDate(mondayOf(k)) - keyDate(mondayOf(sc.anchor))) / (7 * DAY_MS));
      return ((w % sc.every) + sc.every) % sc.every === 0 && sc.days.includes(wd);
    }
    case 'monthly': {
      const last = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
      return +k.slice(8, 10) === Math.min(sc.dom, last);
    }
    default: return true;
  }
}

function weekLeft(h, log, today) {
  const sc = scheduleOn(h, today), ws = mondayOf(today);
  let quota = 0, done = 0;
  for (let i = 0; i < 7; i++) {
    const k = shiftKey(ws, i);
    if (!inLife(h, k)) continue;
    quota++;
    if (k <= today && (log[k]?.[h.id] || 0) >= targetOn(h, k)) done++;
  }
  return Math.max(0, Math.min(sc.times, quota) - done);
}

const isAnyDayOfMonth = sc => sc.type === 'monthly' && !sc.dom;

function monthDone(h, log, today) {
  for (let k = today.slice(0, 8) + '01'; k <= today; k = shiftKey(k, 1)) {
    if (inLife(h, k) && (log[k]?.[h.id] || 0) >= targetOn(h, k)) return true;
  }
  return false;
}

function pendingToday(data, day) {
  const log = data?.log || {}, skip = data?.skip?.[day] || {}, out = [];
  eachRecord(data?.habits, h => {
    // Abstinence has nothing to do: a clean day is already done, and a slip cannot be made up for.
    if (!h || !h.id || h.archived || h.stat === true || h.abstain === true || !inLife(h, day) || skip[h.id]) return;
    const sc = scheduleOn(h, day), done = log[day]?.[h.id] || 0;
    const due = sc.type === 'perWeek' ? done > 0 || weekLeft(h, log, day) > 0
      : isAnyDayOfMonth(sc) ? done > 0 || !monthDone(h, log, day)
      : schedDue(sc, day);
    if (!due) return;
    const g = goalOn(h, day), target = targetOn(h, day);
    if (done >= target) return;
    out.push({ id: h.id, name: h.name, unit: g.unit || '', done, target, private: h.private === true });
  });
  return out;
}

// Keep the original calendar day for schedules, completion checks and push_log keys.
function reminderDays(tz, now) {
  const local = localNow(tz, now);
  if (local.minutes >= WINDOW_MIN - 1) return [local];
  const prev = localNow(tz, new Date(now.getTime() - (WINDOW_MIN - 1) * 60000));
  if (prev.day === local.day) return [local];
  return [local, { ...prev, minutes: prev.minutes + WINDOW_MIN - 1 }];
}

function dueReminders(data, tz, now) {
  return reminderDays(tz, now).flatMap(local => habitsDueOn(data, local));
}

function habitsDueOn(data, local) {
  const pending = new Map(pendingToday(data, local.day).map(p => [p.id, p]));
  const out = [];
  eachRecord(data?.habits, raw => {
    const p = pending.get(raw?.id);
    if (!p || !raw.remind) return;
    const h = { ...raw, target: p.target, step: goalOn(raw, local.day).step, unit: p.unit };
    const done = p.done, target = p.target;
    const due = slotsFor(h, local)
      .filter(s => local.minutes >= s.at && local.minutes - s.at < WINDOW_MIN && done < s.need)
      .sort((x, y) => x.at - y.at);
    if (!due.length) return;
    const slot = due[due.length - 1];
    out.push({ ...h, target, done, left: target - done, day: local.day, slot, slotKeys: due.map(s => `${h.id}#${s.at}`) });
  });
  return out;
}

function isSealed(data) {
  return !!(data && data.sealed === true && data.v === 1 && typeof data.iv === 'string' && typeof data.ct === 'string');
}

function payloadFor(all) {
  const habits = all.filter(h => h.private !== true);
  if (!habits.length) return { title: 'Трекер привычек', body: 'Пора заглянуть в приложение', tag: 'habit-private', ids: [] };
  if (habits.length === 1) {
    const h = habits[0], unit = h.unit ? ' ' + h.unit : '';
    const body = h.slot.kind === 'spread'
      ? `По плану к этому времени — ${h.slot.need} из ${h.target}${unit}, отмечено ${h.done}`
      : h.slot.kind === 'repeat'
        ? `Напоминаю ещё раз: привычка пока не отмечена${h.target > 1 ? ` — осталось ${h.left} из ${h.target}${unit}` : ''}`
        : `Пора выполнить привычку${h.target > 1 ? ` — осталось ${h.left} из ${h.target}${unit}` : ''}`;
    return { title: h.name, body, tag: 'habit-' + h.id, ids: [h.id], on: h.day };
  }
  return {
    title: `Ждут привычки: ${habits.length}`,
    body: habits.map(h => h.name).join(', '),
    tag: 'habits-' + habits[0].day,
    ids: habits.map(h => h.id),
  };
}

const SMART_TAG = 'habit-smart';
const SMART_KEYS = { evening: 'smart:evening', repeat: 'smart:repeat' };

function smartCfg(v) {
  const t = (x, d) => (HHMM.test(x || '') ? x : d);
  const q = Array.isArray(v?.quiet) ? v.quiet : [];
  return { on: v?.on === true, at: t(v?.at, '21:00'), repeat: [30, 60, 120].includes(v?.repeat) ? v.repeat : 0, quiet: [t(q[0], '23:00'), t(q[1], '08:00')] };
}

function inQuiet(min, quiet) {
  const a = toMin(quiet[0]), b = toMin(quiet[1]);
  if (a == null || b == null || a === b) return false;
  return a < b ? min >= a && min < b : min >= a || min < b;
}

function ruPlural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  return m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}

function scheduledDay(cfg, tz, now) {
  const [today, prev] = reminderDays(tz, now);
  return prev && prev.minutes - toMin(cfg.at) < WINDOW_MIN ? prev : today;
}

/** `sent` and `before` say what was sent for the current day and for the previous one. */
function smartDue(data, tz, now, sent = {}, lastSeen = null, before = {}) {
  const cfg = smartCfg(data?.smart);
  if (!cfg.on) return null;
  const local = scheduledDay(cfg, tz, now);
  if (inQuiet(local.minutes % 1440, cfg.quiet)) return null;
  /** Minutes since the repeat became due; negative when it must not be sent. */
  const repeatLate = log => {
    if (!cfg.repeat || !log.evening || log.repeat) return -1;
    const at = new Date(log.evening).getTime(), seen = lastSeen ? new Date(lastSeen).getTime() : 0;
    return seen > at ? -1 : (now.getTime() - at) / 60000 - cfg.repeat;
  };
  const at = toMin(cfg.at), late = repeatLate(before);
  let kind = null, day = local.day;
  if (!sent.evening && local.minutes >= at && local.minutes - at < WINDOW_MIN) kind = 'evening';
  else if (repeatLate(sent) >= 0) kind = 'repeat';
  else if (late >= 0 && late < REPEAT_LATE_MIN) {
    kind = 'repeat';
    day = shiftKey(day, -1);
  }
  if (!kind) return null;
  const list = pendingToday(data, day);
  return list.length ? { kind, key: SMART_KEYS[kind], day, list } : null;
}

// A late notification must never mark today's habit from yesterday's prompt.
function habitMessages(fresh, smart, today) {
  const messages = [];
  for (const day of new Set([...fresh.map(h => h.day), ...(smart ? [smart.day] : [])])) {
    const msg = smart?.day === day ? smartPayload(smart.list) : payloadFor(fresh.filter(h => h.day === day));
    if (day !== today) {
      msg.title = 'За вчера · ' + msg.title;
      msg.tag += '-' + day;
      msg.ids = [];
      if (!msg.smart) msg.body = 'Проверьте вчерашние отметки в приложении';
    }
    messages.push(msg);
  }
  return messages;
}

function smartPayload(list) {
  const vis = list.filter(h => !h.private);
  const base = { tag: SMART_TAG, smart: true, ids: vis.map(h => h.id) };
  if (!vis.length) return { ...base, title: 'Трекер привычек', body: 'Пора заглянуть в приложение' };
  const n = vis.length;
  const unit = h => (h.unit ? ' ' + h.unit : '');
  const partial = h => h.target > 1 && h.done > 0;
  const title = `${ruPlural(n, 'Осталась', 'Осталось', 'Осталось')} ${n === 1 ? 'одна' : n} ${ruPlural(n, 'привычка', 'привычки', 'привычек')}`;
  if (n === 1) {
    const h = vis[0];
    return { ...base, title, body: partial(h) ? `${h.name}: ${h.done} из ${h.target}${unit(h)}, осталось ${h.target - h.done}` : h.name };
  }
  if (n <= 3) return { ...base, title, body: vis.map(h => (partial(h) ? `${h.name} (${h.done} из ${h.target}${unit(h)})` : h.name)).join(', ') };
  return { ...base, title, body: 'Загляните в приложение' };
}

const GOAL_TAG = 'habit-goals';
const GOAL_DAYS = { 3: 'd3', 1: 'd1', 0: 'd0' };
const MAX_COUNT = 100000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function goalRemindCfg(v) {
  const o = v && typeof v === 'object' ? v : {};
  return { on: o.on !== false, at: HHMM.test(o.at || '') ? o.at : '10:00' };
}

const daysBetween = (a, b) => Math.round((keyDate(a).getTime() - keyDate(b).getTime()) / DAY_MS);

function habitFact(h, data, from, to) {
  const log = data?.log || {}, skip = data?.skip || {};
  let sum = 0;
  for (let k = h.created && from < h.created ? h.created : from; k <= to; k = shiftKey(k, 1)) {
    if (!inLife(h, k) || skip[k]?.[h.id]) continue;
    const c = Math.min(MAX_COUNT, Math.max(0, Math.floor(log[k]?.[h.id] || 0)));
    if (!c) continue;
    const sc = scheduleOn(h, k);
    if (sc.type === 'perWeek' || isAnyDayOfMonth(sc) || schedDue(sc, k)) sum += c;
  }
  return sum;
}

function goalNumbers(g, data, today) {
  const span = daysBetween(g.due, g.start), expected = span <= 0 ? 1 : Math.max(0, Math.min(1, daysBetween(today, g.start) / span));
  const ids = Array.isArray(g.habitIds) ? g.habitIds : [];
  const hs = ids.map(id => (data?.habits || []).find(h => h && h.id === id)).filter(Boolean);
  const okAuto = h => h && h.stat !== true && h.abstain !== true && (h.private !== true || g.private === true);
  const auto = g.volume?.auto && ids.length === 1 && hs.length === 1 && okAuto(hs[0]) ? hs[0] : null;
  let done = 0, total = 0, unit = '', kind = 'time';
  if (g.volume && g.volume.total > 0) {
    kind = 'volume';
    total = g.volume.total;
    done = auto ? (g.start > today ? 0 : habitFact(auto, data, g.start, today)) : Math.max(0, Number(g.volume.done) || 0);
    unit = (auto ? auto.unit : g.volume.unit) || '';
  } else if (Array.isArray(g.steps) && g.steps.length) {
    kind = 'steps';
    total = g.steps.length;
    done = g.steps.filter(x => x && x.done).length;
  }
  const left = daysBetween(g.due, today);
  const fraction = total ? Math.min(1, done / total) : expected;
  const behind = kind !== 'time' && fraction < expected - 0.1 - 1e-9 ? Math.max(1, Math.ceil(expected * total - done - 1e-9)) : 0;
  const rest = total - done;
  const pace = kind === 'volume' && rest > 0 ? Math.ceil(rest / Math.max(left, 1) - 1e-9) : 0;
  return { kind, left, behind, pace, unit };
}

function goalReminders(data, tz, now, sent = {}) {
  const cfg = goalRemindCfg(data?.goalRemind);
  if (!cfg.on) return [];
  const local = scheduledDay(cfg, tz, now);
  if (local.minutes < toMin(cfg.at)) return [];
  const today = local.minutes >= 1440 ? localNow(tz, now).day : local.day;
  const out = [];
  eachRecord(data?.goals, g => {
    if (!g || typeof g.id !== 'string' || g.status !== 'active' || !DATE_RE.test(g.due || '')) return;
    const left = daysBetween(g.due, local.day), type = GOAL_DAYS[left];
    if (!type) return;
    const key = 'goal:' + g.id;
    if (sent[key]) return;
    const start = DATE_RE.test(g.start || '') && g.start <= g.due ? g.start : g.due;
    out.push({ key, type, day: local.day, title: String(g.title || 'Цель'), private: g.private === true, ...goalNumbers({ ...g, start }, data, today) });
  });
  return out;
}

function goalText(r) {
  if (r.left < 0) return 'Вчера истёк срок цели «' + r.title + '».';
  const unit = r.unit ? ' ' + r.unit : '';
  let t = r.left === 0 ? `Сегодня последний день срока цели «${r.title}».` : `До срока цели «${r.title}» ${ruPlural(r.left, 'остался', 'осталось', 'осталось')} ${r.left} ${ruPlural(r.left, 'день', 'дня', 'дней')}.`;
  if (r.pace) t += ` Нужно ${r.pace}${unit} в день.`;
  if (r.behind) t += ` Отстаёте на ${r.behind}${r.kind === 'steps' ? ' ' + ruPlural(r.behind, 'шаг', 'шага', 'шагов') : unit}.`;
  return t;
}

function goalPayload(list) {
  const vis = list.filter(g => !g.private);
  const base = { tag: GOAL_TAG, goal: true, ids: [] };
  if (!vis.length) return { ...base, title: 'Трекер привычек', body: 'Пора заглянуть в приложение' };
  return { ...base, title: vis.length === 1 ? 'Срок цели' : 'Сроки целей', body: vis.map(goalText).join(' ') };
}

const TASK_BEFORE_MAX = 43200;
const TASK_REMINDS_MAX = 5;
const TASK_ABS_DAYS = 30;
const TASK_ABS_RE = /^(\d{1,2})@([01]\d|2[0-3]):([0-5]\d)$/;
const isTaskBefore = v => Number.isInteger(v) && v >= 0 && v <= TASK_BEFORE_MAX;
const isTaskAbs = v => typeof v === 'string' && TASK_ABS_RE.test(v) && +v.split('@')[0] <= TASK_ABS_DAYS;

function taskRemindList(t) {
  if (Array.isArray(t?.reminds)) return t.reminds.slice(0, TASK_REMINDS_MAX);
  return t?.remind === undefined ? [] : [t.remind];
}

function taskFireAt(t, r = taskRemindList(t)[0]) {
  if (!DATE_RE.test(t?.date || '')) return null;
  let min;
  if (isTaskBefore(r)) {
    const at = toMin(t.time);
    if (at == null) return null;
    min = at - r;
  } else if (isTaskAbs(r)) {
    const [d, hm] = r.split('@');
    min = toMin(hm) - +d * 1440;
  } else return null;
  let day = t.date;
  while (min < 0) { day = shiftKey(day, -1); min += 1440; }
  return { day, min };
}

function taskReminders(data, tz, now) {
  const days = reminderDays(tz, now);
  return days.flatMap(local => tasksDueOn(data, local, days[0]));
}

function tasksDueOn(data, local, current) {
  const out = [];
  eachRecord(data?.tasks, t => {
    if (!t || typeof t.id !== 'string' || t.done === true || t.archivedAt) return;
    const keys = [];
    let first = null;
    for (const r of taskRemindList(t)) {
      const fire = taskFireAt(t, r);
      if (!fire || fire.day !== local.day || local.minutes < fire.min || local.minutes - fire.min >= WINDOW_MIN) continue;
      const k = `task:${t.id}#${t.date}#${t.time ?? ''}#${r}`;
      if (!first || fire.min > first.fire.min) { first = { r, fire }; keys.unshift(k); } else keys.push(k);
    }
    if (!first) return;
    const at = toMin(t.time), days = daysBetween(t.date, current.day);
    const left = at == null ? null : days * 1440 + at - current.minutes;
    out.push({ id: t.id, text: String(t.text || 'Задача'), time: t.time ?? null, remind: left, days, date: t.date, day: local.day, private: t.private === true, key: keys[0], keys });
  });
  return out;
}

function taskInterval(m) {
  const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), min = m % 60;
  const parts = [[d, 'день', 'дня', 'дней'], [h, 'час', 'часа', 'часов'], [min, 'минуту', 'минуты', 'минут']].filter(x => x[0]);
  if (parts.length === 1 && parts[0][0] === 1) return parts[0][1];
  return parts.map(([n, one, few, many]) => `${n} ${ruPlural(n, one, few, many)}`).join(' ');
}

function taskBody(r) {
  if (r.time == null || r.remind == null) {
    const d = r.days || 0;
    if (d < 0) return 'Вчера';
    if (!d) return 'Сегодня';
    if (d === 1) return 'Завтра';
    return `Через ${d} ${ruPlural(d, 'день', 'дня', 'дней')}`;
  }
  if (r.remind <= 0) return 'Пора сделать';
  if (r.remind === 1440) return `Завтра в ${r.time}`;
  return `Через ${taskInterval(r.remind)}, в ${r.time}`;
}

function taskPayload(list) {
  const vis = list.filter(r => !r.private);
  if (!vis.length) return { title: 'Трекер привычек', body: 'Пора заглянуть в приложение', tag: 'task-private', task: true, ids: [] };
  if (vis.length === 1) return { title: vis[0].text, body: taskBody(vis[0]), tag: 'task-' + vis[0].id, task: true, ids: ['task:' + vis[0].id], on: vis[0].date };
  return { title: `Задачи: ${vis.length}`, body: vis.map(r => r.text).join(', '), tag: 'tasks-' + vis[0].day, task: true, ids: [] };
}

const DUE_REMIND_HOUR = 9;
const DUE_BEFORE = [0, 1, 3];

function taskDueReminders(data, tz, now) {
  const local = localNow(tz, now), out = [], at = DUE_REMIND_HOUR * 60;
  if (local.minutes < at || local.minutes - at >= WINDOW_MIN) return out;
  eachRecord(data?.tasks, t => {
    if (!t || typeof t.id !== 'string' || t.done === true || t.archivedAt) return;
    if (!DATE_RE.test(t.due || '') || !DUE_BEFORE.includes(t.dueRemind)) return;
    if (shiftKey(t.due, -t.dueRemind) !== local.day) return;
    out.push({ id: t.id, text: String(t.text || 'Задача'), before: t.dueRemind, due: t.due, date: t.date, day: local.day, private: t.private === true, key: `task-due:${t.id}#${t.due}#${t.dueRemind}` });
  });
  return out;
}

function dueTitle(r) {
  if (!r.before) return `Срок задачи: ${r.text}`;
  return `Срок через ${r.before} ${ruPlural(r.before, 'день', 'дня', 'дней')}: ${r.text}`;
}

function duePayload(list) {
  const vis = list.filter(r => !r.private);
  if (!vis.length) return { title: 'Трекер привычек', body: 'Пора заглянуть в приложение', tag: 'task-private', task: true, ids: [] };
  if (vis.length === 1) return { title: dueTitle(vis[0]), body: vis[0].before ? 'Напоминание о сроке' : 'Сегодня последний день', tag: 'task-due-' + vis[0].id, task: true, ids: ['task:' + vis[0].id], on: vis[0].date };
  return { title: `Сроки задач: ${vis.length}`, body: vis.map(r => r.text).join(', '), tag: 'tasks-due-' + vis[0].day, task: true, ids: [] };
}

/** Keys to drop from push_log: a kind that never reached a live subscription. */
function logsToDrop(parts) {
  const out = [];
  for (const p of parts || []) {
    if (!p || p.delivered || !p.failed) continue;
    for (const k of p.keys || []) if (k) out.push({ habit_id: k, day: p.day });
  }
  return out;
}

function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const DUPLICATE = '23505';
/** Repeats a database call that failed for a short time. A duplicate key is an answer, not a failure. */
async function dbTry(run) {
  let res;
  for (let i = 0; i < DB_TRIES; i++) {
    if (i) await new Promise(r => setTimeout(r, 100 * i));
    res = await run();
    if (!res.error || res.error.code === DUPLICATE) return res;
  }
  console.error('database error', res.error.code, res.error.message);
  return res;
}

/** Finds, records and sends everything that is due for one user. */
async function remindUser({ db, push, row, subs, now, summary }) {
  const user_id = row.user_id, data = row.data;
  // Sealed B1 snapshot: server cannot read habits/reminders → skip push (no plaintext schedule).
  if (isSealed(data)) return;
  const latestSub = [...subs].sort((a, b) => String(b.last_seen).localeCompare(String(a.last_seen)))[0];
  const tz = latestSub.tz || 'UTC';
  const logged = async (columns, days, keys) => {
    const res = await dbTry(() => db.from('push_log').select(columns).eq('user_id', user_id).in('day', days).in('habit_id', keys));
    if (res.error) summary.errors++;
    return res.data || [];
  };
  /** True when this run is the one that must send the reminder. The first key decides, the rest are only stored. */
  const claim = async (keys, day) => {
    const [first, ...rest] = keys.map(habit_id => ({ user_id, habit_id, day }));
    const { error } = await dbTry(() => db.from('push_log').insert(first));
    if (error && error.code !== DUPLICATE) summary.errors++;
    if (error) return false;
    if (rest.length) await dbTry(() => db.from('push_log').upsert(rest, { onConflict: 'user_id,habit_id,day', ignoreDuplicates: true }));
    return true;
  };

  // Everything is calculated before the first record, so a failure here loses nothing.
  let smart = null;
  const cfg = smartCfg(data?.smart);
  if (cfg.on) {
    const day = scheduledDay(cfg, tz, now).day, before = shiftKey(day, -1), sent = { [day]: {}, [before]: {} };
    for (const l of await logged('habit_id, day, sent_at', [day, before], Object.values(SMART_KEYS))) {
      sent[l.day][l.habit_id === SMART_KEYS.evening ? 'evening' : 'repeat'] = l.sent_at;
    }
    smart = smartDue(data, tz, now, sent[day], latestSub.last_seen, sent[before]);
  }
  const due = dueReminders(data, tz, now), dueTasks = taskReminders(data, tz, now), dueDates = taskDueReminders(data, tz, now);
  let dueGoals = goalReminders(data, tz, now);
  if (dueGoals.length) {
    const sent = new Set((await logged('habit_id', [dueGoals[0].day], dueGoals.map(g => g.key))).map(l => l.habit_id));
    dueGoals = dueGoals.filter(g => !sent.has(g.key));
  }

  if (smart && !await claim([smart.key], smart.day)) smart = null;
  const claimed = async (list, keysOf) => {
    const out = [];
    for (const x of list) if (await claim(keysOf(x), x.day)) out.push(x);
    return out;
  };
  const fresh = await claimed(due, h => [...h.slotKeys].reverse());
  const goals = await claimed(dueGoals, g => [g.key]);
  const tasks = await claimed(dueTasks, t => t.keys);
  const dues = await claimed(dueDates, t => [t.key]);
  if (!fresh.length && !smart && !goals.length && !tasks.length && !dues.length) return;

  summary.notified++;
  if (smart) summary[smart.kind === 'evening' ? 'smart' : 'repeat']++;
  summary.goals += goals.length;
  summary.tasks += tasks.length + dues.length;
  const parts = [], add = (keys, day, msg) => parts.push({ keys, day, body: JSON.stringify({ ...msg, url: './' }), delivered: false, failed: false });
  const habitDays = [...new Set([...fresh.map(h => h.day), ...(smart ? [smart.day] : [])])];
  const habitMsgs = habitMessages(fresh, smart, localNow(tz, now).day);
  habitDays.forEach((day, i) => add([
    ...fresh.filter(h => h.day === day).flatMap(h => h.slotKeys),
    ...(smart?.day === day ? [smart.key] : []),
  ], day, habitMsgs[i]));
  if (goals.length) add(goals.map(g => g.key), goals[0].day, goalPayload(goals));
  if (tasks.length) add(tasks.flatMap(t => t.keys), tasks[0].day, taskPayload(tasks));
  if (dues.length) add(dues.map(t => t.key), dues[0].day, duePayload(dues));

  for (const s of subs) {
    for (const part of parts) {
      try {
        await push.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, part.body, { TTL: 3600, urgency: 'high', timeout: SEND_TIMEOUT_MS });
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
          summary.removed++;
          break;
        }
        summary.failed++;
        part.failed = true;
        console.error('push failed', err?.statusCode, err?.body || err?.message);
        continue;
      }
      summary.sent++;
      part.delivered = true;
      await db.from('push_subscriptions').update({ last_ok: new Date().toISOString() }).eq('endpoint', s.endpoint);
    }
  }
  for (const drop of logsToDrop(parts)) {
    await dbTry(() => db.from('push_log').delete().eq('user_id', user_id).eq('day', drop.day).eq('habit_id', drop.habit_id));
  }
}

if (typeof Deno !== 'undefined') {
  const env = k => Deno.env.get(k) ?? '';
  webpush.setVapidDetails(env('VAPID_SUBJECT') || 'https://f3indlich.github.io/habit-tracker/', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  const db = createClient(env('SUPABASE_URL'), env('SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  Deno.serve(async req => {
    if (!env('CRON_SECRET') || !safeEqual(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET'))) {
      return new Response('forbidden', { status: 403 });
    }
    const now = new Date();
    const { data: subs, error } = await dbTry(() => db.from('push_subscriptions').select('*'));
    if (error) return Response.json({ error: error.message }, { status: 500 });

    const byUser = new Map();
    for (const s of subs) (byUser.get(s.user_id) ?? byUser.set(s.user_id, []).get(s.user_id)).push(s);
    const users = [...byUser.keys()];
    const { data: rows, error: e2 } = users.length
      ? await dbTry(() => db.from('habit_data').select('user_id, data').in('user_id', users))
      : { data: [], error: null };
    if (e2) return Response.json({ error: e2.message }, { status: 500 });

    const summary = { users: users.length, notified: 0, smart: 0, repeat: 0, goals: 0, tasks: 0, sent: 0, removed: 0, failed: 0, errors: 0 };
    for (const row of rows) {
      try {
        await remindUser({ db, push: webpush, row, subs: byUser.get(row.user_id), now, summary });
      } catch (e) {
        // One user's failure must not leave the others without reminders.
        summary.errors++;
        console.error('user skipped', e?.message);
      }
    }

    const old = new Date(now.getTime() - 3 * 864e5).toISOString().slice(0, 10);
    await db.from('push_log').delete().lt('day', old);
    return Response.json(summary);
  });
}
