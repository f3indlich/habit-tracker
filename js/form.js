import { $, addDays, colorLabel, COLORS, EASE_IN, EASE_STD, esc, fromMin, HHMM, isIOS, key, parseKey, plural, reducedMotion, redUi, schedText, scheduleOf, spring, TEMPLATES, TIMES, todayKey, toMin, weekday, WEEKDAYS } from './core.js?v=1.2b';
import { guessIcon, IC, ICONS, ICON_KEYS, iconHTML, setIcon } from './icons.js?v=1.2b';
import { isPrivate, privateHabits, unlocked, visibleHabits } from './privacy.js?v=1.2b';
import { findHabit, goalOn, isAbstain, isStat, migrateAbstainOff, migrateAbstainOn, normRemind, normSchedule, noteGoalChange, sameSchedule, save, snapHabit, state } from './storage.js?v=1.2b';
import { askConfirm, closeOverlay, openOverlay, toast } from './ui.js?v=1.2b';
import { catName, render } from './render.js?v=1.2b';
import { hist, renderHistory } from './history.js?v=1.2b';
import { same } from './goals.js?v=1.2b';
import { renderRemindHint } from './push.js?v=1.2b';

export let editingId = null;
export const form = {
  icon: 'check', color: COLORS[0], goal: 'once', sched: 'daily', days: [0, 1, 2, 3, 4], times: 3, every: 2, anchor: '', dom: 1, time: 'any', cat: null, newCat: false,
  rem: { on: false, touched: false, mode: 'times', times: ['09:00'], repeat: 0, repeatN: 1, from: '09:00', to: '21:00', days: null, dates: false, dFrom: '', dTo: '' },
};

let iconsOpen = false;
export const ICON_ROWS = 2;
export function fitIcons() {
  const box = $('emojis'), btns = [...box.children];
  if (!btns.length) return;
  const cols = Math.max(1, getComputedStyle(box).gridTemplateColumns.split(' ').filter(Boolean).length);
  const n = cols * ICON_ROWS, sel = btns.findIndex(b => b.dataset.v === form.icon), cut = !iconsOpen && btns.length > n;
  btns.forEach((b, i) => { b.hidden = cut && i >= n && i !== sel; });
  if (cut && sel >= n) btns[n - 1].hidden = true;
  $('iconsMore').hidden = btns.length <= n;
  $('iconsMore').textContent = iconsOpen ? 'Свернуть' : 'Все иконки';
  $('iconsMore').setAttribute('aria-expanded', iconsOpen);
}
$('iconsMore').onclick = () => { iconsOpen = !iconsOpen; fitIcons(); };
new ResizeObserver(() => fitIcons()).observe($('emojis'));
new ResizeObserver(([e]) => $('formOv').querySelector('.sheet').style.setProperty('--dock-h', Math.ceil(e.target.getBoundingClientRect().height) + 'px')).observe(document.querySelector('#formOv .prev-dock'));
export function drawIconPickers() {
  $('emojis').innerHTML = ICON_KEYS.map(k => `<button type="button" data-v="${k}" title="${ICONS[k].label}" aria-label="${ICONS[k].label}"><span class="hicon" aria-hidden="true">${iconHTML(k)}</span></button>`).join('');
  $('templates').innerHTML = TEMPLATES.map((t, i) => tplBtn(i)).join('');
}
const tplBtn = i => `<button type="button" data-i="${i}"><span class="hicon ti" style="--c:${TEMPLATES[i].color}">${iconHTML(TEMPLATES[i].icon)}</span>${esc(TEMPLATES[i].name)}</button>`;
export const EMPTY_TPL = [0, 1, 3, 2];
export function drawEmptyTpl() {
  const style = document.body.dataset.icons || '';
  if ($('emptyTpl').dataset.s === style && $('emptyTpl').children.length) return;
  $('emptyTpl').dataset.s = style;
  $('emptyTpl').innerHTML = EMPTY_TPL.map(tplBtn).join('');
}
$('colors').innerHTML = COLORS.map(c => `<button type="button" data-v="${c}" style="--sw:${c}" aria-label="${colorLabel(c)}"><svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></svg></button>`).join('');
$('weekdays').innerHTML = WEEKDAYS.map((w, i) => `<button type="button" data-v="${i}">${w}</button>`).join('');
$('timesChips').innerHTML = [1, 2, 3, 4, 5, 6].map(n => `<button type="button" data-v="${n}">${n}</button>`).join('');
$('everyChips').innerHTML = [2, 3, 4, 5, 6, 7, 8].map(n => `<button type="button" data-v="${n}">${n}</button>`).join('');
export const SCHED_OF_FORM = { daily: 'daily', days: 'weekdays', perWeek: 'perWeek', everyNWeeks: 'everyNWeeks', monthly: 'monthly' };
export function formSchedule(created = todayKey()) {
  const t = SCHED_OF_FORM[form.sched];
  return normSchedule({ type: t, days: [...form.days], times: form.times, every: form.every, anchor: form.anchor || created, dom: form.dom }, created);
}
export function schedHint() {
  switch (form.sched) {
    case 'perWeek': return 'В любые удобные дни с понедельника по воскресенье. Когда наберёте нужное число раз, до конца недели привычки не будет в списке на день.';
    case 'everyNWeeks': return `Привычка будет в списке в неделю с выбранной датой, а дальше — ${form.every === 2 ? 'через неделю' : `раз в ${form.every} ${plural(form.every, 'неделю', 'недели', 'недель')}`}.`;
    case 'monthly': return !form.dom ? '' : form.dom > 28 ? `В месяцах без ${form.dom} числа — в последний день месяца.` : `Каждый месяц ${form.dom} числа.`;
    default: return '';
  }
}
$('timeSeg').innerHTML = TIMES.map(t => `<button type="button" data-v="${t.v}"><span class="t-ic">${t.icon}</span><span class="t-lb">${t.label}</span></button>`).join('');

