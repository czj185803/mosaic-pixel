import { safeName, isHex, clampDim, validateProject, download, MAX_FRAMES, MAX_LAYERS } from './security.js';
import { saveProject, listProjects, getProject, deleteProject } from './storage.js';
import { encodeGif } from './gif.js';
import { EFFECTS, generate } from './effects.js';

const $ = (id) => document.getElementById(id);
const S = { id: crypto.randomUUID(), w: 16, h: 16, layers: [], frames: [], cur: 0, layer: 0, tool: 'pen', color: '#2b55d6', undo: [], redo: [], timer: null, zoom: null };
const cv = $('board'), ctx = cv.getContext('2d'), pv = $('preview'), pctx = pv.getContext('2d'), stage = $('stage');
const PRESET = ['#16232a', '#ffffff', '#e8506a', '#f2c230', '#2b55d6', '#3fae6a', '#8a5a3c', '#f2c9a0', '#7a4bd1', '#9aa5a8'];
const blank = () => new Array(S.w * S.h).fill(null);
const newFrame = () => S.layers.map(blank);
const fps = () => Math.min(24, Math.max(1, +$('fps').value || 6));
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v);
const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1800); };
const resetHistory = () => { S.undo = []; S.redo = []; };

// ---------- 圖層合成與繪製 ----------
function flat(frame) {
  const o = new Array(S.w * S.h).fill(null);
  S.layers.forEach((l, li) => { if (l.visible) frame[li].forEach((c, i) => { if (c) o[i] = c; }); });
  return o;
}
function draw() {
  const { w, h } = S, c = 16, grid = $('grid').checked, f = flat(S.frames[S.cur]), line = css('--line'), tile = css('--tile');
  cv.width = w * c; cv.height = h * c;
  ctx.fillStyle = grid ? line : tile; ctx.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < w * h; i++) {
    const cx = i % w, cy = Math.floor(i / w), x = cx * c, y = cy * c;
    if (grid) { ctx.fillStyle = f[i] || tile; ctx.fillRect(x + 1, y + 1, c - 2, c - 2); }
    else { ctx.fillStyle = f[i] || ((cx + cy) % 2 ? tile : line); ctx.fillRect(x, y, c, c); }
  }
  pv.width = w; pv.height = h; pctx.clearRect(0, 0, w, h);
  f.forEach((col, i) => { if (col) { pctx.fillStyle = col; pctx.fillRect(i % w, Math.floor(i / w), 1, 1); } });
  const s = Math.max(1, Math.floor(160 / Math.max(w, h)));
  pv.style.width = w * s + 'px'; pv.style.height = h * s + 'px';
}
function renderFrames() {
  const box = $('frames'); box.replaceChildren();
  S.frames.forEach((_, i) => { const b = document.createElement('button'); b.textContent = i + 1; if (i === S.cur) b.className = 'on'; b.onclick = () => { S.cur = i; refresh(); }; box.append(b); });
}
function renderLayers() {
  const ul = $('layers'); ul.replaceChildren();
  for (let i = S.layers.length - 1; i >= 0; i--) {
    const l = S.layers[i], li = document.createElement('li'), cb = document.createElement('input'), b = document.createElement('button');
    cb.type = 'checkbox'; cb.checked = l.visible; cb.setAttribute('aria-label', '顯示 ' + l.name);
    cb.onchange = () => { l.visible = cb.checked; draw(); };
    b.textContent = l.name; if (i === S.layer) b.className = 'on';
    b.onclick = () => { S.layer = i; renderLayers(); };
    li.append(cb, b); ul.append(li);
  }
}
function refresh() { renderFrames(); renderLayers(); draw(); }

// ---------- 縮放 ----------
const fit = () => Math.max(2, Math.min((stage.clientWidth - 12) / S.w, (innerHeight * 0.72) / S.h));
function applyZoom() {
  const z = S.zoom ?? fit();
  cv.style.width = S.w * z + 'px'; cv.style.height = S.h * z + 'px';
  $('zoomv').textContent = S.zoom ? Math.round(z) + 'px' : '適合';
}
const zoomBy = (k) => { S.zoom = Math.min(64, Math.max(2, (S.zoom ?? fit()) * k)); applyZoom(); };
$('zoomIn').onclick = () => zoomBy(1.25); $('zoomOut').onclick = () => zoomBy(0.8);
$('zoomFit').onclick = () => { S.zoom = null; applyZoom(); };
stage.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });
new ResizeObserver(() => { if (!S.zoom) applyZoom(); }).observe(stage);
$('grid').onchange = draw;

