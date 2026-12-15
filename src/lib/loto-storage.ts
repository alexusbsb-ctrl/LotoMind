// The workbook stays on this device; no upload to a server.
export type SavedWorkbook = { bytes: ArrayBuffer; name: string };
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("lotomind", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workbooks");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function savedWorkbook(): Promise<SavedWorkbook | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workbooks", "readonly");
    const req = tx.objectStore("workbooks").get("loto");
    req.onsuccess = () => resolve((req.result as SavedWorkbook | undefined) ?? null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}
export async function saveWorkbook(value: SavedWorkbook): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workbooks", "readwrite");
    tx.objectStore("workbooks").put(value, "loto");
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
