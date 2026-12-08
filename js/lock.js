import { $, esc, isIOS } from './core.js?v=1.1n';
import { IC } from './icons.js?v=1.1n';
import { disableVaultPersist, enableVaultPersist, findHabit, flushVaultSave, lockVaultSession, openVaultSession, save, sealedPending, setMap, setState, state, vaultLocked } from './storage.js?v=1.1n';
import { askConfirm, closeMenu, closeOverlay, openOverlay, shownOverlays, toast } from './ui.js?v=1.1n';
import { purgePrivate, render } from './render.js?v=1.1n';
import { editingId, form, syncPrivRow } from './form.js?v=1.1n';
import { day, hist, setHist } from './history.js?v=1.1n';
import { exportData } from './settings.js?v=1.1n';
import { goalsLocked } from './goalsui.js?v=1.1n';
import { tasksLocked } from './tasksui.js?v=1.1n';
import { cloud } from './sync.js?v=1.1n';
import { addLongPress, b64, hasPin, IDLE_MS, isPrivate, LOCK_STORE, lockWait, readLock, setPin, setUnlocked, tryPin, unb64, unlocked, validPin, writeLock } from './privacy.js?v=1.1n';
import { addPasswordWrap, addPrfWrap, clearDek, clearDekSession, disableVault, enableVault, hasDek, isSealed, rewrapPin, unlockWithPassword, unlockWithPin, unlockWithPrf, unlockWithRecovery, vaultEnabled, vaultKinds } from './vault.js?v=1.1n';

export const FACE = isIOS ? 'Face ID или Touch ID' : 'отпечаток пальца или распознавание лица';
export const WIPE_WORD = 'СТЕРЕТЬ';
export let lockMode = null;
let idleTimer = null, waitTimer = null, privBar = null, authBusy = false;

export async function faceAvailable() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
async function faceCreate() {
  authBusy = true;
  try { return await faceCreateNow(); } finally { authBusy = false; }
}
async function faceCreateNow() {
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: 'Трекер привычек', id: location.hostname },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Трекер привычек', displayName: 'Трекер привычек' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    attestation: 'none', timeout: 60000,
  } });
  return b64(cred.rawId);
}
async function faceCheck(id) {
  authBusy = true;
  try { return await faceCheckNow(id); } finally { authBusy = false; }
}
async function faceCheckNow(id) {
  const a = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rpId: location.hostname,
    allowCredentials: [{ type: 'public-key', id: unb64(id), transports: ['internal'] }],
    userVerification: 'required', timeout: 60000,
  } });
  const flags = a && new Uint8Array(a.response.authenticatorData)[32];
  return !!(flags & 4);
}

export function unlock() {
  setUnlocked(true);
  showBar();
  bumpIdle();
  render();
}

async function afterVaultUnlock() {
  try {
    await openVaultSession();
  } catch (ex) {
    clearDek();
    err(ex.message || 'Не удалось расшифровать данные');
    return;
  }
  setUnlocked(true);
  showBar();
  bumpIdle();
  closeOverlay($('lockOv'));
  render();
  toast('Данные расшифрованы', null, '');
}

function vaultNeedsUnlock() {
  return (vaultEnabled() || isSealed(sealedPending) || vaultLocked) && !hasDek();
}

/** UI-lock only: hide private, keep DEK in RAM (disk stays sealed via flush). */
export function lockNow() {
  clearTimeout(idleTimer);
  const was = unlocked;
  setUnlocked(false);
  scrub();
  purgePrivate();
  privBar?.remove();
  privBar = null;
  if (was) render();
}

/** Full vault lock: flush sealed, drop DEK + device session — next open needs unwrap. */
export function lockVaultHard() {
  clearTimeout(idleTimer);
  const finish = () => {
    setUnlocked(false);
    scrub();
    purgePrivate();
    privBar?.remove();
    privBar = null;
    render();
    if (vaultEnabled() && !hasDek()) openLock();
  };
  if (vaultEnabled() && hasDek()) {
    flushVaultSave().finally(() => {
      clearDek();
      clearDekSession();
      lockVaultSession();
      finish();
    });
    return;
  }
  clearDekSession();
  lockNow();
}