// ---------- 顏色 ----------
const MINE = 'mosaic-colors';
let mine = [];
try { mine = (JSON.parse(localStorage.getItem(MINE)) || []).filter(isHex).slice(0, 24); } catch { mine = []; }
function setColor(c) { if (isHex(c)) { S.color = c.toLowerCase(); $('color').value = S.color; $('hex').value = S.color; $('hex').removeAttribute('aria-invalid'); } }
function normHex(v) {
  v = v.trim().replace(/^#?/, '#');
  if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map((ch) => ch + ch).join('');
  return isHex(v) ? v.toLowerCase() : null;
}
function renderSwatches() {
  const box = $('swatches'); box.replaceChildren();
  [...PRESET, ...mine].forEach((c) => { const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', c); b.onclick = () => setColor(c); box.append(b); });
}
const saveMine = () => { try { localStorage.setItem(MINE, JSON.stringify(mine)); } catch { /* 忽略 */ } renderSwatches(); };
$('hex').addEventListener('input', (e) => { const c = normHex(e.target.value); if (c) setColor(c); else e.target.setAttribute('aria-invalid', 'true'); });
$('color').oninput = (e) => setColor(e.target.value);
$('addC').onclick = () => { if (!mine.includes(S.color) && !PRESET.includes(S.color)) { mine = [...mine, S.color].slice(-24); saveMine(); } };
$('delC').onclick = () => { mine = mine.filter((c) => c !== S.color); saveMine(); };

// ---------- 繪圖 ----------
const px = () => S.frames[S.cur][S.layer];
const snap = () => { S.undo.push([S.cur, S.layer, px().slice()]); if (S.undo.length > 50) S.undo.shift(); S.redo = []; };
function step(from, to) {
  const e = from.pop(); if (!e) return;
  const arr = S.frames[e[0]]?.[e[1]]; if (!arr) return;
  to.push([e[0], e[1], arr.slice()]); S.cur = e[0]; S.layer = e[1]; S.frames[e[0]][e[1]] = e[2]; refresh();
}
function put(x, y, v) {
  const pts = [[x, y]]; if ($('mirror').checked) pts.push([S.w - 1 - x, y]);
  for (const [a, b] of pts) if (a >= 0 && b >= 0 && a < S.w && b < S.h) px()[b * S.w + a] = v;
}
function line(a, b, v) {
  let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) { put(x0, y0, v); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
function fill(x, y, v) {
  const f = px(), { w, h } = S, target = f[y * w + x]; if (target === v) return;
  const st = [[x, y]];
  while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= w || b >= h || f[b * w + a] !== target) continue; f[b * w + a] = v; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
}
const cell = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * S.w), Math.floor(((e.clientY - r.top) / r.height) * S.h)]; };
let last = null, pan = null;
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); stop(); cv.setPointerCapture(e.pointerId);
  if (S.tool === 'pan') { pan = [e.clientX, e.clientY, stage.scrollLeft, stage.scrollTop]; return; }
  const p = cell(e); if (p[0] < 0 || p[1] < 0 || p[0] >= S.w || p[1] >= S.h) return;
  if (S.tool === 'pick') { setColor(flat(S.frames[S.cur])[p[1] * S.w + p[0]] || S.color); return; }
  if (!S.layers[S.layer].visible) return toast('這個圖層已隱藏');
  snap();
  if (S.tool === 'fill') { fill(p[0], p[1], S.color); draw(); return; }
  last = p; line(p, p, S.tool === 'erase' ? null : S.color); draw();
});
cv.addEventListener('pointermove', (e) => {
  if (pan) { stage.scrollLeft = pan[2] - (e.clientX - pan[0]); stage.scrollTop = pan[3] - (e.clientY - pan[1]); return; }
  if (!last) return; const p = cell(e); line(last, p, S.tool === 'erase' ? null : S.color); last = p; draw();
});
['pointerup', 'pointercancel'].forEach((t) => cv.addEventListener(t, () => { last = null; pan = null; }));
$('tools').addEventListener('click', (e) => { const t = e.target.dataset.tool; if (!t) return; S.tool = t; document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b === e.target)); cv.style.cursor = t === 'pan' ? 'grab' : 'crosshair'; });
$('undo').onclick = () => step(S.undo, S.redo); $('redo').onclick = () => step(S.redo, S.undo);
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); step(S.undo, S.redo); } });

// ---------- 畫布大小 ----------
$('applySize').onclick = () => {
  const nw = clampDim($('cw').value), nh = clampDim($('ch').value);
  $('cw').value = nw; $('ch').value = nh;
  if ((nw < S.w || nh < S.h) && !confirm('縮小畫布會裁掉超出的部分，確定嗎？')) return;
  const { w, h } = S;
  const re = (a) => { const o = new Array(nw * nh).fill(null); for (let y = 0; y < Math.min(h, nh); y++) for (let x = 0; x < Math.min(w, nw); x++) o[y * nw + x] = a[y * w + x]; return o; };
  S.frames = S.frames.map((f) => f.map(re)); S.w = nw; S.h = nh; resetHistory(); applyZoom(); draw();
};

