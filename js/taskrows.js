import { $, key, plural, setPref, todayKey } from './core.js?v=1.2a';
import { announcePlace, askConfirm, flipAfter, toast } from './ui.js?v=1.2a';
import { viewDate } from './render.js?v=1.2a';
import { nextOccurrence } from './repeat.js?v=1.2a';
import { orderOf } from './tasks.js?v=1.2a';
import { dayFolded, findList, findTask, LIST_STEP, listsOf, swipeW, TASKS_FOLD_STORE, tasksOf, tv } from './taskstate.js?v=1.2a';
import { renderDayTasks, renderList, renderTasks } from './tasksui.js?v=1.2a';
import { allToToday, archiveOverdue, archiveTask, copyTask, copyTasks, deleteTask, openMove, restoreTask, shiftTask, snapTasks, tapDone, toggleSub, touchTasks, undoSnap } from './taskacts.js?v=1.2a';
import { openTaskForm } from './taskform.js?v=1.2a';
import { closeSearch } from './tasksearch.js?v=1.2a';
import { openPick } from './taskpick.js?v=1.2a';

let openRow = null;
const settleRow = row => setTimeout(() => { if (!row.classList.contains('open')) row.classList.remove('swiping'); }, 320);
export const closeRow = () => {
  if (!openRow) return;
  openRow.classList.add('swiping');
  openRow.classList.remove('open');
  settleRow(openRow);
  openRow = null;
};
document.addEventListener('pointerdown', e => { if (openRow && !openRow.contains(e.target)) closeRow(); }, true);

