import {sleeve} from '../components/repertoire.js';
const metronome = new URL('../art/metronome.svg', import.meta.url).href;
const tuner = new URL('../art/tuner.svg', import.meta.url).href;
const modules = [{
  id: 'metronome',
  name: 'Metronome',
  description: 'Find your pulse with precise clicks, custom rhythms, and tempo training.',
  art: metronome,
  load: () => import('../modules/metronome/index.js')
}, {
  id: 'tuner',
  name: 'Guitar Tuner',
  description: 'Tune by ear or microphone with live pitch feedback and alternate tunings.',
  art: tuner,
  load: () => import('../modules/tuner/index.js')
}, {
  id: 'notation',
  name: 'Sheet Music',
  description: 'Write, hear and print notation, with a score library on this device.',
  art: new URL('../art/notation.svg', import.meta.url).href,
  load: () => import('../modules/notation/index.js')
}, {
  id:'tab',
  name:'Guitar Tabs',
  description:'Write and play guitar and bass parts, with editable strings, frets and tunings.',
  art:new URL('../art/tab.svg', import.meta.url).href,
  load:()=>import('../modules/tab/index.js')
}, {
  id:'studio',
  name:'Motifetti Studio',
  description:'Arrange instruments and audio, record takes, and mix your project to WAV.',
  art:new URL('../art/midi.svg', import.meta.url).href,
  load:()=>import('../modules/midi/index.js')
}, {
  id:'practice',name:'Practice Room',description:'Explore chords and scales on the fretboard and train your ear and rhythm.',
  art:new URL('../art/practice.svg',import.meta.url).href,load:()=>import('../modules/practice/index.js')
}];
const planned = [['Score recognition','M5 3h10l4 4v14H5z'], ['Polyphonic transcription','M3 12h3l2-6 4 12 3-9 3 3h3']];
function dashboard() {
  return `<section class="hero edition-hero"><div class="hero-copy"><h1>Your music <br>toolkit<span>.</span></h1><p>A little something for every musician.</p></div>
    <a class="featured-record" href="#studio?piece=mountains" aria-label="Open I Love the Mountains in Studio">
      <span class="record-art" aria-hidden="true"><span class="record-disc"></span>${sleeve('mountains')}</span>
      <span class="featured-caption"><small>Sing-along in Studio</small><strong>I Love the Mountains</strong></span><span class="record-play" aria-hidden="true">↗</span></a></section>
  <section class="tools"><div class="section-title"><h2>Music tools</h2><span>${modules.length} tools</span></div><div class="cards">${modules.map(m => `<a class="card ${m.id}" href="#${m.id}"><div class="art"><img src="${m.art}" alt=""></div><div class="card-info"><div><h3>${m.name}</h3><p>${m.description}</p></div><span class="arrow" aria-hidden="true">↗</span></div></a>`).join('')}</div></section>
  <section class="planned"><div class="section-title"><h2>On the horizon</h2><span>Coming soon</span></div><div class="future">${planned.map(([name, path]) => `<div><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>${name}</div>`).join('')}</div></section>`;
}
const root = document.querySelector('main');
let release,
  revision = 0;
async function route() {
  const version = ++revision;
  release?.();
  release = null;
  const routeId=location.hash==='#midi'?'studio':location.hash.slice(1).split('?')[0];
  const module = modules.find(m => routeId===m.id);
  const id = module?.id || 'home';
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const currentLink=document.querySelector('nav [aria-current]');
  currentLink?.scrollIntoView({block:'nearest',inline:'nearest'});
  document.title = (module?.name || 'Overview') + ' · Motifetti';
  root.replaceChildren();
  if (module) {
    const workspace = await module.load();
    if (version !== revision) return;
    release = workspace.mount(root);
  } else root.innerHTML = dashboard();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => {
  revision++;
  release?.();
  release = null;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) route();
});
document.querySelector('.skip').onclick = e => {
  e.preventDefault();
  root.focus();
};
route();

if ('serviceWorker' in navigator && !import.meta.env?.DEV) {
  const localStatus = document.querySelector('.local');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    localStatus.lastChild.textContent = ' Offline ready';
  });
  if (navigator.serviceWorker.controller) localStatus.lastChild.textContent = ' Offline ready';
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Motifetti offline setup failed.', error);
  });
}
