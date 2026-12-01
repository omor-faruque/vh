const $ = s => document.querySelector(s);
const AUTOPLAY_MS = 4000;
const ZOOM_SCALE = 2.2;
const S = { listings: [], cur: null, i: 0, playing: false, timer: null, zoomed: false };
let toastT;
let pan = { x: 0, y: 0 };
const pretty = id => id.replace(/_/g, ' ');
const formatPrice = price => '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(price);

async function init() {
  try { S.listings = (await (await fetch('manifest.json', { cache: 'no-store' })).json()).listings || []; } catch {}
  $('#listing').innerHTML = S.listings.map(l => `<option value="${l.id}">${pretty(l.id)} · ${l.count} photos</option>`).join('');
  $('#listing').onchange = e => { location.hash = `#${encodeURIComponent(e.target.value)}/1`; };
  buildHome();
  addEventListener('hashchange', route);
  route();
}

/* ---------- routing: "#" = library, "#ID/N" = viewer ---------- */
function route() {
  const [id, n] = decodeURIComponent(location.hash.slice(1)).split('/');
  const l = S.listings.find(x => x.id === id);
  if (!l) return showHome();
  $('#home').hidden = true; $('#app').hidden = false;
  document.title = `${pretty(id)} · Photo Library`;
  if (S.cur?.id !== id) load(id, (parseInt(n) || 1) - 1); else go((parseInt(n) || 1) - 1, true);
}
function showHome() {
  stopPlay(); setZoom(false);
  $('#app').hidden = true; $('#home').hidden = false;
  document.title = 'Photo Library';
}

