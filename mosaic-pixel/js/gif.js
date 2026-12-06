// 自製 GIF89a 編碼器（無外部相依，方便維持嚴格 CSP）
function lzw(minSize, px) {
  const clear = 1 << minSize, eoi = clear + 1, out = [];
  let len = minSize + 1, next = eoi + 1, map = new Map(), cur = 0, bits = 0;
  const emit = (c) => { cur |= c << bits; bits += len; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
  emit(clear);
  let code = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = px[i], key = (code << 8) | k, hit = map.get(key);
    if (hit !== undefined) { code = hit; continue; }
    emit(code);
    if (next === 4096) { emit(clear); next = eoi + 1; len = minSize + 1; map = new Map(); }
    else { if (next >= 1 << len) len++; map.set(key, next++); }
    code = k;
  }
  emit(code); emit(eoi);
  if (bits) out.push(cur & 255);
  return out;
}
const q6 = (h) => '#' + [1, 3, 5].map((i) => (Math.round(parseInt(h.slice(i, i + 2), 16) / 51) * 51).toString(16).padStart(2, '0')).join('');
export function encodeGif(frames, gw, gh, scale, fps) {
  const all = new Set(frames.flat().filter(Boolean));
  const key = all.size > 255 ? q6 : (h) => h;
  const idx = new Map(), cols = [[0, 0, 0]];
  for (const c of all) { const k = key(c); if (!idx.has(k)) { idx.set(k, cols.length); cols.push([1, 3, 5].map((i) => parseInt(k.slice(i, i + 2), 16))); } }
  const bits = Math.max(2, Math.ceil(Math.log2(cols.length))), W = gw * scale, H = gh * scale, o = [];
  const w16 = (v) => o.push(v & 255, (v >> 8) & 255);
  [...'GIF89a'].forEach((c) => o.push(c.charCodeAt(0)));
  w16(W); w16(H); o.push(0x80 | 0x70 | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) o.push(...(cols[i] || [0, 0, 0]));
  o.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const f of frames) {
    const px = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = f[Math.floor(y / scale) * gw + Math.floor(x / scale)];
      px[y * W + x] = c ? idx.get(key(c)) : 0;
    }
    o.push(0x21, 0xf9, 4, 9); w16(Math.max(2, Math.round(100 / fps))); o.push(0, 0);
    o.push(0x2c); w16(0); w16(0); w16(W); w16(H); o.push(0, bits);
    const data = lzw(bits, px);
    for (let i = 0; i < data.length; i += 255) { const b = data.slice(i, i + 255); o.push(b.length, ...b); }
    o.push(0);
  }
  o.push(0x3b);
  return new Blob([new Uint8Array(o)], { type: 'image/gif' });
}
