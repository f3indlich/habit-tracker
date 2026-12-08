import { NS } from './core.js?v=1.1l';
import { b64, unb64, PIN_ITER, readLock, writeLock } from './privacy.js?v=1.1l';

export let dek = null;
export const hasDek = () => !!dek;
export function clearDek() { dek = null; }

/** Device session: keep DEK across soft restarts until hard lock. */
export const VAULT_SESSION = NS + '-vault-session';
export function clearDekSession() {
  try { localStorage.removeItem(VAULT_SESSION); } catch {}
}
export async function persistDekSession() {
  if (!dek) return;
  try {
    localStorage.setItem(VAULT_SESSION, b64(await exportDekRaw(dek)));
  } catch {}
}
export async function restoreDekSession() {
  let raw;
  try { raw = localStorage.getItem(VAULT_SESSION); } catch { return false; }
  if (!raw) return false;
  try {
    dek = await importDekRaw(unb64(raw));
    return true;
  } catch {
    clearDekSession();
    return false;
  }
}
async function setDek(key) {
  dek = key;
  await persistDekSession();
}

export const SEALED_META = 'sealed';

export const isSealed = raw => !!(raw && raw.sealed === true && raw.v === 1 && raw.iv && raw.ct);

export function vaultEnabled(rec = readLock()) {
  return !!(rec.vault && Array.isArray(rec.vault.wraps) && rec.vault.wraps.length);
}

export function vaultKinds(rec = readLock()) {
  return vaultEnabled(rec) ? [...new Set(rec.vault.wraps.map(w => w.kind))] : [];
}

const b64url = buf => {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

export function makeRecoverySecret() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

function recoverySecretDefault() {
  return b64url(crypto.getRandomValues(new Uint8Array(24)));
}

async function deriveWrapKey(secret, salt, iter = PIN_ITER) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateDek() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function exportDekRaw(dekKey) {
  return new Uint8Array(await crypto.subtle.exportKey('raw', dekKey));
}

async function importDekRaw(raw) {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapDek(dekKey, secret, kind) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iter = PIN_ITER;
  const wrapKey = await deriveWrapKey(secret, salt, iter);
  const raw = await exportDekRaw(dekKey);
  const wrapIv = crypto.getRandomValues(new Uint8Array(12));
  const wrapCt = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wrapIv }, wrapKey, raw);
  return { kind, salt: b64(salt), iter, wrapIv: b64(wrapIv), wrapCt: b64(wrapCt) };
}

export async function unwrapDek(wrap, secret) {
  if (wrap?.kind === 'prf') throw new Error('Для PRF используйте unlockWithPrf');
  const salt = unb64(wrap.salt);
  const iter = wrap.iter || PIN_ITER;
  const wrapKey = await deriveWrapKey(secret, salt, iter);
  const wrapIv = unb64(wrap.wrapIv);
  const wrapCt = unb64(wrap.wrapCt);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: wrapIv }, wrapKey, wrapCt);
    return importDekRaw(new Uint8Array(plain));
  } catch {
    throw new Error('Неверный секрет разблокировки');
  }
}

export async function sealState(stateObj, dekKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const pt = new TextEncoder().encode(JSON.stringify(stateObj));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dekKey, pt);
  const out = { sealed: true, v: 1, iv: b64(iv), ct: b64(ct) };
  // Public wrap metadata travels with the blob so another device can unwrap with password/recovery.
  const wraps = readLock().vault?.wraps;
  if (Array.isArray(wraps) && wraps.length) out.wraps = wraps;
  return out;
}

/** If sealed blob carries wraps and local vault meta is missing — install them. */
export function adoptVaultMetaFromSealed(raw) {
  if (!isSealed(raw) || !Array.isArray(raw.wraps) || !raw.wraps.length) return false;
  if (vaultEnabled()) return false;
  persistVaultMeta({ v: 1, wraps: raw.wraps });
  return true;
}

