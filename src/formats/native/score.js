import {validateScore, editableScore} from '../../music/model/score.js';

export function readNativeScore(text) {
  const file = JSON.parse(text);
  if (file?.format !== 'motifetti-score') throw new Error('Choose a Motifetti score file.');
  const score = file.score?.schemaVersion === 1 && file.score.parts?.length === 0
    ? {...editableScore(), ...file.score, schemaVersion: 2, parts: editableScore().parts}
    : file.score;
  return validateScore(score);
}

export const nativeScore = {
  id: 'motifetti-score',
  async probe(file) {
    try { return JSON.parse(await file.text())?.format === this.id; }
    catch { return false; }
  },
  async import(file) { return readNativeScore(await file.text()); },
  export(score) {
    validateScore(score);
    return new Blob([JSON.stringify({format:this.id,score},null,2)],{type:'application/json'});
  }
};
