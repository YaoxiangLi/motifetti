export const effects={highpass:'Low cut',presence:'Presence EQ',compress:'Compressor',drive:'Overdrive',limit:'Limiter'};
export function effectNode(context,kind) {
  if(kind==='compress'||kind==='limit') {
    const node=context.createDynamicsCompressor();
    node.threshold.value=kind==='limit'?-3:-18;
    node.ratio.value=kind==='limit'?20:4;
    node.attack.value=kind==='limit'?.003:.012;
    return node;
  }
  if(kind==='drive') {
    const node=context.createWaveShaper();
    node.curve=Float32Array.from({length:513},(_,i)=>Math.tanh(2.2*(i/256-1))/Math.tanh(2.2));
    node.oversample='2x';return node;
  }
  const node=context.createBiquadFilter();
  node.type=kind==='highpass'?'highpass':'peaking';
  node.frequency.value=kind==='highpass'?85:2800;
  node.gain.value=3;return node;
}
