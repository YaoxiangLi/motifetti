import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {installTestMicrophone} from './tuner.mjs';

export async function testStudioAudio(browser,url) {
  const ctx=await browser.newContext();
  try {
    await installTestMicrophone(ctx);
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const act=name=>p.locator('[data-act="'+name+'"]'),field=name=>p.locator('[name="'+name+'"]');
    await p.goto(url+'#notation');
    await p.getByRole('button',{name:'Play',exact:true}).click();
    await p.waitForFunction(()=>+document.querySelector('[data-field=seek]').value>.12);
    await p.getByRole('button',{name:'Stop',exact:true}).click();
    await p.getByText('File & library',{exact:true}).click();
    await p.getByRole('button',{name:'Open in Studio',exact:true}).click();
    await p.locator('.studio-region.audio').click();
    assert.equal(await field('title').inputValue(),'First light · Session');
    await act('appendFX').click();
    await field('effectKind').selectOption('compress');await act('appendFX').click();
    await field('effectIndex').selectOption('1');await act('raiseFX').click();
    assert.match(await field('effectIndex').locator('option').first().textContent(),/Compressor/);
    const wav=p.waitForEvent('download');await act('mixdown').click();
    const data=await readFile(await (await wav).path());
    assert.equal(data.toString('ascii',0,4),'RIFF');assert.ok(data.byteLength>20000);
    assert.ok(data.subarray(44).some((v,i)=>i%2===1&&v>2&&v<252));
    await field('audioFile').setInputFiles({name:'Imported practice.wav',mimeType:'audio/wav',buffer:data});
    await p.getByText('Imported practice.wav added to the arrangement.').waitFor();
    await act('analyze').click();await p.getByRole('status').filter({hasText:'Estimated tempo'}).waitFor();
    await act('mic').click();await p.getByRole('button',{name:'Finish take'}).waitFor();
    await p.waitForTimeout(400);await act('mic').click();
    await p.getByRole('status').filter({hasText:/Take .* added/}).waitFor();
    const audioCount=await p.locator('.studio-region.audio').count();assert.equal(audioCount,3);
    await p.getByText('Projects & MIDI files',{exact:true}).click();
    await act('save').click();await p.getByRole('status').filter({hasText:'Project saved'}).waitFor();
    await p.reload();await p.waitForFunction(()=>document.querySelectorAll('.studio-region.audio').length===3);
    await act('generate').click();await act('insertPhrase').click();
    await p.getByRole('button',{name:'Chord progression at beat 1',exact:true}).waitFor();
    for(const width of [390,820,1360]) {
      await p.setViewportSize({width,height:900});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await p.goto(url+'#practice');
    await p.getByRole('heading',{name:'Practice Room'}).waitFor();
    await p.locator('[name=library]').selectOption('Chords');
    await p.locator('[name=inversion]').selectOption('1');assert.equal(await p.locator('.practice-notes').textContent(),'E · G · C');
    await p.getByRole('button',{name:'New exercise'}).click();
    await p.locator('.practice-answers button').first().click();
    await p.getByText(/in 1 attempt on this device/).waitFor();
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
}
