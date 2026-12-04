import {FormatRegistry} from './registry.js';
import {nativeScore} from './native/score.js';
import {musicXML,compressedMusicXML} from './musicxml.js';
import {smf,smf0} from './midi.js';
import {guitarPro, originalGuitarPro} from './guitar-pro.js';
import {ovex} from './overture.js';
import {lilyPond} from './lilypond/index.js';

export const formats=new FormatRegistry();
for(const adapter of [nativeScore,musicXML,compressedMusicXML,smf,smf0,ovex,guitarPro,lilyPond]) formats.register(adapter);

export const exporting=new Map([
  [nativeScore.id,{adapter:nativeScore,label:'Motifetti score',extension:'.motifetti'}],
  [musicXML.id,{adapter:musicXML,label:'MusicXML 4.0',warning:'MusicXML export preserves supported notation. Motifetti mixer, detailed layout, and source-only markings may differ.'}],
  [compressedMusicXML.id,{adapter:compressedMusicXML,label:'Compressed MusicXML',warning:'MusicXML export preserves supported notation. Motifetti mixer, detailed layout, and source-only markings may differ.'}],
  [smf.id,{adapter:smf,label:'MIDI format 1',warning:'MIDI preserves performance events. Written spelling, engraving, and repeat notation are lost.'}],
  [smf0.id,{adapter:smf0,label:'MIDI format 0',warning:'MIDI format 0 merges tracks. Written spelling, engraving, and repeat notation are lost.'}],
  [lilyPond.id,{adapter:lilyPond,label:'LilyPond source (.ly)',warning:'Generated LilyPond covers supported staff notation. Project-only settings and advanced notation may be omitted.'}],
  [guitarPro.id,{adapter:guitarPro,label:'Guitar Pro 7+ (.gp)',warning:'Guitar Pro export maps the edited score. Some proprietary effects, backing audio and engraving remain available in the original file.'}]
]);

export async function openScoreFile(file) {
  if(file.size>32*1024*1024) throw new Error('Choose a score smaller than 32 MB.');
  if(/\.(ove|scw)$/i.test(file.name)) {
    throw new Error('Open this legacy Overture score in Overture or MuseScore and export it as MusicXML, then import the MusicXML here.');
  }
  const adapter=await formats.detect(file);
  if(!adapter) throw new Error('Choose a Motifetti, MusicXML, MIDI, Guitar Pro, LilyPond, or supported Overture 5 score.');
  return adapter.import(file);
}

export function originalScoreFile(score) {
  const {format,original}=score.sourceExtensions ?? {};
  if(format==='midi' && Array.isArray(original)) return {body:new Uint8Array(original),extension:'.mid'};
  if(format==='musicxml' && typeof original==='string') return {body:original,extension:'.musicxml'};
  if(format==='lilypond' && typeof original==='string') return {body:original,extension:'.ly'};
  if(format==='ovex' && typeof original==='string') return {body:original,extension:'.ovex.xml'};
  return originalGuitarPro(score);
}
