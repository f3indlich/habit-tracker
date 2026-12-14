window.wait = ms => new Promise(r => setTimeout(r, ms));
window.waitFor = async (cond, timeout = 3000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > timeout) return false; await wait(30); } return true; };
window.__errs = [];
addEventListener('error', e => __errs.push(String(e.message)));
const R = [], ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(info)));
const root = document.documentElement;
const css = v => getComputedStyle(root).getPropertyValue(v).trim();
const rgb = el => getComputedStyle(el).backgroundColor;
const probe = c => { const s = document.createElement('i'); s.style.background = c; document.body.append(s); const v = getComputedStyle(s).backgroundColor; s.remove(); return v; };
const ago = n => key(addDays(new Date(), -n));
const lum = hex => { const c = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

try { localStorage.removeItem(ACCENT_STORE); localStorage.removeItem(DATA_STORE); } catch {}
applyTheme('light'); applyColors(); await wait(50);
ok('defaults: cobalt interface, statistics follow it', colorPrefs().accent === 'cobalt' && colorPrefs().data === 'cobalt' && probe('var(--accent)') === probe('#2563eb') && probe('var(--data)') === probe('#2563eb'), [css('--accent'), css('--data')]);
ok('default interface not red', !root.hasAttribute('data-ui-red'));
ok('twelve presets', Object.keys(PALETTES).length === 12);
const bad = Object.values(PALETTES).flatMap(([n, l, d, il, id]) => [[n, 'light', ratio(l, il)], [n, 'dark', ratio(d, id)]]).filter(x => x[2] < 4.5);
ok('text on accent at least 4.5:1 in both themes', bad.length === 0, bad);

renderSettings(); openOverlay($('setOv')); await wait(400);
ok('animations section between colors and habit icons', $('motionSeg').closest('.set-group').previousElementSibling.querySelector('h3').textContent === 'Цвета' && $('iconStyles').closest('.set-group').previousElementSibling === $('motionSeg').closest('.set-group'));
const seg = () => [...$('colorSeg').children], pick = k => $('colorSeg').querySelector(`[data-k=${k}]`);
ok('switch shows both choices with names', seg().length === 2 && pick('accent').textContent === 'ИнтерфейсКобальт' && pick('data').textContent === 'СтатистикаКобальт' && pick('accent').getAttribute('aria-checked') === 'true', seg().map(b => b.textContent));
ok('one row of 12 swatches for interface', $('swRow').querySelectorAll('.swatch').length === 12 && $('swRow').querySelector('[aria-checked=true]').dataset.c === 'cobalt');
const colorCard = document.querySelector('.color-set');
ok('color block is compact', colorCard.getBoundingClientRect().height <= 190 && $('swRow').scrollHeight <= 44 && getComputedStyle($('swRow')).overflowX === 'auto', [colorCard.getBoundingClientRect().height, $('swRow').scrollHeight]);
pick('data').click(); await wait(50);
ok('switch to statistics shows its choice', pick('data').getAttribute('aria-checked') === 'true' && $('swRow').querySelector('[aria-checked=true]').dataset.c === 'cobalt' && /статистика/.test($('swRow').getAttribute('aria-label')));
ok('live preview has button and 5 levels', !!document.querySelector('.color-prev .cp-btn') && document.querySelectorAll('.color-prev .heat-strip i').length === 5);
const strip = [...document.querySelectorAll('.color-prev .heat-strip i')].map(rgb);
ok('preview levels all different', new Set(strip).size === 5, strip);

$('swRow').querySelector('[data-c=emerald]').click(); await waitFor(() => probe('var(--data)') === probe('#047857') && pick('data').querySelector('small').textContent === 'Изумрудный' && rgb(document.querySelector('.heat-strip .lv4')) === probe('color-mix(in srgb, #047857 100%, var(--card))'));
ok('switch caption follows choice', pick('data').querySelector('small').textContent === 'Изумрудный' && pick('accent').querySelector('small').textContent === 'Кобальт');
ok('data color applies at once', probe('var(--data)') === probe('#047857') && rgb(document.querySelector('.heat-strip .lv4')) === probe('color-mix(in srgb, #047857 100%, var(--card))'));
pick('accent').click(); await waitFor(() => pick('accent').getAttribute('aria-checked') === 'true');
$('swRow').querySelector('[data-c=red]').click(); await waitFor(() => probe('var(--accent)') === probe('#dc2626') && rgb(document.querySelector('.color-prev .cp-btn')) === probe('#dc2626') && !document.getAnimations().some(a => a.playState === 'running' && document.querySelector('.color-prev')?.contains(a.effect?.target)));
ok('interface color applies at once', probe('var(--accent)') === probe('#dc2626') && rgb(document.querySelector('.color-prev .cp-btn')) === probe('#dc2626'));
ok('choice saved to storage', localStorage.getItem(ACCENT_STORE) === 'red' && localStorage.getItem(DATA_STORE) === 'emerald');
root.style.cssText = ''; root.removeAttribute('data-ui-red');
applyColors(); await wait(30);
ok('saved colors restored', probe('var(--accent)') === probe('#dc2626') && probe('var(--data)') === probe('#047857') && root.hasAttribute('data-ui-red'));
applyTheme('dark'); await wait(50);
ok('dark theme uses dark values', probe('var(--accent)') === probe('#f87171') && probe('var(--accent-ink)') === probe('#2a0707') && probe('var(--data)') === probe('#34d399'));
applyTheme('light');
closeOverlay($('setOv')); await wait(300);

ok('red interface: confirm button outlined with trash', (() => {
  askConfirm('Удалить навсегда?', 'x', 'Удалить');
  const b = $('cYes'), cs = getComputedStyle(b), r = cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.borderTopColor === probe('var(--danger)') && cs.color === probe('var(--danger)') && getComputedStyle(b.querySelector('.del-ic')).display !== 'none';
  closeConfirm(false); return r;
})(), getComputedStyle($('cYes')).backgroundColor);

state = normalize({ habits: [{ id: 'a', name: 'Старая', icon: 'book', color: '#4f46e5', created: ago(30), archived: ago(2) }], log: {} });
cards.forEach(e => e.remove()); cards.clear(); render(); await wait(200);
const del = document.querySelector('.arch-item .del');
ok('red interface: archive delete outlined', getComputedStyle(del).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(del).borderTopColor === probe('var(--danger)') && getComputedStyle(del.querySelector('.del-ic')).display !== 'none');
del.click(); await wait(300);
ok('delete asks for confirmation', $('confirm')._shown && findHabit('a'));
closeConfirm(false); await wait(300);
ok('existing habit color untouched', findHabit('a').color === '#4f46e5');

state.categories = [{ id: 'k', name: 'Пустая' }];
openCats(); await wait(400);
document.querySelector('#catList [data-act=del]').click(); await wait(300);
ok('red interface: empty category delete confirmed', $('confirm')._shown && state.categories.length === 1);
closeConfirm(false); await wait(300);
closeOverlay(document.getElementById('catOv')); await wait(300);

localStorage.setItem(ACCENT_STORE, 'cobalt'); applyColors(); await wait(30);
ok('other interface: delete filled as before', !root.hasAttribute('data-ui-red') && getComputedStyle(document.querySelector('.arch-item .del .del-ic')).display === 'none');
askConfirm('Удалить навсегда?', 'x', 'Удалить');
ok('other interface: confirm filled', getComputedStyle($('cYes')).backgroundColor === probe('var(--danger)'));
closeConfirm(false); await wait(300);

localStorage.setItem(ACCENT_STORE, 'zzz'); localStorage.setItem(DATA_STORE, 'zzz');
ok('unknown saved value falls back to defaults', colorPrefs().accent === 'cobalt' && colorPrefs().data === 'cobalt');
localStorage.removeItem(ACCENT_STORE); localStorage.removeItem(DATA_STORE); applyColors();

ok('habit palette has no indigo', !COLORS.includes('#4f46e5') && COLORS.includes('#2563eb') && TEMPLATES.find(t => t.name === 'Чтение').color === '#2563eb');
const srcs = ['styles.css', ...['core', 'icons', 'storage', 'ui', 'render', 'form', 'history', 'settings', 'sync', 'push', 'summary', 'tips', 'guide', 'privacy', 'lock', 'plan'].map(m => `js/${m}.js`)];
const hits = [];
for (const f of srcs) if (/#4f46e5|#8b85ff/i.test(await (await fetch(f + '?x=' + Date.now())).text())) hits.push(f);
ok('no indigo in styles.css and js/', hits.length === 0, hits);

state = normalize({ habits: [{ id: 'w', name: 'Вода', icon: 'water', color: '#0ea5e9', target: 4, created: ago(40) }],
  log: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [ago(i + 1), { w: i % 5 }])) });
