import { $, addDays, DAY_C, days, EASE, EASE_STD, esc, fmtLong, getPref, GROUP_STORE, HERO_C, isToday, key, LEGEND_STORE, MONTHS_SHORT, mv, NS, parseKey, reducedMotion, setPref, spring, STORE, TIMES, todayKey, VIEW_STORE, VIEWS, weekday, WEEKDAYS, withYear } from './core.js?v=1.2b';
import { IC, setIcon } from './icons.js?v=1.2b';
import { activeOn, count, dayProgress, findHabit, isDue, isStat, load, perfectStreak, plannedHabits, save, sealedPending, setMap, setState, state, streak, streakText, targetOn, vaultLocked, saveWarned } from './storage.js?v=1.2b';
import { askConfirm, closeMenu, closeOverlay, countTo, flipAfter, openOverlay, shownOverlays, toast } from './ui.js?v=1.2b';
import { drawEmptyTpl, openCats, openForm } from './form.js?v=1.2b';
import { hist, openHistory, renderHistory, setHist } from './history.js?v=1.2b';
import { userName } from './settings.js?v=1.2b';
import { queueTips } from './tips.js?v=1.2b';
import { isPrivate, privateHabits, shownTasks, unlocked, visibleHabits } from './privacy.js?v=1.2b';
import { openLockSettings } from './lock.js?v=1.2b';
import { renderGoalStrip } from './goalsui.js?v=1.2b';
import { dayMarks, dayTasks } from './tasks.js?v=1.2b';
import { dotsOn, tasksOf } from './taskstate.js?v=1.2b';
import { renderDayTasks } from './tasksui.js?v=1.2b';
import { hasDek, isSealed, vaultEnabled } from './vault.js?v=1.2b';
import { buildCard, metaRO, pressKey, updateCard } from './cards.js?v=1.2b';
import { celebrate } from './fx.js?v=1.2b';

export function paintTaskMarks() {
  const marks = dotsOn() ? dayMarks(shownTasks(tasksOf()), todayKey()) : {};
  for (const b of document.querySelectorAll('#days > *, .peek > *')) {
    if (!b._k) continue;
    b.classList.toggle('has-tasks', !!marks[b._k]);
    b.classList.toggle('late-tasks', !!marks[b._k]?.late);
  }
}

export let viewDate = new Date();
export const cards = new Map();

export const GROUPS = {
  time: { label: 'По времени дня', hint: 'Утро, день, вечер' },
  custom: { label: 'По категориям', hint: 'Ваши группы, например «Спорт»' },
  none: { label: 'Одним списком', hint: 'Без групп, в Вашем порядке' },
};
export let groupMode = 'time';
export const catName = id => state.categories.find(c => c.id === id)?.name;

export function sectionDefs() {
  const defs = groupMode === 'time' ? TIMES.map(t => ({ id: 't:' + t.v, label: `${t.icon} ${t.v === 'any' ? 'В любое время' : t.label}` }))
    : groupMode === 'custom' ? [...state.categories.map(c => ({ id: 'c:' + c.id, label: c.name })), { id: 'c:', label: 'Без категории' }]
    : [{ id: 'all', label: '' }];
  return [...defs, { id: 'off', label: '💤 Не сегодня' }];
}
export function sectionOf(h) {
  if (!isDue(h, viewDate) && !count(h, viewDate)) return 'off';
  return groupMode === 'time' ? 't:' + h.time : groupMode === 'custom' ? 'c:' + (h.cat || '') : 'all';
}

