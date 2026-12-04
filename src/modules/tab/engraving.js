import {buildAlphaTabScore,originalGuitarPro} from '../../formats/guitar-pro.js';

function asset(file) {
  return new URL('vendor/alphatab/'+file,document.baseURI).href;
}

export function createEngraving(host,{select,fail,signal,onReady,onTime,onState,onBar}) {
  let api, pending, output, data, currentKey, request=0;
  const notation=document.createElement('div');
  notation.className='tab-engraving-sheet';
  host.append(notation);
  const report=error=>{if(!signal.aborted&&!host.hidden) fail(error);};

  async function show(score,{revision,view,partId,activeOnly,zoom}) {
    host.hidden=false;
    const count=++request;
    try {
      const sdk=await (pending??=import(/* @vite-ignore */ asset('alphaTab.min.mjs')));
      if(count!==request||signal.aborted||host.hidden) return;
      if(!api) {
        api=new sdk.AlphaTabApi(notation,{
          core:{fontDirectory:asset('font/'),useWorkers:false,enableLazyLoading:true,includeNoteBounds:true},
          display:{padding:[12,10,12,10],barsPerRow:-1},
          player:{playerMode:sdk.PlayerMode.EnabledSynthesizer,soundFont:asset('sonivox.sf2'),
            scrollElement:host,enableCursor:true,enablePlaybackRangeSelection:false,enableSeekToClick:true}
        });
        api.error.on(report);
        api.playerReady.on(()=>{if(!signal.aborted&&!host.hidden) onReady();});
        api.playerStateChanged.on(event=>{if(!signal.aborted&&!host.hidden) onState(event.state===1);});
        api.playerPositionChanged.on(event=>{
          if(!signal.aborted&&!host.hidden) onTime(event.currentTime/1000,event.endTime/1000);
        });
        api.activeBeatsChanged.on(event=>{
          if(!signal.aborted&&!host.hidden&&event.activeBeats.length) onBar(event.activeBeats[0].voice.bar.index);
        });
      }
      const key=[revision,view,partId,activeOnly,zoom].join(':');
      if(currentKey===key&&data===score) return;
      if(data!==score||currentKey?.split(':')[0]!==String(revision)) {
        const original=!score.sourceExtensions?.tabEngravingEdited&&originalGuitarPro(score);
        output=original?sdk.importer.ScoreLoader.loadScoreFromBytes(original.body):
          buildAlphaTabScore(score,sdk,api.settings);
      }
      const sourcePart=score.parts.find(part=>part.id===partId);
      let trackIndex=score.parts.filter(part=>!part.grandStaffOf).findIndex(part=>
        part.id===(sourcePart?.grandStaffOf??partId));
      if(trackIndex<0||trackIndex>=output.tracks.length) trackIndex=0;
      for(const track of output.tracks) for(const staff of track.staves) {
        staff.showStandardNotation=view!=='tab'||!staff.tuning.length;
        staff.showTablature=view!=='page'&&view!=='linear'&&staff.tuning.length>0;
      }
      api.settings.display.layoutMode=view==='linear'?sdk.LayoutMode.Horizontal:sdk.LayoutMode.Page;
      api.settings.display.scale=zoom*(host.clientWidth<=540?.84:.94);
      api.updateSettings();
      data=score;
      currentKey=key;
      api.renderScore(output,activeOnly?[trackIndex]:output.tracks.map((_,index)=>index));
    } catch(error) {report(error);}
  }

  notation.addEventListener('click',event=>{
    const box=notation.getBoundingClientRect();
    const beat=api?.boundsLookup?.getBeatAtPos(event.clientX-box.x,event.clientY-box.y);
    if(!beat||!data) return;
    const staff=beat.voice.bar.staff;
    const roots=data.parts.filter(part=>!part.grandStaffOf);
    const part=roots[staff.track.index];
    const selected=staff.index>0?data.parts.filter(candidate=>candidate.grandStaffOf===part?.id)[staff.index-1]:part;
    const at=data.measures[beat.voice.bar.index];
    if(!selected||!at) return;
    const voice=beat.voice.index+1;
    const entries=at.events.filter(entry=>entry.partId===selected.id&&entry.voice===voice);
    select({partId:selected.id,measureId:at.id,voice,entry:entries[beat.index]});
  },{signal});

  return {
    show,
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
