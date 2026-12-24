import { state } from './storage.js?v=1.2a';
import { canon } from './goals.js?v=1.2a';
import { BASE_STORE, cloud, hasStoredLogin, heldBase } from './sync.js?v=1.2a';

const IC_WAIT = '<svg class="ic" viewBox="0 0 24 24"><path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.9 10.6 4 4 0 0 1 17.5 18.5"/><path d="M12 20v-7m-2.7 2.5L12 12.8l2.7 2.7"/></svg>';
let baseRaw = null, sent = new Map(), queued = false;

/** Changes are waiting for the cloud: the last attempt failed, or the login could not be checked. */
const waiting = () => cloud.session ? cloud.stuck : cloud.tried && hasStoredLogin();
const byId = base => new Map((base?.data?.tasks || []).map(t => [t.id, canon(t)]));
function readSent() {
  if (heldBase()) { baseRaw = null; sent = byId(heldBase()); return; }
  let raw = null;
  try { raw = localStorage.getItem(BASE_STORE); } catch {}
  if (raw && raw === baseRaw) return;
  baseRaw = raw;
  let base = null;
  try { base = JSON.parse(raw); } catch {}
  sent = byId(base);
}
export function unsyncedTasks() {
  if (!waiting()) return new Set();
  readSent();
  return new Set((state.tasks || []).filter(t => sent.get(t.id) !== canon(t)).map(t => t.id));
}
const markHTML = `<span class="t-msync" role="img" aria-label="Ещё не синхронизировано" title="Ещё не синхронизировано">${IC_WAIT}</span>`;
export function paintUnsynced() {
  queued = false;
  const ids = unsyncedTasks();
  for (const row of document.querySelectorAll('.t-row[data-id]')) {
    const old = row.querySelector('.t-msync'), on = ids.has(row.dataset.id);
    if (on && !old) row.querySelector('.t-ind')?.insertAdjacentHTML('afterbegin', markHTML);
    else if (!on && old) old.remove();
  }
}
/** Rows are redrawn in many places, so the marks are put once after all of them. */
export function queueUnsynced() {
  if (queued || !waiting()) return;
  queued = true;
  queueMicrotask(paintUnsynced);
}