export function syncPreview() {
  const box = $('formPrev');
  const changed = box.style.getPropertyValue('--c') && box.style.getPropertyValue('--c') !== form.color;
  box.style.setProperty('--c', form.color);
  $('form').style.setProperty('--fc', form.color);
  $('emojis').style.setProperty('--c', form.color);
  setIcon($('fpIcon'), form.icon);
  const n = formTarget(), unit = $('unit').value.trim();
  const goal = form.goal === 'once' ? 'Один раз в день'
    : `${n} ${unit || plural(n, 'раз', 'раза', 'раз')} в день` + (form.goal === 'step' ? ` · по ${formStep()} за нажатие` : '');
  const sc = formSchedule();
  const sched = sc ? schedText({ schedule: sc }) : 'дни не выбраны';
  const time = TIMES.find(t => t.v === form.time);
  $('fpMeta').textContent = [goal, sched, form.time !== 'any' && time ? time.label.toLowerCase() : '', remShort()].filter(Boolean).join(' · ');
  renderRemindHint();
  if (changed && !reducedMotion) {
    box.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }], { duration: 360, easing: EASE_STD });
    $('fpIcon').animate([{ transform: 'scale(.82) rotate(-8deg)' }, { transform: 'none' }], { duration: 420, easing: spring() });
  }
}
for (const id of ['name', 'unit']) $(id).addEventListener('input', syncPreview);
$('target').addEventListener('input', () => goalInput());

export const REM_DEFAULT = { morning: ['08:00', '07:00', '12:00'], day: ['13:00', '10:00', '18:00'], evening: ['20:00', '17:00', '22:00'], any: ['09:00', '09:00', '21:00'] };
export const remDefaults = () => REM_DEFAULT[form.time] || REM_DEFAULT.any;
export const formTarget = () => form.goal === 'once' ? 1 : clampTarget($('target').value);
export const formStep = () => form.goal === 'step' ? clampStep($('step').value) : 1;
export const remTarget = () => Math.ceil(formTarget() / formStep());
export const habitDays = () => (form.sched === 'days' || form.sched === 'everyNWeeks') && form.days.length && form.days.length < 7 ? form.days : [0, 1, 2, 3, 4, 5, 6];
export const remDays = () => { const all = habitDays(), d = (form.rem.days || all).filter(x => all.includes(x)); return d.length ? d : all; };
export const remIsSpread = () => form.rem.mode === 'spread' && remTarget() > 1;
export const fmtDur = m => { const h = Math.floor(m / 60), mm = Math.round(m % 60); return [h && `${h} ч`, mm && `${mm} мин`].filter(Boolean).join(' ') || 'меньше минуты'; };
export const fmtShortDay = k => parseKey(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
export const fmtPickDay = k => {
  const d = parseKey(k), other = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: other ? 'short' : 'long', ...(other && { year: 'numeric' }) })
    .replace(/\./g, '').replace(/\s?г$/, '').trim() + (other ? ' г.' : '');
};
export const joinAnd = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1];

export function remFromHabit(h) {
  const [t, f, to] = remDefaults();
  const r = h?.remind;
  return {
    on: !!r, touched: !!r, mode: r?.spread ? 'spread' : r ? 'times' : (form.goal !== 'once' ? 'spread' : 'times'),
    times: r?.times ? [...r.times] : [t], repeat: r?.repeat || 0, repeatN: r?.repeatN || 1,
    from: r?.spread?.from || f, to: r?.spread?.to || to,
    days: r?.days ? [...r.days] : null, dates: !!(r?.from || r?.to), dFrom: r?.from || '', dTo: r?.to || '',
  };
}
export function remToData() {
  const r = form.rem;
  if (!r.on) return undefined;
  const out = {};
  if (remIsSpread()) out.spread = { from: r.from, to: r.to };
  else { out.times = [...r.times]; if (r.repeat) { out.repeat = r.repeat; out.repeatN = r.repeatN; } }
  const all = habitDays(), days = remDays();
  if (days.length < all.length) out.days = [...days];
  if (r.dates) { if (r.dFrom) out.from = r.dFrom; if (r.dTo) out.to = r.dTo; }
  return normRemind(out, remTarget()) || undefined;
}
export function remSummaryText() {
  const r = form.rem;
  if (!r.on) return 'Выключены';
  const parts = [];
  if (remIsSpread()) {
    const n = remTarget();
    parts.push(`${n} ${plural(n, 'раз', 'раза', 'раз')} с ${r.from} до ${r.to}`);
  } else {
    parts.push('в ' + joinAnd(r.times));
    if (r.repeat) parts.push(`повтор через ${r.repeat === 60 ? 'час' : r.repeat + ' мин'}`);
  }
  const days = remDays();
  if (days.length < 7) parts.push(schedText({ days }));
  if (r.dates && (r.dFrom || r.dTo)) parts.push(r.dFrom && r.dTo ? `${fmtShortDay(r.dFrom)} — ${fmtShortDay(r.dTo)}` : r.dTo ? `до ${fmtShortDay(r.dTo)}` : `с ${fmtShortDay(r.dFrom)}`);
  const s = parts.join(' · ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function remShort() {
  const r = form.rem;
  if (!r?.on) return '';
  if (remIsSpread()) return `🔔 ${remTarget()}× ${r.from}–${r.to}`;
  return '🔔 ' + (r.times.length > 2 ? `${r.times.slice(0, 2).join(', ')} +${r.times.length - 2}` : r.times.join(', '));
}

export const setCollapse = (el, open) => { el.classList.toggle('open', open); el.inert = !open; };
$('remDays').innerHTML = WEEKDAYS.map((w, i) => `<button type="button" data-v="${i}">${w}</button>`).join('');

export function renderTimes(enterIndex = -1) {
  const t = form.rem.times;
  $('remTimes').innerHTML = t.map((v, i) => `<span class="tchip${t.length > 1 ? '' : ' solo'}" data-i="${i}">
      <label class="tpick"><svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l4 2.5"/></svg><b>${v}</b><input class="native" type="time" step="300" value="${v}" aria-label="Время напоминания ${i + 1}"></label>
      ${t.length > 1 ? `<button type="button" class="x" aria-label="Убрать ${v}"><svg class="ic" viewBox="0 0 24 24"><path d="M6.5 6.5l11 11m0-11-11 11"/></svg></button>` : ''}
    </span>`).join('')
    + (t.length < 6 ? `<button type="button" class="tadd" id="remAdd"><svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>Добавить</button>` : '');
  const chip = $('remTimes').querySelector(`.tchip[data-i="${enterIndex}"]`);
  if (chip && !reducedMotion) chip.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: spring() });
}

