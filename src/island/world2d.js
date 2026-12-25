// The painted room (public/island/room.webp). Positions are given in pixels of the picture (1920 × 1080).
import { route, settle } from './path.js';

const MW = 1920, MH = 1080, U = 40; // path.js works in small units, 40 pixels each
const CW = 480, CH = 760, FOOT = 752, FIG = 740; // one drawing on julia_walk.webp

const inside = (P, x, y) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r; } return r; };
const edge = (P, x, y) => { let b = null, m = 1e9; P.forEach(([a, c], i) => { const [e, f] = P[(i + 1) % P.length], u = e - a, v = f - c, t = Math.max(0, Math.min(1, ((x - a) * u + (y - c) * v) / (u * u + v * v))), X = a + u * t, Y = c + v * t, d = (X - x) ** 2 + (Y - y) ** 2; if (d < m) { m = d; b = [X, Y]; } }); return b; };
// Where Julia can walk, and painted things she can walk behind
const FLOOR = [[40, 1050], [70, 915], [250, 850], [385, 838], [480, 780], [500, 660], [690, 650], [770, 662], [1035, 662], [1110, 650], [1310, 645], [1420, 628], [1490, 628], [1590, 700], [1660, 735], [1740, 800], [1770, 900], [1880, 940], [1890, 1050]];
const CHAIR = [[352, 640], [358, 520], [385, 460], [425, 438], [450, 455], [448, 530], [432, 640], [442, 745], [430, 752], [416, 690], [410, 662], [374, 668], [368, 796], [358, 800], [346, 682], [240, 670], [222, 778], [210, 778], [214, 655], [212, 612], [350, 590]];
const VASE = [[1778, 520], [1790, 440], [1850, 400], [1920, 392], [1920, 875], [1860, 872], [1838, 850], [1846, 820], [1818, 740], [1816, 660], [1832, 615], [1800, 600]];
const LEAF = [[1612, 110], [1650, 96], [1664, 640], [1656, 692], [1612, 664]];

