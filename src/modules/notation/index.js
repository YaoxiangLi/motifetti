import {repertoireScore} from '../../music/repertoire/library.js';
import {attachRepertoire,repertoirePicker} from '../../components/repertoire.js';
import {setupSheetWorkspace} from './sheet-workspace.js';
import {guitarFlags,guitarChoices,guitarSounds,noteTechniques,eventTechniques} from '../../music/model/guitar-techniques.js';
import {tuningPresets, stringsOf, frettedPitch, makeFrettedPart, retunePart, assignFingerings, newTabScore, fingerstyleStudy} from '../../music/model/fretted.js';
import {setupTabWorkspace} from '../tab/workspace.js';
import {createEngraving} from '../tab/engraving.js';
import {clefAt,clefs} from '../../music/model/clefs.js';
import {fretFor, guitarTuning, mixerGroups, percussion} from '../../music/model/instruments.js';
import {editableScore, demoScore, duration, noteValues, makeMeasure, makePart, validateScore, cleanTies,
  nextEvent, pitchLabel, pitchAt, midiPitch, staffPitch} from '../../music/model/score.js';
import {listProjects, getScoreProject, saveProject, deleteProject} from './storage.js';
import {exporting, openScoreFile, originalScoreFile} from '../../formats/interchange.js';
import {lilyPondSource,parseLilyPond} from '../../formats/lilypond/index.js';
import {compileScore, Transport} from './playback.js';
import {drawScore} from './render.js';

const durations = ['Whole', 'Half', 'Quarter', 'Eighth', 'Sixteenth', '32nd', '64th'];
const option = (value, label) => new Option(label, value);
const choicesMarkup=choices=>Object.entries(choices).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
const noteChoices=['slide','vibrato','harmonic'];
const eventChoices=['picking','stroke','fade','attack','wah'];
const techniqueSelect=(key,label)=>`<label>${label}<select data-field="tech-${key}">${choicesMarkup(guitarChoices[key])}</select></label>`;

