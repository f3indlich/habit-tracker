import { $, esc, getPref, isIOS, NS, setPref } from './core.js?v=1.2a';
import { IC } from './icons.js?v=1.2a';
import { dropCopies, findHabit, markVaultLocked, openVaultSession, retireVaultToPlaintext, save, sealedPending, state, vaultLocked, wipeLocalSealedOnly } from './storage.js?v=1.2a';
import { closeMenu, closeOverlay, openOverlay, shownOverlays, toast } from './ui.js?v=1.2a';
import { purgePrivate, render } from './render.js?v=1.2a';
import { editingId, form, syncPrivRow } from './form.js?v=1.2a';
import { day, hist, setHist } from './history.js?v=1.2a';
import { exportData } from './settings.js?v=1.2a';
import { goalsLocked } from './goalsui.js?v=1.2a';
import { tasksLocked } from './taskform.js?v=1.2a';
import { cloud, cloudPull } from './sync.js?v=1.2a';
import { flushPendingDone } from './push.js?v=1.2a';
import { addLongPress, b64, hasPin, IDLE_MS, isPrivate, LOCK_STORE, lockWait, readLock, setPin, setUnlocked, stripPrivate, tryPin, unb64, unlocked, validPin, writeLock } from './privacy.js?v=1.2a';
import { clearDek, clearDekSession, hasDek, isSealed, unlockWithPassword, unlockWithPin, unlockWithPrf, unlockWithRecovery, vaultEnabled, vaultKinds } from './vault.js?v=1.2a';

export const PRIV_BG_STORE = NS + '-priv-bg';
export const privBgOn = () => getPref(PRIV_BG_STORE, '') === '1';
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
  answerUnlock(true);
}
let unlockWaiter = null;
const answerUnlock = v => { const res = unlockWaiter; unlockWaiter = null; res?.(v); };
/** Asks for the PIN. Resolves to false when the user closes the sheet. */
export function unlockFirst() {
  if (unlocked) return Promise.resolve(true);
  answerUnlock(false);
  openLock();
  return new Promise(res => { unlockWaiter = res; });
}

function stateHasUserData() {
  return !!(state.habits?.length || state.tasks?.length || state.goals?.length
    || state.taskLists?.length || Object.keys(state.log || {}).length
    || Object.keys(state.notes || {}).length);
}

async function afterVaultUnlock() {
  try {
    await openVaultSession();
    // New device may only have wraps — pull sealed cloud before retiring.
    if (cloud.session) {
      try { await cloudPull(); } catch (e) { console.warn('vault unlock pull', e); }
      if (isSealed(sealedPending) && hasDek()) await openVaultSession();
    }
  } catch (ex) {
    clearDek();
    err(ex.message || 'Не удалось расшифровать данные');
    return;
  }
  // Never retire an empty shell over the only sealed copy.
  if (!stateHasUserData() && isSealed(sealedPending)) {
    clearDek();
    clearDekSession();
    markVaultLocked();
    err('Не удалось загрузить зашифрованные данные. Проверьте интернет и попробуйте снова.');
    return;
  }
  retireVaultToPlaintext();
  setUnlocked(true);
  showBar();
  bumpIdle();
  closeOverlay($('lockOv'));
  render();
  toast('Шифрование отключено — напоминания снова могут приходить', null, '');
  flushPendingDone();
}

function vaultNeedsUnlock() {
  return (vaultEnabled() || isSealed(sealedPending) || vaultLocked) && !hasDek();
}

