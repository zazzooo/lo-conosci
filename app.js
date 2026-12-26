import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_KEY, TURNSTILE_SITE_KEY } from './config.js';
import { country, t, tn, tNodes, fmt1, tagLabel } from './i18n.js';

// ===================================================================
// Utilità
// ===================================================================
const $ = (id) => document.getElementById(id);
const C = country.code;                       // paese del gioco: 'IT', 'GR'…
const catLabel = (c) => t(`cat_${c}`);
const PROFILE_PROMPT_AT = [5, 25];   // dopo quanti voti chiedere il profilo
const MAX_TAGS = 5;

function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n[k] = v;
  }
  n.append(...children.filter((c) => c != null));
  return n;
}

function setStatus(msg, kind = 'info') {
  const s = $('status');
  s.hidden = !msg;
  s.textContent = msg || '';
  s.dataset.kind = kind;
  if (msg) s.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // visibile anche se lo schermo è scrollato
}

const debounce = (fn, ms) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};

// come public.slugify nel database: latino e greco, senza accenti, ς -> σ
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/ς/g, 'σ').replace(/[^a-z0-9α-ω]+/g, '-').replace(/^-+|-+$/g, '');

// ===================================================================
// Supabase + utente anonimo
// ===================================================================
if (SUPABASE_KEY.startsWith('INCOLLA')) {
  setStatus('Configura la chiave Supabase in config.js', 'error');
  throw new Error('Missing Supabase key');
}
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

let user = null;
async function ensureUser() {
  if (user) return user;
  const { data: { session } } = await sb.auth.getSession();
  if (session) return (user = session.user);
  // Nuovo visitatore: captcha invisibile (solo qui, una volta per browser)
  const captchaToken = await getCaptchaToken();
  const { data, error } = await sb.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined);
  if (error) throw error;
  return (user = data.user);
}

// Cloudflare Turnstile: invisibile, compare solo se Cloudflare ha dubbi sul visitatore
let turnstileLoading = null;
function loadTurnstile() {
  turnstileLoading ??= new Promise((resolve, reject) => {
    const sc = el('script', {
      src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
      async: true, onload: resolve, onerror: () => reject(new Error('Turnstile non caricato')),
    });
    document.head.append(sc);
  });
  return turnstileLoading;
}

// In locale Cloudflare non accetta "localhost": usa la chiave di prova che passa sempre
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const SITE_KEY = LOCAL && TURNSTILE_SITE_KEY ? '1x00000000000000000000AA' : TURNSTILE_SITE_KEY;

async function getCaptchaToken() {
  if (!SITE_KEY) return null;   // captcha non ancora configurato
  await loadTurnstile();
  return new Promise((resolve, reject) => {
    const box = $('turnstile');
    box.replaceChildren();
    window.turnstile.render(box, {
      sitekey: SITE_KEY,
      appearance: 'interaction-only',
      language: 'auto',
      callback: (token) => { box.replaceChildren(); resolve(token); },
      'error-callback': () => reject(Object.assign(new Error(t('captchaFail')), { captcha: true })),
      'timeout-callback': () => reject(Object.assign(new Error(t('captchaTimeout')), { captcha: true })),
    });
  });
}

// ===================================================================
// Media: immagini e YouTube
// ===================================================================
const imgUrl = (path) => sb.storage.from('images').getPublicUrl(path).data.publicUrl;
const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const thumbOf = (it) => (it.media_type === 'youtube' ? ytThumb(it.youtube_id) : imgUrl(it.image_path));

