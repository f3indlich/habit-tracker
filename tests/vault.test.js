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
  clearSealedPending();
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
  ok('legacy enable still builds wraps', typeof rec.recoverySecret === 'string' && vaultEnabled());
  const sealed = await sealState(sample, dek);
  ok('sealed shape', isSealed(sealed) && sealed.v === 1);
  ok('ciphertext hides plaintext', !JSON.stringify(sealed).includes('Вода') && !JSON.stringify(sealed).includes('секрет'));

  localStorage.setItem(STORE_KEY, JSON.stringify(sealed));
  setState(normalize({ habits: [], log: {}, notes: {} }));
  adoptSealed(sealed);
  ok('adopt leaves vault locked', vaultLocked && vaultEnabled());

  await unlockWithPin('4242');
  await openVaultSession();
  ok('open restores habits', state.habits?.[0]?.name === 'Вода');

  retireVaultToPlaintext();
  ok('retire clears vault meta', !vaultEnabled() && !hasDek() && !vaultLocked);
  const disk = JSON.parse(localStorage.getItem(STORE_KEY));
  ok('disk is plaintext after retire', !isSealed(disk) && disk.habits?.[0]?.name === 'Вода' && disk.notes?.[todayKey()]?.h1 === 'секрет');
  wipe();
}

{
  const { recoverySecret } = await enableVault({ pin: '1357', wraps: ['pin', 'recovery'] });
  const sealed = await sealState(sample, dek);
  sealed.wraps = readLock().vault.wraps;
  localStorage.setItem(STORE_KEY, JSON.stringify(sealed));
  clearDek();
  clearDekSession();
  setState(normalize({ habits: [], log: {}, notes: {} }));
  adoptSealed(sealed);
  await unlockWithRecovery(recoverySecret);
  await openVaultSession();
  retireVaultToPlaintext();
  ok('recovery path retires to plain', !vaultEnabled() && JSON.parse(localStorage.getItem(STORE_KEY)).habits?.[0]?.name === 'Вода');
  wipe();
}

{
  const pref = getPref(ONBOARD_STORE, '');
  setPref(ONBOARD_STORE, '');
  adoptSealed({ sealed: true, v: 1, iv: 'YQ==', ct: 'YQ==', wraps: [{ kind: 'pin', salt: 'YQ==', iter: 1, wrapIv: 'YQ==', wrapCt: 'YQ==' }] });
  const opened = maybeOnboard();
  const marked = getPref(ONBOARD_STORE, '') === '1';
  setPref(ONBOARD_STORE, pref);
  disableVault();
  clearSealedPending();
  ok('maybeOnboard skipped when vault locked', opened === false && marked);
}

ok('save does not re-seal', (() => {
  setState(sample);
  save();
  const disk = JSON.parse(localStorage.getItem(STORE_KEY));
  return !isSealed(disk) && disk.habits?.[0]?.name === 'Вода';
})());

ok('no leaked errors', !__errs.length, __errs);
return R.join('\n');
