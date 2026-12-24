import { $, esc, todayKey } from './core.js?v=1.2a';
import { IC } from './icons.js?v=1.2a';
import { save } from './storage.js?v=1.2a';
import { askConfirm, closeOverlay, openMenu, openOverlay, toast } from './ui.js?v=1.2a';
import { LONG_MS, LONG_SLOP, unlocked } from './privacy.js?v=1.2a';
import { countSmartViews, newFilterId, normFilterRules, SMART, TASK_LIM } from './tasks.js?v=1.2a';
import { FF_RULES, FILTER_RULES_MAX, toggleFilterRule } from './taskmeta.js?v=1.2a';
import { filtersOf, findFilter, findList, IC_PLUS_S, LIST_STEP, listsOf, screenTasks, tv } from './taskstate.js?v=1.2a';
import { renderTasks } from './tasksui.js?v=1.2a';
import { exitSelect } from './taskrows.js?v=1.2a';

const tff = { id: null, rules: [] };
export function scrubFilterRule(prefix, id) {
  const key = prefix + id, gone = [], filters = filtersOf(), now = Date.now();
  for (let i = filters.length - 1; i >= 0; i--) {
    const f = filters[i], next = (f.rules || []).filter(r => r !== key);
    if (next.length === (f.rules || []).length) continue;
    f.rules = next;
    f.updatedAt = now;
    if (!f.rules.length) { gone.push(f.id); filters.splice(i, 1); }
  }
  if (gone.some(fid => tv.smart === 'f:' + fid)) tv.smart = null;
  if ($('tFilterOv')?._shown && tff.id) {
    if (gone.includes(tff.id)) { tff.id = null; tff.rules = []; closeOverlay($('tFilterOv')); }
    else {
      const f = findFilter(tff.id);
      if (f) { tff.rules = [...(f.rules || [])]; paintFilterEditor(); }
    }
  }
  return gone;
}

