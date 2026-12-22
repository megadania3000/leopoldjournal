// Cloudflare Worker для «Щоденника улюбленців».
// Обробляє:
// - /api/pets (GET, POST, DELETE) у Cloudflare KV LEOPOLD_DB за ключем pets:index
// - /api/weights (GET, POST) у Cloudflare KV LEOPOLD_DB за ключами weights / weights:<pet>
// - усі інші запити віддає як статику з ./public через env.ASSETS.

const PETS_KV_KEY = 'pets:index';

const DEFAULT_PETS = [
  {
    id: 'leopold',
    name: 'Леопольд',
    species: 'cat',
    speciesLabel: 'Кіт',
    breed: 'Домашній кіт',
    photo: '/avatars/leopold.png?v=1',
    emoji: '🐱',
    birthDate: '2022-05-14',
    adoptedDate: '2022-08-03',
    storageKey: 'leopold_weight_records_v1',
    useCloudApi: true
  },
  {
    id: 'bruno',
    name: 'Бруно',
    species: 'dog',
    speciesLabel: 'Пес',
    breed: 'Дворняжка-компаньйон',
    photo: '/avatars/bruno.png?v=1',
    emoji: '🐶',
    birthDate: '2023-10-02',
    adoptedDate: '2024-01-20',
    storageKey: 'bruno_weight_records_v1',
    useCloudApi: true
  }
];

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

async function loadPetsFromKv(kv) {
  const raw = await kv.get(PETS_KV_KEY);
  if (!raw) {
    await kv.put(PETS_KV_KEY, JSON.stringify(DEFAULT_PETS));
    return DEFAULT_PETS;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_PETS;
  } catch {
    return DEFAULT_PETS;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/pets') {
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      };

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

          const next = current.filter((p) => p && sanitizePetId(p.id) !== cleanId);
          next.push(normalizedPet);

          await env.LEOPOLD_DB.put(PETS_KV_KEY, JSON.stringify(next));
          return new Response(
            JSON.stringify({ ok: true, pet: normalizedPet, pets: next }),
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
          await env.LEOPOLD_DB.delete(getWeightKvKey(petId));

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
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      };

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
          await env.LEOPOLD_DB.put(kvKey, JSON.stringify(body));
          const savedRaw = await env.LEOPOLD_DB.get(kvKey);
          const savedParsed = savedRaw ? JSON.parse(savedRaw) : [];
          const verifiedCount = Array.isArray(savedParsed) ? savedParsed.length : -1;

          return new Response(
            JSON.stringify({
              ok: verifiedCount === body.length,
              pet: petId,
              count: body.length,
              verifiedCount
            }),
            { status: verifiedCount === body.length ? 200 : 500, headers }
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

    return env.ASSETS.fetch(request);
  }
};