function bindList(box) {
  let s = null;
  box.addEventListener('pointerdown', e => {
    const fg = e.target.closest('.t-fg');
    if (!fg || (s && e.pointerType === 'touch') || e.button !== 0 || e.target.closest('.t-box') || (tv.sel && box.id !== 'dayTasks')) return;
    const row = fg.parentElement;
    const w = swipeW(row.querySelectorAll('.t-acts button').length);
    if (s?.lp) clearTimeout(s.lp);
    s = { x: e.clientX, y: e.clientY, id: e.pointerId, fg, row, w, base: row.classList.contains('open') ? -w : 0, dx: 0, drag: false, t: e.timeStamp, px: e.clientX, v: 0 };
    const c = s;
    if (box.id !== 'dayTasks' && !row.classList.contains('open') && canOrder(findTask(row.dataset.id))) c.lp = setTimeout(() => startOrder(c), ORDER_MS);
  });
  const startOrder = c => {
    if (s !== c || c.drag) return;
    const peers = orderPeers(c.row);
    if (peers.length < 2) return;
    c.ord = { peers, y0: c.y, from: peers.indexOf(c.row) };
    c.row.classList.add('t-lifted');
    box.querySelectorAll('.t-sublist').forEach(x => x.remove());
    try { c.fg.setPointerCapture(c.id); } catch {}
    navigator.vibrate?.(15);
  };
  const moveOrder = (c, y) => {
    const o = c.ord, row = c.row;
    let dy = y - o.y0, i = o.peers.indexOf(row);
    const next = o.peers[i + 1], prev = o.peers[i - 1];
    if (next && dy > next.offsetHeight / 2) { next.after(row); o.peers.splice(i, 2, next, row); o.y0 += next.offsetHeight; dy = y - o.y0; }
    else if (prev && dy < -prev.offsetHeight / 2) { prev.before(row); o.peers.splice(i - 1, 2, row, prev); o.y0 -= prev.offsetHeight; dy = y - o.y0; }
    row.style.transform = `translateY(${dy}px)`;
  };
  const endOrder = (c, ok) => {
    const o = c.ord, row = c.row, t = findTask(row.dataset.id), i = o.peers.indexOf(row);
    row.classList.remove('t-lifted');
    row.style.transform = '';
    box._swiped = true;
    setTimeout(() => { box._swiped = false; }, 50);
    if (!ok || i === o.from || !t) return renderTasks();
    placeTask(t, i, o.peers);
  };
  box.addEventListener('keydown', e => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !e.target.closest('.t-main') || tv.sel || box.id === 'dayTasks') return;
    const row = e.target.closest('.t-row'), t = findTask(row.dataset.id);
    if (!canOrder(t)) return;
    e.preventDefault();
    const peers = orderPeers(row), i = peers.indexOf(row), to = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= peers.length) return;
    peers.splice(to, 0, peers.splice(i, 1)[0]);
    placeTask(t, to, peers);
    box.querySelector(`.t-row[data-id="${CSS.escape(t.id)}"] .t-main`)?.focus();
    announcePlace(to, peers.length);
  });
  box.addEventListener('touchmove', e => { if (s?.ord) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', e => { if (s?.lp || s?.ord) e.preventDefault(); });
  box.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    if (s.ord) return moveOrder(s, e.clientY);
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (s.lp && Math.hypot(mx, my) > 10) { clearTimeout(s.lp); s.lp = 0; }
    if (!s.drag) {
      if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.3) { if (Math.abs(my) > 12) s = null; return; }
      s.drag = true;
      s.fg.classList.add('dragging');
      s.row.classList.add('swiping');
      try { s.fg.setPointerCapture(e.pointerId); } catch {}
      if (openRow && openRow !== s.row) closeRow();
    }
    const now = e.timeStamp;
    if (now > s.t) { s.v = (e.clientX - s.px) / (now - s.t); s.t = now; s.px = e.clientX; }
    s.dx = Math.max(-s.w, Math.min(0, s.base + mx));
    s.fg.style.transform = `translateX(${s.dx}px)`;
  });
  const end = e => {
    if (!s || e.pointerId !== s.id) return;
    const c = s;
    s = null;
    if (c.lp) clearTimeout(c.lp);
    if (c.ord) return endOrder(c, e.type === 'pointerup');
    if (!c.drag) return;
    c.fg.classList.remove('dragging');
    c.fg.style.transform = '';
    const flick = Math.abs(c.v) > .45 && e.timeStamp - c.t < 80 ? Math.sign(c.v) : 0;
    const open = e.type === 'pointerup' ? (flick ? flick < 0 : c.dx < -c.w / 2) : c.base !== 0;
    c.row.classList.toggle('open', open);
    settleRow(c.row);
    openRow = open ? c.row : openRow === c.row ? null : openRow;
    box._swiped = true;
    setTimeout(() => { box._swiped = false; }, 50);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('click', e => {
    if (box._swiped) return;
    const selRow = tv.sel && box.id !== 'dayTasks' && e.target.closest('.t-row');
    if (selRow) return toggleSel(selRow.dataset.id);
    const act = e.target.closest('[data-act]');
    if (act) return listAct(act);
    const row = e.target.closest('.t-row');
    if (!row) return;
    const t = findTask(row.dataset.id);
    if (!t) return;
    if (row.classList.contains('open') && !e.target.closest('.t-acts')) return closeRow();
    const box2 = e.target.closest('.t-box');
    if (box2) return tapDone(t, box2);
    if (e.target.closest('.t-main')) openTaskForm(t);
  });
}

function foldDay() {
  const box = $('dayTasks'), folding = !dayFolded();
  flipAfter(box, () => { setPref(TASKS_FOLD_STORE, folding ? '1' : '0'); renderDayTasks(); });
}

