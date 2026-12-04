import {drawTabMeasure,tabLineGap} from '../tab/render.js';
import {stringsOf} from '../../music/model/fretted.js';
import {clefs} from '../../music/model/clefs.js';
import {addTime, duration, eventDuration, measureSpan, timeNumber, staffPitch, voiceEvents, pitchLabel} from '../../music/model/score.js';

const ns = 'http://www.w3.org/2000/svg';
const ink = '#33233a';

function node(parent, tag, attributes, text) {
  const element = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text != null) element.textContent = text;
  parent.append(element);
  return element;
}
const line = (parent, x1, y1, x2, y2, width = 1) => node(parent, 'line', {x1,y1,x2,y2,stroke:'currentColor','stroke-width':width});
const text = (parent, x, y, size, value, attrs = {}) => node(parent, 'text', {x,y,'font-size':size,fill:'currentColor',...attrs},value);

function beamGroups(measure, part, pitchY, middleY, timing) {
  const byEvent = new Map();
  const groups = [];
  const beat = measure.unit === 8 && measure.beats > 3 && measure.beats % 3 === 0 ? 3 / 8 : 1 / measure.unit;
  for(let voice=1;voice<=8;voice++) {
    const runs = [];
    let run = [], previousBeat = -1;
    for (const event of voiceEvents(measure,part.id,voice)) {
      const offset = timing.get(event.id);
      const groupBeat = Math.floor((offset + 1e-9) / beat);
      if (groupBeat !== previousBeat || !event.pitches.length || event.value < 8) {
        if(run.length >= 2) runs.push(run);
        run = [];
      }
      if(event.pitches.length && event.value >= 8) run.push(event);
      previousBeat = groupBeat;
    }
    if(run.length >= 2) runs.push(run);
    for(const events of runs) {
      const heights = events.flatMap(event=>event.pitches.map(pitchY));
      const up = voice===1 && (voiceEvents(measure,part.id,2).length>0 ||
        heights.reduce((sum,height)=>sum+height,0)/heights.length >= middleY);
      const group = {up,y:up?Math.min(...heights)-28:Math.max(...heights)+28,stems:[]};
      groups.push(group);
      for(const event of events) byEvent.set(event.id,group);
    }
  }
  return {byEvent,groups};
}

function drawBeams(svg, groups) {
  for(const {stems,up,y} of groups) {
    line(svg,stems[0].x,y,stems.at(-1).x,y,4);
    for(let level=2;level<=4;level++) {
      const axis = y+(up?1:-1)*(level-1)*5.5;
      for (const [i,stem] of stems.entries()) {
        if(stem.count<level) continue;
        const next=stems[i+1], previous=stems[i-1];
        if(next?.count>=level) line(svg,stem.x,axis,next.x,axis,3.5);
        else if(!(previous?.count>=level)) line(svg,stem.x,axis,stem.x+(next?8:-8),axis,3.5);
      }
    }
  }
}