export const SEC_FOLD_STORE = NS + '-sec-fold';
export function secFolded() {
  try { const v = JSON.parse(getPref(SEC_FOLD_STORE, '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function toggleSection(sec) {
  const id = sec.dataset.sec, list = sec.querySelector('.list'), cur = secFolded(), fold = !cur.includes(id);
  setPref(SEC_FOLD_STORE, JSON.stringify(fold ? [...cur, id] : cur.filter(x => x !== id)));
  sec.querySelector('.sec-h').setAttribute('aria-expanded', !fold);
  list.getAnimations().forEach(a => a.cancel());
  flipAfter(sec, () => sec.classList.toggle('folded', fold));
  if (!fold && !reducedMotion) list.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}
$('sections').addEventListener('click', e => {
  const h = e.target.closest('.sec-h[role=button]');
  if (h && !e.target.closest('button, a, input')) toggleSection(h.closest('.section'));
});
$('sections').addEventListener('keydown', e => {
  const h = e.target.closest?.('.sec-h[role=button]');
  if (h && e.target === h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleSection(h.closest('.section')); }
});
export const sectionEls = new Map();
export function sectionEl(id) {
  let el = sectionEls.get(id);
  if (!el) {
    el = document.createElement('section');
    el.className = 'section';
    el.hidden = true;
    el.dataset.sec = id;
    el.innerHTML = `<div class="sec-h" role="button" tabindex="0" aria-expanded="true"><span class="sec-t"></span><span class="cnt"></span><svg class="ic sec-chev" viewBox="0 0 24 24"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg></div><div class="list"></div>`;
    sectionEls.set(id, el);
  }
  return el;
}

export let reordering = false;
export function setReorder(on) {
  if (reordering === on) return;
  reordering = on;
  closeMenu();
  document.body.classList.toggle('reordering', on);
  $('reorderBar').hidden = !on;
  syncFutureNote();
  if (on) $('sections').querySelector('.section:not([hidden]) .habit:not(.leaving) .drag-handle')?.focus({ preventScroll: true });
}
$('reorderDone').onclick = () => setReorder(false);

export const liveCards = list => [...list.children].filter(c => c.classList.contains('habit') && !c.classList.contains('leaving'));

export function commitOrder(list) {
  const ids = liveCards(list).map(c => c.dataset.id), set = new Set(ids);
  const byId = new Map(state.habits.map(h => [h.id, h]));
  const slots = state.habits.map((h, i) => set.has(h.id) ? i : -1).filter(i => i >= 0);
  slots.forEach((slot, k) => { state.habits[slot] = byId.get(ids[k]); });
  save();
}

export const stripCache = new Map();
export function stripLayout(view, cacheKey) {
  let L = stripCache.get(cacheKey);
  if (!L) {
    if (stripCache.size > 8) stripCache.clear();
    L = buildStripLayout(view);
    L.keys = L.days.map(key);
    L.wd = L.days.map(weekday);
    stripCache.set(cacheKey, L);
  }
  return L;
}
export function buildStripLayout(view) {
  const vd = viewDate, mon = d => MONTHS_SHORT[d.getMonth()];
  if (view.cells === 'days') {
    const n = view.days, days = Array.from({ length: n }, (_, i) => addDays(vd, i - n + 1));
    const col = [], tracks = [];
    days.forEach((d, i) => {
      if (i > 0 && weekday(d) === 0) tracks.push('4px');
      tracks.push('minmax(0, 1fr)');
      col.push(tracks.length);
    });
    let html = '', end = -1;
    days.forEach((d, i) => {
      const first = d.getDate() === 1;
      const soonFirst = days.slice(i + 1, i + 4).some(x => x.getDate() === 1);
      let text = null, span = 2;
      if (i === 0 || first) { text = `${d.getDate()} ${mon(d)}`; span = 4; }
      else if (weekday(d) === 0 && !soonFirst) text = String(d.getDate());
      if (text && i > end && i + span <= n + 1) { html += `<span class="sl" style="grid-column:${col[i]} / span ${span}">${text}</span>`; end = i + span - 1; }
    });
    return {
      cls: 'row', days,
      html: `<div class="sh"><span>${view.head}</span><b class="sh-r"></b></div><div class="srow" style="grid-template-columns:${tracks.join(' ')}">${days.map((_, i) => `<i style="grid-column:${col[i]}"></i>`).join('')}${html}</div>`,
    };
  }
  const W = view.weeks, start = addDays(vd, -weekday(vd) - (W - 1) * 7);
  const days = Array.from({ length: W * 7 }, (_, i) => addDays(start, i));
  let months = '', end = -1;
  for (let c = 0; c < W; c++) {
    const wk = days.slice(c * 7, c * 7 + 7), firstOf = wk.find(d => d.getDate() === 1);
    const label = firstOf || (c === 0 && !days.slice(7, 21).some(d => d.getDate() === 1) ? wk[0] : null);
    if (label && c > end && (W <= 20 || (label.getMonth() - vd.getMonth()) % 2 === 0)) { months += `<span class="ml" style="grid-column:${c + 2} / span 3">${mon(label)}</span>`; end = c + 2; }
  }
  const wl = [0, 2, 4].map(r => `<span class="wl" style="grid-row:${r + 2}">${WEEKDAYS[r]}</span>`).join('');
  const cells = days.map((_, i) => `<i style="grid-area:${(i % 7) + 2} / ${Math.floor(i / 7) + 2}"></i>`).join('');
  return {
    cls: W > 20 ? 'y' : 'q', days,
    html: `<div class="sh"><span>${view.head}</span><b class="sh-r"></b></div><div class="sgrid" style="--w:${W}">${months}${wl}${cells}</div>`,
  };
}

export const LEGEND_DAYS = 7;
export function legendOff() {
  if (getPref(LEGEND_STORE, '')) return true;
  const first = state.habits.reduce((m, h) => (!m || h.created < m ? h.created : m), '');
  if (!first || first > key(addDays(new Date(), -LEGEND_DAYS))) return false;
  setPref(LEGEND_STORE, '1');
  return true;
}
export function renderLegend() {
  const v = VIEWS[document.body.dataset.view];
  $('viewLegend').hidden = !visibleHabits(state).some(h => !h.archived) || legendOff() || listTucked();
  $('viewLegend').classList.toggle('round', !v.cells);
  $('viewLegend').title = v.label;
  $('viewLegend').innerHTML = `<span><i class="lg3"></i>выполнено</span><span><i class="lg1"></i>частично</span>
    <span><i class="lgs"></i>пропуск</span>${v.cells ? '' : '<span><i class="lgo"></i>не в плане</span>'}`;
}

export function removeCard(el) {
  metaRO?.unobserve(el.querySelector('.meta'));
  el.classList.add('leaving');
  if (reducedMotion) return el.remove();
  const h = el.offsetHeight, out = mv('translateX(-16px)', 'translateX(-36px) scale(.94)');
  el.animate([
    { opacity: 1, transform: 'none', height: h + 'px' },
    { opacity: 0, transform: out, height: h + 'px', offset: .45 },
    { opacity: 0, transform: out, height: 0, paddingTop: 0, paddingBottom: 0, borderWidth: 0, marginBottom: '-10px' },
  ], { duration: mv(380, 480), easing: EASE }).onfinish = () => el.remove();
}

export let wasAllDone = null;
let futureOpen = '';
const dayAhead = () => key(viewDate) > todayKey();
const listTucked = () => dayAhead() && futureOpen !== key(viewDate) && !reordering && visibleHabits(state).some(h => !h.archived);
function syncFutureNote() {
  const note = $('futureNote'), tucked = listTucked();
  note.hidden = !dayAhead() || !visibleHabits(state).some(h => !h.archived);
  $('sections').hidden = tucked;
  if (note.hidden) return;
  const planned = dayProgress(viewDate).total, any = activeOn(viewDate).length > 0;
  $('fnTitle').textContent = planned ? 'Время привычек ещё не пришло' : 'На этот день привычек нет';
  $('fnText').textContent = planned ? `Отметить их можно будет, когда наступит этот день. Запланировано: ${planned}.` : 'Ничего отмечать не нужно.';
  $('fnToggle').hidden = !any;
  $('fnToggle').textContent = tucked ? 'Показать привычки' : 'Скрыть привычки';
  $('fnToggle').setAttribute('aria-expanded', !tucked);
}
$('fnToggle').onclick = () => {
  futureOpen = futureOpen === key(viewDate) ? '' : key(viewDate);
  syncFutureNote();
  if (!$('sections').hidden && !reducedMotion) $('sections').animate({ opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 340, easing: EASE_STD });
  renderLegend();
  renderArchive();
};
const IC_VIEW = '<svg class="ic" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2.2"/></svg>';
export let firstRender = true;
let entering = 0;
export const nextEnter = () => entering++;
let lastOrder = '', lastDayKey = '';
export function renderGlance(d = new Date(), loading = false) {
  const hs = plannedHabits(d), p = dayProgress(d, hs), k = key(d);
  const pending = hs.filter(h => count(h, d) < targetOn(h, d));
  const tasks = dayTasks(tasksOf().filter(t => !isPrivate(t)), k, k).filter(t => !t.done);
  const list = (items, limit, label) => {
    const rows = items.slice(0, limit).map(item => '<li>' + esc(label(item)) + '</li>');
    if (items.length > limit) rows.push('<li>Ещё ' + (items.length - limit) + '</li>');
    return rows.join('');
  };
  $('glancePct').textContent = p.total ? Math.round(p.frac * 100) + '%' : '—';
  const empty = loading && !p.total ? 'Обновляем данные…' : p.total ? 'Всё выполнено' : visibleHabits(state).some(h => !h.archived)
    ? 'На сегодня привычек нет' : 'Создайте первую привычку';
  $('glanceHabits').innerHTML = list(pending, 5, h => h.name + ': ' + count(h, d) + '/' + targetOn(h, d))
    || '<li>' + empty + '</li>';
  $('glanceTasks').innerHTML = list(tasks, 3, t => t.text);
}

export function paintVaultBanner() {
  const el = $('vaultBanner');
  if (!el) return;
  el.hidden = !(vaultLocked || isSealed(sealedPending) || (vaultEnabled() && !hasDek()));
}
export function paintSaveBanner() {
  $('saveBanner').hidden = !saveWarned;
}
export function render() {
  paintVaultBanner();
  if (!$('glance').hidden) renderGlance();
  const now = new Date(), hr = now.getHours();
  const uname = userName();
  $('setNameVal').textContent = uname || 'Не указано';
  $('hello').innerHTML = isToday(viewDate)
    ? esc(hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер') + (uname ? ', ' + esc(uname) : '') +
      ` · <span class="hello-date">${withYear(now.toLocaleDateString('ru-RU'))}</span>`
    : esc(viewDate.toLocaleDateString('ru-RU', { weekday: 'long' }));
  const otherYear = viewDate.getFullYear() !== now.getFullYear();
  $('title').textContent = isToday(viewDate) ? 'Сегодня'
    : otherYear ? withYear(viewDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }))
    : viewDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  $('todayBtn').hidden = isToday(viewDate);
  renderWeek();

  const active = visibleHabits(state).filter(h => !h.archived);
  const habits = activeOn(viewDate);
  const priv = privateHabits(state), privLive = priv.filter(h => !h.archived && key(viewDate) >= h.created);
  $('empty').hidden = active.length > 0;
  if (!active.length) drawEmptyTpl();
  document.body.classList.toggle('no-habits', !active.length);

  const ids = new Set([...habits, ...privLive].map(h => h.id));
  for (const [id, el] of cards) if (!ids.has(id)) { cards.delete(id); removeCard(el); }

  const defs = sectionDefs();
  const bySection = Object.fromEntries(defs.map(s => [s.id, []]));
  for (const h of habits) (bySection[sectionOf(h)] ?? bySection.off).push(h);

  const order = defs.map(s => s.id + ':' + bySection[s.id].map(h => h.id).join()).join('|'), dayK = key(viewDate);
  const before = !firstRender && !reducedMotion && !reordering && order !== lastOrder && dayK === lastDayKey
    ? new Map([...cards].filter(([, el]) => el.isConnected && !el.classList.contains('leaving') && el.offsetParent).map(([id, el]) => [id, el.getBoundingClientRect().top])) : null;
  lastOrder = order; lastDayKey = dayK;

  const box = $('sections');
  let prevSec = null;
  for (const s of defs) {
    const sec = sectionEl(s.id);
    const want = prevSec ? prevSec.nextElementSibling : box.firstElementChild;
    if (sec !== want) box.insertBefore(sec, want);
    prevSec = sec;
    sec.querySelector('.sec-t').textContent = s.label;
    sec.classList.toggle('plain', !s.label);
    const fold = !!s.label && secFolded().includes(s.id);
    sec.classList.toggle('folded', fold);
    sec.querySelector('.sec-h').setAttribute('aria-expanded', !fold);
  }

  const nextLive = n => { while (n && n.classList.contains('leaving')) n = n.nextElementSibling; return n; };
  for (const s of defs) {
    const sec = sectionEl(s.id), list = sec.querySelector('.list'), hs = bySection[s.id];
    let prev = null;
    for (const h of hs) {
      let el = cards.get(h.id);
      if (!el) { el = buildCard(h.id); cards.set(h.id, el); }
      const want = nextLive(prev ? prev.nextElementSibling : list.firstElementChild);
      if (el !== want) list.insertBefore(el, want);
      prev = el;
      sec.hidden = false;
      updateCard(el, h);
    }
    sec.hidden = !hs.length;
    const doneN = hs.filter(h => count(h, viewDate) >= targetOn(h, viewDate)).length;
    sec.querySelector('.cnt').textContent = s.id === 'off' ? '' : `${doneN} / ${hs.length}`;
  }
  const live = new Set(defs.map(s => s.id));
  for (const [id, sec] of sectionEls) {
    if (live.has(id)) continue;
    sec.hidden = true;
    if (!sec.querySelector('.habit')) { sec.remove(); sectionEls.delete(id); }
  }
  if (before) for (const [id, top] of before) {
    const el = cards.get(id);
    if (!el?.isConnected || el.classList.contains('leaving') || !el.offsetParent) continue;
    const dy = top - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: mv(300, 440), easing: mv(EASE, spring()) });
  }
  renderPrivate(privLive, priv.filter(h => h.archived));

  renderHero();
  syncFutureNote();
  firstRender = false;
  renderLegend();
  renderArchive();
  renderGoalStrip();
  renderDayTasks();
  queueTips();
  window.dispatchEvent(new Event('rendered'));
}

