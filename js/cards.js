import { addDays, EASE, esc, getPref, isToday, key, ofDays, OVER_HINT, plural, reducedMotion, RING_C, schedText, setPref, spring, todayKey, VIEWS, weekday, WEEKDAYS } from './core.js?v=1.2a';
import { IC, setIcon } from './icons.js?v=1.2a';
import { at, count, countCap, findHabit, inLife, isAbstain, isDue, isSkipped, isStat, isWeekly, lifeEnd, missBadge, nextDue, noteOf, rawCount, save, setCount, setMap, setSkip, state, statLead, stepDown, stepOf, stepUp, streak, streakText, targetOn, units, weekDone, weekQuota } from './storage.js?v=1.2a';
import { announcePlace, buildSegments, closeMenu, flash, menuEl, openMenu, openPopover, paintSegments, rollNumber, SEG_MAX, toast } from './ui.js?v=1.2a';
import { openForm } from './form.js?v=1.2a';
import { day, dayTip, hist, openDay, openHistory, renderDay, renderHistory } from './history.js?v=1.2a';
import { isPrivate } from './privacy.js?v=1.2a';
import { archiveHabit, cards, commitOrder, firstRender, liveCards, nextEnter, render, reordering, setReorder, stripCache, stripLayout, viewDate } from './render.js?v=1.2a';
import { markFx } from './fx.js?v=1.2a';

export function habitMenu(anchor, id) {
  const h = at(findHabit(id), viewDate), c = count(h, viewDate), skipped = isSkipped(h, viewDate);
  const dayWord = isToday(viewDate) ? 'сегодня' : 'в этот день';
  openMenu(anchor, [
    { icon: IC.history, label: 'История и статистика', run: () => openHistory(id) },
    '-',
    h.target > 1 && key(viewDate) <= todayKey() && inLife(h, key(viewDate)) && { icon: IC.edit, label: 'Уточнить количество', run: () => openDay(id, viewDate) },
    !isAbstain(h) && h.target > 1 && c < h.target && { icon: IC.full, label: 'Выполнить полностью', run: () => changeCount(h, viewDate, h.target) },
    !isAbstain(h) && h.target > 1 && c > 0 && { icon: IC.minus, label: h.step ? `Убрать ${c - stepDown(h, c)}` : 'Убрать одно', run: () => changeCount(h, viewDate, stepDown(h, c)) },
    !skipped && isAbstain(h)
      ? (c ? { icon: IC.reset, label: 'Отметить срыв', run: () => changeCount(h, viewDate, 0) }
        : { icon: IC.full, label: 'Снова чистый день', run: () => changeCount(h, viewDate, 1) })
      : !skipped && !isAbstain(h) && c > 0 && { icon: IC.reset, label: 'Сбросить отметку', run: () => changeCount(h, viewDate, 0) },
    key(viewDate) <= todayKey() && (skipped || (isDue(h, viewDate) && (!c || isAbstain(h)) && !isWeekly(h, viewDate))) && { icon: IC.skip, label: skipped ? `Отменить пропуск` : `Пропустить ${dayWord}`, run: () => setSkip(h, viewDate, !skipped) },
    inLife(h, key(viewDate)) && { icon: IC.note, label: noteOf(h, viewDate) ? 'Заметка' : 'Добавить заметку', run: () => openDay(id, viewDate) },
    '-',
    { icon: IC.edit, label: 'Изменить', run: () => openForm(id) },
    { icon: IC.order, label: 'Изменить порядок', run: () => setReorder(true) },
    { icon: IC.archive, label: 'В архив', run: () => archiveHabit(id) },
  ].filter(Boolean));
}

