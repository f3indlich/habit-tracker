import { $, esc, todayKey } from './core.js?v=1.2a';
import { IC } from './icons.js?v=1.2a';
import { askConfirm, closeMenu, closeOverlay, holdHeight, openOverlay, toast } from './ui.js?v=1.2a';
import { pushState } from './push.js?v=1.2a';
import { parseQuick } from './taskparse.js?v=1.2a';
import { firstOn, normRep, repLabel } from './repeat.js?v=1.2a';
import { isPrivate, unlocked } from './privacy.js?v=1.2a';
import { DUE_REMIND_HOUR, DUE_REMINDS, dueWhen, isRemind, newSubId, normReminds, normSubs, REMINDS_MAX, remindsOf, remindState, remindText, SOMEDAY, TASK_LIM, taskWhen, tomorrowOf } from './tasks.js?v=1.2a';
import { mergeById, same } from './goals.js?v=1.2a';
import { openRemSheet, paintTfRep } from './taskrepeat.js?v=1.2a';
import { curList, findList, findTask, IC_BELL, IC_CHECK, IC_X, inboxName, listsOf, tasksOf, tv } from './taskstate.js?v=1.2a';
import { openPick, pickDate } from './taskpick.js?v=1.2a';
import { addTask, archiveTask, copyTask, deleteTask, restoreTask, roomForCopies, skipRepeat, touchTasks } from './taskacts.js?v=1.2a';
import { renderTasks } from './tasksui.js?v=1.2a';