const FUTURE_WEEKS = 52;
const weekStart = d => addDays(d, -weekday(d));
function fillWeek(el, vd) {
  const start = weekStart(vd), tk = todayKey(), marks = dotsOn() ? dayMarks(shownTasks(tasksOf()), tk) : {};
  [...el.children].forEach((b, i) => {
    const d = addDays(start, i), k = key(d), p = dayProgress(d);
    b.querySelector('.dn').textContent = d.getDate();
    b.querySelector('.prog').style.strokeDashoffset = DAY_C * (1 - p.frac);
    b.classList.toggle('sel', k === key(vd));
    b.classList.toggle('today', k === tk);
    const was = b._k === k && b.classList.contains('perfect'), perfect = p.total > 0 && p.done === p.total;
    b.classList.toggle('perfect', perfect);
    if (perfect && !was && b._k === k && el.id === 'days' && !reducedMotion)
      b.querySelector('.dr').animate([{ transform: 'scale(1)' }, { transform: `scale(${mv(1.1, 1.2)})`, offset: .35 }, { transform: 'scale(1)' }], { duration: mv(520, 680), easing: 'cubic-bezier(.3, .7, .3, 1)' });
    b._k = k;
    b.classList.toggle('has-tasks', !!marks[k]);
    b.classList.toggle('late-tasks', !!marks[k]?.late);
    b.title = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }) + (p.total ? ` — ${p.done} из ${p.total}` : '');
    b.onclick = () => { if (k !== key(viewDate)) goTo(d); };
  });
  return start;
}

