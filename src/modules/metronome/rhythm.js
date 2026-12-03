export const sounds = {
  'Classic click': ['square', 1200, .023],
  Woodblock: ['sine', 780, .07],
  'Electronic beep': ['sine', 960, .09],
  'Soft click': ['sine', 520, .035],
  Drum: ['triangle', 135, .12]
};
export const defaults = {
  bpm: 100,
  beats: 4,
  unit: 4,
  division: 1,
  dottedPulse: false,
  accents: [2, 1, 1, 1],
  volume: .55,
  muted: false,
  swing: 50,
  silentEvery: 0,
  crossRhythm: false,
  voices: ['Classic click', 'Woodblock', 'Soft click']
};
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const pulseDuration = ({
  bpm,
  division,
  dottedPulse
}) => 60 / bpm / division / (dottedPulse ? 3 : 1);
export function pulsesPerBar({beats, division}) {
  return beats * division;
}

export function groupedAccents(groups) {
  return groups.flatMap(length => Array.from({length}, (_, index) => index === 0 ? 2 : 1));
}
// Swing redistributes time within a pair while preserving its total duration.
export function stepSeconds(settings, index) {
  const straight = pulseDuration(settings);
  if (settings.division % 2) return straight;
  const first = (settings.swing ?? 50) / 100;
  return straight * 2 * (index % 2 ? 1 - first : first);
}
export function barNumber(index, settings) {
  return 1 + Math.floor(index / (pulsesPerBar(settings)));
}
export function isSilentBar(index, settings) {
  return Boolean(index >= 0 && settings.silentEvery && barNumber(index, settings) % settings.silentEvery === 0);
}
export function position(index, {
  beats,
  division
}) {
  const length = beats * division;
  index = ((index % length) + length) % length;
  return {
    beat: Math.floor(index / division) % beats,
    sub: index % division
  };
}
export function tempoName(bpm) {
  return ['Largo', 'Adagio', 'Andante', 'Moderato', 'Allegro', 'Vivace', 'Presto', 'Prestissimo'][[60, 76, 108, 120, 156, 176, 200].filter(limit => bpm >= limit).length];
}
export function tapTempo(taps) {
  const intervals = taps.slice(1).map((time, i) => time - taps[i]).filter(ms => ms >= 195 && ms <= 3050).sort((a, b) => a - b);
  if (!intervals.length) return null;
  const middle = intervals[Math.floor((intervals.length - 1) / 2)];
  const close = intervals.filter(ms => Math.abs(ms - middle) <= middle * .23);
  return clamp(Math.round(60000 * close.length / close.reduce((sum, ms) => sum + ms, 0)), 20, 300);
}
export function progression(config, elapsed) {
  const warm = config.mode === 'Warmup';
  const duration = warm ? config.stages * config.stageDuration : config.duration;
  const stage = Math.min(config.stages, 1 + Math.floor(elapsed / config.stageDuration));
  const fraction = warm ? (stage - 1) / Math.max(1, config.stages - 1) : Math.min(1, elapsed / duration);
  return {
    stage,
    duration,
    complete: elapsed >= duration,
    bpm: Math.round(config.start + (config.end - config.start) * fraction)
  };
}
export const demoPresets = [['Slow 4/4', 60, 4, 1], ['Fast 7/4', 150, 7, 1], ['Cajón 8/4', 95, 8, 1], ['Subdivision Practice', 80, 4, 4], ['Polyrhythm Practice', 75, 4, 3]].map(([name, bpm, beats, division], i) => ({
  id: 'demo-' + i,
  name,
  settings: {
    ...structuredClone(defaults),
    bpm,
    beats,
    division,
    crossRhythm: i === 4,
    accents: Array.from({
      length: beats
    }, (_, b) => b === 0 || i === 2 && b === 4 ? 2 : 1)
  }
}));

// Triplets give twelve equal slots per four-beat bar. Three evenly spaced
// counterpulses occupy slots 0, 4 and 8, against beats at 0, 3, 6 and 9.
export function audiblePulse(index, settings) {
  const {
    beat,
    sub
  } = position(index, settings);
  if (isSilentBar(index, settings)) return null;
  const accent = settings.accents[beat] ?? 1;
  if (!sub) return accent ? accent === 2 ? 0 : 1 : null;
  if (settings.crossRhythm && settings.beats === 4 && settings.division === 3 && index % 4 !== 0) return null;
  return 2;
}
