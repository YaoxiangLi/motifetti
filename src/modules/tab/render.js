import {techniqueMarks,eventTechniques,guitarChoices} from '../../music/model/guitar-techniques.js';
import {stringsOf} from '../../music/model/fretted.js';
import {midiToWritten} from '../../formats/timing.js';
import {pitchLabel,voiceEvents} from '../../music/model/score.js';

const rhythmLabels={1:'Whole',2:'Half',4:'Quarter',8:'Eighth',16:'16th',32:'32nd',64:'64th'};

function append(parent,tag,text,className) {
  const element=document.createElement(tag);
  if(text!=null) element.textContent=text;
  if(className) element.className=className;
  parent.append(element);
  return element;
}

export function drawTablature(surface, score, selection, part, voice, activeString) {
  surface.replaceChildren();
  for(const [index,measure] of score.measures.entries()) {
    const events=voiceEvents(measure,part.id,voice);
    const active=selection.measure===measure.id;
    const section=append(surface,'section',null,'tab-measure');
    section.dataset.active=String(active);
    section.dataset.measure=measure.id;
    const heading=append(section,'h2','Measure '+(index+1)+' · '+measure.beats+'/'+measure.unit);
    const table=append(section,'table',null,'tab-table');
    table.setAttribute('aria-label',heading.textContent+' tablature');
    const header=append(append(table,'thead'),'tr');
    append(header,'th','String');
    for(const [column,event] of events.entries()) {
      const cell=append(header,'th');
      const label=(event.pitches.length?'':'Rest · ')+(event.grace?'Grace':rhythmLabels[event.value])+
        (event.dots?' · '+event.dots+' dot'+(event.dots>1?'s':''):'');
      const selector=append(cell,'button',label,'tab-event');
      selector.type='button';
      Object.assign(selector.dataset,{event:event.id,measure:measure.id,part:part.id,voice:String(voice)});
      selector.setAttribute('aria-pressed',String(active&&selection.event===event.id));
      selector.setAttribute('aria-label','Event '+(column+1)+' · '+label);
      const effects=eventTechniques(event);
      const labels=['stroke','fade','picking','attack','wah'].filter(key=>effects[key]&&!['none','normal'].includes(effects[key])).map(key=>guitarChoices[key][effects[key]]);
      if(labels.length) append(cell,'small',labels.join(' · '),'tab-technique');
    }
    append(header,'th','Next');
    const body=append(table,'tbody');
    for(const [row,midi] of stringsOf(part).entries()) {
      const string=row+1, pitch=pitchLabel(midiToWritten(midi));
      const line=append(body,'tr');
      append(line,'th',string+' · '+pitch).scope='row';
      for(const [column,event] of [...events,null].entries()) {
        const cell=append(line,'td');
        const head=event?.pitches.find(pitch=>pitch.string===string);
        const selector=append(cell,'button',head?String(head.fret):'–','tab-position');
        selector.type='button';
        const marks=techniqueMarks(head);
        if(marks.length) {
          append(cell,'small',marks.join(' '),'tab-technique');
          selector.title=marks.join(', ');
        }
        const selected=active&&activeString===string&&selection.event===event?.id;
        selector.setAttribute('aria-pressed',String(selected));
        selector.setAttribute('aria-label',event ?
          `Event ${column+1}, string ${string}${head?', fret '+head.fret:', empty'}` : `Next event, string ${string}`);
        Object.assign(selector.dataset,{tabString:String(string),measure:measure.id,part:part.id,voice:String(voice)});
        if(event) selector.dataset.event=event.id;
        if(head) selector.dataset.head=head.id;
      }
    }
    if(events.some(event=>event.pitches.some(pitch=>!pitch.string))) {
      append(section,'p','Some notes have no string assignment. Use Assign fingerings to place them.','tab-notice');
    }
  }
}
