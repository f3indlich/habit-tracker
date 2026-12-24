import { $, isIOS, isStandalone, NS, PRIVACY_EMAIL, TEST_MODE } from './core.js?v=1.2b';
import { adoptSealed, clearSealedPending, dropCopies, findHabit, hasData, normalize, retireVaultToPlaintext, save, sealedPending, setState, state, vaultLocked, writePrefsToLocal } from './storage.js?v=1.2b';
import { askConfirm, closeConfirm, closeOverlay, openOverlay, toast } from './ui.js?v=1.2b';
import { render, renderGlance } from './render.js?v=1.2b';
import { hist, renderHistory, setHist } from './history.js?v=1.2b';
import { pushDisable, pushForget, pushRefresh, renderPush } from './push.js?v=1.2b';
import { lockNow } from './lock.js?v=1.2b';
import { exportData } from './settings.js?v=1.2b';
import { mergeGoals as mergeGoalList, mergeOrder, same } from './goals.js?v=1.2b';
import { mergeTaskFilters, mergeTaskLists, mergeTasks } from './tasks.js?v=1.2b';
import { clearDek, dek, disableVault, hasDek, isSealed, unsealState, vaultEnabled } from './vault.js?v=1.2b';
import { paintUnsynced } from './tasksync.js?v=1.2b';

let prefsApplier = null;
export const onPrefsApplied = fn => { prefsApplier = fn; };
export const cloudCfg = { ...(window.HABIT_CONFIG || {}) };
cloudCfg.supabaseUrl = String(cloudCfg.supabaseUrl || '').trim().replace(/\/(rest|auth|realtime|storage)\/v\d+\/?.*$/, '').replace(/\/+$/, '');
cloudCfg.supabaseKey = String(cloudCfg.supabaseKey || '').trim();
cloudCfg.vapidPublicKey = String(cloudCfg.vapidPublicKey || '').trim();
export const cloud = {
  enabled: !TEST_MODE && /^https:\/\/[^/]+\.supabase\.(co|in)\/?$/.test(cloudCfg.supabaseUrl || '') && (cloudCfg.supabaseKey || '').length > 20,
  sb: null, session: null, channel: null,
  status: 'off',
  lastSync: null, error: '',
  pushing: false, again: false, timer: null, applying: false, sizeWarned: false, deleting: false, asking: false, goneWarned: false, stuck: false, tried: false,
};
export const SIZE_TOAST = 'Данные не помещаются в облако. Всё сохранено на устройстве — удалите старые заметки или архивные привычки.';
export const SIZE_STATUS = 'Не синхронизировано: данных слишком много';
export const isSizeError = e => !!e && (String(e.code) === '23514' || e.status === 400)
  && /habit_data_size_limit/.test([e.message, e.details, e.hint].join(' '));
export const BASE_STORE = NS + '-sync-base';
export const OWNER_STORE = NS + '-owner';
export const GONE_TOAST = 'Аккаунт был удалён. Данные на этом устройстве сохранены, синхронизация выключена.';
export const OFFLINE_TEXT = 'Нужно подключение к интернету';
export const delFailText = () => 'Не удалось удалить аккаунт. Попробуйте ещё раз' + (PRIVACY_EMAIL ? ' или напишите на ' + PRIVACY_EMAIL : '');
export const emailMatches = (input, email) => { const a = String(input ?? '').trim().toLowerCase(); return !!a && a === String(email ?? '').trim().toLowerCase(); };
export const isAccountGone = e => !!e && (e.code === 'user_not_found' || String(e.code) === '23503' || /User from sub claim in JWT does not exist/i.test(e.message || ''));

export function syncErrorText(e) {
  const m = e?.message || String(e), code = e?.code || e?.status;
  if (/failed to fetch|load failed|networkerror|network request failed/i.test(m)) return 'Облако не отвечает. Приложение повторит попытку само';
  if (e?.status === 401 || code === 'PGRST301' || /jwt/i.test(m)) return 'Вход устарел. Выйдите из аккаунта и войдите снова';
  if (m === 'sync conflict') return 'Данные сейчас меняются на другом устройстве. Приложение повторит попытку само';
  if (/[а-яё]/i.test(m)) return m;
  return `Облако вернуло ошибку${code ? ' ' + code : ''}. Приложение повторит попытку само`;
}

