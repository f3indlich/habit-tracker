import { $, ACCENT_STORE, BROKEN_STORE, DATA_STORE, EASE_STD, esc, getPref, GROUP_STORE, ICON_STORE, IMPORT_STORE, isAndroid, isIOS, isMacSafari, isStandalone, isVivid, MOTION_MODES, MOTION_STORE, mv, NS, PRIVACY_EMAIL, reducedMotion, setPref, TEST_MODE, THEME_STORE, todayKey, UA, VIEW_STORE, VIEWS, withYear } from './core.js?v=1.2b';
import { IC, iconHTML, ICON_STYLES, ICONS } from './icons.js?v=1.2b';
import { hasData, normalize, save, sealedPending, setState, state, vaultLocked } from './storage.js?v=1.2b';
import { askConfirm, closeOverlay, morph, openOverlay, toast } from './ui.js?v=1.2b';
import { applyCards, applyView, CARDS, CARDS_STORE, cards, render, renderViewPage, setGroupMode, setWasAllDone } from './render.js?v=1.2b';
import { sparks } from './fx.js?v=1.2b';
import { drawIconPickers, openCats, renderCatsInfo, syncForm } from './form.js?v=1.2b';
import { hist, renderHistory } from './history.js?v=1.2b';
import { cloud, deleteAccount, emailMatches, openAccount, renderAccount } from './sync.js?v=1.2b';
import { notifyMode, pushState, storeNotifyMode } from './push.js?v=1.2b';
import { openLock, openVaultSetup, unlockFirst } from './lock.js?v=1.2b';
import { hasPin, hiddenPrivate, stripPrivate, unlocked } from './privacy.js?v=1.2b';
import { hasDek, isSealed, vaultEnabled } from './vault.js?v=1.2b';

