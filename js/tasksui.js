import { $, addDays, esc, key, parseKey, reducedMotion, setPref, todayKey, weekday, WEEKDAYS } from './core.js?v=1.2a';
import { IC } from './icons.js?v=1.2a';
import { openMenu, openOverlay } from './ui.js?v=1.2a';
import { render, viewDate } from './render.js?v=1.2a';
import { queueTips } from './tips.js?v=1.2a';
import { repLabel } from './repeat.js?v=1.2a';
import { isPrivate, unlocked } from './privacy.js?v=1.2a';
import { countSmartViews, dayLong, dayMarks, dayShort, dayTasks, doneHeading, dueLabel, effDay, ghostMarks, isOverdue, orderOf, overdueDay, overdueText, pendingToday, remindsOf, SECTIONS, SMART, smartFilter, subStats, taskGroups, taskWhen, tomorrowOf } from './tasks.js?v=1.2a';
import { curList, dayFolded, dayLimit, dayOn, dayPos, DONE_CAN_ARCHIVE, dotsOn, filtersOf, findFilter, findList, IC_BELL, IC_CHECK, IC_COPY, IC_DOWN, IC_FLAG, IC_LIST, IC_MOVE, IC_REP, IC_SEC, IC_WARN, isSection, LIST_STEP, listsOf, monthOf, screenTasks, smartList, swipeBtn, swipeW, TASK_LIMITS, TASK_POSITIONS, TASKS_DAY_STORE, TASKS_DOTS_STORE, TASKS_LIMIT_STORE, TASKS_POS_STORE, tv, visTasks } from './taskstate.js?v=1.2a';
import { allToToday, pendingDone } from './taskacts.js?v=1.2a';
import { canOrder, closeRow, enterSelect, exitSelect } from './taskrows.js?v=1.2a';
import { openListEditor, openListsSheet, paintListChips } from './tasklists.js?v=1.2a';
import { calHTML } from './taskpick.js?v=1.2a';
import { openViewsSheet, paintFilters, paintViewsSheet, setSmart } from './taskfilters.js?v=1.2a';
import { closeSearch, renderSearch } from './tasksearch.js?v=1.2a';
import { queueUnsynced } from './tasksync.js?v=1.2a';

function metaHTML(t, mode, today) {
  const parts = [];
  if (t.archivedAt) {
    if (t.date) parts.push(`<span>Когда: ${esc(dayShort(t.date, today))}</span>`);
    if (t.due) parts.push(`<span>Срок: ${esc(dayShort(t.due, today))}</span>`);
    return parts.length ? `<span class="t-meta">${parts.join('')}</span>` : '';
  }
  if (mode === 'agenda') mode = 'none-notime';
  if (mode === 'dueday' && !t.done) parts.push(`<span class="t-due late">${IC_FLAG}Срок</span>`);
  const late = !t.done && isOverdue(t, today);
  if (late) { const w = overdueText(t, today); parts.push(`<span class="warn">${esc(mode === 'list' ? w[0].toUpperCase() + w.slice(1) : `Просрочено · ${w}`)}</span>`); }
  else if (mode === 'when' && t.date) parts.push(`<span>${esc(taskWhen(t.date, today))}${t.time ? `, ${t.time}` : ''}</span>`);
  else if (t.time && !t.done && mode !== 'none-notime') parts.push(`<span>${t.time}</span>`);
  if (!t.done && t.due && mode !== 'dueday' && !(late && t.due < today)) { const d = dueLabel(t, today); parts.push(`<span class="t-due${d.tone ? ' ' + d.tone : ''}">${IC_FLAG}${esc(d.text)}</span>`); }
  if (t.rep && !t.done) parts.push(`<span class="t-rep">${IC_REP}<span>${esc(repLabel(t.rep))}</span></span>`);
  return parts.length ? `<span class="t-meta">${parts.join('')}</span>` : '';
}

export function taskActs(t) {
  if (t.done) return DONE_CAN_ARCHIVE ? ['copy', 'arch', 'del'] : ['copy', 'del'];
  return t.archivedAt ? ['copy', 'restore', 'del'] : ['copy', 'move', 'arch', 'del'];
}
const ACTS = { copy: [IC_COPY, 'Копия'], move: [IC_MOVE, 'Перенести'], arch: [IC.archive, 'В архив'], restore: [IC.reset, 'Вернуть'], del: [IC.trash.replace(' del-ic', ''), 'Удалить'] };
const actsHTML = list => list.map(a => `<button type="button" data-act="${a}"><i aria-hidden="true">${ACTS[a][0]}</i><span>${ACTS[a][1]}</span></button>`).join('');

