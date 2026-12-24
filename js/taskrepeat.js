import { $, addDays, esc, key, parseKey, plural, todayKey, weekday } from './core.js?v=1.2b';
import { closeOverlay, openOverlay, toast } from './ui.js?v=1.2b';
import { normRep, REP_MAX, REP_UNITS, repLabel, WD_SHORT } from './repeat.js?v=1.2b';
import { absRemind, daysBetween, dayShort, isRemind, remDay, REMIND_DAYS_MAX, remindAt, remindOffset, TASK_REMINDS } from './tasks.js?v=1.2b';
import { makeWheel } from './wheel.js?v=1.2b';
import { paintTfDate, remLate, tf } from './taskform.js?v=1.2b';
import { openPick, pickDate } from './taskpick.js?v=1.2b';

const rm = { i: null, quick: null, days: [] };
const pad2 = n => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => ({ v: h, label: pad2(h) }));
const MINS = Array.from({ length: 12 }, (_, m) => ({ v: m * 5, label: pad2(m * 5) }));
const wDay = makeWheel($('trmDay'), () => remWheel());
const wH = makeWheel($('trmH'), () => remWheel());
const wM = makeWheel($('trmM'), () => remWheel());
function remWheel() {
  rm.quick = null;
  paintRemSheet();
}
function remDays() {
  const today = todayKey(), last = tf.date, first = [key(addDays(parseKey(last), -REMIND_DAYS_MAX)), last < today ? last : today].sort()[1];
  const out = [];
  for (let d = first; d <= last; d = key(addDays(parseKey(d), 1))) out.push({ v: d, label: remDay(d, today) });
  return out;
}
function setWheels(at) {
  const k = key(at);
  wDay.set(Math.max(0, rm.days.findIndex(x => x.v === k)));
  wH.set(at.getHours());
  wM.set(Math.round(at.getMinutes() / 5) % 12);
}
const wheelRemind = () => absRemind(daysBetween(tf.date, wDay.value()), `${pad2(wH.value())}:${pad2(wM.value())}`);
const sheetRemind = () => rm.quick ?? wheelRemind();
function paintRemSheet() {
  $('trmQuick').hidden = !tf.time;
  $('trmQuick').innerHTML = tf.time ? TASK_REMINDS.filter(x => x[0] !== null).map(([v, l]) => `<button type="button" class="t-chip" data-q="${v}" aria-pressed="${rm.quick === v}">${esc(l)}</button>`).join('') : '';
  $('trmLate').hidden = !remLate(sheetRemind());
}
function defaultRemind() {
  if (tf.time) return TASK_REMINDS.map(x => x[0]).find(v => v !== null && !tf.reminds.includes(v)) ?? 15;
  if (tf.date > todayKey()) return absRemind(0, '09:00');
  const now = new Date(), m = Math.min(23 * 60 + 55, Math.ceil((now.getHours() * 60 + now.getMinutes() + 60) / 5) * 5);
  return absRemind(0, `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`);
}
export function openRemSheet(i) {
  if (!tf.date) return;
  rm.i = i;
  const r = i == null ? defaultRemind() : tf.reminds[i];
  rm.quick = isRemind(r) ? r : null;
  rm.days = remDays();
  $('trmTitle').textContent = i == null ? 'Новое напоминание' : 'Напоминание';
  $('trmDel').hidden = i == null;
  openOverlay($('tRemOv'));
  wDay.fill(rm.days);
  wH.fill(HOURS);
  wM.fill(MINS);
  setWheels(remindAt(tf.date, tf.time, r) || remindAt(tf.date, null, absRemind(0, '09:00')));
  paintRemSheet();
  ($('trmQuick').querySelector('[aria-pressed=true]') || $('trmDay')).focus({ preventScroll: true });
}
$('trmQuick').onclick = e => {
  const b = e.target.closest('[data-q]');
  if (!b) return;
  rm.quick = +b.dataset.q;
  const at = remindAt(tf.date, tf.time, rm.quick);
  if (at) setWheels(at);
  paintRemSheet();
};
$('trmOk').onclick = () => {
  for (const wheel of [wDay, wH, wM]) wheel.commit();
  const r = sheetRemind(), off = remindOffset(tf.time, r);
  if (tf.reminds.some((x, n) => n !== rm.i && remindOffset(tf.time, x) === off)) return toast('Такое напоминание уже есть');
  if (rm.i == null) tf.reminds.push(r); else tf.reminds[rm.i] = r;
  closeOverlay($('tRemOv'));
  paintTfDate();
  ($('tfRemAdd').hidden ? $('tfRems').querySelector('.tf-rem-pick') : $('tfRemAdd'))?.focus({ preventScroll: true });
};
$('trmDel').onclick = () => {
  if (rm.i != null) tf.reminds.splice(rm.i, 1);
  closeOverlay($('tRemOv'));
  paintTfDate();
  $('tfRemAdd').focus({ preventScroll: true });
};

