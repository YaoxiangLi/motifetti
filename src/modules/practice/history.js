let opening;
function open() {
  if(!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open('motifetti.practice',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('answers',{autoIncrement:true});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>{opening=null;reject(request.error);};
  });
  return opening;
}
export async function history(result) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('answers',result?'readwrite':'readonly'),store=tx.objectStore('answers');
    if(result) store.add({...result,date:new Date().toISOString()});
    const all=store.getAll();
    tx.oncomplete=()=>resolve(all.result);
    tx.onerror=()=>reject(tx.error);
  });
}
