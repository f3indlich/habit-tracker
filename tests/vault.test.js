window.wait = ms => new Promise(r => setTimeout(r, ms));
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
addEventListener('unhandledrejection', e => __errs.push(String(e.reason?.message || e.reason)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));

const STORE_KEY = STORE;
const wipe = () => {
  try { localStorage.removeItem(LOCK_STORE); localStorage.removeItem(STORE_KEY); localStorage.removeItem(VAULT_SESSION); } catch {}
  clearDek();
  clearDekSession();
};

wipe();
ok('isSealed false for plain', !isSealed({ habits: [] }) && !isSealed(null));
ok('vault off by default', !vaultEnabled() && !hasDek());

const sample = normalize({
  habits: [{ id: 'h1', name: 'Вода', icon: 'water', created: todayKey() }],
  log: { [todayKey()]: { h1: 1 } },
  notes: { [todayKey()]: { h1: 'секрет' } },
});

{
  const rec = await enableVault({ pin: '4242', wraps: ['pin', 'recovery'] });
  ok('enableVault returns recovery', typeof rec.recoverySecret === 'string' && rec.recoverySecret.length > 16, rec);
  ok('vault enabled with pin+recovery', vaultEnabled() && vaultKinds().sort().join() === 'pin,recovery');
  ok('DEK in RAM after enable', hasDek());

  const sealed = await sealState(sample, dek);
  ok('sealed shape', isSealed(sealed) && sealed.v === 1 && !!sealed.iv && !!sealed.ct);
  ok('ciphertext hides plaintext', !JSON.stringify(sealed).includes('Вода') && !JSON.stringify(sealed).includes('секрет'));

  const plain = await unsealState(sealed, dek);
  ok('roundtrip name', plain.habits?.[0]?.name === 'Вода');
  ok('roundtrip note', plain.notes?.[todayKey()]?.h1 === 'секрет');

  clearDek();
  ok('clearDek drops key', !hasDek());
  let failed = false;
  try { await unsealState(sealed, dek); } catch { failed = true; }
  ok('unseal without DEK fails', failed);

  await unlockWithPin('4242');
  ok('unlockWithPin restores DEK', hasDek());
  const again = await unsealState(sealed, dek);
  ok('unseal after pin', again.habits[0].name === 'Вода');

  clearDek();
  await unlockWithRecovery(rec.recoverySecret);
  ok('unlockWithRecovery works', hasDek());

  clearDek();
  let bad = false;
  try { await unlockWithPin('0000'); } catch { bad = true; }
  ok('wrong pin rejected', bad && !hasDek());

  await unlockWithPin('4242');
  await rewrapPin('565656');
  clearDek();
  await unlockWithPin('565656');
  ok('rewrapPin accepts new pin', hasDek());
  clearDek();
  let oldFail = false;
  try { await unlockWithPin('4242'); } catch { oldFail = true; }
  ok('old pin rejected after rewrap', oldFail);

  await unlockWithPin('565656');
  await addPasswordWrap('SecretPass9');
  ok('password wrap added', vaultKinds().includes('password'));
  clearDek();
  await unlockWithPassword('SecretPass9');
  ok('unlockWithPassword works', hasDek());

  disableVault();
  ok('disableVault clears meta', !vaultEnabled());
  clearDek();
}

wipe();
{
  state = normalize(sample);
  const { recoverySecret } = await enableVault({ pin: '1357', wraps: ['pin', 'recovery'] });
  await enableVaultPersist();
  const raw = JSON.parse(localStorage.getItem(STORE_KEY));
  ok('disk sealed after enableVaultPersist', isSealed(raw));
  ok('disk has no habit name', !localStorage.getItem(STORE_KEY).includes('Вода'));

  clearDek();
  lockVaultSession();
  ok('lockVaultSession empties RAM habits', (state.habits || []).length === 0);
  ok('vaultLocked true', vaultLocked === true);

  await unlockWithPin('1357');
  await openVaultSession();
  ok('openVaultSession restores habits', state.habits?.[0]?.name === 'Вода' && vaultLocked === false);

  clearDek();
  await unlockWithRecovery(recoverySecret);
  await openVaultSession();
  ok('recovery opens sealed session', state.habits?.[0]?.name === 'Вода');

  disableVault();
  disableVaultPersist();
  const plainDisk = JSON.parse(localStorage.getItem(STORE_KEY));
  ok('disable writes plaintext', !isSealed(plainDisk) && plainDisk.habits?.[0]?.name === 'Вода');
}

wipe();
{
  const { recoverySecret } = await enableVault({ pin: '2468', wraps: ['pin', 'recovery'] });
  state = normalize({ habits: [{ id: 'x', name: 'СекретПривычка', icon: 'water', created: todayKey() }], log: {} });
  await enableVaultPersist();
  const sealed = JSON.parse(localStorage.getItem(STORE_KEY));
  ok('sealed carries wraps for other devices', Array.isArray(sealed.wraps) && sealed.wraps.some(w => w.kind === 'pin') && sealed.wraps.some(w => w.kind === 'recovery'), sealed.wraps?.map(w => w.kind));

  clearDek();
  disableVault();
  clearSealedPending();
  ok('vault meta cleared', !vaultEnabled());
  adoptSealed(sealed);
  ok('adoptSealed restores wraps', vaultEnabled() && vaultKinds().includes('recovery'));
  await unlockWithRecovery(recoverySecret);
  await openVaultSession();
  ok('other-device style unlock works', state.habits?.[0]?.name === 'СекретПривычка');

  clearDek();
  clearDekSession();
  lockVaultSession();
  openLock();
  ok('vault enter after hard lock', lockMode === 'vault-enter' && !!$('lockOv')._shown, lockMode);
  lockNow();
  ok('soft lock keeps vault enter open', !!$('lockOv')._shown && lockMode === 'vault-enter', lockMode);

  disableVault();
  clearSealedPending();
  disableVaultPersist();
}

wipe();
{
  await enableVault({ pin: '9753', wraps: ['pin', 'recovery'] });
  state = normalize({ habits: [{ id: 's', name: 'СессияВода', icon: 'water', created: todayKey() }], log: {} });
  await enableVaultPersist();
  ok('session key stored after enable', !!localStorage.getItem(VAULT_SESSION));
  clearDek();
  lockVaultSession();
  ok('RAM locked but session remains', vaultLocked && !hasDek() && !!localStorage.getItem(VAULT_SESSION));
  ok('restore opens without PIN', await tryRestoreVaultSession() && !vaultLocked && state.habits?.[0]?.name === 'СессияВода' && hasDek());
  lockVaultHard();
  await wait(80);
  ok('hard lock clears device session', !localStorage.getItem(VAULT_SESSION) && vaultLocked && !hasDek());
  ok('hard lock needs PIN again', !(await tryRestoreVaultSession()) && vaultLocked);
  disableVault();
  clearSealedPending();
  disableVaultPersist();
}

wipe();
ok('maybeOnboard skipped when vault locked', (() => {
  const pref = getPref(ONBOARD_STORE, '');
  setPref(ONBOARD_STORE, '');
  adoptSealed({ sealed: true, v: 1, iv: 'YQ==', ct: 'YQ==', wraps: [{ kind: 'pin', salt: 'YQ==', iter: 1, wrapIv: 'YQ==', wrapCt: 'YQ==' }] });
  const opened = maybeOnboard();
  const marked = getPref(ONBOARD_STORE, '') === '1';
  setPref(ONBOARD_STORE, pref);
  disableVault();
  clearSealedPending();
  return opened === false && marked;
})());

ok('no leaked errors', !__errs.length, __errs);
return R.join('\n');
