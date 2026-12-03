import assert from 'node:assert/strict';

// Feed the real analyser a predictable stream without requiring a sound card.
export async function installTestMicrophone(context) {
  await context.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const signal = audio.createOscillator();
      const volume = audio.createGain();
      const destination = audio.createMediaStreamDestination();
      signal.frequency.value = 110;
      volume.gain.value = .25;
      signal.connect(volume).connect(destination);
      signal.start();
      await audio.resume();
      window.capturedTrack = destination.stream.getAudioTracks()[0];
      const stop = window.capturedTrack.stop.bind(window.capturedTrack);
      window.capturedTrack.stop = () => { stop(); void audio.close(); };
      return destination.stream;
    };
  });
}

export async function testTuner(browser, url) {
  const page = await browser.newPage();
  try {
    await installTestMicrophone(page);
    await page.goto(url.split('#')[0] + '#tuner');
    await page.locator('[data-start]').waitFor();
    assert.equal(await page.evaluate(() => Boolean(window.capturedTrack)), false);
    await page.locator('[data-start]').click();
    await page.getByRole('button', {
      name: 'Stop tuning'
    }).waitFor();
    await page.locator('[data-ref]').click();
    await page.getByRole('button', {
      name: 'Stop reference tone'
    }).waitFor();
    assert.equal(await page.evaluate(() => window.capturedTrack.readyState), 'ended');
    await page.locator('[data-ref]').click();
    await page.locator('[data-preset]').selectOption('Drop D');
    await page.reload();
    assert.equal(await page.locator('[data-preset]').inputValue(), 'Drop D');
    await page.locator('[data-start]').click();
    await page.getByRole('button', {
      name: 'Stop tuning'
    }).waitFor();
    await page.evaluate(() => {
      location.hash = 'home';
    });
    await page.waitForFunction(() => window.capturedTrack.readyState === 'ended');
  } finally {
    await page.close();
  }
}
