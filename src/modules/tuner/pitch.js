// Fixed comparison window keeps long-lag differences comparable to short lags.
export function detectPitch(samples, rate) {
  const window = Math.min(Math.floor(samples.length / 2), Math.ceil(rate / 45));
  let energy = 0;
  for (const s of samples) energy += s * s;
  if (Math.sqrt(energy / samples.length) < 0.003) return null;
  const difference = new Float64Array(window);
  let total = 0;
  for (let lag = 1; lag < window; lag++) {
    let value = 0;
    for (let i = 0; i < window; i++) {
      const delta = samples[i] - samples[i + lag];
      value += delta * delta;
    }
    total += value;
    difference[lag] = total ? value * lag / total : 1;
    const center = lag - 1;
    if (center > rate / 1600 && difference[center] < 0.12 && difference[lag] >= difference[center]) {
      // Refine the period on the raw difference curve to avoid CMND interpolation bias.
      const raw = offset => {
        let sum = 0;
        for (let i = 0; i < window; i++) sum += (samples[i] - samples[i + offset]) ** 2;
        return sum;
      };
      const a = raw(center - 1),
        b = raw(center),
        c = raw(center + 1);
      const shift = (a - c) / (2 * (a - 2 * b + c));
      return {
        hz: rate / (center + (Number.isFinite(shift) ? shift : 0)),
        confidence: 1 - difference[center]
      };
    }
  }
  return null;
}
export class PitchTracker {
  history = [];
  update(hz) {
    if (!hz) {
      this.history = [];
      return null;
    }
    this.history.push(hz);
    if (this.history.length > 3) this.history.shift();
    if (this.history.length < 2) return null;
    const ordered = [...this.history].sort((a, b) => a - b);
    return ordered[Math.floor((ordered.length - 1) / 2)];
  }
}
export const tunings = {
  'Standard E': [40, 45, 50, 55, 59, 64],
  'Drop D': [38, 45, 50, 55, 59, 64],
  'Half-step down': [39, 44, 49, 54, 58, 63],
  'Whole-step down': [38, 43, 48, 53, 57, 62],
  DADGAD: [38, 45, 50, 55, 57, 62],
  'Open D': [38, 45, 50, 54, 57, 62],
  'Open G': [38, 43, 50, 55, 59, 62]
};
const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = midi => names[midi % 12] + (Math.floor(midi / 12) - 1);
export const frequency = (midi, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
export const midiOf = (hz, a4 = 440) => 69 + 12 * Math.log2(hz / a4);
export function parseNote(text) {
  const match = /^([A-G])([#♯b]?)([0-7])$/i.exec(text);
  if (!match) return NaN;
  const delta = match[2] === 'b' ? -1 : Number(Boolean(match[2]));
  return 12 * (Number(match[3]) + 1) + names.indexOf(match[1].toUpperCase()) + delta;
}
