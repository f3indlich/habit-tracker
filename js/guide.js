import { $, addDays, getPref, HERO_C, key, NS, setPref, TEST_MODE, todayKey } from './core.js?v=1.1t';
import { normalize, save, sealedPending, setState, state, vaultLocked } from './storage.js?v=1.1t';
import { isSealed, vaultEnabled } from './vault.js?v=1.1t';
import { closeOverlay, openOverlay, toast, trackTouch } from './ui.js?v=1.1t';
import { buildCard, updateCard } from './cards.js?v=1.1t';
import { render } from './render.js?v=1.1t';
import { openForm } from './form.js?v=1.1t';
import { NAME_ASKED } from './settings.js?v=1.1t';
import { cloud } from './sync.js?v=1.1t';
import { queueTips, resetTips } from './tips.js?v=1.1t';
import { visibleHabits } from './privacy.js?v=1.1t';

export const ONBOARD_STORE = NS + '-onboarded';
export const OB_SLIDES = 3;
export let obStep = 0;

const IC_PLUS = '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>';
const DEMO = [
  { id: 'demo-z', name: 'Зарядка', icon: 'dumbbell', color: '#22c55e', time: 'morning' },
  { id: 'demo-c', name: 'Чтение', icon: 'books', color: '#f97316', time: 'evening' },
  { id: 'demo-v', name: 'Вода', icon: 'water', color: '#3b82f6', target: 8, unit: 'стаканов' },
];

export function demoCards(today) {
  const ago = n => key(addDays(new Date(), -n));
  const log = {};
  for (let i = 1; i < 14; i++) log[ago(i)] = { ...(i % 3 && { 'demo-z': 1 }), ...(i % 2 && { 'demo-c': 1 }), ...(i % 4 && { 'demo-v': 8 }) };
  log[todayKey()] = today;
  const real = state, demo = normalize({ habits: DEMO.map(h => ({ ...h, created: ago(30) })), log }), out = {};
  setState(demo);
  try {
    for (const h of demo.habits) {
      const el = buildCard(h.id);
      el.classList.remove('enter');
      el.style.animationDelay = '';
      el.querySelectorAll('[tabindex]').forEach(n => n.removeAttribute('tabindex'));
      updateCard(el, h);
      out[h.id.slice(5)] = el;
    }
  } finally { setState(real); }
  return out;
}

function heroArt() {
  const div = document.createElement('div');
  div.className = 'card hero';
  div.innerHTML = `<div class="hero-text"><div class="hero-n"><b>2</b>из 3 выполнено</div><div class="hero-msg">Осталось 1 — Вы справитесь</div>
    <div class="chips"><span class="chip">⭐ Идеально 3 дня подряд</span></div></div>
    <div class="hero-ring"><svg viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="36"/><circle class="prog" cx="42" cy="42" r="36" style="stroke-dasharray:${HERO_C};stroke-dashoffset:${HERO_C / 3}"/></svg><span>67%</span></div>`;
  return div;
}
const caption = t => Object.assign(document.createElement('p'), { className: 'set-hint', textContent: t });

function buildArt() {
  const a = demoCards({ 'demo-z': 1, 'demo-v': 8 });
  $('obArt0').replaceChildren(heroArt(), a.z, a.v);
  const b = demoCards({ 'demo-z': 1, 'demo-v': 3 });
  b.c.classList.add('swiping', 'sw-done');
  b.c.style.setProperty('--sw', '.55');
  b.c.style.transform = 'translateX(34px)';
  const wrap = Object.assign(document.createElement('div'), { className: 'ob-swiped' });
  wrap.append(b.c);
  $('obArt1').replaceChildren(
    b.z, caption('Нажмите на кружок — выполнено. Ещё раз — отменить.'),
    b.v, caption('Нажатие — плюс один, удержание — сразу вся цель. Кнопка − убирает лишнее.'),
    wrap, caption('Или смахните карточку вправо. Влево — сбросить отметку.'));
}