export const tf = { id: null, date: null, someday: false, time: null, reminds: [], base: '', arch: false, closed: false, touched: false, parsed: null, subs: [], priv: false, due: null, dueRemind: null, rep: null, skip: false, was: {}, src: null };
const tfSnap = () => JSON.stringify([$('tfText').value, $('tfNote').value, tf.date, tf.someday, tf.time, tf.reminds, tf.subs.filter(s => s.text.trim()).map(s => [s.text.trim(), s.done]), tf.priv, $('tfList').value, tf.due, tf.dueRemind, tf.rep]);
export function taskRemindHint(st = pushState()) {
  if (st === 'on' || st === 'off') return '';
  if (st === 'ios') return 'Напоминание придёт только в приложении, установленном на экран «Домой».';
  return 'Чтобы напоминание пришло, включите уведомления в Настройках.';
}
const DUE_HINT = () => `Напоминание придёт в ${String(DUE_REMIND_HOUR).padStart(2, '0')}:00.`;
function paintTfDue() {
  $('tfDueVal').textContent = tf.due ? taskWhen(tf.due) : 'Не задан';
  $('tfDueRow').classList.toggle('empty', !tf.due);
  $('tfDueClear').hidden = !tf.due;
  $('tfDueRemBtn').hidden = !tf.due;
  $('tfDueRemVal').textContent = DUE_REMINDS.find(x => x[0] === tf.dueRemind)?.[1] || 'Нет';
  $('tfDueLate').hidden = !(tf.due && tf.date && tf.due < tf.date);
  $('tfDueHint').textContent = tf.due && tf.dueRemind !== null ? DUE_HINT() : '';
}
export const remLate = r => !tf.closed && remindState(tf.date, tf.time, r) === 'missed';
export function paintTfDate() {
  paintTfDue();
  paintTfRep();
  if (tf.date || tf.due) tf.someday = false;
  $('tfDateVal').textContent = tf.date ? taskWhen(tf.date) : tf.someday ? 'Когда-нибудь' : 'Без даты';
  $('tfTimeRow').hidden = !tf.date;
  $('tfTimeRow').classList.toggle('empty', !tf.time);
  if (document.activeElement !== $('tfTime') || !tf.time) $('tfTime').value = tf.time || '';
  $('tfTimeClear').hidden = !tf.time;
  tf.reminds = tf.date ? normReminds(tf.reminds, tf.time) : [];
  $('tfRemRow').hidden = !tf.date;
  $('tfRems').innerHTML = tf.reminds.map((r, i) => `<div class="tf-row tf-rem${remLate(r) ? ' late' : ''}" role="listitem"><button type="button" class="tf-rem-pick" data-i="${i}"><span class="tf-ic">${IC_BELL}</span><span class="tf-lbl">${esc(remindText(tf.date, tf.time, r))}</span></button><button type="button" class="ghost icon-btn tf-x" data-del="${i}" aria-label="Удалить напоминание">${IC_X}</button></div>`).join('');
  const n = tf.reminds.length;
  $('tfRemAdd').hidden = n >= REMINDS_MAX;
  $('tfRemAdd').classList.toggle('tf-more', n > 0);
  $('tfRemAddLbl').textContent = n ? 'Ещё напоминание' : 'Напоминание';
  $('tfRemAddVal').textContent = n ? '' : 'Нет';
  $('tfRemHint').textContent = n ? taskRemindHint() : '';
  $('tfRemLate').hidden = !tf.reminds.some(remLate);
}
/** What the form holds now, in the shape of a task. */
function readTf() {
  const lid = $('tfList').value, note = $('tfNote').value.slice(0, TASK_LIM.note), reminds = tf.date ? normReminds(tf.reminds, tf.time) : [];
  return {
    text: $('tfText').value.trim().slice(0, TASK_LIM.text), note: note.trim() ? note : undefined, subs: normSubs(tf.subs),
    private: tf.priv || undefined, list: lid && findList(lid) ? lid : undefined,
    date: tf.date || undefined, time: (tf.date && tf.time) || undefined, reminds: reminds.length ? reminds : undefined, rep: (tf.date && normRep(tf.rep)) || undefined,
    due: tf.due || undefined, dueRemind: tf.due && tf.dueRemind !== null ? tf.dueRemind : undefined, someday: (tf.someday && !tf.date && !tf.due) || undefined,
  };
}
const mergeSubs = (was, now, cur) => mergeById(was, now, cur, (b, l, r) => Object.fromEntries(Object.keys({ ...r, ...l }).map(k => [k, same(l[k], b[k]) ? r[k] : l[k]])));
/** Writes only what was edited in the form, so changes from another device stay. */
function applyTf(t, now, was) {
  const edited = k => !same(now[k], was[k]), put = (k, v) => { if (v === undefined) delete t[k]; else t[k] = v; };
  if (edited('date')) delete t.archivedAt;
  if (now.someday && edited('someday')) { delete t.date; delete t.due; }
  for (const k of Object.keys(now)) if (k !== 'subs' && edited(k) && (k !== 'private' || unlocked)) put(k, now[k]);
  if (edited('subs')) {
    const subs = fitSubs(t, mergeSubs(was.subs || [], now.subs, t.subs || []));
    put('subs', subs.length ? subs : undefined);
  }
  if (!t.date) for (const k of ['time', 'reminds', 'rep']) delete t[k];
  if (t.reminds) { const rems = normReminds(t.reminds, t.time); put('reminds', rems.length ? rems : undefined); }
  if (!t.due) delete t.dueRemind;
  if (t.date || t.due) delete t.someday;
  delete t.remind;
}
export function openTaskForm(t = null, date = null) {
  closeMenu();
  tf.id = t?.id || null;
  tf.date = t ? t.date || null : date;
  tf.someday = !!t?.someday;
  tf.time = t?.time || null;
  tf.reminds = [...remindsOf(t)];
  tf.due = t?.due || null;
  tf.rep = t?.rep ? { ...t.rep, wd: t.rep.wd && [...t.rep.wd] } : null;
  tf.repStat = t?.doneCount ? [t.doneCount, t.lastDone] : null;
  tf.repDone = !!t?.done;
  tf.dueRemind = t?.dueRemind ?? null;
  tf.closed = !!t && (t.done || !!t.archivedAt);
  $('tfTitle').textContent = t ? 'Задача' : 'Новая задача';
  $('tfSubmit').textContent = t ? 'Сохранить' : 'Добавить';
  $('tfDelete').hidden = !t;
  $('tfCopy').hidden = !t;
  $('tfArchive').hidden = !t || t.done;
  $('tfArchive').textContent = t?.archivedAt ? 'Вернуть' : 'В архив';
  $('tfText').value = t?.text || '';
  $('tfNote').value = t?.note || '';
  $('tfText').removeAttribute('aria-invalid');
  tf.touched = false;
  tf.subs = (t?.subs || []).map(s => ({ ...s }));
  tf.priv = isPrivate(t);
  paintListSelect(t ? t.list || '' : findList(curList()) ? curList() : '');
  syncTaskPriv();
  paintSubs();
  paintTfDate();
  paintTfParse();
  tf.base = tfSnap();
  tf.was = t ? readTf() : {};
  tf.src = t && JSON.parse(JSON.stringify(t));
  openOverlay($('tFormOv'));
  fitTitle();
  $('tfSubs').querySelectorAll('.t-sin').forEach(fit);
  holdHeight($('tFormOv').querySelector('.sheet'));
  if (!t) setTimeout(() => $('tfText').focus({ preventScroll: true }), 60);
}
function fit(el) {
  if (window.CSS?.supports?.('field-sizing', 'content') || !el.offsetParent) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}