export function applyIcons(style) {
  document.body.dataset.icons = style;
  render();
  if (hist) renderHistory();
  if ($('formOv')._shown) { drawIconPickers(); syncForm(); }
}
export function previewIcon(style, icon, c) {
  const inner = iconHTML(icon, style);
  return `<span class="hicon" data-st="${style}" style="--c:${c}">${inner}</span>`;
}
const stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
function syncCopies() {
  $('importUndoBtn').hidden = !stored(IMPORT_STORE);
  $('brokenBtn').hidden = !stored(BROKEN_STORE);
}
export function renderSettings() {
  syncCopies();
  const cur = document.body.dataset.icons;
  const sample = [['run', '#f97316'], ['book', '#3b82f6'], ['water', '#06b6d4'], ['squat', '#22c55e']].filter(([k]) => ICONS[k]);
  $('iconStyles').innerHTML = Object.entries(ICON_STYLES).map(([id, label]) =>
    `<button type="button" class="icon-style" role="radio" aria-checked="${id === cur}" tabindex="${id === cur ? 0 : -1}" data-s="${id}">
      <span class="row" aria-hidden="true">${sample.map(([k, c]) => previewIcon(id, k, c)).join('')}</span><b>${label}</b>
    </button>`).join('');
  if ($('vaultBtn')) {
    const legacy = vaultEnabled() || vaultLocked || isSealed(sealedPending);
    $('vaultBtn').hidden = !legacy;
    if (legacy) {
      $('vaultBtnTitle').textContent = 'Отключить старое шифрование';
      $('vaultBtnSub').textContent = hasDek()
        ? 'Данные откроются, напоминания снова смогут приходить'
        : 'Нужен PIN или пароль один раз — дальше шифрования не будет';
    }
  }
  renderCatsInfo();
  renderAccount();
  renderAbout();
}
export const APP_SRC = document.querySelector('script[src*="app.js"]')?.src || '';
export const APP_VERSION = (APP_SRC.match(/[?&]v=([^&#]+)/) || [])[1] || '';
export let aboutDone = false;
export async function renderAbout() {
  $('appVersion').textContent = APP_VERSION ? `Версия ${APP_VERSION}` : 'Версия неизвестна';
  if (aboutDone || !APP_SRC) return;
  try {
    const lm = (await fetch(APP_SRC)).headers.get('last-modified');
    const d = lm && new Date(lm);
    if (!d || isNaN(d)) return;
    aboutDone = true;
    $('appUpdated').textContent = `Обновлено ${withYear(d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }))}`;
    $('appUpdated').hidden = false;
  } catch {}
}
export const SET_PAGES = { look: 'Оформление', notify: 'Уведомления', habits: 'Привычки и цели', tasks: 'Задачи', profile: 'Профиль', data: 'Данные и копии', help: 'Помощь' };
let setPage = '';
const setNorm = s => s.toLowerCase().replace(/ё/g, 'е');
export function paintSetHome() {
  const name = userName(), email = cloud.session?.user?.email || '';
  $('setMeName').textContent = name || 'Профиль';
  $('setMeSub').textContent = email ? `${email} · синхронизация включена` : 'Имя, вход и синхронизация';
  const ini = (name || email).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  $('setAva').innerHTML = ini ? esc(ini) : '<svg class="ic" viewBox="0 0 24 24"><path d="M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM4 21q0-6 8-6t8 6"/></svg>';
  const theme = document.documentElement.dataset.theme || 'auto', motion = document.documentElement.dataset.motion || 'calm';
  $('tileThemeVal').textContent = (THEMES[getPref(THEME_STORE, 'auto')] || THEMES.auto)[0];
  $('tileMotionVal').textContent = (MOTION_MODES[getPref(MOTION_STORE, 'calm')] || MOTION_MODES.calm)[0];
  const st = pushState(), on = st === 'on';
  $('tileNotifyVal').textContent = { on: 'Включены', ready: 'Выключены', login: 'Выключены', ios: 'Только в приложении', denied: 'Запрещены' }[st] || 'Недоступны';
  $('tileNotify').classList.toggle('on', on);
  $('tileMotion').classList.toggle('on', getPref(MOTION_STORE, 'calm') === 'vivid');
  $('tileTheme').classList.toggle('on', theme === 'dark');
  $('setVer').textContent = APP_VERSION ? `Трекер привычек · версия ${APP_VERSION}` : '';
}
export function openSetPage(p = '') {
  setPage = SET_PAGES[p] ? p : '';
  if (setPage) { $('setQ').value = ''; }
  paintSetPage();
  $('setOv').querySelector('.sheet').scrollTop = 0;
}
function paintSetPage() {
  const q = setNorm($('setQ').value.trim()), ov = $('setOv');
  const mode = setPage || (q ? 'search' : '');
  ov.dataset.sp = mode;
  $('setTitle').textContent = setPage ? SET_PAGES[setPage] : 'Настройки';
  $('setBack').hidden = !setPage;
  $('setHome').hidden = !!mode;
  ov.querySelector('.set-search').hidden = !!setPage;
  let any = false;
  for (const sec of ov.querySelectorAll('section[data-sp]')) {
    const show = setPage ? sec.dataset.sp === setPage : !!q && setNorm(SET_PAGES[sec.dataset.sp] + ' ' + sec.textContent).includes(q);
    sec.classList.toggle('sp-off', !show);
    any ||= show;
  }
  $('setNone').hidden = mode !== 'search' || any;
  if (!mode) paintSetHome();
  if (setPage === 'habits') paintViewInfo();
}
function paintViewInfo() {
  const c = CARDS[document.body.dataset.cards] || CARDS.full, v = VIEWS[document.body.dataset.view];
  $('setViewInfo').textContent = document.body.dataset.cards === 'rings' ? c[0] : `${c[0]} · история: ${(v?.short || 'Неделя').toLowerCase()}`;
}
$('setView').onclick = () => { renderViewPage(); openOverlay($('viewOv')); };
$('viewOv').addEventListener('click', () => { if (setPage === 'habits') requestAnimationFrame(paintViewInfo); });
$('setQ').addEventListener('input', () => { setPage = ''; paintSetPage(); });
$('setOv').addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go && $('setOv').contains(go)) { openSetPage(go.dataset.go); if (go.dataset.go === 'look') showChosenSwatch(); }
});
$('setBack').onclick = () => openSetPage('');
$('setOv')._guard = () => { if (!setPage) return true; openSetPage(''); return false; };
$('tileTheme').onclick = () => {
  const ids = Object.keys(THEMES), cur = getPref(THEME_STORE, 'auto'), next = ids[(ids.indexOf(cur) + 1) % ids.length];
  $('themeSeg').querySelector(`[data-t="${next}"]`)?.click();
  paintSetHome();
};
$('tileNotify').onclick = () => openSetPage('notify');
$('tileMotion').onclick = () => {
  const ids = Object.keys(MOTION_MODES), cur = getPref(MOTION_STORE, 'calm'), next = ids[(ids.indexOf(cur) + 1) % ids.length];
  $('motionSeg').querySelector(`[data-m="${next}"]`)?.click();
  paintSetHome();
};
$('setBtn').onclick = () => { renderSettings(); openSetPage(''); openOverlay($('setOv')); showChosenSwatch(); };
$('setCats').onclick = openCats;
$('iconStyles').onkeydown = e => {
  const option = e.target.closest('[data-s]');
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!option || !step) return;
  e.preventDefault();
  const choices = [...$('iconStyles').children];
  const next = choices[(choices.indexOf(option) + step + choices.length) % choices.length];
  next.focus();
  next.click();
};
$('iconStyles').onclick = e => {
  const b = e.target.closest('[data-s]');
  if (!b) return;
  if (b.dataset.s === document.body.dataset.icons) return;
  setPref(ICON_STORE, b.dataset.s);
  applyIcons(b.dataset.s);
  for (const option of $('iconStyles').children) {
    option.setAttribute('aria-checked', option === b);
    option.tabIndex = option === b ? 0 : -1;
  }
};