export async function unsealState(sealed, dekKey) {
  if (!isSealed(sealed)) throw new Error('Данные не в запечатанном формате');
  const iv = unb64(sealed.iv);
  const ct = unb64(sealed.ct);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, dekKey, ct);
    return JSON.parse(new TextDecoder().decode(pt));
  } catch {
    throw new Error('Не удалось расшифровать состояние');
  }
}

export function persistVaultMeta(vault) {
  const rec = readLock();
  rec.vault = vault;
  writeLock(rec);
}

function resolveEnableKinds({ pin, password, recoverySecret, wraps }) {
  let kinds = Array.isArray(wraps) && wraps.length ? [...wraps] : [];
  if (!kinds.length) {
    if (pin) kinds.push('pin');
    if (password) kinds.push('password');
    if (recoverySecret != null) kinds.push('recovery');
  }
  return kinds;
}

export async function enableVault({ pin, password, recoverySecret, wraps } = {}) {
  const kinds = resolveEnableKinds({ pin, password, recoverySecret, wraps });
  if (!kinds.length) throw new Error('Нужен хотя бы один способ разблокировки');

  const built = [];
  let outRecovery = null;

  const dekKey = await generateDek();

  for (const kind of kinds) {
    if (kind === 'pin') {
      if (!pin) throw new Error('PIN не указан');
      built.push(await wrapDek(dekKey, pin, 'pin'));
    } else if (kind === 'password') {
      if (!password) throw new Error('Пароль не указан');
      built.push(await wrapDek(dekKey, password, 'password'));
    } else if (kind === 'recovery') {
      const sec = recoverySecret ?? recoverySecretDefault();
      if (recoverySecret == null) outRecovery = sec;
      built.push(await wrapDek(dekKey, sec, 'recovery'));
    } else {
      throw new Error(`Неизвестный способ обёртки: ${kind}`);
    }
  }

  persistVaultMeta({ v: 1, wraps: built });
  await setDek(dekKey);
  return outRecovery ? { recoverySecret: outRecovery } : {};
}

async function unlockWithKind(kind, secret) {
  const rec = readLock();
  if (!vaultEnabled(rec)) throw new Error('Шифрование не включено');
  const wrap = rec.vault.wraps.find(w => w.kind === kind);
  if (!wrap) throw new Error('Этот способ разблокировки не настроен');
  await setDek(await unwrapDek(wrap, secret));
}

export async function unlockWithPin(pin) {
  if (!pin) throw new Error('PIN не указан');
  await unlockWithKind('pin', pin);
}

export async function unlockWithPassword(password) {
  if (!password) throw new Error('Пароль не указан');
  await unlockWithKind('password', password);
}

export async function unlockWithRecovery(secret) {
  if (!secret) throw new Error('Код восстановления не указан');
  await unlockWithKind('recovery', secret);
}

export async function rewrapPin(newPin) {
  if (!newPin) throw new Error('PIN не указан');
  if (!dek) throw new Error('Сначала разблокируйте хранилище');
  const rec = readLock();
  if (!vaultEnabled(rec)) throw new Error('Шифрование не включено');
  const others = rec.vault.wraps.filter(w => w.kind !== 'pin');
  const pinWrap = await wrapDek(dek, newPin, 'pin');
  persistVaultMeta({ v: 1, wraps: [...others, pinWrap] });
}

export async function addPasswordWrap(password) {
  if (!password) throw new Error('Пароль не указан');
  if (!dek) throw new Error('Сначала разблокируйте хранилище');
  const rec = readLock();
  if (!vaultEnabled(rec)) throw new Error('Шифрование не включено');
  const others = rec.vault.wraps.filter(w => w.kind !== 'password');
  const pwWrap = await wrapDek(dek, password, 'password');
  persistVaultMeta({ v: 1, wraps: [...others, pwWrap] });
}

