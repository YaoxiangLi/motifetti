import { unlock } from '../../core/audio.js';
import { detectPitch, PitchTracker, tunings, frequency, midiOf, noteName, parseNote } from './pitch.js';
export function mount(root) {
  let prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem('motifetti.tuner')) || {};
  } catch {}
  if (typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
  const save = () => {
    try {
      localStorage.setItem('motifetti.tuner', JSON.stringify(prefs));
    } catch {}
  };
  const standard = tunings['Standard E'];
  const validCustom = n => Array.isArray(n) && n.length === 6 && n.every(v => Number.isInteger(v) && v >= 30 && v <= 90);
  const custom = validCustom(prefs.custom) ? prefs.custom : [...standard];
  const choices = {
    ...tunings,
    Custom: custom
  };
  root.innerHTML = `<section class="tn"><header><h1>Guitar tuner</h1><p>Find your pitch, one string at a time.</p></header>
    <div class="tn-grid"><section class="tn-instrument"><div class="tn-top"><b>Pitch meter</b><span data-mic>Microphone off</span></div>
    <div class="tn-screen"><span class="tn-sr" role="status" data-announcement></span><div data-note>—</div><strong data-quality>Ready to tune</strong><div class="tn-scale" aria-hidden="true"><i></i></div>
    <div class="tn-labels"><span>Flat</span><span>In tune</span><span>Sharp</span></div><output data-readout aria-live="off">— Hz · — cents</output></div>
    <div class="tn-strings"><svg class="tn-head" viewBox="0 0 124 148" aria-hidden="true">
      <g stroke="#502645" stroke-width="5" fill="#f1b3a2"><path d="M33 35H16m14 29H11m21 24H15m77-53h16M94 64h18M94 89h14"/><rect x="7" y="29" width="13" height="13" rx="5"/><rect x="3" y="57" width="13" height="13" rx="5"/><rect x="7" y="82" width="13" height="13" rx="5"/><rect x="104" y="29" width="13" height="13" rx="5"/><rect x="108" y="57" width="13" height="13" rx="5"/><rect x="104" y="82" width="13" height="13" rx="5"/></g>
      <path d="M43 148v-30L28 98l-4-72Q24 17 34 15L59 5q3-2 7 0l25 10q10 2 9 11l-4 72-15 20v30" fill="#e99189" stroke="#502645" stroke-width="4"/>
      <path d="M44 119h36" stroke="#fff0b8" stroke-width="9"/><g fill="none" stroke="#502645" stroke-width="1.5"><path d="M37 88l12 31v29m-13-85 18 56v29M38 35l21 84v29m28-60-12 31v29m13-85-18 56v29m16-113-21 84v29"/></g>
      <g fill="#502645"><circle cx="37" cy="88" r="4"/><circle cx="36" cy="63" r="4"/><circle cx="38" cy="35" r="4"/><circle cx="87" cy="88" r="4"/><circle cx="88" cy="63" r="4"/><circle cx="86" cy="35" r="4"/></g></svg><div class="tn-pad" aria-label="Guitar strings"></div></div><p data-string></p>
    <button class="tn-primary" data-start>Start tuning</button><p role="status" data-status>Allow microphone access when prompted. Audio stays on your device.</p></section>
    <section class="tn-settings"><h2>Tuner settings</h2>
    <label>Mode<select data-mode><option>Automatic</option><option>String by string</option><option>Chromatic</option></select></label>
    <label>Tuning<select data-preset></select></label><label hidden data-customlabel>Strings from low to high<input data-custom placeholder="E2 A2 D3 G3 B3 E4"></label>
    <label>Reference pitch (A4, Hz)<input data-cal type="number" min="430" max="450" value="440"></label>
    <label>Audio input<select data-device><option value="">Default microphone</option></select></label>
    <hr><h2>Reference tone</h2><label>Volume<input type="range" min="0" max="100" data-volume></label><button data-ref>Play reference tone</button>
    </section></div></section>`;
  const el = name => root.querySelector('[data-' + name + ']');
  const mode = el('mode'),
    preset = el('preset'),
    cal = el('cal'),
    device = el('device'),
    volume = el('volume');
  const pad = root.querySelector('.tn-pad'),
    needle = root.querySelector('.tn-scale i');
  Object.keys(choices).forEach(name => preset.add(new Option(name, name)));
  preset.value = Object.hasOwn(choices, prefs.tuning) ? prefs.tuning : 'Standard E';
  if ([...mode.options].some(o => o.value === prefs.mode)) mode.value = prefs.mode;
  cal.value = prefs.cal >= 430 && prefs.cal <= 450 ? prefs.cal : 440;
  volume.value = prefs.volume ?? 35;
  el('custom').value = custom.map(noteName).join(' ');
  let selected = 0,
    stream,
    source,
    worker,
    timer,
    context,
    tone,
    gain,
    generation = 0,
    toneToken = 0,
    disposed = false,
    listening = false,
    pending = false;
  const tracker = new PitchTracker();
  function stopTone() {
    toneToken++;
    if (tone) {
      tone.stop();
      tone.disconnect();
      gain.disconnect();
      tone = null;
    }
    el('ref').textContent = 'Play reference tone';
  }
  function strings() {
    const notes = choices[preset.value];
    pad.replaceChildren(...notes.map((n, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = noteName(n);
      b.title = 'String ' + (6 - i);
      b.setAttribute('aria-label', 'String ' + (6 - i) + ', ' + noteName(n));
      b.setAttribute('aria-pressed', String(i === selected));
      b.onclick = () => {
        stopTone();
        selected = i;
        mode.value = 'String by string';
        prefs.mode = mode.value;
        save();
        strings();
        resetMeter();
      };
      return b;
    }));
    el('string').textContent = 'String ' + (6 - selected) + ' · ' + noteName(notes[selected]);
    el('customlabel').hidden = preset.value !== 'Custom';
    if (tone) tone.frequency.setTargetAtTime(frequency(notes[selected], +cal.value), context.currentTime, .01);
  }
  function resetMeter() {
    el('note').textContent = '—';
    el('quality').textContent = listening ? 'Play a single string' : 'Ready to tune';
    el('announcement').textContent = '';
    el('readout').textContent = '— Hz · — cents';
    needle.style.left = '50%';
    needle.style.opacity = '.3';
  }
  function display(result) {
    const hz = tracker.update(result?.hz);
    if (!hz) return resetMeter();
    const pitch = midiOf(hz, +cal.value),
      notes = choices[preset.value];
    if (mode.value === 'Automatic') {
      const next = notes.reduce((best, n, i) => Math.abs(n - pitch) < Math.abs(notes[best] - pitch) ? i : best, 0);
      if (next !== selected) {
        selected = next;
        strings();
      }
    }
    const cents = Math.round(100 * (pitch - (mode.value === 'Chromatic' ? Math.round(pitch) : notes[selected])));
    el('note').textContent = noteName(Math.round(pitch));
    el('quality').textContent = Math.abs(cents) <= 4 ? 'In tune' : cents < 0 ? 'Flat' : 'Sharp';
    const description = el('note').textContent + ', ' + el('quality').textContent;
    if (el('announcement').textContent !== description) el('announcement').textContent = description;
    el('readout').textContent = hz.toFixed(2) + ' Hz · ' + (cents > 0 ? '+' : '') + cents + ' cents';
    needle.style.opacity = '1';
    needle.style.left = 50 + Math.max(-49, Math.min(49, cents)) + '%';
  }
  function stop(message = 'Microphone stopped.') {
    generation++;
    pending = false;
    listening = false;
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    source?.disconnect();
    source = null;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    tracker.update(null);
    el('mic').textContent = 'Microphone off';
    el('start').textContent = 'Start tuning';
    el('status').textContent = message;
    resetMeter();
  }
  async function devices() {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      if (disposed) return;
      const before = device.value;
      device.replaceChildren(new Option('Default microphone', ''));
      for (const d of list.filter(d => d.kind === 'audioinput' && d.deviceId)) device.add(new Option(d.label || 'Microphone ' + device.length, d.deviceId));
      if ([...device.options].some(o => o.value === before)) device.value = before;
    } catch {}
  }
  async function start() {
    stopTone();
    stop('Waiting for microphone permission…');
    pending = true;
    el('start').textContent = 'Cancel';
    const token = generation;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open Motifetti over HTTPS or localhost in a browser with microphone access.');
      const ctx = await unlock();
      if (token !== generation) return;
      const input = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device.value ? {
            exact: device.value
          } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
      if (token !== generation) {
        input.getTracks().forEach(t => t.stop());
        return;
      }
      context = ctx;
      stream = input;
      pending = false;
      listening = true;
      input.getAudioTracks()[0].onended = () => stop('Microphone disconnected. Select an input and start again.');
      source = context.createMediaStreamSource(input);
      const analyser = context.createAnalyser();
      analyser.fftSize = context.sampleRate > 64000 ? 8192 : 4096;
      source.connect(analyser);
      el('mic').textContent = 'Listening';
      el('status').textContent = 'Play one string and let it ring.';
      el('start').textContent = 'Stop tuning';
      devices();
      resetMeter();
      function sample() {
        if (token !== generation) return;
        const samples = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(samples);
        if (worker) worker.postMessage({
          samples,
          rate: ctx.sampleRate
        }, [samples.buffer]);else {
          display(detectPitch(samples, ctx.sampleRate));
          timer = setTimeout(sample, 100);
        }
      }
      try {
        worker = new Worker(new URL('./worker.js', import.meta.url), {
          type: 'module'
        });
        worker.onmessage = e => {
          if (token === generation) {
            display(e.data);
            timer = setTimeout(sample, 35);
          }
        };
        worker.onerror = () => {
          if (token === generation) {
            worker.terminate();
            worker = null;
            sample();
          }
        };
      } catch {
        worker = null;
      }
      sample();
    } catch (error) {
      if (token !== generation) return;
      const errors = {
        NotAllowedError: 'Microphone access was denied. Allow microphone access in your browser’s site settings and try again.',
        NotFoundError: 'No microphone found. Connect a microphone and try again.',
        NotReadableError: 'Microphone unavailable. Check your input and try again.',
        OverconstrainedError: 'Selected input is unavailable. Choose another microphone.'
      };
      stop(errors[error.name] || error.message);
    }
  }
  el('start').onclick = () => listening || pending ? stop() : start();
  el('ref').onclick = async () => {
    if (tone) return stopTone();
    if (listening || pending) stop('Microphone paused for reference playback.');
    const token = ++toneToken;
    try {
      context = await unlock();
      if (disposed || token !== toneToken) return;
      tone = context.createOscillator();
      gain = context.createGain();
      tone.frequency.value = frequency(choices[preset.value][selected], +cal.value);
      gain.gain.value = +volume.value / 400;
      tone.connect(gain).connect(context.destination);
      tone.start();
      el('ref').textContent = 'Stop reference tone';
    } catch (error) {
      el('status').textContent = error.message;
    }
  };
  volume.oninput = () => {
    prefs.volume = +volume.value;
    save();
    if (tone) gain.gain.setTargetAtTime(+volume.value / 400, context.currentTime, .02);
  };
  mode.onchange = preset.onchange = cal.onchange = () => {
    cal.value = Math.max(430, Math.min(450, Number(cal.value) || 440));
    Object.assign(prefs, {
      cal: +cal.value,
      mode: mode.value,
      tuning: preset.value
    });
    save();
    strings();
    resetMeter();
  };
  el('custom').onchange = e => {
    const values = e.target.value.trim().split(/[ ,]+/).map(parseNote);
    if (!validCustom(values)) {
      e.target.value = choices.Custom.map(noteName).join(' ');
      el('status').textContent = 'Enter six note names from F♯1 to F♯6, for example D2 A2 D3 G3 B3 E4.';
      return;
    }
    choices.Custom = values;
    prefs.custom = values;
    save();
    strings();
    resetMeter();
  };
  device.onchange = () => {
    if (listening || pending) start();
  };
  navigator.mediaDevices?.addEventListener?.('devicechange', devices);
  strings();
  devices();
  return () => {
    disposed = true;
    stopTone();
    stop();
    navigator.mediaDevices?.removeEventListener?.('devicechange', devices);
  };
}
