function element(tag,className,text) {
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text) node.textContent=text;
  return node;
}

function control(text,label,pressed) {
  const button=element('button','',text);
  button.type='button';
  if(label) button.setAttribute('aria-label',label);
  if(pressed!=null) button.setAttribute('aria-pressed',String(pressed));
  return button;
}

export function setupTabWorkspace(section,{signal,navigate,mix,onRhythm}) {
  section.classList.add('tab-workspace');
  const find=selector=>section.querySelector(selector);
  const header=find('.notation-title');
  const actions=find('.notation-title .notation-actions');
  const library=find('.notation-library');
  library.prepend(find('[data-do=new]'),find('[data-do=print]'));
  const files=element('details','tab-files');
  actions.append(find('[data-do=save]'),find('[data-do=import]'),files);
  files.append(element('summary','','File & library'),library);
  find('.notation-title p').remove();
  find('[data-do=new]').textContent='New tab';
  const status=find('.notation-library output');
  status.classList.add('tab-status');
  header.after(status);

  const layout=find('.notation-layout');
  const settings=find('.notation-inspector');
  const tools=element('aside','tab-tools');
  tools.setAttribute('aria-label','Tab editing tools');
  const toolsTitle=element('h2','','Edit tab');
  const trackSettings=element('h2','','Inspector');
  const transport=find('.notation-transport');
  const views=find('.notation-views');
  const transportOptions=element('details','tab-play-options');
  transportOptions.append(element('summary','','Playback options'));
  const fields=element('div','tab-play-fields');
  for(const name of ['loop','countIn','clickTrack','master']) fields.append(find('[data-field='+name+']').closest('label'));
  transportOptions.append(fields);
  transport.append(transportOptions);
  find('[data-field=singlePart]').closest('label').classList.add('tab-single-part');
  const controls=element('div','tab-command');
  const panelControls=element('div','tab-panel-controls');
  const arrangement=element('section','tab-arrangement');
  arrangement.setAttribute('aria-label','Arrangement and mixer');
  const map=element('div','tab-arrangement-scroll');
  map.tabIndex=0;
  map.setAttribute('aria-label','Scrollable tracks and measures');
  arrangement.append(element('h2','','Arrangement'),map);
  const view=find('[data-field=view]');
  view.add(new Option('Score + tab','combined'),1);
  const viewModes=element('div','tab-view-modes');
  viewModes.setAttribute('role','group');
  viewModes.setAttribute('aria-label','Score display');
  const viewButtons=new Map();
  for(const [mode,label] of [['page','Score'],['tab','Tab'],['combined','Score + tab']]) {
    const button=control(label,undefined,mode==='tab');
    button.addEventListener('click',()=>{
      view.value=mode;
      view.dispatchEvent(new Event('change'));
    },{signal});
    viewButtons.set(mode,button);
    viewModes.append(button);
  }
  const more=element('details','tab-play-options tab-extra-views');
  more.append(element('summary','','View options'));
  const otherViews=element('div','tab-play-fields');
  otherViews.append(view.closest('label'),find('[data-field=zoom]').closest('label'),find('[data-field=singlePart]').closest('label'));
  more.append(otherViews);
  const render=control('Engraved view');
  render.dataset.do='tab-render';
  views.prepend(viewModes,more,render);
  const palette=element('div','tab-duration-palette');
  const paletteLabels=['Whole','Half','Quarter','Eighth','Sixteenth','Thirty-second','Sixty-fourth'];
  const glyphs=['','','','','','',''];
  const durations=paletteLabels.map((label,index)=>{
    const button=control(glyphs[index],label+' note duration',false);
    button.className='score-glyph';
    button.title=label;
    button.addEventListener('click',()=>onRhythm(2**index),{signal});
    palette.append(button);
    return button;
  });
  tools.append(toolsTitle,palette,find('.tab-editor'));
  tools.querySelector('.tab-editor p').textContent='Select a string and enter a fret. Use Alt + arrow keys to move between positions.';
  settings.prepend(trackSettings);
  settings.insertBefore(find('.guitar-techniques'),settings.querySelector('details'));
  controls.append(transport,views,panelControls);
  layout.before(controls);
  layout.after(arrangement);
  layout.prepend(tools);
  const compact=matchMedia('(max-width: 830px)');
  const panels=[[tools,'Edit tools'],[settings,'Inspector'],[arrangement,'Arrangement']];
  function setPanel(index,show) {
    const [panel,,button]=panels[index];
    panel.hidden=!show;
    button.setAttribute('aria-expanded',String(show));
  }
  panels.forEach(([panel,label],index)=>{
    panel.id='tab-workspace-panel-'+index;
    const button=control(label);
    button.setAttribute('aria-controls',panel.id);
    panels[index].push(button);
    panelControls.append(button);
    button.addEventListener('click',()=>{
      const show=panel.hidden;
      if(compact.matches&&show&&index<2) setPanel(1-index,false);
      setPanel(index,show);
    },{signal});
  });
  let reader=false;
  const sizePanels=()=>{
    setPanel(0,!reader&&!compact.matches);
    setPanel(1,!reader&&!compact.matches);
    setPanel(2,!reader);
  };
  // Keep fret entry visible and editing-ready on phone when opening the workspace.
  const initialSize=()=>{sizePanels();if(!reader&&compact.matches) setPanel(0,true);};
  initialSize();
  compact.addEventListener('change',initialSize,{signal});
  layout.dataset.workspace='guitar';
  let structure, playingId, firstVisible=0;
  const pageSize=32;
  const previous=control('←','Previous arrangement measures');
  const next=control('→','Next arrangement measures');
  const range=element('span','tab-bar-range');
  const navigation=element('div','tab-arrangement-nav');
  navigation.append(previous,range,next);
  arrangement.querySelector('h2').after(navigation);
  const select=button=>button.addEventListener('click',()=>{
    firstVisible+=button===next?pageSize:-pageSize;
    draw(...structure,true);
  },{signal});
  select(previous);
  select(next);

  function draw(score,partId,measureId,paging=false) {
    structure=[score,partId,measureId];
    const selectedIndex=score.measures.findIndex(measure=>measure.id===measureId);
    if(!paging&&selectedIndex>=0) firstVisible=Math.floor(selectedIndex/pageSize)*pageSize;
    firstVisible=Math.min(firstVisible,Math.floor((score.measures.length-1)/pageSize)*pageSize);
    const measures=score.measures.slice(firstVisible,firstVisible+pageSize);
    previous.disabled=!firstVisible;
    next.disabled=firstVisible+pageSize>=score.measures.length;
    range.textContent=(firstVisible+1)+'–'+(firstVisible+measures.length)+' of '+score.measures.length;
    const table=element('table','tab-track-grid');
    const head=table.createTHead().insertRow();
    const heading=element('th','tab-track-heading','Track');
    heading.scope='col';
    head.append(heading);
    for(const [index,measure] of measures.entries()) {
      const cell=element('th');
      cell.scope='col';
      const number=firstVisible+index+1;
      const button=control(String(number),'Go to measure '+number);
      button.title=measure.rehearsal||'Measure '+number;
      button.dataset.jumpMeasure=measure.id;
      cell.append(button);
      head.append(cell);
    }
    const activeTracks=measures.map(measure=>new Set(measure.events.filter(event=>event.pitches.length).map(event=>event.partId)));
    const body=table.createTBody();
    for(const [index,part] of score.parts.entries()) {
      const row=body.insertRow();
      row.style.setProperty('--track-accent',['#0f8c80','#9b4f83','#536dc0','#bc6b35'][index%4]);
      const controls=element('th','tab-track-heading');
      controls.scope='row';
      const label=control(part.name,'Select track '+part.name,part.id===partId);
      label.classList.add('tab-track-name');
      label.dataset.jumpPart=part.id;
      const mute=control('M','Mute '+part.name,part.mute);
      const solo=control('S','Solo '+part.name,part.solo);
      for(const [button,key] of [[mute,'mute'],[solo,'solo']]) {
        button.dataset.mixPart=part.id;
        button.dataset.mixKey=key;
      }
      const strip=element('div','tab-track-strip');
      strip.append(label,mute,solo);
      controls.append(strip);
      row.append(controls);
      for(const [offset,measure] of measures.entries()) {
        const cell=row.insertCell();
        const filled=activeTracks[offset].has(part.id);
        const square=control('',part.name+' · Measure '+(firstVisible+offset+1),measure.id===measureId&&part.id===partId);
        square.className='tab-bar-cell';
        square.dataset.jumpPart=part.id;
        square.dataset.jumpMeasure=measure.id;
        square.dataset.filled=String(filled);
        if(measure.id===playingId) square.dataset.playing='true';
        cell.append(square);
      }
    }
    const scroll=map.scrollLeft;
    const top=map.scrollTop;
    const focused=document.activeElement;
    const focusIndex=[...map.querySelectorAll('button')].indexOf(focused);
    map.replaceChildren(table);
    map.scrollLeft=scroll;
    map.scrollTop=top;
    if(focusIndex>=0) map.querySelectorAll('button')[focusIndex]?.focus({preventScroll:true});
  }

  map.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    const {mixPart,mixKey,jumpPart,jumpMeasure}=button.dataset;
    if(mixPart) mix(mixPart,mixKey);
    else navigate(jumpPart,jumpMeasure);
  },{signal});
  function mark(measureId) {
    if(measureId===playingId) return;
    playingId=measureId;
    for(const cell of map.querySelectorAll('.tab-bar-cell')) {
      if(cell.dataset.jumpMeasure===measureId) cell.dataset.playing='true';
      else delete cell.dataset.playing;
    }
  }
  return {
    draw,mark,
    reading(value) {
      if(value===reader) return;
      reader=value;
      if(reader) {
        otherViews.append(fields,panelControls);
        transportOptions.hidden=true;
      } else {
        transportOptions.append(fields);
        transportOptions.hidden=false;
        controls.append(panelControls);
      }
      initialSize();
    },
    display:value=>viewButtons.forEach((button,key)=>button.setAttribute('aria-pressed',String(value===key))),
    showTools:()=>{
      if(compact.matches) setPanel(1,false);
      setPanel(0,true);
    },
    rhythm:value=>durations.forEach((button,index)=>button.setAttribute('aria-pressed',String(value===2**index)))
  };
}