export const emptyState = () => ({ habits: [], categories: [], log: {}, logAt: {}, skip: {}, notes: {}, goals: [], tasks: [], taskLists: [], taskFilters: [], prefs: {} });
/** Holds the merge base when the device has no room for it, so that sync does not get stuck. */
let baseMem = null;
export const heldBase = () => baseMem;
export function forgetBase() {
  baseMem = null;
  try { localStorage.removeItem(BASE_STORE); } catch {}
}
export function loadBase() {
  if (baseMem && baseMem.uid === cloud.session?.user.id) return baseMem;
  try { const b = JSON.parse(localStorage.getItem(BASE_STORE)); if (b && b.uid === cloud.session?.user.id) return b; } catch {}
  return { uid: cloud.session?.user.id, version: null, data: null };
}
export function saveBase(version, data) {
  const base = { uid: cloud.session.user.id, version, data: JSON.parse(JSON.stringify(data)) };
  try { localStorage.setItem(BASE_STORE, JSON.stringify(base)); baseMem = null; } catch { baseMem = base; }
}

export function mergeStates(base, local, remote) {
  base = base || emptyState();
  const mergeList = (B, L, R) => {
    const bm = new Map(B.map(x => [x.id, x])), lm = new Map(L.map(x => [x.id, x])), rm = new Map(R.map(x => [x.id, x]));
    const pick = id => {
      const b = bm.get(id), l = lm.get(id), r = rm.get(id);
      return same(l, b) ? r : same(r, b) ? l : l || r; // An edit beats a deletion on either side.
    };
    return mergeOrder(B, L, R).map(pick).filter(Boolean);
  };
  const byId = list => new Map((list || []).map(h => [h.id, h]));
  const bh = byId(base.habits), lh = byId(local.habits), rh = byId(remote.habits);
  // A habit deleted on one side but kept thanks to an edit takes its history from the side that has it.
  const onlyL = id => bh.has(id) && lh.has(id) && !rh.has(id) && !same(lh.get(id), bh.get(id));
  const onlyR = id => bh.has(id) && rh.has(id) && !lh.has(id) && !same(rh.get(id), bh.get(id));
  const mergeDays = (B, L, R) => {
    const out = {};
    for (const day of new Set([...Object.keys(B), ...Object.keys(L), ...Object.keys(R)])) {
      const b = B[day] || {}, l = L[day] || {}, r = R[day] || {};
      for (const id of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
        const v = onlyL(id) ? l[id] : onlyR(id) ? r[id] : JSON.stringify(l[id]) !== JSON.stringify(b[id]) ? l[id] : r[id];
        if (v && !(Array.isArray(v) && !v.length)) (out[day] ??= {})[id] = v;
      }
    }
    return out;
  };
  const goalsOf = h => Object.fromEntries((Array.isArray(h?.goals) ? h.goals : []).map(g => [g.until, g]));
  const mergeGoals = h => {
    const b = goalsOf(bh.get(h.id)), l = goalsOf(lh.get(h.id)), r = goalsOf(rh.get(h.id));
    const out = [];
    for (const u of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
      const v = same(l[u], b[u]) ? r[u] : l[u];
      if (v) out.push(v);
    }
    out.sort((x, y) => x.until < y.until ? -1 : 1);
    if (out.length) return { ...h, goals: out };
    const { goals, ...rest } = h;
    return rest;
  };
  const out = {
    habits: mergeList(base.habits || [], local.habits || [], remote.habits || []).map(mergeGoals),
    categories: mergeList(base.categories || [], local.categories || [], remote.categories || []),
    log: mergeDays(base.log || {}, local.log || {}, remote.log || {}),
    logAt: mergeDays(base.logAt || {}, local.logAt || {}, remote.logAt || {}),
    skip: mergeDays(base.skip || {}, local.skip || {}, remote.skip || {}),
    notes: mergeDays(base.notes || {}, local.notes || {}, remote.notes || {}),
    profile: same(local.profile, base.profile) ? remote.profile : local.profile,
    smart: same(local.smart, base.smart) ? remote.smart : local.smart,
    goalRemind: same(local.goalRemind, base.goalRemind) ? remote.goalRemind : local.goalRemind,
    goals: mergeGoalList(base.goals, local.goals, remote.goals),
    tasks: mergeTasks(base.tasks, local.tasks, remote.tasks),
    taskLists: mergeTaskLists(base.taskLists, local.taskLists, remote.taskLists),
    taskFilters: mergeTaskFilters(base.taskFilters, local.taskFilters, remote.taskFilters),
    inboxName: same(local.inboxName, base.inboxName) ? remote.inboxName : local.inboxName,
    prefs: (() => {
      const b = base.prefs || {}, l = local.prefs || {}, r = remote.prefs || {}, out = {};
      for (const id of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
        const v = JSON.stringify(l[id]) !== JSON.stringify(b[id]) ? l[id] : r[id];
        if (typeof v === 'string' && v) out[id] = v;
      }
      return out;
    })(),
  };
  // Sections of a newer version of the app are merged as a whole.
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) if (!(k in out)) out[k] = same(local[k], base[k]) ? remote[k] : local[k];
  return out;
}

