// 動態效果：由「目前影格」自動產生多個影格（純函式，不碰 DOM）
export const EFFECTS = { bounce: '上下彈跳', sway: '左右搖擺', shake: '抖動', scroll: '橫向捲動', blink: '閃爍', rainbow: '彩虹變色' };

function shift(px, w, h, dx, dy, wrap) {
  const o = new Array(w * h).fill(null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = x + dx, ny = y + dy;
    if (wrap) { nx = ((nx % w) + w) % w; ny = ((ny % h) + h) % h; }
    else if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    o[ny * w + nx] = px[y * w + x];
  }
  return o;
}
function hue(hex, deg) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return hex;
  const s = d / (1 - Math.abs(2 * l - 1));
  let hh = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  hh = (hh + deg + 720) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), m = l - c / 2;
  const v = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + v.map((q) => Math.round((q + m) * 255).toString(16).padStart(2, '0')).join('');
}
const SHAKE = [[1, 0], [-1, 1], [0, -1], [1, 1]];

/** base: 目前影格（每層一個陣列）；only: 只動某一層的索引，-1 代表全部 */
export function generate(effect, base, w, h, count, power, only) {
  // 計算內容邊界，位移時不讓圖案被畫布邊緣裁掉
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  base.forEach((px, li) => { if (only >= 0 && li !== only) return; px.forEach((c, i) => { if (c) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }); });
  const mv = (px, dx, dy) => shift(px, w, h, Math.max(-x0, Math.min(w - 1 - x1, dx)), Math.max(-y0, Math.min(h - 1 - y1, dy)), false);
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = i / count;
    out.push(base.map((px, li) => {
      if (only >= 0 && li !== only) return px.slice();
      switch (effect) {
        case 'bounce': return mv(px, 0, -Math.round(Math.abs(Math.sin(t * Math.PI)) * power));
        case 'sway': return mv(px, Math.round(Math.sin(t * 2 * Math.PI) * power), 0);
        case 'shake': { const [a, b] = SHAKE[i % 4], k = Math.max(1, Math.round(power / 3)); return mv(px, a * k, b * k); }
        case 'scroll': return shift(px, w, h, Math.round(t * w), 0, true);
        case 'blink': return i % 2 ? new Array(w * h).fill(null) : px.slice();
        case 'rainbow': return px.map((c) => (c ? hue(c, t * 360) : null));
        default: return px.slice();
      }
    }));
  }
  return out;
}
