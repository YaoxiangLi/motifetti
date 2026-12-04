import {addTime,compareTime,duration,editableScore,eventDuration,makeMeasure,makePart,measureSpan,
  nextEvent,noteValues,pitchAt,pitchLabel,staffPitch,validateScore} from '../../music/model/score.js';
import {id} from '../timing.js';

const pitchPattern=/^([a-g])(isis|eses|ses|is|es|ss|ff|s|f|x)?([',]*)([!?]?)$/;
const rhythms=/^(64|32|16|8|4|2|1)(\.{0,2})$/;
const clefNames=new Map([['treble','treble'],['bass','bass'],['alto','alto'],['tenor','tenor'],['soprano','soprano'],
  ['treble^8','treble8va'],['treble_8','treble8vb'],['bass^8','bass8va'],['bass_8','bass8vb']]);
const marks=new Map([['-.','staccato'],['->','accent'],['--','tenuto'],['\\fermata','fermata']]);
const keys=['ces','ges','des','aes','ees','bes','f','c','g','d','a','e','b','fis','cis'];
const minorKeys=['aes','ees','bes','f','c','g','d','a','e','b','fis','cis','gis','dis','ais'];
const zero=duration(0,1);
const pitchCodes={x:2,is:1,isis:2,es:-1,eses:-2,s:1,ss:2,f:-1,ff:-2};

function tokenize(source) {
  const tokens=[];
  const scan=/%\{[\s\S]*?%\}|%(?!\{)[^\n]*|\s+|"(?:\\[^\n]|[^"\\])*"|<<|>>|\\\\|\\[a-zA-Z][\w-]*|\\[!<>]|-\.|->|--|[a-zA-Z][a-zA-Z_]*[,!?'']*(?=[\s\d.*<>{}|=~"()\\\[\]/,-]|$)|\d+\.*|[{}<>|=~()/\[\]*]|[^\s]/gy;
  let line=1,column=1;
  while(scan.lastIndex<source.length) {
    const token=scan.exec(source)?.[0];
    if(!token) throw new Error('Line '+line+': invalid LilyPond token.');
    if(token==='%') throw new Error('Line '+line+': unclosed LilyPond comment.');
    if(!/^[%\s]/.test(token)) tokens.push({token,line,column});
    const lines=token.split('\n');
    if(lines.length>1) {line+=lines.length-1;column=lines.at(-1).length+1;}
    else column+=token.length;
    if(tokens.length>80000) throw new Error('This score exceeds the LilyPond editor’s 80,000-token limit.');
  }
  return tokens;
}

class Reader {
  constructor(tokens, context, depth=0) {
    this.tokens=tokens;
    this.context=context;
    this.depth=depth;
    this.index=0;
    if(depth>40) this.fail('Music nesting is too deep.');
  }
  peek(ahead=0) {return this.tokens[this.index+ahead]?.token;}
  take(expected) {
    if(!this.peek()||(expected&&this.peek()!==expected)) this.fail(expected?'Expected '+expected+'.':'Unexpected end of music.');
    if(++this.context.steps>220000) this.fail('The LilyPond score expands to too many tokens.');
    return this.tokens[this.index++].token;
  }
  fail(message,previous=false) {
    const location=this.tokens[Math.max(0,this.index-Number(previous))]??this.tokens.at(-1);
    throw new Error(location?'Line '+location.line+', column '+location.column+': '+message:message);
  }
  word() {
    const token=this.take();
    if(/^"/.test(token)) return token.slice(1,-1).replace(/\\(["\\])/g,'$1');
    return token;
  }
  integer(min,max) {
    const token=this.take(), n=Number(token);
    if(!/^\d+$/.test(token)||n<min||n>max) this.fail('Expected an integer from '+min+' to '+max+'.',true);
    return n;
  }
  block(open='{',close='}') {
    this.take(open);
    const start=this.index;
    let depth=1;
    while(depth&&this.peek()) {
      const token=this.take();
      if(token===open) depth++;
      if(token===close) depth--;
    }
    if(depth) this.fail('Expected '+close+'.');
    return new Reader(this.tokens.slice(start,this.index-1),this.context,this.depth+1);
  }
  variable(variables) {
    const name=this.take().slice(1);
    const tokens=variables.get(name);
    if(!tokens) this.fail('Unsupported LilyPond command \\'+name+'.',true);
    return new Reader(tokens,this.context,this.depth+1);
  }
}