export function disableVault() {
  const rec = readLock();
  delete rec.vault;
  writeLock(rec);
  clearDek();
  clearDekSession();
}

function rpId() {
  return globalThis.location?.hostname || 'localhost';
}

async function assertPrfAvailable() {
  if (typeof PublicKeyCredential === 'undefined') {
    throw new Error('PRF недоступен на этом устройстве');
  }
  if (PublicKeyCredential.getClientCapabilities) {
    const caps = await PublicKeyCredential.getClientCapabilities();
    if (caps?.['extension:prf'] !== true) {
      throw new Error('PRF недоступен на этом устройстве');
    }
  }
}

function prfResultFirst(ext) {
  const first = ext?.results?.first;
  if (!first) return null;
  return first instanceof ArrayBuffer ? new Uint8Array(first) : new Uint8Array(first);
}

async function wrapDekWithPrf(dekKey, prfBytes, prfFirst, credId) {
  const key = await crypto.subtle.importKey('raw', prfBytes, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const raw = await exportDekRaw(dekKey);
  const wrapIv = crypto.getRandomValues(new Uint8Array(12));
  const wrapCt = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wrapIv }, key, raw);
  return {
    kind: 'prf',
    salt: b64(prfFirst),
    iter: 0,
    wrapIv: b64(wrapIv),
    wrapCt: b64(wrapCt),
    credId
  };
}

async function unwrapDekFromPrf(wrap, prfBytes) {
  const key = await crypto.subtle.importKey('raw', prfBytes, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const wrapIv = unb64(wrap.wrapIv);
  const wrapCt = unb64(wrap.wrapCt);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: wrapIv }, key, wrapCt);
    return importDekRaw(new Uint8Array(plain));
  } catch {
    throw new Error('Не удалось разблокировать ключ PRF');
  }
}

export async function addPrfWrap() {
  if (!dek) throw new Error('Сначала разблокируйте хранилище');
  const rec = readLock();
  if (!vaultEnabled(rec)) throw new Error('Шифрование не включено');
  await assertPrfAvailable();

  const prfFirst = crypto.getRandomValues(new Uint8Array(32));
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Habit Tracker', id: rpId() },
      user: { id: userId, name: 'vault', displayName: 'Vault' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
      extensions: { prf: { eval: { first: prfFirst } } }
    }
  });

  if (!(cred instanceof PublicKeyCredential)) {
    throw new Error('PRF недоступен на этом устройстве');
  }

  const prfOut = prfResultFirst(cred.getClientExtensionResults()?.prf);
  if (!prfOut || prfOut.length < 32) {
    throw new Error('PRF недоступен на этом устройстве');
  }

  const credId = b64(cred.rawId);
  const prfWrap = await wrapDekWithPrf(dek, prfOut, prfFirst, credId);
  const others = rec.vault.wraps.filter(w => w.kind !== 'prf');
  persistVaultMeta({ v: 1, wraps: [...others, prfWrap] });
}

export async function unlockWithPrf() {
  const rec = readLock();
  if (!vaultEnabled(rec)) throw new Error('Шифрование не включено');
  const wrap = rec.vault.wraps.find(w => w.kind === 'prf');
  if (!wrap?.credId) throw new Error('PRF не настроен');
  await assertPrfAvailable();

  const prfFirst = unb64(wrap.salt);
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const allowCredentials = [{ type: 'public-key', id: unb64(wrap.credId) }];

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: rpId(),
      allowCredentials,
      userVerification: 'required',
      extensions: { prf: { eval: { first: prfFirst } } }
    }
  });

  if (!(assertion instanceof PublicKeyCredential)) {
    throw new Error('PRF недоступен на этом устройстве');
  }

  const prfOut = prfResultFirst(assertion.getClientExtensionResults()?.prf);
  if (!prfOut) throw new Error('PRF недоступен на этом устройстве');

  await setDek(await unwrapDekFromPrf(wrap, prfOut));
}