import { $, ensureEmojiFont, framedByOther, getPref, GROUP_STORE, ICON_STORE, setPref, TEST_MODE, VIEW_STORE } from './js/core.js?v=1.2a';
import { ICON_STYLES } from './js/icons.js?v=1.2a';
import { load, retireVaultToPlaintext, setState, state, tryRestoreVaultSession, vaultLocked, writePrefsToLocal } from './js/storage.js?v=1.2a';
import { shownOverlays, toast } from './js/ui.js?v=1.2a';
import { applyCards, applyView, CARDS_STORE, GROUPS, render, setGroupMode, renderGlance } from './js/render.js?v=1.2a';
import { openForm } from './js/form.js?v=1.2a';
import { applySyncedPrefs, keepOldDataColor, NAME_ASKED, openName, updateInstallBtn, userName } from './js/settings.js?v=1.2a';
import { cloud, initCloud, onPrefsApplied } from './js/sync.js?v=1.2a';
import { flushPendingDone, markDoneFromPush } from './js/push.js?v=1.2a';
import * as core from './js/core.js?v=1.2a';
import * as icons from './js/icons.js?v=1.2a';
import * as storage from './js/storage.js?v=1.2a';
import * as ui from './js/ui.js?v=1.2a';
import * as renderMod from './js/render.js?v=1.2a';
import * as cardsMod from './js/cards.js?v=1.2a';
import * as fxMod from './js/fx.js?v=1.2a';
import * as formMod from './js/form.js?v=1.2a';
import * as historyMod from './js/history.js?v=1.2a';
import * as settings from './js/settings.js?v=1.2a';
import * as sync from './js/sync.js?v=1.2a';
import * as pushMod from './js/push.js?v=1.2a';
import * as summaryMod from './js/summary.js?v=1.2a';
import * as tipsMod from './js/tips.js?v=1.2a';
import * as guideMod from './js/guide.js?v=1.2a';
import * as privacyMod from './js/privacy.js?v=1.2a';
import * as vaultMod from './js/vault.js?v=1.2a';
import * as lockMod from './js/lock.js?v=1.2a';
import * as planMod from './js/plan.js?v=1.2a';
import * as goalsMod from './js/goals.js?v=1.2a';
import * as goalsUi from './js/goalsui.js?v=1.2a';
import * as tasksMod from './js/tasks.js?v=1.2a';
import * as tasksUi from './js/tasksui.js?v=1.2a';
import * as taskStateMod from './js/taskstate.js?v=1.2a';
import * as taskActsMod from './js/taskacts.js?v=1.2a';
import * as taskRowsMod from './js/taskrows.js?v=1.2a';
import * as taskPickMod from './js/taskpick.js?v=1.2a';
import * as taskFormMod from './js/taskform.js?v=1.2a';
import * as taskRepeatMod from './js/taskrepeat.js?v=1.2a';
import * as taskListsMod from './js/tasklists.js?v=1.2a';
import * as taskFiltersMod from './js/taskfilters.js?v=1.2a';
import * as taskSearchMod from './js/tasksearch.js?v=1.2a';
import * as taskSyncMod from './js/tasksync.js?v=1.2a';
import * as taskParse from './js/taskparse.js?v=1.2a';
import * as taskMeta from './js/taskmeta.js?v=1.2a';
import * as repeatMod from './js/repeat.js?v=1.2a';
import * as wheelMod from './js/wheel.js?v=1.2a';
import * as tabsMod from './js/tabs.js?v=1.2a';

if (framedByOther(window)) {
  const app = document.createElement('div');
  app.hidden = true;
  app.inert = true;
  app.append(...document.body.childNodes);
  const msg = document.createElement('p');
  msg.className = 'framed';
  const link = Object.assign(document.createElement('a'), { href: location.href, target: '_top', rel: 'noopener', textContent: 'Откройте приложение по прямой ссылке' });
  msg.append(link);
  document.body.replaceChildren(msg, app);
}

