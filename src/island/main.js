import { LEAD, PANELS, ITEMS as ISLAND, ROOM, PLACES, album } from './content.js';
const $ = (id) => document.getElementById(id), body = document.body, touch = matchMedia('(pointer: coarse)').matches;
$('lead').textContent = LEAD;
// island.html is the 3D island, island2d.html the painted room
const flat = body.dataset.view === '2d';
const ITEMS = flat ? ROOM : ISLAND;

// mode: title → play ⇄ talk → panel, and busy while going through a door
let mode = 'title', world = null, near = null, item = null, line = 0, typed = 0, timer = 0;
const set = (m) => { body.classList.remove(mode); mode = m; body.classList.add(m); if (world) world.active(m === 'play'); showAct(); };

function showAct() {
  const on = mode === 'play' && near; $('act').hidden = !on; if (!on) return;
  $('act').innerHTML = `${touch ? '' : '<kbd>Space</kbd>'}<b></b>`; $('act').querySelector('b').textContent = `${ITEMS[near].verb}: ${ITEMS[near].name}`;
}
function say() {
  const text = item.lines[line]; clearInterval(timer); typed = 0; $('line').textContent = ''; $('more').classList.remove('on');
  timer = setInterval(() => { typed += 1; $('line').textContent = text.slice(0, typed); if (typed >= text.length) { clearInterval(timer); $('more').classList.add('on'); } }, 24);
}
function portrait(name) { // the speaker, drawn large above the talk box
  $('face').hidden = !name; if (name) $('face').src = `/island/${name}_face.webp`;
}
function next() {
  const text = item.lines[line];
  if (typed < text.length) { clearInterval(timer); typed = text.length; $('line').textContent = text; $('more').classList.add('on'); return; }
  if (++line < item.lines.length) return say();
  $('talk').hidden = true; item.panel ? openPanel(PANELS[item.panel]) : set('play');
}
function use(id) {
  if (mode !== 'play' || !id) return;
  if (id === 'home' || id === 'door') return through();
  item = ITEMS[id]; line = 0; world.face(id); $('who').textContent = item.name; portrait(item.face); $('talk').hidden = false; set('talk'); say();
}
let shots = [], shot = 0;
function openPanel(p, back = false) {
  $('pTitle').textContent = p.title; $('pBody').innerHTML = p.html(); $('pBack').hidden = !back; $('panel').hidden = false; set('panel'); $('pBody').scrollTop = 0; $('pClose').focus({ preventScroll: true });
}
function closePanel() { closePhoto(); $('panel').hidden = true; set('play'); }
function showPhoto(i) { shot = (i + shots.length) % shots.length; $('big').src = shots[shot]; $('big').alt = `${$('pTitle').textContent}, photo ${shot + 1} of ${shots.length}`; $('nth').textContent = `${shot + 1} / ${shots.length}`; $('viewer').hidden = false; }
function closePhoto() { $('viewer').hidden = true; $('big').removeAttribute('src'); }

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function through() { // a round curtain closes on Julia, the place changes, and it opens again
  if (mode !== 'play') return;
  set('busy'); near = null; const I = $('iris'), at = () => { const [x, y] = world.heroOnScreen(); I.style.left = `${x}px`; I.style.top = `${y}px`; };
  world.openDoor(); await wait(260); at(); I.classList.add('shut'); await wait(520); world.swap(); at(); await wait(160); I.classList.remove('shut'); await wait(380);
  $('help').textContent = world.place() !== 'room' ? '' : 'Walk onto the mat to go out'; set('play');
}

$('start').onclick = () => {
  $('start').blur(); set('busy'); $('help').textContent = (touch ? 'Tap where you want to go.' : 'Arrow keys or WASD to walk. Space to talk or jump.') + (flat ? '' : ' Drag to look around.');
  world.begin().then(() => { set('play'); setTimeout(() => { if (flat || world.place() === 'island') $('help').textContent = ''; }, 9000); });
};
$('act').onclick = () => { $('act').blur(); use(near); };
$('talk').onclick = next;
$('pClose').onclick = closePanel;
$('pBack').onclick = () => openPanel(PANELS.travels);
$('vPrev').onclick = () => showPhoto(shot - 1); $('vNext').onclick = () => showPhoto(shot + 1); $('vClose').onclick = $('big').onclick = closePhoto;
addEventListener('contextmenu', (e) => { if (e.target.closest('#panel,#viewer,canvas')) e.preventDefault(); });
$('panel').onclick = (e) => { if (e.target === $('panel')) closePanel(); const a = e.target.closest('[data-album]'), p = e.target.closest('[data-photo]');
  if (a) { const A = album(a.dataset.album); shots = A.photos; openPanel({ title: A.title, html: () => A.html }, true); }
  if (p) showPhoto(+p.dataset.photo);
  if (e.target.closest('[data-mail]')) location.href = 'mai' + 'lto:juliaangle61@gmai' + 'l.com'; };
addEventListener('keydown', (e) => {
  if (!$('viewer').hidden) { if (e.key === 'ArrowLeft') showPhoto(shot - 1); if (e.key === 'ArrowRight') showPhoto(shot + 1); if (e.key === 'Escape') closePhoto(); if (e.key === 'Tab') { e.preventDefault(); const f = [$('vPrev'), $('vNext'), $('vClose')]; f[(f.indexOf(document.activeElement) + 1) % 3].focus(); } return; }
  if (e.key === 'Tab' && mode === 'panel') { const f = [...$('panel').querySelectorAll('a,button')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); return; }
  if (e.key === 'Escape') { if (mode === 'panel') closePanel(); if (mode === 'talk') { clearInterval(timer); $('talk').hidden = true; set('play'); } return; }
  if (!['Space', 'Enter', 'KeyE'].includes(e.code) || e.target.closest?.('a,button')) return;
  e.preventDefault(); if (e.repeat) return;
  if (mode === 'talk') next(); else if (mode === 'play') near ? use(near) : e.code === 'Space' && world.jump();
});

try {
  const views = import.meta.glob('./world*.js'); // the 3D view is optional: its files may not be here
  const { createWorld } = await views[flat ? './world2d.js' : './world.js']();
  world = await createWorld($('scene'), $('labels'), {
    places: PLACES, names: Object.fromEntries(Object.entries(ROOM).map(([id, r]) => [id, r.name])), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    onNear: (id) => { near = id; showAct(); }, onArrive: use, onDoor: through,
  });
  body.classList.add('ready'); new Image().src = '/island/julia_face.webp'; globalThis.game = { world, use, next, state: () => ({ mode, near, ...world.info() }) };
} catch (e) { // no WebGL: the text version has everything
  console.warn('3D view is not available', e); $('start').hidden = true;
}
