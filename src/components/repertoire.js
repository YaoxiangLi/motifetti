import {repertoire} from '../music/repertoire/library.js';

export const repertoirePicker = '<button type="button" class="music-library-trigger" aria-haspopup="dialog">Built-in music <span aria-hidden="true">↗</span></button>';

export function sleeve(id) {
  return `<span class="music-sleeve sleeve-${id}" aria-hidden="true"><i></i><i></i><i></i></span>`;
}

export function attachRepertoire(root, openPiece, signal, pieces=repertoire) {
  const trigger=root.querySelector('.music-library-trigger');
  const dialog=document.createElement('dialog');
  dialog.className='music-library';
  dialog.setAttribute('aria-labelledby','music-library-title');
  dialog.innerHTML=`<header><div><h2 id="music-library-title">Built-in music</h2><p>Choose an arrangement to open in ${root.querySelector('.midi-studio')?'Studio':root.querySelector('.tab-workspace')?'Guitar Tabs':'Sheet Music'}.</p></div>
    <button type="button" class="library-close" aria-label="Close music library" autofocus>×</button></header>
    <input type="search" aria-label="Search songs" placeholder="Search songs">
    <p role="status" hidden>No matching songs</p>
    <div class="library-shelves">${pieces.map(piece=>`<button type="button" class="library-piece" data-piece="${piece.id}">
      ${sleeve(piece.id)}<span class="library-caption"><small>${piece.key??'C major'} · ${piece.bpm} BPM · ${Math.floor(piece.seconds/60)}:${String(piece.seconds%60).padStart(2,'0')}</small>
      <strong>${piece.title}</strong><span>${piece.detail} · ${piece.description??(piece.verses+(piece.id==='mountains'?' rounds':' verses'))}</span></span></button>`).join('')}</div>`;
  document.body.append(dialog);
  const search=dialog.querySelector('input');
  const cards=[...dialog.querySelectorAll('[data-piece]')];
  const normalize=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  function filterSongs() {
    const query=normalize(search.value);
    cards.forEach((card,index)=>{
      const piece=pieces[index];
      card.hidden=!normalize(piece.title+' '+(piece.alias??'')).includes(query);
    });
    dialog.querySelector('[role=status]').hidden=cards.some(card=>!card.hidden);
  }
  search.addEventListener('input',filterSongs,{signal});
  trigger.addEventListener('click',()=>{
    search.value='';
    filterSongs();
    dialog.showModal();
    dialog.scrollTop=0;
  },{signal});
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