function renderMedia(box, it) {
  box.replaceChildren();
  if (it.media_type === 'youtube') {
    const p = new URLSearchParams({ rel: '0', modestbranding: '1' });
    if (it.youtube_start) p.set('start', it.youtube_start);
    box.append(el('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${it.youtube_id}?${p}`,
      title: it.title,
      allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture',
      allowFullscreen: true,
      loading: 'lazy',
    }));
  } else {
    const img = el('img', { src: imgUrl(it.image_path), alt: it.title });
    box.append(img);
    pixelReveal(img, box);
  }
}

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Effetto arcade: l'immagine compare a blocchi sempre più fini
function pixelReveal(img, box) {
  if (REDUCED_MOTION) return;
  const c = el('canvas', { class: 'reveal', ariaHidden: 'true' });
  box.append(c);
  const steps = [4, 8, 16, 32, 64, 128];
  img.decode().then(() => {
    let i = 0;
    const draw = () => {
      if (!c.isConnected) return;
      if (i >= steps.length) { c.remove(); return; }
      const w = steps[i++];
      c.width = w;
      c.height = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      setTimeout(draw, 90);
    };
    draw();
  }).catch(() => c.remove());
}

// Sfondo: nuvole di pixel retinate (dither Bayer) che scorrono lente
function startBackground() {
  const c = $('bg');
  const ctx = c.getContext('2d');
  const CELL = 8;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  // colore dei pixel accesi dal tema del paese (--bg-px in style.css)
  const PX = (getComputedStyle(document.documentElement).getPropertyValue('--bg-px').trim() || '14 52 30')
    .split(/\s+/).map(Number);
  let W, H, img;
  const resize = () => {
    W = Math.max(1, Math.ceil(c.clientWidth / CELL));
    H = Math.max(1, Math.ceil(c.clientHeight / CELL));
    c.width = W; c.height = H;
    img = ctx.createImageData(W, H);
  };
  const frame = (t) => {
    const s = t / 4000;
    const d = img.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = 0.5
          + 0.30 * Math.sin(x * 0.09 + s) * Math.cos(y * 0.11 - s * 0.7)
          + 0.20 * Math.sin((x + y) * 0.045 + s * 0.4)
          + 0.12 * Math.cos((x - y) * 0.13 - s * 1.3);
        const on = v * 0.55 > BAYER[(y & 3) * 4 + (x & 3)] + 0.12;
        const i = (y * W + x) * 4;
        d[i] = on ? PX[0] : 0; d[i + 1] = on ? PX[1] : 0; d[i + 2] = on ? PX[2] : 0;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  };
  resize();
  new ResizeObserver(() => { resize(); frame(performance.now()); }).observe(c);
  if (REDUCED_MOTION) { frame(0); return; }
  let last = 0;
  const loop = (t) => {
    if (t - last > 120 && !document.hidden) { frame(t); last = t; } // ~8 fps, effetto arcade
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
startBackground();

function parseYouTube(raw) {
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else id = (u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/) || [])[1];
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return { id, start: parseTime(u.searchParams.get('t') || u.searchParams.get('start')) };
}

function parseTime(t) {
  if (!t) return null;
  if (/^\d+s?$/.test(t)) return parseInt(t, 10) || null;
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return null;
  return ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) || null;
}

// Impronte dell'immagine per riconoscere i duplicati
async function sha256Hex(file) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// dHash a 64 bit: resiste a ridimensionamenti, compressione, piccoli ritocchi
async function dHash(file) {
  const bmp = await createImageBitmap(file);
  const W = 72, H = 64; // 9x8 blocchi da 8x8 pixel
  const c = el('canvas', { width: W, height: H });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = [];
  for (let by = 0; by < 8; by++) {
    for (let bx = 0; bx < 9; bx++) {
      let sum = 0;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const i = ((by * 8 + y) * W + (bx * 8 + x)) * 4;
          sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        }
      }
      g.push(sum);
    }
  }
  let h = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) h = (h << 1n) | (g[y * 9 + x] > g[y * 9 + x + 1] ? 1n : 0n);
  }
  return BigInt.asIntN(64, h).toString(); // bigint con segno, come Postgres
}

async function compress(file, maxSide = 1024, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
}

