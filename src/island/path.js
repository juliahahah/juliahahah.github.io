// Bumping into things, and finding a way around them after a tap.
const R = .32;
export function settle(place, p) { // push p out of every solid thing, then keep it inside the place
  for (let n = 0; n < 3; n++) {
    for (const s of place.solid) {
      if (s.r) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || .001, m = s.r + R; if (d < m) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } continue; }
      const c = Math.cos(s.ry), q = Math.sin(s.ry), a = p.x - s.x, b = p.z - s.z; let x = a * c - b * q, z = a * q + b * c;
      const W = s.w / 2, D = s.d / 2, cx = Math.max(-W, Math.min(W, x)), cz = Math.max(-D, Math.min(D, z)), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d > 1e-6) { x = cx + dx / d * R; z = cz + dz / d * R; } else if (W - Math.abs(x) < D - Math.abs(z)) x = Math.sign(x || 1) * (W + R); else z = Math.sign(z || 1) * (D + R);
      p.x = s.x + x * c + z * q; p.z = s.z - x * q + z * c;
    }
    place.keep(p);
  }
  return p;
}
const STEP = .4;
function grid(place) {
  const [x0, z0, x1, z1] = place.area, w = Math.ceil((x1 - x0) / STEP), h = Math.ceil((z1 - z0) / STEP), ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + .5) * STEP, z = z0 + (j + .5) * STEP, p = settle(place, { x, z }); ok[j * w + i] = Math.hypot(p.x - x, p.z - z) < .06 ? 1 : 0; }
  return { x0, z0, w, h, ok };
}
export function route(place, from, to) {
  const g = place.grid ??= grid(place), xy = (k) => ({ x: g.x0 + (k % g.w + .5) * STEP, z: g.z0 + (Math.floor(k / g.w) + .5) * STEP });
  const cell = (p) => { let best = -1, bd = 1e9; for (let k = 0; k < g.ok.length; k++) if (g.ok[k]) { const q = xy(k), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = k; } } return best; };
  const a = cell(from), b = cell(to), cost = new Float32Array(g.ok.length).fill(1e9), prev = new Int32Array(g.ok.length).fill(-1), goal = xy(b), open = [[0, a]]; cost[a] = 0;
  while (open.length) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [, k] = open.splice(m, 1)[0]; if (k === b) break; const x = k % g.w, y = Math.floor(k / g.w);
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const X = x + dx, Y = y + dy; if ((!dx && !dy) || X < 0 || Y < 0 || X >= g.w || Y >= g.h) continue; const n = Y * g.w + X;
      if (!g.ok[n] || (dx && dy && (!g.ok[y * g.w + X] || !g.ok[Y * g.w + x]))) continue;
      const c = cost[k] + Math.hypot(dx, dy); if (c < cost[n] - 1e-4) { cost[n] = c; prev[n] = k; const q = xy(n); open.push([c + Math.hypot(q.x - goal.x, q.z - goal.z) / STEP, n]); }
    }
  }
  const cells = []; for (let k = b; k >= 0; k = prev[k]) cells.unshift(xy(k));
  const end = settle(place, { x: to.x, z: to.z }), pts = [...cells, end], clear = (p, q) => { const L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(L / .15); for (let i = 1; i < n; i++) { const x = p.x + (q.x - p.x) * i / n, z = p.z + (q.z - p.z) * i / n, s = settle(place, { x, z }); if (Math.hypot(s.x - x, s.z - z) > .05) return false; } return true; };
  const out = []; let at = { x: from.x, z: from.z }; // cut the corners the grid leaves
  for (let i = 0; i < pts.length;) { let j = pts.length - 1; while (j > i && !clear(at, pts[j])) j--; out.push(at = pts[j]); i = j + 1; }
  return out;
}
