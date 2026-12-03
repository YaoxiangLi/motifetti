import assert from 'node:assert/strict';

// The caller launches Chromium with a WAV-backed capture device.
export async function testTuner(browser, url) {
  const page = await browser.newPage({
    permissions: ['microphone']
  });
  try {
    await page.addInitScript(() => {
      const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        const stream = await capture(constraints);
        window.capturedTrack = stream.getAudioTracks()[0];
        return stream;
      };
    });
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