const fitTitle = () => fit($('tfText'));
$('tFormOv')._guard = () => tfSnap() === tf.base || askConfirm('Закрыть без сохранения?', tf.id ? 'Изменения в задаче не сохранятся.' : 'Новая задача не будет добавлена.', 'Закрыть');
$('tfText').addEventListener('input', () => {
  const el = $('tfText');
  el.removeAttribute('aria-invalid');
  if (/[\r\n]/.test(el.value)) el.value = el.value.replace(/\s*[\r\n]+\s*/g, ' ');
  fitTitle();
});
$('tfText').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  $('tForm').requestSubmit();
});
function paintTfParse() {
  fitTitle();
  const r = !tf.id && !tf.touched && $('tfText').value.trim() ? parseQuick($('tfText').value, new Date(), listsOf()) : null;
  tf.parsed = r && r.found.length ? r : null;
  $('tfParse').hidden = !tf.parsed;
  $('tfParseText').textContent = tf.parsed ? quickLabel(tf.parsed) : '';
}
$('tfText').addEventListener('input', paintTfParse);
$('tfParseOk').onclick = () => {
  const r = tf.parsed;
  if (!r) return;
  $('tfText').value = r.text;
  if (r.date) tf.date = r.date;
  else if (r.rep) tf.date = firstOn(r.rep, todayKey());
  else if (r.due || r.someday) tf.date = null;
  if (r.someday) tf.someday = true;
  if (r.due) tf.due = r.due;
  if (r.rep) tf.rep = r.rep;
  if (r.time) { tf.time = r.time; if (!tf.reminds.length) tf.reminds = [0]; }
  if (r.list && findList(r.list)) paintListSelect(r.list);
  tf.touched = true;
  paintTfDate();
  paintTfParse();
  $('tfText').focus({ preventScroll: true });
};
export function splitPaste(text) {
  const lines = String(text).split(/\r\n|\r|\n/).map(l => l.trim()).filter(Boolean);
  return { first: lines[0] || '', rest: lines.slice(1) };
}
$('tfText').addEventListener('paste', e => {
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!/[\r\n]/.test(text)) return;
  e.preventDefault();
  const { first, rest } = splitPaste(text), el = $('tfText'), a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? el.value.length;
  el.value = (el.value.slice(0, a) + first + el.value.slice(b)).slice(0, TASK_LIM.text);
  el.setSelectionRange(Math.min(a + first.length, el.value.length), Math.min(a + first.length, el.value.length));
  el.removeAttribute('aria-invalid');
  paintTfParse();
  if (!rest.length) return;
  const note = $('tfNote');
  note.value = (note.value.trim() ? note.value.replace(/\s+$/, '') + '\n' + rest.join('\n') : rest.join('\n')).slice(0, TASK_LIM.note);
  toast('Остальное перенесено в заметку');
});
$('tfDue').onclick = () => pickDate(tf.due, d => {
  tf.due = d;
  if (!d) tf.dueRemind = null;
  tf.touched = true;
  paintTfParse();
  paintTfDate();
}, true);
$('tfDueClear').onclick = () => {
  tf.due = null;
  tf.dueRemind = null;
  paintTfDate();
  $('tfDue').focus({ preventScroll: true });
};
$('tfDueRemBtn').onclick = () => openPick('Напомнить о сроке', DUE_REMINDS.map(([v, l]) => ({ v: v ?? '', label: l, on: tf.dueRemind === v })), v => {
  tf.dueRemind = v === '' ? null : +v;
  paintTfDue();
}, $('tfDueRemBtn'));
$('tfDate').onclick = () => pickDate(tf.someday ? SOMEDAY : tf.date, d => {
  tf.someday = d === SOMEDAY;
  tf.date = tf.someday ? null : d;
  if (tf.someday) { tf.due = null; tf.dueRemind = null; }
  if (!d) tf.rep = null;
  tf.touched = true;
  paintTfParse();
  if (!d) { tf.time = null; tf.reminds = []; }
  paintTfDate();
});
$('tfTime').addEventListener('input', e => {
  const v = e.target.value || null;
  tf.touched = true;
  paintTfParse();
  if (v && !tf.time && !tf.reminds.length) tf.reminds = [0];
  if (!v) tf.reminds = tf.reminds.filter(r => !isRemind(r));
  tf.time = v;
  paintTfDate();
});
$('tfTimeClear').onclick = e => {
  e.preventDefault();
  tf.time = null;
  tf.reminds = tf.reminds.filter(r => !isRemind(r));
  paintTfDate();
  $('tfTime').focus({ preventScroll: true });
};
$('tfRems').onclick = e => {
  const del = e.target.closest('[data-del]'), pick = e.target.closest('[data-i]');
  if (del) {
    const i = +del.dataset.del;
    tf.reminds.splice(i, 1);
    paintTfDate();
    const rows = $('tfRems').querySelectorAll('.tf-rem-pick');
    return (rows[Math.min(i, rows.length - 1)] || $('tfRemAdd')).focus({ preventScroll: true });
  }
  if (pick) openRemSheet(+pick.dataset.i);
};
$('tfRemAdd').onclick = () => openRemSheet(null);
$('tfDelete').onclick = () => {
  const t = findTask(tf.id);
  tf.base = tfSnap();
  closeOverlay($('tFormOv'));
  if (t) deleteTask(t);
};
$('tfCopy').onclick = () => {
  const t = findTask(tf.id);
  tf.base = tfSnap();
  closeOverlay($('tFormOv'));
  if (t) copyTask(t);
};
$('tfArchive').onclick = () => {
  tf.arch = true;
  $('tForm').requestSubmit();
};
$('tForm').onsubmit = e => {
  e.preventDefault();
  const arch = tf.arch, skip = tf.skip;
  tf.arch = false;
  tf.skip = false;
  const now = readTf(), was = tf.was, text = now.text;
  if (!text) { $('tfText').setAttribute('aria-invalid', 'true'); $('tfText').focus(); return toast('Введите текст задачи'); }
  const t = tf.id ? findTask(tf.id) : null, src = tf.src, edited = !same(now, was), lost = !!tf.id && !t;
  if (lost && edited && !roomForCopies(1)) return;
  tf.base = tfSnap();
  closeOverlay($('tFormOv'));
  if (lost && !edited) return toast('Задача удалена на другом устройстве');
  if (lost) tasksOf().push(src);
  const target = lost ? src : t || addTask(text, now.date, now.note);
  if (!target) return;
  if (edited) {
    applyTf(target, now, was);
    target.updatedAt = Date.now();
  }
  touchTasks();
  if (lost) toast('Задача была удалена на другом устройстве. Ваши изменения сохранены, она снова в списке', null, '');
  if (skip && target.rep) skipRepeat(target);
  if (arch && target.archivedAt) restoreTask(target);
  else if (arch && !target.done) archiveTask(target);
};