if (TEST_MODE) {
  for (const m of [core, icons, storage, ui, renderMod, cardsMod, fxMod, formMod, historyMod, settings, sync, pushMod, summaryMod, tipsMod, guideMod, privacyMod, vaultMod, lockMod, planMod, goalsMod, goalsUi, tasksMod, tasksUi, taskStateMod, taskActsMod, taskRowsMod, taskPickMod, taskFormMod, taskRepeatMod, taskListsMod, taskFiltersMod, taskSearchMod, taskSyncMod, taskParse, taskMeta, repeatMod, wheelMod, tabsMod]) {
    for (const k of Object.keys(m)) {
      const set = typeof m[k] !== 'function' && m['set' + k[0].toUpperCase() + k.slice(1)];
      try { Object.defineProperty(window, k, { configurable: true, get: () => m[k], set: set || undefined }); } catch {}
    }
  }
}

setState(load());
writePrefsToLocal(state.prefs);
keepOldDataColor(state.habits.length > 0);

onPrefsApplied(applySyncedPrefs);
applySyncedPrefs();
applyView(getPref(VIEW_STORE, 'list'));
applyCards(getPref(CARDS_STORE, 'full'));
document.body.dataset.icons = ICON_STYLES[getPref(ICON_STORE, 'art')] ? getPref(ICON_STORE, 'art') : 'art';
setGroupMode(GROUPS[getPref(GROUP_STORE, 'time')] ? getPref(GROUP_STORE, 'time') : 'time');
render();
if (!TEST_MODE) requestAnimationFrame(() => ensureEmojiFont());
(async () => {
  if (!vaultLocked) return;
  if (await tryRestoreVaultSession()) {
    retireVaultToPlaintext();
    render();
    toast('Шифрование отключено — напоминания снова могут приходить', null, '');
    flushPendingDone();
    return;
  }
  lockMod.openLock();
})();
if (!CSS.supports('color', 'color-mix(in srgb, red 50%, blue)') || !CSS.supports('height', '100dvh')) {
  const bar = document.createElement('div');
  bar.className = 'legacy soft';
  bar.setAttribute('role', 'status');
  bar.textContent = 'Ваш браузер устарел, часть оформления может отображаться неправильно. Обновите его, чтобы пользоваться трекером.';
  bar.onclick = () => bar.remove();
  document.body.append(bar);
}

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
if (LOCAL && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
  caches.keys().then(ks => ks.forEach(k => caches.delete(k))).catch(() => {});
} else if (!TEST_MODE && 'serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', async () => {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('sw.js');
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'activated' && hadController) toast('Доступна новая версия приложения', () => location.reload(), 'Обновить');
        });
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    } catch {}
  });
}

updateInstallBtn();
{
  const open = { new: () => openForm(), goals: () => goalsUi.openGoals(), summary: () => summaryMod.openSummary() }[new URLSearchParams(location.search).get('action')];
  if (open) { history.replaceState(null, '', location.pathname); setTimeout(open, 300); }
}
navigator.storage?.persist?.().catch(() => {});
{
  const query = new URLSearchParams(location.search), doneId = query.get('done');
  if (doneId) {
    setTimeout(() => {
      if (markDoneFromPush(doneId, query.get('on'))) history.replaceState(null, '', location.pathname);
    }, 300);
  }
}

initCloud().finally(() => guideMod.maybeOnboard());
if (!TEST_MODE) setTimeout(() => settings.maybeExportNag(), 1800);
if (!TEST_MODE) setTimeout(() => ui.prewarm(['histOv', 'formOv', 'sumOv', 'tFormOv', 'dayOv', 'gFormOv']), 1200);

if (!TEST_MODE && !getPref(NAME_ASKED, '') && !/access_token|refresh_token|error/.test(location.hash) && !new URLSearchParams(location.search).has('action')) {
  setTimeout(() => {
    if (getPref(NAME_ASKED, '') || userName() || shownOverlays().length || cloud.status === 'syncing') return;
    setPref(NAME_ASKED, '1');
    openName(true);
  }, 2500);
}


if (new URLSearchParams(location.search).has('glance')) {
  document.body.classList.add('glance-on');
  $('glance').hidden = false;
  renderGlance();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) renderGlance();
  });
  $('glanceOpen').onclick = () => { history.replaceState(null, '', location.pathname); location.reload(); };
}