export const keepTasksFromOldApp = (raw, remote, local) => ({
  ...remote,
  ...(Array.isArray(raw?.tasks) ? {} : { tasks: local.tasks || [] }),
  ...(Array.isArray(raw?.taskLists) ? {} : { taskLists: local.taskLists || [] }),
  ...(Array.isArray(raw?.taskFilters) ? {} : { taskFilters: local.taskFilters || [] }),
});

export function applyState(next) {
  cloud.applying = true;
  setState(normalize(next));
  writePrefsToLocal(state.prefs);
  save();
  cloud.applying = false;
  prefsApplier?.();
  render();
  if (hist) { if (findHabit(hist.id)) renderHistory(); else { closeOverlay($('histOv')); setHist(null); } }
}

export function setSync(status, error = '') {
  cloud.status = status; cloud.error = error;
  if (status !== 'syncing') cloud.stuck = status === 'error' || status === 'offline';
  paintUnsynced();
  if (!$('glance').hidden) renderGlance(new Date(), status === 'syncing');
  if (status === 'ok') cloud.lastSync = new Date();
  renderAccount();
}

export function cloudQueue() {
  if (!cloud.session || cloud.applying || cloud.deleting || cloud.asking) return;
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(cloudPush, 700);
  if (cloud.status !== 'syncing') setSync('syncing');
}

async function plainFromMaybeSealed(raw) {
  if (!raw) return emptyState();
  if (isSealed(raw)) {
    if (!hasDek()) throw new Error('vault locked');
    return normalize(await unsealState(raw, dek));
  }
  return normalize(raw);
}

export async function cloudPull() {
  const uid = cloud.session.user.id;
  const { data: row, error } = await cloud.sb.from('habit_data').select('data, version').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  const base = loadBase();
  if (!row) {
    if (base.version != null) saveBase(null, null);
    return true;
  }
  if (isSealed(row.data) || vaultEnabled()) {
    // Local already plain after migration — overwrite sealed cloud, don't re-lock.
    // Disk plaintext + no sealedPending means retire already finished on this device.
    if (!hasDek() && !vaultLocked && !isSealed(sealedPending)) {
      if (vaultEnabled()) disableVault();
      // Empty local (e.g. after device-only wipe) must not push over the sealed cloud copy.
      if (!hasData()) {
        if (isSealed(row.data)) {
          adoptSealed(row.data);
          saveBase(row.version, emptyState());
        }
        return false;
      }
      return true;
    }
    if (!hasDek()) {
      if (isSealed(row.data)) {
        adoptSealed(row.data);
        // Keep merge base empty-ish; do not store sealed blob as base.data for mergeStates.
        saveBase(row.version, emptyState());
      }
      return false;
    }
    let remotePlain;
    try {
      remotePlain = await plainFromMaybeSealed(row.data);
    } catch (e) {
      console.warn('sealed pull decrypt failed', e);
      toast('Не удалось расшифровать данные из облака. Проверьте способ разблокировки на этом устройстве.', null, '');
      setSync('error', 'Не удалось расшифровать облако');
      return false;
    }
    let basePlain = emptyState();
    try { basePlain = await plainFromMaybeSealed(base.data); } catch { basePlain = emptyState(); }
    const merged = normalize(mergeStates(basePlain, state, keepTasksFromOldApp(remotePlain, remotePlain, state)));
    saveBase(row.version, remotePlain);
    if (!same(merged, state)) applyState(merged);
    retireVaultToPlaintext();
    render();
    return true;
  }
  if (row.version === base.version) return !same(state, base.data);
  const raw = { ...row.data }, remote = normalize(row.data); // normalize() changes its argument.
  const basePlain = base.data ? normalize(base.data) : emptyState();
  const bothSides = !same(state, basePlain) && !same(remote, basePlain);
  const merged = normalize(mergeStates(base.data, state, keepTasksFromOldApp(raw, remote, state)));
  saveBase(row.version, remote);
  if (!same(merged, state)) {
    if (bothSides) toast('Объединено с другим устройством', null, '');
    applyState(merged);
  }
  return !same(merged, remote);
}

