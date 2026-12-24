import { getPref, NS, parseKey, todayKey } from './core.js?v=1.2b';
import { state } from './storage.js?v=1.2b';
import { toast } from './ui.js?v=1.2b';
import { shownTasks, unlocked } from './privacy.js?v=1.2b';
import { INBOX, SECTIONS, smartFilter } from './tasks.js?v=1.2b';

export const TASKS_DAY_STORE = NS + '-tasks-day', TASKS_DOTS_STORE = NS + '-tasks-dots', TASKS_LIMIT_STORE = NS + '-tasks-limit', TASKS_FOLD_STORE = NS + '-tasks-fold', TASKS_POS_STORE = NS + '-tasks-pos', TASKS_LIST_STORE = NS + '-tasks-list';
export const TASK_POSITIONS = [['top', 'Над привычками'], ['bottom', 'Под привычками']];
export const LIST_STEP = 20;
export const TASK_LIMITS = [3, 5, 10];
export const SWIPE_BTN = 72, SWIPE_BTN4 = 64, DONE_CAN_ARCHIVE = false;
export const swipeBtn = n => n >= 4 ? SWIPE_BTN4 : SWIPE_BTN;
export const swipeW = n => n * swipeBtn(n) + 14;
export const IC_CHECK = '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></svg>';
export const IC_LIST = '<svg class="ic" viewBox="0 0 24 24"><path d="M11 6h10M11 12h10M11 18h10M3 6l1.5 1.5 3-3M3 12l1.5 1.5 3-3M3 18l1.5 1.5 3-3"/></svg>';
export const IC_WARN = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3l10 17H2ZM12 9v5m0 3v.1"/></svg>';
export const IC_BACK = '<svg class="ic" viewBox="0 0 24 24"><path d="M14.5 6.5L9 12l5.5 5.5"/></svg>';
export const IC_FWD = '<svg class="ic" viewBox="0 0 24 24"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>';
export const IC_FLAG = '<svg class="ic" viewBox="0 0 24 24"><path d="M5 21V4q3-2 7 0t8 0v10q-4 2-8 0t-7 0"/></svg>';
export const IC_REP = '<svg class="ic" viewBox="0 0 24 24"><path d="M16 2.5L19.5 6 16 9.5M4 11q0-5 5-5h10M8 14.5L4.5 18 8 21.5M20 13q0 5-5 5H5"/></svg>';
export const IC_BELL = '<svg class="ic" viewBox="0 0 24 24"><path d="M6 10a6 6 0 0 1 12 0q0 4 2.5 7h-17Q6 14 6 10ZM10 20q2 2 4 0M12 4V2"/></svg>';
export const IC_MOVE = '<svg class="ic" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="16" rx="3.5"/><path d="M4 10h16M8 3v4M16 3v4"/><path d="M11 13l2.5 2.5L11 18"/></svg>';
export const IC_COPY = '<svg class="ic" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';

export const monthOf = k => { const d = parseKey(k); return new Date(d.getFullYear(), d.getMonth(), 1); };

export const IC_DOWN = '<svg class="ic" viewBox="0 0 24 24"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg>';
export const tv = { sel: null, lateOpen: false, wday: null, wkOff: 0, tab: 'list', day: todayKey(), month: monthOf(todayKey()), dayOpen: null, shown: {}, subOpen: new Set(), smart: null, smartShown: 20 };
export const isSection = id => SECTIONS.some(x => x[0] === id);
export const tasksOf = (s = state) => s.tasks || (s.tasks = []);
export const findTask = id => tasksOf().find(t => t.id === id);
/** The same task in the current data: a sync replaces all objects while menus and questions are open. */
export const fresh = t => { const cur = t && findTask(t.id); if (!cur) toast('Задача уже удалена'); return cur; };
export const visTasks = () => shownTasks(tasksOf());
export const dayOn = () => getPref(TASKS_DAY_STORE, '1') !== '0';
export const dotsOn = () => getPref(TASKS_DOTS_STORE, '1') !== '0';
export const dayFolded = () => getPref(TASKS_FOLD_STORE, '0') === '1';
export const dayLimit = () => { const n = +getPref(TASKS_LIMIT_STORE, '3'); return TASK_LIMITS.includes(n) ? n : 3; };
export const dayPos = () => getPref(TASKS_POS_STORE, 'top') === 'bottom' ? 'bottom' : 'top';
export const IC_SEC = {
  someday: '<svg class="ic" viewBox="0 0 24 24"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>',
  done: '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  arch: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 4h18v5H3ZM5 9v9q0 2 2 2h10q2 0 2-2V9M10 13h4"/></svg>',
};

export const IC_X = '<svg class="ic" viewBox="0 0 24 24"><path d="M6.5 6.5l11 11m0-11-11 11"/></svg>';

export const listsOf = (s = state) => s.taskLists || (s.taskLists = []);
export const filtersOf = (s = state) => s.taskFilters || (s.taskFilters = []);
export const findList = id => listsOf().find(l => l.id === id);
export const findFilter = id => filtersOf().find(l => l.id === id);
export function curList() {
  const v = getPref(TASKS_LIST_STORE, 'all');
  return v === 'all' || v === 'inbox' || findList(v) ? v : 'all';
}
export const inList = (t, v = curList()) => v === 'all' || (v === 'inbox' ? !t.list : t.list === v);
export const screenTasks = () => { const v = curList(); return visTasks().filter(t => inList(t, v)); };
export const IC_PLUS_S = '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>';

export const inboxName = () => state.inboxName || INBOX;
export const inboxTo = () => state.inboxName ? `в «${state.inboxName}»` : `во «${INBOX}»`;
export const smartList = id => smartFilter(id, screenTasks(), todayKey(), { unlocked, filters: filtersOf() });
