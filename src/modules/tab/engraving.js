import {buildAlphaTabScore,originalGuitarPro} from '../../formats/guitar-pro.js';

function asset(file) {
  return new URL('vendor/alphatab/'+file,document.baseURI).href;
}

export function createEngraving(host,{select,fail,signal}) {
  let api, pending, output, data, currentKey, measure=-1, follow=false, request=0;
  const page=document.createElement('div');
  const cursor=document.createElement('div');
  page.className='tab-engraving-sheet';
  cursor.className='tab-engraving-cursor';
  cursor.hidden=true;
  page.append(cursor);
  host.append(page);
  const notation=document.createElement('div');
  page.prepend(notation);
  const report=error=>{if(!signal.aborted&&!host.hidden) fail(error);};

  function paint() {
    const bounds=api?.boundsLookup?.findMasterBarByIndex(measure)?.lineAlignedBounds;
    cursor.hidden=host.hidden||!bounds;
    if(cursor.hidden) return;
    Object.assign(cursor.style,{left:bounds.x+'px',top:bounds.y+'px',height:bounds.h+'px'});
    if(follow&&(bounds.y<host.scrollTop||bounds.y+bounds.h>host.scrollTop+host.clientHeight)) {
      host.scrollTop=Math.max(0,bounds.y-24);
    }
  }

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
          player:{enablePlayer:false}
        });
        api.error.on(report);
        api.postRenderFinished.on(paint);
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
    hide() {host.hidden=true;request++;},
    mark(index,scroll=false) {
      if(measure===index&&follow===scroll) return;
      measure=index;
      follow=scroll;
      paint();
    },
    destroy() {request++;api?.destroy();}
  };
}
