export const pitches=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const chords={Major:[0,4,7],Minor:[0,3,7],Diminished:[0,3,6],Augmented:[0,4,8],Sus2:[0,2,7],Sus4:[0,5,7],
  'Dominant 7':[0,4,7,10],'Major 7':[0,4,7,11],'Minor 7':[0,3,7,10],'Half-diminished':[0,3,6,10]};
export const scales={Major:[0,2,4,5,7,9,11],'Natural minor':[0,2,3,5,7,8,10],Dorian:[0,2,3,5,7,9,10],
  Phrygian:[0,1,3,5,7,8,10],Lydian:[0,2,4,6,7,9,11],Mixolydian:[0,2,4,5,7,9,10],Locrian:[0,1,3,5,6,8,10],
  'Minor pentatonic':[0,3,5,7,10],'Major pentatonic':[0,2,4,7,9],'Harmonic minor':[0,2,3,5,7,8,11],Blues:[0,3,5,6,7,10]};
export const intervals=['Unison','Minor second','Major second','Minor third','Major third','Perfect fourth','Tritone','Perfect fifth','Minor sixth','Major sixth','Minor seventh','Major seventh','Octave'];
export function voicing(root,steps,inversion=0) {
  const result=steps.map(n=>root+n);
  for(let i=0;i<inversion%result.length;i++) result.push(result.shift()+12);
  return result;
}
export function rhythmMatches(taps,gaps) {
  if(taps.length!==gaps.length+1) return false;
  const beat=(taps.at(-1)-taps[0])/gaps.reduce((s,g)=>s+g,0);
  return beat>=150&&beat<=1500&&gaps.every((g,i)=>Math.abs((taps[i+1]-taps[i])/beat-g)<.25);
}
