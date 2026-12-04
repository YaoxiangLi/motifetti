// Keep the reading surface compact and restore the existing edit controls on demand.
export function setupSheetWorkspace(root) {
  const find=s=>root.querySelector(s);
  const library=find('.notation-library'),title=find('.notation-title'),actions=title.querySelector('.notation-actions');
  const files=document.createElement('details'),options=document.createElement('details');
  function menu(el,label) {
    const summary=document.createElement('summary');
    summary.textContent=label;el.className='sheet-menu';el.append(summary);
  }
  menu(files,'File & library');menu(options,'Playback options');
  const transport=find('.notation-transport'),views=find('.notation-views');
  const settings=document.createElement('div');options.append(settings);
  const fields=['loop','countIn','clickTrack','master'].map(n=>find('[data-field='+n+']').closest('label'));
  const status=library.querySelector('output');
  title.after(status);
  const source=find('.lily-editor');
  const render=document.createElement('button');
  render.dataset.do='tab-render';
  views.prepend(render);
  find('[data-field=view]').add(new Option('Score + tab','combined'));
  const view=find('[data-field=view]'),modes=document.createElement('div');
  modes.className='tab-view-modes';modes.setAttribute('aria-label','Score display');modes.setAttribute('role','group');
  const buttons=new Map();
  for(const [mode,label] of [['page','Score'],['linear','Linear'],['tab','Tab'],['combined','Score + tab']]) {
    const b=document.createElement('button');
    b.textContent=label;b.onclick=()=>{view.value=mode;view.dispatchEvent(new Event('change'));};
    modes.append(b);buttons.set(mode,b);
  }
  views.prepend(modes);
  let reading;
  return (value,fretted)=>{
    modes.hidden=!value;
    for(const [mode,b] of buttons) {b.hidden=!fretted&&['combined','tab'].includes(mode);b.setAttribute('aria-pressed',String(view.value===mode));}
    if(reading===value) return;
    reading=value;
    if(reading) {
      files.open=false;options.open=false;
      actions.append(find('[data-do=import]'),find('[data-do=save]'),files);
      files.append(library);
      for(const field of fields) settings.append(field);
      transport.append(options);
    } else {
      library.prepend(find('[data-do=save]'),find('[data-do=import]'));
      source.before(library);
      transport.append(...fields);
      files.remove();options.remove();
    }
  };
}