export function renderRem() {
  const r = form.rem, multi = remTarget() > 1;
  if (!r.touched) {
    const [t, f, to] = remDefaults();
    const before = r.times.join();
    Object.assign(r, { mode: multi ? 'spread' : 'times', times: [t], from: f, to });
    if (before !== r.times.join()) renderTimes();
  }
  if (!multi && r.mode === 'spread') r.mode = 'times';
  $('rem').classList.toggle('on', r.on);
  $('remSwitch').setAttribute('aria-checked', r.on);
  setCollapse($('remWrap'), r.on);
  setCollapse($('remModeWrap'), multi);
  $('remMode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (remIsSpread() ? 'spread' : 'times')));
  setCollapse($('remSpreadWrap'), remIsSpread());
  setCollapse($('remTimesWrap'), !remIsSpread());
  if (document.activeElement !== $('remFrom')) $('remFrom').value = r.from;
  if (document.activeElement !== $('remTo')) $('remTo').value = r.to;
  $('remFromVal').textContent = r.from;
  $('remToVal').textContent = r.to;
  const n = remTarget(), span = toMin(r.to) - toMin(r.from);
  $('remSpreadNote').textContent = span <= 0
    ? 'Конец промежутка должен быть позже начала.'
    : `${n} ${plural(n, 'напоминание', 'напоминания', 'напоминаний')}, примерно каждые ${fmtDur(span / Math.max(1, n - 1))}. Придут, только если Вы отстаёте от плана.`;
  $('remSpreadNote').classList.toggle('bad', span <= 0);
  $('remRepeat').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === r.repeat));
  setCollapse($('remRepeatWrap'), !remIsSpread());
  const rOn = r.repeat > 0, row = $('remRepeatNRow');
  row.classList.toggle('off', !rOn);
  row.querySelectorAll('button').forEach(b => { b.disabled = !rOn; });
  let note = 'Напоминание придёт один раз в указанное время.';
  if (rOn) {
    const after = Array.from({ length: r.repeatN }, (_, k) => (k + 1) * r.repeat);
    const fmtAfter = m => m % 60 ? `${m} мин` : m === 60 ? 'час' : `${m / 60} ч`;
    note = r.times.length === 1
      ? (r.repeatN === 1 ? 'Ещё раз' : `Ещё ${r.repeatN} ${plural(r.repeatN, 'раз', 'раза', 'раз')}`) + ` в ${joinAnd(after.map(m => toMin(r.times[0]) + m).filter(m => m < 1440).map(fromMin))}, если привычка не отмечена.`
      : `Через ${joinAnd(after.map(fmtAfter))} после каждого времени, если привычка не отмечена.`;
  }
  $('remRepeatNote').textContent = note;
  $('remRepeatN').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === r.repeatN));
  $('remRepeatWord').textContent = plural(r.repeatN, 'раза', 'раз', 'раз');
  const all = habitDays(), sel = remDays();
  $('remDays').querySelectorAll('button').forEach(b => {
    const d = +b.dataset.v;
    b.disabled = !all.includes(d);
    b.setAttribute('aria-pressed', sel.includes(d));
  });
  $('remDatesSwitch').setAttribute('aria-checked', r.dates);
  setCollapse($('remDatesWrap'), r.dates);
  if (document.activeElement !== $('remDFrom')) $('remDFrom').value = r.dFrom;
  if (document.activeElement !== $('remDTo')) $('remDTo').value = r.dTo;
  $('remDFromVal').textContent = r.dFrom ? fmtPickDay(r.dFrom) : 'Не выбрано';
  $('remDToVal').textContent = r.dTo ? fmtPickDay(r.dTo) : 'Не выбрано';
  const sum = $('remSummary'), text = remSummaryText();
  if (sum.textContent !== text) {
    const had = sum.textContent;
    sum.textContent = text;
    if (had && !reducedMotion) sum.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE_STD });
  }
}
export function remChanged() { form.rem.touched = true; renderRem(); syncPreview(); }