function listAct(el) {
  const a = el.dataset.act, t = el.closest('.t-row') ? findTask(el.closest('.t-row').dataset.id) : el.dataset.id ? findTask(el.dataset.id) : null;
  if (a === 'subs' && t) { if (tv.subOpen.has(t.id)) tv.subOpen.delete(t.id); else tv.subOpen.add(t.id); return renderTasks(); }
  if (a === 'sub' && t) return toggleSub(t, el.dataset.s);
  if (a === 'smart-more') { tv.smartShown += LIST_STEP; return renderTasks(); }
  if (a === 'more') { tv.shown[el.dataset.g] = (tv.shown[el.dataset.g] || LIST_STEP) + LIST_STEP; return renderList(); }
  if (a === 'all-today') return allToToday();
  if (a === 'all-arch') return archiveOverdue();
  if (a === 'late-toggle') { tv.lateOpen = !tv.lateOpen; return renderList(); }
  if (a === 'all-days') { tv.wday = null; return renderList(); }
  if (a === 'copy' && t) { closeRow(); return copyTask(t); }
  if (a === 'move' && t) { closeRow(); return openMove([t]); }
  if (a === 'arch' && t) { closeRow(); return archiveTask(t); }
  if (a === 'restore' && t) { closeRow(); return restoreTask(t); }
  if (a === 'add') return openTaskForm(null, el.dataset.k);
  if (a === 'day-fold') return foldDay();
  if (a === 'day-more') { tv.dayOpen = key(viewDate); return renderDayTasks(); }
  if (a === 'del' && t) { closeRow(); return deleteTask(t); }
}
for (const id of ['tItems', 'tMonthItems', 'dayTasks']) bindList($(id));

