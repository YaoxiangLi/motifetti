import {detectPitch,midiOf} from '../tuner/pitch.js';

export function analyzeMono(samples,rate) {
  // The analysis input is band-limited by OfflineAudioContext resampling to 8 kHz.
  const hop=160,frame=512,energies=[],segments=[],hist=Array(12).fill(0);
  let current;
  function close() {
    if(current&&current.end-current.at>=.08) {
      segments.push(current);hist[current.pitch%12]+=current.end-current.at;
    }
    current=undefined;
  }
  for(let i=0;i+frame<=samples.length;i+=hop) {
    const block=samples.subarray(i,i+frame);
    let sum=0;for(let k=0;k<hop;k++) sum+=block[k]*block[k];
    energies.push(Math.sqrt(sum/hop));
    const result=detectPitch(block,rate);
    const pitch=result&&result.confidence>.9?Math.round(midiOf(result.hz)):null;
    if(current?.pitch!==pitch) close();
    if(pitch!=null&&pitch>=0&&pitch<128) {
      current??={pitch,at:i/rate,end:0};
      current.end=(i+hop)/rate;
    }
  }
  close();
  const flux=energies.map((e,i)=>Math.max(0,e-(energies[i-1]??e)));
  let best=0,bpm=null;
  for(let lag=Math.round(60*rate/hop/180);lag<=60*rate/hop/60;lag++) {
    let xy=0,xx=0,yy=0;
    for(let i=lag;i<flux.length;i++) {xy+=flux[i]*flux[i-lag];xx+=flux[i]**2;yy+=flux[i-lag]**2;}
    const correlation=xy/Math.sqrt(xx*yy||1);
    if(correlation>Math.max(.3,best)&&flux.length>lag*3){best=correlation;bpm=Math.round(60*rate/(hop*lag));}
  }
  const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  let key=null,quality=-Infinity;
  if(hist.filter(x=>x>.05).length>=4) for(const [mode,profile] of [['major',major],['minor',minor]]) {
    const mean=profile.reduce((a,b)=>a+b)/12,avg=hist.reduce((a,b)=>a+b)/12;
    for(let root=0;root<12;root++) {
      let dot=0,norm=0;
      for(let i=0;i<12;i++) {const v=profile[(i-root+12)%12]-mean;dot+=(hist[i]-avg)*v;norm+=v*v;}
      const score=dot/Math.sqrt(norm);if(score>quality) {quality=score;key={root,mode};}
    }
  }
  return {segments,bpm,key};
}
