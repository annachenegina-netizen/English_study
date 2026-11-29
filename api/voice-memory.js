// /api/voice-memory — что репетитор помнит о Владе между звонками.
// GET — показать память; POST { fact } или { summaryAt } — забыть факт или резюме разговора
// (например, то, что попало туда со звонка гостя).
import { checkAuth } from './_lib/auth.js';
import { MEMORY_KEY, emptyMemory, loadMemory, saveMemory, forgetInMemory } from './_lib/memory.js';
import { hasStore, getJson } from './_lib/store.js';

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;

  try {
    if (req.method === 'GET') return res.status(200).json({ memory: await loadMemory() });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });

    // Читаем базу напрямую: loadMemory при сбое отдаёт пустую память, и запись стёрла бы всё
    if (!hasStore) return res.status(500).json({ error: 'На сервере не подключена база' });
    const memory = { ...emptyMemory(), ...(await getJson(MEMORY_KEY)) };
    const body = req.body || {};
    const next = forgetInMemory(memory, {
      fact: typeof body.fact === 'string' ? body.fact : undefined,
      summaryAt: Number.isFinite(body.summaryAt) ? body.summaryAt : undefined,
    });
    await saveMemory(next);
    return res.status(200).json({ memory: next });
  } catch (error) {
    console.log('[voice-memory] Не получилось прочитать или изменить память:', error.message);
    return res.status(500).json({ error: 'Не получилось открыть память репетитора' });
  }
}
