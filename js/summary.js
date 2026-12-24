import { $, addDays, esc, key, parseKey, plural, todayKey, weekday, WEEKDAYS } from './core.js?v=1.2a';
import { iconHTML } from './icons.js?v=1.2a';
import { count, counts, inLife, isAbstain, isQuant, isSkipped, isStat, state, streak, streakText, targetOn } from './storage.js?v=1.2a';
import { closeMenu, closeOverlay, holdHeight, menuEl, openMenu, openOverlay, openPopover, periodSlider, toast } from './ui.js?v=1.2a';
import { queueTips } from './tips.js?v=1.2a';
import { visibleHabits } from './privacy.js?v=1.2a';
import { overWeekday } from './plan.js?v=1.2a';
import { openForm } from './form.js?v=1.2a';
import { daysBetween, isOverdue, TASK_LIM } from './tasks.js?v=1.2a';
import { tasksOf } from './taskstate.js?v=1.2a';
import { openTasks } from './tasksui.js?v=1.2a';
import { bindTips, compareRange, openHistory, paintBack, rangeDays, rangeLabel, shiftAnchor, startAnchor, WD_NOM } from './history.js?v=1.2a';

export const WD_DAT = ['понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам', 'воскресеньям'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const LIMITS = { attnPct: 60, lowDays: 5, goodPct: 75, helpDays: 3, goodDays: 2, runDays: 3, sameTrend: 3, bigTrend: 10, bestDays: 10, obsDays: 21, obsDrop: 15, obsWeekday: 15, obsStreak: 5, trendDays: 3, startDays: 7, rows: 5, overDays: 4, obsMax: 2 };
const pctOf = (a, n) => n ? Math.round(a / n * 100) : null;

let dayCache = null;
export function dayInfo(d) {
  const k = key(d), t = todayKey(), vals = [], open = [];
  if (dayCache?.has(k)) return dayCache.get(k);
  if (k > t) return { vals, open, pending: false };
  for (const h of visibleHabits(state)) {
    if (isStat(h) || !inLife(h, k) || !counts(h, d)) continue;
    const v = Math.min(count(h, d) / targetOn(h, d), 1);
    (k === t && v < 1 ? open : vals).push({ h, v });
  }
  const info = { vals, open, pending: open.length > 0 };
  dayCache?.set(k, info);
  return info;
}
export const isFull = info => !info.pending && info.vals.length > 0 && info.vals.every(x => x.v >= 1);
export function dayKind(info) {
  if (!info.vals.length && !info.open.length) return null;
  if (isFull(info)) return 'full';
  if (info.pending) return null;
  return info.vals.some(x => x.v > 0) ? 'partial' : 'missed';
}

export function periodStats(ds) {
  let done = 0, total = 0, open = 0;
  const kinds = { full: 0, partial: 0, missed: 0 }, per = new Map(), wd = Array.from({ length: 7 }, () => ({ done: 0, n: 0 }));
  for (const d of ds) {
    const info = dayInfo(d), kind = dayKind(info);
    if (kind) kinds[kind]++;
    open += info.open.length;
    for (const { h, v } of info.vals) {
      const ok = v >= 1 ? 1 : 0;
      done += ok; total++;
      const p = per.get(h.id) || { h, done: 0, n: 0, part: 0 };
      p.done += ok; p.n++;
      if (!ok && v > 0) p.part++;
      per.set(h.id, p);
      wd[weekday(d)].done += ok; wd[weekday(d)].n++;
    }
  }
  return {
    pct: pctOf(done, total), done, total, open, ...kinds, days: kinds.full + kinds.partial + kinds.missed,
    habits: [...per.values()].map(p => ({ ...p, pct: pctOf(p.done, p.n) })),
    weekdays: wd.map(w => ({ pct: pctOf(w.done, w.n), n: w.n })),
  };
}

export const trend = (cur, prev) => cur?.pct == null || !prev || prev.pct == null || prev.days < LIMITS.trendDays ? null : cur.pct - prev.pct;

export function heroSub(range, live, n, open) {
  if (!live) return range === 'week' ? 'за всю неделю' : range === 'month' ? 'за весь месяц' : 'за весь год';
  const base = range === 'year' ? 'с 1 января по сегодня' : `за ${n} ${plural(n, 'день', 'дня', 'дней')}`;
  return open ? `${base}, на сегодня осталось ${open}` : base;
}
export const marksText = (done, total) => `${done} из ${total} ${plural(total, 'отметки', 'отметок', 'отметок')}`;
export const doneText = (done, total, open) => [total && `Выполнено ${done} из ${total}`, open && `На сегодня осталось ${open}`].filter(Boolean).join('. ');

const PERIOD = {
  week: { nom: 'Неделя', live: ['идёт', 'даётся'], past: ['прошла', 'далась'], last: 'прошлой', before: 'предыдущей', same: ['прошлая', 'предыдущая'] },
  month: { nom: 'Месяц', live: ['идёт', 'даётся'], past: ['прошёл', 'дался'], last: 'прошлого', before: 'предыдущего', same: ['прошлый', 'предыдущий'] },
  year: { nom: 'Год', live: ['идёт', 'даётся'], past: ['прошёл', 'дался'], last: 'прошлого', before: 'предыдущего', same: ['прошлый', 'предыдущий'] },
};
export function verdict(range, live, d, pct) {
  if (pct === 100) return live ? 'Пока всё выполнено' : 'Всё выполнено';
  const w = PERIOD[range], [goes, gives] = live ? w.live : w.past;
  if (d == null) return pct >= 80 ? `${w.nom} ${goes} отлично` : pct >= LIMITS.attnPct ? `${w.nom} ${goes} хорошо` : pct >= 40 ? `${w.nom} ${goes} неровно` : `${w.nom} ${gives} непросто`;
  if (Math.abs(d) < LIMITS.sameTrend) return `${w.nom} ${goes} так же, как ${w.same[live ? 0 : 1]}`;
  return `${w.nom} ${goes} ${Math.abs(d) < LIMITS.bigTrend ? 'чуть ' : ''}${d > 0 ? 'лучше' : 'слабее'} ${live ? w.last : w.before}`;
}

export function focusHabits(cur, prev, runOf) {
  const list = cur.filter(x => !x.h.archived), days = x => `Сделано ${rowDays(x)}`;
  const top = list.filter(x => x.n >= LIMITS.goodDays && x.pct >= LIMITS.goodPct).map(x => ({ ...x, run: runOf(x.h) }))
    .sort((a, b) => b.pct - a.pct || b.run - a.run || b.n - a.n)[0];
  const low = list.filter(x => x.n >= LIMITS.helpDays && x.pct < LIMITS.attnPct).sort((a, b) => a.pct - b.pct || b.n - a.n)[0];
  const was = low && prev.find(x => x.h.id === low.h.id);
  const slipped = was?.n >= LIMITS.trendDays && low.pct <= was.pct - LIMITS.obsDrop;
  return {
    good: top ? { h: top.h, text: top.run >= LIMITS.runDays ? `${streakText(top.h, top.run)} подряд` : days(top) } : null,
    help: low ? { h: low.h, text: days(low) + (low.part ? `, ещё ${low.part} — частично` : slipped ? ', раньше получалось чаще' : '') } : null,
  };
}

export function taskTotals(tasks, from, to, live, today = todayKey()) {
  if (daysBetween(today, from) > TASK_LIM.doneDays) return null;
  const open = tasks.filter(t => !t.private);
  return {
    done: open.filter(t => { const k = t.done ? t.doneAt : t.lastDone; return k >= from && k <= to; }).length,
    late: live ? open.filter(t => isOverdue(t, today)).length : 0,
  };
}

export function cellKind(h, d) {
  if (key(d) > todayKey()) return { kind: 'fut', text: 'ещё впереди' };
  const info = dayInfo(d), open = info.open.find(x => x.h.id === h.id), x = open || info.vals.find(v => v.h.id === h.id);
  if (!x) return { kind: 'off', text: inLife(h, key(d)) && isSkipped(h, d) ? 'пропуск' : 'не запланировано' };
  if (x.v >= 1) return { kind: 'y', text: 'сделано' };
  if (isAbstain(h)) return { kind: 'n', text: 'срыв' };
  if (x.v > 0) return { kind: 'p', text: `частично, ${count(h, d)} из ${targetOn(h, d)}`, open: !!open };
  return open ? { kind: 'n', text: 'ещё не отмечено', open: true } : { kind: 'n', text: 'не сделано' };
}

export const kindWords = s => [
  ['full', s.full, plural(s.full, 'полный', 'полных', 'полных')],
  ['partial', s.partial, plural(s.partial, 'частичный', 'частичных', 'частичных')],
  ['missed', s.missed, plural(s.missed, 'пропуск', 'пропуска', 'пропусков')],
];

export function streakInfo() {
  const first = visibleHabits(state).map(h => h.created).sort()[0];
  if (!first) return { cur: 0 };
  let run = 0;
  for (let d = parseKey(first), t = todayKey(); key(d) <= t; d = addDays(d, 1)) {
    const info = dayInfo(d);
    if (!info.vals.length || info.pending) continue;
    run = isFull(info) ? run + 1 : 0;
  }
  return { cur: run };
}

export function overDayText(over) {
  if (!over || over.total < LIMITS.overDays) return '';
  const sorted = over.wd.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n);
  return sorted[0].n > sorted[1].n ? `Чаще всего Вы перевыполняете цель по ${WD_DAT[sorted[0].i]}` : '';
}
export function observations({ streak = 0, cur, prev, over }) {
  const out = [];
  if (streak >= LIMITS.obsStreak) out.push({ icon: '🔥', text: `Уже ${streak} ${plural(streak, 'полный день', 'полных дня', 'полных дней')} подряд` });
  const enough = cur && cur.days >= LIMITS.obsDays;
  if (enough && prev && prev.days >= LIMITS.trendDays) {
    const before = new Map(prev.habits.map(x => [x.h.id, x]));
    const drop = cur.habits.map(x => ({ ...x, was: before.get(x.h.id) })).filter(x => x.was?.n >= LIMITS.trendDays && x.pct <= x.was.pct - LIMITS.obsDrop).sort((a, b) => (a.pct - a.was.pct) - (b.pct - b.was.pct))[0];
    if (drop) out.push({ icon: '📉', id: drop.h.id, text: `«${drop.h.name}» получается реже: ${drop.pct}% дней, а раньше было ${drop.was.pct}%` });
  }
  if (enough) {
    const wd = cur.weekdays.map((w, i) => ({ ...w, i })).filter(w => w.n >= 3 && w.pct != null);
    if (wd.length >= 2) {
      const best = wd.reduce((a, b) => b.pct > a.pct ? b : a), worst = wd.reduce((a, b) => b.pct < a.pct ? b : a);
      if (best.pct - worst.pct >= LIMITS.obsWeekday) out.push({ icon: '⭐', text: `Лучший день недели — ${WD_NOM[best.i]}: ${best.pct}%, слабее всего — ${WD_NOM[worst.i]}: ${worst.pct}%` });
    }
  }
  const od = overDayText(over);
  if (od) out.push({ icon: '🎯', text: od });
  return out.slice(0, LIMITS.obsMax);
}