const hideNow = ov => { closeOverlay(ov); ov.hidden = true; };
function scrub() {
  closeMenu();
  const hh = hist && findHabit(hist.id);
  if (!$('histOv')._shown || isPrivate(hh)) {
    if ($('histOv')._shown) { hideNow($('histOv')); setHist(null); }
    for (const id of ['hIcon', 'hName', 'hTags', 'hTrio', 'hPlan', 'hRing', 'hChart', 'hWd', 'hNotes']) $(id).innerHTML = '';
    for (const id of ['hTrio', 'hWd', 'hNotes']) $(id)._html = null;
    $('hIcon')._ic = null;
  }
  if (!$('dayOv')._shown || isPrivate(findHabit(day?.id))) {
    if ($('dayOv')._shown) hideNow($('dayOv'));
    for (const id of ['dIcon', 'dName', 'dDate', 'dFacts', 'dMark']) $(id).innerHTML = '';
    $('dIcon')._ic = null;
    $('dNote').value = '';
  }
  if (!$('formOv')._shown || form.priv || isPrivate(findHabit(editingId))) {
    if ($('formOv')._shown) hideNow($('formOv'));
    $('form').reset();
    form.priv = false;
  }
  syncPrivRow();
  goalsLocked();
  tasksLocked();
  // Keep vault unlock / recovery UI if the DEK is not in RAM yet.
  if (vaultNeedsUnlock()) return;
  if ($('lockOv')._shown) hideNow($('lockOv'));
  clearBody();
}
function clearBody() {
  clearInterval(waitTimer);
  lockMode = null;
  $('lockTitle').textContent = '';
  $('lockBody').innerHTML = '';
}

function showBar() {
  if (privBar) return;
  privBar = document.createElement('button');
  privBar.type = 'button';
  privBar.className = 'priv-bar';
  privBar.innerHTML = `${IC.lock}<span>Личное открыто · закрыть</span>`;
  privBar.onclick = () => { lockNow(); toast('Личное закрыто', null, ''); };
  $('hero').before(privBar);
}

