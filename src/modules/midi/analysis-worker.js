import {analyzeMono} from './analyze.js';
self.onmessage=e=>{
  try {self.postMessage(analyzeMono(e.data,8000));}
  catch(error){self.postMessage({error:error.message});}
};