export function applyMotion(m) {
  if (!MOTION_MODES[m]) m = 'calm';
  document.documentElement.dataset.motion = m;
  $('motionSeg').innerHTML = Object.entries(MOTION_MODES).map(([id, [label]]) => `<button type="button" role="radio" aria-checked="${id === m}" data-m="${id}"><span>${label}</span></button>`).join('');
  $('motionHintSizer').innerHTML = Object.values(MOTION_MODES).map(([, hint]) => `<p class="motion-hint">${hint}</p>`).join('');
  $('motionHint').textContent = reducedMotion ? 'В системе включено уменьшение движения, поэтому анимации отключены.' : MOTION_MODES[m][1];
}
$('motionSeg').onclick = e => {
  const m = e.target.closest('[data-m]')?.dataset.m;
  if (!m) return;
  setPref(MOTION_STORE, m);
  applyMotion(m);
  if (reducedMotion) return;
  const b = $('motionSeg').querySelector('[aria-checked=true]');
  b.animate({ scale: [1, mv(1.03, 1.08), 1] }, { duration: mv(280, 460), easing: EASE_STD });
  if (isVivid()) sparks(b, 'var(--accent)');
};
applyMotion(getPref(MOTION_STORE, 'calm'));
export function applySyncedPrefs() {
  applyTheme(getPref(THEME_STORE, 'auto'));
  applyMotion(getPref(MOTION_STORE, 'calm'));
  applyColors();
  applyCards(getPref(CARDS_STORE, 'full'));
  applyView(getPref(VIEW_STORE, '7d'));
  const g = getPref(GROUP_STORE, 'time');
  setGroupMode(g === 'custom' || g === 'none' ? g : 'time');
  applyIcons(getPref(ICON_STORE, 'art'));
  storeNotifyMode(notifyMode());
}


export const THEMES = { auto: ['Системная', 'auto'], light: ['Светлая', 'sun'], dark: ['Тёмная', 'moon'] };
export function applyTheme(t) {
  if (!THEMES[t]) t = 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  syncThemeColor();
  $('themeSeg').innerHTML = Object.entries(THEMES).map(([id, [label, ic]]) =>
    `<button type="button" role="radio" aria-checked="${id === t}" data-t="${id}">${IC[ic]}<span>${label}</span></button>`).join('');
}
$('themeSeg').onclick = e => {
  const b = e.target.closest('[data-t]');
  if (!b) return;
  setPref(THEME_STORE, b.dataset.t); morph(() => applyTheme(b.dataset.t), true);
};