/* ---------- library page ---------- */
function buildHome() {
  const L = S.listings, photos = L.reduce((a, l) => a + l.count, 0);
  $('#stats').innerHTML = L.length
    ? `<b>${L.length}</b> listing${L.length > 1 ? 's' : ''} &nbsp;·&nbsp; <b>${photos}</b> photos`
    : '';
  $('#empty').hidden = !!L.length;
  $('#tools').hidden = !L.length;
  $('#search').oninput = renderCards;
  $('#sort').onchange = renderCards;
  renderCards();
}
function renderCards() {
  const q = $('#search').value.trim().toLowerCase(), sort = $('#sort').value;
  const L = S.listings.filter(l => (l.id + ' ' + pretty(l.id)).toLowerCase().includes(q));
  L.sort(sort === 'photos' ? (a, b) => b.count - a.count
       : sort === 'az' ? (a, b) => a.id.localeCompare(b.id)
       : (a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));

  $('#cards').innerHTML = L.length ? L.map((l, k) => {
    const im = l.images, multi = im.length >= 3;
    const photosHtml = (multi ? im.slice(0, 3) : im.slice(0, 1))
      .map(src => `<div class="ph"><img loading="lazy" src="${src}" alt=""></div>`).join('');
    const d = new Date(l.addedAt);
    const date = isNaN(d) ? '' : `Added ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    return `<a class="card" href="#${encodeURIComponent(l.id)}/1" style="--d:${Math.min(k, 12) * 55}ms">
      <div class="cover ${multi ? '' : 'single'}">${photosHtml}</div>
      <span class="badge">📷 ${l.count} photos</span>
      ${l.price != null ? `<span class="badge price-badge">${formatPrice(l.price)}</span>` : ''}
      <div class="info"><div><h3>${pretty(l.id)}</h3><small>${date}</small></div><span class="open">→</span></div>
    </a>`;
  }).join('') : `<p class="none">No listings match “${q.replace(/[<>&]/g, '')}”.</p>`;
}

function load(id, i) {
  stopPlay(); setZoom(false);
  S.cur = S.listings.find(l => l.id === id);
  $('#listing').value = id;
  $('#price').hidden = S.cur.price == null;
  $('#price').textContent = S.cur.price == null ? '' : formatPrice(S.cur.price);
  const imgs = S.cur.images;

  $('#track').innerHTML = imgs.map((src, k) =>
    `<div class="slide"><img data-src="${src}" alt="Photo ${k + 1}" draggable="false"></div>`).join('');
  $('#thumbs').innerHTML = imgs.map((src, k) =>
    `<button aria-label="Photo ${k + 1}"><img loading="lazy" src="${src}" alt=""></button>`).join('');
  $('#grid').innerHTML = imgs.map((src, k) => `<img loading="lazy" src="${src}" data-k="${k}" alt="Photo ${k + 1}">`).join('');

  [...$('#thumbs').children].forEach((b, k) => b.onclick = () => go(k));
  $('#range').max = imgs.length;
  go(i, true);
}

function go(i, instant) {
  const n = S.cur.images.length;
  const previous = S.i;
  setZoom(false);
  S.i = ((i % n) + n) % n;
  const track = $('#track');
  instant = instant || Math.abs(S.i - previous) > 1;
  if (instant) { track.style.transition = 'none'; }
  track.style.transform = `translateX(${-S.i * 100}%)`;
  if (instant) { track.offsetHeight; track.style.transition = ''; }

  // Keep only nearby full-resolution slides decoded to limit memory use.
  const nearby = new Set([0, 1, -1, 2].map(d => (S.i + d + n) % n));
  [...track.children].forEach((slide, k) => {
    if (nearby.has(k)) return;
    const img = slide.querySelector('img');
    img.onload = null; img.onerror = null;
    img.removeAttribute('src'); img.classList.remove('ready');
  });
  [0, 1, -1, 2].forEach(d => {
    const el = track.children[(S.i + d + n) % n]?.querySelector('img');
    if (el && !el.hasAttribute('src')) {
      el.onload = () => el.classList.add('ready');
      el.onerror = () => { if (el.closest('.slide').classList.contains('active')) toast('Could not load this photo'); };
      el.src = el.dataset.src;
    } else if (el?.complete && el.naturalWidth) el.classList.add('ready');
  });
  [...track.children].forEach((s, k) => s.classList.toggle('active', k === S.i));
  [...$('#thumbs').children].forEach((b, k) => {
    b.classList.toggle('active', k === S.i);
    if (k === S.i) b.scrollIntoView({ inline: 'center', block: 'nearest' });
  });

  const current = track.children[S.i]?.querySelector('img');
  if (current?.complete && current.hasAttribute('src') && !current.naturalWidth) toast('Could not load this photo');
  $('#counter').textContent = `${S.i + 1} / ${n}`;
  $('#range').value = S.i + 1;
  history.replaceState(null, '', `#${encodeURIComponent(S.cur.id)}/${S.i + 1}`);
  if (S.playing) restartProgress();
}
const next = () => go(S.i + 1);
const prev = () => go(S.i - 1);

/* ---------- slideshow ---------- */
function restartProgress() {
  const p = $('#progress');
  clearTimeout(S.timer);
  p.classList.remove('run'); p.offsetHeight;
  p.style.setProperty('--ms', AUTOPLAY_MS + 'ms');
  p.classList.add('run');
  S.timer = setTimeout(next, AUTOPLAY_MS);
}
function startPlay() { setZoom(false); S.playing = true; $('#btnPlay').textContent = '❚❚'; $('#btnPlay').classList.add('on'); restartProgress(); }
function stopPlay() {
  S.playing = false; clearTimeout(S.timer);
  $('#progress').classList.remove('run');
  $('#btnPlay').textContent = '▶'; $('#btnPlay').classList.remove('on');
}
const togglePlay = () => S.playing ? stopPlay() : startPlay();

/* ---------- zoom ---------- */
function setZoom(on) {
  const img = $('#track').children[S.i]?.querySelector('img');
  if (on && (!img || !img.naturalWidth)) { toast('Photo is not ready to zoom'); return; }
  if (on) stopPlay();
  S.zoomed = on;
  pan = { x: 0, y: 0 };
  $('#stage').classList.toggle('zoomed', on);
  $('#btnZoom').classList.toggle('on', on);
  $('#btnZoom').setAttribute('aria-pressed', String(on));
  if (img) img.style.transform = on ? `scale(${ZOOM_SCALE})` : '';
}

function moveZoom(x, y) {
  const img = $('#track').children[S.i].querySelector('img');
  const stage = $('#stage');
  const fit = Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight);
  const maxX = Math.max(0, (img.naturalWidth * fit * ZOOM_SCALE - stage.clientWidth) / 2);
  const maxY = Math.max(0, (img.naturalHeight * fit * ZOOM_SCALE - stage.clientHeight) / 2);
  pan = { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
  img.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${ZOOM_SCALE})`;
}

/* click / tap on the photo -> next photo */
function onPhoto(x, y) {
  const im = $('#track').children[S.i]?.querySelector('img');
  if (!im || !im.naturalWidth) return false;
  const r = im.getBoundingClientRect(), s = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight);
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  const l = r.left + (r.width - w) / 2, t = r.top + (r.height - h) / 2;
  return x >= l && x <= l + w && y >= t && y <= t + h;
}
$('#stage').addEventListener('click', e => {
  if (e.target.closest('button') || S.dragged) return;
  if (S.zoomed) return;
  if (onPhoto(e.clientX, e.clientY)) next();
});

/* ---------- swipe / drag ---------- */
let drag = null;
$('#stage').addEventListener('pointerdown', e => {
  if (e.target.closest('button') || drag || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), dx: 0, dy: 0, zoomed: S.zoomed, panX: pan.x, panY: pan.y };
  $('#stage').setPointerCapture(e.pointerId);
});
$('#stage').addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  drag.dx = e.clientX - drag.x;
  drag.dy = e.clientY - drag.y;
  if (Math.hypot(drag.dx, drag.dy) > 4) { drag.moved = true; $('#stage').classList.add('dragging'); }
  if (drag.zoomed) moveZoom(drag.panX + drag.dx, drag.panY + drag.dy);
  else $('#track').style.transform = `translateX(calc(${-S.i * 100}% + ${drag.dx}px))`;
});
const endDrag = e => {
  if (!drag || drag.id !== e.pointerId) return;
  const { dx, t, moved, zoomed } = drag; drag = null;
  S.dragged = !!moved; setTimeout(() => { S.dragged = false; }, 80);   // a swipe must not also count as a click
  $('#stage').classList.remove('dragging');
  if (zoomed) return;
  const fast = Math.abs(dx) / (Date.now() - t) > 0.5;
  if (e.type !== 'pointercancel' && (Math.abs(dx) > 70 || (fast && Math.abs(dx) > 25))) dx < 0 ? next() : prev(); else go(S.i);
};
$('#stage').addEventListener('pointerup', endDrag);
$('#stage').addEventListener('pointercancel', endDrag);

/* ---------- controls ---------- */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}
function toggleGrid(force) {
  const on = force ?? !document.body.classList.contains('grid');
  document.body.classList.toggle('grid', on);
  $('#btnView').classList.toggle('on', on);
  if (on) { stopPlay(); setZoom(false); }
}
function fullscreen() {
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
}
$('#prev').onclick = prev;
$('#next').onclick = next;
$('#btnPlay').onclick = togglePlay;
$('#btnZoom').onclick = () => setZoom(!S.zoomed);
$('#btnView').onclick = () => toggleGrid();
$('#btnFs').onclick = fullscreen;
$('#range').oninput = e => go(+e.target.value - 1);
$('#grid').onclick = e => { const k = e.target.dataset.k; if (k != null) { toggleGrid(false); go(+k, true); } };
$('#btnDl').onclick = () => {
  const a = document.createElement('a');
  a.href = S.cur.images[S.i]; a.download = S.cur.images[S.i].split('/').pop();
  document.body.appendChild(a); a.click(); a.remove();
};
$('#btnShare').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast('Copy failed'); }
};

document.addEventListener('keydown', e => {
  if ($('#app').hidden || e.target.tagName === 'SELECT') return;
  const k = e.key;
  if (k === 'ArrowRight') next();
  else if (k === 'ArrowLeft') prev();
  else if (k === ' ') { e.preventDefault(); togglePlay(); }
  else if (k === 'Home') go(0);
  else if (k === 'End') go(S.cur.images.length - 1);
  else if (k === 'f' || k === 'F') fullscreen();
  else if (k === 'g' || k === 'G') toggleGrid();
  else if (k === 'z' || k === 'Z') setZoom(!S.zoomed);
  else if (k === 'Escape') { if (embedded && !S.zoomed && !document.body.classList.contains('grid')) parent.postMessage('close-viewer', '*'); setZoom(false); toggleGrid(false); }
});

/* when shown inside the downloader's popup, "back"/Esc close the popup */
const embedded = window.parent !== window;
$('#back').addEventListener('click', e => { if (embedded) { e.preventDefault(); parent.postMessage('close-viewer', '*'); } });

init();