export function quickLabel(r, today = todayKey()) {
  const parts = [];
  if (r?.date) parts.push((r.date === today ? 'Сегодня' : r.date === tomorrowOf(today) ? 'Завтра' : taskWhen(r.date, today)) + (r.time ? `, ${r.time} · напоминание в срок` : ''));
  if (r?.due) parts.push(`Срок: ${dueWhen(r.due, today)}`);
  if (r?.rep) parts.push(`Повтор: ${repLabel(r.rep).toLowerCase()}`);
  if (r?.someday) parts.push('Когда-нибудь');
  if (r?.listName) parts.push(`Список: ${r.listName}`);
  return parts.join(' · ');
}
export function parseLines(text) {
  return String(text ?? '').split(/\r\n|\r|\n/).map(line => {
    let s = line.trim().replace(/^(?:[-•*]\s+|\d{1,3}[.)]\s+)/, ''), done = false;
    const m = /^\[([ xXхХ]?)\]\s*/.exec(s);
    if (m) { done = !!m[1].trim(); s = s.slice(m[0].length); }
    return { text: s.trim(), done };
  }).filter(x => x.text);
}
const subRow = (s, i) => `<div class="t-sub" role="listitem" data-i="${i}"><button type="button" class="t-sbox" role="checkbox" aria-checked="${s.done}" aria-label="Подзадача выполнена">${IC_CHECK}</button><textarea class="t-sin" rows="1" maxlength="${TASK_LIM.sub}" enterkeyhint="next" autocomplete="off" aria-label="Подзадача ${i + 1}"></textarea><button type="button" class="ghost icon-btn t-sdel" aria-label="Удалить подзадачу">${IC_X}</button></div>`;
let paintingSubs = false;
function paintSubs(focus = -1) {
  const box = $('tfSubs');
  paintingSubs = true;
  try { box.innerHTML = tf.subs.map(subRow).join(''); } finally { paintingSubs = false; }
  box.querySelectorAll('.t-sin').forEach((inp, i) => { inp.value = tf.subs[i].text; fit(inp); });
  $('tfSubAdd').hidden = tf.subs.length >= TASK_LIM.subs;
  if (focus >= 0) box.querySelectorAll('.t-sin')[focus]?.focus();
}
function reindexSubs() {
  $('tfSubs').querySelectorAll('.t-sub').forEach((row, i) => { row.dataset.i = i; row.querySelector('.t-sin').setAttribute('aria-label', `Подзадача ${i + 1}`); });
  $('tfSubAdd').hidden = tf.subs.length >= TASK_LIM.subs;
}
const newSub = (text = '') => ({ id: newSubId(), text, done: false });
function insertSubs(at, texts) {
  const room = TASK_LIM.subs - tf.subs.length, list = texts.slice(0, Math.max(0, room)).map(x => newSub(x.slice(0, TASK_LIM.sub)));
  tf.subs.splice(at, 0, ...list);
  if (texts.length > list.length) toast(`В задаче может быть до ${TASK_LIM.subs} подзадач`);
  return list.length;
}
const subIndex = el => +el.closest('.t-sub').dataset.i;
$('tfSubs').addEventListener('input', e => {
  const el = e.target;
  if (!el.classList.contains('t-sin')) return;
  if (/[\r\n]/.test(el.value)) el.value = el.value.replace(/\s*[\r\n]+\s*/g, ' ');
  tf.subs[subIndex(el)].text = el.value;
  fit(el);
});
$('tfSubs').addEventListener('click', e => {
  const box = e.target.closest('.t-sbox'), del = e.target.closest('.t-sdel');
  if (box) {
    const s = tf.subs[subIndex(box)];
    s.done = !s.done;
    box.setAttribute('aria-checked', s.done);
  } else if (del) {
    const i = subIndex(del);
    tf.subs.splice(i, 1);
    del.closest('.t-sub').remove();
    reindexSubs();
    const next = $('tfSubs').querySelectorAll('.t-sin')[Math.min(i, tf.subs.length - 1)];
    (next || $('tfSubAdd')).focus();
  }
});
$('tfSubs').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.classList.contains('t-sin') || e.isComposing) return;
  e.preventDefault();
  const i = subIndex(e.target);
  if (!e.target.value.trim()) return;
  if (insertSubs(i + 1, [''])) paintSubs(i + 1);
});
$('tfSubs').addEventListener('focusout', e => {
  const inp = e.target;
  if (paintingSubs || !inp.classList?.contains('t-sin') || inp.value.trim()) return;
  const row = inp.closest('.t-sub');
  if (e.relatedTarget && row.contains(e.relatedTarget)) return;
  tf.subs.splice(+row.dataset.i, 1);
  row.remove();
  reindexSubs();
});
$('tfSubs').addEventListener('paste', e => {
  const inp = e.target;
  if (!inp.classList?.contains('t-sin')) return;
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!/[\r\n]/.test(text.trim())) return;
  e.preventDefault();
  const lines = parseLines(text).map(x => x.text);
  if (!lines.length) return;
  const i = subIndex(inp), cur = tf.subs[i], a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? inp.value.length;
  cur.text = (inp.value.slice(0, a) + lines[0] + inp.value.slice(b)).slice(0, TASK_LIM.sub);
  const n = insertSubs(i + 1, lines.slice(1));
  paintSubs(i + n);
});
$('tfSubAdd').onclick = () => {
  const last = tf.subs.at(-1);
  if (last && !last.text.trim()) return paintSubs(tf.subs.length - 1);
  if (insertSubs(tf.subs.length, [''])) paintSubs(tf.subs.length - 1);
};
function fitSubs(t, subs) {
  subs = subs.slice(0, TASK_LIM.subs);
  const others = tasksOf().reduce((n, x) => n + (x === t ? 0 : x.subs?.length || 0), 0), room = Math.max(0, TASK_LIM.subsTotal - others);
  if (subs.length > room) toast(`Во всех задачах может быть до ${TASK_LIM.subsTotal} подзадач`);
  return subs.slice(0, room);
}

