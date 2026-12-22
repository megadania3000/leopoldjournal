// Cloudflare Worker для «Щоденника ваги кота Леопольда».
// Обробляє /api/weights (GET/POST у Cloudflare KV LEOPOLD_DB) та віддає статичні файли з ./public.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/weights') {
      const headers = { 'Content-Type': 'application/json; charset=utf-8' };

      if (!env.LEOPOLD_DB) {
        return new Response(
          JSON.stringify({ error: 'Не привʼязано базу LEOPOLD_DB' }),
          { status: 500, headers }
        );
      }

      if (request.method === 'GET') {
        const petId = (url.searchParams.get('pet') || 'leopold').toLowerCase();
        const kvKey = petId === 'leopold' ? 'weights' : `weights:${petId}`;
        const data = await env.LEOPOLD_DB.get(kvKey);
        return new Response(data || '[]', { headers });
      }

      if (request.method === 'POST') {
        try {
          const petId = (url.searchParams.get('pet') || 'leopold').toLowerCase();
          const kvKey = petId === 'leopold' ? 'weights' : `weights:${petId}`;
          const body = await request.json();
          if (!Array.isArray(body)) {
            return new Response(
              JSON.stringify({ error: 'Очікувався масив записів' }),
              { status: 400, headers }
            );
          }
          await env.LEOPOLD_DB.put(kvKey, JSON.stringify(body));
          return new Response(
            JSON.stringify({ ok: true, pet: petId, count: body.length }),
            { headers }
          );
        } catch {
          return new Response(
            JSON.stringify({ error: 'Невалідний JSON' }),
            { status: 400, headers }
          );
        }
      }

      return new Response('Method Not Allowed', { status: 405 });
    }

    // Усі інші запити віддають public/index.html та інші асети (зокрема apple-touch-icon.png)
    return env.ASSETS.fetch(request);
  }
};