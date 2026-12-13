import {songbookLyrics} from './songbook.js';
import {repertoire,repertoireScore} from '../../music/repertoire/library.js';
import {eventDuration,timeNumber,midiPitch} from '../../music/model/score.js';
import {project,track,clip,note,validate,PPQ} from './model.js';

export function repertoireProject(id) {
  const score = repertoireScore(id);
  const piece=repertoire.find(entry=>entry.id===id);
  const song = project();
  song.title = score.metadata.title;
  song.tempos[0].microseconds = Math.round(6e7/score.bpm);
  song.tracks = score.parts.map((part,index)=>{
    const lane = track(part.name,index);
    lane.program = part.name==='Melody guide' ? piece.program : 24;
    lane.gain = part.name==='Melody guide' ? .54 : .68;
    lane.pan = part.name==='Melody guide' ? .08 : -.12;
    lane.clips = score.measures.map((bar,i)=>{
      const entries = bar.events.filter(entry=>entry.partId===part.id);
      const label = bar.rehearsal || entries.map(entry=>entry.chordSymbol).filter(Boolean).join(' · ') || part.name;
      const region = clip(label,i*4*PPQ,4*PPQ);
      if(bar.rehearsal && index===0) region.section=true;
      let start = 0;
      for(const entry of entries) {
        const length = PPQ*4*timeNumber(eventDuration(entry));
        for(const pitch of entry.pitches) region.notes.push(note(midiPitch(pitch),start,length,entry.velocity));
        start += length;
      }
      return region;
    });
    return lane;
  });
  const bass = track('Upright bass',song.tracks.length);
  bass.program = 32;
  bass.gain = .44;
  const shaker = track('Soft shaker',9);
  shaker.gain = .29;
  shaker.pan = .22;
  for(const [i,guitar] of song.tracks.at(-1).clips.entries()) {
    if(i<(id==='mountains'?1:2)) continue; // Let the guitar alone give the singers their cue.
    const ending = i===score.measures.length-1;
    const line = clip(guitar.name,guitar.start,guitar.length);
    for(const beat of ending ? [0] : [0,2]) {
      const root = Math.min(...guitar.notes.filter(n=>n.start===beat*PPQ).map(n=>n.pitch));
      line.notes.push(note(root-12,beat*PPQ,ending ? 4*PPQ : 1.5*PPQ,beat ? 61 : 72));
    }
    bass.clips.push(line);
    if(ending || i===score.measures.length-2 && id!=='mountains') continue;
    const pulse = clip(guitar.name,guitar.start,guitar.length);
    for(const beat of [0,1,2,3]) pulse.notes.push(note(70,beat*PPQ,PPQ/4,beat%2 ? 62 : 44));
    if(i>=9 && i%2===0) pulse.notes.push(note(70,3.5*PPQ,PPQ/8,40));
    shaker.clips.push(pulse);
  }
  song.tracks.push(bass,shaker);
  song.lyrics=songbookLyrics(id,song.tracks[0].clips);
  if(id==='mountains') song.lyricCredit='Motifetti 原创跟唱词';
  return validate(song);
}