function selRows() { return [...$('tItems').querySelectorAll('.t-row.t-sel')]; }
function selTasks() { return [...(tv.sel || [])].map(findTask).filter(Boolean); }
export function enterSelect() {
  closeRow();
  closeSearch();
  tv.sel = new Set();
  document.body.classList.add('t-selecting');
  renderTasks();
  paintSel();
  $('tSelDone').focus({ preventScroll: true });
}
export function exitSelect(render = true) {
  if (!tv.sel) return;
  tv.sel = null;
  document.body.classList.remove('t-selecting');
  paintSel();
  if (render) renderTasks();
}
function toggleSel(id) {
  if (!tv.sel || !findTask(id)) return;
  if (tv.sel.has(id)) tv.sel.delete(id); else tv.sel.add(id);
  const on = tv.sel.has(id);
  for (const row of $('tItems').querySelectorAll(`.t-row[data-id="${CSS.escape(id)}"]`)) {
    row.classList.toggle('on', on);
    row.querySelector('.t-selbox')?.setAttribute('aria-checked', on);
  }
  paintSel();
}
function paintSel() {
  const n = tv.sel?.size || 0, sel = !!tv.sel;
  $('tTitle').textContent = sel ? (n ? `Выбрано: ${n}` : 'Выбор') : 'Задачи';
  $('tSelAll').hidden = $('tSelDone').hidden = !sel;
  $('tSelBar').hidden = !sel;
  if (!sel) return;
  const open = selRows().filter(r => !r.classList.contains('done'));
  $('tSelAll').textContent = open.length && open.every(r => tv.sel.has(r.dataset.id)) ? 'Снять' : 'Все';
  const list = selTasks(), act = list.filter(t => !t.done);
  for (const b of $('tSelBar').querySelectorAll('button')) b.disabled = !(b.dataset.s === 'del' || b.dataset.s === 'copy' ? list.length : act.length);
  $('tSelBar').querySelector('[data-s=list]').hidden = !listsOf().length;
}
$('tSelDone').onclick = () => exitSelect();
$('tSelAll').onclick = () => {
  const open = selRows().filter(r => !r.classList.contains('done')), all = open.length && open.every(r => tv.sel.has(r.dataset.id));
  for (const r of open) { if (all) tv.sel.delete(r.dataset.id); else tv.sel.add(r.dataset.id); }
  renderTasks();
  paintSel();
};
$('tasksOv')._guard = () => { if (!tv.sel) return true; exitSelect(); return false; };
function selDone(snap, text) {
  touchTasks();
  exitSelect();
  toast(text, () => undoSnap(snap));
}
$('tSelBar').onclick = async e => {
  const b = e.target.closest('[data-s]');
  if (!b || b.disabled || !tv.sel) return;
  const list = selTasks(), act = list.filter(t => !t.done), n = act.length, today = todayKey(), now = Date.now();
  const cnt = k => `${k} ${plural(k, 'задача', 'задачи', 'задач')}`;
  if (b.dataset.s === 'copy') {
    const copies = copyTasks(list);
    if (copies.length) exitSelect();
    return;
  }
  if (b.dataset.s === 'move') return openMove(act, () => exitSelect());
  if (b.dataset.s === 'list') {
    const cur = new Set(act.map(t => t.list || ''));
    return openPick('В список', [{ v: '', label: 'Без списка' }, ...listsOf().map(l => ({ v: l.id, label: l.name }))].map(x => ({ ...x, on: cur.size === 1 && cur.has(x.v) })), v => {
      const cur = act.map(t => findTask(t.id)).filter(Boolean), snap = snapTasks(cur);
      for (const t of cur) { if (v) t.list = v; else delete t.list; t.updatedAt = now; }
      selDone(snap, `${cnt(n)} · ${v ? findList(v)?.name || 'список' : 'без списка'}`);
    }, b);
  }
  if (b.dataset.s === 'done') {
    const snap = snapTasks(act);
    for (const t of act) {
      const next = t.rep ? nextOccurrence(t.rep, t.date || today, today) : null;
      if (next && !(t.rep.until && next > t.rep.until)) { shiftTask(t, next); t.doneCount = (t.doneCount || 0) + 1; t.lastDone = today; }
      else { t.done = true; t.doneAt = today; delete t.archivedAt; t.updatedAt = now; }
    }
    return selDone(snap, `Выполнено: ${cnt(n)}`);
  }
  if (b.dataset.s === 'arch') {
    const snap = snapTasks(act);
    for (const t of act) { t.archivedAt = today; t.updatedAt = now; }
    return selDone(snap, `В архиве: ${cnt(n)}`);
  }
  if (b.dataset.s === 'del') {
    const k = list.length;
    if (!(await askConfirm(`Удалить ${cnt(k).replace(/задача$/, 'задачу')}?`, 'Сразу после удаления их можно вернуть кнопкой «Отменить».', 'Удалить'))) return;
    const all = tasksOf(), gone = list.map(t => findTask(t.id)).filter(Boolean).map(t => [t, all.indexOf(t)]).filter(x => x[1] >= 0).sort((x, y) => x[1] - y[1]);
    for (const [t] of [...gone].reverse()) all.splice(all.indexOf(t), 1);
    touchTasks();
    exitSelect();
    toast(`Удалено: ${cnt(k)}`, () => {
      const cur = tasksOf();
      for (const [t, i] of gone) if (!findTask(t.id)) cur.splice(Math.min(i, cur.length), 0, { ...t, updatedAt: Date.now() });
      touchTasks();
    });
  }
};

const ORDER_MS = 500;
export const canOrder = t => !!t && !t.done && !t.archivedAt && !t.time;
function orderPeers(row) {
  const t = findTask(row.dataset.id);
  return [...row.parentElement.querySelectorAll(':scope > .t-row')].filter(r => { const x = findTask(r.dataset.id); return canOrder(x) && (x.date || '') === (t.date || ''); });
}
/** Puts the task at place `i` among the rows, which are already in the new order. */
export function placeTask(t, i, rows) {
  const at = k => findTask(rows[k]?.dataset.id), prev = at(i - 1), next = at(i + 1), now = Date.now();
  const v = prev && next ? (orderOf(prev) + orderOf(next)) / 2 : prev ? orderOf(prev) + 1 : next ? orderOf(next) - 1 : orderOf(t);
  if (prev && next && !(orderOf(prev) < v && v < orderOf(next))) {
    // Tasks added together share one place, so there is no room between them: number the whole group.
    const from = orderOf(at(0));
    rows.forEach((_, k) => Object.assign(at(k), { ord: from + k, updatedAt: now }));
  } else Object.assign(t, { ord: v, updatedAt: now });
  touchTasks();
}