function readPitch(reader,state) {
  const word=reader.take();
  const match=pitchPattern.exec(word);
  if(!match) reader.fail('Expected a supported note name.',true);
  const [,letter,spelling,octaves]=match;
  const suffix=state.language==='nederlands'&&['a','e'].includes(letter)?
    ({s:'es',ses:'eses'}[spelling]??spelling):spelling;
  if((state.language==='english'&&/es|is/.test(suffix??''))||
    (state.language==='nederlands'&&['s','ss','f','ff','x','ses'].includes(suffix))) reader.fail('Accidental spelling does not match the score language.',true);
  const step=letter.toUpperCase();
  let octave=state.base??3;
  if(state.mode==='relative') {
    octave=state.previous.octave;
    const distance=staffPitch({step,octave})-staffPitch(state.previous);
    if(distance>3) octave--;
    if(distance<-3) octave++;
  }
  octave+=[...octaves].reduce((n,mark)=>n+(mark==="'"?1:-1),0);
  if(octave<0||octave>9) reader.fail('The pitch is outside Motifetti’s supported octave range (0–9).',true);
  const pitch={id:id(),step,octave,alter:pitchCodes[suffix]??0};
  state.previous=pitch;
  return pitch;
}

function rhythm(reader,state) {
  if(!/^\d/.test(reader.peek()??'')) return state.rhythm;
  const digits=reader.take();
  const match=rhythms.exec(digits);
  if(!match) reader.fail('Use durations from 1 to 64 and at most two dots.',true);
  return state.rhythm={value:Number(match[1]),dots:match[2].length};
}

function ratio(reader) {
  const numerator=reader.integer(1,32);
  reader.take('/');
  return {numerator,denominator:reader.integer(1,64)};
}