function syncTaskPriv() {
  const slot = $('tfPrivSlot');
  if (!unlocked) { slot.innerHTML = ''; return; }
  if (!slot.firstChild) slot.innerHTML = `<div class="tf-row tf-priv"><span class="tf-ic">${IC.lock}</span><span class="tf-lbl"><b id="tfPrivLbl">Личная</b><small>Видна, только когда личное открыто</small></span><button type="button" class="switch" id="tfPriv" role="switch" aria-labelledby="tfPrivLbl"><span></span></button></div>`;
  slot.firstChild.classList.toggle('on', tf.priv);
  $('tfPriv').setAttribute('aria-checked', tf.priv);
}
$('tfPrivSlot').onclick = e => {
  if (!e.target.closest('.tf-priv') || !unlocked) return;
  tf.priv = !tf.priv;
  syncTaskPriv();
};
export function tasksLocked() {
  if (tf.priv || isPrivate(findTask(tf.id))) {
    tf.base = tfSnap();
    if ($('tFormOv')._shown) { closeOverlay($('tFormOv')); $('tFormOv').hidden = true; }
    $('tfText').value = '';
    $('tfNote').value = '';
    tf.subs = [];
    tf.id = null;
    tf.priv = false;
    paintSubs();
    $('tfParse').hidden = true;
  }
  syncTaskPriv();
  if (tv.smart === 'priv') tv.smart = null;
  if ($('tasksOv')._shown) renderTasks();
}
function paintListSelect(v) {
  const lists = listsOf(), sel = $('tfList');
  $('tfListRow').hidden = !lists.length;
  sel.replaceChildren(new Option(inboxName(), ''), ...lists.map(l => new Option(l.name, l.id)));
  sel.value = lists.some(l => l.id === v) ? v : '';
}
