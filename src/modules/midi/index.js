import {attachLyrics} from './lyrics.js';
import {sinian,sinianProject} from './sinian.js';
import {repertoire} from '../../music/repertoire/library.js';
import {attachRepertoire} from '../../components/repertoire.js';
import {repertoireProject} from './repertoire.js';
import {loadInstruments,instrumentVoice} from './instruments.js';
import {effects} from './effects.js';
import {encodeWave} from '../../core/wave.js';
import {audioSession} from './audio-regions.js';
import {drawArrangement} from './arrangement.js';
import {unlock} from '../../core/audio.js';
import {Transport} from '../notation/playback.js';
import {listProjects,saveProject} from '../notation/storage.js';
import {PPQ,MAX_TICK,uid,project,studioDemo,track,clip,note,validate,clock,ticksLength,transform,spreadChord,stackChord,pitchName} from './model.js';
import {readSequence,writeSequence} from '../../formats/midi-sequence.js';
import {compileSequence,midiBytes,MIDITransport} from './playback.js';
import {bindRoll} from './roll.js';
import {markup} from './view.js';

const clamp=(value,minimum,maximum)=>Math.max(minimum,Math.min(maximum,value));
const beatsToTicks=beat=>Math.round((beat-1)*PPQ);
const formatBeat=tick=>String(Math.round((tick/PPQ+1)*1000)/1000);