/** Enter and Space work as a click for controls that cannot be real buttons. */
export const pressKey = e => {
  if (e.target.getAttribute('role') !== 'button' || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  e.target.click();
};
let refitRaf = 0;
export const metaRO = 'ResizeObserver' in window ? new ResizeObserver(list => {
  let moved = false;
  for (const e of list) { const w = e.target.clientWidth; if (e.target._w !== w) { if (e.target._w != null) moved = true; e.target._w = w; } }
  if (moved && !refitRaf) refitRaf = requestAnimationFrame(() => { refitRaf = 0; render(); });
}) : null;
export function buildCard(id) {
  const el = document.createElement('div');
  el.className = 'card habit enter';
  if (firstRender) el.style.animationDelay = Math.min(nextEnter(), 10) * 40 + 'ms';
  el.innerHTML = `
    <div class="hicon"></div>
    <div class="info" title="История и статистика">
      <div class="name" role="button" tabindex="0"></div>
      <div class="meta"><span class="m-lead"></span><span class="m-streak"></span><span class="badge warn m-warn"><span class="w-long"></span></span></div>
      <div class="dots">${'<div class="dcol"><span class="dw"></span><button class="dot"></button></div>'.repeat(7)}</div>
    </div>
    <div class="ctl">
    <button class="step-minus idle" title="Убрать одно">${IC.minus}</button>
    <button class="check">
      <svg class="ring" viewBox="0 0 48 48">
        <circle class="track" cx="24" cy="24" r="22"/>
        <circle class="prog" cx="24" cy="24" r="22" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/>
      </svg>
      <span class="flash"></span>
      <svg class="ic plus" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>
      <span class="num"></span>
      <svg class="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
      <span class="over" aria-hidden="true"></span>
    </button>
    <button class="ghost more" title="Действия">${IC.more}</button>
    </div>
    <button class="ghost drag-handle" title="Перетащите, чтобы изменить порядок (или стрелки ↑ ↓)" aria-label="Переместить привычку">${IC.grip}</button>
    <div class="mh"></div>`;
  el.dataset.id = id;
  el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove('enter'); });
  el.querySelector('.mh').addEventListener('pointerover', e => {
    const mh = e.currentTarget, L = stripCache.get(mh.dataset.k), i = e.target.tagName === 'I' ? mh._cells?.indexOf(e.target) : -1;
    if (L && i >= 0) e.target.title = dayTip(findHabit(id), L.days[i]);
  });
  addDrag(el);

  const check = el.querySelector('.check');
  check.onclick = () => {
    if (el._held) { el._held = false; return; }
    const h = at(findHabit(id), viewDate), c = count(h, viewDate);
    changeCount(h, viewDate, h.target > 1 ? stepUp(h, c) : c ? 0 : 1);
  };
  let holdTimer = null, holdShow = null;
  const endHold = () => { clearTimeout(holdTimer); clearTimeout(holdShow); check.classList.remove('holding'); };
  check.addEventListener('pointerdown', e => {
    el._held = false;
    const h = at(findHabit(id), viewDate);
    if (e.button !== 0 || h.target === 1 || count(h, viewDate) >= h.target) return;
    holdShow = setTimeout(() => check.classList.add('holding'), 200);
    holdTimer = setTimeout(() => { endHold(); el._held = true; changeCount(h, viewDate, h.target); }, 550);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => check.addEventListener(t, endHold));
  check.addEventListener('contextmenu', e => e.preventDefault());

  el.querySelector('.step-minus').onclick = () => {
    const h = at(findHabit(id), viewDate);
    changeCount(h, viewDate, stepDown(h, count(h, viewDate)));
  };
  el.querySelector('.more').onclick = e => habitMenu(e.currentTarget, id);
  el.querySelector('.m-warn').addEventListener('click', e => {
    if (!e.currentTarget.classList.contains('stale') || el._swiped || reordering) return;
    e.stopPropagation();
    staleTip(e.currentTarget, id);
  });
  const info = el.querySelector('.info');
  info.onclick = e => {
    if (e.target.closest('.dot') || el._swiped || reordering) return;
    if (e.target.closest('.m-count')) openDay(id, viewDate);
    else openHistory(id);
  };
  addSwipe(el, id);
  info.onkeydown = pressKey;
  el.querySelectorAll('.dot').forEach((dot, i) => dot.onclick = () => {
    if (el._swiped) return;
    openDay(id, addDays(viewDate, i - 6));
  });
  metaRO?.observe(el.querySelector('.meta'));
  return el;
}

