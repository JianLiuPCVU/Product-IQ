// Dark tooltip for toolbar icon buttons (product toolbar + Agent toolbar): title + one-line explanation,
// shown on hover and keyboard focus, kept inside the side panel.
const tips = {
  toggleDetails: btn => btn.getAttribute('aria-expanded') === 'true'
    ? ['Hide product details', 'Collapse the brand, category and identifier details.']
    : ['Product details', 'Show the brand, category and identifiers for this product.'],
  refresh: () => ['Refresh data', 'Reload metrics and price history for the selected date range.'],
  analytics: () => ['Open in Pacvue', 'View this product in the Pacvue platform in a new tab.']
};

const tip = document.createElement('div');
tip.className = 'piq-tooltip';
tip.setAttribute('role', 'tooltip');
tip.id = 'piq-tooltip';
tip.hidden = true;
const title = document.createElement('strong'), body = document.createElement('span');
tip.append(title, body);
document.body.append(tip);

let active = null, timer = 0;
const extra = new WeakMap();
function show(btn) {
  if (btn.disabled || !btn.isConnected) return;
  const [t, b] = (extra.get(btn) || tips[btn.id])(btn);
  title.textContent = t; body.textContent = b || '';
  tip.hidden = false;
  const r = btn.getBoundingClientRect(), page = document.body.getBoundingClientRect(), w = tip.offsetWidth, gap = 8, edge = 8;
  const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, page.left + edge), page.right - w - edge);
  tip.style.left = left + scrollX + 'px';
  tip.style.top = r.bottom + gap + scrollY + 'px';
  tip.style.setProperty('--arrow-x', (r.left + r.width / 2 - left) + 'px');
  btn.setAttribute('aria-describedby', tip.id);
  active = btn;
}
function hide() { clearTimeout(timer); tip.hidden = true; active?.removeAttribute('aria-describedby'); active = null; }

function bind(btn) {
  btn.removeAttribute('title'); // avoid the native tooltip showing on top; aria-label stays for screen readers
  btn.addEventListener('mouseenter', () => { clearTimeout(timer); timer = setTimeout(() => show(btn), 250); });
  btn.addEventListener('mouseleave', hide);
  btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) show(btn); });
  btn.addEventListener('blur', hide);
  btn.addEventListener('click', () => { if (active === btn) show(btn); }); // label may change (details open/close)
}
for (const id of Object.keys(tips)) { const btn = document.getElementById(id); if (btn) bind(btn); }
// Other modules (e.g. the Agent toolbar) register their own icon buttons.
export function addTip(btn, fn) { extra.set(btn, fn); bind(btn); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
addEventListener('scroll', hide, {passive: true, capture: true}); // also inner scrollers (Agent chat)

// Every other hint: native title tooltips are replaced by the same dark tooltip (chart hover tooltips are separate).
{
  const tip = document.createElement('div'); tip.className = 'piq-tooltip'; tip.setAttribute('role', 'tooltip'); tip.id = 'piq-title-tip'; tip.hidden = true;
  const head = document.createElement('strong'), body = document.createElement('span'); tip.append(head, body); document.body.append(tip);
  let active = null, timer = 0;
  function grab(el) { const t = el.getAttribute('title'); if (t) { el.dataset.piqTitle = t; el.removeAttribute('title'); } return el.dataset.piqTitle; }
  function show(el) {
    const text = grab(el); if (!text || !el.isConnected) return;
    const [first, ...rest] = text.split('\n');
    tip.classList.toggle('piq-plain', !rest.length);
    head.textContent = rest.length ? first : ''; body.textContent = rest.length ? rest.join('\n') : first;
    tip.hidden = false; tip.classList.remove('piq-above');
    const r = el.getBoundingClientRect(), page = document.body.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, page.left + 8), page.right - w - 8);
    let top = r.bottom + 8; if (top + h > innerHeight - 8) { top = r.top - 8 - h; tip.classList.add('piq-above'); }
    tip.style.left = left + scrollX + 'px'; tip.style.top = top + scrollY + 'px';
    tip.style.setProperty('--arrow-x', (r.left + r.width / 2 - left) + 'px');
    active = el;
  }
  function hide() { clearTimeout(timer); tip.hidden = true; active = null; }
  document.addEventListener('pointerover', e => {
    const el = e.target.closest?.('[title],[data-piq-title]'); if (!el || el === active || el.closest('svg')) return;
    grab(el); clearTimeout(timer); timer = setTimeout(() => show(el), 250);
  });
  document.addEventListener('pointerout', e => { const el = e.target.closest?.('[data-piq-title]'); if (el && !el.contains(e.relatedTarget)) hide(); });
  addEventListener('scroll', hide, { passive: true, capture: true });
  document.addEventListener('pointerdown', hide);
}