// ===================================================================
// Tabs
// ===================================================================
function showTab(name) {
  document.querySelectorAll('[role=tab]').forEach((b) =>
    b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== name; });
  setStatus('');
  if (name === 'classifica') loadBoard();
  if (name === 'vota' && !current) nextCard();
  $('screen').scrollTo({ top: 0 });
}
document.querySelectorAll('[role=tab]').forEach((b) =>
  b.addEventListener('click', () => showTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((a) =>
  a.addEventListener('click', (e) => { e.preventDefault(); showTab(a.dataset.goto); }));

// ===================================================================
// VOTA
// ===================================================================
let queue = [];
let current = null;
let votesGiven = 0;
let hasProfile = false;

function renderCard(it) {
  current = it;
  $('card').hidden = !it;
  $('empty').hidden = !!it;
  if (!it) return;
  renderMedia($('card-media'), it);
  $('card-cat').textContent = catLabel(it.category);
  $('card-title').textContent = it.title;
  $('card-desc').textContent = it.description || '';
  $('card-desc').hidden = !it.description;
  $('card-tags').replaceChildren(...(it.tags || []).map((g) => el('span', { class: 'tag' }, `#${tagLabel(g)}`)));
  $('scores').hidden = false;
  $('scores').querySelectorAll('button').forEach((b) => {
    b.disabled = false;
    b.classList.toggle('prev', Number(b.dataset.score) === it.myScore);
  });
  $('prev-vote').hidden = !it.myScore;
  if (it.myScore) {
    $('prev-vote').replaceChildren(...tNodes('prevVote', { b: el('b', {}, String(it.myScore)) }));
  }
  $('result').hidden = true;
}

// Mescola (Fisher-Yates)
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Finite le novità: ripropone a caso proposte già votate, col tuo voto di prima.
async function revoteBatch(n = 10) {
  const { data: mine, error } = await sb.from('votes')
    .select('item_id, score, items!inner(country)').eq('items.country', C);
  if (error) throw error;
  const myScore = new Map(mine.map((v) => [v.item_id, v.score]));
  const ids = shuffle(mine.map((v) => v.item_id).filter((id) => id !== current?.id)).slice(0, n);
  if (!ids.length) return [];
  const { data, error: e2 } = await sb.from('item_stats').select('*').in('id', ids).eq('country', C);
  if (e2) throw e2;
  const byId = new Map(data.map((d) => [d.id, d]));
  return ids.filter((id) => byId.has(id)).map((id) => ({ ...byId.get(id), myScore: myScore.get(id) }));
}

async function nextCard() {
  try {
    if (!queue.length) {
      const { data, error } = await sb.rpc('next_items', { n: 10, p_country: C });
      if (error) throw error;
      queue = data.filter((i) => i.id !== current?.id);
      if (!queue.length) queue = await revoteBatch(); // gioco infinito
    }
    renderCard(queue.shift() || null);
    if (queue[0]?.media_type === 'image') new Image().src = thumbOf(queue[0]); // precarica
  } catch (e) {
    console.error(e);
    setStatus(t('loadError'), 'error');
  }
}

// Apre una proposta specifica (es. "esiste già → votala")
async function openItem(id) {
  const { data, error } = await sb.from('item_stats').select('*').eq('id', id).maybeSingle();
  if (error || !data) { setStatus(t('itemUnavailable'), 'error'); return; }
  const { data: mine } = await sb.from('votes').select('score').eq('item_id', id).maybeSingle();
  queue = queue.filter((i) => i.id !== id);
  showTab('vota');
  renderCard({ ...data, myScore: mine?.score });
}

async function showResult(id, changedFrom = null) {
  const { data: s } = await sb.from('item_stats')
    .select('votes, avg_10, pct_known').eq('id', id).maybeSingle();
  $('scores').hidden = true;
  $('prev-vote').hidden = true;
  $('result').hidden = false;
  if (s) {
    const pct = s.pct_known ?? 0;
    const changed = changedFrom == null ? ''
      : changedFrom === current.myScore ? t('voteConfirmed')
      : t('voteChanged', { a: changedFrom, b: current.myScore });
    $('result-text').textContent = changed +
      t('result', { pct, avg: fmt1(s.avg_10), votes: tn('votesIn', s.votes) });
    $('result-bar').style.width = `${pct}%`;
  } else {
    $('result-text').textContent = t('voteSaved');
    $('result-bar').style.width = '0';
  }
  $('next').focus();
}

$('scores').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-score]');
  if (!btn || !current) return;
  const buttons = $('scores').querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  const score = Number(btn.dataset.score);
  const before = current.myScore;
  let { error } = await sb.from('votes').insert({ item_id: current.id, score });
  const isNew = !error;
  if (error?.code === '23505') { // avevi già votato: aggiorna il tuo voto
    ({ error } = await sb.from('votes').update({ score }).eq('item_id', current.id));
  }
  if (error) {
    console.error(error);
    setStatus(t('voteFailed'), 'error');
    buttons.forEach((b) => { b.disabled = false; });
    return;
  }
  current.myScore = score;
  await showResult(current.id, isNew ? null : before);
  if (isNew) {
    votesGiven += 1;
    if (!hasProfile && PROFILE_PROMPT_AT.includes(votesGiven)) openProfile();
  }
});
$('next').addEventListener('click', nextCard);

