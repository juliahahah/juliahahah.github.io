// Interactive travel globe (orthographic projection drawn on a canvas).
// Everything comes from travels.json. Only the area around each visited city is
// tinted, never the whole country; every city gets a pin and a flight trail.
// Loaded on demand from travels.js.
import { geoOrthographic, geoPath, geoGraticule10, geoCircle, geoContains, geoCentroid, geoDistance, geoInterpolate } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import countries from '../data/travels.json';
import { TOTAL_COUNTRIES } from '../config.js';

const COLORS = {
  ocean: '#DCE5F0', // dusty blue
  graticule: 'rgba(255, 255, 255, 0.6)',
  land: '#F7F1E9', // warm ivory
  border: '#D3C9BB',
  visited: '#E2C4BA', // muted rose
  selected: '#D2A99C',
  outline: '#B5776A', // border of the hovered / selected country
  rim: '#B9B0A2',
  trail: 'rgba(52, 49, 47, 0.5)',
  pin: '#34312F',
  pinSelected: '#B5776A',
  pinDot: '#F7F1E9',
};
const HOME = [121, 23.7]; // trails start from Taiwan
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const PIN_HEAD = 5; // teardrop pin: head radius, tip sits on the location
const PIN_LIFT = 11;
const CITY_RADIUS = 1.8; // degrees of land tinted around a city
const PIN_MERGE = 7; // px: closer pins of one country are drawn as one

const land = feature(world, world.objects.countries).features;
const visitedByIso = new Map(countries.map((c) => [c.iso, c]));
const landByIso = new Map(land.map((f) => [f.id, f]));
// one entry per visited city; a country without a city list (home) is a single place
const places = countries.flatMap((c) =>
  (c.cities || [{ name: c.name, at: c.at }]).map((p) => ({
    ...p,
    country: c,
    area: c.cities && geoCircle().center(p.at).radius(CITY_RADIUS)(),
  })));
// one flight trail per area: cities within ~110 km of each other share one
const trails = places.filter((p, i) => geoDistance(HOME, p.at) > 0.02
  && !places.slice(0, i).some((q) => q.country === p.country && geoDistance(q.at, p.at) < 0.0175))
  .map((p) => p.at);
