import { $, COLORS, EASE_STD, isVivid, mv, reducedMotion } from './core.js?v=1.1t';

export function glow(el) {
  if (reducedMotion || !el?.isConnected) return;
  el.querySelector(':scope > .glow')?.remove();
  const g = document.createElement('i');
  g.className = 'glow';
  g.setAttribute('aria-hidden', 'true');
  el.append(g);
  g.animate([{ backgroundPosition: '130% 0', opacity: 0 }, { opacity: 1, offset: .15 }, { backgroundPosition: '-30% 0', opacity: 1, offset: .8 }, { backgroundPosition: '-30% 0', opacity: 0 }],
    { duration: 820, easing: 'cubic-bezier(.35, .6, .3, 1)' }).onfinish = () => g.remove();
}

export function sparks(el, color) {
  if (reducedMotion || !isVivid() || !el?.isConnected) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, n = weakDevice() ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'spark';
    p.style.background = color;
    p.style.left = cx + 'px'; p.style.top = cy + 'px';
    document.body.append(p);
    const a = (i / n) * Math.PI * 2 + Math.random() * .4, v = 38 + Math.random() * 34, x = Math.cos(a) * v, y = Math.sin(a) * v;
    p.animate([
      { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 1 },
      { transform: `translate(calc(-50% + ${x * .8}px), calc(-50% + ${y * .8}px)) scale(1)`, opacity: 1, offset: .55 },
      { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(.3)`, opacity: 0 },
    ], { duration: 540 + Math.random() * 180, easing: 'cubic-bezier(.15, .7, .3, 1)' }).onfinish = () => p.remove();
  }
}
export function markFx(el, color) {
  if (reducedMotion || !el?.isConnected) return;
  glow(el);
  el.animate({ scale: [1, mv(1.012, 1.03), 1] }, { duration: mv(320, 480), easing: EASE_STD });
  el.querySelector('.check')?.animate({ scale: [1, mv(1.07, 1.16), 1] }, { duration: mv(300, 440), easing: EASE_STD });
  if (!isVivid()) return;
  el.querySelector('.hicon')?.animate({ rotate: ['0deg', '-10deg', '8deg', '0deg'], scale: [1, 1.14, 1, 1] }, { duration: 520, easing: 'ease-out' });
  sparks(el.querySelector('.check'), color);
}

export const CHEER = [18, 70, 18, 70, 45];
export const CONFETTI = 40;
export const CONFETTI_VIVID = 90;
export const weakDevice = (nav = navigator) => nav.hardwareConcurrency <= 4 || nav.deviceMemory <= 4;
export const confettiCount = (nav = navigator) => mv(CONFETTI, CONFETTI_VIVID) / (weakDevice(nav) ? 2 : 1);
export function celebrate() {
  if (reducedMotion) return;
  navigator.vibrate?.(CHEER);
  requestAnimationFrame(() => requestAnimationFrame(burst));
}
function shock(cx, cy, delay) {
  const s = document.createElement('i');
  s.className = 'shock';
  s.style.left = cx + 'px'; s.style.top = cy + 'px';
  document.body.append(s);
  s.animate([{ transform: 'translate(-50%, -50%) scale(.5)', opacity: .7 }, { transform: `translate(-50%, -50%) scale(${mv(1.5, 2.6)})`, opacity: 0 }],
    { duration: mv(560, 780), delay, easing: EASE_STD, fill: 'backwards' }).onfinish = () => s.remove();
}
function burst() {
  const ring = $('heroProg').closest('.hero-ring'), r = ring.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, n = confettiCount(), spread = mv(190, 320);
  ring.animate({ scale: [1, mv(1.05, 1.12), 1] }, { duration: mv(520, 720), easing: EASE_STD });
  glow($('hero'));
  shock(cx, cy, 0);
  if (isVivid()) shock(cx, cy, 170);
  for (let i = 0; i < n; i++) {
    const p = document.createElement('div');
    p.className = 'confetti';
    p.style.background = COLORS[i % COLORS.length];
    if (i % 3 === 0) p.style.borderRadius = '50%';
    p.style.left = cx + 'px'; p.style.top = cy + 'px';
    document.body.append(p);
    const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * spread;
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 110, sc = .7 + Math.random() * .6;
    p.animate([
      { transform: `translate(-50%, -50%) scale(${sc}) rotate3d(1, 1, 0, 0deg)`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(${sc}) rotate3d(1, 1, 0, ${Math.random() * 720}deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx * 1.25}px, ${dy + 300}px) scale(${sc}) rotate3d(1, .4, 0, ${720 + Math.random() * 900}deg)`, opacity: 0 },
    ], { duration: mv(1200, 1500) + Math.random() * 700, easing: 'cubic-bezier(.2, .7, .4, 1)' }).onfinish = () => p.remove();
  }
}