export function dayCell(d) {
  const info = dayInfo(d), all = [...info.vals, ...info.open], date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  if (!all.length) return { live: false, f: 0, tip: `${date}: нет запланированных привычек` };
  const done = all.filter(x => x.v >= 1).length, miss = all.filter(x => x.v < 1).map(x => x.h.name);
  const rest = !miss.length ? 'всё выполнено' : `${info.pending ? 'ещё не отмечено' : 'не выполнено'}: ${miss.join(', ')}`;
  return { live: true, f: done / all.length, tip: `${date}: ${done} из ${all.length} ${plural(all.length, 'привычки', 'привычек', 'привычек')}, ${rest}` };
}

export const historyDays = () => {
  const first = visibleHabits(state).map(h => h.created).sort()[0];
  if (!first) return 0;
  let n = 0;
  for (let d = parseKey(first), t = todayKey(); key(d) <= t && n < LIMITS.startDays; d = addDays(d, 1)) if (dayInfo(d).vals.length) n++;
  return n;
};

const JUST_STARTED = { week: 'Неделя только началась', month: 'Месяц только начался', year: 'Год только начался' };
export const emptyText = (range, ds, today) => key(ds[0]) === today && JUST_STARTED[range] || 'За этот период нет запланированных привычек';
export const habitRows = rows => [...rows].sort((a, b) => b.pct - a.pct || a.h.name.localeCompare(b.h.name, 'ru'));
export const isLow = x => x.n >= LIMITS.lowDays && x.pct < LIMITS.attnPct;
const rowDays = x => `${x.done} из ${x.n} ${plural(x.n, 'дня', 'дней', 'дней')}`;
export const rowValue = (x, range) => range === 'year' ? x.pct + '% дней' : rowDays(x);