// ---------- 圖層 ----------
const swap = (i, j) => { [S.layers[i], S.layers[j]] = [S.layers[j], S.layers[i]]; S.frames.forEach((f) => { [f[i], f[j]] = [f[j], f[i]]; }); S.layer = j; resetHistory(); refresh(); };
$('addL').onclick = () => { if (S.layers.length >= MAX_LAYERS) return toast('圖層已達上限'); S.layers.push({ name: `圖層 ${S.layers.length + 1}`, visible: true }); S.frames.forEach((f) => f.push(blank())); S.layer = S.layers.length - 1; resetHistory(); refresh(); };
$('delL').onclick = () => { if (S.layers.length < 2) return; S.layers.splice(S.layer, 1); S.frames.forEach((f) => f.splice(S.layer, 1)); S.layer = Math.min(S.layer, S.layers.length - 1); resetHistory(); refresh(); };
$('upL').onclick = () => { if (S.layer < S.layers.length - 1) swap(S.layer, S.layer + 1); };
$('downL').onclick = () => { if (S.layer > 0) swap(S.layer, S.layer - 1); };
$('renL').onclick = () => { const n = prompt('圖層名稱', S.layers[S.layer].name); if (n !== null) { S.layers[S.layer].name = safeName(n, '圖層'); renderLayers(); } };

// ---------- 影格、播放、動態效果 ----------
function stop() { clearInterval(S.timer); S.timer = null; $('play').textContent = '播放'; }
$('play').onclick = () => { if (S.timer) return stop(); $('play').textContent = '停止'; S.timer = setInterval(() => { S.cur = (S.cur + 1) % S.frames.length; refresh(); }, 1000 / fps()); };
$('addF').onclick = () => { if (S.frames.length < MAX_FRAMES) { S.frames.splice(++S.cur, 0, newFrame()); refresh(); } };
$('dupF').onclick = () => { if (S.frames.length < MAX_FRAMES) { S.frames.splice(S.cur + 1, 0, S.frames[S.cur].map((a) => a.slice())); S.cur++; refresh(); } };
$('delF').onclick = () => { if (S.frames.length > 1) { S.frames.splice(S.cur, 1); S.cur = Math.min(S.cur, S.frames.length - 1); refresh(); } };
Object.entries(EFFECTS).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v; $('effect').append(o); });
$('gen').onclick = () => {
  if (!confirm('會用目前影格產生動畫，並取代所有影格，確定嗎？')) return;
  const n = Math.min(MAX_FRAMES, Math.max(2, Math.round(+$('fcount').value) || 8)), p = Math.min(16, Math.max(1, Math.round(+$('power').value) || 2));
  S.frames = generate($('effect').value, S.frames[S.cur], S.w, S.h, n, p, $('onlyLayer').checked ? S.layer : -1);
  S.cur = 0; resetHistory(); refresh(); toast(`已產生 ${n} 個影格，按「播放」預覽`);
};

// ---------- 存檔、匯入匯出 ----------
const current = () => ({ id: S.id, name: safeName($('name').value), w: S.w, h: S.h, layers: S.layers, frames: S.frames, fps: fps() });
function load(p) {
  Object.assign(S, { id: p.id, w: p.w, h: p.h, layers: p.layers, frames: p.frames, cur: 0, layer: 0 }); resetHistory();
  $('name').value = p.name; $('fps').value = p.fps; $('cw').value = p.w; $('ch').value = p.h; applyZoom(); refresh();
}
async function renderList() {
  const ul = $('list'); ul.replaceChildren();
  for (const p of await listProjects()) {
    const li = document.createElement('li'), name = document.createElement('span'), open = document.createElement('button'), del = document.createElement('button');
    name.textContent = safeName(p.name); open.textContent = '開啟'; del.textContent = '刪除';
    open.onclick = async () => { const v = validateProject(await getProject(p.id)); if (v) load(v); else toast('資料格式不正確'); };
    del.onclick = async () => { if (confirm('刪除這個作品？')) { await deleteProject(p.id); renderList(); } };
    li.append(name, open, del); ul.append(li);
  }
}
$('save').onclick = async () => { const v = validateProject(current()); if (!v) return toast('資料無效'); await saveProject(v); toast('已儲存'); renderList(); };
$('backup').onclick = async () => download(new Blob([JSON.stringify(await listProjects())], { type: 'application/json' }), 'mosaic-backup.json');
$('import').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || f.size > 20e6) return toast('檔案過大');
  try { const arr = JSON.parse(await f.text()); let k = 0; for (const p of Array.isArray(arr) ? arr : [arr]) { const v = validateProject(p); if (v) { await saveProject(v); k++; } } toast(`已匯入 ${k} 件`); renderList(); }
  catch { toast('匯入失敗'); }
};

// ---------- 匯出圖片 ----------
const scale = () => Math.max(1, Math.min(Math.floor(1024 / Math.max(S.w, S.h)), +$('scale').value));
$('png').onclick = () => {
  const s = scale(), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = S.w * s; c.height = S.h * s;
  flat(S.frames[S.cur]).forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect((i % S.w) * s, Math.floor(i / S.w) * s, s, s); } });
  c.toBlob((b) => download(b, safeName($('name').value) + '.png'));
};
$('gif').onclick = () => download(encodeGif(S.frames.map(flat), S.w, S.h, scale(), fps()), safeName($('name').value) + '.gif');

// ---------- 啟動 ----------
S.layers = [{ name: '圖層 1', visible: true }]; S.frames = [newFrame()];
renderSwatches(); applyZoom(); refresh(); renderList();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