export const PALETTES = {
  graphite: ['Графит', '#1f2328', '#e8e9ec', '#ffffff', '#111111'],
  red: ['Красный', '#dc2626', '#f87171', '#ffffff', '#2a0707'],
  cherry: ['Вишнёвый', '#be123c', '#fb7185', '#ffffff', '#2b0612'],
  coral: ['Коралловый', '#c8461f', '#ff8a65', '#ffffff', '#3a1206'],
  amber: ['Янтарный', '#b45309', '#fbbf24', '#ffffff', '#2a1a02'],
  coffee: ['Кофейный', '#8b5e3c', '#d4a373', '#ffffff', '#2a1a0e'],
  sage: ['Шалфей', '#5f7a3a', '#a9c47f', '#ffffff', '#1a2410'],
  emerald: ['Изумрудный', '#047857', '#34d399', '#ffffff', '#032b1e'],
  teal: ['Бирюзовый', '#0f766e', '#2dd4bf', '#ffffff', '#04342c'],
  sea: ['Морской', '#0e7490', '#22d3ee', '#ffffff', '#042a33'],
  cobalt: ['Кобальт', '#2563eb', '#60a5fa', '#ffffff', '#071a3a'],
  fuchsia: ['Фуксия', '#be185d', '#f472b6', '#ffffff', '#3a0a1e'],
};
export const RED_UI = ['red', 'cherry', 'coral'];
export const OLD_DATA = 'red';
export const colorPrefs = () => {
  const a = getPref(ACCENT_STORE, 'cobalt'), d = getPref(DATA_STORE, ''), accent = PALETTES[a] ? a : 'cobalt';
  return { accent, data: PALETTES[d] ? d : accent };
};
export function keepOldDataColor(hasHabits) {
  if (hasHabits && !getPref(DATA_STORE, '')) setPref(DATA_STORE, OLD_DATA);
}
export function applyColors({ accent, data } = colorPrefs()) {
  const st = document.documentElement.style, [, al, ad, ail, aid] = PALETTES[accent], [, dl, dd, dil, did] = PALETTES[data];
  for (const [k, v] of Object.entries({ 'accent-l': al, 'accent-d': ad, 'accent-ink-l': ail, 'accent-ink-d': aid, 'data-l': dl, 'data-d': dd, 'data-ink-l': dil, 'data-ink-d': did })) st.setProperty('--' + k, v);
  document.documentElement.toggleAttribute('data-ui-red', RED_UI.includes(accent));
  document.documentElement.dataset.accent = accent;
  document.documentElement.dataset.data = data;
  document.documentElement.toggleAttribute('data-same-color', accent === data);
  syncThemeColor(accent);
  renderColors();
}
const hexMix = (a, b, p) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('');
export function syncThemeColor(accent = colorPrefs().accent) {
  const t = document.documentElement.dataset.theme, [, light, ad] = PALETTES[accent], dark = hexMix(ad, '#0e1015', .42);
  document.querySelectorAll('meta[name=theme-color]').forEach(m => {
    m.content = t === 'dark' ? dark : t === 'light' ? light : m.media.includes('dark') ? dark : light;
  });
}
export const COLOR_KINDS = { accent: ['Интерфейс', ACCENT_STORE], data: ['Статистика', DATA_STORE] };
export let colorKind = 'accent';
const putHTML = (el, html) => { if (el._html !== html) { el.innerHTML = html; el._html = html; } };
export function renderColors() {
  const cur = colorPrefs();
  putHTML($('colorSeg'), Object.entries(COLOR_KINDS).map(([k, [label]]) => {
    const [name, l, d] = PALETTES[cur[k]];
    return `<button type="button" role="radio" aria-checked="${k === colorKind}" data-k="${k}" style="--sw-l:${l};--sw-d:${d}"><i class="sw-dot"></i><span><b>${label}</b><small>${name}</small></span></button>`;
  }).join(''));
  putHTML($('swRow'), Object.entries(PALETTES).map(([id, [name, l, d]]) =>
    `<button type="button" class="swatch" role="radio" aria-checked="${id === cur[colorKind]}" aria-label="${name}" title="${name}" data-c="${id}" style="--sw-l:${l};--sw-d:${d}"></button>`).join(''));
  $('swRow').setAttribute('aria-label', `Цвет: ${COLOR_KINDS[colorKind][0].toLowerCase()}`);
}
export function showChosenSwatch(smooth) {
  const row = $('swRow'), b = row.querySelector('[aria-checked=true]');
  if (!b || !row.clientWidth) return;
  const left = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
  row.scrollTo({ left: Math.max(0, left), behavior: smooth && !reducedMotion ? 'smooth' : 'auto' });
}
$('colorSeg').onclick = e => {
  const b = e.target.closest('[data-k]');
  if (!b || b.dataset.k === colorKind) return;
  colorKind = b.dataset.k;
  renderColors();
  showChosenSwatch(true);
};
$('swRow').onclick = e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  setPref(COLOR_KINDS[colorKind][1], b.dataset.c);
  morph(() => { applyColors(); $('swRow').querySelector(`[data-c="${b.dataset.c}"]`)?.focus({ preventScroll: true }); });
};