export async function cloudPush() {
  if (!cloud.session || cloud.deleting || cloud.asking) return;
  if (cloud.pushing) { cloud.again = true; return; }
  cloud.pushing = true;
  setSync('syncing');
  try {
    let done = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const base = loadBase(), uid = cloud.session.user.id;
      if (vaultEnabled() && !hasDek()) {
        if (!vaultLocked && !isSealed(sealedPending)) disableVault();
        else { setSync('error', 'Сначала разблокируйте данные'); return; }
      }
      if (vaultEnabled() && hasDek()) { retireVaultToPlaintext(); render(); }
      // Sealed cloud / empty merge-base: always push plaintext after migration.
      if (base.version != null && !isSealed(base.data) && same(state, base.data)) { done = true; break; }
      const payload = JSON.parse(JSON.stringify(state));
      if (base.version == null) {
        const { error, status } = await cloud.sb.from('habit_data').insert({ user_id: uid, data: payload, version: 1 });
        if (!error) { saveBase(1, payload); done = true; break; }
        if (error.code !== '23505') throw Object.assign(error, { status });
      } else {
        const { data, error, status } = await cloud.sb.from('habit_data')
          .update({ data: payload, version: base.version + 1, updated_at: new Date().toISOString() })
          .eq('user_id', uid).eq('version', base.version).select('version');
        if (error) throw Object.assign(error, { status });
        if (data?.length) { saveBase(base.version + 1, payload); done = true; break; }
      }
      if (!(await cloudPull())) { done = true; break; }
    }
    if (!done) throw new Error('sync conflict');
    setSync('ok');
  } catch (e) {
    clearTimeout(cloud.timer);
    if (isAccountGone(e)) accountGone();
    else if (isSizeError(e)) {
      setSync('error', SIZE_STATUS);
      if (!cloud.sizeWarned) { cloud.sizeWarned = true; toast(SIZE_TOAST, null, ''); }
    } else {
      console.warn('sync failed', e);
      setSync(navigator.onLine ? 'error' : 'offline', syncErrorText(e));
      cloud.timer = setTimeout(cloudPush, navigator.onLine ? 15000 : 60000);
    }
  } finally {
    cloud.pushing = false;
    if (cloud.again) { cloud.again = false; cloudPush(); }
  }
}

export async function cloudCheck() {
  if (!cloud.session || cloud.pushing || cloud.deleting || cloud.asking || cloud.status === 'syncing') return;
  try {
    const { data: row, error } = await cloud.sb.from('habit_data').select('version').eq('user_id', cloud.session.user.id).maybeSingle();
    if (error) throw error;
    const base = loadBase();
    if (vaultEnabled() && !hasDek()) return;
    if (row?.version === base.version && same(state, base.data)) return;
  } catch (e) {
    if (isAccountGone(e)) return accountGone();
    console.warn('cloud check failed', e);
  }
  cloudSync();
}

