import { addDays, COLORS, HHMM, key, monday, parseKey, plural, todayKey, WEEKDAYS, weekday, withYear } from './core.js?v=1.1h';
import { mergeById, mergeFields, newId } from './goals.js?v=1.1h';
import { normRep, repGhosts } from './repeat.js?v=1.1h';

export const TASK_LIM = { text: 200, note: 1000, total: 1000, doneDays: 180, sub: 120, subs: 30, subsTotal: 3000, lists: 12, listName: 24, tags: 30, tagName: 24, tagsPer: 5, filters: 8, filterName: 24 };
export const newListId = () => newId('l');
export const newTagId = () => newId('g');
export const newFilterId = () => newId('f');
export const newSubId = () => newId('s');
export const newTaskId = () => newId('t');
export const PRIORITY = { 1: 'P1', 2: 'P2', 3: 'P3', 4: 'P4' };
export const isPriority = v => v === 1 || v === 2 || v === 3;
export const priorityOf = t => isPriority(t?.priority) ? t.priority : (t?.important === true ? 1 : 4);
export const priorityLabel = p => PRIORITY[p] || PRIORITY[4];
export const TASK_REMINDS = [[null, 'Нет'], [0, 'В срок'], [15, 'За 15 мин'], [60, 'За час'], [1440, 'За день']];
export const REMIND_MAX = 43200;
export const isRemind = v => Number.isInteger(v) && v >= 0 && v <= REMIND_MAX;
export const isPresetRemind = v => TASK_REMINDS.some(x => x[0] === v);
export function remindLabel(m) {
  if (m === 0) return 'В срок';
  if (m < 60) return `За ${m} мин`;
  if (m % 1440 === 0) return `За ${m / 1440} дн.`;
  if (m % 60 === 0) return `За ${m / 60} ч`;
  return `За ${Math.floor(m / 60)} ч ${m % 60} мин`;
}
export const REMIND_WINDOW = 7;
export const REMINDS_MAX = 5, REMIND_DAYS_MAX = 30;
const ABS_RE = /^(\d{1,2})@([01]\d|2[0-3]):([0-5]\d)$/;
export const isAbsRemind = v => typeof v === 'string' && ABS_RE.test(v) && +v.split('@')[0] <= REMIND_DAYS_MAX;
export const absRemind = (days, hhmm) => `${days}@${hhmm}`;
const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export function remindOffset(time, r) {
  if (isRemind(r)) return time && HHMM.test(time) ? toMin(time) - r : null;
  if (isAbsRemind(r)) { const [d, t] = r.split('@'); return toMin(t) - +d * 1440; }
  return null;
}
export function normReminds(list, time) {
  const seen = new Set(), out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const off = remindOffset(time, r);
    if (off == null || seen.has(off)) continue;
    seen.add(off);
    out.push([off, r]);
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, REMINDS_MAX).map(x => x[1]);
}
export const remindsOf = t => Array.isArray(t?.reminds) ? t.reminds : [];
export function remindAt(date, time, r) {
  const off = date ? remindOffset(time, r) : null;
  if (off == null) return null;
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, 0, off);
}
export function remindState(date, time, r, now = new Date()) {
  const fire = remindAt(date, time, r);
  if (!fire) return 'ok';
  const past = (now.getTime() - fire.getTime()) / 60000;
  return past < 0 ? 'ok' : past < REMIND_WINDOW ? 'soon' : 'missed';
}
export function remDay(k, today = todayKey()) {
  if (k === today) return 'Сегодня';
  if (k === tomorrowOf(today)) return 'Завтра';
  return `${WEEKDAYS[weekday(parseKey(k))]}, ${dayShort(k, today)}`;
}
export function remindText(date, time, r, today = todayKey()) {
  const at = remindAt(date, time, r);
  if (!at) return '';
  const s = `${remDay(key(at), today)}, ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return isRemind(r) ? `${s} · ${(TASK_REMINDS.find(x => x[0] === r)?.[1] || remindLabel(r)).toLowerCase()}` : s;
}

export const DUE_SOON_DAYS = 2;
export const DUE_REMIND_HOUR = 9;
export const DUE_REMINDS = [[null, 'Нет'], [0, 'В день срока'], [1, 'За день'], [3, 'За 3 дня']];
const DUE_REMIND_VALUES = [0, 1, 3];

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const isKey = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isDay = v => isKey(v) && key(parseKey(v)) === v;
export const daysBetween = (a, b) => Math.round((parseKey(a) - parseKey(b)) / 864e5);
const num = v => Number.isFinite(v) ? v : 0;

export function normSubs(list) {
  const seen = new Set(), out = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (!isObj(s)) continue;
    const text = String(s.text ?? '').trim().slice(0, TASK_LIM.sub);
    if (!text) continue;
    let id = typeof s.id === 'string' && s.id && s.id.length <= 40 ? s.id : '';
    if (!id || seen.has(id)) id = newSubId();
    seen.add(id);
    out.push({ id, text, done: s.done === true });
    if (out.length >= TASK_LIM.subs) break;
  }
  return out;
}
export const subStats = t => ({ done: (t.subs || []).filter(s => s.done).length, total: (t.subs || []).length });

function normTask(x, ids, today) {
  if (!isObj(x)) return null;
  const text = String(x.text ?? '').trim().slice(0, TASK_LIM.text);
  if (!text) return null;
  let id = typeof x.id === 'string' && x.id && x.id.length <= 40 ? x.id : '';
  if (!id || ids.has(id)) id = newTaskId();
  ids.add(id);
  const o = { id, text, done: x.done === true, createdAt: num(x.createdAt), updatedAt: num(x.updatedAt) };
  if (isKey(x.date)) o.date = x.date;
  if (o.date && typeof x.time === 'string' && HHMM.test(x.time)) o.time = x.time;
  const rs = o.date ? normReminds(Array.isArray(x.reminds) ? x.reminds : isRemind(x.remind) ? [x.remind] : [], o.time) : [];
  if (rs.length) o.reminds = rs;
  if (isDay(x.due)) o.due = x.due;
  const rep = o.date ? normRep(x.rep) : null;
  if (rep) o.rep = rep;
  if (Number.isInteger(x.doneCount) && x.doneCount > 0) o.doneCount = Math.min(x.doneCount, 100000);
  if (isDay(x.lastDone)) o.lastDone = x.lastDone;
  if (o.due && DUE_REMIND_VALUES.includes(x.dueRemind)) o.dueRemind = x.dueRemind;
  if (!o.date && !o.due && x.someday === true) o.someday = true;
  if (typeof x.note === 'string' && x.note.trim()) o.note = x.note.slice(0, TASK_LIM.note);
  const subs = normSubs(x.subs);
  if (subs.length) o.subs = subs;
  if (x.private === true) o.private = true;
  const pr = isPriority(x.priority) ? x.priority : (x.important === true ? 1 : null);
  if (pr) o.priority = pr;
  const tags = normTaskTagIds(x.tags);
  if (tags.length) o.tags = tags;
  if (Number.isFinite(x.ord)) o.ord = x.ord;
  if (typeof x.list === 'string' && x.list && x.list.length <= 40) o.list = x.list;
  if (o.done) o.doneAt = isKey(x.doneAt) ? x.doneAt : o.date && o.date < today ? o.date : today;
  else if (isKey(x.archivedAt)) o.archivedAt = x.archivedAt;
  return o;
}

export function normTasks(list, today = todayKey()) {
  const ids = new Set(), cutoff = key(addDays(parseKey(today), -TASK_LIM.doneDays));
  const out = (Array.isArray(list) ? list : []).map(x => normTask(x, ids, today)).filter(t => t && !(t.done && t.doneAt < cutoff));
  let extra = out.reduce((n, t) => n + (t.subs?.length || 0), 0) - TASK_LIM.subsTotal;
  for (let i = out.length - 1; i >= 0 && extra > 0; i--) {
    const t = out[i];
    if (!t.subs) continue;
    const cut = Math.min(extra, t.subs.length);
    t.subs = t.subs.slice(0, t.subs.length - cut);
    extra -= cut;
    if (!t.subs.length) delete t.subs;
  }
  if (out.length <= TASK_LIM.total) return out;
  const closedAt = t => t.doneAt || t.archivedAt;
  const active = out.filter(t => !t.done && !t.archivedAt).slice(0, TASK_LIM.total);
  const closed = out.filter(t => t.done || t.archivedAt).sort((a, b) => closedAt(a) < closedAt(b) ? 1 : closedAt(a) > closedAt(b) ? -1 : 0).slice(0, TASK_LIM.total - active.length);
  const keep = new Set([...active, ...closed]);
  return out.filter(t => keep.has(t));
}

export const INBOX = 'Входящие';
export const normInboxName = v => { const s = typeof v === 'string' ? v.trim().slice(0, TASK_LIM.listName) : ''; return s && s !== INBOX ? s : undefined; };
export function normTaskLists(list) {
  const ids = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id || x.id.length > 40 || ids.has(x.id)) continue;
    ids.add(x.id);
    out.push({ id: x.id, name: String(x.name ?? '').trim().slice(0, TASK_LIM.listName) || 'Список', color: COLORS.includes(x.color) ? x.color : COLORS[0], updatedAt: num(x.updatedAt) });
    if (out.length >= TASK_LIM.lists) break;
  }
  return out;
}
export const mergeTaskLists = (B = [], L = [], R = []) => mergeById(B || [], L || [], R || [], (b, l, r) => mergeFields(b, l, r, ['updatedAt']));
export const mergeTasks = (B = [], L = [], R = []) => mergeById(B || [], L || [], R || [], (b, l, r) => mergeFields(b, l, r, ['updatedAt']));

export function normTaskTagIds(list) {
  const seen = new Set(), out = [];
  for (const id of Array.isArray(list) ? list : []) {
    if (typeof id !== 'string' || !id || id.length > 40 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= TASK_LIM.tagsPer) break;
  }
  return out;
}
export function normTaskTags(list) {
  const ids = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id || x.id.length > 40 || ids.has(x.id)) continue;
    ids.add(x.id);
    out.push({ id: x.id, name: String(x.name ?? '').trim().slice(0, TASK_LIM.tagName) || 'Метка', color: COLORS.includes(x.color) ? x.color : COLORS[0], updatedAt: num(x.updatedAt) });
    if (out.length >= TASK_LIM.tags) break;
  }
  return out;
}
export const mergeTaskTags = (B = [], L = [], R = []) => mergeById(B || [], L || [], R || [], (b, l, r) => mergeFields(b, l, r, ['updatedAt']));

const FILTER_RULES = new Set(['overdue', 'today', 'nodate', 'hasDue', 'p1', 'p2', 'p3', 'rep', 'priv', 'imp']);
export function normFilterRules(list) {
  const seen = new Set(), out = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (typeof r !== 'string' || !r || seen.has(r)) continue;
    if (FILTER_RULES.has(r) || /^(list|tag):.{1,40}$/.test(r)) { seen.add(r); out.push(r); }
    if (out.length >= 12) break;
  }
  return out;
}
export function normTaskFilters(list) {
  const ids = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id || x.id.length > 40 || ids.has(x.id)) continue;
    const rules = normFilterRules(x.rules);
    if (!rules.length) continue;
    ids.add(x.id);
    out.push({ id: x.id, name: String(x.name ?? '').trim().slice(0, TASK_LIM.filterName) || 'Вид', rules, updatedAt: num(x.updatedAt), ...(COLORS.includes(x.color) ? { color: x.color } : {}) });
    if (out.length >= TASK_LIM.filters) break;
  }
  return out;
}
export const mergeTaskFilters = (B = [], L = [], R = []) => mergeById(B || [], L || [], R || [], (b, l, r) => mergeFields(b, l, r, ['updatedAt']));

export const effDay = t => t.date || t.due || null;
export const isOverdue = (t, today = todayKey()) => !t.done && !t.archivedAt && ((!!t.date && t.date < today) || (!!t.due && t.due < today));
export const overdueDay = (t, today = todayKey()) => t.date && t.date < today ? t.date : t.due;
export const dueIn = (t, today = todayKey()) => t.due ? daysBetween(t.due, today) : null;
export const dueSoon = (t, today = todayKey()) => !t.done && !t.archivedAt && !!t.due && !isOverdue(t, today) && dueIn(t, today) <= DUE_SOON_DAYS;
export function dueLabel(t, today = todayKey()) {
  const n = dueIn(t, today);
  if (n === null) return null;
  const text = n === 0 ? 'Срок сегодня' : n === 1 ? 'Срок завтра' : n === 2 ? 'Срок послезавтра' : n > 2 && n <= 7 ? `Срок через ${n} ${plural(n, 'день', 'дня', 'дней')}` : `Срок ${dayShort(t.due, today)}`;
  return { text, tone: n <= 0 ? 'late' : n <= 3 ? 'soon' : '' };
}
export const overdueText = (t, today = todayKey()) => t.date && t.date < today ? dayShort(t.date, today) : `срок ${dayShort(t.due, today)}`;

const byTime = (a, b) => a.time && b.time ? (a.time < b.time ? -1 : a.time > b.time ? 1 : 0) : a.time ? -1 : b.time ? 1 : 0;
export const orderOf = t => Number.isFinite(t.ord) ? t.ord : num(t.createdAt);
export const byDay = (a, b) => priorityOf(a) - priorityOf(b) || byTime(a, b) || orderOf(a) - orderOf(b);
const byKey = f => (a, b) => { const x = f(a) || '', y = f(b) || ''; return x < y ? -1 : x > y ? 1 : byDay(a, b); };
const byDate = byKey(effDay);

export function taskGroups(tasks = [], today = todayKey()) {
  const active = tasks.filter(t => !t.done && !t.archivedAt), done = tasks.filter(t => t.done);
  const rest = active.filter(t => !isOverdue(t, today)), soon = t => effDay(t) === today || dueSoon(t, today);
  return {
    overdue: active.filter(t => isOverdue(t, today)).sort(byKey(t => overdueDay(t, today))),
    today: [...rest.filter(soon).sort(byDate), ...done.filter(t => t.doneAt === today)],
    upcoming: rest.filter(t => effDay(t) && effDay(t) > today && !soon(t)).sort(byDate),
    nodate: rest.filter(t => !t.date && !t.due && !t.someday).sort(byDay),
    someday: rest.filter(t => !t.date && !t.due && t.someday).sort(byDay),
    done: done.sort((a, b) => a.doneAt < b.doneAt ? 1 : a.doneAt > b.doneAt ? -1 : num(b.updatedAt) - num(a.updatedAt)),
    archived: tasks.filter(t => !t.done && t.archivedAt).sort((a, b) => a.archivedAt < b.archivedAt ? 1 : a.archivedAt > b.archivedAt ? -1 : a.date < b.date ? 1 : a.date > b.date ? -1 : 0),
  };
}

export function dayTasks(tasks = [], k, today = todayKey()) {
  const onDay = t => !t.done && !t.archivedAt && (t.date === k || t.due === k);
  if (k > today) return tasks.filter(t => onDay(t) && !isOverdue(t, today)).sort(byDate);
  if (k < today) return [...tasks.filter(onDay).sort(byDate), ...tasks.filter(t => t.done && t.doneAt === k)];
  const g = taskGroups(tasks, today);
  return [...g.overdue, ...g.today];
}

export function ghostMarks(tasks, from, last, today = todayKey(), max = 60) {
  const out = {};
  let n = 0;
  for (const t of tasks) {
    if (!t.rep || t.done || t.archivedAt || !t.date) continue;
    for (const k of repGhosts(t.rep, t.date, last, today, max)) {
      if (k < from || n >= max) continue;
      out[k] = true;
      n++;
    }
  }
  return out;
}

export const SMART = [['imp', 'Приоритетные'], ['due', 'Со сроком'], ['rep', 'Повторяющиеся'], ['priv', 'Личные']];
export const SECTIONS = [['someday', 'Когда-нибудь'], ['done', 'Выполненные'], ['arch', 'Архив']];
export function matchFilterRules(t, rules = [], today = todayKey(), { unlocked = false } = {}) {
  if (!rules.length) return false;
  const act = !t.done && !t.archivedAt;
  for (const r of rules) {
    if (r === 'overdue') { if (!act || !isOverdue(t, today)) return false; }
    else if (r === 'today') { if (!act || !(effDay(t) === today || dueSoon(t, today))) return false; }
    else if (r === 'nodate') { if (!act || t.date || t.due || t.someday) return false; }
    else if (r === 'hasDue') { if (!act || !t.due) return false; }
    else if (r === 'p1' || r === 'p2' || r === 'p3') { if (!act || priorityOf(t) !== +r[1]) return false; }
    else if (r === 'imp') { if (!act || priorityOf(t) > 2) return false; }
    else if (r === 'rep') { if (!act || !t.rep) return false; }
    else if (r === 'priv') { if (!unlocked || !act || t.private !== true) return false; }
    else if (r.startsWith('list:')) { if (!act || t.list !== r.slice(5)) return false; }
    else if (r.startsWith('tag:')) { if (!act || !(t.tags || []).includes(r.slice(4))) return false; }
    else return false;
  }
  return true;
}
export function filterTasks(rules, tasks = [], today = todayKey(), opts = {}) {
  return tasks.filter(t => matchFilterRules(t, rules, today, opts)).sort(byDate);
}
export function smartFilter(id, tasks = [], today = todayKey(), { unlocked = false, filters = [] } = {}) {
  const list = unlocked ? tasks : tasks.filter(t => t.private !== true), act = t => !t.done && !t.archivedAt;
  if (id === 'someday' || id === 'done' || id === 'arch') { const g = taskGroups(list, today); return id === 'arch' ? g.archived : g[id]; }
  if (id === 'due') return list.filter(t => act(t) && t.due).sort(byKey(t => t.due));
  if (id === 'imp') return list.filter(t => act(t) && priorityOf(t) <= 2).sort(byDate);
  if (id === 'p1') return list.filter(t => act(t) && priorityOf(t) === 1).sort(byDate);
  if (id === 'overdue') return list.filter(t => act(t) && isOverdue(t, today)).sort(byKey(t => overdueDay(t, today)));
  if (id === 'nodate') return list.filter(t => act(t) && !t.date && !t.due && !t.someday).sort(byDay);
  if (id === 'rep') return list.filter(t => act(t) && t.rep).sort(byDate);
  if (id === 'priv') return unlocked ? list.filter(t => act(t) && t.private === true).sort(byDate) : [];
  if (typeof id === 'string' && id.startsWith('f:')) {
    const f = filters.find(x => x.id === id.slice(2));
    return f ? filterTasks(f.rules, list, today, { unlocked }) : [];
  }
  return [];
}
/** One pass: counts for SMART chips and custom filter views. */
export function countSmartViews(tasks = [], today = todayKey(), { unlocked = false, filters = [] } = {}) {
  const list = unlocked ? tasks : tasks.filter(t => t.private !== true);
  const out = Object.create(null);
  for (const [id] of SMART) out[id] = 0;
  for (const f of filters) out['f:' + f.id] = 0;
  for (const t of list) {
    if (t.done || t.archivedAt) continue;
    if (priorityOf(t) <= 2) out.imp++;
    if (t.due) out.due++;
    if (t.rep) out.rep++;
    if (unlocked && t.private === true) out.priv++;
    for (const f of filters) {
      if (matchFilterRules(t, f.rules, today, { unlocked })) out['f:' + f.id]++;
    }
  }
  return out;
}

export function dayMarks(tasks = [], today = todayKey()) {
  const out = {};
  for (const t of tasks) {
    const e = effDay(t);
    if (t.done || t.archivedAt || !e) continue;
    const m = out[e] ??= { n: 0, late: false };
    m.n++;
    if (!(m.l ??= []).includes(t.list || '')) m.l.push(t.list || '');
    if (e < today) m.late = true;
    if (t.due) (out[t.due] ??= { n: 0, late: false }).due = true;
    if (isOverdue(t, today)) (out[today] ??= { n: 0, late: false }).late = true;
  }
  return out;
}

export const pendingToday = (tasks = [], today = todayKey()) => tasks.filter(t => !t.done && !t.archivedAt && (isOverdue(t, today) || effDay(t) === today || dueSoon(t, today))).length;

export function dayShort(k, today = todayKey()) {
  const d = parseKey(k), s = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  return d.getFullYear() === parseKey(today).getFullYear() ? s : `${s} ${d.getFullYear()} г.`;
}
export function dayLong(k, today = todayKey()) {
  const d = parseKey(k), s = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  return d.getFullYear() === parseKey(today).getFullYear() ? s : withYear(`${s} ${d.getFullYear()}`);
}
export function taskWhen(k, today = todayKey()) {
  if (k === today) return 'Сегодня';
  if (k === key(addDays(parseKey(today), 1))) return `Завтра, ${dayShort(k, today)}`;
  if (k > today) return `${WEEKDAYS[weekday(parseKey(k))]}, ${dayShort(k, today)}`;
  return dayShort(k, today);
}
export function doneHeading(k, today = todayKey()) {
  if (k === today) return 'Сегодня';
  if (k === key(addDays(parseKey(today), -1))) return `Вчера, ${dayLong(k, today)}`;
  return dayLong(k, today);
}
export const nextMonday = (today = todayKey()) => key(addDays(monday(parseKey(today)), 7));
export const nextWeekend = (today = todayKey()) => { const d = parseKey(today), w = weekday(d); return key(addDays(d, w >= 5 ? 7 - w + 5 : 5 - w)); };
export const SOMEDAY = 'someday';
export function moveLabel(v, today = todayKey()) {
  if (v === SOMEDAY) return 'Когда-нибудь';
  if (!v) return 'Без даты';
  if (v === today) return 'на сегодня';
  if (v === tomorrowOf(today)) return 'на завтра';
  return `на ${WEEKDAYS[weekday(parseKey(v))].toLowerCase()}, ${dayShort(v, today)}`;
}
export const tomorrowOf = (today = todayKey()) => key(addDays(parseKey(today), 1));
export const monthEnd = (today = todayKey()) => { const d = parseKey(today); return key(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export function dueWhen(k, today = todayKey()) {
  if (k === today) return 'сегодня';
  if (k === tomorrowOf(today)) return 'завтра';
  return `${parseKey(k).toLocaleDateString('ru-RU', { weekday: 'long' })}, ${dayShort(k, today)}`;
}
