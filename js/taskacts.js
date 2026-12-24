import { $, addDays, isVivid, key, parseKey, plural, reducedMotion, todayKey } from './core.js?v=1.2a';
import { save } from './storage.js?v=1.2a';
import { askConfirm, toast } from './ui.js?v=1.2a';
import { paintTaskMarks, viewDate } from './render.js?v=1.2a';
import { sparks } from './fx.js?v=1.2a';
import { nextOccurrence } from './repeat.js?v=1.2a';
import { isPrivate, unlocked } from './privacy.js?v=1.2a';
import { daysBetween, dayShort, isOverdue, moveLabel, newSubId, newTaskId, orderOf, SOMEDAY, subStats, TASK_LIM } from './tasks.js?v=1.2a';
import { renderDayTasks, withoutPriv } from './tasksui.js?v=1.2a';
import { findTask, fresh, screenTasks, tasksOf } from './taskstate.js?v=1.2a';
import { closeRow } from './taskrows.js?v=1.2a';
import { pickDate } from './taskpick.js?v=1.2a';

export const doneDelay = { ms: 600 };
export const pendingDone = new Map();

export function touchTasks() {
  save();
  renderDayTasks();
  paintTaskMarks();
}

export function addTask(text, date, note = '', extra = {}) {
  text = text.trim().slice(0, TASK_LIM.text);
  if (!text) return null;
  const list = tasksOf();
  if (list.filter(t => !t.done && !t.archivedAt).length >= TASK_LIM.total) { toast(`Можно вести до ${TASK_LIM.total} задач`); return null; }
  const now = Date.now(), t = { id: newTaskId(), text, done: false, createdAt: now, updatedAt: now };
  if (date) t.date = date;
  if (note.trim()) t.note = note.slice(0, TASK_LIM.note);
  Object.assign(t, extra);
  list.push(t);
  touchTasks();
  return t;
}
const openTaskCount = (list = tasksOf()) => list.filter(t => !t.done && !t.archivedAt).length;
export function roomForCopies(n) {
  const list = tasksOf();
  if (openTaskCount(list) + n > TASK_LIM.total || list.length + n > TASK_LIM.total) {
    toast(`Можно вести до ${TASK_LIM.total} задач`);
    return false;
  }
  return n > 0;
}
function cloneTask(t) {
  const now = Date.now(), c = { id: newTaskId(), text: t.text, done: false, createdAt: now, updatedAt: now };
  if (t.date) c.date = t.date;
  if (t.time) c.time = t.time;
  if (t.reminds?.length) c.reminds = [...t.reminds];
  if (t.due) c.due = t.due;
  if (t.dueRemind != null) c.dueRemind = t.dueRemind;
  if (t.rep) c.rep = { ...t.rep, wd: t.rep.wd && [...t.rep.wd] };
  if (t.someday) c.someday = true;
  if (t.note) c.note = t.note;
  if (t.subs?.length) c.subs = t.subs.map(s => ({ id: newSubId(), text: s.text, done: false }));
  if (t.private) c.private = true;
  if (t.list) c.list = t.list;
  return c;
}
function insertCopy(t) {
  const list = tasksOf(), i = list.indexOf(t), c = cloneTask(t), next = list[i + 1];
  if (Number.isFinite(t.ord) || next && Number.isFinite(next.ord)) c.ord = (orderOf(t) + (next ? orderOf(next) : orderOf(t) + 2)) / 2;
  list.splice(i < 0 ? list.length : i + 1, 0, c);
  return c;
}
function dropCopies(ids) {
  const gone = new Set(ids), list = tasksOf();
  for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i].id)) list.splice(i, 1);
  touchTasks();
}
export function copyTask(t) {
  t = findTask(t?.id);
  if (!t || !roomForCopies(1)) return null;
  closeRow();
  const c = insertCopy(t);
  touchTasks();
  toast('Задача скопирована', () => dropCopies([c.id]));
  return c;
}
export function copyTasks(list) {
  list = list.map(t => findTask(t.id)).filter(Boolean);
  if (!roomForCopies(list.length)) return [];
  const copies = list.map(insertCopy);
  touchTasks();
  const n = copies.length;
  toast(n === 1 ? 'Задача скопирована' : `Скопировано: ${n} ${plural(n, 'задача', 'задачи', 'задач')}`, () => dropCopies(copies.map(c => c.id)));
  return copies;
}
export function completeRepeat(t, today = todayKey()) {
  const next = nextOccurrence(t.rep, t.date || today, today);
  if (!next || (t.rep.until && next > t.rep.until)) return null;
  const was = { date: t.date, due: t.due, subs: t.subs?.map(s => ({ ...s })), doneCount: t.doneCount, lastDone: t.lastDone, archivedAt: t.archivedAt };
  shiftTask(t, next);
  t.doneCount = (t.doneCount || 0) + 1;
  t.lastDone = today;
  touchTasks();
  toast(`Следующий раз: ${dayShort(next, today)}`, () => undoRepeat(t, was));
  return next;
}
export function shiftTask(t, next) {
  const by = t.date ? daysBetween(next, t.date) : 0;
  if (t.due) t.due = key(addDays(parseKey(t.due), by));
  t.date = next;
  if (t.subs) t.subs = t.subs.map(s => ({ ...s, done: false }));
  delete t.archivedAt;
  t.updatedAt = Date.now();
}
function undoRepeat(t, was) {
  t = findTask(t.id);
  if (!t) return;
  for (const k of ['date', 'due', 'subs', 'doneCount', 'lastDone', 'archivedAt']) { if (was[k] === undefined) delete t[k]; else t[k] = was[k]; }
  t.updatedAt = Date.now();
  touchTasks();
}
export function skipRepeat(t, today = todayKey()) {
  if (!t?.rep) return null;
  const next = nextOccurrence(t.rep, t.date || today, today);
  if (!next || (t.rep.until && next > t.rep.until)) {
    toast('Дальше по расписанию повторов нет');
    return null;
  }
  const was = { date: t.date, due: t.due, subs: t.subs?.map(s => ({ ...s })), doneCount: t.doneCount, lastDone: t.lastDone, archivedAt: t.archivedAt };
  shiftTask(t, next);
  touchTasks();
  toast(`Пропущено. Следующий раз: ${dayShort(next, today)}`, () => undoRepeat(t, was));
  return next;
}
function markPending(id, on) {
  for (const row of document.querySelectorAll(`.t-row[data-id="${CSS.escape(id)}"]`)) {
    row.classList.toggle('t-pend', on);
    const box = row.querySelector('.t-box');
    if (!box) continue;
    if (on) box.setAttribute('aria-checked', 'true');
    else box.setAttribute('aria-checked', findTask(id)?.done ? 'true' : 'false');
  }
}
function finishHome(t, from) {
  const was = t.done;
  toggleTask(t, from);
  if (was || !t.done) return;
  toast('Задача выполнена', () => { const cur = findTask(t.id); if (cur?.done) toggleTask(cur); });
}
function collapseHome(id, then) {
  const rows = [...$('dayTasks').querySelectorAll(`.t-row[data-id="${CSS.escape(id)}"]`)];
  if (reducedMotion || !rows.length || $('dayTasks').hidden) return then();
  let left = rows.length;
  for (const row of rows) {
    row.style.overflow = 'hidden';
    row.animate({ height: [row.offsetHeight + 'px', '0px'], opacity: [1, 0] }, { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }).onfinish = () => { if (!--left) then(); };
  }
}
export function tapDone(t, from) {
  if (pendingDone.has(t.id)) { clearTimeout(pendingDone.get(t.id)); pendingDone.delete(t.id); return markPending(t.id, false); }
  const home = !!from?.closest?.('#dayTasks') && key(viewDate) >= todayKey();
  if (t.done || !doneDelay.ms) return home ? finishHome(t, from) : toggleTask(t, from);
  markPending(t.id, true);
  if (from && !reducedMotion && isVivid()) sparks(from, 'var(--good)');
  navigator.vibrate?.(8);
  pendingDone.set(t.id, setTimeout(() => {
    const cur = findTask(t.id);
    if (!cur || cur.done) { pendingDone.delete(t.id); return markPending(t.id, false); }
    if (!home) { pendingDone.delete(t.id); return toggleTask(cur); }
    collapseHome(t.id, () => { const waits = pendingDone.delete(t.id), x = findTask(t.id); if (waits && x && !x.done) finishHome(x); else renderDayTasks(); });
  }, doneDelay.ms));
}
/** The app may be closed before the delay ends, so waiting marks are saved at once. */
function flushDone() {
  for (const [id, timer] of [...pendingDone]) {
    clearTimeout(timer);
    pendingDone.delete(id);
    const t = findTask(id);
    if (t && !t.done) toggleTask(t);
  }
}
addEventListener('pagehide', flushDone);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushDone(); });
export function toggleTask(t, from) {
  if (!(t = fresh(t))) return;
  if (!t.done && t.rep && completeRepeat(t)) { if (from && !reducedMotion && isVivid()) sparks(from, 'var(--good)'); return; }
  const was = t.done;
  t.done = !was;
  if (t.done) { t.doneAt = todayKey(); delete t.archivedAt; } else delete t.doneAt;
  t.updatedAt = Date.now();
  if (t.done && from && !reducedMotion && isVivid()) sparks(from, 'var(--good)');
  touchTasks();
}
export async function deleteTask(t) {
  if (t.rep && !(await askConfirm('Удалить повторяющуюся задачу?', 'Задача и её повтор будут удалены.', 'Удалить'))) return;
  if (!(t = fresh(t))) return;
  const list = tasksOf(), i = list.indexOf(t);
  list.splice(i, 1);
  touchTasks();
  toast('Задача удалена', () => {
    if (findTask(t.id)) return;
    tasksOf().splice(Math.min(i, tasksOf().length), 0, { ...t, updatedAt: Date.now() });
    touchTasks();
  });
}
export const snapTasks = list => list.map(t => [t, JSON.parse(JSON.stringify(t))]);
export function undoSnap(snap) {
  for (const [old, was] of snap) {
    const t = findTask(old.id);
    if (!t) continue;
    for (const k of Object.keys(t)) delete t[k];
    Object.assign(t, was, { updatedAt: Date.now() });
  }
  touchTasks();
}
export function moveTasks(list, v, today = todayKey()) {
  const some = v === SOMEDAY, clear = some || !v;
  list = list.map(t => t && findTask(t.id)).filter(t => t && !t.done && !(clear && t.rep));
  if (!list.length) return 0;
  const snap = snapTasks(list), now = Date.now();
  let late = false;
  for (const t of list) {
    if (clear) {
      for (const k of ['date', 'time', 'reminds', 'rep', ...(some ? ['due', 'dueRemind'] : [])]) delete t[k];
      if (some) t.someday = true; else delete t.someday;
    } else {
      t.date = v;
      delete t.someday;
      if (t.due && v > t.due) late = true;
    }
    delete t.archivedAt;
    t.updatedAt = now;
  }
  touchTasks();
  const n = list.length, base = some ? 'Отложено: когда-нибудь' : !v ? 'Дата убрана' : `Перенесено ${moveLabel(v, today)}`;
  toast(base + (n > 1 ? ` · ${n} ${plural(n, 'задача', 'задачи', 'задач')}` : '') + (late ? ' · позже срока' : ''), () => undoSnap(snap));
  return n;
}
export function openMove(list, done = null) {
  const one = list.length === 1 ? list[0] : null;
  pickDate(one ? (one.someday ? SOMEDAY : one.date) : null, v => { moveTasks(list, v); done?.(); }, 'move', { rep: list.some(t => t.rep) });
}
export function allToToday() {
  // Match the late bar: never drag private tasks from a mass «На сегодня».
  const today = todayKey(), now = Date.now(), moved = withoutPriv(screenTasks()).filter(t => isOverdue(t, today)).map(t => [t.id, t.date, t.due]);
  for (const [id] of moved) {
    const t = findTask(id);
    if (t.date && t.date < today) t.date = today;
    if (t.due && t.due < today) t.due = today;
    t.updatedAt = now;
  }
  touchTasks();
  if (moved.length) toast('Перенесено на сегодня', () => {
    for (const [id, d, due] of moved) {
      const t = findTask(id);
      if (!t) continue;
      if (d === undefined) delete t.date; else t.date = d;
      if (due === undefined) delete t.due; else t.due = due;
      t.updatedAt = Date.now();
    }
    touchTasks();
  });
}
export function archiveTask(t) {
  if (!(t = fresh(t))) return;
  t.archivedAt = todayKey();
  t.updatedAt = Date.now();
  touchTasks();
  toast('Задача в архиве', () => restoreTask(t));
}
export function restoreTask(t) {
  t = findTask(t.id);
  if (!t) return;
  delete t.archivedAt;
  t.updatedAt = Date.now();
  touchTasks();
}
export function archiveOverdue() {
  // Same scope as the late bar / allToToday — private stay in «Личные».
  const today = todayKey(), now = Date.now(), moved = withoutPriv(screenTasks()).filter(t => isOverdue(t, today));
  for (const t of moved) { t.archivedAt = today; t.updatedAt = now; }
  touchTasks();
  if (moved.length) toast('Просроченные задачи в архиве', () => {
    for (const x of moved) { const t = findTask(x.id); if (t) { delete t.archivedAt; t.updatedAt = Date.now(); } }
    touchTasks();
  });
}
export function toggleSub(t, sid) {
  if (!(t = fresh(t))) return;
  const s = (t.subs || []).find(x => x.id === sid);
  if (!s) return;
  s.done = !s.done;
  t.updatedAt = Date.now();
  touchTasks();
  const st = subStats(t);
  if (s.done && st.done === st.total && !t.done) toast('Все подзадачи выполнены', () => { const cur = findTask(t.id); if (cur && !cur.done) toggleTask(cur); }, 'Завершить задачу');
}

export function doneTaskFromPush(id, on = null) {
  const t = findTask(id);
  if (!t) return toast('Задача не найдена');
  if (t.done) return toast('Задача уже выполнена');
  if (isPrivate(t) && !unlocked) return toast('Откройте личное, чтобы отметить задачу');
  // The notification may be about an occurrence that is already closed, not about the next one.
  if (t.rep && on && on !== t.date) return toast('Это повторение уже закрыто или перенесено');
  if (t.rep && t.lastDone === todayKey() && t.date > todayKey()) return toast('Задача уже выполнена');
  toggleTask(t);
}
