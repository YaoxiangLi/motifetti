import {repertoire} from '../music/repertoire/library.js';

export const repertoirePicker = `<select name="repertoire" data-field="repertoire" aria-label="Open built-in music" class="repertoire-picker">
  <option value="">♫ Built-in music…</option>
  ${repertoire.map(({id,title,detail,bpm})=>`<option value="${id}">${title} · ${detail} · ${bpm} BPM</option>`).join('')}
</select>`;
