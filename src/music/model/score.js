// Durations are fractions of a whole note. Pitch spelling belongs to each note.
export function duration(numerator, denominator) {
  if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator < 1) {
    throw new RangeError('A duration requires a nonnegative integer and a positive denominator.');
  }
  let a = numerator,
    b = denominator;
  while (b) [a, b] = [b, a % b];
  return {
    numerator: numerator / a,
    denominator: denominator / a
  };
}
export function newScore(title = '') {
  return {
    schemaVersion: 1,
    metadata: {
      title,
      composers: []
    },
    parts: [],
    tempoChanges: [],
    layout: {},
    sourceExtensions: {}
  };
}
