import {pitchName,PPQ} from './model.js';

export function bindRoll(root, options, signal) {
  const keyboard=root.querySelector('.midi-keys');
  const grid=root.querySelector('.midi-grid');
  const ruler=root.querySelector('.midi-ruler');
  const cursor=root.querySelector('.midi-cursor');
  const layer=root.querySelector('.midi-notes');
  let drag;
  const listen=(event,handler)=>root.addEventListener(event,handler,{signal});
  const rows=25, rowHeight=24;
  const position=(e,state)=>{
    const box=grid.getBoundingClientRect();
    return {tick:Math.max(0,Math.min(state.span-1,(e.clientX-box.left)/box.width*state.span)),
      pitch:Math.max(state.low,Math.min(state.low+rows-1,state.low+rows-1-Math.floor((e.clientY-box.top)/rowHeight)))};
  };
  const styleNote=(element,n,state)=>{
    element.style.left=100*(n.start-state.offset)/state.span+'%';
    element.style.width=100*n.length/state.span+'%';
    element.style.top=(state.low+rows-1-n.pitch)*rowHeight+'px';
  };
  listen('pointerdown',e=>{
    if(e.button!==0) return;
    const target=e.target.closest('[data-note]');
    if(!target) return;
    const n=options.state().clip?.notes.find(n=>n.id===target.dataset.note);
    if(!n) return;
    drag={target,n,startX:e.clientX,startY:e.clientY,mode:e.target.classList.contains('midi-edge')?'size':'move',copy:null};
    target.setPointerCapture(e.pointerId);
  });
  listen('pointermove',e=>{
    if(!drag || Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<4 && !drag.copy) return;
    const state=options.state();
    const delta=Math.round((e.clientX-drag.startX)/grid.getBoundingClientRect().width*state.span/state.step)*state.step;
    const copy={...drag.n};
    if(drag.mode==='size') copy.length=Math.max(1,Math.min(state.clip.length-copy.start,copy.length+delta));
    else {
      copy.start=Math.max(0,Math.min(state.clip.length-copy.length,copy.start+delta));
      copy.pitch=Math.max(0,Math.min(127,copy.pitch-Math.round((e.clientY-drag.startY)/rowHeight)));
    }
    drag.copy=copy;
    styleNote(drag.target,copy,state);
  });
  let suppressClick=false;
  listen('pointercancel',()=>{if(drag) styleNote(drag.target,drag.n,options.state());drag=null;});
  listen('pointerup',()=>{
    if(drag?.copy) {
      suppressClick=true;
      setTimeout(()=>{suppressClick=false;},0);
      options.change(drag.copy);
    }
    drag=null;
  });
  listen('click',e=>{
    if(suppressClick) return;
    const item=e.target.closest('[data-note]');
    if(item) {options.select(item.dataset.note,e.shiftKey||e.ctrlKey||e.metaKey);return;}
    const key=e.target.closest('[data-key]');
    if(key) {options.key(Number(key.dataset.key));return;}
    if(e.target===grid || e.target===layer) {
      const state=options.state();
      const {tick,pitch}=position(e,state);
      options.cell(pitch,state.offset+Math.floor(tick/state.step)*state.step);
    }
    const beat=e.target.closest('[data-tick]');
    if(beat) options.seek(Number(beat.dataset.tick));
  });
  const render=()=>{
    const state=options.state();
    const {low,span,step,clip,selected,offset}=state;
    root.style.setProperty('--roll-min',(54+Math.ceil(span/PPQ)*58)+'px');
    keyboard.innerHTML=Array.from({length:rows},(_,i)=>{
      const pitch=low+rows-1-i, name=pitchName(pitch);
      return '<button type="button" data-key="'+pitch+'" class="'+(name.includes('♯')?'black':'')+'" aria-label="Play '+name+'">'+name+'</button>';
    }).join('');
    ruler.innerHTML=Array.from({length:Math.ceil(span/PPQ)},(_,i)=>
      '<button type="button" data-tick="'+(offset+i*PPQ)+'" aria-label="Seek to clip beat '+(1+(offset+i*PPQ)/PPQ)+'">'+(1+(offset+i*PPQ)/PPQ)+'</button>').join('');
    ruler.style.gridTemplateColumns='repeat('+Math.ceil(span/PPQ)+',1fr)';
    grid.style.setProperty('--midi-step',100*(step===1?PPQ:step)/span+'%');
    grid.style.setProperty('--midi-beat',100*PPQ/span+'%');
    grid.style.setProperty('--midi-end',100*((clip?.length??0)-offset)/span+'%');
    layer.replaceChildren();
    for(const n of clip?.notes??[]) {
      if(n.pitch<low||n.pitch>=low+rows||n.start>=offset+span||n.start+n.length<=offset) continue;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.note=n.id;
      button.setAttribute('aria-label',pitchName(n.pitch)+' at tick '+n.start+', velocity '+n.velocity);
      button.setAttribute('aria-pressed',selected.has(n.id));
      button.style.setProperty('--note-velocity',n.velocity/127);
      styleNote(button,n,state);
      button.textContent=pitchName(n.pitch);
      const edge=document.createElement('span');
      edge.className='midi-edge';
      button.append(edge);
      layer.append(button);
    }
    renderCursor();
  };
  function renderCursor(){
    const state=options.state();
    const tick=state.cursor-(state.clip?.start??0)-state.offset;
    cursor.hidden=tick<0||tick>=state.span;
    cursor.style.left=100*tick/state.span+'%';
  }
  return {render,renderCursor};
}