function subsHTML(t, mode) {
  const s = subStats(t);
  if (!s.total) return '';
  const inner = `<span class="t-sp-n">${s.done} из ${s.total}</span><i class="t-sp" aria-hidden="true"><b style="width:${Math.round(s.done / s.total * 100)}%"></b></i>`;
  const label = `Подзадачи: ${s.done} из ${s.total}`;
  return mode === 'day' ? `<span class="t-subs" role="img" aria-label="${label}">${inner}</span>` : `<button type="button" class="t-subs" data-act="subs" aria-expanded="${tv.subOpen.has(t.id)}" aria-label="${label}">${inner}</button>`;
}
function subListHTML(t, mode) {
  if (mode === 'day' || !t.subs?.length || !tv.subOpen.has(t.id)) return '';
  return `<div class="t-sublist" role="group" aria-label="Подзадачи">${t.subs.map(s => `<button type="button" class="t-subitem${s.done ? ' done' : ''}" data-act="sub" data-id="${esc(t.id)}" data-s="${esc(s.id)}" role="checkbox" aria-checked="${s.done}"><span class="t-sbox">${IC_CHECK}</span><span class="t-subtext">${esc(s.text)}</span></button>`).join('')}</div>`;
}

function rowHTML(t, mode, today) {
  queueUnsynced();
  const meta = metaHTML(t, mode, today), bell = !t.done && !t.archivedAt && remindsOf(t).length ? `<span class="t-mbell" role="img" aria-label="Есть напоминание">${IC_BELL}</span>` : '';
  const ind = `<span class="t-ind">${t.note ? `<span class="t-mnote" role="img" aria-label="Есть заметка">${IC.note}</span>` : ''}${bell}</span>`;
  const acts = taskActs(t), sel = tv.sel && mode !== 'day', on = sel && tv.sel.has(t.id), pend = pendingDone.has(t.id);
  const box = sel ? `<button type="button" class="t-box t-selbox" role="checkbox" aria-checked="${on}" aria-label="Выбрать: ${esc(t.text)}">${IC_CHECK}</button>`
    : `<button type="button" class="t-box" role="checkbox" aria-checked="${t.done || pend}" aria-label="${esc(t.text)}">${IC_CHECK}</button>`;
  return `<div class="t-row${t.done ? ' done' : ''}${pend ? ' t-pend' : ''}${sel ? ' t-sel' : ''}${on ? ' on' : ''}" data-id="${esc(t.id)}" style="--sw:${swipeW(acts.length)}px;--sb:${swipeBtn(acts.length)}px">
    <div class="t-acts">${actsHTML(acts)}</div>

    <div class="t-fg">
      ${box}
      <button type="button" class="t-main"${mode !== 'day' && canOrder(t) ? ' aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"' : ''}><span class="t-text">${mode === 'agenda' && t.time && !t.done ? `<span class="t-tm">${t.time}</span>` : ''}${isPrivate(t) ? `<span class="t-lock" role="img" aria-label="Личная">${IC.lock}</span>` : ''}${esc(t.text)}</span>${meta}${ind}</button>${subsHTML(t, mode)}
    </div>
  </div>${subListHTML(t, mode)}`;
}

