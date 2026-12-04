# 12. Пакет функций: дизайн (сеньор-обзор)

<!-- Gate facts: supersedes informal chat plan for 7 features; linked from tech-docs/README (add row); user: «Полностью и подробно со всех сторон… приступай к полному рабочему процессу» -->

Версия документа: актуальный пакет (релиз 1.1i и ранее). Стек без изменений: vanilla ESM, localStorage + optional Supabase JSON, SW, GitHub Pages.

## Вердикт

Семь запросов реальны, но разной природы: **prefs sync** и **day-1** — исправление дыр текущей модели; **coach / energy** — тонкий UX поверх уже существующих данных; **export / glance** — новые поверхности без бэкенда; **push accuracy** — серверный компромисс cron↔окно, не «магия минутной точности» на iOS. Делать всё бандлером/LLM/нативными виджетами — нет. Делать MVP в одном проходе по слоям state→UI→tests — да, если жёстко резать scope.

## Не-цели (явно)

- IndexedDB, React/Vite, i18n, шифрование PIN, OS home-screen widgets, возврат shared lists, LLM-коуч.
- Синхронизация PIN, tip-seen, sync-base, push endpoint.
- Обещание push «ровно в :00» на iOS PWA.

---

## 1. Синхронизация настроек

### Проблема
Тема, motion, cards, view, group, accent/data colors, icon style, heat mode, блок задач на главной и т.п. живут в `localStorage` через `getPref`/`setPref` (`core.js`). В облако уходит только `state` (`habits`, `log`, `smart`, …). Второе устройство получает данные, но «чужой» вид.

### Решение
Ввести в `state` поле **`prefs`**: объект разрешённых ключей → строковых значений (как сейчас в LS).  
При `setPref` для ключей из whitelist: писать и в LS (быстрый путь / офлайн до hydrate), и в `state.prefs`, `save()` → `cloudQueue()`.  
При `normalize`: `normPrefs`.  
При `mergeStates`: per-key 3-way как у day-maps (local≠base ? local : remote). LWW одним timestamp отклоняем — затирает чужие ключи пачкой.

### Whitelist (синхронизировать)
`theme`, `motion`, `cards`, `view`, `group`, `icons`, `accent`, `data`, `heat-mode`, `tasks-day`, `tasks-dots`, `tasks-limit`, `tasks-pos`, `goal-strip`, `notify`.

### Не синхронизировать
`tips`, `tips-on`, `used`, `onboarded`, `legend-off`, `over-hint`, `sec-fold`, `tasks-fold`, `tasks-list`, `goal-strip-hide`, `hist-period`, `name-asked`, lock/PIN, sync-base/owner.

### Миграция
При load: если `state.prefs` пуст — один раз прочитать whitelist из LS в `prefs`. После apply remote — `applyPrefs(state.prefs)` выставляет LS + DOM theme/cards.

### Риски
- Sync при клике темы → debounce 700 ms в `cloudQueue` уже есть.
- Размер: prefs ~1 КБ.
- Старые клиенты игнорируют `prefs` до обновления.

### Тесты
`sync.test.js`: merge prefs per-key; apply remote theme; tips не в prefs.

---

## 2. Живой «день 1 месяца»

### Проблема
`planStats` не считает сегодня без отметки. 1-е число → месяц «пустой».  
`startAnchor` умеет прошлый период, если первый день диапазона = today, но при **переключении таба** на «Месяц» не вызывается; в тестах глушится `TEST_MODE`.

### Решение
- Хелпер `preferPastPeriod(range, first, today)` + вызов при смене таба month/year в summary и history.
- Показать существующий `paintBack` («Итоги прошлого месяца»).
- Не менять семантику `planStats`.

### Риски
Прыжок в прошлый месяц 1-го числа — ок, есть «Этот месяц».

### Тесты
Юнит на хелпер; UI-тесты опираются на past-anchor.

---

## 3. Точность push

### Факт
Cron ≈5 мин; раньше `WINDOW_MIN = 30` было слишком широким.

### Решение
Сделано: `WINDOW_MIN = 7` (чуть больше cron 5 мин) на сервере и `REMIND_WINDOW = 7` в клиенте. В `06-push.md` — cron */2 при желании минутной точности. Не обещать :00 на iOS.

### Тесты
Константа + doc.

---

## 4. Glanceable «Сегодня»

OS-виджет невозможен. Режим `?glance=1`: компактный сегодня (прогресс, до 5 привычек, до 3 задач), shortcut в manifest.

---

## 5. Экспорт отчётов

Кнопка в сводке → PNG canvas (период, %, kinds, до 7 привычек) → share/download. Без библиотек. PDF — later.

---

## 6. Коуч без болтовни

**Снято с главной** (карточка «чаще всего…» убрана по запросу). Логика observations/heatmap остаётся в сводке и истории.

---

## 7. Карта энергии

CTA под heatmap «Напоминать в это окно» → `remind.times = [peak]`. Если есть `spread` — не трогать, подсказать. Undo через toast.

---

## Порядок внедрения

1. Prefs sync → 2. Day-1 → 3. Coach → 4. Energy → 5. Export → 6. Glance → 7. Push WINDOW + docs.

## Готовность

Два устройства: тема синхронится. 1-е: прошлый месяц + «Этот месяц». WINDOW=7. Glance URL. PNG из сводки. Коуч на главной снят. Heatmap → remind.