export function goSlide(i) {
  obStep = Math.max(0, Math.min(OB_SLIDES - 1, i));
  const last = obStep === OB_SLIDES - 1;
  $('obTrack').style.transform = `translateX(${-100 * obStep}%)`;
  [...$('obDots').children].forEach((d, j) => d.classList.toggle('on', j === obStep));
  [...$('obTrack').children].forEach((s, j) => { s.inert = j !== obStep; });
  $('obBack').style.visibility = obStep ? '' : 'hidden';
  $('obSkip').style.visibility = last ? 'hidden' : '';
  $('obNext').innerHTML = last ? IC_PLUS + (visibleHabits(state).some(h => !h.archived) ? 'Новая привычка' : 'Создать первую привычку') : 'Далее';
  $('obTpl').hidden = !last;
}

export function openOnboarding() {
  buildArt();
  $('obName').value = state.profile?.name || '';
  goSlide(0);
  openOverlay($('obOv'));
}

function obDone(quiet) {
  const name = $('obName').value.trim().slice(0, 40);
  setPref(ONBOARD_STORE, '1');
  setPref(NAME_ASKED, '1');
  if (name && name !== (state.profile?.name || '')) {
    state.profile = { name };
    save(); render();
    if (!quiet) toast(`Приятно познакомиться, ${name}!`);
  }
}
$('obOv')._guard = () => { obDone(); queueTips(800); return true; };

export function finishOnboarding(next) {
  obDone(!!next);
  closeOverlay($('obOv'));
  if (!next) return queueTips(800);
  setTimeout(() => openForm(), 350);
}

$('obNext').onclick = () => obStep < OB_SLIDES - 1 ? goSlide(obStep + 1) : finishOnboarding('form');
$('obTpl').onclick = () => finishOnboarding('tpl');
$('obBack').onclick = () => goSlide(obStep - 1);
trackTouch($('obView'), {
  start: g => g.x0 > 24,
  move: g => {
    if (g.lock) return;
    if (Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2) g.lock = 'x';
    else if (Math.abs(g.dy) > 12) return false;
  },
  end: (g, dt, cancel) => { if (!cancel && Math.abs(g.dx) >= 50) goSlide(obStep + (g.dx < 0 ? 1 : -1)); },
});

export function maybeOnboard() {
  if (getPref(ONBOARD_STORE, '')) return false;
  if (state.habits.length || cloud.session || vaultLocked || vaultEnabled() || isSealed(sealedPending)) {
    setPref(ONBOARD_STORE, '1');
    return false;
  }
  if (TEST_MODE || /access_token|refresh_token|error/.test(location.hash) || new URLSearchParams(location.search).has('action')) return false;
  openOnboarding();
  return true;
}