function bumpIdle() {
  clearTimeout(idleTimer);
  if (unlocked) idleTimer = setTimeout(lockNow, IDLE_MS);
}
function onBackground() {
  if (authBusy) return;
  // Keep private + vault session open — only flush ciphertext so disk stays sealed.
  if (vaultEnabled() && hasDek()) flushVaultSave();
}
for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { if (unlocked) bumpIdle(); }, { capture: true, passive: true });
addEventListener('scroll', () => { if (unlocked) bumpIdle(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') onBackground(); });
addEventListener('pagehide', onBackground);

const pinField = (id, label, auto) => `${label ? `<label class="pin-lbl" for="${id}">${label}</label>` : ''}
  <input class="pin-in" id="${id}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"${label ? '' : ' aria-label="PIN"'}${auto ? ' autofocus' : ''}>`;
const note = text => `<p class="acct-note">${text}</p>`;

function sheet(mode, title, html) {
  clearInterval(waitTimer);
  lockMode = mode;
  $('lockTitle').textContent = title;
  $('lockBody').innerHTML = html;
  if (!$('lockOv')._shown) openOverlay($('lockOv'));
  const f = $('lockBody').querySelector('input');
  if (f) setTimeout(() => f.focus({ preventScroll: true }), 60);
}
const err = text => { const e = $('lockErr'); if (e) { e.textContent = text; e.hidden = !text; } };
const digits = id => $(id).value.replace(/\D/g, '');

export function openLock() {
  if (vaultNeedsUnlock()) {
    if (!vaultEnabled()) return showVaultOrphan();
    return showVaultEnter();
  }
  if (unlocked) return;
  if (!hasPin()) return showSetup();
  showEnter();
}
addLongPress($('setBtn'), () => {
  if (shownOverlays().length) return;
  if (unlocked) { lockNow(); toast('Личное закрыто', null, ''); } else openLock();
});

function showSetup() {
  const cloudOnes = state.habits.some(isPrivate);
  sheet('setup', 'Личные привычки', `
    ${note(cloudOnes ? 'На этом устройстве нужно задать PIN. Личные привычки из облака откроются после этого.' : `Привычки, которые не видно при обычном просмотре. Открываются по PIN${isIOS ? ', Face ID или Touch ID' : ' или отпечатку пальца'}.`)}
    <form class="lock-form" id="lockForm" novalidate>
      ${pinField('lockPin', 'Придумайте PIN: от 4 до 6 цифр. Лучше 6 цифр', true)}
      ${pinField('lockPin2', 'Повторите PIN')}
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="primary lock-go">Создать PIN</button>
    </form>
    <p class="lock-hint">Это защита от случайного взгляда. Сами данные хранятся на устройстве и в облаке как обычно.</p>`);
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    const a = digits('lockPin'), b = digits('lockPin2');
    if (!validPin(a)) return err('PIN должен состоять из 4–6 цифр');
    if (a !== b) return err('PIN не совпадает');
    await setPin(a);
    unlock();
    if (await faceAvailable()) return showFaceOffer();
    closeOverlay($('lockOv'));
  };
}

function showFaceOffer() {
  sheet('face', 'Открывать без PIN?', `
    ${note(`Можно открывать личные привычки через ${FACE}. PIN останется запасным способом.`)}
    <p class="lock-err" id="lockErr" role="alert" hidden></p>
    <div class="form-actions"><button type="button" id="lockFaceNo">Не сейчас</button><button type="button" class="primary" id="lockFaceYes">Включить</button></div>`);
  $('lockFaceNo').onclick = () => closeOverlay($('lockOv'));
  $('lockFaceYes').onclick = async () => {
    if (await enableFace()) closeOverlay($('lockOv'));
  };
}
async function enableFace() {
  try {
    const id = await faceCreate();
    const rec = readLock();
    rec.cred = id;
    writeLock(rec);
    toast(`${FACE[0].toUpperCase() + FACE.slice(1)}: включено`, null, '');
    return true;
  } catch {
    err('Не получилось включить. Можно попробовать позже в настройках личного.');
    return false;
  }
}

function showEnter() {
  const rec = readLock();
  sheet('enter', 'Введите PIN', `
    <form class="lock-form" id="lockForm" novalidate>
      ${pinField('lockPin', '', true)}
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="primary lock-go" id="lockGo">Открыть</button>
    </form>
    ${rec.cred ? `<button type="button" class="lock-face" id="lockFace" hidden>${IC.face}<span>Открыть: ${esc(FACE)}</span></button>` : ''}
    <button type="button" class="link-btn lock-forgot" id="lockForgot">Забыли PIN?</button>`);
  if (rec.cred) faceAvailable().then(ok => { if (ok && $('lockFace')) { $('lockFace').hidden = false; $('lockFace').onclick = tryFace; } });
  $('lockForgot').onclick = showWipe;
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    const res = await tryPin(digits('lockPin'));
    if (lockMode !== 'enter') return;
    if (res.ok) { closeOverlay($('lockOv')); unlock(); return; }
    $('lockPin').value = '';
    if (res.wait) showWait(); else err('Неверный PIN');
  };
  if (lockWait(rec)) showWait();
}
function showWait() {
  const tick = () => {
    const ms = lockWait();
    const ok = !ms || lockMode !== 'enter';
    $('lockPin').disabled = $('lockGo').disabled = !ok;
    if (ok) { clearInterval(waitTimer); err(''); return; }
    const s = Math.ceil(ms / 1000);
    err(`Слишком много попыток. Попробуйте через ${s < 60 ? s + ' с' : Math.ceil(s / 60) + ' мин'}`);
  };
  clearInterval(waitTimer);
  tick();
  waitTimer = setInterval(tick, 1000);
}
async function tryFace() {
  const rec = readLock();
  try {
    if (await faceCheck(rec.cred)) { closeOverlay($('lockOv')); unlock(); return; }
  } catch {}
  err('Не получилось. Введите PIN');
}

function showWipe() {
  sheet('wipe', 'Забыли PIN?', `
    ${note(`PIN нельзя восстановить. Единственный способ — стереть личные привычки${cloud.session ? '. Вы вошли в аккаунт, поэтому они будут удалены и из облака, и со всех устройств' : ' на этом устройстве'}. Обычные привычки не пострадают.`)}
    <button type="button" class="del-export" id="lockExport"><svg class="ic" viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>Сначала скачать копию данных</button>
    <form class="lock-form" id="lockForm" novalidate>
      <label class="del-label" for="lockWord">Чтобы подтвердить, введите слово <b>${WIPE_WORD}</b></label>
      <input type="text" id="lockWord" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="danger-fill del-go">Стереть личные привычки</button>
    </form>`);
  $('lockExport').onclick = exportData;
  $('lockForm').onsubmit = e => {
    e.preventDefault();
    if ($('lockWord').value.trim().toUpperCase() !== WIPE_WORD) return err(`Введите слово ${WIPE_WORD}`);
    dropPrivate(true);
    try { localStorage.removeItem(LOCK_STORE); } catch {}
    lockNow();
    toast('Личные привычки стёрты, PIN сброшен', null, '');
  };
}

function dropPrivate(remove) {
  const ids = state.habits.filter(isPrivate).map(h => h.id);
  if (remove) {
    state.habits = state.habits.filter(h => !isPrivate(h));
    for (const map of [state.log, state.logAt, state.skip, state.notes]) for (const k in map) for (const id of ids) setMap(map, k, id, 0);
    state.goals = (state.goals || []).filter(g => !isPrivate(g));
    for (const g of state.goals) if (g.habitIds?.some(id => ids.includes(id))) { g.habitIds = g.habitIds.filter(id => !ids.includes(id)); g.updatedAt = Date.now(); }
  } else {
    state.habits.forEach(h => { delete h.private; });
    for (const g of state.goals || []) if (isPrivate(g)) { delete g.private; g.updatedAt = Date.now(); }
  }
  save();
}

export function openLockSettings() {
  if (!unlocked && !(vaultEnabled() && hasDek())) return;
  const rec = readLock();
  const kinds = vaultKinds(rec);
  const vaultOn = vaultEnabled(rec);
  sheet('settings', vaultOn ? 'Защита данных' : 'Личные привычки', `
    <div class="set-card">
      ${vaultOn ? `<div class="set-row static"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Шифрование включено</b><small>Способы: ${esc(kinds.map(k => ({ pin: 'PIN', password: 'пароль', recovery: 'код', prf: FACE })[k] || k).join(', '))}</small></span></div>
      <button type="button" class="set-row" id="vaultAddPw" ${kinds.includes('password') ? 'hidden' : ''}><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Добавить пароль</b><small>Дополнительный способ разблокировки</small></span></button>
      <button type="button" class="set-row" id="vaultAddPrf" hidden><span class="set-ic">${IC.face}</span><span class="set-txt"><b>Добавить ${esc(FACE)}</b><small>Разблокировка на этом устройстве</small></span></button>
      <button type="button" class="set-row" id="vaultHard"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Заблокировать данные</b><small>Сбросить сессию на этом устройстве — снова понадобится PIN или пароль</small></span></button>
      <button type="button" class="set-row danger" id="vaultOff"><span class="set-ic">${IC.trash.replace(' del-ic', '')}</span><span class="set-txt"><b>Отключить шифрование</b><small>Данные снова будут храниться открытым текстом</small></span></button>` : ''}
      <button type="button" class="set-row" id="lockChange"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Сменить PIN</b></span></button>
      <button type="button" class="set-row" id="lockFaceRow" hidden><span class="set-ic">${IC.face}</span><span class="set-txt"><b>${esc(FACE[0].toUpperCase() + FACE.slice(1))}</b></span>
        <span class="switch" role="switch" aria-checked="${!!rec.cred}"><span></span></span></button>
      ${vaultOn ? '' : `<button type="button" class="set-row" id="vaultOn"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Включить шифрование данных</b><small>Весь список шифруется на устройстве</small></span></button>
      <button type="button" class="set-row danger" id="lockOff"><span class="set-ic">${IC.trash.replace(' del-ic', '')}</span><span class="set-txt"><b>Отключить личные привычки</b></span></button>`}
    </div>
    <p class="lock-err" id="lockErr" role="alert" hidden></p>`);
  faceAvailable().then(ok => {
    if (ok && $('lockFaceRow') && !vaultOn) $('lockFaceRow').hidden = false;
    if (ok && $('vaultAddPrf') && vaultOn && !kinds.includes('prf')) $('vaultAddPrf').hidden = false;
  });
  $('lockChange').onclick = showChange;
  if ($('lockFaceRow')) $('lockFaceRow').onclick = async () => {
    const r = readLock();
    if (r.cred) { delete r.cred; writeLock(r); }
    else await enableFace();
    $('lockFaceRow')?.querySelector('.switch').setAttribute('aria-checked', !!readLock().cred);
  };
  if ($('lockOff')) $('lockOff').onclick = showOff;
  if ($('vaultOn')) $('vaultOn').onclick = () => showVaultEnable();
  if ($('vaultHard')) $('vaultHard').onclick = () => {
    closeOverlay($('lockOv'));
    lockVaultHard();
    toast('Данные заблокированы', null, '');
  };
  if ($('vaultOff')) $('vaultOff').onclick = showVaultDisable;
  if ($('vaultAddPw')) $('vaultAddPw').onclick = showVaultAddPassword;
  if ($('vaultAddPrf')) $('vaultAddPrf').onclick = async () => {
    try {
      authBusy = true;
      await addPrfWrap();
      toast(`${FACE[0].toUpperCase() + FACE.slice(1)}: добавлено`, null, '');
      openLockSettings();
    } catch (e) {
      err(e.message || 'Не получилось');
    } finally { authBusy = false; }
  };
}

export function openVaultSetup() {
  if (vaultEnabled()) {
    if (!hasDek()) return openLock();
    return openLockSettings();
  }
  showVaultEnable();
}

function showChange() {
  sheet('change', 'Новый PIN', `
    <form class="lock-form" id="lockForm" novalidate>
      ${pinField('lockPin', 'Новый PIN: от 4 до 6 цифр. Лучше 6 цифр', true)}
      ${pinField('lockPin2', 'Повторите PIN')}
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="primary lock-go">Сохранить</button>
    </form>`);
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    const a = digits('lockPin'), b = digits('lockPin2');
    if (!validPin(a)) return err('PIN должен состоять из 4–6 цифр');
    if (a !== b) return err('PIN не совпадает');
    await setPin(a);
    if (vaultEnabled() && hasDek() && vaultKinds().includes('pin')) {
      try { await rewrapPin(a); } catch (ex) { return err(ex.message || 'Не удалось обновить шифрование'); }
    }
    toast('PIN изменён', null, '');
    openLockSettings();
  };
}

