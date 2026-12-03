// Exercise the production artifact under a Pages-style repository prefix.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve, extname, sep, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { testTuner } from './tuner.mjs';
const root = resolve('dist');
const prefix = '/motifetti/';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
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
function guitarA() {
  const rate = 48000;
  const samples = rate * 3;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * 110 * i / rate)), 44 + i * 2);
  return wav;
}
const tmp = await mkdtemp(join(tmpdir(), 'motifetti-test-'));
let browser;
try {
  const fixture = join(tmp, 'A2.wav');
  await writeFile(fixture, guitarA());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + fixture]
  });
  const context = await browser.newContext({
    viewport: {
      width: 1360,
      height: 900
    },
    permissions: ['microphone']
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  const screenshots = 'test-results/screenshots';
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
  await page.locator('nav [href="#metronome"]').click();
  await page.locator('#m-play').click();
  await page.getByText('Playing', {
    exact: true
  }).waitFor();
  await page.locator('#m-bpm').fill('136');
  await page.locator('#m-bpm').press('Tab');
  await page.getByRole('button',{name:'6/8',exact:true}).click();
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
    for (const route of ['home','metronome','tuner']) {
      await page.locator('nav [href="#' + route + '"]').click();
      await page.locator({home:'.cards', metronome:'.m-dial', tuner:'.tn-screen'}[route]).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        route + ' overflows at ' + width + 'px');
      await screenshot(route + '-' + width);
    }
  }
  assert.deepEqual(errors, []);
  await testTuner(browser, origin + prefix);
  console.log('Production subpath, navigation, metronome, practice, persistence, live tuner pipeline, denial and mobile layout passed.');
} finally {
  await browser?.close();
  server.close();
  await rm(tmp, {
    recursive: true,
    force: true
  });
}