const P = {
  flag: '<path d="M5 21V4q3-2 7 0t8 0v10q-4 2-8 0t-7 0"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12l3 3 6-6"/>',
  steps: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 9 9"/>',
  cal: '<rect x="3.5" y="5" width="17" height="16" rx="3.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  note: '<path d="M5 3h10l4 4v14H5ZM14 3v5h5M9 12h6m-6 4h4"/>',
  chart: '<path d="M3 20h18M6 16v-6m6 6V4m6 12v-4"/>',
  bell: '<path d="M6 10a6 6 0 0 1 12 0q0 4 2.5 7h-17Q6 14 6 10ZM10 20q2 2 4 0M12 4V2"/>',
  cloud: '<path d="M7 19a5 5 0 0 1-1-10 6.5 6.5 0 0 1 12.6.5A4.8 4.8 0 0 1 17 19Z"/>',
  lock: '<path d="M7 10V8a5 5 0 0 1 10 0v2M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 14v3"/>',
  hand: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10.5V4a1.5 1.5 0 0 1 3 0v7M15 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.5 15.5a1.6 1.6 0 0 1 2.4-2.1L9 16V11"/>',
  reset: '<path d="M4 11a8 8 0 1 1 1 5M4 5v6h6"/>',
  play: '<path d="M7 4v16l13-8z"/>',
};
const g = d => `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">${d}</svg>`;
const GESTURES = [
  [g('<circle cx="20" cy="20" r="11" stroke="var(--good)" stroke-width="3"/><path d="M15 20.5l3.5 3.5 7-7.5" stroke="var(--good)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'), 'Нажатие на кружок', 'отметить или снять отметку; если цель несколько раз — плюс один'],
  [g('<circle cx="20" cy="20" r="11" stroke="var(--border)" stroke-width="3"/><path d="M20 9a11 11 0 1 1-10.4 7.4" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="20" r="3" fill="var(--accent)"/>'), 'Удержание кружка', 'засчитать всю цель сразу'],
  [g('<rect x="13" y="13" width="22" height="14" rx="4" fill="var(--faint)"/><path d="M3 20h7M7 17l3 3-3 3" stroke="var(--good)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'), 'Смахнуть карточку', 'вправо — выполнено, влево — сбросить'],
  [g('<rect x="7" y="8" width="23" height="9" rx="3" fill="var(--faint)"/><rect x="7" y="23" width="23" height="9" rx="3" fill="var(--accent)"/><path d="M35 14v12M32 17l3-3 3 3M32 23l3 3 3-3" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'), 'Удержать карточку и тянуть', 'поменять порядок привычек'],
  [g('<path d="M9 29V19M16 29V10M23 29v-7M30 29V14" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/><path d="M6 35h28M12 35l-3-2.5M12 35l-3 2.5" stroke="var(--muted)" stroke-width="2" stroke-linecap="round"/>'), 'Смахнуть график', 'листать недели, месяцы и годы'],
  [g('<rect x="8" y="16" width="24" height="20" rx="5" fill="var(--faint)"/><path d="M20 4v8M17 9l3 3 3-3" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'), 'Потянуть окно вниз', 'закрыть карточку, сводку или форму'],
  [g('<rect x="11" y="6" width="22" height="28" rx="4" fill="var(--faint)"/><path d="M5 8v24" stroke="var(--muted)" stroke-width="2" stroke-linecap="round"/><path d="M8 20h10M15 17l3 3-3 3" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'), 'Смахнуть от левого края', 'назад из настроек и других страниц'],
];
const gestHTML = GESTURES.map(([svg, b, t]) => `<div class="gest"><span>${svg}</span><p><b>${b}</b> — ${t}.</p></div>`).join('')
  + '<div class="gest"><span><kbd>T</kbd></span><p><b>Клавиша T</b> на компьютере — вернуться к сегодняшнему дню.</p></div>'
  + '<div class="gest"><span><kbd>Esc</kbd></span><p><b>Клавиша Esc</b> — закрыть окно или меню.</p></div>'
  + '<div class="gest"><span><kbd>Alt</kbd></span><p><b>Alt и стрелки ↑ ↓</b> — передвинуть выбранную задачу без времени на экране «Задачи».</p></div>';