export async function cloudSync() {
  if (!cloud.session || cloud.pushing || cloud.deleting || cloud.asking) return;
  try {
    setSync('syncing');
    if (await cloudPull()) await cloudPush(); else setSync('ok');
  } catch (e) {
    if (isAccountGone(e)) return accountGone();
    console.warn('sync failed', e);
    setSync(navigator.onLine ? 'error' : 'offline', syncErrorText(e));
    clearTimeout(cloud.timer);
    cloud.timer = setTimeout(cloudSync, navigator.onLine ? 15000 : 60000);
  }
}

/** The device holds data of another account: replace it only with the user's consent. */
async function confirmReplace() {
  const sealed = isSealed(sealedPending);
  if (!sealed && !hasData()) return true;
  for (;;) {
    const pick = await askConfirm('На устройстве данные другого аккаунта',
      `Они будут заменены данными аккаунта, в который Вы входите.${sealed ? ' Сейчас они зашифрованы: чтобы сохранить копию, отмените вход и разблокируйте их.' : ''} «Отмена» — не входить и оставить всё как было.`,
      sealed ? 'Заменить' : 'Продолжить',
      sealed ? null : { items: [{ v: 'save', label: 'Сохранить копию в файл и заменить' }, { v: 'drop', label: 'Заменить без копии' }] });
    if (pick !== 'save') return !!pick;
    if (await exportData()) return true;
  }
}
let syncRun = 0;
export async function startSync() {
  const uid = cloud.session.user.id, run = ++syncRun;
  cloud.asking = false;
  let owner = null; try { owner = localStorage.getItem(OWNER_STORE); } catch {}
  if (owner && owner !== uid) {
    clearTimeout(cloud.timer);
    cloud.asking = true;
    const yes = await confirmReplace();
    if (run !== syncRun) return;
    cloud.asking = false;
    if (!yes) {
      await cloud.sb.auth.signOut({ scope: 'local' }).catch(() => {});
      if (run === syncRun && cloud.session) { cloud.session = null; stopSync(); renderAccount(); }
      return;
    }
    dropCopies();
    forgetBase();
    if (vaultEnabled()) { clearDek(); disableVault(); }
    clearSealedPending();
    applyState(emptyState());
  }
  try { localStorage.setItem(OWNER_STORE, uid); } catch {}
  try { const { error } = await cloud.sb.auth.getUser(); if (isAccountGone(error)) return accountGone(); } catch {}
  await cloudSync();
  pushRefresh();
  cloud.channel?.unsubscribe();
  cloud.channel = cloud.sb.channel('habit_data:' + uid)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'habit_data', filter: `user_id=eq.${uid}` }, p => {
      if (p.new?.version !== loadBase().version) cloudSync();
    })
    .subscribe();
}
export function stopSync() {
  syncRun++;
  if (cloud.asking) { cloud.asking = false; closeConfirm(false); }
  cloud.channel?.unsubscribe(); cloud.channel = null;
  clearTimeout(cloud.timer);
  setSync('off');
}

function forgetAccount() {
  forgetBase();
  try { localStorage.removeItem(OWNER_STORE); } catch {}
}
let leaving = false;
async function leave() {
  clearTimeout(cloud.timer);
  leaving = true;
  await cloud.sb.auth.signOut({ scope: 'local' }).catch(() => {});
  await pushForget();
  leaving = false;
  forgetAccount();
  lockNow();
  if (cloud.session) { cloud.session = null; stopSync(); }
  authStep = 'email';
  renderAccount();
}
export async function accountGone() {
  if (!cloud.session) return;
  await leave();
  if (!cloud.goneWarned) { cloud.goneWarned = true; toast(GONE_TOAST, null, ''); }
}
export async function deleteAccount(wipe) {
  if (cloud.deleting || !cloud.session) return false;
  if (!navigator.onLine) { toast(OFFLINE_TEXT); return false; }
  const btn = $('delGo');
  cloud.deleting = true;
  btn.disabled = true;
  btn.textContent = 'Удаляем…';
  try {
    await pushDisable().catch(e => console.warn('push disable failed', e));
    clearTimeout(cloud.timer);
    cloud.again = false;
    const { error } = await cloud.sb.rpc('delete_my_account');
    if (error) { console.warn('account delete failed', error); toast(delFailText(), null, ''); return false; }
    await leave();
    if (wipe) {
      dropCopies();
      if (vaultEnabled()) { clearDek(); disableVault(); }
      clearSealedPending();
      applyState(emptyState());
    }
    closeOverlay($('delOv'));
    toast(wipe ? 'Аккаунт и данные в облаке и на этом устройстве удалены' : 'Аккаунт и данные в облаке удалены', null, '');
    return true;
  } catch (e) {
    console.warn('account delete failed', e);
    toast(delFailText(), null, '');
    return false;
  } finally {
    cloud.deleting = false;
    btn.disabled = false;
    btn.textContent = 'Удалить навсегда';
    if (cloud.session) cloudQueue();
  }
}