export const HOW = [
  ['Выполнено', 'Одна запланированная привычка в один день — одно дело. Считаются дни по расписанию, пока привычка создана и не в архиве. Дни с пропуском не считаются. Выполнено — значит сделано всё задуманное: 8 из 8 стаканов — да, 5 из 8 — частично. Сегодняшние неотмеченные привычки не считаются, пока день не закончился.'],
  ['Вывод', 'Сравнивается с тем же числом дней прошлого периода: в среду — с понедельником–средой прошлой недели. Если в прошлом периоде меньше 3 дней с планом, вывод делается только по текущему.'],
  ['Получается и стоит помочь', `Получается — привычка, сделанная чаще всего, не реже чем в ${LIMITS.goodPct}% дней. Стоит помочь — самая отстающая из выполненных меньше чем в ${LIMITS.attnPct}% дней, если таких дней уже не меньше ${LIMITS.helpDays}.`],
  ['Таблица и календарь', 'В таблице недели точка значит, что в этот день привычка не запланирована или пропущена. У привычек «несколько раз в неделю» в план попадают дни с отметкой, а если сделано меньше задуманного, это один невыполненный день в конце недели. Кольцо в календаре месяца — доля сделанных привычек за день.'],
  ['Задачи', 'Сделанные за период и просроченные на сегодня. Повторяющаяся задача считается один раз. Личные задачи не входят.'],
  ['Дни в отчёте', 'Полный — сделано всё запланированное. Частичный — сделано не всё, но хоть что-то. Пропуск — ничего не сделано.'],
];