export const EXPORT_AT = NS + '-export-at';
export const EXPORT_NAG = NS + '-export-nag';
export const EXPORT_WEEK = 7 * 864e5;
export function markExport(now = Date.now()) {
  try { localStorage.setItem(EXPORT_AT, String(now)); } catch {}
}
export function exportNagDue(now, at, nag, hasHabits) {
  if (!hasHabits || !at) return false;
  if (now - at < EXPORT_WEEK) return false;
  if (nag && now - nag < EXPORT_WEEK) return false;
  return true;
}
export function maybeExportNag() {
  if (TEST_MODE || !state.habits?.length) return;
  const now = Date.now();
  let at = 0, nag = 0;
  try { at = +localStorage.getItem(EXPORT_AT) || 0; nag = +localStorage.getItem(EXPORT_NAG) || 0; } catch {}
  if (!at) { markExport(now); return; }
  if (!exportNagDue(now, at, nag, true)) return;
  try { localStorage.setItem(EXPORT_NAG, String(now)); } catch {}
  toast('Давно не сохраняли копию данных', () => exportData(), 'Сохранить');
}
/** Resolves to true when the file was handed over to the user. `what`: 'open' leaves private records out. */
export async function exportData(what = null) {
  if (vaultEnabled() && !hasDek()) { toast('Сначала разблокируйте данные', null, ''); return false; }
  if (!what && hiddenPrivate(state)) {
    what = await askConfirm('Что сохранить в копию?', 'На устройстве есть личные записи. Чтобы добавить их в файл, нужен PIN.', 'Продолжить',
      { items: [{ v: 'all', label: 'Всё, включая личное' }, { v: 'open', label: 'Всё, кроме личного' }] });
    if (!what || (what === 'all' && !await unlockFirst())) return false;
  }
  const data = what === 'open' ? stripPrivate(JSON.parse(JSON.stringify(state))) : state;
  const done = await giveFile(`habits-${todayKey()}.json`, JSON.stringify(data, null, 2));
  if (done) markExport();
  return done;
}
async function giveFile(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (matchMedia('(display-mode: standalone)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Трекер привычек' }); return true; }
    catch (err) { if (err.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}
$('brokenBtn').onclick = async () => {
  const raw = stored(BROKEN_STORE);
  // The damaged text cannot be split into private and open parts.
  if (raw && hasPin() && !unlocked && !await unlockFirst()) return;
  if (!raw || !await giveFile(`habits-damaged-${todayKey()}.json`, raw)) return;
  toast('Повреждённая копия сохранена в файл', () => { try { localStorage.removeItem(BROKEN_STORE); } catch {} syncCopies(); }, 'Удалить с устройства');
};
function replaceData(data) {
  setState(normalize(data));
  cards.forEach(el => el.remove()); cards.clear();
  setWasAllDone(null);
  save(); render(); syncCopies();
}
$('importUndoBtn').onclick = async () => {
  let was = null;
  try { was = JSON.parse(stored(IMPORT_STORE)); } catch {}
  if (!was?.data) return;
  if (!await askConfirm('Вернуть прежние данные?', 'Вернутся данные, которые были до восстановления из копии. Всё, что Вы изменили после него, пропадёт.', 'Вернуть')) return;
  try { localStorage.removeItem(IMPORT_STORE); } catch {}
  replaceData(was.data);
  toast('Прежние данные возвращены');
};
$('exportBtn').onclick = () => exportData();
$('saveBanner').onclick = () => exportData();
$('vaultBtn').onclick = () => { closeOverlay($('setOv')); openVaultSetup(); };
$('privBtn').onclick = () => { closeOverlay($('setOv')); openLock(); };
$('importBtn').onclick = () => {
  if (vaultEnabled() && !hasDek()) return toast('Сначала разблокируйте данные', null, '');
  $('importFile').click();
};
$('importFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (vaultEnabled() && !hasDek()) return toast('Сначала разблокируйте данные', null, '');
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Не удалось прочитать файл'); }
  if (!data || !Array.isArray(data.habits) || !data.log || typeof data.log !== 'object') return toast('Это не файл трекера привычек');
  const ok = await askConfirm('Заменить данные?', `Текущие привычки будут заменены данными из файла (привычек в нём: ${data.habits.length}).`, 'Заменить');
  if (!ok) return;
  if (hasData()) {
    let kept = false;
    try { localStorage.setItem(IMPORT_STORE, JSON.stringify({ at: Date.now(), data: state })); kept = true; } catch {}
    if (!kept && !await askConfirm('Прежние данные не вернуть', 'На устройстве не хватает места, чтобы запомнить текущие данные. Отмените и сначала нажмите «Сохранить копию», если они нужны.', 'Заменить')) return;
  }
  replaceData(data);
  toast(stored(IMPORT_STORE) ? 'Данные восстановлены из файла. Вернуть прежние можно в настройках' : 'Данные восстановлены из файла', null, '');
};

export let installPrompt = null;

addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; updateInstallBtn(); });
addEventListener('appinstalled', () => { installPrompt = null; updateInstallBtn(); toast('Приложение установлено'); });
export function updateInstallBtn() {
  $('installBtn').hidden = isStandalone() || !(installPrompt || isIOS || isMacSafari || isAndroid);
}
$('installBtn').onclick = async () => {
  if (installPrompt) {
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice.catch(() => ({}));
    if (outcome === 'accepted') installPrompt = null;
    updateInstallBtn();
    return;
  }
  const share = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M4 13v5q0 3 3 3h10q3 0 3-3v-5"/></svg>';
  const plus = '<svg class="ic" viewBox="0 0 24 24"><path d="M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM8 12h8M12 8v8"/></svg>';
  const steps = isIOS ? [
    /CriOS|FxiOS|EdgiOS/.test(UA)
      ? `Нажмите <span class="k">${share} Поделиться</span> в адресной строке`
      : `Нажмите <span class="k">${share} Поделиться</span> внизу экрана Safari`,
    `Выберите <span class="k">${plus} На экран «Домой»</span> (если не видно — пролистайте список вниз)`,
    'Нажмите <span class="k">Добавить</span> — иконка «Привычки» появится на экране',
  ] : isMacSafari ? [
    'В меню Safari откройте <span class="k">Файл</span>',
    'Выберите <span class="k">Добавить в Dock…</span>',
    'Нажмите <span class="k">Добавить</span> — приложение появится в Dock и Launchpad',
  ] : [
    'Откройте меню браузера <span class="k">⋮</span>',
    'Выберите <span class="k">Установить приложение</span> или <span class="k">Добавить на главный экран</span>',
    'Подтвердите — иконка «Привычки» появится среди приложений',
  ];
  $('installSteps').innerHTML = steps.map(s => `<li><span>${s}</span></li>`).join('');
  openOverlay($('installOv'));
};
matchMedia('(display-mode: standalone)').addEventListener?.('change', updateInstallBtn);