const loadLib = () => window.supabase ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.0/dist/umd/supabase.min.js';
  s.integrity = 'sha384-D3HBLJnDxXL59BXo26GFWjGTcyxip2IVM0I+EqfCMwOhTc5jUTZxISDtfdXFaUOm';
  s.crossOrigin = 'anonymous';
  s.onload = res; s.onerror = () => { s.remove(); rej(new Error('Не удалось подключиться к синхронизации. Проверьте интернет')); };
  document.head.append(s);
});
async function attachClient(client) {
  if (!client) {
    await loadLib();
    client = window.supabase.createClient(cloudCfg.supabaseUrl, cloudCfg.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    });
  }
  cloud.sb = client;
  cloud.sb.auth.onAuthStateChange((event, s) => {
    const was = cloud.session?.user.id;
    cloud.session = s;
    if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + location.search);
    if (s && s.user.id !== was) startSync();
    if (!s && was) {
      stopSync();
      lockNow();
      if (!leaving) pushForget().then(on => on && toast('Вы вышли из аккаунта, поэтому напоминания на этом устройстве выключены', null, ''));
    }
    renderAccount();
  });
  const { data } = await cloud.sb.auth.getSession();
  if (data.session && !cloud.session) { cloud.session = data.session; startSync(); }
  return cloud.sb;
}
let connecting = null;
export function connectCloud(client) {
  if (connecting) return connecting;
  if (cloud.sb && !client) return Promise.resolve(cloud.sb);
  return connecting = attachClient(client).finally(() => { connecting = null; });
}
export const AUTH_KEY = /^sb-.+-auth-token/;
export function hasStoredLogin() {
  try { return Object.keys(localStorage).some(k => AUTH_KEY.test(k)); } catch { return false; }
}

export async function initCloud(client) {
  if (!cloud.enabled && !client) { renderAccount(); return; }
  const fromLink = /access_token|refresh_token/.test(location.hash);
  const hashParams = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
  const linkError = hashParams.get('error_code') || hashParams.get('error');
  if (linkError) history.replaceState(null, '', location.pathname);
  try {
    if (client || fromLink || linkError || hasStoredLogin()) await connectCloud(client);
    if (fromLink && cloud.session && isIOS && !isStandalone()) { authStep = 'handoff'; openOverlay($('acctOv')); }
    else if (fromLink && cloud.session) toast(`Вы вошли как ${cloud.session.user.email}. Синхронизация включена`, null, '');
    else if (linkError && !cloud.session) {
      $('acctLinkError').textContent = /expired|invalid|denied/i.test(linkError + hashParams.get('error_description'))
        ? 'Ссылка из письма устарела или уже использована. Она срабатывает один раз и только из последнего письма — запросите новое.'
        : 'Не удалось войти по ссылке: ' + (hashParams.get('error_description') || linkError);
      authStep = 'email';
      openOverlay($('acctOv'));
    }
  } catch (e) { setSync('error', e.message); }
  cloud.tried = true;
  paintUnsynced();
  renderAccount();
  if (!cloud.session) pushRefresh();
}

addEventListener('storage', async e => {
  if (cloud.session || !e.key?.startsWith('sb-')) return;
  if (!cloud.sb && !(cloud.enabled && AUTH_KEY.test(e.key) && e.newValue)) return;
  try {
    await connectCloud();
    const { data } = await cloud.sb.auth.getSession();
    if (data.session && !cloud.session) { cloud.session = data.session; startSync(); }
    renderAccount();
  } catch (err) { setSync('error', err.message); }
});

