import {repertoirePicker} from '../../components/repertoire.js';
import {effects} from './effects.js';
const num=(name,label,min,max,value,step=1)=>`<label>${label}<input name="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
export const markup=`
<section class="midi-studio">
  <div class="midi-heading"><div><h1>Motifetti Studio</h1></div>
  <div class="midi-actions"><button class="sing-open" aria-haspopup="dialog">歌词跟唱</button>${repertoirePicker}<button type="button" data-act="demo">Open demo</button><button type="button" data-act="new">New project</button></div></div>
  <div class="midi-transport">
    <div class="midi-actions"><button type="button" class="midi-primary" data-act="play">▶ Play</button><button type="button" data-act="stop">■ Stop</button><button type="button" data-act="record" aria-pressed="false">● Record</button></div>
    <div class="midi-readout"><strong data-value="position">1 · 1</strong><span data-value="timing">120 BPM · 4/4</span></div>
    <div class="midi-loop"><label><input name="loop" type="checkbox"> Loop</label>
    ${num('loopStart','From beat',1,559241,1,.25)}${num('loopEnd','To beat',1,559241,5,.25)}</div>
  </div>
  <button type="button" class="sing-preview" aria-haspopup="dialog" hidden>
    <small></small><strong></strong><span></span>
  </button>
  <section class="midi-panel studio-arrange" aria-label="Arrangement timeline">
    <div class="midi-section"><h2>Arrangement</h2><div class="midi-actions">
      <button data-act="generate">Add phrase</button><button data-act="audioImport">Import audio</button><input type="file" name="audioFile" accept="audio/*,.wav,.mp3,.flac,.m4a,.ogg" hidden>
      <button data-act="mic">Record audio</button><button data-act="mixdown">Export WAV</button></div></div>
    <div class="midi-fields studio-generator" hidden><label>Part<select name="pattern"><option>Chord progression</option><option>Bass line</option><option>Melody</option><option>Drum pattern</option></select></label>
    <label>Key<select name="patternKey">${['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'].map((k,i)=>'<option value="'+i+'">'+k+'</option>').join('')}</select></label>
    <button data-act="insertPhrase">Insert four bars at playhead</button></div>
    <div class="studio-cues" role="group" aria-label="Jump to section"></div>
    <div class="studio-timeline"></div>
    <fieldset class="studio-audio-edit" hidden><legend>Audio region</legend><div class="midi-fields">
    <label>Name<input name="audioName" maxlength="120"></label>
    ${num('audioStart','Start beat',1,559240,1,'any')}${num('trimIn','Trim start (s)',0,86400,0,'any')}${num('trimOut','Trim end (s)',0,86400,1,'any')}
    ${num('audioGain','Volume %',0,200,85)}${num('audioPan','Pan',-100,100,0)}
    ${num('fadeIn','Fade in (s)',0,86400,0,'any')}${num('fadeOut','Fade out (s)',0,86400,0,'any')}
    <label><input type="checkbox" name="audioMute">Mute</label><label><input type="checkbox" name="audioSolo">Solo</label>
    <label>Effect<select name="effectKind">${Object.entries(effects).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')}</select></label>
    <button data-act="appendFX">Add effect</button>
    <label>Signal chain<select name="effectIndex"></select></label>
    <button data-act="raiseFX">Move earlier</button><button data-act="lowerFX">Move later</button><button data-act="deleteFX">Remove effect</button>
    <button data-act="splitAudio">Split at playhead</button><button data-act="analyze">Estimate tempo and key</button><button data-act="transcribe">Melody to MIDI</button><button data-act="normalize">Normalize</button><button data-act="removeAudio">Remove region</button>
    </div></fieldset>
  </section>
  <div class="midi-body">
    <aside class="midi-panel midi-arrangement" aria-label="Track and clip arrangement">
      <label>Project title<input name="title" maxlength="100"></label>
      <label>Instrument<select name="instrument"><option>Loading instruments…</option></select></label><div class="midi-section"><h2>Tracks</h2><button type="button" data-act="track">+ Track</button></div><div class="midi-items" data-list="tracks"></div>
      <div class="midi-section"><h2>Clips</h2><button type="button" data-act="clip">+ Clip</button></div><div class="midi-items" data-list="clips"></div>
      <details><summary>Track settings</summary><div class="midi-fields">
        <label>Name<input name="trackName" maxlength="100"></label>${num('channel','MIDI channel',1,16,1)}${num('program','Program',1,128,1)}
        ${num('gain','Volume %',0,100,70)}${num('pan','Pan',-100,100,0)}
        <label><input type="checkbox" name="mute"> Mute</label><label><input type="checkbox" name="solo"> Solo</label>
        <button type="button" data-act="removeTrack">Remove track</button>
      </div></details>
      <details><summary>Clip settings</summary><div class="midi-fields">
        <label>Name<input name="clipName" maxlength="100"></label>${num('clipStart','Start beat',1,559241,1,.25)}${num('clipLength','Length in beats',.003,559240,4,'any')}
        <button type="button" data-act="duplicateClip">Duplicate clip</button><button type="button" data-act="removeClip">Remove clip</button>
      </div></details>
    </aside>
    <section class="midi-panel midi-editor" aria-labelledby="midi-editor-title">
      <div class="midi-section"><h2 id="midi-editor-title">Piano roll</h2><span data-value="clip"></span></div>
      <div class="midi-tools">
        <label>Tool<select name="tool"><option value="draw">Draw</option><option value="select">Select</option><option value="erase">Erase</option></select></label>
        <label>Snap<select name="snap"><option value="1">Off</option><option value="480">Quarter</option><option value="240">Eighth</option><option value="160">Triplet</option><option value="120" selected>Sixteenth</option><option value="60">Thirty-second</option></select></label>
        <label>View<select name="beats"><option value="4">4 beats</option><option value="8">8 beats</option><option value="16">16 beats</option><option value="32">32 beats</option></select></label>
        <label>Register<select name="low"></select></label>
        <div class="midi-actions"><button type="button" data-act="prev" aria-label="Previous beats">←</button><button type="button" data-act="next" aria-label="Next beats">→</button></div>
      </div>
      <div class="midi-scroll" tabindex="0" aria-label="Scrollable piano roll">
        <div class="midi-roll"><div class="midi-coordinates">Note</div><div class="midi-ruler"></div><div class="midi-keys"></div>
        <div class="midi-grid"><div class="midi-notes"></div><div class="midi-cursor" hidden></div></div></div>
      </div>
      <div class="midi-tools midi-inspector">
        ${num('pitch','Pitch',0,127,60)}${num('start','Start tick',0,268435454,0)}${num('length','Length in ticks',1,268435454,120)}${num('velocity','Velocity',1,127,90)}
        <button type="button" data-act="insert">Add note</button><button type="button" data-act="update">Update note</button>
      </div>
      <div class="midi-actions midi-edits"><button type="button" data-act="all">Select all</button><button type="button" data-act="copy">Copy</button><button type="button" data-act="paste">Paste at playhead</button><button type="button" data-act="delete">Delete</button><button type="button" data-act="undo">Undo</button><button type="button" data-act="redo">Redo</button></div>
    </section>
  </div>
  <div class="midi-bottom">
    <details class="midi-panel"><summary>Tempo &amp; meter</summary><div class="midi-fields">
      ${num('mapBeat','At beat',1,559241,1,'any')}${num('bpm','BPM',4,999,120,'any')}${num('numerator','Beats per bar',1,32,4)}
      <label>Beat unit<select name="denominator">${[1,2,4,8,16,32,64].map(n=>`<option ${n===4?'selected':''}>${n}</option>`).join('')}</select></label>
      <button type="button" data-act="tempo">Set tempo</button><button type="button" data-act="meter">Set meter</button>
      <button type="button" data-act="removeTempo">Remove tempo at beat</button><button type="button" data-act="removeMeter">Remove meter at beat</button>
      <div data-list="map" class="midi-wide midi-items"></div>
    </div></details>
    <details class="midi-panel"><summary>Note processing</summary><div class="midi-fields">
      <label>Effect<select name="effect"><option value="quantize">Quantize to snap</option><option value="transpose">Transpose (semitones)</option><option value="velocity">Scale velocity (%)</option><option value="humanize">Humanize (ticks)</option><option value="arp">Arpeggiate selection</option><option value="major">Build major chord</option><option value="minor">Build minor chord</option></select></label>
      ${num('amount','Amount',-127,400,12)}<button type="button" data-act="effect">Apply to selection</button>
    </div></details>
    <details class="midi-panel"><summary>MIDI devices &amp; recording</summary><div class="midi-fields">
      <button type="button" data-act="connect">Connect MIDI devices</button>
      <label>Input<select name="input"><option value="">Computer and on-screen keys</option></select></label>
      <label>Output<select name="output"><option value="">Built-in instrument</option></select></label>
      <label>Entry<select name="recordMode"><option value="live">Real-time capture</option><option value="step">Step entry</option></select></label>
      <label><input type="checkbox" name="quantizeRecord"> Snap recorded notes</label>
      <p class="midi-wide" data-value="device" aria-live="polite">Use the on-screen keys or A W S E D F T G Y H U J for notes C through B.</p>
    </div></details>
    <details class="midi-panel"><summary>MIDI automation</summary><div class="midi-fields">
      <label>Event<select name="controlType"><option value="controller">Control change</option><option value="pitchBend">Pitch bend</option><option value="programChange">Program change</option></select></label>
      ${num('controlBeat','At beat',1,559241,1,'any')}
      ${num('controller','Controller number (CC)',0,127,1)}
      ${num('controlValue','Value',-8192,8191,0)}
      <button type="button" data-act="control">Set event</button><button type="button" data-act="removeControl">Remove event</button>
      <label class="midi-wide">Track events<select name="automation"><option value="">Choose an event</option></select></label>
      <p class="midi-wide">Automation is sent to MIDI devices and included in MIDI exports. The built-in instrument uses program changes.</p>
    </div></details>
    <details class="midi-panel"><summary>Video reference</summary><div class="midi-fields">
      <label>Local video<input type="file" name="videoFile" accept="video/*"></label>
      ${num('videoOffset','Video time at beat 1 (s)',-3600,86400,0,'any')}
      <video class="studio-video midi-wide" muted playsinline hidden></video>
      <button data-act="removeVideo">Close video</button></div></details>
    <details class="midi-panel"><summary>Projects &amp; MIDI files</summary><div class="midi-fields">
      <button type="button" data-act="save">Save on this device</button><button type="button" data-act="saveCopy">Save a copy</button>
      <label>Saved projects<select name="library"><option value="">Choose a project</option></select></label><button type="button" data-act="open">Open saved project</button>
      <label class="midi-wide">Import MIDI or project<input name="import" type="file" accept=".mid,.midi,.json"></label>
      <button type="button" data-act="native">Export project</button><button type="button" data-act="smf1">Export MIDI 1</button><button type="button" data-act="smf0">Export MIDI 0</button>
      <p class="midi-wide">MIDI exports contain instrument events. Export a project to keep audio regions and mixer settings. Format 0 combines tracks by channel.</p>
    </div></details>
  </div>
  <p class="midi-status" role="status"></p>
</section>`;
