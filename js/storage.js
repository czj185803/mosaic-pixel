// IndexedDB 存檔（資料只在使用者自己的瀏覽器中）
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('mosaic-pixel', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction('projects', mode).objectStore('projects'));
    req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
  });
};
export const saveProject = (p) => run('readwrite', (s) => s.put(p));
export const listProjects = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
export const getProject = (id) => run('readonly', (s) => s.get(id));
export const deleteProject = (id) => run('readwrite', (s) => s.delete(id));