function readMusic(reader,state,lane,variables,limit=Infinity) {
  const initialSteps=lane.length;
  while(reader.peek()&&lane.length-initialSteps<limit) {
    const token=reader.peek();
    if(token==='{') {readMusic(reader.block(),state,lane,variables);continue;}
    if(token==='|') {reader.take();lane.push({type:'barCheck'});continue;}
    if(token==='\\relative'||token==='\\fixed'||token==='\\absolute') {
      reader.take();
      if(token==='\\fixed'&&!pitchPattern.test(reader.peek()??'')) reader.fail('Provide a reference pitch after \\fixed.');
      const previous={mode:state.mode,base:state.base,previous:state.previous};
      const reference=token!=='\\absolute'&&pitchPattern.test(reader.peek()??'')?
        readPitch(reader,{...state,mode:'absolute',base:3}):{step:'F',octave:3};
      state.mode=token.slice(1);
      state.previous=reference;
      state.base=state.mode==='fixed'?reference.octave:3;
      readMusic(reader.block(),state,lane,variables);
      Object.assign(state,previous);
      continue;
    }
    if(token==='\\tuplet') {
      reader.take();
      const {numerator,denominator}=ratio(reader);
      if(state.tuplet||numerator<2||numerator>16||denominator>16) reader.fail('Use a single tuplet ratio up to 16:16.');
      state.tuplet={actual:numerator,normal:denominator};
      readMusic(reader.block(),state,lane,variables);
      state.tuplet=null;
      continue;
    }
    if(token==='\\repeat') {
      reader.take();reader.take('volta');
      const count=reader.integer(2,8);
      lane.push({type:'repeatStart'});
      readMusic(reader.block(),state,lane,variables);
      if(reader.peek()==='\\alternative') {
        if(count!==2) reader.fail('Use two passes for first and second endings.');
        reader.take();
        const endings=reader.block();
        for(const number of [1,2]) {
          lane.push({type:'ending',value:number});
          readMusic(endings.block(),state,lane,variables);
          if(number===1) lane.push({type:'repeatEnd',count});
        }
        if(endings.peek()) endings.fail('Use two volta endings.');
        lane.push({type:'endingClear'});
      } else lane.push({type:'repeatEnd',count});
      continue;
    }
    if(token==='\\time'||token==='\\tempo'||token==='\\key'||token==='\\clef'||token==='\\partial'||token==='\\bar') {
      reader.take();
      const type=token.slice(1);
      let value;
      if(type==='time') {
        const {numerator,denominator}=ratio(reader);
        if(!noteValues.includes(denominator)) reader.fail('Unsupported beat unit.',true);
        value={beats:numerator,unit:denominator};
      }
      if(type==='tempo') {
        const beat=rhythm(reader,{rhythm:null});
        if(!beat) reader.fail('Use a numeric tempo, such as \\tempo 4 = 96.');
        reader.take('=');
        const tempo=reader.integer(1,1200);
        value=tempo*(2-1/(2**beat.dots))*4/beat.value;
        if(!Number.isInteger(value)||value<20||value>300) reader.fail('Tempo must resolve to a whole quarter-note BPM from 20 to 300.',true);
      }
      if(type==='key') {
        const tonic=readPitch(reader,{...state,mode:'absolute',base:3});
        const key=tonic.step.toLowerCase()+({0:'',1:'is','-1':'es'}[tonic.alter]??'?');
        const mode=reader.take();
        if(!['\\major','\\minor'].includes(mode)) reader.fail('Use a major or minor key.',true);
        const index=(mode==='\\minor'?minorKeys:keys).indexOf(key);
        if(index<0) reader.fail('This key falls outside seven sharps and seven flats.',true);
        value={fifths:index-7,minor:mode==='\\minor'};
      }
      if(type==='clef') {
        value=clefNames.get(reader.word());
        if(!value) reader.fail('Unsupported clef.',true);
      }
      if(type==='partial') {
        const shape=rhythm(reader,{rhythm:null});
        if(!shape) reader.fail('Specify the pickup duration.');
        value=eventDuration(shape);
      }
      if(type==='bar') {
        value=({'|':'single','||':'double','|.':'final'})[reader.word()];
        if(!value) reader.fail('Unsupported barline. Use \\repeat volta for repeats.',true);
      }
      lane.push({type,value});
      continue;
    }
    if(token==='\\grace') {
      reader.take();
      if(state.grace) reader.fail('Nested grace groups are unsupported.');
      state.grace=true;
      const before=state.rhythm;
      readMusic(reader.block(),state,lane,variables);
      state.grace=false;
      state.rhythm=before;
      continue;
    }
    if(token.startsWith('\\')) {readMusic(reader.variable(variables),state,lane,variables);continue;}
    const pitches=[];
    let skip=false,tie=false;
    const chord=token==='<';
    if(chord) {
      reader.take();
      while(reader.peek()!=='>') {
        const pitch=readPitch(reader,state);
        if(reader.peek()==='~') {reader.take();pitch.pendingTie=true;}
        pitches.push(pitch);
      }
      reader.take('>');
      if(!pitches.length) reader.fail('A chord needs at least one pitch.',true);
      state.previous=pitches[0];
    } else if(['r','R','s'].includes(token)) {
      reader.take();
      skip=token==='s';
    } else if(pitchPattern.test(token)) pitches.push(readPitch(reader,state));
    else reader.fail('Unsupported music token '+token+'.');
    const shape=rhythm(reader,state);
    const event={type:'note',id:id(),pitches,velocity:90,...shape};
    if(state.tuplet) event.tuplet=state.tuplet;
    if(state.grace) event.grace=true;
    if(reader.peek()==='*') {
      reader.take();
      const n=reader.integer(1,1024);
      let d=1;
      if(reader.peek()==='/') {reader.take();d=reader.integer(1,4096);}
      if(!skip) reader.fail('Duration multipliers are supported on skips (s) only.',true);
      const original=eventDuration(event);
      event.skipLength=duration(original.numerator*n,original.denominator*d);
    }
    while(reader.peek()) {
      const mark=reader.peek();
      if(mark==='~') {reader.take();tie=true;}
      else if(marks.has(mark)) event.articulation=marks.get(reader.take());
      else if(/^\\(pp|p|mp|mf|f|ff)$/.test(mark)) event.dynamic=reader.take().slice(1);
      else if(mark==='\\trill') {reader.take();event.ornament='trill';}
      else if(mark==='(') {reader.take();event.slurStart=true;}
      else if(mark===')') {reader.take();event.slurEnd=true;}
      else if(mark==='['||mark===']') reader.take();
      else break;
    }
    if(skip&&!event.skipLength) event.skipLength=eventDuration(event);
    if(tie) for(const pitch of pitches) pitch.pendingTie=true;
    lane.push(event);
  }
}