export function renderWeek() {
  const start = fillWeek($('days'), viewDate), tk = todayKey();
  $('next').disabled = key(start) >= key(addDays(parseKey(tk), 7 * FUTURE_WEEKS));
  const first = firstHabitDay();
  $('prev').disabled = !first || key(start) <= first;
}

export function placeBand() {
  const el = [$('hero'), $('empty')].find(e => !e.hidden);
  const r = (el || $('days')).getBoundingClientRect();
  document.body.style.setProperty('--band', Math.round((el ? r.top + Math.min(r.height / 2, 70) : r.bottom + 14) + scrollY) + 'px');
}
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(() => placeBand());
  [$('hero'), $('empty'), document.querySelector('.top'), $('days')].forEach(el => ro.observe(el));
}

export function renderHero() {
  const p = dayProgress(viewDate), today = isToday(viewDate), future = key(viewDate) > todayKey();
  const anyHabits = visibleHabits(state).some(h => !h.archived);
  $('hero').hidden = !anyHabits;
  countTo($('heroDone'), p.done);
  $('heroTotal').textContent = p.total;
  if (p.partial) $('heroPart').textContent = `и ${p.partial} частично`;
  $('heroPart').classList.toggle('off', !p.partial);
  $('heroPart').setAttribute('aria-hidden', !p.partial);
  $('hero').classList.toggle('ahead', future);
  if (future) { cancelAnimationFrame($('heroPct')._raf); $('heroPct').textContent = '—'; }
  else countTo($('heroPct'), Math.round(p.frac * 100), '%');
  $('heroProg').style.strokeDashoffset = HERO_C * (1 - p.frac);
  $('heroProg').style.opacity = p.frac > 0 && !future ? '' : '0';
  const left = p.total - p.done, allDone = p.total > 0 && !left;
  $('heroMsg').textContent = !p.total && !activeOn(viewDate).length ? 'Привычек ещё не было'
    : !p.total ? 'Выходной — отдыхайте'
    : future ? 'День ещё впереди'
    : allDone ? (today ? 'Всё выполнено! 🎉' : 'Идеальный день 🎉')
    : !p.done && !p.partial ? (today ? 'Начните с простой привычки' : 'Ничего не отмечено')
    : !today ? `Не выполнено: ${left}`
    : !p.done ? 'Хорошее начало!'
    : `Осталось ${left} — Вы справитесь`;

  const chips = [];
  if (today) {
    const ps = perfectStreak();
    if (ps) chips.push(`⭐ Идеально ${days(ps)} подряд`);
    const best = visibleHabits(state).filter(h => !h.archived && !isStat(h)).map(h => ({ h, s: streak(h) })).sort((a, b) => b.s - a.s)[0];
    if (best?.s >= 2) chips.push(`🔥 ${streakText(best.h, best.s)} · ${best.h.name}`);
  }
  if (!chips.length && !future) {
    let done = 0, total = 0, planned = 0;
    for (let i = 0; i < 7; i++) { const d = dayProgress(addDays(viewDate, -i)); done += d.done; total += d.total; if (d.total) planned++; }
    if (planned >= 3) chips.push(`📅 За 7 дней: ${Math.round(done / total * 100)}%`);
  }
  const box = $('heroChips');
  box.innerHTML = chips.map(c => `<span class="chip" title="${esc(c)}">${esc(c)}</span>`).join('');
  while (box.children.length > 1 && box.scrollWidth > box.clientWidth) box.lastElementChild.remove();

  if (today && allDone && wasAllDone === false) celebrate();
  if (today) wasAllDone = allDone;
  setBadge();
}

