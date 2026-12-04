import {techniqueMarks,eventTechniques,guitarChoices} from '../../music/model/guitar-techniques.js';
import {stringsOf} from '../../music/model/fretted.js';
import {midiToWritten} from '../../formats/timing.js';
import {pitchLabel,voiceEvents} from '../../music/model/score.js';

const ns='http://www.w3.org/2000/svg';
const rhythms={1:'Whole',2:'Half',4:'Quarter',8:'Eighth',16:'16th',32:'32nd',64:'64th'};
const noteGlyphs={1:'\uE1D2',2:'\uE1D3',4:'\uE1D5',8:'\uE1D7',16:'\uE1D9',32:'\uE1DB',64:'\uE1DD'};
const restGlyphs={1:'\uE4E3',2:'\uE4E4',4:'\uE4E5',8:'\uE4E6',16:'\uE4E7',32:'\uE4E8',64:'\uE4E9'};
export const tabLineGap=12;

function draw(parent,name,attrs,content) {
  const item=document.createElementNS(ns,name);
  for(const [key,value] of Object.entries(attrs)) item.setAttribute(key,value);
  if(content!=null) item.textContent=content;
  parent.append(item);
  return item;
}

function target(parent,kind,label,selected,data,x,y,width,height) {
  const item=draw(parent,'g',{class:kind,role:'button',tabindex:'0','aria-label':label,'aria-pressed':String(selected)});
  Object.assign(item.dataset,data);
  draw(item,'rect',{class:'tab-hit',x,y,width,height,rx:2});
  return item;
}

export function drawTabMeasure(parent,{measure,number,part,voice,selection,activeString,left,width,top,xFor,entrance,tabOnly,first}) {
  const tuning=stringsOf(part);
  const events=voiceEvents(measure,part.id,voice).filter(event=>!event.spacer);
  const active=selection.measure===measure.id&&selection.partId===part.id;
  const data={measure:measure.id,part:part.id,voice:String(voice)};
  const group=draw(parent,'g',{class:'tab-measure',role:'group','aria-label':'Measure '+number+' tablature',
    'data-measure':measure.id,'data-part':part.id,'data-active':String(active)});
  const edge=left+width-1;
  const bottom=top+(tuning.length-1)*tabLineGap;
  draw(group,'rect',{class:'tab-bar-background',x:left,y:top-7,width,height:bottom-top+14});
  if(tabOnly) {
    draw(group,'text',{x:left+4,y:top-29,class:'tab-bar-number'},number);
    if(measure.rehearsal||measure.tempo) draw(group,'text',{x:left+25,y:top-29,class:'tab-bar-number'},
      [measure.rehearsal,measure.tempo&&'♩ = '+measure.tempo].filter(Boolean).join(' · '));
    draw(group,'text',{x:left+4,y:top-14,class:'tab-bar-number'},measure.beats+'/'+measure.unit);
  }
  for(const [i,midi] of tuning.entries()) {
    const y=top+i*tabLineGap;
    draw(group,'line',{class:'tab-staff-line',x1:left,y1:y,x2:edge,y2:y,'data-string-line':i+1});
    if(first) draw(group,'text',{class:'tab-string-label',x:left+4,y:y+3},pitchLabel(midiToWritten(midi)));
  }
  draw(group,'line',{class:'tab-staff-line',x1:edge,y1:top,x2:edge,y2:bottom});
  if(measure.barline==='double'||measure.barline==='final') draw(group,'line',{
    class:'tab-staff-line',x1:edge-4,y1:top,x2:edge-4,y2:bottom
  });
  for(const [enabled,x,direction] of [[measure.repeatStart,left+1,1],[measure.repeatEnd,edge-3,-1]]) {
    if(!enabled) continue;
    draw(group,'line',{class:'tab-staff-line repeat',x1:x,y1:top,x2:x,y2:bottom});
    for(const offset of [-5,5]) draw(group,'circle',{cx:x+5*direction,cy:(top+bottom)/2+offset,r:1.35,fill:'currentColor'});
  }
  const xs=events.map(xFor);
  const last=xs.at(-1);
  const appendX=Math.min(edge-10,Math.max(left+entrance,(last??(left+entrance-21))+21));
  for(const [column,event] of [...events,null].entries()) {
    const x=event?xs[column]:appendX;
    const selected=active&&selection.event===event?.id;
    const cellWidth=Math.min(24,Math.max(14,(xs[column+1]??(x+24))-x));
    if(event) {
      const label=(event.pitches.length?'':'Rest · ')+(event.grace?'Grace':rhythms[event.value])+
        (event.dots?' · '+event.dots+' dot'+(event.dots>1?'s':''):'');
      const rhythm=target(group,'tab-event','Event '+(column+1)+' · '+label,selected,
        {...data,event:event.id},x-cellWidth/2,top-24,cellWidth,17);
      if(tabOnly) {
        const glyph=(event.pitches.length?noteGlyphs:restGlyphs)[event.value];
        draw(rhythm,'text',{class:'score-glyph tab-rhythm-glyph',x,y:top-10,'text-anchor':'middle'},glyph);
        if(event.dots) draw(rhythm,'text',{class:'tab-bar-number',x:x+6,y:top-10},'·'.repeat(event.dots));
      }
      for(const [key,value] of Object.entries(eventTechniques(event))) {
        if(value&&value!=='none'&&value!=='normal'&&guitarChoices[key]?.[value]) {
          draw(rhythm,'title',{},guitarChoices[key][value]);
          break;
        }
      }
    }
    for(let string=1;string<=tuning.length;string++) {
      const y=top+(string-1)*tabLineGap;
      const head=event?.pitches.find(pitch=>pitch.string===string);
      const label=event?'Event '+(column+1)+', string '+string+(head?', fret '+head.fret:', empty'):'Next event, string '+string;
      const position=target(group,'tab-position',label,selected&&activeString===string,{
        ...data,tabString:String(string),...(event&&{event:event.id}),...(head&&{head:head.id})
      },x-cellWidth/2,y-tabLineGap/2,cellWidth,tabLineGap);
      if(head) {
        const fret=String(head.fret);
        const w=fret.length>1?16:10;
        draw(position,'rect',{class:'tab-fret-paper',x:x-w/2,y:y-6,width:w,height:12});
        draw(position,'text',{class:'tab-fret',x,y:y+4,'text-anchor':'middle'},fret);
        const marks=techniqueMarks(head);
        if(marks.length) {
          draw(position,'title',{},marks.join(' '));
          draw(position,'text',{x:x+w/2+1,y:y-2,class:'tab-technique','aria-hidden':'true'},'•');
        }
      } else if(!event) draw(position,'circle',{cx:x,cy:y,r:1.5,class:'tab-insertion'});
    }
  }
  if(events.some(event=>event.pitches.some(pitch=>!pitch.string))) {
    draw(group,'text',{x:left+4,y:bottom+15,class:'tab-unassigned'},'Unassigned notes');
  }
}
