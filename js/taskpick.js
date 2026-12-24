import { $, addDays, esc, key, MONTHS, parseKey, todayKey, weekday, WEEKDAYS } from './core.js?v=1.2b';
import { closeMenu, closeOverlay, openOverlay } from './ui.js?v=1.2b';
import { dayLong, dayMarks, dayShort, monthEnd, nextMonday, nextWeekend, SOMEDAY, tomorrowOf } from './tasks.js?v=1.2b';
import { openDots } from './tasksui.js?v=1.2b';
import { IC_BACK, IC_CHECK, IC_DOWN, IC_FWD, IC_MOVE, monthOf, visTasks } from './taskstate.js?v=1.2b';

export function calHTML(month, sel, marks, today = todayKey(), fold = false) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1), start = addDays(first, -weekday(first));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = addDays(start, i), k = key(d), m = marks[k], own = d.getMonth() === month.getMonth();
    const dots = m?.g && !m.n && !m.due && !m.d ? '<i class="t-dots"><b class="t-ghost"></b></i>' : m ? `<i class="t-dots">${openDots(m, k, today)}${k === today && m.late ? '<b class="late"></b>' : ''}${m.due ? '<b class="t-ring"></b>' : ''}${m.d ? '<b class="done"></b>' : ''}</i>` : '';
    return `<button type="button" class="t-d${own ? '' : ' out'}${k === today ? ' now' : ''}${k === sel ? ' pick' : ''}" data-k="${k}" aria-pressed="${k === sel}" aria-label="${esc(dayLong(k, today))}"><span>${d.getDate()}</span>${dots}</button>`;
  }).join('');
  const wd = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => `<small>${x}</small>`).join('');
  const title = `${MONTHS[month.getMonth()]} ${month.getFullYear()} г.`;
  return `<div class="t-cal-head">${fold ? `<button type="button" class="t-wkmonth up" data-fold aria-label="Свернуть до недели"><b>${title}</b>${IC_DOWN}</button>` : `<b>${title}</b>`}<span><button type="button" class="ghost icon-btn" data-nav="-1" aria-label="Предыдущий месяц">${IC_BACK}</button><button type="button" class="ghost icon-btn" data-nav="1" aria-label="Следующий месяц">${IC_FWD}</button></span></div><div class="t-grid">${wd}${cells}</div>`;
}

const CAL_SVG = '<rect x="3.5" y="5" width="17" height="16" rx="3.5"/><path d="M4 10h16M8 3v4M16 3v4"/>';
const IC_D = {
  today: `<svg class="ic" viewBox="0 0 24 24">${CAL_SVG}<circle cx="12" cy="15" r="1.65" fill="currentColor" stroke="none"/></svg>`,
  tom: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 16h18M6 20h12M6 16a6 6 0 0 1 12 0M12 3v3M4 7l2 2M20 7l-2 2"/></svg>',
  wknd: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 11V8q0-3 3-3h8q3 0 3 3v3M3 13a2 2 0 0 1 4 0v1h10v-1a2 2 0 0 1 4 0v5H3ZM6 18v2m12-2v2"/></svg>',
  week: IC_MOVE,
  month: `<svg class="ic" viewBox="0 0 24 24">${CAL_SVG}<path d="M8 15h7m-2-2 2 2-2 2"/></svg>`,
  someday: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 4h18v5H3ZM5 9v9q0 2 2 2h10q2 0 2-2V9M10 13h4"/></svg>',
  none: `<svg class="ic" viewBox="0 0 24 24">${CAL_SVG}<path d="M3 3l18 18"/></svg>`,
};
const PICK_TITLE = { when: 'Когда сделать', due: 'Срок', until: 'Повторять до', move: 'Перенести' };
const ds = { sel: null, month: monthOf(todayKey()), cb: null, mode: 'when', rep: false };
export const pickDayText = (k, today = todayKey()) => `${WEEKDAYS[weekday(parseKey(k))]}, ${dayShort(k, today)}`;
function pickOpts(today) {
  const tom = tomorrowOf(today);
  if (ds.mode === 'due' || ds.mode === 'until') return [[IC_D.today, 'Сегодня', today], [IC_D.tom, 'Завтра', tom], [IC_D.week, 'Через неделю', key(addDays(parseKey(today), 7))], [IC_D.month, 'Конец месяца', monthEnd(today)], null, [IC_D.none, ds.mode === 'due' ? 'Без срока' : 'Без ограничения', '']];
  const mon = nextMonday(today), week = mon === tom ? key(addDays(parseKey(mon), 7)) : mon;
  let wknd = nextWeekend(today);
  if (wknd === today || wknd === tom) wknd = key(addDays(parseKey(wknd), 7));
  const out = [[IC_D.today, 'Сегодня', today], [IC_D.tom, 'Завтра', tom], [IC_D.wknd, 'Выходные', wknd], [IC_D.week, 'Следующая неделя', week]];
  if (!ds.rep) out.push(null, [IC_D.someday, 'Когда-нибудь', SOMEDAY], [IC_D.none, 'Без даты', '']);
  return out;
}
function renderPick() {
  const today = todayKey(), cur = ds.sel || '';
  $('tdTitle').textContent = PICK_TITLE[ds.mode] || PICK_TITLE.when;
  $('tdQuick').innerHTML = pickOpts(today).map(o => !o ? '<div class="tf-div" role="separator"></div>'
    : `<button type="button" class="tf-row tf-opt" data-v="${o[2]}" aria-pressed="${cur === o[2]}"><span class="tf-ic">${o[0]}</span><span class="tf-lbl">${o[1]}</span>${o[2] && o[2] !== SOMEDAY ? `<em>${esc(pickDayText(o[2], today))}</em>` : ''}${IC_CHECK}</button>`).join('');
  $('tdCal').innerHTML = calHTML(ds.month, cur && cur !== SOMEDAY ? cur : null, dayMarks(visTasks(), today), today);
}
export function pickDate(sel, cb, mode = 'when', opts = {}) {
  closeMenu();
  ds.mode = mode === true ? 'due' : mode || 'when';
  ds.rep = !!opts.rep;
  ds.sel = sel || null;
  ds.month = monthOf(sel && sel !== SOMEDAY ? sel : todayKey());
  ds.cb = cb;
  renderPick();
  openOverlay($('tDateOv'));
}
function pickDone(v) {
  const cb = ds.cb;
  ds.cb = null;
  closeOverlay($('tDateOv'));
  cb?.(v || null);
}
$('tdQuick').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (b) pickDone(b.dataset.v);
};
$('tdCal').onclick = e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { ds.month = new Date(ds.month.getFullYear(), ds.month.getMonth() + +nav.dataset.nav, 1); return renderPick(); }
  const c = e.target.closest('[data-k]');
  if (c) pickDone(c.dataset.k);
};

const pk = { cb: null, back: null };
export function openPick(title, items, cb, back = null) {
  pk.cb = cb;
  pk.back = back;
  $('tpTitle').textContent = title;
  $('tpList').innerHTML = items.map(x => `<button type="button" class="tf-row tf-opt" role="radio" data-v="${esc(x.v)}" aria-checked="${!!x.on}"><span class="tf-lbl">${esc(x.label)}</span>${IC_CHECK}</button>`).join('');
  openOverlay($('tPickOv'));
  ($('tpList').querySelector('[aria-checked=true]') || $('tpList').firstElementChild)?.focus({ preventScroll: true });
}
$('tpList').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  const cb = pk.cb, back = pk.back;
  pk.cb = null;
  closeOverlay($('tPickOv'));
  cb?.(b.dataset.v);
  back?.focus({ preventScroll: true });
};