// Segnalazioni
$('report-btn').addEventListener('click', () => {
  $('report-note').value = '';
  $('report-dlg').returnValue = '';
  $('report-dlg').showModal();
});
$('report-dlg').addEventListener('close', async () => {
  if ($('report-dlg').returnValue !== 'send' || !current) return;
  const reason = $('report-dlg').querySelector('input[name=reason]:checked').value;
  const note = $('report-note').value.trim() || null;
  const { error } = await sb.from('reports').insert({ item_id: current.id, reason, note });
  if (error && error.code !== '23505') {
    setStatus(t('reportFailed'), 'error');
    return;
  }
  setStatus(t('reportThanks'), 'ok');
  nextCard();
});

// ===================================================================
// PROFILO (facoltativo)
// ===================================================================
let regionsLoaded = false;

// Regioni del paese, in ordine alfabetico, con "vivo all'estero" in fondo
let regionsCache = null;
async function countryRegions() {
  if (!regionsCache) {
    const { data } = await sb.from('regions').select('code, name').eq('country', C).order('name');
    const rows = data || [];
    const abroad = (r) => r.code.endsWith('99');
    regionsCache = [...rows.filter((r) => !abroad(r)), ...rows.filter(abroad)];
  }
  return regionsCache;
}

async function openProfile() {
  if (!regionsLoaded) {
    const thisYear = new Date().getFullYear();
    for (let y = thisYear - 10; y >= 1920; y--) $('p-year').append(el('option', { value: y }, String(y)));
    for (const r of await countryRegions()) $('p-region').append(el('option', { value: r.code }, r.name));
    regionsLoaded = true;
  }
  // un profilo per paese: qui solo quello della versione che stai giocando
  const { data: p } = await sb.from('profiles').select('birth_year, region_code, gender')
    .eq('country', C).maybeSingle();
  $('p-year').value = p?.birth_year ?? '';
  $('p-region').value = p?.region_code ?? '';
  $('p-gender').value = p?.gender ?? '';
  $('profile-dlg').returnValue = '';
  $('profile-dlg').showModal();
}
$('open-profile').addEventListener('click', openProfile);

$('profile-dlg').addEventListener('close', async () => {
  if ($('profile-dlg').returnValue !== 'save') return;
  const row = {
    user_id: user.id,
    country: C,
    birth_year: $('p-year').value ? Number($('p-year').value) : null,
    region_code: $('p-region').value || null,
    gender: $('p-gender').value || null,
    // niente updated_at: il database non lo accetta in creazione (permessi per colonna)
  };
  const { error } = await sb.from('profiles').upsert(row, { onConflict: 'user_id,country' });
  if (error) { console.error(error); setStatus(t('profileFailed'), 'error'); return; }
  hasProfile = true;
  setStatus(t('profileSaved'), 'ok');
});