export function sendErrorText(err) {
  const m = err?.message || String(err);
  if (/rate limit|too many|over_email_send_rate_limit/i.test(m + err?.code))
    return 'Слишком много писем за короткое время. Попробуйте через час — или откройте ссылку из последнего полученного письма.';
  if (/seconds/i.test(m)) return 'Слишком часто — подождите минуту и попробуйте снова';
  return 'Не удалось отправить письмо: ' + m;
}

addEventListener('online', () => {
  if (cloud.session) return cloudSync();
  // The app was opened without a network, so the login has not been checked yet.
  if (cloud.enabled && !cloud.sb && hasStoredLogin()) connectCloud().catch(e => setSync('error', e.message));
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cloud.session) cloudCheck(); });
setInterval(() => { if (document.visibilityState === 'visible' && cloud.session) cloudCheck(); }, 15 * 60 * 1000);

export let authStep = 'email', authEmail = '', resendAt = 0;
export const SYNC_TEXT = { off: 'Синхронизация выключена', syncing: 'Синхронизация…', ok: 'Всё синхронизировано', offline: 'Нет сети — изменения сохранены на устройстве и отправятся позже', error: 'Ошибка синхронизации' };

export function renderAccount() {
  const btn = $('acctBtn');
  btn.dataset.sync = cloud.session ? cloud.status : 'none';
  btn.title = !cloud.enabled && !cloud.sb ? 'Синхронизация недоступна' : 'Войти и синхронизировать';
  btn.hidden = !!cloud.session;
  $('setBtn').dataset.sync = cloud.session ? cloud.status : 'none';
  $('setCloudIn').hidden = !cloud.session;
  $('setLogin').hidden = !!cloud.session;
  $('setDelCard').hidden = !cloud.session;
  renderPush();
  if (cloud.session) {
    $('setEmail').textContent = cloud.session.user.email;
    const when = cloud.lastSync ? ` · ${cloud.lastSync.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : '';
    $('setStatus').textContent = SYNC_TEXT[cloud.status] + (cloud.status === 'ok' ? when : '');
    $('setStatus').dataset.sync = cloud.status;
    $('setError').textContent = cloud.status === 'error' ? cloud.error : '';
    if ($('acctOv')._shown && authStep !== 'handoff') { authStep = 'email'; closeOverlay($('acctOv')); toast(`Вы вошли как ${cloud.session.user.email}`); }
  }
  if (!$('acctOv')._shown) return;
  const view = !cloud.enabled && !cloud.sb ? 'setup' : cloud.session ? 'handoff' : authStep;
  for (const v of ['setup', 'email', 'code', 'handoff', 'copied']) $('acct-' + v).hidden = v !== view;
  if (view === 'code') {
    for (const el of document.querySelectorAll('.acctSentTo')) el.textContent = authEmail;
    const iosApp = isIOS && isStandalone();
    $('acctCodeHow').innerHTML = iosApp
      ? 'Нажмите в нём ссылку — откроется Safari. Там нажмите <b>«Скопировать код»</b>, вернитесь сюда и вставьте его.'
      : 'Нажмите ссылку в нём — вход произойдёт сам. Если в письме есть код, можно ввести его здесь.';
    $('acctPaste').hidden = !(iosApp && navigator.clipboard?.readText);
  }
  const wait = Math.ceil((resendAt - Date.now()) / 1000);
  $('acctResend').disabled = wait > 0;
  $('acctResend').textContent = wait > 0 ? `Отправить снова через ${wait} с` : 'Отправить письмо снова';
}
setInterval(() => { if ($('acctOv')._shown && authStep === 'code') renderAccount(); }, 1000);

export async function sendLink(email) {
  await connectCloud();
  const { error } = await cloud.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
  if (error) throw error;
  $('acctLinkError').textContent = '';
  authEmail = email; authStep = 'code'; resendAt = Date.now() + 60000;
  renderAccount();
  setTimeout(() => $('acctCode').focus(), 100);
}

export function openAccount() {
  openOverlay($('acctOv'));
  renderAccount();
  if (cloud.enabled) connectCloud().catch(() => {}).then(renderAccount);
}
$('acctBtn').onclick = openAccount;
$('acctEmailForm').onsubmit = async e => {
  e.preventDefault();
  const email = $('acctEmailInput').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Проверьте адрес почты');
  $('acctSend').disabled = true;
  try { await sendLink(email); }
  catch (err) { toast(sendErrorText(err), null, ''); }
  finally { $('acctSend').disabled = false; }
};
$('acctCodeForm').onsubmit = async e => {
  e.preventDefault();
  await signInWithCode($('acctCode').value);
};
export async function signInWithCode(raw) {
  const value = raw.trim().replace(/^["'«]+|["'»]+$/g, '');
  const digits = value.replace(/[\s-]/g, '');
  if (!value) return toast('Вставьте код входа');
  $('acctVerify').disabled = true;
  try {
    await connectCloud();
    const { error } = /^\d{6,8}$/.test(digits)
      ? await cloud.sb.auth.verifyOtp({ email: authEmail, token: digits, type: 'email' })
      : await cloud.sb.auth.refreshSession({ refresh_token: value });
    if (error) throw error;
    $('acctCode').value = '';
  } catch (err) {
    const m = err?.message || '';
    toast(/already used|revoked|not found|invalid refresh/i.test(m)
      ? 'Этот код уже недействителен. Запросите новое письмо и скопируйте свежий код'
      : 'Код не подошёл: ' + (m || 'неизвестная ошибка'), null, '');
  }
  finally { $('acctVerify').disabled = false; }
}
$('acctPaste').onclick = async () => {
  try {
    const text = await navigator.clipboard.readText();
    $('acctCode').value = text.trim();
    if (text.trim()) await signInWithCode(text);
  } catch { toast('Не удалось вставить — нажмите на поле и выберите «Вставить»'); }
};
$('acctCopy').onclick = async () => {
  const token = cloud.session?.refresh_token;
  if (!token) return;
  try { await navigator.clipboard.writeText(token); }
  catch { return toast('Не удалось скопировать код'); }
  cloud.sb.auth.stopAutoRefresh();
  stopSync();
  try { for (const k of Object.keys(localStorage)) if (/^sb-.+-auth-token/.test(k)) localStorage.removeItem(k); } catch {}
  cloud.session = null;
  authStep = 'copied';
  renderAccount();
};
$('acctStay').onclick = () => { authStep = 'email'; closeOverlay($('acctOv')); };
$('acctResend').onclick = async () => {
  try { await sendLink(authEmail); toast('Письмо отправлено ещё раз. Открывайте ссылку только из этого, последнего письма'); } catch (err) { toast(sendErrorText(err), null, ''); }
};
$('acctBack').onclick = () => { authStep = 'email'; renderAccount(); };
$('setSyncNow').onclick = () => cloudSync();
$('setSignOthers').onclick = async () => {
  const ok = await askConfirm('Выйти на других устройствах?', 'На телефонах и компьютерах, где Вы вошли в этот аккаунт, синхронизация остановится в течение часа. Привычки на них останутся. Это устройство останется в аккаунте.', 'Выйти на других');
  if (!ok) return;
  const { error } = await cloud.sb.auth.signOut({ scope: 'others' }).catch(e => ({ error: e }));
  if (error) return toast(navigator.onLine ? 'Не удалось выйти на других устройствах. Попробуйте ещё раз' : 'Нет интернета. Подключитесь и попробуйте ещё раз', null, '');
  toast('Готово. На других устройствах вход будет отменён в течение часа', null, '');
};
$('setSignOut').onclick = async () => {
  const ok = await askConfirm('Выйти из аккаунта?', 'Синхронизация остановится. Привычки останутся на этом устройстве, а в облаке — в Вашем аккаунте.', 'Выйти');
  if (!ok) return;
  await pushDisable().catch(() => {});
  await cloud.sb.auth.signOut({ scope: 'local' });
  lockNow();
  authStep = 'email';
  renderAccount();
};