/** UI-lock only: hide private, keep DEK in RAM (disk stays sealed via flush). */
export function lockNow() {
  clearTimeout(idleTimer);
  const was = unlocked;
  setUnlocked(false);
  answerUnlock(false);
  scrub();
  purgePrivate();
  privBar?.remove();
  privBar = null;
  if (was) render();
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
  if (privBgOn() && unlocked) lockNow();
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

const PIN_LOST = 'PIN не сохранён: на устройстве нет места или сохранение запрещено';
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
    if (!await setPin(a)) return err(PIN_LOST);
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
    if (!writeLock(rec)) throw new Error(PIN_LOST);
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
    ${note(`PIN нельзя восстановить. Единственный способ — стереть всё личное: привычки, цели и задачи${cloud.session ? '. Вы вошли в аккаунт, поэтому они будут удалены и из облака, и со всех устройств' : ' на этом устройстве'}. Обычные записи не пострадают.`)}
    <button type="button" class="del-export" id="lockExport"><svg class="ic" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 19v1h16v-1"/></svg>Сначала скачать копию без личного</button>
    <form class="lock-form" id="lockForm" novalidate>
      <label class="del-label" for="lockWord">Чтобы подтвердить, введите слово <b>${WIPE_WORD}</b></label>
      <input type="text" id="lockWord" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <p class="lock-err" id="lockErr" role="alert" hidden></p>
      <button type="submit" class="danger-fill del-go">Стереть всё личное</button>
    </form>`);
  $('lockExport').onclick = () => exportData('open');
  $('lockForm').onsubmit = e => {
    e.preventDefault();
    if ($('lockWord').value.trim().toUpperCase() !== WIPE_WORD) return err(`Введите слово ${WIPE_WORD}`);
    dropPrivate(true);
    try { localStorage.removeItem(LOCK_STORE); } catch {}
    lockNow();
    toast('Личные записи стёрты, PIN сброшен', null, '');
  };
}

function dropPrivate(remove) {
  if (remove) {
    dropCopies();
    stripPrivate(state);
  } else {
    state.habits.forEach(h => { delete h.private; });
    for (const x of [...state.goals || [], ...state.tasks || []]) if (isPrivate(x)) { delete x.private; x.updatedAt = Date.now(); }
  }
  save();
}

export function openLockSettings() {
  if (!unlocked && !(vaultEnabled() && hasDek())) return;
  if (vaultEnabled() && hasDek()) {
    retireVaultToPlaintext();
    render();
    toast('Шифрование отключено — напоминания снова могут приходить', null, '');
  }
  const rec = readLock();
  sheet('settings', 'Личные записи', `
    <div class="set-card">
      <button type="button" class="set-row" id="lockBg"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b id="lockBgLbl">Закрывать личное, когда ухожу из приложения</b></span>
        <span class="switch" role="switch" aria-checked="${privBgOn()}" aria-labelledby="lockBgLbl"><span></span></span></button>
      <button type="button" class="set-row" id="lockChange"><span class="set-ic">${IC.lock}</span><span class="set-txt"><b>Сменить PIN</b></span></button>
      <button type="button" class="set-row" id="lockFaceRow" hidden><span class="set-ic">${IC.face}</span><span class="set-txt"><b>${esc(FACE[0].toUpperCase() + FACE.slice(1))}</b></span>
        <span class="switch" role="switch" aria-checked="${!!rec.cred}"><span></span></span></button>
      <button type="button" class="set-row danger" id="lockOff"><span class="set-ic">${IC.trash.replace(' del-ic', '')}</span><span class="set-txt"><b>Отключить личные записи</b></span></button>
    </div>
    <p class="lock-err" id="lockErr" role="alert" hidden></p>`);
  faceAvailable().then(ok => {
    if (ok && $('lockFaceRow')) $('lockFaceRow').hidden = false;
  });
  $('lockBg').onclick = () => {
    setPref(PRIV_BG_STORE, privBgOn() ? '' : '1');
    $('lockBg').querySelector('.switch').setAttribute('aria-checked', privBgOn());
  };
  $('lockChange').onclick = showChange;
  if ($('lockFaceRow')) $('lockFaceRow').onclick = async () => {
    const r = readLock();
    if (r.cred) { delete r.cred; writeLock(r); }
    else await enableFace();
    $('lockFaceRow')?.querySelector('.switch').setAttribute('aria-checked', !!readLock().cred);
  };
  if ($('lockOff')) $('lockOff').onclick = showOff;
}

/** One-shot: unlock legacy sealed data and turn vault off. */
export function openVaultSetup() {
  if (!vaultEnabled() && !isSealed(sealedPending) && !vaultLocked) {
    return toast('Шифрование больше не используется', null, '');
  }
  if (hasDek()) {
    retireVaultToPlaintext();
    render();
    toast('Шифрование отключено — напоминания снова могут приходить', null, '');
    return;
  }
  openLock();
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
    if (!await setPin(a)) return err(PIN_LOST);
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
    ${note('Раньше данные были зашифрованы. После ввода PIN или пароля шифрование отключится, и напоминания снова смогут приходить.')}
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
    ${note('Вставьте сохранённый код восстановления. После входа шифрование отключится.')}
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
    <button type="button" class="del-export" id="lockExport"><svg class="ic" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 19v1h16v-1"/></svg>Сначала скачать копию (если уже открыто)</button>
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
    wipeLocalSealedOnly();
    closeOverlay($('lockOv'));
    render();
    toast('Зашифрованные данные стёрты на этом устройстве', null, '');
  };
}

function showOff() {
  sheet('off', 'Отключить личные записи?', `
    ${note(`PIN и ${FACE} будут отключены на этом устройстве. Что сделать с личными привычками, целями и задачами?`)}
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
    toast(drop ? 'Личные записи удалены' : 'Личные записи стали обычными', null, '');
  };
}

$('vaultBanner')?.addEventListener('click', () => openVaultSetup());
$('lockOv')._guard = () => {
  setTimeout(() => { if (!$('lockOv')._shown) { clearBody(); authBusy = false; answerUnlock(false); } }, 400);
  return true;
};