const repBase = () => tf.date || todayKey();
function repPreset(v) {
  const d = parseKey(repBase());
  if (v === 'd') return { m: 'cal', n: 1, u: 'd' };
  if (v === 'w') return { m: 'cal', n: 1, u: 'w', wd: [weekday(d)] };
  if (v === 'mo') return { m: 'cal', n: 1, u: 'mo', md: d.getDate() };
  return null;
}
function repPresetOf(rep) {
  if (!rep) return '';
  if (rep.m !== 'cal' || rep.n !== 1 || rep.until) return 'custom';
  const d = parseKey(repBase());
  if (rep.u === 'd') return 'd';
  if (rep.u === 'w' && (!rep.wd || (rep.wd.length === 1 && rep.wd[0] === weekday(d)))) return 'w';
  if (rep.u === 'mo' && (!rep.md || rep.md === d.getDate())) return 'mo';
  return 'custom';
}
export function paintTfRep() {
  $('tfRepVal').textContent = repText();
  $('tfSkip').hidden = !tf.id || !tf.rep || tf.repDone;
  const st = tf.repStat;
  $('tfRepStat').hidden = !st;
  $('tfRepStat').textContent = st ? `Выполнено ${st[0]} ${plural(st[0], 'раз', 'раза', 'раз')}${st[1] ? `, последний раз ${dayShort(st[1])}` : ''}` : '';
}
function setRep(rep) {
  tf.rep = rep;
  if (rep && !tf.date) tf.date = todayKey();
  paintTfDate();
}
const REP_OPTS = [['', 'Нет'], ['d', 'Каждый день'], ['w', 'Каждую неделю'], ['mo', 'Каждый месяц']];
const repText = () => !tf.rep ? 'Нет' : repLabel(tf.rep) + (tf.rep.until ? ` до ${dayShort(tf.rep.until)}` : '');
$('tfRepBtn').onclick = () => {
  const cur = repPresetOf(tf.rep);
  const items = REP_OPTS.map(([v, label]) => ({ v, label, on: cur === v }));
  if (cur === 'custom') items.push({ v: 'custom', label: repText(), on: true });
  items.push({ v: 'other', label: 'Другое…' });
  openPick('Повтор', items, v => {
    if (v === 'other') return openRepSheet();
    if (v !== 'custom') setRep(repPreset(v));
  }, $('tfRepBtn'));
};
$('tfSkip').onclick = () => {
  tf.skip = true;
  $('tForm').requestSubmit();
};

