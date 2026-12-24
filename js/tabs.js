import { $, key, reducedMotion, todayKey } from './core.js?v=1.1t';
import { viewDate } from './render.js?v=1.1t';
import { closeMenu, closeOverlay, shownOverlays, syncTabs } from './ui.js?v=1.1t';
import { openForm } from './form.js?v=1.1t';
import { openGoalForm } from './goalsui.js?v=1.1t';
import { openTaskForm } from './taskform.js?v=1.1t';
import { tv } from './taskstate.js?v=1.1t';

export function goToday() {
  const pages = shownOverlays().filter(o => o.classList.contains('tab-page'));
  if (pages.length) return pages.forEach(closeOverlay);
  if (!$('todayBtn').hidden) $('todayBtn').click();
  scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
}
export function addForTab(tab = document.body.dataset.tab) {
  if (tab === 'goals') return openGoalForm();
  if (tab === 'settings') goToday();
  if (tab !== 'tasks') return openForm();
  const pick = tv.smart ? null : tv.tab === 'month' ? tv.day : tv.tab === 'list' ? tv.wday : null;
  openTaskForm(null, ahead(pick));
}
const ahead = k => { const today = todayKey(); return k && k > today ? k : today; };
$('todayTab').onclick = () => goToday();
$('fab').onclick = () => {
  if (dialOpen()) return closeAddMenu();
  const tab = document.body.dataset.tab;
  if (tab === 'tasks' || tab === 'goals') return addForTab(tab);
  openAddMenu();
};
const IC_ADD = {
  habit: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M7.5 12l3 3 6-6"/></svg>',
  task: '<svg class="ic" viewBox="0 0 24 24"><path d="M11 6h10M11 12h10M11 18h10M3 6l1.5 1.5 3-3M3 12l1.5 1.5 3-3M3 18l1.5 1.5 3-3"/></svg>',
  goal: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 21V4q3-2 7 0t8 0v10q-4 2-8 0t-7 0"/></svg>',
};
const ADD_ITEMS = [
  ['goal', 'Цель', () => openGoalForm()],
  ['task', 'Задача', () => openTaskForm(null, ahead(document.body.dataset.tab === 'today' ? key(viewDate) : null))],
  ['habit', 'Привычка', () => { if (document.body.dataset.tab === 'settings') goToday(); openForm(); }],
];
const dial = document.createElement('div');
dial.className = 'add-dial';
dial.id = 'addDial';
dial.hidden = true;
dial.innerHTML = `<div class="add-scrim"></div><div class="add-items" role="menu" aria-label="Что добавить">${ADD_ITEMS.map(([k, l], i) =>
  `<button type="button" class="add-item" role="menuitem" data-add="${k}" style="--i:${ADD_ITEMS.length - 1 - i}"><span class="lbl">${l}</span><span class="add-ic">${IC_ADD[k]}</span></button>`).join('')}</div>`;
document.body.append(dial);
export const dialOpen = () => !dial.hidden && dial.classList.contains('on');
export function openAddMenu() {
  closeMenu();
  const items = dial.querySelector('.add-items');
  dial.inert = false;
  dial.hidden = false;
  items.style.right = '0px';
  items.style.bottom = '0px';
  const r = $('fab').getBoundingClientRect(), box = items.getBoundingClientRect();
  items.style.right = Math.max(8, box.right - r.right) + 'px';
  items.style.bottom = Math.max(8, box.bottom - r.top + 12) + 'px';
  void dial.offsetWidth;
  dial.classList.add('on');
  document.body.classList.add('dial-on');
  $('fab').setAttribute('aria-expanded', 'true');
  dial.querySelector('.add-item:last-child')?.focus({ preventScroll: true });
}
export function closeAddMenu() {
  if (!dialOpen()) return;
  if (dial.contains(document.activeElement)) $('fab').focus({ preventScroll: true });
  dial.inert = true;
  dial.classList.remove('on');
  document.body.classList.remove('dial-on');
  $('fab').setAttribute('aria-expanded', 'false');
  const done = () => { if (!dial.classList.contains('on')) dial.hidden = true; };
  if (reducedMotion) return done();
  const exits = dial.getAnimations({ subtree: true }).filter(a => a.transitionProperty);
  if (exits.length) Promise.allSettled(exits.map(a => a.finished)).then(done);
  else done();
}
dial.addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  closeAddMenu();
  if (b) ADD_ITEMS.find(x => x[0] === b.dataset.add)[2]();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && dialOpen()) { e.stopPropagation(); closeAddMenu(); } }, true);
addEventListener('resize', () => { if (dialOpen()) closeAddMenu(); });
$('fab').addEventListener('contextmenu', e => e.preventDefault());
syncTabs();