export const HELP = [
  { group: 'Основы', items: [
    { id: 'marks', icon: P.check, title: 'Отметки', sub: 'Нажатие, отмена, прошлые дни', body: [
      'Нажмите на кружок справа от привычки, когда выполните её. Ещё одно нажатие снимет отметку.',
      'Чтобы отметить или снять отметку за прошлый день, выберите его в полоске недели над списком — стрелки ‹ › листают недели. Кнопка «Сегодня» справа вверху вернёт к текущему дню.',
      'Под названием привычки — кружки последних семи дней. Нажатие на день открывает его карточку: там можно отметить, пропустить или оставить заметку.',
      'Цвет кружка: полная заливка — выполнено, бледная — частично, штриховка — пропуск, только контур — день не в плане.',
      'Можно и жестом: смахните карточку вправо — выполнено, влево — сбросить.'] },
    { id: 'steps', icon: P.steps, title: 'Несколько раз в день', sub: 'Стаканы, страницы, километры', body: [
      'Если цель — несколько раз в день, каждое нажатие на кружок добавляет один раз или одну порцию. Кольцо вокруг кружка показывает, сколько уже сделано.',
      'Нажмите на счётчик под названием привычки или выберите «Уточнить количество» в меню ⋮. Кнопки −1 и +1 меняют результат по одному. Через «Ввести итог» можно сразу записать, например, 68 из 100 при порции 5. Это итог за день, порция останется прежней.',
      '<b>Удерживайте кружок</b>, чтобы сразу засчитать всю цель. Кнопка − убирает порцию. Если для достижения цели нужна была только часть порции, на самой цели снимается эта часть.',
      'После выполнения цели можно продолжать: всё сверх плана тоже сохранится.'] },
    { id: 'sched', icon: P.cal, title: 'Расписание и пропуски', sub: 'Когда нужна привычка и как пропустить день', body: [
      'В форме привычки выберите, когда она нужна: каждый день, в определённые дни недели, несколько раз в неделю, раз в несколько недель или раз в месяц. В остальные дни привычка не нужна и не прерывает серию.',
      'Если день выпал по уважительной причине, выберите «Пропустить» в меню ⋮ у привычки — серия сохранится.'] },
    { id: 'notes', icon: P.note, title: 'Заметки к дням', sub: 'Пара слов о том, как прошло', body: [
      'Откройте привычку и нажмите на нужный день в её истории. В окне дня видно, сколько сделано, и можно написать заметку.',
      'Заметку к сегодняшнему дню можно добавить и из меню ⋮ у привычки. Дни с заметкой помечены точкой.'] },
    { id: 'goals', icon: P.flag, title: 'Цели со сроком', sub: 'Дата, шаги, объём и темп', body: [
      'Кнопка «Цели» на нижней панели открывает цели, а «+» добавляет новую. У цели есть срок и, по желанию, шаги или объём — например, 800 вопросов.',
      'Привяжите одну привычку — прогресс объёма считается по её отметкам: и «один раз в день», и несколько раз, и порции. В цель идёт всё отмеченное за день, даже если дневная норма не закрыта.',
      'Приложение покажет, сколько дней осталось, какой нужен темп и успеваете ли Вы. Цели не влияют на кольцо дня, серии и проценты привычек.',
      'Шаг отмечается нажатием. Удерживайте шаг или нажмите ⋮, чтобы изменить его, поменять порядок или удалить. Срок можно перенести в меню ⋮ цели.'] },
    { id: 'tasks', icon: P.note, title: 'Задачи', sub: 'Разовые дела с датами', body: [
      'Кнопка «Задачи» на нижней панели открывает задачи. Нажмите «+», напишите дело, выберите дату, и оно появится на экране этого дня. На вкладке «Месяц» видно, на какие дни что запланировано.',
      'Новую задачу добавляют кнопкой «+» или FAB: в названии понимаются дата и время, список через #, «когда-нибудь», повторы и срок. В карточке задачи — подзадачи, список, дата, срок и напоминания. Меню «⋯» → «Виды…» — встроенные и свои фильтры; удержание своего вида — изменить. Лупа ищет по названиям, заметкам и подзадачам. Задачи без времени можно переставить: нажмите и подержите строку, затем ведите вверх или вниз.',
      'К задаче можно добавить до 5 напоминаний. Выберите быстрый вариант — в срок, за 15 минут, за час, за день — или прокрутите барабаны и укажите день и время, когда напомнить. Напоминание к определённому времени работает и без времени у задачи. Уведомления должны быть включены в настройках.',
      'Задачи не влияют на кольцо дня, серии и проценты привычек. Просроченные сами не переносятся: они показываются на сегодняшнем дне, пока Вы их не выполните, не перенесёте или не уберёте в архив.',
      'Нажмите на заголовок «Задачи» на главном экране, чтобы свернуть список. Смахните задачу влево, чтобы скопировать её, перенести, убрать в архив или удалить. Копия есть и в карточке задачи, и в режиме выбора. В листе «Перенести» есть сегодня, завтра, выходные, следующая неделя, календарь и «Когда-нибудь» — для дел без срока, которые не должны мешать в списке. Они не считаются в задачах на сегодня. Кнопка с галочкой в шапке включает выбор: отметьте несколько задач и скопируйте, перенесите, переложите в список, выполните, уберите в архив или удалите их разом. Списки переключаются вкладками под заголовком. «Когда-нибудь», «Выполненные» и «Архив» открываются из меню «⋯» в шапке: раздел встаёт первой вкладкой, крестик на ней возвращает обычную ленту. Там же выбор нескольких задач и месяц целиком; месяц открывается и касанием названия над неделей. Из архива задачу можно вернуть. В ленте дней можно открыть и будущие дни: там видны задачи, а привычки отмечать нельзя.'] },
  ] },
  { group: 'Статистика и настройка', items: [
    { id: 'stats', icon: P.chart, title: 'Серии и сводка', sub: 'Как считаются проценты и серии', body: [
      '<b>Серия</b> — сколько дней подряд привычка выполнена полностью. Сегодняшний день не прерывает серию, пока он не закончился.',
      'Нажмите на кольцо прогресса вверху главного экрана, чтобы открыть сводку за неделю, месяц или год. Ссылка «Как считается» внизу сводки объясняет каждое число.'] },
    { id: 'remind', icon: P.bell, title: 'Напоминания', sub: 'Время, повтор, вечернее напоминание', body: [
      'Напоминания настраиваются в форме привычки: в своё время, с повтором, если привычка ещё не отмечена, или равномерно в течение дня, если цель — несколько раз.',
      'Чтобы уведомления приходили, включите их в настройках, в разделе «Напоминания». На iPhone приложение нужно сначала установить на экран «Домой».', 'Там же можно включить вечернее напоминание: одно уведомление, если на сегодня что-то осталось.'] },
    { id: 'sync', icon: P.cloud, title: 'Синхронизация и данные', sub: 'Вход по почте, копия в файл', body: [
      'Привычки хранятся на этом устройстве и работают без интернета. Войдите по почте в настройках, без пароля, — и они появятся на всех Ваших устройствах.',
      'Копию всех данных можно сохранить в файл: «Сохранить копию» в настройках.',
    ] },
    { id: 'private', icon: P.lock, title: 'Личные записи', sub: 'PIN и скрытые привычки и задачи', body: [
      'Привычку или задачу можно отметить как личную — тогда она скрыта, пока не введён PIN.',
      'PIN задаётся в настройках → «Данные и копии» → «Личные записи», или удержанием шестерёнки на главном экране. Через две минуты бездействия личное снова скрывается. Там же можно включить закрытие личного, когда Вы уходите из приложения.',
      'Пока личное открыто, на экране «Задачи» сверху появляется секция «Личные». В карточке задачи включите переключатель «Личная» — она будет только там. Есть и вид «Личные» в меню «Виды…».',
      'Полное шифрование всех данных убрано: оно мешало напоминаниям. Если оно ещё включено на устройстве, откройте данные PIN-ом или паролем один раз — шифрование отключится само.',
    ] },
  ] },
  { group: 'Управление', items: [
    { id: 'gestures', icon: P.hand, title: 'Жесты и клавиши', sub: 'Смахивание, удержание, клавиши', html: gestHTML },
    { id: 'reset', icon: P.reset, title: 'Показать подсказки заново', act: true },
    { id: 'replay', icon: P.play, title: 'Пройти приветствие ещё раз', act: true },
  ] },
];

