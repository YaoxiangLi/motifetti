import {createHash} from 'node:crypto';
import {cp, readFile, readdir, rm, mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const dist = new URL('../dist/', import.meta.url);
if (process.argv.includes('--static')) {
  await rm(dist, {recursive: true, force: true});
  await mkdir(dist);
  for (const path of ['index.html', 'public', 'src']) {
    await cp(new URL('../' + path, import.meta.url), new URL(path === 'public' ? './' : path, dist), {recursive: true});
  }
}
const files = (await readdir(dist, {recursive: true, withFileTypes: true}))
  .filter(file => file.isFile())
  .map(file => join(file.parentPath ?? file.path, file.name).slice(dist.pathname.length))
  .filter(file => file !== 'sw.js' && !file.startsWith('.'))
  .sort();
if (!files.includes('index.html') || !files.includes('manifest.webmanifest')) {
  throw new Error('Build the application before generating the offline worker.');
}
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file + '\0');
  hash.update(await readFile(new URL(file, dist)));
}
const worker = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');
hash.update(worker);
const release = hash.digest('hex').slice(0, 20);
await writeFile(new URL('sw.js', dist), 'const RELEASE = ' + JSON.stringify(release) +
  ';\nconst ASSETS = ' + JSON.stringify(files) + ';\n' + worker);
console.log('Prepared offline release ' + release + ' with ' + files.length + ' assets.');