function agendaRow(t, today) {
  return rowHTML(t, 'agenda', today);
}
function lateHTML(list, today) {
  if (!list.length) return '';
  const head = `<div class="card t-late-bar"><button type="button" class="t-late-main" data-act="late-toggle" aria-expanded="${tv.lateOpen}">${IC_WARN}<span><b>Просрочено: ${list.length}</b><small>${list.length > 1 ? 'самая старая' : 'срок'} — ${esc(dayShort(overdueDay(list[0], today), today))}</small></span>${IC_DOWN}</button><button type="button" class="t-late-go" data-act="all-today">На сегодня</button></div>`;
  if (!tv.lateOpen) return `<section class="t-group late" data-day="late">${head}</section>`;
  return `<section class="t-group late open" data-day="late">${head}<div class="t-links t-late-links"><button type="button" class="t-link" data-act="all-arch">Всё в архив</button></div><div class="card t-list">${list.slice(0, tv.shown.overdue ||= LIST_STEP).map(t => rowHTML(t, 'list', today)).join('')}</div>${moreBtn('overdue', list.length)}</section>`;
}
function moreBtn(g, total) {
  const rest = total - (tv.shown[g] || LIST_STEP);
  return rest > 0 ? `<button type="button" class="t-more-btn" data-act="more" data-g="${g}">Показать ещё ${Math.min(rest, LIST_STEP)}</button>` : '';
}
function dayHead(k, today) {
  const d = parseKey(k), date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + (d.getFullYear() !== parseKey(today).getFullYear() ? ` ${d.getFullYear()} г.` : '');
  if (k === today) return ['Сегодня', `${WEEKDAYS[weekday(d)].toLowerCase()}, ${date}`];
  if (k === tomorrowOf(today)) return ['Завтра', `${WEEKDAYS[weekday(d)].toLowerCase()}, ${date}`];
  const wd = d.toLocaleDateString('ru-RU', { weekday: 'long' });
  return [wd[0].toUpperCase() + wd.slice(1), date];
}
function agendaHTML(g, today) {
  const out = [], todayOpen = g.today.filter(t => !t.done);
  if (g.today.length) {
    const [a, b] = dayHead(today, today);
    out.push(`<section class="t-group t-dayg" data-day="${today}"><h3 class="sec-h t-dh"><span>${a}</span><small>${esc(b)}</small><span class="cnt">${todayOpen.length}</span></h3><div class="card t-list">${g.today.slice(0, tv.shown.today ||= LIST_STEP).map(t => agendaRow(t, today)).join('')}</div>${moreBtn('today', g.today.length)}</section>`);
  }
  const lim = tv.shown.upcoming ||= LIST_STEP, days = new Map();
  for (const t of g.upcoming) { const k = effDay(t); if (!days.has(k)) days.set(k, []); days.get(k).push(t); }
  let shown = 0, rest = 0;
  for (const [k, list] of days) {
    if (shown >= lim) { rest += list.length; continue; }
    const take = list.slice(0, lim - shown);
    shown += take.length;
    rest += list.length - take.length;
    const [a, b] = dayHead(k, today);
    out.push(`<section class="t-group t-dayg" data-day="${k}"><h3 class="sec-h t-dh"><span>${esc(a)}</span><small>${esc(b)}</small><span class="cnt">${list.length}</span></h3><div class="card t-list">${take.map(t => agendaRow(t, today)).join('')}</div></section>`);
  }
  if (rest) out.push(`<button type="button" class="t-more-btn" data-act="more" data-g="upcoming">Показать ещё ${Math.min(rest, LIST_STEP)}</button>`);
  return out.join('');
}
function oneDayHTML(all, k, today) {
  const list = dayTasks(all, k, today);
  const [a, b] = dayHead(k, today), open = list.filter(t => !t.done).length;
  const add = `<button type="button" class="t-addrow" data-act="add" data-k="${k}">${IC.plus}<span>Добавить на этот день</span></button>`;
  const body = list.length ? `<div class="card t-list">${list.map(t => agendaRow(t, today)).join('')}${add}</div>` : `<div class="card t-dayempty"><p>На этот день задач нет</p>${add}</div>`;
  return `<section class="t-group t-dayg t-onlyday" data-day="${k}"><h3 class="sec-h t-dh"><span>${esc(a)}</span><small>${esc(b)}</small><span class="cnt">${open || ''}</span><button type="button" class="t-link t-alldays" data-act="all-days">Все дни</button></h3>${body}</section>`;
}
const isoWeek = d => { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - weekday(d)), y = new Date(t.getFullYear(), 0, 4); return 1 + Math.round((t - y) / 864e5 / 7 - (3 - weekday(y)) / 7); };
const wkStart = (today, wk = tv.wkOff) => { const d = parseKey(today); return addDays(d, wk * 7 - weekday(d)); };
function paintWeekHead(today) {
  const s = wkStart(today), e = addDays(s, 6), m = (d, y) => d.toLocaleDateString('ru-RU', { month: 'long', ...(y ? { year: 'numeric' } : {}) });
  const y = s.getFullYear() !== parseKey(today).getFullYear() || e.getFullYear() !== parseKey(today).getFullYear();
  const txt = s.getMonth() === e.getMonth() ? m(s, y) : `${m(s, false)} – ${m(e, y)}`;
  $('tWkMonth').innerHTML = `<b>${esc((txt[0].toUpperCase() + txt.slice(1)).replace(/ г\.$/, ''))}</b><span>· ${isoWeek(s)} неделя</span>${IC_DOWN}`;
  $('tWkToday').style.visibility = tv.wkOff || (tv.wday && tv.wday !== today) ? 'visible' : 'hidden';
}
{
  const vp = $('tWkVp'), track = $('tWkTrack'), GAP = 16;
  let start = null, dx = 0, dragging = false, pts = [], off = 0, peeks = {}, anim = null, after = null;
  const page = () => $('tWeek').offsetWidth + GAP;
  const move = x => { off = x; track.style.transform = x ? `translateX(${x}px)` : ''; };
  const peek = (s, wk) => {
    if (peeks[s]) return;
    const p = document.createElement('div');
    p.className = 't-week peek';
    p.inert = true;
    p.setAttribute('aria-hidden', 'true');
    p.style.left = s * page() + 'px';
    p.innerHTML = weekHTML(withoutPriv(screenTasks()), todayKey(), wk);
    track.append(p);
    peeks[s] = p;
  };
  const clear = () => { Object.values(peeks).forEach(p => p.remove()); peeks = {}; move(0); };
  const flush = () => {
    if (!anim) return;
    const a = anim, f = after;
    anim = after = null;
    a.cancel();
    f();
  };
  const settle = (to, ms, done) => {
    const a = anim = track.animate([{ transform: `translateX(${off}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing: 'cubic-bezier(.22, .75, .25, 1)' });
    after = done;
    move(to);
    a.onfinish = () => { if (anim !== a) return; anim = after = null; done(); };
  };
  const land = wk => () => { clear(); tv.wkOff = wk; tv.wday = null; renderList(); };
  const flip = wk => {
    flush();
    if (wk === tv.wkOff) { if (tv.wday) { tv.wday = null; renderList(); } return; }
    if (reducedMotion) return land(wk)();
    const s = wk > tv.wkOff ? 1 : -1;
    peek(s, wk);
    settle(-s * page(), 360, land(wk));
  };
  $('tWkPrev').onclick = () => flip(tv.wkOff - 1);
  $('tWkNext').onclick = () => flip(tv.wkOff + 1);
  $('tWkToday').onclick = () => flip(0);

  vp.addEventListener('pointerdown', e => {
    if ((start && e.pointerType === 'touch') || e.button !== 0) return;
    flush();
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dx = 0; dragging = false; pts = [];
  });
  vp.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const mx = e.clientX - start.x, my = e.clientY - start.y;
    if (!dragging) {
      if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.3) {
        if (Math.abs(my) > 12) start = null;
        return;
      }
      dragging = true;
      try { vp.setPointerCapture(e.pointerId); } catch {}
      if (!reducedMotion) [-1, 1].forEach(s => peek(s, tv.wkOff + s));
    }
    dx = mx;
    pts = [...pts.filter(p => e.timeStamp - p.t < 100), { x: e.clientX, t: e.timeStamp }];
    if (reducedMotion) return;
    const w = page();
    move(Math.max(-w, Math.min(w, dx)));
  });
  const end = e => {
    if (!start || start.id !== e.pointerId) return;
    start = null;
    if (!dragging) return;
    $('tWeekRow')._swiped = true;
    setTimeout(() => { $('tWeekRow')._swiped = false; }, 50);
    const s = dx < 0 ? 1 : -1, w = page(), a = pts[0], b = pts[pts.length - 1];
    const v = a && b && b.t - a.t > 8 ? (b.x - a.x) / (b.t - a.t) : 0;
    const go = e.type === 'pointerup' && (Math.abs(dx) >= w * .25 || (Math.abs(v) > .35 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 24));
    const wk = tv.wkOff + s;
    if (go && reducedMotion) return land(wk)();
    if (go) {
      peek(s, wk);
      settle(-s * w, Math.round(Math.min(340, Math.max(160, (w - Math.abs(off)) / Math.max(Math.abs(v), .9)))), land(wk));
    } else if (off) settle(0, Math.round(Math.min(320, 160 + Math.abs(off))), clear);
    else clear();
  };
  vp.addEventListener('pointerup', end);
  vp.addEventListener('pointercancel', end);
}
const dotColors = m => [...new Set((m?.l || []).map(id => findList(id)?.color || ''))].slice(0, 3);
const dotB = (c, cls = '') => `<b${cls ? ` class="${cls}"` : ''}${c ? ` style="background:${esc(c)}"` : ''}></b>`;
export function openDots(m, k, today) {
  if (!m.n) return '';
  const cs = dotColors(m), late = m.late && k < today ? 'late' : '';
  if (cs.length > 1) return cs.map((c, i) => dotB(i || !late ? c : '', i ? '' : late)).join('');
  return dotB(late ? '' : cs[0], late) + (m.n > 1 ? dotB(cs[0]) : '');
}
function weekDot(m) {
  if (!m?.n) return '<i class="no"></i>';
  const cs = dotColors(m);
  return cs.length > 1 ? `<i class="multi">${cs.map(c => dotB(c)).join('')}</i>` : `<i${cs[0] ? ` style="background:${esc(cs[0])}"` : ''}></i>`;
}
function weekHTML(all, today, wk = tv.wkOff) {
  const marks = dayMarks(all, today), base = wkStart(today, wk);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(base, i), k = key(d), m = marks[k];
    return `<button type="button" class="t-wd${k === today ? ' now' : ''}${tv.wday === k ? ' sel' : ''}" data-wk="${k}" aria-pressed="${tv.wday === k}" aria-label="${esc(dayLong(k, today))}${m?.n ? `, задач: ${m.n}` : ''}"><small>${WEEKDAYS[weekday(d)]}</small><b>${d.getDate()}</b>${weekDot(m)}</button>`;
  }).join('');
}
function groupHTML(title, list, mode, today, extra = {}) {
  if (!list.length) return '';
  const lim = extra.g ? (tv.shown[extra.g] ||= LIST_STEP) : list.length, rest = list.length - lim;
  const more = rest > 0 ? `<button type="button" class="t-more-btn" data-act="more" data-g="${extra.g}">Показать ещё ${Math.min(rest, LIST_STEP)}</button>` : '';
  return `<section class="t-group${extra.cls ? ' ' + extra.cls : ''}">
    <h3 class="sec-h">${extra.icon || ''}<span>${title}</span>${extra.action ? `<span class="cnt t-cnt-late">${list.length}</span>${extra.action}` : `<span class="cnt">${extra.count ?? list.length}</span>`}</h3>
    <div class="card t-list">${list.slice(0, lim).map(t => rowHTML(t, mode, today)).join('')}</div>${more}
  </section>`;
}

/** Active private tasks for the dedicated section (habits-style). */
const activePriv = tasks => tasks.filter(t => isPrivate(t) && !t.done && !t.archivedAt);
export const withoutPriv = tasks => unlocked ? tasks.filter(t => !isPrivate(t)) : tasks;

function privSectionHTML(all, today) {
  if (!unlocked) return '';
  const list = activePriv(all).slice().sort((a, b) => {
    const x = effDay(a) || '', y = effDay(b) || '';
    return x < y ? -1 : x > y ? 1 : orderOf(a) - orderOf(b);
  });
  const empty = !list.length;
  return `<section class="t-group t-priv-sec" data-priv="1">
    <h3 class="sec-h"><span class="sec-t">${IC.lock}<span>Личные</span></span><span class="cnt">${list.length || ''}</span></h3>
    ${empty
      ? `<p class="t-priv-empty">Отметьте задачу как личную в карточке — она будет только здесь, пока личное открыто.</p>`
      : `<div class="card t-list">${list.map(t => rowHTML(t, 'list', today)).join('')}</div>`}
  </section>`;
}

function emptyHTML() {
  return `<div class="empty t-empty"><div class="t-empty-ic">${IC_LIST}</div><b>Здесь будут Ваши дела</b><p>Нажмите «+», запишите первое дело и выберите день, когда им заняться. Оно появится на экране этого дня.</p></div>`;
}

export function renderList() {
  closeRow();
  const today = todayKey(), all = screenTasks(), main = withoutPriv(all), g = taskGroups(main, today);
  paintListChips();
  $('tWeek').innerHTML = weekHTML(main, today);
  paintWeekHead(today);
  const priv = privSectionHTML(all, today);
  if (tv.wday) {
    $('tItems').innerHTML = priv + oneDayHTML(main, tv.wday, today);
    return;
  }
  const nothing = !main.length && !activePriv(all).length;
  if (nothing) {
    const bare = curList() === 'all' ? emptyHTML() : '<p class="t-snone">В этом списке пока нет задач</p>';
    // Keep the usual empty state; private tip stays discoverable when unlocked.
    $('tItems').innerHTML = unlocked ? bare + priv : bare;
    return;
  }
  $('tItems').innerHTML = priv + [
    lateHTML(g.overdue, today),
    agendaHTML(g, today),
    groupHTML('Без даты', g.nodate, 'none', today, { g: 'nodate' }),
  ].join('');
}

export function monthMarks(tasks, today = todayKey(), month = null) {
  const marks = dayMarks(tasks, today);
  if (month) {
    const from = key(new Date(month.getFullYear(), month.getMonth(), 1)), last = key(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    for (const k of Object.keys(ghostMarks(tasks, from, last, today))) (marks[k] ??= { n: 0, late: false }).g = true;
  }
  for (const t of tasks) if (t.done && t.doneAt) (marks[t.doneAt] ??= { n: 0, late: false }).d = true;
  return marks;
}
function renderMonth() {
  closeRow();
  const today = todayKey(), all = screenTasks(), main = withoutPriv(all), list = dayTasks(main, tv.day, today);
  paintListChips();
  $('tCal').innerHTML = calHTML(tv.month, tv.day, monthMarks(main, today, tv.month), today, true);
  $('tMonthHead').innerHTML = `<span>${esc(tv.day === today ? `Сегодня, ${dayLong(tv.day, today)}` : dayLong(tv.day, today))}</span><span class="cnt">${list.length}</span>`;
  $('tMonthItems').innerHTML = privSectionHTML(all, today)
    + list.map(t => rowHTML(t, t.due === tv.day && t.date !== tv.day ? 'dueday' : t.date && t.date !== tv.day ? 'list' : 'none', today)).join('');
}

export function renderTasks() {
  for (const b of $('tTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.t === tv.tab);
  if (tv.sel && (!tv.smart && tv.tab !== 'list')) exitSelect(false);
  const okSmart = id => !!id && (id !== 'priv' || unlocked) && (isSection(id) || SMART.some(x => x[0] === id) || (String(id).startsWith('f:') && !!findFilter(id.slice(2))));
  const sm = okSmart(tv.smart) ? tv.smart : (tv.smart = null);
  $('tTabs').hidden = !!sm;
  $('tWeekRow').hidden = $('tWkHead').hidden = !!sm || tv.tab !== 'list';
  const filterView = !!sm && !isSection(sm);
  $('tsFilters').hidden = $('tSearch').hidden && !filterView;
  $('tLists').hidden = !$('tSearch').hidden || !!sm;
  if (!$('tsFilters').hidden || $('tViewsOv')._shown) {
    const counts = countSmartViews(screenTasks(), todayKey(), { unlocked, filters: filtersOf() });
    if (!$('tsFilters').hidden) paintFilters(counts);
    if ($('tViewsOv')._shown) paintViewsSheet(counts);
  }
  $('tListView').hidden = !sm && tv.tab !== 'list';
  $('tMonthView').hidden = !!sm || tv.tab !== 'month';
  // Clear inactive panes so locked private HTML never lingers in hidden DOM.
  if (sm) {
    $('tItems').innerHTML = '';
    $('tWeek').innerHTML = '';
    $('tMonthItems').innerHTML = '';
    $('tCal').innerHTML = '';
    renderSmart();
  } else if (tv.tab === 'list') {
    $('tMonthItems').innerHTML = '';
    $('tCal').innerHTML = '';
    renderList();
  } else {
    $('tItems').innerHTML = '';
    $('tWeek').innerHTML = '';
    renderMonth();
  }
  if (!$('tSearch').hidden) renderSearch();
  else $('tsResults').innerHTML = '';
}

export function openTasks() {
  exitSelect(false);
  tv.wday = null;
  tv.wkOff = 0;
  tv.tab = 'list';
  tv.shown = {};
  tv.smart = null;
  closeSearch();
  tv.day = todayKey();
  tv.month = monthOf(tv.day);
  renderTasks();
  openOverlay($('tasksOv'));
  $('tSheet').scrollTop = 0;
  queueTips(700);
}
$('tasksBtn').onclick = () => openTasks();
function toggleMonth() {
  exitSelect(false);
  tv.smart = null;
  tv.tab = tv.tab === 'month' ? 'list' : 'month';
  renderTasks();
}
$('tWkMonth').onclick = () => toggleMonth();
const IC_SELECT = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M7.5 12l3 3 6-6"/></svg>';
const IC_MONTH = '<svg class="ic" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="16" rx="3.5"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>';
const IC_LISTS = '<svg class="ic" viewBox="0 0 24 24"><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></svg>';
$('tMoreBtn').onclick = () => {
  const all = screenTasks(), today = todayKey(), sm = tv.smart ? tv.smart : null;
  const lateN = withoutPriv(all).filter(t => isOverdue(t, today)).length;
  openMenu($('tMoreBtn'), [
    { header: 'Разделы' },
    ...SECTIONS.map(([id, name]) => {
      const n = smartFilter(id, all, today, { unlocked }).length;
      return { icon: IC_SEC[id], label: name, note: String(n), disabled: !n && sm !== id, run: () => { closeSearch(); setSmart(id); } };
    }),
    '-',
    ...(lateN ? [{ icon: IC_WARN, label: 'Перенести просроченное на сегодня', note: String(lateN), run: () => allToToday() }] : []),
    { icon: IC_SELECT, label: 'Выбрать задачи', disabled: !sm && tv.tab !== 'list', run: () => enterSelect() },
    { icon: IC_MONTH, label: tv.tab === 'month' ? 'Только неделя' : 'Месяц целиком', disabled: !!sm, run: () => toggleMonth() },
    { icon: IC_LISTS, label: listsOf().length ? 'Изменить списки' : 'Создать список', run: () => (listsOf().length ? openListsSheet() : openListEditor()) },
    '-',
    { label: 'Виды…', note: String(SMART.filter(([id]) => id !== 'priv' || unlocked).length + filtersOf().length), run: () => openViewsSheet() },
  ]);
};
$('tWeek').onclick = e => {
  const b = e.target.closest('[data-wk]');
  if (!b || $('tWeekRow')._swiped) return;
  tv.wday = tv.wday === b.dataset.wk ? null : b.dataset.wk;
  renderList();
  $('tItems').animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: reducedMotion ? 0 : 220, easing: 'ease-out' });
};
$('tTabs').onclick = e => {
  const b = e.target.closest('button[data-t]');
  if (!b || b.dataset.t === tv.tab) return;
  exitSelect(false);
  tv.tab = b.dataset.t;
  renderTasks();
};
$('tCal').onclick = e => {
  if (e.target.closest('[data-fold]')) return toggleMonth();
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    tv.month = new Date(tv.month.getFullYear(), tv.month.getMonth() + +nav.dataset.nav, 1);
    return renderMonth();
  }
  const c = e.target.closest('[data-k]');
  if (!c) return;
  tv.day = c.dataset.k;
  tv.month = monthOf(tv.day);
  renderMonth();
};
function smartDayOf(id, t, today) {
  if (id === 'done') return t.doneAt;
  if (id === 'someday' || id === 'arch') return '';
  if (id === 'due') return t.due;
  return effDay(t);
}
function renderSmart() {
  closeRow();
  const today = todayKey(), id = tv.smart, list = smartList(id), sec = isSection(id);
  paintListChips();
  if (!list.length) { $('tItems').innerHTML = `<p class="t-snone">${sec ? 'Здесь пока пусто' : 'Таких задач нет'}</p>`; return; }
  const shown = list.slice(0, tv.smartShown), groups = [];
  for (const t of shown) {
    const k = smartDayOf(id, t, today) || '';
    if (!groups.length || groups.at(-1).k !== k) groups.push({ k, items: [] });
    groups.at(-1).items.push(t);
  }
  const head = k => !k ? 'Без даты' : id === 'done' ? doneHeading(k, today) : taskWhen(k, today);
  const rest = list.length - shown.length, plain = id === 'someday' || id === 'arch';
  $('tItems').innerHTML = groups.map(g => `<section class="t-group">${plain ? '' : `<h3 class="sec-h"><span>${esc(head(g.k))}</span><span class="cnt">${g.items.length}</span></h3>`}<div class="card t-list">${g.items.map(t => rowHTML(t, 'none', today)).join('')}</div></section>`).join('')
    + (rest > 0 ? `<button type="button" class="t-more-btn" data-act="smart-more">Показать ещё ${Math.min(rest, LIST_STEP)}</button>` : '');
}

export function renderDayTasks() {
  const today = todayKey(), k = key(viewDate), box = $('dayTasks');
  syncSettings();
  const left = pendingToday(visTasks(), today), badge = $('tasksBadge');
  badge.hidden = !left;
  badge.textContent = left > 9 ? '9+' : left;
  $('tasksBtn').setAttribute('aria-label', left ? `Задачи, на сегодня: ${left}` : 'Задачи');
  if ($('tasksOv')._shown) renderTasks();
  const raw = dayOn() ? dayTasks(visTasks(), k, today) : [], list = k >= today ? raw.filter(t => !t.done) : raw;
  const allDone = !list.length && k === today && raw.length > 0;
  const anchor = dayPos() === 'bottom' ? $('archive') : $('futureNote');
  if (box.nextElementSibling !== anchor) anchor.before(box);
  box.hidden = !list.length && !allDone;
  closeRow();
  if (allDone) { box.innerHTML = `<div class="card t-alldone" role="status">${IC_CHECK}<span>Все задачи на сегодня выполнены</span></div>`; return; }
  if (!list.length) { box.innerHTML = ''; return; }
  const limit = dayLimit(), all = tv.dayOpen === k, shown = all ? list : list.slice(0, limit), rest = list.length - shown.length;
  const done = list.filter(t => t.done).length;
  const fold = dayFolded(), head = `<button type="button" class="t-day-head" data-act="day-fold" aria-expanded="${!fold}">${IC_LIST}<span class="sec-t">Задачи</span><span class="cnt">${k >= today && done === 0 ? list.length : `${done} из ${list.length}`}</span>${IC_DOWN}</button>`;
  box.innerHTML = `<div class="card t-list">${head}${fold ? '' : `${shown.map(t => rowHTML(t, 'day', today)).join('')}
      ${rest > 0 ? `<button type="button" class="t-more" data-act="day-more">Ещё ${rest}</button>` : ''}
      ${k > today ? `<button type="button" class="t-addrow" data-act="add" data-k="${k}">${IC.plus}<span>Добавить на этот день</span></button>` : ''}`}
    </div>`;
}

function syncSettings() {
  $('tDaySwitch').setAttribute('aria-checked', dayOn());
  $('tDotsSwitch').setAttribute('aria-checked', dotsOn());
  const n = dayLimit();
  $('tLimitSeg').innerHTML = TASK_LIMITS.map(v => `<button type="button" role="radio" aria-checked="${v === n}" data-v="${v}">${v}</button>`).join('');
  const pos = dayPos();
  $('tPosSeg').innerHTML = TASK_POSITIONS.map(([v, l]) => `<button type="button" role="radio" aria-checked="${v === pos}" data-v="${v}">${l}</button>`).join('');
}
$('tPosSeg').onclick = e => {
  const v = e.target.closest('[data-v]')?.dataset.v;
  if (!v) return;
  setPref(TASKS_POS_STORE, v);
  render();
};
$('tDaySwitch').onclick = () => { setPref(TASKS_DAY_STORE, dayOn() ? '0' : '1'); render(); };
$('tDotsSwitch').onclick = () => { setPref(TASKS_DOTS_STORE, dotsOn() ? '0' : '1'); render(); };
$('tLimitSeg').onclick = e => {
  const v = e.target.closest('[data-v]')?.dataset.v;
  if (!v) return;
  setPref(TASKS_LIMIT_STORE, v);
  render();
};