export function staleTip(anchor, id) {
  if (menuEl?._anchor === anchor) return closeMenu();
  const h = findHabit(id), b = missBadge(h);
  if (!b?.stale) return;
  openPopover(anchor, `<div class="pop-title">Давно не было</div>
    <p class="pop-lead">${b.never ? `Привычка «${esc(h.name)}» ещё ни разу не выполнялась` : `Последний раз привычка «${esc(h.name)}» выполнялась ${b.ago}`}</p>
    <div class="pop-sec">Вернуться можно в любой день: просто отметьте выполнение. Если привычка больше не актуальна, перенесите её в архив — история и статистика сохранятся.</div>
    <div class="pop-actions"><button type="button" data-a="keep">Оставить</button><button type="button" class="primary" data-a="arch">В архив</button></div>`, h.color);
  menuEl.querySelector('[data-a=keep]').onclick = closeMenu;
  menuEl.querySelector('[data-a=arch]').onclick = () => { closeMenu(); archiveHabit(id); };
}

export function flip(els, mutate) {
  const before = new Map(els.map(e => [e, e.getBoundingClientRect().top]));
  mutate();
  if (reducedMotion) return;
  for (const e of els) {
    const d = before.get(e) - e.getBoundingClientRect().top;
    if (d) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 220, easing: EASE });
  }
}

export const LONG_PRESS = 450;
let dragOn = false;
document.addEventListener('touchmove', e => { if (dragOn) e.preventDefault(); }, { passive: false });

export function addDrag(el) {
  const handle = el.querySelector('.drag-handle');
  let drag = null;

  const step = () => {
    if (!drag) return;
    const list = el.parentElement;
    const desired = drag.top0 + (drag.y - drag.y0) + (scrollY - drag.scroll0);
    el.style.transform = `translateY(${desired - el.offsetTop}px)`;
    for (let guard = 0; guard < 100; guard++) {
      const sibs = liveCards(list), i = sibs.indexOf(el);
      const prev = sibs[i - 1], next = sibs[i + 1];
      if (prev && desired < prev.offsetTop + prev.offsetHeight / 2) flip([prev], () => list.insertBefore(el, prev));
      else if (next && desired + el.offsetHeight > next.offsetTop + next.offsetHeight / 2) flip([next], () => list.insertBefore(next, el));
      else break;
    }
    el.style.transform = `translateY(${desired - el.offsetTop}px)`;
    const edge = 70, v = drag.y < edge ? -(edge - drag.y) / 5 : drag.y > innerHeight - edge ? (drag.y - innerHeight + edge) / 5 : 0;
    if (v) { scrollBy(0, v); drag.raf = requestAnimationFrame(step); }
    else drag.raf = null;
  };

  const begin = (id, y, cap) => {
    try { cap.setPointerCapture(id); } catch {}
    drag = { id, y0: y, y, top0: el.offsetTop, scroll0: scrollY, raf: null, next: el.nextSibling };
    dragOn = true;
    el.classList.add('dragging');
  };
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.y = e.clientY;
    if (!drag.raf) step();
  };
  const end = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const { next } = drag;
    cancelAnimationFrame(drag.raf);
    const off = parseFloat(el.style.transform.slice(11)) || 0;
    drag = null;
    dragOn = false;
    el._swiped = true;
    setTimeout(() => el._swiped = false, 50);
    el.style.transform = '';
    el.classList.remove('dragging');
    if (off && !reducedMotion) el.animate([{ transform: `translateY(${off}px)` }, { transform: 'none' }], { duration: 200, easing: EASE });
    if (e.type === 'pointerup') commitOrder(el.parentElement);
    else if (el.parentElement && (!next || next.parentElement === el.parentElement)) el.parentElement.insertBefore(el, next);
  };
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !reordering) return;
    e.preventDefault();
    begin(e.pointerId, e.clientY, handle);
  });
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);

  let press = null;
  const cancelPress = () => { if (press) { clearTimeout(press.t); press = null; } };
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || reordering || drag || e.target.closest('.check, .more, .ctl, .step-minus, .drag-handle, .dot, .m-warn.stale, .m-count')) return;
    if (liveCards(el.parentElement).length < 2) return;
    cancelPress();
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    press.t = setTimeout(() => {
      const p = press;
      press = null;
      if (!p || el.classList.contains('swiping')) return;
      navigator.vibrate?.(15);
      begin(p.id, p.y, el);
    }, LONG_PRESS);
  });
  el.addEventListener('pointermove', e => {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) cancelPress();
    if (!e.target.closest('.drag-handle')) move(e);
  });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => { cancelPress(); if (!e.target.closest('.drag-handle')) end(e); });
  el.addEventListener('contextmenu', e => { if (drag || press) e.preventDefault(); });
  handle.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const list = el.parentElement, sibs = liveCards(list), i = sibs.indexOf(el);
    const other = sibs[e.key === 'ArrowUp' ? i - 1 : i + 1];
    if (!other) return;
    flip([el, other], () => e.key === 'ArrowUp' ? list.insertBefore(el, other) : list.insertBefore(other, el));
    commitOrder(list);
    handle.focus({ preventScroll: true });
    announcePlace(liveCards(list).indexOf(el), sibs.length);
  });
}

