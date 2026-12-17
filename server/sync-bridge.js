import { Worker } from 'node:worker_threads';

const CONTROL_BYTES = 8;
const DATA_BYTES = 16 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Crée une façade synchrone (prepare/get/all/run + exec) au-dessus d'un worker
 * qui exécute les requêtes PostgreSQL de façon asynchrone. Le thread principal
 * attend la réponse avec Atomics.wait : tout le code SQL existant reste synchrone.
 */
export function createSyncDb(workerUrl, workerData = {}) {
  const controlSab = new SharedArrayBuffer(CONTROL_BYTES);
  const dataSab = new SharedArrayBuffer(DATA_BYTES);
  const control = new Int32Array(controlSab);
  const data = new Uint8Array(dataSab);
  const worker = new Worker(workerUrl, {
    workerData: { ...workerData, control: controlSab, data: dataSab },
  });
  // Permet aux scripts ponctuels (seed/reset) de se terminer une fois le travail fini,
  // sans empêcher le serveur HTTP de rester actif tant qu'il écoute.
  worker.unref();
  worker.on('error', (error) => {
    console.error('[StockPilot] Erreur du worker base de données :', error);
  });

  let sequence = 0;

  function callWorker(kind, sql, params = []) {
    sequence += 1;
    Atomics.store(control, 0, 0);
    Atomics.store(control, 1, 0);
    worker.postMessage({ id: sequence, kind, sql, params });
    const status = Atomics.wait(control, 0, 0, 120000);
    if (status === 'timed-out') {
      throw new Error('Délai dépassé en attendant la base de données.');
    }
    const length = Atomics.load(control, 1);
    Atomics.store(control, 0, 0);
    const raw = decoder.decode(data.subarray(0, length));
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      throw new Error('Réponse invalide du worker base de données.');
    }
    if (!message.ok) {
      const error = new Error(message.error?.message || 'Erreur base de données.');
      if (message.error?.code) error.code = message.error.code;
      if (message.error?.detail) error.detail = message.error.detail;
      if (message.error?.constraint) error.constraint = message.error.constraint;
      throw error;
    }
    return message;
  }

  return {
    prepare(sql) {
      return {
        get(...params) {
          const result = callWorker('query', sql, params);
          return result.rows?.[0];
        },
        all(...params) {
          const result = callWorker('query', sql, params);
          return result.rows || [];
        },
        run(...params) {
          const result = callWorker('query', sql, params);
          return { changes: result.changes ?? 0, lastInsertRowid: result.lastInsertRowid };
        },
      };
    },
    exec(sql) {
      callWorker('exec', sql);
    },
  };
}