let badgeLast = null;
export const badgeLeft = () => { const p = dayProgress(new Date()); return Math.max(0, p.total - p.done); };
export function setBadge(n = badgeLeft()) {
  if (n === badgeLast || !('setAppBadge' in navigator)) return;
  badgeLast = n;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

export function archiveHabit(id) {
  const h = findHabit(id);
  h.archived = todayKey();
  save(); render();
  toast(isPrivate(h) ? 'Перенесено в архив' : `«${h.name}» — в архиве`, () => { const x = findHabit(id); if (x) { delete x.archived; save(); render(); } });
}

export async function deleteForever(id) {
  const h = findHabit(id);
  const ok = await askConfirm('Удалить навсегда?',
    `${isPrivate(h) ? 'Привычка' : `Привычка «${h.name}»`} и вся её история будут стёрты. Это нельзя отменить.`, 'Удалить');
  if (!ok || !findHabit(id)) return;
  state.habits = state.habits.filter(x => x.id !== id);
  for (const map of [state.log, state.logAt, state.skip, state.notes]) for (const k in map) setMap(map, k, id, 0);
  if (hist?.id === id) { closeOverlay($('histOv')); setHist(null); }
  save(); render();
}

export function setArchiveOpen(open) {
  $('archToggle').setAttribute('aria-expanded', open);
  $('archBody').classList.toggle('open', open);
  $('archBody').inert = !open;
}
$('archToggle').onclick = () => setArchiveOpen($('archToggle').getAttribute('aria-expanded') !== 'true');

export function renderArchive() {
  const archived = visibleHabits(state).filter(h => h.archived);
  $('archive').hidden = !archived.length || listTucked();
  if (!archived.length) setArchiveOpen(false);
  $('archCount').textContent = archived.length;
  fillArchive($('archList'), archived);
}

export let privSec = null;
export function purgePrivate() {
  for (const [id, el] of cards) if (el.closest('.priv-sec') || isPrivate(findHabit(id))) { cards.delete(id); el.remove(); }
  privSec?.remove();
  privSec = null;
}
export function renderPrivate(live, archived) {
  if (!unlocked) return purgePrivate();
  if (!privSec) {
    privSec = document.createElement('section');
    privSec.className = 'section priv-sec enter';
    privSec.innerHTML = `<div class="sec-h"><span class="sec-t">${IC.lock}<span>Личное</span></span>
      <span class="priv-acts"><button type="button" class="ghost icon-btn priv-set" title="Настройки личного" aria-label="Настройки личного">${IC.more}</button>
      <button type="button" class="ghost icon-btn priv-add" title="Новая личная привычка" aria-label="Новая личная привычка">${IC.plus}</button></span></div>
      <div class="list"></div><p class="priv-empty">Здесь пока пусто. Нажмите «+», чтобы добавить личную привычку.</p><div class="arch-list priv-arch"></div>`;
    privSec.querySelector('.priv-add').onclick = () => openForm(null, true);
    privSec.querySelector('.priv-set').onclick = openLockSettings;
    privSec.addEventListener('animationend', e => { if (e.target === privSec) privSec.classList.remove('enter'); });
  }
  if ($('sections').lastElementChild !== privSec) $('sections').append(privSec);
  const list = privSec.querySelector('.list');
  const nextLive = n => { while (n && n.classList.contains('leaving')) n = n.nextElementSibling; return n; };
  let prev = null;
  for (const h of live) {
    let el = cards.get(h.id);
    if (!el) { el = buildCard(h.id); cards.set(h.id, el); }
    const want = nextLive(prev ? prev.nextElementSibling : list.firstElementChild);
    if (el !== want) list.insertBefore(el, want);
    prev = el;
    updateCard(el, h);
  }
  privSec.querySelector('.priv-empty').hidden = live.length + archived.length > 0;
  fillArchive(privSec.querySelector('.priv-arch'), archived);
}

function fillArchive(list, archived) {
  const known = new Set();
  for (const h of archived) {
    known.add(h.id);
    let row = list.querySelector(`[data-id="${h.id}"]`);
    if (!row) {
      row = document.createElement('div');
      row.className = 'card arch-item enter';
      row.dataset.id = h.id;
      row.innerHTML = `
        <div class="hicon"></div>
        <div class="info" title="История и статистика"><div class="name" role="button" tabindex="0"></div><div class="meta"></div></div>
        <div class="acts">
          <button class="restore">Вернуть</button>
          <button class="danger del">${IC.trash}<span>Удалить</span></button>
        </div>`;
      const info = row.querySelector('.info');
      info.onclick = () => openHistory(h.id);
      info.onkeydown = pressKey;
      row.querySelector('.restore').onclick = () => { const x = findHabit(h.id); if (!x) return; delete x.archived; save(); render(); };
      row.querySelector('.del').onclick = () => deleteForever(h.id);
      list.prepend(row);
    }
    row.style.setProperty('--c', h.color);
    setIcon(row.querySelector('.hicon'), h.icon);
    row.querySelector('.name').textContent = h.name;
    row.querySelector('.meta').textContent = `В архиве с ${fmtLong(h.archived)}`;
  }
  for (const row of [...list.children]) if (!known.has(row.dataset.id)) row.remove();
}

export let resizeTimer, lastWidth = innerWidth;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    render();
    if (hist) renderHistory();
  }, 150);
});