// ===================================================================
// PROPONI
// ===================================================================
const draft = { type: 'image', file: null, sha: null, phash: null, yt: null, tags: [] };
let blockingDuplicate = null;

document.querySelectorAll('input[name=mtype]').forEach((r) => r.addEventListener('change', () => {
  draft.type = r.value;
  $('drop').hidden = draft.type !== 'image';
  $('yt-box').hidden = draft.type !== 'youtube';
  checkSimilar();
}));

$('file').addEventListener('change', async () => {
  const f = $('file').files[0];
  draft.file = f || null;
  draft.sha = draft.phash = null;
  if (!f) return;
  $('preview').src = URL.createObjectURL(f);
  $('preview').hidden = false;
  $('drop-hint').hidden = true;
  try {
    [draft.sha, draft.phash] = await Promise.all([sha256Hex(f), dHash(f)]);
  } catch (e) {
    console.error(e);
    setStatus(t('badImage'), 'error');
  }
  checkSimilar();
});

$('yt-url').addEventListener('input', debounce(() => {
  draft.yt = parseYouTube($('yt-url').value);
  $('yt-preview').hidden = !draft.yt;
  if (draft.yt) $('yt-preview').src = ytThumb(draft.yt.id);
  checkSimilar();
}, 300));

$('title').addEventListener('input', debounce(() => checkSimilar(), 400));

// --- Tag ---
function renderTags() {
  const box = $('tag-input');
  box.querySelectorAll('.tag').forEach((n) => n.remove());
  draft.tags.forEach((g, i) => {
    box.insertBefore(el('span', { class: 'tag' }, `#${g} `,
      el('button', { type: 'button', ariaLabel: t('tagRemove', { t: g }), onclick: () => { draft.tags.splice(i, 1); renderTags(); checkSimilar(); } }, '×')),
    $('tag-text'));
  });
  $('tag-text').disabled = draft.tags.length >= MAX_TAGS;
  $('tag-text').placeholder = draft.tags.length >= MAX_TAGS ? t('tagMax') : t('tagPlaceholder');
}

function addTag(raw) {
  const g = raw.trim().replace(/^#/, '').slice(0, 30);
  if (slugify(g).length < 2) return;
  if (draft.tags.some((x) => slugify(x) === slugify(g))) return;
  if (draft.tags.length >= MAX_TAGS) return;
  draft.tags.push(g);
  renderTags();
  checkSimilar();
}

$('tag-text').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    addTag($('tag-text').value);
    $('tag-text').value = '';
  } else if (e.key === 'Backspace' && !$('tag-text').value && draft.tags.length) {
    draft.tags.pop();
    renderTags();
    checkSimilar();
  }
});
$('tag-text').addEventListener('change', () => { // scelta dal suggerimento
  if ($('tag-text').value.includes(',')) {
    $('tag-text').value.split(',').forEach(addTag);
    $('tag-text').value = '';
  }
});
$('tag-text').addEventListener('input', debounce(async () => {
  const s = slugify($('tag-text').value);
  if (s.length < 2) return;
  // solo tag già usati da proposte di questo paese
  const { data } = await sb.from('tags').select('name, item_tags!inner(items!inner(country))')
    .like('slug', `${s}%`).eq('item_tags.items.country', C).limit(8);
  $('tag-suggest').replaceChildren(...(data || []).map((g) => el('option', { value: tagLabel(g.name) })));
}, 250));

// --- Ricerca duplicati mentre compili ---
const checkSimilar = debounce(async () => {
  const title = $('title').value.trim();
  const params = {
    p_title: title || null,
    p_tags: draft.tags,
    p_image_sha256: draft.type === 'image' ? draft.sha : null,
    p_image_phash: draft.type === 'image' ? draft.phash : null,
    p_youtube_id: draft.type === 'youtube' ? draft.yt?.id ?? null : null,
    p_country: C,
  };
  if (!params.p_title && !params.p_image_sha256 && !params.p_youtube_id && !draft.tags.length) {
    renderSimilar([]);
    return;
  }
  await ensureUser();
  const { data, error } = await sb.rpc('find_similar', params);
  if (error) { console.error(error); return; }
  renderSimilar(data || []);
}, 250);