export const NAME_ASKED = NS + '-name-asked';
export function userName() { return state.profile?.name || ''; }
export function openName(first) {
  $('nameTitle').textContent = first ? 'Как Вас зовут?' : 'Ваше имя';
  $('nameSkip').textContent = first ? 'Пропустить' : 'Отмена';
  $('nameInput').value = userName();
  openOverlay($('nameOv'));
  setTimeout(() => $('nameInput').focus({ preventScroll: true }), 80);
}
$('nameForm').onsubmit = e => {
  e.preventDefault();
  const name = $('nameInput').value.trim().slice(0, 40);
  if (name === userName()) return closeOverlay($('nameOv'));
  if (name) state.profile = { name }; else delete state.profile;
  save(); render();
  closeOverlay($('nameOv'));
  if (name) toast(`Приятно познакомиться, ${name}!`);
};
$('nameSkip').onclick = () => closeOverlay($('nameOv'));
$('setName').onclick = () => openName(false);
$('setLogin').onclick = openAccount;

$('setDelete').onclick = () => {
  if (!cloud.session) return;
  $('delAcctEmail').textContent = cloud.session.user.email;
  $('delEmail').value = '';
  $('delLocal').checked = false;
  $('delMail').hidden = !PRIVACY_EMAIL;
  $('delMail').innerHTML = PRIVACY_EMAIL ? `Не получается удалить? Напишите на <a href="mailto:${esc(PRIVACY_EMAIL)}">${esc(PRIVACY_EMAIL)}</a>, удалим в течение 30 дней.` : '';
  openOverlay($('delOv'));
};
$('delExport').onclick = () => exportData();
$('delForm').onsubmit = e => {
  e.preventDefault();
  if (!cloud.session) return;
  if (!emailMatches($('delEmail').value, cloud.session.user.email)) { toast('Почта не совпадает с почтой аккаунта'); $('delEmail').focus(); return; }
  deleteAccount($('delLocal').checked);
};