function expression(reader) {
  const start=reader.index;
  if(['\\relative','\\absolute','\\fixed'].includes(reader.peek())) {
    const command=reader.take();
    if(command!=='\\absolute'&&pitchPattern.test(reader.peek()??'')) reader.take();
  }
  if(reader.peek()==='{') reader.block();
  else if(reader.peek()==='<<') reader.block('<<','>>');
  else if(reader.peek()?.startsWith('\\')) reader.take();
  else reader.fail('Expected a braced music expression.');
  return new Reader(reader.tokens.slice(start,reader.index),reader.context,reader.depth+1);
}

function readDocument(reader) {
  const variables=new Map(), metadata={title:'LilyPond score',composers:[]};
  let language='nederlands', main, scoreBlock;
  const staves=[];
  function addStaff(music,name) {
    const voices=[];
    const addVoice=voice=>{
      const lane=[];
      readMusic(voice,{mode:'absolute',base:3,language,rhythm:{value:4,dots:0}},lane,variables);
      voices.push(lane);
    };
    if(music.peek()==='<<') {
      const parallel=music.block('<<','>>');
      while(parallel.peek()) {
        if(parallel.peek()==='\\\\') {parallel.take();continue;}
        if(parallel.peek()==='\\new') {parallel.take();parallel.take('Voice');}
        addVoice(expression(parallel));
      }
    } else addVoice(music);
    if(!voices.length||voices.length>8) music.fail('Use one to eight voices in a staff.');
    staves.push({part:makePart(name??'Staff '+(staves.length+1)),voices});
  }
  function structure(music) {
    if(music.peek()==='<<') {
      const parallel=music.block('<<','>>');
      while(parallel.peek()) structureBranch(parallel);
    } else if(music.peek()==='\\new') structureBranch(music);
    else addStaff(music);
  }
  function structureBranch(music) {
    if(music.peek()!=='\\new') {addStaff(expression(music));return;}
    music.take('\\new');
    const kind=music.take();
    if(kind==='StaffGroup'||kind==='PianoStaff') {
      structure(expression(music));
      return;
    }
    if(kind!=='Staff') music.fail('Use Staff, StaffGroup, or PianoStaff contexts.',true);
    let name;
    if(music.peek()==='=') {music.take(); name=music.word();}
    if(music.peek()==='\\with') {
      music.take();
      const options=music.block();
      options.take('instrumentName');
      options.take('=');
      name=options.word();
      if(options.peek()) options.fail('Only instrumentName is supported in staff settings.');
    }
    addStaff(expression(music),name);
    if(music.peek()==='\\addlyrics') {
      music.take();
      const lyrics=music.block();
      const notes=staves.at(-1).voices[0].filter(e=>e.type==='note'&&e.pitches.length&&!e.grace);
      let index=0;
      while(lyrics.peek()) {
        const token=lyrics.peek(),word=lyrics.word();
        if(word==='--') continue;
        if(index>=notes.length||token.startsWith('\\')) lyrics.fail('Use one lyric syllable or _ placeholder per sounded note.');
        if(word!=='_'&&word!=='__') notes[index].lyric=word;
        index++;
      }
    }
  }
  while(reader.peek()) {
    const token=reader.peek();
    if(token==='\\version') {reader.take();reader.word();continue;}
    if(token==='\\language') {
      reader.take();
      language=reader.word();
      if(!['nederlands','english'].includes(language)) reader.fail('Supported note languages are nederlands and english.',true);
      continue;
    }
    if(token==='\\header') {
      reader.take();
      const header=reader.block();
      while(header.peek()) {
        const name=header.take();
        header.take('=');
        if(!header.peek()?.startsWith('"')) header.fail('Use plain quoted text in the score header.');
        const value=header.word();
        if(name==='title') metadata.title=value;
        if(name==='composer') metadata.composers=[value];
      }
      continue;
    }
    if(reader.peek(1)==='='&&/^[A-Za-z_][A-Za-z_]*$/.test(token)) {
      const name=reader.take();
      reader.take('=');
      variables.set(name,expression(reader).tokens);
      continue;
    }
    if(main) reader.fail('Import one LilyPond score at a time.');
    if(token==='\\score') {
      reader.take();
      scoreBlock=reader.block();
      main=scoreBlock.peek()==='\\new'?scoreBlock:expression(scoreBlock);
    } else if(token==='\\new') {
      main=new Reader(reader.tokens.slice(reader.index),reader.context,reader.depth+1);
      reader.index=reader.tokens.length;
    } else if(['{','<<','\\relative','\\fixed','\\absolute'].includes(token)||variables.has(token.slice(1))) main=expression(reader);
    else reader.fail('Unsupported LilyPond command or expression '+token+'.');
  }
  if(!main) reader.fail('Add a music expression or a score block.');
  structure(main);
  if(main!==scoreBlock&&main.peek()) main.fail('Unexpected content after this score.');
  if(scoreBlock) {
    while(['\\layout','\\midi'].includes(scoreBlock.peek())) {
      scoreBlock.take();
      const options=scoreBlock.block();
      if(options.peek()) options.fail('Custom layout and MIDI blocks are unsupported.');
    }
    if(scoreBlock.peek()) scoreBlock.fail('Unexpected content after the music in this score.');
  }
  if(staves.length>128) reader.fail('Use at most 128 staves.');
  return {metadata,staves};
}