const rs = { m: 'cal', n: 1, u: 'w', wd: [], md: 1, last: false, until: null };
const UNIT_LIMIT = { d: 'Для дней — от 1 до 365', w: 'Для недель — от 1 до 52', mo: 'Для месяцев — от 1 до 24', y: 'Для лет — от 1 до 10' };
function rsRep() {
  const n = Number($('trN').value);
  const rep = { m: rs.m, n: Number.isInteger(n) ? n : 0, u: rs.u };
  if (rs.m === 'cal' && rs.u === 'w') rep.wd = [...rs.wd];
  if (rs.m === 'cal' && rs.u === 'mo') rep.md = rs.last ? 'last' : rs.md;
  if (rs.until) rep.until = rs.until;
  return rep;
}
function paintRepSheet() {
  for (const b of $('trMode').querySelectorAll('button')) b.setAttribute('aria-checked', b.dataset.m === rs.m);
  $('trEvery').textContent = rs.m === 'after' ? 'Через' : 'Каждые';
  $('trUnit').innerHTML = REP_UNITS.map(([u, l]) => `<button type="button" role="radio" data-u="${u}" aria-checked="${u === rs.u}">${l}</button>`).join('');
  $('trWd').hidden = !(rs.m === 'cal' && rs.u === 'w');
  $('trWd').innerHTML = WD_SHORT.map((l, i) => `<button type="button" class="t-chip" data-wd="${i}" aria-pressed="${rs.wd.includes(i)}" aria-label="${['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'][i]}"><span>${l[0].toUpperCase() + l[1]}</span></button>`).join('');
  $('trMd').hidden = !(rs.m === 'cal' && rs.u === 'mo');
  $('trMd').innerHTML = `<button type="button" role="radio" data-md="day" aria-checked="${!rs.last}">${rs.md}-го числа</button><button type="button" role="radio" data-md="last" aria-checked="${rs.last}">Последний день месяца</button>`;
  $('trUntilVal').textContent = rs.until ? dayShort(rs.until) : 'Не задано';
  $('trUntilClear').hidden = !rs.until;
  const rep = normRep(rsRep());
  $('trPreview').textContent = rep ? repLabel(rep) + (rep.until ? `, до ${dayShort(rep.until)}` : '') : '';
}
function openRepSheet() {
  const d = parseKey(repBase()), r = tf.rep;
  Object.assign(rs, { m: r?.m || 'cal', n: r?.n || 1, u: r?.u || 'w', wd: r?.wd ? [...r.wd] : [weekday(d)], md: typeof r?.md === 'number' ? r.md : d.getDate(), last: r?.md === 'last', until: r?.until || null });
  $('trN').value = rs.n;
  $('trErr').hidden = true;
  paintRepSheet();
  openOverlay($('tRepOv'));
}
$('trMode').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; rs.m = b.dataset.m; paintRepSheet(); };
$('trUnit').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; rs.u = b.dataset.u; $('trErr').hidden = true; paintRepSheet(); };
$('trWd').onclick = e => {
  const b = e.target.closest('[data-wd]');
  if (!b) return;
  const i = +b.dataset.wd;
  rs.wd = rs.wd.includes(i) ? rs.wd.filter(x => x !== i) : [...rs.wd, i].sort((a, x) => a - x);
  paintRepSheet();
};
$('trMd').onclick = e => { const b = e.target.closest('[data-md]'); if (!b) return; rs.last = b.dataset.md === 'last'; paintRepSheet(); };
$('trN').addEventListener('input', () => { $('trErr').hidden = true; paintRepSheet(); });
$('trN').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('trOk').click(); } });
$('trUntil').onclick = () => pickDate(rs.until, d => { rs.until = d; paintRepSheet(); }, 'until');
$('trUntilClear').onclick = () => { rs.until = null; paintRepSheet(); $('trUntil').focus({ preventScroll: true }); };
$('trOk').onclick = () => {
  const raw = $('trN').value.trim(), n = Number(raw), err = $('trErr');
  if (!/^\d+$/.test(raw) || n < 1 || n > REP_MAX[rs.u]) { err.textContent = UNIT_LIMIT[rs.u]; err.hidden = false; return $('trN').focus(); }
  if (rs.m === 'cal' && rs.u === 'w' && !rs.wd.length) { err.textContent = 'Выберите хотя бы один день недели'; err.hidden = false; return; }
  const rep = normRep(rsRep());
  if (!rep) return;
  closeOverlay($('tRepOv'));
  setRep(rep);
};