function showVaultEnter() {
  const kinds = vaultKinds();
  const hasPinWrap = kinds.includes('pin');
  const hasPw = kinds.includes('password');
  const hasPrf = kinds.includes('prf');
  const hasRec = kinds.includes('recovery');
  sheet('vault-enter', 'Разблокировка', `
    ${note('Данные зашифрованы. Введите способ разблокировки один раз — дальше на этом устройстве сессия сохранится, пока не нажмёте «Заблокировать данные».')}
    <form class="lock-form" id="lockForm" novalidate>
      ${hasPinWrap ? pinField('lockPin', 'PIN', true) : ''}
      ${hasPw ? `<label class="pin-lbl" for="lockPw">Пароль</label><input class="pin-in" id="lockPw" type="password" autocomplete="current-password" spellcheck="false" enterkeyhint="done"${hasPinWrap ? '' : ' autofocus'}>` : ''}
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="primary lock-go" id="lockGo">Открыть</button>
    </form>
    ${hasPrf ? `<button type="button" class="lock-face" id="lockFace">${IC.face}<span>Открыть: ${esc(FACE)}</span></button>` : ''}
    ${hasRec ? `<button type="button" class="link-btn lock-forgot" id="lockRecovery">Код восстановления</button>` : ''}
    <button type="button" class="link-btn lock-forgot" id="lockVaultWipe">Забыли всё?</button>`);
  if (hasPrf) $('lockFace').onclick = tryVaultPrf;
  if (hasRec) $('lockRecovery').onclick = showVaultRecovery;
  $('lockVaultWipe').onclick = showVaultOrphan;
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    err('');
    try {
      const pin = hasPinWrap ? digits('lockPin') : '';
      const pw = hasPw ? $('lockPw').value : '';
      if (pin) {
        if (!validPin(pin)) return err('PIN должен состоять из 4–6 цифр');
        await unlockWithPin(pin);
      } else if (pw) {
        await unlockWithPassword(pw);
      } else if (hasPinWrap) {
        return err('Введите PIN');
      } else if (hasPw) {
        return err('Введите пароль');
      } else {
        return err('Нет настроенного способа. Используйте код восстановления.');
      }
      await afterVaultUnlock();
    } catch (ex) {
      err(ex.message || 'Неверный секрет');
      if ($('lockPin')) $('lockPin').value = '';
      if ($('lockPw')) $('lockPw').value = '';
    }
  };
}