cards.forEach(e => e.remove()); cards.clear(); render(); await wait(200);
openHistory('w'); await wait(600);
$('hTabs').querySelector('[data-r=year]').click(); await wait(400);
const plainBars = [...$('hChart').querySelectorAll('.mrow:not(.low):not(.now) .mbar i')];
const bar = plainBars[0] || $('hChart').querySelector('.mrow .mbar i');
const row = bar?.closest('.mrow');
const px = bg => {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 1; x.fillStyle = bg; x.fillRect(0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',');
};
const barPx = bar && px(getComputedStyle(bar).backgroundColor);
const dataPx = px(probe('var(--data)'));
const habitPx = px(probe('#0ea5e9'));
const warnPx = px(probe('var(--warn)'));
ok('history month rows use data color, not habit color', !!bar && barPx !== habitPx && (
  plainBars.length ? barPx === dataPx
    : row.classList.contains('now') ? barPx !== dataPx && barPx !== habitPx
    : row.classList.contains('low') ? barPx === warnPx
    : barPx === dataPx
), [barPx, dataPx, habitPx, row?.className]);
ok('history header keeps habit color', getComputedStyle($('hSheet')).getPropertyValue('--c').trim() === '#0ea5e9');
closeOverlay($('histOv')); await wait(300);

ok('no page errors', __errs.length === 0, __errs);
return R.join('\n');
