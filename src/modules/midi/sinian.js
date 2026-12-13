import {sinianLyrics} from './songbook.js';
import {project,track,clip,note,validate,PPQ,clock} from './model.js';

// Original accompaniment in F. Each chord occupies two beats.
// [bass, piano voicing] keeps the piano above the bass and below the flute.
const chords={
  F:[41,[57,60,65]], FA:[45,[57,60,65]], FC:[36,[57,60,65]],
  Bb:[46,[58,62,65]], Gm:[43,[58,62,67]], Gm7:[43,[58,62,65]],
  C:[36,[55,60,64]], C7:[36,[58,64,67]], Csus:[36,[58,60,65]],
  Dm:[38,[57,62,65]], Am:[45,[57,60,64]],
  G7:[43,[59,62,65]]
};
const verse='F F Dm/C F F/Am Bb Bb/Gm C7 F F Dm/C F Am Dm/Bb Gm/C7 F';
const lift='Bb Bb F FA Bb Gm Csus C7';
const refrain='Dm Bb F Am Bb Gm/C7 F F';
const response='F Bb Dm Am Bb Gm/C7 FC F';
const form=[
  ['前奏','F Dm Bb Csus/C7',0],
  ['主歌一',verse,1],['展开一',lift,2],['副歌一',refrain,3],['副歌反复',response,3],
  ['间奏','F F/Bb Dm/Gm C Bb/C7 C/G7 Am',0],
  ['主歌二',verse,2],['展开二',lift,3],['副歌二',refrain,3],['最后反复',response,4],
  ['尾声','Bb Gm/C7 F Bb/F F',0]
];
const bar=4*PPQ;
const durationInBars=bars=>bars.split(' ').length;
const endingBar=form.slice(0,-1).reduce((count,[,bars])=>count+durationInBars(bars),0);
const tempos=[[0,108],[endingBar,100],[endingBar+1,90],[endingBar+2,108]]
  .map(([measure,bpm])=>({tick:measure*bar,microseconds:Math.round(6e7/bpm)}));
const length=(endingBar+durationInBars(form.at(-1)[1]))*bar;
export const sinian={
  id:'sinian',title:'思念',key:'F major',bpm:108,seconds:Math.round(clock(tempos).secondsAt(length)),
  detail:'毛阿敏 · 器乐伴奏',description:'长笛副旋律可静音',alias:'si nian sinian mao amin 毛阿敏'
};

// Flute answers are confined to instrumental passages and vocal rests.
const fills={
  前奏:[[0,72,1.5],[1.5,69,.5],[2,65,2],[4,64,1],[5,65,1],[6,69,2],
    [8,70,1.5],[9.5,74,.5],[10,77,2],[12,74,1],[13,72,1],[14,67,1]],
  间奏:[[0,69,1],[1,72,.5],[1.5,77,1.5],[3,76,1],[4,72,1.5],[5.5,69,.5],
    [6,70,2],[8,69,1],[9,65,1],[10,62,1.5],[11.5,65,.5],[12,67,3],
    [16,74,1],[17,70,1],[18,67,1.5],[19.5,64,.5],[20,60,2],[22,62,2],[24,64,3]],
  尾声:[[13,69,1],[14,67,1],[15,64,1],[16,65,3]]
};

export function sinianProject() {
  const song=project();
  song.title=sinian.title;
  song.lyricCredit='Motifetti 原创跟唱词';
  song.lyrics=sinianLyrics();
  song.tempos=structuredClone(tempos);
  song.tracks=[
    ['钢琴',0,0,.66,-.16],['尼龙吉他',1,24,.47,.26],['弦乐',2,48,.31,-.08],
    ['贝斯',3,33,.52,0],['鼓组',9,0,.34,.05],['长笛副旋律',4,73,.49,.12]
  ].map(([name,channel,program,gain,pan])=>({...track(name,channel),program,gain,pan}));

  let start=0;
  for(const [name,harmony,energy] of form) {
    const bars=harmony.split(' ');
    const regions=song.tracks.map(()=>clip(name,start,bars.length*bar));
    const [keys,guitar,strings,bass,kit,flute]=regions;
    keys.section=true;
    function add(region,pitch,beat,duration,velocity) {
      region.notes.push(note(pitch,Math.round(beat*PPQ),Math.round(duration*PPQ),velocity));
    }
    for(const [i,pair] of bars.entries()) {
      const [first,second=first]=pair.split('/');
      const final=name==='尾声' && i===bars.length-1;
      for(const [half,symbol] of [first,second].entries()) {
        if(final && half) break;
        const beat=i*4+half*2;
        const [root,tones]=chords[symbol];
        const accent=half ? 58 : 68;
        add(bass,root,beat,final?3.8:1.72,accent+energy*3);
        for(const [j,pitch] of tones.entries()) {
          add(keys,pitch,beat+j/48,(final?3.8:1.74)-j/48,accent+energy*2-j*4);
          if(energy!==1 || i>=8) add(strings,pitch+12,beat,final?3.9:1.98,43+energy*5);
        }
        if(final) break;
        const order=half?[1,2,1,0]:[0,1,2,1];
        for(const [step,tone] of order.entries()) {
          add(guitar,tones[tone],beat+step/2,step===3?.46:.78,[61,47,55,42][step]+energy*2);
        }
        if(energy>=2) {
          add(kit,36,beat,.25,66+energy*4);
          add(kit,energy>=3?38:37,beat+1,.25,57+energy*3);
          if(energy===4 && half===1) add(kit,36,beat+.5,.2,58);
        }
        if(energy) {
          for(let step=0;step<4;step++) add(kit,energy>=3?42:70,beat+step/2,.16,step%2?34:48);
        }
      }
      if(energy>=3 && i===bars.length-1) {
        add(kit,47,i*4+3.5,.2,63);
        add(kit,45,i*4+3.75,.2,57);
      }
    }
    for(const [beat,pitch,duration] of fills[name]??[]) add(flute,pitch,beat,duration,76);
    if(name.startsWith('主歌')) {
      for(const beat of [13,45]) {
        add(flute,69,beat,.5,56);
        add(flute,67,beat+.5,.5,48);
        add(flute,65,beat+1,1,52);
      }
    }
    regions.forEach((region,i)=>{if(region.notes.length) song.tracks[i].clips.push(region);});
    start+=bars.length*bar;
  }
  return validate(song);
}