async function tryVaultPrf() {
  err('');
  authBusy = true;
  try {
    await unlockWithPrf();
    await afterVaultUnlock();
  } catch (ex) {
    err(ex.message || 'Не получилось. Введите PIN или пароль');
  } finally { authBusy = false; }
}

function showVaultRecovery() {
  sheet('vault-recovery', 'Код восстановления', `
    ${note('Вставьте сохранённый код восстановления. После входа смените способ разблокировки при необходимости.')}
    <form class="lock-form" id="lockForm" novalidate>
      <label class="pin-lbl" for="lockRec">Код</label>
      <input class="pin-in" id="lockRec" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" autofocus>
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="primary lock-go">Открыть</button>
    </form>
    <button type="button" class="link-btn" id="lockRecBack">Назад</button>`);
  $('lockRecBack').onclick = showVaultEnter;
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    try {
      await unlockWithRecovery($('lockRec').value.trim());
      await afterVaultUnlock();
    } catch (ex) {
      err(ex.message || 'Неверный код');
    }
  };
}

function showVaultOrphan() {
  sheet('vault-orphan', 'Нет доступа к данным', `
    ${note(`Зашифрованные данные есть, но ключ недоступен. Можно стереть их на этом устройстве${cloud.session ? ' (облачная копия останется, пока не разблокируете на другом устройстве)' : ''}.`)}
    <button type="button" class="del-export" id="lockExport"><svg class="ic" viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>Сначала скачать копию (если уже открыто)</button>
    <form class="lock-form" id="lockForm" novalidate>
      <label class="del-label" for="lockWord">Чтобы подтвердить, введите слово <b>${WIPE_WORD}</b></label>
      <input type="text" id="lockWord" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="danger-fill del-go">Стереть зашифрованные данные</button>
    </form>
    <button type="button" class="link-btn" id="lockOrphanBack" ${vaultEnabled() ? '' : 'hidden'}>Назад</button>`);
  $('lockExport').onclick = () => { if (hasDek()) exportData(); else toast('Сначала разблокируйте данные', null, ''); };
  if ($('lockOrphanBack')) $('lockOrphanBack').onclick = showVaultEnter;
  $('lockForm').onsubmit = e => {
    e.preventDefault();
    if ($('lockWord').value.trim().toUpperCase() !== WIPE_WORD) return err(`Введите слово ${WIPE_WORD}`);
    try { localStorage.removeItem(LOCK_STORE); } catch {}
    disableVault();
    setState({ habits: [], categories: [], log: {}, logAt: {}, skip: {}, notes: {}, goals: [], tasks: [], taskLists: [], taskFilters: [] });
    disableVaultPersist();
    closeOverlay($('lockOv'));
    render();
    toast('Зашифрованные данные стёрты на этом устройстве', null, '');
  };
}