const cityCount = countries.reduce((n, c) => n + (c.cities ? c.cities.length : 0), 0);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountGlobe({ stage, canvas, tip, countEl, zoomButtons, onSelect }) {
  const ctx = canvas.getContext('2d');
  const projection = geoOrthographic().clipAngle(90).precision(0.4);
  const path = geoPath(projection, ctx);
  const graticule = geoGraticule10();

  let size = 0;
  let zoom = 1;
  let rotation = [-120, -20]; // start over East Asia
  let hovered = null; // travels.json entry or a plain feature name
  let selectedIso = null;
  let dragging = false;
  let interacting = false;
  let animation = null;
  const pointers = new Map();

  countEl.textContent = `${countries.length} / ${TOTAL_COUNTRIES} countries · ${cityCount} places`;

  // ---------- geometry helpers ----------
  const center = () => [-rotation[0], -rotation[1]];
  const onFront = (lonLat) => geoDistance(lonLat, center()) < Math.PI / 2 - 0.02;
  const anchorOf = (c) => (c.cities
    ? geoCentroid({ type: 'MultiPoint', coordinates: c.cities.map((p) => p.at) })
    : c.at || geoCentroid(landByIso.get(c.iso)));
  const anchors = new Map(countries.map((c) => [c, anchorOf(c)]));
  let dashOffset = 0;

  function resize() {
    const w = stage.clientWidth;
    size = Math.max(220, Math.min(w, 520));
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = canvas.style.height = `${size}px`;
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function applyProjection() {
    projection.translate([size / 2, size / 2]).scale((size / 2 - 6) * zoom).rotate(rotation);
  }

  // Pins facing us, in screen pixels. Neighbouring cities of one country share a
  // pin until you zoom in far enough to tell them apart.
  function visiblePins() {
    const pins = [];
    for (const place of places) {
      if (!onFront(place.at)) continue;
      const [x, y] = projection(place.at);
      const near = pins.find((q) => q.place.country === place.country && Math.hypot(q.x - x, q.y - y) < PIN_MERGE);
      if (near) near.names.push(place.name);
      else pins.push({ place, x, y, names: [place.name] });
    }
    return pins;
  }

  // ---------- drawing ----------
  function fill(geo, color) {
    ctx.beginPath();
    path(geo);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw() {
    if (!size) return;
    applyProjection();
    ctx.clearRect(0, 0, size, size);

    fill({ type: 'Sphere' }, COLORS.ocean);
    ctx.beginPath();
    path(graticule);
    ctx.strokeStyle = COLORS.graticule;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    for (const f of land) fill(f, COLORS.land);
    // tint around each city, clipped to its own country
    for (const c of countries) {
      const f = landByIso.get(c.iso);
      if (!f) continue; // too small for this map: the pin is enough
      const color = c.iso === selectedIso ? COLORS.selected : COLORS.visited;
      if (!c.cities) { fill(f, color); continue; }
      ctx.save();
      ctx.beginPath();
      path(f);
      ctx.clip();
      for (const p of places) if (p.country === c) fill(p.area, color);
      ctx.restore();
    }
    ctx.beginPath();
    path({ type: 'GeometryCollection', geometries: land.map((f) => f.geometry) });
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    for (const c of countries) {
      const f = landByIso.get(c.iso);
      if (!f || (c !== hovered && c.iso !== selectedIso)) continue;
      ctx.beginPath();
      path(f);
      ctx.strokeStyle = COLORS.outline;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // hand-drawn style flight trails from home to every visited area
    ctx.save();
    ctx.setLineDash([2.5, 4.5]);
    ctx.lineDashOffset = -dashOffset;
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.trail;
    ctx.lineWidth = 1.1;
    for (const to of trails) {
      ctx.beginPath();
      path({ type: 'LineString', coordinates: [HOME, to] });
      ctx.stroke();
    }
    ctx.restore();

    // a teardrop pin on every visited city facing us
    for (const { place, x, y } of visiblePins()) {
      const cy = y - PIN_LIFT;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - 3.5, cy + 6, x - PIN_HEAD, cy + 3, x - PIN_HEAD, cy);
      ctx.arc(x, cy, PIN_HEAD, Math.PI, 0);
      ctx.bezierCurveTo(x + PIN_HEAD, cy + 3, x + 3.5, cy + 6, x, y);
      ctx.fillStyle = place.country.iso === selectedIso ? COLORS.pinSelected : COLORS.pin;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, cy, 1.9, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pinDot;
      ctx.fill();
    }

    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.strokeStyle = COLORS.rim;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---------- hit testing ----------
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function hitTest(pt) {
    let best = null;
    let bestDistance = PIN_HEAD + 4;
    for (const pin of visiblePins()) {
      const d = Math.hypot(pin.x - pt[0], pin.y - PIN_LIFT - pt[1]);
      if (d <= bestDistance) { best = pin; bestDistance = d; }
    }
    if (best) return { visited: best.place.country, pin: best };
    const lonLat = projection.invert(pt);
    if (!lonLat || !onFront(lonLat)) return null;
    const f = land.find((g) => geoContains(g, lonLat));
    if (!f) return null;
    return visitedByIso.has(f.id) ? { visited: visitedByIso.get(f.id) } : { name: f.properties.name };
  }

  function showTip(hit, pt) {
    if (!hit) { tip.hidden = true; return; }
    if (hit.visited) {
      const c = hit.visited;
      const when = /\d/.test(c.date) ? ` · ${c.date}` : '';
      const note = c.note ? `<em>${c.note}</em>` : '';
      const names = hit.pin ? hit.pin.names : (c.cities || []).map((p) => p.name);
      const title = hit.pin && c.cities ? names.join(' · ') : c.label;
      const sub = title === c.label ? names.filter((n) => n !== c.name).join(' · ') : c.label;
      const where = sub ? `<span>${sub}</span>` : '';
      tip.innerHTML = `<strong>${title}</strong>${where}${note}<span>${c.photos.length} photos${when}</span>`;
    } else {
      tip.innerHTML = `<strong>${hit.name}</strong><span>not visited yet</span>`;
    }
    tip.hidden = false;
    tip.style.left = `${pt[0]}px`;
    tip.style.top = `${pt[1]}px`;
  }

  // ---------- motion ----------
  function rotateTo(lonLat) {
    const from = rotation.slice();
    const to = [-lonLat[0], Math.max(-60, Math.min(60, -lonLat[1]))];
    // shortest way round in longitude
    while (to[0] - from[0] > 180) to[0] -= 360;
    while (to[0] - from[0] < -180) to[0] += 360;
    const lerp = geoInterpolate([from[0], from[1]], [to[0], to[1]]);
    const start = performance.now();
    const duration = reducedMotion ? 0 : 700;
    animation = (now) => {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const p = lerp(e);
      rotation = [p[0], p[1]];
      if (t >= 1) { rotation = to; animation = null; }
    };
  }

  function setZoom(z) {
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
    draw();
  }

  function frame(now) {
    if (canvas.isConnected && canvas.offsetParent !== null) {
      if (animation) animation(now);
      else if (!interacting && !dragging && !reducedMotion && !selectedIso) rotation[0] += 0.06;
      if (!reducedMotion) dashOffset = (dashOffset + 0.12) % 7;
      draw();
    }
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, localPoint(e));
    downAt = localPoint(e);
    dragging = false;
    animation = null;
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = localPoint(e);
    if (pointers.has(e.pointerId)) {
      const prev = pointers.get(e.pointerId);
      if (pointers.size === 2) {
        // pinch zoom
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
        const before = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
        const after = Math.hypot(pt[0] - other[0], pt[1] - other[1]);
        if (before > 0) setZoom(zoom * (after / before));
      } else {
        if (Math.hypot(pt[0] - downAt[0], pt[1] - downAt[1]) > 4) dragging = true;
        if (dragging) {
          const k = 0.35 / zoom;
          rotation[0] += (pt[0] - prev[0]) * k;
          rotation[1] = Math.max(-80, Math.min(80, rotation[1] - (pt[1] - prev[1]) * k));
        }
      }
      pointers.set(e.pointerId, pt);
      tip.hidden = true;
      return;
    }
    const hit = hitTest(pt);
    hovered = hit && hit.visited ? hit.visited : null;
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    showTip(hit, pt);
  });

  function release(e) {
    const wasDrag = dragging;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragging = false;
    if (wasDrag || e.type === 'pointercancel') return;
    const hit = hitTest(localPoint(e));
    if (hit && hit.visited) {
      onSelect(hit.visited.id, hit.pin && hit.pin.place.name);
      if (hit.pin) rotateTo(hit.pin.place.at); // after onSelect, which turns to the whole country
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerenter', () => { interacting = true; });
  canvas.addEventListener('pointerleave', () => { interacting = false; hovered = null; tip.hidden = true; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(zoom * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  zoomButtons.forEach((b) => b.addEventListener('click', () => setZoom(zoom * (b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4))));

  // keep the globe in sync when a country is chosen from the tabs or cover cards
  document.addEventListener('travels:select', (e) => {
    const c = countries.find((x) => x.id === e.detail);
    selectedIso = c ? c.iso : null;
    if (c) rotateTo(anchors.get(c));
  });

  new ResizeObserver(resize).observe(stage);
  resize();
  requestAnimationFrame(frame);
}
