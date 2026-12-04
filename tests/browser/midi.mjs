import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function testMIDI(browser,url,screenshots) {
  const context=await browser.newContext({viewport:{width:1360,height:900}});
  try {
    await context.addInitScript(()=>{
      const input={id:'test-in',state:'connected',name:'Test keyboard'};
      const output={id:'test-out',state:'connected',name:'Test instrument',
        send(bytes,time) {window.sentMIDI.push({bytes:[...bytes],time});},clear() {}};
      window.sentMIDI=[];
      window.playMIDI=data=>input.onmidimessage?.({data});
      Object.defineProperty(navigator,'requestMIDIAccess',{configurable:true,value:async()=>({
        inputs:new Map([[input.id,input]]),outputs:new Map([[output.id,output]])
      })});
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url+'#midi');
    await page.getByRole('heading',{name:'MIDI Studio',exact:true}).waitFor();
    await page.screenshot({path:screenshots+'/midi-studio.png',fullPage:true});
    await page.getByRole('button',{name:'New project',exact:true}).click();
    const button=name=>page.locator('[data-act="'+name+'"]');
    const field=name=>page.locator('[name="'+name+'"]');
    const notes=page.locator('.midi-notes button');
    await button('insert').click();
    await notes.first().waitFor();
    assert.equal(await notes.first().getAttribute('aria-pressed'),'true');
    await field('velocity').fill('118');
    await button('update').click();
    await page.getByRole('button',{name:/velocity 118/}).waitFor();
    const bounds=await notes.first().boundingBox();
    await page.mouse.move(bounds.x+3,bounds.y+9);
    await page.mouse.down();
    await page.mouse.move(bounds.x+bounds.width+3,bounds.y+9,{steps:5});
    await page.mouse.up();
    await page.getByRole('button',{name:/tick 120, velocity 118/}).waitFor();
    await button('undo').click();
    await page.getByRole('button',{name:/tick 0, velocity 118/}).waitFor();
    await button('clip').click();
    assert.equal(await page.locator('[data-clip]').count(),2);
    await button('track').click();
    assert.equal(await page.locator('[data-track]').count(),2);
    await page.getByText('Tempo & meter',{exact:true}).click();
    await field('mapBeat').fill('2');
    await field('bpm').fill('96');
    await button('tempo').click();
    await page.getByRole('button',{name:'2 · 96 BPM',exact:true}).waitFor();
    await page.getByText('MIDI devices & recording',{exact:true}).click();
    await button('connect').click();
    await field('input').selectOption('test-in');
    await field('output').selectOption('test-out');
    await field('recordMode').selectOption('step');
    await button('record').click();
    await page.evaluate(()=>window.playMIDI([0x91,65,105]));
    await page.getByRole('button',{name:/F4 at tick 0, velocity 105/}).waitFor();
    await button('record').click();
    await button('stop').click();
    await button('play').click();
    await page.waitForFunction(()=>window.sentMIDI.some(({bytes})=>bytes[0]===0x91 && bytes[1]===65));
    await button('stop').click();
    assert.ok(await page.evaluate(()=>window.sentMIDI.some(({bytes})=>bytes[0]===0xb1 && bytes[1]===123)));
    await field('output').selectOption('');
    await field('recordMode').selectOption('live');
    await button('record').click();
    await page.evaluate(()=>window.playMIDI([0x91,67,96]));
    await page.evaluate(()=>window.playMIDI([0xb1,1,74]));
    await page.evaluate(()=>window.playMIDI([0x81,67,0]));
    await page.getByRole('button',{name:/G4 at tick/}).waitFor();
    await button('record').click();
    await page.getByText('Projects & MIDI files',{exact:true}).click();
    await field('title').fill('Studio browser project');
    await field('title').press('Tab');
    await button('save').click();
    await page.getByRole('status').filter({hasText:'Project saved on this device.'}).waitFor();
    const downloaded=page.waitForEvent('download');
    await button('smf1').click();
    const bytes=await readFile(await (await downloaded).path());
    assert.equal(bytes.subarray(0,4).toString(),'MThd');
    await field('import').setInputFiles({name:'sequence.mid',mimeType:'audio/midi',buffer:bytes});
    await page.getByRole('status').filter({hasText:'MIDI imported.'}).waitFor();
    await page.reload();
    await page.getByText('Projects & MIDI files',{exact:true}).click();
    await field('library').selectOption({label:'Studio browser project'});
    await button('open').click();
    assert.equal(await field('title').inputValue(),'Studio browser project');
    for(const width of [820,390]) {
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:screenshots+'/midi-studio-'+width+'.png',fullPage:true});
    }
    assert.deepEqual(errors,[]);
  } finally {
    await context.close();
  }
}
