export const EDITOR_PERSIST_KEY = "editor360.project.v5";

const DB_NAME = "editor360-local-assets";
const DB_VERSION = 1;
const STORE_NAME = "scene-assets";

interface SceneAssetRecord {
  id: string;
  blob: Blob;
  updatedAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB no esta disponible en este navegador."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("No se pudo abrir IndexedDB."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => Promise<T> | T
): Promise<T> {
  const db = await openDatabase();

  try {
    const transaction = db.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    const result = await callback(store);

    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Fallo la transaccion de IndexedDB."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Se aborto la transaccion de IndexedDB."));
    });

    return result;
  } finally {
    db.close();
  }
}

export async function saveSceneAsset(assetId: string, blob: Blob) {
  await withStore("readwrite", (store) => {
    const record: SceneAssetRecord = {
      id: assetId,
      blob,
      updatedAt: new Date().toISOString(),
    };
    store.put(record);
  });
}

export async function getSceneAsset(assetId: string) {
  return withStore<Blob | null>("readonly", (store) =>
    new Promise((resolve, reject) => {
      const request = store.get(assetId);
      request.onsuccess = () => {
        const record = request.result as SceneAssetRecord | undefined;
        resolve(record?.blob ?? null);
      };
      request.onerror = () => reject(request.error ?? new Error("No se pudo leer el asset local."));
    })
  );
}

export async function deleteSceneAsset(assetId: string) {
  await withStore("readwrite", (store) => {
    store.delete(assetId);
  });
}

export async function clearLocalSceneAssets() {
  await withStore("readwrite", (store) => {
    store.clear();
  });
}
