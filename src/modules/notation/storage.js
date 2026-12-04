let opening;
function database() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('motifetti.scores', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('scores', {keyPath: 'id'});
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => { opening = undefined; reject(new Error('Close older Motifetti tabs to open the score library.')); };
  });
}

export async function projectTransaction(mode, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('scores', mode);
    const store = transaction.objectStore('scores');
    let result, issue;
    const finish = value => { result = value; };
    const fail = error => { issue = error; transaction.abort(); };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(issue ?? transaction.error);
    try { operation(store, finish, fail); } catch (error) { fail(error); }
  });
}

export const listProjects = (format) => projectTransaction('readonly', (store, finish) => {
  const request = store.getAll();
  request.onsuccess = () => finish(request.result.filter(record => format ? record.score.format === format : record.score.format !== 'motifetti-midi').sort((a, b) => b.updated - a.updated));
});

export const getScoreProject = id => projectTransaction('readonly', (store, finish) => {
  const request = store.get(id);
  request.onsuccess = () => finish(request.result?.score?.schemaVersion ? request.result : undefined);
});

export const saveProject = (id, revision, score) => projectTransaction('readwrite', (store, finish, fail) => {
  const request = store.get(id);
  request.onsuccess = () => {
    if ((request.result?.revision ?? 0) !== revision) {
      fail(new Error('This score changed in another tab. Duplicate it to save a separate copy.'));
      return;
    }
    const record = {id, revision: revision + 1, updated: Date.now(), score};
    store.put(record);
    finish(record);
  };
});

export const deleteProject = (id, revision) => projectTransaction('readwrite', (store, finish, fail) => {
  const request = store.get(id);
  request.onsuccess = () => {
    if (request.result?.revision !== revision) {
      fail(new Error('This score changed in another tab. Reopen it before deleting.'));
      return;
    }
    store.delete(id);
    finish(true);
  };
});
