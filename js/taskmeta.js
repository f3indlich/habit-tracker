/** Helpers for saved filter views. */

export const FF_RULES = [
  ['overdue', 'Просрочено'], ['today', 'Сегодня'], ['nodate', 'Без даты'], ['hasDue', 'Со сроком'],
  ['rep', 'Повторяющиеся'], ['priv', 'Личные'],
];

export const FILTER_RULES_MAX = 12;

/** Toggle a filter rule (AND list, capped). */
export function toggleFilterRule(rules, id) {
  const out = Array.isArray(rules) ? [...rules] : [];
  const i = out.indexOf(id);
  if (i >= 0) {
    out.splice(i, 1);
    return out;
  }
  if (out.length >= FILTER_RULES_MAX) return out;
  out.push(id);
  return out;
}
