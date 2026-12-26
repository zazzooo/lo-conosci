// Paese e lingua: carica countries/<xx>.js, traduce la pagina, disegna la mappa.
// Gira prima di app.js e non dipende da Supabase, così la pagina compare subito.
import { COUNTRIES } from './countries/index.js';
import base from './countries/it.js';

const html = document.documentElement;
let country = base;
if (html.dataset.country && html.dataset.country !== 'IT') {
  try {
    country = (await import(`./countries/${html.dataset.country.toLowerCase()}.js`)).default;
  } catch (e) {
    console.error(e);
    html.dataset.country = 'IT';
  }
}
html.dataset.country = country.code;
html.lang = country.lang;

export { country, COUNTRIES };

// t('result', { pct: 80 }) -> "Lo conosce il 80% …"   (chiave mancante -> italiano)
export function t(key, vars = {}) {
  let s = country.strings[key] ?? base.strings[key] ?? key;
  if (Array.isArray(s)) s = s[1];
  return fill(s, vars);
}
// plurali: tn('votesIn', 1) -> "1 voto", tn('votesIn', 3) -> "3 voti"
export function tn(key, n, vars = {}) {
  const s = country.strings[key] ?? base.strings[key];
  return fill(Array.isArray(s) ? s[n === 1 ? 0 : 1] : s, { n, ...vars });
}
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

// Come t(), ma i valori possono essere nodi DOM (es. il voto in grassetto)
export function tNodes(key, vars = {}) {
  const s = country.strings[key] ?? base.strings[key];
  return s.split(/(\{\w+\})/).filter(Boolean).map((p) => {
    const k = p.match(/^\{(\w+)\}$/)?.[1];
    return k && k in vars ? vars[k] : p;
  });
}

export const fmt1 = (x) => Number(x).toLocaleString(country.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Greco: nei tag salvati la sigma finale è normalizzata in σ, a schermo torna ς
export const tagLabel = (t) => (country.lang === 'el' ? t.replace(/σ(?=$|[^\p{L}])/gu, 'ς') : t);

// ---------- Traduzione della pagina ----------
function applyStrings() {
  document.title = t('title');
  document.querySelector('meta[name=description]')?.setAttribute('content', t('description'));
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of document.querySelectorAll('[data-i18n-html]')) n.innerHTML = t(n.dataset.i18nHtml);
  for (const n of document.querySelectorAll('[data-i18n-ph]')) n.placeholder = t(n.dataset.i18nPh);
  for (const n of document.querySelectorAll('[data-i18n-aria]')) n.setAttribute('aria-label', t(n.dataset.i18nAria));
  // testi usati nei ::before / ::after del CSS
  html.style.setProperty('--t-hiscore', JSON.stringify(t('hiscore')));
  html.style.setProperty('--t-cloud', JSON.stringify(t('cloudHeading')));
  html.style.setProperty('--t-mine', JSON.stringify(t('mine')));
}

// ---------- Mappa pixel nell'insegna ----------
// rows: stringhe con "x" = terra; il contorno sono le celle vuote che toccano la terra,
// tranne gli stretti larghi un pixel (golfi, "dita"), lasciati vuoti perché si leggano.
function mapSvg({ rows, fill, outline }) {
  const H = rows.length;
  const W = Math.max(...rows.map((r) => r.length));
  const land = (x, y) => rows[y]?.[x] === 'x';
  const cells = [];
  for (let y = -1; y <= H; y++) {
    for (let x = -1; x <= W; x++) {
      if (land(x, y)) cells.push([x, y, fill(x, y, land)]);
      else if ((land(x - 1, y) && land(x + 1, y)) || (land(x, y - 1) && land(x, y + 1))) continue; // stretto di mare: resta vuoto
      else if (land(x - 1, y) || land(x + 1, y) || land(x, y - 1) || land(x, y + 1)) cells.push([x, y, outline]);
    }
  }
  // unisce i pixel vicini dello stesso colore sulla stessa riga
  const rects = [];
  for (const [x, y, c] of cells) {
    const last = rects[rects.length - 1];
    if (last && last.y === y && last.c === c && last.x + last.w === x) last.w += 1;
    else rects.push({ x, y, w: 1, c });
  }
  return { viewBox: `-1 -1 ${W + 2} ${H + 2}`,
    body: rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.c}"/>`).join('') };
}

function applyMap() {
  if (!country.map) return;
  const { viewBox, body } = mapSvg(country.map);
  for (const svg of document.querySelectorAll('svg.boot')) {
    svg.setAttribute('viewBox', viewBox);
    svg.innerHTML = body;
  }
}

// ---------- Scelta del paese ----------
function setupCountryPicker() {
  const btn = document.getElementById('country-btn');
  const dlg = document.getElementById('country-dlg');
  const list = document.getElementById('country-list');
  if (!btn || !dlg || !list) return;
  btn.textContent = country.flag;
  list.replaceChildren(...COUNTRIES.map((c) => {
    const a = document.createElement('a');
    a.href = `?c=${c.code.toLowerCase()}`;
    a.className = 'country-opt';
    a.textContent = `${c.flag}  ${c.name}`;
    if (c.code === country.code) a.setAttribute('aria-current', 'true');
    return a;
  }));
  btn.addEventListener('click', () => dlg.showModal());
}

applyStrings();
applyMap();
setupCountryPicker();
html.classList.add('i18n-ready');