export function drawScore(surface, score, selected, partId, voice, linear, layout={}) {
  const {mode,available=760,activeString}=layout;
  const compact=Boolean(mode), tabOnly=mode==='tab';
  const hasTab=part=>tabOnly||mode==='combined'&&(part.fretted||part.id===partId);
  const positions = new Map(), eventPositions = new Map(), ties = [], slurs = [];
  surface.replaceChildren();
  const systems=[];
  const rowHeights=score.parts.map(part=>{
    const tabHeight=hasTab(part)?(stringsOf(part).length-1)*tabLineGap:0;
    if(tabOnly) return 68+tabHeight;
    return (compact?116:score.layout?.staffSpacing??142)+(hasTab(part)?30+tabHeight:0);
  });
  let height=0;
  const rows=rowHeights.map(size=>{
    const y=height;
    height+=size;
    return y;
  });
  const renderedParts=new Set(score.parts.map(part=>part.id));
  const spacing=new Map();
  function slots(measure) {
    if(spacing.has(measure.id)) return spacing.get(measure.id);
    const padding=new Map(), timing=new Map(), offsetsByVoice=new Map();
    for(const event of measure.events) {
      if(compact&&!renderedParts.has(event.partId)) continue;
      const voiceKey=event.partId+':'+event.voice;
      const onset=offsetsByVoice.get(voiceKey) ?? duration(0,1);
      offsetsByVoice.set(voiceKey,addTime(onset,eventDuration(event)));
      const offset=timeNumber(onset);
      timing.set(event.id,offset);
      const space=tabOnly?20:Math.max(compact?23:34, (event.lyric?.length ?? 0)*6.5, (event.chordSymbol?.length ?? 0)*7, compact?Math.min(31,event.pitches.length*8):event.pitches.length*11);
      padding.set(offset,Math.max(padding.get(offset) ?? 0,space));
    }
    const offsets=[...padding.keys()].sort((a,b)=>a-b);
    const positions=new Map();
    let width=0;
    for(const offset of offsets) {
      positions.set(offset,width);
      width+=padding.get(offset);
    }
    const result={positions,width,timing};
    spacing.set(measure.id,result);
    return result;
  }
  const keys=[];
  let activeKey=score.key;
  for(const measure of score.measures) {
    activeKey=measure.key ?? activeKey;
    keys.push(activeKey);
  }
  const keysByMeasure=new Map(score.measures.map((measure,index)=>[
    measure.id,Math.max(Math.abs(keys[index]),keys[index]===0?Math.abs(keys[index-1]??0):0)
  ]));
  const minimum=(measure,column)=>{
    if(!compact) return Math.max(315,175+slots(measure).width);
    const base=tabOnly?(column?66:76):(column&&!Object.keys(measure.clefs??{}).length?61:101);
    return Math.max(column?93:117,base+(tabOnly?0:keysByMeasure.get(measure.id)*9)+slots(measure).width);
  };
  let active=[], used=0;
  for(const [index,measure] of score.measures.entries()) {
    const extent=minimum(measure,active.length);
    const wraps=compact?active.length>=4||used+extent>available:active.length>=2;
    if(active.length&&!linear&&(wraps||measure.breakBefore)) {
      systems.push(active);
      active=[];
      used=0;
    }
    used+=minimum(measure,active.length);
    active.push({measure,index});
  }
  if(active.length) systems.push(active);
  const activeClefs=new Map(score.parts.map(part=>[part.id,part.clef]));
  for (const system of systems) {
    const first=system[0].index;
    const measures=system.map(item=>item.measure);
    const sizes = measures.map(minimum);
    if (!compact&&!linear&&sizes.length===1) sizes[0]=Math.max(630,sizes[0]);
    const minimumWidth=sizes.reduce((total,size)=>total+size,0);
    const fill=compact?Math.max(0,Math.min(available,minimumWidth+60*sizes.length)-minimumWidth)/sizes.length:0;
    for(let i=0;i<sizes.length;i++) sizes[i]+=fill;
    const width=minimumWidth+fill*sizes.length;
    const svg = node(surface, 'svg', {viewBox:`0 0 ${width} ${height + (compact?4:14)}`,
      width, class:'score-system'+(compact?' compact-system view-'+mode:'') + (first && measures[0].breakBefore==='page'?' page-break':''), role:'group', 'aria-label':`Measures ${first + 1} through ${first + measures.length}`});
    svg.style.setProperty('--natural-width', width + 'px');
    let left = 0;
    for (const [column, measure] of measures.entries()) {
      for (const [row, part] of score.parts.entries()) {
        const top = rows[row] + (compact?36:51);
        const previous=activeClefs.get(part.id);
        const activeClef=measure.clefs?.[part.id] ?? previous;
        activeClefs.set(part.id,activeClef);
        const {glyph,bottom,line:clefLine}=clefs[activeClef];
        const clefChange=activeClef!==previous;
        if (!compact&&column === 0 && score.parts[row+1]?.grandStaffOf === part.id) {
          node(svg,'path',{d:`M 9 ${top} Q -1 ${top+16} 5 ${top+65} Q 7 ${top+82} 0 ${top+89} Q 7 ${top+96} 5 ${top+113} Q -1 ${top+160} 9 ${top+178}`,stroke:'currentColor','stroke-width':2,fill:'none'});
        }
        const hasSignature = column === 0 || measure.beats !== measures[column-1].beats || measure.unit !== measures[column-1].unit;
        const key=keys[first+column];
        const hasKey=column===0 || key!==keys[first+column-1];
        const keyOffset=column===0||clefChange?48:21;
        const signatureWidth = hasKey ? Math.abs(key || (column?keys[first+column-1]:0))*9 : 0;
        const spacing=slots(measure);
        const span=timeNumber(measureSpan(measure));
        const entrance=tabOnly?(column===0?46:36):(compact?
          (column===0||clefChange?78:hasSignature?38:21)+signatureWidth:
          (column===0||clefChange?98:hasSignature?54:24)+signatureWidth);
        const stretch=Math.max(0,sizes[column]-entrance-spacing.width-(compact?21:30));
        const xFor=event=>{
          const offset=spacing.timing.get(event.id);
          return left+entrance+spacing.positions.get(offset)+stretch*offset/span-(event.grace?(compact?12:17):0);
        };
        if(tabOnly) {
          drawTabMeasure(svg,{measure,number:first+column+1,part,voice,selection:{...selected,partId},
            activeString,left,width:sizes[column],top:top+5,xFor,entrance,tabOnly,first:column===0});
          continue;
        }
        const isActive = selected.measure === measure.id && part.id === partId;
        node(svg, 'rect', {x:left+1,y:top-34,width:sizes[column]-2,height:112,rx:7,
          class:isActive ? 'score-slot selected' : 'score-slot', 'data-measure':measure.id, 'data-part':part.id, 'data-top':top});
        if (column === 0) text(svg,left+12,top-13,10,part.name.slice(0,17));
        if (column === 0 || clefChange) {
          text(svg,left+14,top+(5-clefLine)*9,36,glyph,{class:'score-glyph','data-clef':activeClef});
        }
        if (row === 0) text(svg, left+8, top-22, 10, String(first + column + 1));
        if (hasKey && (key || column>0)) {
          const cancel=key===0;
          const signature=cancel?keys[first+column-1]:key;
          const sharp = signature > 0;
          const treble = sharp ? [38,35,39,36,33,37,34] : [34,37,33,36,32,35,31];
          const offset = bottom-30;
          for (const [i,pitch] of treble.slice(0,Math.abs(signature)).entries()) {
            text(svg,left+keyOffset+9*i,top+41-(pitch+offset-bottom)*4.5,16,cancel?'♮':sharp?'♯':'♭');
          }
        }
        const signatureX = left + (column === 0 || clefChange ? 58 : 12) + signatureWidth;
        if (hasSignature) {
          text(svg, signatureX, top+18, 16, measure.beats);
          text(svg, signatureX, top+36, 16, measure.unit);
        }
        for (let i = 0; i < 5; i++) line(svg,left,top+9*i,left+sizes[column],top+9*i);
        const edge=left+sizes[column]-1;
        line(svg,edge,top,edge,top+36,measure.barline==='final'?3:1);
        if(['double','final'].includes(measure.barline)) line(svg,edge-6,top,edge-6,top+36);
        if(row===0 && measure.rehearsal) text(svg,left+100,top-23,14,measure.rehearsal,{'font-weight':700});
        if (row===0 && measure.ending) {
          line(svg,left+12,top-35,left+sizes[column]-7,top-35);
          line(svg,left+12,top-35,left+12,top-25);
          text(svg,left+17,top-24,10,measure.ending+'.');
        }
        if(row===0 && measure.tempo) text(svg,left+65,top-23,12,'♩ = '+measure.tempo);
        for (const x of [measure.repeatStart ? left+3 : null, measure.repeatEnd ? left+sizes[column]-4 : null]) {
          if (x === null) continue;
          line(svg,x,top,x,top+36,2);
          const dotX=x+(x===left+3?5:-5);
          for(const y of [top+13,top+23]) node(svg,'circle',{cx:dotX,cy:y,r:1.6,fill:'currentColor','pointer-events':'none'});
        }
        const pitchY = pitch => top + 36 - (staffPitch(pitch)-bottom)*4.5;
        const timing=spacing.timing;
        const beams = beamGroups(measure, part, pitchY, top+18,timing);
        const accidentalHistory = new Map();
        for (const event of measure.events.filter(event => event.partId === part.id)
          .sort((a,b)=>timing.get(a.id)-timing.get(b.id))) {
          if(event.spacer) continue;
          const x=xFor(event);
          const selectedEvent = isActive && (selected.event === event.id || selected.range?.has(event.id));
          const group = node(svg,'g',{'data-note-x':x,class:'score-event' + (selectedEvent?' selected':''), 'data-event':event.id,
            'data-measure':measure.id,'data-part':part.id,'data-voice':event.voice,
            'aria-label':event.pitches.length ? event.pitches.map(pitchLabel).join(', ') : 'Rest'});
          if (!event.pitches.length) {
            const rests = {1:'\uE4E3',2:'\uE4E4',4:'\uE4E5',8:'\uE4E6',16:'\uE4E7',32:'\uE4E8',64:'\uE4E9'};
            text(group,x-7,top+(event.value===1?9:18),36,rests[event.value],{class:'score-glyph'});
            for(let dot = 0; dot < event.dots; dot++) node(group,'circle',{cx:x+12+dot*5,cy:top+17,r:1.8,fill:'currentColor'});
            continue;
          }
          const notes = [...event.pitches].sort((a,b) => staffPitch(a)-staffPitch(b));
          const lowest = top+36-(staffPitch(notes[0])-bottom)*4.5;
          const highest = top+36-(staffPitch(notes.at(-1))-bottom)*4.5;
          eventPositions.set(event.id,{svg,x,y:highest,width});
          if(event.slurTo) slurs.push([event.id,event.slurTo]);
          const beam = beams.byEvent.get(event.id);
          const stemUp = beam?.up ?? (event.voice === 1 && (voiceEvents(measure,part.id,2).length > 0 || (highest+lowest)/2 >= top+18));
          const stemX = x + (stemUp ? 5 : -5);
          const stemEnd = beam?.y ?? (stemUp ? highest-27 : lowest+27);
          if (beam) beam.stems.push({x:stemX,count:Math.log2(event.value)-2});
          for (const [index,pitch] of notes.entries()) {
            const y = top+36-(staffPitch(pitch)-bottom)*4.5;
            const headX = x + (index && staffPitch(pitch)-staffPitch(notes[index-1]) === 1 ? 8 : 0);
            const head = node(group,'g',{'data-pitch':pitch.id,class:selectedEvent && selected.pitch === pitch.id?'score-head current':'score-head'});
            for(let ledger=top-9; ledger>=y; ledger-=9) line(head,headX-9,ledger,headX+9,ledger);
            for(let ledger=top+45; ledger<=y; ledger+=9) line(head,headX-9,ledger,headX+9,ledger);
            if (event.drum && activeClef==='percussion') {
              line(head,headX-4,y-4,headX+4,y+4,1.8);
              line(head,headX-4,y+4,headX+4,y-4,1.8);
            } else node(head,'ellipse',{cx:headX,cy:y,rx:event.grace?4:6,ry:event.grace?2.6:4.1,transform:`rotate(-18 ${headX} ${y})`,
              fill:event.value<=2?'white':'currentColor',stroke:'currentColor','stroke-width':1.6});
            node(head,'circle',{cx:headX,cy:y,r:7,fill:'transparent'});
            const keyOrder = key > 0 ? 'FCGDAEB' : 'BEADGCF';
            const expected = keyOrder.slice(0,Math.abs(key)).includes(pitch.step) ? Math.sign(key) : 0;
            const spelling=pitch.step+pitch.octave;
            if (pitch.alter !== (accidentalHistory.get(spelling) ?? expected)) {
              const accidentalX=x-17-(index%3)*9;
              text(head,accidentalX,y+4,27,({'-2':'\uE264','-1':'\uE260',0:'\uE261',1:'\uE262',2:'\uE263'})[pitch.alter],{class:'score-glyph'});
            }
            accidentalHistory.set(spelling,pitch.alter);
            for(let dot=0;dot<event.dots;dot++) node(head,'circle',{cx:headX+11+dot*5,cy:y-2,r:1.8,fill:'currentColor'});
            positions.set(pitch.id,{svg,x:headX,y,width});
            if(pitch.tie) ties.push([pitch.id,pitch.tie]);
          }
          if(event.value>1) {
            line(group,stemX,stemUp?lowest:highest,stemX,stemEnd,1.25);
            const flags = beam ? 0 : Math.max(0, Math.log2(event.value)-2);
            for(let flag=0;flag<flags;flag++) {
              const dy=stemUp?1:-1, yy=stemEnd+flag*5*dy;
              node(group,'path',{d:`M ${stemX} ${yy} q 14 ${6*dy} 9 ${17*dy}`,stroke:'currentColor','stroke-width':2,fill:'none'});
            }
          }
          if (event.chordSymbol) text(group,x-4,top-26,12,event.chordSymbol);
          if (event.lyric) text(group,x-4,top+67,11,event.lyric);
          if (event.dynamic) text(group,x-4,top+56,13,event.dynamic,{'font-style':'italic','font-weight':700});
          if(event.grace) line(group,stemX-5,stemEnd+14,stemX+8,stemEnd+5,1.2);
          if(event.ornament==='trill') text(group,x-4,highest-15,15,'tr',{'font-style':'italic'});
          if(event.articulation==='fermata') text(group,x-8,highest-11,26,'\uE4C0',{class:'score-glyph'});
          if(event.hairpin) {
            const growing=event.hairpin==='crescendo';
            const y=top+77;
            for(const sign of [-1,1]) line(group,x,y+(growing?0:sign*4),x+26,y+(growing?sign*4:0));
          }
          if (event.articulation==='staccato') node(group,'circle',{cx:x,cy:stemUp?lowest+9:highest-9,r:1.7,fill:'currentColor'});
          if (event.articulation==='accent') text(group,x-5,highest-8,14,'›');
          if (event.articulation==='tenuto') line(group,x-4,lowest+8,x+4,lowest+8,1.5);
          if (event.tuplet) text(group,x-3,top-20,10,event.tuplet.actual);
        }
        drawBeams(svg,beams.groups);
        if(hasTab(part)) {
          drawTabMeasure(svg,{measure,number:first+column+1,part,voice,selection:{...selected,partId},
            activeString,left,width:sizes[column],top:top+91,xFor,entrance,tabOnly,first:column===0});
        }
      }
      left += sizes[column];
    }
  }
  function arc(svg, from, to, y) {
    if(to <= from) return;
    node(svg,'path',{class:'score-tie',d:`M ${from} ${y+7} Q ${(from+to)/2} ${y+19} ${to} ${y+7}`,fill:'none',stroke:ink,'stroke-width':1.5});
  }
  for (const [from,to] of slurs) {
    const a=eventPositions.get(from), b=eventPositions.get(to);
    if(!a || !b) continue;
    const slur = (svg,x1,y1,x2,y2) => node(svg,'path',{
      d:`M ${x1} ${y1-9} Q ${(x1+x2)/2} ${Math.min(y1,y2)-33} ${x2} ${y2-9}`,
      stroke:ink,'stroke-width':1.4,fill:'none'
    });
    if(a.svg===b.svg) slur(a.svg,a.x,a.y,b.x,b.y);
    else {
      slur(a.svg,a.x,a.y,a.width-8,a.y);
      slur(b.svg,Math.max(50,b.x-24),b.y,b.x,b.y);
    }
  }
  for (const [from,to] of ties) {
    const first=positions.get(from), last=positions.get(to);
    if(!first || !last) continue;
    if(first.svg === last.svg) arc(first.svg,first.x+4,last.x-4,first.y);
    else {
      arc(first.svg,first.x+4,first.width-8,first.y);
      arc(last.svg,Math.max(50,last.x-24),last.x-4,last.y);
    }
  }
}
