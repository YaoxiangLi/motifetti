// Each space-delimited group is a 4/4 bar. Letters are quarter notes,
// a dash extends by a beat, and a pair in parentheses shares one beat.
// A tilde sustains the previous pitch for an eighth. Lowercase letters sound an octave below middle C.
const pitch={g:55,a:57,b:59,C:60,D:62,E:64,F:65,G:67,A:69,B:71};
function readBar(bar) {
  const notes=[];
  for(const token of bar.match(/\(..\)|./g)) {
    if(token==='-') notes.at(-1)[1]++;
    else if(token.startsWith('(')) {
      if(token[1]==='~') notes.at(-1)[1]+=.5;
      else notes.push([pitch[token[1]],.5]);
      notes.push([pitch[token[2]],.5]);
    }
    else notes.push([pitch[token],1]);
  }
  return notes;
}

const songs=[
  {
    id:'mary',title:'Mary Had a Little Lamb',bpm:102,program:73,verses:4,
    tune:'EDCD EEE- DDD- EGG- EDCD EEEE DDED C---',
    chords:'C C G7 C C C G7 C'
  },
  {
    id:'london',title:'London Bridge Is Falling Down',bpm:108,program:71,verses:4,
    tune:'G(~A)GF EFG- DEF- EFG- G(~A)GF EFG- D-G- E-C-',
    chords:'C C G7 C C C G7 C'
  },
  {
    id:'joy',title:'Ode to Joy',bpm:98,program:0,verses:2,
    tune:'EEFG GFED CCDE E(~D)D- EEFG GFED CCDE D(~C)C- DDEC DE(FE)C DE(FE)D CDg- EEFG GFED CCDE D(~C)C-',
    chords:'C G7 C G7 C G7 C/G7 C G7/C G7/C Dm/G7 C/G7 C G7 C/G7 C'
  },
  {
    id:'buns',title:'Hot Cross Buns',bpm:96,program:12,verses:4,
    tune:'EDC- EDC- (CC)(CC)(DD)(DD) EDC-',
    chords:'C C C/G7 C'
  },
  {
    id:'row',title:'Lightly Row',bpm:96,program:11,verses:2,
    tune:'GEE- FDD- CDEF GGG- GEE- FDD- CEGG E--- DDDD DEF- EEEE EFG- GEE- FDD- CEGG C---',
    chords:'C G7 C/F C C G7 C C G7 G7 C C C G7 C/G7 C'
  },
  {
    id:'farm',title:'Old MacDonald Had a Farm',bpm:112,program:21,verses:3,
    tune:'CCCg AAG- EEDD C--- (CC)CCg AAG- EEDD C--- GGCC C-C- (GG)CCC C-C- (CC)C(CC)C (CC)(CC)(CC)(CC) CCCg AAG- EEDD C---',
    chords:'C F/C C/G7 C C F/C C/G7 C C C C C C C C F/C C/G7 C'
  }
];

export const additionalSongs=songs.map(({tune,chords,...piece})=>({
  ...piece,
  melody:tune.split(' ').map(readBar),
  harmony:chords.split(' ').map(pair=>{
    const [first,second=first]=pair.split('/');
    return [first,second];
  })
}));