function assemble(metadata,staves,source) {
  const score=editableScore(metadata.title);
  score.metadata=metadata;
  score.parts=staves.map(staff=>staff.part);
  score.measures=[];
  score.sourceExtensions={format:'lilypond',original:source,lilyCurrent:source};
  const ties=[],slurs=[];
  const timingClaims=new Map();
  for(const {part,voices} of staves) for(const [voiceIndex,lane] of voices.entries()) {
    const voice=voiceIndex+1;
    let index=0,used=zero,repeat=false,ending=0,pendingSlur;
    const measure=()=>{
      if(index>=4000) throw new Error('Use at most 4,000 measures in a LilyPond score.');
      return score.measures[index]??=makeMeasure(score.measures[index-1]?.beats,score.measures[index-1]?.unit);
    };
    function advance() {
      if(compareTime(used,measureSpan(measure()))===0) {index++;used=zero;}
    }
    function claim(type,value) {
      const key=index+':'+type;
      const previous=timingClaims.get(key);
      if(previous&&JSON.stringify(previous)!==JSON.stringify(value)) throw new Error('Conflicting '+type+' at measure '+(index+1)+'.');
      timingClaims.set(key,value);
    }
    for(const command of lane) {
      const {type,value}=command;
      if(type==='barCheck'||type==='bar'||type==='repeatEnd') {
        const item=measure();
        if(type==='barCheck' && used.numerator && compareTime(used,measureSpan(item))!==0) {
          throw new Error('Bar check failed at measure '+(index+1)+'. Check the meter, pickup and note lengths.');
        }
        if(type==='bar') item.barline=value;
        if(type==='repeatEnd') {
          if(!repeat||compareTime(used,measureSpan(item))!==0) throw new Error('Volta repeats must cover complete measures.');
          item.repeatEnd=command.count;
          repeat=false;
        }
        continue;
      }
      if(type==='endingClear') {ending=0;continue;}
      if(type==='note') {
        advance();
        if(ending) measure().ending=ending;
        const {type,skipLength,slurStart,slurEnd,...data}=command;
        const item=measure();
        if(skipLength) {
          let remaining=skipLength;
          while(remaining.numerator) {
            advance();
            const target=measure(), length=measureSpan(target);
            const gap=duration(length.numerator*used.denominator-used.numerator*length.denominator,length.denominator*used.denominator);
            const chunk=compareTime(remaining,gap)<0?remaining:gap;
            target.events.push({id:id(),partId:part.id,voice,pitches:[],velocity:90,value:1,dots:0,spacer:chunk});
            used=addTime(used,chunk);
            remaining=duration(remaining.numerator*chunk.denominator-chunk.numerator*remaining.denominator,remaining.denominator*chunk.denominator);
          }
          continue;
        }
        const event={...data,partId:part.id,voice};
        used=addTime(used,eventDuration(event));
        if(compareTime(used,measureSpan(item))>0) throw new Error('A note crosses the barline in measure '+(index+1)+'. Write it as tied notes.');
        item.events.push(event);
        if(event.pitches.some(pitch=>pitch.pendingTie)) ties.push({item,event});
        if(slurEnd) {
          if(!pendingSlur) throw new Error('A slur needs a starting note.');
          slurs.push({...pendingSlur,target:event});
          pendingSlur=undefined;
        }
        if(slurStart) {
          if(pendingSlur) throw new Error('Nested slurs are unsupported.');
          pendingSlur={item,event};
        }
        continue;
      }
      advance();
      if(used.numerator) throw new Error('Place '+type+' changes at the beginning of a measure (measure '+(index+1)+').');
      const item=measure();
      if(type==='ending') ending=value;
      if(type==='time') {claim(type,value);Object.assign(item,value);}
      if(type==='partial') {claim(type,value);item.pickup=value;}
      if(type==='key') {
        claim(type,value);
        item.key=value.fifths;
        item.lilyMinor=value.minor;
        if(!index) score.key=value.fifths;
      }
      if(type==='tempo') {claim(type,value);item.tempo=value;if(!index) score.bpm=value;}
      if(type==='clef') {
        if(!index) part.clef=value;
        else (item.clefs??={})[part.id]=value;
      }
      if(type==='repeatStart') {
        if(repeat) throw new Error('Nested volta repeats are unsupported.');
        repeat=true;
        item.repeatStart=true;
      }
    }
    if(pendingSlur) throw new Error('A slur needs an ending note.');
  }
  for(const {item,event,target} of slurs) {
    if(!event.pitches.length||!target.pitches.length) throw new Error('Slurs must connect sounded notes.');
    event.slurTo=target.id;
  }
  if(!score.measures.some(measure=>measure.events.length)) throw new Error('The LilyPond score has no notes or rests.');
  for(const {item,event} of ties) for(const pitch of event.pitches) {
    if(!pitch.pendingTie) continue;
    delete pitch.pendingTie;
    const target=nextEvent(score,item,event)?.pitches.find(next=>pitchLabel(next)===pitchLabel(pitch));
    if(!target) throw new Error('A tie must connect adjacent notes of the same pitch.');
    pitch.tie=target.id;
  }
  return validateScore(score);
}

export function parseLilyPond(source) {
  if(typeof source!=='string'||source.length>512*1024) throw new Error('Choose LilyPond source smaller than 512 KB.');
  const tokens=tokenize(source.replace(/^\uFEFF/,''));
  const reader=new Reader(tokens,{steps:0});
  const unsafe=tokens.findIndex(item=>item.token==='#'||item.token==='\\include');
  if(unsafe>=0) {
    reader.index=unsafe;
    reader.fail(tokens[unsafe].token==='#'?'Scheme (#) expressions are unsupported.':'External \\include files are unsupported.');
  }
  const {metadata,staves}=readDocument(reader);
  return assemble(metadata,staves,source);
}
