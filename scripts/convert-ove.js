import {spawn} from 'node:child_process';
import {parse, resolve} from 'node:path';
import {access, stat} from 'node:fs/promises';

const [file, destination] = process.argv.slice(2);
if (!file || !/\.(ove|scw)$/i.test(file)) {
  console.error('Usage: npm run convert:ove -- score.ove [score.musicxml]');
  process.exit(2);
}
const input=resolve(file);
const info=parse(input);
const output=resolve(destination ?? resolve(info.dir,info.name+'.musicxml'));
if (!/\.(musicxml|xml)$/i.test(output)) throw new Error('Use a MusicXML output extension.');
await access(input);
try {
  await access(output);
  throw new Error('The output already exists. Choose a new filename.');
} catch (error) {
  if (error.code!=='ENOENT') throw error;
}
const command=process.env.MOTIFETTI_MUSESCORE || 'musescore';
await new Promise((resolve,reject)=>{
  const child=spawn(command,['-o',output,input],{stdio:'inherit'});
  child.once('error',reject);
  child.once('exit',code=>code===0?resolve():reject(new Error('MuseScore conversion failed.')));
});
if(!(await stat(output)).size) throw new Error('MuseScore wrote an empty score.');
console.log(output);