export function remToggle() {
  const r = form.rem;
  r.on = !r.on;
  if (r.on && !reducedMotion) {
    const ic = $('remIc');
    ic.classList.remove('ringing'); void ic.offsetWidth; ic.classList.add('ringing');
    setTimeout(() => $('rem').scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' }), 380);
  }
  remChanged();
}
$('remHead').onclick = e => { if (!e.target.closest('#remSwitch')) remToggle(); };
export const noTimePopup = /Firefox\//.test(navigator.userAgent);
export function openPicker(input) {
  if (isIOS) return input.focus();
  try {
    if (input.type === 'time' && noTimePopup) throw new Error('no popup');
    input.showPicker();
  } catch {
    const box = input.parentElement;
    box.classList.add('editing');
    input.focus();
    input.addEventListener('blur', () => {
      box.classList.remove('editing');
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, { once: true });
  }
}
$('rem').addEventListener('click', e => {
  const input = e.target.closest('.native');
  if (!input || isIOS || input.parentElement.classList.contains('editing')) return;
  e.preventDefault();
  openPicker(input);
});
$('rem').addEventListener('input', e => {
  const input = e.target.closest('.native');
  if (!input) return;
  const b = input.parentElement.querySelector('b');
  if (input.type === 'time' && HHMM.test(input.value)) b.textContent = input.value;
  if (input.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(input.value)) b.textContent = fmtPickDay(input.value);
});
$('remSwitch').onclick = remToggle;
$('remMode').onclick = e => { const b = e.target.closest('button'); if (b) { form.rem.mode = b.dataset.v; remChanged(); } };
$('remRepeat').onclick = e => { const b = e.target.closest('button'); if (b) { form.rem.repeat = +b.dataset.v; remChanged(); } };
$('remRepeatN').onclick = e => { const b = e.target.closest('button'); if (b) { form.rem.repeatN = +b.dataset.v; remChanged(); } };
for (const [id, k] of [['remFrom', 'from'], ['remTo', 'to']]) {
  $(id).addEventListener('change', e => {
    if (e.target.parentElement.classList.contains('editing')) return;
    if (HHMM.test(e.target.value)) form.rem[k] = e.target.value; else e.target.value = form.rem[k];
    remChanged();
  });
}
$('remDays').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = +b.dataset.v, cur = remDays();
  const next = cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d].sort();
  if (!next.length) { $('remDays').classList.remove('shake'); void $('remDays').offsetWidth; $('remDays').classList.add('shake'); return toast('Нужен хотя бы один день', null, ''); }
  form.rem.days = next.length === habitDays().length ? null : next;
  remChanged();
};
$('remDatesRow').onclick = e => {
  const r = form.rem;
  r.dates = !r.dates;
  if (r.dates && !r.dFrom && !r.dTo) { r.dFrom = todayKey(); r.dTo = key(addDays(new Date(), 30)); }
  remChanged();
};
for (const [id, k] of [['remDFrom', 'dFrom'], ['remDTo', 'dTo']]) {
  $(id).addEventListener('change', e => {
    if (e.target.parentElement.classList.contains('editing')) return;
    const r = form.rem;
    r[k] = /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : '';
    if (r.dFrom && r.dTo && r.dFrom > r.dTo) { if (k === 'dFrom') r.dTo = r.dFrom; else r.dFrom = r.dTo; }
    remChanged();
  });
}
$('remTimes').addEventListener('change', e => {
  const input = e.target.closest('input'), chip = input?.closest('.tchip');
  if (!chip || input.parentElement.classList.contains('editing')) return;
  if (document.activeElement === input && !input._release) {
    if (!input._held) input.addEventListener('blur', () => {
      input._held = false; input._release = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input._release = false;
    }, { once: true });
    input._held = true;
    return;
  }
  const i = +chip.dataset.i, t = form.rem.times, v = input.value;
  const revert = () => { input.value = t[i]; input.parentElement.querySelector('b').textContent = t[i]; };
  if (!HHMM.test(v)) return revert();
  if (t.some((x, j) => x === v && j !== i)) { chip.classList.remove('shake'); void chip.offsetWidth; chip.classList.add('shake'); revert(); return toast('Такое время уже есть', null, ''); }
  t[i] = v; t.sort();
  renderTimes(); remChanged();
});
$('remTimes').addEventListener('click', e => {
  const t = form.rem.times;
  if (e.target.closest('#remAdd')) {
    let m = t.length ? toMin(t[t.length - 1]) + 180 : toMin(remDefaults()[0]);
    if (m > 22 * 60) m = t.length && toMin(t[0]) - 180 >= 6 * 60 ? toMin(t[0]) - 180 : 12 * 60;
    for (let k = 0; k < 48 && t.includes(fromMin(m % 1440)); k++) m += 30;
    const v = fromMin(m % 1440);
    t.push(v); t.sort();
    renderTimes(t.indexOf(v)); remChanged();
    openPicker($('remTimes').querySelector(`.tchip[data-i="${t.indexOf(v)}"] .native`));
    return;
  }
  const x = e.target.closest('.x');
  if (!x) return;
  const chip = x.closest('.tchip'), i = +chip.dataset.i;
  const done = () => { t.splice(i, 1); renderTimes(); remChanged(); };
  if (reducedMotion) return done();
  chip.style.pointerEvents = 'none';
  chip.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.6)' }], { duration: 180, easing: EASE_IN }).finished.then(done, done);
});

