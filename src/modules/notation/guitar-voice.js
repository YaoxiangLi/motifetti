const profiles={
  acoustic:{partials:[1,.47,.3,.21,.13,.08,.045],release:.12,sustain:.18,lowpass:5300},
  clean:{partials:[1,.16,.24,.07,.054,.025],release:.17,sustain:.42,lowpass:4700},
  drive:{partials:[1,.48,.56,.38,.3,.22,.15,.1],release:.19,sustain:.65,lowpass:3300},
  bass:{partials:[1,.37,.23,.11,.08],release:.16,sustain:.3,lowpass:2200}
};
const contexts=new WeakMap();

export function guitarPatch(context,preset) {
  const name=Object.hasOwn(profiles,preset)?preset:'acoustic';
  let cached=contexts.get(context);
  if(!cached) {
    cached=new Map();
    contexts.set(context,cached);
  }
  if(!cached.has(name)) {
    const profile=profiles[name];
    const real=new Float32Array(profile.partials.length+1);
    const imaginary=Float32Array.from([0,...profile.partials]);
    cached.set(name,{...profile,wave:context.createPeriodicWave(real,imaginary)});
  }
  return cached.get(name);
}

export function harmonicPitch(midi, fret, mode) {
  if(mode==='artificial') return midi+12;
  if(mode!=='natural') return midi;
  const nodes=[[12,12],[7,19],[19,19],[5,24],[24,24],[4,28],[9,28],[16,28]];
  const [position,interval]=nodes.reduce((best,node)=>Math.abs(node[0]-fret)<Math.abs(best[0]-fret)?node:best);
  return midi-(fret ?? position)+interval;
}
