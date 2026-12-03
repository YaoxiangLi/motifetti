// The bottom staff line uses a diatonic pitch index, with C4 at 28.
export const clefs = {
  treble: {sign:'G',line:2,bottom:30,glyph:'\uE050'},
  bass: {sign:'F',line:4,bottom:18,glyph:'\uE062'},
  alto: {sign:'C',line:3,bottom:24,glyph:'\uE05C'},
  tenor: {sign:'C',line:4,bottom:22,glyph:'\uE05C'},
  percussion: {sign:'percussion',line:3,bottom:30,glyph:'\uE069'},
  treble8va: {sign:'G',line:2,bottom:37,glyph:'\uE053',octave:1},
  treble8vb: {sign:'G',line:2,bottom:23,glyph:'\uE052',octave:-1},
  bass8va: {sign:'F',line:4,bottom:25,glyph:'\uE065',octave:1},
  bass8vb: {sign:'F',line:4,bottom:11,glyph:'\uE064',octave:-1},
  soprano: {sign:'C',line:1,bottom:28,glyph:'\uE05C'},
  mezzoSoprano: {sign:'C',line:2,bottom:26,glyph:'\uE05C'},
  baritoneC: {sign:'C',line:5,bottom:20,glyph:'\uE05C'},
  baritoneF: {sign:'F',line:3,bottom:20,glyph:'\uE062'},
  frenchViolin: {sign:'G',line:1,bottom:32,glyph:'\uE050'},
  subbass: {sign:'F',line:5,bottom:16,glyph:'\uE062'}
};

export function clefAt(score, part, measure) {
  let clef=part.clef;
  for(const current of score.measures) {
    clef=current.clefs?.[part.id] ?? clef;
    if(current===measure) break;
  }
  return clef;
}
