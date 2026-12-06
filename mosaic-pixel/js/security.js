// 安全工具：防嵌入、輸入驗證、檔名清理
if (window.top !== window.self) { document.documentElement.remove(); } // 防 clickjacking
const HEX = /^#[0-9a-f]{6}$/i;
export const MAX_FRAMES = 40, MAX_LAYERS = 8, MAX_DIM = 64;
const dim = (v) => Number.isInteger(v) && v >= 1 && v <= MAX_DIM;
export const clampDim = (v) => Math.min(MAX_DIM, Math.max(1, Math.round(Number(v)) || 16));
export const safeName = (s, fb = '未命名小人') => String(s ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || fb;
export const isHex = (c) => typeof c === 'string' && HEX.test(c);
export function validateProject(p) {
  if (!p || typeof p !== 'object') return null;
  let { w, h, layers, frames } = p;
  if (p.size) { w = h = p.size; layers = [{ name: '圖層 1', visible: true }]; frames = Array.isArray(frames) ? frames.map((f) => [f]) : frames; } // 相容舊版
  if (!dim(w) || !dim(h) || !Array.isArray(layers) || !layers.length || layers.length > MAX_LAYERS) return null;
  if (!Array.isArray(frames) || !frames.length || frames.length > MAX_FRAMES) return null;
  const L = layers.map((l) => ({ name: safeName(l?.name, '圖層'), visible: l?.visible !== false }));
  const F = [];
  for (const f of frames) {
    if (!Array.isArray(f) || f.length !== L.length) return null;
    const fl = [];
    for (const px of f) {
      if (!Array.isArray(px) || px.length !== w * h) return null;
      fl.push(px.map((c) => (isHex(c) ? c.toLowerCase() : null)));
    }
    F.push(fl);
  }
  const fps = Math.min(24, Math.max(1, Math.round(Number(p.fps)) || 6));
  const id = typeof p.id === 'string' && /^[\w-]{8,64}$/.test(p.id) ? p.id : crypto.randomUUID();
  return { id, name: safeName(p.name), w, h, layers: L, frames: F, fps, updated: Date.now() };
}
export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