$('heroProg').setAttribute('stroke-dasharray', HERO_C);
$('heroProg').style.strokeDashoffset = HERO_C;
$('days').innerHTML = WEEKDAYS.map(wd => `
  <button class="day">
    <span class="wd">${wd}</span>
    <span class="dr"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15.5"/><circle class="prog" cx="18" cy="18" r="15.5" stroke-dasharray="${DAY_C}" stroke-dashoffset="${DAY_C}"/></svg><span class="dn"></span></span>
  </button>`).join('');

export function goTo(d) {
  const dir = key(d) > key(viewDate) ? 1 : -1;
  viewDate = d;
  render();
  if (reducedMotion) return;
  const opts = { duration: 320, easing: EASE_STD };
  $('title').animate([{ opacity: 0, transform: `translateX(${8 * dir}px)` }, { opacity: 1, transform: 'none' }], opts);
  $('sections').animate([{ opacity: .35, transform: `translateX(${10 * dir}px)` }, { opacity: 1, transform: 'none' }], opts);
}
export const firstHabitDay = () => [...visibleHabits(state), ...privateHabits(state)].filter(h => !h.archived).map(h => h.created).sort()[0];

{
  const strip = $('days'), track = $('daysTrack'), GAP = 16;
  let start = null, dx = 0, dragging = false, swiped = false, pts = [], off = 0, peeks = {}, anim = null, after = null;
  const page = () => strip.offsetWidth + GAP;
  const target = s => {
    const d = addDays(weekStart(viewDate), s < 0 ? -1 : 7), first = firstHabitDay();
    if (key(weekStart(d)) === key(weekStart(new Date()))) return new Date();
    return s < 0 && first && key(d) < first ? parseKey(first) : d;
  };
  const move = x => { off = x; track.style.transform = x ? `translateX(${x}px)` : ''; };
  const peek = (s, d) => {
    if (peeks[s]) return;
    const p = strip.cloneNode(true);
    p.removeAttribute('id');
    p.classList.add('peek');
    p.inert = true;
    p.setAttribute('aria-hidden', 'true');
    p.style.left = s * page() + 'px';
    fillWeek(p, d);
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
  const land = d => () => {
    clear();
    document.body.classList.add('jump');
    goTo(d);
    strip.offsetWidth;
    document.body.classList.remove('jump');
  };
  const flip = (s, d) => {
    flush();
    if (reducedMotion || key(weekStart(d)) === key(weekStart(viewDate))) return goTo(d);
    peek(s, d);
    settle(-s * page(), 360, land(d));
  };

  strip.addEventListener('pointerdown', e => {
    if ((start && e.pointerType === 'touch') || e.button !== 0 || reordering) return;
    flush();
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dx = 0; dragging = false; pts = [];
  });
  strip.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const mx = e.clientX - start.x, my = e.clientY - start.y;
    if (!dragging) {
      if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.3) {
        if (Math.abs(my) > 12) start = null;
        return;
      }
      dragging = true;
      try { strip.setPointerCapture(e.pointerId); } catch {}
      if (!reducedMotion) [-1, 1].forEach(s => { if (!$(s < 0 ? 'prev' : 'next').disabled) peek(s, target(s)); });
    }
    dx = mx;
    pts = [...pts.filter(p => e.timeStamp - p.t < 100), { x: e.clientX, t: e.timeStamp }];
    if (reducedMotion) return;
    const w = page(), s = dx < 0 ? 1 : -1;
    move(peeks[s] ? Math.max(-w, Math.min(w, dx)) : dx / (1 + Math.abs(dx) / 80));
  });
  const end = e => {
    if (!start || start.id !== e.pointerId) return;
    start = null;
    if (!dragging) return;
    swiped = true;
    setTimeout(() => swiped = false, 50);
    const s = dx < 0 ? 1 : -1, w = page(), a = pts[0], b = pts[pts.length - 1];
    const v = a && b && b.t - a.t > 8 ? (b.x - a.x) / (b.t - a.t) : 0;
    const go = e.type === 'pointerup' && !$(s < 0 ? 'prev' : 'next').disabled
      && (Math.abs(dx) >= w * .25 || (Math.abs(v) > .35 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 24));
    if (go && reducedMotion) return goTo(target(s));
    if (go) {
      const d = target(s);
      peek(s, d);
      settle(-s * w, Math.round(Math.min(340, Math.max(160, (w - Math.abs(off)) / Math.max(Math.abs(v), .9)))), land(d));
    } else if (off) settle(0, Math.round(Math.min(320, 160 + Math.abs(off))), clear);
    else clear();
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
  strip.addEventListener('click', e => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);

  $('prev').onclick = () => { flush(); flip(-1, target(-1)); };
  $('next').onclick = () => { flush(); flip(1, target(1)); };
  const toToday = () => flip(key(viewDate) > todayKey() ? -1 : 1, new Date());
  $('todayBtn').onclick = toToday;
  addEventListener('keydown', e => {
    if ((e.key === 't' || e.key === 'T' || e.key === 'е' || e.key === 'Е') && !e.ctrlKey && !e.metaKey && !e.altKey
        && !e.target.closest?.('input, textarea') && !shownOverlays().length && !isToday(viewDate)) toToday();
  });
}