function showVaultEnable() {
  sheet('vault-enable', 'Шифрование данных', `
    ${note('Все данные на устройстве и в облаке будут храниться в зашифрованном виде. Выберите хотя бы один способ разблокировки. Код восстановления выдадим в конце — сохраните его.')}
    <form class="lock-form" id="lockForm" novalidate>
      <label class="del-check"><input type="checkbox" id="vPin" checked><span>PIN (4–6 цифр)</span></label>
      <label class="del-check"><input type="checkbox" id="vPw"><span>Пароль</span></label>
      <label class="del-check"><input type="checkbox" id="vPrf"><span>${esc(FACE)} на этом устройстве</span></label>
      <div id="vPinFields">${pinField('lockPin', 'PIN', true)}${pinField('lockPin2', 'Повторите PIN')}</div>
      <div id="vPwFields" hidden>
        <label class="pin-lbl" for="lockPw">Пароль</label>
        <input class="pin-in" id="lockPw" type="password" autocomplete="new-password" spellcheck="false">
        <label class="pin-lbl" for="lockPw2">Повторите пароль</label>
        <input class="pin-in" id="lockPw2" type="password" autocomplete="new-password" spellcheck="false">
      </div>
      <p class="lock-hint">Короткий PIN удобен, но слабее длинного пароля. Для смены устройства нужен пароль или код восстановления.</p>
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <div class="form-actions"><button type="button" id="vaultEnableNo">Отмена</button><button type="submit" class="primary">Включить</button></div>
    </form>`);
  const syncFields = () => {
    $('vPinFields').hidden = !$('vPin').checked;
    $('vPwFields').hidden = !$('vPw').checked;
  };
  $('vPin').onchange = syncFields;
  $('vPw').onchange = syncFields;
  faceAvailable().then(ok => { if (!ok) { $('vPrf').closest('label').hidden = true; $('vPrf').checked = false; } });
  $('vaultEnableNo').onclick = () => { if (unlocked) openLockSettings(); else closeOverlay($('lockOv')); };
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    err('');
    const usePin = $('vPin').checked, usePw = $('vPw').checked, usePrf = $('vPrf').checked;
    if (!usePin && !usePw && !usePrf) return err('Выберите хотя бы один способ');
    let pin, password;
    if (usePin) {
      pin = digits('lockPin');
      if (!validPin(pin)) return err('PIN должен состоять из 4–6 цифр');
      if (pin !== digits('lockPin2')) return err('PIN не совпадает');
    }
    if (usePw) {
      password = $('lockPw').value;
      if (!password || password.length < 8) return err('Пароль — не короче 8 символов');
      if (password !== $('lockPw2').value) return err('Пароль не совпадает');
    }
    try {
      authBusy = true;
      const wraps = ['recovery'];
      if (usePin) wraps.unshift('pin');
      if (usePw) wraps.push('password');
      const res = await enableVault({ pin, password, wraps });
      if (usePin) await setPin(pin);
      if (usePrf) await addPrfWrap();
      await enableVaultPersist();
      setUnlocked(true);
      showBar();
      bumpIdle();
      showVaultRecoveryReveal(res.recoverySecret);
      return;
    } catch (ex) {
      err(ex.message || 'Не удалось включить шифрование');
      authBusy = false;
    }
  };
}