export let summaryView = null;
const put = (el, html) => { if (el._html !== html) { el.innerHTML = html; el._html = html; } };
const r = 14, c = 2 * Math.PI * r;
const ringSVG = (f, cls = '') => `<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="s-tr${cls}" cx="18" cy="18" r="${r}"/>${f > 0 ? `<circle class="s-pr" cx="18" cy="18" r="${r}" stroke-dasharray="${(f * c).toFixed(2)} ${c.toFixed(2)}"/>` : ''}</svg>`;

$('sumOv')._warm = () => {
  if (summaryView || !visibleHabits(state).length) return;
  summaryView = { range: 'week', anchor: new Date(), all: false, back: null };
  try { renderSummary(); } finally { summaryView = null; }
};
export function openSummary() {
  summaryView = { range: summaryView?.range || 'week', anchor: new Date(), all: false, back: null };
  const past = startAnchor(summaryView.range, visibleHabits(state).map(h => h.created).sort()[0]);
  if (past) Object.assign(summaryView, { anchor: past.anchor, back: past.start });
  for (const id of ['sHabits', 'sObs', 'sDays', 'sFocus', 'sTasks']) $(id)._html = null;
  sumSlider.reset();
  const real = summaryView;
  summaryView = { ...real, range: 'week', anchor: new Date(), back: null };
  openOverlay($('sumOv'));
  renderSummary();
  holdHeight($('sSheet'));
  summaryView = real;
  if (real.range !== 'week' || real.back) renderSummary();
  queueTips(1000);
}

