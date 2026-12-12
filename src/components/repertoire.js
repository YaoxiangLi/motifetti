import {repertoire} from '../music/repertoire/library.js';

export const repertoirePicker = '<button type="button" class="music-library-trigger" aria-haspopup="dialog">Built-in music <span aria-hidden="true">↗</span></button>';

export function sleeve(id) {
  return `<span class="music-sleeve sleeve-${id}" aria-hidden="true"><i></i><i></i><i></i></span>`;
}

export function attachRepertoire(root, openPiece, signal) {
  const trigger=root.querySelector('.music-library-trigger');
  const dialog=document.createElement('dialog');
  dialog.className='music-library';
  dialog.setAttribute('aria-labelledby','music-library-title');
  dialog.innerHTML=`<header><div><h2 id="music-library-title">Built-in music</h2><p>Choose an arrangement to open in ${root.querySelector('.midi-studio')?'Studio':root.querySelector('.tab-workspace')?'Guitar Tabs':'Sheet Music'}.</p></div>
    <button type="button" class="library-close" aria-label="Close music library" autofocus>×</button></header>
    <div class="library-shelves">${repertoire.map(piece=>`<button type="button" class="library-piece" data-piece="${piece.id}">
      ${sleeve(piece.id)}<span class="library-caption"><small>C major · ${piece.bpm} BPM</small>
      <strong>${piece.title}</strong><span>${piece.detail}</span></span></button>`).join('')}</div>`;
  document.body.append(dialog);
  trigger.addEventListener('click',()=>dialog.showModal(),{signal});
  dialog.addEventListener('click',event=>{
    const card=event.target.closest('[data-piece]');
    if(card) {
      dialog.close();
      openPiece(card.dataset.piece);
    } else if(event.target.closest('.library-close')) dialog.close();
    else if(event.target===dialog) {
      const box=dialog.getBoundingClientRect();
      if(event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close();
    }
  },{signal});
  signal.addEventListener('abort',()=>dialog.remove(),{once:true});
}