export function addSwipe(el, id) {
  const LIMIT = 90;
  let start = null, dx = 0, dragging = false;
  el.addEventListener('pointerdown', e => {
    if ((start && e.pointerType === 'touch') || e.button !== 0 || reordering || e.target.closest('.ctl, .more, .check, .step-minus, .drag-handle')) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dx = 0; dragging = false;
  });
  el.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    if (el.classList.contains('dragging')) { start = null; return; }
    const mx = e.clientX - start.x, my = e.clientY - start.y;
    if (!dragging) {
      if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.3) {
        if (Math.abs(my) > 12) start = null;
        return;
      }
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add('swiping');
    }
    dx = Math.max(-140, Math.min(140, mx));
    el.style.transform = `translateX(${dx * .85}px)`;
    el.style.setProperty('--sw', Math.min(Math.abs(dx) / LIMIT, 1));
    el.classList.toggle('sw-done', dx > 0);
    el.classList.toggle('sw-undo', dx < 0);
  });
  const end = e => {
    if (!start || start.id !== e.pointerId) return;
    start = null;
    if (!dragging) return;
    el._swiped = true;
    setTimeout(() => el._swiped = false, 50);
    el.classList.remove('swiping', 'sw-done', 'sw-undo');
    el.style.removeProperty('--sw');
    el.animate([{ transform: `translateX(${dx * .85}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
    el.style.transform = '';
    if (e.type !== 'pointerup') return;
    const h = at(findHabit(id), viewDate);
    if (dx >= LIMIT) { if (count(h, viewDate) < h.target) changeCount(h, viewDate, h.target); }
    else if (dx <= -LIMIT && (count(h, viewDate) || isSkipped(h, viewDate))) {
      if (isSkipped(h, viewDate) && isAbstain(h)) changeCount(h, viewDate, 1, true);
      else changeCount(h, viewDate, 0, true);
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

export function changeCount(h, d, n, clearSkip = false, announce = false, { correction = false } = {}) {
  if (key(d) > todayKey()) return;
  h = at(h, d);
  const k = key(d), prev = count(h, d), prevRaw = rawCount(h, d), prevSkip = isSkipped(h, d);
  const prevAt = [...(state.logAt?.[k]?.[h.id] || [])];
  n = Math.max(0, Math.min(countCap(h.target), n));
  if (n === prev && !(clearSkip && prevSkip)) return;
  if (clearSkip && prevSkip) setMap(state.skip, k, h.id, 0);
  setCount(h, d, n, correction ? null : undefined);
  const wasDone = prev >= h.target, isDone = n >= h.target;
  if (isDone && !wasDone && k === key(viewDate)) markFx(cards.get(h.id), h.color);
  navigator.vibrate?.(wasDone && isDone && n > prev ? 6 : n > prev ? 12 : [6, 40, 6]);
  if (announce || wasDone !== isDone || (n === 0 && prev > 1)) {
    const dayNote = isToday(d) ? '' : ` (${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })})`;
    let text = isAbstain(h)
      ? `${h.name}${dayNote}: ${isDone ? 'день снова чистый' : 'записан срыв'}`
      : `${h.name}${dayNote}: ${isDone && !(announce && h.target > 1) ? 'выполнено' : n ? `${n} из ${h.target}` : 'отметка снята'}`;
    if (!isAbstain(h) && isDone && !wasDone && h.target > 1 && getPref(OVER_HINT, '') !== '1') { setPref(OVER_HINT, '1'); text = 'Цель выполнена! Нажмите ещё раз, чтобы записать сверх плана'; }
    if (isPrivate(h) && text.startsWith(h.name)) text = 'Привычка' + text.slice(h.name.length);
    toast(text, () => {
      if (!findHabit(h.id)) return;
      setMap(state.log, k, h.id, prevRaw);
      state.logAt ??= {};
      setMap(state.logAt, k, h.id, prevAt.length ? prevAt : 0);
      if (prevSkip) setMap(state.skip, k, h.id, 1);
      save(); render();
      if (day?.id === h.id && key(day.d) === key(d)) renderDay();
      if (hist) renderHistory();
    });
  }
}

const IC_PLUS_SM = '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>';
export const shortNum = n => n < 1000 ? String(n) : n < 10000 ? `${(Math.round(n / 100) / 10).toString().replace('.', ',')} тыс.` : `${Math.round(n / 1000)} тыс.`;

export function updateCard(el, h) {
  h = at(h, viewDate);
  const day = key(viewDate);
  const c = count(h, viewDate), done = c >= h.target, multi = h.target > 1;
  const skipped = isSkipped(h, viewDate), due = isDue(h, viewDate);
  const stat = isStat(h), s = streak(h);

  el.style.setProperty('--c', h.color);
  el.classList.toggle('stat', stat);
  el.classList.toggle('abstain', isAbstain(h));
  el.classList.toggle('complete', done);
  el.classList.toggle('skipped', skipped);
  el.classList.toggle('offday', !due && !done);
  const future = day > todayKey();
  el.classList.toggle('future', future);
  el.querySelector('.check').disabled = future;
  el.classList.toggle('has-count', c > 0);
  setIcon(el.querySelector('.hicon'), h.icon);
  const sameDay = el._day === day;
  const u = units(h), ringSvg = el.querySelector('.ring'), segmented = multi && u > 1 && u <= SEG_MAX;
  if (segmented) {
    if (el._segN !== u) { buildSegments(ringSvg, u); el._segN = u; }
    paintSegments(ringSvg, done ? u : c / stepOf(h), sameDay);
  } else if (el._segN) { ringSvg.querySelectorAll('.seg').forEach(s => s.remove()); el._segN = 0; }
  ringSvg.classList.toggle('segmented', segmented);
  el.querySelector('.prog').style.strokeDashoffset = RING_C * (1 - Math.min(c / h.target, 1));
  const check = el.querySelector('.check'), extra = c - h.target;
  if (isAbstain(h)) {
    check.title = done ? 'Чистый день — нажмите, чтобы отметить срыв' : 'Срыв — нажмите, чтобы снова сделать чистым';
    check.setAttribute('aria-label', `${h.name}: ${done ? 'чистый день' : 'срыв'}. ${check.title}`);
  } else {
    check.title = !multi ? (done ? 'Выполнено — нажмите, чтобы снять отметку' : 'Отметить выполненной')
      : `Нажмите: +${stepOf(h)}, кнопка − убирает лишнее` + (done ? '' : ' · удерживайте: выполнить целиком');
    check.setAttribute('aria-label', `${h.name}: ` + (!multi ? `${done ? 'выполнено' : 'не выполнено'}. ${check.title}`
      : extra > 0 ? `${c} из ${h.target}, перевыполнено на ${extra}. Нажмите, чтобы добавить ещё`
      : extra === 0 ? `${c} из ${h.target}, выполнено. Нажмите, чтобы добавить сверх цели`
      : `${c} из ${h.target}. ${check.title}`));
  }
  check.setAttribute('aria-pressed', done);
  const ob = check.querySelector('.over'), overState = multi && done ? (extra > 0 ? '+' + shortNum(extra) : '+') : '';
  check.classList.toggle('overdone', multi && extra > 0);
  if (ob._s !== overState) {
    const was = ob._s || '';
    ob._s = overState;
    ob.classList.toggle('on', !!overState);
    ob.classList.toggle('pill', overState.length > 3);
    ob.innerHTML = overState === '+' ? IC_PLUS_SM : esc(overState);
    ob.title = overState === '+' ? 'Цель выполнена — можно добавить сверх плана' : overState ? `Сверх цели: ${extra}` : '';
    if (sameDay && overState && !reducedMotion) ob.animate(was
      ? [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }]
      : [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: was ? 220 : 250, easing: was ? 'ease-out' : spring() });
  }
  const minusBtn = el.querySelector('.step-minus');
  minusBtn.hidden = !multi;
  minusBtn.classList.toggle('idle', c === 0);
  minusBtn.disabled = c === 0;

  const num = el.querySelector('.num');
  const numText = multi && c > 0 && c < h.target ? String(c) : '';
  num.classList.toggle('long', numText.length > 3);
  minusBtn.title = h.step ? `Убрать ${c - stepDown(h, c) || h.step}` : 'Убрать одно';
  if (numText) rollNumber(num, numText, c > (el._c ?? c) ? 1 : -1, sameDay);
  else if (!done) rollNumber(num, '', 1, false);
  const grew = sameDay && c > (el._c ?? c);
  if (grew && !reducedMotion) {
    flash(el.querySelector('.flash'));
  }
  el._day = day; el._c = c;

  el.querySelector('.name').textContent = h.name;
  el.querySelector('.drag-handle').setAttribute('aria-label', `Переместить привычку «${h.name}»`);
  const meta = el.querySelector('.meta');
  const weekly = isWeekly(h, viewDate), nd = !due && !c && !weekly ? nextDue(h, viewDate) : null;
  const progress = `${c} / ${h.target}${h.unit ? `<span class="m-unit"> ${esc(h.unit)}</span>` : ''}`;
  const lead = stat ? `<span>${esc(statLead(h))}</span>`
    : skipped ? '<span class="badge skip">Пропущено</span>'
    : weekly ? `<span>${weekDone(h, state, viewDate) >= weekQuota(h, viewDate) ? 'На эту неделю всё сделано' : `${weekDone(h, state, viewDate)} из ${weekQuota(h, viewDate)}<span class="m-unit"> ${isToday(viewDate) ? 'на этой неделе' : 'за неделю'}</span>`}</span>`
    : nd ? `<span>Следующий раз: ${nd.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</span>`
    : multi && !future ? `<span><button type="button" class="m-count" aria-label="Уточнить количество, ${c} из ${h.target}">${progress}</button></span>`
    : multi ? `<span>${progress}</span>`
    : `<span class="m-sched">${esc(schedText(h)[0].toUpperCase() + schedText(h).slice(1))}</span>`;
  const badge = (!stat || isAbstain(h)) && isToday(viewDate) && !skipped && due ? missBadge(h) : null, warn = !!badge;
  if (meta.dataset.lead !== lead) {
    meta.querySelector('.m-lead').innerHTML = lead; meta.dataset.lead = lead;
    if (multi && grew && !reducedMotion) meta.querySelector('.m-lead > span').animate([{ color: h.color }, { color: h.color, offset: .35 }, {}], { duration: 700, easing: 'ease-out' });
  }
  const st = meta.querySelector('.m-streak'), warnEl = meta.querySelector('.m-warn'), label = warnEl.querySelector('.w-long'), leadEl = meta.querySelector('.m-lead');
  if (warn) {
    warnEl.title = badge.title;
    warnEl.classList.toggle('calm', badge.calm);
    warnEl.classList.toggle('stale', !!badge.stale);
  }
  if (badge?.stale) { warnEl.setAttribute('role', 'button'); warnEl.tabIndex = 0; } else { warnEl.removeAttribute('role'); warnEl.removeAttribute('tabindex'); }
  const full = s ? `🔥 ${streakText(h, s)}` : '', short = s && !/недел/.test(full) ? `🔥 ${s}` : full, W = meta._w ?? (meta._w = meta.clientWidth);
  let pick = { unit: true, streak: full, warn: warn ? badge.texts[0] : null };
  if (W) {
    const width = el => el.scrollWidth;
    const leadW = unit => { leadEl.classList.toggle('m-short', !unit); return width(leadEl); };
    const streakW = t => { if (!t) return 0; st.textContent = t; return width(st) + 8; };
    const warnFit = room => warn ? badge.texts.find(t => { label.textContent = t; return label.offsetWidth + 22 <= Math.min(room, 268); }) ?? null : null;
    const tries = [[true, full], [true, short], [false, full], [false, short], [false, '']];
    const sig = `${W}|${s}|${warn ? badge.texts.join('/') : ''}|${lead}`, prev = meta._fit;
    pick = prev?.sig === sig ? prev : null;
    if (!pick) for (const [unit, sTxt] of tries) {
      const room = W - leadW(unit) - streakW(sTxt);
      if (room < 0) continue;
      const w = warnFit(room);
      if (!warn || w) { pick = { unit, streak: sTxt, warn: w }; break; }
    }
    if (!pick) {
      pick = { unit: false, streak: '', warn: null };
      for (const [unit, sTxt] of tries) if (W - leadW(unit) - streakW(sTxt) >= 0) { pick = { unit, streak: sTxt, warn: null }; break; }
    }
    pick.sig = sig; meta._fit = pick;
    leadEl.classList.toggle('m-short', !pick.unit);
  }
  meta.classList.toggle('m-nolead', !pick.unit && !!leadEl.querySelector('.m-sched'));
  if (pick.streak) st.textContent = pick.streak;
  meta.classList.toggle('still', !sameDay);
  st.classList.toggle('on', !!pick.streak);
  if (pick.warn) label.textContent = pick.warn;
  warnEl.classList.toggle('on', !!pick.warn);

  const todayK = todayKey();
  el.querySelectorAll('.dcol').forEach((col, i) => {
    const d = addDays(viewDate, i - 6), k = key(d), v = count(h, d), dot = col.lastElementChild;
    dot.className = 'dot ' + (v >= targetOn(h, d) ? 'full' : v > 0 ? 'part' : isSkipped(h, d) ? 'skip' : isAbstain(h) && isDue(h, d) ? '' : !isDue(h, d) || isStat(h) ? 'off' : '');
    col.classList.toggle('cur', i === 6);
    col.classList.toggle('today', k === todayK);
    dot.textContent = d.getDate();
    dot.disabled = k > todayK || k < h.created;
    dot.title = dayTip(h, d);
    col.firstElementChild.textContent = WEEKDAYS[weekday(d)];
  });

  const mh = el.querySelector('.mh');
  const view = VIEWS[document.body.dataset.view];
  if (!view.cells) return;
  const layoutKey = `${view.id}|${day}`;
  const L = stripLayout(view, layoutKey);
  if (mh.dataset.k !== layoutKey) { mh.dataset.k = layoutKey; mh.className = `mh ${L.cls}`; mh.innerHTML = L.html; mh._cells = [...mh.querySelectorAll('i')]; }
  const { log, skip } = state, id = h.id, end = lifeEnd(h);
  let dueN = 0, fullN = 0, marks = 0;
  mh._cells.forEach((cell, i) => {
    const k = L.keys[i], tgt = targetOn(h, L.days[i]), sk = !!skip[k]?.[id], out = k > todayK || k < h.created;
    const v = out || sk ? 0 : count(h, L.days[i]);
    const raw = log[k]?.[id] || 0;
    const cls = (out ? 'x' : v >= tgt ? 'l3' : v * 2 >= tgt ? 'l2' : v > 0 ? 'l1' : sk ? 'sk' : '')
      + (k === day ? ' cur' : '');
    if (cell.className !== cls) cell.className = cls;
    if (!out && (isAbstain(h) ? raw > 0 : v > 0)) marks++;
    if (!out && k <= end && !sk && isDue(h, L.days[i]) && !(k === todayK && v < tgt)) { dueN++; if (v >= tgt) fullN++; }
  });
  mh.querySelector('.sh-r').textContent = isStat(h)
    ? (isAbstain(h)
      ? (marks ? `${marks} ${plural(marks, 'срыв', 'срыва', 'срывов')}` : 'срывов нет')
      : (marks ? `${marks} ${plural(marks, 'раз', 'раза', 'раз')}` : 'отметок нет'))
    : dueN ? `${fullN} из ${ofDays(dueN)} · ${Math.round(fullN / dueN * 100)}%` : 'пока нет данных';
}
