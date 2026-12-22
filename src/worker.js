// Cloudflare Worker для «Щоденника улюбленців».
// Обробляє:
// - /api/pets (GET, POST, DELETE) у Cloudflare KV LEOPOLD_DB за ключем pets:index
// - /api/weights (GET, POST) у Cloudflare KV LEOPOLD_DB за ключами weights / weights:<pet>
// - /api/expenses (GET, POST) у Cloudflare KV LEOPOLD_DB за ключами expenses:<pet>
// - /api/backup (GET) — повний дамп профілів, записів ваги та витрат з KV в одному JSON
// - /api/reset-all (POST) — повне очищення всіх ключів у KV через list() + пагінацію
// - усі інші запити віддає як статику з ./public через env.ASSETS.

const PETS_KV_KEY = 'pets:index';
const EXPENSE_CATEGORIES = new Set(['food', 'litter', 'vet', 'toys']);

import { saveAndVerifyWeightRecords } from './weight-integrity.js';

function sanitizePetId(rawId) {
  return String(rawId || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getWeightKvKey(petId) {
  const normalized = sanitizePetId(petId) || 'leopold';
  return normalized === 'leopold' ? 'weights' : `weights:${normalized}`;
}

function getExpensesKvKey(petId) {
  const normalized = sanitizePetId(petId) || 'leopold';
  return `expenses:${normalized}`;
}

function normalizeExpenseRecords(rawRecords) {
  if (!Array.isArray(rawRecords)) return [];

  return rawRecords
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const rawAmount = typeof item.amount === 'string' ? item.amount.replace(',', '.') : item.amount;
      const amount = Number(rawAmount);
      const dateStr = String(item.date || '').trim();
      const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !Number.isNaN(Date.parse(`${dateStr}T00:00:00Z`));

      if (!Number.isFinite(amount) || amount <= 0 || !isValidDate) {
        return null;
      }

      const roundedAmount = Math.round(amount * 100) / 100;
      const cat = EXPENSE_CATEGORIES.has(item.cat) ? item.cat : 'toys';
      const note = String(item.note || '').trim().slice(0, 200);
      const id = item.id ? String(item.id) : `${dateStr}_${roundedAmount.toFixed(2)}_${cat}`;

      return {
        id,
        cat,
        amount: roundedAmount,
        currency: 'UAH',
        note,
        date: dateStr,
        updatedAt: item.updatedAt ? String(item.updatedAt) : new Date().toISOString()
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date));
}

async function loadPetsFromKv(kv) {
  const raw = await kv.get(PETS_KV_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Збирає абсолютно всі ключі в просторі імен KV з урахуванням пагінації по cursor.
 */
async function listAllKvKeys(kv) {
  const names = [];
  let cursor = undefined;

  while (true) {
    const page = await kv.list(cursor ? { cursor } : undefined);
    const keys = Array.isArray(page?.keys) ? page.keys : [];
    for (const entry of keys) {
      if (entry && typeof entry.name === 'string' && entry.name.length > 0) {
        names.push(entry.name);
      }
    }
    if (!page || page.list_complete || !page.cursor) {
      break;
    }
    cursor = page.cursor;
  }

  return names;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const apiHeaders = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache'
    };

    if (url.pathname === '/api/backup') {
      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers: apiHeaders }
        );
      }

      if (request.method !== 'GET') {
        return new Response('Method Not Allowed', { status: 405 });
      }

      const pets = await loadPetsFromKv(env.LEOPOLD_DB);
      const allKeys = await listAllKvKeys(env.LEOPOLD_DB);
      const keySet = new Set([PETS_KV_KEY, 'weights', 'weights:leopold', ...allKeys]);
      pets.forEach((pet) => {
        const id = sanitizePetId(pet?.id);
        if (id) {
          keySet.add(getWeightKvKey(id));
          keySet.add(getExpensesKvKey(id));
        }
      });

      const kvDump = {};
      const weights = {};
      const expenses = {};
      for (const key of keySet) {
        const raw = await env.LEOPOLD_DB.get(key);
        if (raw !== null) {
          let parsedValue = raw;
          try {
            parsedValue = JSON.parse(raw);
          } catch {
            parsedValue = raw;
          }
          kvDump[key] = parsedValue;
          if (key === 'weights' || key.startsWith('weights:')) {
            weights[key] = parsedValue;
          } else if (key.startsWith('expenses:')) {
            expenses[key] = parsedValue;
          }
        }
      }

      const dump = {
        exportedAt: new Date().toISOString(),
        keys: {
          petsKey: PETS_KV_KEY,
          allKeys: Object.keys(kvDump),
          weightKeys: Object.keys(weights),
          expenseKeys: Object.keys(expenses)
        },
        pets,
        weights,
        expenses,
        kv: kvDump
      };

      return new Response(JSON.stringify(dump, null, 2), {
        status: 200,
        headers: {
          ...apiHeaders,
          'Content-Disposition': `attachment; filename="leopold-journal-backup-${new Date().toISOString().slice(0, 10)}.json"`
        }
      });
    }

    if (url.pathname === '/api/reset-all') {
      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers: apiHeaders }
        );
      }

      if (request.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405 });
      }

      try {
        const pets = await loadPetsFromKv(env.LEOPOLD_DB);
        const seedKeys = [PETS_KV_KEY, 'weights', 'weights:leopold'];
        pets.forEach((pet) => {
          const id = sanitizePetId(pet?.id);
          if (id) {
            seedKeys.push(getWeightKvKey(id));
            seedKeys.push(getExpensesKvKey(id));
          }
        });

        const deletedKeysSet = new Set();
        const deleteErrors = [];
        let remainingKeys = [];

        for (let pass = 0; pass < 4; pass += 1) {
          const listedKeys = await listAllKvKeys(env.LEOPOLD_DB);
          const keysToDelete = new Set([...seedKeys, ...listedKeys]);

          if (keysToDelete.size === 0) {
            remainingKeys = [];
            break;
          }

          for (const key of keysToDelete) {
            try {
              await env.LEOPOLD_DB.delete(key);
              deletedKeysSet.add(key);
            } catch (err) {
              deleteErrors.push({ key, error: String(err?.message || err) });
            }
          }

          await new Promise((resolve) => setTimeout(resolve, 250));
          remainingKeys = await listAllKvKeys(env.LEOPOLD_DB);
          if (remainingKeys.length === 0) {
            break;
          }
        }

        const remainingValues = {};
        for (const key of remainingKeys) {
          remainingValues[key] = await env.LEOPOLD_DB.get(key);
        }

        const deletedKeys = Array.from(deletedKeysSet);
        // Успіхом вважаємо відсутність помилок видалення; якщо KV ще не оновив list() через реплікацію, повертаємо warning.
        const ok = deleteErrors.length === 0;
        const replicationPending = ok && remainingKeys.length > 0;

        return new Response(
          JSON.stringify({
            ok,
            replicationPending,
            deletedCount: deletedKeys.length,
            deletedKeys,
            remainingKeys,
            remainingValues,
            deleteErrors
          }),
          { status: ok ? 200 : 500, headers: apiHeaders }
        );
      } catch (err) {
        return new Response(
          JSON.stringify({ error: 'Помилка очищення KV', details: String(err?.message || err) }),
          { status: 500, headers: apiHeaders }
        );
      }
    }

    if (url.pathname === '/api/pets') {
      const headers = apiHeaders;

      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers }
        );
      }

      if (request.method === 'GET') {
        const pets = await loadPetsFromKv(env.LEOPOLD_DB);
        return new Response(JSON.stringify(pets), { headers });
      }

      if (request.method === 'POST') {
        try {
          const pet = await request.json();
          if (!pet || typeof pet !== 'object' || !pet.id || !pet.name) {
            return new Response(
              JSON.stringify({ error: 'Некоректний профіль улюбленця' }),
              { status: 400, headers }
            );
          }

          const cleanId = sanitizePetId(pet.id);
          if (!cleanId) {
            return new Response(
              JSON.stringify({ error: 'Некоректний id улюбленця' }),
              { status: 400, headers }
            );
          }

          const current = await loadPetsFromKv(env.LEOPOLD_DB);
          const isDog = pet.species === 'dog';

          const normalizedPet = {
            id: cleanId,
            name: String(pet.name).trim(),
            species: isDog ? 'dog' : 'cat',
            speciesLabel: isDog ? 'Пес' : 'Кіт',
            breed: String(pet.breed || (isDog ? 'Пес' : 'Кіт')).trim(),
            photo: `/avatars/${cleanId}.png?v=1`,
            emoji: isDog ? '🐶' : '🐱',
            birthDate: String(pet.birthDate || ''),
            adoptedDate: String(pet.adoptedDate || ''),
            storageKey: `${cleanId}_weight_records_v1`,
            useCloudApi: true
          };

          const existedBefore = current.some((p) => p && sanitizePetId(p.id) === cleanId);
          const next = current.filter((p) => p && sanitizePetId(p.id) !== cleanId);
          next.push(normalizedPet);

          await env.LEOPOLD_DB.put(PETS_KV_KEY, JSON.stringify(next));

          // Якщо профіль створюється заново (або явно запрошено resetHistory),
          // гарантовано очищаємо стару історію ваги та витрат, щоб вона не «воскресала».
          let historyReset = false;
          if (!existedBefore || pet.resetHistory === true) {
            await env.LEOPOLD_DB.delete(getWeightKvKey(cleanId));
            await env.LEOPOLD_DB.delete(getExpensesKvKey(cleanId));
            if (cleanId === 'leopold') {
              await env.LEOPOLD_DB.delete('weights:leopold');
            }
            historyReset = true;
          }

          return new Response(
            JSON.stringify({ ok: true, pet: normalizedPet, pets: next, historyReset }),
            { headers }
          );
        } catch {
          return new Response(
            JSON.stringify({ error: 'Невалідний JSON' }),
            { status: 400, headers }
          );
        }
      }

      if (request.method === 'DELETE') {
        const petId = sanitizePetId(url.searchParams.get('id'));
        if (!petId) {
          return new Response(
            JSON.stringify({ error: 'Не вказано id улюбленця' }),
            { status: 400, headers }
          );
        }

        try {
          const current = await loadPetsFromKv(env.LEOPOLD_DB);
          const existed = current.some((p) => p && sanitizePetId(p.id) === petId);
          const next = current.filter((p) => p && sanitizePetId(p.id) !== petId);

          await env.LEOPOLD_DB.put(PETS_KV_KEY, JSON.stringify(next));

          const keysToDelete = new Set([
            getWeightKvKey(petId),
            `weights:${petId}`,
            getExpensesKvKey(petId)
          ]);
          if (petId === 'leopold') {
            keysToDelete.add('weights');
            keysToDelete.add('weights:leopold');
          }

          for (const key of keysToDelete) {
            await env.LEOPOLD_DB.delete(key);
          }

          return new Response(
            JSON.stringify({ ok: true, deletedId: petId, existed, pets: next }),
            { status: existed ? 200 : 404, headers }
          );
        } catch {
          return new Response(
            JSON.stringify({ error: 'Помилка видалення у базі LEOPOLD_DB' }),
            { status: 500, headers }
          );
        }
      }

      return new Response('Method Not Allowed', { status: 405 });
    }

    if (url.pathname === '/api/weights') {
      const headers = apiHeaders;

      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers }
        );
      }

      if (request.method === 'GET') {
        const petId = sanitizePetId(url.searchParams.get('pet')) || 'leopold';
        const kvKey = getWeightKvKey(petId);
        const data = await env.LEOPOLD_DB.get(kvKey);
        return new Response(data || '[]', { headers });
      }

      if (request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          return new Response(
            JSON.stringify({ error: 'Невалідний JSON' }),
            { status: 400, headers }
          );
        }

        if (!Array.isArray(body)) {
          return new Response(
            JSON.stringify({ error: 'Очікувався масив записів' }),
            { status: 400, headers }
          );
        }

        const petId = sanitizePetId(url.searchParams.get('pet')) || 'leopold';
        const kvKey = getWeightKvKey(petId);

        try {
          const verification = await saveAndVerifyWeightRecords(env.LEOPOLD_DB, kvKey, body);

          return new Response(
            JSON.stringify({
              ok: verification.integrityOk,
              pet: petId,
              key: kvKey,
              count: verification.count,
              savedCount: verification.savedCount,
              droppedInvalidCount: verification.droppedInvalidCount,
              checksum: verification.checksum,
              storedChecksum: verification.storedChecksum,
              integrityOk: verification.integrityOk
            }),
            { status: verification.integrityOk ? 200 : 500, headers }
          );
        } catch (err) {
          return new Response(
            JSON.stringify({ error: 'Помилка запису у KV', details: String(err?.message || err) }),
            { status: 500, headers }
          );
        }
      }

      return new Response('Method Not Allowed', { status: 405 });
    }

    if (url.pathname === '/api/expenses') {
      const headers = apiHeaders;

      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers }
        );
      }

      if (request.method === 'GET') {
        const petId = sanitizePetId(url.searchParams.get('pet')) || 'leopold';
        const kvKey = getExpensesKvKey(petId);
        const raw = await env.LEOPOLD_DB.get(kvKey);
        if (!raw) {
          return new Response('[]', { headers });
        }
        try {
          const parsed = JSON.parse(raw);
          return new Response(JSON.stringify(normalizeExpenseRecords(parsed)), { headers });
        } catch {
          return new Response('[]', { headers });
        }
      }

      if (request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          return new Response(
            JSON.stringify({ error: 'Невалідний JSON' }),
            { status: 400, headers }
          );
        }

        if (!Array.isArray(body)) {
          return new Response(
            JSON.stringify({ error: 'Очікувався масив витрат' }),
            { status: 400, headers }
          );
        }

        const petId = sanitizePetId(url.searchParams.get('pet')) || 'leopold';
        const kvKey = getExpensesKvKey(petId);

        try {
          const normalized = normalizeExpenseRecords(body);
          await env.LEOPOLD_DB.put(kvKey, JSON.stringify(normalized));

          const verifyRaw = await env.LEOPOLD_DB.get(kvKey);
          let storedCount = 0;
          try {
            const verifyParsed = verifyRaw ? JSON.parse(verifyRaw) : [];
            storedCount = Array.isArray(verifyParsed) ? verifyParsed.length : 0;
          } catch {
            storedCount = 0;
          }

          const integrityOk = storedCount === normalized.length;
          return new Response(
            JSON.stringify({
              ok: integrityOk,
              pet: petId,
              key: kvKey,
              count: normalized.length,
              savedCount: storedCount,
              integrityOk
            }),
            { status: integrityOk ? 200 : 500, headers }
          );
        } catch (err) {
          return new Response(
            JSON.stringify({ error: 'Помилка запису витрат у KV', details: String(err?.message || err) }),
            { status: 500, headers }
          );
        }
      }

      return new Response('Method Not Allowed', { status: 405 });
    }

    return env.ASSETS.fetch(request);
  }
};