export function syncForm() {
  const press = (box, fn) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', fn(b.dataset.v)));
  press($('emojis'), v => v === form.icon);
  fitIcons();
  press($('colors'), v => v === form.color);
  press($('goalSeg'), v => v === form.goal);
  press($('schedSeg'), v => v === form.sched);
  press($('weekdays'), v => form.days.includes(+v));
  press($('timeSeg'), v => v === form.time);
  setCollapse($('goalWrap'), form.goal !== 'once');
  setCollapse($('stepWrap'), form.goal === 'step');
  $('target').max = form.goal === 'step' ? 10000 : 100;
  if (form.goal !== 'once') $('target').value = clampTarget($('target').value);
  renderStep();
  setCollapse($('daysWrap'), form.sched === 'days' || form.sched === 'everyNWeeks');
  setCollapse($('timesWrap'), form.sched === 'perWeek');
  setCollapse($('everyWrap'), form.sched === 'everyNWeeks');
  setCollapse($('domWrap'), form.sched === 'monthly');
  press($('timesChips'), v => +v === form.times);
  press($('everyChips'), v => +v === form.every);
  $('timesLbl').innerHTML = `<b>${form.times} ${plural(form.times, 'раз', 'раза', 'раз')}</b> в неделю, в любые дни`;
  $('everyLbl').innerHTML = `Каждые <b>${form.every} ${plural(form.every, 'неделю', 'недели', 'недель')}</b>, в выбранные дни`;
  if ($('anchor').value !== form.anchor) $('anchor').value = form.anchor;
  if (document.activeElement !== $('dom')) $('dom').value = form.dom;
  $('schedHint').textContent = schedHint();
  $('schedHint').hidden = !$('schedHint').textContent;
  if (form.cat && !catName(form.cat)) form.cat = null;
  $('catChips').innerHTML = [{ id: '', name: 'Без категории' }, ...state.categories]
    .map(c => `<button type="button" data-v="${esc(c.id)}" aria-pressed="${(form.cat || '') === c.id}">${esc(c.name)}</button>`).join('')
    + `<button type="button" class="add-chip" data-v="__new" aria-pressed="${form.newCat}">+ Новая категория</button>`;
  setCollapse($('newCatWrap'), form.newCat);
  renderRem();
  syncPreview();
}
export const pick = (box, fn) => box.onclick = e => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); syncForm(); } };
pick($('emojis'), v => { form.icon = v; form.iconPicked = true; });
pick($('colors'), v => form.color = v);
pick($('goalSeg'), v => {
  form.goal = v;
  if (v !== 'once' && form.abstain) { form.abstain = false; syncAbstainRow(); }
});
pick($('schedSeg'), v => {
  if (v === 'everyNWeeks' && !['everyNWeeks', 'days'].includes(form.sched)) form.days = [weekday(new Date())];
  form.sched = v;
  if (form.abstain && !['daily', 'days'].includes(v)) { form.abstain = false; syncAbstainRow(); }
});
pick($('timesChips'), v => form.times = +v);
pick($('everyChips'), v => form.every = +v);
$('anchor').addEventListener('change', () => { if (/^\d{4}-\d{2}-\d{2}$/.test($('anchor').value)) form.anchor = $('anchor').value; syncForm(); });
$('dom').addEventListener('input', () => { const n = parseInt($('dom').value); if (n >= 0 && n <= 31) { form.dom = n; syncForm(); } });
$('dom').addEventListener('change', () => { $('dom').value = form.dom; });
pick($('timeSeg'), v => form.time = v);
pick($('catChips'), v => {
  if (v === '__new') { form.newCat = !form.newCat; if (form.newCat) setTimeout(() => $('newCatName').focus(), 80); }
  else { form.cat = v || null; form.newCat = false; }
});
export function addCategory(name) {
  name = name.trim().slice(0, 40);
  if (!name) return null;
  const existing = state.categories.find(c => c.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  state.categories.push({ id, name });
  save();
  return id;
}
$('newCatAdd').onclick = () => {
  const id = addCategory($('newCatName').value);
  if (!id) return $('newCatName').focus();
  form.cat = id; form.newCat = false; $('newCatName').value = '';
  syncForm(); render();
};
$('newCatName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('newCatAdd').click(); } };
$('formManageCats').onclick = () => openCats();
pick($('weekdays'), v => {
  v = +v;
  form.days = form.days.includes(v) ? form.days.filter(x => x !== v) : [...form.days, v].sort();
});
$('templates').onclick = e => {
  const b = e.target.closest('button');
  if (b) applyTemplate(TEMPLATES[b.dataset.i]);
};
$('emptyTpl').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  openForm();
  $('tplField').hidden = true;
  applyTemplate(TEMPLATES[b.dataset.i]);
};
function applyTemplate(t) {
  $('name').value = t.name;
  Object.assign(form, { icon: t.icon, iconPicked: true, color: t.color, time: t.time, goal: t.step ? 'step' : t.target > 1 ? 'multi' : 'once' });
  if (t.target > 1) $('target').value = t.target;
  if (t.step) $('step').value = t.step;
  $('unit').value = t.unit || '';
  syncForm();
}
export const clampTarget = v => Math.max(2, Math.min(form.goal === 'step' ? 10000 : 100, parseInt(v) || 2));
export const clampStep = v => Math.max(1, Math.min(clampTarget($('target').value), parseInt(v) || 1));
export const goalInput = () => { renderStep(); renderRem(); syncPreview(); };
export const targetBy = dir => {
  const t = clampTarget($('target').value), s = form.goal === 'step' ? formStep() : 1;
  $('target').value = clampTarget(dir > 0 ? (Math.floor(t / s) + 1) * s : (Math.ceil(t / s) - 1) * s);
  goalInput();
};
$('tMinus').onclick = () => targetBy(-1);
$('tPlus').onclick = () => targetBy(1);
$('sMinus').onclick = () => { $('step').value = clampStep(formStep() - 1); goalInput(); };
$('sPlus').onclick = () => { $('step').value = clampStep(formStep() + 1); goalInput(); };
$('step').addEventListener('input', goalInput);
$('step').addEventListener('change', () => { $('step').value = formStep(); goalInput(); });
$('target').addEventListener('change', () => { $('target').value = clampTarget($('target').value); goalInput(); });
$('stepChips').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  $('step').value = clampStep(b.dataset.v);
  goalInput();
};
export const STEP_PRESETS = [2, 5, 10, 15, 20, 25, 30, 50, 100, 250, 500];
export function renderStep() {
  if (form.goal !== 'step') return;
  const t = formTarget(), s = formStep(), u = Math.ceil(t / s);
  if (document.activeElement !== $('step')) $('step').value = s;
  $('step').max = t;
  $('stepSum').innerHTML = `<b>${u}</b> ${plural(u, 'нажатие', 'нажатия', 'нажатий')} до цели`;
  const presets = STEP_PRESETS.filter(v => v < t && t / v <= 60);
  const chips = (presets.length > 5 ? presets.filter((v, i) => i >= presets.length - 5) : presets);
  const chipKey = chips.join();
  if ($('stepChips').dataset.k !== chipKey) {
    $('stepChips').dataset.k = chipKey;
    $('stepChips').innerHTML = chips.map(v => `<button type="button" data-v="${v}">${v}</button>`).join('');
  }
  $('stepChips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === s));
  const viz = $('stepViz'), show = Math.min(u, 20), vizKey = `${t}/${s}`;
  if (viz.dataset.k === vizKey) return;
  const prevN = +viz.dataset.n || 0;
  viz.dataset.k = vizKey; viz.dataset.n = show;
  const last = (t % s || s) / s;
  viz.innerHTML = Array.from({ length: show }, (_, i) => `<i style="flex:${i === u - 1 ? last : 1}"></i>`).join('')
    + (u > show ? `<span>+${u - show}</span>` : '');
  if (!reducedMotion && $('formOv')._shown) viz.querySelectorAll('i').forEach((el, i) => {
    if (i >= prevN) el.animate([{ opacity: 0, transform: 'scaleY(.2)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: Math.min(i - prevN, 10) * 22, easing: spring(), fill: 'backwards' });
  });
}

let privRow = null, statRow = null, abstainRow = null;
export function syncPrivRow() {
  syncStatRow();
  syncAbstainRow();
  if (!unlocked) { privRow?.remove(); privRow = null; return; }
  if (!privRow) {
    privRow = document.createElement('div');
    privRow.className = 'field';
    privRow.innerHTML = `<div class="rem priv-rem"><div class="rem-head"><span class="rem-ic">${IC.lock}</span>
      <span class="rem-tt"><b>Личная привычка</b><small>Только в разделе «Личное»</small></span>
      <button type="button" class="switch" role="switch" aria-label="Личная привычка"><span></span></button></div></div>`;
    privRow.querySelector('.rem-head').onclick = () => { form.priv = !form.priv; syncPrivRow(); };
  }
  if (!privRow.isConnected) statRow.before(privRow);
  privRow.querySelector('.rem').classList.toggle('on', form.priv);
  privRow.querySelector('.switch').setAttribute('aria-checked', form.priv);
}
function syncStatRow() {
  if (!statRow) {
    statRow = document.createElement('div');
    statRow.className = 'field';
    statRow.innerHTML = `<div class="rem stat-rem"><div class="rem-head"><span class="rem-ic">${IC_STAT}</span>
      <span class="rem-tt"><b>Статистическая</b><small>Только отметки и серия, без сводки</small></span>
      <button type="button" class="switch" role="switch" aria-label="Статистическая"><span></span></button></div></div>`;
    statRow.querySelector('.rem-head').onclick = () => { form.stat = !form.stat; syncStatRow(); };
  }
  if (!statRow.isConnected) $('why').closest('.field').before(statRow);
  statRow.querySelector('.rem').classList.toggle('on', form.stat);
  statRow.querySelector('.switch').setAttribute('aria-checked', form.stat);
}
function syncAbstainRow() {
  if (!abstainRow) {
    abstainRow = document.createElement('div');
    abstainRow.className = 'field';
    abstainRow.innerHTML = `<div class="rem abstain-rem"><div class="rem-head"><span class="rem-ic">${IC_ABSTAIN}</span>
      <span class="rem-tt"><b>Воздержание</b><small>День выполнен сам; отмечаете только срыв</small></span>
      <button type="button" class="switch" role="switch" aria-label="Воздержание"><span></span></button></div></div>`;
    abstainRow.querySelector('.rem-head').onclick = () => {
      form.abstain = !form.abstain;
      if (form.abstain) {
        form.goal = 'once';
        if (!['daily', 'days'].includes(form.sched)) form.sched = 'daily';
      }
      syncAbstainRow();
      syncForm();
    };
  }
  if (!abstainRow.isConnected) statRow.after(abstainRow);
  abstainRow.querySelector('.rem').classList.toggle('on', form.abstain);
  abstainRow.querySelector('.switch').setAttribute('aria-checked', !!form.abstain);
}
const IC_STAT = '<svg class="ic" viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>';
const IC_ABSTAIN = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>';

export const nextColor = () => {
  const last = [...state.habits].sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : 0)).at(-1);
  const i = last ? COLORS.indexOf(last.color) : -1;
  return COLORS[i < 0 ? visibleHabits(state).length % COLORS.length : (i + 1) % COLORS.length];
};
export function openForm(id = null, priv = false, at = '') {
  const h = id && findHabit(id);
  editingId = h ? id : null;
  iconsOpen = false;
  form.priv = unlocked && (h ? isPrivate(h) : priv);
  form.stat = isStat(h);
  form.abstain = isAbstain(h);
  syncPrivRow();
  $('form').reset();
  $('formTitle').textContent = h ? 'Изменить привычку' : 'Новая привычка';
  $('submit').innerHTML = h
    ? '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></svg>Сохранить'
    : '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>Добавить';
  $('tplField').hidden = !!h;
  Object.assign(form, h
    ? { icon: h.icon, color: h.color, goal: h.step ? 'step' : h.target > 1 ? 'multi' : 'once', sched: h.days ? 'days' : 'daily', days: h.days ? [...h.days] : [0, 1, 2, 3, 4], time: h.time, cat: h.cat }
    : { icon: 'check', color: nextColor(), goal: 'once', sched: 'daily', days: [0, 1, 2, 3, 4], time: 'any', cat: null },
    { newCat: false, iconPicked: !!h });
  const sc = h ? scheduleOf(h) : { type: 'daily' }, FORM_OF_SCHED = { daily: 'daily', weekdays: 'days', perWeek: 'perWeek', everyNWeeks: 'everyNWeeks', monthly: 'monthly' };
  Object.assign(form, { sched: FORM_OF_SCHED[sc.type], days: sc.days ? [...sc.days] : [0, 1, 2, 3, 4], times: sc.times || 3, every: sc.every || 2, anchor: sc.anchor || todayKey(), dom: sc.dom ?? new Date().getDate() });
  $('newCatName').value = '';
  $('name').value = h?.name || '';
  $('name').removeAttribute('aria-invalid');
  $('target').value = h && h.target > 1 ? h.target : 8;
  $('step').value = h?.step || 5;
  delete $('stepViz').dataset.k; delete $('stepViz').dataset.n;
  $('unit').value = h?.unit || '';
  $('why').value = h?.why || '';
  form.rem = remFromHabit(h);
  renderTimes();
  $('formPrev').style.removeProperty('--c');
  drawIconPickers();
  syncForm();
  openOverlay($('formOv'));
  formBase = formSnap();
  formWas = h ? readHabit(h.created) : null;
  setTimeout(() => {
    if (!at) return $('name').focus({ preventScroll: true });
    $(at).closest('.field').scrollIntoView({ block: 'center' });
    ($(at).matches('button') ? $(at) : $(at).querySelector('[aria-pressed=true]') || $(at).querySelector('button')).focus({ preventScroll: true });
  }, 60);
}
let formBase = '', formWas = null;
/** What the form holds now, in the shape of a habit. */
function readHabit(created) {
  const name = $('name').value.trim(), abstain = !!form.abstain, sc = formSchedule(created);
  return {
    name, target: abstain ? 1 : formTarget(), step: !abstain && form.goal === 'step' ? formStep() : undefined,
    unit: !abstain && form.goal !== 'once' ? $('unit').value.trim() : '',
    icon: form.iconPicked ? form.icon : guessIcon(name) || form.icon, color: form.color, time: form.time,
    days: sc?.type === 'weekdays' ? [...sc.days] : null, schedule: sc,
    why: $('why').value.trim(), cat: form.cat && catName(form.cat) ? form.cat : null, remind: remToData(),
    private: form.priv || undefined, stat: form.stat || undefined, abstain: abstain || undefined,
  };
}
/** Fields that make sense only together: an edit of one saves the whole group. */
const HABIT_GROUPS = [['name'], ['target', 'step', 'unit'], ['icon'], ['color'], ['time'], ['days', 'schedule'], ['why'], ['cat'], ['remind'], ['private'], ['stat'], ['abstain']];
export const formSnap = () => JSON.stringify([form.icon, form.color, form.goal, form.sched, form.days, form.times, form.every, form.anchor, form.dom, form.time, form.cat,
  form.newCat && $('newCatName').value.trim(), { ...form.rem, touched: undefined }, form.priv, form.stat, form.abstain, ...['name', 'target', 'step', 'unit', 'why'].map(id => $(id).value)]);
$('formOv')._guard = () => formSnap() === formBase || askConfirm('Закрыть без сохранения?',
  editingId ? 'Изменения в привычке не сохранятся.' : 'Новая привычка не будет добавлена.', 'Закрыть');

const shownHabits = () => [...visibleHabits(state), ...privateHabits(state)];
export function openCats() {
  renderCats();
  openOverlay($('catOv'));
}
export function renderCatsInfo() {
  const cats = state.categories, n = cats.length;
  $('setCatsInfo').textContent = n
    ? `${n} ${plural(n, 'категория', 'категории', 'категорий')}: ${cats.map(c => c.name).join(', ')}`
    : 'Пока нет — создайте свои группы';
}
export function catsChanged() {
  save(); render(); renderCats(); renderCatsInfo();
  if ($('formOv')._shown) syncForm();
  if (hist) renderHistory();
}
export function renderCats() {
  const list = $('catList');
  if (!state.categories.length) {
    list.innerHTML = '<div class="cat-empty">Пока нет ни одной категории. Добавьте первую ниже.</div>';
    return;
  }
  const IC_UP = '<svg class="ic" viewBox="0 0 24 24"><path d="M6.5 14.5L12 9l5.5 5.5"/></svg>';
  const IC_DOWN = '<svg class="ic" viewBox="0 0 24 24"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg>';
  const IC_DEL = '<svg class="ic" viewBox="0 0 24 24"><path d="M3.5 6.5h17M9 6V3h6v3M6 7l1 12q0 2 2 2h6q2 0 2-2l1-12M10 10.5v6m4-6v6"/></svg>';
  list.innerHTML = state.categories.map((c, i) => {
    const n = shownHabits().filter(h => h.cat === c.id).length;
    return `<div class="cat-row" data-id="${esc(c.id)}">
      <input type="text" class="cat-name" maxlength="40" value="${esc(c.name)}" aria-label="Название категории">
      <span class="cat-cnt" title="Привычек этой категории">${n}</span>
      <button class="ghost icon-btn" data-act="up" title="Выше" ${i ? '' : 'disabled'}>${IC_UP}</button>
      <button class="ghost icon-btn" data-act="down" title="Ниже" ${i < state.categories.length - 1 ? '' : 'disabled'}>${IC_DOWN}</button>
      <button class="ghost icon-btn danger" data-act="del" title="Удалить категорию">${IC_DEL}</button>
    </div>`;
  }).join('');
}
$('catList').addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.closest('.cat-row').dataset.id, i = state.categories.findIndex(c => c.id === id);
  if (i < 0) return;
  const cats = state.categories;
  if (b.dataset.act === 'up' && i > 0) [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
  else if (b.dataset.act === 'down' && i < cats.length - 1) [cats[i + 1], cats[i]] = [cats[i], cats[i + 1]];
  else if (b.dataset.act === 'del') {
    const n = shownHabits().filter(h => h.cat === id).length;
    if ((n || redUi()) && !await askConfirm('Удалить категорию?', `«${cats[i].name}» будет удалена.` + (n ? ` ${n} ${plural(n, 'привычка останется', 'привычки останутся', 'привычек останутся')} без категории — сами привычки и их история не пострадают.` : ''), 'Удалить')) return;
    state.categories = state.categories.filter(c => c.id !== id);
    state.habits.forEach(h => { if (h.cat === id) h.cat = null; });
  }
  catsChanged();
});
$('catList').addEventListener('change', e => {
  const inp = e.target.closest('.cat-name');
  if (!inp) return;
  const c = state.categories.find(x => x.id === inp.closest('.cat-row').dataset.id);
  const name = inp.value.trim().slice(0, 40);
  if (!c || !name) { inp.value = c?.name || ''; return; }
  c.name = name;
  catsChanged();
});
$('catList').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.cat-name')) e.target.blur(); });
$('catNewAdd').onclick = () => {
  if (!addCategory($('catNewName').value)) return $('catNewName').focus();
  $('catNewName').value = '';
  catsChanged();
  $('catNewName').focus();
};
$('catNewName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('catNewAdd').click(); } };

$('emptyAdd').onclick = () => openForm();

const HABIT_GONE = 'Привычка удалена на другом устройстве. Нажмите «Сохранить», чтобы добавить её заново';
$('form').onsubmit = async e => {
  e.preventDefault();
  const name = $('name').value.trim();
  let added = null;
  if (!name) {
    const box = $('name').parentElement;
    $('name').setAttribute('aria-invalid', 'true');
    $('name').focus();
    box.classList.remove('shake'); box.offsetWidth; box.classList.add('shake');
    return toast('Введите название привычки', null, '');
  }
  if ((form.sched === 'days' || form.sched === 'everyNWeeks') && !form.days.length) return toast('Выберите хотя бы один день недели');
  if (form.rem.on && remIsSpread() && toMin(form.rem.to) <= toMin(form.rem.from)) {
    $('rem').scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    return toast('Напоминания: конец промежутка должен быть позже начала', null, '');
  }
  if (form.abstain && !['daily', 'days'].includes(form.sched)) form.sched = 'daily';
  let h = editingId && findHabit(editingId);
  const lost = !!editingId && !h, data = readHabit(h?.created);
  // Untouched fields come from the current data, so changes from another device stay.
  const untouched = h && formWas ? HABIT_GROUPS.filter(g => g.every(k => same(data[k], formWas[k]))) : [];
  const settle = () => {
    for (const k of untouched.flat()) data[k] = k === 'schedule' ? scheduleOf(h) : h[k];
    if (h && !unlocked) data.private = h.private;
    if (data.abstain) Object.assign(data, { target: 1, step: undefined, unit: '' });
  };
  settle();
  const abstain = !!data.abstain, priv = !!data.private, moved = !!h && priv !== isPrivate(h);
  const sc = data.schedule, schedMoved = !sameSchedule(sc, h ? scheduleOf(h) : { type: 'daily' });
  const wasAbstain = isAbstain(h), converts = !!h && wasAbstain !== abstain;
  let scope = 'today';
  const old = h && goalOn(h, new Date()).target, goalMoved = h && old > 1 && old !== data.target;
  if (h && (goalMoved || schedMoved) && !(converts && abstain) && h.created < todayKey()) {
    const what = [goalMoved && `цель: было ${old}, станет ${data.target}`, schedMoved && `расписание: было «${schedText(h)}», станет «${schedText({ schedule: sc })}»`].filter(Boolean).join('; ');
    scope = await askConfirm('С какого дня действуют изменения?', `Меняется ${what}.`, 'Сохранить', {
      items: [{ v: 'today', label: 'С сегодняшнего дня' }, { v: 'all', label: 'И для прошлых дней' }],
      hint: '«И для прошлых дней» — если ошиблись при вводе. «С сегодняшнего дня» — прошлые дни останутся как были.',
    });
    if (!scope) return;
    if (!(h = findHabit(h.id))) return toast(HABIT_GONE, null, '');
  }
  let undoConvert = null;
  if (converts) {
    if (h.created < todayKey()) {
      const yes = await askConfirm('Перевести историю привычки?', abstain
        ? 'Выполненные дни станут чистыми, остальные — срывами. Точные количества, время отметок и прежние цели сотрутся. Вернуть всё можно только сразу после сохранения.'
        : 'Чистые дни станут выполненными, срывы — днями без отметки. Вернуть всё можно только сразу после сохранения.', 'Перевести');
      if (!yes) return;
      if (!(h = findHabit(h.id))) return toast(HABIT_GONE, null, '');
    }
    undoConvert = snapHabit(h.id);
    if (abstain) migrateAbstainOn(h);
    else migrateAbstainOff(h);
  }
  settle();
  if (['daily', 'weekdays'].includes(data.schedule.type) && !(h && (schedMoved || h.schedule))) delete data.schedule;
  if (h) {
    if (!abstain) noteGoalChange(h, data, scope);
    Object.assign(h, data, { updated: todayKey() });
    for (const k of ['step', 'private', 'stat', 'abstain', 'remind', 'schedule']) if (data[k] === undefined) delete h[k];
    if (abstain) delete h.goals;
  } else {
    added = crypto.randomUUID?.() || String(Date.now());
    for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
    state.habits.push({ id: added, created: todayKey(), ...data });
  }
  save(); render();
  closeOverlay($('formOv'));
  if (added) window.dispatchEvent(new CustomEvent('habit-added', { detail: added }));
  if (hist) renderHistory();
  if (undoConvert) toast(abstain
    ? 'История переведена: выполненные дни — чистые, остальные — срывы; дальше отмечайте только срывы'
    : 'История переведена: чистые дни отмечены выполненными, срывы сняты', () => {
    if (!undoConvert()) return;
    save(); render();
    if (hist) renderHistory();
  }, 'Вернуть');
  else if (lost) toast('Привычка была удалена на другом устройстве. Она сохранена заново, но без прежней истории', null, '');
  else if (moved) toast(priv ? 'Перенесено в личное' : 'Перенесено в обычные', null, '');
};

$('name').addEventListener('input', () => {
  $('name').removeAttribute('aria-invalid');
  if (form.iconPicked) return;
  const icon = guessIcon($('name').value) || 'check';
  if (icon !== form.icon) { form.icon = icon; syncForm(); }
});
