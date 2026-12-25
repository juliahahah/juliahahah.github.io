// Words on the island. Longer content (experience, highlights, photos) is read
// from the main page, so the two versions of the site can never disagree.
import page from '../../index.html?raw';
import travels from '../data/travels.json';
import { WATERMARK_TEXT } from '../config.js';
const doc = new DOMParser().parseFromString(page, 'text/html');
const html = (sel) => [...doc.querySelectorAll(sel)].map((n) => n.outerHTML).join('');

export const LEAD = doc.querySelector('.hero-lead').textContent;

const src = (s) => `/${encodeURI(s.replace(/^\//, ''))}`;
const pic = (p, alt) => `<span class="pic"><img src="${src(p.src)}" width="${p.w}" height="${p.h}" alt="${alt}" loading="lazy"><i>${WATERMARK_TEXT}</i></span>`;
const cards = (sel) => [...doc.querySelectorAll(sel)].map((n) => {
  const q = (s) => n.querySelector(s)?.innerHTML ?? '', all = (s) => [...n.querySelectorAll(s)];
  return `<article><h3>${q('.project-name')}</h3><p class="meta">${q('.project-meta')}</p><p>${q('.project-desc')}</p>`
    + `<p class="tags">${all('.ptag').map((t) => t.textContent).join(', ')}</p>`
    + (all('.comm-photos img').length ? `<div class="pair">${all('.comm-photos img').map((i) => `<img src="${src(i.getAttribute('src'))}" alt="${i.alt}" loading="lazy">`).join('')}</div>` : '')
    + (all('a').length ? `<p class="go">${all('a').map((a) => `<a href="${a.getAttribute('href')}" target="_blank" rel="noopener">${a.textContent.replace('→', '').trim()}</a>`).join('')}</p>` : '') + '</article>';
}).join('');
export const album = (id) => {
  const c = travels.find((t) => t.id === id), year = /\d/.test(c.date) ? ` · ${c.date}` : '';
  return { title: c.name + year, photos: c.photos.map((p) => src(p.src)), html: `<div class="grid">${c.photos.map((p, i) => `<button type="button" data-photo="${i}">${pic(p, `${c.name}, photo ${i + 1}`)}</button>`).join('')}</div>` };
};

export const PANELS = {
  experience: { title: 'Experience', html: () => `<div class="times">${html('#about .ab-tl-item')}</div>` },
  work: { title: 'Experience', html: () => `<h3>Now</h3>${PANELS.now.html()}<h3>So far</h3>${PANELS.experience.html()}` },
  highlights: { title: 'Highlights', html: () => `<div class="proofs">${html('.proof div.proof-item')}</div>` },
  now: { title: 'What I am doing now', html: () => `<div class="now">${html('.now-card ul')}</div>` },
  photos: {
    title: 'Photo wall',
    html: () => `<div class="shots">${[...doc.querySelectorAll('.hero-card')].map((f) => {
      const i = f.querySelector('img'), cap = f.querySelector('figcaption').firstChild.textContent;
      return `<figure><img src="/${i.getAttribute('src')}" alt="${i.alt}"><figcaption>${cap}</figcaption></figure>`;
    }).join('')}</div>`,
  },
  projects: { title: 'Projects', html: () => cards('#projects .project') },
  community: { title: 'Community', html: () => cards('#community .project') },
  travels: {
    title: `${travels.length} countries`,
    html: () => `<div class="covers">${travels.map((c) => `<button type="button" data-album="${c.id}">${pic(c.cover, '')}<b>${c.name}</b></button>`).join('')}</div>`,
  },
  contact: {
    title: 'Say hello',
    html: () => `<p class="contact"><a href="https://github.com/juliahahah" target="_blank" rel="noopener">GitHub</a>
      <a href="https://www.linkedin.com/in/julia-l-38a365213" target="_blank" rel="noopener">LinkedIn</a>
      <button type="button" data-mail>Email</button></p>`,
  },
};

// verb = what the button says when you stand close
export const ITEMS = {
  bot: { name: 'Bot', verb: 'Talk', lines: ['Hi Julia! I see we have a guest today.', 'Show them your home first. It is the pink castle with the hearts.'] },
  cat: { name: 'Cat', verb: 'Pet', lines: ['Meow.'] },
  fan: { name: 'Student', face: 'student', verb: 'Talk', lines: ['Your workshop was fun! We built our own AI agents.'] },
  mail: { face: 'julia', name: 'Mailbox', verb: 'Open', lines: ['Want to write to me? Here is where to find me.'], panel: 'contact' },
  home: { name: 'My castle', verb: 'Go in' },
  work: { face: 'julia', name: 'Workshop', verb: 'Look', lines: ['This is where I build things.'], panel: 'projects' },
  stage: { face: 'julia', name: 'Stage', verb: 'Look', lines: ['This is where I teach and speak.'], panel: 'community' },
  air: { face: 'julia', name: 'Airport', verb: 'Look', lines: ['My camera and I have been to a few places.', 'Where should we go today?'], panel: 'travels' },
  desk: { face: 'julia', name: 'Desk', verb: 'Look', lines: ['My desk. Every job I have had left a note here.'], panel: 'experience' },
  cup: { face: 'julia', name: 'Shelf', verb: 'Look', lines: ['A few things I am proud of.'], panel: 'highlights' },
  wall: { face: 'julia', name: 'Photo wall', verb: 'Look', lines: ['I take my camera on every trip.'], panel: 'photos' },
  books: { face: 'julia', name: 'Bookshelf', verb: 'Look', lines: ['These are the books I have open right now.'], panel: 'now' },
  bed: { face: 'julia', name: 'Bed', verb: 'Look', lines: ['So soft... but the thesis is not done yet.'] },
  door: { name: 'Door', verb: 'Go out' },
};
export const PLACES = { home: 'My castle', work: 'Workshop', stage: 'Stage', air: 'Airport' };

// The painted version (island2d.html) has one room, so everything is in it
export const ROOM = {
  desk: { ...ITEMS.desk, panel: 'work' },
  wall: { ...ITEMS.wall, name: 'Travel photos', lines: ['I take my camera on every trip.', 'Which country should we look at?'], panel: 'travels' },
  tea: { face: 'julia', name: 'Tea table', verb: 'Sit', lines: ['I like to share what I learn.', 'These are the talks and workshops I have done.'], panel: 'community' },
  books: { face: 'julia', name: 'Bookcase', verb: 'Look', lines: ['Every book here is something I built.'], panel: 'projects' },
  cup: { face: 'julia', name: 'Roses', verb: 'Look', lines: ['One rose for each thing I am proud of.'], panel: 'highlights' },
  mail: { face: 'julia', name: 'Say hello', verb: 'Open', lines: ['My door is always open. Here is where to find me.'], panel: 'contact' },
};
