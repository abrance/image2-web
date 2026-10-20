import { DB_NAME, DB_STORE, DB_JOBS_STORE, DB_VER } from "./config";

export interface HistoryRecord {
  id?: number;
  time: number;
  mode: "generate" | "cutout";
  prompt: string;
  /** 生成所用模型，旧记录无此字段 */
  model?: string;
  size: string;
  quality: string;
  format: string;
  n: number;
  blobs: Blob[];
}

/** 一次生成请求的记录。点击生成即落盘，刷新后可据此恢复 */
export interface JobRecord {
  /** 与内存中的任务 id 一致，便于双向定位 */
  id: string;
  createdAt: number;
  /** 完成或失败的时间 */
  settledAt?: number;
  status: "running" | "done" | "error" | "interrupted";
  prompt: string;
  model: string;
  size: string;
  quality: string;
  format: string;
  n: number;
  /** 请求端点，区分文生图/图生图 */
  endpoint: string;
  /** 参考图数量 —— File 无法可靠持久化，只记数量用于提示 */
  referenceCount: number;
  /** 已成功取回的图片，部分完成时也会留存 */
  blobs: Blob[];
  error?: string;
  /** 子请求的失败原因 */
  failures?: string[];
}

let db: IDBDatabase | null = null;

export function isDbReady(): boolean {
  return db !== null;
}

export function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      db = value;
      resolve(value);
    };

    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VER);
    } catch {
      // 隐私模式或企业策略禁用 IndexedDB —— 降级为无持久化，不能让应用白屏
      finish(null);
      return;
    }

    req.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result;

      // 只建缺失的表，绝不删除已有表。
      // 旧版这里是 deleteObjectStore + 重建，升级版本会清空用户整个图库。
      if (!database.objectStoreNames.contains(DB_STORE)) {
        const store = database.createObjectStore(DB_STORE, {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex("time", "time");
      }
      if (!database.objectStoreNames.contains(DB_JOBS_STORE)) {
        const jobs = database.createObjectStore(DB_JOBS_STORE, { keyPath: "id" });
        jobs.createIndex("createdAt", "createdAt");
        jobs.createIndex("status", "status");
      }
    };
    req.onsuccess = () => {
      const database = req.result;
      // 其它标签页升级版本时主动让路，避免对方永久 blocked
      database.onversionchange = () => database.close();
      finish(database);
    };
    req.onerror = () => finish(null);
    // 另一个标签页占着旧版本连接时，open 既不 success 也不 error。
    // 没有这个兜底，顶层 await 会永远挂起，页面白屏且无任何提示。
    req.onblocked = () => finish(null);
  });
}

function requireDb(): IDBDatabase {
  if (!db) throw new Error("本地数据库不可用，本次结果未能保存到图库");
  return db;
}

export function addHistory(record: HistoryRecord): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = requireDb().transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).add(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getAllHistory(): Promise<HistoryRecord[]> {
  return new Promise((resolve, reject) => {
    if (!db) {
      resolve([]);
      return;
    }
    const tx = db.transaction(DB_STORE, "readonly");
    const req = tx.objectStore(DB_STORE).index("time").openCursor(null, "prev");
    const results: HistoryRecord[] = [];
    req.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        results.push(cursor.value);
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

export function deleteHistory(id: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = requireDb().transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function clearHistory(): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = requireDb().transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ===== 请求记录（jobs）=====
//
// 记录每次生成请求，刷新后可恢复。
// 写入失败一律不抛错 —— 记录是辅助功能，不能因为它让生成本身失败。

export function putJob(job: JobRecord): Promise<void> {
  return new Promise((resolve) => {
    if (!db) {
      resolve();
      return;
    }
    try {
      const tx = db.transaction(DB_JOBS_STORE, "readwrite");
      tx.objectStore(DB_JOBS_STORE).put(job);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getAllJobs(): Promise<JobRecord[]> {
  return new Promise((resolve) => {
    if (!db) {
      resolve([]);
      return;
    }
    try {
      const tx = db.transaction(DB_JOBS_STORE, "readonly");
      const req = tx.objectStore(DB_JOBS_STORE).index("createdAt").openCursor(null, "prev");
      const results: JobRecord[] = [];
      req.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export function deleteJob(id: string): Promise<void> {
  return new Promise((resolve) => {
    if (!db) {
      resolve();
      return;
    }
    try {
      const tx = db.transaction(DB_JOBS_STORE, "readwrite");
      tx.objectStore(DB_JOBS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * 把仍标记为 running 的记录改判为 interrupted。
 * 页面刷新会中断进行中的 fetch，这些任务不可能再自行完成，
 * 启动时统一改判，避免永远显示「生成中」。
 */
export function markRunningAsInterrupted(): Promise<JobRecord[]> {
  return new Promise((resolve) => {
    if (!db) {
      resolve([]);
      return;
    }
    try {
      const tx = db.transaction(DB_JOBS_STORE, "readwrite");
      const store = tx.objectStore(DB_JOBS_STORE);
      const req = store.index("status").openCursor(IDBKeyRange.only("running"));
      const touched: JobRecord[] = [];
      req.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          const job = cursor.value as JobRecord;
          const next: JobRecord = {
            ...job,
            status: "interrupted",
            settledAt: Date.now(),
            error: job.blobs.length
              ? `页面刷新中断，已保留 ${job.blobs.length} 张`
              : "页面刷新导致请求中断",
          };
          cursor.update(next);
          touched.push(next);
          cursor.continue();
        } else {
          resolve(touched);
        }
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}