export function renderSummary() {
  dayCache = new Map();
  try { drawSummary(); } finally { dayCache = null; }
}

const IC_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5 8.5-9.5"/></svg>';
const LEGEND = [['y', 'сделано'], ['p', 'частично'], ['n', 'нет'], ['off', 'не по плану']];
function tableHTML(ds, tk) {
  const seen = new Set(ds.filter(d => key(d) <= tk).flatMap(d => { const i = dayInfo(d); return [...i.vals, ...i.open].map(x => x.h.id); }));
  const used = new Set(), date = d => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const rows = visibleHabits(state).filter(h => seen.has(h.id)).map(h => {
    const cells = ds.map((d, i) => ({ ...cellKind(h, d), d, i })), of = t => cells.filter(t).map(c => WEEKDAYS[c.i].toLowerCase()).join(', ');
    for (const c of cells) used.add(c.kind);
    const parts = [['сделано', of(c => c.kind === 'y')], ['частично', of(c => c.kind === 'p')], ['не сделано', of(c => c.kind === 'n' && !c.open)]].filter(x => x[1]).map(x => x.join(': '));
    return `<button type="button" class="s-n" data-id="${esc(h.id)}" aria-label="${esc([h.name, ...parts].join('; '))}"><span>${esc(h.name)}</span></button>${cells.map(c =>
      `<span class="s-c ${c.kind}${c.open ? ' open' : ''}" data-tip="${esc(`${date(c.d)}, ${h.name}: ${c.text}`)}">${c.kind === 'y' ? IC_OK : ''}</span>`).join('')}`;
  });
  return `<div class="s-tab"><i></i>${ds.map((d, i) => `<small${key(d) === tk ? ' class="now"' : ''}>${WEEKDAYS[i]}</small>`).join('')}${rows.join('')}</div>
    <p class="s-leg" aria-hidden="true">${LEGEND.filter(([k]) => used.has(k)).map(([k, w]) => `<span><i class="s-c ${k}"></i>${w}</span>`).join('')}</p>`;
}
function focusHTML({ good, help }, act) {
  const row = (cls, icon, title, x) => `<div class="s-f ${cls}">${icon}<div><b>${title}: ${esc(x.h.name)}</b><small>${esc(x.text)}</small></div></div>`;
  return (good ? row('s-good', IC_UP, 'Получается', good) : '') + (help ? row('s-help', IC_TIP, 'Стоит помочь', help) : '')
    + (help && act ? `<div class="s-acts" data-id="${esc(help.h.id)}"><button type="button" data-act="remind">Напоминание</button>${isAbstain(help.h) ? '' : '<button type="button" data-act="rarer">Реже</button>'}</div>` : '');
}
const IC_UP = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>';
const IC_TIP = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M8.5 15q-2.5-2-2.5-5a6 6 0 0 1 12 0q0 3-2.5 5Z"/></svg>';
const IC_GO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>';

