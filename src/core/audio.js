let context;
export async function unlock() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio is unavailable in this browser.');
  if (!context || context.state === 'closed') context = new Audio();
  if (context.state !== 'running') await context.resume();
  return context;
}
