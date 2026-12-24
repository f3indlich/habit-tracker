import { $, reducedMotion } from './core.js?v=1.1t';
import { isPrivate, unlocked } from './privacy.js?v=1.1t';
import { findTask, smartList, tv, visTasks } from './taskstate.js?v=1.1t';
import { exitSelect } from './taskrows.js?v=1.1t';
import { renderTasks } from './tasksui.js?v=1.1t';
import { openTaskForm } from './taskform.js?v=1.1t';

let sqTimer = 0;
const fold = s => String(s).toLowerCase().replace(/ё/g, 'е');
export function searchTasks(q, list = visTasks()) {
  const f = fold(q.trim());
  if (!f) return null;
  const hit = t => fold(t.text).includes(f) || fold(t.note || '').includes(f) || (t.subs || []).some(s => fold(s.text).includes(f));
  const found = list.filter(hit);
  return { active: found.filter(t => !t.done && !t.archivedAt), done: found.filter(t => t.done), archived: found.filter(t => !t.done && t.archivedAt) };
}
export function markInto(el, text, q) {
  const f = fold(q.trim()), src = String(text), low = fold(src);
  el.textContent = '';
  if (!f) { el.textContent = src; return; }
  let pos = 0;
  for (let i = low.indexOf(f); i >= 0; i = low.indexOf(f, pos)) {
    if (i > pos) el.append(src.slice(pos, i));
    const m = document.createElement('mark');
    m.textContent = src.slice(i, i + f.length);
    el.append(m);
    pos = i + f.length;
  }
  if (pos < src.length) el.append(src.slice(pos));
}
function snippet(t, q) {
  const f = fold(q.trim());
  if (fold(t.text).includes(f)) return null;
  if (t.note && fold(t.note).includes(f)) {
    const i = fold(t.note).indexOf(f), a = Math.max(0, i - 30);
    return ['Заметка: ', (a ? '…' : '') + t.note.slice(a, i + f.length + 60).replace(/\s+/g, ' ')];
  }
  const s = (t.subs || []).find(x => fold(x.text).includes(f));
  return s ? ['Подзадача: ', s.text] : null;
}
export function renderSearch() {
  const q = $('tsText').value, res = searchTasks(q, tv.smart ? smartList(tv.smart) : visTasks()), box = $('tsResults');
  box.replaceChildren();
  $('tsResults').hidden = !res;
  $('tListView').hidden = !!res || (!tv.smart && tv.tab !== 'list');
  $('tMonthView').hidden = !!res || !!tv.smart || tv.tab !== 'month';
  if (!res) return;
  const groups = [['Активные', res.active], ['Выполненные', res.done], ['Архив', res.archived]].filter(g => g[1].length);
  if (!groups.length) {
    const p = document.createElement('p');
    p.className = 't-snone';
    p.textContent = 'Ничего не найдено';
    box.append(p);
    return;
  }
  for (const [title, list] of groups) {
    const sec = document.createElement('section'), h = document.createElement('h3'), card = document.createElement('div');
    sec.className = 't-group';
    h.className = 'sec-h';
    h.innerHTML = '<span></span><span class="cnt"></span>';
    h.firstChild.textContent = title;
    h.lastChild.textContent = list.length;
    card.className = 'card t-list';
    for (const t of list.slice(0, 50)) {
      const b = document.createElement('button'), name = document.createElement('span');
      b.type = 'button';
      b.className = 't-sres' + (t.done ? ' done' : '');
      b.dataset.id = t.id;
      name.className = 't-sname';
      markInto(name, t.text, q);
      b.append(name);
      const sn = snippet(t, q);
      if (sn) {
        const small = document.createElement('small'), body = document.createElement('span');
        small.append(sn[0]);
        markInto(body, sn[1], q);
        small.append(body);
        b.append(small);
      }
      card.append(b);
    }
    sec.append(h, card);
    box.append(sec);
  }
}
export function openSearch() {
  exitSelect(false);
  $('tSearch').hidden = false;
  $('tSearchBtn').setAttribute('aria-expanded', 'true');
  $('tsText').value = '';
  renderTasks();
  $('tsText').focus({ preventScroll: true });
}
export function closeSearch() {
  clearTimeout(sqTimer);
  const was = !$('tSearch').hidden;
  $('tSearch').hidden = true;
  $('tSearchBtn').setAttribute('aria-expanded', 'false');
  renderTasks();
  if (was && !reducedMotion) $('tasksOv').querySelectorAll('.page-head > :not(.t-search)').forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }));
  $('tsText').value = '';
  renderSearch();
}
$('tSearchBtn').onclick = () => ($('tSearch').hidden ? openSearch() : closeSearch());
$('tsClose').onclick = () => { closeSearch(); $('tSearchBtn').focus({ preventScroll: true }); };
$('tsText').addEventListener('input', () => { clearTimeout(sqTimer); sqTimer = setTimeout(renderSearch, 150); });
$('tsText').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); $('tSearchBtn').focus({ preventScroll: true }); } });
$('tsResults').addEventListener('click', e => {
  const b = e.target.closest('.t-sres'), t = b && findTask(b.dataset.id);
  if (t && (!isPrivate(t) || unlocked)) openTaskForm(t);
});
