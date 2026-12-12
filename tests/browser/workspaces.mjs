import {repertoire} from '../../src/music/repertoire/library.js';
import {testStudioAudio} from './studio-audio.mjs';
import {demoScore, makePart} from '../../src/music/model/score.js';
import {deflateSync} from 'node:zlib';
import {writeFile} from 'node:fs/promises';
// Exercise the production artifact under a Pages-style repository prefix.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep, join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { testTuner, installTestMicrophone } from './tuner.mjs';
import { testMIDI } from './midi.mjs';
const root = resolve('dist');
const prefix = '/motifetti/';
const engine = {chromium, firefox, webkit}[process.env.MOTIFETTI_BROWSER ?? 'chromium'];
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
};
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = resolve(root, pathname.slice(prefix.length) || 'index.html');
  if (!pathname.startsWith(prefix) || !file.startsWith(root + sep)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': types[extname(file)] || 'application/octet-stream'
    }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
let browser;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await engine.launch(engine === firefox ? {
    firefoxUserPrefs: {'media.autoplay.default':0,'media.autoplay.block-webaudio':false}
  } : {});
  const context = await browser.newContext({
    viewport: {
      width: 1360,
      height: 900
    }
  });
  await installTestMicrophone(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  const screenshots = engine === chromium ? 'test-results/screenshots' : 'test-results/' + engine.name();
  await mkdir(screenshots, {
    recursive: true
  });
  const screenshot = name => page.screenshot({
    path: join(screenshots, name + '.png'),
    fullPage: true
  });
  await page.goto(origin + prefix);
  await page.locator('.cards a').first().waitFor();
  await screenshot('dashboard');
  const render = await page.evaluate(async () => {
    const moduleUrl = [...performance.getEntriesByType('resource')].find(entry =>
      entry.name.endsWith('/src/app/app.js'))?.name;
    if (!moduleUrl) return null;
    const {click} = await import(new URL('../modules/metronome/scheduler.js', moduleUrl));
    const {audiblePulse, stepSeconds, defaults} = await import(new URL('../modules/metronome/rhythm.js', moduleUrl));
    const audio = new OfflineAudioContext(1, 48000 * 5, 48000);
    const settings = {...defaults, division: 2, bpm: 120, swing:60, silentEvery:2};
    const expected = [];
    let at = .1;
    for (let index = 0; index < 16; index++) {
      const role = audiblePulse(index, settings);
      if (role !== null) {
        click(audio, at, settings.voices[role], settings.volume, role);
        expected.push(at);
      }
      at += stepSeconds(settings, index);
    }
    const samples = (await audio.startRendering()).getChannelData(0);
    const hits = [];
    let last = -48000;
    for(let i = 0; i < samples.length; i++) {
      if (Math.abs(samples[i]) > .001 && i - last > 4800) {
        hits.push(i / 48000);
        last = i;
      }
    }
    return {hits, expected};
  });
  if (render) {
    assert.equal(render.hits.length, render.expected.length);
    render.hits.forEach((hit, index) => assert.ok(Math.abs(hit - render.expected[index]) < .005));
  }
  const offline = await browser.newContext();
  try {
    await installTestMicrophone(offline);
    const cachedPage = await offline.newPage();
    await cachedPage.goto(origin + prefix);
    await cachedPage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await offline.setOffline(true);
    await cachedPage.close();
    const reopened = await offline.newPage();
    await reopened.goto(origin + prefix + '#metronome');
    await reopened.locator('#m-bpm').waitFor();
    await reopened.getByRole('navigation').getByText('Guitar Tuner').click();
    await reopened.locator('[data-start]').waitFor();
    await reopened.locator('[data-start]').click();
    try {
      await reopened.waitForFunction(() => document.querySelector('[data-note]')?.textContent === 'A2', undefined, {timeout:6000});
    } catch (error) {
      throw new Error('Offline tuner: '+await reopened.locator('[data-status]').textContent(), {cause:error});
    }
  } finally {
    await offline.close();
  }
  await page.locator('nav [href="#metronome"]').click();
  await page.locator('#m-play').click();
  await page.getByText('Playing', {
    exact: true
  }).waitFor();
  await page.locator('#m-bpm').fill('136');
  await page.locator('#m-bpm').press('Tab');
  await page.getByRole('button',{name:'6/8',exact:true}).click();
  await page.locator('#m-pulse').selectOption('dotted');
  assert.match(await page.locator('#m-meter').textContent(), /Dotted quarter/);
  await page.locator('#m-pulse').selectOption('unit');
  await page.getByRole('button',{name:'7/8',exact:true}).click();
  await page.locator('#m-group').selectOption('2+2+3');
  assert.equal(await page.locator('#m-beats [data-accent="2"]').count(), 3);
  assert.equal(await page.locator('#m-unit').inputValue(), '8');
  await page.locator('#m-div').selectOption('2');
  await page.locator('#m-swing').selectOption('60');
  await page.locator('#m-gap').selectOption('2');
  await page.locator('#m-count').selectOption('7');
  assert.equal(await page.locator('#m-beats button').count(), 7);
  await page.locator('#m-stop').click();
  await page.locator('#m-name').fill('Browser rehearsal');
  await page.getByRole('button', {
    name: 'Create',
    exact: true
  }).click();
  await page.waitForFunction(() => document.querySelector('#m-list').selectedOptions[0]?.text === 'Browser rehearsal');
  await page.reload();
  await page.locator('#m-list').selectOption({
    label: 'Browser rehearsal'
  });
  await page.getByRole('button', {
    name: 'Play preset',
    exact: true
  }).click();
  assert.equal(await page.locator('#m-bpm').inputValue(), '136');
  await page.locator('#m-stop').click();
  await page.locator('#m-session').click();
  await page.getByText('Pause session', {
    exact: true
  }).click();
  await page.getByText('Resume session', {
    exact: true
  }).click();
  await page.locator('#m-stop').click();
  await screenshot('metronome');
  await page.locator('nav [href="#tuner"]').click();
  await page.locator('[data-mode]').selectOption('Chromatic');
  await page.getByRole('button', {
    name: 'Start tuning'
  }).click();
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent === 'A2', undefined, {
    timeout: 15000
  });
  await page.locator('[data-mode]').selectOption('Automatic');
  await page.locator('[data-tolerance]').selectOption('2');
  await page.getByText('1 of 6 strings checked', {exact:true}).waitFor();
  await page.getByRole('button',{name:'Reset checkmarks'}).click();
  await screenshot('tuner');
  await page.getByRole('button', {
    name: 'Stop tuning'
  }).click();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Permission denied', 'NotAllowedError');
    };
  });
  await page.getByRole('button', {
    name: 'Start tuning'
  }).click();
  await page.getByText(/Microphone access was denied/i).waitFor();
  for (const [width, height] of [[320,568], [390,844], [844,390], [768,1024], [1024,768], [1440,900]]) {
    await page.setViewportSize({width, height});
    for (const route of ['home','metronome','tuner','notation']) {
      await page.locator('nav [href="#' + route + '"]').click();
      await page.locator({home:'.cards', metronome:'.m-dial', tuner:'.tn-screen', notation:'.tab-engraving svg'}[route]).first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        route + ' overflows at ' + width + 'px');
      await screenshot(route + '-' + width);
    }
  }
  assert.deepEqual(errors, []);
  const scorePage = await context.newPage();
  await scorePage.goto(origin + prefix + '#notation');
  await scorePage.getByRole('button',{name:'New',exact:true}).click();
  await scorePage.locator('.score-surface').focus();
  await scorePage.keyboard.press('G');
  await scorePage.locator('.score-event').waitFor();
  await scorePage.getByRole('button',{name:'Undo', exact:true}).click();
  assert.equal(await scorePage.locator('.score-event').count(), 0);
  scorePage.once('dialog', dialog=>dialog.accept());
  await scorePage.getByRole('button',{name:'Open example'}).click();
  await scorePage.locator('.score-title').getByText('First light').waitFor();
  assert.equal(await scorePage.locator('.score-event').count(), 7);
  await scorePage.getByRole('button',{name:'Save',exact:true}).click();
  await scorePage.getByText('Saved on this device').waitFor();
  await scorePage.reload();
  await scorePage.getByRole('button',{name:'Edit notation',exact:true}).click();
  await scorePage.locator('[data-field=library]').selectOption({label:'First light'});
  await scorePage.getByRole('button',{name:'Open',exact:true}).click();
  await scorePage.getByRole('button',{name:'Play',exact:true}).click();
  await scorePage.locator('.score-event.sounding').first().waitFor();
  await scorePage.getByRole('button',{name:'Stop',exact:true}).click();
  await scorePage.locator('[data-field=view]').selectOption('roll');
  assert.equal(await scorePage.locator('.score-roll button').count(), 8);
  await scorePage.locator('[data-field=view]').selectOption('page');
  await scorePage.locator('.score-event [data-pitch]').nth(1).click();
  await scorePage.locator('.score-event [data-pitch]').nth(2).click({modifiers:['Shift']});
  assert.equal(await scorePage.locator('.score-event.selected').count(),2);
  await scorePage.getByRole('button',{name:'Copy',exact:true}).click();
  await scorePage.getByText('2 events copied').waitFor();
  await scorePage.getByRole('button',{name:'Cut',exact:true}).click();
  assert.equal(await scorePage.locator('.score-event').count(),5);
  await scorePage.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await scorePage.locator('.score-event').count(),7);
  await scorePage.getByText('Layout and measure markings').click();
  await scorePage.locator('[data-field=rehearsal]').fill('A');
  await scorePage.locator('[data-field=rehearsal]').press('Tab');
  await scorePage.locator('[data-field=breakBefore]').selectOption('page');
  assert.equal(await scorePage.locator('.score-system.page-break').count(),1);
  await scorePage.getByText('Part and mixer').click();
  await scorePage.locator('[data-field=group]').selectOption('A');
  await scorePage.locator('[data-field=effect]').selectOption('echo');
  await scorePage.getByRole('button',{name:'Play',exact:true}).click();
  await scorePage.locator('.score-event.sounding').first().waitFor();
  await scorePage.getByRole('button',{name:'Stop',exact:true}).click();
  await scorePage.evaluate(()=>document.fonts.ready);
  assert.ok(await scorePage.evaluate(()=>document.fonts.check('36px Bravura', '\uE050')));
  await scorePage.screenshot({path:join(screenshots,'notation-example.png'),fullPage:true});
  if (engine === chromium) {
    const printed = await scorePage.pdf({format:'A4',path:'test-results/sheet-music-a4.pdf'});
    assert.equal(printed.subarray(0,4).toString(),'%PDF');
    assert.ok((printed.toString().match(/\/Type \/Page\b/g) ?? []).length >= 2);
    await scorePage.pdf({format:'Letter',path:'test-results/sheet-music-letter.pdf'});
  }
  await scorePage.getByRole('button',{name:'Save',exact:true}).click();
  await scorePage.getByText('Saved on this device').waitFor();
  for(const [format,extension] of [['musicxml','.musicxml'],['mxl','.mxl'],['smf','.mid']]) {
    await scorePage.locator('[data-field=exportFormat]').selectOption(format);
    scorePage.once('dialog',dialog=>dialog.accept());
    const downloaded=scorePage.waitForEvent('download');
    await scorePage.getByRole('button',{name:'Download',exact:true}).click();
    const file=await downloaded;
    assert.ok(file.suggestedFilename().endsWith(extension));
    const payload=await readFile(await file.path());
    if(format==='musicxml') await writeFile('test-results/notation-export.musicxml',payload);
    await scorePage.locator('[data-field=file]').setInputFiles({name:'fixture'+extension,mimeType:'application/octet-stream',buffer:payload});
    await scorePage.locator('.score-event').first().waitFor();
    assert.ok(await scorePage.locator('.score-event').count()>=7);
    await scorePage.getByRole('button',{name:'Save',exact:true}).click();
    await scorePage.getByText('Saved on this device').waitFor();
  }
  const ovex=deflateSync(`<Score version="5.99"><Titles><Title line-1="Native Overture test"/></Titles>
    <Tracks><Track number="0" name="Piano"><Staff clef="0"/></Track></Tracks>
    <Measures><Measure number="0"><Meter topNum="4" botNum="4" barClocks="1920"/></Measure></Measures>
    <TrackData><Track number="0"><TrkBar number="0"><Items>
    <Note clock="0" index="3"><Parts><Head pitch="60" sPos="-6" onVelocity="80"/></Parts></Note>
    </Items></TrkBar></Track></TrackData></Score>`);
  await scorePage.locator('[data-field=file]').setInputFiles({name:'fixture.ovex',mimeType:'application/octet-stream',buffer:ovex});
  await scorePage.locator('.score-title').getByText('Native Overture test').waitFor();
  assert.equal(await scorePage.locator('.score-event').count(),1);
  const piano=demoScore();
  const bass=makePart('Lower staff','bass');
  bass.grandStaffOf=piano.parts[0].id;
  piano.parts.push(bass);
  piano.measures[1].clefs={[bass.id]:'bass8vb'};
  piano.parts[0].tuning=[64,59,55,50,45,40];
  Object.assign(piano.measures[2].events.at(-1).pitches[1],{string:1,fret:0});
  await scorePage.getByRole('button',{name:'Save',exact:true}).click();
  await scorePage.getByText('Saved on this device').waitFor();
  await scorePage.locator('[data-field=file]').setInputFiles({name:'piano.motifetti',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'motifetti-score',score:piano}))});
  await scorePage.locator('[data-clef=bass8vb]').first().waitFor();
  await scorePage.getByRole('button',{name:'Save',exact:true}).click();
  await scorePage.getByText('Saved on this device').waitFor();
  await scorePage.locator('[data-field=exportFormat]').selectOption('musicxml');
  scorePage.once('dialog',dialog=>dialog.accept());
  const result=scorePage.waitForEvent('download');
  await scorePage.getByRole('button',{name:'Download',exact:true}).click();
  const xml=await readFile(await (await result).path());
  assert.match(String(xml),/<staves>2<\/staves>/);
  assert.match(String(xml),/<clef-octave-change>-1<\/clef-octave-change>/);
  assert.match(String(xml),/<string>1<\/string><fret>0<\/fret>/);
  await scorePage.locator('[data-field=file]').setInputFiles({name:'piano.musicxml',mimeType:'application/xml',buffer:xml});
  await scorePage.getByText(/Unsupported source markings/).waitFor();
  await scorePage.locator('[data-clef=bass8vb]').first().waitFor();
  await scorePage.close();
  const tabs=await context.newPage();
  await tabs.goto(origin + prefix + '#tab');
  await tabs.getByRole('heading',{name:'Guitar Tabs',exact:true}).waitFor();
  await tabs.locator('.tab-engraving svg').first().waitFor();
  await tabs.getByText('File & library',{exact:true}).click();
  await tabs.getByRole('button',{name:'New tab',exact:true}).click();
  await tabs.getByText('File & library',{exact:true}).click();
  const arrangement=tabs.getByRole('region',{name:'Arrangement and mixer'});
  await arrangement.getByRole('button',{name:'Guitar · standard · Measure 1',exact:true}).waitFor();
  await tabs.getByRole('button',{name:'Inspector',exact:true}).click();
  await tabs.getByRole('button',{name:'Inspector',exact:true,expanded:false}).waitFor();
  await tabs.getByRole('button',{name:'Inspector',exact:true}).click();
  await tabs.getByRole('button',{name:'Next event, string 6',exact:true}).click();
  await tabs.locator('[data-field=tabFret]').fill('3');
  await tabs.getByRole('button',{name:'Set fret',exact:true}).click();
  await tabs.getByRole('button',{name:'Event 1, string 6, fret 3',exact:true}).waitFor();
  await tabs.getByRole('button',{name:'Event 1, string 5, empty',exact:true}).click();
  await tabs.locator('[data-field=tabFret]').fill('2');
  await tabs.locator('[data-field=tabFret]').press('Enter');
  await tabs.getByRole('button',{name:'Event 1, string 5, fret 2',exact:true}).waitFor();
  await tabs.getByText('Guitar techniques',{exact:true}).click();
  await tabs.locator('[data-field=guitarSound]').selectOption('drive');
  await tabs.getByLabel('Palm mute',{exact:true}).check();
  await tabs.locator('[data-field=tech-bend]').fill('2');
  await tabs.locator('[data-field=tech-bend]').press('Tab');
  await tabs.locator('[data-field=tech-vibrato]').selectOption('wide');
  assert.match(await tabs.locator('.tab-position title').first().textContent(),/P.M. bend 2 vib./);

  await tabs.getByRole('button',{name:'Score',exact:true}).click();
  assert.equal(await tabs.locator('.score-event [data-pitch]').count(),2);
  await tabs.getByRole('button',{name:'Tab',exact:true}).click();
  await tabs.locator('[data-field=newInstrument]').selectOption('bass5');
  await tabs.getByRole('button',{name:'Add instrument',exact:true}).click();
  assert.equal(await tabs.locator('.tab-measure [data-string-line]').count(),5);
  await tabs.locator('[data-field=part]').selectOption({label:'Guitar · standard'});
  await tabs.getByRole('button',{name:'Play',exact:true}).click();
  await tabs.locator('.tab-position.sounding').first().waitFor();
  await tabs.getByRole('button',{name:'Stop',exact:true}).click();
  await tabs.getByRole('button',{name:'Save',exact:true}).click();
  await tabs.getByText('Saved on this device').waitFor();
  await tabs.goto(origin + prefix + '#notation');
  await tabs.getByRole('button',{name:'Edit notation',exact:true}).click();
  await tabs.locator('[data-field=library]').selectOption({label:'Untitled tab'});
  await tabs.getByRole('button',{name:'Open',exact:true}).click();
  assert.equal(await tabs.locator('.score-event [data-pitch]').count(),2);
  await tabs.setViewportSize({width:390,height:844});
  await tabs.locator('[data-field=view]').selectOption('tab');
  assert.ok(await tabs.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await tabs.locator('[data-field=exportFormat]').selectOption('guitar-pro');
  tabs.once('dialog',dialog=>dialog.accept());
  const gpDownload=tabs.waitForEvent('download');
  await tabs.getByRole('button',{name:'Download',exact:true}).click();
  const gpFile=await gpDownload;
  assert.ok(gpFile.suggestedFilename().endsWith('.gp'));
  const gpBytes=await readFile(await gpFile.path());
  await tabs.locator('[data-field=file]').setInputFiles({name:'roundtrip.gp',mimeType:'application/octet-stream',buffer:gpBytes});
  await tabs.getByText('♪ alphaTab.net',{exact:true}).waitFor();
  assert.match(await tabs.locator('.tab-position title').first().textContent(),/P.M. bend 2 vib./);
  await tabs.getByRole('button',{name:'Event 1, string 6, fret 3',exact:true}).waitFor();
  await tabs.screenshot({path:join(screenshots,'guitar-tabs.png'),fullPage:true});
  await tabs.close();
  const lilyPage=await context.newPage();
  await lilyPage.goto(origin + prefix + '#notation');
  const lily=String.raw`\version "2.24.0"
\header { title = "LilyPond browser score" }
\relative c' { c4 d e f | g1 }`;
  await lilyPage.locator('[data-field=file]').setInputFiles({
    name:'test.ly',mimeType:'text/plain',buffer:Buffer.from(lily)
  });
  await lilyPage.getByText('LilyPond score imported',{exact:true}).waitFor();
  await lilyPage.getByRole('button',{name:'Edit notation',exact:true}).click();
  const source=lilyPage.locator('[data-field=lilySource]');
  assert.equal(await source.inputValue(),lily);
  assert.equal(await lilyPage.locator('.score-event [data-pitch]').count(),5);
  const removed=lily.replace('c4 d e f','c4 d <e g> f');
  await source.fill(removed);
  await lilyPage.getByRole('button',{name:'Play source',exact:true}).click();
  await lilyPage.locator('.score-event.sounding').first().waitFor();
  await lilyPage.getByRole('button',{name:'Stop',exact:true}).click();
  assert.equal(await lilyPage.locator('.score-event [data-pitch]').count(),6);
  await source.fill(String.raw`{ c'4 \unsupported }`);
  await lilyPage.getByRole('button',{name:'Apply to score',exact:true}).click();
  await lilyPage.locator('.lily-status').getByText(/Line 1.*unsupported/).waitFor();
  assert.equal(await lilyPage.locator('.score-event [data-pitch]').count(),6);
  await source.fill(removed);
  await lilyPage.getByRole('button',{name:'Save',exact:true}).click();
  await lilyPage.getByText('Saved on this device',{exact:true}).waitFor();
  await lilyPage.reload();
  await lilyPage.getByRole('button',{name:'Edit notation',exact:true}).click();
  await lilyPage.locator('[data-field=library]').selectOption({label:'LilyPond browser score'});
  await lilyPage.getByRole('button',{name:'Open',exact:true}).click();
  await lilyPage.getByRole('button',{name:'Edit LilyPond',exact:true}).click();
  assert.equal(await source.inputValue(),removed);
  const lyDownload=lilyPage.waitForEvent('download');
  await lilyPage.getByRole('button',{name:'Download .ly',exact:true}).click();
  assert.equal(String(await readFile(await (await lyDownload).path())),removed);
  for(const width of [820,390]) {
    await lilyPage.setViewportSize({width,height:844});
    assert.ok(await lilyPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await lilyPage.screenshot({path:join(screenshots,'lilypond-phone.png'),fullPage:true});
  await lilyPage.close();
  console.log('LilyPond source editing, playback, diagnostic recovery, save, export and compact layout passed.');
  const guitarDesk=await context.newPage();
  await guitarDesk.goto(origin + prefix + '#tab');
  await guitarDesk.addInitScript(()=>{
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(target,...args) {
      if(target instanceof AudioDestinationNode) {
        const meter=this.context.createAnalyser();
        connect.call(this,meter);
        window.guitarMeter=meter;
      }
      return connect.call(this,target,...args);
    };
  });
  await guitarDesk.reload();
  await guitarDesk.getByRole('button',{name:'Score + tab',exact:true,pressed:true}).waitFor();
  await guitarDesk.locator('.tab-engraving svg').first().waitFor();
  await guitarDesk.getByRole('button',{name:'Play',exact:true}).click();
  await guitarDesk.waitForFunction(()=>{
    if(!window.guitarMeter) return false;
    const samples=new Float32Array(window.guitarMeter.fftSize);
    window.guitarMeter.getFloatTimeDomainData(samples);
    return samples.some(sample=>Math.abs(sample)>.003);
  });
  await guitarDesk.waitForFunction(()=>+document.querySelector('[data-field=seek]').value>.2);
  await guitarDesk.locator('.at-cursor-beat').waitFor();
  await guitarDesk.getByRole('button',{name:'Pause',exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Play',exact:true}).waitFor();
  await guitarDesk.getByRole('button',{name:'Stop',exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Tab',exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Edit notation',exact:true}).click();
  const grid=guitarDesk.getByRole('region',{name:'Arrangement and mixer'});
  const secondBar=grid.getByRole('button',{name:'Guitar · standard · Measure 2',exact:true});
  await secondBar.click();
  assert.equal(await secondBar.getAttribute('aria-pressed'),'true');
  assert.match(await guitarDesk.locator('.tab-measure[data-active=true]').getAttribute('aria-label'),/Measure 2/);
  assert.ok(await guitarDesk.locator('.compact-system').count()>=1);
  assert.ok((await guitarDesk.locator('.compact-system').first().boundingBox()).height<150);
  const mute=grid.getByRole('button',{name:'Mute Guitar · standard',exact:true});
  await mute.click();
  assert.equal(await mute.getAttribute('aria-pressed'),'true');
  await mute.click();
  await guitarDesk.getByRole('button',{name:'Event 1, string 1, fret 0',exact:true}).click();
  await guitarDesk.locator('[data-field=tabFret]').press('Alt+ArrowDown');
  await guitarDesk.locator('.tab-position[aria-pressed=true][data-tab-string="2"]').waitFor();
  await guitarDesk.getByRole('button',{name:'Quarter note duration',exact:true}).click();
  assert.match(await guitarDesk.locator('.tab-measure[data-active=true] .tab-event[aria-pressed=true]').getAttribute('aria-label'),/Quarter/);
  await guitarDesk.getByRole('button',{name:'Score + tab',exact:true}).click();
  await guitarDesk.locator('.view-combined .tab-position').first().waitFor();
  assert.ok(await guitarDesk.locator('.view-combined').first().evaluate(system=>{
    const staff=system.querySelector('.score-event[data-note-x][data-event]');
    const fret=[...system.querySelectorAll('.tab-position[data-head]')].find(position=>position.dataset.event===staff.dataset.event);
    return fret&&Number(fret.querySelector('.tab-fret').getAttribute('x'))===Number(staff.dataset.noteX);
  }));
  await guitarDesk.locator('.score-event [data-pitch]').first().waitFor();
  await guitarDesk.screenshot({path:join(screenshots,'guitar-workspace.png'),fullPage:true});
  await guitarDesk.setViewportSize({width:820,height:900});
  assert.ok(await guitarDesk.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await guitarDesk.setViewportSize({width:390,height:844});
  assert.ok(await guitarDesk.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await guitarDesk.getByRole('button',{name:'Inspector',exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Edit tools',exact:true,expanded:false}).waitFor();
  await guitarDesk.getByRole('button',{name:'Edit tools',exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Inspector',exact:true,expanded:false}).waitFor();
  await guitarDesk.screenshot({path:join(screenshots,'guitar-workspace-phone.png'),fullPage:true});
  await guitarDesk.getByText('File & library',{exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Use current score as example',exact:true}).click();
  await guitarDesk.getByText('Open example will load Open strings on this device.',{exact:true}).waitFor();
  await guitarDesk.reload();
  await guitarDesk.getByRole('button',{name:'Open example',exact:true}).click();
  await guitarDesk.getByText('Saved on this device',{exact:true}).waitFor();
  assert.equal(await guitarDesk.locator('.score-title').textContent(),'Open strings');
  await guitarDesk.locator('.tab-engraving svg').first().waitFor();
  await guitarDesk.getByText('File & library',{exact:true}).click();
  await guitarDesk.getByRole('button',{name:'Restore built-in example',exact:true}).click();
  await guitarDesk.getByText('Built-in guitar example restored.',{exact:true}).waitFor();
  await guitarDesk.close();
  console.log('Guitar workspace arrangement, mixer, combined view and responsive panels passed.');
  const music=await browser.newPage();
  music.on('dialog',dialog=>dialog.accept());
  for(const [route,width] of [['tab',390],['notation',820],['studio',1360]]) {
    await music.setViewportSize({width,height:900});
    await music.goto(origin+prefix+'#'+route);
    const picker=music.getByRole('button',{name:'Built-in music'});
    await picker.click();
    const search=music.getByRole('searchbox',{name:'Search songs'});
    await search.fill('frere');
    assert.equal(await music.locator('.library-piece:visible').count(),1);
    await search.press('Escape');
    if(await search.isVisible()) await search.press('Escape');
    for(const {id,title} of repertoire) {
      await picker.click();
      const shelf=music.getByRole('dialog',{name:'Built-in music'});
      await shelf.locator('[data-piece="'+id+'"]').click();
      if(route==='studio') assert.equal(await music.locator('input[name=title]').inputValue(),title);
      else {
        assert.equal(await music.locator('.score-title').textContent(),title);
        await music.locator('.tab-engraving svg').first().waitFor();
      }
      assert.ok(await music.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
  }
  await music.close();
  console.log('All built-in arrangements opened in Guitar Tabs, Sheet Music and Studio.');
  await testTuner(browser, origin + prefix);
  await testStudioAudio(browser,origin+prefix);
  await testMIDI(browser,origin+prefix,screenshots);
  console.log('MIDI Studio editing, virtual MIDI recording/routing, file exchange, persistence and responsive layout passed.');
  console.log('Production subpath, offline tools, metronome, synthetic input and tuner permissions, notation entry and persistence, playback, print and responsive layout passed.');
} finally {
  await browser?.close();
  server.close();
}