export async function deleteFilter(id) {
  const f = findFilter(id);
  if (!f) return false;
  if (!await askConfirm('Удалить вид?', `«${f.name}» больше не появится в меню.`, 'Удалить')) return false;
  filtersOf().splice(filtersOf().indexOf(f), 1);
  if (tv.smart === 'f:' + f.id) tv.smart = null;
  if ($('tFilterOv')._shown && tff.id === id) { tff.id = null; tff.rules = []; closeOverlay($('tFilterOv')); }
  save();
  renderTasks();
  return true;
}
export function setSmart(id) {
  exitSelect(false);
  tv.smart = id;
  tv.smartShown = LIST_STEP;
  renderTasks();
}
function filterChipHTML(id, name, n, on, custom = false) {
  const off = !custom && !n && !on;
  const priv = id === 'priv';
  return `<button type="button" class="t-chip t-chip-sec${custom ? ' t-chip-mine' : ''}${priv ? ' t-chip-priv' : ''}" data-f="${esc(id)}" aria-pressed="${on}"${off ? ' disabled' : ''}><span>${priv ? IC.lock : ''}${esc(name)}</span><span class="cnt">${n}</span></button>`;
}
function filterChipsHTML(counts, { add = false } = {}) {
  const built = SMART.filter(([id]) => id !== 'priv' || unlocked).map(([id, name]) => {
    const n = counts[id] || 0, on = tv.smart === id;
    return filterChipHTML(id, name, n, on);
  });
  const custom = filtersOf().map(f => {
    const id = 'f:' + f.id, n = counts[id] || 0, on = tv.smart === id;
    return filterChipHTML(id, f.name, n, on, true);
  });
  const full = filtersOf().length >= TASK_LIM.filters;
  return [...built, ...custom, add ? `<button type="button" class="t-chip t-chip-add" data-f="+" aria-label="Новый вид"${full ? ' disabled' : ''}>${IC_PLUS_S}</button>` : ''].join('');
}
export function paintFilters(counts) {
  const c = counts || countSmartViews(screenTasks(), todayKey(), { unlocked, filters: filtersOf() });
  $('tsFilters').innerHTML = filterChipsHTML(c, { add: true });
}
export function paintViewsSheet(counts) {
  if (!$('tViewsOv')._shown) return;
  const c = counts || countSmartViews(screenTasks(), todayKey(), { unlocked, filters: filtersOf() });
  const html = filterChipsHTML(c);
  $('tViewsList').innerHTML = html || '<p class="tl-empty">Видов пока нет</p>';
  $('tViewsAdd').disabled = filtersOf().length >= TASK_LIM.filters;
}
export function openViewsSheet() {
  openOverlay($('tViewsOv'));
  paintViewsSheet();
}
function pickFilterChip(b) {
  if (!b || b.disabled) return;
  if (b.dataset.f === '+') return openFilterEditor();
  setSmart(tv.smart === b.dataset.f ? null : b.dataset.f);
  if ($('tViewsOv')._shown) closeOverlay($('tViewsOv'));
}
function filterMenu(b) {
  const raw = b?.dataset.f || '';
  if (!raw.startsWith('f:')) return;
  const id = raw.slice(2);
  if (!findFilter(id)) return;
  openMenu(b, [
    { icon: IC.edit, label: 'Изменить вид', run: () => openFilterEditor(id) },
    '-',
    { icon: IC.trash, label: 'Удалить вид', danger: true, run: async () => { if (await deleteFilter(id)) paintViewsSheet(); } },
  ]);
}
function bindFilterLongPress(box) {
  let lp = null, fired = false;
  const cancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  const mine = t => { const b = t.closest?.('.t-chip-mine[data-f]'); return b && String(b.dataset.f).startsWith('f:') ? b : null; };
  box.addEventListener('pointerdown', e => {
    const b = mine(e.target);
    fired = false;
    if (!b || e.button !== 0) return;
    cancel();
    lp = { id: e.pointerId, x: e.clientX, y: e.clientY, b };
    lp.t = setTimeout(() => { const c = lp.b; lp = null; fired = true; navigator.vibrate?.(15); filterMenu(c); }, LONG_MS);
  });
  box.addEventListener('pointermove', e => { if (lp && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > LONG_SLOP) cancel(); });
  for (const t of ['pointerup', 'pointercancel', 'scroll']) box.addEventListener(t, cancel);
  box.addEventListener('contextmenu', e => {
    const b = mine(e.target);
    if (!b) return;
    e.preventDefault();
    if (fired) return;
    cancel();
    fired = true;
    filterMenu(b);
  });
  box.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
$('tsFilters').onclick = e => pickFilterChip(e.target.closest('[data-f]'));
$('tViewsList').onclick = e => pickFilterChip(e.target.closest('[data-f]'));
$('tViewsAdd').onclick = () => {
  if (filtersOf().length >= TASK_LIM.filters) return toast(`До ${TASK_LIM.filters} своих видов`);
  closeOverlay($('tViewsOv'));
  openFilterEditor();
};
bindFilterLongPress($('tsFilters'));
bindFilterLongPress($('tViewsList'));

const aliveFilterRules = (rules = []) => normFilterRules(rules).filter(r => !r.startsWith('list:') || !!findList(r.slice(5)));
function paintFilterEditor() {
  tff.rules = aliveFilterRules(tff.rules);
  const lists = listsOf();
  const rules = [
    ...FF_RULES.filter(([id]) => id !== 'priv' || unlocked),
    ...lists.map(l => ['list:' + l.id, 'Список: ' + l.name]),
  ];
  $('tffRules').innerHTML = rules.map(([id, name]) => `<button type="button" class="t-chip" data-r="${esc(id)}" aria-pressed="${tff.rules.includes(id)}"><span>${esc(name)}</span></button>`).join('');
  $('tffOk').disabled = !$('tffName').value.trim() || !tff.rules.length;
  $('tffDelWrap').hidden = !tff.id;
}
export function openFilterEditor(id = null) {
  const f = id ? findFilter(id) : null;
  if (!f && filtersOf().length >= TASK_LIM.filters) { toast(`До ${TASK_LIM.filters} своих видов`); return; }
  if (f) {
    const rules = aliveFilterRules(f.rules);
    if (!rules.length) {
      filtersOf().splice(filtersOf().indexOf(f), 1);
      if (tv.smart === 'f:' + f.id) tv.smart = null;
      save();
      renderTasks();
      toast('Вид устарел и удалён');
      return;
    }
    if (rules.join('\0') !== (f.rules || []).join('\0')) { f.rules = rules; f.updatedAt = Date.now(); save(); }
    tff.id = f.id;
    tff.rules = [...rules];
  } else {
    tff.id = null;
    tff.rules = [];
  }
  $('tffTitle').textContent = f ? 'Вид' : 'Новый вид';
  $('tffName').value = f?.name || '';
  paintFilterEditor();
  openOverlay($('tFilterOv'));
  setTimeout(() => $('tffName').focus({ preventScroll: true }), 60);
}
$('tffRules').onclick = e => {
  const b = e.target.closest('[data-r]');
  if (!b) return;
  const id = b.dataset.r, before = tff.rules;
  const next = aliveFilterRules(toggleFilterRule(before, id));
  if (!before.includes(id) && !next.includes(id) && before.length >= FILTER_RULES_MAX) toast(`До ${FILTER_RULES_MAX} условий в виде`);
  tff.rules = next;
  paintFilterEditor();
};
$('tffName').addEventListener('input', paintFilterEditor);
$('tffOk').onclick = () => {
  const name = $('tffName').value.trim().slice(0, TASK_LIM.filterName);
  const rules = aliveFilterRules(tff.rules);
  if (!name || !rules.length) return;
  if (filtersOf().length >= TASK_LIM.filters && !tff.id) return toast(`До ${TASK_LIM.filters} своих видов`);
  if (tff.id) {
    const f = findFilter(tff.id);
    if (!f) return;
    f.name = name; f.rules = [...rules]; f.updatedAt = Date.now();
  } else {
    filtersOf().push({ id: newFilterId(), name, rules: [...rules], updatedAt: Date.now() });
  }
  save();
  closeOverlay($('tFilterOv'));
  renderTasks();
};
$('tffDel').onclick = () => deleteFilter(tff.id);