function renderSimilar(list) {
  const box = $('similar');
  blockingDuplicate = list.find((s) => s.match === 'exact' || s.match === 'very_similar') || null;
  $('submit').disabled = !!blockingDuplicate;
  box.hidden = !list.length;
  if (!list.length) { box.replaceChildren(); return; }
  const head = blockingDuplicate
    ? el('p', { class: 'sim-head block' }, t('dupBlock'))
    : el('p', { class: 'sim-head' }, t('dupMaybe'));
  const items = (blockingDuplicate ? [blockingDuplicate] : list).map((s) => el('li', {},
    el('img', { src: thumbOf(s), alt: '' }),
    el('span', {}, s.title),
    el('button', { type: 'button', class: 'secondary', onclick: () => openItem(s.id) }, t('voteIt'))));
  box.replaceChildren(head, el('ul', {}, ...items));
}

// --- Invio ---
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = $('title').value.trim();
  if ($('tag-text').value.trim()) { addTag($('tag-text').value); $('tag-text').value = ''; }

  if (draft.type === 'image' && !draft.file) return setStatus(t('needPhoto'), 'error');
  if (draft.type === 'youtube' && !draft.yt) return setStatus(t('badYoutube'), 'error');
  if (title.length < 2) return setStatus(t('needTitle'), 'error');
  if (blockingDuplicate) return;

  $('submit').disabled = true;
  setStatus(t('sending'));
  let uploaded = null;
  try {
    const u = await ensureUser();
    if (draft.type === 'image') {
      const blob = await compress(draft.file);
      uploaded = `${u.id}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from('images').upload(uploaded, blob, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
    }
    const { data, error } = await sb.rpc('create_item', {
      p_title: title,
      p_category: $('category').value,
      p_media_type: draft.type,
      p_description: $('description').value.trim() || null,
      p_image_path: uploaded,
      p_image_sha256: draft.type === 'image' ? draft.sha : null,
      p_image_phash: draft.type === 'image' ? draft.phash : null,
      p_youtube_id: draft.type === 'youtube' ? draft.yt.id : null,
      p_youtube_start: draft.type === 'youtube' ? draft.yt.start : null,
      p_tags: draft.tags,
      p_country: C,
    });
    if (error) throw error;
    if (data.status === 'duplicate') {
      if (uploaded) await sb.storage.from('images').remove([uploaded]);
      setStatus(t('existsGo'), 'info');
      openItem(data.id);
      return;
    }
    resetForm();
    setStatus(t('proposed'), 'ok');
  } catch (err) {
    console.error(err);
    if (uploaded) await sb.storage.from('images').remove([uploaded]);
    const msg = err.code === '23505' ? t('alreadyProposed')
      : err.code === 'P0001' ? t('dailyLimit')
      : C === 'IT' && err.message ? err.message   // i messaggi del database sono in italiano
      : t('unknownError');
    setStatus(t('sendFailed', { msg }), 'error');
  } finally {
    $('submit').disabled = !!blockingDuplicate;
  }
});

function resetForm() {
  $('form').reset();
  Object.assign(draft, { type: 'image', file: null, sha: null, phash: null, yt: null, tags: [] });
  $('preview').hidden = true;
  $('drop-hint').hidden = false;
  $('drop').hidden = false;
  $('yt-box').hidden = true;
  $('yt-preview').hidden = true;
  renderTags();
  renderSimilar([]);
}

// ===================================================================
// CLASSIFICA
// ===================================================================
let boardCat = '';
let boardTag = '';

let boardMode = 'list';
function loadBoard() { return boardMode === 'cloud' ? loadCloud() : loadList(); }

async function loadList() {
  let q = sb.from('item_stats')
    .select('id, title, category, media_type, image_path, youtube_id, tags, votes, avg_10, pct_known, rank_score')
    .eq('country', C)
    .gt('votes', 0)
    .order('rank_score', { ascending: false })
    .limit(50);
  if (boardCat) q = q.eq('category', boardCat);
  if (boardTag) q = q.contains('tags', [boardTag]);
  const { data, error } = await q;
  const board = $('board');
  board.replaceChildren();
  $('tag-filter').hidden = !boardTag;
  $('tag-filter').replaceChildren(t('tagFilter', { t: tagLabel(boardTag) }),
    el('button', { class: 'link small', onclick: () => { boardTag = ''; loadBoard(); } }, t('remove')));
  if (error) { console.error(error); setStatus(t('boardFailed'), 'error'); return; }
  if (!data.length) {
    board.append(el('li', { class: 'empty' }, t('boardEmpty')));
    return;
  }
  for (const it of data) {
    const pct = it.pct_known ?? 0;
    board.append(el('li', { onclick: (e) => { if (!e.target.closest('.tag')) openItem(it.id); } },
      el('img', { src: thumbOf(it), alt: '', loading: 'lazy' }),
      el('div', { class: 'info' },
        el('strong', {}, it.title),
        el('small', {}, t('boardMeta', { cat: catLabel(it.category), avg: fmt1(it.avg_10), votes: tn('votesCount', it.votes) })),
        el('div', { class: 'tags' }, ...(it.tags || []).slice(0, 3).map((g) =>
          el('button', { class: 'tag', onclick: () => { boardTag = g; loadBoard(); } }, `#${tagLabel(g)}`))),
        el('div', { class: 'bar' }, el('div', { style: `width:${pct}%` }))),
      el('span', { class: 'pct' }, `${pct}%`)));
  }
}

