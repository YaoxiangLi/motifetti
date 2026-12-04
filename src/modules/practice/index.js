import {unlock} from '../../core/audio.js';
import {pitches,scales,chords,intervals,voicing,rhythmMatches} from './theory.js';
import {tunings,frequency} from '../tuner/pitch.js';
import {history} from './history.js';
export function mount(root) {
  root.innerHTML=`<section class="midi-studio practice-room"><header class="midi-heading"><h1>Practice Room</h1></header>
    <section class="midi-panel"><div class="midi-section"><h2>Fretboard explorer</h2></div>
    <div class="midi-tools"><label>Root<select name="root"></select></label><label>Library<select name="library"><option>Scales</option><option>Chords</option></select></label>
    <label>Shape<select name="shape"></select></label><label>Inversion<select name="inversion"></select></label>
    <label>Tuning<select name="tuning"></select></label><label>Capo<input name="capo" type="number" value="0" min="0" max="12"></label>
    <button data-action="sound">Play selection</button></div><p class="practice-notes"></p><div class="fretboard-scroll"><table class="practice-fretboard"></table></div></section>
    <section class="midi-panel"><h2>Ear and rhythm training</h2><div class="midi-tools"><label>Exercise<select name="exercise"><option>Interval</option><option>Chord quality</option><option>Rhythm imitation</option></select></label>
    <button data-action="begin">New exercise</button><button data-action="replay" disabled>Listen again</button></div><p class="exercise-prompt"></p>
    <div class="midi-actions practice-answers"></div><p role="status"></p><p class="practice-history"></p></section></section>`;
  const q=s=>root.querySelector(s),field=n=>q('[name='+n+']');
  const nodes=new Set();
  let alive=true,phrase,question,taps=[],token=0;
  const set=(n,arr)=>field(n).replaceChildren(...arr.map((name,i)=>new Option(name,i)));
  const report=s=>q('[role=status]').textContent=s;
  set('root',pitches);set('tuning',Object.keys(tunings));
  const chord=()=>field('library').value==='Chords';
  function shapes() {set('shape',Object.keys(chord()?chords:scales));draw();}
  function draw() {
    const rootPitch=+field('root').value,steps=Object.values(chord()?chords:scales)[+field('shape').value];
    const inversion=+field('inversion').value||0;
    set('inversion',chord()?steps.map((_,i)=>i?'Inversion '+i:'Root position'):['Root position']);
    field('inversion').disabled=!chord();field('inversion').value=chord()?inversion%steps.length:0;
    phrase=voicing(60+rootPitch,steps,+field('inversion').value);
    q('.practice-notes').textContent=phrase.map(n=>pitches[n%12]).join(' · ');
    const table=q('.practice-fretboard');table.replaceChildren();
    const header=table.insertRow();for(const s of ['Fret',...Array.from({length:13},(_,i)=>i)]) header.insertCell().textContent=s;
    const tuning=Object.values(tunings)[+field('tuning').value];
    for(const open of [...tuning].reverse()) {
      const row=table.insertRow();row.insertCell().textContent=pitches[open%12];
      for(let fret=0;fret<=12;fret++) {
        const n=open+Math.min(12,Math.max(0,+field('capo').value))+fret,cell=row.insertCell();
        const button=document.createElement('button');button.textContent=pitches[n%12];
        button.className=steps.includes((n-rootPitch+12)%12)?'in-scale':'';
        button.setAttribute('aria-label',pitches[n%12]+' fret '+fret);
        button.onclick=()=>sound([n]);cell.append(button);
      }
    }
  }
  function silence() {token++;for(const node of nodes) node.stop();nodes.clear();}
  async function sound(notes,simultaneous=false,onsets) {
    silence();const current=token;
    try {
      const ctx=await unlock();
      if(!alive||current!==token) return;
      notes.forEach((n,i)=>{
        const t=ctx.currentTime+.03+(onsets?onsets[i]:simultaneous?0:i*.32);
        const wave=ctx.createOscillator(),gain=ctx.createGain();
        wave.frequency.value=frequency(n);wave.type='triangle';
        gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(.12/(simultaneous?notes.length:1),t+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,t+(simultaneous?.85:.32));
        wave.connect(gain).connect(ctx.destination);wave.start(t);wave.stop(t+1);nodes.add(wave);
        wave.onended=()=>{nodes.delete(wave);wave.disconnect();gain.disconnect();};
      });
    } catch(e){report(e.message);}
  }
  const stats=async answer=>{
    try {
      const entries=await history(answer);if(!alive)return;
      q('.practice-history').textContent=entries.length?entries.filter(e=>e.correct).length+' correct in '+entries.length+ (entries.length===1?' attempt':' attempts')+' on this device.':'';
    } catch{if(alive) report('Practice history is unavailable on this device.');}
  };
  function finish(correct) {
    report(correct?'Correct.':'Answer: '+question.answer+'.');
    stats({exercise:question.kind,correct});
    q('.practice-answers').replaceChildren();
  }
  function replay() {if(question) sound(question.notes,question.kind==='Chord quality',question.onsets);}
  function begin() {
    const kind=field('exercise').value,root=53+Math.floor(Math.random()*12);taps=[];
    const answers=q('.practice-answers');answers.replaceChildren();report('');
    const rhythm=kind==='Rhythm imitation',quality=kind==='Chord quality';
    const choices=quality?Object.keys(chords).slice(0,4):intervals.slice(1);
    const index=Math.floor(Math.random()*choices.length);
    const gaps=[1,Math.random()<.5?.5:1,Math.random()<.5?1.5:2];
    question={kind,answer:rhythm?gaps.join(' · ')+' beats':choices[index],
      notes:rhythm?[76,76,76,76]:quality?voicing(root,chords[choices[index]]):[root,root+index+1],
      onsets:rhythm?[0,...gaps.map((_,i)=>gaps.slice(0,i+1).reduce((a,b)=>a+b)*.45)]:null};
    q('.exercise-prompt').textContent=rhythm?'Listen, then tap the same four-note rhythm.':quality?'Which chord quality do you hear?':'Which ascending interval do you hear?';
    for(const label of rhythm?['Tap rhythm']:choices) {
      const b=document.createElement('button');b.textContent=label;
      b.onclick=()=>{if(rhythm){taps.push(performance.now());if(taps.length===4)finish(rhythmMatches(taps,gaps));}else finish(question.answer===label);};answers.append(b);
    }
    q('[data-action=replay]').disabled=false;replay();
  }
  q('[data-action=begin]').onclick=begin;q('[data-action=replay]').onclick=replay;
  q('[data-action=sound]').onclick=()=>sound(chord()?phrase:[...phrase,phrase[0]+12],chord());
  for(const n of ['root','shape','inversion','tuning','capo'])field(n).onchange=draw;
  field('library').onchange=shapes;field('exercise').onchange=begin;shapes();stats();
  return ()=>{alive=false;silence();};
}
