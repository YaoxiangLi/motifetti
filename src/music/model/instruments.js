export const guitarTuning = [64, 59, 55, 50, 45, 40];
export const percussion = new Map([[36,'Bass drum'],[38,'Snare'],[42,'Closed hi-hat'],[46,'Open hi-hat'],[49,'Crash']]);
export const mixerGroups = ['', 'A', 'B', 'C', 'D'];

export function fretFor(midi, string, tuning = guitarTuning, capo = 0) {
  const open = tuning[string - 1];
  const fret = midi - open - capo;
  if (!Number.isInteger(fret) || fret < 0 || fret > 24) {
    throw new Error('This pitch cannot be played on that string at the current capo position.');
  }
  return fret;
}