export function applyView(v) {
  if (v === 'list') v = '7d'; else if (v === 'heat') v = '90d';
  if (!VIEWS[v]) v = '7d';
  document.body.dataset.view = v;
  $('viewBtn').innerHTML = `${IC_VIEW}<span>${VIEWS[v].short}</span>`;
  $('viewBtn').title = `На карточках: ${VIEWS[v].label.toLowerCase()}`;
  $('viewBtn').setAttribute('aria-label', `Вид карточек: ${VIEWS[v].label.toLowerCase()}`);
}
export const CARDS_STORE = NS + '-cards';
export const CARDS = { full: ['Подробные', 'Иконка, название, отметки за неделю и кнопки действий.'], rings: ['Кольца', 'Компактная сетка колец. Касание кольца отмечает привычку, касание названия открывает её карточку.'] };
export function applyCards(v) {
  document.body.dataset.cards = CARDS[v] ? v : 'full';
}
export function renderViewPage() {
  const cur = document.body.dataset.view, cards = document.body.dataset.cards || 'full';
  $('cardsSeg').innerHTML = Object.entries(CARDS).map(([id, [l]]) => `<button type="button" role="radio" aria-checked="${id === cards}" data-c="${id}">${l}</button>`).join('');
  $('cardsHint').textContent = CARDS[cards][1];
  $('viewHistGroup').hidden = cards === 'rings';
  $('viewSeg').innerHTML = Object.values(VIEWS).map(v =>
    `<button type="button" role="radio" aria-checked="${v.id === cur}" data-v="${v.id}">${v.short}</button>`).join('');
  $('viewHint').textContent = `Под каждой привычкой — отметки ${VIEWS[cur].label.toLowerCase()}.`;
  $('groupList').innerHTML = Object.entries(GROUPS).map(([id, g]) =>
    `<button type="button" class="set-row" role="radio" aria-checked="${id === groupMode}" data-g="${id}">
      <span class="set-txt"><b>${g.label}</b><small>${g.hint}</small></span><span class="check"></span>
    </button>`).join('');
  $('editCats').hidden = groupMode !== 'custom';
}
$('viewBtn').onclick = () => { renderViewPage(); openOverlay($('viewOv')); };
$('cardsSeg').onclick = e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  setPref(CARDS_STORE, b.dataset.c); applyCards(b.dataset.c); render(); renderViewPage();
};
$('viewSeg').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  setPref(VIEW_STORE, b.dataset.v); applyView(b.dataset.v); render(); renderViewPage();
};
$('groupList').onclick = e => {
  const b = e.target.closest('[data-g]');
  if (!b) return;
  groupMode = b.dataset.g; setPref(GROUP_STORE, groupMode); render(); renderViewPage();
  if (groupMode === 'custom' && !state.categories.length) openCats();
};
$('editCats').onclick = openCats;

export let lastDay = todayKey();
export function checkDayChange() {
  if (document.visibilityState !== 'visible' || todayKey() === lastDay) return;
  if (key(viewDate) === lastDay) viewDate = new Date();
  lastDay = todayKey();
  wasAllDone = null;
  render();
  if (hist) renderHistory();
}
document.addEventListener('visibilitychange', checkDayChange);
setInterval(checkDayChange, 60 * 1000);

addEventListener('storage', e => {
  if (e.key !== STORE) return;
  setState(load());
  render();
  if (hist) { if (findHabit(hist.id)) renderHistory(); else { closeOverlay($('histOv')); setHist(null); } }
});

export function setGroupMode(v) { groupMode = v; }
export function setViewDate(v) { viewDate = v; }
export function setWasAllDone(v) { wasAllDone = v; }