document.querySelectorAll('input[name=board-mode]').forEach((r) =>
  r.addEventListener('change', () => {
    boardMode = r.value;
    $('board-list').hidden = boardMode !== 'list';
    $('cloud-view').hidden = boardMode !== 'cloud';
    loadBoard();
  }));

// ---------- Word cloud ----------
let cloudWords = [];
let cloudRegionsLoaded = false;

async function loadCloud() {
  const sel = $('cloud-region');
  if (!cloudRegionsLoaded) {
    for (const r of await countryRegions()) sel.append(el('option', { value: r.code }, r.name));
    cloudRegionsLoaded = true;
  }
  const region = sel.value;
  const regionName = sel.selectedOptions[0]?.textContent;
  const note = $('cloud-note');
  let words = [];
  try {
    if (!region) {
      const { data, error } = await sb.from('item_stats').select('id, title, votes, pct_known')
        .eq('country', C).gt('votes', 0).order('votes', { ascending: false }).limit(80);
      if (error) throw error;
      words = data.map((d) => ({ id: d.id, title: d.title, votes: d.votes,
        known: Math.round(((d.pct_known ?? 0) * d.votes) / 100) }));
      note.replaceChildren(words.length ? tn('cloudCountry', words.length) : t('cloudEmpty'));
    } else {
      const [cloud, rv] = await Promise.all([
        sb.from('item_cloud_by_region').select('item_id, title, votes, known')
          .eq('region_code', region).order('votes', { ascending: false }).limit(80),
        sb.from('region_voters').select('voters').eq('region_code', region).maybeSingle(),
      ]);
      if (cloud.error) throw cloud.error;
      words = cloud.data.map((d) => ({ id: d.item_id, title: d.title, votes: d.votes, known: d.known }));
      const voters = rv.data?.voters ?? 0;
      const who = tn('people', voters);
      note.replaceChildren(t(words.length ? 'cloudRegion' : 'cloudRegionWait', { region: regionName, who }),
        !words.length && !hasProfile
          ? el('button', { class: 'link', onclick: openProfile }, t('setRegion')) : null);
    }
  } catch (e) {
    console.error(e);
    note.replaceChildren(t('cloudFailed'));
    words = [];
  }
  cloudWords = words;
  await document.fonts.ready;
  renderCloud();
}
$('cloud-region').addEventListener('change', loadCloud);