export function mount(root) {
  root.innerHTML=markup;
  const studio=root.querySelector('.midi-studio');
  const abort=new AbortController();
  const {signal}=abort;
  const listen=(element,event,handler)=>element.addEventListener(event,handler,{signal});
  const field=name=>studio.querySelector('[name="'+name+'"]');
  const value=name=>field(name).value;
  const number=name=>{
    const input=field(name);
    const parsed=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:Number(input.defaultValue || input.min);
    return clamp(input.step==='1'?Math.round(parsed):parsed,Number(input.min),Number(input.max));
  };
  const button=name=>studio.querySelector('[data-act="'+name+'"]');
  const display=(name,text)=>{studio.querySelector('[data-value="'+name+'"]').textContent=text;};
  const list=name=>studio.querySelector('[data-list="'+name+'"]');
  const status=text=>{studio.querySelector('.midi-status').textContent=text;};
  const synth=new Transport(), hardware=new MIDITransport();
  const audio=audioSession();
  let regionID, capture, pendingMic=false, playRequest=0;
  const region=()=>song.audioRegions?.find(r=>r.id===regionID);
  let transport=synth;
  let song=studioDemo(), saved=null, records=[], dirty=false, saving=false;
  let partID=song.tracks[0].id, clipID=song.tracks[0].clips[0].id;
  let cursor=0, offset=0, followPlay=false, clipboard=[];
  let access, input, output, recordMode, time, starting=false;
  const video=studio.querySelector('.studio-video');
  let videoURL;
  const held=new Map(), keys=new Set(), auditions=new Set();
  let undo=[], redo=[], selected=new Set();
  const part=()=>song.tracks.find(p=>p.id===partID)??song.tracks[0];
  const item=()=>part().clips.find(c=>c.id===clipID)??part().clips[0];
  const step=()=>Number(value('snap'));
  const span=()=>Number(value('beats'))*PPQ;
  const snapshot=()=>({song:structuredClone(song),partID,clipID});
  const remember=()=>{
    if(followPlay&&recordMode!=='live') stop(cursor);
    undo.push(snapshot());
    if(undo.length>60) undo.shift();
    redo=[];
    dirty=true;
  };

  for(const low of [0,12,24,36,48,60,72,84,96,103]) {
    field('low').add(new Option(pitchName(low)+'–'+pitchName(low+24),low,low===48,low===48));
  }
  const grid=bindRoll(studio.querySelector('.midi-roll'),{
    state:()=>({clip:item(),low:Number(value('low')),span:span(),step:step(),selected,cursor,offset}),
    change:n=>{
      if(recordMode==='live') return draw();
      remember();
      Object.assign(item().notes.find(previous=>previous.id===n.id),n);
      selected=new Set([n.id]);
      draw();
    },
    select:(id,multiple)=>{
      if(value('tool')==='erase') {if(recordMode!=='live') {selected=new Set([id]); actions.delete();}return;}
      if(!multiple) selected=new Set([id]);
      else if(!selected.delete(id)) selected.add(id);
      draw();
      [...studio.querySelectorAll('[data-note]')].find(node=>node.dataset.note===id)?.focus({preventScroll:true});
    },
    cell:(pitch,tick)=>{
      if(value('tool')==='draw') addNote(pitch,tick,step()===1?120:step(),number('velocity'));
      else if(value('tool')==='select') {selected.clear();draw();}
    },
    seek:tick=>seek((item()?.start??0)+tick),
    key:pitch=>{
      const key='screen:'+pitch;
      playKey(pitch,90,key);
      const press=held.get(key);
      if(press) setTimeout(()=>{
        if(held.get(key)!==press||signal.aborted) return;
        finishNote(key,recordTick());
        draw();
      },180);
    }
  },signal);

  function buildItems(container, entries) {
    container.replaceChildren(...entries.map(([name,id,active,kind])=>{
      const element=document.createElement('button');
      element.type='button';
      element.dataset[kind]=id;
      element.setAttribute('aria-pressed',active);
      element.textContent=name;
      return element;
    }));
  }

  function position() {
    updateLyrics();
    const meter=song.meters.findLast(event=>event.tick<=cursor)??song.meters[0];
    let bars=0;
    for(let i=1;i<song.meters.length&&song.meters[i].tick<=cursor;i++){
      const previous=song.meters[i-1];
      bars+=Math.ceil((song.meters[i].tick-previous.tick)/(previous.beats*PPQ*4/previous.unit));
    }
    const beat=(cursor-meter.tick)/(PPQ*4/meter.unit);
    const tempo=song.tempos.findLast(event=>event.tick<=cursor)??song.tempos[0];
    display('position',(bars+1+Math.floor(beat/meter.beats))+' · '+(1+Math.floor(beat%meter.beats)));
    display('timing',(6e7/tempo.microseconds).toFixed(1).replace(/\.0$/,'')+' BPM · '+meter.beats+'/'+meter.unit);
    if(videoURL&&video.readyState>=1) {
      const at=clock(song.tempos).secondsAt(cursor)+Number(value('videoOffset'));
      const target=Math.max(0,Math.min(video.duration,at));
      if(Math.abs(video.currentTime-target)>(followPlay?.15:.02)) video.currentTime=target;
      if(followPlay&&at>=0&&at<video.duration&&video.paused) video.play().catch(()=>{});
      else if(!followPlay||at<0||at>=video.duration) video.pause();
    }
    grid.renderCursor();
    const scrub=studio.querySelector('.studio-timeline input');
    if(scrub) scrub.value=cursor;
    studio.querySelector('.studio-timeline').style.setProperty('--playhead',100*Math.min(1,cursor/Math.max(PPQ*8,ticksLength(song)))+'%');
  }

  function draw() {
    const p=part(), c=item();
    field('title').value=song.title;
    field('trackName').value=p.name;
    field('channel').value=p.channel+1;
    field('program').value=p.program+1;
    field('instrument').value=p.channel===9?'kit':p.program;
    field('pan').value=Math.round(p.pan*100);
    field('gain').value=Math.round(p.gain*100);
    field('mute').checked=p.mute;
    field('solo').checked=p.solo;
    for(const name of ['clipName','clipStart','clipLength']) field(name).disabled=!c;
    field('clipName').value=c?.name??'';
    field('clipStart').value=c?formatBeat(c.start):'';
    field('clipLength').value=c?c.length/PPQ:'';
    buildItems(list('tracks'),song.tracks.map(t=>[t.name+(t.mute?' (muted)':t.solo?' (solo)':''),t.id,t.id===p.id,'track']));
    buildItems(list('clips'),p.clips.map(t=>[t.name+' · beat '+formatBeat(t.start),t.id,t.id===c?.id,'clip']));
    const maps=[...song.tempos.map(e=>[formatBeat(e.tick)+' · '+Math.round(6e7/e.microseconds)+' BPM',e.tick,false,'tempos']),
      ...song.meters.map(e=>[formatBeat(e.tick)+' · '+e.beats+'/'+e.unit,e.tick,false,'meters'])];
    buildItems(list('map'),maps);
    for(const event of list('map').children) event.title='Seek to this change';
    display('clip',c?c.name+' · beats '+formatBeat(offset)+'–'+formatBeat(offset+span()):'Add a clip to begin');
    const n=c?.notes.find(n=>selected.has(n.id));
    if(n) for(const name of ['pitch','start','length','velocity']) field(name).value=n[name];
    for(const name of ['removeClip','duplicateClip','insert','all','record']) button(name).disabled=!c;
    for(const name of ['delete','copy','effect']) button(name).disabled=!selected.size;
    button('update').disabled=selected.size!==1;
    button('paste').disabled=!c||!clipboard.length;
    button('removeTrack').disabled=song.tracks.length===1;
    button('track').disabled=song.tracks.length>=128;
    button('undo').disabled=!undo.length;
    button('redo').disabled=!redo.length;
    const automation=field('automation'), active=automation.value;
    const sorted=p.controls.map((event,index)=>({event,index})).sort((a,b)=>a.event.tick-b.event.tick);
    automation.replaceChildren(new Option('Choose an event',''));
    for(const {event,index} of sorted) {
      const name=event.type==='controller'?'CC '+event.controllerType+' = '+event.value:
        event.type==='programChange'?'Program '+(event.programNumber+1):'Pitch bend '+event.value;
      automation.add(new Option(formatBeat(event.tick)+' · '+name,index));
    }
    if(p.controls[Number(active)]) automation.value=active;
    const cues=studio.querySelector('.studio-cues');
    const sections=song.tracks.flatMap(track=>track.clips.filter(c=>c.section===true));
    cues.replaceChildren();
    for(const section of sections.sort((a,b)=>a.start-b.start)) {
      const jump=document.createElement('button');
      jump.type='button';
      jump.textContent=section.name;
      jump.title='Jump to beat '+formatBeat(section.start);
      jump.onclick=()=>{
        if(recordMode || capture || pendingMic) return;
        field('loop').checked=false;
        seek(section.start);
      };
      cues.append(jump);
    }
    drawArrangement(studio.querySelector('.studio-timeline'),song,regionID??clipID,(track,entry)=>{
      if(recordMode||capture) return;
      if(track) {regionID=null;partID=track.id;chooseClip(entry);}
      else {regionID=entry.id;seek(entry.start);draw();}
    },seek,(entry,tick)=>{
      if(capture||recordMode) return;
      remember();entry.start=clamp(Math.round(tick/step())*step(),0,MAX_TICK-(entry.length??1));draw();
    });
    const r=region();
    studio.querySelector('.studio-audio-edit').hidden=!r;
    if(r) {
      for(const [name,v] of Object.entries({audioName:r.name,audioStart:formatBeat(r.start),trimIn:r.trimIn,trimOut:r.trimOut,
        audioGain:Math.round(r.gain*100),audioPan:Math.round(r.pan*100),fadeIn:r.fadeIn,fadeOut:r.fadeOut})) field(name).value=v;
      const chain=field('effectIndex'),selectedIndex=chain.selectedIndex;
      chain.replaceChildren(...(r.effects??[]).map((key,i)=>new Option((i+1)+' · '+effects[key],i)));
      chain.selectedIndex=Math.max(0,Math.min(selectedIndex,chain.options.length-1));
      field('audioMute').checked=r.mute;field('audioSolo').checked=r.solo;
    }
    grid.render();
    position();
  }

  function chooseClip(c) {
    clipID=c?.id;
    selected.clear();
    offset=0;
    if(c) {
      const first=c.notes.reduce((best,n)=>!best||n.start<best.start?n:best,null);
      if(first) {
        const low=clamp(Math.floor((first.pitch-6)/12)*12,0,103);
        field('low').value=low===103?103:Math.min(96,low);
        offset=Math.floor(first.start/span())*span();
      }
    }
    draw();
  }

  function addNote(pitch,start,length,velocity) {
    const c=item();
    if(!c||recordMode==='live'||start<0||start>=c.length) {
      status('Choose a position inside the active clip.');
      return;
    }
    remember();
    const n=note(pitch,start,Math.min(length,c.length-start),velocity);
    c.notes.push(n);
    selected=new Set([n.id]);
    draw();
  }

  async function audition(pitch,velocity=90) {
    try {
      const context=await unlock();
      if(signal.aborted) return;
      const bank=await loadInstruments();if(signal.aborted)return;
      const p=part(),now=context.currentTime;
      for(const source of instrumentVoice(context,bank,{midi:pitch,velocity,gain:p.gain*velocity/127,pan:p.pan,
        program:p.program,drum:p.channel===9?pitch:undefined},context.destination,now,now+.3)) {
        auditions.add(source);source.addEventListener('ended',()=>auditions.delete(source),{once:true});
      }
    } catch(error) {status(error.message);}
  }

  function recordTick() {
    return Math.round(time.tickAt(transport.position));
  }

  function finishNote(key,end) {
    const recording=held.get(key);
    if(!recording) return;
    held.delete(key);
    const {start,pitch,velocity,c}=recording;
    if(start<0||start>=c.length) return;
    const length=Math.max(1,end-c.start-start);
    c.notes.push(note(pitch,start,Math.min(length,c.length-start),velocity));
  }

  function endRecord(at=cursor) {
    if(recordMode==='live') for(const key of held.keys()) finishNote(key,at);
    if(!recordMode) return;
    recordMode=null;
    button('record').setAttribute('aria-pressed','false');
    button('record').textContent='● Record';
    draw();
  }

  function stop(at=cursor) {
    playRequest++;
    followPlay=false;
    starting=false;
    endRecord(recordMode==='live'&&transport.running?recordTick():cursor);
    transport.stop();
    cursor=at;
    button('play').textContent='▶ Play';
    position();
  }

  function seek(tick) {
    stop(clamp(Math.round(tick),0,MAX_TICK-1));
    field('mapBeat').value=formatBeat(cursor);
  }

  async function play(from,recording=false) {
    if(starting) return;
    const loop=field('loop').checked&&!recording;
    const first=loop?beatsToTicks(number('loopStart')):from;
    const end=loop?beatsToTicks(number('loopEnd')):recording?Math.max(from+1,item().start+item().length):ticksLength(song);
    if(end<=first) {status('Choose an end beat after the start.');endRecord();return;}
    if(value('output')&&!output) {status('The MIDI output is disconnected.');endRecord();return;}
    time=clock(song.tempos);
    if(loop&&time.secondsAt(end)-time.secondsAt(first)<.025) {status('Choose a loop of at least 25 milliseconds.');return;}
    cursor=first;
    const request=++playRequest;
    starting=true;
    followPlay=true;
    button('play').textContent='❚❚ Pause';
    try {
      const timeline=compileSequence(song,first,end,Boolean(output));
      if(song.audioRegions?.length) {
        timeline.audio=await audio.events(await unlock(),song);
        if(request!==playRequest||signal.aborted) return;
        if(output&&timeline.audio.length) throw new Error('Choose Built-in instrument to mix audio and instrument tracks together.');
      }
      transport=output?hardware:synth;
      const update=(seconds,running,error)=>{
        if(!followPlay) return;
        cursor=Math.round(time.tickAt(seconds));
        position();
        if(!running) stop(cursor);
        if(error) status(error.message);
      };
      const args=[timeline,time.secondsAt(first),time.secondsAt(end),loop,update];
      if(output) hardware.play(...args,output);
      else await synth.play(...args);
    } catch(error) {
      stop(cursor);
      status(error.message);
    } finally {
      starting=false;
    }
  }

  function playKey(pitch,velocity=90,key='keyboard:'+pitch) {
    void audition(pitch,velocity);
    if(recordMode==='step') {
      const c=item();
      const start=Math.max(0,cursor-c.start);
      const length=step()===1?120:step();
      addNote(pitch,start,length,velocity);
      cursor=Math.min(c.start+c.length,c.start+start+length);
      position();
    } else if(recordMode==='live'&&transport.running) {
      const c=item(), tick=recordTick();
      if(held.has(key)) finishNote(key,tick);
      const relative=tick-c.start;
      const start=field('quantizeRecord').checked?Math.round(relative/step())*step():relative;
      held.set(key,{start:Math.max(0,start),pitch,velocity,c});
    }
  }

  function receive(event) {
    const message=midiBytes(event.data);
    if(!message||message.channel!==part().channel) return;
    const key='midi:'+message.channel+':'+message.pitch;
    if(message.type==='on') playKey(message.pitch,message.velocity,key);
    else if(message.type==='off'&&recordMode==='live') {
      finishNote(key,recordTick());
      draw();
    } else if(recordMode==='live'&&transport.running) {
      const {channel,...data}=message;
      part().controls.push({...data,tick:clamp(recordTick(),0,MAX_TICK-1)});
    }
  }

  function choosePorts() {
    const nextInput=access?.inputs.get(value('input'));
    const nextOutput=access?.outputs.get(value('output'));
    if(input&&input!==nextInput) {
      input.onmidimessage=null;
      input.close?.().catch(()=>{});
    }
    if(output&&output!==nextOutput) output.close?.().catch(()=>{});
    input=nextInput;
    output=nextOutput;
    if(input?.state==='connected') input.onmidimessage=receive;
    else input=null;
    if(output?.state!=='connected') output=null;
  }

  function refreshPorts() {
    if(!access) return;
    for(const [name,ports,label] of [['input',access.inputs,'Computer and on-screen keys'],['output',access.outputs,'Built-in instrument']]) {
      const previous=value(name);
      field(name).replaceChildren(new Option(label,''));
      for(const port of ports.values()) if(port.state==='connected') {
        field(name).add(new Option(port.name||port.id,port.id));
      }
      if([...field(name).options].some(option=>option.value===previous)) field(name).value=previous;
      else if(previous) {stop(cursor);status('A MIDI device disconnected.');}
    }
    choosePorts();
    display('device','MIDI connected. Input follows the selected track’s MIDI channel.');
  }

  async function library() {
    records=await listProjects('motifetti-midi');
    if(signal.aborted) return;
    field('library').replaceChildren(new Option('Choose a project',''));
    for(const record of records) field('library').add(new Option(record.score.title,record.id));
    if(saved) field('library').value=saved.id;
  }

  function replace(next,record=null) {
    validate(next);
    stop(0);
    actions.removeVideo();
    song=next;regionID=null;audio.prune(song.audioRegions??[]);
    saved=record;
    dirty=false;
    undo=[];
    redo=[];
    partID=song.tracks[0].id;
    field('loopEnd').value=formatBeat(ticksLength(song));
    chooseClip(song.tracks[0].clips[0]);
  }

  function allowReplace() {
    return !capture&&!pendingMic&&!saving&&(!dirty||window.confirm('Open another sequence and discard unsaved edits?'));
  }

  function download(contents,type,extension) {
    const url=URL.createObjectURL(new Blob([contents],{type}));
    const link=document.createElement('a');
    link.href=url;
    link.download=(song.title.replace(/[^\p{L}\p{N}_ -]/gu,'').trim()||'sequence')+extension;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function changeHistory(back) {
    const source=back?undo:redo, destination=back?redo:undo;
    if(!source.length) return;
    stop(cursor);
    destination.push(snapshot());
    ({song,partID,clipID}=source.pop());
    dirty=true;
    chooseClip(item());
  }

  const setMap=(name,data)=>{
    remember();
    const tick=clamp(beatsToTicks(number('mapBeat')),0,MAX_TICK-1), change={tick,...data};
    song[name]=song[name].filter(event=>event.tick!==tick);
    song[name].push(change);
    song[name].sort((a,b)=>a.tick-b.tick);
    draw();
    status('Change set at beat '+formatBeat(tick)+'.');
  };

  function removeMap(name) {
    const tick=beatsToTicks(number('mapBeat'));
    if(tick<=0||!song[name].some(event=>event.tick===tick)) {
      status('Select a change after the first beat.');
      return;
    }
    remember();
    song[name]=song[name].filter(event=>event.tick!==tick);
    draw();
  }

  function automationFields() {
    const type=value('controlType'), control=field('controlValue');
    field('controller').disabled=type!=='controller';
    control.min=type==='pitchBend'?-8192:type==='programChange'?1:0;
    control.max=type==='pitchBend'?8191:type==='programChange'?128:127;
    control.value=number('controlValue');
  }

  async function addAudio(blob,name,start,original=song,lead=0) {
    const r=await audio.add(await unlock(),blob,name,start);
    if(signal.aborted||original!==song) return;
    r.trimIn=Math.min(lead,Math.max(0,r.duration-.001));
    remember();(song.audioRegions??=[]).push(r);regionID=r.id;draw();
    status(name+' added to the arrangement.');
  }

  async function recordAudio() {
    if(capture) {if(capture.state==='recording') capture.stop();stop(cursor);return;}
    if(pendingMic) return;
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder) throw new Error('Microphone recording is unavailable in this browser.');
    pendingMic=true;
    const original=song;
    let stream;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(signal.aborted||song!==original) {stream.getTracks().forEach(track=>track.stop());return;}
      const ctx=await unlock();
      if(signal.aborted) {stream.getTracks().forEach(t=>t.stop());return;}
      const recorder=new MediaRecorder(stream);
      let lead=0;
      const chunks=[],start=cursor;
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      recorder.onstop=async()=>{
        stream.getTracks().forEach(track=>track.stop());capture=null;
        if(signal.aborted) return;
        button('mic').textContent='Record audio';
        try {await addAudio(new Blob(chunks,{type:recorder.mimeType}),'Take '+((song.audioRegions?.length??0)+1),start,original,lead);}
        catch(error) {status(error.message);}
      };
      if(followPlay) stop(cursor);
      const began=ctx.currentTime;
      recorder.start();capture=recorder;button('mic').textContent='Finish take';
      if(!output&&start<ticksLength(song)&&!field('loop').checked) {
        await play(start);
        if(synth.running) lead=Math.max(0,synth.scheduledStart-began);
      }
      status('Recording from the microphone. Choose Finish take to add the recording.');
    } catch(error) {stream?.getTracks().forEach(t=>t.stop());throw error;}
    finally {pendingMic=false;}
  }
  function moveFX(delta) {
    const r=region(),index=field('effectIndex').selectedIndex;
    if(index<0||!r?.effects||index+delta<0||index+delta>=r.effects.length) return;
    remember();
    const [key]=r.effects.splice(index,1);
    if(delta) r.effects.splice(index+delta,0,key);
    draw();field('effectIndex').selectedIndex=Math.min(index+delta,r.effects.length-1);
  }
  async function analyzeRegion(transcribe) {
    const original=song,r=region();
    if(!r) return;
    status('Analyzing the selected region…');
    const result=await audio.analyze(await unlock(),r,signal);
    if(signal.aborted||song!==original||!song.audioRegions?.includes(r)) return;
    if(transcribe) {
      if(!result.segments.length) throw new Error('No stable melody was detected. Try an isolated voice or instrument.');
      if(song.tracks.length>=128) throw new Error('This project already has 128 instrument tracks.');
      const map=clock(song.tempos),offset=map.secondsAt(r.start),p=track(r.name+' · Melody',song.tracks.length%16);
      const c=clip('Transcription',r.start,Math.max(1,Math.ceil(map.tickAt(offset+r.trimOut-r.trimIn))-r.start));
      for(const seg of result.segments) {
        const start=Math.round(map.tickAt(offset+seg.at))-r.start,end=Math.round(map.tickAt(offset+seg.end))-r.start;
        if(end>start&&start<c.length)c.notes.push(note(seg.pitch,start,Math.min(c.length,end)-start));
      }
      remember();p.clips.push(c);song.tracks.push(p);regionID=null;partID=p.id;chooseClip(c);
      status(c.notes.length+' estimated notes added to an editable melody track.');
    } else {
      const key=result.key?pitchName(60+result.key.root).replace(/\d+$/,'')+' '+result.key.mode:'uncertain';
      status('Estimated tempo '+(result.bpm?result.bpm+' BPM':'uncertain')+' · melody-based key '+key+'.');
    }
  }
  const actions={
    analyze:()=>analyzeRegion(false),transcribe:()=>analyzeRegion(true),
    removeVideo:()=>{video.pause();video.removeAttribute('src');video.load();if(videoURL) URL.revokeObjectURL(videoURL);videoURL=null;video.hidden=true;},
    generate:()=>{const panel=studio.querySelector('.studio-generator');panel.hidden=!panel.hidden;},
    insertPhrase:()=>{
      if(song.tracks.length>=128) throw new Error('This project already has 128 instrument tracks.');
      const kind=value('pattern'),key=Number(value('patternKey')),drums=kind==='Drum pattern';
      const meter=song.meters.findLast(m=>m.tick<=cursor),beat=PPQ*4/meter.unit;
      const bar=Math.round(beat*meter.beats),p=track(kind,drums?9:[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15][song.tracks.length%15]);
      if(cursor+bar*4>MAX_TICK) throw new Error('The phrase would exceed the end of the timeline.');
      const c=clip(kind,cursor,bar*4);
      p.program=kind==='Bass line'?33:kind==='Melody'?73:0;
      for(let m=0;m<4;m++){
        const base=key+[0,5,9,7][m];
        for(let b=0;b<meter.beats;b++){
          const t=m*bar+Math.round(b*beat);
          if(drums) {
            c.notes.push(note(42,t,Math.min(60,bar*4-t),64),note(b%2?38:36,t,Math.min(120,bar*4-t),92));
          } else if(kind==='Chord progression') {
            if(!b) for(const n of [0,m===2?3:4,7]) c.notes.push(note(48+base+n,t,bar-1,82));
          } else {
            const n=kind==='Bass line'?36+base+(b%2?7:0):60+base+[0,m===2?3:4,7,12][Math.floor(Math.random()*4)];
            c.notes.push(note(n,t,Math.max(1,Math.floor(beat*.8)),b?76:90));
          }
        }
      }
      remember();p.clips.push(c);song.tracks.push(p);partID=p.id;regionID=null;chooseClip(c);
    },
    audioImport:()=>field('audioFile').click(),
    mic:recordAudio,
    mixdown:async()=>{
      const end=ticksLength(song),time=clock(song.tempos),timeline=compileSequence(song,0,end,false);
      timeline.audio=await audio.events(await unlock(),song);
      const buffer=await new Transport().render(timeline,time.secondsAt(end));
      if(!signal.aborted) download(encodeWave(buffer),'audio/wav','.wav');
    },
    appendFX:()=>{const r=region();if(r&&(r.effects?.length??0)<16){remember();(r.effects??=[]).push(value('effectKind'));draw();}},
    deleteFX:()=>moveFX(0),raiseFX:()=>moveFX(-1),lowerFX:()=>moveFX(1),
    removeAudio:()=>{if(region()){remember();song.audioRegions=song.audioRegions.filter(r=>r.id!==regionID);regionID=null;draw();}},
    normalize:async()=>{
      const r=region();if(!r) return;
      const [event]=await audio.events(await unlock(),{...song,tracks:[],audioRegions:[{...r,mute:false,solo:false}]});
      if(signal.aborted||region()!==r) return;
      let peak=0;
      for(let i=0;i<event.buffer.numberOfChannels;i++) {
        const data=event.buffer.getChannelData(i);
        for(let j=Math.floor(r.trimIn*event.buffer.sampleRate);j<Math.min(data.length,Math.ceil(r.trimOut*event.buffer.sampleRate));j++) peak=Math.max(peak,Math.abs(data[j]));
      }
      if(peak){remember();r.gain=Math.min(2,.98/peak);draw();}
    },
    splitAudio:()=>{
      const r=region();if(!r) return;
      const time=clock(song.tempos),point=r.trimIn+time.secondsAt(cursor)-time.secondsAt(r.start);
      if(point<=r.trimIn||point>=r.trimOut) throw new Error('Place the playhead inside the audio region.');
      remember();song.audioRegions.push({...r,id:uid(),start:cursor,trimIn:point,fadeIn:0});r.trimOut=point;r.fadeOut=0;draw();
    },
    play:()=>followPlay?stop(cursor):play(cursor>=ticksLength(song)?0:cursor),
    stop:()=>seek(0),
    record:()=>{
      if(recordMode) {stop(cursor);return;}
      const c=item();
      if(!c) return;
      stop(clamp(cursor,c.start,c.start+c.length-1));
      recordMode=value('recordMode');
      button('record').setAttribute('aria-pressed','true');
      button('record').textContent='■ End recording';
      if(recordMode==='live') {remember();return play(cursor,true);}
      status('Choose notes with the piano keys, computer keyboard, or connected MIDI input.');
    },
    demo:()=>{if(allowReplace()) replace(studioDemo());},
    new:()=>{if(allowReplace()) replace(project());},
    track:()=>{
      if(song.tracks.length>=128) return;
      remember();
      const used=new Set(song.tracks.map(t=>t.channel));
      const channel=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!used.has(i))??0;
      const p=track('Track '+(song.tracks.length+1),channel);
      p.clips.push(clip());
      song.tracks.push(p);
      partID=p.id;
      chooseClip(p.clips[0]);
    },
    clip:()=>{
      const start=part().clips.reduce((end,c)=>Math.max(end,c.start+c.length),0);
      if(start>=MAX_TICK) return;
      remember();
      const c=clip('Clip '+(part().clips.length+1),start,Math.min(PPQ*4,MAX_TICK-start));
      part().clips.push(c);
      chooseClip(c);
    },
    duplicateClip:()=>{
      const source=item(), start=source.start+source.length;
      if(start+source.length>MAX_TICK) {status('There is not enough room to duplicate this clip.');return;}
      remember();
      const c={...source,id:uid(),start,name:source.name+' copy',notes:source.notes.map(n=>({...n,id:uid()}))};
      part().clips.push(c);
      chooseClip(c);
    },
    removeTrack:()=>{
      if(song.tracks.length<=1||!window.confirm('Remove this track and its clips?')) return;
      remember();
      song.tracks=song.tracks.filter(t=>t!==part());
      partID=song.tracks[0].id;
      chooseClip(part().clips[0]);
    },
    removeClip:()=>{
      if(item().notes.length&&!window.confirm('Remove this clip and all its notes?')) return;
      remember();
      part().clips=part().clips.filter(c=>c!==item());
      chooseClip(part().clips[0]);
    },
    prev:()=>{offset=Math.max(0,offset-span());draw();},
    next:()=>{if(item()&&offset+span()<item().length) offset+=span();draw();},
    all:()=>{selected=new Set(item()?.notes.map(n=>n.id));draw();},
    insert:()=>addNote(number('pitch'),number('start'),number('length'),number('velocity')),
    update:()=>{
      const n=item().notes.find(n=>selected.has(n.id)), start=number('start');
      if(!n||start>=item().length) {status('Choose a position inside the active clip.');return;}
      remember();
      Object.assign(n,{pitch:number('pitch'),start,length:Math.min(item().length-start,number('length')),velocity:number('velocity')});
      draw();
    },
    delete:()=>{
      if(!selected.size) return;
      remember();
      item().notes=item().notes.filter(n=>!selected.has(n.id));
      selected.clear();
      draw();
    },
    copy:()=>{
      clipboard=item().notes.filter(n=>selected.has(n.id)).map(n=>({...n}));
      status(clipboard.length+' notes copied.');
      button('paste').disabled=false;
    },
    paste:()=>{
      if(!item()||!clipboard.length) return;
      const start=Math.max(0,cursor-item().start);
      const first=clipboard.reduce((at,n)=>Math.min(at,n.start),Infinity);
      const notes=clipboard.map(n=>({...n,id:uid(),start:start+n.start-first})).filter(n=>n.start<item().length);
      if(!notes.length) {status('Move the playhead inside the active clip.');return;}
      remember();
      for(const n of notes) n.length=Math.min(n.length,item().length-n.start);
      item().notes.push(...notes);
      selected=new Set(notes.map(n=>n.id));
      draw();
    },
    undo:()=>changeHistory(true),
    redo:()=>changeHistory(false),
    tempo:()=>setMap('tempos',{microseconds:Math.round(6e7/number('bpm'))}),
    meter:()=>setMap('meters',{beats:number('numerator'),unit:Number(value('denominator'))}),
    removeTempo:()=>removeMap('tempos'),
    removeMeter:()=>removeMap('meters'),
    control:()=>{
      const type=value('controlType'), tick=beatsToTicks(number('controlBeat'));
      const amount=number('controlValue'), controllerType=number('controller');
      const event=type==='controller'?{type,tick,controllerType,value:amount}:
        type==='pitchBend'?{type,tick,value:amount}:{type,tick,programNumber:amount-1};
      remember();
      part().controls=part().controls.filter(e=>e.tick!==tick||e.type!==type||
        (type==='controller'&&e.controllerType!==controllerType));
      part().controls.push(event);
      draw();
      field('automation').value=part().controls.length-1;
    },
    removeControl:()=>{
      if(value('automation')==='') return;
      remember();
      part().controls.splice(Number(value('automation')),1);
      field('automation').value='';
      draw();
    },
    effect:()=>{
      const c=item(), notes=c.notes.filter(n=>selected.has(n.id)), effect=value('effect');
      remember();
      if(effect==='major'||effect==='minor') {
        const added=notes.flatMap(n=>stackChord(n,[effect==='major'?4:3,7]));
        c.notes.push(...added);
        for(const n of added) selected.add(n.id);
      } else {
        if(effect==='arp') spreadChord(notes,step());
        else transform(notes,effect,number('amount'),step());
        for(const n of notes) n.start=Math.min(n.start,c.length-n.length);
      }
      draw();
    },
    connect:async()=>{
      if(!navigator.requestMIDIAccess) {display('device','Web MIDI is unavailable here. Use the piano keys, computer keyboard, or MIDI file import.');return;}
      try {
        access=await navigator.requestMIDIAccess({sysex:false});
        if(signal.aborted) return;
        access.onstatechange=refreshPorts;
        refreshPorts();
      } catch {display('device','MIDI access was denied or is unavailable. Use the piano keys or computer keyboard.');}
    },
    save:async(copy=false)=>{
      if(saving) return;
      saving=true;
      const sequence=structuredClone(song);
      const revision=undo.at(-1);
      try {
        saved=await saveProject(copy?uid():saved?.id??uid(),copy?0:saved?.revision??0,validate(sequence));
        if(revision===undo.at(-1)) dirty=false;
        await library();
        status('Project saved on this device.');
      } finally {saving=false;}
    },
    saveCopy:()=>actions.save(true),
    open:()=>{
      const record=records.find(entry=>entry.id===value('library'));
      if(record&&allowReplace()) replace(structuredClone(record.score),record);
    },
    native:()=>download(JSON.stringify(validate(song),null,2),'application/json','.motifetti-midi.json'),
    smf0:()=>download(writeSequence(song,0),'audio/midi','.mid'),
    smf1:()=>download(writeSequence(song,1),'audio/midi','.mid')
  };

  const preferenceNames=new Set(['snap','low','beats','tool','recordMode','quantizeRecord']);
  const liveAllowed=new Set(['record','stop','play','prev','next']);
  const run=async name=>{
    if(recordMode==='live'&&!liveAllowed.has(name)) {status('End the recording before editing the sequence.');return;}
    try {await actions[name]();} catch(error) {status(error.message);}
  };
  listen(studio,'click',event=>{
    const action=event.target.closest('[data-act]')?.dataset.act;
    if(action) {void run(action);return;}
    const {track,clip,tempos,meters}=event.target.dataset;
    if(tempos!==undefined||meters!==undefined) {
      if(recordMode) return;
      const tick=Number(tempos??meters);
      seek(tick);
      if(tempos!==undefined) field('bpm').value=6e7/song.tempos.find(e=>e.tick===tick).microseconds;
      else {
        const meter=song.meters.find(e=>e.tick===tick);
        field('numerator').value=meter.beats;
        field('denominator').value=meter.unit;
      }
      return;
    }
    if(recordMode) return;
    if(track) {partID=track;chooseClip(part().clips[0]);}
    else if(clip) chooseClip(part().clips.find(c=>c.id===clip));
  });

  listen(studio,'change',async event=>{
    const name=event.target.name;
    if(name==='instrument') {
      if(recordMode||!field(name).selectedOptions.length) return;
      remember();
      if(value(name)==='kit') part().channel=9;
      else {part().program=Number(value(name));if(part().channel===9) part().channel=0;}
      draw();return;
    }
    if(name==='videoFile') {
      actions.removeVideo();const file=event.target.files[0];event.target.value='';
      if(file){videoURL=URL.createObjectURL(file);video.src=videoURL;video.hidden=false;video.onloadedmetadata=position;}
      return;
    }
    if(name==='videoOffset'){position();return;}
    if(name==='audioFile') {
      const file=event.target.files[0];event.target.value='';
      if(file) try {await addAudio(file,file.name,cursor);} catch(error){status(error.message);}
      return;
    }
    if(name==='effectKind'||name==='effectIndex') return;
    if(event.target.closest('.studio-audio-edit')&&region()) {
      const r=region(),patch={...r};
      const mapping={audioName:'name',audioStart:'start',audioGain:'gain',audioPan:'pan',audioMute:'mute',audioSolo:'solo'};
      patch[mapping[name]??name]=name==='audioName'?value(name):name==='audioStart'?beatsToTicks(number(name)):
        ['audioGain','audioPan'].includes(name)?number(name)/100:['audioMute','audioSolo'].includes(name)?field(name).checked:number(name);
      if(patch.trimIn>=patch.trimOut||patch.trimOut>r.duration) status('Set the trim bounds within the source duration.');
      else {remember();Object.assign(r,patch);}
      draw();return;
    }
    if(name==='controlType') {automationFields();return;}
    if(name==='automation') {
      if(value(name)==='') return;
      const event=part().controls[Number(value(name))];
      field('controlBeat').value=event.tick/PPQ+1;
      field('controlType').value=event.type;
      field('controller').value=event.controllerType??1;
      field('controlValue').value=event.type==='programChange'?event.programNumber+1:event.value;
      automationFields();
      return;
    }
    if(name==='output'||name==='input') {stop(cursor);choosePorts();return;}
    if(name==='import') {
      const file=event.target.files[0];
      event.target.value='';
      if(!file || recordMode==='live' || !allowReplace()) return;
      try {
        const imported=/\.json$/i.test(file.name)?JSON.parse(await file.text()):readSequence(new Uint8Array(await file.arrayBuffer()));
        if(!signal.aborted) {
          replace(imported);
          status(/\.json$/i.test(file.name)?'Project imported.':
            imported.sourceEvents?.length?'MIDI imported. Extra events are preserved in project files, with editing and MIDI export limited to supported events.':
              'MIDI imported. Review the project before exporting it again.');
        }
      } catch(error) {status(error.message);}
      return;
    }
    if(preferenceNames.has(name)) {
      if(name==='beats') offset=Math.floor(offset/span())*span();
      if(name==='recordMode'&&recordMode) stop(cursor);
      draw();
      return;
    }
    const c=item(), p=part();
    const fields={
      title:[song,'title',()=>value(name).trim()||'Untitled sequence'],
      trackName:[p,'name',()=>value(name).trim()||'Track'],
      channel:[p,'channel',()=>number(name)-1],
      program:[p,'program',()=>number(name)-1],
      gain:[p,'gain',()=>number(name)/100],
      pan:[p,'pan',()=>number(name)/100],
      mute:[p,'mute',()=>field(name).checked],
      solo:[p,'solo',()=>field(name).checked],
      clipName:[c,'name',()=>value(name).trim()||'Clip'],
      clipStart:[c,'start',()=>clamp(beatsToTicks(number(name)),0,MAX_TICK-c.length)],
      clipLength:[c,'length',()=>clamp(Math.round(number(name)*PPQ),c.notes.reduce((end,n)=>Math.max(end,n.start+n.length),1),MAX_TICK-c.start)]
    };
    const edit=fields[name];
    if(!edit?.[0]) return;
    if(recordMode==='live') {draw();status('End the recording before editing the sequence.');return;}
    const [target,key,getValue]=edit;
    const next=getValue();
    if(target[key]!==next) {remember();target[key]=next;}
    draw();
  });

  listen(window,'keydown',event=>{
    if(document.querySelector('.sing-dialog[open],.music-library[open]')||event.repeat||event.altKey||event.target.closest?.('input,textarea,select,[contenteditable]')) return;
    const key=event.key.toLowerCase();
    const shortcut=event.metaKey||event.ctrlKey;
    const action=shortcut?({a:'all',c:'copy',v:'paste',z:event.shiftKey?'redo':'undo',y:'redo'})[key]:
      key==='delete'||key==='backspace'?'delete':key===' '&&event.target.tagName!=='BUTTON'?'play':null;
    if(action&&!button(action).disabled) {event.preventDefault();void run(action);return;}
    const index='awsedftgyhuj'.indexOf(key);
    if(!shortcut&&index>=0&&key.length===1) {
      event.preventDefault();
      keys.add(key);
      playKey(Number(value('low'))+12+index,90,'keyboard:'+key);
    }
  });
  listen(window,'keyup',event=>{
    const key=event.key.toLowerCase();
    if(keys.delete(key)&&recordMode==='live') {finishNote('keyboard:'+key,recordTick());draw();}
  });
  listen(window,'blur',()=>{
    if(recordMode==='live') for(const key of keys) finishNote('keyboard:'+key,recordTick());
    keys.clear();
  });
  listen(window,'beforeunload',event=>{
    if(dirty) {event.preventDefault();event.returnValue='';}
  });

  const updateLyrics=attachLyrics(root,{
    signal,getSong:()=>song,getTick:()=>cursor,playing:()=>followPlay,
    toggle:()=>actions.play(),seek:tick=>{field('loop').checked=false;seek(tick);},
    persist:async()=>{
      if(saving||recordMode||capture)throw Error('请先结束录音或等待保存完成。');
      await actions.save();
    },
    save:lines=>{
      if(recordMode||capture||saving) throw Error('请先结束录音或等待保存完成。');
      undo.push(snapshot());
      if(undo.length>60)undo.shift();
      redo=[];
      dirty=true;
      song.lyrics=lines;
      button('undo').disabled=false;
      button('redo').disabled=true;
    }
  });
  const studioPieces=[sinian,...repertoire];
  function openArrangement(id) {
    if(recordMode || capture || pendingMic || saving) {
      status('Finish recording or saving before opening an arrangement.');
      return;
    }
    if(!allowReplace()) return;
    field('loop').checked=false;
    field('loopStart').value=1;
    if(id===sinian.id) {
      replace(sinianProject());
      status('《思念》· F 大调 · 第 5 小节开唱。长笛副旋律可单独静音。');
      return;
    }
    replace(repertoireProject(id));
    status(id==='mountains'?'Four beats of guitar intro. Sing on bars 2, 10 and 18.':'Sing after two bars. Mute Melody guide for backing only.');
  }
  attachRepertoire(root,openArrangement,signal,studioPieces);
  field('loopEnd').value=formatBeat(ticksLength(song));
  automationFields();
  loadInstruments().then(bank=>{
    if(signal.aborted) return;
    field('instrument').replaceChildren(...bank.presets.map(p=>new Option(p.name,p.program)),new Option('Drum kit','kit'));
    field('instrument').value=part().channel===9?'kit':part().program;
  }).catch(e=>{if(!signal.aborted)status(e.message);});
  draw();
  const routeParams=new URLSearchParams(location.hash.split('?')[1]);
  const pieceID=routeParams.get('piece');
  if(studioPieces.some(piece=>piece.id===pieceID)) openArrangement(pieceID);
  const projectID=routeParams.get('project');
  library().then(()=>{
    const requested=records.find(record=>record.id===projectID);
    if(requested&&!signal.aborted&&!dirty) replace(requested.score,requested);
  }).catch(error=>status(error.message));
  return ()=>{
    stop(cursor);
    actions.removeVideo();
    abort.abort();
    if(capture?.state==='recording') capture.stop();
    if(access) access.onstatechange=null;
    if(input) {
      input.onmidimessage=null;
      input.close?.().catch(()=>{});
    }
    output?.close?.().catch(()=>{});
    for(const wave of auditions) wave.stop();
  };
}
