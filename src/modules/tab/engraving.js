import {scoreImage} from '../notation/score-image.js';
import {waveHeader} from '../../core/wave.js';
import {buildAlphaTabScore,originalGuitarPro} from '../../formats/guitar-pro.js';

function asset(file) {
  return new URL('vendor/alphatab/'+file,document.baseURI).href;
}

export function createEngraving(host,{select,fail,signal,onReady,onTime,onState,onBar,onBeats}) {
  let api, pending, output, data, currentKey, request=0;
  const notation=document.createElement('div');
  notation.className='tab-engraving-sheet';
  host.append(notation);
  const report=error=>{if(!signal.aborted&&!host.hidden) fail(error);};

  async function show(score,{revision,view,partId,activeOnly,zoom,background=false}) {
    host.hidden=false;
    host.classList.toggle('synth-background',background);
    host.inert=background;
    const count=++request;
    try {
      const sdk=await (pending??=import(/* @vite-ignore */ asset('alphaTab.min.mjs')));
      if(count!==request||signal.aborted||host.hidden) return;
      if(!api) {
        api=new sdk.AlphaTabApi(notation,{
          core:{fontDirectory:asset('font/'),useWorkers:false,enableLazyLoading:score.measures.length>32,includeNoteBounds:true},
          display:{padding:[12,10,12,10],barsPerRow:-1},
          player:{playerMode:sdk.PlayerMode.EnabledSynthesizer,soundFont:asset('sonivox.sf2'),
            scrollElement:host,enableCursor:true,enablePlaybackRangeSelection:false,enableSeekToClick:true}
        });
        api.error.on(report);
        api.playerReady.on(()=>{
          if(signal.aborted||host.hidden)return;
          for(const t of api.score?.tracks??[]) {
            api.changeTrackMute([t],Boolean(t.playbackInfo.isMute));api.changeTrackSolo([t],Boolean(t.playbackInfo.isSolo));
          }
          onReady();
        });
        api.playerStateChanged.on(event=>{if(!signal.aborted&&!host.hidden) onState(event.state===1);});
        api.playerPositionChanged.on(event=>{
          if(!signal.aborted&&!host.hidden) onTime(event.currentTime/1000,event.endTime/1000);
        });
        api.activeBeatsChanged.on(event=>{
          if(signal.aborted||host.hidden||!event.activeBeats.length) return;
          onBar(event.activeBeats[0].voice.bar.index);
          if(host.inert) onBeats(event.activeBeats.map(b=>selectionForBeat(b)?.entry?.id).filter(Boolean));
        });
      }
      const key=[revision,view,partId,activeOnly,zoom].join(':');
      if(currentKey===key&&data===score) return;
      if(data!==score||currentKey?.split(':')[0]!==String(revision)) {
        const original=!score.sourceExtensions?.tabEngravingEdited&&originalGuitarPro(score);
        output=original?sdk.importer.ScoreLoader.loadScoreFromBytes(original.body):
          buildAlphaTabScore(score,sdk,api.settings);
        if(original) for(const edit of score.sourceExtensions.fretOverrides??[]) {
          const [t,s,m,v,b]=edit.path;
          const beat=output.tracks[t]?.staves[s]?.bars[m]?.voices[v]?.beats[b];
          const note=beat?.notes.find(n=>n.string===edit.string);
          if(!note||!Number.isInteger(edit.fret)||edit.fret<0||edit.fret>24) {
            output=buildAlphaTabScore(score,sdk,api.settings);break;
          }
          note.fret=edit.fret;
        }
      }
      const sourcePart=score.parts.find(part=>part.id===partId);
      let trackIndex=score.parts.filter(part=>!part.grandStaffOf).findIndex(part=>
        part.id===(sourcePart?.grandStaffOf??partId));
      if(trackIndex<0||trackIndex>=output.tracks.length) trackIndex=0;
      for(const track of output.tracks) for(const staff of track.staves) {
        staff.showStandardNotation=view!=='tab'||!staff.tuning.length;
        staff.showTablature=view!=='page'&&view!=='linear'&&staff.tuning.length>0;
      }
      api.settings.core.enableLazyLoading=score.measures.length>32;
      api.settings.display.layoutMode=view==='linear'?sdk.LayoutMode.Horizontal:sdk.LayoutMode.Page;
      api.settings.display.scale=zoom*(host.clientWidth<=540?.84:.94);
      api.updateSettings();
      data=score;
      currentKey=key;
      api.renderScore(output,activeOnly?[trackIndex]:output.tracks.map((_,index)=>index));
    } catch(error) {report(error);}
  }

  function selectionForBeat(beat) {
    if(!beat||!data) return;
    const staff=beat.voice.bar.staff;
    const roots=data.parts.filter(part=>!part.grandStaffOf);
    const part=roots[staff.track.index];
    const selected=staff.index>0?data.parts.filter(candidate=>candidate.grandStaffOf===part?.id)[staff.index-1]:part;
    const at=data.measures[beat.voice.bar.index];
    if(!selected||!at) return;
    const voice=beat.voice.index+1;
    const entries=at.events.filter(entry=>entry.partId===selected.id&&entry.voice===voice);
    const index=beat.voice.beats.filter(b=>!b.isEmpty&&!(b.isFullBarRest&&!b.notes.length)).indexOf(beat);
    return {partId:selected.id,measureId:at.id,voice,entry:entries[index]};
  }

  notation.addEventListener('click',event=>{
    const box=notation.getBoundingClientRect();
    const selection=selectionForBeat(api?.boundsLookup?.getBeatAtPos(event.clientX-box.x,event.clientY-box.y));
    if(selection) select(selection);
  },{signal});

  return {
    show,
    sourceBeat(entry,part,barIndex,entryIndex) {
      if(entry.sourceBeat) return entry.sourceBeat;
      if(!data||data.sourceExtensions?.warnings?.some(w=>w.includes('Overfull'))) return;
      const roots=data.parts.filter(p=>!p.grandStaffOf),t=roots.findIndex(p=>p.id===(part.grandStaffOf??part.id));
      const s=part.grandStaffOf?1:0,v=entry.voice-1;
      const beat=output?.tracks[t]?.staves[s]?.bars[barIndex]?.voices[v]?.beats.filter(b=>!b.isEmpty&&!(b.isFullBarRest&&!b.notes.length))[entryIndex];
      if(beat&&beat.notes.length===entry.pitches.length&&entry.pitches.every(head=>beat.notes.some(n=>n.string===part.tuning.length-head.string+1&&n.fret===head.fret)))
        return [t,s,barIndex,v,beat.index];
    },
    async image(format) {
      if(!api?.score) throw new Error('Wait for the score to load.');
      return scoreImage(await pending,api,format);
    },
    async wave(volume) {
      if(!api?.isReadyForPlayback) throw new Error('Wait for the score instruments to load.');
      const exporter=await api.exportAudio({sampleRate:44100,useSyncPoints:true,masterVolume:volume,
        metronomeVolume:0,trackVolume:new Map(api.score.tracks.map(t=>[t.index,t.playbackInfo.isMute||(api.score.tracks.some(s=>s.playbackInfo.isSolo)&&!t.playbackInfo.isSolo)?0:1])),trackTranspositionPitches:new Map()});
      const chunks=[];
      let length=0;
      try {
        while(!signal.aborted) {
          const chunk=await exporter.render(2000);
          if(!chunk) break;
          const pcm=new Int16Array(chunk.samples.length);
          for(let i=0;i<pcm.length;i++) pcm[i]=Math.round(Math.min(1,Math.max(-1,chunk.samples[i]))*32767);
          length+=pcm.byteLength;
          if(length>320*1024*1024) throw new Error('The score exceeds the available WAV export length.');
          chunks.push(pcm);
        }
        signal.throwIfAborted();
        return new Blob([waveHeader(2,44100,length),...chunks],{type:'audio/wav'});
      } finally {exporter.destroy();}
    },
    get ready() {return Boolean(api?.isReadyForPlayback);},
    get playing() {return !host.hidden&&api?.playerState===1;},
    play({at,volume,countIn,click,loopBar}) {
      if(!api?.isReadyForPlayback) return false;
      api.masterVolume=volume;
      api.countInVolume=countIn ? 0.7 : 0;
      api.metronomeVolume=click ? 0.6 : 0;
      const bar=output.masterBars[loopBar];
      const startTick=bar?api.tickCache.getMasterBarStart(bar):0;
      api.playbackRange=bar?{startTick,endTick:startTick+bar.calculateDuration()-1}:null;
      api.isLooping=Boolean(bar);
      if(bar) api.tickPosition=startTick;
      else api.timePosition=at*1000;
      return api.play();
    },
    stop(at) {
      if(api?.isReadyForPlayback) {
        api.pause();
        api.playbackRange=null;
        api.timePosition=at*1000;
      }
    },
    pause() {api?.pause();},
    volume(value) {if(api?.player) api.masterVolume=value;},
    hide() {host.hidden=true;request++;},
    destroy() {request++;api?.destroy();}
  };
}
