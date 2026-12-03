import { unlock } from '../../core/audio.js';
import { defaults, barNumber, isSilentBar, groupedAccents, pulsesPerBar, stepSeconds, demoPresets, sounds, tempoName, tapTempo, clamp, progression } from './rhythm.js';
import { Scheduler, click } from './scheduler.js';
import { playlist } from './playlist.js';
const options = values => values.map(value => '<option>' + value + '</option>').join('');
const range = n => Array.from({
  length: n
}, (_, i) => i + 1);
const labels = ['Pulse', 'Two per beat', 'Triplets · 3', 'Four per beat', 'Quintuplets · 5', 'Sextuplets · 6', 'Seven · 7', 'Eight · 8'];
const practiceDefaults = {
  mode: 'Automator',
  start: 60,
  end: 120,
  duration: 120,
  stages: 5,
  stageDuration: 30,
  countIn: 0
};
function preferences(key, fallback) {
  try {
    return {
      ...structuredClone(fallback),
      ...JSON.parse(localStorage.getItem('metro.' + key))
    };
  } catch {
    return structuredClone(fallback);
  }
}
export function mount(root) {
  const state = preferences('settings', defaults);
  const config = preferences('practice', practiceDefaults);
  let scheduler,
    ctx,
    disposed = false,
    pending = false,
    paused = false,
    session = false,
    elapsed = 0,
    origin = 0,
    records = [],
    taps = [];
  const abort = new AbortController();
  root.innerHTML = `<section class="metro"><header><h1>Metronome</h1><p>Set your pulse and play along.</p></header><div class="metro-grid"><section class="metro-pad">
    <div class="metro-status"><strong id="m-meter"></strong><span id="m-bar">Bar 1</span><span id="m-status" role="status">Stopped</span></div>
    <div class="m-controls"><button id="m-minus" aria-label="Decrease tempo">−</button><div class="m-dial" id="m-dial" title="Drag up or down to change tempo"><input aria-label="Tempo in BPM" type="number" min="20" max="300" id="m-bpm"><b>BPM</b><span id="m-mark"></span></div><button id="m-plus" aria-label="Increase tempo">+</button></div>
    <div id="m-beats" aria-label="Beat accents"></div><div id="m-subs" aria-label="Subdivisions"></div>
    <div class="m-actions"><button class="m-primary" id="m-play">▶ Start</button><button id="m-stop" disabled>Stop</button><button id="m-tap">Tap tempo</button></div>
    <small>Space to play or pause · T to tap · ↑ ↓ to adjust</small></section>
    <aside><section class="m-panel"><h2>Rhythm</h2><fieldset id="m-structure" aria-label="Meter and pulse"><div id="m-meters" role="group" aria-label="Common time signatures">${['2/4','3/4','4/4','5/4','5/8','6/8','7/8','12/8'].map(meter => '<button type="button">'+meter+'</button>').join('')}</div><div class="m-row"><label>Beats per bar<select id="m-count">${options(range(16))}</select></label><label>Beat unit<select id="m-unit">${options([1, 2, 4, 8, 16])}</select></label></div><label id="m-pulse-label">Tempo pulse<select id="m-pulse"><option value="unit">Eighth note</option><option value="dotted">Dotted quarter note</option></select></label>
    <label id="m-group-label">Accent grouping<select id="m-group"></select></label><label>Subdivision<select id="m-div">${labels.map((label, i) => '<option value="' + (i + 1) + '">' + label + '</option>').join('')}</select></label></fieldset><label id="m-swing-label">Subdivision feel<select id="m-swing"><option value="50">Straight · 50%</option><option value="56">Light swing · 56%</option><option value="60">Swing · 60%</option><option value="66.66666666666667">Shuffle · 2:1</option><option value="75">Hard swing · 75%</option></select></label>
    <label>Gap training<select id="m-gap"><option value="0">All bars audible</option><option value="2">Play 1 bar, rest 1</option><option value="3">Play 2 bars, rest 1</option><option value="5">Play 4 bars, rest 1</option></select></label><label id="m-cross-label"><input type="checkbox" id="m-cross"> Three against four</label><small>In 4/4, two per beat gives eighth notes and four gives sixteenths. Tap a beat to cycle accent, normal, and silent.</small></section>
    <details class="m-panel"><summary>Sound settings</summary><label>Volume<input id="m-vol" type="range" min="0" max="1" step=".01"></label><label><input type="checkbox" id="m-mute"> Mute clicks</label>
    ${['Accent', 'Normal beat', 'Subdivision'].map((name, i) => '<div class="m-row"><label>' + name + '<select id="m-sound' + i + '">' + options(Object.keys(sounds)) + '</select></label><button id="m-preview' + i + '" aria-label="Preview ' + name + '">Preview</button></div>').join('')}</details></aside></div>
    <div class="metro-grid"><section class="m-panel"><h2>Presets</h2><label>Playlist<select id="m-list"></select></label><label>Preset name<input id="m-name" maxlength="80" placeholder="Name your preset"></label><div class="m-actions" id="m-presets">${['Play preset', 'Create', 'Save changes', 'Duplicate', 'Delete', 'Move up', 'Move down'].map(x => '<button>' + x + '</button>').join('')}</div></section>
    <section class="m-panel"><h2>Practice session</h2><fieldset id="m-config"><label>Count-in<select id="m-countIn"><option value="0">Off</option><option value="1">One bar</option><option value="2">Two bars</option></select></label><label>Session type<select id="m-mode">${options(['Automator', 'Warmup'])}</select></label><div class="m-row">${[['start', 'Starting BPM', 20, 300], ['end', 'Ending BPM', 20, 300], ['duration', 'Duration (seconds)', 1, 86400], ['stages', 'Stages', 2, 100], ['stageDuration', 'Seconds per stage', 1, 3600]].map(([id, label, min, max]) => '<label>' + label + '<input id="m-' + id + '" type="number" min="' + min + '" max="' + max + '"></label>').join('')}</div></fieldset><progress id="m-progress" value="0" max="1"></progress><p id="m-stage">Ready</p><button id="m-session">Start session</button></section></div><p role="status" id="m-message"></p></section>`;
  const $ = id => root.querySelector('#m-' + id);
  const on = (id, event, fn) => $(id).addEventListener(event, fn, {
    signal: abort.signal
  });
  const message = text => $('message').textContent = text;
  function save(key, value) {
    try {
      localStorage.setItem('metro.' + key, JSON.stringify(value));
    } catch {
      message('Preferences are available for this visit only.');
    }
  }
  function bpm(value, persist = true) {
    const oldBpm = state.bpm;
    state.bpm = clamp(Math.round(Number(value) || state.bpm), 20, 300);
    if (persist) scheduler?.changeTempo(oldBpm, state.bpm);
    $('bpm').value = state.bpm;
    $('mark').textContent = tempoName(state.bpm);
    $('dial').style.setProperty('--turn', 210 + (state.bpm - 20) * 300 / 280 + 'deg');
    if (persist) save('settings', state);
  }
  function rhythm() {
    for (const button of $('meters').children) {
      button.setAttribute('aria-pressed', String(button.textContent === state.beats + '/' + state.unit));
    }
    $('swing-label').hidden = state.division % 2 !== 0;
    $('cross-label').hidden = state.beats !== 4 || state.division !== 3;
    $('cross').checked = Boolean(state.crossRhythm);
    $('pulse-label').hidden = state.beats !== 6 || state.unit !== 8;
    $('pulse').value = state.dottedPulse ? 'dotted' : 'unit';
    const groups = state.unit === 8 ? ({5:['2+3','3+2'],6:['3+3'],7:['2+2+3','2+3+2','3+2+2']}[state.beats] ?? []) : [];
    const groupOptions = ['', ...groups];
    if (Array.from($('group').options, option => option.value).join('|') !== groupOptions.join('|')) {
      $('group').replaceChildren(...groupOptions.map(group => new Option(group || 'Custom accents', group)));
    }
    $('group-label').hidden = !groups.length;
    $('group').value = groups.find(group => groupedAccents(group.split('+').map(Number))
      .every((accent, i) => accent === state.accents[i])) ?? '';
    const pulseName = state.dottedPulse ? 'Dotted quarter' : ({1:'Whole note',2:'Half note',4:'Quarter note',8:'Eighth note',16:'Sixteenth note'}[state.unit]);
    $('meter').textContent = state.beats + '/' + state.unit + ' · ' + pulseName + ' pulse';
    $('beats').innerHTML = range(state.beats).map(n => '<button data-accent="' + (state.accents[n - 1] ?? 1) + '" aria-label="Beat ' + n + ', ' + ['silent', 'normal', 'accented'][state.accents[n - 1] ?? 1] + '">' + n + '</button>').join('');
    $('subs').innerHTML = '<i></i>'.repeat(state.division);
  }
  function sync() {
    bpm(state.bpm, false);
    rhythm();
    for (const [id, key] of [['count', 'beats'], ['unit', 'unit'], ['div', 'division'], ['vol', 'volume'], ['swing', 'swing'], ['gap', 'silentEvery']]) $(id).value = state[key];
    $('mute').checked = state.muted;
    state.voices.forEach((voice, i) => $('sound' + i).value = voice);
  }
  function paint({
    beat,
    sub,
    index = 0
  }) {
    const bar = index < 0 ? 'Count-in · ' + Math.ceil(-index / pulsesPerBar(state)) :
      'Bar ' + barNumber(index, state) + (isSilentBar(index, state) ? ' · Rest' : '');
    if ($('bar').textContent !== bar) $('bar').textContent = bar;
    Array.from($('beats').children).forEach((el, i) => el.classList.toggle('pulse', i === beat));
    Array.from($('subs').children).forEach((el, i) => el.classList.toggle('pulse', i === sub));
  }
  function transport() {
    const playing = scheduler?.running;
    $('play').textContent = playing ? 'Ⅱ Pause' : paused ? '▶ Resume' : '▶ Start';
    $('stop').disabled = !playing && !paused;
    $('status').textContent = playing ? 'Playing' : paused ? 'Paused' : 'Stopped';
    $('session').textContent = session ? playing ? 'Pause session' : 'Resume session' : 'Start session';
    $('config').disabled = session;
    $('structure').disabled = session;
    $('swing').disabled = session;
    for (const id of ['bpm','minus','plus','tap']) $(id).disabled = session;
  }
  function stop() {
    scheduler?.stop();
    paused = false;
    session = false;
    elapsed = 0;
    $('stage').textContent = 'Ready';
    $('progress').value = 0;
    paint({
      beat: -1,
      sub: -1
    });
    transport();
  }
  function pause() {
    if (session) elapsed += Math.max(0, ctx.currentTime - origin);
    scheduler?.pause();
    paused = true;
    transport();
  }
  function practice(at) {
    if (!session || scheduler.index < 0) return;
    const time = elapsed + Math.max(0, at - origin);
    const p = progression(config, time);
    bpm(p.bpm, false);
    $('progress').value = Math.min(1, time / p.duration);
    $('stage').textContent = (config.mode === 'Warmup' ? 'Stage ' + p.stage + ' of ' + config.stages : 'Automator') + ' · ' + Math.floor(time) + ' / ' + p.duration + ' s · ' + p.bpm + ' BPM';
    if (p.complete) {
      if (ctx.currentTime < origin + p.duration - elapsed) return false;
      stop();
      $('progress').value = 1;
      $('stage').textContent = 'Session complete';
    }
  }
  async function start() {
    if (pending) return;
    pending = true;
    try {
      ctx = await unlock();
      if (disposed) return;
      if (!scheduler) {
        scheduler = new Scheduler(ctx, state, paint, practice);
        ctx.addEventListener('statechange', () => {
          if (ctx.state !== 'running' && scheduler.running) pause();
        }, {
          signal: abort.signal
        });
      }
      const index = session && !paused ? -config.countIn * pulsesPerBar(state) : scheduler.index;
      origin = ctx.currentTime + .045;
      for (let pulse = index; pulse < 0; pulse++) origin += stepSeconds(state, pulse);
      if (index < 0) $('stage').textContent = 'Count-in';
      scheduler.start(index);
      paused = false;
      transport();
    } catch {
      stop();
      message('Audio could not start. Check your browser audio settings.');
    } finally {
      pending = false;
    }
  }
  const toggle = () => scheduler?.running ? pause() : start();
  const tap = () => {
    const now = performance.now();
    if (now - taps.at(-1) > 3100) taps = [];
    taps = [...taps.slice(-8), now];
    const next = tapTempo(taps);
    if (next) bpm(next);
  };
  on('play', 'click', toggle);
  on('stop', 'click', stop);
  on('tap', 'click', tap);
  on('minus', 'click', () => bpm(state.bpm - 1));
  on('plus', 'click', () => bpm(state.bpm + 1));
  on('bpm', 'change', e => bpm(e.target.value));
  let drag;
  on('dial', 'pointerdown', e => {
    if (session || e.target === $('bpm')) return;
    drag = {
      y: e.clientY,
      bpm: state.bpm
    };
    $('dial').setPointerCapture(e.pointerId);
  });
  on('dial', 'pointermove', e => {
    if (drag) bpm(drag.bpm + (drag.y - e.clientY) * .8);
  });
  on('dial', 'lostpointercapture', () => drag = null);
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea,button,summary,a,[contenteditable]')) return;
    const action = {
      ' ': toggle,
      t: tap,
      ArrowUp: () => bpm(state.bpm + 1),
      ArrowDown: () => bpm(state.bpm - 1)
    }[e.key];
    if (action && (!session || e.key === ' ')) {
      e.preventDefault();
      action();
    }
  }, {
    signal: abort.signal
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && scheduler?.running) {
      pause();
      message('Paused while this tab is hidden. Resume when ready.');
    }
  }, {
    signal: abort.signal
  });
  for (const [id, key] of [['count', 'beats'], ['unit', 'unit'], ['div', 'division'], ['vol', 'volume'], ['swing', 'swing'], ['gap', 'silentEvery']]) on(id, 'change', e => {
    state[key] = Number(e.target.value);
    if (['beats','unit','division','swing'].includes(key)) restartRhythm();
    while (state.accents.length < state.beats) state.accents.push(1);
    rhythm();
    save('settings', state);
  });
  function restartRhythm() {
    if (state.beats !== 6 || state.unit !== 8) state.dottedPulse = false;
    const running = scheduler?.running;
    scheduler?.stop();
    if (running) scheduler.start();
    else if (paused) paint({beat:-1, sub:-1});
  }
  on('pulse', 'change', event => {
    state.dottedPulse = event.target.value === 'dotted';
    if (state.dottedPulse) state.accents = groupedAccents([3, 3]);
    restartRhythm();
    rhythm();
    save('settings', state);
  });
  on('group', 'change', event => {
    if (!event.target.value) return;
    state.accents = groupedAccents(event.target.value.split('+').map(Number));
    rhythm();
    save('settings', state);
  });
  on('meters', 'click', event => {
    if (event.target.tagName !== 'BUTTON') return;
    const [beats, unit] = event.target.textContent.split('/').map(Number);
    Object.assign(state, {beats, unit});
    restartRhythm();
    state.accents = range(beats).map(n => n === 1 || (unit === 8 && beats % 3 === 0 && n % 3 === 1) ? 2 : 1);
    sync();
    save('settings', state);
  });
  on('beats', 'click', e => {
    const i = Array.from($('beats').children).indexOf(e.target);
    if (i < 0) return;
    state.accents[i] = (state.accents[i] + 2) % 3;
    rhythm();
    $('beats').children[i].focus();
    save('settings', state);
  });
  on('cross', 'change', e => {
    state.crossRhythm = e.target.checked;
    save('settings', state);
  });
  on('mute', 'change', e => {
    state.muted = e.target.checked;
    save('settings', state);
  });
  state.voices.forEach((_, i) => {
    on('sound' + i, 'change', e => {
      state.voices[i] = e.target.value;
      save('settings', state);
    });
    on('preview' + i, 'click', async () => {
      try {
        const audio = await unlock();
        if (!disposed) click(audio, audio.currentTime, state.voices[i], state.volume, i);
      } catch {
        message('Audio unavailable');
      }
    });
  });
  function configure() {
    for (const [key, value] of Object.entries(config)) $(key).value = value;
    for (const id of ['duration', 'stages', 'stageDuration']) $(id).parentElement.hidden = id === 'duration' === (config.mode === 'Warmup');
  }
  for (const key of Object.keys(config)) on(key, 'change', e => {
    config[key] = key === 'mode' ? e.target.value : key === 'countIn' ? Number(e.target.value) : clamp(Math.round(+e.target.value), +e.target.min, +e.target.max);
    configure();
    save('practice', config);
  });
  on('session', 'click', () => {
    if (session) {
      toggle();
      return;
    }
    stop();
    session = true;
    elapsed = 0;
    bpm(config.start, false);
    start();
  });
  function showList(list, id) {
    records = list;
    $('list').replaceChildren(...list.map(p => new Option(p.name, p.id)));
    if (list.some(p => p.id === id)) $('list').value = id;
    $('name').value = list.find(p => p.id === $('list').value)?.name ?? '';
  }
  function selected() {
    return records.find(p => p.id === $('list').value);
  }
  on('list', 'change', () => {
    $('name').value = selected()?.name ?? '';
  });
  on('presets', 'click', async e => {
    if (e.target.tagName !== 'BUTTON') return;
    const op = e.target.textContent,
      item = selected(),
      name = $('name').value.trim();
    if (op !== 'Create' && !item) return;
    if (op === 'Play preset') {
      stop();
      Object.assign(state, structuredClone(defaults), structuredClone(item.settings));
      sync();
      save('settings', state);
      start();
      return;
    }
    if (['Save changes', 'Create'].includes(op) && !name) {
      message('Enter a name for the preset.');
      $('name').focus();
      return;
    }
    let id = item?.id;
    const snapshot = structuredClone(state);
    try {
      const list = await playlist(items => {
        const i = items.findIndex(p => p.id === id);
        if (op === 'Create' || op === 'Duplicate' && i >= 0) {
          id = crypto.randomUUID();
          items.splice(op === 'Create' ? items.length : i + 1, 0, op === 'Create' ? {
            id,
            name,
            settings: snapshot
          } : {
            ...items[i],
            id,
            name: items[i].name + ' copy'
          });
        } else if (i >= 0) {
          if (op === 'Save changes') items[i] = {
            id,
            name,
            settings: snapshot
          };
          if (op === 'Delete') items.splice(i, 1);
          if (op === 'Move up' && i > 0) items.splice(i - 1, 0, items.splice(i, 1)[0]);
          if (op === 'Move down' && i < items.length - 1) items.splice(i + 1, 0, items.splice(i, 1)[0]);
        }
      });
      if (!disposed) {
        showList(list, id);
        message('Playlist updated.');
      }
    } catch {
      if (!disposed) message('Preset storage is unavailable in this browser.');
    }
  });
  sync();
  configure();
  showList(demoPresets);
  playlist().then(list => {
    if (!disposed) showList(list);
  }).catch(() => {
    if (!disposed) message('Preset storage is unavailable.');
  });
  return () => {
    disposed = true;
    abort.abort();
    scheduler?.stop();
  };
}