/** User-facing changelog, newest first. Keep copy plain — no file/tech jargon. */
export const CHANGELOG = [
  { ver: '1.2a', title: 'Сохранность данных и надёжные напоминания', items: [
    'Данные защищены лучше. Если копия на устройстве повреждена, приложение сохранит её и восстановит записи из облака. Перед заменой данных при входе в другой аккаунт приложение спросит Вас.',
    'После загрузки данных из файла можно вернуть прежние. Смену типа привычки на «воздержание» можно отменить вместе с историей.',
    'Правки с двух устройств объединяются аккуратнее: порядок одинаков везде, изменённая запись не пропадает из-за удаления на другом устройстве, а открытая форма не затирает чужие правки.',
    'Полная копия данных с личными записями сохраняется только после ввода PIN. Без PIN можно сохранить копию без личного.',
    'Напоминания надёжнее: сбой у одной записи не мешает остальным, повтор вечернего напоминания приходит и после полуночи, а «Готово» в уведомлении отмечает нужный день.',
    'Отметка о выполнении задачи сохраняется, даже если сразу закрыть приложение.',
    'Задачи без времени можно переставлять клавишами Alt и ↑ ↓. Программа чтения с экрана называет цвета словами и сообщает новое место в списке.',
  ] },
  { ver: '1.1t', title: 'Точное количество и удобная прокрутка', items: [
    'Нажмите на счётчик под названием привычки, чтобы добавить или убрать единицу либо ввести итог за день. Обычное нажатие на кружок по-прежнему добавляет порцию.',
    'День, часы и минуты напоминания можно прокручивать в обе стороны с первого касания. Чтобы закрыть окно, потяните вниз за заголовок.',
    'Если телефон прервал свайп, привычка сохраняет прежнюю отметку и место в списке.',
  ] },
  { ver: '1.1s', title: 'Копии задач и понятнее напоминания', items: [
    'Задачу можно скопировать: смахните её влево и нажмите «Копия», либо откройте карточку или режим выбора. Копия сохраняет дату, заметку, срок, повтор и подзадачи.',
    'В меню «⋯» на экране задач появился пункт «Перенести просроченное на сегодня».',
    'На странице уведомлений видно часовой пояс и время последней отправки. Если на устройстве ещё осталось старое шифрование, сверху висит напоминание открыть данные.',
    'В настройках личных записей можно включить закрытие личного, когда Вы уходите из приложения.',
    'Если копию данных давно не сохраняли, приложение предложит сделать это. Сообщение об объединении появляется только когда правки пришли с двух устройств.',
  ] },
  { ver: '1.1r', title: 'Надёжнее снятие старого шифрования', items: [
    'После отключения старого шифрования облако больше не «запирает» устройство снова: открытый список уходит в синхронизацию, напоминания могут вернуться.',
    '«Стереть зашифрованные данные» чистит только это устройство и не затирает облачную копию пустым списком.',
    'Плитка «Уведомления» открывает страницу с проверкой и настройками, а не выключает напоминания одним касанием.',
    'PIN для личных записей можно задать в настройках → «Данные и копии». Шапка задач при поиске и выборе ведёт себя стабильнее.',
  ] },
  { ver: '1.1q', title: 'Напоминания без шифрования всего списка', items: [
    'Полное шифрование данных убрано: из‑за него сервер не мог присылать напоминания о привычках.',
    'Если шифрование ещё было включено, откройте данные PIN-ом или паролем один раз — они станут обычными, и напоминания снова смогут приходить.',
    'Личные привычки по PIN никуда не делись: их по-прежнему можно скрывать с экрана.',
  ] },
  { ver: '1.1p', title: 'Новые иконки и плавнее переходы', items: [
    'Все 89 значков привычек перерисованы. В настройках можно выбрать двухцветные «Силуэты» или подробные «Иллюстрации».',
    'Обновлены значки в меню, календаре и нижней панели. У значков в каталоге появились русские подписи.',
    'Окна открываются спокойнее, а при быстром повторном открытии остаются доступными для нажатий и клавиатуры.',
  ] },
  { ver: '1.1o', title: 'Точнее прогресс и напоминания', items: [
    'Быстрый экран «Сегодня» учитывает частичное выполнение и пропуски, как на главной. На нём видны просроченные задачи и задачи со сроком на сегодня. Личные задачи скрыты.',
    'В «Когда отмечали» время для напоминания подбирается по реальным отметкам и не меняется при переключении графика. Можно добавить время или заменить расписание.',
    'В режиме «Воздержание» напоминания учитывают дни без срывов как выполненные. Напоминания за вчера, пришедшие после полуночи, помечены отдельно.',
    'В отчёт попадают все привычки из сводки, даже если список свёрнут. Большой отчёт делится на страницы.',
  ] },
  { ver: '1.1n', title: 'Каждое повторение приближает к цели', items: [
    'Если связать цель с привычкой, в зачёт идёт всё сделанное за день. Например, 25 приседаний из 200 сразу добавят 25 к общему результату.',
    'В карточке цели обновили отображение объёма и списка шагов.',
  ] },
  { ver: '1.1m', title: 'Меньше запросов PIN-кода', items: [
    'На своём устройстве можно снова открыть зашифрованные данные без повторного ввода PIN-кода. Чтобы приложение снова запросило код, нажмите «Заблокировать данные».',
    '«История изменений» теперь открывается отдельной строкой в разделе «Помощь» в настройках.',
  ] },
  { ver: '1.1l', title: 'Шифрование и личные записи', items: [
    'В настройках данных можно включить шифрование на устройстве и в облаке. Сохраните код восстановления на случай, если забудете PIN-код.',
    'Личные привычки собраны в разделе «Личные». Их можно скрыть с главного экрана и открывать по PIN-коду.',
  ] },
  { ver: '1.1k', title: 'Проще задачи', items: [
    'С экрана задач убрана лишняя строка быстрого ввода — список стал спокойнее.',
    'Задачи без приоритетов и меток: меньше полей, проще выбрать, что сделать.',
  ] },
  { ver: '1.1h', title: 'Подсказки и удобства', items: [
    'В первые дни приложение мягко подсказывает, куда нажать.',
    'Можно сохранить красивую картинку со сводкой.',
    'Быстрый взгляд на день без полного открытия приложения.',
    'Оформление и часть настроек лучше переносятся между устройствами.',
  ] },
  { ver: '1.1e', title: 'Воздержание', items: [
    'Новый тип привычки — «Воздержание»: отмечаете срыв, а не выполнение раз.',
    'Тепловая карта «Когда отмечали» показывает, в какие часы Вы обычно держите ритм.',
  ] },
  { ver: '1.1d', title: 'График отметок', items: [
    'В «Когда отмечали» появился график по часам — видно профиль дня.',
    'Больше иконок на выбор для привычек.',
  ] },
  { ver: '1.1c', title: 'Когда отмечали', items: [
    'В истории привычки можно посмотреть, в какое время дня Вы чаще всего ставите отметки.',
  ] },
  { ver: '1.1a', title: 'Плавнее интерфейс', items: [
    'Окна и отметки открываются быстрее и ровнее.',
    'Повседневные анимации стали короче и спокойнее.',
  ] },
  { ver: '1.0', title: 'Основа приложения', items: [
    'Привычки с целью на день, расписанием и напоминаниями.',
    'Задачи с датами, списками, поиском и напоминаниями.',
    'Цели со сроками и шагами.',
    'Сводка, серии и кольцо дня.',
    'Вход по почте и синхронизация между телефоном и компьютером.',
    'Личные привычки и задачи под PIN.',
    'Работает без интернета; можно поставить на экран «Домой».',
    'Тёмная тема, свои цвета и стили иконок.',
  ] },
];