function showVaultRecoveryReveal(secret) {
  authBusy = true;
  sheet('vault-reveal', 'Сохраните код восстановления', `
    ${note('Этот код показывают один раз. Без него при утере PIN/пароля данные не восстановить.')}
    <p class="pin-in" id="vaultRecShow" style="user-select:all;word-break:break-all">${esc(secret || '')}</p>
    <div class="form-actions"><button type="button" class="primary" id="vaultRecCopy">Скопировать</button></div>
    <label class="del-check"><input type="checkbox" id="vaultRecOk"><span>Я сохранил код в надёжном месте</span></label>
    <p class="lock-err" id="lockErr" role="alert" hidden></p>
    <button type="button" class="primary lock-go" id="vaultRecDone" disabled>Готово</button>`);
  const done = $('vaultRecDone'), box = $('vaultRecOk');
  box.onchange = () => { done.disabled = !box.checked; };
  $('vaultRecCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(secret || ''); toast('Скопировано', null, ''); } catch { toast('Скопируйте код вручную', null, ''); }
  };
  done.onclick = () => {
    if (!box.checked) return err('Подтвердите, что сохранили код');
    authBusy = false;
    closeOverlay($('lockOv'));
    render();
    toast('Шифрование включено', null, '');
  };
}

function showVaultAddPassword() {
  sheet('vault-add-pw', 'Добавить пароль', `
    <form class="lock-form" id="lockForm" novalidate>
      <label class="pin-lbl" for="lockPw">Пароль</label>
      <input class="pin-in" id="lockPw" type="password" autocomplete="new-password" spellcheck="false" autofocus>
      <label class="pin-lbl" for="lockPw2">Повторите пароль</label>
      <input class="pin-in" id="lockPw2" type="password" autocomplete="new-password" spellcheck="false">
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <div class="form-actions"><button type="button" id="vaultPwNo">Отмена</button><button type="submit" class="primary">Сохранить</button></div>
    </form>`);
  $('vaultPwNo').onclick = openLockSettings;
  $('lockForm').onsubmit = async e => {
    e.preventDefault();
    const a = $('lockPw').value, b = $('lockPw2').value;
    if (!a || a.length < 8) return err('Пароль — не короче 8 символов');
    if (a !== b) return err('Пароль не совпадает');
    try {
      await addPasswordWrap(a);
      toast('Пароль добавлен', null, '');
      openLockSettings();
    } catch (ex) { err(ex.message || 'Не удалось'); }
  };
}

