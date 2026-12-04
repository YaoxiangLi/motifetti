export const guitarFlags = {
  legato:['Hammer-on / pull-off','H/P'],
  palmMute:['Palm mute','P.M.'],
  letRing:['Let ring','l.r.'],
  dead:['Dead note','×'],
  ghost:['Ghost note','( )']
};

export const guitarChoices = {
  slide:{none:'None',shift:'Shift slide',legato:'Legato slide',up:'Slide out up',down:'Slide out down',scrapeDown:'Pick scrape down',scrapeUp:'Pick scrape up'},
  vibrato:{none:'None',slight:'Slight',wide:'Wide'},
  harmonic:{none:'None',natural:'Natural',artificial:'Artificial'},
  picking:{none:'Normal',tremolo8:'Eighth-note tremolo',tremolo16:'Sixteenth-note tremolo',tremolo32:'32nd-note tremolo'},
  stroke:{none:'Simultaneous',brushUp:'Brush up',brushDown:'Brush down',arpUp:'Arpeggio up',arpDown:'Arpeggio down',rasgueado:'Rasgueado'},
  fade:{none:'None',in:'Fade in',out:'Fade out',swell:'Swell'},
  attack:{normal:'Normal',slap:'Slap',pop:'Pop',tap:'Tap'},
  wah:{none:'Off',open:'Open',closed:'Closed'}
};
export const guitarSounds={nylon:'Nylon-string classical',acoustic:'Steel-string acoustic',clean:'Clean electric',drive:'Overdriven electric',bass:'Electric bass'};

export function noteTechniques(head) {

  const legacy=head?.guitarPro;
  if(!legacy) return head?.techniques ?? {};
  return {
    legato:Boolean(legacy.isHammerPullOrigin),palmMute:Boolean(legacy.isPalmMute),
    letRing:Boolean(legacy.isLetRing),dead:Boolean(legacy.isDead),ghost:Boolean(legacy.isGhost),
    slide:['none','shift','legato','up','down','scrapeDown','scrapeUp'][legacy.slideOutType] ?? 'none',
    vibrato:['none','slight','wide'][legacy.vibrato] ?? 'none',
    harmonic:['none','natural','artificial'][legacy.harmonicType] ?? 'none',
    bend:legacy.bendPoints?.at(-1)?.value/2 || 0,
    ...head.techniques
  };
}

export function eventTechniques(event) {

  const legacy=event?.guitarPro;
  if(!legacy) return event?.techniques ?? {};
  return {
    stroke:legacy.rasgueado?'rasgueado':['none','brushUp','brushDown','arpUp','arpDown'][legacy.brushType] ?? 'none',
    attack:legacy.slap?'slap':legacy.pop?'pop':legacy.tap?'tap':'normal',
    wah:['none','open','closed'][legacy.wahPedal] ?? 'none',
    fade:['none','in','out','swell'][legacy.fade] ?? 'none',
    picking:({1:'tremolo8',2:'tremolo16',3:'tremolo32'})[legacy.tremoloMarks] ?? 'none',
    ...event.techniques
  };
}

export function techniqueMarks(head) {
  const techniques=noteTechniques(head);
  const marks=[];
  for(const [key,[,mark]] of Object.entries(guitarFlags)) if(techniques[key]) marks.push(mark);
  if(techniques.bend) marks.push('bend '+techniques.bend);
  if(techniques.slide && techniques.slide!=='none') marks.push('slide');
  if(techniques.vibrato && techniques.vibrato!=='none') marks.push('vib.');
  if(techniques.harmonic && techniques.harmonic!=='none') marks.push(techniques.harmonic==='natural'?'N.H.':'A.H.');
  return marks;
}

export function validateTechniques(subject, keys, flags = []) {
  const {techniques}=subject;
  if(techniques==null) return;
  if(typeof techniques!=='object' || Array.isArray(techniques)) throw new Error('Invalid guitar techniques.');
  for(const key of keys) {
    if(techniques[key]!=null && !Object.hasOwn(guitarChoices[key],techniques[key])) throw new Error('Invalid '+key+' technique.');
  }
  for(const key of flags) {
    if(techniques[key]!=null && typeof techniques[key]!=='boolean') throw new Error('Invalid guitar articulation.');
  }
  if(techniques.bend!=null && (!Number.isFinite(techniques.bend)||techniques.bend<0||techniques.bend>6||techniques.bend*2%1)) {
    throw new Error('A bend must be 0–6 semitones in half-semitone steps.');
  }
}