// tall = how high Julia is when her feet are at height y: people are smaller further back
// front: y = where the thing touches the ground. spots: at = where she stands to use it, box = what you can tap, tag = where the name goes
const here = {
  tall: (y) => 350 + (y - 640) * .8, pace: .95, reach: 120, floor: FLOOR, start: [1040, 930],
  front: [{ y: 800, p: CHAIR }, { y: 868, p: VASE }, { y: 692, p: LEAF }],
  spots: [
    { id: 'desk', at: [500, 820], look: [330, 800], box: [0, 400, 460, 845], tag: [290, 420] },
    { id: 'wall', at: [230, 905], look: [225, 500], box: [28, 55, 298, 398], tag: [165, 92] },
    { id: 'tea', at: [900, 690], look: [900, 500], box: [485, 390, 1315, 630], tag: [900, 400] },
    { id: 'books', at: [1680, 800], look: [1800, 795], box: [1665, 20, 1920, 740], tag: [1760, 130] },
    { id: 'cup', at: [1730, 960], look: [1870, 955], box: [1778, 395, 1920, 880], tag: [1840, 470] },
    { id: 'mail', at: [1520, 665], look: [1535, 500], box: [1430, 95, 1660, 692], tag: [1545, 150] },
  ],
  solid: [], area: [0, Math.min(...FLOOR.map((p) => p[1])) / U - .5, MW / U, MH / U],
  keep(p) { if (!inside(FLOOR, p.x * U, p.z * U)) { const [x, y] = edge(FLOOR, p.x * U, p.z * U); p.x = x / U; p.z = y / U; } },
};
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function createWorld(canvas, labelBox, { names, reduce, onNear, onArrive }) {
  const [room, juliaPic] = await Promise.all(['room', 'julia_walk'].map((n) => load(`/island/${n}.webp`)));
  // Smaller copies, so that small figures keep clean edges
  const half = (img) => { const k = document.createElement('canvas'); k.width = img.width / 2; k.height = img.height / 2; const q = k.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(img, 0, 0, k.width, k.height); return k; };
  const julia = [juliaPic, half(juliaPic)], c = canvas.getContext('2d');
  let W = 1, H = 1, S = 1, dpr = 1, time = 0, on = false, near = null, path = null, goal = null, stuck = 0, step = 0, jump = 0, vj = 0, cx = 960, cy = 540, begun = false;
  const pos = { x: here.start[0] / U, z: here.start[1] / U }, vel = { x: 0, z: 0 }, keys = new Set(), me = { row: 0, flip: 1 };
  const tags = here.spots.map((s) => { const el = document.createElement('span'); el.textContent = names[s.id]; labelBox.append(el); return { s, el }; });
  const dust = Array.from({ length: reduce ? 0 : 26 }, (_, i) => ({ x: i * 97 % MW, y: i * 211 % MH, r: 4 + i % 4, p: i * 1.7, v: 26 + i % 5 * 7 }));

  function size() { W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); S = Math.max(W / MW, H / MH); camera(1); }
  function camera(k) { const hw = W / S / 2, hh = H / S / 2, x = begun ? pos.x * U : 960, y = begun ? pos.z * U - here.tall(pos.z * U) * .6 : 540; cx += (Math.max(hw, Math.min(MW - hw, x)) - cx) * k; cy += (Math.max(hh, Math.min(MH - hh, y)) - cy) * k; }
  const toScreen = (x, y) => [(x - cx) * S + W / 2, (y - cy) * S + H / 2], toMap = (x, y) => [(x - W / 2) / S + cx, (y - H / 2) / S + cy];

  const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => { if (DIR[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { if (on) e.preventDefault(); keys.add(e.code); } });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const spotAt = (x, y) => [...here.spots].reverse().find(({ box: b }) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  canvas.addEventListener('pointerup', (e) => { if (!on || !e.isPrimary) return; const [x, y] = toMap(e.clientX, e.clientY), s = spotAt(x, y); goal = s ?? null; const [a, b] = s ? s.at : [x, y]; path = route(here, pos, { x: a / U, z: b / U }); stuck = 0; });
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = on && spotAt(...toMap(e.clientX, e.clientY)) ? 'pointer' : ''; });
  addEventListener('resize', size); size();

  const turn = (who, dx, dy) => { if (Math.hypot(dx, dy) < 1e-3) return; if (Math.abs(dx) > Math.abs(dy) * .8) { who.row = 1; who.flip = dx > 0 ? 1 : -1; } else who.row = dy > 0 ? 0 : 2; };
  const arrive = () => { const g = goal; path = goal = null; if (g && Math.hypot(g.at[0] - pos.x * U, g.at[1] - pos.z * U) < here.reach) onArrive(g.id); };

  function tick(dt) {
    time += dt; let ix = 0, iz = 0; if (on) for (const k of keys) { ix += DIR[k][0]; iz += DIR[k][1]; }
    const y = pos.z * U, speed = here.tall(y) * here.pace / U;
    if (ix || iz) { path = goal = null; const l = Math.hypot(ix, iz); ix /= l; iz /= l; }
    else if (on && path) { const p = path[0], dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz); if (d < .14) { path.shift(); if (!path.length) arrive(); } else { const k = path.length > 1 ? 1 : Math.min(1, d * 1.6 + .2); ix = dx / d * k; iz = dz / d * k; } }
    const e = 1 - Math.exp(-dt * 14); vel.x += (ix * speed - vel.x) * e; vel.z += (iz * speed * .8 - vel.z) * e;
    const ox = pos.x, oz = pos.z; pos.x += vel.x * dt; pos.z += vel.z * dt; settle(here, pos);
    const walk = Math.hypot(pos.x - ox, pos.z - oz) / Math.max(dt, 1e-4) / speed; me.walk = walk > .15; if (me.walk) { step += Math.hypot(pos.x - ox, pos.z - oz) * U / here.tall(y) / .84; /* two steps cover .84 of her height, so the feet do not slide */ if (ix || iz) turn(me, ix, iz); }
    if (path && walk < .08) { stuck += dt; if (stuck > .6) arrive(); } else stuck = 0;
    if (jump > 0 || vj > 0) { vj -= 5.2 * dt; jump = Math.max(0, jump + vj * dt); if (!jump) vj = 0; }
    if (on) { let b = null, m = here.reach; for (const s of here.spots) { const d = Math.hypot(s.at[0] - pos.x * U, (s.at[1] - pos.z * U) * 1.3); if (d < m) { m = d; b = s.id; } } if (b !== near) onNear(near = b); }
    for (const p of dust) { p.y += p.v * dt; p.x -= (18 + Math.sin(time + p.p) * 24) * dt; if (p.y > MH + 20) { p.y = -20; p.x = Math.random() * MW * 1.15; } }
    camera(1 - Math.exp(-dt * 5));
  }
  function person(sizes, who, x, y, col, lift = 0) {
    const h = here.tall(y), k = h / FIG, img = sizes[h * S * dpr < sizes[1].height / 3 ? 1 : 0], f = img.width / (CW * 5), breath = who.walk ? 1 : 1 + Math.sin(time * 2 + x) * .005;
    for (let i = 0; i < 16; i++) { // her picture in the polished floor, fading out
      const a = FOOT - (i + 1) * 22; c.save(); c.globalAlpha = .24 * (1 - i / 16) * Math.max(0, 1 - lift * 2); c.translate(x, y + lift * h); c.scale(who.row === 1 ? who.flip : 1, -1);
      c.drawImage(img, col * CW * f, (who.row * CH + a) * f, CW * f, 22 * f, -CW / 2 * k, (a - FOOT) * k, CW * k, 22 * k + .5); c.restore();
    }
    c.fillStyle = 'rgba(112,62,34,.28)'; c.beginPath(); c.ellipse(x, y - h * .008, h * .17, h * .042, 0, 0, 7); c.fill();
    c.save(); c.translate(x, y - lift * h - (who.walk ? Math.abs(Math.sin((step - .125) * Math.PI * 2)) * h * .012 : 0)); c.scale(who.row === 1 ? who.flip : 1, breath);
    c.drawImage(img, col * CW * f, who.row * CH * f, CW * f, CH * f, -CW / 2 * k, -FOOT * k, CW * k, CH * k); c.restore();
  }
  function draw() {
    const s = S * dpr; c.setTransform(s, 0, 0, s, (W / 2 - cx * S) * dpr, (H / 2 - cy * S) * dpr); c.imageSmoothingQuality = 'high'; c.drawImage(room, 0, 0, MW, MH);
    if (path) { const p = path.at(-1); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.ellipse(p.x * U, p.z * U, 20 + Math.sin(time * 7) * 3, 9 + Math.sin(time * 7) * 1.4, 0, 0, 7); c.stroke(); }
    const y = pos.z * U, list = [{ y, f: () => person(julia, me, pos.x * U, y, me.walk ? 1 + Math.floor(step * 4 % 4) : 0, jump) }];
    for (const o of here.front) if (y < o.y) list.push({ y: o.y, f: () => { c.save(); c.beginPath(); o.p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.clip(); c.drawImage(room, 0, 0, MW, MH); c.restore(); } });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.f());
    for (const p of dust) { const a = .5 + .5 * Math.sin(time * 1.3 + p.p * 3); c.fillStyle = `rgba(255,240,205,${(a * .75).toFixed(2)})`; c.beginPath(); c.arc((p.x + Math.sin(time * .3 + p.p) * 40), MH - (p.y * .5 + time * p.v * .3) % MH, p.r * .42, 0, 7); c.fill(); } // dust in the sunlight
    for (const { s: q, el } of tags) { const [X, Y] = toScreen(...q.tag), show = on && X > 0 && X < W; el.classList.toggle('on', show); if (show) { const w = el.offsetWidth / 2 + 8; el.style.transform = `translate(${Math.max(w, Math.min(W - w, X))}px,${Math.max(100, Y)}px) translate(-50%,-100%)`; } }
  }
  let last = performance.now(); const frame = (now) => { const dt = Math.min(.05, Math.max(0, now - last) / 1000); last = now; tick(dt); draw(); requestAnimationFrame(frame); }; requestAnimationFrame(frame);

  return {
    active(b) { on = b; if (!b) path = goal = null; },
    begin: () => { begun = true; return new Promise((r) => setTimeout(r, 450)); },
    face(id) { const s = here.spots.find((q) => q.id === id); turn(me, s.look[0] - pos.x * U, s.look[1] - pos.z * U); },
    jump() { if (!jump) vj = 1.25; },
    step(t, dt = 1 / 60) { for (; t > 1e-6; t -= dt) tick(dt); draw(); }, // for testing
    screen(id) { const b = here.spots.find((q) => q.id === id).box; return toScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); },
    info: () => ({ x: Math.round(pos.x * U), y: Math.round(pos.z * U) }),
  };
}
