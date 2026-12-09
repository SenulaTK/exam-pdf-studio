import type { AppSettings, ExamSession } from "@/types/exam";

const DB_NAME = "exampaper-studio-db";
const DB_VERSION = 1;
const STORE_SESSIONS = "sessions";
const STORE_PDFS = "pdfs";
const SETTINGS_KEY = "exampaper-studio-settings";

const DEFAULT_SETTINGS: AppSettings = {
  model: "gemma-4-26b-a4b-it",
  apiKey: "",
  examDurationMinutes: 0,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePdfAndSession(
  session: ExamSession,
  pdfBytes?: ArrayBuffer
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const stores = pdfBytes ? [STORE_SESSIONS, STORE_PDFS] : [STORE_SESSIONS];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore(STORE_SESSIONS).put(session);
    if (pdfBytes) {
      tx.objectStore(STORE_PDFS).put(pdfBytes, session.id);
    }
    tx.oncomplete = () => {
      try {
        localStorage.setItem("exampaper-last-session-id", session.id);
      } catch {
        // ignore storage quota errors
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadLastSession(): Promise<{
  session: ExamSession;
  pdfBytes: ArrayBuffer;
} | null> {
  try {
    const lastId = localStorage.getItem("exampaper-last-session-id");
    if (!lastId) return null;
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_PDFS], "readonly");
      const sReq = tx.objectStore(STORE_SESSIONS).get(lastId);
      const pReq = tx.objectStore(STORE_PDFS).get(lastId);
      tx.oncomplete = () => {
        if (sReq.result && pReq.result) {
          resolve({ session: sReq.result, pdfBytes: pReq.result });
        } else {
          resolve(null);
        }
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export async function listSavedSessions(): Promise<ExamSession[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, "readonly");
      const req = tx.objectStore(STORE_SESSIONS).getAll();
      req.onsuccess = () => {
        const list = (req.result as ExamSession[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function loadSessionById(id: string): Promise<{
  session: ExamSession;
  pdfBytes: ArrayBuffer;
} | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_PDFS], "readonly");
      const sReq = tx.objectStore(STORE_SESSIONS).get(id);
      const pReq = tx.objectStore(STORE_PDFS).get(id);
      tx.oncomplete = () => {
        if (sReq.result && pReq.result) {
          localStorage.setItem("exampaper-last-session-id", id);
          resolve({ session: sReq.result, pdfBytes: pReq.result });
        } else {
          resolve(null);
        }
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