// Disposizione a spirale: le parole più pesanti al centro, nessuna sovrapposizione.
function renderCloud() {
  const box = $('cloud');
  box.replaceChildren();
  box.style.height = '0';
  const W = box.clientWidth;
  if (!cloudWords.length || !W) return;
  // stima prudente: con pochi voti il peso tende al 50% (Laplace)
  const items = cloudWords.map((w) => ({ ...w, weight: (w.known + 1) / (w.votes + 2), pct: w.known / w.votes }))
    .sort((a, b) => b.weight - a.weight || b.votes - a.votes);
  const wMin = Math.min(...items.map((i) => i.weight));
  const wMax = Math.max(...items.map((i) => i.weight));
  const fMin = W < 500 ? 16 : 18;
  const fMax = Math.max(30, Math.min(60, W / 13));
  const placed = [];
  const PAD = 6;
  items.forEach((it, idx) => {
    const k = wMax > wMin ? (it.weight - wMin) / (wMax - wMin) : 1;
    let f = Math.round(fMin + (fMax - fMin) * k ** 1.6); // più contrasto tra grandi e piccole
    const tier = it.pct >= 0.7 ? 'w-hi' : it.pct >= 0.4 ? 'w-mid' : 'w-lo';
    const b = el('button', {
      class: `cloud-word ${tier}`,
      title: t('wordTitle', { title: it.title, pct: Math.round(it.pct * 100), votes: tn('votesIn', it.votes) }),
      onclick: () => openItem(it.id),
    }, it.title);
    b.style.fontSize = `${f}px`;
    b.style.animationDelay = `${Math.min(idx, 30) * 25}ms`;
    box.append(b);
    let w = b.offsetWidth;
    if (w > W) { f = Math.floor((f * W) / w) - 1; b.style.fontSize = `${f}px`; w = b.offsetWidth; }
    const h = b.offsetHeight;
    for (let s = 0; s < 8000; s++) {
      const a = s * 0.25;
      const r = 1.6 * a;
      const x = W / 2 + r * Math.cos(a) - w / 2;
      const y = 0.45 * r * Math.sin(a) - h / 2;
      if (x < 0 || x + w > W) continue;
      if (placed.some((p) => x < p.x + p.w + PAD && x + w + PAD > p.x && y < p.y + p.h + PAD && y + h + PAD > p.y)) continue;
      placed.push({ x, y, w, h, b });
      return;
    }
    b.remove(); // nessun posto (non dovrebbe succedere)
  });
  const top = Math.min(...placed.map((p) => p.y));
  const bottom = Math.max(...placed.map((p) => p.y + p.h));
  for (const p of placed) { p.b.style.left = `${p.x}px`; p.b.style.top = `${p.y - top}px`; }
  box.style.height = `${bottom - top}px`;
}
let cloudW = 0;
new ResizeObserver(debounce(() => {
  const w = $('cloud').clientWidth;
  if (w && w !== cloudW && !$('cloud-view').hidden) { cloudW = w; renderCloud(); }
}, 150)).observe($('cloud'));

$('filters').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-cat]');
  if (!b) return;
  boardCat = b.dataset.cat;
  $('filters').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  loadBoard();
});

// ===================================================================
// Avvio
// ===================================================================
try {
  await ensureUser();
  // voti e profilo contano per paese: la domanda sul profilo arriva anche nella nuova versione
  const [{ count }, { data: prof }] = await Promise.all([
    sb.from('votes').select('item_id, items!inner(country)', { count: 'exact', head: true }).eq('items.country', C),
    sb.from('profiles').select('user_id').eq('country', C).maybeSingle(),
  ]);
  votesGiven = count || 0;
  hasProfile = !!prof;
  await nextCard();
} catch (e) {
  console.error(e);
  setStatus(e.captcha ? e.message : t('connectFailed'), 'error');
}