async function showVaultDisable() {
  const ok = await askConfirm('Отключить шифрование?', 'Данные снова будут храниться открытым текстом на устройстве и в облаке.', 'Отключить');
  if (!ok) return openLockSettings();
  try {
    await flushVaultSave();
    disableVault();
    disableVaultPersist();
    toast('Шифрование отключено', null, '');
    closeOverlay($('lockOv'));
    render();
  } catch (ex) {
    err(ex.message || 'Не удалось отключить');
  }
}

function showOff() {
  sheet('off', 'Отключить личные привычки?', `
    ${note(`PIN и ${FACE} будут отключены на этом устройстве. Что сделать с личными привычками?`)}
    <form class="lock-form" id="lockForm">
      <label class="del-check"><input type="radio" name="lockOffWhat" value="keep" checked><span>Сделать обычными</span></label>
      <label class="del-check"><input type="radio" name="lockOffWhat" value="drop"><span>Удалить вместе с историей</span></label>
      <div class="form-actions"><button type="button" id="lockOffNo">Отмена</button><button type="submit" class="danger-fill">Отключить</button></div>
    </form>`);
  $('lockOffNo').onclick = openLockSettings;
  $('lockForm').onsubmit = e => {
    e.preventDefault();
    const drop = $('lockForm').lockOffWhat.value === 'drop';
    dropPrivate(drop);
    try { localStorage.removeItem(LOCK_STORE); } catch {}
    lockNow();
    toast(drop ? 'Личные привычки удалены' : 'Личные привычки стали обычными', null, '');
  };
}

$('lockOv')._guard = () => {
  if (lockMode === 'vault-reveal') return false; // must confirm recovery saved
  setTimeout(() => { if (!$('lockOv')._shown) { clearBody(); authBusy = false; } }, 400);
  return true;
};
