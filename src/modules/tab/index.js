import {mount as mountNotation} from '../notation/index.js';

export function mount(root) {
  return mountNotation(root,{startInTab:true});
}
