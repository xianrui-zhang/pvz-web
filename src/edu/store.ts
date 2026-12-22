/* Local persistence for education data (ported from pvz-edu/js/store.js).
 * IndexedDB database `pvz-edu-db`:
 *   - stats : answer records (autoIncrement key)
 *   - kv    : custom question banks and other key/value data
 * Falls back to localStorage and finally to memory when IndexedDB is unavailable. */

export interface StatRecord {
  kp: string;
  subject: string;
  grade: number;
  correct: boolean;
  t: number;
  time: number;
  mode: string;
  text: string;
  sub?: string;
  options?: string[] | null;
  answer?: string;
  tip?: string;
  input?: boolean;
}

interface KVRow { key: string; value: unknown }

export class LocalStore {
  DB_NAME = 'pvz-edu-db';
  DB_VER = 1;
  private _db: IDBDatabase | null = null;
  private _idb = false;
  private _memStats: StatRecord[] = [];
  private _memKV: Record<string, unknown> = {};
  ready: Promise<LocalStore>;

  private _lsGet(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  private _lsSet(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
  }
  private _lsRemove(key: string): void {
    try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
  }

  constructor() {
    this.ready = this.init();
  }

  private init(): Promise<LocalStore> {
    this.ready = new Promise<LocalStore>(resolve => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(this); } };
      try {
        if (typeof window === 'undefined' || !window.indexedDB) { finish(); return; }
        const req = indexedDB.open(this.DB_NAME, this.DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('stats')) {
            const st = db.createObjectStore('stats', { keyPath: 'id', autoIncrement: true });
            st.createIndex('time', 'time');
            st.createIndex('kp', 'kp');
            st.createIndex('subject', 'subject');
          }
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
        };
        req.onsuccess = () => {
          this._db = req.result;
          this._idb = true;
          this._db.onversionchange = () => { try { this._db?.close(); } catch { /* closed */ } };
          finish();
        };
        req.onerror = () => { console.warn('IndexedDB 打开失败，改用 localStorage 存储', req.error); finish(); };
        req.onblocked = () => { console.warn('IndexedDB 被其他页面占用，暂用 localStorage 存储'); finish(); };
      } catch (error) {
        console.warn('IndexedDB 不可用，改用 localStorage 存储', error);
        finish();
      }
    });
    return this.ready;
  }

  usingIDB(): boolean { return this._idb && !!this._db; }

  private request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async loadStats(): Promise<StatRecord[]> {
    if (this.usingIDB()) {
      try {
        const store = this._db!.transaction('stats', 'readonly').objectStore('stats');
        return (await this.request(store.getAll() as IDBRequest<StatRecord[]>)) || [];
      } catch (error) { console.warn('读取 IndexedDB 统计失败', error); return []; }
    }
    try {
      const raw = this._lsGet('pvzEduStats');
      if (raw) return (JSON.parse(raw) as StatRecord[]) || [];
    } catch { /* ignore */ }
    return this._memStats.slice();
  }

  async addStat(rec: StatRecord): Promise<void> {
    if (this.usingIDB()) {
      return new Promise<void>((resolve, reject) => {
        try {
          const tx = this._db!.transaction('stats', 'readwrite');
          tx.objectStore('stats').add(rec);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        } catch (error) { reject(error); }
      });
    }
    this._memStats.push(rec);
    if (this._memStats.length > 2000) this._memStats = this._memStats.slice(-2000);
    try { this._lsSet('pvzEduStats', JSON.stringify(this._memStats)); } catch { /* ignore */ }
  }

  async clearStats(): Promise<void> {
    this._memStats = [];
    this._lsRemove('pvzEduStats');
    if (this.usingIDB()) {
      await new Promise<void>((resolve, reject) => {
        try {
          const tx = this._db!.transaction('stats', 'readwrite');
          tx.objectStore('stats').clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (error) { reject(error); }
      });
    }
  }

  async getKV(key: string): Promise<unknown> {
    if (this.usingIDB()) {
      try {
        const store = this._db!.transaction('kv', 'readonly').objectStore('kv');
        const row = await this.request(store.get(key) as IDBRequest<KVRow | undefined>);
        return row ? row.value : null;
      } catch (error) { console.warn('读取 IndexedDB 配置失败', key, error); return null; }
    }
    try {
      const raw = this._lsGet('pvzEduKV:' + key);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return this._memKV[key] !== undefined ? this._memKV[key] : null;
  }

  async setKV(key: string, value: unknown): Promise<void> {
    this._memKV[key] = value;
    if (this.usingIDB()) {
      return new Promise<void>((resolve, reject) => {
        try {
          const tx = this._db!.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ key, value });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (error) { reject(error); }
      });
    }
    try { this._lsSet('pvzEduKV:' + key, JSON.stringify(value)); } catch { /* ignore */ }
  }

  async removeKV(key: string): Promise<void> {
    delete this._memKV[key];
    if (this.usingIDB()) {
      return new Promise<void>((resolve, reject) => {
        try {
          const tx = this._db!.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (error) { reject(error); }
      });
    }
    this._lsRemove('pvzEduKV:' + key);
  }
}

export const localDB = new LocalStore();