const changelogHTML = () => `<p class="help-log-note">Полное шифрование списка больше не включается. Скрывать можно только личные записи по PIN.</p><div class="help-log">${CHANGELOG.map((v, i) => `
  <section class="help-log-ver" style="--i:${i}">
    <h4><span class="help-log-v">${v.ver}</span>${v.title ? ` · ${v.title}` : ''}</h4>
    <ul>${v.items.map((t, j) => `<li style="--j:${j}">${t}</li>`).join('')}</ul>
  </section>`).join('')}</div>`;

const ic = d => `<svg class="ic" viewBox="0 0 24 24">${d}</svg>`;
const CHEV = '<svg class="ic set-chev" viewBox="0 0 24 24"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>';
export const helpNorm = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/<[^>]+>/g, ' ');
const resolveHtml = it => typeof it.html === 'function' ? it.html() : it.html;
const bodyHTML = it => resolveHtml(it) || it.body.map(p => `<p>${p}</p>`).join('');
let helpOpen = new Set();

function playChangelog(body) {
  const log = body?.querySelector('.help-log');
  if (!log) return;
  log.classList.remove('play');
  void log.offsetWidth;
  log.classList.add('play');
}

export function renderHelp() {
  const q = helpNorm($('helpQ').value.trim());
  let any = false;
  $('helpList').innerHTML = HELP.map(gr => {
    const items = gr.items.filter(it => !q || helpNorm(`${it.title} ${it.sub || ''} ${it.act ? '' : bodyHTML(it)}`).includes(q));
    if (!items.length) return '';
    any = true;
    return `<section class="set-group"><h3>${gr.group}</h3><div class="set-card">${items.map(it => {
      if (it.act) return `<div class="help-item"><button type="button" class="set-row help-act" data-act="${it.id}"><span class="set-ic">${ic(it.icon)}</span><span class="set-txt"><b>${it.title}</b></span></button></div>`;
      const open = helpOpen.has(it.id) || (!!q && !helpNorm(`${it.title} ${it.sub}`).includes(q));
      return `<div class="help-item${open ? ' open' : ''}" data-id="${it.id}"><button type="button" class="set-row" aria-expanded="${open}" aria-controls="hb-${it.id}"><span class="set-ic">${ic(it.icon)}</span><span class="set-txt"><b>${it.title}</b><small>${it.sub}</small></span>${CHEV}</button><div class="help-body" id="hb-${it.id}"${open ? '' : ' hidden'}>${bodyHTML(it)}</div></div>`;
    }).join('')}</div></section>`;
  }).join('');
  $('helpEmpty').hidden = any;
}

export function openHelp() {
  helpOpen = new Set();
  $('helpQ').value = '';
  renderHelp();
  openOverlay($('helpOv'));
}

export function openChangelog() {
  const body = $('logBody');
  body.innerHTML = changelogHTML();
  openOverlay($('logOv'));
  playChangelog(body);
}

$('helpList').addEventListener('click', e => {
  const act = e.target.closest('[data-act]');
  if (act) {
    if (act.dataset.act === 'reset') { resetTips(); toast('Подсказки появятся снова, когда Вы дойдёте до нужного места'); }
    else openOnboarding();
    return;
  }
  const item = e.target.closest('.help-item[data-id]');
  if (!item || !e.target.closest('.set-row')) return;
  const id = item.dataset.id, open = !item.classList.contains('open');
  open ? helpOpen.add(id) : helpOpen.delete(id);
  item.classList.toggle('open', open);
  item.querySelector('.set-row').setAttribute('aria-expanded', open);
  item.querySelector('.help-body').hidden = !open;
});
$('helpQ').addEventListener('input', renderHelp);
$('helpBtn').onclick = openHelp;
$('logBtn').onclick = openChangelog;