const identity = () => crypto.randomUUID();
export function mount(root,{startInTab=false}={}) {
  const tabExampleKey=startInTab?'motifetti.tab.example':'motifetti.notation.example';
  function savedTabExample() {
    try {return localStorage.getItem(tabExampleKey);}
    catch {return null;}
  }

  root.innerHTML = `<section class="notation">
    <header class="notation-title"><div><h1>${startInTab?'Guitar Tabs':'Sheet Music'}</h1><p>${startInTab?'Write guitar and bass parts by string and fret.':'Compose, play and print your score.'}</p></div>
      <div class="notation-actions">${repertoirePicker}<button data-do="new">New</button><button data-do="demo">Open example</button><button data-do="print">Print</button></div></header>
    <div class="notation-library"><label>Saved scores<select data-field="library"><option value="">Choose a score</option></select></label>
      <button data-do="open">Open</button><button data-do="save">Save</button><button data-do="duplicate">Save a copy</button>
      <button data-do="import">Import score</button>
      <button data-do="lily-open">Edit LilyPond</button>
      <button data-do="set-example">Use current score as example</button><button data-do="reset-example" hidden>Restore built-in example</button>
      <label>Download format<select data-field="exportFormat">${Array.from(exporting,([value,format])=>`<option value="${value}">${format.label}</option>`).join('')}</select></label>
      <button data-do="export">Download</button><button data-do="svg">Export SVG</button><button data-do="png">Export PNG</button><button data-do="wave">Export WAV</button><button data-do="studio">Open in Studio</button><button data-do="original">Download original data</button><button data-do="delete-project">Delete saved score</button>
      <input type="file" accept=".ly,.motifetti,.json,.xml,.musicxml,.mxl,.mid,.midi,.ove,.ovex,.scw,.gp,.gp3,.gp4,.gp5,.gpx,.gp8" data-field="file" hidden><output role="status"></output></div>
    <details class="lily-editor">
      <summary>LilyPond source</summary>
      <label>Source code<textarea data-field="lilySource" rows="12" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></label>
      <div class="notation-actions">
        <button type="button" class="primary" data-do="lily-apply">Apply to score</button>
        <button type="button" data-do="lily-play">Play source</button>
        <button type="button" data-do="lily-download">Download .ly</button>
        <button type="button" data-do="lily-refresh">Reload from score</button>
      </div>
      <p class="lily-status" role="status"></p>
    </details>
    <div class="notation-layout"><div class="notation-main">
      <div class="notation-transport"><button data-do="play" class="primary">Play</button><button data-do="stop">Stop</button>
        <label>Tempo<input data-field="bpm" type="number" min="20" max="300"></label>
        <label class="notation-seek">Position<input type="range" data-field="seek" min="0" step=".01" value="0"></label>
        <label class="notation-toggle"><input data-field="loop" type="checkbox"> Loop measure</label>
        <label class="notation-toggle"><input data-field="countIn" type="checkbox"> Count-in</label>
        <label class="notation-toggle"><input data-field="clickTrack" type="checkbox"> Metronome</label><label>Master volume<input type="range" data-field="master" min="0" max="1" step=".01" value=".8"></label>
        <button data-do="undo">Undo</button><button data-do="redo">Redo</button></div>
      <div class="notation-views"><label>View<select data-field="view"><option value="page">Score</option><option value="linear">Linear</option><option value="tab">Tablature</option><option value="roll">Piano roll</option><option value="data">Note data</option></select></label>
        <label class="notation-toggle"><input data-field="singlePart" type="checkbox"> Selected part only</label>
        <label>Zoom<select data-field="zoom"><option>75</option><option selected>100</option><option>125</option><option>150</option></select></label></div>
      <div class="tab-editor" hidden>
        <p>Select a string in the tab. Enter a fret, then set the note or add the next event.</p>
        <div class="notation-actions">
          <label>String<select data-field="tabString"></select></label>
          <label>Fret<input data-field="tabFret" type="number" min="0" max="24" value="0"></label><span class="tab-rhythm"></span>
          <button data-do="tab-set" class="primary">Set fret</button><button data-do="tab-next">Add next note</button>
          <button data-do="rest">Add rest</button><button data-do="tab-finger">Assign fingerings</button>
        </div>
        <div class="notation-actions">
          <label>Instrument tuning<select data-field="tabPreset"><option value="">Custom tuning</option>${Object.entries(tuningPresets)
            .map(([key,preset])=>`<option value="${key}">${preset.label}</option>`).join('')}</select></label>
          <label>New instrument<select data-field="newInstrument">${Object.entries(tuningPresets)
            .map(([key,preset])=>`<option value="${key}">${preset.label}</option>`).join('')}</select></label>
          <button data-do="tab-part">Add instrument</button>
        </div>
      </div>
      <details class="guitar-techniques" hidden><summary>Guitar techniques</summary>
        <label>Part sound<select data-field="guitarSound"><option value="">Automatic</option>${choicesMarkup(guitarSounds)}</select></label>
        <fieldset data-field="noteTechniques"><legend>Selected string</legend><div class="notation-actions">
          ${Object.entries(guitarFlags).map(([key,[label]])=>`<label class="notation-toggle"><input type="checkbox" data-field="tech-${key}"> ${label}</label>`).join('')}
        </div><div class="guitar-technique-grid">
          <label>Bend (semitones)<input type="number" min="0" max="6" step=".5" data-field="tech-bend" value="0"></label>
          ${techniqueSelect('slide','Slide')}${techniqueSelect('vibrato','Vibrato')}${techniqueSelect('harmonic','Harmonic')}
        </div></fieldset>
        <fieldset data-field="eventTechniques"><legend>Selected event</legend><div class="guitar-technique-grid">
          ${techniqueSelect('picking','Tremolo picking')}${techniqueSelect('stroke','Stroke')}${techniqueSelect('fade','Volume envelope')}${techniqueSelect('attack','Attack')}${techniqueSelect('wah','Wah pedal')}
        </div></fieldset>
      </details>
      <div class="notation-paper"><div class="score-title"></div><div class="score-surface" tabindex="0" aria-label="Score. Use A through G to enter notes."></div><div class="tab-engraving" aria-label="Engraved score" hidden></div><div class="score-data" hidden></div><a class="notation-credits" href="https://alphatab.net/" hidden>♪ alphaTab.net</a></div>
      <p class="notation-keys">Click a staff to place a note. A–G enters pitches, R enters a rest, Shift-click selects a range. Delete removes the selection.</p>
    </div><aside class="notation-inspector">
      <label>Score title<input data-field="title" maxlength="120"></label>
      <div class="notation-pair"><label>Part<select data-field="part"></select></label><label>Voice<select data-field="voice">${[1,2,3,4,5,6,7,8].map(n=>'<option>'+n+'</option>').join('')}</select></label></div>
      <details><summary>Part and mixer</summary>
      <label>Mixer group<select data-field="group">${mixerGroups.map(group=>`<option value="${group}">${group||'None'}</option>`).join('')}</select></label>
      <label>Group level<input type="range" data-field="groupGain" min="0" max="1" step=".01"></label>
      <label>Effect route<select data-field="effect"><option value="dry">Dry</option><option value="warm">Low-pass</option><option value="echo">Echo</option></select></label>
      <label>Open-string MIDI pitches (high to low)<input data-field="tuning" placeholder="64 59 55 50 45 40"></label>
      <label>Capo (frets)<input data-field="capo" type="number" min="0" max="12"></label>
      <label>Part name<input data-field="partName" maxlength="60"></label>
      <label>Clef<select data-field="clef">${Object.keys(clefs).map(value=>'<option>'+value+'</option>').join('')}</select></label>
      <div class="notation-pair"><label>Level<input type="range" data-field="gain" min="0" max="1" step=".01"></label><label>Pan<input type="range" data-field="pan" min="-1" max="1" step=".01"></label></div>
      <label>Sounding transposition<input type="number" data-field="transpose" min="-48" max="48"></label>
      <div class="notation-actions"><label class="notation-toggle"><input type="checkbox" data-field="mute"> Mute</label><label class="notation-toggle"><input type="checkbox" data-field="solo"> Solo</label></div>
      <div class="notation-actions"><button data-do="add-part">Add part / staff</button><button data-do="add-piano">Add grand staff</button><button data-do="remove-part">Remove part</button></div></details>
      <label>Measure<select data-field="measure"></select></label>
      <div class="notation-pair"><label>Meter<select data-field="meter">${['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'].map(value=>'<option>'+value+'</option>').join('')}</select></label>
        <label>Pickup (beats)<input type="number" data-field="pickup" min="0" value="0"></label></div>
      <details><summary>Measure tempo and repeats</summary>
        <label>Tempo change (0 inherits)<input data-field="tempoChange" type="number" min="0" max="300" step="1"></label>
        <label class="notation-toggle"><input type="checkbox" data-field="repeatStart"> Start repeat</label>
        <label>Ending bracket<select data-field="ending"><option value="0">None</option><option value="1">First ending</option><option value="2">Second ending</option></select></label>
        <label>End repeat<select data-field="repeatEnd"><option value="0">Off</option><option value="2">Play twice</option><option value="3">Play three times</option><option value="4">Play four times</option></select></label>
      </details><details><summary>Layout and measure markings</summary>
        <label class="notation-toggle"><input type="checkbox" data-field="localKey"> Change key here</label>
        <label>Clef change for this part<select data-field="localClef"><option value="">Inherit</option>${Object.keys(clefs).map(value=>'<option>'+value+'</option>').join('')}</select></label>
        <label>Rehearsal mark<input data-field="rehearsal" maxlength="16"></label>
        <label>End barline<select data-field="barline"><option value="single">Single</option><option value="double">Double</option><option value="final">Final</option></select></label>
        <label>Break before this measure<select data-field="breakBefore"><option value="">Automatic</option><option value="system">New system</option><option value="page">New page</option></select></label>
        <label>Staff spacing<input data-field="staffSpacing" type="number" min="116" max="240" step="4"></label>
        <label>Print paper<select data-field="paper"><option value="A4">A4</option><option value="Letter">Letter</option></select></label>
        <label>Print margin (mm)<input data-field="margin" type="number" min="8" max="35"></label>
      </details><label>Key signature<select data-field="key">${['C♭','G♭','D♭','A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯'].map((label,i)=>`<option value="${i-7}">${label} major</option>`).join('')}</select></label>
      <div class="notation-actions"><button data-do="add-measure">Insert measure</button><button data-do="remove-measure">Remove measure</button></div>
      <h2>Note entry</h2>
      <div class="notation-pair score-rhythm"><label>Duration<select data-field="value">${noteValues.map((value,i)=>`<option value="${value}">${durations[i]}</option>`).join('')}</select></label>
      <label>Dots<select data-field="dots"><option>0</option><option>1</option><option>2</option></select></label></div>
      <div class="notation-pair"><label>Pitch<select data-field="step">${[...'CDEFGAB'].map(step=>'<option>'+step+'</option>').join('')}</select></label><label>Octave<input data-field="octave" type="number" min="0" max="9" value="4"></label></div>
      <div class="notation-pair"><label>Accidental<select data-field="alter"><option value="-2">Double flat</option><option value="-1">Flat</option><option value="0" selected>Natural</option><option value="1">Sharp</option><option value="2">Double sharp</option></select></label>
      <label>Tuplet<select data-field="tuplet"><option value="0">None</option><option value="3">3 in 2</option><option value="5">5 in 4</option><option value="7">7 in 4</option></select></label></div>
      <details><summary>Expression and text</summary>
      <label class="notation-toggle"><input type="checkbox" data-field="grace"> Grace note</label>
      <label>Hairpin<select data-field="hairpin"><option value="">None</option><option value="crescendo">Crescendo</option><option value="diminuendo">Diminuendo</option></select></label>
      <label>Ornament<select data-field="ornament"><option value="">None</option><option value="trill">Trill</option></select></label>
      <label>Percussion sound<select data-field="drum"><option value="">Pitched</option>${[...percussion].map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
      <label>Guitar string (0 clears)<input data-field="string" type="number" min="0" max="12"></label>
      <label>Lyrics<input data-field="lyric" maxlength="100"></label>
      <label>Chord symbol<input data-field="chordSymbol" maxlength="40"></label>
      <label>Dynamic<select data-field="dynamic"><option value="">None</option>${['pp','p','mp','mf','f','ff'].map(value=>'<option>'+value+'</option>').join('')}</select></label>
      <label>Articulation<select data-field="articulation"><option value="">None</option><option value="staccato">Staccato</option><option value="accent">Accent</option><option value="tenuto">Tenuto</option><option value="fermata">Fermata</option></select></label>
      </details><label>Velocity<input type="number" data-field="velocity" min="1" max="127" value="90"></label>
      <div class="notation-pair"><label>Playback offset (ms)<input data-field="offsetMs" type="number" min="-250" max="250" value="0"></label>
      <label>Gate (%)<input data-field="gate" type="number" min="20" max="200" value="100"></label></div>
      <button data-do="quantize">Align playback to score</button>
      <div class="notation-actions"><button data-do="note" class="primary">Add note</button><button data-do="rest">Add rest</button>
      <button data-do="chord">Add chord tone</button><button data-do="apply">Apply to selection</button><button data-do="tie">Toggle tie</button><button data-do="slur">Toggle slur</button><button data-do="remove">Delete selection</button>
      <button data-do="copy-event">Copy</button><button data-do="cut-event">Cut</button>
      <button data-do="earlier">Move earlier</button><button data-do="later">Move later</button><button data-do="paste-event">Paste event</button>
      <button data-do="pitch-up" aria-label="Raise selected pitch by one semitone">Pitch +</button>
      <button data-do="pitch-down" aria-label="Lower selected pitch by one semitone">Pitch −</button></div>
    </aside></div></section>`;
  const field = name => root.querySelector('[data-field="'+name+'"]');
  const button = name => root.querySelector('[data-do="'+name+'"]');
  const surface = root.querySelector('.score-surface'), data = root.querySelector('.score-data');
  const status = message => { root.querySelector('output').textContent = message; };
  const abort = new AbortController();
  const transport = new Transport({sampledGuitars:startInTab});
  const tabEditor=root.querySelector('.tab-editor');
  const lilyEditor=root.querySelector('.lily-editor');
  const lilyField=field('lilySource');
  const lilyStatus=message=>{lilyEditor.querySelector('.lily-status').textContent=message;};
  let lilyBaseline='', lilyChanged=false, lilyStale=true;
  const lilyDraft=()=>lilyChanged;
  function loadLilySource() {
    const source=lilyPondSource(score);
    lilyField.value=source;
    lilyBaseline=lilyField.value;
    lilyChanged=false;
    lilyStale=false;
    lilyStatus('Edit the source, then apply it to the score or play it.');
  }
  function updateLilySource() {
    lilyStale=true;
    if(lilyDraft()) lilyStatus('The score has changed. Applying this draft replaces the current score.');
    else if(lilyEditor.open) {
      try {loadLilySource();} catch(error) {lilyStatus(error.message);}
    }
  }
  const blankScore=startInTab?newTabScore:editableScore;
  const exampleScore=startInTab?fingerstyleStudy:demoScore;
  let activeString=1;
  let score = exampleScore(), project = {id:identity(), revision:0}, records = [];
  let partId = score.parts[0].id, selection = {measure:score.measures[0].id};
  let past = [], future = [], busy = false, dirty = false, position = 0, activePlayback = new Set();
  let saveTimer, clipboard, audioStarting=false, audioRequest=0;
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save(false).catch(tellError), 450);
  }
  field('value').value = '4';
  if(startInTab) {
    field('singlePart').checked=true;
  }
  const current = () => score.measures.find(measure => measure.id === selection.measure) ?? score.measures[0];
  const part = () => score.parts.find(item => item.id === partId) ?? score.parts[0];
  const event = () => current().events.find(entry => entry.id === selection.event);
  const voiceEntries = () => current().events.filter(entry=>entry.partId===partId && entry.voice===+field('voice').value);
  function selectedEntries() {
    const entries=voiceEntries();
    const a=entries.findIndex(entry=>entry.id===(selection.anchor ?? selection.event));
    const b=entries.indexOf(event());
    return a<0 || b<0 ? [] : entries.slice(Math.min(a,b),Math.max(a,b)+1);
  }
  const pitch = () => event()?.pitches.find(note => note.id === selection.pitch) ?? event()?.pitches[0];
  const tellError = error => status(error.message);
  let engraved=true, engravingRevision=0, engravingFailed=false;
  const eventNodes=new Map();
  let queuedPlay=false;
  const engraving=createEngraving(root.querySelector('.tab-engraving'),{
    signal:abort.signal,
    onReady() {
      button('play').disabled=false;
      button('play').textContent=engraving.playing?'Pause':'Play';
      if(queuedPlay) {queuedPlay=false;void actions.play();}
    },
    onState(playing) {button('play').textContent=playing?'Pause':'Play';if(!playing) highlight([]);},
    onBeats(ids) {if(engraving.playing) highlight(ids);},
    onTime(at,total) {
      position=at;
      if(total>0) field('seek').max=total;
      field('seek').value=at;
    },
    onBar(index) {tabWorkspace?.mark(score.measures[index]?.id);},
    select({partId:nextPart,measureId,voice,entry}) {
      partId=nextPart;
      field('voice').value=voice;
      selection={measure:measureId,event:entry?.id,pitch:entry?.pitches[0]?.id};
      refresh();
    },
    fail() {
      engravingFailed=true;
      engraved=false;
      redraw();
      status('The engraved view could not open this score. The editor is available.');
    }
  });
  const tabWorkspace=startInTab?setupTabWorkspace(root.querySelector('.notation'),{
    signal:abort.signal,
    navigate(nextPart,nextMeasure) {
      const nextId=nextMeasure??current().id;
      partId=nextPart??partId;
      selection={measure:nextId};
      stop(compileScore(score).starts[score.measures.findIndex(measure=>measure.id===nextId)]);
      refresh();
      const target=[...surface.querySelectorAll('.tab-measure,.score-slot')].find(node=>
        node.dataset.measure===nextId&&(!node.dataset.part||node.dataset.part===partId));
      target?.scrollIntoView({block:'nearest',inline:'nearest'});
    },
    onRhythm(value) {
      if(event()) {
        change(()=>{
          event().value=value;
          delete event().spacer;
        });
      } else {
        field('value').value=value;
        tabWorkspace.rhythm(value);
      }
    },
    mix(id,key) {
      change(()=>{
        const track=score.parts.find(item=>item.id===id);
        track[key]=!track[key];
      });
    }
  }):null;
  if(startInTab) field('view').value='combined';
  const sheetWorkspace=startInTab?null:setupSheetWorkspace(root);
  if(!startInTab) root.querySelector('.notation').classList.add('sheet-workspace');
  function stop(at = 0) {
    queuedPlay=false;
    engraving?.stop(at);
    transport.stop(at);
    audioStarting=false;
    audioRequest++;
    position = at;
    field('seek').value = at;
    button('play').textContent = 'Play';
    for (const item of activePlayback) item.classList.remove('sounding');
    activePlayback.clear();
    tabWorkspace?.mark(null);
  }
  function snapshot() { return {score:structuredClone(score), selection:{...selection}, partId, voice:field('voice').value}; }
  function restore(state) {
    ({score, selection, partId} = state);
    field('voice').value = state.voice;
  }
  function change(edit,{fromLily=false,fretChange}={}) {
    const previous = snapshot();
    try {
      edit();
      if(!fromLily && score.sourceExtensions?.lilyCurrent!=null) delete score.sourceExtensions.lilyCurrent;
      cleanTies(score);
      validateScore(score);
      if(score.sourceExtensions?.format==='guitar-pro') {
        const ext=score.sourceExtensions;
        if(fretChange&&!ext.tabEngravingEdited) {
          const edits=ext.fretOverrides??=[];
          const old=edits.find(p=>p.path.join(',')===fretChange.path.join(',')&&p.string===fretChange.string);
          if(old) old.fret=fretChange.fret;else edits.push(fretChange);
        } else {ext.tabEngravingEdited=true;delete ext.fretOverrides;}
      }
      engravingRevision++;
      past.push(previous);
      if (past.length > 80) past.shift();
      future = [];
      dirty = true;
      stop();
      refresh();
      status('Unsaved changes');
      if(!fromLily) updateLilySource();
      queueSave();
      return true;
    } catch (error) {
      restore(previous);
      refresh();
      tellError(error);
    }
  }
  function history(from,to) {
    if (!from.length || busy) return;
    to.push(snapshot());
    restore(from.pop());
    engravingRevision++;
    updateLilySource();
    dirty = true;
    stop();
    refresh();
    status('Unsaved changes');
    queueSave();
  }
  function acceptReplacement() {
    return (!dirty&&!lilyDraft()) || window.confirm('Replace the open score and discard its unsaved changes?');
  }
  function showRecord(record) {
    clearTimeout(saveTimer);
    stop();
    score = structuredClone(record.score);
    engravingFailed=false;
    engraved=(startInTab||engraved)&&score.measures.some(measure=>measure.events.some(event=>event.pitches.length));
    engravingRevision++;
    lilyChanged=false;
    updateLilySource();
    project = {id:record.id,revision:record.revision};
    partId = score.parts[0].id;
    if(score.sourceExtensions?.format==='guitar-pro') {
      const guitar=score.parts.find(part=>part.fretted&&part.tuning?.length);
      if(guitar) {
        partId=guitar.id;
        field('view').value=startInTab?'combined':engraved?'page':'tab';
      }
    }
    if(!startInTab&&engraved&&!score.parts.some(p=>p.tuning)&&['tab','combined'].includes(field('view').value)) field('view').value='page';
    if(startInTab&&!engraved) field('view').value='tab';
    selection = {measure:score.measures[0].id};
    past = [];
    future = [];
    dirty = !record.revision;
    refresh();
    status(dirty ? 'Unsaved score' : 'Saved on this device');
  }
  function replace(next) {
    if (!acceptReplacement()) return;
    showRecord({score:next,id:identity(),revision:0});
    return true;
  }
  function refresh() {
    partId = part().id;
    activeString=Math.min(activeString,stringsOf(part()).length);
    field('tabString').replaceChildren(...stringsOf(part()).map((_,index)=>option(index+1,'String '+(index+1))));
    field('tabString').value=activeString;
    field('tabPreset').value=Object.keys(tuningPresets).find(key=>tuningPresets[key].pitches.join(',')===stringsOf(part()).join(',')) ?? '';
    selection.measure = current().id;
    root.querySelector('.score-title').textContent = score.metadata.title || 'Untitled score';
    field('title').value = score.metadata.title;
    field('bpm').value = score.bpm;
    field('localKey').checked = current().key != null;
    field('key').value = current().key ?? score.key;
    field('localClef').value = current().clefs?.[partId] ?? '';
    field('rehearsal').value = current().rehearsal ?? '';
    field('barline').value = current().barline ?? 'single';
    field('breakBefore').value = current().breakBefore ?? '';
    for (const [name,value] of Object.entries({staffSpacing:142,paper:'A4',margin:14})) field(name).value=score.layout?.[name] ?? value;
    field('group').value = part().group ?? '';
    field('groupGain').disabled = !part().group;
    field('groupGain').value = score.mix?.groupGain?.[part().group] ?? 1;
    field('effect').value = part().effect ?? 'dry';
    field('tuning').value = (part().tuning ?? guitarTuning).join(' ');
    field('capo').value = part().capo ?? 0;
    field('part').replaceChildren(...score.parts.map(item => option(item.id,item.name)));
    field('part').value = partId;
    field('measure').replaceChildren(...score.measures.map((item,index) => option(item.id,'Measure '+(index+1))));
    field('measure').value = current().id;
    const meter = current().beats+'/'+current().unit;
    if (![...field('meter').options].some(item=>item.value === meter)) field('meter').add(option(meter,meter));
    field('meter').value = meter;
    field('tempoChange').value = current().tempo ?? 0;
    field('repeatStart').checked = Boolean(current().repeatStart);
    field('ending').value = current().ending ?? 0;
    field('repeatEnd').value = current().repeatEnd ?? 0;
    field('pickup').max = current().beats;
    field('pickup').value = current().pickup ? current().pickup.numerator * current().unit / current().pickup.denominator : 0;
    const noteFX=noteTechniques(pitch());
    const eventFX=eventTechniques(event());
    field('noteTechniques').disabled=!pitch()?.string;
    field('eventTechniques').disabled=!event()?.pitches.some(head=>head.string);
    field('guitarSound').value=part().guitarSound ?? '';
    for(const name of Object.keys(guitarFlags)) field('tech-'+name).checked=Boolean(noteFX[name]);
    for(const name of noteChoices) field('tech-'+name).value=noteFX[name] ?? 'none';
    for(const name of eventChoices) field('tech-'+name).value=eventFX[name] ?? 'none';
    field('tech-bend').value=noteFX.bend ?? 0;
    field('partName').value = part().name;
    for (const name of ['clef','gain','pan','transpose']) field(name).value = part()[name];
    for (const name of ['mute','solo']) field(name).checked = part()[name];
    if (event()) {
      for (const name of ['value','dots','velocity']) field(name).value = event()[name];
      field('tuplet').value = event().tuplet?.actual ?? 0;
    }
    for (const name of ['lyric','chordSymbol','dynamic','articulation','hairpin','ornament']) field(name).value = event()?.[name] ?? '';
    field('offsetMs').value = event()?.offsetMs ?? 0;
    field('gate').value = event()?.gate ?? 100;
    button('quantize').disabled = !event();
    field('grace').checked = Boolean(event()?.grace);
    field('drum').value = event()?.drum ?? '';
    field('string').value = pitch()?.string ?? 0;
    if (pitch()) for (const name of ['step','octave','alter']) field(name).value = pitch()[name];
    field('seek').max = compileScore(score).length;
    root.querySelector('.notation-credits').hidden=score.sourceExtensions?.format!=='guitar-pro';
    button('original').hidden = !score.sourceExtensions?.original;
    button('undo').disabled = !past.length;
    button('redo').disabled = !future.length;
    for (const name of ['remove','apply','tie','slur','chord','copy-event','cut-event','earlier','later']) button(name).disabled = !event();
    button('paste-event').disabled = !clipboard;
    for (const name of ['pitch-up','pitch-down']) button(name).disabled = !pitch();
    button('remove-part').disabled = score.parts.length < 2;
    button('remove-measure').disabled = score.measures.length < 2;
    tabWorkspace?.draw(score,partId,current().id);
    tabWorkspace?.rhythm(+field('value').value);
    redraw();
  }
  function redraw() {
    const view=field('view').value;
    const dataView=view==='data'||view==='roll';
    const showEngraving=engraved&&!dataView;
    surface.hidden=dataView||showEngraving;
    data.hidden=!dataView;
    if(engraving) {
      root.querySelector('.notation').dataset.engraved=String(showEngraving);
      sheetWorkspace?.(showEngraving,Boolean(part().tuning?.length));
      tabWorkspace?.reading(showEngraving);
      button('play').disabled=!engravingFailed&&!engraving.ready;
      if(button('play').disabled) button('play').textContent='Loading sound…';
      else if(button('play').textContent==='Loading sound…') button('play').textContent='Play';
      button('tab-render').hidden=dataView;
      button('tab-render').textContent=showEngraving?'Edit notation':'Engraved view';
      if(!engravingFailed) {
        void engraving.show(score,{revision:engravingRevision,view,partId,
          background:!showEngraving,activeOnly:view==='tab'||field('singlePart').checked,zoom:+field('zoom').value/100});
      } else engraving.hide();
      root.querySelector('.notation-credits').hidden=showEngraving||score.sourceExtensions?.format!=='guitar-pro';
    }
    const inTab=view==='tab'||view==='combined';
    if(tabWorkspace) field('singlePart').closest('label').hidden=view==='tab'||view==='roll'||view==='data';
    tabEditor.hidden=!inTab;
    root.querySelector('.guitar-techniques').hidden=!inTab;
    const rhythmHost=root.querySelector(inTab?'.tab-rhythm':'.score-rhythm');
    for(const name of ['value','dots']) {
      const label=field(name).closest('label');
      if(label.parentElement!==rhythmHost) rhythmHost.append(label);
    }
    root.querySelector('.notation-keys').hidden=inTab||showEngraving;
    surface.classList.toggle('tab-surface',inTab);
    surface.setAttribute('aria-label',inTab?'Tablature. Select a string and enter a fret.':'Score. Use A through G to enter notes.');
    if(!surface.hidden) {
      const activeOnly=view==='tab'||field('singlePart').checked;
      const visible=activeOnly?{...score,parts:score.parts.filter(item=>item.id===partId||
        (view!=='tab'&&(item.grandStaffOf===partId||item.id===part().grandStaffOf)))}:score;
      if(view==='tab'||view==='combined'||tabWorkspace) {
        const position={top:surface.scrollTop,left:surface.scrollLeft};
        const available=Math.max(260,surface.clientWidth);
        const layout={mode:view,activeString,available:available/(+field('zoom').value/100)};
        drawScore(surface,visible,{...selection,range:new Set(selectedEntries().map(entry=>entry.id))},
          partId,+field('voice').value,view==='linear',layout);
        surface.scrollTop=position.top;
        surface.scrollLeft=position.left;
      } else drawScore(surface,visible,{...selection,range:new Set(selectedEntries().map(entry=>entry.id))},
        partId,+field('voice').value,view==='linear');
    }
    eventNodes.clear();
    if(!surface.hidden) for(const node of surface.querySelectorAll('[data-event]')) {
      const id=node.dataset.event;
      if(!eventNodes.has(id)) eventNodes.set(id,[]);
      eventNodes.get(id).push(node);
    }
    tabWorkspace?.display(view);
    surface.style.setProperty('--score-zoom',field('zoom').value/100);
    data.replaceChildren();
    if (view === 'roll') {
      const timeline = compileScore(score);
      const notes = score.measures.flatMap((measure,index)=>measure.events.filter(entry=>entry.partId===partId).flatMap(entry=>
        entry.pitches.map(head=>({head,entry,measure,index,midi:midiPitch(head)}))));
      const low = Math.min(60,...notes.map(note=>note.midi));
      const high = Math.max(72,...notes.map(note=>note.midi));
      const grid = document.createElement('div');
      grid.className = 'score-roll';
      grid.style.height = (high-low+1)*16+'px';
      for(const {head,entry,measure,midi} of notes) {
        const cursor = timeline.cursors.find(item=>item.id===entry.id);
        if(!cursor) continue;
        const item=document.createElement('button');
        item.type='button';
        Object.assign(item.dataset,{event:entry.id,measure:measure.id,part:entry.partId,voice:String(entry.voice),head:head.id});
        item.style.left=100*cursor.at/timeline.length+'%';
        item.style.width=100*(cursor.end-cursor.at)/timeline.length+'%';
        item.style.top=(high-midi)*16+'px';
        item.setAttribute('aria-label',pitchLabel(head));
        item.setAttribute('aria-pressed',String(selection.pitch===head.id || selectedEntries().includes(entry)));
        item.textContent=pitchLabel(head);
        grid.append(item);
      }
      data.append(grid);
    }
    if (view === 'data') {
      for (const [index,measure] of score.measures.entries()) for (const entry of measure.events) {
        const item = document.createElement('button');
        item.type = 'button';
        item.dataset.event = entry.id;
        item.dataset.measure = measure.id;
        item.dataset.part = entry.partId;
        item.dataset.voice = entry.voice;
        item.setAttribute('aria-pressed', String(selectedEntries().includes(entry)));
        item.textContent = 'Measure '+(index+1)+' · '+score.parts.find(part=>part.id===entry.partId).name+' · '+
          (entry.pitches.map(pitchLabel).join(' / ') || 'Rest')+' · '+durations[noteValues.indexOf(entry.value)]+' · Velocity '+entry.velocity;
        data.append(item);
      }
    }
  }
  function readPitch() {
    return {step:field('step').value, octave:+field('octave').value, alter:+field('alter').value};
  }
  function readRhythm() {
    const actual = +field('tuplet').value;
    return {offsetMs:+field('offsetMs').value,gate:+field('gate').value,grace:field('grace').checked, drum:+field('drum').value || null, value:+field('value').value,dots:+field('dots').value,velocity:+field('velocity').value,
      tuplet:actual ? {actual,normal:actual===3?2:4} : null};
  }
  function add(pitched) {
    change(() => {
      const head = pitched && {id:identity(),...pitched};
      const entry = {id:identity(),partId,voice:+field('voice').value,pitches:head?[head]:[],...readRhythm()};
      const entries = current().events;
      const after = event();
      if(after) entries.splice(entries.indexOf(after)+1,0,entry);
      else entries.push(entry);
      selection.event = entry.id;
      selection.pitch = head?.id;
    });
  }
  function select(target) {
    partId = target.dataset.part;
    selection = {measure:target.dataset.measure,event:target.dataset.event,pitch:target.querySelector('[data-pitch]')?.dataset.pitch};
    field('voice').value = target.dataset.voice ?? field('voice').value;
  }
  async function library() {
    records = await listProjects();
    if (abort.signal.aborted) return;
    const value = field('library').value;
    field('library').replaceChildren(option('','Choose a score'),...records.map(record=>option(record.id,record.score.metadata.title || 'Untitled score')));
    field('library').value = records.some(item=>item.id===project.id) ? project.id : value;
    button('reset-example').hidden=!savedTabExample();
  }
  async function save(copy,includeDraft=false) {
    if (busy) return;
    if(includeDraft&&lilyDraft()&&!applyLily()) return;
    clearTimeout(saveTimer);
    busy = true;
    const revision=engravingRevision;
    let committed=false;
    if(!abort.signal.aborted) status('Saving…');
    try {
      const next = copy ? {id:identity(),revision:0} : project;
      const result = await saveProject(next.id,next.revision,structuredClone(score));
      project = {id:result.id, revision:result.revision};
      committed=true;
      dirty=revision!==engravingRevision;
      if(!abort.signal.aborted) {
        if(!dirty) status('Saved on this device');
        await library();
      }
    } finally {
      busy=false;
      // A fret or duration can change while IndexedDB commits the previous snapshot.
      if(committed && dirty) {
        if(abort.signal.aborted) await save(false);
        else queueSave();
      }
    }
  }
  async function download() {
    const format=exporting.get(field('exportFormat').value);
    if(format.warning && !(format.adapter.id==='lilypond'&&score.sourceExtensions?.lilyCurrent!=null) && !window.confirm(format.warning+' Continue?')) return;
    downloadBlob(await format.adapter.export(score),format.extension ?? format.adapter.extension);
  }
  function downloadBlob(file,extension) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = (score.metadata.title.trim() || 'score') + extension;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function playback(at,running,timeline) {
    position=at;
    field('seek').value=at;
    button('play').textContent=running?'Pause':'Play';
    if(tabWorkspace) {
      const occurrence=running&&timeline.occurrences.findLast(item=>item.at<=at);
      tabWorkspace.mark(occurrence?.id??null);
    }
    highlight(running?timeline.cursors.filter(item=>item.at<=at&&item.end>at).map(item=>item.id):[]);
  }
  function highlight(ids) {
    for(const node of activePlayback) node.classList.remove('sounding');
    activePlayback.clear();
    for(const id of ids) for(const node of eventNodes.get(id)??[]) {
      node.classList.add('sounding');activePlayback.add(node);
    }
  }
  function shiftPitch(semitones) {
    change(()=>{
      const head=pitch();
      if(!head) return;
      const notes=selection.anchor ? selectedEntries().flatMap(entry=>entry.pitches) : [head];
      for(const item of notes) {
      const midi=midiPitch(item)+semitones;
      const spelling=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][(midi%12+12)%12];
      Object.assign(item,{step:spelling[0],alter:spelling.includes('♯')?1:spelling.includes('♭')?-1:0,octave:Math.floor(midi/12)-1});
      if(item.string) item.fret=fretFor(midi,item.string,part().tuning,part().capo);
      }
    });
  }
  function moveSelection(step) {
    change(()=>{
      const range=selectedEntries();
      const voice=voiceEntries();
      const adjacent=step<0?voice[voice.indexOf(range[0])-1]:voice[voice.indexOf(range.at(-1))+1];
      if(!adjacent) throw new Error('The selection is already at the edge of this measure.');
      const moved=new Set(range);
      const events=current().events.filter(entry=>!moved.has(entry));
      events.splice(events.indexOf(adjacent)+(step>0?1:0),0,...range);
      current().events=events;
    });
  }
  let drag=null, ignoreClick=false;
  surface.addEventListener('pointerdown',e=>{
    const group=e.target.closest('[data-event]');
    const head=e.target.closest('[data-pitch]');
    if(!group || !head || !e.isPrimary || e.pointerType!=='mouse' || e.button!==0) return;
    drag={group,head,y:e.clientY,id:e.pointerId,scale:group.ownerSVGElement.getScreenCTM()?.d ?? 1};
  },{signal:abort.signal});
  surface.addEventListener('pointermove',e=>{
    if(drag && e.pointerId===drag.id && Math.abs(drag.y-e.clientY)>=4.5*drag.scale &&
      !surface.hasPointerCapture(e.pointerId)) surface.setPointerCapture(e.pointerId);
  },{signal:abort.signal});
  surface.addEventListener('pointerup',e=>{
    if(!drag || e.pointerId!==drag.id) return;
    const {group,head,y,scale}=drag;
    drag=null;
    const distance=(y-e.clientY)/scale;
    if(Math.abs(distance)<4.5) return;
    select(group);
    selection.pitch=head.dataset.pitch;
    ignoreClick=true;
    setTimeout(()=>{ignoreClick=false;},0);
    change(()=>{
      const selected=pitch();
      Object.assign(selected,pitchAt(staffPitch(selected)+Math.round(distance/4.5)),{alter:selected.alter});
      if(selected.string) selected.fret=fretFor(midiPitch(selected),selected.string,part().tuning,part().capo);
    });
  },{signal:abort.signal});
  surface.addEventListener('pointercancel',()=>{drag=null;},{signal:abort.signal});
  function moveTabCursor(key) {
    if(!tabWorkspace||!['tab','combined'].includes(field('view').value)) return false;
    const entries=voiceEntries();
    let index=event()?entries.indexOf(event()):entries.length;
    if(key==='ArrowUp'||key==='ArrowDown') {
      activeString=Math.max(1,Math.min(stringsOf(part()).length,activeString+(key==='ArrowUp'?-1:1)));
    } else if(key==='ArrowLeft'||key==='ArrowRight') {
      const distance=key==='ArrowRight'?1:-1;
      index+=distance;
      if(index<0||index>entries.length) {
        const other=score.measures[score.measures.indexOf(current())+distance];
        if(!other) return true;
        selection={measure:other.id};
        const next=voiceEntries();
        index=distance>0?0:next.length;
      }
    } else return false;
    const entry=voiceEntries()[index];
    const head=entry?.pitches.find(note=>note.string===activeString);
    selection={measure:current().id,event:entry?.id,pitch:head?.id};
    field('tabFret').value=head?.fret??0;
    refresh();
    surface.querySelector('.tab-position[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    return true;
  }
  function setTabFret() {
    const input=field('tabFret');
    if(input.value==='' || !input.checkValidity()) throw new Error('Enter a fret from 0 to 24.');
    const written=frettedPitch(part(),activeString,+input.value);
    if(!event()) {
      add(written);
      return;
    }
    const entry=event(),existing=entry.pitches.find(h=>h.string===activeString);
    let fretChange;
    if(existing&&score.sourceExtensions?.format==='guitar-pro'&&!existing.tie&&
      !score.measures.some(m=>m.events.some(e=>e.pitches.some(p=>p.tie===existing.id)))) {
      const path=engraving.sourceBeat(entry,part(),score.measures.indexOf(current()),voiceEntries().indexOf(entry));
      if(path) fretChange={path,string:stringsOf(part()).length-activeString+1,fret:+input.value};
    }
    change(()=>{
      const currentEvent=event();
      const head=currentEvent.pitches.find(head=>head.string===activeString);
      if(head) Object.assign(head,written);
      else {
        const next={...written,id:identity()};
        currentEvent.pitches.push(next);
      }
      selection.pitch=currentEvent.pitches.find(head=>head.string===activeString).id;
      delete selection.anchor;
    },{fretChange});
  }
  const actions = {
    'tab-set':setTabFret,
    'tab-next':()=>{
      const input=field('tabFret');
      if(input.value==='' || !input.checkValidity()) throw new Error('Enter a fret from 0 to 24.');
      add(frettedPitch(part(),activeString,+input.value));
    },
    'tab-finger':()=>change(()=>{
      for(const measure of score.measures) for(const entry of measure.events) {
        if(entry.partId===partId) assignFingerings(entry,part());
      }
      part().fretted=true;
    }),
    'tab-part':()=>change(()=>{
      const item=makeFrettedPart(field('newInstrument').value);
      score.parts.push(item);
      partId=item.id;
      selection={measure:current().id};
    }),

    quantize:()=>change(()=>{for(const entry of selectedEntries()) entry.offsetMs=0;}),
    'pitch-up':()=>shiftPitch(1),
    'pitch-down':()=>shiftPitch(-1),
    'copy-event':()=>{
      const entries=selectedEntries();
      if(!entries.length) return;
      clipboard=structuredClone(entries);
      button('paste-event').disabled=false;
      status(entries.length === 1 ? 'Event copied' : entries.length+' events copied');
    },
    'cut-event':()=>{
      actions['copy-event']();
      change(()=>{
        const removed=new Set(selectedEntries());
        current().events=current().events.filter(entry=>!removed.has(entry));
        selection={measure:current().id};
      });
    },
    earlier:()=>moveSelection(-1),
    later:()=>moveSelection(1),
    'paste-event':()=>change(()=>{
      if(!clipboard) return;
      const entries=structuredClone(clipboard);
      const ids=new Map();
      for(const entry of entries) {
        ids.set(entry.id,identity());
        for(const head of entry.pitches) ids.set(head.id,identity());
      }
      for(const entry of entries) {
        entry.id=ids.get(entry.id);
        entry.partId=partId;
        entry.voice=+field('voice').value;
        entry.slurTo=ids.get(entry.slurTo);
        for(const head of entry.pitches) {
          head.id=ids.get(head.id);
          head.tie=ids.get(head.tie);
          if(head.string) head.fret=fretFor(midiPitch(head),head.string,part().tuning,part().capo);
        }
      }
      const after=selectedEntries().at(-1);
      const events=current().events;
      events.splice(after?events.indexOf(after)+1:events.length,0,...entries);
      selection={measure:current().id,event:entries.at(-1).id,pitch:entries.at(-1).pitches[0]?.id};
    }),
    new:()=>replace(blankScore()),
    demo:async()=>{
      const id=savedTabExample();
      const record=id?await getScoreProject(id):null;
      if(abort.signal.aborted) return;
      if(record) {
        if(acceptReplacement()) showRecord(record);
      } else replace(exampleScore());
    },
    'set-example':async()=>{
      if(dirty||lilyDraft()||!project.revision) await save(false,true);
      if(!project.revision||dirty||lilyDraft()||abort.signal.aborted) return;
      localStorage.setItem(tabExampleKey,project.id);
      button('reset-example').hidden=false;
      status('Open example will load '+(score.metadata.title||'this score')+' on this device.');
    },
    'reset-example':()=>{
      localStorage.removeItem(tabExampleKey);
      button('reset-example').hidden=true;
      status(startInTab?'Built-in guitar example restored.':'Built-in score example restored.');
    },
    undo:()=>history(past,future),
    redo:()=>history(future,past),
    note:()=>add(readPitch()),
    rest:()=>add(null),
    chord:()=>change(()=>{
      if (!event()) return;
      const head={id:identity(),...readPitch()};
      if (event().pitches.some(item=>pitchLabel(item)===pitchLabel(head))) throw new Error('That pitch is already in the chord.');
      event().pitches.push(head);
      selection.pitch=head.id;
    }),
    apply:()=>change(()=>{
      if (!event()) return;
      Object.assign(event(),readRhythm());
      for (const name of ['lyric','chordSymbol','dynamic','articulation','hairpin','ornament']) event()[name]=field(name).value;
      if(pitch()) {
        Object.assign(pitch(),readPitch());
        const string=+field('string').value;
        if(string) Object.assign(pitch(),{string,fret:fretFor(midiPitch(pitch()),string,part().tuning,part().capo)});
        else {delete pitch().string;delete pitch().fret;}
      }
    }),
    tie:()=>change(()=>{
      if (!pitch()) throw new Error('Select a notehead to tie.');
      if(pitch().tie) delete pitch().tie;
      else {
        const target=nextEvent(score,current(),event())?.pitches.find(item=>pitchLabel(item)===pitchLabel(pitch()));
        if(!target) throw new Error('Enter an adjacent note of the same pitch before adding a tie.');
        pitch().tie=target.id;
      }
    }),
    slur:()=>change(()=>{
      const selected=event();
      if(!selected?.pitches.length) throw new Error('Select a note to slur.');
      if(selected.slurTo) {
        delete selected.slurTo;
        return;
      }
      const next=nextEvent(score,current(),selected);
      if(!next?.pitches.length) throw new Error('Enter the next note before adding a slur.');
      selected.slurTo=next.id;
    }),
    remove:()=>change(()=>{
      if (!event()) return;
      if(selection.anchor) {
        const removed=new Set(selectedEntries());
        current().events=current().events.filter(entry=>!removed.has(entry));
        selection={measure:current().id};
        return;
      }
      if (event().pitches.length>1 && pitch()) event().pitches=event().pitches.filter(item=>item!==pitch());
      else current().events=current().events.filter(item=>item!==event());
      delete selection.pitch;
      if(!event()) delete selection.event;
    }),
    'add-part':()=>change(()=>{
      const item=makePart('Part '+(score.parts.length+1));
      score.parts.push(item);
      partId=item.id;
      selection={measure:current().id};
    }),
    'add-piano':()=>change(()=>{
      const upper=makePart('Piano','treble');
      const lower=makePart('Piano · lower','bass');
      lower.grandStaffOf=upper.id;
      score.parts.push(upper,lower);
      partId=upper.id;
      selection={measure:current().id};
    }),
    'remove-part':()=>change(()=>{
      if(score.parts.length<2) return;
      score.parts=score.parts.filter(item=>item.id!==partId);
      for(const item of score.parts) if(item.grandStaffOf===partId) delete item.grandStaffOf;
      for(const measure of score.measures) {
        measure.events=measure.events.filter(entry=>entry.partId!==partId);
        if(measure.clefs) delete measure.clefs[partId];
      }
      partId=score.parts[0].id;
      selection={measure:current().id};
    }),
    'add-measure':()=>change(()=>{
      const item=makeMeasure(current().beats,current().unit);
      score.measures.splice(score.measures.indexOf(current())+1,0,item);
      selection={measure:item.id};
    }),
    'remove-measure':()=>change(()=>{
      if(score.measures.length<2) return;
      score.measures.splice(score.measures.indexOf(current()),1);
      selection={measure:score.measures[0].id};
    }),
    save:()=>save(false,true),
    duplicate:()=>save(true,true),
    svg:async()=>downloadBlob(await engraving.image('svg'),'.svg'),
    png:async()=>downloadBlob(await engraving.image('png'),'.png'),
    wave:async()=>{
      status('Rendering score audio…');
      const blob=await engraving.wave(+field('master').value);
      downloadBlob(blob,'.wav');status('WAV rendered.');
    },
    studio:async()=>{
      if(dirty||lilyDraft()) await save(false,true);
      if(dirty||lilyDraft()) return;
      const title=score.metadata.title||'Score';
      status('Rendering a practice track for Studio…');
      const blob=await engraving.wave(+field('master').value);
      const [{audioSession},{project:makeProject},{unlock}]=await Promise.all([
        import('../midi/audio-regions.js'),import('../midi/model.js'),import('../../core/audio.js')]);
      const studio=makeProject();
      studio.title=title+' · Session';
      studio.tempos[0].microseconds=Math.round(6e7/score.bpm);
      studio.audioRegions=[await audioSession().add(await unlock(),blob,title,0)];
      if(abort.signal.aborted) return;
      const saved=await saveProject(identity(),0,studio);
      if(!abort.signal.aborted) location.hash='studio?project='+encodeURIComponent(saved.id);
    },
    'lily-open':()=>{
      lilyEditor.open=true;
      if(lilyStale&&!lilyDraft()) loadLilySource();
      lilyField.focus();
    },
    'lily-apply':()=>applyLily(),
    'lily-play':()=>{
      const changed=lilyDraft();
      if(!applyLily()) return;
      if(!engravingFailed&&(changed||!engraving.ready)) {queuedPlay=true;return;}
      return actions.play();
    },
    'lily-refresh':()=>{
      if(!lilyDraft()||window.confirm('Discard this LilyPond draft and reload from the score?')) loadLilySource();
    },
    'lily-download':()=>{
      if(!lilyDraft()&&lilyStale) loadLilySource();
      downloadBlob(new Blob([lilyField.value],{type:'text/plain;charset=utf-8'}),'.ly');
    },
    export:download,
    original:()=>{
      const source=originalScoreFile(score);
      if(source) downloadBlob(new Blob([source.body]),source.extension);
    },
    import:()=>field('file').click(),
    open:()=>{
      const record=records.find(item=>item.id===field('library').value);
      if(record && ((!dirty&&!lilyDraft()) || window.confirm('Open this score and discard unsaved changes?'))) showRecord(record);
    },
    'delete-project':async()=>{
      if(!project.revision || !window.confirm('Delete this score from the local library?')) return;
      await deleteProject(project.id,project.revision);
      if(savedTabExample()===project.id) localStorage.removeItem(tabExampleKey);
      project={id:identity(),revision:0};
      dirty=true;
      status('Deleted from library. The open score is still available.');
      await library();
    },
    'tab-render':()=>{
      stop(position);
      engraved=!engraved;
      redraw();
      if(!engraved) surface.focus({preventScroll:true});
    },
    print:()=>{
      const previousRenderer=engraved;
      engraved=false;
      const view=field('view').value;
      field('view').value=['tab','combined'].includes(view)?view:'page';
      redraw();
      const settings=document.createElement('style');
      settings.textContent='@page { size: '+field('paper').value+'; margin: '+Number(field('margin').value)+'mm; }';
      document.head.append(settings);
      try { window.print(); } finally { settings.remove(); }
      field('view').value=view;
      engraved=previousRenderer;
      redraw();
    },
    stop:()=>stop(),
    play:async()=>{
      if(!engravingFailed) {
        if(engraving.playing) {engraving.pause();return;}
        const end=Number(field('seek').max);
        engraving.play({at:position>=end?0:position,volume:+field('master').value,
          countIn:field('countIn').checked,click:field('clickTrack').checked,
          loopBar:field('loop').checked?score.measures.indexOf(current()):-1});
        return;
      }
      if(audioStarting||transport.running) {stop(transport.position);return;}
      const timeline=compileScore(score);
      const loop=field('loop').checked;
      const index=score.measures.indexOf(current());
      const start=loop ? timeline.starts[index] : position>=timeline.length ? 0 : position;
      const end=loop ? timeline.ends[index] : timeline.length;
      const measure=score.measures[index];
      const countIn=field('countIn').checked ? {
        beats:measure.beats, interval:240/(measure.unit*(measure.tempo ?? score.bpm))
      } : null;
      transport.volume=+field('master').value;
      audioStarting=true;
      const request=++audioRequest;
      button('play').textContent='Cancel playback';
      try {
        await transport.play(timeline,start,end,loop,(at,running)=>playback(at,running,timeline),countIn,field('clickTrack').checked);
      } finally {
        if(request===audioRequest) {
          audioStarting=false;
          button('play').textContent=transport.running?'Pause':'Play';
        }
      }
    }
  };
  function applyLily() {
    try {
      if(!lilyDraft()) {
        if(lilyStale) loadLilySource();
        return true;
      }
      const source=lilyField.value;
      const next=parseLilyPond(source);
      const original=score.sourceExtensions?.original;
      if(score.sourceExtensions?.format==='lilypond'&&typeof original==='string') next.sourceExtensions.original=original;
      if(!change(()=>{
        score=next;
        partId=score.parts[0].id;
        selection={measure:score.measures[0].id};
        field('voice').value='1';
      },{fromLily:true})) return false;
      lilyBaseline=lilyField.value;
      lilyChanged=false;
      lilyStale=false;
      lilyStatus('LilyPond applied. The score is ready to play.');
      return true;
    } catch(error) {
      lilyEditor.open=true;
      lilyStatus(error.message);
      lilyField.focus();
      return false;
    }
  }
  lilyField.addEventListener('input',()=>{
    lilyChanged=lilyField.value!==lilyBaseline;
    lilyStatus(lilyDraft()?'Source draft. Apply it to update the score.':'Source matches the score.');
  },{signal:abort.signal});
  lilyEditor.addEventListener('toggle',()=>{
    if(lilyEditor.open&&lilyStale&&!lilyDraft()) {
      try {loadLilySource();} catch(error) {lilyStatus(error.message);}
    }
  },{signal:abort.signal});
  root.querySelector('.notation').addEventListener('click', async e=>{
    if(ignoreClick) return;
    const action=e.target.closest('[data-do]')?.dataset.do;
    if(action) {
      if (busy) return;
      try { await actions[action](); } catch(error) { if(!abort.signal.aborted) tellError(error); }
      return;
    }
    const tabCell=e.target.closest('[data-tab-string]');
    if(tabCell) {
      select(tabCell);
      activeString=Number(tabCell.dataset.tabString);
      selection.pitch=tabCell.dataset.head;
      field('tabFret').value=pitch()?.string===activeString ? pitch().fret : 0;
      refresh();
      tabWorkspace?.showTools();
      field('tabFret').focus({preventScroll:true});
      if(tabWorkspace) field('tabFret').select();
      return;
    }
    const target=e.target.closest('[data-event]');
    if(target) {
      const sameVoice=target.dataset.measure===selection.measure && target.dataset.part===partId && target.dataset.voice===field('voice').value;
      const anchor=e.shiftKey && sameVoice ? (selection.anchor ?? selection.event) : undefined;
      select(target);
      if(anchor && anchor!==selection.event) selection.anchor=anchor;
      selection.pitch=e.target.closest('[data-pitch]')?.dataset.pitch ?? target.dataset.head ?? selection.pitch;
      refresh();
      if(surface.contains(target) || target.namespaceURI==='http://www.w3.org/2000/svg') surface.focus({preventScroll:true});
      return;
    }
    const slot=e.target.closest('.score-slot');
    if(slot && !busy) {
      select(slot);
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(slot.ownerSVGElement.getScreenCTM().inverse());
      const base=clefs[clefAt(score,part(),current())].bottom;
      const note=pitchAt(Math.max(0,Math.min(69,base+Math.round((+slot.dataset.top+36-point.y)/4.5))));
      const order=(current().key ?? score.key)<0?'BEADGCF':'FCGDAEB';
      if(order.slice(0,Math.abs(current().key ?? score.key)).includes(note.step)) note.alter=Math.sign(current().key ?? score.key);
      add(note);
      surface.focus({preventScroll:true});
    }
  },{signal:abort.signal});
  for(const name of ['part','measure','voice']) field(name).onchange=()=>{
    partId=field('part').value;
    selection={measure:field('measure').value};
    refresh();
  };
  field('tabString').onchange=()=>{
    activeString=Number(field('tabString').value);
    const head=event()?.pitches.find(item=>item.string===activeString);
    if(head) field('tabFret').value=head.fret;
    redraw();
  };
  field('tabFret').onkeydown=e=>{
    if(e.altKey&&moveTabCursor(e.key)) {
      e.preventDefault();
      field('tabFret').select();
      return;
    }
    if(e.key==='Enter') {
      e.preventDefault();
      try { setTabFret(); } catch(error) {tellError(error);}
    }
  };
  field('guitarSound').onchange=()=>change(()=>{
    if(field('guitarSound').value) part().guitarSound=field('guitarSound').value;
    else delete part().guitarSound;
  });
  for(const name of [...Object.keys(guitarFlags),...noteChoices,'bend']) field('tech-'+name).onchange=()=>change(()=>{
    const head=pitch();
    if(!head?.string) return;
    const control=field('tech-'+name);
    if(!control.checkValidity()) throw new Error('Enter a bend from 0 to 6 semitones in half-semitone steps.');
    head.techniques={...head.techniques,[name]:control.type==='checkbox'?control.checked:name==='bend'?+control.value:control.value};
  });
  for(const name of eventChoices) field('tech-'+name).onchange=()=>change(()=>{
    if(event()) event().techniques={...event().techniques,[name]:field('tech-'+name).value};
  });
  field('tabPreset').onchange=()=>change(()=>{
    const preset=tuningPresets[field('tabPreset').value];
    if(!preset) return;
    retunePart(score,part(),preset.pitches,part().capo ?? 0,true);
    part().fretted=true;
    part().clef=field('tabPreset').value.startsWith('bass')?'bass':'treble8vb';
  });
  if(tabWorkspace) field('value').onchange=()=>tabWorkspace.rhythm(+field('value').value);
  for(const name of ['view','zoom','singlePart']) field(name).onchange=()=>{
    if(engraving?.playing||transport.running) stop(position);
    redraw();
  };
  field('master').oninput=()=>{transport.volume=+field('master').value;engraving?.volume(+field('master').value);};
  field('seek').oninput=()=>stop(+field('seek').value);
  field('title').onchange=()=>change(()=>{score.metadata.title=field('title').value.trim();});
  attachRepertoire(root,id=>{
    if(busy || !acceptReplacement()) return;
    const next=repertoireScore(id);
    field('singlePart').checked=false;
    showRecord({score:next,id:identity(),revision:0});
  },abort.signal);
  field('bpm').onchange=()=>change(()=>{score.bpm=+field('bpm').value;});
  field('key').onchange=()=>change(()=>{
    if(field('localKey').checked) current().key=+field('key').value;
    else score.key=+field('key').value;
  });
  field('localClef').onchange=()=>change(()=>{
    const measure=current();
    measure.clefs ??= {};
    if(field('localClef').value) measure.clefs[partId]=field('localClef').value;
    else delete measure.clefs[partId];
  });
  field('localKey').onchange=()=>change(()=>{
    if(field('localKey').checked) current().key=score.key;
    else delete current().key;
  });
  for(const name of ['rehearsal','barline','breakBefore']) field(name).onchange=()=>change(()=>{current()[name]=field(name).value;});
  for(const name of ['staffSpacing','margin','paper']) field(name).onchange=()=>change(()=>{
    score.layout ??= {};
    const control=field(name);
    score.layout[name]=control.type==='number'?Math.max(+control.min,Math.min(+control.max,+control.value)):control.value;
  });
  for(const name of ['group','effect']) field(name).onchange=()=>change(()=>{part()[name]=field(name).value;});
  field('groupGain').onchange=()=>change(()=>{
    score.mix ??= {groupGain:{}};
    score.mix.groupGain[part().group]=+field('groupGain').value;
  });
  for(const name of ['tuning','capo']) field(name).onchange=()=>change(()=>{
    retunePart(score,part(),field('tuning').value.trim().split(/[ ,]+/).map(Number),
      +field('capo').value,['tab','combined'].includes(field('view').value));
  });
  field('meter').onchange=()=>change(()=>{
    [current().beats,current().unit]=field('meter').value.split('/').map(Number);
  });
  field('tempoChange').onchange=()=>change(()=>{current().tempo=+field('tempoChange').value || null;});
  field('repeatStart').onchange=()=>change(()=>{current().repeatStart=field('repeatStart').checked;});
  field('ending').onchange=()=>change(()=>{current().ending=+field('ending').value || null;});
  field('repeatEnd').onchange=()=>change(()=>{current().repeatEnd=+field('repeatEnd').value || null;});
  field('pickup').onchange=()=>change(()=>{ current().pickup=+field('pickup').value ? duration(+field('pickup').value,current().unit) : null; });
  field('partName').onchange=()=>change(()=>{part().name=field('partName').value.trim() || 'Part';});
  for(const name of ['clef','gain','pan','transpose','mute','solo']) field(name).onchange=()=>change(()=>{
    const control=field(name);
    part()[name]=control.type==='checkbox'?control.checked:name==='clef'?control.value:+control.value;
  });
  field('file').onchange=async()=>{
    const file=field('file').files[0];
    if(!file) return;
    try {
      const loaded=await openScoreFile(file);
      if(abort.signal.aborted) return;
      if(replace(loaded)) {
        if(/\.ly$/i.test(file.name)&&loaded.sourceExtensions?.format==='lilypond') {
          lilyEditor.open=true;
          loadLilySource();
          field('exportFormat').value='lilypond';
          status('LilyPond score imported');
        }
        const warnings=loaded.sourceExtensions?.warnings;
        if(warnings?.length&&startInTab) {
          const details=document.createElement('details');
          const summary=document.createElement('summary');
          summary.textContent='Import notes';
          details.append(summary,document.createTextNode(warnings.join(' ')));
          root.querySelector('output').replaceChildren(details);
        } else if(warnings?.length) status(warnings.join(' '));
      }
    }
    catch(error) { if(!abort.signal.aborted) tellError(error); }
    field('file').value='';
  };
  let surfaceWidth=0;
  const observer=new ResizeObserver(()=>{
    const width=surface.clientWidth;
    if(width&&width!==surfaceWidth&&(tabWorkspace||field('view').value==='tab')) redraw();
    surfaceWidth=width;
  });
  observer.observe(surface);
  surface.onkeydown=e=>{
    const tabTarget=e.target.closest?.('.tab-position,.tab-event');
    if(tabTarget&&(e.key==='Enter'||e.key===' ')) {
      e.preventDefault();
      tabTarget.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      return;
    }
    if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&moveTabCursor(e.key)) {
      e.preventDefault();
      surface.focus({preventScroll:true});
      return;
    }
    if(e.metaKey || e.ctrlKey) {
      if(e.key.toLowerCase()==='c' && event()) { e.preventDefault(); actions['copy-event'](); }
      if(e.key.toLowerCase()==='x' && event()) {e.preventDefault();actions['cut-event']();}
      if(e.key.toLowerCase()==='v' && clipboard) { e.preventDefault(); actions['paste-event'](); }
      if(e.key.toLowerCase()==='z') { e.preventDefault(); e.shiftKey?actions.redo():actions.undo(); }
      return;
    }
    if(e.altKey || e.repeat) return;
    if(field('view').value!=='tab' && /^[a-g]$/i.test(e.key)) { e.preventDefault(); add({...readPitch(),step:e.key.toUpperCase()}); }
    if(e.key.toLowerCase()==='r') { e.preventDefault(); add(null); }
    if(e.key==='Backspace' || e.key==='Delete') { e.preventDefault(); actions.remove(); }
    if(e.key==='Escape') { selection={measure:current().id}; refresh(); }
  };
  const beforeUnload=e=>{ if(dirty||lilyDraft()) {e.preventDefault();e.returnValue='';} };
  window.addEventListener('beforeunload',beforeUnload,{signal:abort.signal});
  refresh();
  const openingProject=project.id;
  const pinned=savedTabExample();
  if(pinned) getScoreProject(pinned).then(record=>{
    if(record&&!abort.signal.aborted&&!dirty&&project.id===openingProject&&!engraving.playing) showRecord(record);
  }).catch(tellError);
  library().catch(error=>{ if(!abort.signal.aborted) tellError(error); });
  return ()=>{
    abort.abort();
    observer.disconnect();
    engraving?.destroy();
    transport.stop();
    clearTimeout(saveTimer);
    if(dirty && !busy) save(false).catch(() => {});
  };
}