function dayHTML(d, tk) {
  const k = key(d), fut = k > tk, info = fut ? null : dayCell(d);
  const tip = fut ? `${d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' })}: ещё впереди` : info.tip;
  const cls = `s-d${fut ? ' fut' : ''}${k === tk ? ' now' : ''}${!fut && !info.live ? ' none' : ''}${!fut && info.f >= 1 ? ' full' : ''}`;
  return `<div class="${cls}" data-tip="${esc(tip)}"><span class="s-r">${ringSVG(fut ? 0 : info.f, fut ? ' fut' : '')}<b>${d.getDate()}</b></span></div>`;
}
function daysHTML(range, ds, tk) {
  if (range === 'week') return tableHTML(ds, tk);
  if (range === 'month') return `<div class="s-cal">${WEEKDAYS.map(w => `<small>${w}</small>`).join('')}${'<i></i>'.repeat(weekday(ds[0]))}${ds.map(d => dayHTML(d, tk)).join('')}</div>`;
  const y = ds[0].getFullYear(), first = visibleHabits(state).map(h => h.created).sort()[0], rows = [];
  for (let m = 11; m >= 0; m--) {
    const a = new Date(y, m, 1), b = new Date(y, m + 1, 0);
    if (key(a) > tk || !first || key(b) < first) continue;
    const st = periodStats(rangeDays('month', a));
    rows.push({ m, st, now: key(a) <= tk && key(b) >= tk });
  }
  if (!rows.length) return '<p class="s-empty">В этом году привычек ещё не было</p>';
  const full = rows.filter(r => r.st.days >= LIMITS.bestDays);
  const best = full.length > 1 ? full.reduce((a, b) => (b.st.pct ?? -1) > (a.st.pct ?? -1) ? b : a) : null;
  return `<div class="mrows">${rows.map(r => {
    const p = r.st.pct, tag = r.now ? 'идёт' : r === best && p ? 'лучший' : '';
    const val = p == null ? 'нет плана' : `${p}%`, sub = p == null ? '' : `${r.st.done} из ${r.st.total}`;
    return `<button type="button" class="mrow${p != null && p < LIMITS.attnPct && r.st.days >= LIMITS.lowDays ? ' low' : ''}${r.now ? ' now' : ''}${tag === 'лучший' ? ' best' : ''}" data-m="${r.m}" aria-label="${esc(`${MONTHS_NOM[r.m]}: ${val}${sub ? ', ' + sub : ''}`)}">
      <b>${MONTHS_NOM[r.m]}${tag ? `<small>${tag}</small>` : ''}</b><span class="mbar"><i style="width:${p || 0}%"></i></span><span class="mv">${val}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  }).join('')}</div><p class="s-hint">Касание месяца открывает его календарь</p>`;
}

function drawSummary() {
  const { range } = summaryView, ds = rangeDays(range, summaryView.anchor), today = todayKey();
  for (const b of $('sTabs').children) b.setAttribute('aria-pressed', b.dataset.r === range);
  $('sLabel').textContent = rangeLabel(range, ds);
  const first = visibleHabits(state).map(h => h.created).sort()[0];
  $('sPrev').disabled = !first || key(ds[0]) <= first;
  $('sNext').disabled = key(ds[ds.length - 1]) >= today;
  paintBack($('sBack'), summaryView, range, ds, () => { summaryView.anchor = new Date(); renderSummary(); });

  const cmp = compareRange(range, ds, summaryView.anchor), cur = periodStats(cmp.cur), prev = periodStats(cmp.prev);
  const hd = historyDays(), starting = hd < LIMITS.startDays, empty = !starting && cur.pct == null && !cur.open;
  $('sBody').hidden = starting || empty;
  $('sHero').classList.toggle('muted', starting || empty);
  $('sSub').hidden = starting || empty;
  if (starting || empty) {
    const left = LIMITS.startDays - hd;
    $('sSum').textContent = starting ? `Сводка появится через ${left} ${plural(left, 'день', 'дня', 'дней')}` : emptyText(range, ds, today);
    return;
  }
  const live = cmp.live || key(ds[ds.length - 1]) === today;
  $('sSum').textContent = cur.total ? verdict(range, live, trend(cur, prev), cur.pct) : JUST_STARTED[range];
  $('sSub').textContent = doneText(cur.done, cur.total, cur.open);

  const focus = focusHabits(cur.habits, prev.habits, h => live ? streak(h) : 0);
  $('sFocus').hidden = !focus.good && !focus.help;
  put($('sFocus'), focusHTML(focus, live || !!summaryView.back));

  $('sDaysTitle').textContent = { week: 'Привычки по дням', month: 'По дням', year: 'По месяцам' }[range];
  put($('sDays'), daysHTML(range, ds, today) + (range === 'year' ? '' : '<div class="tip"></div>'));

  const quant = visibleHabits(state).filter(h => isQuant(h) && !isStat(h));
  const obs = range === 'week' ? [] : observations({ streak: live ? streakInfo().cur : 0, cur, prev, over: overWeekday(quant, state, key(cmp.cur[0]), key(cmp.cur[cmp.cur.length - 1]), today) }).filter(o => !o.id || o.id !== focus.help?.h.id);
  $('sObsWrap').hidden = !obs.length;
  put($('sObs'), obs.map(o => `<li><span aria-hidden="true">${o.icon}</span><span>${esc(o.text)}</span></li>`).join(''));

  $('sHabWrap').hidden = range === 'week';
  const list = range === 'week' ? [] : habitRows(cur.habits), shown = summaryView.all ? list : list.slice(0, LIMITS.rows);
  put($('sHabits'), !list.length ? '<p class="s-empty">В этот период отметок нет</p>'
    : shown.map(x => `<button type="button" class="hab-row${isLow(x) ? ' low' : ''}" data-id="${esc(x.h.id)}" style="--c:${esc(x.h.color)}" aria-label="${esc(`${x.h.name}: ${rowValue(x, range)}, ${x.pct}%`)}">
      <span class="hicon">${iconHTML(x.h.icon)}</span><span class="hr-name">${esc(x.h.name)}</span><span class="hr-val">${rowValue(x, range)}</span>
      <span class="hr-bar" aria-hidden="true"><i style="width:${x.pct}%"></i></span></button>`).join(''));
  const rest = list.length - LIMITS.rows;
  $('sMore').hidden = rest <= 0;
  $('sMore').textContent = summaryView.all ? 'Свернуть' : `Ещё ${rest} ${plural(rest, 'привычка', 'привычки', 'привычек')}`;

  const tasks = taskTotals(tasksOf(), key(ds[0]), key(ds[ds.length - 1]), live);
  $('sTasks').hidden = !tasks || !tasks.done && !tasks.late;
  put($('sTasks'), tasks ? `<span>Сделано задач: <b>${tasks.done}</b></span>${tasks.late ? `<span class="late">Просрочено: ${tasks.late}</span>` : ''}${IC_GO}` : '');
}

$('sTabs').onclick = e => {
  const v = e.target.closest('button')?.dataset.r;
  if (!v || !summaryView || v === summaryView.range) return;
  summaryView.range = v;
  summaryView.all = false;
  summaryView.anchor = new Date();
  summaryView.back = null;
  const first = visibleHabits(state).map(h => h.created).sort()[0];
  const past = startAnchor(v, first);
  if (past) Object.assign(summaryView, { anchor: past.anchor, back: past.start });
  renderSummary();
};
const sumSlider = periodSlider({
  sheet: $('sSheet'), zone: '#sSheet .pnav, #sHero, #sDays', track: $('sPerTrack'), prev: $('sPrev'), next: $('sNext'), tabs: $('sTabs'),
  active: () => !!summaryView, get: () => summaryView.anchor, set: a => { summaryView.anchor = a; }, step: (a, s) => shiftAnchor(summaryView.range, a, s), render: renderSummary,
});
$('sDays').addEventListener('click', e => {
  const h = e.target.closest('[data-id]');
  if (h) return openHistory(h.dataset.id);
  const b = e.target.closest('[data-m]');
  if (!b) return;
  summaryView.range = 'month';
  summaryView.anchor = new Date(rangeDays('year', summaryView.anchor)[0].getFullYear(), +b.dataset.m, 1);
  summaryView.back = null;
  renderSummary();
});
$('sFocus').onclick = e => {
  const act = e.target.closest('[data-act]');
  if (act) openForm(act.parentElement.dataset.id, false, act.dataset.act === 'remind' ? 'remSwitch' : 'schedSeg');
};
$('sTasks').onclick = () => { closeOverlay($('sumOv')); openTasks(); };
addEventListener('rendered', () => { if (summaryView && $('sumOv')._shown) renderSummary(); });
$('sMore').onclick = () => { summaryView.all = !summaryView.all; renderSummary(); };
$('sHabits').onclick = e => { const b = e.target.closest('[data-id]'); if (b) openHistory(b.dataset.id); };
$('sHow').onclick = e => {
  if (menuEl?._anchor === e.currentTarget) return closeMenu();
  openPopover(e.currentTarget, `<div class="pop-title">Как считается</div>${HOW.map(([t, d]) => `<div class="pop-sec"><b>${t}</b>${d}</div>`).join('')}`);
};
bindTips($('sDays'));
const ring = $('heroProg').closest('.hero-ring');
ring.onclick = openSummary;
ring.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSummary(); } };


export function summaryReport({ range, anchor }) {
  const ds = rangeDays(range, anchor), cmp = compareRange(range, ds, anchor);
  const stats = periodStats(cmp.cur);
  return {
    label: rangeLabel(range, ds), pct: stats.pct, rows: habitRows(stats.habits),
    total: marksText(stats.done, stats.total),
    subtitle: heroSub(range, cmp.live, cmp.cur.length, stats.open),
    kinds: kindWords(stats).map(([, n, word]) => n + ' ' + word).join('   ·   '),
  };
}

// Layout in CSS pixels, render at double resolution. Limit each bitmap to 1440 × 3840.
export function reportPages(rows, ctx) {
  const pages = [];
  let page;
  ctx.font = '600 18px system-ui';
  for (const row of rows) {
    const lines = [];
    let line = '';
    for (const char of row.h.name) {
      if (ctx.measureText(line + char).width > 640) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
    lines.push(line);
    const height = 52 + 25 * lines.length;
    if (!page || page.height + height > 1920) {
      page = { height: 318, items: [] };
      pages.push(page);
    }
    page.items.push({ row, lines, height });
    page.height += height;
  }
  return pages;
}

export async function reportFile(report, page, index, length, date) {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = page.height * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const css = getComputedStyle(document.documentElement);
  const color = name => css.getPropertyValue('--' + name).trim();
  const fg = color('text'), muted = color('muted'), accent = color('accent') || fg;
  ctx.fillStyle = color('card');
  ctx.fillRect(0, 0, 720, page.height);
  function text(value, y, font, fill = fg, x = 36, width = 648) {
    ctx.font = font + 'px system-ui';
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y, width);
  }
  text('Сводка · ' + report.label, 48, '700 24');
  text(report.pct + '%', 117, '700 54', accent);
  text(report.total, 107, '600 22', fg, 225, 450);
  text(report.subtitle, 150, '400 17', muted);
  text(report.kinds, 182, '400 17', muted);
  text('Привычки · ' + report.rows.length, 227, '700 20');
  let y = 264;
  for (const { row, lines, height } of page.items) {
    lines.forEach((line, i) => text(line, y + i * 25, '600 18'));
    const bottom = y + lines.length * 25;
    text(rowDays(row) + ' · ' + row.pct + '%', bottom, '400 16', muted);
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(36, bottom + 11, 648, 5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = row.h.color || accent;
    ctx.fillRect(36, bottom + 11, 648 * row.pct / 100, 5);
    y += height;
  }
  text('Трекер привычек · ' + (index + 1) + ' / ' + length, page.height - 26, '400 14', muted);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('PNG');
  const suffix = length > 1 ? '-' + (index + 1) : '';
  return new File([blob], 'summary-' + date + suffix + '.png', { type: 'image/png' });
}

function downloadReport(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function exportSummaryPng() {
  if (!summaryView) openSummary();
  const button = $('sExport');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const report = summaryReport(summaryView), date = todayKey();
    if (!report.rows.length || historyDays() < LIMITS.startDays) return toast('Недостаточно данных для отчёта');
    const pages = reportPages(report.rows, document.createElement('canvas').getContext('2d'));
    const files = [];
    for (const [index, page] of pages.entries()) {
      files.push(await reportFile(report, page, index, pages.length, date));
    }
    if (navigator.canShare?.({ files })) {
      try { await navigator.share({ files, title: 'Сводка' }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    if (files.length === 1) return downloadReport(files[0]);
    openMenu(button, [
      { icon: '', label: 'Скачать все (' + files.length + ')', run: () => files.forEach(downloadReport) },
      ...files.map((file, i) => ({ icon: '', label: 'Страница ' + (i + 1), run: () => downloadReport(file) })),
    ]);
  } catch {
    toast('Не удалось создать отчёт');
  } finally {
    button.disabled = false;
  }
}
$('sExport')?.addEventListener('click', exportSummaryPng);
