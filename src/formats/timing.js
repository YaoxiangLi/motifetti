import {duration, eventDuration, noteValues, pitchAt} from '../music/model/score.js';

export const id = () => crypto.randomUUID();

export function midiToWritten(midi) {
  const semitones = [[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[5,-1],[5,0],[6,-1],[6,0]];
  const [step,alter] = semitones[midi % 12];
  return {...pitchAt((Math.floor(midi/12)-1)*7+step),alter,id:id()};
}

const shapes = noteValues.flatMap(value=>[0,1,2].map(dots=>({value,dots})));
export function writtenShape(ticks, whole) {
  return shapes.find(shape=>{
    const {numerator,denominator}=eventDuration(shape);
    return numerator*whole === ticks*denominator;
  });
}

export function fillRest(measure, partId, voice, ticks, whole) {
  while(ticks>0) {
    const shape=shapes.filter(({value,dots})=>{
      const n=eventDuration({value,dots});
      return whole*n.numerator%n.denominator===0 && whole*n.numerator/n.denominator <= ticks;
    }).sort((a,b)=>{
      const x=eventDuration(a), y=eventDuration(b);
      return y.numerator/y.denominator-x.numerator/x.denominator;
    })[0];
    if(!shape) throw new Error('A gap falls outside the supported notation grid.');
    const time=eventDuration(shape);
    ticks-=whole*time.numerator/time.denominator;
    measure.events.push({...shape,id:id(),partId,voice,pitches:[],velocity:90});
  }
}

export const xmlChildren = (element,name) => Array.from(element?.children ?? []).filter(child=>child.localName===name);
export const xmlChild = (element,name) => xmlChildren(element,name)[0];
export const xmlText = (element,name) => xmlChild(element,name)?.textContent.trim();
export const xmlNumber = (element,name,fallback) => {
  const value=xmlText(element,name);
  return value==null || value==='' ? fallback : Number(value);
};
export const escapeXML = value => String(value).replace(/[<>&"']/g, c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function parseXML(text) {
  if (/<!ENTITY\s/i.test(text)) throw new Error('XML entity declarations are unsupported.');
  const document=new DOMParser().parseFromString(text,'application/xml');
  if(document.querySelector('parsererror')) throw new Error('The score contains invalid XML.');
  return document.documentElement;
}

export function wholeDuration(ticks, whole) {
  const number=Math.round(ticks);
  if(Math.abs(ticks-number)>1e-7) throw new Error('A duration cannot be represented on this interchange grid.');
  return duration(number,whole);
}
