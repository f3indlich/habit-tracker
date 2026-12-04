/** Helpers for task priority, tags and saved filter views. */
import { TASK_LIM } from './tasks.js?v=1.1h';

export const FF_RULES = [
  ['overdue', 'Просрочено'], ['today', 'Сегодня'], ['nodate', 'Без даты'], ['hasDue', 'Со сроком'],
  ['imp', 'P1–P2'], ['p1', 'P1'], ['p2', 'P2'], ['p3', 'P3'], ['rep', 'Повторяющиеся'], ['priv', 'Личные'],
];

const PRI_GROUP = new Set(['imp', 'p1', 'p2', 'p3']);

export const FILTER_RULES_MAX = 12;

/** Toggle a filter rule with mutual exclusion for priority chips. */
export function toggleFilterRule(rules, id) {
  const out = Array.isArray(rules) ? [...rules] : [];
  const i = out.indexOf(id);
  if (i >= 0) {
    out.splice(i, 1);
    return out;
  }
  if (PRI_GROUP.has(id)) {
    for (let j = out.length - 1; j >= 0; j--) if (PRI_GROUP.has(out[j])) out.splice(j, 1);
  }
  if (out.length >= FILTER_RULES_MAX) return out;
  out.push(id);
  return out;
}

export function tagNamesOf(t, tags = []) {
  const ids = t?.tags || [];
  if (!ids.length) return [];
  const map = tags instanceof Map ? tags : new Map((tags || []).map(x => [x.id, x]));
  return ids.map(id => map.get(id)).filter(Boolean);
}

export function priMark(t, priorityOf, priorityLabel) {
  const p = priorityOf(t);
  if (p >= 4) return { p: 4, html: '', label: '' };
  const label = String(priorityLabel(p) || '');
  return { p, label, html: `<span class="t-imp t-p${p}" role="img" aria-label="${label}">${label}</span>` };
}

export const tagLimitHint = () => `До ${TASK_LIM.tags} меток, до ${TASK_LIM.tagsPer} на задачу.`;
