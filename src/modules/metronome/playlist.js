import { demoPresets } from './rhythm.js';
let opening;
function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('motifetti.rhythm', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('collections');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return opening;
}
// Each edit reads the latest playlist inside the same serialized write transaction.
export async function playlist(edit) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('collections', edit ? 'readwrite' : 'readonly');
    const store = tx.objectStore('collections');
    const request = store.get('presets');
    let list;
    request.onsuccess = () => {
      list = request.result ?? structuredClone(demoPresets);
      if (edit) {
        edit(list);
        store.put(list, 'presets');
      }
    };
    tx.oncomplete = () => resolve(list);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
