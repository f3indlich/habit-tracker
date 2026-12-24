import { $, colorLabel, COLORS, esc, getPref, plural, setPref } from './core.js?v=1.1t';
import { IC } from './icons.js?v=1.1t';
import { save, state } from './storage.js?v=1.1t';
import { announcePlace, askConfirm, closeOverlay, openMenu, openOverlay, toast } from './ui.js?v=1.1t';
import { LONG_MS, LONG_SLOP } from './privacy.js?v=1.1t';
import { newListId, normInboxName, SECTIONS, TASK_LIM } from './tasks.js?v=1.1t';
import { curList, findList, IC_FWD, IC_LIST, IC_PLUS_S, IC_SEC, IC_X, inboxName, inboxTo, inList, isSection, listsOf, smartList, TASKS_LIST_STORE, tasksOf, tv, visTasks } from './taskstate.js?v=1.1t';
import { scrubFilterRule, setSmart } from './taskfilters.js?v=1.1t';
import { renderDayTasks, renderTasks } from './tasksui.js?v=1.1t';

export function paintListChips() {
  const lists = listsOf(), v = curList(), box = $('tLists'), lc = findList(v)?.color;
  if (lc) $('tasksOv').style.setProperty('--list-c', lc); else $('tasksOv').style.removeProperty('--list-c');
  const sec = isSection(tv.smart) ? tv.smart : null, vis = visTasks().filter(t => !t.done && !t.archivedAt && !(t.someday && !t.date && !t.due));
  const open = id => vis.filter(t => inList(t, id)).length;
  const chip = (id, label, color) => { const n = open(id); return `<button type="button" class="t-chip" data-l="${esc(id)}" aria-pressed="${!sec && v === id}">${color ? `<i class="t-ldot" style="--c:${esc(color)}"></i>` : ''}<span>${esc(label)}</span>${n ? `<span class="cnt">${n}</span>` : ''}</button>`; };
  const secName = sec && SECTIONS.find(x => x[0] === sec)[1];
  const secTab = sec ? `<button type="button" class="t-chip t-chip-on" data-sec="${sec}" aria-pressed="true" aria-label="${secName}, закрыть раздел">${IC_SEC[sec]}<span>${secName}</span><span class="cnt">${smartList(sec).length}</span><span class="t-x" aria-hidden="true">${IC_X}</span></button>` : '';
  box.innerHTML = secTab + chip('all', 'Все') + (lists.length ? chip('inbox', inboxName()) + lists.map(l => chip(l.id, l.name, l.color)).join('') : '')
    + `<button type="button" class="t-chip t-chip-add" data-l="+" aria-label="Создать список">${IC_PLUS_S}</button>`;
  const on = box.querySelector('[aria-pressed=true]');
  if (on && (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = on.offsetLeft - 16;
  fadeTabs();
}
function fadeTabs() {
  const box = $('tLists');
  box.classList.toggle('fade', box.scrollLeft + box.clientWidth < box.scrollWidth - 2);
}
$('tLists').addEventListener('scroll', fadeTabs, { passive: true });
$('tLists').onclick = e => {
  if (e.target.closest('[data-sec]')) return setSmart(null);
  const b = e.target.closest('[data-l]');
  if (!b) return;
  if (b.dataset.l === '+') return openListEditor();
  if (isSection(tv.smart)) tv.smart = null;
  setPref(TASKS_LIST_STORE, b.dataset.l);
  tv.shown = {};
  renderTasks();
};
function touchLists() {
  save();
  renderTasks();
  paintListsSheet();
}
const listOpen = id => visTasks().filter(t => !t.done && !t.archivedAt && (id ? t.list === id : !t.list)).length;
const listInitial = l => esc(([...l.name.trim()][0] || '•').toUpperCase());
const listRow = l => {
  const n = listOpen(l.id);
  return `<div class="tl-row" data-id="${esc(l.id)}">
    <button type="button" class="tl-open" aria-label="Изменить список «${esc(l.name)}»${n ? `, открытых задач: ${n}` : ''}"><span class="tl-dot" style="--c:${esc(l.color)}">${listInitial(l)}</span><span class="tl-nm">${esc(l.name)}</span><span class="tl-cnt">${n || ''}</span>${IC_FWD}</button>
    <button type="button" class="ghost icon-btn tl-drag" aria-label="Переместить список «${esc(l.name)}»" title="Перетащите, чтобы изменить порядок (или стрелки ↑ ↓)">${IC.grip}</button>
  </div>`;
};
function paintListsSheet() {
  if (!$('tListsOv')._shown) return;
  const lists = listsOf(), full = lists.length >= TASK_LIM.lists;
  $('tlInbox').textContent = listOpen('') || '';
  $('tlInboxName').textContent = inboxName();
  $('tlInboxBtn').setAttribute('aria-label', `Изменить список «${inboxName()}»`);
  $('tlItems').innerHTML = lists.length ? lists.map(listRow).join('') : '<p class="tl-empty">Списков пока нет</p>';
  $('tlAdd').disabled = full;
  $('tlHint').textContent = full ? `Это предел — ${TASK_LIM.lists} списков. Удалите ненужный, чтобы добавить новый.` : `Касание открывает список. Порядок меняется перетаскиванием за ⋮⋮. До ${TASK_LIM.lists} списков.`;
}
export function openListsSheet() {
  openOverlay($('tListsOv'));
  paintListsSheet();
}
export function addList(name = 'Новый список', color) {
  const lists = listsOf();
  if (lists.length >= TASK_LIM.lists) { toast(`Можно завести до ${TASK_LIM.lists} списков`); return null; }
  const used = new Set(lists.map(l => l.color)), l = { id: newListId(), name: name.trim().slice(0, TASK_LIM.listName) || 'Список', color: COLORS.includes(color) ? color : COLORS.find(c => !used.has(c)) || COLORS[0], updatedAt: Date.now() };
  lists.push(l);
  save();
  renderTasks();
  paintListsSheet();
  return l;
}
export async function deleteList(id) {
  const l = findList(id);
  if (!l) return false;
  const n = tasksOf().filter(t => t.list === id).length;
  const yes = await askConfirm('Удалить список?', n ? `Задачи из списка «${l.name}» перейдут ${inboxTo()}.` : `Список «${l.name}» пустой.`, 'Удалить');
  if (!yes) return false;
  const now = Date.now();
  for (const t of tasksOf()) if (t.list === id) { delete t.list; t.updatedAt = now; }
  listsOf().splice(listsOf().indexOf(l), 1);
  scrubFilterRule('list:', id);
  if (getPref(TASKS_LIST_STORE, 'all') === id) setPref(TASKS_LIST_STORE, 'all');
  save();
  renderDayTasks();
  touchLists();
  return true;
}
function moveList(id, to) {
  const lists = listsOf(), i = lists.findIndex(l => l.id === id);
  if (i < 0 || to < 0 || to >= lists.length || to === i) return false;
  lists.splice(to, 0, lists.splice(i, 1)[0]);
  touchLists();
  return true;
}
$('tlAdd').onclick = () => openListEditor();
$('tlInboxBtn').onclick = () => openListEditor('inbox');
$('tlItems').addEventListener('click', e => {
  const b = e.target.closest('.tl-open');
  if (b) openListEditor(b.closest('.tl-row').dataset.id);
});
{
  const box = $('tlItems');
  let d = null;
  box.addEventListener('pointerdown', e => {
    const h = e.target.closest('.tl-drag');
    if (!h || d || e.button !== 0) return;
    e.preventDefault();
    const row = h.closest('.tl-row'), rows = [...box.querySelectorAll('.tl-row')];
    d = { id: e.pointerId, row, rows, y0: e.clientY, from: rows.indexOf(row), to: rows.indexOf(row), h: row.offsetHeight };
    try { h.setPointerCapture(e.pointerId); } catch {}
    row.classList.add('dragging');
  });
  box.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y0;
    d.to = Math.max(0, Math.min(d.rows.length - 1, d.from + Math.round(dy / d.h)));
    d.row.style.transform = `translateY(${dy}px)`;
    d.rows.forEach((r, i) => {
      if (r === d.row) return;
      const s = d.from < d.to && i > d.from && i <= d.to ? -d.h : d.from > d.to && i < d.from && i >= d.to ? d.h : 0;
      r.style.transform = s ? `translateY(${s}px)` : '';
    });
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const { row, rows, from, to } = d;
    d = null;
    for (const r of rows) r.style.transform = '';
    row.classList.remove('dragging');
    if (e.type === 'pointerup' && from !== to) moveList(row.dataset.id, to);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('keydown', e => {
    const h = e.target.closest('.tl-drag');
    if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const id = h.closest('.tl-row').dataset.id, i = listsOf().findIndex(l => l.id === id);
    const to = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (!moveList(id, to)) return;
    box.querySelector(`.tl-row[data-id="${CSS.escape(id)}"] .tl-drag`)?.focus();
    announcePlace(to, listsOf().length);
  });
}

const tle = { id: null, color: COLORS[0] };
$('tleColors').innerHTML = COLORS.map(c => `<button type="button" role="radio" class="tle-c" data-c="${c}" style="--c:${c}" aria-label="${colorLabel(c)}" aria-checked="false"></button>`).join('');
function paintListEditor() {
  const name = $('tleName').value;
  const lim = TASK_LIM.listName;
  $('tlePv').style.setProperty('--c', tle.color || 'var(--muted)');
  $('tleCount').textContent = `${[...name].length} / ${lim}`;
  $('tleOk').disabled = !name.trim();
  $('tleOk').setAttribute('aria-label', 'Сохранить список');
  $('tleName').maxLength = lim;
  $('tleName').setAttribute('aria-label', 'Название списка');
  $('tleDel').textContent = 'Удалить список';
  for (const b of $('tleColors').children) { const on = b.dataset.c === tle.color; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
}
export function openListEditor(id = null) {
  const inbox = id === 'inbox', l = id && !inbox ? findList(id) : null;
  $('tleColorsLbl').hidden = $('tleColors').hidden = inbox;
  $('tleName').placeholder = 'Название списка';
  if (inbox) {
    tle.id = 'inbox';
    tle.color = null;
    $('tleTitle').textContent = 'Список';
    $('tleName').value = inboxName();
    $('tleHint').hidden = false;
    $('tleHint').textContent = 'Сюда попадают задачи без списка. Название можно поменять, а удалить этот список нельзя.';
    $('tleDelWrap').hidden = true;
    paintListEditor();
    return openOverlay($('tListOv'));
  }
  $('tleHint').textContent = 'Цвет списка виден в чипах, у задач и точками в календаре.';
  if (!l && listsOf().length >= TASK_LIM.lists) { toast(`Можно завести до ${TASK_LIM.lists} списков`); return; }
  const used = new Set(listsOf().map(x => x.color));
  tle.id = l ? l.id : null;
  tle.color = l ? l.color : COLORS.find(c => !used.has(c)) || COLORS[0];
  $('tleTitle').textContent = l ? 'Список' : 'Новый список';
  $('tleName').value = l ? l.name : '';
  $('tleHint').hidden = !!l;
  $('tleDelWrap').hidden = !l;
  if (l) {
    const n = tasksOf().filter(t => t.list === l.id).length;
    $('tleDelNote').textContent = n ? `${n} ${plural(n, 'задача', 'задачи', 'задач')} ${plural(n, 'перейдёт', 'перейдут', 'перейдут')} ${inboxTo()}` : 'В списке нет задач';
  }
  paintListEditor();
  openOverlay($('tListOv'));
  if (!l) $('tleName').focus();
}
$('tleName').addEventListener('input', paintListEditor);
$('tleColors').addEventListener('click', e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  tle.color = b.dataset.c;
  paintListEditor();
});
$('tleColors').addEventListener('keydown', e => {
  const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  const i = COLORS.indexOf(tle.color);
  if (!k || i < 0) return;
  e.preventDefault();
  tle.color = COLORS[(i + k + COLORS.length) % COLORS.length];
  paintListEditor();
  $('tleColors').querySelector(`[data-c="${tle.color}"]`)?.focus();
});
$('tleForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('tleName').value.trim().slice(0, TASK_LIM.listName);
  if (!name) return;
  if (tle.id === 'inbox') {
    const v = normInboxName(name);
    if (v) state.inboxName = v; else delete state.inboxName;
    save();
    renderTasks();
    closeOverlay($('tListOv'));
    return paintListsSheet();
  }
  const l = tle.id && findList(tle.id);
  if (l) {
    l.name = name;
    l.color = tle.color;
    l.updatedAt = Date.now();
    save();
    renderTasks();
  } else if (!addList(name, tle.color)) return;
  closeOverlay($('tListOv'));
  paintListsSheet();
});
$('tleDel').onclick = async () => {
  if (await deleteList(tle.id)) closeOverlay($('tListOv'));
};
function listMenu(b) {
  const id = b.dataset.l;
  if (id === 'inbox') return openMenu(b, [{ icon: IC.edit, label: 'Переименовать', run: () => openListEditor('inbox') }, { icon: IC_LIST, label: 'Все списки', run: openListsSheet }]);
  openMenu(b, [
    { icon: IC.edit, label: 'Изменить список', run: () => openListEditor(id) },
    { icon: IC_LIST, label: 'Все списки', run: openListsSheet },
    '-',
    { icon: IC.trash, label: 'Удалить список', danger: true, run: () => deleteList(id) },
  ]);
}
{
  const box = $('tLists');
  let lp = null, fired = false;
  const cancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  const listChip = t => { const b = t.closest?.('.t-chip[data-l]'); return b && (b.dataset.l === 'inbox' || findList(b.dataset.l)) ? b : null; };
  box.addEventListener('pointerdown', e => {
    const b = listChip(e.target);
    fired = false;
    if (!b || e.button !== 0) return;
    cancel();
    lp = { id: e.pointerId, x: e.clientX, y: e.clientY, b };
    lp.t = setTimeout(() => { const c = lp.b; lp = null; fired = true; navigator.vibrate?.(15); listMenu(c); }, LONG_MS);
  });
  box.addEventListener('pointermove', e => { if (lp && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > LONG_SLOP) cancel(); });
  for (const t of ['pointerup', 'pointercancel', 'scroll']) box.addEventListener(t, cancel);
  box.addEventListener('contextmenu', e => {
    const b = listChip(e.target);
    if (!b) return;
    e.preventDefault();
    if (fired) return;
    cancel();
    fired = true;
    listMenu(b);
  });
  box.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
